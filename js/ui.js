import {
  WEEKDAYS,
  CATEGORIES,
  TARGET_PRIORITY_LABELS,
  APPLIANCES,
  STORES,
  PRICE_SOURCE,
  SOURCES,
  AISLES,
  PANTRY_SUGGESTIONS,
  PANTRY_SUGGESTION_GROUPS,
  DEFAULT_SHORTCUT_NAME,
  BASIC_SIDES,
  VEG_SIDES
} from './config.js';
import {
  formatChf,
  evaluateRecipeCost,
  evaluateTargets,
  buildShoppingList,
  generateMenuPlan,
  getSwapAlternatives,
  pickRerollRecipeForEntry,
  getCurrentSeason,
  evaluateSeasonality,
  getLeftoverSuggestionsForRecipe,
  findNextCookEntry,
  applyLeftoverToNextCookDay,
  getNextDayId,
  resolveWeekSchedule,
  isWorkLeftoverBlockedForDay,
  computeCookingSessions,
  isSoupRecipe,
  isRecipeCompatibleWithAppliances,
  parseIngredientLines,
  detectSourceFromUrl,
  getBasicSideById,
  getVegSideById,
  pickBestSideDishForRecipe,
  findRecipesByPantry
} from './planner.js';
import {
  formatShoppingListText,
  buildAppleShortcutUrl,
  copyToClipboard,
  shareShoppingList,
  buildMenuPlanPdfHtml,
  buildShoppingListPdfHtml
} from './export.js';
import {
  STOCK_UNITS,
  getDefaultStockSpec,
  getStockStep,
  roundQty,
  formatStockAmount,
  applyRecipeCookedToStock,
  revertRecipeCookedOnStock,
  computePlanStockForecast,
  addPurchasedItemsToStock,
  addReceiptItemsToStock,
  canonicalizeFoodName,
  convertStockAmount,
  findMatchingStockItem,
  syncPantryTagsFromStock,
  applyExactStockToShoppingList,
  normalizeStockUnit
} from './stock.js';
import {
  parseReceiptText,
  readImageFileAsDataUrl,
  recognizeReceiptFromImages
} from './receipt.js';
import { icon } from './icons.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSource(id) {
  return SOURCES.find((s) => s.id === id) || SOURCES[SOURCES.length - 1];
}

function getStore(id) {
  return STORES.find((s) => s.id === id) || STORES[2];
}

function renderPriceSourceLink() {
  return `<a href="${escapeHtml(PRICE_SOURCE.url)}" target="_blank" rel="noopener noreferrer" style="color:var(--accent);text-decoration:underline;text-underline-offset:2px;">${escapeHtml(PRICE_SOURCE.label)} ↗</a>`;
}

const PANTRY_BASICS = ['Salz', 'Pfeffer', 'Olivenöl', 'Rapsöl', 'Bouillon'];

function renderPantryQuickAddGroups(pantry = [], activeTab = 0) {
  const pantryLower = new Set(pantry.map((p) => p.toLowerCase()));
  const allBasicsPresent = PANTRY_BASICS.every((b) => pantryLower.has(b.toLowerCase()));
  const isAll = activeTab === 'all';
  const safeIdx = isAll
    ? 0
    : Math.max(0, Math.min(PANTRY_SUGGESTION_GROUPS.length - 1, Number(activeTab) || 0));

  const visibleGroups = isAll
    ? PANTRY_SUGGESTION_GROUPS
    : [PANTRY_SUGGESTION_GROUPS[safeIdx]];

  return `
    <div class="pantry-quick-bar">
      <div class="pantry-tabs" role="tablist" aria-label="Vorrat-Kategorie wählen">
        ${PANTRY_SUGGESTION_GROUPS.map((group, idx) => {
          const count = group.items.filter((item) => pantryLower.has(item.toLowerCase())).length;
          const active = !isAll && safeIdx === idx;
          return `<button type="button" role="tab" aria-selected="${active ? 'true' : 'false'}" class="pantry-tab-btn ${active ? 'active' : ''}" data-action="set-pantry-quick-tab" data-tab-idx="${idx}">${escapeHtml(group.short || group.label)}${count > 0 ? ` <span class="pantry-tab-count tabular">${count}</span>` : ''}</button>`;
        }).join('')}
        <button type="button" role="tab" aria-selected="${isAll ? 'true' : 'false'}" class="pantry-tab-btn ${isAll ? 'active' : ''}" data-action="set-pantry-quick-tab" data-tab-idx="all">Alle</button>
      </div>
      ${
        !allBasicsPresent
          ? `<button type="button" class="btn btn-sm btn-link" data-action="add-pantry-basics" title="Salz, Pfeffer, Olivenöl, Rapsöl und Bouillon hinzufügen">+ Basis-Gewürze</button>`
          : `<span class="chip chip-sm chip-ok">✓ Basis-Gewürze aktiv</span>`
      }
    </div>
    ${visibleGroups
      .map(
        (group) => `
          <div class="pantry-quick-group">
            ${isAll ? `<div class="pantry-quick-group-label">${escapeHtml(group.label)}</div>` : ''}
            <div class="chip-row">
              ${group.items
                .map((item) => {
                  const exists = pantryLower.has(item.toLowerCase());
                  return `<button type="button" class="chip chip-sm ${exists ? 'selected' : ''}" data-action="${exists ? 'remove-pantry' : 'quick-pantry'}" data-tag="${escapeHtml(item)}">${exists ? '✓ ' : '+ '}${escapeHtml(item)}</button>`;
                })
                .join('')}
            </div>
          </div>
        `
      )
      .join('')}
  `;
}

function getWeekdayLabel(id) {
  const found = WEEKDAYS.find((d) => d.id === id);
  return found ? found.label : id;
}

function getWeekdayShort(id) {
  const found = WEEKDAYS.find((d) => d.id === id);
  return found ? found.short : id;
}

function getApplianceLabel(id) {
  const found = APPLIANCES.find((a) => a.id === id);
  return found ? found.label : id;
}

function getCategoryLabel(id) {
  const found = CATEGORIES.find((c) => c.id === id);
  return found ? found.short : id;
}

