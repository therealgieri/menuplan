import {
  formatChf,
  formatIngredientAmount,
  evaluateRecipeCost,
  isIngredientInPantry,
  getNextDayId,
  getBasicSideById,
  getVegSideById
} from './planner.js';
import { DEFAULT_SHORTCUT_NAME, WEEKDAYS, SOURCES, PRICE_SOURCE, AISLES } from './config.js';

function escapePdfHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Erstellt die formatierte Einkaufsliste für Apple Erinnerungen (1 Zeile = 1 Eintrag).
 */
export function formatShoppingListText(items, options = {}) {
  const { includePrices = true } = options;
  const toBuy = items.filter((item) => !item.done);

  if (toBuy.length === 0) return '';

  const formatLine = (item) => {
    const qty = item.amountLabel ? `${item.amountLabel} ` : '';
    const price = includePrices && item.chf > 0 ? ` (~${formatChf(item.chf)})` : '';
    return `${qty}${item.name}${price}`.trim();
  };

  return toBuy.map(formatLine).join('\n');
}

/**
 * Baut den Apple-Kurzbefehl-URL-Link zum direkten Übergeben der Liste.
 * Auf iPhone/iPad/Mac öffnet dieser Link den Kurzbefehl und übergibt jede Zeile.
 */
export function buildAppleShortcutUrl(text, shortcutName = DEFAULT_SHORTCUT_NAME) {
  const name = encodeURIComponent((shortcutName || DEFAULT_SHORTCUT_NAME).trim());
  const payload = encodeURIComponent(text);
  return `shortcuts://run-shortcut?name=${name}&input=text&text=${payload}`;
}

