import { STORES, CATEGORIES, AISLES, WEEKDAYS, INGREDIENT_PRICE_HINTS, BASIC_SIDES, VEG_SIDES } from './config.js';

/**
 * Normalisiert Text für den Vorrats- & Zutatenvergleich (CH-Deutsch, ohne Umlaut-Probleme).
 */
export function normalizeText(str) {
  return String(str || '')
    .normalize('NFC')
    .toLowerCase()
    .trim()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ');
}

export function getStoreFactor(storeId) {
  const found = STORES.find((s) => s.id === storeId);
  return found ? found.factor : 1.0;
}

export function roundChf(value) {
  // Auf 5 Rappen runden (Schweizer Standard)
  return Math.round(value * 20) / 20;
}

export function formatChf(value) {
  return `CHF ${roundChf(value).toFixed(2)}`;
}

/**
 * Schweizer Saisonkalender (automatisch nach aktuellem Monat).
 */
export const SEASONS = {
  winter: { id: 'winter', label: 'Winter' },
  fruehling: { id: 'fruehling', label: 'Frühling' },
  sommer: { id: 'sommer', label: 'Sommer' },
  herbst: { id: 'herbst', label: 'Herbst' }
};

export function getCurrentSeason(date = new Date()) {
  const month = date.getMonth(); // 0 = Jan .. 11 = Dez
  if (month === 11 || month === 0 || month === 1) return SEASONS.winter;
  if (month >= 2 && month <= 4) return SEASONS.fruehling;
  if (month >= 5 && month <= 7) return SEASONS.sommer;
  return SEASONS.herbst;
}

/**
 * Typische Schweizer Saison-Zutaten & Saisongerichte.
 * Ganzjahreszutaten (Pasta, Reis, Linsen, Kartoffeln, Rüebli, Eier, Käse, Poulet, Lachs,
 * Pelati/Passata) stehen bewusst nicht hier und gelten als ganzjährig passend.
 */
const SEASONAL_MARKERS = [
  // Frühling
  { key: 'spargel', seasons: ['fruehling'] },
  { key: 'baerlauch', seasons: ['fruehling'] },
  { key: 'rhabarber', seasons: ['fruehling'] },
  { key: 'morchel', seasons: ['fruehling'] },
  { key: 'radies', seasons: ['fruehling', 'sommer'] },
  { key: 'kefen', seasons: ['fruehling', 'sommer'] },
  { key: 'zuckerschoten', seasons: ['fruehling', 'sommer'] },
  // Sommer
  { key: 'gazpacho', seasons: ['sommer'] },
  { key: 'melon', seasons: ['sommer'] },
  { key: 'erdbeer', seasons: ['sommer'] },
  { key: 'aprikose', seasons: ['sommer'] },
  { key: 'pfirsich', seasons: ['sommer'] },
  { key: 'zucchetti', seasons: ['sommer', 'herbst'] },
  { key: 'zucchini', seasons: ['sommer', 'herbst'] },
  { key: 'aubergine', seasons: ['sommer', 'herbst'] },
  { key: 'cherrytomate', seasons: ['sommer', 'herbst'] },
  { key: 'strauchtomate', seasons: ['sommer', 'herbst'] },
  { key: 'frische tomate', seasons: ['sommer', 'herbst'] },
  { key: 'caprese', seasons: ['sommer'] },
  { key: 'burrata', seasons: ['sommer', 'fruehling'] },
  { key: 'salatgurke', seasons: ['sommer', 'fruehling'] },
  { key: 'peperoni', seasons: ['sommer', 'herbst'] },
  // Herbst
  { key: 'pfifferling', seasons: ['herbst'] },
  { key: 'eierschwaemmli', seasons: ['herbst'] },
  { key: 'steinpilz', seasons: ['herbst'] },
  { key: 'marroni', seasons: ['herbst', 'winter'] },
  { key: 'kastanie', seasons: ['herbst', 'winter'] },
  { key: 'wildragout', seasons: ['herbst', 'winter'] },
  { key: 'hirsch', seasons: ['herbst', 'winter'] },
  { key: 'reh', seasons: ['herbst', 'winter'] },
  { key: 'traube', seasons: ['herbst'] },
  // Herbst & Winter (breite Schweizer Winterküche — nicht nur Kürbis!)
  { key: 'kuerbis', seasons: ['herbst', 'winter'] },
  { key: 'hokkaido', seasons: ['herbst', 'winter'] },
  { key: 'butternut', seasons: ['herbst', 'winter'] },
  { key: 'federkohl', seasons: ['herbst', 'winter'] },
  { key: 'gruenkohl', seasons: ['herbst', 'winter'] },
  { key: 'rosenkohl', seasons: ['herbst', 'winter'] },
  { key: 'wirz', seasons: ['herbst', 'winter'] },
  { key: 'wirsing', seasons: ['herbst', 'winter'] },
  { key: 'kabis', seasons: ['herbst', 'winter'] },
  { key: 'rotkraut', seasons: ['herbst', 'winter'] },
  { key: 'sauerkraut', seasons: ['herbst', 'winter'] },
  { key: 'schwarzwurzel', seasons: ['winter', 'herbst'] },
  { key: 'pastinake', seasons: ['winter', 'herbst'] },
  { key: 'chicoree', seasons: ['winter', 'herbst'] },
  { key: 'nuesslisalat', seasons: ['winter', 'herbst'] },
  { key: 'randen', seasons: ['herbst', 'winter'] },
  { key: 'rote bete', seasons: ['herbst', 'winter'] },
  { key: 'lauch', seasons: ['herbst', 'winter', 'fruehling'] },
  { key: 'sellerie', seasons: ['herbst', 'winter'] },
  { key: 'blumenkohl', seasons: ['herbst', 'winter'] },
  { key: 'fenchel', seasons: ['herbst', 'winter'] },
  { key: 'champignon', seasons: ['herbst', 'winter'] },
  { key: 'pilz', seasons: ['herbst', 'winter'] },
  { key: 'fondue', seasons: ['winter', 'herbst'] },
  { key: 'raclette', seasons: ['winter', 'herbst'] },
  { key: 'gerstensuppe', seasons: ['winter', 'herbst'] },
  { key: 'kalbshaxe', seasons: ['winter', 'herbst'] },
  { key: 'gratin', seasons: ['winter', 'herbst'] },
  { key: 'aelplermagronen', seasons: ['winter', 'herbst'] },
  { key: 'roesti', seasons: ['winter', 'herbst'] },
  { key: 'polenta', seasons: ['winter', 'herbst'] },
  { key: 'eintopf', seasons: ['winter', 'herbst'] },
  { key: 'gulasch', seasons: ['winter', 'herbst'] },
  { key: 'voressen', seasons: ['winter', 'herbst'] },
  { key: 'linsen', seasons: ['winter', 'herbst'] }
];

/**
 * Bewertet die Saisonalität eines Rezepts anhand des Schweizer Saisonkalenders.
 * Klare Abwertung echter Off-Season-Zutaten (z. B. Spargel/Erdbeeren im Winter),
 * aber ausgewogener Saisonbonus, damit Ganzjahres-Klassiker und vielfältige
 * Wintergerichte nicht von einzelnen Zutaten (wie Kürbis) dominiert werden.
 */
export function evaluateSeasonality(recipe, seasonId = getCurrentSeason().id) {
  if (!recipe) {
    return { seasonId, status: 'yearround', scoreDelta: 0, inSeasonMatches: [], offSeasonMatches: [] };
  }
  const ingText = (recipe.ingredients || [])
    .map((i) => `${i.name || ''} ${(i.tags || []).join(' ')}`)
    .join(' ');
  const hay = normalizeText(`${recipe.title || ''} ${ingText}`);

  const inSeasonMatches = [];
  const offSeasonMatches = [];

  for (const marker of SEASONAL_MARKERS) {
    // Wortgrenze bei kurzen Begriffen (z. B. "reh" nicht in "drehen")
    const found =
      marker.key.length <= 4
        ? new RegExp(`\\b${marker.key}\\b`).test(hay)
        : hay.includes(marker.key);
    if (!found) continue;
    if (marker.seasons.includes(seasonId)) {
      inSeasonMatches.push(marker.key);
    } else {
      offSeasonMatches.push(marker.key);
    }
  }

  let scoreDelta = 0;
  let status = 'yearround';

  if (offSeasonMatches.length > 0 && inSeasonMatches.length === 0) {
    status = 'offseason';
    scoreDelta = -Math.min(78, 42 + (offSeasonMatches.length - 1) * 18);
  } else if (offSeasonMatches.length > 0 && inSeasonMatches.length > 0) {
    status = 'yearround';
    scoreDelta = Math.min(12, inSeasonMatches.length * 6) - offSeasonMatches.length * 24;
  } else if (inSeasonMatches.length > 0) {
    status = 'seasonal';
    // Ausgewogener Bonus (+12..+16 statt +20..+34), damit Kürbis nicht dominiert
    scoreDelta = Math.min(16, 12 + Math.min(2, inSeasonMatches.length - 1) * 2);
  } else {
    status = 'yearround';
    scoreDelta = 10;
  }

  return {
    seasonId,
    status,
    scoreDelta,
    inSeasonMatches,
    offSeasonMatches
  };
}

/**
 * Prüft, ob ein Rezept mit den gewählten Küchengeräten kochbar ist.
 * Ein Rezept ist kochbar, wenn ALLE benötigten Geräte vorhanden sind.
 * Ausnahme: Hat das Rezept nur 'kochherd' + 'stabmixer', zählt es nur als kompatibel,
 * wenn beide gewählt wurden.
 */
export function isRecipeCompatibleWithAppliances(recipe, appliances) {
  if (!appliances || appliances.length === 0) return true;
  if (!recipe.appliances || recipe.appliances.length === 0) return true;
  const set = new Set(appliances);
  return recipe.appliances.every((app) => set.has(app));
}

/**
 * Strenge Vorrats-Erkennung: prüft ausschliesslich anhand des Zutatennamens (ohne
 * fehleranfällige Teilstring-Umkehrungen), ob eine Zutat wirklich den angegebenen
 * Vorräten entspricht (z. B. «Knoblauch» matcht NICHT «Lauch», «Olivenöl» matcht
 * NICHT «Oliven» oder «Rapsöl», «Reis» matcht NICHT «Eier» oder «Reisnudeln»,
 * «Milch» matcht NICHT «Kokosmilch», «Mehl» matcht NICHT «Paniermehl» oder
 * «mehligkochende Kartoffeln», «Kartoffeln» matcht NICHT «Süsskartoffeln»).
 */