export function createUI({ getState, setState, getAllRecipes, resetAll, toggleTheme, getTheme }) {
  const VALID_TABS = new Set(['planner', 'plan', 'shopping', 'recipes', 'stock']);
  const TAB_STORAGE_KEY = 'menuplan_ch_active_tab';

  function isFreshPreviewMode() {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.has('neu') || params.has('fresh') || params.has('first');
    } catch {
      return false;
    }
  }

  function resolveInitialTab() {
    try {
      const fromHash = String(window.location.hash || '').replace(/^#/, '').trim();
      if (VALID_TABS.has(fromHash)) return fromHash;
      if (!isFreshPreviewMode() && window.localStorage) {
        const saved = window.localStorage.getItem(TAB_STORAGE_KEY);
        if (VALID_TABS.has(saved)) return saved;
      }
    } catch {
      // Fallback
    }
    return 'planner';
  }

  function persistActiveTab(tab) {
    try {
      if (!isFreshPreviewMode() && window.localStorage) {
        window.localStorage.setItem(TAB_STORAGE_KEY, tab);
      }
      if (window.history && typeof window.history.replaceState === 'function') {
        const nextHash = `#${tab}`;
        if (window.location.hash !== nextHash) {
          window.history.replaceState(null, '', `${window.location.pathname}${window.location.search || ''}${nextHash}`);
        }
      }
    } catch {
      // optional
    }
  }

  let activeTab = resolveInitialTab();
  let modalState = null; // { type: 'settings' | 'swap' | 'addToPlan', entryId? }
  let tutorialStep = null; // null | 0..4
  let openNoteEntryId = null;
  let pantryQuickTab = 0; // 0 | 1 | 2 | 'all'
  let appliancesExpanded = null; // null => auto (!setup.completed), sonst boolean
  let recipeViewMode = 'catalog'; // 'catalog' | 'pantry'
  let pantryFinder = {
    portions: null,
    category: 'all',
    onlyCompatible: true,
    sortBy: 'coverage',
    limit: 24,
    spotlightId: null
  };
  let recipeFilter = { query: '', source: 'all', category: 'all', onlyCompatible: false, onlyLeftovers: false };
  let recipeDisplayLimit = 40;
  let addToPlanQuery = '';
  let recentPlanRecipeIds = new Set();
  const recentSlotRecipeIds = new Map();
  const openInfoIds = new Set();

  // Temporärer Kassenbeleg-Scan-Status (nur im Arbeitsspeicher — Fotos/Rohtext werden nie gespeichert)
  let receiptScan = {
    status: 'idle', // 'idle' | 'scanning' | 'review' | 'error'
    progress: 0,
    statusLabel: '',
    error: '',
    photos: [],
    rawText: '',
    items: []
  };
  let receiptScanRunId = 0;

  function createReceiptRow(item = {}) {
    const isKnownFood = item.isKnownFood !== false;
    const rawAmt = item.amount;
    const hasValidAmt =
      rawAmt !== null &&
      rawAmt !== undefined &&
      rawAmt !== '' &&
      Number.isFinite(Number(String(rawAmt).replace(',', '.'))) &&
      Number(String(rawAmt).replace(',', '.')) > 0;
    const rawUnit = String(item.unit || '').trim();
    return {
      id: `rcpt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      isKnownFood,
      selected: item.selected !== undefined ? Boolean(item.selected) : isKnownFood,
      name: String(item.name || '').trim(),
      amount: hasValidAmt ? roundQty(Number(String(rawAmt).replace(',', '.'))) : '',
      unit: rawUnit ? normalizeStockUnit(rawUnit) : '',
      hasPossibleBrand: Boolean(item.hasPossibleBrand),
      needsNameCheck: Boolean(item.needsNameCheck)
    };
  }

  function getReceiptRowIssues(row) {
    if (!row) return [];
    const issues = [];
    if (!row.isKnownFood) {
      issues.push('Lebensmittel? Bitte bestätigen');
    }
    const cleanName = String(row.name || '').trim();
    if (!cleanName) {
      issues.push('Produktname fehlt');
    } else if (row.hasPossibleBrand && row.needsNameCheck) {
      issues.push('Markenname enthalten? Bitte prüfen');
    } else if (row.needsNameCheck) {
      issues.push('Abgekürzter Name — bitte prüfen');
    }
    const rawAmt = String(row.amount ?? '').replace(',', '.').trim();
    const numAmt = Number(rawAmt);
    const missingAmt = !rawAmt || !Number.isFinite(numAmt) || numAmt <= 0;
    const missingUnit = !String(row.unit || '').trim();
    if (missingAmt && missingUnit) {
      issues.push('Menge & Einheit fehlen');
    } else if (missingAmt) {
      issues.push('Menge fehlt');
    } else if (missingUnit) {
      issues.push('Mengeneinheit wählen');
    }
    return issues;
  }

  function resetReceiptScan() {
    receiptScanRunId += 1;
    receiptScan = {
      status: 'idle',
      progress: 0,
      statusLabel: '',
      error: '',
      photos: [],
      rawText: '',
      items: []
    };
  }

  function getReceiptImportSummary() {
    const foodRows = (receiptScan.items || []).filter((r) => r.isKnownFood);
    const uncertainRows = (receiptScan.items || []).filter((r) => !r.isKnownFood);
    const selectedRows = foodRows.filter((r) => r.selected);
    const blockingRows = selectedRows.filter((r) => getReceiptRowIssues(r).length > 0);
    const readyItems =
      blockingRows.length === 0
        ? selectedRows.map((row) => ({
            name: canonicalizeFoodName(row.name),
            amount: roundQty(Number(String(row.amount).replace(',', '.'))),
            unit: normalizeStockUnit(row.unit)
          }))
        : [];
    return { foodRows, uncertainRows, selectedRows, blockingRows, readyItems };
  }

  function updateReceiptRowAndImportControls(rowId = null) {
    if (rowId) {
      const row = (receiptScan.items || []).find((r) => r.id === rowId);
      const rowEl = document.querySelector(`[data-receipt-row="${rowId}"]`);
      const issueEl = document.querySelector(`[data-receipt-issues="${rowId}"]`);
      if (row && rowEl) {
        const issues = getReceiptRowIssues(row);
        rowEl.classList.toggle('needs-attention', row.selected && issues.length > 0);
        if (issueEl) {
          issueEl.innerHTML =
            issues.length > 0
              ? `<span class="receipt-question-pill">${icon('alert', 12)} Rückfrage: ${escapeHtml(issues.join(' · '))}</span>${
                  row.needsNameCheck
                    ? `<button type="button" class="btn btn-sm btn-ghost receipt-confirm-name-btn" data-action="confirm-receipt-name" data-id="${escapeHtml(row.id)}">Name passt ✓</button>`
                    : ''
                }`
              : '';
        }
      }
    }

    const { selectedRows, blockingRows } = getReceiptImportSummary();
    const btn = document.getElementById('receipt-import-btn');
    const warnEl = document.getElementById('receipt-blocking-note');

    if (btn) {
      const count = selectedRows.length;
      btn.disabled = count === 0 || blockingRows.length > 0;
      btn.textContent =
        count === 1
          ? '1 Lebensmittel in den Vorrat übernehmen'
          : `${count} Lebensmittel in den Vorrat übernehmen`;
    }

    if (warnEl) {
      if (blockingRows.length > 0) {
        warnEl.style.display = 'block';
        warnEl.innerHTML = `${icon('alert', 14)} <strong>Rückfrage offen:</strong> Bitte ergänze oder bestätige zuerst ${
          blockingRows.length === 1
            ? '1 markierte Position'
            : `${blockingRows.length} markierte Positionen`
        } (es wird nichts stillschweigend angenommen).`;
      } else {
        warnEl.style.display = 'none';
        warnEl.innerHTML = '';
      }
    }
  }

  async function handleReceiptFiles(files, { append = false } = {}) {
    const fileList = Array.from(files || []).filter((f) => f && (!f.type || f.type.startsWith('image/')));
    if (fileList.length === 0) return;

    const runId = ++receiptScanRunId;
    const prevPhotos = append ? [...receiptScan.photos] : [];
    const prevItems = append ? [...receiptScan.items] : [];
    const prevRawText = append ? receiptScan.rawText : '';

    receiptScan = {
      status: 'scanning',
      progress: 4,
      statusLabel: 'Foto wird geladen...',
      error: '',
      photos: prevPhotos,
      rawText: prevRawText,
      items: prevItems
    };
    render();

    try {
      const newDataUrls = [];
      for (const file of fileList) {
        const dataUrl = await readImageFileAsDataUrl(file);
        if (dataUrl) newDataUrls.push(dataUrl);
      }
      if (runId !== receiptScanRunId) return;
      if (newDataUrls.length === 0) {
        throw new Error('Kein gültiges Bild ausgewählt');
      }

      receiptScan.photos = [...prevPhotos, ...newDataUrls];
      const result = await recognizeReceiptFromImages(newDataUrls, ({ progress, label }) => {
        if (runId !== receiptScanRunId) return;
        receiptScan.progress = progress;
        receiptScan.statusLabel = label;
        const fill = document.getElementById('receipt-ocr-fill');
        const labelEl = document.getElementById('receipt-ocr-label');
        const pctEl = document.getElementById('receipt-ocr-pct');
        if (fill) fill.style.width = `${progress}%`;
        if (labelEl) labelEl.textContent = label;
        if (pctEl) pctEl.textContent = `${progress} %`;
      });

      if (runId !== receiptScanRunId) return;

      const parsedRows = (result.items || []).map((item) => createReceiptRow(item));
      const combinedItems = append ? [...prevItems, ...parsedRows] : parsedRows;
      const combinedRaw = [prevRawText, result.rawText].filter(Boolean).join('\n---PAGE---\n');

      receiptScan = {
        status: 'review',
        progress: 100,
        statusLabel: 'Kassenbeleg ausgelesen',
        error: '',
        photos: receiptScan.photos,
        rawText: combinedRaw,
        items: combinedItems
      };

      const knownCount = parsedRows.filter((r) => r.isKnownFood).length;
      const uncertainCount = parsedRows.filter((r) => !r.isKnownFood).length;
      if (knownCount > 0 || uncertainCount > 0) {
        showToast(
          `${knownCount} Lebensmittel erkannt${uncertainCount > 0 ? ` · ${uncertainCount} Rückfragen` : ''}`
        );
      } else {
        showToast('Keine Lebensmittel automatisch erkannt — du kannst Zeilen ergänzen oder den Text prüfen');
      }
      render();
    } catch (err) {
      if (runId !== receiptScanRunId) return;
      receiptScan = {
        ...receiptScan,
        status: 'error',
        progress: 0,
        statusLabel: '',
        error: (err && err.message) || 'Kassenbeleg konnte nicht ausgelesen werden'
      };
      render();
    }
  }

  function renderReceiptCaptureCard() {
    const { foodRows, uncertainRows, selectedRows, blockingRows } = getReceiptImportSummary();
    const selectedCount = selectedRows.length;
    const allFoodSelected = foodRows.length > 0 && foodRows.every((i) => i.selected);
    const openQuestionCount = blockingRows.length + uncertainRows.length;

    return `
      <div class="card receipt-capture-card">
        <div class="card-title-row">
          <h2 class="card-title">${icon('receipt', 18)} Kassenbeleg erfassen</h2>
          ${renderInfoBtn('stock-receipt', 'Info zur Kassenbeleg-Erfassung')}
        </div>
        ${renderInfoBox(
          'stock-receipt',
          'Erfasse deinen Einkauf direkt über Kamera oder Fotomediathek (lokale Texterkennung im Browser). Es werden ausschliesslich <strong>Lebensmittel</strong> mit <strong>Produkt</strong>, <strong>Menge</strong> und <strong>Mengeneinheit</strong> übernommen — ohne Non-Food, ohne Preise, ohne Markennamen, ohne Bio-/Fairtrade-Unterscheidung und ohne stillschweigende Annahmen.'
        )}

        ${
          receiptScan.status === 'idle' || receiptScan.status === 'error'
            ? `<p class="receipt-sub">Fotografiere einen Kassenbeleg oder wähle ein Bild aus deiner Fotomediathek. Übernommen werden nur <strong>Lebensmittel</strong> (<strong>Produkt</strong>, <strong>Menge</strong>, <strong>Mengeneinheit</strong>) — bei fehlenden oder unklaren Angaben wird rückgefragt.</p>
               <div class="photo-capture-actions">
                 <label class="btn btn-primary btn-sm photo-file-label">
                   <input type="file" accept="image/*" capture="environment" class="sr-file-input" data-action="receipt-photo-input" />
                   ${icon('camera', 15)} Mit Kamera aufnehmen
                 </label>
                 <label class="btn btn-sm photo-file-label">
                   <input type="file" accept="image/*" multiple class="sr-file-input" data-action="receipt-photo-input" />
                   ${icon('image', 15)} Aus Fotomediathek
                 </label>
               </div>`
            : ''
        }

        ${
          receiptScan.status === 'scanning'
            ? `<div class="ocr-banner ocr-banner-active">
                 <div class="ocr-banner-head">
                   <strong id="receipt-ocr-label">${escapeHtml(receiptScan.statusLabel || 'Kassenbeleg wird ausgelesen...')}</strong>
                   <span id="receipt-ocr-pct" class="tabular">${receiptScan.progress} %</span>
                 </div>
                 <div class="progress-track" style="margin:10px 0 10px;">
                   <div id="receipt-ocr-fill" class="progress-fill" style="width:${receiptScan.progress}%;"></div>
                 </div>
                 <button type="button" class="btn btn-sm btn-ghost" data-action="cancel-receipt-scan">Abbrechen</button>
               </div>`
            : ''
        }

        ${
          receiptScan.status === 'error'
            ? `<div class="ocr-banner ocr-banner-error" style="margin-top:12px;">
                 ${icon('alert', 16)}
                 <span>${escapeHtml(receiptScan.error)}</span>
               </div>`
            : ''
        }

        ${
          receiptScan.status === 'review'
            ? `<div class="receipt-review-wrap">
                 <div class="receipt-review-top">
                   <div class="receipt-review-status">
                     <span class="chip chip-sm chip-ok">✓ ${foodRows.length} Lebensmittel</span>
                     ${
                       openQuestionCount > 0
                         ? `<span class="chip chip-sm chip-warn">${openQuestionCount} ${openQuestionCount === 1 ? 'Rückfrage' : 'Rückfragen'}</span>`
                         : ''
                     }
                     ${
                       receiptScan.photos.length > 0
                         ? `<div class="receipt-thumb-strip">
                             ${receiptScan.photos
                               .map(
                                 (url, idx) => `<button type="button" class="receipt-mini-thumb" data-action="preview-receipt-photo" data-idx="${idx}" title="Kassenbeleg-Foto ${idx + 1} ansehen" aria-label="Kassenbeleg-Foto ${idx + 1} vergrössern"><img src="${url}" alt="Kassenbeleg ${idx + 1}" /></button>`
                               )
                               .join('')}
                           </div>`
                         : ''
                     }
                   </div>
                   <div class="receipt-review-tools">
                     <label class="btn btn-sm btn-ghost photo-file-label" title="Weiteres Foto eines langen Kassenbelegs hinzufügen">
                       <input type="file" accept="image/*" capture="environment" class="sr-file-input" data-action="receipt-photo-append" />
                       ${icon('camera', 14)} + Kamera
                     </label>
                     <label class="btn btn-sm btn-ghost photo-file-label" title="Weiteres Foto aus der Fotomediathek hinzufügen">
                       <input type="file" accept="image/*" multiple class="sr-file-input" data-action="receipt-photo-append" />
                       ${icon('image', 14)} + Foto
                     </label>
                     <button type="button" class="btn btn-sm btn-ghost" data-action="clear-receipt-scan">Verwerfen</button>
                   </div>
                 </div>

                 <div class="receipt-scope-note">
                   Übernommen werden ausschliesslich <strong>Lebensmittel</strong> mit <strong>Produkt</strong>, <strong>Menge</strong> und <strong>Mengeneinheit</strong> (ohne Non-Food, Preise, Markennamen oder Bio-/Fairtrade-Labels).
                 </div>

                 ${
                   foodRows.length > 0
                     ? `<div class="receipt-list-head">
                          <label class="receipt-select-all">
                            <input type="checkbox" data-action="receipt-toggle-all" ${allFoodSelected ? 'checked' : ''} />
                            <span>Produkt</span>
                          </label>
                          <span>Menge</span>
                          <span>Einheit</span>
                          <span></span>
                        </div>
                        <div class="receipt-review-list">
                          ${foodRows
                            .map((row) => {
                              const issues = getReceiptRowIssues(row);
                              const needsAttention = row.selected && issues.length > 0;
                              const amtVal = row.amount === '' || row.amount === null || row.amount === undefined ? '' : roundQty(row.amount);
                              return `
                                <div class="receipt-item-row ${row.selected ? '' : 'is-unselected'} ${needsAttention ? 'needs-attention' : ''}" data-receipt-row="${escapeHtml(row.id)}">
                                  <input
                                    type="checkbox"
                                    class="receipt-row-check"
                                    data-action="toggle-receipt-item"
                                    data-id="${escapeHtml(row.id)}"
                                    aria-label="${escapeHtml(row.name || 'Produkt')} auswählen"
                                    ${row.selected ? 'checked' : ''}
                                  />
                                  <input
                                    type="text"
                                    class="input receipt-name-input"
                                    value="${escapeHtml(row.name)}"
                                    placeholder="Produkt"
                                    data-action="edit-receipt-item-name"
                                    data-id="${escapeHtml(row.id)}"
                                    aria-label="Produktname"
                                  />
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    class="input tabular receipt-qty-input"
                                    value="${amtVal}"
                                    placeholder="Menge?"
                                    data-action="edit-receipt-item-amount"
                                    data-id="${escapeHtml(row.id)}"
                                    aria-label="Menge"
                                  />
                                  <select
                                    class="select select-compact receipt-unit-select"
                                    data-action="edit-receipt-item-unit"
                                    data-id="${escapeHtml(row.id)}"
                                    aria-label="Mengeneinheit"
                                  >
                                    <option value="" ${!row.unit ? 'selected' : ''}>Einheit?</option>
                                    ${STOCK_UNITS.map(
                                      (u) => `<option value="${escapeHtml(u)}" ${row.unit && normalizeStockUnit(row.unit) === u ? 'selected' : ''}>${escapeHtml(u)}</option>`
                                    ).join('')}
                                  </select>
                                  <button
                                    type="button"
                                    class="tag-remove"
                                    data-action="remove-receipt-item"
                                    data-id="${escapeHtml(row.id)}"
                                    aria-label="Zeile entfernen"
                                  >×</button>
                                  <div class="receipt-row-issues" data-receipt-issues="${escapeHtml(row.id)}">
                                    ${
                                      issues.length > 0
                                        ? `<span class="receipt-question-pill">${icon('alert', 12)} Rückfrage: ${escapeHtml(issues.join(' · '))}</span>${
                                            row.needsNameCheck
                                              ? `<button type="button" class="btn btn-sm btn-ghost receipt-confirm-name-btn" data-action="confirm-receipt-name" data-id="${escapeHtml(row.id)}">Name passt ✓</button>`
                                              : ''
                                          }`
                                        : ''
                                    }
                                  </div>
                                </div>
                              `;
                            })
                            .join('')}
                        </div>`
                     : `<p class="muted-note" style="margin:10px 0;">Keine eindeutigen Lebensmittel automatisch erkannt. Prüfe allfällige Rückfragen unten oder füge eine Zeile manuell hinzu.</p>`
                 }

                 ${
                   uncertainRows.length > 0
                     ? `<div class="receipt-uncertain-box">
                          <div class="receipt-uncertain-head">
                            <strong>${icon('alert', 15)} Rückfrage: Sind diese Positionen Lebensmittel?</strong>
                            <small>Nicht eindeutig als Lebensmittel erkannt — werden ohne deine Bestätigung nicht übernommen.</small>
                          </div>
                          <div class="receipt-uncertain-list">
                            ${uncertainRows
                              .map((row) => {
                                const qtyHint =
                                  row.amount !== '' && row.unit
                                    ? ` (${escapeHtml(formatStockAmount(row.amount, row.unit))})`
                                    : row.amount !== ''
                                      ? ` (${escapeHtml(String(row.amount))}, Einheit fehlt)`
                                      : '';
                                return `
                                  <div class="receipt-uncertain-row">
                                    <span class="receipt-uncertain-name">
                                      <strong>${escapeHtml(row.name)}</strong><small>${qtyHint}</small>
                                    </span>
                                    <div class="receipt-uncertain-actions">
                                      <button type="button" class="btn btn-sm" data-action="confirm-receipt-food" data-id="${escapeHtml(row.id)}">Ja, Lebensmittel</button>
                                      <button type="button" class="btn btn-sm btn-ghost" data-action="remove-receipt-item" data-id="${escapeHtml(row.id)}">Kein Lebensmittel</button>
                                    </div>
                                  </div>
                                `;
                              })
                              .join('')}
                          </div>
                        </div>`
                     : ''
                 }

                 <div
                   id="receipt-blocking-note"
                   class="receipt-blocking-note"
                   style="${blockingRows.length > 0 ? '' : 'display:none;'}"
                 >
                   ${
                     blockingRows.length > 0
                       ? `${icon('alert', 14)} <strong>Rückfrage offen:</strong> Bitte ergänze oder bestätige zuerst ${
                           blockingRows.length === 1
                             ? '1 markierte Position'
                             : `${blockingRows.length} markierte Positionen`
                         } (es wird nichts stillschweigend angenommen).`
                       : ''
                   }
                 </div>

                 <div class="receipt-review-actions">
                   <button type="button" class="btn btn-sm" data-action="add-receipt-item-row">+ Lebensmittel ergänzen</button>
                   <button
                     type="button"
                     id="receipt-import-btn"
                     class="btn btn-primary btn-sm"
                     data-action="confirm-receipt-import"
                     ${selectedCount === 0 || blockingRows.length > 0 ? 'disabled' : ''}
                   >
                     ${selectedCount === 1 ? '1 Lebensmittel in den Vorrat übernehmen' : `${selectedCount} Lebensmittel in den Vorrat übernehmen`}
                   </button>
                 </div>

                 <details class="ocr-raw-details">
                   <summary>Erkannten Belegtext prüfen / neu auslesen</summary>
                   <textarea
                     class="textarea receipt-raw-textarea"
                     rows="5"
                     data-action="edit-receipt-raw-text"
                     aria-label="Erkannter Kassenbeleg-Text"
                   >${escapeHtml(receiptScan.rawText)}</textarea>
                   <div style="margin-top:8px;">
                     <button type="button" class="btn btn-sm" data-action="reparse-receipt-text">${icon('refresh', 14)} Text neu auslesen</button>
                   </div>
                 </details>
               </div>`
            : ''
        }
      </div>
    `;
  }

  function renderInfoBtn(id, ariaLabel = 'Info anzeigen') {
    const open = openInfoIds.has(id);
    return `<button type="button" class="info-toggle-btn ${open ? 'active' : ''}" data-action="toggle-info-box" data-info-id="${escapeHtml(id)}" aria-expanded="${open ? 'true' : 'false'}" aria-controls="infobox-${escapeHtml(id)}" aria-label="${escapeHtml(ariaLabel)}" title="Info">${icon('info', 15)}</button>`;
  }

  function renderInfoBox(id, htmlContent) {
    if (!openInfoIds.has(id)) return '';
    return `<div id="infobox-${escapeHtml(id)}" class="info-box" role="note">${htmlContent}</div>`;
  }

  const mainEl = document.getElementById('main-content');
  const modalRoot = document.getElementById('modal-root');
  const toastRoot = document.getElementById('toast-root');
  const themeIconEl = document.getElementById('theme-icon');

  function showToast(message) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    toastRoot.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  function updateThemeIcon() {
    const dark = getTheme() === 'dark';
    themeIconEl.innerHTML = dark
      ? `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`
      : `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
  }

  function syncNav() {
    const state = getState();
    const { alerts } = computePlanStockForecast(getAllRecipes(), state.currentPlan, state.stock || []);
    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === activeTab);
      if (btn.dataset.tab === 'stock') {
        let badge = btn.querySelector('.nav-alert-badge');
        if (alerts.length > 0) {
          if (!badge) {
            badge = document.createElement('span');
            badge.className = 'nav-alert-badge tabular';
            btn.appendChild(badge);
          }
          badge.textContent = String(alerts.length);
        } else if (badge) {
          badge.remove();
        }
      }
    });
  }

  function isAppleDevice() {
    try {
      const ua = navigator.userAgent || '';
      const platform = navigator.platform || '';
      return /iPad|iPhone|iPod|Macintosh|Mac OS X/i.test(ua) || (/Mac/i.test(platform) && navigator.maxTouchPoints > 1);
    } catch {
      return false;
    }
  }

  function setTab(tab) {
    if (!VALID_TABS.has(tab)) return;
    activeTab = tab;
    persistActiveTab(tab);
    syncNav();
    render();
    window.scrollTo(0, 0);
  }

  function openModal(next) {
    modalState = next;
    renderModal();
  }

  function closeModal() {
    modalState = null;
    modalRoot.innerHTML = '';
  }

  const TUTORIAL_STEPS = [
    {
      kicker: 'Schritt 1 von 5',
      iconName: 'calendar',
      title: 'Mittag, Abend & Portionen planen',
      body: 'Markiere pro Wochentag, wann du mittags oder abends kochst, zu Hause isst und Reste zur Arbeit mitnimmst. Portionen lassen sich für jede aktive Mahlzeit individuell anpassen.'
    },
    {
      kicker: 'Schritt 2 von 5',
      iconName: 'cook',
      title: 'Exakter Vorrat & Bestands-Warnungen',
      body: 'Im Tab «Vorrat» pflegst du deinen genauen Bestand (z. B. 6 Stk. Eier, 500 g Pasta). Der Menüplan zeigt dir vorausschauend, was übrig bleibt, und warnt sofort, wenn etwas knapp oder leer wird.'
    },
    {
      kicker: 'Schritt 3 von 5',
      iconName: 'refresh',
      title: 'Neu würfeln, Beilagen & Reste-Ideen',
      body: 'Würfle einzelne Menüs oder den ganzen Plan neu, wähle zu jedem Gericht eine Stärke- und Gemüse-Beilage und hake gekochte Gerichte mit «Gekocht ✓» ab — verbrauchte Zutaten werden exakt vom Vorrat abgezogen.'
    },
    {
      kicker: 'Schritt 4 von 5',
      iconName: 'check',
      title: 'Einkaufsliste für iOS & Android',
      body: 'Fehlende Mengen werden automatisch berechnet, nach Abteilungen sortiert und lassen sich an Apple Erinnerungen oder Android-Apps (Google Keep, Bring!, Todoist) senden — und nach dem Einkauf direkt in den Vorrat übernehmen.'
    },
    {
      kicker: 'Schritt 5 von 5',
      iconName: 'star',
      title: '7 Schweizer Rezept-Datenbanken',
      body: 'In den Einstellungen wählst du aus 2\'500 verifizierten Rezepten von Betty Bossi, Schweizer Fleisch, Swissmilk, Fooby, Mein Tiptopf, GaultMillau und Guide MICHELIN. Alles bleibt kostenlos, ohne Login und lokal auf deinem Gerät.'
    }
  ];

  let tutorialRoot = null;
  function ensureTutorialRoot() {
    if (!tutorialRoot) {
      tutorialRoot = document.getElementById('tutorial-root');
      if (!tutorialRoot) {
        tutorialRoot = document.createElement('div');
        tutorialRoot.id = 'tutorial-root';
        document.body.appendChild(tutorialRoot);
      }
    }
    return tutorialRoot;
  }

  function getShareTourUrl() {
    try {
      if (typeof window !== 'undefined' && window.location && window.location.protocol.startsWith('http')) {
        const base = `${window.location.origin}${window.location.pathname}`;
        return `${base}?tour=1`;
      }
    } catch {
      // Fallback unten
    }
    return 'https://therealgieri.github.io/menuplan/?tour=1';
  }

  function clearTourQueryParam() {
    try {
      if (typeof window !== 'undefined' && window.history && window.location.search) {
        const params = new URLSearchParams(window.location.search);
        if (params.has('tour') || params.has('tutorial') || params.has('demo')) {
          params.delete('tour');
          params.delete('tutorial');
          params.delete('demo');
          const nextSearch = params.toString();
          const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash || ''}`;
          window.history.replaceState({}, '', cleanUrl);
        }
      }
    } catch {
      // optional
    }
  }

  function openTutorial(startIdx = 0) {
    tutorialStep = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, Number(startIdx) || 0));
    renderTutorial();
  }

  function closeTutorial() {
    tutorialStep = null;
    clearTourQueryParam();
    if (tutorialRoot) tutorialRoot.innerHTML = '';
  }

  function renderTutorial() {
    const root = ensureTutorialRoot();
    if (tutorialStep === null) {
      root.innerHTML = '';
      return;
    }
    const step = TUTORIAL_STEPS[tutorialStep];
    const isLast = tutorialStep === TUTORIAL_STEPS.length - 1;
    const pct = Math.round(((tutorialStep + 1) / TUTORIAL_STEPS.length) * 100);

    root.innerHTML = `
      <div class="tutorial-backdrop" data-action="tutorial-backdrop">
        <div class="tutorial-card" role="dialog" aria-modal="true" aria-label="Kurze Einführung">
          <div class="tutorial-top">
            <span class="kicker kicker-coral" style="margin:0;">${escapeHtml(step.kicker)}</span>
            <button type="button" class="btn btn-ghost btn-sm" data-action="tutorial-close">Überspringen</button>
          </div>

          <div class="progress-track" style="margin:10px 0 18px;">
            <div class="progress-fill" style="width:${pct}%;"></div>
          </div>

          <div class="tutorial-icon-badge">
            ${icon(step.iconName, 26)}
          </div>

          <h2 class="tutorial-title">${escapeHtml(step.title)}</h2>
          <p class="tutorial-body">${escapeHtml(step.body)}</p>

          <div class="tutorial-dots" aria-hidden="true">
            ${TUTORIAL_STEPS.map(
              (_, idx) => `<button type="button" class="tutorial-dot ${idx === tutorialStep ? 'active' : ''}" data-action="tutorial-goto" data-idx="${idx}" aria-label="Schritt ${idx + 1}"></button>`
            ).join('')}
          </div>

          <div class="tutorial-actions">
            <button type="button" class="btn" data-action="tutorial-prev" ${tutorialStep === 0 ? 'disabled' : ''}>
              ← Zurück
            </button>
            <button type="button" class="btn btn-primary" data-action="${isLast ? 'tutorial-finish' : 'tutorial-next'}">
              ${isLast ? 'Jetzt loslegen' : 'Weiter →'}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function checkInitialTourParam() {
    try {
      if (typeof window === 'undefined' || !window.location) return;
      const params = new URLSearchParams(window.location.search);
      if (params.has('tour') || params.has('tutorial') || params.has('demo')) {
        openTutorial(0);
      }
    } catch {
      // optional
    }
  }

  // ==================== VIEWS ====================

  function getMealLabel(meal) {
    return meal === 'lunch' ? 'Mittag' : 'Abend';
  }

  function renderWeekScheduleMatrix(state, { showPortionSteppers = true } = {}) {
    const { planInput, setup } = state;
    const schedule = resolveWeekSchedule(planInput);
    const portionsPerMeal = Math.max(
      1,
      Math.min(12, Number(planInput.portionsPerMeal || setup.defaultPortions || 2))
    );
    const workPortionsPerDay = Math.max(1, Math.min(8, Number(planInput.workPortionsPerDay || 1)));
    const summary = computeCookingSessions(schedule, {
      portionsPerMeal,
      workPortionsPerDay
    });

    const cookLunchCount = WEEKDAYS.filter((w) => schedule[w.id].cookLunch).length;
    const cookDinnerCount = WEEKDAYS.filter((w) => schedule[w.id].cookDinner).length;
    const eatLunchCount = WEEKDAYS.filter((w) => schedule[w.id].eatLunch).length;
    const eatDinnerCount = WEEKDAYS.filter((w) => schedule[w.id].eatDinner).length;
    const workCount = WEEKDAYS.filter((w) => schedule[w.id].workLeftover).length;
    const cookCount = summary.sessions.length;

    const groups = [
      {
        icon: icon('cook', 15),
        title: 'Kochen',
        totalCount: cookCount,
        unit: cookCount === 1 ? 'Mal' : 'Mal',
        rows: [
          { field: 'cookLunch', subLabel: 'Mittag', chipClass: 'day-chip-cook', count: cookLunchCount },
          { field: 'cookDinner', subLabel: 'Abend', chipClass: 'day-chip-cook', count: cookDinnerCount }
        ]
      },
      {
        icon: icon('eat', 15),
        title: 'Essen zu Hause',
        totalCount: eatLunchCount + eatDinnerCount,
        unit: eatLunchCount + eatDinnerCount === 1 ? 'Mahlzeit' : 'Mahlzeiten',
        rows: [
          { field: 'eatLunch', subLabel: 'Mittag', chipClass: 'day-chip-eat', count: eatLunchCount },
          { field: 'eatDinner', subLabel: 'Abend', chipClass: 'day-chip-eat', count: eatDinnerCount }
        ]
      },
      {
        icon: icon('work', 15),
        title: 'Reste zur Arbeit',
        hint: 'Gesperrt, wenn am selben Mittag zu Hause gekocht oder gegessen wird',
        totalCount: workCount,
        unit: workCount === 1 ? 'Tag' : 'Tage',
        rows: [
          { field: 'workLeftover', subLabel: 'Mittag', chipClass: 'day-chip-work', count: workCount }
        ]
      }
    ];

    const cookSessionLabels = summary.sessions
      .map((s) => `${getWeekdayShort(s.cookDay)} ${getMealLabel(s.meal)}`)
      .join(', ');

    return `
      ${
        showPortionSteppers
          ? `<div class="grid-2" style="margin-bottom:16px;">
              <div class="stepper-box">
                <div class="stepper-label">
                  <strong>Standard Essen zu Hause</strong>
                  <small>Portionen pro Mahlzeit (unten pro Tag anpassbar)</small>
                </div>
                <div class="stepper">
                  <button type="button" class="stepper-btn" data-action="step-portions-per-meal" data-delta="-1" aria-label="Weniger Standard-Portionen">−</button>
                  <span class="stepper-value tabular">${portionsPerMeal}</span>
                  <button type="button" class="stepper-btn" data-action="step-portions-per-meal" data-delta="1" aria-label="Mehr Standard-Portionen">+</button>
                </div>
              </div>
              <div class="stepper-box">
                <div class="stepper-label">
                  <strong>Standard Reste Arbeit</strong>
                  <small>Portionen pro Arbeitstag (unten anpassbar)</small>
                </div>
                <div class="stepper">
                  <button type="button" class="stepper-btn" data-action="step-work-portions" data-delta="-1" aria-label="Weniger Standard-Arbeitsportionen">−</button>
                  <span class="stepper-value tabular">${workPortionsPerDay}</span>
                  <button type="button" class="stepper-btn" data-action="step-work-portions" data-delta="1" aria-label="Mehr Standard-Arbeitsportionen">+</button>
                </div>
              </div>
            </div>`
          : ''
      }

      <div class="week-matrix">
        ${groups
          .map(
            (grp) => `
            <div class="week-matrix-group">
              <div class="week-matrix-head">
                <span class="week-matrix-label">${grp.icon} <strong>${grp.title}</strong>${grp.hint ? ` <small>${grp.hint}</small>` : ''}</span>
                <span class="chip chip-sm tabular">${grp.totalCount} ${grp.unit}</span>
              </div>
              <div class="week-matrix-subrows">
                ${grp.rows
                  .map(
                    (row) => `
                    <div class="week-matrix-subrow">
                      <span class="week-subrow-tag">${row.subLabel}</span>
                      <div class="day-chips">
                        ${WEEKDAYS.map((d) => {
                          const dayCfg = schedule[d.id];
                          const blocked = row.field === 'workLeftover' && isWorkLeftoverBlockedForDay(dayCfg);
                          const active = !blocked && Boolean(dayCfg[row.field]);
                          return `
                            <button
                              type="button"
                              class="day-chip ${row.chipClass} ${active ? 'selected' : ''} ${blocked ? 'day-chip-disabled' : ''}"
                              data-action="toggle-schedule-cell"
                              data-day="${d.id}"
                              data-field="${row.field}"
                              aria-pressed="${active ? 'true' : 'false'}"
                              aria-disabled="${blocked ? 'true' : 'false'}"
                              ${blocked ? 'disabled' : ''}
                              title="${blocked ? `${d.label} Mittag wird zu Hause gekocht/gegessen — Reste zur Arbeit nicht aktivierbar` : `${d.label} ${row.subLabel}: ${grp.title}`}"
                              aria-label="${d.label} ${row.subLabel}: ${grp.title}"
                            >
                              ${d.short}
                            </button>
                          `;
                        }).join('')}
                      </div>
                    </div>
                  `
                  )
                  .join('')}
              </div>
            </div>
          `
          )
          .join('')}
      </div>

      ${
        summary.sessions.length > 0
          ? `<div class="cook-plan-preview">
              <div class="cook-plan-preview-head">
                <span>Aktive Mahlzeiten & Portionen pro Tag</span>
                <span class="tabular">
                  <strong>${summary.totalBasePortions} Basis</strong>${summary.totalExtraPortions > 0 ? ` + <strong>${summary.totalExtraPortions} Extra</strong>` : ''} = <strong>${summary.totalPortions} Port.</strong>
                </span>
              </div>
              ${summary.sessions
                .map((s) => {
                  const mealRows = [
                    ...(s.eatMeals || []).map((m) => ({
                      day: m.day,
                      meal: m.meal,
                      label: `${getWeekdayShort(m.day)} ${getMealLabel(m.meal)}`,
                      kind: 'Essen zu Hause',
                      portions: m.portions,
                      isCustom:
                        (m.meal === 'lunch' ? schedule[m.day].lunchPortions : schedule[m.day].dinnerPortions) !== null,
                      unitShort: 'Port.'
                    })),
                    ...(s.workMeals || []).map((m) => ({
                      day: m.day,
                      meal: 'work',
                      label: `${getWeekdayShort(m.day)} Mittag`,
                      kind: 'Reste Arbeit',
                      portions: m.portions,
                      isCustom: schedule[m.day].workPortions !== null,
                      unitShort: 'Port.'
                    }))
                  ];

                  return `
                    <div class="cook-session-card ${s.isPrepAhead ? 'prep-ahead' : ''}">
                      <div class="cook-session-top">
                        <div class="cook-session-info">
                          <strong>
                            ${
                              s.isPrepAhead
                                ? `${icon('moon', 14)} ${getWeekdayLabel(s.cookDay)} ${getMealLabel(s.meal)} (Vorkochen)`
                                : `${icon('cook', 14)} ${getWeekdayLabel(s.cookDay)} ${getMealLabel(s.meal)} kochen`
                            }
                          </strong>
                          ${
                            mealRows.length === 0
                              ? `<small>Standard-Basis ${s.basePortions} Port. (markiere Essens-/Arbeitstage oben)</small>`
                              : ''
                          }
                        </div>
                        <div class="cook-session-right">
                          <div class="session-extra-control" aria-label="Extra-Portionen für ${getWeekdayLabel(s.cookDay)} ${getMealLabel(s.meal)}">
                            <span class="session-extra-label">Extra</span>
                            <div class="stepper">
                              <button type="button" class="stepper-btn stepper-btn-xs" data-action="step-session-extra" data-day="${s.cookDay}" data-meal="${s.meal}" data-delta="-1" aria-label="Weniger Extra-Portionen" ${s.extraPortions <= 0 ? 'disabled' : ''}>−</button>
                              <span class="stepper-value tabular session-extra-val">${s.extraPortions}</span>
                              <button type="button" class="stepper-btn stepper-btn-xs" data-action="step-session-extra" data-day="${s.cookDay}" data-meal="${s.meal}" data-delta="1" aria-label="Mehr Extra-Portionen">+</button>
                            </div>
                          </div>
                          <span class="chip chip-sm tabular ${s.extraPortions > 0 ? 'chip-ok' : ''}">
                            <strong>${s.totalPortions} Port.</strong>
                          </span>
                        </div>
                      </div>
                      ${
                        mealRows.length > 0
                          ? `<div class="session-meals-list">
                              ${mealRows
                                .map(
                                  (m) => `
                                  <div class="session-meal-item">
                                    <span class="session-meal-name">
                                      <strong>${m.label}</strong>
                                      <small>${m.kind}</small>
                                    </span>
                                    <div class="session-meal-stepper">
                                      <div class="stepper">
                                        <button type="button" class="stepper-btn stepper-btn-xs" data-action="step-meal-portions" data-day="${m.day}" data-meal="${m.meal}" data-delta="-1" aria-label="Weniger für ${m.label}" ${m.portions <= 1 ? 'disabled' : ''}>−</button>
                                        <span class="stepper-value tabular session-meal-val ${m.isCustom ? 'is-custom' : ''}">${m.portions}</span>
                                        <button type="button" class="stepper-btn stepper-btn-xs" data-action="step-meal-portions" data-day="${m.day}" data-meal="${m.meal}" data-delta="1" aria-label="Mehr für ${m.label}">+</button>
                                      </div>
                                      <span class="session-meal-unit">${m.unitShort}</span>
                                    </div>
                                  </div>
                                `
                                )
                                .join('')}
                            </div>`
                          : ''
                      }
                    </div>
                  `;
                })
                .join('')}
            </div>`
          : `<div class="notice-box" style="margin-top:12px;margin-bottom:0;">
              Markiere oben mindestens 1 Termin bei <strong>${icon('cook', 14)} Kochen</strong> (Mittag oder Abend), damit dein Menüplan erstellt werden kann.
            </div>`
      }

      ${
        summary.unassignedEatMeals.length > 0 || summary.unassignedWorkDays.length > 0
          ? `<div class="notice-box" style="margin-top:10px;margin-bottom:0;">
              <ul>
                ${
                  summary.unassignedEatMeals.length > 0
                    ? `<li>Für <strong>Essen</strong> (${summary.unassignedEatMeals.map((m) => `${getWeekdayShort(m.day)} ${getMealLabel(m.meal)}`).join(', ')}) ist noch keine Kochsession davor markiert.</li>`
                    : ''
                }
                ${
                  summary.unassignedWorkDays.length > 0
                    ? `<li>Für <strong>Reste zur Arbeit</strong> (${summary.unassignedWorkDays.map(getWeekdayShort).join(', ')}) gibt es keine frühere Kochsession (z. B. am Vortag oder Sonntag kochen).</li>`
                    : ''
                }
              </ul>
            </div>`
          : ''
      }

      ${
        showPortionSteppers && cookCount > 0
          ? `<div class="helper-banner tabular" style="margin-top:12px;">
              <span>${icon('calendar', 16)}</span>
              <span><strong>${cookCount} ${cookCount === 1 ? 'Kochsession' : 'Kochsessions'}</strong> (${escapeHtml(cookSessionLabels)}) = <strong>${cookCount} ${cookCount === 1 ? 'Hauptgericht' : 'Hauptgerichte'}</strong> · <strong>${summary.totalPortions} Portionen</strong> total (${summary.totalHomePortions}× Essen${summary.totalWorkPortions > 0 ? ` · <strong>${summary.totalWorkPortions}× Arbeit</strong>` : ''}${summary.totalExtraPortions > 0 ? ` · <strong>+${summary.totalExtraPortions} Extra</strong>` : ''}).</span>
            </div>`
          : ''
      }
    `;
  }

  function renderPlannerView(state) {
    const { planInput, setup } = state;
    const store = getStore(planInput.store);
    const schedule = resolveWeekSchedule(planInput);
    const portionsPerMeal = Math.max(
      1,
      Math.min(12, Number(planInput.portionsPerMeal || setup.defaultPortions || 2))
    );
    const workPortionsPerDay = Math.max(1, Math.min(8, Number(planInput.workPortionsPerDay || 1)));
    const sessionSummary = computeCookingSessions(schedule, {
      portionsPerMeal,
      workPortionsPerDay
    });
    const cookCount = sessionSummary.sessions.length;
    const cookDaysShort = sessionSummary.sessions
      .map((s) => `${getWeekdayShort(s.cookDay)} ${getMealLabel(s.meal)}`)
      .join(', ');
    const pantry = planInput.pantry || [];
    const activeTargetCount = CATEGORIES.filter((c) => Number(planInput.targets[c.id] || 0) > 0).length;
    const isFirstVisit = !setup.completed;
    const showAppliancesGrid = appliancesExpanded !== null ? appliancesExpanded : isFirstVisit;
    const activeApplianceNames = APPLIANCES.filter((a) => setup.appliances.includes(a.id)).map((a) =>
      a.label.split(' (')[0]
    );

    return `
      <div class="page-intro">
        <span class="kicker">${isFirstVisit ? 'Menüplan Schweiz · Schnellstart' : 'Wochenplanung'}</span>
        <h1>Woche planen</h1>
        <p>Lege deine Kochtage, vorhandenen Lebensmittel, dein Budget und deine Essenswünsche fest — dein persönlicher Wochenplan und die Einkaufsliste entstehen in einem Schritt.</p>
      </div>

      ${
        isFirstVisit
          ? `<div class="welcome-banner">
              <div class="welcome-banner-body">
                <strong>Neu hier? Alles in 4 logischen Schritten — ohne Login.</strong>
                <span>Markiere unten deine Tage, gib vorhandene Lebensmittel an, prüfe kurz deine Küchengeräte und erstelle direkt deinen ersten Menüplan. Alles bleibt lokal auf deinem Gerät.</span>
              </div>
              <div class="welcome-banner-actions">
                <button type="button" class="btn btn-sm btn-link" data-action="open-tutorial">Kurze Einführung</button>
                <button type="button" class="btn btn-sm" data-action="go-pantry-finder">Einzelrezept aus Vorräten</button>
                <button type="button" class="icon-btn welcome-dismiss-btn" data-action="dismiss-welcome" aria-label="Hinweis ausblenden" title="Hinweis ausblenden">×</button>
              </div>
            </div>`
          : ''
      }

      <nav class="planner-steps-nav" aria-label="Planungsschritte">
        <button type="button" class="planner-step-pill" data-action="scroll-step" data-target="step-schedule">
          <span class="planner-step-num">1</span>
          <span class="planner-step-text">
            <strong>Kochtage</strong>
            <small class="tabular">${cookCount > 0 ? `${cookCount} ${cookCount === 1 ? 'Tag' : 'Tage'} · ${sessionSummary.totalPortions} Port.` : 'Noch offen'}</small>
          </span>
        </button>
        <button type="button" class="planner-step-pill ${pantry.length > 0 ? 'has-value' : ''}" data-action="scroll-step" data-target="step-pantry">
          <span class="planner-step-num">2</span>
          <span class="planner-step-text">
            <strong>Vorräte</strong>
            <small class="tabular">${pantry.length > 0 ? `${pantry.length} zu Hause` : 'Optional'}</small>
          </span>
        </button>
        <button type="button" class="planner-step-pill" data-action="scroll-step" data-target="step-kitchen">
          <span class="planner-step-num">3</span>
          <span class="planner-step-text">
            <strong>Küche & Budget</strong>
            <small class="tabular">${Number(planInput.budgetChf) > 0 ? `CHF ${planInput.budgetChf}` : 'Offen'} · ${setup.appliances.length} Geräte</small>
          </span>
        </button>
        <button type="button" class="planner-step-pill ${activeTargetCount > 0 ? 'has-value' : ''}" data-action="scroll-step" data-target="step-targets">
          <span class="planner-step-num">4</span>
          <span class="planner-step-text">
            <strong>Wünsche</strong>
            <small class="tabular" id="step-targets-pill-summary">${activeTargetCount > 0 ? `${activeTargetCount} ${activeTargetCount === 1 ? 'Priorität' : 'Prioritäten'}` : 'Auto-Mix'}</small>
          </span>
        </button>
      </nav>

      <div id="step-schedule" class="card planner-step-card">
        <span class="kicker">Schritt 1 von 4</span>
        <div class="card-title-row">
          <h2 class="card-title">Wochentage & Portionen</h2>
          ${renderInfoBtn('step-schedule', 'Info zu Wochentage & Portionen')}
        </div>
        ${renderInfoBox(
          'step-schedule',
          'Markiere pro Wochentag, wann du mittags oder abends kochst, zu Hause isst und Reste zur Arbeit mitnimmst. Portionen lassen sich unten pro aktiver Mahlzeit anpassen.'
        )}
        ${renderWeekScheduleMatrix(state, { showPortionSteppers: true })}

        <div class="toggle-row leftover-toggle">
          <div class="toggle-title-row">
            <strong>${icon('recycle', 15)} Left-Over-Rezepte mitplanen</strong>
            ${renderInfoBtn('step-leftovers', 'Info zu Left-Over-Rezepten')}
          </div>
          <label class="switch" aria-label="Left-Over-Rezepte mitplanen">
            <input type="checkbox" data-action="toggle-leftovers" ${planInput.includeLeftovers ? 'checked' : ''} />
            <span class="slider"></span>
          </label>
        </div>
        ${renderInfoBox(
          'step-leftovers',
          'z. B. Risotto → Arancini am Folgekochtag (max. 3 Tage später, Grundzutat wird nicht doppelt gekauft)'
        )}
      </div>

      <div id="step-pantry" class="card planner-step-card">
        <div class="section-header" style="margin-bottom:10px;">
          <div>
            <span class="kicker">Schritt 2 von 4</span>
            <div class="card-title-row" style="margin-bottom:0;">
              <h2 class="card-title" style="margin-bottom:0;">Vorhandene Lebensmittel & Vorräte</h2>
              ${renderInfoBtn('step-pantry', 'Info zu Vorräten')}
            </div>
          </div>
          <div class="chip-row">
            <button type="button" class="btn btn-sm btn-link" data-action="go-tab" data-tab="stock">Bestand verwalten →</button>
            ${
              pantry.length >= 2
                ? `<button type="button" class="btn btn-sm btn-ghost" data-action="clear-pantry">Alle entfernen</button>`
                : ''
            }
          </div>
        </div>
        ${renderInfoBox(
          'step-pantry',
          'Synchronisiert mit deinem Tab «Vorrat» — vorhandene Mengen werden automatisch von der Einkaufsliste abgezogen.'
        )}

        <form class="inline-form" data-action="add-pantry-form">
          <input id="pantry-input" class="input" type="text" placeholder="z. B. Eier, Rahm, Kartoffeln, Pasta (mit Komma trennbar)" />
          <button type="submit" class="btn btn-primary btn-sm">Hinzufügen</button>
        </form>

        ${
          pantry.length > 0
            ? `<div class="tag-list">
                ${pantry
                  .map((tag) => {
                    const stk = (state.stock || []).find((s) => s.name.toLowerCase() === tag.toLowerCase());
                    const qtyText = stk ? ` · ${formatStockAmount(stk.amount, stk.unit)}` : '';
                    return `<span class="tag-item">${escapeHtml(tag)}${qtyText ? `<small class="tag-qty tabular">${escapeHtml(qtyText)}</small>` : ''} <button type="button" class="tag-remove" data-action="remove-pantry" data-tag="${escapeHtml(tag)}" aria-label="Entfernen">×</button></span>`;
                  })
                  .join('')}
              </div>`
            : `<p class="muted-note">Noch keine vorhandenen Lebensmittel erfasst — tippe oben etwas ein, wähle unten aus oder verwalte genaue Mengen im Tab «Vorrat».</p>`
        }

        <div class="divider"></div>
        <div style="font-size:0.8rem;color:var(--ink-muted);margin-bottom:10px;font-weight:600;">Schnell auswählen:</div>
        ${renderPantryQuickAddGroups(pantry, pantryQuickTab)}

        <label class="toggle-row">
          <div>
            <strong>«Aus Vorräten kochen»-Modus</strong>
            <small>Priorisiert Gerichte, die möglichst viele deiner vorhandenen Lebensmittel verwerten</small>
          </div>
          <span class="switch">
            <input type="checkbox" data-action="toggle-pantry-mode" ${planInput.pantryMode ? 'checked' : ''} />
            <span class="slider"></span>
          </span>
        </label>

        <div class="pantry-single-hint">
          <span>Willst du keinen ganzen Wochenplan, sondern nur ein einzelnes Gericht aus diesen Zutaten?</span>
          <button type="button" class="btn btn-sm btn-text-link" data-action="go-pantry-finder">Einzelrezept aus Vorräten finden →</button>
        </div>
      </div>

      <div id="step-kitchen" class="card planner-step-card">
        <span class="kicker">Schritt 3 von 4</span>
        <div class="card-title-row">
          <h2 class="card-title">Budget, Laden & Küchengeräte</h2>
          ${renderInfoBtn('step-kitchen', 'Info zu Budget & Laden')}
        </div>
        ${renderInfoBox(
          'step-kitchen',
          `Wochenbudget in CHF für reine Zukäufe (exkl. vorhandener Lebensmittel) · Preisbasis: ${renderPriceSourceLink()}.`
        )}
        <div class="grid-2">
          <div class="field">
            <label for="budget-input">Wochenbudget in CHF</label>
            <input id="budget-input" type="number" min="0" max="1000" step="5" class="input tabular" value="${planInput.budgetChf}" data-action="set-budget" />
          </div>
          <div class="field">
            <label for="store-select">Bevorzugter Laden</label>
            <select id="store-select" class="select" data-action="set-store">
              ${STORES.map(
                (s) => `<option value="${s.id}" ${planInput.store === s.id ? 'selected' : ''}>${escapeHtml(s.label)} (${escapeHtml(s.note)})</option>`
              ).join('')}
            </select>
          </div>
        </div>

        <div class="divider"></div>

        <div class="kitchen-inline-section">
          <div class="kitchen-inline-head">
            <div>
              <strong>Deine Küchengeräte <span class="tabular">(${setup.appliances.length} aktiv)</span></strong>
              <small>${activeApplianceNames.length > 0 ? escapeHtml(activeApplianceNames.join(', ')) : 'Keine Einschränkung — alle Rezepte werden gezeigt'}</small>
            </div>
            <button type="button" class="btn btn-sm" data-action="toggle-appliances-panel">
              ${showAppliancesGrid ? 'Zuklappen' : 'Anpassen'}
            </button>
          </div>
          ${
            showAppliancesGrid
              ? `<div class="appliance-grid" style="margin-top:14px;">
                  ${APPLIANCES.map(
                    (a) => `
                    <button type="button" class="appliance-tile ${setup.appliances.includes(a.id) ? 'selected' : ''}" data-action="toggle-setup-appliance" data-id="${a.id}">
                      <strong>${setup.appliances.includes(a.id) ? '✓ ' : ''}${escapeHtml(a.label)}</strong>
                      <span>${escapeHtml(a.hint)}</span>
                    </button>`
                  ).join('')}
                </div>`
              : ''
          }
        </div>
      </div>

      <div id="step-targets" class="card planner-step-card">
        <div class="section-header" style="margin-bottom:10px;">
          <div>
            <span class="kicker">Schritt 4 von 4</span>
            <div class="card-title-row" style="margin-bottom:0;">
              <h2 class="card-title" style="margin-bottom:0;">Essenswünsche gewichten</h2>
              ${renderInfoBtn('step-targets', 'Info zu Essenswünschen')}
            </div>
          </div>
          ${activeTargetCount > 0 ? `<button type="button" class="btn btn-sm btn-ghost" data-action="reset-targets">Alle Egal</button>` : ''}
        </div>
        ${renderInfoBox(
          'step-targets',
          'Optional: Schiebe pro Kategorie von <strong>Egal</strong> bis <strong>Viel</strong> — je höher, desto stärker bevorzugt der Planer diese Richtung. Bleibt alles auf Egal, entsteht ein ausgewogener Saison-Mix.'
        )}
        <div class="target-slider-list">
          ${CATEGORIES.map((cat) => {
            const val = Math.min(3, Math.max(0, Math.round(Number(planInput.targets[cat.id] || 0))));
            const levelLabel = TARGET_PRIORITY_LABELS[val] || 'Egal';
            const pct = Math.round((val / 3) * 100);
            return `
              <div class="target-slider-row ${val > 0 ? 'active' : ''}" data-target-row="${cat.id}">
                <div class="target-slider-head">
                  <label class="target-slider-name" for="target-slider-${cat.id}">${escapeHtml(cat.label)}</label>
                  <span class="target-slider-badge ${val > 0 ? 'is-set' : ''}" data-target-label="${cat.id}">${escapeHtml(levelLabel)}</span>
                </div>
                <input
                  id="target-slider-${cat.id}"
                  type="range"
                  min="0"
                  max="3"
                  step="1"
                  value="${val}"
                  style="--slider-pct:${pct}%;"
                  class="target-slider"
                  data-action="set-target-priority"
                  data-id="${cat.id}"
                  aria-label="${escapeHtml(cat.label)} Priorität"
                  aria-valuetext="${escapeHtml(levelLabel)}"
                />
                <div class="target-slider-scale" aria-hidden="true">
                  <span>Egal</span>
                  <span>Wenig</span>
                  <span>Mittel</span>
                  <span>Viel</span>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="plan-summary-bar tabular">
          <div class="plan-summary-item">
            <small>Kochtage</small>
            <strong>${cookCount > 0 ? `${cookCount} (${escapeHtml(cookDaysShort)}) · ${sessionSummary.totalPortions} Port.` : 'Mind. 1 Tag wählen'}</strong>
          </div>
          <div class="plan-summary-item">
            <small>Vorhandene Lebensmittel</small>
            <strong>${pantry.length > 0 ? `${pantry.length} erfasst${planInput.pantryMode ? ' · Vorrats-Modus' : ''}` : 'Keine angegeben'}</strong>
          </div>
          <div class="plan-summary-item">
            <small>Budget & Laden</small>
            <strong>${Number(planInput.budgetChf) > 0 ? `CHF ${planInput.budgetChf}` : 'Offen'} · ${escapeHtml(store.label)}</strong>
          </div>
        </div>

        <div class="sticky-cta">
          <button type="button" class="btn btn-primary btn-block" data-action="generate-plan">
            Menüplan erstellen
          </button>
        </div>

        ${
          isFirstVisit
            ? `<p class="muted-note" style="text-align:center;">
                100 % kostenlos, kein Login, keine Cookies. Alle Angaben bleiben lokal auf deinem Gerät und lassen sich jederzeit anpassen.
              </p>`
            : ''
        }
      </div>
    `;
  }

  function renderPlanView(state) {
    const plan = state.currentPlan;
    const allRecipes = getAllRecipes();

    if (!plan || !plan.entries || plan.entries.length === 0) {
      return `
        <div class="card empty-state">
          <h2>Noch kein Menüplan vorhanden</h2>
          <p>Lege im Planer deine Kochtage, Zählwerte, Vorräte und dein Wochenbudget fest.</p>
          <button type="button" class="btn btn-primary" data-action="go-tab" data-tab="planner">Zum Planer</button>
        </div>
      `;
    }

    const resolvedEntries = plan.entries
      .map((entry) => ({
        entry,
        recipe: allRecipes.find((r) => r.id === entry.recipeId)
      }))
      .filter((item) => item.recipe);

    const season = getCurrentSeason();
    const store = getStore(plan.store);
    const stockForecast = computePlanStockForecast(allRecipes, plan, state.stock || []);
    const evaluatedMap = new Map();
    for (const { entry, recipe } of resolvedEntries) {
      const info = evaluateRecipeCost(
        recipe,
        entry.portions,
        plan.store,
        state.planInput.pantry,
        entry.sideId || null,
        entry.vegSideId || null
      );
      evaluatedMap.set(entry.entryId, info);
    }

    // Nach Wochentag-Reihenfolge gruppieren
    const orderedDayIds = WEEKDAYS.map((w) => w.id).filter((id) =>
      resolvedEntries.some((x) => x.entry.day === id)
    );

    return `
      <div class="page-intro">
        <h1>Dein Menüplan</h1>
        <p>Saison: ${escapeHtml(season.label)} · ${escapeHtml(store.label)}-Richtpreise (Basis: ${renderPriceSourceLink()}) · ${plan.pantryMode ? 'Vorrats-Modus aktiv · ' : ''}Alle Korrekturen werden sofort gespeichert.</p>
      </div>

      ${
        stockForecast.alerts.length > 0
          ? `<div class="card stock-alert-card">
              <div class="stock-alert-head">
                <strong>${icon('alert', 16)} Vorrats-Hinweis (${stockForecast.alerts.length})</strong>
                <button type="button" class="btn btn-sm btn-link" data-action="go-tab" data-tab="stock">Vorrat öffnen →</button>
              </div>
              <ul class="stock-alert-list">
                ${stockForecast.alerts
                  .slice(0, 4)
                  .map((a) => `<li>${escapeHtml(a.message)}</li>`)
                  .join('')}
              </ul>
              ${
                stockForecast.alerts.length > 4
                  ? `<div style="font-size:0.78rem;color:var(--ink-muted);margin-top:6px;">+ ${stockForecast.alerts.length - 4} weitere im Tab «Vorrat»</div>`
                  : ''
              }
            </div>`
          : ''
      }

      <div class="card">
        ${
          plan.notices && plan.notices.length > 0
            ? `<div class="notice-box"><ul>${plan.notices.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}</ul></div>`
            : ''
        }

        <div class="chip-row">
          <button type="button" class="btn btn-primary btn-sm" data-action="go-tab" data-tab="shopping">Zur Einkaufsliste →</button>
          <button type="button" class="btn btn-sm" data-action="export-plan-pdf">${icon('pdf', 14)} Als PDF exportieren</button>
          <button type="button" class="btn btn-sm" data-action="reroll-plan">${icon('refresh', 14)} Neu würfeln</button>
          <button type="button" class="btn btn-sm" data-action="open-add-to-plan">+ Gericht hinzufügen</button>
          <button type="button" class="btn btn-sm btn-ghost" data-action="go-tab" data-tab="planner">Eingaben ändern</button>
        </div>
      </div>

      ${orderedDayIds
        .map((dayId) => {
          const items = resolvedEntries
            .filter((x) => x.entry.day === dayId)
            .sort((a, b) => (a.entry.meal === 'lunch' ? 0 : 1) - (b.entry.meal === 'lunch' ? 0 : 1));
          const allPrepAhead = items.length > 0 && items.every((x) => x.entry.prepForNextDays);
          return `
            <h2 class="day-group-title">${getWeekdayLabel(dayId)}${allPrepAhead ? ' · Vorkochen' : ''}</h2>
            ${items
              .map(({ entry, recipe }) => {
                const info = evaluatedMap.get(entry.entryId);
                const side = getBasicSideById(entry.sideId);
                const vegSide = getVegSideById(entry.vegSideId);
                const seasonInfo = evaluateSeasonality(recipe, plan.seasonId || season.id);
                const src = getSource(recipe.source);
                const hasDirect = recipe.linkType === 'direct' && recipe.url;
                const linkUrl = recipe.url || src.homeUrl;
                const linkLabel = hasDirect
                  ? `Zum Rezept ↗`
                  : `Bei ${src.label} suchen ↗`;
                const noteOpen = openNoteEntryId === entry.entryId;
                const isCooked = Boolean(entry.cooked);
                const entryStockImpacts = stockForecast.entryImpacts[entry.entryId] || [];
                const cookedDeductions = Array.isArray(entry.stockDeductions) ? entry.stockDeductions : [];
                const parentEntry = entry.leftoverOfEntryId
                  ? resolvedEntries.find((x) => x.entry.entryId === entry.leftoverOfEntryId)
                  : null;
                const nextCookEntry = !recipe.isLeftover
                  ? findNextCookEntry(plan.entries, entry.entryId, 3)
                  : null;
                const nextNeedsWorkSafe =
                  nextCookEntry &&
                  (Number(nextCookEntry.workLunchPortions || 0) > 0 ||
                    (Array.isArray(nextCookEntry.workDays) && nextCookEntry.workDays.length > 0));
                const leftoverSuggestions =
                  !recipe.isLeftover &&
                  nextCookEntry &&
                  nextCookEntry.leftoverOfEntryId !== entry.entryId
                    ? getLeftoverSuggestionsForRecipe(allRecipes, recipe.id).filter(
                        (lo) =>
                          !resolvedEntries.some((x) => x.recipe.id === lo.id) &&
                          (!nextNeedsWorkSafe || !isSoupRecipe(lo))
                      )
                    : [];

                return `
                  <article class="meal-card ${recipe.isLeftover ? 'meal-card-leftover' : ''} ${isCooked ? 'meal-card-cooked' : ''}">
                    <div class="meal-top">
                      <div>
                        <div class="meal-schedule-badges">
                          ${
                            isCooked
                              ? `<div class="chip chip-sm chip-ok">✓ Gekocht</div>`
                              : ''
                          }
                          ${
                            recipe.isLeftover
                              ? `<div class="leftover-chip">${icon('recycle', 13)} Left-Over${parentEntry ? ` aus: ${escapeHtml(parentEntry.recipe.title)}` : recipe.leftoverBaseLabel ? ` (${escapeHtml(recipe.leftoverBaseLabel)}-Reste)` : ''}</div>`
                              : ''
                          }
                          ${
                            entry.meal
                              ? `<div class="chip chip-sm">${icon('cook', 12)} ${getMealLabel(entry.meal)}</div>`
                              : ''
                          }
                          ${
                            entry.prepForNextDays
                              ? `<div class="prep-ahead-chip">${icon('moon', 13)} Vorgekocht am ${getWeekdayLabel(entry.day)} ${getMealLabel(entry.meal)}</div>`
                              : ''
                          }
                          ${
                            Array.isArray(entry.eatMeals) && entry.eatMeals.length > 0
                              ? `<div class="eat-days-chip">${icon('eat', 13)} Essen: ${entry.eatMeals.map((m) => `${getWeekdayShort(m.day)} ${getMealLabel(m.meal)} (${m.portions})`).join(', ')}</div>`
                              : Array.isArray(entry.eatDays) && entry.eatDays.length > 0
                                ? `<div class="eat-days-chip">${icon('eat', 13)} Essen: ${entry.eatDays.map(getWeekdayShort).join(', ')}${entry.homePortions > 0 ? ` (${entry.homePortions} Port.)` : ''}</div>`
                                : ''
                          }
                          ${
                            entry.workLunchPortions > 0
                              ? Array.isArray(entry.workMeals) && entry.workMeals.length > 0
                                ? `<div class="work-lunch-chip">${icon('work', 13)} Arbeit Reste: ${entry.workMeals.map((m) => `${getWeekdayShort(m.day)} (${m.portions})`).join(', ')}</div>`
                                : Array.isArray(entry.workDays) && entry.workDays.length > 0
                                  ? `<div class="work-lunch-chip">${icon('work', 13)} Arbeit Reste: ${entry.workDays.map(getWeekdayShort).join(', ')} (${entry.workLunchPortions} Port.)</div>`
                                  : `<div class="work-lunch-chip">${icon('work', 13)} ${entry.workLunchPortions} Portion zur Arbeit (${getWeekdayLabel(getNextDayId(entry.day))}) · ${Math.max(0, entry.portions - entry.workLunchPortions)} zu Hause</div>`
                              : ''
                          }
                          ${
                            entry.extraPortions > 0
                              ? `<div class="extra-portions-chip">${icon('plus', 13)} +${entry.extraPortions} Extra (Gäste/Vorrat)</div>`
                              : ''
                          }
                        </div>
                        <h3 class="meal-title">${escapeHtml(recipe.title)}${side ? ` <span class="meal-title-side">+ ${escapeHtml(side.short)}</span>` : ''}${vegSide ? ` <span class="meal-title-side">+ ${escapeHtml(vegSide.short)}</span>` : ''}</h3>
                        <div class="meta-row">
                          <span class="source-badge"><span class="source-dot" style="background:${src.color};"></span>${escapeHtml(src.label)}</span>
                          <span class="pill tabular">${recipe.prepMinutes} Min.</span>
                          <span class="pill tabular">${entry.portions} Port.</span>
                          ${seasonInfo.status === 'seasonal' ? `<span class="chip chip-sm chip-ok">Saisonal</span>` : ''}
                          ${(recipe.categories || [])
                            .map((c) => `<span class="pill">${escapeHtml(getCategoryLabel(c))}</span>`)
                            .join('')}
                        </div>
                      </div>
                    </div>

                    <div class="side-dish-bar side-dish-rows">
                      <div class="side-dish-row">
                        <span class="side-dish-label">
                          ${
                            side
                              ? `${icon('plus', 13)} <strong>Beilage: ${escapeHtml(side.label)}</strong>${side.url ? ` <a href="${escapeHtml(side.url)}" target="_blank" rel="noopener noreferrer" style="font-size:0.78rem;">Mein Tiptopf ↗</a>` : ''} <small>(ca. ${side.prepMinutes} Min. · inkl. Einkaufsliste)</small>`
                              : `${icon('plus', 13)} <span>Beilage (optional)</span>`
                          }
                        </span>
                        <select class="select select-compact side-dish-select" data-action="change-entry-side" data-entry="${entry.entryId}" aria-label="Beilage für ${escapeHtml(recipe.title)} wählen">
                          <option value="" ${!entry.sideId ? 'selected' : ''}>Keine Beilage</option>
                          ${BASIC_SIDES.map(
                            (s) => `<option value="${s.id}" ${entry.sideId === s.id ? 'selected' : ''}>+ ${escapeHtml(s.label)}</option>`
                          ).join('')}
                        </select>
                      </div>
                      <div class="side-dish-row">
                        <span class="side-dish-label">
                          ${
                            vegSide
                              ? `${icon('leaf', 13)} <strong>Gemüse: ${escapeHtml(vegSide.label)}</strong>${vegSide.url ? ` <a href="${escapeHtml(vegSide.url)}" target="_blank" rel="noopener noreferrer" style="font-size:0.78rem;">Mein Tiptopf ↗</a>` : ''} <small>(ca. ${vegSide.prepMinutes} Min. · inkl. Einkaufsliste)</small>`
                              : `${icon('leaf', 13)} <span>Gemüse (optional)</span>`
                          }
                        </span>
                        <select class="select select-compact side-dish-select" data-action="change-entry-veg-side" data-entry="${entry.entryId}" aria-label="Gemüse-Beilage für ${escapeHtml(recipe.title)} wählen">
                          <option value="" ${!entry.vegSideId ? 'selected' : ''}>Keine Gemüse-Beilage</option>
                          ${VEG_SIDES.map(
                            (v) => `<option value="${v.id}" ${entry.vegSideId === v.id ? 'selected' : ''}>+ ${escapeHtml(v.label)}</option>`
                          ).join('')}
                        </select>
                      </div>
                    </div>

                    ${
                      leftoverSuggestions.length > 0 && nextCookEntry
                        ? `<div class="leftover-suggest">
                            <span>${icon('recycle', 14)} Reste-Idee für ${getWeekdayLabel(nextCookEntry.day)}:</span>
                            <button type="button" class="btn btn-sm btn-link" data-action="add-leftover" data-parent="${entry.entryId}" data-target="${nextCookEntry.entryId}" data-recipe="${leftoverSuggestions[0].id}">
                              «${escapeHtml(leftoverSuggestions[0].title)}» anwenden
                            </button>
                          </div>`
                        : ''
                    }

                    ${
                      isCooked
                        ? `<div class="meal-stock-forecast is-deducted">
                            ${
                              cookedDeductions.length > 0
                                ? `✓ Vom Vorrat abgezogen: ${cookedDeductions
                                    .map((d) => `${escapeHtml(d.name)} −${escapeHtml(formatStockAmount(d.delta, d.unit))}`)
                                    .join(' · ')}`
                                : '✓ Als gekocht markiert (nicht mehr auf der Einkaufsliste)'
                            }
                          </div>`
                        : entryStockImpacts.length > 0
                          ? `<div class="meal-stock-forecast tabular">
                              <span class="meal-stock-label">Vorrat nach Kochen:</span>
                              ${entryStockImpacts
                                .map((imp) => {
                                  const cls = imp.insufficient
                                    ? 'is-short'
                                    : imp.after <= 0
                                      ? 'is-empty'
                                      : '';
                                  return `<span class="stock-impact-pill ${cls}">${escapeHtml(imp.name)}: ${escapeHtml(formatStockAmount(imp.before, imp.unit))} → ${escapeHtml(formatStockAmount(imp.after, imp.unit))}${imp.insufficient ? ` (${escapeHtml(formatStockAmount(imp.shortage, imp.unit))} fehlen)` : ''}</span>`;
                                })
                                .join('')}
                            </div>`
                          : info.matchedPantry.length > 0
                            ? `<div class="pantry-hit">✓ Vorhanden: ${escapeHtml(info.matchedPantry.join(', '))}</div>`
                            : ''
                    }

                    ${
                      !hasDirect && recipe.searchQuery
                        ? `<div style="font-size:0.78rem;color:var(--text-muted);margin-top:4px;">Suchbegriff auf ${escapeHtml(src.domain)}: <strong>«${escapeHtml(recipe.searchQuery)}»</strong></div>`
                        : ''
                    }

                    <div style="font-size:0.78rem;color:var(--text-muted);margin-top:4px;">
                      Geräte: ${(recipe.appliances || []).map(getApplianceLabel).join(', ') || 'Keine Angabe'}
                    </div>

                    ${entry.note && !noteOpen ? `<div class="saved-note">${icon('note', 14)} ${escapeHtml(entry.note)}</div>` : ''}

                    ${
                      noteOpen
                        ? `<div class="note-editor">
                            <textarea class="textarea" data-action="edit-note" data-entry="${entry.entryId}" placeholder="Eigene Notiz (z. B. weniger Chili, für Dienstag doppelt kochen...)">${escapeHtml(entry.note || '')}</textarea>
                          </div>`
                        : ''
                    }

                    <div class="meal-actions">
                      <button type="button" class="btn btn-sm ${isCooked ? 'btn-cooked-done' : 'btn-primary'}" data-action="toggle-entry-cooked" data-entry="${entry.entryId}">
                        ${isCooked ? '✓ Gekocht (Rückgängig)' : '✓ Gekocht'}
                      </button>
                      ${
                        linkUrl && linkLabel
                          ? `<a class="btn btn-link btn-sm" href="${escapeHtml(linkUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(linkLabel)}</a>`
                          : ''
                      }
                      <button type="button" class="btn btn-sm" data-action="reroll-entry" data-entry="${entry.entryId}">${icon('refresh', 13)} Neu würfeln</button>
                      <button type="button" class="btn btn-sm" data-action="open-swap" data-entry="${entry.entryId}">Tauschen</button>
                      <button type="button" class="btn btn-sm" data-action="toggle-note" data-entry="${entry.entryId}">${noteOpen ? 'Notiz schliessen' : 'Notiz'}</button>
                      <button type="button" class="btn btn-sm btn-danger" data-action="remove-entry" data-entry="${entry.entryId}" aria-label="Gericht entfernen">Entfernen</button>

                      <div class="meal-inline-controls">
                        <select class="select select-compact" data-action="change-entry-day" data-entry="${entry.entryId}" aria-label="Kochtag ändern">
                          ${WEEKDAYS.map(
                            (w) => `<option value="${w.id}" ${entry.day === w.id ? 'selected' : ''}>${w.short}</option>`
                          ).join('')}
                        </select>
                        <div class="stepper">
                          <button type="button" class="stepper-btn" style="width:28px;height:28px;font-size:0.95rem;" data-action="step-entry-portions" data-entry="${entry.entryId}" data-delta="-1" aria-label="Weniger Portionen">−</button>
                          <span class="stepper-value tabular" style="min-width:20px;font-size:0.86rem;">${entry.portions}</span>
                          <button type="button" class="stepper-btn" style="width:28px;height:28px;font-size:0.95rem;" data-action="step-entry-portions" data-entry="${entry.entryId}" data-delta="1" aria-label="Mehr Portionen">+</button>
                        </div>
                      </div>
                    </div>
                  </article>
                `;
              })
              .join('')}
          `;
        })
        .join('')}

      <footer class="app-footer">
        <strong>Hinweis:</strong> Es werden nur strukturierte Metadaten, ungefähre CHF-Schätzwerte und Links gespeichert. Die vollständige Zubereitungsanleitung öffnest du direkt auf der Originalwebsite.
      </footer>
    `;
  }

  function getResolvedShoppingItems(state) {
    const raw = buildShoppingList(
      getAllRecipes(),
      state.currentPlan,
      state.planInput.pantry,
      state.customShoppingItems
    );
    const exact = applyExactStockToShoppingList(raw, state.stock || []);
    return exact.map((item) => {
      const override = state.checkedItems[item.key];
      const done = override !== undefined ? Boolean(override) : item.inPantry;
      return { ...item, done };
    });
  }

  function renderShoppingView(state) {
    const plan = state.currentPlan;
    const items = getResolvedShoppingItems(state);

    if (items.length === 0) {
      return `
        <div class="card empty-state">
          <h2>Einkaufsliste ist leer</h2>
          <p>Erstelle zuerst einen Menüplan oder füge manuell Artikel hinzu.</p>
          <div class="chip-row" style="justify-content:center;">
            <button type="button" class="btn btn-primary" data-action="go-tab" data-tab="planner">Zum Planer</button>
          </div>
        </div>
      `;
    }

    const openItems = items.filter((i) => !i.done);
    const doneItems = items.filter((i) => i.done);
    const checkedBuyItems = items.filter((i) => i.done && !i.inPantry);
    const openTotal = openItems.reduce((sum, i) => sum + i.chf, 0);
    const doneTotal = doneItems.reduce((sum, i) => sum + i.chf, 0);
    const store = getStore((plan && plan.store) || state.planInput.store);
    const shortcutName = state.setup.shortcutName || DEFAULT_SHORTCUT_NAME;

    return `
      <div class="page-intro">
        <h1>Einkaufsliste</h1>
        <p>${openItems.length} Artikel zu kaufen · ${doneItems.length} erledigt / vorrätig · Richtwert ${escapeHtml(store.label)} (Basis: ${renderPriceSourceLink()}).</p>
      </div>

      <div class="card export-card">
        <div class="section-header" style="margin-bottom:10px;">
          <div class="card-title-row" style="margin-bottom:0;">
            <h2 class="card-title" style="margin-bottom:0;">${isAppleDevice() ? 'An Apple Erinnerungen senden' : 'An Android-App senden'}</h2>
            ${renderInfoBtn('shopping-export', 'Info zum Export')}
          </div>
          <div style="text-align:right;" class="tabular">
            <strong style="font-size:1.15rem;">${formatChf(openTotal)}</strong>
            <div style="font-size:0.75rem;color:var(--text-muted);">noch offen</div>
          </div>
        </div>
        ${renderInfoBox(
          'shopping-export',
          isAppleDevice()
            ? `1-Tap via Apple Kurzbefehl (${escapeHtml(shortcutName)}) — inkl. Zwischenablage-Fallback.`
            : 'Direkt teilen an Google Keep, Bring!, Todoist, Samsung Notes oder WhatsApp (1 Artikel pro Zeile).'
        )}

        <div class="chip-row" style="margin-bottom:10px;">
          ${
            isAppleDevice()
              ? `<button type="button" class="btn btn-primary" data-action="export-reminders">✓ In Erinnerungen öffnen</button>
                 <button type="button" class="btn" data-action="export-shopping-pdf">${icon('pdf', 14)} Als PDF exportieren</button>
                 <button type="button" class="btn" data-action="copy-list">Liste kopieren</button>
                 ${typeof navigator !== 'undefined' && navigator.share ? `<button type="button" class="btn" data-action="share-list">Teilen</button>` : ''}`
              : `${typeof navigator !== 'undefined' && navigator.share ? `<button type="button" class="btn btn-primary" data-action="share-list">An Android-App teilen</button>` : `<button type="button" class="btn btn-primary" data-action="copy-list">Als Checkliste kopieren</button>`}
                 <button type="button" class="btn" data-action="open-bring">In Bring! öffnen</button>
                 ${typeof navigator !== 'undefined' && navigator.share ? `<button type="button" class="btn" data-action="copy-list">Als Checkliste kopieren</button>` : ''}
                 <button type="button" class="btn" data-action="export-shopping-pdf">${icon('pdf', 14)} Als PDF</button>`
          }
        </div>

        <div class="chip-row">
          <label style="display:inline-flex;align-items:center;gap:6px;font-size:0.83rem;color:var(--text-muted);cursor:pointer;">
            <input type="checkbox" data-action="toggle-export-prices" ${state.setup.includePricesInExport ? 'checked' : ''} />
            Richtpreise mitsenden
          </label>
        </div>

        ${
          isAppleDevice()
            ? `<details>
          <summary>Kurzbefehl einmalig einrichten (dauert ca. 1 Minute)</summary>
          <ol class="shortcut-steps">
            <li>Öffne auf dem iPhone, iPad oder Mac die App <strong>Kurzbefehle</strong> und tippe auf <strong>+</strong>.</li>
            <li>Benenne den Kurzbefehl genau <strong>${escapeHtml(shortcutName)}</strong> (oder passe den Namen in den Einstellungen an).</li>
            <li>Füge diese 3 Aktionen hinzu:
              <ul>
                <li><strong>Text teilen</strong>: «Kurzbefehleingabe» nach <em>Neue Zeilen</em></li>
                <li><strong>Mit jedem Objekt wiederholen</strong> (Wiederholungs-Objekt)</li>
                <li>Darin: <strong>Neue Erinnerung hinzufügen</strong> («Wiederholungs-Objekt») in deine Liste <em>Einkaufsliste</em></li>
              </ul>
            </li>
            <li>Danach genügt ein einziger Tipp auf <strong>«In Erinnerungen öffnen»</strong>.</li>
          </ol>
        </details>`
            : `<details>
          <summary>So übernimmst du die Liste auf Android (Google Keep, Bring!, Todoist, Notes)</summary>
          <ol class="shortcut-steps">
            <li><strong>Google Keep / Samsung Notes / Todoist / WhatsApp:</strong> Tippe auf <strong>«An Android-App teilen»</strong> und wähle deine App. Da jeder Artikel auf einer eigenen Zeile steht, erstellt Google Keep über <em>+ → Kästchen</em> sofort abhakbare Checkboxen.</li>
            <li><strong>Bring!:</strong> Tippe auf <strong>«In Bring! öffnen»</strong> (die Liste wird automatisch kopiert) oder wähle Bring! im Android-Teilen-Menü.</li>
          </ol>
        </details>`
        }
      </div>

      <div class="card">
        <form class="inline-form" data-action="add-custom-item">
          <input id="custom-item-name" class="input" type="text" placeholder="Artikel ergänzen (z. B. 2 l Milch, Haushaltpapier)" />
          <input id="custom-item-chf" class="input tabular" type="number" step="0.05" min="0" placeholder="CHF" style="max-width:90px;" />
          <button type="submit" class="btn btn-primary btn-sm">+</button>
        </form>
      </div>

      ${
        checkedBuyItems.length > 0
          ? `<div class="card stock-transfer-card">
              <div>
                <strong>${checkedBuyItems.length} ${checkedBuyItems.length === 1 ? 'eingekaufter Artikel' : 'eingekaufte Artikel'} abgehakt</strong>
                <small>Mit einem Tipp direkt deinem Vorrat gutschreiben.</small>
              </div>
              <button type="button" class="btn btn-primary btn-sm" data-action="transfer-checked-to-stock">
                ✓ Abgehakte in Vorrat übernehmen
              </button>
            </div>`
          : ''
      }

      ${AISLES.map((aisle) => {
        const group = items.filter((i) => i.aisle === aisle);
        if (group.length === 0) return '';
        return `
          <h2 class="aisle-heading">${escapeHtml(aisle)}</h2>
          ${group
            .map(
              (item) => `
              <div class="shopping-row ${item.done ? 'done' : ''}">
                <button type="button" class="check-circle" data-action="toggle-item" data-key="${escapeHtml(item.key)}" aria-label="${item.done ? 'Wieder offen' : 'Abhaken'}">
                  ${item.done ? '✓' : ''}
                </button>
                <div class="shopping-body">
                  <div class="shopping-name">${item.amountLabel ? `<span class="tabular">${escapeHtml(item.amountLabel)}</span> ` : ''}${escapeHtml(item.name)}</div>
                  <div class="shopping-meta">${item.stockNote ? `${escapeHtml(item.stockNote)} · ` : item.inPantry ? 'Vorrätig · ' : ''}${escapeHtml(item.sources.join(', '))}</div>
                </div>
                <span class="shopping-price tabular">${item.chf > 0 ? formatChf(item.chf) : '–'}</span>
                ${
                  item.isCustom
                    ? `<button type="button" class="tag-remove" data-action="delete-custom-item" data-id="${escapeHtml(item.customId)}" aria-label="Artikel löschen">×</button>`
                    : ''
                }
              </div>
            `
            )
            .join('')}
        `;
      }).join('')}

      ${
        doneItems.length > 0
          ? `<div class="card" style="margin-top:16px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
              <div style="font-size:0.86rem;color:var(--text-muted);">
                Erledigt / vorrätig: <strong class="tabular">${formatChf(doneTotal)}</strong>
              </div>
              <div class="chip-row">
                ${
                  checkedBuyItems.length > 0
                    ? `<button type="button" class="btn btn-primary btn-sm" data-action="transfer-checked-to-stock">✓ In Vorrat übernehmen (${checkedBuyItems.length})</button>`
                    : ''
                }
                <button type="button" class="btn btn-sm" data-action="reset-checks">Häkchen zurücksetzen</button>
              </div>
            </div>`
          : ''
      }
    `;
  }

  function renderPantryFinderView(state, allRecipes) {
    const pantry = state.planInput.pantry || [];
    const portions = Math.max(
      1,
      Math.min(12, Number(pantryFinder.portions || state.planInput.portionsPerMeal || state.planInput.portionsPerRecipe || 2))
    );
    const store = getStore(state.planInput.store);
    const season = getCurrentSeason();

    const searchRes = findRecipesByPantry(allRecipes, pantry, {
      portions,
      storeId: store.id,
      appliances: state.setup.appliances,
      onlyCompatible: pantryFinder.onlyCompatible,
      category: pantryFinder.category,
      sortBy: pantryFinder.sortBy,
      seasonId: season.id,
      limit: pantryFinder.limit,
      enabledSources: state.planInput.enabledSources
    });

    const spotlightItem = pantryFinder.spotlightId
      ? searchRes.items.find((x) => x.recipe.id === pantryFinder.spotlightId) || null
      : null;

    const renderMatchCard = (item, isSpotlight = false) => {
      const { recipe, costInfo, matchCount, totalIngredients, pantryPercent, compatible, autoSideId } = item;
      const src = getSource(recipe.source);
      const hasDirect = recipe.linkType === 'direct' && recipe.url;
      const side = getBasicSideById(autoSideId);
      const isFullMatch = costInfo.missingIngredients.length === 0;

      return `
        <article class="meal-card ${isSpotlight ? 'spotlight-card' : ''}">
          ${
            isSpotlight
              ? `<div class="kicker" style="color:var(--primary);margin-bottom:8px;">Zufälliger Vorschlag aus deinen Top-Treffern</div>`
              : ''
          }
          <div class="meal-top">
            <div>
              <div class="meal-schedule-badges">
                <span class="chip chip-sm tabular ${isFullMatch ? 'chip-ok' : ''}" style="${!isFullMatch ? 'background:var(--tint-mint);color:var(--primary);font-weight:600;' : ''}">
                  ${isFullMatch ? '✓ 100 % vorrätig' : `${matchCount}/${totalIngredients} Zutaten vorhanden (${pantryPercent} %)`}
                </span>
                ${!compatible ? `<span class="chip chip-sm chip-warn">Anderes Gerät nötig</span>` : ''}
              </div>
              <h3 class="meal-title">${escapeHtml(recipe.title)}</h3>
              <div class="meta-row">
                <span class="source-badge"><span class="source-dot" style="background:${src.color};"></span>${escapeHtml(src.label)}</span>
                <span class="pill tabular">${recipe.prepMinutes} Min.</span>
                ${(recipe.categories || [])
                  .map((c) => `<span class="pill">${escapeHtml(getCategoryLabel(c))}</span>`)
                  .join('')}
              </div>
            </div>
            <div class="meal-price tabular">
              <strong style="color:${costInfo.buyCost === 0 ? 'var(--ok)' : 'var(--ink)'};">${formatChf(costInfo.buyCost)}</strong>
              <small>${costInfo.buyCost === 0 ? 'Alles zu Hause' : 'Zukauf'} · ${portions} Port.</small>
            </div>
          </div>

          <div class="pantry-match-bar" aria-hidden="true">
            <div class="pantry-match-fill ${isFullMatch ? 'full' : ''}" style="width:${pantryPercent}%;"></div>
          </div>

          <div class="pantry-hit">✓ Vorhanden: ${escapeHtml(costInfo.matchedPantry.join(', '))}${costInfo.savedCost > 0 ? ` (spart ca. ${formatChf(costInfo.savedCost)})` : ''}</div>

          ${
            costInfo.missingIngredients.length > 0
              ? `<div class="pantry-missing-line">Noch einkaufen (${costInfo.missingIngredients.length}): ${escapeHtml(costInfo.missingIngredients.join(', '))}</div>`
              : `<div class="pantry-missing-line" style="color:var(--ok);font-weight:500;">✓ Alle Zutaten bereits zu Hause — du kannst sofort loskochen.</div>`
          }

          ${
            side
              ? `<div style="font-size:0.79rem;color:var(--ink-muted);margin-top:6px;">
                  Passende Beilage (Mein Tiptopf): <strong>${escapeHtml(side.label)}</strong>${side.url ? ` · <a href="${escapeHtml(side.url)}" target="_blank" rel="noopener noreferrer">Rezept ↗</a>` : ''}
                </div>`
              : ''
          }

          <div class="meal-actions">
            ${
              recipe.url
                ? `<a class="btn btn-sm btn-primary" href="${escapeHtml(recipe.url)}" target="_blank" rel="noopener noreferrer">${hasDirect ? 'Zum Rezept ↗' : `Bei ${escapeHtml(src.label)} ↗`}</a>`
                : ''
            }
            <button type="button" class="btn btn-sm" data-action="quick-add-to-plan" data-id="${recipe.id}" data-portions="${portions}">+ In Menüplan</button>
          </div>
        </article>
      `;
    };

    return `
      <div class="card">
        <span class="kicker">Einzelrezept-Suche</span>
        <div class="card-title-row">
          <h2 class="card-title">Aus deinen Vorräten kochen</h2>
          ${renderInfoBtn('pantry-finder', 'Info zur Vorrats-Suche')}
        </div>
        ${renderInfoBox(
          'pantry-finder',
          `Deine gespeicherten «Vorräte zu Hause» werden automatisch übernommen. Ergänze oder entferne Zutaten und finde sofort das beste Einzelrezept aus ${allRecipes.length} Gerichten.`
        )}

        <form class="inline-form" data-action="add-pantry-form">
          <input id="pantry-finder-input" class="input" type="text" placeholder="Zutat hinzufügen (z. B. Kartoffeln, Lauch, Eier, Rahm)" />
          <button type="submit" class="btn btn-primary btn-sm">Hinzufügen</button>
        </form>

        ${
          pantry.length > 0
            ? `<div class="tag-list">
                ${pantry
                  .map(
                    (tag) => `<span class="tag-item">${escapeHtml(tag)} <button type="button" class="tag-remove" data-action="remove-pantry" data-tag="${escapeHtml(tag)}" aria-label="Entfernen">×</button></span>`
                  )
                  .join('')}
              </div>`
            : `<p class="muted-note">Noch keine Vorräte angegeben — tippe unten auf vorhandene Zutaten oder gib sie oben ein.</p>`
        }

        <div class="divider"></div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
          <div style="font-size:0.8rem;color:var(--ink-muted);font-weight:600;">Schnell auswählen:</div>
          ${pantry.length >= 2 ? `<button type="button" class="btn btn-sm btn-ghost" data-action="clear-pantry">Alle entfernen</button>` : ''}
        </div>
        ${renderPantryQuickAddGroups(pantry, pantryQuickTab)}

        <div class="divider"></div>

        <div class="pantry-finder-controls">
          <div class="stepper-box" style="padding:8px 12px;">
            <div class="stepper-label">
              <strong>Portionen</strong>
            </div>
            <div class="stepper">
              <button type="button" class="stepper-btn stepper-btn-xs" data-action="step-pantry-portions" data-delta="-1" aria-label="Weniger Portionen">−</button>
              <span class="stepper-value tabular">${portions}</span>
              <button type="button" class="stepper-btn stepper-btn-xs" data-action="step-pantry-portions" data-delta="1" aria-label="Mehr Portionen">+</button>
            </div>
          </div>

          <select class="select" style="width:auto;" data-action="pantry-finder-cat" aria-label="Kategorie filtern">
            <option value="all" ${pantryFinder.category === 'all' ? 'selected' : ''}>Alle Kategorien</option>
            ${CATEGORIES.map((c) => `<option value="${c.id}" ${pantryFinder.category === c.id ? 'selected' : ''}>${escapeHtml(c.short)}</option>`).join('')}
          </select>

          <select class="select" style="width:auto;" data-action="pantry-finder-sort" aria-label="Sortierung wählen">
            <option value="coverage" ${pantryFinder.sortBy === 'coverage' ? 'selected' : ''}>Beste Vorrats-Abdeckung</option>
            <option value="cheapest" ${pantryFinder.sortBy === 'cheapest' ? 'selected' : ''}>Günstigster Zukauf (CHF)</option>
            <option value="fastest" ${pantryFinder.sortBy === 'fastest' ? 'selected' : ''}>Schnellste Zubereitung</option>
          </select>

          <label style="display:inline-flex;align-items:center;gap:7px;font-size:0.84rem;color:var(--ink-muted);cursor:pointer;">
            <input type="checkbox" data-action="pantry-finder-compatible" ${pantryFinder.onlyCompatible ? 'checked' : ''} />
            Nur meine Küchengeräte
          </label>
        </div>

        ${
          searchRes.totalMatches > 0
            ? `<div class="chip-row" style="margin-top:14px;align-items:center;justify-content:space-between;">
                <span style="font-size:0.84rem;color:var(--ink-muted);">${searchRes.totalMatches} passende Rezepte gefunden (${escapeHtml(store.label)}-Richtpreise · Basis: ${renderPriceSourceLink()})</span>
                <button type="button" class="btn btn-sm btn-link" data-action="pantry-random-pick">${icon('refresh', 14)} Zufälliger Top-Treffer</button>
              </div>`
            : ''
        }
      </div>

      ${
        pantry.length === 0
          ? `<div class="card empty-state" style="margin-top:16px;">
              <h2>Was hast du gerade zu Hause?</h2>
              <p>Wähle oben 2 bis 5 vorhandene Lebensmittel aus (z. B. Eier, Rahm, Pasta, Rüebli) — ich zeige dir sofort die besten Einzelrezepte mit geringstem Zukauf.</p>
            </div>`
          : searchRes.totalMatches === 0
            ? `<div class="card empty-state" style="margin-top:16px;">
                <h2>Keine direkten Treffer</h2>
                <p>Ergänze noch 1–2 Zutaten oder lockere den Kategorie-/Geräte-Filter oben.</p>
              </div>`
            : `<div style="margin-top:16px;">
                ${spotlightItem ? renderMatchCard(spotlightItem, true) : ''}
                ${searchRes.items
                  .filter((x) => !spotlightItem || x.recipe.id !== spotlightItem.recipe.id)
                  .map((item) => renderMatchCard(item, false))
                  .join('')}
                ${
                  searchRes.totalMatches > pantryFinder.limit
                    ? `<div style="margin-top:16px;text-align:center;">
                        <button type="button" class="btn" data-action="load-more-pantry-matches">
                          Weitere Treffer laden (${searchRes.items.length} von ${searchRes.totalMatches})
                        </button>
                      </div>`
                    : ''
                }
              </div>`
      }
    `;
  }

  function renderRecipesView(state) {
    const allRecipes = getAllRecipes();
    const enabledSet = new Set(
      state.planInput.enabledSources && state.planInput.enabledSources.length > 0
        ? state.planInput.enabledSources
        : SOURCES.map((s) => s.id)
    );
    const activeSourcesCount = enabledSet.size;
    const pantryCount = (state.planInput.pantry || []).length;
    const q = recipeFilter.query.trim().toLowerCase();

    const filtered = allRecipes.filter((r) => {
      if (!enabledSet.has(r.source)) return false;
      if (recipeFilter.source !== 'all' && r.source !== recipeFilter.source) return false;
      if (recipeFilter.category !== 'all' && !(r.categories || []).includes(recipeFilter.category)) return false;
      if (recipeFilter.onlyCompatible && !isRecipeCompatibleWithAppliances(r, state.setup.appliances)) return false;
      if (recipeFilter.onlyLeftovers && !r.isLeftover) return false;
      if (q) {
        const hay = `${r.title} ${(r.ingredients || []).map((i) => i.name).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return `
      <div class="page-intro">
        <div class="section-header" style="margin-bottom:4px;">
          <h1 style="margin:0;">Rezepte</h1>
          ${
            activeSourcesCount < SOURCES.length
              ? `<button type="button" class="btn btn-sm btn-link" data-action="open-settings">${activeSourcesCount}/${SOURCES.length} Datenbanken aktiv</button>`
              : ''
          }
        </div>
        <p>${allRecipes.length} verifizierte Rezepte & Links aus ${SOURCES.length} Schweizer Datenbanken (Auswahl in den Einstellungen).</p>
      </div>

      <div class="segmented-control" role="tablist" aria-label="Rezepte-Ansicht wählen" style="margin-bottom:18px;">
        <button type="button" role="tab" aria-selected="${recipeViewMode === 'catalog' ? 'true' : 'false'}" class="segmented-btn ${recipeViewMode === 'catalog' ? 'active' : ''}" data-action="set-recipe-mode" data-mode="catalog">
          Alle Rezepte (${filtered.length})
        </button>
        <button type="button" role="tab" aria-selected="${recipeViewMode === 'pantry' ? 'true' : 'false'}" class="segmented-btn ${recipeViewMode === 'pantry' ? 'active' : ''}" data-action="set-recipe-mode" data-mode="pantry">
          Aus Vorräten finden${pantryCount > 0 ? ` (${pantryCount})` : ''}
        </button>
      </div>

      ${
        recipeViewMode === 'pantry'
          ? renderPantryFinderView(state, allRecipes)
          : `
      <div class="card">
        <div class="recipe-search-bar">
          <input id="recipe-search" class="input" type="search" placeholder="Suchen nach Gericht oder Zutat..." value="${escapeHtml(recipeFilter.query)}" data-action="recipe-search" />
          <select class="select" style="width:auto;" data-action="recipe-source-filter">
            <option value="all" ${recipeFilter.source === 'all' ? 'selected' : ''}>Alle Quellen</option>
            ${SOURCES.map((s) => `<option value="${s.id}" ${recipeFilter.source === s.id ? 'selected' : ''}>${escapeHtml(s.label)}</option>`).join('')}
          </select>
          <select class="select" style="width:auto;" data-action="recipe-cat-filter">
            <option value="all" ${recipeFilter.category === 'all' ? 'selected' : ''}>Alle Kategorien</option>
            ${CATEGORIES.map((c) => `<option value="${c.id}" ${recipeFilter.category === c.id ? 'selected' : ''}>${escapeHtml(c.short)}</option>`).join('')}
          </select>
        </div>
        <div class="chip-row">
          <label style="display:inline-flex;align-items:center;gap:7px;font-size:0.84rem;color:var(--text-muted);cursor:pointer;">
            <input type="checkbox" data-action="recipe-compatible-only" ${recipeFilter.onlyCompatible ? 'checked' : ''} />
            Nur mit meinen Küchengeräten kochbar
          </label>
          <label style="display:inline-flex;align-items:center;gap:7px;font-size:0.84rem;color:var(--text-muted);cursor:pointer;">
            <input type="checkbox" data-action="recipe-leftovers-only" ${recipeFilter.onlyLeftovers ? 'checked' : ''} />
            ${icon('recycle', 14)} Nur Left-Over-Rezepte
          </label>
        </div>
      </div>

      <div style="margin-top:14px;">
        ${filtered
          .slice(0, recipeDisplayLimit)
          .map((recipe) => {
            const src = getSource(recipe.source);
            const info = evaluateRecipeCost(
              recipe,
              state.planInput.portionsPerRecipe,
              state.planInput.store,
              state.planInput.pantry
            );
            const compat = isRecipeCompatibleWithAppliances(recipe, state.setup.appliances);
            const hasDirect = recipe.linkType === 'direct' && recipe.url;

            return `
              <article class="meal-card">
                <div class="meal-top">
                  <div>
                    <h3 class="meal-title">${escapeHtml(recipe.title)}</h3>
                    <div class="meta-row">
                      <span class="source-badge"><span class="source-dot" style="background:${src.color};"></span>${escapeHtml(src.label)}</span>
                      <span class="pill tabular">${recipe.prepMinutes} Min.</span>
                      ${recipe.isLeftover ? `<span class="chip chip-sm chip-ok">${icon('recycle', 12)} Reste: ${escapeHtml(recipe.leftoverBaseLabel || 'Vortag')}</span>` : ''}
                      ${!compat ? `<span class="chip chip-sm chip-warn">Anderes Gerät nötig</span>` : ''}
                      ${(recipe.categories || [])
                        .map((c) => `<span class="pill">${escapeHtml(getCategoryLabel(c))}</span>`)
                        .join('')}
                    </div>
                  </div>
                  <div class="meal-price tabular">
                    <strong>${formatChf(info.buyCost)}</strong>
                    <small>für ${state.planInput.portionsPerRecipe} Port.</small>
                  </div>
                </div>
                ${
                  (recipe.ingredients || []).length > 0
                    ? `<div style="font-size:0.79rem;color:var(--text-muted);">
                        Zutaten-Richtwerte: ${(recipe.ingredients || []).map((i) => escapeHtml(i.name)).join(', ')}
                      </div>`
                    : ''
                }
                <div class="meal-actions">
                  ${
                    recipe.url
                      ? `<a class="btn btn-sm btn-primary" href="${escapeHtml(recipe.url)}" target="_blank" rel="noopener noreferrer">${hasDirect ? 'Zum Rezept ↗' : `Bei ${escapeHtml(src.label)} ↗`}</a>`
                      : ''
                  }
                  <button type="button" class="btn btn-sm" data-action="quick-add-to-plan" data-id="${recipe.id}">+ In Menüplan</button>
                </div>
              </article>
            `;
          })
          .join('')}
        ${
          filtered.length > recipeDisplayLimit
            ? `<div style="margin-top:16px;text-align:center;">
                <button type="button" class="btn" data-action="load-more-recipes">
                  Weitere Rezepte laden (${recipeDisplayLimit} von ${filtered.length})
                </button>
              </div>`
            : ''
        }
      </div>`
      }
    `;
  }

  function renderStockView(state) {
    const stock = state.stock || [];
    const allRecipes = getAllRecipes();
    const forecast = computePlanStockForecast(allRecipes, state.currentPlan, stock);
    const alerts = forecast.alerts || [];
    const pantry = state.planInput.pantry || [];

    return `
      <div class="page-intro">
        <h1>Vorrat</h1>
        <p>${stock.length} ${stock.length === 1 ? 'Artikel' : 'Artikel'} im Bestand${alerts.length > 0 ? ` · ${alerts.length} ${alerts.length === 1 ? 'Warnung' : 'Warnungen'}` : ''} · Synchronisiert mit Planer, Menüplan und Einkaufsliste.</p>
      </div>

      ${
        alerts.length > 0
          ? `<div class="card stock-alert-card">
              <div class="stock-alert-head">
                <strong>${icon('alert', 16)} Bestands-Warnungen (${alerts.length})</strong>
                <span class="chip chip-sm chip-warn">Nachkaufen</span>
              </div>
              <div class="stock-alert-rows">
                ${alerts
                  .map((a) => {
                    const badgeLabel =
                      a.status === 'empty'
                        ? 'Leer'
                        : a.status === 'short'
                          ? 'Reicht nicht'
                          : 'Nach Plan leer';
                    return `
                      <div class="stock-alert-row">
                        <div class="stock-alert-info">
                          <span class="stock-status-badge is-${a.status === 'empty' ? 'empty' : 'short'}">${badgeLabel}</span>
                          <span>${escapeHtml(a.message)}</span>
                        </div>
                        <button type="button" class="btn btn-sm" data-action="stock-to-shopping" data-id="${escapeHtml(a.stockId)}">+ Einkaufsliste</button>
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            </div>`
          : ''
      }

      <div class="card">
        <div class="card-title-row">
          <h2 class="card-title">Artikel zum Vorrat hinzufügen</h2>
          ${renderInfoBtn('stock-add', 'Info zur Vorrats-Eingabe')}
        </div>
        ${renderInfoBox(
          'stock-add',
          'Gib Name, genaue Menge und Einheit an — beim Kochen wird der Verbrauch exakt abgezogen (z. B. 6 Eier − 3 Eier = 3 Eier).'
        )}

        <form class="stock-add-form" data-action="add-stock-item">
          <input id="stock-add-name" class="input stock-add-name" type="text" placeholder="Lebensmittel (z. B. Eier, Halbrahm, Butter)" required />
          <input id="stock-add-amount" class="input tabular stock-add-amount" type="number" min="0" step="any" placeholder="Menge" />
          <select id="stock-add-unit" class="select stock-add-unit" aria-label="Einheit wählen">
            ${STOCK_UNITS.map((u) => `<option value="${escapeHtml(u)}">${escapeHtml(u)}</option>`).join('')}
          </select>
          <button type="submit" class="btn btn-primary btn-sm">+ Hinzufügen</button>
        </form>

        <div class="divider"></div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
          <div style="font-size:0.8rem;color:var(--ink-muted);font-weight:600;">Schnell hinzufügen (mit Richtmenge):</div>
          ${stock.length >= 2 ? `<button type="button" class="btn btn-sm btn-ghost" data-action="clear-pantry">Vorrat leeren</button>` : ''}
        </div>
        ${renderPantryQuickAddGroups(pantry, pantryQuickTab)}
      </div>

      ${renderReceiptCaptureCard()}

      ${
        stock.length === 0
          ? `<div class="card empty-state" style="margin-top:14px;">
              <h2>Dein Vorrat ist noch leer</h2>
              <p>Erfasse oben deine vorhandenen Lebensmittel oder übernehme abgehakte Artikel direkt aus der Einkaufsliste.</p>
            </div>`
          : AISLES.map((aisle) => {
              const group = stock
                .filter((s) => (s.aisle || 'Sonstiges') === aisle)
                .sort((a, b) => a.name.localeCompare(b.name, 'de-CH'));
              if (group.length === 0) return '';
              return `
                <h2 class="aisle-heading">${escapeHtml(aisle)}</h2>
                ${group
                  .map((item) => {
                    const rec = forecast.byStockId[item.id];
                    const status = rec ? rec.status : item.amount <= 0 ? 'empty' : 'ok';
                    const statusBadge =
                      status === 'empty'
                        ? `<span class="stock-status-badge is-empty">Leer</span>`
                        : status === 'short'
                          ? `<span class="stock-status-badge is-short">Reicht nicht</span>`
                          : status === 'will_empty'
                            ? `<span class="stock-status-badge is-will-empty">Nach Plan leer</span>`
                            : '';
                    const planLine =
                      rec && rec.plannedUse > 0
                        ? `<div class="stock-row-meta tabular">Plan braucht ${escapeHtml(formatStockAmount(rec.plannedUse, item.unit))} → ${
                            rec.shortage > 0
                              ? `<strong>${escapeHtml(formatStockAmount(rec.shortage, item.unit))} fehlen</strong>`
                              : `${escapeHtml(formatStockAmount(rec.remainingAfterPlan, item.unit))} übrig`
                          }</div>`
                        : '';

                    return `
                      <div class="stock-row ${status !== 'ok' ? `is-${status}` : ''}">
                        <div class="stock-row-main">
                          <div class="stock-row-title">
                            <strong>${escapeHtml(item.name)}</strong>
                            ${statusBadge}
                          </div>
                          ${planLine}
                        </div>
                        <div class="stock-row-controls">
                          <button type="button" class="stepper-btn stepper-btn-xs" data-action="step-stock-amount" data-id="${escapeHtml(item.id)}" data-delta="-1" aria-label="Weniger ${escapeHtml(item.name)}" ${item.amount <= 0 ? 'disabled' : ''}>−</button>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            class="input stock-qty-input tabular"
                            value="${roundQty(item.amount)}"
                            data-action="set-stock-amount"
                            data-id="${escapeHtml(item.id)}"
                            aria-label="Menge für ${escapeHtml(item.name)}"
                          />
                          <select class="select select-compact stock-unit-select" data-action="set-stock-unit" data-id="${escapeHtml(item.id)}" aria-label="Einheit für ${escapeHtml(item.name)}">
                            ${STOCK_UNITS.map(
                              (u) => `<option value="${escapeHtml(u)}" ${normalizeStockUnit(item.unit) === u ? 'selected' : ''}>${escapeHtml(u)}</option>`
                            ).join('')}
                          </select>
                          <button type="button" class="stepper-btn stepper-btn-xs" data-action="step-stock-amount" data-id="${escapeHtml(item.id)}" data-delta="1" aria-label="Mehr ${escapeHtml(item.name)}">+</button>
                          <button type="button" class="tag-remove" data-action="remove-stock-item" data-id="${escapeHtml(item.id)}" aria-label="${escapeHtml(item.name)} löschen">×</button>
                        </div>
                      </div>
                    `;
                  })
                  .join('')}
              `;
            }).join('')
      }
    `;
  }

  // ==================== MODALS ====================

  function renderModal() {
    if (!modalState) {
      modalRoot.innerHTML = '';
      return;
    }

    const state = getState();
    let content = '';

    if (modalState.type === 'settings') {
      const allRecipes = getAllRecipes();
      const sourceCounts = {};
      for (const r of allRecipes) {
        sourceCounts[r.source] = (sourceCounts[r.source] || 0) + 1;
      }
      const enabledSources =
        Array.isArray(state.planInput.enabledSources) && state.planInput.enabledSources.length > 0
          ? state.planInput.enabledSources
          : SOURCES.map((s) => s.id);

      content = `
        <div class="modal-header">
          <h2>Einstellungen & Küche</h2>
          <button type="button" class="icon-btn" data-action="close-modal" aria-label="Schliessen">×</button>
        </div>

        <div class="section-header" style="margin-bottom:10px;">
          <div class="card-title-row" style="margin-bottom:0;">
            <h3 class="card-title" style="margin:0;">Rezept-Datenbanken</h3>
            ${renderInfoBtn('settings-sources', 'Info zu Rezept-Datenbanken')}
          </div>
          ${
            enabledSources.length < SOURCES.length
              ? `<button type="button" class="btn btn-sm btn-link" data-action="enable-all-sources">Alle aktivieren</button>`
              : `<span class="chip chip-sm chip-ok">Alle aktiv</span>`
          }
        </div>
        ${renderInfoBox(
          'settings-sources',
          'Wähle aus, welche Schweizer Rezept-Datenbanken für Planung, Suche und Tausch verwendet werden.'
        )}
        <div class="source-toggle-grid">
          ${SOURCES.map((s) => {
            const active = enabledSources.includes(s.id);
            const count = sourceCounts[s.id] || 0;
            return `
              <button
                type="button"
                class="source-toggle-chip ${active ? 'selected' : ''}"
                data-action="toggle-source"
                data-id="${s.id}"
                aria-pressed="${active ? 'true' : 'false'}"
              >
                <span class="source-toggle-name">
                  <span class="source-dot" style="background:${s.color};"></span>
                  <strong>${active ? '✓ ' : ''}${escapeHtml(s.label)}</strong>
                </span>
                <small class="tabular">${count} Rezepte</small>
              </button>
            `;
          }).join('')}
        </div>

        <div class="divider"></div>
        <div class="card-title-row">
          <h3 class="card-title">Verfügbare Küchengeräte</h3>
          ${renderInfoBtn('settings-appliances', 'Info zu Küchengeräten')}
        </div>
        ${renderInfoBox('settings-appliances', 'Aktiviere alle Geräte, die du nutzen möchtest.')}
        <div class="appliance-grid">
          ${APPLIANCES.map(
            (a) => `
            <button type="button" class="appliance-tile ${state.setup.appliances.includes(a.id) ? 'selected' : ''}" data-action="toggle-setup-appliance" data-id="${a.id}">
              <strong>${state.setup.appliances.includes(a.id) ? '✓ ' : ''}${escapeHtml(a.label)}</strong>
              <span>${escapeHtml(a.hint)}</span>
            </button>`
          ).join('')}
        </div>

        <div class="divider"></div>
        <div class="field">
          <label for="shortcut-name-input">Name des Apple Kurzbefehls</label>
          <input id="shortcut-name-input" class="input" type="text" value="${escapeHtml(state.setup.shortcutName || DEFAULT_SHORTCUT_NAME)}" data-action="set-shortcut-name" />
        </div>

        <div class="divider"></div>
        <div class="card" style="background:var(--surface-muted);box-shadow:none;padding:14px;">
          <strong style="font-size:0.9rem;display:flex;align-items:center;gap:6px;">${icon('share', 15)} Mit Freunden teilen (inkl. Kurztutorial)</strong>
          <p style="margin:4px 0 10px;font-size:0.8rem;color:var(--text-muted);">
            Über diesen Link erhalten deine Freunde zuerst eine kurze 5-Schritte-Einführung und können danach direkt ihre Woche planen.
          </p>
          <div class="share-url-box tabular">${escapeHtml(getShareTourUrl())}</div>
          <div class="chip-row" style="margin-top:10px;">
            <button type="button" class="btn btn-primary btn-sm" data-action="copy-share-link">
              ${icon('share', 14)} Freunde-Link kopieren
            </button>
            ${
              typeof navigator !== 'undefined' && navigator.share
                ? `<button type="button" class="btn btn-sm" data-action="native-share-link">Teilen</button>`
                : ''
            }
            <button type="button" class="btn btn-sm btn-ghost" data-action="open-tutorial">
              Tutorial ansehen
            </button>
          </div>
        </div>

        <div class="divider"></div>
        <div class="card" style="background:var(--surface-muted);box-shadow:none;padding:12px;">
          <strong style="font-size:0.86rem;">Datenschutz & Urheberrecht</strong>
          <p style="margin:4px 0 0;font-size:0.8rem;color:var(--text-muted);">
            Alle Daten (Geräte, Vorrat, Menüplan, Datenbank-Auswahl) liegen ausschliesslich lokal im Browser (localStorage). Kein Login, kein Server, kein Tracking. Rezept-Einträge verweisen per Link auf die 7 Originalquellen ohne Volltext-Kopien.
          </p>
        </div>

        <div style="display:flex;justify-content:space-between;gap:8px;margin-top:16px;">
          <button type="button" class="btn btn-danger btn-sm" data-action="reset-all">Alle Daten zurücksetzen</button>
          <button type="button" class="btn btn-primary" data-action="close-modal">Fertig</button>
        </div>
      `;
    } else if (modalState.type === 'swap') {
      const alts = getSwapAlternatives(
        getAllRecipes(),
        state.currentPlan,
        modalState.entryId,
        state.planInput,
        state.setup.appliances,
        10,
        { recentRecipeIds: state.recentRecipeIds || [] }
      );
      content = `
        <div class="modal-header">
          <div class="card-title-row" style="margin-bottom:0;">
            <h2 style="margin:0;">Gericht tauschen</h2>
            ${renderInfoBtn('swap-info', 'Info zum Gericht-Tausch')}
          </div>
          <button type="button" class="icon-btn" data-action="close-modal" aria-label="Schliessen">×</button>
        </div>
        ${renderInfoBox('swap-info', 'Beste Alternativen nach Kategorien, Vorräten, Geräten und Budget.')}
        ${
          alts.length === 0
            ? `<p class="muted-note">Keine weiteren unbenutzten Rezepte gefunden.</p>`
            : alts
                .map(({ recipe, costInfo, compatible }) => {
                  const src = getSource(recipe.source);
                  return `
                    <div class="alt-item">
                      <div class="alt-item-body">
                        <strong>${escapeHtml(recipe.title)}</strong>
                        <small>${escapeHtml(src.label)} · ${recipe.prepMinutes} Min. · Zukauf ${formatChf(costInfo.buyCost)}${costInfo.matchedPantry.length > 0 ? ` · ${costInfo.matchedPantry.length} Vorräte` : ''}${!compatible ? ' · anderes Gerät' : ''}</small>
                      </div>
                      <button type="button" class="btn btn-primary btn-sm" data-action="confirm-swap" data-entry="${modalState.entryId}" data-recipe="${recipe.id}">Wählen</button>
                    </div>
                  `;
                })
                .join('')
        }
      `;
    } else if (modalState.type === 'addToPlan') {
      const used = new Set((state.currentPlan?.entries || []).map((e) => e.recipeId));
      const enabledSet = new Set(
        state.planInput.enabledSources && state.planInput.enabledSources.length > 0
          ? state.planInput.enabledSources
          : SOURCES.map((s) => s.id)
      );
      const qAdd = addToPlanQuery.trim().toLowerCase();
      const available = getAllRecipes().filter((r) => {
        if (used.has(r.id) || !enabledSet.has(r.source)) return false;
        if (!qAdd) return true;
        const hay = `${r.title} ${(r.ingredients || []).map((i) => i.name).join(' ')}`.toLowerCase();
        return hay.includes(qAdd);
      });
      content = `
        <div class="modal-header">
          <h2>Gericht zum Plan hinzufügen</h2>
          <button type="button" class="icon-btn" data-action="close-modal" aria-label="Schliessen">×</button>
        </div>
        <div style="margin-bottom:12px;">
          <input id="add-to-plan-search" class="input" type="search" placeholder="Gericht oder Zutat suchen (${available.length} verfügbar)..." value="${escapeHtml(addToPlanQuery)}" data-action="add-to-plan-search" />
        </div>
        ${available
          .slice(0, 40)
          .map((recipe) => {
            const src = getSource(recipe.source);
            const info = evaluateRecipeCost(recipe, state.planInput.portionsPerRecipe, state.planInput.store, state.planInput.pantry);
            return `
              <div class="alt-item">
                <div class="alt-item-body">
                  <strong>${escapeHtml(recipe.title)}</strong>
                  <small>${escapeHtml(src.label)} · ${recipe.prepMinutes} Min. · ca. ${formatChf(info.buyCost)}</small>
                </div>
                <button type="button" class="btn btn-primary btn-sm" data-action="quick-add-to-plan" data-id="${recipe.id}">Hinzufügen</button>
              </div>
            `;
          })
          .join('')}
        ${available.length > 40 ? `<p class="muted-note">Zeige erste 40 von ${available.length} Gerichten — nutze die Suche oben zum Filtern.</p>` : ''}
      `;
    } else if (modalState.type === 'receiptPreview') {
      const idx = Math.max(0, Math.min(receiptScan.photos.length - 1, Number(modalState.index) || 0));
      const photoUrl = receiptScan.photos[idx];
      content = `
        <div class="modal-header">
          <h2>Kassenbeleg (Vorschau ${idx + 1}/${Math.max(1, receiptScan.photos.length)})</h2>
          <button type="button" class="icon-btn" data-action="close-modal" aria-label="Schliessen">×</button>
        </div>
        ${
          photoUrl
            ? `<div class="receipt-preview-frame"><img src="${photoUrl}" alt="Kassenbeleg Vorschau" /></div>`
            : `<p class="muted-note">Kein Vorschaubild vorhanden.</p>`
        }
        <p class="muted-note" style="margin-top:10px;">Dieses Foto dient nur kurz zur Kontrolle und wird nicht im Vorrat gespeichert.</p>
        <div style="display:flex;justify-content:flex-end;margin-top:12px;">
          <button type="button" class="btn btn-primary btn-sm" data-action="close-modal">Schliessen</button>
        </div>
      `;
    }

    modalRoot.innerHTML = `
      <div class="modal-backdrop" data-action="backdrop-close">
        <div class="modal" role="dialog" aria-modal="true">
          ${content}
        </div>
      </div>
    `;
  }

  function recordRecentRecipes(existing = [], newIds = []) {
    const merged = [];
    const seen = new Set();
    for (const id of [...newIds, ...(Array.isArray(existing) ? existing : [])]) {
      if (!id || seen.has(id)) continue;
      seen.add(id);
      merged.push(id);
      if (merged.length >= 28) break;
    }
    return merged;
  }

  function render() {
    const state = getState();
    updateThemeIcon();
    syncNav();

    if (activeTab === 'planner') {
      mainEl.innerHTML = renderPlannerView(state);
    } else if (activeTab === 'plan') {
      mainEl.innerHTML = renderPlanView(state);
    } else if (activeTab === 'shopping') {
      mainEl.innerHTML = renderShoppingView(state);
    } else if (activeTab === 'recipes') {
      mainEl.innerHTML = renderRecipesView(state);
    } else if (activeTab === 'stock') {
      mainEl.innerHTML = renderStockView(state);
    }
  }

  // ==================== HELPERS ====================

  function addEntryToPlan(recipeId, customPortions = null) {
    const state = getState();
    const dayPool = state.planInput.days.length > 0 ? state.planInput.days : ['mo'];
    let plan = state.currentPlan;
    if (!plan) {
      plan = {
        createdAt: new Date().toISOString(),
        store: state.planInput.store,
        budgetChf: state.planInput.budgetChf,
        pantryMode: state.planInput.pantryMode,
        entries: [],
        notices: []
      };
    }
    const nextDay = dayPool[plan.entries.length % dayPool.length];
    const defaultPortions = Math.max(
      1,
      Number(customPortions || state.planInput.portionsPerMeal || state.planInput.portionsPerRecipe || 2)
    );
    const addedRecipe = getAllRecipes().find((r) => r.id === recipeId);
    const existingSideIds = (plan.entries || []).map((e) => e.sideId).filter(Boolean);
    const autoSideId = addedRecipe
      ? pickBestSideDishForRecipe(addedRecipe, existingSideIds, {
          keepLowCarb: Number(state.planInput.targets?.lowcarb || 0) > 0
        })
      : null;
    const nextEntries = [
      ...plan.entries,
      {
        entryId: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        recipeId,
        day: nextDay,
        prepForNextDays: false,
        eatDays: [nextDay],
        workDays: [],
        homePortions: defaultPortions,
        portions: defaultPortions,
        workLunchPortions: 0,
        note: '',
        sideId: autoSideId,
        vegSideId: null,
        leftoverOfEntryId: null
      }
    ];
    setState({ currentPlan: { ...plan, entries: nextEntries }, checkedItems: {} });
    showToast('Zum Menüplan hinzugefügt');
  }

  function addPantryTags(raw) {
    const parts = String(raw || '')
      .split(/[,;\n]+/)
      .map((s) => canonicalizeFoodName(s))
      .filter(Boolean);
    if (parts.length === 0) return;
    const state = getState();
    const nextStock = (state.stock || []).map((s) => ({ ...s }));
    let changed = false;

    for (const part of parts) {
      const existing = findMatchingStockItem({ name: part }, nextStock);
      if (existing) {
        if (Number(existing.amount) <= 0) {
          existing.amount = getDefaultStockSpec(part).amount;
          changed = true;
        }
      } else {
        const spec = getDefaultStockSpec(part);
        nextStock.push({
          id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: part,
          amount: spec.amount,
          unit: spec.unit,
          aisle: spec.aisle
        });
        changed = true;
      }
    }
    if (!changed) return;
    setState({
      stock: nextStock,
      planInput: {
        ...state.planInput,
        pantry: syncPantryTagsFromStock(nextStock)
      },
      checkedItems: {}
    });
    render();
  }

  function getExportPayload() {
    const state = getState();
    const items = getResolvedShoppingItems(state);
    return formatShoppingListText(items, {
      includePrices: state.setup.includePricesInExport
    });
  }

  // ==================== EVENT DELEGATION ====================

  document.addEventListener('click', async (e) => {
    const navBtn = e.target.closest('[data-tab]');
    if (navBtn && !navBtn.dataset.action) {
      setTab(navBtn.dataset.tab);
      return;
    }

    const actionEl = e.target.closest('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    const state = getState();

    if (action === 'backdrop-close') {
      if (e.target === actionEl) closeModal();
      return;
    }

    if (action === 'close-modal') {
      closeModal();
      return;
    }

    if (action === 'go-tab') {
      setTab(actionEl.dataset.tab);
      return;
    }

    if (action === 'open-settings') {
      openModal({ type: 'settings' });
      return;
    }

    if (action === 'toggle-info-box') {
      const id = actionEl.dataset.infoId;
      if (!id) return;
      if (openInfoIds.has(id)) openInfoIds.delete(id);
      else openInfoIds.add(id);
      if (modalState) renderModal();
      else render();
      return;
    }

    if (action === 'toggle-setup-appliance') {
      const id = actionEl.dataset.id;
      const list = state.setup.appliances.includes(id)
        ? state.setup.appliances.filter((a) => a !== id)
        : [...state.setup.appliances, id];
      setState({ setup: { ...state.setup, appliances: list } });
      render();
      if (modalState?.type === 'settings') renderModal();
      return;
    }

    if (action === 'toggle-appliances-panel') {
      const currentlyOpen = appliancesExpanded !== null ? appliancesExpanded : !state.setup.completed;
      appliancesExpanded = !currentlyOpen;
      render();
      return;
    }

    if (action === 'dismiss-welcome') {
      setState({ setup: { ...state.setup, completed: true } });
      render();
      return;
    }

    if (action === 'scroll-step') {
      const targetEl = document.getElementById(actionEl.dataset.target);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }

    if (action === 'go-pantry-finder') {
      recipeViewMode = 'pantry';
      setTab('recipes');
      return;
    }

    if (action === 'set-pantry-quick-tab') {
      const rawIdx = actionEl.dataset.tabIdx;
      pantryQuickTab = rawIdx === 'all' ? 'all' : Number(rawIdx) || 0;
      render();
      return;
    }

    if (action === 'add-pantry-basics') {
      const nextStock = (state.stock || []).map((s) => ({ ...s }));
      let added = 0;
      for (const b of PANTRY_BASICS) {
        const existing = nextStock.find((s) => s.name.toLowerCase() === b.toLowerCase());
        if (!existing) {
          const spec = getDefaultStockSpec(b);
          nextStock.push({
            id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: b,
            amount: spec.amount,
            unit: spec.unit,
            aisle: spec.aisle
          });
          added += 1;
        } else if (Number(existing.amount) <= 0) {
          existing.amount = getDefaultStockSpec(b).amount;
          added += 1;
        }
      }
      if (added === 0) return;
      setState({
        stock: nextStock,
        planInput: {
          ...state.planInput,
          pantry: syncPantryTagsFromStock(nextStock)
        },
        checkedItems: {}
      });
      showToast('Basis-Gewürze hinzugefügt');
      render();
      return;
    }

    if (action === 'clear-pantry') {
      setState({
        stock: [],
        planInput: {
          ...state.planInput,
          pantry: []
        },
        checkedItems: {}
      });
      showToast('Vorrat geleert');
      render();
      return;
    }

    if (action === 'toggle-schedule-cell') {
      const day = actionEl.dataset.day;
      const field = actionEl.dataset.field;
      const currentSchedule = resolveWeekSchedule(state.planInput);
      const dayCfg = { ...currentSchedule[day] };

      // Reste zur Arbeit ist gesperrt, sobald am selben Tag Mittag gekocht oder gegessen wird
      if (field === 'workLeftover' && isWorkLeftoverBlockedForDay(dayCfg)) {
        return;
      }

      dayCfg[field] = !dayCfg[field];

      if ((field === 'cookLunch' || field === 'eatLunch') && (dayCfg.cookLunch || dayCfg.eatLunch)) {
        dayCfg.workLeftover = false;
      }
      if (field === 'cookLunch' && !dayCfg.cookLunch) {
        dayCfg.extraPortionsLunch = 0;
      }
      if (field === 'cookDinner' && !dayCfg.cookDinner) {
        dayCfg.prepForNextDays = false;
        dayCfg.extraPortionsDinner = 0;
        dayCfg.extraPortions = 0;
      }
      if (field === 'eatDinner' && !dayCfg.eatDinner) {
        dayCfg.prepForNextDays = false;
      }
      dayCfg.cook = Boolean(dayCfg.cookLunch || dayCfg.cookDinner);
      dayCfg.eat = Boolean(dayCfg.eatLunch || dayCfg.eatDinner);

      const nextSchedule = { ...currentSchedule, [day]: dayCfg };
      const cookDays = WEEKDAYS.map((w) => w.id).filter((id) => nextSchedule[id].cook);
      const anyWork = WEEKDAYS.some((w) => nextSchedule[w.id].workLeftover);
      setState({
        planInput: {
          ...state.planInput,
          weekSchedule: nextSchedule,
          days: cookDays,
          workLunch: anyWork
        }
      });
      render();
      return;
    }

    if (action === 'toggle-prep-ahead') {
      const day = actionEl.dataset.day;
      const currentSchedule = resolveWeekSchedule(state.planInput);
      const dayCfg = { ...currentSchedule[day] };
      if (!dayCfg.cookDinner) return;
      dayCfg.prepForNextDays = !dayCfg.prepForNextDays;
      const nextSchedule = { ...currentSchedule, [day]: dayCfg };
      setState({
        planInput: {
          ...state.planInput,
          weekSchedule: nextSchedule
        }
      });
      render();
      return;
    }

    if (action === 'step-session-extra') {
      const day = actionEl.dataset.day;
      const meal = actionEl.dataset.meal || 'dinner';
      const delta = Number(actionEl.dataset.delta || 0);
      const currentSchedule = resolveWeekSchedule(state.planInput);
      const dayCfg = { ...currentSchedule[day] };
      if (meal === 'lunch') {
        if (!dayCfg.cookLunch) return;
        dayCfg.extraPortionsLunch = Math.max(0, Math.min(12, Number(dayCfg.extraPortionsLunch || 0) + delta));
      } else {
        if (!dayCfg.cookDinner) return;
        const nextVal = Math.max(0, Math.min(12, Number(dayCfg.extraPortionsDinner || 0) + delta));
        dayCfg.extraPortionsDinner = nextVal;
        dayCfg.extraPortions = nextVal;
      }
      const nextSchedule = { ...currentSchedule, [day]: dayCfg };
      setState({
        planInput: {
          ...state.planInput,
          weekSchedule: nextSchedule
        }
      });
      render();
      return;
    }

    if (action === 'step-meal-portions') {
      const day = actionEl.dataset.day;
      const meal = actionEl.dataset.meal;
      const delta = Number(actionEl.dataset.delta || 0);
      const currentSchedule = resolveWeekSchedule(state.planInput);
      const dayCfg = { ...currentSchedule[day] };
      const defaultHome = Math.max(1, Math.min(12, Number(state.planInput.portionsPerMeal || state.setup.defaultPortions || 2)));
      const defaultWork = Math.max(1, Math.min(8, Number(state.planInput.workPortionsPerDay || 1)));

      if (meal === 'lunch') {
        const cur = dayCfg.lunchPortions !== null ? dayCfg.lunchPortions : defaultHome;
        const next = Math.max(1, Math.min(12, cur + delta));
        dayCfg.lunchPortions = next === defaultHome ? null : next;
      } else if (meal === 'dinner') {
        const cur = dayCfg.dinnerPortions !== null ? dayCfg.dinnerPortions : defaultHome;
        const next = Math.max(1, Math.min(12, cur + delta));
        dayCfg.dinnerPortions = next === defaultHome ? null : next;
      } else if (meal === 'work') {
        const cur = dayCfg.workPortions !== null ? dayCfg.workPortions : defaultWork;
        const next = Math.max(1, Math.min(8, cur + delta));
        dayCfg.workPortions = next === defaultWork ? null : next;
      } else {
        return;
      }

      const nextSchedule = { ...currentSchedule, [day]: dayCfg };
      setState({
        planInput: {
          ...state.planInput,
          weekSchedule: nextSchedule
        }
      });
      render();
      return;
    }

    if (action === 'step-portions-per-meal') {
      const current = Number(state.planInput.portionsPerMeal || state.setup.defaultPortions || 2);
      const next = Math.max(1, Math.min(12, current + Number(actionEl.dataset.delta)));
      setState({
        setup: { ...state.setup, defaultPortions: next },
        planInput: {
          ...state.planInput,
          portionsPerMeal: next,
          portionsPerRecipe: next
        }
      });
      render();
      return;
    }

    if (action === 'step-work-portions') {
      const current = Number(state.planInput.workPortionsPerDay || 1);
      const next = Math.max(1, Math.min(8, current + Number(actionEl.dataset.delta)));
      setState({
        planInput: {
          ...state.planInput,
          workPortionsPerDay: next
        }
      });
      render();
      return;
    }

    if (action === 'toggle-day') {
      const id = actionEl.dataset.id;
      const exists = state.planInput.days.includes(id);
      let next = exists
        ? state.planInput.days.filter((d) => d !== id)
        : [...state.planInput.days, id];
      if (next.length === 0) next = [id];
      const ordered = WEEKDAYS.map((w) => w.id).filter((wId) => next.includes(wId));
      setState({ planInput: { ...state.planInput, days: ordered } });
      render();
      return;
    }

    if (action === 'step-portions') {
      const next = Math.max(1, Math.min(8, state.planInput.portionsPerRecipe + Number(actionEl.dataset.delta)));
      setState({ planInput: { ...state.planInput, portionsPerRecipe: next } });
      render();
      return;
    }

    if (action === 'step-target') {
      const id = actionEl.dataset.id;
      const current = Number(state.planInput.targets[id] || 0);
      const maxVal = Math.max(7, Math.max(1, state.planInput.days.length) * 2);
      const next = Math.max(0, Math.min(maxVal, current + Number(actionEl.dataset.delta)));
      setState({
        planInput: {
          ...state.planInput,
          targets: { ...state.planInput.targets, [id]: next }
        }
      });
      render();
      return;
    }

    if (action === 'reset-targets') {
      const zeroed = {};
      CATEGORIES.forEach((c) => (zeroed[c.id] = 0));
      setState({ planInput: { ...state.planInput, targets: zeroed } });
      render();
      return;
    }

    if (action === 'quick-pantry') {
      addPantryTags(actionEl.dataset.tag);
      return;
    }

    if (action === 'remove-pantry') {
      const tag = String(actionEl.dataset.tag || '');
      const nextStock = (state.stock || []).filter((s) => s.name.toLowerCase() !== tag.toLowerCase());
      setState({
        stock: nextStock,
        planInput: {
          ...state.planInput,
          pantry: syncPantryTagsFromStock(nextStock)
        },
        checkedItems: {}
      });
      render();
      return;
    }

    if (action === 'step-stock-amount') {
      const id = actionEl.dataset.id;
      const dir = Number(actionEl.dataset.delta || 0);
      const nextStock = (state.stock || []).map((item) => {
        if (item.id !== id) return item;
        const step = getStockStep(item.unit);
        const nextAmt = roundQty(Math.max(0, (Number(item.amount) || 0) + dir * step));
        return { ...item, amount: nextAmt };
      });
      setState({
        stock: nextStock,
        planInput: {
          ...state.planInput,
          pantry: syncPantryTagsFromStock(nextStock)
        }
      });
      render();
      return;
    }

    if (action === 'remove-stock-item') {
      const id = actionEl.dataset.id;
      const nextStock = (state.stock || []).filter((s) => s.id !== id);
      setState({
        stock: nextStock,
        planInput: {
          ...state.planInput,
          pantry: syncPantryTagsFromStock(nextStock)
        },
        checkedItems: {}
      });
      showToast('Artikel aus Vorrat entfernt');
      render();
      return;
    }

    if (action === 'cancel-receipt-scan' || action === 'clear-receipt-scan') {
      resetReceiptScan();
      render();
      return;
    }

    if (action === 'add-receipt-item-row') {
      receiptScan.items = [
        ...receiptScan.items,
        createReceiptRow({ name: '', amount: '', unit: '', isKnownFood: true, selected: true })
      ];
      render();
      const inputs = document.querySelectorAll('.receipt-name-input');
      const lastInput = inputs[inputs.length - 1];
      if (lastInput) lastInput.focus();
      return;
    }

    if (action === 'confirm-receipt-food') {
      const id = actionEl.dataset.id;
      receiptScan.items = receiptScan.items.map((row) =>
        row.id === id ? { ...row, isKnownFood: true, selected: true } : row
      );
      render();
      return;
    }

    if (action === 'confirm-receipt-name') {
      const id = actionEl.dataset.id;
      receiptScan.items = receiptScan.items.map((row) =>
        row.id === id ? { ...row, needsNameCheck: false, hasPossibleBrand: false } : row
      );
      render();
      return;
    }

    if (action === 'remove-receipt-item') {
      const id = actionEl.dataset.id;
      receiptScan.items = receiptScan.items.filter((row) => row.id !== id);
      render();
      return;
    }

    if (action === 'reparse-receipt-text') {
      const parsed = parseReceiptText(receiptScan.rawText);
      receiptScan.items = parsed.map((item) => createReceiptRow(item));
      const knownCount = parsed.filter((i) => i.isKnownFood).length;
      const uncertainCount = parsed.filter((i) => !i.isKnownFood).length;
      showToast(
        parsed.length > 0
          ? `${knownCount} Lebensmittel erkannt${uncertainCount > 0 ? ` · ${uncertainCount} Rückfragen` : ''}`
          : 'Keine Lebensmittel im Text erkannt'
      );
      render();
      return;
    }

    if (action === 'preview-receipt-photo') {
      openModal({ type: 'receiptPreview', index: Number(actionEl.dataset.idx) || 0 });
      return;
    }

    if (action === 'confirm-receipt-import') {
      const { selectedRows, blockingRows, readyItems } = getReceiptImportSummary();
      if (selectedRows.length === 0) {
        showToast('Bitte mindestens ein Lebensmittel auswählen');
        return;
      }
      if (blockingRows.length > 0) {
        showToast('Bitte zuerst alle offenen Rückfragen (Menge, Einheit oder Name) ergänzen');
        return;
      }
      const { nextStock, addedCount } = addReceiptItemsToStock(state.stock || [], readyItems);
      setState({
        stock: nextStock,
        planInput: {
          ...state.planInput,
          pantry: syncPantryTagsFromStock(nextStock)
        },
        checkedItems: {}
      });
      resetReceiptScan();
      showToast(
        addedCount === 1
          ? '1 Lebensmittel vom Kassenbeleg in den Vorrat übernommen'
          : `${addedCount} Lebensmittel vom Kassenbeleg in den Vorrat übernommen`
      );
      render();
      return;
    }

    if (action === 'stock-to-shopping') {
      const id = actionEl.dataset.id;
      const item = (state.stock || []).find((s) => s.id === id);
      if (!item) return;
      const forecast = computePlanStockForecast(getAllRecipes(), state.currentPlan, state.stock || []);
      const rec = forecast.byStockId[id];
      const spec = getDefaultStockSpec(item.name);
      const buyAmount =
        rec && rec.shortage > 0
          ? rec.shortage
          : rec && rec.plannedUse > 0 && rec.current <= 0
            ? rec.plannedUse
            : spec.amount;
      const customItem = {
        id: `ci-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: item.name,
        amount: roundQty(buyAmount),
        unit: item.unit,
        aisle: item.aisle || spec.aisle,
        chf: 0
      };
      setState({
        customShoppingItems: [...state.customShoppingItems, customItem]
      });
      showToast(`${item.name} (${formatStockAmount(buyAmount, item.unit)}) auf die Einkaufsliste gesetzt`);
      render();
      return;
    }

    if (action === 'toggle-entry-cooked') {
      const entryId = actionEl.dataset.entry;
      const plan = state.currentPlan;
      if (!plan) return;
      const entry = plan.entries.find((e) => e.entryId === entryId);
      if (!entry) return;
      const recipe = getAllRecipes().find((r) => r.id === entry.recipeId);
      if (!recipe) return;

      if (!entry.cooked) {
        const { nextStock, deducted } = applyRecipeCookedToStock(
          state.stock || [],
          recipe,
          entry.portions,
          entry.sideId || null,
          entry.vegSideId || null
        );
        const entries = plan.entries.map((item) =>
          item.entryId === entryId
            ? { ...item, cooked: true, stockDeductions: deducted }
            : item
        );
        setState({
          stock: nextStock,
          planInput: {
            ...state.planInput,
            pantry: syncPantryTagsFromStock(nextStock)
          },
          currentPlan: { ...plan, entries }
        });
        if (deducted.length > 0) {
          const summary = deducted
            .slice(0, 3)
            .map((d) => `${d.name} −${formatStockAmount(d.delta, d.unit)}`)
            .join(', ');
          showToast(`Gekocht: ${summary}${deducted.length > 3 ? ` (+${deducted.length - 3})` : ''}`);
        } else {
          showToast('Als gekocht markiert');
        }
      } else {
        const nextStock = revertRecipeCookedOnStock(state.stock || [], entry.stockDeductions || []);
        const entries = plan.entries.map((item) =>
          item.entryId === entryId
            ? { ...item, cooked: false, stockDeductions: [] }
            : item
        );
        setState({
          stock: nextStock,
          planInput: {
            ...state.planInput,
            pantry: syncPantryTagsFromStock(nextStock)
          },
          currentPlan: { ...plan, entries }
        });
        showToast('Rückgängig — Vorrat wiederhergestellt');
      }
      render();
      return;
    }

    if (action === 'transfer-checked-to-stock') {
      const resolved = getResolvedShoppingItems(state);
      const checkedBuy = resolved.filter((i) => i.done && !i.inPantry);
      if (checkedBuy.length === 0) {
        showToast('Keine abgehakten Einkäufe zum Übernehmen');
        return;
      }
      const { nextStock, addedCount } = addPurchasedItemsToStock(state.stock || [], checkedBuy);
      const transferredCustomIds = new Set(checkedBuy.filter((i) => i.isCustom).map((i) => i.customId));
      const nextCustomItems = state.customShoppingItems.filter((c) => !transferredCustomIds.has(c.id));
      const nextChecked = { ...state.checkedItems };
      for (const item of checkedBuy) {
        delete nextChecked[item.key];
      }
      setState({
        stock: nextStock,
        planInput: {
          ...state.planInput,
          pantry: syncPantryTagsFromStock(nextStock)
        },
        customShoppingItems: nextCustomItems,
        checkedItems: nextChecked
      });
      showToast(`${addedCount} ${addedCount === 1 ? 'Artikel' : 'Artikel'} in den Vorrat übernommen`);
      render();
      return;
    }

    if (action === 'toggle-source') {
      const id = actionEl.dataset.id;
      const current =
        Array.isArray(state.planInput.enabledSources) && state.planInput.enabledSources.length > 0
          ? state.planInput.enabledSources
          : SOURCES.map((s) => s.id);
      const list = current.includes(id)
        ? current.filter((s) => s !== id)
        : [...current, id];
      if (list.length === 0) {
        showToast('Mindestens eine Rezept-Datenbank muss aktiv bleiben');
        return;
      }
      setState({ planInput: { ...state.planInput, enabledSources: list } });
      render();
      if (modalState?.type === 'settings') renderModal();
      return;
    }

    if (action === 'enable-all-sources') {
      setState({
        planInput: {
          ...state.planInput,
          enabledSources: SOURCES.map((s) => s.id)
        }
      });
      render();
      if (modalState?.type === 'settings') renderModal();
      showToast('Alle 7 Datenbanken aktiviert');
      return;
    }

    if (action === 'generate-plan' || action === 'reroll-plan') {
      const schedule = resolveWeekSchedule(state.planInput);
      const hasCookDay = WEEKDAYS.some((w) => schedule[w.id].cook);
      if (!hasCookDay) {
        showToast('Bitte markiere mindestens 1 Kochtag');
        if (activeTab !== 'planner') {
          setTab('planner');
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
      }

      const isReroll = action === 'reroll-plan';
      let excludeRecipeIds = [];
      if (isReroll && state.currentPlan && Array.isArray(state.currentPlan.entries)) {
        for (const e of state.currentPlan.entries) {
          recentPlanRecipeIds.add(e.recipeId);
        }
        const allMainCount = getAllRecipes().filter((r) => !r.isLeftover).length;
        const needed = WEEKDAYS.filter((w) => schedule[w.id].cook).length;
        if (allMainCount - recentPlanRecipeIds.size < needed * 2) {
          recentPlanRecipeIds = new Set(state.currentPlan.entries.map((e) => e.recipeId));
        }
        excludeRecipeIds = Array.from(recentPlanRecipeIds);
      } else {
        recentPlanRecipeIds = new Set();
      }
      recentSlotRecipeIds.clear();

      const plan = generateMenuPlan(getAllRecipes(), state.planInput, state.setup.appliances, {
        excludeRecipeIds,
        recentRecipeIds: state.recentRecipeIds || [],
        reroll: isReroll
      });
      const updatedRecent = recordRecentRecipes(
        state.recentRecipeIds,
        plan.entries.map((e) => e.recipeId)
      );
      setState({
        setup: { ...state.setup, completed: true },
        currentPlan: plan,
        checkedItems: {},
        recentRecipeIds: updatedRecent
      });
      appliancesExpanded = false;
      openNoteEntryId = null;
      showToast(isReroll ? 'Menüplan komplett neu gewürfelt!' : 'Menüplan erstellt!');
      setTab('plan');
      return;
    }

    if (action === 'reroll-entry') {
      const entryId = actionEl.dataset.entry;
      const plan = state.currentPlan;
      if (!plan) return;
      const currentEntry = plan.entries.find((e) => e.entryId === entryId);
      if (!currentEntry) return;

      const history = recentSlotRecipeIds.get(entryId) || new Set();
      history.add(currentEntry.recipeId);
      recentSlotRecipeIds.set(entryId, history);

      const picked = pickRerollRecipeForEntry(
        getAllRecipes(),
        plan,
        entryId,
        state.planInput,
        state.setup.appliances,
        {
          excludeRecipeIds: Array.from(history),
          recentRecipeIds: state.recentRecipeIds || []
        }
      );
      if (!picked) {
        showToast('Keine weitere Alternative gefunden');
        return;
      }
      history.add(picked.id);

      const isNewLeftover = Boolean(picked.isLeftover);
      const otherSideIds = plan.entries
        .filter((i) => i.entryId !== entryId)
        .map((i) => i.sideId)
        .filter(Boolean);
      const nextSideId = isNewLeftover
        ? null
        : pickBestSideDishForRecipe(picked, otherSideIds, {
            keepLowCarb: Number(state.planInput.targets?.lowcarb || 0) > 0
          });
      const entries = plan.entries.map((item) => {
        if (item.entryId === entryId) {
          return {
            ...item,
            recipeId: picked.id,
            sideId: nextSideId,
            cooked: false,
            stockDeductions: [],
            leftoverOfEntryId: isNewLeftover ? item.leftoverOfEntryId : null
          };
        }
        if (item.leftoverOfEntryId === entryId) {
          return { ...item, leftoverOfEntryId: null };
        }
        return item;
      });
      setState({
        currentPlan: { ...plan, entries, notices: [] },
        checkedItems: {},
        recentRecipeIds: recordRecentRecipes(state.recentRecipeIds, [picked.id])
      });
      showToast(`Neu gewürfelt: ${picked.title}`);
      render();
      return;
    }

    if (action === 'open-swap') {
      openModal({ type: 'swap', entryId: actionEl.dataset.entry });
      return;
    }

    if (action === 'confirm-swap') {
      const { entry, recipe } = actionEl.dataset;
      const newRecipe = getAllRecipes().find((r) => r.id === recipe);
      const isNewLeftover = Boolean(newRecipe && newRecipe.isLeftover);
      const otherSideIds = state.currentPlan.entries
        .filter((i) => i.entryId !== entry)
        .map((i) => i.sideId)
        .filter(Boolean);
      const nextSideId =
        newRecipe && !isNewLeftover
          ? pickBestSideDishForRecipe(newRecipe, otherSideIds, {
              keepLowCarb: Number(state.planInput.targets?.lowcarb || 0) > 0
            })
          : null;
      const entries = state.currentPlan.entries.map((item) => {
        if (item.entryId === entry) {
          return {
            ...item,
            recipeId: recipe,
            sideId: nextSideId,
            cooked: false,
            stockDeductions: [],
            leftoverOfEntryId: isNewLeftover ? item.leftoverOfEntryId : null
          };
        }
        if (item.leftoverOfEntryId === entry) {
          return { ...item, leftoverOfEntryId: null };
        }
        return item;
      });
      setState({
        currentPlan: { ...state.currentPlan, entries, notices: [] },
        checkedItems: {},
        recentRecipeIds: recordRecentRecipes(state.recentRecipeIds, [recipe])
      });
      closeModal();
      showToast('Gericht getauscht & Einkaufsliste aktualisiert');
      render();
      return;
    }

    if (action === 'open-add-to-plan') {
      addToPlanQuery = '';
      openModal({ type: 'addToPlan' });
      return;
    }

    if (action === 'set-recipe-mode') {
      recipeViewMode = actionEl.dataset.mode === 'pantry' ? 'pantry' : 'catalog';
      pantryFinder.spotlightId = null;
      render();
      return;
    }

    if (action === 'step-pantry-portions') {
      const cur = Number(pantryFinder.portions || state.planInput.portionsPerMeal || state.planInput.portionsPerRecipe || 2);
      pantryFinder.portions = Math.max(1, Math.min(12, cur + Number(actionEl.dataset.delta || 0)));
      render();
      return;
    }

    if (action === 'pantry-random-pick') {
      const portions = Math.max(
        1,
        Math.min(12, Number(pantryFinder.portions || state.planInput.portionsPerMeal || state.planInput.portionsPerRecipe || 2))
      );
      const res = findRecipesByPantry(getAllRecipes(), state.planInput.pantry || [], {
        portions,
        storeId: state.planInput.store,
        appliances: state.setup.appliances,
        onlyCompatible: pantryFinder.onlyCompatible,
        category: pantryFinder.category,
        sortBy: pantryFinder.sortBy,
        enabledSources: state.planInput.enabledSources,
        limit: 12
      });
      if (res.items.length === 0) {
        showToast('Keine Treffer zum Auswürfeln vorhanden');
        return;
      }
      const pool = res.items.filter((x) => x.recipe.id !== pantryFinder.spotlightId);
      const pickPool = pool.length > 0 ? pool : res.items;
      const picked = pickPool[Math.floor(Math.random() * pickPool.length)];
      pantryFinder.spotlightId = picked.recipe.id;
      showToast(`Vorschlag: ${picked.recipe.title}`);
      render();
      return;
    }

    if (action === 'load-more-pantry-matches') {
      pantryFinder.limit += 24;
      render();
      return;
    }

    if (action === 'load-more-recipes') {
      recipeDisplayLimit += 40;
      render();
      return;
    }

    if (action === 'quick-add-to-plan') {
      const pVal = actionEl.dataset.portions ? Number(actionEl.dataset.portions) : null;
      addEntryToPlan(actionEl.dataset.id, pVal);
      if (modalState?.type === 'addToPlan') closeModal();
      render();
      return;
    }

    if (action === 'step-entry-portions') {
      const entryId = actionEl.dataset.entry;
      const delta = Number(actionEl.dataset.delta);
      const entries = state.currentPlan.entries.map((item) => {
        if (item.entryId !== entryId) return item;
        const nextPortions = Math.max(1, Math.min(24, item.portions + delta));
        const prevWork = Number(item.workLunchPortions || 0);
        const keepWork = Math.min(prevWork, Math.max(0, nextPortions - 1));
        const nextHome = Math.max(0, nextPortions - keepWork);
        return {
          ...item,
          portions: nextPortions,
          homePortions: nextHome,
          workLunchPortions: keepWork
        };
      });
      setState({ currentPlan: { ...state.currentPlan, entries } });
      render();
      return;
    }

    if (action === 'remove-entry') {
      const entryId = actionEl.dataset.entry;
      const entries = state.currentPlan.entries
        .filter((item) => item.entryId !== entryId)
        .map((item) =>
          item.leftoverOfEntryId === entryId ? { ...item, leftoverOfEntryId: null } : item
        );
      setState({ currentPlan: { ...state.currentPlan, entries } });
      showToast('Gericht entfernt');
      render();
      return;
    }

    if (action === 'add-leftover') {
      const parentId = actionEl.dataset.parent;
      const targetId = actionEl.dataset.target;
      const loRecipeId = actionEl.dataset.recipe;
      const targetEntry = targetId
        ? state.currentPlan.entries.find((e) => e.entryId === targetId)
        : findNextCookEntry(state.currentPlan.entries, parentId, 3);
      if (!targetEntry) {
        showToast('Kein passender Folgekochtag (max. 3 Tage später) vorhanden');
        return;
      }
      const nextEntries = applyLeftoverToNextCookDay(
        state.currentPlan.entries,
        parentId,
        targetEntry.entryId,
        loRecipeId
      );
      setState({
        currentPlan: {
          ...state.currentPlan,
          entries: nextEntries,
          notices: []
        },
        checkedItems: {}
      });
      showToast(`Reste-Idee am ${getWeekdayLabel(targetEntry.day)} angewendet!`);
      render();
      return;
    }

    if (action === 'toggle-note') {
      const entryId = actionEl.dataset.entry;
      openNoteEntryId = openNoteEntryId === entryId ? null : entryId;
      render();
      return;
    }

    if (action === 'toggle-item') {
      const key = actionEl.dataset.key;
      const items = getResolvedShoppingItems(state);
      const item = items.find((i) => i.key === key);
      const current = item ? Boolean(item.done) : false;
      setState({
        checkedItems: { ...state.checkedItems, [key]: !current }
      });
      render();
      return;
    }

    if (action === 'delete-custom-item') {
      const id = actionEl.dataset.id;
      setState({
        customShoppingItems: state.customShoppingItems.filter((i) => i.id !== id)
      });
      render();
      return;
    }

    if (action === 'reset-checks') {
      setState({ checkedItems: {} });
      showToast('Häkchen zurückgesetzt');
      render();
      return;
    }

    if (action === 'export-plan-pdf') {
      const plan = state.currentPlan;
      if (!plan || !plan.entries || plan.entries.length === 0) {
        showToast('Noch kein Menüplan zum Exportieren vorhanden');
        return;
      }
      const printRoot = document.getElementById('pdf-print-root');
      if (!printRoot) return;
      const store = getStore(plan.store || state.planInput.store);
      const season = getCurrentSeason();
      const now = new Date();
      printRoot.innerHTML = buildMenuPlanPdfHtml({
        plan,
        allRecipes: getAllRecipes(),
        pantryTags: state.planInput.pantry || [],
        storeLabel: store.label,
        seasonLabel: season.label,
        generatedDate: now
      });

      const origTitle = document.title;
      const stamp = now.toISOString().slice(0, 10);
      document.title = `Menuplan-Schweiz-${stamp}`;
      const restoreTitle = () => {
        document.title = origTitle;
        window.removeEventListener('afterprint', restoreTitle);
      };
      window.addEventListener('afterprint', restoreTitle);
      showToast('PDF-Ansicht bereit — im Dialog «Als PDF sichern» wählen');
      window.print();
      setTimeout(restoreTitle, 3000);
      return;
    }

    if (action === 'export-shopping-pdf') {
      const allRecipes = getAllRecipes();
      const plan = state.currentPlan;
      const items = getResolvedShoppingItems(state);
      if (items.length === 0) {
        showToast('Einkaufsliste ist leer');
        return;
      }
      const printRoot = document.getElementById('pdf-print-root');
      if (!printRoot) return;
      const store = getStore((plan && plan.store) || state.planInput.store);
      const dishTitles = ((plan && plan.entries) || [])
        .map((e) => allRecipes.find((r) => r.id === e.recipeId)?.title)
        .filter(Boolean);
      const now = new Date();
      printRoot.innerHTML = buildShoppingListPdfHtml({
        items,
        storeLabel: store.label,
        includePrices: state.setup.includePricesInExport !== false,
        dishTitles,
        generatedDate: now
      });

      const origTitle = document.title;
      const stamp = now.toISOString().slice(0, 10);
      document.title = `Einkaufsliste-${stamp}`;
      const restoreTitle = () => {
        document.title = origTitle;
        window.removeEventListener('afterprint', restoreTitle);
      };
      window.addEventListener('afterprint', restoreTitle);
      showToast('PDF-Ansicht bereit — im Dialog «Als PDF sichern» wählen');
      window.print();
      setTimeout(restoreTitle, 3000);
      return;
    }

    if (action === 'export-reminders') {
      const text = getExportPayload();
      if (!text) {
        showToast('Keine offenen Artikel zum Exportieren');
        return;
      }
      await copyToClipboard(text);
      if (!isAppleDevice()) {
        const shared = await shareShoppingList(text);
        if (!shared) {
          showToast('Einkaufsliste in die Zwischenablage kopiert!');
        }
        return;
      }
      const url = buildAppleShortcutUrl(text, state.setup.shortcutName || DEFAULT_SHORTCUT_NAME);
      showToast('Liste kopiert & Kurzbefehl wird geöffnet...');
      window.location.href = url;
      return;
    }

    if (action === 'copy-list') {
      const text = getExportPayload();
      if (!text) {
        showToast('Keine offenen Artikel');
        return;
      }
      const ok = await copyToClipboard(text);
      showToast(ok ? 'Einkaufsliste kopiert!' : 'Kopieren fehlgeschlagen');
      return;
    }

    if (action === 'share-list') {
      const text = getExportPayload();
      if (!text) {
        showToast('Keine offenen Artikel');
        return;
      }
      const ok = await shareShoppingList(text);
      if (!ok) {
        await copyToClipboard(text);
        showToast('Teilen nicht verfügbar — Liste als Checkliste kopiert');
      }
      return;
    }

    if (action === 'open-bring') {
      const text = getExportPayload();
      if (!text) {
        showToast('Keine offenen Artikel');
        return;
      }
      await copyToClipboard(text);
      showToast('Checkliste kopiert — Bring! wird geöffnet...');
      window.open('https://web.getbring.com/', '_blank', 'noopener,noreferrer');
      return;
    }

    if (action === 'open-tutorial') {
      closeModal();
      openTutorial(0);
      return;
    }

    if (action === 'tutorial-close' || action === 'tutorial-finish') {
      closeTutorial();
      return;
    }

    if (action === 'tutorial-backdrop') {
      if (e.target === actionEl) closeTutorial();
      return;
    }

    if (action === 'tutorial-prev') {
      if (tutorialStep !== null && tutorialStep > 0) {
        tutorialStep -= 1;
        renderTutorial();
      }
      return;
    }

    if (action === 'tutorial-next') {
      if (tutorialStep !== null && tutorialStep < TUTORIAL_STEPS.length - 1) {
        tutorialStep += 1;
        renderTutorial();
      }
      return;
    }

    if (action === 'tutorial-goto') {
      openTutorial(Number(actionEl.dataset.idx || 0));
      return;
    }

    if (action === 'copy-share-link') {
      const ok = await copyToClipboard(getShareTourUrl());
      showToast(ok ? 'Freunde-Link kopiert!' : 'Kopieren fehlgeschlagen');
      return;
    }

    if (action === 'native-share-link') {
      const url = getShareTourUrl();
      if (navigator.share) {
        try {
          await navigator.share({
            title: 'Menüplan Schweiz',
            text: 'Schlanker, kostenloser Menüplaner für die Schweiz — probier es kurz aus:',
            url
          });
          return;
        } catch {
          // abgebrochen
        }
      }
      await copyToClipboard(url);
      showToast('Freunde-Link kopiert!');
      return;
    }

    if (action === 'reset-all') {
      if (confirm('Wirklich alle gespeicherten Daten (Geräte, Vorrat, Plan, Einstellungen) löschen?')) {
        resetAll();
        appliancesExpanded = null;
        pantryQuickTab = 0;
        closeModal();
        activeTab = 'planner';
        try {
          if (window.localStorage) window.localStorage.removeItem(TAB_STORAGE_KEY);
        } catch {
          // ignore
        }
        persistActiveTab('planner');
        showToast('Daten zurückgesetzt');
        render();
      }
    }
  });

  document.addEventListener('change', (e) => {
    const el = e.target;
    const action = el.dataset.action;
    if (!action) return;
    const state = getState();

    if (action === 'set-stock-amount') {
      const id = el.dataset.id;
      const raw = String(el.value || '').replace(',', '.');
      const val = roundQty(Math.max(0, Number(raw) || 0));
      const nextStock = (state.stock || []).map((item) =>
        item.id === id ? { ...item, amount: val } : item
      );
      setState({
        stock: nextStock,
        planInput: {
          ...state.planInput,
          pantry: syncPantryTagsFromStock(nextStock)
        }
      });
      render();
      return;
    }

    if (action === 'set-stock-unit') {
      const id = el.dataset.id;
      const nextUnit = normalizeStockUnit(el.value);
      const nextStock = (state.stock || []).map((item) =>
        item.id === id ? { ...item, unit: nextUnit } : item
      );
      setState({ stock: nextStock });
      render();
      return;
    }

    if (action === 'receipt-photo-input' || action === 'receipt-photo-append') {
      const files = el.files;
      const append = action === 'receipt-photo-append';
      if (files && files.length > 0) {
        handleReceiptFiles(files, { append });
      }
      el.value = '';
      return;
    }

    if (action === 'receipt-toggle-all') {
      const checked = Boolean(el.checked);
      receiptScan.items = receiptScan.items.map((row) =>
        row.isKnownFood ? { ...row, selected: checked } : row
      );
      render();
      return;
    }

    if (action === 'toggle-receipt-item') {
      const id = el.dataset.id;
      const checked = Boolean(el.checked);
      receiptScan.items = receiptScan.items.map((row) =>
        row.id === id ? { ...row, selected: checked } : row
      );
      render();
      return;
    }

    if (action === 'edit-receipt-item-unit') {
      const id = el.dataset.id;
      const rawVal = String(el.value || '').trim();
      const nextUnit = rawVal ? normalizeStockUnit(rawVal) : '';
      receiptScan.items = receiptScan.items.map((row) =>
        row.id === id ? { ...row, unit: nextUnit } : row
      );
      updateReceiptRowAndImportControls(id);
      return;
    }

    if (action === 'set-store') {
      const nextStore = el.value;
      setState({
        setup: { ...state.setup, store: nextStore },
        planInput: { ...state.planInput, store: nextStore },
        currentPlan: state.currentPlan ? { ...state.currentPlan, store: nextStore } : null
      });
      render();
      return;
    }

    if (action === 'set-budget') {
      const val = Math.max(0, Number(el.value || 0));
      setState({
        planInput: { ...state.planInput, budgetChf: val },
        currentPlan: state.currentPlan ? { ...state.currentPlan, budgetChf: val } : null
      });
      render();
      return;
    }

    if (action === 'toggle-pantry-mode') {
      setState({ planInput: { ...state.planInput, pantryMode: el.checked } });
      render();
      return;
    }

    if (action === 'toggle-leftovers') {
      setState({
        planInput: {
          ...state.planInput,
          includeLeftovers: el.checked,
          leftoversUserSet: true
        }
      });
      return;
    }

    if (action === 'toggle-work-lunch') {
      const enabled = el.checked;
      const nextEntries = state.currentPlan
        ? state.currentPlan.entries.map((item) =>
            item.leftoverOfEntryId
              ? item
              : {
                  ...item,
                  workLunchPortions: enabled && item.portions >= 2 ? 1 : 0
                }
          )
        : null;
      setState({
        planInput: { ...state.planInput, workLunch: enabled },
        currentPlan: state.currentPlan
          ? { ...state.currentPlan, workLunch: enabled, entries: nextEntries }
          : null
      });
      render();
      return;
    }

    if (action === 'change-entry-day') {
      const entryId = el.dataset.entry;
      const entries = state.currentPlan.entries.map((item) =>
        item.entryId === entryId ? { ...item, day: el.value } : item
      );
      setState({ currentPlan: { ...state.currentPlan, entries } });
      render();
      return;
    }

    if (action === 'change-entry-side') {
      const entryId = el.dataset.entry;
      const nextSideId = el.value || null;
      const entries = state.currentPlan.entries.map((item) =>
        item.entryId === entryId ? { ...item, sideId: nextSideId } : item
      );
      const chosenSide = getBasicSideById(nextSideId);
      setState({ currentPlan: { ...state.currentPlan, entries }, checkedItems: {} });
      showToast(chosenSide ? `Beilage ergänzt: ${chosenSide.label}` : 'Beilage entfernt');
      render();
      return;
    }

    if (action === 'change-entry-veg-side') {
      const entryId = el.dataset.entry;
      const nextVegSideId = el.value || null;
      const entries = state.currentPlan.entries.map((item) =>
        item.entryId === entryId ? { ...item, vegSideId: nextVegSideId } : item
      );
      const chosenVeg = getVegSideById(nextVegSideId);
      setState({ currentPlan: { ...state.currentPlan, entries }, checkedItems: {} });
      showToast(chosenVeg ? `Gemüse ergänzt: ${chosenVeg.label}` : 'Gemüse-Beilage entfernt');
      render();
      return;
    }

    if (action === 'pantry-finder-cat') {
      pantryFinder.category = el.value;
      pantryFinder.limit = 24;
      pantryFinder.spotlightId = null;
      render();
      return;
    }

    if (action === 'pantry-finder-sort') {
      pantryFinder.sortBy = el.value;
      pantryFinder.spotlightId = null;
      render();
      return;
    }

    if (action === 'pantry-finder-compatible') {
      pantryFinder.onlyCompatible = el.checked;
      pantryFinder.limit = 24;
      pantryFinder.spotlightId = null;
      render();
      return;
    }

    if (action === 'toggle-export-prices') {
      setState({ setup: { ...state.setup, includePricesInExport: el.checked } });
      return;
    }

    if (action === 'set-shortcut-name') {
      setState({ setup: { ...state.setup, shortcutName: el.value.trim() || DEFAULT_SHORTCUT_NAME } });
      return;
    }

    if (action === 'recipe-source-filter') {
      recipeFilter.source = el.value;
      recipeDisplayLimit = 40;
      render();
      return;
    }

    if (action === 'recipe-cat-filter') {
      recipeFilter.category = el.value;
      recipeDisplayLimit = 40;
      render();
      return;
    }

    if (action === 'recipe-compatible-only') {
      recipeFilter.onlyCompatible = el.checked;
      recipeDisplayLimit = 40;
      render();
      return;
    }

    if (action === 'set-target-priority') {
      const id = el.dataset.id;
      const val = Math.min(3, Math.max(0, Math.round(Number(el.value || 0))));
      setState({
        planInput: {
          ...state.planInput,
          targets: { ...state.planInput.targets, [id]: val }
        }
      });
      render();
      return;
    }

    if (action === 'recipe-leftovers-only') {
      recipeFilter.onlyLeftovers = el.checked;
      recipeDisplayLimit = 40;
      render();
    }
  });

  document.addEventListener('input', (e) => {
    const el = e.target;
    const action = el.dataset.action;
    if (!action) return;
    const state = getState();

    if (action === 'set-target-priority') {
      const id = el.dataset.id;
      const val = Math.min(3, Math.max(0, Math.round(Number(el.value || 0))));
      const label = TARGET_PRIORITY_LABELS[val] || 'Egal';
      el.style.setProperty('--slider-pct', `${Math.round((val / 3) * 100)}%`);
      el.setAttribute('aria-valuetext', label);
      const row = el.closest('[data-target-row]');
      if (row) row.classList.toggle('active', val > 0);
      const badge = document.querySelector(`[data-target-label="${id}"]`);
      if (badge) {
        badge.textContent = label;
        badge.classList.toggle('is-set', val > 0);
      }
      const nextTargets = { ...state.planInput.targets, [id]: val };
      setState({ planInput: { ...state.planInput, targets: nextTargets } });
      const activeCount = CATEGORIES.filter((c) => Number(nextTargets[c.id] || 0) > 0).length;
      const pillSummary = document.getElementById('step-targets-pill-summary');
      if (pillSummary) {
        pillSummary.textContent =
          activeCount > 0 ? `${activeCount} ${activeCount === 1 ? 'Priorität' : 'Prioritäten'}` : 'Auto-Mix';
      }
      return;
    }

    if (action === 'edit-note') {
      const entryId = el.dataset.entry;
      const entries = state.currentPlan.entries.map((item) =>
        item.entryId === entryId ? { ...item, note: el.value } : item
      );
      setState({ currentPlan: { ...state.currentPlan, entries } });
      return;
    }

    if (action === 'edit-receipt-item-name') {
      const id = el.dataset.id;
      const row = receiptScan.items.find((r) => r.id === id);
      if (row) {
        row.name = el.value;
        row.needsNameCheck = false;
        row.hasPossibleBrand = false;
        updateReceiptRowAndImportControls(id);
      }
      return;
    }

    if (action === 'edit-receipt-item-amount') {
      const id = el.dataset.id;
      const row = receiptScan.items.find((r) => r.id === id);
      if (row) {
        const raw = String(el.value || '').replace(',', '.').trim();
        row.amount = raw === '' ? '' : roundQty(Math.max(0, Number(raw) || 0));
        updateReceiptRowAndImportControls(id);
      }
      return;
    }

    if (action === 'edit-receipt-raw-text') {
      receiptScan.rawText = el.value;
      return;
    }

    if (action === 'recipe-search') {
      recipeFilter.query = el.value;
      recipeDisplayLimit = 40;
      const pos = el.selectionStart;
      render();
      const ref = document.getElementById('recipe-search');
      if (ref) {
        ref.focus();
        if (pos !== null) ref.setSelectionRange(pos, pos);
      }
      return;
    }

    if (action === 'add-to-plan-search') {
      addToPlanQuery = el.value;
      const pos = el.selectionStart;
      renderModal();
      const ref = document.getElementById('add-to-plan-search');
      if (ref) {
        ref.focus();
        if (pos !== null) ref.setSelectionRange(pos, pos);
      }
    }
  });

  document.addEventListener('submit', async (e) => {
    const form = e.target;
    const action = form.dataset.action;
    if (!action) return;
    e.preventDefault();
    const state = getState();

    if (action === 'add-pantry-form') {
      const input = form.querySelector('input');
      const inputId = input ? input.id : '';
      if (input && input.value.trim()) {
        addPantryTags(input.value);
        if (inputId) {
          const nextInput = document.getElementById(inputId);
          if (nextInput) nextInput.focus();
        }
      }
      return;
    }

    if (action === 'add-custom-item') {
      const nameInput = document.getElementById('custom-item-name');
      const chfInput = document.getElementById('custom-item-chf');
      const name = (nameInput?.value || '').trim();
      if (!name) return;
      const item = {
        id: `ci-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        amount: 0,
        unit: '',
        aisle: 'Sonstiges',
        chf: Number(chfInput?.value || 0)
      };
      setState({
        customShoppingItems: [...state.customShoppingItems, item]
      });
      render();
      return;
    }

    if (action === 'add-stock-item') {
      const nameEl = document.getElementById('stock-add-name');
      const amtEl = document.getElementById('stock-add-amount');
      const unitEl = document.getElementById('stock-add-unit');
      const rawName = (nameEl?.value || '').trim();
      const name = canonicalizeFoodName(rawName);
      if (!name) return;
      const spec = getDefaultStockSpec(name);
      const rawAmt = String(amtEl?.value || '').replace(',', '.').trim();
      const amount = rawAmt === '' ? spec.amount : roundQty(Math.max(0, Number(rawAmt) || 0));
      const unit = rawAmt === '' ? spec.unit : normalizeStockUnit(unitEl?.value || spec.unit);

      const nextStock = (state.stock || []).map((s) => ({ ...s }));
      const existing = findMatchingStockItem({ name }, nextStock);
      if (existing) {
        const conv = convertStockAmount(amount, unit, existing.unit, name);
        if (conv !== null && conv > 0) {
          existing.amount = roundQty((Number(existing.amount) || 0) + conv);
        } else {
          existing.amount = amount;
          existing.unit = unit;
        }
      } else {
        nextStock.push({
          id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name,
          amount,
          unit,
          aisle: spec.aisle
        });
      }
      setState({
        stock: nextStock,
        planInput: {
          ...state.planInput,
          pantry: syncPantryTagsFromStock(nextStock)
        },
        checkedItems: {}
      });
      showToast(`${name} (${formatStockAmount(amount, unit)}) im Vorrat gespeichert`);
      render();
      const ref = document.getElementById('stock-add-name');
      if (ref) ref.focus();
      return;
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (tutorialStep !== null) closeTutorial();
      else if (modalState) closeModal();
    } else if (tutorialStep !== null && e.key === 'ArrowRight') {
      if (tutorialStep < TUTORIAL_STEPS.length - 1) {
        tutorialStep += 1;
        renderTutorial();
      }
    } else if (tutorialStep !== null && e.key === 'ArrowLeft') {
      if (tutorialStep > 0) {
        tutorialStep -= 1;
        renderTutorial();
      }
    }
  });

  // Header Buttons
  document.getElementById('brand-btn').addEventListener('click', () => setTab('planner'));
  document.getElementById('settings-btn').addEventListener('click', () => openModal({ type: 'settings' }));
  document.getElementById('theme-toggle').addEventListener('click', () => {
    toggleTheme();
    updateThemeIcon();
  });

  window.addEventListener('hashchange', () => {
    const next = String(window.location.hash || '').replace(/^#/, '').trim();
    if (VALID_TABS.has(next) && next !== activeTab) {
      activeTab = next;
      try {
        if (!isFreshPreviewMode() && window.localStorage) {
          window.localStorage.setItem(TAB_STORAGE_KEY, next);
        }
      } catch {
        // ignore
      }
      syncNav();
      render();
    }
  });

  checkInitialTourParam();

  return { render };
}