export async function copyToClipboard(text) {
  if (!text) return false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback unten
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '0';
    area.style.left = '-9999px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.focus();
    area.select();
    area.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export async function shareShoppingList(text) {
  if (!text) return false;
  if (navigator.share) {
    try {
      await navigator.share({
        title: 'Einkaufsliste',
        text
      });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Erstellt das druckfertige A4-PDF-Dokument für den aktuellen Menüplan:
 * 1. Wochenübersicht (Montag bis Sonntag: Kochen, Essen, Reste zur Arbeit)
 * 2. Zutatenliste pro Gericht (skaliert mit intelligenten Mengen & Vorrats-Hinweisen)
 */
export function buildMenuPlanPdfHtml({
  plan,
  allRecipes = [],
  pantryTags = [],
  storeLabel = 'Migros',
  seasonLabel = '',
  generatedDate = new Date()
}) {
  const entries = (plan && Array.isArray(plan.entries) ? plan.entries : [])
    .map((entry) => ({
      entry,
      recipe: allRecipes.find((r) => r.id === entry.recipeId)
    }))
    .filter((item) => Boolean(item.recipe));

  const dayOrder = WEEKDAYS.map((w) => w.id);
  const weekdayLabel = (id) => (WEEKDAYS.find((w) => w.id === id) || { label: id }).label;
  const weekdayShort = (id) => (WEEKDAYS.find((w) => w.id === id) || { short: id }).short;
  const sourceLabel = (id) => (SOURCES.find((s) => s.id === id) || { label: 'Eigenes Rezept' }).label;

  const mealOrder = (m) => (m === 'lunch' ? 0 : 1);
  const mealLabel = (m) => (m === 'lunch' ? 'Mittag' : 'Abend');

  const sortedEntries = [...entries].sort((a, b) => {
    const dayDiff = dayOrder.indexOf(a.entry.day) - dayOrder.indexOf(b.entry.day);
    if (dayDiff !== 0) return dayDiff;
    return mealOrder(a.entry.meal) - mealOrder(b.entry.meal);
  });

  const storeId = (plan && plan.store) || 'migros';
  let totalBuy = 0;
  let totalSaved = 0;
  let totalPortions = 0;

  const costByEntryId = new Map();
  for (const { entry, recipe } of sortedEntries) {
    const cost = evaluateRecipeCost(
      recipe,
      entry.portions,
      storeId,
      pantryTags,
      entry.sideId || null,
      entry.vegSideId || null
    );
    costByEntryId.set(entry.entryId, cost);
    totalBuy += cost.buyCost;
    totalSaved += cost.savedCost;
    totalPortions += Number(entry.portions) || 0;
  }

  // Wochentags-Matrix (Mo–So): Kochen, Essen, Reste zur Arbeit
  const byDay = {};
  for (const w of WEEKDAYS) {
    byDay[w.id] = { cook: [], eat: [], work: [] };
  }

  for (const { entry, recipe } of sortedEntries) {
    if (byDay[entry.day]) {
      byDay[entry.day].cook.push({ entry, recipe });
    }
    if (Array.isArray(entry.eatMeals) && entry.eatMeals.length > 0) {
      for (const m of entry.eatMeals) {
        if (byDay[m.day]) {
          byDay[m.day].eat.push({ entry, recipe, meal: m.meal, portions: m.portions });
        }
      }
    } else {
      const eatDays = Array.isArray(entry.eatDays)
        ? entry.eatDays
        : entry.prepForNextDays
          ? []
          : [entry.day];
      for (const d of eatDays) {
        if (byDay[d]) byDay[d].eat.push({ entry, recipe, meal: entry.meal || 'dinner', portions: null });
      }
    }

    if (Array.isArray(entry.workMeals) && entry.workMeals.length > 0) {
      for (const wm of entry.workMeals) {
        if (byDay[wm.day]) {
          byDay[wm.day].work.push({ entry, recipe, portions: wm.portions });
        }
      }
    } else {
      const workDays = Array.isArray(entry.workDays)
        ? entry.workDays
        : Number(entry.workLunchPortions || 0) > 0
          ? [getNextDayId(entry.day)]
          : [];
      const perWorkDay =
        workDays.length > 0 && Number(entry.workLunchPortions || 0) > 0
          ? Math.max(1, Math.round(Number(entry.workLunchPortions) / workDays.length))
          : 1;
      for (const d of workDays) {
        if (byDay[d]) byDay[d].work.push({ entry, recipe, portions: perWorkDay });
      }
    }
  }

  const dateStr = new Intl.DateTimeFormat('de-CH', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).format(generatedDate);

  const budget = Number((plan && plan.budgetChf) || 0);

  const weekRowsHtml = WEEKDAYS.map((w) => {
    const bucket = byDay[w.id];
    const hasAnything = bucket.cook.length > 0 || bucket.eat.length > 0 || bucket.work.length > 0;

    const formatMealTitle = (entry, recipe) => {
      const side = getBasicSideById(entry.sideId);
      const vegSide = getVegSideById(entry.vegSideId);
      const extras = [side ? side.short : '', vegSide ? vegSide.short : ''].filter(Boolean);
      return extras.length > 0 ? `${recipe.title} + ${extras.join(' + ')}` : recipe.title;
    };

    const cookHtml =
      bucket.cook.length > 0
        ? bucket.cook
            .map(({ entry, recipe }) => {
              const badges = [];
              if (entry.meal) badges.push(`<span class="pdf-badge pdf-badge-muted">${mealLabel(entry.meal)}</span>`);
              if (entry.prepForNextDays) badges.push('<span class="pdf-badge pdf-badge-blue">Abends vorkochen</span>');
              if (entry.leftoverOfEntryId) badges.push('<span class="pdf-badge pdf-badge-muted">Left-Over</span>');
              return `
                <div class="pdf-cell-item">
                  <strong>${escapePdfHtml(formatMealTitle(entry, recipe))}</strong>
                  <div class="pdf-cell-meta">${entry.portions} Port. · ca. ${recipe.prepMinutes} Min.${badges.length ? ' ' + badges.join(' ') : ''}</div>
                </div>
              `;
            })
            .join('')
        : '<span class="pdf-empty">—</span>';

    const eatHtml =
      bucket.eat.length > 0
        ? bucket.eat
            .map(({ entry, recipe, meal, portions }) => {
              const fromPrev = entry.day !== w.id || (entry.meal && meal && entry.meal !== meal);
              const metaParts = [
                meal ? mealLabel(meal) : '',
                portions ? `${portions} Pers.` : '',
                fromPrev ? `vorgekocht am ${weekdayShort(entry.day)}${entry.meal ? ` ${mealLabel(entry.meal)}` : ''}` : ''
              ].filter(Boolean);
              return `
                <div class="pdf-cell-item">
                  <span>${escapePdfHtml(formatMealTitle(entry, recipe))}</span>
                  ${metaParts.length ? `<div class="pdf-cell-meta">${escapePdfHtml(metaParts.join(' · '))}</div>` : ''}
                </div>
              `;
            })
            .join('')
        : '<span class="pdf-empty">—</span>';

    const workHtml =
      bucket.work.length > 0
        ? bucket.work
            .map(
              ({ entry, recipe, portions }) => `
                <div class="pdf-cell-item">
                  <span>${escapePdfHtml(formatMealTitle(entry, recipe))}</span>
                  <div class="pdf-cell-meta">${portions}× Portion mitnehmen</div>
                </div>
              `
            )
            .join('')
        : '<span class="pdf-empty">—</span>';

    return `
      <tr class="${hasAnything ? '' : 'pdf-row-quiet'}">
        <td class="pdf-col-day"><strong>${escapePdfHtml(w.label)}</strong></td>
        <td class="pdf-col-cook">${cookHtml}</td>
        <td class="pdf-col-eat">${eatHtml}</td>
        <td class="pdf-col-work">${workHtml}</td>
      </tr>
    `;
  }).join('');

  const recipeCardsHtml = sortedEntries
    .map(({ entry, recipe }) => {
      const cost = costByEntryId.get(entry.entryId) || { buyCost: 0 };
      const side = getBasicSideById(entry.sideId);
      const vegSide = getVegSideById(entry.vegSideId);
      const scale = (Number(entry.portions) || recipe.basePortions || 2) / (recipe.basePortions || 2);
      const eatDays = Array.isArray(entry.eatDays)
        ? entry.eatDays
        : entry.prepForNextDays
          ? []
          : [entry.day];
      const workDays = Array.isArray(entry.workDays) ? entry.workDays : [];

      const eatSummary =
        Array.isArray(entry.eatMeals) && entry.eatMeals.length > 0
          ? entry.eatMeals.map((m) => `${weekdayShort(m.day)} ${mealLabel(m.meal)} (${m.portions})`).join(', ')
          : eatDays.map(weekdayShort).join(', ');
      const workSummary =
        Array.isArray(entry.workMeals) && entry.workMeals.length > 0
          ? entry.workMeals.map((m) => `${weekdayShort(m.day)} (${m.portions})`).join(', ')
          : workDays.map(weekdayShort).join(', ');

      const scheduleMeta = [
        `Kochen: ${weekdayLabel(entry.day)} ${mealLabel(entry.meal)}${entry.prepForNextDays ? ' (vorkochen)' : ''}`,
        eatSummary ? `Essen: ${eatSummary}` : '',
        workSummary ? `Reste Arbeit: ${workSummary}` : ''
      ]
        .filter(Boolean)
        .join(' · ');

      const renderIngLi = (ing, itemScale, tagSuffix = '') => {
        const scaledAmt = (Number(ing.amount) || 0) * itemScale;
        const qty = ing.isLeftoverBase
          ? 'Reste'
          : formatIngredientAmount(scaledAmt, ing.unit || '', ing.name);
        const inPantry = !ing.isLeftoverBase && isIngredientInPantry(ing, pantryTags);
        const notes = [tagSuffix, inPantry ? 'Vorrätig' : ''].filter(Boolean).join(', ');
        return `
          <li class="${inPantry ? 'pdf-ing-pantry' : ''}">
            <span class="pdf-ing-qty">${escapePdfHtml(qty)}</span>
            <span class="pdf-ing-name">${escapePdfHtml(ing.name)}${notes ? ` <em>(${escapePdfHtml(notes)})</em>` : ''}</span>
          </li>
        `;
      };

      const sideScale = side
        ? (Number(entry.portions) || side.basePortions || 2) / (side.basePortions || 2)
        : 1;
      const vegScale = vegSide
        ? (Number(entry.portions) || vegSide.basePortions || 2) / (vegSide.basePortions || 2)
        : 1;
      const ingItemsHtml = [
        ...(recipe.ingredients || []).map((ing) => renderIngLi(ing, scale)),
        ...(side ? (side.ingredients || []).map((ing) => renderIngLi(ing, sideScale, 'Beilage')) : []),
        ...(vegSide ? (vegSide.ingredients || []).map((ing) => renderIngLi(ing, vegScale, 'Gemüse')) : [])
      ].join('');
      const sideTitleParts = [side ? side.label : '', vegSide ? vegSide.label : ''].filter(Boolean);

      return `
        <article class="pdf-recipe-card">
          <div class="pdf-recipe-head">
            <div>
              <div class="pdf-recipe-kicker">${escapePdfHtml(scheduleMeta)}</div>
              <h3>${escapePdfHtml(recipe.title)}${sideTitleParts.length > 0 ? ` + ${escapePdfHtml(sideTitleParts.join(' + '))}` : ''}</h3>
            </div>
            <div class="pdf-recipe-right">
              <strong>${entry.portions} Portionen</strong>
              <span>ca. ${recipe.prepMinutes} Min. · ${escapePdfHtml(sourceLabel(recipe.source))} · ~${formatChf(cost.buyCost)}</span>
            </div>
          </div>
          ${entry.note ? `<div class="pdf-recipe-note">Notiz: ${escapePdfHtml(entry.note)}</div>` : ''}
          <ul class="pdf-ing-grid">
            ${ingItemsHtml || '<li class="pdf-empty">Keine Zutaten hinterlegt</li>'}
          </ul>
          ${recipe.url ? `<div class="pdf-recipe-url">Rezept-Link: ${escapePdfHtml(recipe.url)}${side && side.url ? ` · Beilage (Mein Tiptopf): ${escapePdfHtml(side.url)}` : ''}${vegSide && vegSide.url ? ` · Gemüse (Mein Tiptopf): ${escapePdfHtml(vegSide.url)}` : ''}</div>` : ''}
        </article>
      `;
    })
    .join('');

  return `
    <div class="pdf-doc">
      <header class="pdf-header">
        <div>
          <div class="pdf-kicker">Menüplan Schweiz · Stand ${escapePdfHtml(dateStr)}</div>
          <h1>Wochen-Menüplan</h1>
        </div>
        <div class="pdf-summary-pills">
          <div class="pdf-stat">
            <small>Zukäufe (${escapePdfHtml(storeLabel)})</small>
            <strong>${formatChf(totalBuy)}</strong>
          </div>
          ${
            budget > 0
              ? `<div class="pdf-stat">
                  <small>Wochenbudget</small>
                  <strong>${formatChf(budget)}</strong>
                </div>`
              : ''
          }
          <div class="pdf-stat">
            <small>Vorräte gespart</small>
            <strong>${formatChf(totalSaved)}</strong>
          </div>
          <div class="pdf-stat">
            <small>Portionen total</small>
            <strong>${totalPortions}</strong>
          </div>
        </div>
      </header>

      <div class="pdf-meta-bar">
        ${seasonLabel ? `<span>Saison: ${escapePdfHtml(seasonLabel)}</span>` : ''}
        <span>Preisbasis: ${escapePdfHtml(PRICE_SOURCE.label)} (${escapePdfHtml(storeLabel)})</span>
        <span>${sortedEntries.length} Kochsession${sortedEntries.length === 1 ? '' : 's'}</span>
      </div>

      <section class="pdf-section">
        <h2>Wochenübersicht (Montag bis Sonntag)</h2>
        <table class="pdf-week-table">
          <thead>
            <tr>
              <th>Tag</th>
              <th>Kochen</th>
              <th>Essen</th>
              <th>Reste zur Arbeit</th>
            </tr>
          </thead>
          <tbody>
            ${weekRowsHtml}
          </tbody>
        </table>
      </section>

      <section class="pdf-section pdf-ingredients-section">
        <h2>Zutatenliste pro Gericht</h2>
        <div class="pdf-recipe-list">
          ${recipeCardsHtml}
        </div>
      </section>
    </div>
  `;
}

/**
 * Erstellt ein druckfertiges A4-PDF-Dokument für die Einkaufsliste —
 * geordnet nach Supermarkt-Abteilungen mit Abhak-Kästchen, intelligenten Mengen,
 * CHF-Richtpreisen (Migros-Basis) und kompaktem Abschnitt für vorhandene Vorräte.
 */
export function buildShoppingListPdfHtml({
  items = [],
  storeLabel = 'Migros',
  includePrices = true,
  dishTitles = [],
  generatedDate = new Date()
}) {
  const openItems = items.filter((i) => !i.done);
  const doneItems = items.filter((i) => i.done);
  const openTotal = openItems.reduce((sum, i) => sum + (Number(i.chf) || 0), 0);
  const doneTotal = doneItems.reduce((sum, i) => sum + (Number(i.chf) || 0), 0);

  const dateStr = new Intl.DateTimeFormat('de-CH', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).format(generatedDate);

  const aisleGroupsHtml = AISLES.map((aisle) => {
    const group = openItems.filter((i) => i.aisle === aisle);
    if (group.length === 0) return '';
    const rows = group
      .map(
        (item) => `
          <li class="pdf-shop-row">
            <span class="pdf-shop-box" aria-hidden="true"></span>
            <div class="pdf-shop-main">
              <div class="pdf-shop-name">
                ${item.amountLabel ? `<strong>${escapePdfHtml(item.amountLabel)}</strong> ` : ''}${escapePdfHtml(item.name)}
              </div>
              ${item.sources && item.sources.length > 0 ? `<div class="pdf-shop-src">${escapePdfHtml(item.sources.join(', '))}</div>` : ''}
            </div>
            ${includePrices && item.chf > 0 ? `<span class="pdf-shop-price">${formatChf(item.chf)}</span>` : ''}
          </li>
        `
      )
      .join('');

    return `
      <div class="pdf-aisle-card">
        <h3>${escapePdfHtml(aisle)} <span class="pdf-aisle-count">(${group.length})</span></h3>
        <ul class="pdf-shop-list">${rows}</ul>
      </div>
    `;
  })
    .filter(Boolean)
    .join('');

  const doneHtml =
    doneItems.length > 0
      ? `
        <section class="pdf-section pdf-shop-done-section">
          <h2>Bereits vorrätig / abgehakt (${doneItems.length})</h2>
          <div class="pdf-shop-done-list">
            ${doneItems
              .map(
                (i) =>
                  `<span class="pdf-shop-done-pill">${i.amountLabel ? `${escapePdfHtml(i.amountLabel)} ` : ''}${escapePdfHtml(i.name)}</span>`
              )
              .join('')}
          </div>
        </section>
      `
      : '';

  return `
    <div class="pdf-doc">
      <header class="pdf-header">
        <div>
          <div class="pdf-kicker">Menüplan Schweiz · Stand ${escapePdfHtml(dateStr)}</div>
          <h1>Einkaufsliste</h1>
        </div>
        <div class="pdf-summary-pills">
          <div class="pdf-stat">
            <small>Noch offen</small>
            <strong>${openItems.length} Artikel</strong>
          </div>
          ${
            includePrices
              ? `<div class="pdf-stat">
                  <small>Richtwert (${escapePdfHtml(storeLabel)})</small>
                  <strong>${formatChf(openTotal)}</strong>
                </div>`
              : ''
          }
          ${
            doneItems.length > 0
              ? `<div class="pdf-stat">
                  <small>Vorrätig / erledigt</small>
                  <strong>${doneItems.length}${includePrices && doneTotal > 0 ? ` (${formatChf(doneTotal)})` : ''}</strong>
                </div>`
              : ''
          }
        </div>
      </header>

      <div class="pdf-meta-bar">
        <span>Laden: ${escapePdfHtml(storeLabel)}</span>
        <span>Preisbasis: ${escapePdfHtml(PRICE_SOURCE.label)}</span>
        ${dishTitles.length > 0 ? `<span>Gerichte: ${escapePdfHtml(dishTitles.join(' · '))}</span>` : ''}
      </div>

      <section class="pdf-section">
        ${
          openItems.length > 0
            ? `<div class="pdf-aisle-grid">${aisleGroupsHtml}</div>`
            : `<p class="pdf-empty">Alle Artikel sind bereits abgehakt oder vorrätig.</p>`
        }
      </section>

      ${doneHtml}
    </div>
  `;
}