const PANTRY_EQUIVALENTS = {
  zwiebel: ['zwiebel', 'zwiebeln'],
  zwiebeln: ['zwiebel', 'zwiebeln'],
  knoblauch: ['knoblauch', 'knoblauchzehe', 'knoblauchzehen'],
  knoblauchzehe: ['knoblauch', 'knoblauchzehe', 'knoblauchzehen'],
  knoblauchzehen: ['knoblauch', 'knoblauchzehe', 'knoblauchzehen'],
  ei: ['ei', 'eier', 'eigelb', 'eiweiss'],
  eier: ['ei', 'eier', 'eigelb', 'eiweiss'],
  ruebli: ['ruebli', 'rueebli', 'karotte', 'karotten', 'moehre', 'moehren'],
  rueebli: ['ruebli', 'rueebli', 'karotte', 'karotten', 'moehre', 'moehren'],
  karotte: ['ruebli', 'rueebli', 'karotte', 'karotten', 'moehre', 'moehren'],
  karotten: ['ruebli', 'rueebli', 'karotte', 'karotten', 'moehre', 'moehren'],
  kartoffel: ['kartoffel', 'kartoffeln', 'fruehkartoffeln', 'baby-kartoffeln', 'raclettekartoffeln'],
  kartoffeln: ['kartoffel', 'kartoffeln', 'fruehkartoffeln', 'baby-kartoffeln', 'raclettekartoffeln'],
  milch: ['milch', 'vollmilch', 'drinkmilch', 'halbfettmilch'],
  vollmilch: ['milch', 'vollmilch'],
  rahm: ['rahm', 'halbrahm', 'vollrahm', 'schlagrahm', 'sahne'],
  halbrahm: ['halbrahm', 'rahm'],
  vollrahm: ['vollrahm', 'rahm'],
  butter: ['butter', 'kochbutter', 'tafelbutter', 'butterflocken', 'butterstuecke'],
  mehl: ['mehl', 'weissmehl', 'weizenmehl', 'halbweissmehl', 'ruchmehl', 'zopfmehl'],
  weissmehl: ['mehl', 'weissmehl', 'weizenmehl'],
  olivenoel: ['olivenoel'],
  rapsoel: ['rapsoel'],
  bouillon: ['bouillon', 'gemuesebouillon', 'fleischbouillon', 'huehnerbouillon', 'rindsbouillon', 'gefluegelbouillon', 'gemuesebouillonpaste', 'gemuesebouillongranulat'],
  gemuesebouillon: ['gemuesebouillon', 'bouillon', 'gemuesebouillonpaste', 'gemuesebouillongranulat'],
  pasta: ['pasta', 'spaghetti', 'penne', 'tagliatelle', 'fusilli', 'rigatoni', 'hoernli', 'magronen', 'maccheroni', 'teigwaren', 'orecchiette', 'linguine', 'pappardelle', 'farfalle'],
  teigwaren: ['pasta', 'spaghetti', 'penne', 'tagliatelle', 'fusilli', 'rigatoni', 'hoernli', 'magronen', 'teigwaren'],
  reis: ['reis', 'basmatireis', 'jasminreis', 'langkornreis', 'rundkornreis', 'naturreis', 'vollkornreis', 'sushi-reis'],
  pelati: ['pelati', 'dosentomaten', 'passata'],
  tomaten: ['tomate', 'tomaten', 'cherrytomate', 'cherrytomaten', 'strauchtomaten', 'datteltomaten', 'rispentomaten', 'fleischtomaten', 'cherry-tomaten'],
  tomate: ['tomate', 'tomaten', 'cherrytomate', 'cherrytomaten', 'strauchtomaten', 'datteltomaten'],
  spinat: ['spinat', 'blattspinat', 'babyspinat'],
  linsen: ['linse', 'linsen', 'belugalinsen', 'berglinsen'],
  kichererbsen: ['kichererbse', 'kichererbsen'],
  poulet: ['poulet', 'pouletbrust', 'pouletbruestchen', 'pouletbrustfilet', 'pouletfilet', 'pouletgeschnetzeltes', 'pouletschenkel'],
  parmesan: ['parmesan', 'parmigiano'],
  tofu: ['tofu', 'raeuchertofu'],
  salz: ['salz', 'meersalz', 'kochsalz', 'kraeutersalz', 'fleur'],
  pfeffer: ['pfeffer', 'pfefferkoerner'],
  paprika: ['paprika', 'paprikapulver', 'edelsuesspaprika'],
  curry: ['curry', 'currypulver'],
  muskat: ['muskat', 'muskatnuss'],
  kreuzkuemmel: ['kreuzkuemmel', 'cumin'],
  chili: ['chili', 'chiliflocken', 'chilischote', 'chilischoten', 'peperoncini', 'chilipulver'],
  lorbeerblaetter: ['lorbeerblatt', 'lorbeerblaetter', 'lorbeer'],
  lorbeerblatt: ['lorbeerblatt', 'lorbeerblaetter', 'lorbeer'],
  zucker: ['zucker', 'rohrzucker', 'kristallzucker', 'feinzucker'],
  honig: ['honig', 'bluetenhonig'],
  tomatenpueree: ['tomatenpueree', 'tomatenmark'],
  gruyere: ['gruyere', 'greyerzer'],
  balsamico: ['balsamico', 'aceto'],
  essig: ['essig', 'apfelessig', 'weissweinessig', 'rotweinessig', 'kraeuteressig']
};

const ING_MODIFIER_WORDS = new Set([
  'frisch', 'frische', 'frischer', 'frisches', 'klein', 'kleine', 'kleiner', 'kleines',
  'gross', 'grosse', 'grosser', 'grosses', 'mittelgross', 'mittelgrosse', 'bio',
  'reif', 'reife', 'gehackt', 'gehackte', 'grob', 'fein', 'feine', 'gerieben', 'geriebener',
  'geriebene', 'geschnitten', 'gewuerfelt', 'kalt', 'kalte', 'kaltes', 'warm', 'warme',
  'fluessig', 'fluessiger', 'vorbereitet', 'vorbereitete', 'festkochend', 'festkochende',
  'mehligkochend', 'mehligkochende', 'mehlig', 'extra', 'nativ', 'natives', 'vergine',
  'zum', 'zur', 'braten', 'daempfen', 'andaempfen', 'duensten', 'anduensten', 'verfeinern',
  'bestaeuben', 'garnieren', 'nach', 'bedarf', 'evtl', 'wenig', 'etwas', 'rot', 'rote',
  'roter', 'weiss', 'weisse', 'weisser', 'gelb', 'gelbe', 'gruen', 'gruene', 'schwarz',
  'schwarze', 'braun', 'braune', 'nature', 'glattblaettrige', 'ungekocht', 'gekocht',
  'gekochte', 'geschaelt', 'geschaelte', 'roh', 'rohe', 'ganz', 'ganze', 'halb', 'halbe'
]);

