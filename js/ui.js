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
import { createCookModeController, parseStepLines } from './cookmode.js';
import { icon } from './icons.js';
import {
  compressImageFile,
  rotateAndCropDataUrl,
  savePhotoRecord,
  deletePhotos,
  getPhotosForRecipe
} from './photos.js';
import { recognizeRecipeFromPhotos } from './ocr.js';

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
  const VALID_TABS = new Set(['planner', 'plan', 'shopping', 'recipes', 'custom']);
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
  let modalState = null; // { type: 'settings' | 'swap' | 'addRecipe' | 'addToPlan', entryId?, editRecipeId? }
  let modalDraftPhotos = []; // [{ id, dataUrl, thumbUrl, isNew? }]
  let modalOcrState = { running: false, progress: 0, label: '', done: false, error: '', rawText: '', engine: '' };
  let modalOcrRunId = 0;
  let cropState = null; // { photoIdx, rotationDeg, top, bottom, left, right }
  let lightboxState = null; // { photos: [], index: 0, title: '', zoomed: false }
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

  const mainEl = document.getElementById('main-content');
  const modalRoot = document.getElementById('modal-root');
  const toastRoot = document.getElementById('toast-root');
  const themeIconEl = document.getElementById('theme-icon');
  let lightboxRoot = null;

  function ensureLightboxRoot() {
    if (!lightboxRoot) {
      lightboxRoot = document.getElementById('lightbox-root');
      if (!lightboxRoot) {
        lightboxRoot = document.createElement('div');
        lightboxRoot.id = 'lightbox-root';
        document.body.appendChild(lightboxRoot);
      }
    }
    return lightboxRoot;
  }

  function openLightbox(photos, index = 0, title = '') {
    if (!Array.isArray(photos) || photos.length === 0) return;
    lightboxState = {
      photos,
      index: Math.max(0, Math.min(photos.length - 1, Number(index) || 0)),
      title: title || 'Rezept-Foto',
      zoomed: false
    };
    renderLightbox();
  }

  function closeLightbox() {
    lightboxState = null;
    if (lightboxRoot) lightboxRoot.innerHTML = '';
  }

  function renderLightbox() {
    const root = ensureLightboxRoot();
    if (!lightboxState || lightboxState.photos.length === 0) {
      root.innerHTML = '';
      return;
    }
    const { photos, index, title, zoomed } = lightboxState;
    const current = photos[index];
    root.innerHTML = `
      <div class="lightbox-backdrop" data-action="lightbox-backdrop">
        <header class="lightbox-header">
          <div class="lightbox-title">
            <strong>${escapeHtml(title)}</strong>
            <span class="tabular">${photos.length > 1 ? `Seite ${index + 1} von ${photos.length}` : 'Rezept-Foto'}</span>
          </div>
          <div class="lightbox-actions">
            <button type="button" class="btn btn-sm" data-action="lightbox-zoom">
              ${zoomed ? `${icon('zoomOut', 14)} Anpassen` : `${icon('zoomIn', 14)} Vergrössern`}
            </button>
            <button type="button" class="icon-btn" data-action="lightbox-close" aria-label="Schliessen">×</button>
          </div>
        </header>
        <div class="lightbox-stage ${zoomed ? 'zoomed' : ''}">
          <img src="${current.dataUrl}" alt="${escapeHtml(title)} — Seite ${index + 1}" />
        </div>
        ${
          photos.length > 1
            ? `<footer class="lightbox-footer">
                <button type="button" class="btn btn-sm" data-action="lightbox-prev" ${index === 0 ? 'disabled' : ''}>← Vorherige</button>
                <div class="chip-row">
                  ${photos
                    .map(
                      (_, idx) => `
                      <button type="button" class="chip chip-sm ${idx === index ? 'selected' : ''}" data-action="lightbox-goto" data-idx="${idx}">
                        ${idx + 1}
                      </button>`
                    )
                    .join('')}
                </div>
                <button type="button" class="btn btn-sm" data-action="lightbox-next" ${index >= photos.length - 1 ? 'disabled' : ''}>Nächste →</button>
              </footer>`
            : ''
        }
      </div>
    `;
  }

  const cookMode = createCookModeController({
    getState,
    setState,
    getSource,
    showToast,
    getPhotosForRecipe,
    openLightbox
  });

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
    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === activeTab);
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
    modalOcrRunId += 1;
    modalOcrState = { running: false, progress: 0, label: '', done: false, error: '', rawText: '' };
    if (next && next.type === 'addRecipe') {
      if (next.editRecipeId) {
        const existing = getState().customRecipes.find((r) => r.id === next.editRecipeId);
        modalDraftPhotos = existing
          ? getPhotosForRecipe(existing).map((p) => ({ ...p, isNew: false }))
          : [];
      } else {
        modalDraftPhotos = Array.isArray(next.initialPhotos) ? [...next.initialPhotos] : [];
      }
    } else {
      modalDraftPhotos = [];
    }
    renderModal();
  }

  function closeModal() {
    modalState = null;
    modalDraftPhotos = [];
    cropState = null;
    renderCropOverlay();
    modalOcrRunId += 1;
    modalOcrState = { running: false, progress: 0, label: '', done: false, error: '', rawText: '', engine: '' };
    modalRoot.innerHTML = '';
  }

  const TUTORIAL_STEPS = [
    {
      kicker: 'Schritt 1 von 5',
      iconName: 'calendar',
      title: 'Wochentage & Vorkochen markieren',
      body: 'Wähle direkt zu Beginn, an welchen Tagen du kochst, zu Hause isst und Reste zur Arbeit mitnimmst. Du kannst auch am Vorabend vorkochen (z. B. Dienstag Abend für Mittwoch & Donnerstag) und pro Kochtag Extra-Portionen für Gäste angeben.'
    },
    {
      kicker: 'Schritt 2 von 5',
      iconName: 'cook',
      title: 'Vorhandene Lebensmittel, Budget & Küche',
      body: 'Gib direkt im Planer an, welche Lebensmittel du schon zu Hause hast — sie werden automatisch vom Budget und der Einkaufsliste abgezogen. Dazu wählst du deinen Schweizer Laden (Migros, Coop, Denner oder Lidl/Aldi) und deine Küchengeräte.'
    },
    {
      kicker: 'Schritt 3 von 5',
      iconName: 'refresh',
      title: 'Neu würfeln & Reste-Ideen',
      body: 'Passt dir ein Gericht nicht, würfle einzelne Menüs oder den gesamten Plan mit einem Klick neu. Gibt es eine passende Reste-Idee (z. B. Risotto zu Arancini), wird sie direkt am Folgekochtag angewendet.'
    },
    {
      kicker: 'Schritt 4 von 5',
      iconName: 'check',
      title: 'Einkaufsliste & Kochmodus',
      body: 'Alle Mengen werden automatisch berechnet, nach Abteilungen sortiert und lassen sich per 1-Tap an Apple Erinnerungen senden. Im Kochmodus bleibt dein Display wach und der Küchentimer läuft direkt mit.'
    },
    {
      kicker: 'Schritt 5 von 5',
      iconName: 'camera',
      title: 'Eigene Kochbuch-Rezepte per Foto',
      body: 'Unter «Eigene Rezepte» fotografierst du einfach eine Kochbuchseite ab — die Texterkennung liest Titel, Mengen und Anleitung automatisch aus. Alles bleibt kostenlos, ohne Login und lokal auf deinem Gerät.'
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

  let cropRoot = null;
  function ensureCropRoot() {
    if (!cropRoot) {
      cropRoot = document.getElementById('crop-root');
      if (!cropRoot) {
        cropRoot = document.createElement('div');
        cropRoot.id = 'crop-root';
        document.body.appendChild(cropRoot);
      }
    }
    return cropRoot;
  }

  function openCropOverlay(photoIdx) {
    if (photoIdx < 0 || photoIdx >= modalDraftPhotos.length) return;
    cropState = { photoIdx, rotationDeg: 0, top: 0, bottom: 0, left: 0, right: 0 };
    renderCropOverlay();
  }

  function closeCropOverlay() {
    cropState = null;
    renderCropOverlay();
  }

  function updateCropFrameLive() {
    const box = document.getElementById('crop-frame-box');
    if (!box || !cropState) return;
    box.style.top = `${cropState.top}%`;
    box.style.bottom = `${cropState.bottom}%`;
    box.style.left = `${cropState.left}%`;
    box.style.right = `${cropState.right}%`;
  }

  function renderCropOverlay() {
    const root = ensureCropRoot();
    if (!cropState || !modalDraftPhotos[cropState.photoIdx]) {
      root.innerHTML = '';
      return;
    }
    const photo = modalDraftPhotos[cropState.photoIdx];
    const { rotationDeg, top, bottom, left, right } = cropState;
    root.innerHTML = `
      <div class="crop-overlay" role="dialog" aria-modal="true" aria-label="Foto drehen und zuschneiden">
        <header class="lightbox-header">
          <div class="lightbox-title">
            <strong>Foto drehen & zuschneiden</strong>
            <span>Nur den Rezepttext im blauen Rahmen lassen</span>
          </div>
          <button type="button" class="icon-btn" data-action="crop-close" aria-label="Abbrechen">×</button>
        </header>

        <div class="crop-stage">
          <div class="crop-frame-wrap">
            <img
              src="${photo.dataUrl}"
              alt="Foto zuschneiden"
              style="transform:rotate(${rotationDeg}deg);"
            />
            <div
              id="crop-frame-box"
              class="crop-frame-box"
              style="top:${top}%;bottom:${bottom}%;left:${left}%;right:${right}%;"
            ></div>
          </div>
        </div>

        <footer class="crop-controls">
          <div class="chip-row" style="justify-content:center;margin-bottom:10px;">
            <button type="button" class="btn btn-sm" data-action="crop-rotate" data-delta="-90">
              ${icon('rotateLeft', 14)} 90° links
            </button>
            <button type="button" class="btn btn-sm" data-action="crop-rotate" data-delta="90">
              ${icon('rotateRight', 14)} 90° rechts
            </button>
            <button type="button" class="btn btn-sm" data-action="crop-reset">Zurücksetzen</button>
          </div>

          <div class="crop-sliders">
            <label><span>Oben</span><input type="range" min="0" max="42" value="${top}" data-action="crop-slider" data-edge="top" /></label>
            <label><span>Unten</span><input type="range" min="0" max="42" value="${bottom}" data-action="crop-slider" data-edge="bottom" /></label>
            <label><span>Links</span><input type="range" min="0" max="42" value="${left}" data-action="crop-slider" data-edge="left" /></label>
            <label><span>Rechts</span><input type="range" min="0" max="42" value="${right}" data-action="crop-slider" data-edge="right" /></label>
          </div>

          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
            <button type="button" class="btn btn-sm" data-action="crop-close">Abbrechen</button>
            <button type="button" class="btn btn-sm btn-primary" data-action="crop-apply">
              ${icon('crop', 14)} Übernehmen & Text erkennen
            </button>
          </div>
        </footer>
      </div>
    `;
  }

  function renderModalOcrStatusHtml() {
    if (modalOcrState.running) {
      return `
        <div class="ocr-banner ocr-banner-active">
          <div class="ocr-banner-head">
            <span>${icon('note', 14)} <strong>${escapeHtml(modalOcrState.label || 'Texterkennung läuft...')}</strong></span>
            <span class="tabular">${modalOcrState.progress} %</span>
          </div>
          <div class="progress-track" style="margin:6px 0 0;">
            <div class="progress-fill" style="width:${modalOcrState.progress}%;"></div>
          </div>
        </div>
      `;
    }
    if (modalOcrState.error) {
      return `
        <div class="ocr-banner ocr-banner-error">
          ${icon('alert', 14)} ${escapeHtml(modalOcrState.error)}
        </div>
      `;
    }
    if (modalOcrState.done) {
      const modeLabel =
        modalOcrState.engine === 'gemini'
          ? 'KI-Texterkennung (Gemini)'
          : 'Lokale Texterkennung';
      return `
        <div class="ocr-banner ocr-banner-done">
          <div class="ocr-banner-head">
            <span>${icon('check', 14)} <strong>${modeLabel} abgeschlossen</strong> — bitte kurz prüfen.</span>
          </div>
          ${
            modalOcrState.engine !== 'gemini'
              ? `<div style="font-size:0.76rem;color:var(--ink-muted);margin-top:4px;">Tipp: Bei unruhigem Rand Foto zuschneiden/drehen oder optional einen kostenlosen Gemini API-Key in den Einstellungen hinterlegen.</div>`
              : ''
          }
          ${
            modalOcrState.rawText
              ? `<details class="ocr-raw-details">
                  <summary>Erkannten Rohtext anzeigen</summary>
                  <pre class="ocr-raw-pre">${escapeHtml(modalOcrState.rawText)}</pre>
                </details>`
              : ''
          }
        </div>
      `;
    }
    return '';
  }

  function refreshModalOcrStatus() {
    const el = document.getElementById('cr-ocr-status');
    if (el) el.innerHTML = renderModalOcrStatusHtml();
    const runBtn = document.getElementById('cr-ocr-run-btn');
    if (runBtn) {
      runBtn.disabled = modalOcrState.running || modalDraftPhotos.length === 0;
    }
  }

  function applyOcrResultToForm(parsed, { forceOverwrite = false } = {}) {
    const form = document.getElementById('custom-recipe-form');
    if (!form || !parsed) return;

    const titleEl = document.getElementById('cr-title');
    if (titleEl && parsed.title && (forceOverwrite || !titleEl.value.trim())) {
      titleEl.value = parsed.title;
    }

    const portionsEl = document.getElementById('cr-portions');
    if (portionsEl && parsed.basePortions) {
      portionsEl.value = String(parsed.basePortions);
    }

    const timeEl = document.getElementById('cr-time');
    if (timeEl && parsed.prepMinutes) {
      timeEl.value = String(parsed.prepMinutes);
    }

    const ingEl = document.getElementById('cr-ingredients');
    if (ingEl && parsed.ingredientsText && (forceOverwrite || !ingEl.value.trim())) {
      ingEl.value = parsed.ingredientsText;
    }

    const stepsEl = document.getElementById('cr-steps');
    if (stepsEl && parsed.stepsText && (forceOverwrite || !stepsEl.value.trim())) {
      stepsEl.value = parsed.stepsText;
    }

    if (Array.isArray(parsed.categories) && parsed.categories.length > 0) {
      const catSet = new Set(parsed.categories);
      form.querySelectorAll('input[name="cr-cat"]').forEach((cb) => {
        if (catSet.has(cb.value)) cb.checked = true;
      });
    }

    if (Array.isArray(parsed.appliances) && parsed.appliances.length > 0) {
      const appSet = new Set(parsed.appliances);
      form.querySelectorAll('input[name="cr-app"]').forEach((cb) => {
        if (appSet.has(cb.value)) cb.checked = true;
      });
    }
  }

  async function runModalOcr({ forceOverwrite = false } = {}) {
    if (modalDraftPhotos.length === 0) return;
    const runId = ++modalOcrRunId;
    modalOcrState = {
      running: true,
      progress: 4,
      label: 'Texterkennung wird gestartet...',
      done: false,
      error: '',
      rawText: ''
    };
    refreshModalOcrStatus();

    try {
      const geminiApiKey = (getState().setup && getState().setup.geminiApiKey) || '';
      const parsed = await recognizeRecipeFromPhotos(
        modalDraftPhotos,
        ({ progress, label }) => {
          if (runId !== modalOcrRunId) return;
          modalOcrState = { ...modalOcrState, running: true, progress, label };
          refreshModalOcrStatus();
        },
        { geminiApiKey }
      );
      if (runId !== modalOcrRunId) return;

      applyOcrResultToForm(parsed, { forceOverwrite });
      modalOcrState = {
        running: false,
        progress: 100,
        label: 'Fertig',
        done: true,
        error: '',
        rawText: parsed.rawText || '',
        engine: parsed.engine || 'local'
      };
      refreshModalOcrStatus();
      showToast(
        parsed.engine === 'gemini'
          ? 'Rezept per KI-Texterkennung vorausgefüllt'
          : 'Rezepttext lokal erkannt und vorausgefüllt'
      );
    } catch (err) {
      if (runId !== modalOcrRunId) return;
      modalOcrState = {
        running: false,
        progress: 0,
        label: '',
        done: false,
        error:
          (err && err.message) ||
          'Texterkennung fehlgeschlagen — du kannst die Felder auch direkt ausfüllen und das Foto behalten.',
        rawText: ''
      };
      refreshModalOcrStatus();
    }
  }

  function renderModalPhotoGalleryHtml() {
    if (modalDraftPhotos.length === 0) {
      return `<p class="muted-note" style="margin-top:6px;">Noch keine Fotos gewählt — z. B. eine oder mehrere Seiten aus einem Kochbuch abfotografieren.</p>`;
    }
    return `
      <div class="photo-thumb-grid">
        ${modalDraftPhotos
          .map(
            (photo, idx) => `
            <div class="photo-thumb-item">
              <button type="button" class="photo-thumb-btn" data-action="preview-draft-photo" data-idx="${idx}" aria-label="Foto ${idx + 1} ansehen">
                <img src="${photo.thumbUrl || photo.dataUrl}" alt="Rezept-Foto ${idx + 1}" />
                <span class="photo-page-badge">Seite ${idx + 1}</span>
              </button>
              <button type="button" class="photo-crop-btn" data-action="open-crop-photo" data-idx="${idx}" aria-label="Foto ${idx + 1} drehen oder zuschneiden" title="Drehen / Zuschneiden">${icon('crop', 12)}</button>
              <button type="button" class="photo-remove-btn" data-action="remove-draft-photo" data-idx="${idx}" aria-label="Foto entfernen">×</button>
            </div>`
          )
          .join('')}
      </div>
    `;
  }

  function refreshModalPhotoGallery() {
    const container = document.getElementById('cr-photo-gallery');
    if (container) {
      container.innerHTML = renderModalPhotoGalleryHtml();
    }
  }

  function renderPhotoStripHtml(recipe) {
    const photos = getPhotosForRecipe(recipe);
    if (photos.length === 0) return '';
    return `
      <div class="recipe-photo-strip">
        ${photos
          .map(
            (photo, idx) => `
            <button type="button" class="recipe-photo-thumb" data-action="open-recipe-lightbox" data-recipe="${recipe.id}" data-idx="${idx}" aria-label="Rezept-Foto ${idx + 1} öffnen">
              <img src="${photo.thumbUrl || photo.dataUrl}" alt="${escapeHtml(recipe.title)} — Seite ${idx + 1}" loading="lazy" />
              ${photos.length > 1 ? `<span class="photo-page-badge">${idx + 1}/${photos.length}</span>` : ''}
            </button>`
          )
          .join('')}
      </div>
    `;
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
        <h2 class="card-title">Wochentage & Portionen</h2>
        <p class="card-sub">Markiere pro Wochentag, wann du mittags oder abends kochst, zu Hause isst und Reste zur Arbeit mitnimmst. Portionen lassen sich unten pro aktiver Mahlzeit anpassen.</p>
        ${renderWeekScheduleMatrix(state, { showPortionSteppers: true })}

        <label class="toggle-row leftover-toggle">
          <div>
            <strong>${icon('recycle', 15)} Left-Over-Rezepte mitplanen</strong>
            <small>z. B. Risotto → Arancini am Folgekochtag (max. 3 Tage später, Grundzutat wird nicht doppelt gekauft)</small>
          </div>
          <span class="switch">
            <input type="checkbox" data-action="toggle-leftovers" ${planInput.includeLeftovers !== false ? 'checked' : ''} />
            <span class="slider"></span>
          </span>
        </label>
      </div>

      <div id="step-pantry" class="card planner-step-card">
        <div class="section-header" style="margin-bottom:4px;">
          <div>
            <span class="kicker">Schritt 2 von 4</span>
            <h2 class="card-title" style="margin-bottom:4px;">Vorhandene Lebensmittel & Vorräte</h2>
          </div>
          ${
            pantry.length >= 2
              ? `<button type="button" class="btn btn-sm btn-ghost" data-action="clear-pantry">Alle entfernen</button>`
              : ''
          }
        </div>
        <p class="card-sub">Gib an, was du bereits im Kühlschrank oder Vorratsschrank hast — Vorhandenes wird automatisch vom Budget und der Einkaufsliste abgezogen.</p>

        <form class="inline-form" data-action="add-pantry-form">
          <input id="pantry-input" class="input" type="text" placeholder="z. B. Eier, Rahm, Kartoffeln, Pasta (mit Komma trennbar)" />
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
            : `<p class="muted-note">Noch keine vorhandenen Lebensmittel erfasst — tippe oben etwas ein oder wähle direkt unten aus.</p>`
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
        <h2 class="card-title">Budget, Laden & Küchengeräte</h2>
        <p class="card-sub">Wochenbudget in CHF für reine Zukäufe (exkl. vorhandener Lebensmittel) · Preisbasis: ${renderPriceSourceLink()}.</p>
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
        <div class="section-header">
          <div>
            <span class="kicker">Schritt 4 von 4</span>
            <h2 class="card-title" style="margin-bottom:4px;">Essenswünsche gewichten</h2>
            <p class="card-sub" style="margin-bottom:0;">Optional: Schiebe pro Kategorie von <strong>Egal</strong> bis <strong>Viel</strong> — je höher, desto stärker bevorzugt der Planer diese Richtung. Bleibt alles auf Egal, entsteht ein ausgewogener Saison-Mix.</p>
          </div>
          ${activeTargetCount > 0 ? `<button type="button" class="btn btn-sm btn-ghost" data-action="reset-targets">Alle Egal</button>` : ''}
        </div>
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
    let totalBuy = 0;
    let totalSaved = 0;
    let totalPortions = 0;
    let totalWorkLunch = 0;
    let totalExtra = 0;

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
      totalBuy += info.buyCost;
      totalSaved += info.savedCost;
      totalPortions += Number(entry.portions || 0);
      totalWorkLunch += Number(entry.workLunchPortions || 0);
      totalExtra += Number(entry.extraPortions || 0);
    }

    const budget = Number(plan.budgetChf || 0);
    const ratio = budget > 0 ? Math.min(100, (totalBuy / budget) * 100) : 0;
    const barClass = budget > 0 && totalBuy > budget ? 'over' : ratio > 85 ? 'warn' : '';

    // Nach Wochentag-Reihenfolge gruppieren
    const orderedDayIds = WEEKDAYS.map((w) => w.id).filter((id) =>
      resolvedEntries.some((x) => x.entry.day === id)
    );

    return `
      <div class="page-intro">
        <h1>Dein Menüplan</h1>
        <p>Saison: ${escapeHtml(season.label)} · ${escapeHtml(store.label)}-Richtpreise (Basis: ${renderPriceSourceLink()}) · ${plan.pantryMode ? 'Vorrats-Modus aktiv · ' : ''}Alle Korrekturen werden sofort gespeichert.</p>
      </div>

      <div class="card">
        <div class="stats-grid tabular">
          <div class="stat-tile">
            <small>Zukäufe (ca.)</small>
            <strong style="color:${budget > 0 && totalBuy > budget ? 'var(--danger)' : 'var(--text)'};">${formatChf(totalBuy)}</strong>
          </div>
          <div class="stat-tile">
            <small>Wochenbudget</small>
            <strong>${budget > 0 ? formatChf(budget) : 'offen'}</strong>
          </div>
          <div class="stat-tile">
            <small>Durch Vorräte gespart</small>
            <strong style="color:var(--ok);">${formatChf(totalSaved)}</strong>
          </div>
          <div class="stat-tile">
            <small>Portionen total</small>
            <strong>${totalPortions}${totalWorkLunch > 0 || totalExtra > 0 ? ` <span style="font-size:0.74rem;font-weight:500;color:var(--ink-muted);">(${[totalWorkLunch > 0 ? `${totalWorkLunch}× Arbeit` : '', totalExtra > 0 ? `+${totalExtra} Extra` : ''].filter(Boolean).join(' · ')})</span>` : ''}</strong>
          </div>
        </div>

        ${
          budget > 0
            ? `<div class="progress-track"><div class="progress-fill ${barClass}" style="width:${ratio}%;"></div></div>`
            : ''
        }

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
                  : recipe.source === 'custom'
                    ? ''
                    : `Bei ${src.label} suchen ↗`;
                const noteOpen = openNoteEntryId === entry.entryId;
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
                  <article class="meal-card ${recipe.isLeftover ? 'meal-card-leftover' : ''}">
                    <div class="meal-top">
                      <div>
                        <div class="meal-schedule-badges">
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
                          ${seasonInfo.status === 'seasonal' ? `<span class="chip chip-sm chip-ok">Saisonal</span>` : ''}
                          ${(recipe.categories || [])
                            .map((c) => `<span class="pill">${escapeHtml(getCategoryLabel(c))}</span>`)
                            .join('')}
                        </div>
                      </div>
                      <div class="meal-price tabular">
                        <strong>${formatChf(info.buyCost)}</strong>
                        <small>${recipe.isLeftover ? 'Zusatz-Zukauf' : 'Zukauf'} · ${entry.portions} Port.</small>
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
                      info.matchedPantry.length > 0
                        ? `<div class="pantry-hit">✓ Vorhanden: ${escapeHtml(info.matchedPantry.join(', '))} (spart ca. ${formatChf(info.savedCost)})</div>`
                        : ''
                    }

                    ${
                      !hasDirect && recipe.searchQuery && recipe.source !== 'custom'
                        ? `<div style="font-size:0.78rem;color:var(--text-muted);margin-top:4px;">Suchbegriff auf ${escapeHtml(src.domain)}: <strong>«${escapeHtml(recipe.searchQuery)}»</strong></div>`
                        : ''
                    }

                    <div style="font-size:0.78rem;color:var(--text-muted);margin-top:4px;">
                      Geräte: ${(recipe.appliances || []).map(getApplianceLabel).join(', ') || 'Keine Angabe'}
                    </div>

                    ${renderPhotoStripHtml(recipe)}

                    ${entry.note && !noteOpen ? `<div class="saved-note">${icon('note', 14)} ${escapeHtml(entry.note)}</div>` : ''}

                    ${
                      noteOpen
                        ? `<div class="note-editor">
                            <textarea class="textarea" data-action="edit-note" data-entry="${entry.entryId}" placeholder="Eigene Notiz (z. B. weniger Chili, für Dienstag doppelt kochen...)">${escapeHtml(entry.note || '')}</textarea>
                          </div>`
                        : ''
                    }

                    <div class="meal-actions">
                      <button type="button" class="btn btn-primary btn-sm" data-action="start-cook-mode" data-recipe="${recipe.id}" data-portions="${entry.portions}">
                        Kochmodus starten
                      </button>
                      ${
                        getPhotosForRecipe(recipe).length > 0
                          ? `<button type="button" class="btn btn-link btn-sm" data-action="open-recipe-lightbox" data-recipe="${recipe.id}" data-idx="0">${icon('camera', 14)} Fotos (${getPhotosForRecipe(recipe).length})</button>`
                          : ''
                      }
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

  function renderShoppingView(state) {
    const plan = state.currentPlan;
    const allRecipes = getAllRecipes();
    const rawItems = buildShoppingList(allRecipes, plan, state.planInput.pantry, state.customShoppingItems);

    if (rawItems.length === 0) {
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

    const items = rawItems.map((item) => {
      const override = state.checkedItems[item.key];
      const done = override !== undefined ? Boolean(override) : item.inPantry;
      return { ...item, done };
    });

    const openItems = items.filter((i) => !i.done);
    const doneItems = items.filter((i) => i.done);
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
        <div class="section-header" style="margin-bottom:8px;">
          <div>
            ${
              isAppleDevice()
                ? `<h2 class="card-title" style="margin-bottom:2px;">An Apple Erinnerungen senden</h2>
                   <p class="card-sub" style="margin-bottom:0;">1-Tap via Apple Kurzbefehl (${escapeHtml(shortcutName)}) — inkl. Zwischenablage-Fallback.</p>`
                : `<h2 class="card-title" style="margin-bottom:2px;">An Android-App senden</h2>
                   <p class="card-sub" style="margin-bottom:0;">Direkt teilen an Google Keep, Bring!, Todoist, Samsung Notes oder WhatsApp (1 Artikel pro Zeile).</p>`
            }
          </div>
          <div style="text-align:right;" class="tabular">
            <strong style="font-size:1.15rem;">${formatChf(openTotal)}</strong>
            <div style="font-size:0.75rem;color:var(--text-muted);">noch offen</div>
          </div>
        </div>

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
                  <div class="shopping-meta">${item.inPantry ? 'Vorrätig · ' : ''}${escapeHtml(item.sources.join(', '))}</div>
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
          ? `<div class="card" style="margin-top:16px;display:flex;align-items:center;justify-content:space-between;gap:12px;">
              <div style="font-size:0.86rem;color:var(--text-muted);">
                Erledigt / vorrätig: <strong class="tabular">${formatChf(doneTotal)}</strong>
              </div>
              <button type="button" class="btn btn-sm" data-action="reset-checks">Häkchen zurücksetzen</button>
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
      limit: pantryFinder.limit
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

          ${renderPhotoStripHtml(recipe)}

          <div class="meal-actions">
            <button type="button" class="btn btn-sm btn-primary" data-action="start-cook-mode" data-recipe="${recipe.id}" data-portions="${portions}">
              Kochmodus starten
            </button>
            ${
              recipe.url
                ? `<a class="btn btn-sm btn-link" href="${escapeHtml(recipe.url)}" target="_blank" rel="noopener noreferrer">${hasDirect ? 'Zum Rezept ↗' : `Bei ${escapeHtml(src.label)} ↗`}</a>`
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
        <h2 class="card-title">Aus deinen Vorräten kochen</h2>
        <p class="card-sub">Deine gespeicherten «Vorräte zu Hause» werden automatisch übernommen. Ergänze oder entferne Zutaten und finde sofort das beste Einzelrezept aus ${allRecipes.length} Gerichten.</p>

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
    const pantryCount = (state.planInput.pantry || []).length;
    const q = recipeFilter.query.trim().toLowerCase();

    const filtered = allRecipes.filter((r) => {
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
          <button type="button" class="btn btn-primary btn-sm" data-action="open-add-recipe">+ Eigenes Rezept</button>
        </div>
        <p>${allRecipes.length} verifizierte Rezepte & Links (nur Metadaten, keine Volltext-Kopien).</p>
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
                ${renderPhotoStripHtml(recipe)}
                <div class="meal-actions">
                  <button type="button" class="btn btn-sm btn-primary" data-action="start-cook-mode" data-recipe="${recipe.id}" data-portions="${state.planInput.portionsPerRecipe}">
                    Kochmodus starten
                  </button>
                  ${
                    getPhotosForRecipe(recipe).length > 0
                      ? `<button type="button" class="btn btn-sm btn-link" data-action="open-recipe-lightbox" data-recipe="${recipe.id}" data-idx="0">${icon('camera', 14)} Fotos (${getPhotosForRecipe(recipe).length})</button>`
                      : ''
                  }
                  ${
                    recipe.url
                      ? `<a class="btn btn-sm btn-link" href="${escapeHtml(recipe.url)}" target="_blank" rel="noopener noreferrer">${hasDirect ? 'Zum Rezept ↗' : `Bei ${escapeHtml(src.label)} ↗`}</a>`
                      : ''
                  }
                  <button type="button" class="btn btn-sm" data-action="quick-add-to-plan" data-id="${recipe.id}">+ In Menüplan</button>
                  ${
                    recipe.isCustom
                      ? `<button type="button" class="btn btn-sm" data-action="open-edit-recipe" data-id="${recipe.id}">Bearbeiten</button>
                         <button type="button" class="btn btn-sm btn-danger" data-action="delete-custom-recipe" data-id="${recipe.id}">Löschen</button>`
                      : ''
                  }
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

  function renderCustomRecipesView(state) {
    const customRecipes = state.customRecipes || [];
    const totalPhotos = customRecipes.reduce(
      (acc, r) => acc + getPhotosForRecipe(r).length,
      0
    );

    return `
      <div class="page-intro">
        <span class="kicker kicker-coral">Mein Kochbuch</span>
        <h1>Eigene Rezepte</h1>
        <p>Fotografiere Rezepte aus Kochbüchern ab, lade Fotos hoch oder speichere eigene Lieblingsgerichte — alles bleibt lokal auf deinem Gerät.</p>
      </div>

      <div class="card photo-capture-card">
        <span class="kicker kicker-teal">Automatische Texterkennung (lokal)</span>
        <h2 class="card-title">${icon('camera', 18)} Kochbuch-Rezept per Foto erfassen</h2>
        <p class="card-sub">Foto aufnehmen oder hochladen — die lokale Texterkennung liest Titel, Zutaten mit Mengenangaben und Anleitung automatisch aus. Das Foto bleibt zusätzlich als Referenz gespeichert.</p>
        <div class="photo-capture-actions">
          <label class="btn btn-primary photo-file-label">
            <input type="file" accept="image/*" capture="environment" class="sr-file-input" data-action="quick-photo-capture" />
            ${icon('camera', 15)} Mit Kamera aufnehmen
          </label>
          <label class="btn btn-link photo-file-label">
            <input type="file" accept="image/*" multiple class="sr-file-input" data-action="quick-photo-capture" />
            ${icon('image', 15)} Foto hochladen
          </label>
          <button type="button" class="btn btn-ghost" data-action="open-add-recipe">
            + Manuell ohne Foto
          </button>
        </div>
      </div>

      ${
        customRecipes.length === 0
          ? `<div class="card empty-state" style="margin-top:14px;">
              <h2>Noch keine eigenen Rezepte</h2>
              <p>Fotografiere dein erstes Rezept aus einem Kochbuch ab oder erfasse es manuell — es steht danach automatisch auch für den Wochenplaner bereit.</p>
            </div>`
          : `<div class="section-header" style="margin:20px 0 10px;">
              <h2 class="card-title" style="margin:0;">Gespeicherte Rezepte (${customRecipes.length})</h2>
              ${totalPhotos > 0 ? `<span class="chip chip-sm chip-ok tabular">${icon('camera', 13)} ${totalPhotos} ${totalPhotos === 1 ? 'Foto' : 'Fotos'}</span>` : ''}
            </div>
            ${customRecipes
              .map((recipe) => {
                const src = getSource(recipe.source);
                const photos = getPhotosForRecipe(recipe);
                const hasIngredients = (recipe.ingredients || []).length > 0;
                const info = evaluateRecipeCost(
                  recipe,
                  state.planInput.portionsPerMeal || state.planInput.portionsPerRecipe,
                  state.planInput.store,
                  state.planInput.pantry
                );
                const hasDirect = recipe.linkType === 'direct' && recipe.url;

                return `
                  <article class="meal-card">
                    <div class="meal-top">
                      <div>
                        <h3 class="meal-title">${escapeHtml(recipe.title)}</h3>
                        <div class="meta-row">
                          <span class="source-badge"><span class="source-dot" style="background:${src.color};"></span>${escapeHtml(src.label)}</span>
                          <span class="pill tabular">${recipe.prepMinutes} Min.</span>
                          ${photos.length > 0 ? `<span class="chip chip-sm chip-ok">${icon('camera', 12)} ${photos.length} ${photos.length === 1 ? 'Foto' : 'Fotos'}</span>` : ''}
                          ${(recipe.categories || [])
                            .map((c) => `<span class="pill">${escapeHtml(getCategoryLabel(c))}</span>`)
                            .join('')}
                        </div>
                      </div>
                      <div class="meal-price tabular">
                        ${
                          hasIngredients
                            ? `<strong>${formatChf(info.buyCost)}</strong><small>für ${state.planInput.portionsPerMeal || state.planInput.portionsPerRecipe} Port.</small>`
                            : `<strong>Foto</strong><small>${recipe.basePortions || 2} Basis-Port.</small>`
                        }
                      </div>
                    </div>

                    ${renderPhotoStripHtml(recipe)}

                    ${
                      hasIngredients
                        ? `<div style="font-size:0.79rem;color:var(--text-muted);margin-top:6px;">
                            Zutaten: ${(recipe.ingredients || []).map((i) => escapeHtml(i.name)).join(', ')}
                          </div>`
                        : `<div style="font-size:0.79rem;color:var(--text-muted);margin-top:6px;">
                            Keine Text-Zutaten hinterlegt — tippe auf «Bearbeiten», um Zutaten für die Einkaufsliste zu ergänzen.
                          </div>`
                    }

                    <div class="meal-actions">
                      <button type="button" class="btn btn-sm btn-primary" data-action="start-cook-mode" data-recipe="${recipe.id}" data-portions="${state.planInput.portionsPerMeal || state.planInput.portionsPerRecipe}">
                        Kochmodus starten
                      </button>
                      ${
                        photos.length > 0
                          ? `<button type="button" class="btn btn-sm btn-link" data-action="open-recipe-lightbox" data-recipe="${recipe.id}" data-idx="0">${icon('camera', 14)} Fotos ansehen</button>`
                          : ''
                      }
                      ${
                        recipe.url
                          ? `<a class="btn btn-sm btn-link" href="${escapeHtml(recipe.url)}" target="_blank" rel="noopener noreferrer">${hasDirect ? 'Zum Rezept ↗' : `Link ↗`}</a>`
                          : ''
                      }
                      <button type="button" class="btn btn-sm" data-action="quick-add-to-plan" data-id="${recipe.id}">+ In Menüplan</button>
                      <button type="button" class="btn btn-sm" data-action="open-edit-recipe" data-id="${recipe.id}">Bearbeiten</button>
                      <button type="button" class="btn btn-sm btn-danger" data-action="delete-custom-recipe" data-id="${recipe.id}">Löschen</button>
                    </div>
                  </article>
                `;
              })
              .join('')}`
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
      content = `
        <div class="modal-header">
          <h2>Einstellungen & Küche</h2>
          <button type="button" class="icon-btn" data-action="close-modal" aria-label="Schliessen">×</button>
        </div>

        <h3 class="card-title">Verfügbare Küchengeräte</h3>
        <p class="card-sub">Aktiviere alle Geräte, die du nutzen möchtest.</p>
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
        <div class="field">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <label for="gemini-key-input">KI-Texterkennung: Google Gemini API-Key (optional)</label>
            <span class="chip chip-sm ${state.setup.geminiApiKey ? 'chip-ok' : ''}">
              ${state.setup.geminiApiKey ? 'KI aktiv' : 'Lokal (Standard)'}
            </span>
          </div>
          <input
            id="gemini-key-input"
            class="input"
            type="password"
            autocomplete="off"
            placeholder="Optional: AIza... (leer lassen für lokales OCR)"
            value="${escapeHtml(state.setup.geminiApiKey || '')}"
            data-action="set-gemini-key"
          />
          <small style="font-size:0.76rem;color:var(--ink-muted);">
            Ohne Key läuft 100 % lokales OCR im Browser. Mit einem kostenlosen Key von aistudio.google.com werden auch 2-spaltige Kochbücher und Handschrift nahezu perfekt erkannt. Der Key bleibt ausschliesslich lokal auf deinem Gerät.
          </small>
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
            Alle Daten (Geräte, Vorräte, Menüplan, eigene Rezepte) liegen ausschliesslich lokal im Browser (localStorage). Kein Login, kein Server, kein Tracking. Rezept-Einträge verweisen per Link auf die 7 Originalquellen ohne Volltext-Kopien.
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
          <h2>Gericht tauschen</h2>
          <button type="button" class="icon-btn" data-action="close-modal" aria-label="Schliessen">×</button>
        </div>
        <p class="card-sub">Beste Alternativen nach Kategorien, Vorräten, Geräten und Budget.</p>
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
      const qAdd = addToPlanQuery.trim().toLowerCase();
      const available = getAllRecipes().filter((r) => {
        if (used.has(r.id)) return false;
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
    } else if (modalState.type === 'addRecipe') {
      const editRecipe = modalState.editRecipeId
        ? state.customRecipes.find((r) => r.id === modalState.editRecipeId)
        : null;
      const existingSteps = editRecipe
        ? (state.recipeSteps && state.recipeSteps[editRecipe.id]) || editRecipe.steps || []
        : [];
      const existingIngLines = editRecipe
        ? (editRecipe.ingredients || [])
            .map((i) => [i.amount || '', i.unit || '', i.name || ''].filter(Boolean).join(' '))
            .join('\n')
        : '';
      const selectedCats = new Set((editRecipe && editRecipe.categories) || []);
      const selectedApps = new Set(
        editRecipe && Array.isArray(editRecipe.appliances) && editRecipe.appliances.length > 0
          ? editRecipe.appliances
          : ['kochherd']
      );

      content = `
        <div class="modal-header">
          <h2>${editRecipe ? 'Eigenes Rezept bearbeiten' : 'Eigenes Rezept hinzufügen'}</h2>
          <button type="button" class="icon-btn" data-action="close-modal" aria-label="Schliessen">×</button>
        </div>
        <form id="custom-recipe-form" data-action="submit-custom-recipe">
          <div class="field" style="margin-bottom:12px;">
            <label for="cr-title">Titel *</label>
            <input id="cr-title" class="input" required placeholder="z. B. Omas Älplermagronen / Tiptopf S. 142" value="${escapeHtml(editRecipe ? editRecipe.title : '')}" />
          </div>

          <div class="photo-upload-box" style="margin-bottom:12px;">
            <div class="photo-upload-head">
              <strong>${icon('camera', 15)} Fotos & Texterkennung</strong>
              <small>Lokal auf deinem Gerät — inkl. Foto-Referenz</small>
            </div>
            <div class="photo-capture-actions" style="margin-top:8px;">
              <label class="btn btn-sm btn-primary photo-file-label">
                <input type="file" accept="image/*" capture="environment" class="sr-file-input" data-action="modal-photo-input" />
                ${icon('camera', 14)} Kamera
              </label>
              <label class="btn btn-sm btn-link photo-file-label">
                <input type="file" accept="image/*" multiple class="sr-file-input" data-action="modal-photo-input" />
                ${icon('image', 14)} Foto wählen
              </label>
              <button
                type="button"
                id="cr-ocr-run-btn"
                class="btn btn-sm"
                data-action="run-modal-ocr"
                ${modalDraftPhotos.length === 0 || modalOcrState.running ? 'disabled' : ''}
              >
                ${icon('note', 14)} Text erkennen
              </button>
            </div>
            <div id="cr-ocr-status">
              ${renderModalOcrStatusHtml()}
            </div>
            <div id="cr-photo-gallery">
              ${renderModalPhotoGalleryHtml()}
            </div>
          </div>

          <div class="field" style="margin-bottom:10px;">
            <label for="cr-url">Rezept-URL (optional — Quelle wird automatisch erkannt)</label>
            <input id="cr-url" class="input" type="url" placeholder="https://fooby.ch/de/rezepte/..." value="${escapeHtml(editRecipe ? editRecipe.url || '' : '')}" />
          </div>
          <div class="grid-2" style="margin-bottom:10px;">
            <div class="field">
              <label for="cr-portions">Basis-Portionen</label>
              <input id="cr-portions" class="input tabular" type="number" min="1" max="12" value="${editRecipe ? editRecipe.basePortions || 2 : state.planInput.portionsPerMeal || state.planInput.portionsPerRecipe}" />
            </div>
            <div class="field">
              <label for="cr-time">Zeit (Min.)</label>
              <input id="cr-time" class="input tabular" type="number" min="5" max="300" value="${editRecipe ? editRecipe.prepMinutes || 30 : 30}" />
            </div>
          </div>
          <div class="field" style="margin-bottom:10px;">
            <label for="cr-ingredients">Zutaten (optional, 1 pro Zeile — für Einkaufsliste & CHF-Schätzung)</label>
            <textarea id="cr-ingredients" class="textarea" placeholder="400 g Spaghetti&#10;200 g Hackfleisch&#10;1 Dose Pelati">${escapeHtml(existingIngLines)}</textarea>
          </div>
          <div class="field" style="margin-bottom:10px;">
            <label for="cr-steps">Kochanleitung / Schritte für den Kochmodus (optional, 1 Schritt pro Zeile)</label>
            <textarea id="cr-steps" class="textarea" placeholder="Wasser salzen und Pasta al dente kochen.&#10;Hackfleisch anbraten, Pelati beigeben und würzen.&#10;Alles mischen und servieren.">${escapeHtml(existingSteps.join('\n'))}</textarea>
          </div>
          <div class="field" style="margin-bottom:10px;">
            <label>Kategorien</label>
            <div class="chip-row">
              ${CATEGORIES.map(
                (c) => `<label class="chip chip-sm" style="cursor:pointer;"><input type="checkbox" name="cr-cat" value="${c.id}" ${selectedCats.has(c.id) ? 'checked' : ''} style="margin-right:4px;" />${escapeHtml(c.short)}</label>`
              ).join('')}
            </div>
          </div>
          <div class="field" style="margin-bottom:14px;">
            <label>Benötigte Geräte</label>
            <div class="chip-row">
              ${APPLIANCES.map(
                (a) => `<label class="chip chip-sm" style="cursor:pointer;"><input type="checkbox" name="cr-app" value="${a.id}" ${selectedApps.has(a.id) ? 'checked' : ''} style="margin-right:4px;" />${escapeHtml(a.label.split(' (')[0])}</label>`
              ).join('')}
            </div>
          </div>
          ${
            !editRecipe
              ? `<label style="display:flex;align-items:center;gap:7px;font-size:0.85rem;margin-bottom:14px;cursor:pointer;">
                  <input type="checkbox" id="cr-add-now" />
                  Direkt in den aktuellen Menüplan aufnehmen
                </label>`
              : ''
          }
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn" data-action="close-modal">Abbrechen</button>
            <button type="submit" class="btn btn-primary">${editRecipe ? 'Änderungen speichern' : 'Speichern'}</button>
          </div>
        </form>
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
    } else if (activeTab === 'custom') {
      mainEl.innerHTML = renderCustomRecipesView(state);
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
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    const state = getState();
    const existingLower = new Set(state.planInput.pantry.map((p) => p.toLowerCase()));
    const additions = parts.filter((p) => !existingLower.has(p.toLowerCase()));
    if (additions.length === 0) return;
    setState({
      planInput: {
        ...state.planInput,
        pantry: [...state.planInput.pantry, ...additions]
      },
      checkedItems: {}
    });
    render();
  }

  function getExportPayload() {
    const state = getState();
    const rawItems = buildShoppingList(
      getAllRecipes(),
      state.currentPlan,
      state.planInput.pantry,
      state.customShoppingItems
    );
    const items = rawItems.map((item) => {
      const override = state.checkedItems[item.key];
      const done = override !== undefined ? Boolean(override) : item.inPantry;
      return { ...item, done };
    });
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
      const existingLower = new Set((state.planInput.pantry || []).map((p) => p.toLowerCase()));
      const additions = PANTRY_BASICS.filter((b) => !existingLower.has(b.toLowerCase()));
      if (additions.length === 0) return;
      setState({
        planInput: {
          ...state.planInput,
          pantry: [...state.planInput.pantry, ...additions]
        },
        checkedItems: {}
      });
      showToast('Basis-Gewürze hinzugefügt');
      render();
      return;
    }

    if (action === 'clear-pantry') {
      setState({
        planInput: {
          ...state.planInput,
          pantry: []
        },
        checkedItems: {}
      });
      showToast('Alle Vorräte entfernt');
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
      const tag = actionEl.dataset.tag;
      setState({
        planInput: {
          ...state.planInput,
          pantry: state.planInput.pantry.filter((p) => p !== tag)
        },
        checkedItems: {}
      });
      render();
      return;
    }

    if (action === 'toggle-source') {
      const id = actionEl.dataset.id;
      const list = state.planInput.enabledSources.includes(id)
        ? state.planInput.enabledSources.filter((s) => s !== id)
        : [...state.planInput.enabledSources, id];
      if (list.length === 0) return;
      setState({ planInput: { ...state.planInput, enabledSources: list } });
      render();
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
      const rawItems = buildShoppingList(
        getAllRecipes(),
        state.currentPlan,
        state.planInput.pantry,
        state.customShoppingItems
      );
      const item = rawItems.find((i) => i.key === key);
      const current = state.checkedItems[key] !== undefined ? Boolean(state.checkedItems[key]) : Boolean(item?.inPantry);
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
      const rawItems = buildShoppingList(
        allRecipes,
        plan,
        state.planInput.pantry,
        state.customShoppingItems
      );
      if (rawItems.length === 0) {
        showToast('Einkaufsliste ist leer');
        return;
      }
      const items = rawItems.map((item) => {
        const override = state.checkedItems[item.key];
        const done = override !== undefined ? Boolean(override) : item.inPantry;
        return { ...item, done };
      });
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

    if (action === 'open-add-recipe') {
      openModal({ type: 'addRecipe' });
      return;
    }

    if (action === 'open-edit-recipe') {
      openModal({ type: 'addRecipe', editRecipeId: actionEl.dataset.id });
      return;
    }

    if (action === 'open-recipe-lightbox') {
      const recipe = getAllRecipes().find((r) => r.id === actionEl.dataset.recipe);
      if (!recipe) return;
      const photos = getPhotosForRecipe(recipe);
      if (photos.length > 0) {
        openLightbox(photos, Number(actionEl.dataset.idx || 0), recipe.title);
      }
      return;
    }

    if (action === 'preview-draft-photo') {
      const idx = Number(actionEl.dataset.idx || 0);
      if (modalDraftPhotos.length > 0) {
        openLightbox(modalDraftPhotos, idx, 'Vorschau Rezept-Foto');
      }
      return;
    }

    if (action === 'remove-draft-photo') {
      const idx = Number(actionEl.dataset.idx);
      if (idx >= 0 && idx < modalDraftPhotos.length) {
        modalDraftPhotos.splice(idx, 1);
        refreshModalPhotoGallery();
        refreshModalOcrStatus();
      }
      return;
    }

    if (action === 'run-modal-ocr') {
      runModalOcr({ forceOverwrite: true });
      return;
    }

    if (action === 'open-crop-photo') {
      openCropOverlay(Number(actionEl.dataset.idx || 0));
      return;
    }

    if (action === 'crop-close') {
      closeCropOverlay();
      return;
    }

    if (action === 'crop-rotate') {
      if (!cropState) return;
      cropState.rotationDeg = (cropState.rotationDeg + Number(actionEl.dataset.delta || 90) + 360) % 360;
      renderCropOverlay();
      return;
    }

    if (action === 'crop-reset') {
      if (!cropState) return;
      cropState = { photoIdx: cropState.photoIdx, rotationDeg: 0, top: 0, bottom: 0, left: 0, right: 0 };
      renderCropOverlay();
      return;
    }

    if (action === 'crop-apply') {
      if (!cropState || !modalDraftPhotos[cropState.photoIdx]) return;
      const idx = cropState.photoIdx;
      const orig = modalDraftPhotos[idx];
      try {
        const edited = await rotateAndCropDataUrl(orig.dataUrl, cropState);
        modalDraftPhotos[idx] = {
          ...orig,
          id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          dataUrl: edited.dataUrl,
          thumbUrl: edited.thumbUrl,
          width: edited.width,
          height: edited.height,
          isNew: true
        };
        closeCropOverlay();
        refreshModalPhotoGallery();
        runModalOcr({ forceOverwrite: true });
      } catch {
        showToast('Foto konnte nicht zugeschnitten werden');
      }
      return;
    }

    if (action === 'lightbox-close') {
      closeLightbox();
      return;
    }

    if (action === 'lightbox-backdrop') {
      if (e.target === actionEl) closeLightbox();
      return;
    }

    if (action === 'lightbox-zoom') {
      if (lightboxState) {
        lightboxState.zoomed = !lightboxState.zoomed;
        renderLightbox();
      }
      return;
    }

    if (action === 'lightbox-prev') {
      if (lightboxState && lightboxState.index > 0) {
        lightboxState.index -= 1;
        lightboxState.zoomed = false;
        renderLightbox();
      }
      return;
    }

    if (action === 'lightbox-next') {
      if (lightboxState && lightboxState.index < lightboxState.photos.length - 1) {
        lightboxState.index += 1;
        lightboxState.zoomed = false;
        renderLightbox();
      }
      return;
    }

    if (action === 'lightbox-goto') {
      if (lightboxState) {
        lightboxState.index = Number(actionEl.dataset.idx || 0);
        lightboxState.zoomed = false;
        renderLightbox();
      }
      return;
    }

    if (action === 'start-cook-mode') {
      const recipe = getAllRecipes().find((r) => r.id === actionEl.dataset.recipe);
      if (!recipe) return;
      cookMode.open(recipe, Number(actionEl.dataset.portions || state.planInput.portionsPerRecipe));
      return;
    }

    if (action === 'delete-custom-recipe') {
      const id = actionEl.dataset.id;
      const target = state.customRecipes.find((r) => r.id === id);
      if (target && Array.isArray(target.photoIds) && target.photoIds.length > 0) {
        deletePhotos(target.photoIds);
      }
      const customRecipes = state.customRecipes.filter((r) => r.id !== id);
      const entries = state.currentPlan
        ? state.currentPlan.entries.filter((e) => e.recipeId !== id)
        : [];
      setState({
        customRecipes,
        currentPlan: state.currentPlan ? { ...state.currentPlan, entries } : null
      });
      showToast('Eigenes Rezept gelöscht');
      render();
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
      if (confirm('Wirklich alle gespeicherten Daten (Geräte, Vorräte, Plan, eigene Rezepte) löschen?')) {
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

  document.addEventListener('change', async (e) => {
    const el = e.target;
    const action = el.dataset.action;
    if (!action) return;
    const state = getState();

    if (action === 'quick-photo-capture' || action === 'modal-photo-input') {
      const files = Array.from(el.files || []);
      el.value = '';
      if (files.length === 0) return;

      showToast(files.length === 1 ? 'Foto wird verarbeitet…' : `${files.length} Fotos werden verarbeitet…`);
      const processed = [];
      for (const file of files) {
        try {
          const rec = await compressImageFile(file);
          processed.push({ ...rec, isNew: true });
        } catch {
          showToast(`Bild «${file.name || 'Foto'}» konnte nicht gelesen werden`);
        }
      }
      if (processed.length === 0) return;

      if (action === 'quick-photo-capture') {
        openModal({ type: 'addRecipe', initialPhotos: processed });
        runModalOcr({ forceOverwrite: true });
      } else {
        modalDraftPhotos.push(...processed);
        refreshModalPhotoGallery();
        refreshModalOcrStatus();
        const ingVal = (document.getElementById('cr-ingredients')?.value || '').trim();
        const stepsVal = (document.getElementById('cr-steps')?.value || '').trim();
        if (!ingVal && !stepsVal) {
          runModalOcr({ forceOverwrite: false });
        } else {
          showToast('Foto hinzugefügt — tippe auf «Text erkennen» für OCR');
        }
      }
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
      setState({ planInput: { ...state.planInput, includeLeftovers: el.checked } });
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

    if (action === 'set-gemini-key') {
      setState({ setup: { ...state.setup, geminiApiKey: el.value.trim() } });
      if (modalState?.type === 'settings') renderModal();
      showToast(el.value.trim() ? 'Gemini API-Key lokal gespeichert' : 'Gemini API-Key entfernt (lokales OCR aktiv)');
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

    if (action === 'crop-slider') {
      if (!cropState) return;
      const edge = el.dataset.edge;
      cropState[edge] = Math.max(0, Math.min(42, Number(el.value || 0)));
      updateCropFrameLive();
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

    if (action === 'submit-custom-recipe') {
      const title = document.getElementById('cr-title').value.trim();
      if (!title) return;
      const url = document.getElementById('cr-url').value.trim();
      const basePortions = Math.max(1, Number(document.getElementById('cr-portions').value || 2));
      const prepMinutes = Math.max(5, Number(document.getElementById('cr-time').value || 30));
      const ingText = document.getElementById('cr-ingredients').value;
      const stepsText = document.getElementById('cr-steps')?.value || '';
      const steps = parseStepLines(stepsText);
      const categories = Array.from(form.querySelectorAll('input[name="cr-cat"]:checked')).map((i) => i.value);
      const appliances = Array.from(form.querySelectorAll('input[name="cr-app"]:checked')).map((i) => i.value);
      const addNowEl = document.getElementById('cr-add-now');
      const addNow = Boolean(addNowEl && addNowEl.checked);
      const source = url ? detectSourceFromUrl(url) : 'custom';

      // Neue Fotos lokal in IndexedDB speichern
      const newPhotos = modalDraftPhotos.filter((p) => p.isNew);
      for (const p of newPhotos) {
        const { isNew, ...record } = p;
        await savePhotoRecord(record);
      }
      const keptPhotoIds = modalDraftPhotos.map((p) => p.id);

      const editId = modalState && modalState.editRecipeId;
      if (editId) {
        const existing = state.customRecipes.find((r) => r.id === editId);
        const oldIds = (existing && existing.photoIds) || [];
        const removedIds = oldIds.filter((id) => !keptPhotoIds.includes(id));
        if (removedIds.length > 0) {
          await deletePhotos(removedIds);
        }

        const updatedRecipe = {
          ...(existing || {}),
          id: editId,
          title,
          source,
          url,
          linkType: url ? 'direct' : 'source',
          prepMinutes,
          basePortions,
          categories,
          appliances: appliances.length > 0 ? appliances : ['kochherd'],
          ingredients: parseIngredientLines(ingText),
          steps,
          photoIds: keptPhotoIds,
          isCustom: true
        };

        const customRecipes = state.customRecipes.map((r) => (r.id === editId ? updatedRecipe : r));
        const nextRecipeSteps = { ...(state.recipeSteps || {}) };
        if (steps.length > 0) nextRecipeSteps[editId] = steps;
        else delete nextRecipeSteps[editId];

        setState({ customRecipes, recipeSteps: nextRecipeSteps });
        closeModal();
        showToast('Rezept aktualisiert');
        render();
        return;
      }

      const newRecipe = {
        id: `custom-${Date.now()}`,
        title,
        source,
        url,
        linkType: url ? 'direct' : 'source',
        prepMinutes,
        basePortions,
        categories,
        appliances: appliances.length > 0 ? appliances : ['kochherd'],
        ingredients: parseIngredientLines(ingText),
        steps,
        photoIds: keptPhotoIds,
        isCustom: true
      };

      const nextRecipeSteps =
        steps.length > 0
          ? { ...(state.recipeSteps || {}), [newRecipe.id]: steps }
          : state.recipeSteps || {};
      setState({ customRecipes: [newRecipe, ...state.customRecipes], recipeSteps: nextRecipeSteps });
      if (addNow) addEntryToPlan(newRecipe.id);
      closeModal();
      showToast(
        keptPhotoIds.length > 0
          ? `Rezept mit ${keptPhotoIds.length} ${keptPhotoIds.length === 1 ? 'Foto' : 'Fotos'} gespeichert`
          : 'Eigenes Rezept gespeichert'
      );
      setTab(addNow ? 'plan' : 'custom');
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (cropState) closeCropOverlay();
      else if (lightboxState) closeLightbox();
      else if (tutorialStep !== null) closeTutorial();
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