function stripLeadingPrep(normStr) {
  return normStr
    .replace(/\b(zum|zur)\s+[a-z-]+/g, ' ')
    .replace(/\bnach\s+bedarf\b/g, ' ')
    .replace(/\bfuer\s+die\s+garnitur\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getCoreTokens(normStr) {
  return stripLeadingPrep(normStr)
    .split(' ')
    .filter((w) => w && !ING_MODIFIER_WORDS.has(w));
}

function sameGermanWord(a, b) {
  if (a === b) return true;
  if (a.length < 3 || b.length < 3) return false;
  // Einfache Singular/Plural-Formen (z. B. tomate/tomaten, zwiebel/zwiebeln, karotte/karotten)
  const stems = (w) => {
    const out = new Set([w]);
    if (w.endsWith('en') && w.length > 4) out.add(w.slice(0, -2));
    if (w.endsWith('n') && w.length > 3) out.add(w.slice(0, -1));
    if (w.endsWith('e') && w.length > 3) out.add(w.slice(0, -1));
    if (w.endsWith('s') && w.length > 3) out.add(w.slice(0, -1));
    return out;
  };
  const sa = stems(a);
  for (const sb of stems(b)) {
    if (sa.has(sb)) return true;
  }
  return false;
}

export function isIngredientInPantry(ingredient, pantryTags) {
  if (!ingredient || !ingredient.name || !pantryTags || pantryTags.length === 0) return false;

  const ingNorm = normalizeText(ingredient.name);
  if (!ingNorm) return false;

  // Zusammengesetzte «oder»-Alternativen getrennt betrachten (z. B. «Rapsöl / Olivenöl» oder «Butter oder Bratcrème»)
  const ingParts = String(ingredient.name)
    .split(/\s*(?:\/|\boder\b)\s*/i)
    .map(normalizeText)
    .filter(Boolean);

  // Vorrats-Einträge (unterstützt Legacy-Einträge wie «Pelati / Tomaten»)
  const pantryEntries = [];
  for (const raw of pantryTags) {
    for (const part of String(raw || '').split(/\s*\/\s*/)) {
      const n = normalizeText(part);
      if (n.length >= 2) pantryEntries.push(n);
    }
  }
  if (pantryEntries.length === 0) return false;

  const matchesSinglePart = (partNorm, pantryNorm) => {
    if (partNorm === pantryNorm) return true;

    const coreTokens = getCoreTokens(partNorm);
    const pantryTokens = getCoreTokens(pantryNorm);
    if (coreTokens.length === 0 || pantryTokens.length === 0) return false;

    const coreJoined = coreTokens.join(' ');
    const pantryJoined = pantryTokens.join(' ');
    if (coreJoined === pantryJoined) return true;

    // Spezialfall: «gehackte Tomaten» = Pelati (nur wenn «gehackte» vor «tomaten» stand)
    if (pantryJoined === 'pelati' && /\bgehackte\s+tomaten\b/.test(partNorm)) {
      return true;
    }

    // Spezialfall: «getrocknete Tomaten» ist NICHT frische Tomaten
    if (/\b(getrocknet|doerr)/.test(partNorm) && !/\b(getrocknet|doerr)/.test(pantryNorm)) {
      return false;
    }

    // Einzelwort-Vorrat: darf NUR matchen, wenn das Kern-Produkt genau 1 Hauptwort hat
    // (verhindert z. B. dass «Mehl» auf «Kartoffeln mehlig», «Butter» auf «Butternut-Kürbis»
    // oder «Zwiebeln» auf «Zwiebel und Kräuter» falsch matcht).
    if (pantryTokens.length === 1) {
      const pWord = pantryTokens[0];
      const allowed = PANTRY_EQUIVALENTS[pWord];
      if (coreTokens.length === 1) {
        const cWord = coreTokens[0];
        if (sameGermanWord(cWord, pWord)) return true;
        if (allowed && allowed.includes(cWord)) return true;
        return false;
      }
      // Bei 2-Wort-Bezeichnungen wie «tomaten cherry» oder «linsen rot»
      if (allowed && coreTokens.every((cw) => allowed.includes(cw))) {
        return true;
      }
      return false;
    }

    // Mehrwort-Vorrat (z. B. «rote linsen», «cottage cheese», «creme fraiche»):
    // Alle Kernwörter des Vorrats müssen exakt als ganze Wörter in den Kernwörtern vorkommen
    if (coreTokens.length === pantryTokens.length) {
      return pantryTokens.every((pw) => coreTokens.some((cw) => sameGermanWord(cw, pw)));
    }

    return false;
  };

  return pantryEntries.some((pNorm) =>
    ingParts.some((partNorm) => matchesSinglePart(partNorm, pNorm))
  );
}

export function getNextDayId(dayId) {
  const order = WEEKDAYS.map((w) => w.id);
  const idx = order.indexOf(dayId);
  if (idx === -1) return 'di';
  return order[(idx + 1) % order.length];
}

function parseOptMealPortions(value, min = 1, max = 12) {
  if (value === null || value === undefined || value === '') return null;
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n < min) return null;
  return Math.min(max, n);
}

/**
 * Normalisiert ein Wochenschema (Mo–So mit Kochen Mittag/Abend, Essen Mittag/Abend,
 * Reste zur Arbeit sowie individuellen Portionen pro Tag & Mahlzeit).
 * Unterstützt auch Legacy-Eingaben (cook/eat oder nur days + workLunch).
 */
export function resolveWeekSchedule(planInput = {}) {
  const order = WEEKDAYS.map((w) => w.id);
  const schedule = {};
  for (const id of order) {
    schedule[id] = {
      cookLunch: false,
      cookDinner: false,
      eatLunch: false,
      eatDinner: false,
      workLeftover: false,
      cook: false,
      eat: false,
      prepForNextDays: false,
      extraPortions: 0,
      extraPortionsLunch: 0,
      extraPortionsDinner: 0,
      lunchPortions: null,
      dinnerPortions: null,
      workPortions: null
    };
  }

  if (planInput.weekSchedule && typeof planInput.weekSchedule === 'object') {
    for (const id of order) {
      const dayCfg = planInput.weekSchedule[id] || {};
      const hasSplit =
        'cookLunch' in dayCfg ||
        'cookDinner' in dayCfg ||
        'eatLunch' in dayCfg ||
        'eatDinner' in dayCfg;
      const cookLunch = hasSplit ? Boolean(dayCfg.cookLunch) : false;
      const cookDinner = hasSplit ? Boolean(dayCfg.cookDinner) : Boolean(dayCfg.cook);
      const eatLunch = hasSplit ? Boolean(dayCfg.eatLunch) : false;
      const eatDinner = hasSplit ? Boolean(dayCfg.eatDinner) : Boolean(dayCfg.eat);
      // Wenn am selben Tag Mittag gekocht oder zu Hause gegessen wird, sind Reste für Arbeit gesperrt
      const workLeftover = cookLunch || eatLunch ? false : Boolean(dayCfg.workLeftover);
      const extraLunch = Math.max(0, Math.min(12, Math.round(Number(dayCfg.extraPortionsLunch) || 0)));
      const extraDinner = Math.max(
        0,
        Math.min(
          12,
          Math.round(
            Number(dayCfg.extraPortionsDinner !== undefined ? dayCfg.extraPortionsDinner : dayCfg.extraPortions) || 0
          )
        )
      );
      schedule[id] = {
        cookLunch,
        cookDinner,
        eatLunch,
        eatDinner,
        workLeftover,
        cook: cookLunch || cookDinner,
        eat: eatLunch || eatDinner,
        prepForNextDays: Boolean(dayCfg.prepForNextDays),
        extraPortions: extraDinner,
        extraPortionsLunch: extraLunch,
        extraPortionsDinner: extraDinner,
        lunchPortions: parseOptMealPortions(dayCfg.lunchPortions, 1, 12),
        dinnerPortions: parseOptMealPortions(dayCfg.dinnerPortions, 1, 12),
        workPortions: parseOptMealPortions(dayCfg.workPortions, 1, 8)
      };
    }
    return schedule;
  }

  const days = Array.isArray(planInput.days) && planInput.days.length > 0 ? planInput.days : ['mo', 'do'];
  const legacyPortions = Math.max(1, Number(planInput.portionsPerRecipe || 4));
  const workLunch = planInput.workLunch !== false && legacyPortions >= 2;
  for (const d of days) {
    if (!schedule[d]) continue;
    schedule[d].cookDinner = true;
    schedule[d].eatDinner = true;
    schedule[d].cook = true;
    schedule[d].eat = true;
    if (workLunch) {
      const next = getNextDayId(d);
      schedule[next].workLeftover = true;
    }
  }
  return schedule;
}

/**
 * Prüft, ob «Reste zur Arbeit» an einem Wochentag durch Kochen/Essen am selben Mittag gesperrt ist.
 */
export function isWorkLeftoverBlockedForDay(dayCfg = {}) {
  return Boolean(dayCfg.cookLunch || dayCfg.eatLunch);
}

/**
 * Ordnet alle markierten Essens- (Mittag/Abend) und Arbeits-Reste-Tage chronologisch
 * der jeweils letzten Kochsession (Mittag oder Abend) zu und berechnet Portionen je Session.
 * - Kochen Mittag kann Essen Mittag, Essen Abend (gleicher Tag) sowie Folgetage versorgen.
 * - Reste zur Arbeit stammen immer von einer strikt früheren Kochsession (niemals vom selben Mittag)
 *   und sind gesperrt, sobald am selben Tag Kochen Mittag oder Essen Mittag aktiv ist.
 */
export function computeCookingSessions(weekSchedule, options = {}) {
  const order = WEEKDAYS.map((w) => w.id);
  const schedule = resolveWeekSchedule({ weekSchedule });
  const portionsPerMeal = Math.max(1, Math.min(12, Number(options.portionsPerMeal || 2)));
  const workPortionsPerDay = Math.max(1, Math.min(8, Number(options.workPortionsPerDay || 1)));

  const sessions = [];
  for (let idx = 0; idx < order.length; idx++) {
    const id = order[idx];
    const cfg = schedule[id];
    if (cfg.cookLunch) {
      sessions.push({
        sessionKey: `${id}-lunch`,
        cookDay: id,
        meal: 'lunch',
        cookDayIndex: idx,
        slotIndex: idx * 2,
        explicitPrepAhead: false,
        isPrepAhead: !cfg.eatLunch,
        eatMeals: [],
        eatDays: [],
        workMeals: [],
        workDays: [],
        homePortions: 0,
        workPortions: 0,
        basePortions: 0,
        extraPortions: cfg.extraPortionsLunch,
        totalPortions: 0,
        usedFallbackPortions: false
      });
    }
    if (cfg.cookDinner) {
      sessions.push({
        sessionKey: `${id}-dinner`,
        cookDay: id,
        meal: 'dinner',
        cookDayIndex: idx,
        slotIndex: idx * 2 + 1,
        explicitPrepAhead: Boolean(cfg.prepForNextDays),
        isPrepAhead: Boolean(cfg.prepForNextDays) || !cfg.eatDinner,
        eatMeals: [],
        eatDays: [],
        workMeals: [],
        workDays: [],
        homePortions: 0,
        workPortions: 0,
        basePortions: 0,
        extraPortions: cfg.extraPortionsDinner,
        totalPortions: 0,
        usedFallbackPortions: false
      });
    }
  }

  const findSupplyingSession = (targetSlotIdx, { allowSameSlot = true, maxWrapSlots = 6 } = {}) => {
    if (sessions.length === 0) return null;

    if (allowSameSlot) {
      const sameSlot = sessions.find((s) => s.slotIndex === targetSlotIdx && !s.explicitPrepAhead);
      if (sameSlot) return sameSlot;
    }

    // Letzte Kochsession strikt vor targetSlotIdx innerhalb derselben Woche
    let bestEarlier = null;
    for (const s of sessions) {
      if (s.slotIndex < targetSlotIdx) {
        bestEarlier = s;
      }
    }
    if (bestEarlier) return bestEarlier;

    // Wochenübergang (z. B. Sonntag Abend/Mittag kochen für Montag & Dienstag) innerhalb maxWrapSlots (3 Tage = 6 Slots)
    const last = sessions[sessions.length - 1];
    const slotDist = (targetSlotIdx - last.slotIndex + 14) % 14;
    if (slotDist > 0 && slotDist <= maxWrapSlots) {
      return last;
    }

    return null;
  };

  const unassignedEatMeals = [];
  const unassignedEatDays = [];
  const unassignedWorkDays = [];

  for (let idx = 0; idx < order.length; idx++) {
    const id = order[idx];
    const cfg = schedule[id];

    // 1. Mittag: Essen zu Hause ODER Reste zur Arbeit
    if (cfg.eatLunch) {
      const port = cfg.lunchPortions !== null ? cfg.lunchPortions : portionsPerMeal;
      const supplier = findSupplyingSession(idx * 2, { allowSameSlot: true, maxWrapSlots: 6 });
      if (supplier) {
        supplier.eatMeals.push({ day: id, meal: 'lunch', portions: port });
        if (!supplier.eatDays.includes(id)) supplier.eatDays.push(id);
      } else {
        unassignedEatMeals.push({ day: id, meal: 'lunch', portions: port });
        if (!unassignedEatDays.includes(id)) unassignedEatDays.push(id);
      }
    } else if (cfg.workLeftover && !cfg.cookLunch) {
      const port = cfg.workPortions !== null ? cfg.workPortions : workPortionsPerDay;
      const supplier = findSupplyingSession(idx * 2, { allowSameSlot: false, maxWrapSlots: 6 });
      if (supplier) {
        supplier.workMeals.push({ day: id, meal: 'work', portions: port });
        supplier.workDays.push(id);
      } else {
        unassignedWorkDays.push(id);
      }
    }

    // 2. Abend: Essen zu Hause
    if (cfg.eatDinner) {
      const port = cfg.dinnerPortions !== null ? cfg.dinnerPortions : portionsPerMeal;
      const supplier = findSupplyingSession(idx * 2 + 1, { allowSameSlot: true, maxWrapSlots: 6 });
      if (supplier) {
        supplier.eatMeals.push({ day: id, meal: 'dinner', portions: port });
        if (!supplier.eatDays.includes(id)) supplier.eatDays.push(id);
      } else {
        unassignedEatMeals.push({ day: id, meal: 'dinner', portions: port });
        if (!unassignedEatDays.includes(id)) unassignedEatDays.push(id);
      }
    }
  }

  let totalHomePortions = 0;
  let totalWorkPortions = 0;
  let totalBasePortions = 0;
  let totalExtraPortions = 0;
  let totalPortions = 0;

  for (const s of sessions) {
    s.homePortions = s.eatMeals.reduce((sum, m) => sum + m.portions, 0);
    s.workPortions = s.workMeals.reduce((sum, m) => sum + m.portions, 0);
    if (s.homePortions + s.workPortions > 0) {
      s.basePortions = s.homePortions + s.workPortions;
      s.usedFallbackPortions = false;
    } else {
      const fallbackPort =
        s.meal === 'lunch'
          ? (schedule[s.cookDay].lunchPortions !== null ? schedule[s.cookDay].lunchPortions : portionsPerMeal)
          : (schedule[s.cookDay].dinnerPortions !== null ? schedule[s.cookDay].dinnerPortions : portionsPerMeal);
      s.basePortions = fallbackPort;
      s.usedFallbackPortions = true;
    }
    s.totalPortions = s.basePortions + s.extraPortions;
    const sameMealEaten =
      s.meal === 'lunch' ? Boolean(schedule[s.cookDay].eatLunch) : Boolean(schedule[s.cookDay].eatDinner);
    s.isPrepAhead =
      s.explicitPrepAhead ||
      (!sameMealEaten && (s.eatMeals.length > 0 || s.workMeals.length > 0));

    totalHomePortions += s.homePortions;
    totalWorkPortions += s.workPortions;
    totalBasePortions += s.basePortions;
    totalExtraPortions += s.extraPortions;
    totalPortions += s.totalPortions;
  }

  return {
    sessions,
    cookDays: sessions.map((s) => s.cookDay),
    unassignedEatMeals,
    unassignedEatDays,
    unassignedWorkDays,
    totalHomePortions,
    totalWorkPortions,
    totalBasePortions,
    totalExtraPortions,
    totalPortions
  };
}

export function getLeftoverSuggestionsForRecipe(allRecipes, recipeId) {
  return allRecipes.filter(
    (r) => r.isLeftover && Array.isArray(r.leftoverFromIds) && r.leftoverFromIds.includes(recipeId)
  );
}

/**
 * Findet den nächsten markierten Kochtag (Folgekochtag) innerhalb von maxDaysGap Tagen (Standard: 3).
 * Berücksichtigt nur Haupt-Einträge innerhalb derselben Woche (keinen Wochenumbruch auf einen
 * ungeplanten Tag und kein Überschreiben beim letzten Kochtag der Woche).
 */
export function findNextCookEntry(entries, sourceEntryId, maxDaysGap = 3) {
  if (!Array.isArray(entries) || entries.length === 0) return null;
  const order = WEEKDAYS.map((w) => w.id);
  const source = entries.find((e) => e.entryId === sourceEntryId);
  if (!source) return null;
  const sourceIdx = order.indexOf(source.day);
  if (sourceIdx === -1) return null;

  let best = null;
  let bestDist = Infinity;
  for (const cand of entries) {
    if (cand.entryId === sourceEntryId) continue;
    const candIdx = order.indexOf(cand.day);
    if (candIdx <= sourceIdx) continue;
    const dist = candIdx - sourceIdx;
    if (dist >= 1 && dist <= maxDaysGap && dist < bestDist) {
      best = cand;
      bestDist = dist;
    }
  }
  return best;
}

/**
 * Wendet eine Reste-Idee auf den Folgekochtag an:
 * Ersetzt das Gericht am Folgekochtag und übernimmt dessen geplante Portionen, Essens- & Arbeitstage.
 */
export function applyLeftoverToNextCookDay(entries, parentEntryId, targetEntryId, leftoverRecipeId) {
  return (entries || []).map((item) => {
    if (item.entryId === targetEntryId) {
      return {
        ...item,
        recipeId: leftoverRecipeId,
        leftoverOfEntryId: parentEntryId
      };
    }
    if (item.leftoverOfEntryId === targetEntryId) {
      return { ...item, leftoverOfEntryId: null };
    }
    return item;
  });
}

/**
 * Liefert eine Basic-Beilage anhand ihrer ID (oder null).
 */
export function getBasicSideById(sideId) {
  if (!sideId) return null;
  return BASIC_SIDES.find((s) => s.id === sideId) || null;
}

/**
 * Liefert eine Gemüse-Beilage anhand ihrer ID (oder null).
 */
export function getVegSideById(vegSideId) {
  if (!vegSideId) return null;
  return VEG_SIDES.find((s) => s.id === vegSideId) || null;
}

/**
 * Prüft, ob ein Rezept eine Suppe ist (z. B. Cremesuppe, Gerstensuppe, Minestrone,
 * Gazpacho, Ramen, Pho, Tom Kha, Bouillabaisse etc.).
 * Suppen werden nicht für Kochsessions eingeplant, die «Reste zur Arbeit» versorgen.
 * Schützt gegen Fehl-Treffer wie «Siedfleisch mit Suppengemüse» oder «Sugo vom Suppenhuhn».
 */
export function isSoupRecipe(recipe) {
  if (!recipe || !recipe.title) return false;
  const cleanedTitle = normalizeText(recipe.title)
    .replace(/\b(suppengemuese|suppenhuhn|suppenfleisch|suppenwuerfel|suppenknochen|suppengruen)\b/g, ' ');
  return /(suppe|suepp|minestrone|gazpacho|bouillabaisse|pot-au-feu|\bramen\b|\btantanmen\b|\bpho\b|tom\s*kha|tom\s*yum|laksa|veloute|consomme|potage|bisque|chowder|borscht|soljanka|zuppa|soupe|\bsopa\b|ribollita|vichyssoise|salmorejo|mulligatawny|\bbrodo\b|\bbruehe\b)/.test(
    cleanedTitle
  );
}

/**
 * Prüft, ob ein Katalog-Eintrag ein vollwertiges Hauptgericht (oder Hauptkomponente) ist —
 * schliesst reine Dips, Saucen, Apéros, Carpaccio, Brot-Aufstriche und reine Beilagen
 * aus dem automatischen Menüplan aus.
 */
export function isStandaloneMainMeal(recipe) {
  if (!recipe || !recipe.title) return false;
  if (recipe.source === 'custom') return true;
  const t = normalizeText(recipe.title);

  // Reine Saucen ohne Fleisch/Fisch/Pasta/Hauptkomponente (z. B. Zitronensauce, Käsesauce, Currysauce)
  const hasMainWord =
    /(pasta|spaghetti|penne|tagliatelle|lasagne|risotto|gnocchi|spaetzli|knoepfli|polenta|couscous|quinoa|reis|roesti|gratin|auflauf|waehe|quiche|pizza|flammkuchen|burger|wrap|taco|suppe|eintopf|ragout|gulasch|\bcurry\b|chili|fondue|raclette|shakshuka|omelette|frittata|poulet|huhn|kalb|rind|schwein|lamm|hackbraten|hackfleisch|bratwurst|\bwurst\b|filet|schnitzel|kotelett|haxe|lachs|dorsch|forelle|fisch|egli|zander|saibling|crevette|scampi|tofu|halloumi|voressen|geschnetzeltes|falafel|dumpling|ravioli|tortellini|bowl|salat)/.test(
      t
    );

  // Explizite Nicht-Hauptgerichte (Dips, Canapés, Carpaccio, Rillettes, Pickles, reine Beilagen/Brote)
  if (
    /\b(canap|carpaccio|rillettes|apfelpickles|pickles|kartoffelpueree|kuerbis-frites|knoblauchbrot|kaesekuechlein)\b/.test(t) ||
    (/\b(dip)\b/.test(t) && !/(wirzpaeckli|raclette-broetli|kalbsspiess|poulet|fisch|burger|wrap|taco|couscous)/.test(t)) ||
    /^ofen-randen mit meerrettich$/.test(t) ||
    /^buchweizen-dinkel-brot$/.test(t) ||
    /^burrata mit aprikosen-salsa/.test(t)
  ) {
    return false;
  }

  if (!hasMainWord && /(sauce|pesto|dressing|butter|tapenade|chutney|salsa|konfituere|pueree|brot)$/.test(t)) {
    return false;
  }

  // Reines «Sauce»-Rezept (z. B. «Feta-Tomaten-Sauce», «Currysauce by ...»)
  if (!hasMainWord && /\b[a-z-]*sauce\b/.test(t)) {
    return false;
  }

  return true;
}

const CARB_INGREDIENT_RE =
  /(spaghetti|penne|tagliatelle|tagliolini|fusilli|rigatoni|orecchiette|linguine|pappardelle|farfalle|lasagne|ravioli|tortellini|magronen|hoernli|maccheroni|pasta|teigwaren|udon|reisnudeln|ramen|soba|nudeln|risotto|basmati|jasminreis|langkornreis|rundkornreis|naturreis|vollkornreis|\breis\b|arancini|kartoffel|roesti|gnocchi|schupfnudeln|polenta|maisgriess|couscous|bulgur|quinoa|ebly|dinkel|gerste|hirse|buchweizen|spaetzli|knoepfli|fregola|pizza|blaetterteig|kuchenteig|strudelteig|filoteig|flammkuchen|waehe|quiche|tarte|wrap|tortilla|taco|burger|\bbuns?\b|baguette|ciabatta|focaccia|fladenbrot|naan|pita|toast|broetli|cornbread|dumpling|linsen|kichererbsen|bohnen|[a-z]+brot\b|\bbrot\b)/;

/**
 * Prüft, ob ein Gericht bereits eine sättigende Beilage/Stärkekomponente in den Zutaten hat.
 * Bei keepLowCarb=true (wenn der Nutzer explizit Low-Carb wünscht) wird keine Stärkebeilage erzwungen.
 */
export function needsBasicSideDish(recipe, { keepLowCarb = false } = {}) {
  if (!recipe || recipe.isLeftover) return false;
  if (keepLowCarb && Array.isArray(recipe.categories) && recipe.categories.includes('lowcarb')) {
    return false;
  }
  const titleNorm = normalizeText(recipe.title || '');
  // Komplettgerichte (inkl. deutscher Zusammensetzungen wie «Kürbissuppe», «Eblysalat», «Polenta mit Fisch», «Filet im Teig»)
  // Ausnahme: «... zu Pasta» (z. B. Poulethacksauce zu Pasta) braucht Pasta, falls Pasta nicht in den Zutaten steht.
  const isSauceForSide = /\bzu\s+(pasta|reis|polenta|kartoffeln)\b/.test(titleNorm);
  if (
    !isSauceForSide &&
    /(suppe|sueppchen|gazpacho|fondue|raclette|shakshuka|omelette|frittata|bowl|salat|eintopf|chili|\bdal\b|\bdahl\b|pizza|flammkuchen|waehe|quiche|tarte|burger|fajita|wrap|taco|summer rolls|dumpling|lasagne|risotto|paella|ramen|pad thai|ravioli|tortellini|gnocchi|roesti|gratin|auflauf|kaeseschnitte|toast|sandwich|focaccia|strudel|polenta|im teig|\bfufu\b|\bpasta\b|spaghetti|tagliatelle|penne|rigatoni|fusilli|hoernli|magronen|spaetzli|knoepfli|couscous|quinoa|bulgur)/.test(
      titleNorm
    )
  ) {
    return false;
  }

  const ingNorm = normalizeText(
    (recipe.ingredients || []).map((i) => i.name || '').join(' ')
  );
  if (CARB_INGREDIENT_RE.test(ingNorm)) {
    return false;
  }

  return true;
}

/**
 * Wählt eine kulinarisch passende Basic-Beilage (z. B. Reis, Pasta, Polenta, Kartoffeln,
 * Couscous oder Baguette) und achtet auf Vegan-Kompatibilität sowie Wochen-Abwechslung.
 */
export function pickBestSideDishForRecipe(recipe, existingSideIds = [], options = {}) {
  if (!needsBasicSideDish(recipe, options)) return null;
  const hay = normalizeText(
    `${recipe.title || ''} ${(recipe.ingredients || []).map((i) => i.name || '').join(' ')}`
  );
  const isVegan = Array.isArray(recipe.categories) && recipe.categories.includes('vegan');

  let preferredOrder;
  if (/\b(pasta|bolognese|hacksauce)\b/.test(hay)) {
    preferredOrder = ['side-pasta', 'side-polenta', 'side-reis'];
  } else if (/(miso|kokos|curry|zitronengras|soja|ingwer|thai|satay|pak choi|asiat|sesam)/.test(hay)) {
    preferredOrder = ['side-reis', 'side-quinoa', 'side-couscous', 'side-pasta'];
  } else if (/(forelle|dorsch|lachs|fisch|zander|saibling|egli|seeteufel|bearnaise|dill)/.test(hay)) {
    preferredOrder = ['side-kartoffeln', 'side-reis', 'side-pasta', 'side-bratkartoffeln', 'side-quinoa'];
  } else if (/(bratwurst|zwiebelsauce|geschnetzeltes)/.test(hay)) {
    preferredOrder = ['side-roesti', 'side-kartoffelstock', 'side-bratkartoffeln', 'side-pasta', 'side-reis', 'side-polenta'];
  } else if (/(kalbshaxe|schweinshaxe|ragout|voressen|gulasch|wild|hirsch|reh|schmor|pilz|steinpilz|morchel)/.test(hay)) {
    preferredOrder = ['side-polenta', 'side-kartoffelstock', 'side-roesti', 'side-kartoffeln', 'side-pasta', 'side-reis'];
  } else if (/(schnitzel|steak|entrecote|kotelett|grill)/.test(hay)) {
    preferredOrder = ['side-pommes', 'side-bratkartoffeln', 'side-roesti', 'side-kartoffeln'];
  } else if (/(feta|halloumi|aubergine|zucchetti|mediterran|oliven|crevette|scampi|orient|harissa|kuerbis)/.test(hay)) {
    preferredOrder = ['side-couscous', 'side-quinoa', 'side-baguette', 'side-reis', 'side-polenta'];
  } else if (/(poulet|huhn|kalb|rind|schwein|lamm|filet)/.test(hay)) {
    preferredOrder = ['side-reis', 'side-pasta', 'side-bratkartoffeln', 'side-roesti', 'side-pommes', 'side-quinoa'];
  } else {
    preferredOrder = ['side-quinoa', 'side-baguette', 'side-couscous', 'side-reis', 'side-bratkartoffeln'];
  }

  const eligible = preferredOrder.filter((id) => {
    const s = getBasicSideById(id);
    if (!s) return false;
    if (isVegan && !s.categories.includes('vegan')) return false;
    return true;
  });

  if (eligible.length === 0) return 'side-reis';

  // Wenn die erste Wahl in dieser Woche schon verwendet wurde, weiche auf die nächste passende aus
  const usedSet = new Set(existingSideIds.filter(Boolean));
  const fresh = eligible.find((id) => !usedSet.has(id));
  return fresh || eligible[0];
}

/**
 * Berechnet Kosten (Zukäufe, Vorratsersparnis, Gesamt) für ein Rezept inkl. optionaler Beilage & Gemüse-Beilage.
 */
export function evaluateRecipeCost(recipe, portions, storeId, pantryTags, sideId = null, vegSideId = null) {
  const factor = getStoreFactor(storeId);
  const scale = (portions || recipe.basePortions || 2) / (recipe.basePortions || 2);

  let totalCost = 0;
  let buyCost = 0;
  let savedCost = 0;
  const matchedPantry = [];
  const missingIngredients = [];

  const processList = (ingredients, itemScale) => {
    for (const ing of ingredients || []) {
      if (ing.isLeftoverBase) continue;
      if (isNonBuyableIngredient(ing.name)) continue;
      const scaledCost = (ing.chf || 0) * itemScale * factor;
      totalCost += scaledCost;
      if (isIngredientInPantry(ing, pantryTags)) {
        savedCost += scaledCost;
        matchedPantry.push(ing.name);
      } else {
        buyCost += scaledCost;
        missingIngredients.push(ing.name);
      }
    }
  };

  processList(recipe.ingredients, scale);

  const side = getBasicSideById(sideId);
  if (side) {
    const sideScale = (portions || side.basePortions || 2) / (side.basePortions || 2);
    processList(side.ingredients, sideScale);
  }

  const vegSide = getVegSideById(vegSideId);
  if (vegSide) {
    const vegScale = (portions || vegSide.basePortions || 2) / (vegSide.basePortions || 2);
    processList(vegSide.ingredients, vegScale);
  }

  const totalIngCount = matchedPantry.length + missingIngredients.length;

  return {
    totalCost: roundChf(totalCost),
    buyCost: roundChf(buyCost),
    savedCost: roundChf(savedCost),
    matchedPantry,
    missingIngredients,
    pantryRatio: totalIngCount > 0 ? matchedPantry.length / totalIngCount : 0
  };
}

/**
 * Verteilt die Anzahl Gerichte gleichmässig auf die gewählten Kochtage.
 */
export function assignDays(count, days) {
  const activeDays = days && days.length > 0 ? days : ['mo', 'do'];
  const assigned = [];
  for (let i = 0; i < count; i++) {
    assigned.push(activeDays[i % activeDays.length]);
  }
  return assigned;
}

/**
 * Berechnet wie gut ein aktueller Plan die Kategorie-Zählwerte erfüllt.
 */
export function evaluateTargets(recipes, targets) {
  const results = [];
  for (const cat of CATEGORIES) {
    const desired = Math.max(0, Number(targets[cat.id] || 0));
    const actual = recipes.filter((r) => (r.categories || []).includes(cat.id)).length;
    if (desired > 0 || actual > 0) {
      results.push({
        id: cat.id,
        label: cat.label,
        short: cat.short,
        desired,
        actual,
        met: actual >= desired
      });
    }
  }
  return results;
}

/**
 * Extrahiert ein kulinarisches Profil (Protein, Beilage/Basis, Gericht-Art, Hauptgemüse),
 * damit innerhalb einer Woche und über mehrere Wochen echte Abwechslung entsteht
 * (z. B. nicht 2× Pasta, 2× Suppe, 2× Kürbis oder 2× Poulet in derselben Woche).
 */
export function extractRecipeProfile(recipe) {
  if (!recipe) {
    return { protein: null, carb: null, style: null, vegStar: null };
  }
  const titleNorm = normalizeText(recipe.title || '');
  const ingNorm = normalizeText(
    (recipe.ingredients || [])
      .map((i) => `${i.name || ''} ${(i.tags || []).join(' ')}`)
      .join(' ')
  );
  const hay = `${titleNorm} ${ingNorm}`;

  const matchFirst = (rules, target) => {
    for (const rule of rules) {
      for (const kw of rule.keys) {
        const hit = kw.length <= 3
          ? new RegExp(`\\b${kw}\\b`).test(target)
          : target.includes(kw);
        if (hit) return rule.id;
      }
    }
    return null;
  };

  const proteinRules = [
    { id: 'fisch', keys: ['lachs', 'dorsch', 'forelle', 'eglifilet', 'egli', 'zander', 'saibling', 'thunfisch', 'thon', 'fischfilet', 'fisch', 'kabeljau', 'dorade', 'wolfsbarsch', 'seeteufel'] },
    { id: 'meeresfruechte', keys: ['crevette', 'garnele', 'scampi', 'muschel', 'tintenfisch', 'calamari'] },
    { id: 'poulet', keys: ['poulet', 'huhn', 'haehnchen', 'truten', 'pute'] },
    { id: 'kalb', keys: ['kalb', 'kalbs'] },
    { id: 'lamm', keys: ['lamm'] },
    { id: 'rind', keys: ['rind', 'rinds', 'entrecote', 'beef', 'steak', 'tatar', 'hackfleisch', 'bolognese', 'burger'] },
    { id: 'schwein', keys: ['schwein', 'speck', 'pancetta', 'guanciale', 'schinken', 'bratwurst', 'cervelat', 'salsiccia', 'chorizo', 'wurst'] },
    { id: 'tofu', keys: ['tofu', 'tempeh', 'seitan', 'planted', 'quorn'] },
    { id: 'huelsenfruechte', keys: ['linsen', 'kichererbsen', 'bohnen', 'edamame', 'falafel', 'hummus', 'dal', 'dahl'] },
    { id: 'kaese', keys: ['fondue', 'raclette', 'halloumi', 'feta', 'burrata', 'ricotta', 'cottage', 'mozzarella', 'gruyere', 'kaeseschnitte'] },
    { id: 'ei', keys: ['shakshuka', 'omelette', 'frittata', 'quiche', 'spiegelei', 'ruehrei'] }
  ];

  const carbRules = [
    { id: 'pasta', keys: ['spaghetti', 'penne', 'tagliatelle', 'fusilli', 'rigatoni', 'lasagne', 'ravioli', 'tortellini', 'magronen', 'pasta', 'teigwaren', 'udon', 'reisnudeln', 'ramen', 'soba', 'nudeln', 'carbonara', 'maccheroni'] },
    { id: 'reis', keys: ['risotto', 'basmati', 'jasminreis', 'reis', 'arancini', 'paella', 'fried rice'] },
    { id: 'kartoffel', keys: ['kartoffel', 'suesskartoffel', 'roesti', 'gnocchi', 'stocki', 'pueree', 'gratin', 'pommes'] },
    { id: 'teig_brot', keys: ['pizza', 'flammkuchen', 'waehe', 'quiche', 'tarte', 'blaetterteig', 'strudel', 'wrap', 'tortilla', 'taco', 'burger', 'sandwich', 'focaccia', 'ciabatta', 'naan', 'pita', 'fladenbrot', 'kaeseschnitte'] },
    { id: 'getreide', keys: ['polenta', 'couscous', 'bulgur', 'quinoa', 'dinkel', 'gerste', 'hirse', 'buchweizen', 'spaetzli', 'knoepfli'] }
  ];

  const styleRules = [
    { id: 'suppe', keys: ['suppe', 'gazpacho', 'bouillon', 'ramen', 'minestrone', 'veloute', 'cremesuppe'] },
    { id: 'risotto', keys: ['risotto'] },
    { id: 'curry', keys: ['curry', 'tikka', 'masala', 'korma', 'dal', 'dahl', 'thai'] },
    { id: 'salat', keys: ['salat', 'caprese', 'taboule', 'ceviche'] },
    { id: 'gratin', keys: ['gratin', 'lasagne', 'auflauf', 'waehe', 'quiche', 'tarte', 'pizza', 'flammkuchen', 'ueberbacken'] },
    { id: 'fondue_raclette', keys: ['fondue', 'raclette'] },
    { id: 'eintopf', keys: ['eintopf', 'ragout', 'gulasch', 'chili', 'schmor', 'pot au feu', 'boef', 'stroganoff', 'voressen'] },
    { id: 'bowl_wok', keys: ['bowl', 'wok', 'pad thai', 'stir fry', 'pfanne', 'geschnetzeltes'] }
  ];

  const vegStarRules = [
    { id: 'kuerbis', keys: ['kuerbis', 'hokkaido', 'butternut'] },
    { id: 'spinat', keys: ['spinat'] },
    { id: 'spargel', keys: ['spargel'] },
    { id: 'pilze', keys: ['pilz', 'champignon', 'steinpilz', 'morchel', 'pfifferling', 'eierschwaemmli', 'shiitake'] },
    { id: 'broccoli', keys: ['broccoli', 'brokkoli', 'blumenkohl'] },
    { id: 'zucchetti', keys: ['zucchetti', 'zucchini', 'aubergine'] },
    { id: 'kohl', keys: ['wirz', 'kabis', 'rosenkohl', 'federkohl', 'gruenkohl', 'sauerkraut', 'pak choi'] },
    { id: 'lauch', keys: ['lauch', 'fenchel'] }
  ];

  return {
    protein: matchFirst(proteinRules, titleNorm) || matchFirst(proteinRules, hay),
    carb: matchFirst(carbRules, titleNorm) || matchFirst(carbRules, hay),
    style: matchFirst(styleRules, titleNorm) || matchFirst(styleRules, hay),
    vegStar: matchFirst(vegStarRules, titleNorm) || matchFirst(vegStarRules, hay)
  };
}

/**
 * Bewertet kulinarische Abwechslung innerhalb der Woche sowie über frühere Wochen hinweg.
 */
export function evaluateVariety(recipe, currentSelected = [], recentRecipeIds = []) {
  const profile = extractRecipeProfile(recipe);
  let scoreDelta = 0;

  let sameStyle = 0;
  let sameProtein = 0;
  let sameCarb = 0;
  let sameVegStar = 0;

  for (const prev of currentSelected) {
    const p = extractRecipeProfile(prev);
    if (profile.style && p.style && profile.style === p.style) sameStyle++;
    if (profile.protein && p.protein && profile.protein === p.protein) sameProtein++;
    if (profile.carb && p.carb && profile.carb === p.carb) sameCarb++;
    if (profile.vegStar && p.vegStar && profile.vegStar === p.vegStar) sameVegStar++;
  }

  scoreDelta -= sameStyle * 34;
  scoreDelta -= sameProtein * 26;
  scoreDelta -= sameCarb * 24;
  scoreDelta -= sameVegStar * 46;

  // Bonus, wenn das Gericht eine wirklich frische Kombination in die Woche bringt
  if (currentSelected.length > 0 && sameStyle === 0 && sameProtein === 0 && sameCarb === 0) {
    scoreDelta += 14;
  }

  // Wochenübergreifender Cooldown für kürzlich vorgeschlagene/gekochte Rezepte
  if (Array.isArray(recentRecipeIds) && recentRecipeIds.length > 0) {
    const recentIdx = recentRecipeIds.indexOf(recipe.id);
    if (recentIdx !== -1) {
      scoreDelta -= Math.max(18, 44 - recentIdx * 1.5);
    }
  }

  return {
    profile,
    scoreDelta,
    sameStyle,
    sameProtein,
    sameCarb,
    sameVegStar
  };
}

function pickWeightedTopCandidate(candidates, { band = 12, maxPool = 6 } = {}) {
  if (!candidates || candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  const topScore = candidates[0].score;
  const topPool = candidates
    .filter((c) => topScore - c.score <= band)
    .slice(0, maxPool);
  if (topPool.length <= 1) return topPool[0] || candidates[0];

  const weights = topPool.map((c) => Math.exp((c.score - topScore) / 6));
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  let r = Math.random() * totalWeight;
  for (let i = 0; i < topPool.length; i++) {
    r -= weights[i];
    if (r <= 0) return topPool[i];
  }
  return topPool[0];
}

function scoreCandidate({
  recipe,
  currentSelected,
  targets,
  remainingBudget,
  remainingSlots,
  storeId,
  pantryTags,
  pantryMode,
  portionsPerRecipe,
  sourceCounts,
  seasonId,
  recentRecipeIds = [],
  randomSpread = 8
}) {
  const costInfo = evaluateRecipeCost(recipe, portionsPerRecipe, storeId, pantryTags);
  const seasonInfo = evaluateSeasonality(recipe, seasonId);
  const varietyInfo = evaluateVariety(recipe, currentSelected, recentRecipeIds);
  let score = 0;

  // 1. Kategorie-Zielerfüllung (höchste Priorität)
  for (const cat of CATEGORIES) {
    const desired = Number(targets[cat.id] || 0);
    if (desired <= 0) continue;
    const currentHave = currentSelected.filter((r) =>
      (r.categories || []).includes(cat.id)
    ).length;
    const needed = desired - currentHave;
    if (needed > 0 && (recipe.categories || []).includes(cat.id)) {
      score += 45 + Math.min(needed, 4) * 12;
    } else if (needed <= 0 && (recipe.categories || []).includes(cat.id)) {
      // Übererfüllung leicht dämpfen, aber nicht blockieren
      score += 2;
    }
  }

  // 2. Schweizer Saisonalität (starke Bevorzugung saisonaler & ganzjähriger Gerichte)
  score += seasonInfo.scoreDelta;

  // 3. Kulinarische Abwechslung (Gericht-Art, Protein, Beilage, Gemüse & Verlauf)
  score += varietyInfo.scoreDelta;

  // 4. Vorrats-Abdeckung (stark erhöht im Vorrats-Modus)
  const pantryWeight = pantryMode ? 110 : 28;
  score += costInfo.pantryRatio * pantryWeight;
  if (pantryMode && costInfo.matchedPantry.length > 0) {
    score += costInfo.matchedPantry.length * 10;
  }

  // 5. Budget-Treue
  const targetPerSlot = remainingSlots > 0 ? remainingBudget / remainingSlots : 0;
  if (costInfo.buyCost <= Math.max(0, targetPerSlot)) {
    score += 18;
  } else {
    const over = costInfo.buyCost - Math.max(0, targetPerSlot);
    score -= Math.min(75, over * 3.2);
  }

  // 6. Im Vorrats-Modus günstige Zukäufe extra belohnen
  if (pantryMode) {
    score -= costInfo.buyCost * 1.4;
  }

  // 7. Quellenvielfalt aktiv fördern (Fooby, Swissmilk, Mein Tiptopf, GaultMillau, MICHELIN)
  const sameSourceCount = sourceCounts[recipe.source] || 0;
  score -= sameSourceCount * 14;

  // 8. Zufallsvariation für Abwechslung & «Neu würfeln»
  score += Math.random() * randomSpread;

  return { score, costInfo, seasonInfo, varietyInfo };
}

/**
 * Erstellt einen intelligenten Menüplan (rein regelbasiert, lokal, CHF 0).
 * 1 Hauptgericht pro gewähltem Kochtag inkl. Essens- & Arbeits-Reste-Zuordnung,
 * Saisonalität (Schweizer Saisonkalender) und optionalem Neu-Würfeln mit Ausschlussliste.
 */
export function generateMenuPlan(allRecipes, planInput, appliances, options = {}) {
  const season = options.seasonId && SEASONS[options.seasonId]
    ? SEASONS[options.seasonId]
    : getCurrentSeason();
  const excludeSet = new Set(Array.isArray(options.excludeRecipeIds) ? options.excludeRecipeIds : []);
  const recentRecipeIds = Array.isArray(options.recentRecipeIds) ? options.recentRecipeIds : [];
  const isReroll = Boolean(options.reroll);
  const randomSpread = isReroll ? 24 : 14;

  const hasExplicitSchedule = Boolean(planInput.weekSchedule && typeof planInput.weekSchedule === 'object');
  const schedule = resolveWeekSchedule(planInput);
  const legacyPortions = Math.max(1, Math.min(20, Number(planInput.portionsPerRecipe || 4)));
  const legacyWorkLunch = planInput.workLunch !== false && legacyPortions >= 2;
  const portionsPerMeal = hasExplicitSchedule
    ? Math.max(1, Math.min(12, Number(planInput.portionsPerMeal || 2)))
    : Math.max(1, legacyPortions - (legacyWorkLunch ? 1 : 0));
  const workPortionsPerDay = hasExplicitSchedule
    ? Math.max(1, Math.min(8, Number(planInput.workPortionsPerDay || 1)))
    : 1;

  const sessionSummary = computeCookingSessions(schedule, {
    portionsPerMeal,
    workPortionsPerDay
  });

  const notices = [];
  let sessions = sessionSummary.sessions;

  if (sessionSummary.unassignedWorkDays.length > 0) {
    const dayLabels = sessionSummary.unassignedWorkDays
      .map((id) => (WEEKDAYS.find((w) => w.id === id) || { short: id }).short)
      .join(', ');
    notices.push(
      `Reste zur Arbeit an ${dayLabels} konnten nicht zugeordnet werden: Es braucht eine frühere Kochsession davor (z. B. am Vortag oder Sonntag).`
    );
  }

  if (sessions.length === 0) {
    sessions = [
      {
        sessionKey: 'mo-dinner',
        cookDay: 'mo',
        meal: 'dinner',
        cookDayIndex: 0,
        slotIndex: 1,
        explicitPrepAhead: false,
        isPrepAhead: false,
        eatMeals: [{ day: 'mo', meal: 'dinner', portions: portionsPerMeal }],
        eatDays: ['mo'],
        workMeals: [],
        workDays: [],
        homePortions: portionsPerMeal,
        workPortions: 0,
        basePortions: portionsPerMeal,
        extraPortions: 0,
        totalPortions: portionsPerMeal,
        usedFallbackPortions: true
      }
    ];
    notices.push('Kein Kochtag markiert — es wurde automatisch Montag Abend als Kochsession gewählt.');
  }

  const count = sessions.length;
  const budget = Math.max(0, Number(planInput.budgetChf || 0));
  const storeId = planInput.store || 'migros';
  const pantryTags = planInput.pantry || [];
  const pantryMode = Boolean(planInput.pantryMode);
  const workLunch = sessionSummary.totalWorkPortions > 0;
  const includeLeftovers = planInput.includeLeftovers !== false;
  const targets = planInput.targets || {};
  const enabledSources = new Set(
    planInput.enabledSources && planInput.enabledSources.length > 0
      ? planInput.enabledSources
      : ['swissmilk', 'fooby', 'meintiptopf', 'gaultmillau', 'michelin', 'bettybossi', 'schweizerfleisch', 'custom']
  );

  // Hauptgerichte-Pool (ohne reine Left-Over-Rezepte und ohne reine Dips/Saucen/Apéros)
  let pool = allRecipes.filter(
    (r) => !r.isLeftover && isStandaloneMainMeal(r) && enabledSources.has(r.source)
  );
  if (pool.length === 0) {
    pool = allRecipes.filter((r) => !r.isLeftover && isStandaloneMainMeal(r));
    notices.push('Keine Quelle aktiv — alle verfügbaren Hauptgerichte wurden berücksichtigt.');
  }

  // Filtern nach Küchengeräten
  const compatible = pool.filter((r) => isRecipeCompatibleWithAppliances(r, appliances));
  if (compatible.length >= count) {
    pool = compatible;
  } else if (compatible.length > 0) {
    pool = compatible;
    notices.push(
      `Mit deinen gewählten Küchengeräten passen ${compatible.length} von ${count} Kochtagen. Aktiviere bei Bedarf weitere Geräte in den Einstellungen.`
    );
  } else {
    notices.push(
      'Für die gewählten Küchengeräte gab es keine exakten Treffer — es wurden alle Rezepte als Ausweichlösung berücksichtigt.'
    );
  }

  // Bei «Neu würfeln»: bisherige Rezepte nach Möglichkeit komplett ausschliessen
  if (excludeSet.size > 0) {
    const freshPool = pool.filter((r) => !excludeSet.has(r.id));
    if (freshPool.length >= count) {
      pool = freshPool;
    }
  }

  // 1 Hauptgericht pro gewähltem Kochtag inkl. Essens- & Arbeits-Tagen
  // Bei aktivem Left-Over-Modus: Wenn ein Gericht eine passende Reste-Idee hat und der
  // Folgekochtag max. 3 Tage später liegt, ersetzt die Reste-Idee das Gericht am Folgekochtag
  // (übernimmt dabei dessen Portionen, Essens-, Arbeits- und Extra-Portionen).
  const chosenEntries = [];
  const chosenRecipes = [];
  const chosenIds = new Set();
  const chosenSideIds = [];
  const sourceCounts = {};
  let spentSoFar = 0;

  const maxSlots = Math.min(count, pool.length);
  for (let slot = 0; slot < maxSlots; slot++) {
    const session = sessions[slot];
    const slotPortions = session.totalPortions;
    const slotNeedsWorkSafe =
      Number(session.workPortions || 0) > 0 || (Array.isArray(session.workDays) && session.workDays.length > 0);
    const remainingBudget = budget - spentSoFar;
    const remainingSlots = maxSlots - slot;

    // Prüfen, ob der vorherige Kochtag (max. 3 Tage zurück) eine Reste-Idee für diesen Folgekochtag liefert
    let assignedLeftover = null;
    if (includeLeftovers && slot > 0) {
      const prevEntry = chosenEntries[slot - 1];
      const prevSession = sessions[slot - 1];
      const gapDays = session.cookDayIndex - prevSession.cookDayIndex;
      if (prevEntry && !prevEntry.leftoverOfEntryId && gapDays >= 1 && gapDays <= 3) {
        const suggestions = getLeftoverSuggestionsForRecipe(allRecipes, prevEntry.recipeId).filter(
          (lo) =>
            !chosenIds.has(lo.id) &&
            enabledSources.has(lo.source) &&
            (!slotNeedsWorkSafe || !isSoupRecipe(lo))
        );
        const freshSuggestions = excludeSet.size > 0
          ? suggestions.filter((lo) => !excludeSet.has(lo.id))
          : suggestions;
        const poolSuggestions = freshSuggestions.length > 0 ? freshSuggestions : suggestions;
        const compatSuggestions = poolSuggestions.filter((lo) =>
          isRecipeCompatibleWithAppliances(lo, appliances)
        );
        const pickedLo = compatSuggestions[0] || poolSuggestions[0] || null;
        if (pickedLo) {
          assignedLeftover = {
            recipe: pickedLo,
            parentEntryId: prevEntry.entryId,
            costInfo: evaluateRecipeCost(pickedLo, slotPortions, storeId, pantryTags)
          };
        }
      }
    }

    if (assignedLeftover) {
      const loEntry = {
        entryId: `leftover-${Date.now()}-${slot}-${Math.random().toString(36).slice(2, 6)}`,
        recipeId: assignedLeftover.recipe.id,
        day: session.cookDay,
        meal: session.meal || 'dinner',
        prepForNextDays: session.isPrepAhead,
        eatMeals: (session.eatMeals || []).map((m) => ({ ...m })),
        workMeals: (session.workMeals || []).map((m) => ({ ...m })),
        eatDays: [...session.eatDays],
        workDays: [...session.workDays],
        homePortions: session.homePortions,
        basePortions: session.basePortions,
        extraPortions: session.extraPortions,
        portions: session.totalPortions,
        workLunchPortions: session.workPortions,
        note: '',
        sideId: null,
        vegSideId: null,
        leftoverOfEntryId: assignedLeftover.parentEntryId
      };
      chosenEntries.push(loEntry);
      chosenRecipes.push(assignedLeftover.recipe);
      chosenIds.add(assignedLeftover.recipe.id);
      spentSoFar += assignedLeftover.costInfo.buyCost;
      sourceCounts[assignedLeftover.recipe.source] =
        (sourceCounts[assignedLeftover.recipe.source] || 0) + 1;
      continue;
    }

    const hasNearbyNextCookDay =
      slot + 1 < maxSlots && sessions[slot + 1].cookDayIndex - session.cookDayIndex <= 3;

    const scoredCandidates = [];
    for (const recipe of pool) {
      if (chosenIds.has(recipe.id)) continue;
      // Suppen sind nicht geeignet für Kochsessions mit «Reste zur Arbeit»
      if (slotNeedsWorkSafe && isSoupRecipe(recipe)) continue;
      let { score, costInfo } = scoreCandidate({
        recipe,
        currentSelected: chosenRecipes,
        targets,
        remainingBudget,
        remainingSlots,
        storeId,
        pantryTags,
        pantryMode,
        portionsPerRecipe: slotPortions,
        sourceCounts,
        seasonId: season.id,
        recentRecipeIds,
        randomSpread
      });
      // Bonus für Hauptgerichte mit passender Reste-Idee, wenn ein Folgekochtag innerhalb von 3 Tagen folgt
      if (
        includeLeftovers &&
        hasNearbyNextCookDay &&
        getLeftoverSuggestionsForRecipe(allRecipes, recipe.id).some(
          (lo) => !chosenIds.has(lo.id) && enabledSources.has(lo.source)
        )
      ) {
        score += 18;
      }
      scoredCandidates.push({ recipe, score, costInfo });
    }

    const best = pickWeightedTopCandidate(scoredCandidates, {
      band: isReroll ? 18 : 12,
      maxPool: isReroll ? 8 : 6
    });
    if (!best) break;
    const lowCarbDesired = Math.max(0, Number(targets.lowcarb || 0));
    const lowCarbSoFar = chosenRecipes.filter((r) => (r.categories || []).includes('lowcarb')).length;
    const keepLowCarb =
      lowCarbDesired > 0 &&
      lowCarbSoFar < lowCarbDesired &&
      (best.recipe.categories || []).includes('lowcarb');
    const autoSideId = pickBestSideDishForRecipe(best.recipe, chosenSideIds, { keepLowCarb });
    const totalCostWithSide = autoSideId
      ? evaluateRecipeCost(best.recipe, slotPortions, storeId, pantryTags, autoSideId)
      : best.costInfo;
    if (autoSideId) chosenSideIds.push(autoSideId);

    const entry = {
      entryId: `entry-${Date.now()}-${slot}-${Math.random().toString(36).slice(2, 6)}`,
      recipeId: best.recipe.id,
      day: session.cookDay,
      meal: session.meal || 'dinner',
      prepForNextDays: session.isPrepAhead,
      eatMeals: (session.eatMeals || []).map((m) => ({ ...m })),
      workMeals: (session.workMeals || []).map((m) => ({ ...m })),
      eatDays: [...session.eatDays],
      workDays: [...session.workDays],
      homePortions: session.homePortions,
      basePortions: session.basePortions,
      extraPortions: session.extraPortions,
      portions: session.totalPortions,
      workLunchPortions: session.workPortions,
      note: '',
      sideId: autoSideId,
      vegSideId: null,
      leftoverOfEntryId: null
    };
    chosenEntries.push(entry);
    chosenRecipes.push(best.recipe);
    chosenIds.add(best.recipe.id);
    spentSoFar += totalCostWithSide.buyCost;
    sourceCounts[best.recipe.source] = (sourceCounts[best.recipe.source] || 0) + 1;
  }

  // 2. Durchgang: Wenn über Budget, versuche teures Hauptgericht gegen günstigeres zu tauschen
  // (nur Einträge, die weder Left-Over sind noch selbst ein Left-Over am Folgekochtag speisen)
  if (budget > 0 && spentSoFar > budget) {
    const parentIdsWithLeftover = new Set(
      chosenEntries.map((e) => e.leftoverOfEntryId).filter(Boolean)
    );
    for (let i = 0; i < chosenEntries.length && spentSoFar > budget; i++) {
      const entry = chosenEntries[i];
      if (entry.leftoverOfEntryId || parentIdsWithLeftover.has(entry.entryId)) continue;
      const slotPortions = entry.portions;
      const entryNeedsWorkSafe =
        Number(entry.workLunchPortions || 0) > 0 || (Array.isArray(entry.workDays) && entry.workDays.length > 0);
      const current = chosenRecipes[i];
      const currentCost = evaluateRecipeCost(current, slotPortions, storeId, pantryTags).buyCost;
      let betterSwap = null;

      for (const candidate of pool) {
        if (chosenIds.has(candidate.id)) continue;
        if (entryNeedsWorkSafe && isSoupRecipe(candidate)) continue;
        const candCost = evaluateRecipeCost(candidate, slotPortions, storeId, pantryTags).buyCost;
        if (candCost >= currentCost - 0.5) continue;

        const beforeMet = evaluateTargets(chosenRecipes, targets).filter(
          (t) => t.desired > 0 && t.met
        ).length;
        const trial = [...chosenRecipes];
        trial[i] = candidate;
        const afterMet = evaluateTargets(trial, targets).filter(
          (t) => t.desired > 0 && t.met
        ).length;

        if (afterMet >= beforeMet) {
          if (!betterSwap || candCost < betterSwap.cost) {
            betterSwap = { recipe: candidate, cost: candCost };
          }
        }
      }

      if (betterSwap) {
        const keepLowCarbSwap =
          Number(targets.lowcarb || 0) > 0 &&
          (betterSwap.recipe.categories || []).includes('lowcarb');
        const swappedSideId = pickBestSideDishForRecipe(betterSwap.recipe, chosenSideIds, {
          keepLowCarb: keepLowCarbSwap
        });
        const swappedCost = evaluateRecipeCost(
          betterSwap.recipe,
          slotPortions,
          storeId,
          pantryTags,
          swappedSideId
        ).buyCost;
        chosenIds.delete(current.id);
        chosenIds.add(betterSwap.recipe.id);
        chosenRecipes[i] = betterSwap.recipe;
        chosenEntries[i] = { ...entry, recipeId: betterSwap.recipe.id, sideId: swappedSideId };
        spentSoFar = spentSoFar - currentCost + swappedCost;
      }
    }
  }

  const entries = chosenEntries;

  const allChosenRecipes = entries
    .map((e) => allRecipes.find((r) => r.id === e.recipeId))
    .filter(Boolean);

  if (count > pool.length) {
    notices.push(
      `Der Katalog enthält aktuell ${pool.length} passende Hauptgerichte. Füge eigene Rezepte hinzu, um noch mehr Vielfalt zu planen.`
    );
  }

  if (sessionSummary.unassignedEatDays.length > 0) {
    const labels = sessionSummary.unassignedEatDays
      .map((id) => WEEKDAYS.find((w) => w.id === id)?.short || id)
      .join(', ');
    notices.push(
      `Für Essen an ${labels} war kein vorheriger Kochtag markiert. Markiere bei Bedarf einen früheren Kochtag (z. B. am Vortag oder Sonntag).`
    );
  }

  if (sessionSummary.unassignedWorkDays.length > 0) {
    const labels = sessionSummary.unassignedWorkDays
      .map((id) => WEEKDAYS.find((w) => w.id === id)?.short || id)
      .join(', ');
    notices.push(
      `Für Reste zur Arbeit an ${labels} war kein vorheriger Kochtag markiert.`
    );
  }

  const targetSummary = evaluateTargets(allChosenRecipes, targets);
  const unmet = targetSummary.filter((t) => t.desired > 0 && !t.met);
  if (unmet.length > 0) {
    notices.push(
      `Nicht alle Zählwerte konnten exakt erfüllt werden (${unmet
        .map((u) => `${u.short}: ${u.actual}/${u.desired}`)
        .join(', ')}).`
    );
  }

  if (budget > 0 && roundChf(spentSoFar) > budget) {
    notices.push(
      `Geschätzte Zukäufe (${formatChf(spentSoFar)}) liegen über dem Wochenbudget (${formatChf(budget)}). Tipp: Discounter wählen, Vorräte ergänzen oder Gourmet-Gerichte tauschen.`
    );
  }

  return {
    createdAt: new Date().toISOString(),
    seasonId: season.id,
    store: storeId,
    budgetChf: budget,
    pantryMode,
    workLunch,
    includeLeftovers,
    entries,
    notices
  };
}

/**
 * Liefert passende Alternativen zum Tauschen eines einzelnen Menüplan-Eintrags.
 */
export function getSwapAlternatives(allRecipes, plan, entryId, planInput, appliances, limit = 8, options = {}) {
  const entry = plan.entries.find((e) => e.entryId === entryId);
  if (!entry) return [];

  const seasonId = options.seasonId || plan.seasonId || getCurrentSeason().id;
  const usedIds = new Set(plan.entries.map((e) => e.recipeId));
  if (Array.isArray(options.excludeRecipeIds)) {
    for (const id of options.excludeRecipeIds) usedIds.add(id);
  }
  const enabledSources = new Set(
    planInput.enabledSources && planInput.enabledSources.length > 0
      ? planInput.enabledSources
      : ['swissmilk', 'fooby', 'meintiptopf', 'gaultmillau', 'michelin', 'bettybossi', 'schweizerfleisch', 'custom']
  );

  const others = plan.entries
    .filter((e) => e.entryId !== entryId)
    .map((e) => allRecipes.find((r) => r.id === e.recipeId))
    .filter(Boolean);

  const storeId = plan.store || planInput.store || 'migros';
  const pantryTags = planInput.pantry || [];

  const currentRecipe = allRecipes.find((r) => r.id === entry.recipeId);
  const swappingLeftover = Boolean(currentRecipe && currentRecipe.isLeftover);
  const recentRecipeIds = Array.isArray(options.recentRecipeIds) ? options.recentRecipeIds : [];
  const otherSourceCounts = {};
  for (const r of others) {
    otherSourceCounts[r.source] = (otherSourceCounts[r.source] || 0) + 1;
  }

  const entryNeedsWorkSafe =
    Number(entry.workLunchPortions || 0) > 0 || (Array.isArray(entry.workDays) && entry.workDays.length > 0);

  const candidates = allRecipes
    .filter((r) => {
      if (usedIds.has(r.id) || !enabledSources.has(r.source)) return false;
      if (!swappingLeftover && !options.allowLeftover && r.isLeftover) return false;
      if (!swappingLeftover && !isStandaloneMainMeal(r)) return false;
      if (entryNeedsWorkSafe && isSoupRecipe(r)) return false;
      return true;
    })
    .map((recipe) => {
      const compatible = isRecipeCompatibleWithAppliances(recipe, appliances);
      const { score, costInfo, seasonInfo } = scoreCandidate({
        recipe,
        currentSelected: others,
        targets: planInput.targets || {},
        remainingBudget: Math.max(0, (plan.budgetChf || 0) - 0),
        remainingSlots: Math.max(1, plan.entries.length),
        storeId,
        pantryTags,
        pantryMode: plan.pantryMode,
        portionsPerRecipe: entry.portions,
        sourceCounts: otherSourceCounts,
        seasonId,
        recentRecipeIds,
        randomSpread: options.reroll ? 24 : 8
      });
      return {
        recipe,
        compatible,
        score: compatible ? score + 20 : score - 40,
        costInfo,
        seasonInfo
      };
    })
    .sort((a, b) => b.score - a.score);

  return candidates.slice(0, limit);
}

/**
 * Würfelt einen einzelnen Menüplan-Eintrag neu — liefert ein passendes, saisonales,
 * noch nicht verwendetes Ersatz-Rezept (schliesst zuletzt gewürfelte IDs aus).
 */
export function pickRerollRecipeForEntry(allRecipes, plan, entryId, planInput, appliances, options = {}) {
  const entry = plan && plan.entries ? plan.entries.find((e) => e.entryId === entryId) : null;
  if (!entry) return null;

  const excludeRecipeIds = Array.isArray(options.excludeRecipeIds) ? options.excludeRecipeIds : [];
  let alts = getSwapAlternatives(allRecipes, plan, entryId, planInput, appliances, 12, {
    ...options,
    excludeRecipeIds,
    reroll: true
  });

  // Fallback, falls alle ungesehenen Rezepte bereits durchgewürfelt wurden
  if (alts.length === 0 && excludeRecipeIds.length > 0) {
    alts = getSwapAlternatives(allRecipes, plan, entryId, planInput, appliances, 12, {
      ...options,
      excludeRecipeIds: [],
      reroll: true
    });
  }
  if (alts.length === 0) return null;

  const topPool = alts.slice(0, Math.min(6, alts.length));
  const picked = topPool[Math.floor(Math.random() * topPool.length)];
  return picked ? picked.recipe : null;
}

/**
 * Findet passende Einzelrezepte basierend auf den vorhandenen Lebensmitteln im Vorrat.
 * Sortiert wahlweise nach Vorrats-Abdeckung, günstigstem Zukauf (CHF) oder Zubereitungszeit.
 */
export function findRecipesByPantry(allRecipes, pantryTags, options = {}) {
  const cleanPantry = Array.isArray(pantryTags)
    ? pantryTags.map((t) => String(t || '').trim()).filter(Boolean)
    : [];
  if (cleanPantry.length === 0) {
    return { totalMatches: 0, items: [] };
  }

  const portions = Math.max(1, Math.min(12, Number(options.portions || 2)));
  const storeId = options.storeId || 'migros';
  const appliances = Array.isArray(options.appliances) ? options.appliances : [];
  const onlyCompatible = Boolean(options.onlyCompatible);
  const category = options.category || 'all';
  const sortBy = options.sortBy || 'coverage';
  const seasonId = options.seasonId || getCurrentSeason().id;
  const limit = Math.max(1, Math.min(100, Number(options.limit || 30)));

  const matched = [];
  for (const recipe of allRecipes || []) {
    if (!recipe || recipe.isLeftover) continue;
    if (!isStandaloneMainMeal(recipe)) continue;
    if (category !== 'all' && !(recipe.categories || []).includes(category)) continue;

    const compatible = isRecipeCompatibleWithAppliances(recipe, appliances);
    if (onlyCompatible && !compatible) continue;

    const costInfo = evaluateRecipeCost(recipe, portions, storeId, cleanPantry);
    const matchCount = costInfo.matchedPantry.length;
    if (matchCount === 0) continue;

    const missingCount = costInfo.missingIngredients.length;
    const totalIngredients = matchCount + missingCount;
    const seasonInfo = evaluateSeasonality(recipe, seasonId);
    const autoSideId = pickBestSideDishForRecipe(recipe, []);

    matched.push({
      recipe,
      costInfo,
      matchCount,
      missingCount,
      totalIngredients,
      pantryRatio: costInfo.pantryRatio,
      pantryPercent: Math.round(costInfo.pantryRatio * 100),
      compatible,
      seasonInfo,
      autoSideId
    });
  }

  matched.sort((a, b) => {
    if (sortBy === 'cheapest') {
      if (a.costInfo.buyCost !== b.costInfo.buyCost) return a.costInfo.buyCost - b.costInfo.buyCost;
      if (b.pantryRatio !== a.pantryRatio) return b.pantryRatio - a.pantryRatio;
      return b.matchCount - a.matchCount;
    }
    if (sortBy === 'fastest') {
      if (a.recipe.prepMinutes !== b.recipe.prepMinutes) return a.recipe.prepMinutes - b.recipe.prepMinutes;
      if (b.pantryRatio !== a.pantryRatio) return b.pantryRatio - a.pantryRatio;
      return a.costInfo.buyCost - b.costInfo.buyCost;
    }
    // Standard: höchste Vorrats-Abdeckung, dann meiste Treffer, dann wenigste fehlende Zutaten, dann günstigster Zukauf
    if (Math.abs(b.pantryRatio - a.pantryRatio) > 0.001) return b.pantryRatio - a.pantryRatio;
    if (b.matchCount !== a.matchCount) return b.matchCount - a.matchCount;
    if (a.missingCount !== b.missingCount) return a.missingCount - b.missingCount;
    if (a.costInfo.buyCost !== b.costInfo.buyCost) return a.costInfo.buyCost - b.costInfo.buyCost;
    return b.seasonInfo.scoreDelta - a.seasonInfo.scoreDelta;
  });

  return {
    totalMatches: matched.length,
    items: matched.slice(0, limit)
  };
}

/**
 * Fasst alle Zutaten des aktuellen Menüplans zu einer Einkaufsliste zusammen.
 */
function isNonBuyableIngredient(name) {
  const n = normalizeText(name);
  if (!n) return true;
  if (
    n === 'salzwasser' ||
    n === 'wasser' ||
    n === 'kaltes wasser' ||
    n === 'warmes wasser' ||
    n === 'eiswasser' ||
    n === 'leitungswasser' ||
    n === 'liter salzwasser' ||
    n === 'liter wasser' ||
    n === 'zutaten'
  ) {
    return true;
  }
  if (/^(fuer|zutaten fuer)\s+/.test(n)) return true;
  return false;
}

function canonicalShoppingKey(name, unit) {
  let n = normalizeText(name);
  // Häufige Singular/Plural-Paare sauber zusammenführen
  const merges = {
    zwiebeln: 'zwiebel',
    knoblauchzehen: 'knoblauchzehe',
    eier: 'ei',
    tomaten: 'tomate',
    cherrytomaten: 'cherrytomate',
    schalotten: 'schalotte',
    kartoffeln: 'kartoffel',
    karotten: 'ruebli',
    karotte: 'ruebli',
    rueebli: 'ruebli',
    lorbeerblaetter: 'lorbeerblatt'
  };
  if (merges[n]) n = merges[n];
  let u = normalizeText(unit || '');
  if (u === 'zehen') u = 'zehe';
  if (u === 'dosen') u = 'dose';
  if (u === 'stangen') u = 'stange';
  if (u === 'zweige') u = 'zweig';
  return `${n}|${u}`;
}

export function buildShoppingList(allRecipes, plan, pantryTags, customItems = []) {
  const storeId = (plan && plan.store) || 'migros';
  const factor = getStoreFactor(storeId);
  const map = new Map();

  for (const entry of (plan && plan.entries) || []) {
    const recipe = allRecipes.find((r) => r.id === entry.recipeId);
    if (!recipe) continue;
    const scale = (entry.portions || recipe.basePortions || 2) / (recipe.basePortions || 2);

    const appendIngredient = (ing, itemScale, sourceLabelText) => {
      if (ing.isLeftoverBase) return;
      if (isNonBuyableIngredient(ing.name)) return;
      const key = canonicalShoppingKey(ing.name, ing.unit || '');
      const inPantry = isIngredientInPantry(ing, pantryTags);
      const amount = (Number(ing.amount) || 0) * itemScale;
      const chf = (Number(ing.chf) || 0) * itemScale * factor;

      if (map.has(key)) {
        const existing = map.get(key);
        existing.amount += amount;
        existing.chf += chf;
        if (!existing.sources.includes(sourceLabelText)) {
          existing.sources.push(sourceLabelText);
        }
        existing.inPantry = existing.inPantry && inPantry;
      } else {
        map.set(key, {
          key,
          name: ing.name,
          amount,
          unit: ing.unit || '',
          aisle: AISLES.includes(ing.aisle) ? ing.aisle : 'Sonstiges',
          chf,
          inPantry,
          sources: [sourceLabelText],
          isCustom: false
        });
      }
    };

    for (const ing of recipe.ingredients || []) {
      appendIngredient(ing, scale, recipe.title);
    }

    const side = getBasicSideById(entry.sideId);
    if (side) {
      const sideScale = (entry.portions || side.basePortions || 2) / (side.basePortions || 2);
      for (const ing of side.ingredients || []) {
        appendIngredient(ing, sideScale, `${recipe.title} (Beilage: ${side.short})`);
      }
    }

    const vegSide = getVegSideById(entry.vegSideId);
    if (vegSide) {
      const vegScale = (entry.portions || vegSide.basePortions || 2) / (vegSide.basePortions || 2);
      for (const ing of vegSide.ingredients || []) {
        appendIngredient(ing, vegScale, `${recipe.title} (Gemüse: ${vegSide.short})`);
      }
    }
  }

  for (const custom of customItems) {
    const key = `custom-${custom.id}`;
    map.set(key, {
      key,
      customId: custom.id,
      name: custom.name,
      amount: custom.amount || 0,
      unit: custom.unit || '',
      aisle: custom.aisle || 'Sonstiges',
      chf: Number(custom.chf || 0) * factor,
      inPantry: false,
      sources: ['Manuell ergänzt'],
      isCustom: true
    });
  }

  return Array.from(map.values())
    .map((item) => ({
      ...item,
      chf: roundChf(item.chf),
      amountLabel: formatIngredientAmount(item.amount, item.unit, item.name)
    }))
    .sort((a, b) => {
      const ai = AISLES.indexOf(a.aisle);
      const bi = AISLES.indexOf(b.aisle);
      if (ai !== bi) return ai - bi;
      return a.name.localeCompare(b.name, 'de-CH');
    });
}

/**
 * Typische Durchschnittsgewichte (in Gramm) pro Stück / Bund / Dose für intelligente
 * Einkaufslisten-Angaben in der Schweiz (z. B. «0,8 Stk. (ca. 70 g)»).
 */
const PIECE_WEIGHT_RULES = [
  // Gemüse & Obst (wiegepflichtig / lose im CH-Detailhandel)
  { keys: ['ruebli', 'rueebli', 'karotte', 'moehre'], grams: 85, alwaysShowWeight: true },
  { keys: ['suesskartoffel'], grams: 280, alwaysShowWeight: true },
  { keys: ['kartoffel'], grams: 120, alwaysShowWeight: true },
  { keys: ['schalotte'], grams: 35, alwaysShowWeight: true },
  { keys: ['fruehlingszwiebel', 'bundzwiebel'], grams: 30, alwaysShowWeight: false },
  { keys: ['zwiebel'], grams: 110, alwaysShowWeight: true },
  { keys: ['knoblauchzehe', 'knoblauch'], grams: 5, alwaysShowWeight: false },
  { keys: ['zucchetti', 'zucchini'], grams: 250, alwaysShowWeight: true },
  { keys: ['aubergine'], grams: 300, alwaysShowWeight: true },
  { keys: ['peperoni', 'paprika'], grams: 180, alwaysShowWeight: true },
  { keys: ['cherrytomate', 'datteltomate'], grams: 15, alwaysShowWeight: true },
  { keys: ['tomate'], grams: 120, alwaysShowWeight: true },
  { keys: ['salatgurke', 'gurke'], grams: 350, alwaysShowWeight: true },
  { keys: ['lauch', 'porree'], grams: 250, alwaysShowWeight: true },
  { keys: ['broccoli', 'brokkoli'], grams: 400, alwaysShowWeight: true },
  { keys: ['blumenkohl'], grams: 600, alwaysShowWeight: true },
  { keys: ['fenchel'], grams: 250, alwaysShowWeight: true },
  { keys: ['kohlrabi'], grams: 220, alwaysShowWeight: true },
  { keys: ['stangensellerie'], grams: 50, alwaysShowWeight: true },
  { keys: ['knollensellerie', 'sellerie'], grams: 450, alwaysShowWeight: true },
  { keys: ['kuerbis', 'hokkaido', 'butternut'], grams: 1100, alwaysShowWeight: true },
  { keys: ['randen', 'rote bete'], grams: 160, alwaysShowWeight: true },
  { keys: ['spargel'], grams: 35, alwaysShowWeight: true },
  { keys: ['champignon', 'pilz'], grams: 25, alwaysShowWeight: true },
  { keys: ['avocado'], grams: 180, alwaysShowWeight: false },
  { keys: ['zitrone'], grams: 100, alwaysShowWeight: false },
  { keys: ['limette'], grams: 65, alwaysShowWeight: false },
  { keys: ['orange'], grams: 180, alwaysShowWeight: true },
  { keys: ['apfel'], grams: 150, alwaysShowWeight: true },
  { keys: ['birne'], grams: 160, alwaysShowWeight: true },
  { keys: ['banane'], grams: 120, alwaysShowWeight: false },
  { keys: ['mango'], grams: 300, alwaysShowWeight: false },
  { keys: ['chili', 'peperoncini'], grams: 15, alwaysShowWeight: false },
  { keys: ['ingwer'], grams: 40, alwaysShowWeight: true },
  // Fleisch, Fisch & Milchprodukte
  { keys: ['pouletbrust', 'pouletbruestchen'], grams: 150, alwaysShowWeight: true },
  { keys: ['pouletschenkel'], grams: 220, alwaysShowWeight: true },
  { keys: ['lachsfilet', 'dorschfilet', 'fischfilet', 'forelle'], grams: 160, alwaysShowWeight: true },
  { keys: ['crevette', 'garnele'], grams: 18, alwaysShowWeight: true },
  { keys: ['bratwurst', 'cervelat', 'wurst'], grams: 120, alwaysShowWeight: false },
  { keys: ['mozzarella'], grams: 150, alwaysShowWeight: false },
  { keys: ['burrata'], grams: 125, alwaysShowWeight: false },
  { keys: ['feta'], grams: 180, alwaysShowWeight: false },
  { keys: ['halloumi'], grams: 200, alwaysShowWeight: false },
  { keys: ['tofu'], grams: 200, alwaysShowWeight: false },
  { keys: ['eier', 'ei'], grams: 58, alwaysShowWeight: false }
];

const BUND_WEIGHT_RULES = [
  { keys: ['spargel'], grams: 500 },
  { keys: ['ruebli', 'rueebli', 'karotte'], grams: 500 },
  { keys: ['spinat', 'mangold', 'krautstiel'], grams: 300 },
  { keys: ['fruehlingszwiebel', 'bundzwiebel'], grams: 150 },
  { keys: ['radies'], grams: 200 }
];

function formatNumberDeCh(value, decimals = 1) {
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  if (Number.isInteger(rounded)) return String(rounded);
  return String(rounded).replace('.', ',');
}

export function formatWeightEquivalent(grams) {
  if (!grams || grams <= 0) return '';
  if (grams >= 1000) {
    const kg = Math.round((grams / 1000) * 10) / 10;
    return `ca. ${formatNumberDeCh(kg, 1)} kg`;
  }
  const roundedG = grams < 50
    ? Math.max(5, Math.round(grams / 5) * 5)
    : Math.round(grams / 10) * 10;
  return `ca. ${roundedG} g`;
}

export function estimatePieceWeightRule(name, unit = 'Stk.') {
  const norm = normalizeText(name);
  const u = String(unit || '').trim().toLowerCase();

  if (u === 'bund') {
    for (const r of BUND_WEIGHT_RULES) {
      if (r.keys.some((k) => norm.includes(k))) return { grams: r.grams, alwaysShowWeight: false };
    }
    return { grams: 30, alwaysShowWeight: false };
  }

  if (u === 'dose' || u === 'dosen') {
    return { grams: 400, alwaysShowWeight: false };
  }

  for (const r of PIECE_WEIGHT_RULES) {
    const matched = r.keys.some((k) =>
      k.length <= 2 ? new RegExp(`\\b${k}\\b`).test(norm) : norm.includes(k)
    );
    if (matched) return r;
  }

  return null;
}

export function formatIngredientAmount(amount, unit, name = '') {
  if (!amount || amount <= 0) return unit ? unit : '';
  const rawUnit = String(unit || '').trim();
  const u = rawUnit.toLowerCase();

  // Intelligente Einheiten-Normalisierung für grosse Mengen (g -> kg, ml/dl -> l)
  if (u === 'g' && amount >= 1000) {
    const kg = Math.round((amount / 1000) * 20) / 20;
    return `${formatNumberDeCh(kg, 2)} kg`;
  }
  if (u === 'ml' && amount >= 1000) {
    const liters = Math.round((amount / 1000) * 10) / 10;
    return `${formatNumberDeCh(liters, 1)} l`;
  }
  if (u === 'dl' && amount >= 10) {
    const liters = Math.round((amount / 10) * 10) / 10;
    return `${formatNumberDeCh(liters, 1)} l`;
  }

  const rounded = amount >= 10 ? Math.round(amount) : Math.round(amount * 10) / 10;
  const formatted = formatNumberDeCh(rounded, 1);
  const baseLabel = rawUnit ? `${formatted} ${rawUnit}` : formatted;

  // Intelligentes Gramm-/kg-Äquivalent für Stück-, Stangen-, Bund- oder Dosenangaben
  const isPieceUnit = ['stk.', 'stk', 'stück', 'stange', 'stangen', 'bund', 'dose', 'dosen'].includes(u);
  if (!isPieceUnit || !name) return baseLabel;

  const isFractional = !Number.isInteger(rounded);
  const rule = estimatePieceWeightRule(name, rawUnit);

  if (rule && (isFractional || rule.alwaysShowWeight)) {
    const weightHint = formatWeightEquivalent(amount * rule.grams);
    return weightHint ? `${baseLabel} (${weightHint})` : baseLabel;
  }

  // Fallback für gebrochene Stückzahlen ohne spezifische Regel (z. B. 0,8 Stk.)
  if (isFractional) {
    const fallbackGrams = u === 'dose' || u === 'dosen' ? 400 : u === 'bund' ? 30 : 120;
    const weightHint = formatWeightEquivalent(amount * fallbackGrams);
    return weightHint ? `${baseLabel} (${weightHint})` : baseLabel;
  }

  return baseLabel;
}

/**
 * Parst einfache Freitext-Zutatenzeilen für eigene Rezepte (z. B. «400 g Spaghetti»).
 */
export function parseIngredientLines(text) {
  const lines = String(text || '')
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  return lines.map((line) => {
    const match = line.match(/^(\d+(?:[.,]\d+)?)\s*(g|kg|ml|dl|l|EL|TL|Stk\.?|Stück|Zehen?|Bund|Dose|Dosen)?\s+(.+)$/i);
    let amount = 1;
    let unit = 'Stk.';
    let name = line;

    if (match) {
      amount = parseFloat(match[1].replace(',', '.')) || 1;
      unit = (match[2] || 'Stk.').trim();
      name = match[3].trim();
    }

    const norm = normalizeText(name);
    let aisle = 'Sonstiges';
    let chf = 2.2;

    for (const [hintKey, info] of Object.entries(INGREDIENT_PRICE_HINTS)) {
      if (norm.includes(normalizeText(hintKey))) {
        aisle = info.aisle;
        const u = unit.toLowerCase();
        const hintUnit = String(info.unit || '').toLowerCase();
        if (u === 'g') {
          if (hintUnit === '100 g') chf = (amount / 100) * info.price;
          else if (hintUnit === 'dose') chf = (amount / 400) * info.price;
          else if (hintUnit === 'stk.') chf = (amount / 150) * info.price;
          else chf = (amount / 100) * info.price;
        } else if (u === 'kg') {
          chf = amount * 10 * (hintUnit === '100 g' ? info.price : info.price * 0.6);
        } else if (u === 'dl') {
          chf = hintUnit === 'dl' ? amount * info.price : hintUnit === 'dose' ? (amount / 4) * info.price : amount * info.price;
        } else if (u === 'ml') {
          chf = hintUnit === 'dl' ? (amount / 100) * info.price : hintUnit === 'dose' ? (amount / 400) * info.price : (amount / 100) * info.price;
        } else if (u === 'l') {
          chf = hintUnit === 'dl' ? amount * 10 * info.price : amount * 10 * info.price;
        } else if (u === 'el') {
          chf = hintUnit === 'el' ? amount * info.price : Math.max(0.2, (amount * 15 / 100) * info.price);
        } else if (u === 'tl' || u === 'kl') {
          chf = hintUnit === 'el' ? (amount / 3) * info.price : Math.max(0.15, (amount * 5 / 100) * info.price);
        } else {
          chf = Math.max(0.35, amount * info.price);
        }
        break;
      }
    }

    return {
      name,
      amount,
      unit,
      aisle,
      chf: roundChf(Math.min(35, Math.max(0.3, chf))),
      tags: norm.split(' ').filter((t) => t.length >= 3)
    };
  });
}

/**
 * Erkennt automatisch eine der 7 bekannten Schweizer Rezeptquellen aus einer URL.
 */
export function detectSourceFromUrl(url) {
  const lower = String(url || '').toLowerCase();
  if (lower.includes('swissmilk.ch')) return 'swissmilk';
  if (lower.includes('fooby.ch')) return 'fooby';
  if (lower.includes('meintiptopf.ch') || lower.includes('derkleinetiptopf.ch')) return 'meintiptopf';
  if (lower.includes('gaultmillau.ch')) return 'gaultmillau';
  if (lower.includes('guide.michelin.com') || lower.includes('michelin.com')) return 'michelin';
  if (lower.includes('bettybossi.ch')) return 'bettybossi';
  if (lower.includes('schweizerfleisch.ch')) return 'schweizerfleisch';
  return 'custom';
}
