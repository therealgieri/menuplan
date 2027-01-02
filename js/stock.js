/**
 * Exakte & intelligente Vorrats-Verwaltung für Menüplan Schweiz.
 * - Einheiten-Umrechnung (g/kg, ml/dl/l, EL/TL, Stk. <-> g für gängige Lebensmittel, Dose)
 * - Exakter Abzug pro gekochtem Gericht (inkl. Rückgängig-Funktion)
 * - Vorausschau für den aktuellen Menüplan («nach Plan übrig»)
 * - Bestands-Warnungen nur wenn Bestand 0 ist oder für den aktuellen Plan nicht reicht
 */

import { AISLES, INGREDIENT_PRICE_HINTS } from './config.js';
import {
  normalizeText,
  isIngredientInPantry,
  getBasicSideById,
  getVegSideById,
  formatIngredientAmount
} from './planner.js';

export const STOCK_UNITS = ['Stk.', 'g', 'kg', 'dl', 'l', 'ml', 'EL', 'TL', 'Bund', 'Dose', 'Pck.'];

// Reine Markenprodukte auf generische Lebensmittel-Gattungsnamen abbilden (keine Markennamen im Vorrat)
const BRAND_TO_GENERIC_FOOD = [
  { re: /\bphiladelphia\b/i, generic: 'Frischkäse' },
  { re: /\bboursin\b/i, generic: 'Frischkäse' },
  { re: /\bkiri\b/i, generic: 'Streichkäse' },
  { re: /\bbabybel\b/i, generic: 'Käse' },
  { re: /\bnutella\b/i, generic: 'Haselnusscreme' },
  { re: /\bovomaltine\b/i, generic: 'Malzpulver' },
  { re: /\bcaotina\b/i, generic: 'Kakaopulver' },
  { re: /\bmaizena\b/i, generic: 'Speisestärke' },
  { re: /\bquorn\b/i, generic: 'Fleischersatz' },
  { re: /\bcenovis\b/i, generic: 'Brotaufstrich' },
  { re: /\baromat\b/i, generic: 'Streuwürze' },
  { re: /\btabasco\b/i, generic: 'Chilisauce' },
  { re: /\brivella\b/i, generic: 'Limonade' },
  { re: /\b(?:fanta|sprite|7\s?up|schweppes)\b/i, generic: 'Limonade' },
  { re: /\b(?:coca-?\s?cola|pepsi)\b/i, generic: 'Cola' },
  { re: /\bred\s*bull\b/i, generic: 'Energydrink' },
  { re: /\b(?:san\s+pellegrino|henniez|valser|evian|vittel|knutwiler|passugger|aproz|adelbodner|rh[aä]z[uü]nser|cristalp)\b/i, generic: 'Mineralwasser' },
  { re: /\b(?:feldschl[oö]sschen|qu[oö]llfrisch|calanda|chopfab|heineken|carlsberg|eichhof|cardinal|falken|sch[uü]tzengarten|rug[eä]nbr[aä]u|turbinenbr[aä]u)\b/i, generic: 'Bier' },
  { re: /\b(?:dar-?vida|bl[eé]vita)\b/i, generic: 'Cracker' },
  { re: /\b(?:pringles|zweifel|lay'?s)\b/i, generic: 'Chips' },
  { re: /\b(?:toblerone|ragusa|torino|milka|lindt|cailler|frey|munz|minor|kinder\s+schokolade|ritter\s+sport)\b/i, generic: 'Schokolade' },
  { re: /\b(?:kambly|wernli|bahlsen|leibniz|oreo)\b/i, generic: 'Guetzli' },
  { re: /\bharibo\b/i, generic: 'Fruchtgummi' },
  { re: /\bricola\b/i, generic: 'Kräuterbonbons' },
  { re: /\b(?:nespresso|nescaf[eé]|lavazza|illy|chicco\s+d'?oro|jacobs|tchibo|dallmayr|melitta)\b/i, generic: 'Kaffee' },
  { re: /\b(?:actimel|activia)\b/i, generic: 'Joghurt' },
  { re: /\b(?:h[aä]agen-?dazs|ben\s*&\s*jerry'?s|lusso)\b/i, generic: 'Glace' },
  { re: /\bmaggi\b/i, generic: 'Würze' }
];

// Bekannte Lebensmittel-Marken, die vor/nach dem eigentlichen Lebensmittel entfernt werden
const FOOD_BRAND_ANYWHERE_RE =
  /\b(?:barilla|de\s+cecco|rummo|garofalo|buitoni|agnesi|divella|thomy|knorr|maggi|oswald|nahrin|h[uü]gli|emmi|z[uü]ger|galbani|hirz|danone|ehrmann|m[uü]ller|zott|weihenstephan|milram|b[aä]renmarke|oatly|alpro|yopro|bell|rapelli|malbuner|suttero|micarna|hero|bonne\s+maman|schwartau|dr\.?\s*oetker|findus|iglo|frosta|uncle\s+ben'?s|ben'?s\s+original|mutti|cirio|kikkoman|heinz|hellmann'?s|maille|develey|k[uü]hne|hengstenberg|reitzel|bertolli|sabo|monini|k[oö]lln|familia|kellogg'?s|nestl[eé]|ferrero|unilever|kraft|mondelez|bischofszell|ramseier|michel|granini|hohes\s+c|innocent|lipton|twinings|yogi\s+tea|pukka|sirocco|chiquita|dole|zespri|pink\s+lady|kerrygold|floralp|pr[eé]sident|president|bresso|exquisa|rama|becel|alsan|m[oö]venpick|ristorante|wagner|old\s+el\s+paso|patak'?s|bamboo\s+garden|real\s+thai|aroy-?d|rapunzel|morga|spr[uü]ngli|l[aä]derach|hiestand|kern\s*&\s*sammet|le\s+parfait|sch[aä]r)\b/gi;

// Labels, Gütesiegel, Herkunfts- und Eigenmarken-Zusätze, zwischen denen im Vorrat NICHT unterschieden wird
const LABEL_COMPOUND_PREFIX_RE =
  /^(?:bio|öko|oeko|organic|demeter|fairtrade|fair-?trade|freiland|weide|knospe|naturaplan|migros|coop|ip-?suisse|terrasuisse|alnatura|suisse)-+/i;

const LABEL_WORD_PREFIX_RE =
  /^(?:(?:migros|coop)\s+)?(?:m-?classic|m-?budget|migros\s+bio|s[eé]lection|l[eé]ger|anna'?s\s+best|v-?love|aus\s+der\s+region|miini\s+region|pro\s+montagna|slow\s+food|qualit[eé]\s*&\s*prix|prix\s+garantie|fine\s+food|betty\s+bossi|naturaplan|naturafarm|karma|d[eé]licorn|free\s+from|aha!?|ip-?suisse|ip\s+suisse|terrasuisse|terra\s+suisse|suisse\s+garantie|max\s+havelaar|rainforest\s+alliance|fair\s*trade|fairtrade|fair-?trade|demeter|knospe|bio\s+knospe|biologisch|organic|bio|öko|oeko|freilandhaltung|bodenhaltung|freiland|kagfreiland|weidehaltung|regional|lokal|utz|msc|asc|fos|bts|raus|alnatura|migros|coop|denner|lidl|aldi|volg|spar|manor|globus|landi|ch|suisse|schweizer|schweiz|aktion|hit)\b[\s\-.:/]*/i;

const LABEL_WORD_ANYWHERE_RE =
  /\b(?:m-?classic|m-?budget|s[eé]lection|l[eé]ger|v-?love|aus\s+der\s+region|miini\s+region|pro\s+montagna|qualit[eé]\s*&\s*prix|prix\s+garantie|fine\s+food|betty\s+bossi|naturaplan|naturafarm|ip-?suisse|ip\s+suisse|terrasuisse|terra\s+suisse|suisse\s+garantie|max\s+havelaar|rainforest\s+alliance|fair\s*trade|fairtrade|fair-?trade|demeter|knospe|biologisch|organic|bio|öko|oeko|freilandhaltung|bodenhaltung|freiland|kagfreiland|weidehaltung|regional|utz|msc|asc|fos|bts|raus|alnatura|migros|coop|denner|lidl|aldi|volg|spar|ch|suisse|schweizer|schweiz|past\.?|uht|aktion|hit|duo|trio|family)\b/gi;

/**
 * Vereinheitlicht Lebensmittelnamen für den Vorrat:
 * Entfernt Marken-, Qualitäts-, Nachhaltigkeits- und Herkunftszusätze
 * und überführt reine Markenprodukte in generische Lebensmittelnamen.
 */
export function canonicalizeFoodName(rawName) {
  let s = String(rawName || '')
    .replace(/\u00df/g, 'ss')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return '';

  // Zusammengesetzte Wörter wie «Freilandeier» -> «Eier», «Bioeier» -> «Eier», «Biomilch» -> «Milch»
  s = s.replace(/\b(?:freiland|boden|bio|öko|oeko)(eier|ei|milch|rahm|butter|joghurt|quark|käse|kaese|äpfel|aepfel|apfel|bananen|banane|tomaten|rüebli|ruebli|karotten|kartoffeln|zwiebeln|knoblauch|poulet|hähnchen|haehnchen|rind|schwein|lachs|tofu|pasta|reis|mehl|brot|honig|kaffee|tee|zucker|olivenöl|olivenoel|rapsöl|rapsoel)\b/gi, '$1');

  // Bindestrich-Präfixe wie «Bio-Eier», «Fairtrade-Bananen», «Demeter-Milch»
  for (let i = 0; i < 4; i++) {
    const next = s.replace(LABEL_COMPOUND_PREFIX_RE, '').trim();
    if (next && next.length >= 2 && /[a-zA-ZäöüÄÖÜ]{2}/.test(next) && next !== s) {
      s = next;
    } else {
      break;
    }
  }

  // Wort-Präfixe schrittweise entfernen
  for (let i = 0; i < 5; i++) {
    const next = s.replace(LABEL_WORD_PREFIX_RE, '').trim();
    if (next && next.length >= 2 && /[a-zA-ZäöüÄÖÜ]{2}/.test(next) && next !== s) {
      s = next;
    } else {
      break;
    }
  }

  // Eingestreute / nachgestellte Label-Wörter entfernen
  const cleanedLabels = s
    .replace(LABEL_WORD_ANYWHERE_RE, ' ')
    .replace(/\(\s*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-–—:/|,;.]+|[\s\-–—:/|,;.]+$/g, '')
    .trim();

  if (cleanedLabels && cleanedLabels.length >= 2 && /[a-zA-ZäöüÄÖÜ]{2}/.test(cleanedLabels)) {
    s = cleanedLabels;
  }

  // Bekannte Lebensmittel-Marken entfernen, wenn das eigentliche Produkt dahinter/davor steht
  // (z. B. «Barilla Spaghetti» -> «Spaghetti», «Thomy Senf» -> «Senf», «Emmi Halbrahm» -> «Halbrahm»)
  const withoutFoodBrands = s
    .replace(FOOD_BRAND_ANYWHERE_RE, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-–—:/|,;.]+|[\s\-–—:/|,;.]+$/g, '')
    .trim();

  if (withoutFoodBrands && withoutFoodBrands.length >= 2 && /[a-zA-ZäöüÄÖÜ]{2}/.test(withoutFoodBrands)) {
    s = withoutFoodBrands;
  }

  // Reine Markenprodukte auf generischen Gattungsnamen abbilden (z. B. «Philadelphia» -> «Frischkäse»)
  for (const mapping of BRAND_TO_GENERIC_FOOD) {
    if (mapping.re.test(s)) {
      const rest = s
        .replace(mapping.re, ' ')
        .replace(/\s{2,}/g, ' ')
        .replace(/^[\s\-–—:/|,;.]+|[\s\-–—:/|,;.]+$/g, '')
        .trim();
      // Falls bereits das generische Wort im Rest vorkommt (z. B. «Philadelphia Frischkäse» -> «Frischkäse»)
      if (rest && normalizeText(rest).includes(normalizeText(mapping.generic))) {
        s = rest;
      } else {
        s = mapping.generic;
      }
      break;
    }
  }

  // Falls noch Bindestrich-Präfix übrig ist
  s = s.replace(LABEL_COMPOUND_PREFIX_RE, (m, offset, full) => {
    const rest = full.slice(offset + m.length).trim();
    return rest.length >= 2 && /[a-zA-ZäöüÄÖÜ]{2}/.test(rest) ? '' : m;
  });

  s = s
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-–—:/|,;.]+|[\s\-–—:/|,;.]+$/g, '')
    .trim();

  if (s && /^[a-zäöüéèà]/.test(s)) {
    s = s.charAt(0).toUpperCase() + s.slice(1);
  }
  return s;
}

const PIECE_GRAMS = [
  { re: /(rueebli|ruebli|karott|moehr)/, g: 90 },
  { re: /(schalott)/, g: 35 },
  { re: /(zwiebel)/, g: 100 },
  { re: /(knoblauch)/, g: 5 },
  { re: /(zucchetti|zucchini)/, g: 250 },
  { re: /(peperoni|paprika)/, g: 170 },
  { re: /(tomat)/, g: 120 },
  { re: /(kartoffel)/, g: 100 },
  { re: /(suesskartoffel)/, g: 280 },
  { re: /(lauch|porree)/, g: 220 },
  { re: /(aubergine)/, g: 300 },
  { re: /(fenchel)/, g: 250 },
  { re: /(broccoli|brokkoli)/, g: 350 },
  { re: /(gurke)/, g: 320 },
  { re: /(avocado)/, g: 180 },
  { re: /(apfel|aepfel|birne)/, g: 150 },
  { re: /(zitrone)/, g: 100 },
  { re: /(limette)/, g: 70 },
  { re: /(orange)/, g: 180 },
  { re: /(mozzarella)/, g: 125 },
  { re: /(burrata)/, g: 150 },
  { re: /(\bei\b|\beier\b)/, g: 60 }
];

const DEFAULT_STOCK_SPECS = [
  { re: /\b(eier|ei)\b/, amount: 6, unit: 'Stk.', aisle: 'Milchprodukte & Eier' },
  { re: /\b(milch|vollmilch|hafermilch|sojamilch)\b/, amount: 10, unit: 'dl', aisle: 'Milchprodukte & Eier' },
  { re: /\b(halbrahm|vollrahm|rahm|sahne)\b/, amount: 2.5, unit: 'dl', aisle: 'Milchprodukte & Eier' },
  { re: /\b(butter|bratbutter)\b/, amount: 250, unit: 'g', aisle: 'Milchprodukte & Eier' },
  { re: /\b(parmesan|gruyere|gruyère|emmentaler|kaese|käse|feta|halloumi|ricotta|cottage)\b/, amount: 200, unit: 'g', aisle: 'Milchprodukte & Eier' },
  { re: /\b(mozzarella|burrata)\b/, amount: 1, unit: 'Stk.', aisle: 'Milchprodukte & Eier' },
  { re: /\b(joghurt|quark)\b/, amount: 500, unit: 'g', aisle: 'Milchprodukte & Eier' },
  { re: /\b(tofu)\b/, amount: 200, unit: 'g', aisle: 'Milchprodukte & Eier' },
  { re: /\b(zwiebel|zwiebeln|schalotte)\b/, amount: 4, unit: 'Stk.', aisle: 'Gemüse & Obst' },
  { re: /\b(knoblauch)\b/, amount: 6, unit: 'Stk.', aisle: 'Gemüse & Obst' },
  { re: /\b(zitrone|limette|avocado|apfel|birne)\b/, amount: 2, unit: 'Stk.', aisle: 'Gemüse & Obst' },
  { re: /\b(zucchetti|peperoni|lauch|gurke|aubergine|fenchel)\b/, amount: 2, unit: 'Stk.', aisle: 'Gemüse & Obst' },
  { re: /\b(kartoffeln|kartoffel)\b/, amount: 1000, unit: 'g', aisle: 'Gemüse & Obst' },
  { re: /\b(ruebli|rüebli|karotten|tomaten|broccoli|spinat|champignons|pilze)\b/, amount: 400, unit: 'g', aisle: 'Gemüse & Obst' },
  { re: /\b(poulet|hackfleisch|rind|kalb|schwein|lamm|lachs|dorsch|forelle|fisch|speck|schinken)\b/, amount: 400, unit: 'g', aisle: 'Fleisch & Fisch' },
  { re: /\b(pasta|spaghetti|penne|reis|polenta|couscous|quinoa|linsen|kichererbsen|bohnen|paniermehl)\b/, amount: 500, unit: 'g', aisle: 'Trockenwaren & Konserven' },
  { re: /\b(mehl|weissmehl|zucker)\b/, amount: 1000, unit: 'g', aisle: 'Trockenwaren & Konserven' },
  { re: /\b(pelati|kokosmilch|tomatenpueree|tomatenpüree)\b/, amount: 2, unit: 'Dose', aisle: 'Trockenwaren & Konserven' },
  { re: /\b(weisswein|rotwein)\b/, amount: 5, unit: 'dl', aisle: 'Trockenwaren & Konserven' },
  { re: /\b(olivenoel|olivenöl|rapsoel|rapsöl|essig|balsamico|apfelessig|sojasauce)\b/, amount: 5, unit: 'dl', aisle: 'Gewürze & Öle' },
  { re: /\b(honig|senf)\b/, amount: 200, unit: 'g', aisle: 'Gewürze & Öle' },
  { re: /\b(bouillon)\b/, amount: 20, unit: 'EL', aisle: 'Gewürze & Öle' },
  { re: /\b(petersilie|schnittlauch|basilikum|koriander|thymian|rosmarin|dill|minze)\b/, amount: 1, unit: 'Bund', aisle: 'Gemüse & Obst' },
  { re: /\b(salz|pfeffer|paprika|curry|muskat|kreuzkuemmel|kreuzkümmel|oregano|chili|kurkuma|zimt|lorbeer)\b/, amount: 50, unit: 'g', aisle: 'Gewürze & Öle' }
];

export function roundQty(n) {
  const v = Number(n) || 0;
  if (Math.abs(v) < 0.005) return 0;
  if (Math.abs(v - Math.round(v)) < 0.01) return Math.round(v);
  return Math.round(v * 100) / 100;
}

export function normalizeStockUnit(unit) {
  const u = String(unit || '').trim().toLowerCase().replace(/\.$/, '');
  if (!u || u === 'stk' || u === 'stück' || u === 'stueck' || u === 'zehe' || u === 'zehen') return 'Stk.';
  if (u === 'g' || u === 'gr' || u === 'gramm') return 'g';
  if (u === 'kg' || u === 'kilo') return 'kg';
  if (u === 'ml') return 'ml';
  if (u === 'cl') return 'ml';
  if (u === 'dl') return 'dl';
  if (u === 'l' || u === 'liter') return 'l';
  if (u === 'el') return 'EL';
  if (u === 'tl' || u === 'kl') return 'TL';
  if (u === 'bund' || u === 'bünde' || u === 'zweig' || u === 'zweige') return 'Bund';
  if (u === 'dose' || u === 'dosen' || u === 'glas') return 'Dose';
  if (u === 'pck' || u === 'packung' || u === 'beutel' || u === 'briefchen') return 'Pck.';
  return 'Stk.';
}

export function getStockStep(unit) {
  const u = normalizeStockUnit(unit);
  if (u === 'g' || u === 'ml') return 50;
  if (u === 'kg' || u === 'l') return 0.5;
  if (u === 'dl') return 1;
  return 1;
}

export function getDefaultStockSpec(name) {
  const norm = normalizeText(name);
  for (const spec of DEFAULT_STOCK_SPECS) {
    if (spec.re.test(norm)) {
      return { amount: spec.amount, unit: spec.unit, aisle: spec.aisle };
    }
  }
  for (const [key, info] of Object.entries(INGREDIENT_PRICE_HINTS)) {
    if (norm.includes(normalizeText(key))) {
      const hu = String(info.unit || '').toLowerCase();
      if (hu === '100 g') return { amount: 300, unit: 'g', aisle: info.aisle };
      if (hu === 'dl') return { amount: 5, unit: 'dl', aisle: info.aisle };
      if (hu === 'dose') return { amount: 1, unit: 'Dose', aisle: info.aisle };
      if (hu === 'el') return { amount: 20, unit: 'EL', aisle: info.aisle };
      return { amount: 2, unit: 'Stk.', aisle: info.aisle };
    }
  }
  return { amount: 1, unit: 'Stk.', aisle: 'Sonstiges' };
}

function getPieceGrams(itemName) {
  const norm = normalizeText(itemName);
  for (const p of PIECE_GRAMS) {
    if (p.re.test(norm)) return p.g;
  }
  return null;
}

function unitFamily(unit) {
  const u = String(unit || '').trim().toLowerCase().replace(/\.$/, '');
  if (u === 'g' || u === 'gr' || u === 'kg' || u === 'kilo') return 'weight';
  if (u === 'ml' || u === 'cl' || u === 'dl' || u === 'l' || u === 'liter') return 'volume';
  if (u === 'el' || u === 'tl' || u === 'kl' || u === 'prise' || u === 'msp') return 'spoon';
  if (u === 'stk' || u === 'stück' || u === 'stueck' || u === 'zehe' || u === 'zehen') return 'piece';
  if (u === 'dose' || u === 'dosen') return 'can';
  if (u === 'bund' || u === 'bünde') return 'bunch';
  if (u === 'zweig' || u === 'zweige') return 'sprig';
  if (u === 'pck' || u === 'packung' || u === 'beutel' || u === 'briefchen') return 'pack';
  if (u === 'scheibe' || u === 'scheiben') return 'slice';
  if (u === 'blätter' || u === 'blaetter' || u === 'blatt') return 'leaf';
  return 'other';
}

function toGrams(amount, unit) {
  const u = String(unit || '').trim().toLowerCase().replace(/\.$/, '');
  if (u === 'g' || u === 'gr') return amount;
  if (u === 'kg' || u === 'kilo') return amount * 1000;
  if (u === 'el') return amount * 15;
  if (u === 'tl' || u === 'kl') return amount * 5;
  if (u === 'prise' || u === 'msp') return amount * 1;
  return null;
}

function fromGrams(grams, targetUnit) {
  const u = String(targetUnit || '').trim().toLowerCase().replace(/\.$/, '');
  if (u === 'g' || u === 'gr') return grams;
  if (u === 'kg' || u === 'kilo') return grams / 1000;
  if (u === 'el') return grams / 15;
  if (u === 'tl' || u === 'kl') return grams / 5;
  return null;
}

function toMl(amount, unit) {
  const u = String(unit || '').trim().toLowerCase().replace(/\.$/, '');
  if (u === 'ml') return amount;
  if (u === 'cl') return amount * 10;
  if (u === 'dl') return amount * 100;
  if (u === 'l' || u === 'liter') return amount * 1000;
  if (u === 'el') return amount * 15;
  if (u === 'tl' || u === 'kl') return amount * 5;
  return null;
}

function fromMl(ml, targetUnit) {
  const u = String(targetUnit || '').trim().toLowerCase().replace(/\.$/, '');
  if (u === 'ml') return ml;
  if (u === 'cl') return ml / 10;
  if (u === 'dl') return ml / 100;
  if (u === 'l' || u === 'liter') return ml / 1000;
  if (u === 'el') return ml / 15;
  if (u === 'tl' || u === 'kl') return ml / 5;
  return null;
}

/**
 * Rechnet eine Rezeptmenge sauber in die Einheit des Vorrats-Artikels um.
 * Gibt null zurück, falls die Einheiten nicht sinnvoll umrechenbar sind.
 */
export function convertStockAmount(amount, fromUnit, toUnit, itemName = '') {
  const val = Number(amount);
  if (!Number.isFinite(val) || val < 0) return null;

  const fFam = unitFamily(fromUnit);
  const tFam = unitFamily(toUnit);

  // Gleiche Familie
  if (fFam === 'weight' && tFam === 'weight') {
    return roundQty(fromGrams(toGrams(val, fromUnit), toUnit));
  }
  if (fFam === 'volume' && tFam === 'volume') {
    return roundQty(fromMl(toMl(val, fromUnit), toUnit));
  }
  if (fFam === 'piece' && tFam === 'piece') return roundQty(val);
  if (fFam === 'can' && tFam === 'can') return roundQty(val);
  if (fFam === 'bunch' && tFam === 'bunch') return roundQty(val);
  if (fFam === 'pack' && tFam === 'pack') return roundQty(val);
  if (fFam === 'spoon' && tFam === 'spoon') {
    return roundQty(fromMl(toMl(val, fromUnit), toUnit));
  }

  // Löffel / Prise <-> Gewicht oder Volumen
  if (fFam === 'spoon' && tFam === 'weight') {
    return roundQty(fromGrams(toGrams(val, fromUnit), toUnit));
  }
  if (fFam === 'spoon' && tFam === 'volume') {
    return roundQty(fromMl(toMl(val, fromUnit), toUnit));
  }
  if (fFam === 'weight' && tFam === 'spoon') {
    return roundQty(fromGrams(toGrams(val, fromUnit), toUnit));
  }
  if (fFam === 'volume' && tFam === 'spoon') {
    return roundQty(fromMl(toMl(val, fromUnit), toUnit));
  }

  // Gewicht <-> Volumen für flüssige/cremige Zutaten (1 g ≈ 1 ml für Milch, Rahm, Joghurt, Bouillon, Öl)
  if ((fFam === 'weight' && tFam === 'volume') || (fFam === 'volume' && tFam === 'weight')) {
    const norm = normalizeText(itemName);
    if (/(milch|rahm|sahne|joghurt|quark|bouillon|oel|essig|wasser|wein|sauce|passata|kokosmilch|honig)/.test(norm)) {
      if (fFam === 'weight') return roundQty(fromMl(toGrams(val, fromUnit), toUnit));
      return roundQty(fromGrams(toMl(val, fromUnit), toUnit));
    }
  }

  // Stück <-> Gewicht über typische Stückgewichte (z. B. 2 Stk. Rüebli ≈ 180 g)
  if (fFam === 'piece' && tFam === 'weight') {
    const pg = getPieceGrams(itemName);
    if (pg) return roundQty(fromGrams(val * pg, toUnit));
  }
  if (fFam === 'weight' && tFam === 'piece') {
    const pg = getPieceGrams(itemName);
    if (pg) return roundQty(toGrams(val, fromUnit) / pg);
  }

  // Dose <-> Gewicht/Volumen (~400 g / 4 dl)
  if (fFam === 'can' && tFam === 'weight') return roundQty(fromGrams(val * 400, toUnit));
  if (fFam === 'weight' && tFam === 'can') return roundQty(toGrams(val, fromUnit) / 400);
  if (fFam === 'can' && tFam === 'volume') return roundQty(fromMl(val * 400, toUnit));
  if (fFam === 'volume' && tFam === 'can') return roundQty(toMl(val, fromUnit) / 400);

  // Zweige -> Bund (~5 Zweige = 1 Bund)
  if (fFam === 'sprig' && tFam === 'bunch') return roundQty(val * 0.2);
  if (fFam === 'bunch' && tFam === 'sprig') return roundQty(val * 5);

  // Scheiben -> Gewicht (~25 g pro Scheibe Speck/Käse/Schinken)
  if (fFam === 'slice' && tFam === 'weight') return roundQty(fromGrams(val * 25, toUnit));
  if (fFam === 'weight' && tFam === 'slice') return roundQty(toGrams(val, fromUnit) / 25);

  // Blätter (z. B. Lorbeerblatt -> Gewürz in g)
  if (fFam === 'leaf' && tFam === 'weight') return roundQty(fromGrams(val * 1, toUnit));

  // Bouillon: dl -> EL (1 EL ≈ 5 dl Bouillon)
  if (fFam === 'volume' && tFam === 'spoon' && /bouillon/.test(normalizeText(itemName))) {
    return roundQty(toMl(val, fromUnit) / 500);
  }

  // Fallback für 'Port.' (z. B. "1 Port. Bratbutter") -> kleine Standardmenge
  if (String(fromUnit || '').toLowerCase().startsWith('port')) {
    if (tFam === 'weight') return roundQty(fromGrams(20, toUnit));
    if (tFam === 'volume') return roundQty(fromMl(20, toUnit));
    if (tFam === 'spoon') return 1;
    return 0.5;
  }

  return null;
}

export function formatStockAmount(amount, unit) {
  const val = roundQty(amount);
  const u = normalizeStockUnit(unit);
  if (u === 'g' && val >= 1000) {
    const kg = roundQty(val / 1000);
    return `${String(kg).replace('.', ',')} kg`;
  }
  if (u === 'ml' && val >= 1000) {
    const l = roundQty(val / 1000);
    return `${String(l).replace('.', ',')} l`;
  }
  if (u === 'dl' && val >= 10) {
    const l = roundQty(val / 10);
    return `${String(l).replace('.', ',')} l`;
  }
  return `${String(val).replace('.', ',')} ${u}`;
}

export function findMatchingStockItem(ingredient, stockItems = []) {
  if (!ingredient || !ingredient.name || !Array.isArray(stockItems) || stockItems.length === 0) {
    return null;
  }
  // Exakter normalisierter / vereinheitlichter Match zuerst, dann strenger Pantry-Match
  const ingCanon = canonicalizeFoodName(ingredient.name);
  const ingNorm = normalizeText(ingCanon || ingredient.name);
  const exact = stockItems.find((s) => {
    if (!s || !s.name) return false;
    const sNorm = normalizeText(canonicalizeFoodName(s.name) || s.name);
    return sNorm === ingNorm;
  });
  if (exact) return exact;
  return (
    stockItems.find(
      (s) => s && s.name && isIngredientInPantry({ ...ingredient, name: ingCanon || ingredient.name }, [canonicalizeFoodName(s.name) || s.name])
    ) || null
  );
}

function collectScaledEntryIngredients(recipe, portions, sideId = null, vegSideId = null) {
  const list = [];
  if (!recipe) return list;
  const scale = (Number(portions) || recipe.basePortions || 2) / (recipe.basePortions || 2);
  for (const ing of recipe.ingredients || []) {
    if (ing.isLeftoverBase) continue;
    list.push({ ...ing, scaledAmount: (Number(ing.amount) || 0) * scale });
  }
  const side = getBasicSideById(sideId);
  if (side) {
    const sScale = (Number(portions) || side.basePortions || 2) / (side.basePortions || 2);
    for (const ing of side.ingredients || []) {
      list.push({ ...ing, scaledAmount: (Number(ing.amount) || 0) * sScale });
    }
  }
  const vegSide = getVegSideById(vegSideId);
  if (vegSide) {
    const vScale = (Number(portions) || vegSide.basePortions || 2) / (vegSide.basePortions || 2);
    for (const ing of vegSide.ingredients || []) {
      list.push({ ...ing, scaledAmount: (Number(ing.amount) || 0) * vScale });
    }
  }
  return list;
}

/**
 * Berechnet den exakten Vorratsverbrauch für ein einzelnes Gericht.
 */
export function computeRecipeStockUsage(recipe, portions, stockItems = [], sideId = null, vegSideId = null) {
  const scaled = collectScaledEntryIngredients(recipe, portions, sideId, vegSideId);
  const usedByStockId = new Map();

  for (const ing of scaled) {
    const match = findMatchingStockItem(ing, stockItems);
    if (!match) continue;
    const conv = convertStockAmount(ing.scaledAmount, ing.unit || 'Stk.', match.unit, ing.name || match.name);
    if (conv === null || conv <= 0) continue;
    usedByStockId.set(match.id, roundQty((usedByStockId.get(match.id) || 0) + conv));
  }

  const impacts = [];
  for (const [stockId, used] of usedByStockId.entries()) {
    const item = stockItems.find((s) => s.id === stockId);
    if (!item) continue;
    const before = roundQty(item.amount);
    const after = roundQty(Math.max(0, before - used));
    const shortage = roundQty(Math.max(0, used - before));
    impacts.push({
      stockId: item.id,
      name: item.name,
      unit: item.unit,
      before,
      used,
      after,
      insufficient: shortage > 0,
      shortage
    });
  }

  return { impacts };
}

/**
 * Zieht die exakt verwendeten Zutaten eines gekochten Gerichts vom Vorrat ab.
 */
export function applyRecipeCookedToStock(stockItems = [], recipe, portions, sideId = null, vegSideId = null) {
  const { impacts } = computeRecipeStockUsage(recipe, portions, stockItems, sideId, vegSideId);
  const impactMap = new Map(impacts.map((imp) => [imp.stockId, imp]));
  const deducted = [];

  const nextStock = stockItems.map((item) => {
    const imp = impactMap.get(item.id);
    if (!imp) return item;
    const before = roundQty(item.amount);
    const actualDelta = roundQty(Math.min(before, imp.used));
    const after = roundQty(Math.max(0, before - actualDelta));
    deducted.push({
      stockId: item.id,
      name: item.name,
      unit: item.unit,
      delta: actualDelta,
      before,
      after
    });
    return { ...item, amount: after };
  });

  return { nextStock, deducted };
}

/**
 * Macht den Vorrats-Abzug eines gekochten Gerichts exakt rückgängig.
 */
export function revertRecipeCookedOnStock(stockItems = [], deducted = []) {
  if (!Array.isArray(deducted) || deducted.length === 0) return stockItems;
  const deltaMap = new Map();
  for (const d of deducted) {
    if (!d || !d.stockId) continue;
    deltaMap.set(d.stockId, roundQty((deltaMap.get(d.stockId) || 0) + (Number(d.delta) || 0)));
  }
  return stockItems.map((item) => {
    const restore = deltaMap.get(item.id);
    if (!restore) return item;
    return { ...item, amount: roundQty((Number(item.amount) || 0) + restore) };
  });
}

/**
 * Berechnet die Vorrats-Vorausschau für den gesamten aktuellen Menüplan (alle noch nicht gekochten Gerichte).
 * Warnungen (alerts) lösen NUR aus, wenn ein Artikel auf 0 ist, nach Plan auf 0 fällt oder für den Plan nicht reicht.
 */
export function computePlanStockForecast(allRecipes = [], plan = null, stockItems = []) {
  const byStockId = {};
  for (const item of stockItems) {
    byStockId[item.id] = {
      stockId: item.id,
      name: item.name,
      unit: item.unit,
      aisle: item.aisle || 'Sonstiges',
      current: roundQty(item.amount),
      plannedUse: 0,
      remainingAfterPlan: roundQty(item.amount),
      shortage: 0,
      status: roundQty(item.amount) <= 0 ? 'empty' : 'ok',
      usedBy: []
    };
  }

  const entryImpacts = {};
  const runningRemaining = new Map(stockItems.map((s) => [s.id, roundQty(s.amount)]));

  if (plan && Array.isArray(plan.entries)) {
    for (const entry of plan.entries) {
      if (entry.cooked) continue;
      const recipe = allRecipes.find((r) => r.id === entry.recipeId);
      if (!recipe) continue;

      const { impacts } = computeRecipeStockUsage(
        recipe,
        entry.portions,
        stockItems,
        entry.sideId || null,
        entry.vegSideId || null
      );

      entryImpacts[entry.entryId] = impacts.map((imp) => {
        const curRem = runningRemaining.get(imp.stockId) ?? imp.before;
        const nextRem = roundQty(Math.max(0, curRem - imp.used));
        const stepShort = roundQty(Math.max(0, imp.used - curRem));
        runningRemaining.set(imp.stockId, nextRem);

        const rec = byStockId[imp.stockId];
        if (rec) {
          rec.plannedUse = roundQty(rec.plannedUse + imp.used);
          if (!rec.usedBy.includes(recipe.title)) rec.usedBy.push(recipe.title);
        }

        return {
          ...imp,
          before: curRem,
          after: nextRem,
          insufficient: stepShort > 0,
          shortage: stepShort
        };
      });
    }
  }

  const alerts = [];
  for (const item of stockItems) {
    const rec = byStockId[item.id];
    rec.remainingAfterPlan = roundQty(Math.max(0, rec.current - rec.plannedUse));
    rec.shortage = roundQty(Math.max(0, rec.plannedUse - rec.current));

    if (rec.current <= 0) {
      rec.status = 'empty';
      alerts.push({
        ...rec,
        severity: 'danger',
        message:
          rec.plannedUse > 0
            ? `${rec.name}: leer (${formatStockAmount(rec.plannedUse, rec.unit)} für Plan benötigt)`
            : `${rec.name}: aufgebraucht (0 ${rec.unit})`
      });
    } else if (rec.shortage > 0) {
      rec.status = 'short';
      alerts.push({
        ...rec,
        severity: 'warn',
        message: `${rec.name}: ${formatStockAmount(rec.current, rec.unit)} da, ${formatStockAmount(rec.plannedUse, rec.unit)} benötigt (${formatStockAmount(rec.shortage, rec.unit)} fehlen)`
      });
    } else if (rec.plannedUse > 0 && rec.remainingAfterPlan <= 0) {
      rec.status = 'will_empty';
      alerts.push({
        ...rec,
        severity: 'warn',
        message: `${rec.name}: nach aktuellem Plan leer (${formatStockAmount(rec.current, rec.unit)} → 0 ${rec.unit})`
      });
    } else {
      rec.status = 'ok';
    }
  }

  alerts.sort((a, b) => {
    const rank = { empty: 0, short: 1, will_empty: 2 };
    return (rank[a.status] ?? 9) - (rank[b.status] ?? 9);
  });

  return { byStockId, alerts, entryImpacts };
}

/**
 * Übernimmt gekaufte Artikel von der Einkaufsliste direkt in den Vorrat (inkl. Einheiten-Umrechnung).
 */
export function addPurchasedItemsToStock(stockItems = [], purchasedItems = []) {
  const next = stockItems.map((s) => ({ ...s }));
  let addedCount = 0;

  for (const item of purchasedItems) {
    if (!item || !item.name) continue;
    const cleanName = canonicalizeFoodName(item.name);
    if (!cleanName) continue;
    const buyAmt = Number(item.amount) || 1;
    const buyUnit = item.unit || 'Stk.';
    const existing = findMatchingStockItem({ name: cleanName }, next);

    if (existing) {
      const conv = convertStockAmount(buyAmt, buyUnit, existing.unit, cleanName);
      if (conv !== null && conv > 0) {
        existing.amount = roundQty((Number(existing.amount) || 0) + conv);
        addedCount += 1;
        continue;
      }
    }

    const normUnit = normalizeStockUnit(buyUnit);
    const amountVal =
      String(buyUnit || '').toLowerCase() === 'cl' ? roundQty(buyAmt * 10) : roundQty(buyAmt);
    const aisle = AISLES.includes(item.aisle) ? item.aisle : getDefaultStockSpec(cleanName).aisle;
    next.push({
      id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      amount: Math.max(0.5, amountVal || 1),
      unit: normUnit,
      aisle
    });
    addedCount += 1;
  }

  return { nextStock: next, addedCount };
}

/**
 * Übernimmt Artikel aus einem erfassten Kassenbeleg in den Vorrat.
 * Es werden ausschliesslich Produkt (name), Menge (amount) und Mengeneinheit (unit) übernommen.
 * Labels wie Bio/Fairtrade werden vereinheitlicht; Einträge ohne explizite Menge oder Einheit werden nicht stillschweigend angenommen.
 */
export function addReceiptItemsToStock(stockItems = [], receiptItems = []) {
  const next = stockItems.map((s) => ({ ...s }));
  let addedCount = 0;

  for (const raw of receiptItems || []) {
    if (!raw) continue;
    const name = canonicalizeFoodName(raw.name);
    if (!name) continue;

    const rawAmtStr = String(raw.amount ?? '').replace(',', '.').trim();
    const rawAmt = Number(rawAmtStr);
    const rawUnit = String(raw.unit || '').trim();
    if (!rawAmtStr || !Number.isFinite(rawAmt) || rawAmt <= 0 || !rawUnit) {
      continue;
    }

    const amount = roundQty(rawAmt);
    const normUnit = normalizeStockUnit(rawUnit);
    const amountInNormUnit =
      rawUnit.toLowerCase().replace(/\.$/, '') === 'cl' ? roundQty(amount * 10) : amount;

    const existing = findMatchingStockItem({ name }, next);
    if (existing) {
      const conv = convertStockAmount(amountInNormUnit, normUnit, existing.unit, name);
      if (conv !== null && conv > 0) {
        existing.amount = roundQty((Number(existing.amount) || 0) + conv);
        addedCount += 1;
        continue;
      }
    }

    const spec = getDefaultStockSpec(name);
    next.push({
      id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      amount: amountInNormUnit,
      unit: normUnit,
      aisle: spec.aisle
    });
    addedCount += 1;
  }

  return { nextStock: next, addedCount };
}

/**
 * Migriert alte String-Vorräte (planInput.pantry) in strukturierte Stock-Objekte
 * und vereinheitlicht doppelte Einträge (z. B. «Bio Eier» + «Eier» -> «Eier»).
 */
export function migratePantryTagsToStock(pantryTags = [], existingStock = []) {
  const out = [];
  for (const s of Array.isArray(existingStock) ? existingStock : []) {
    if (!s || !s.name) continue;
    const cleanName = canonicalizeFoodName(s.name);
    if (!cleanName) continue;
    const amt = roundQty(Math.max(0, Number(s.amount) || 0));
    const unit = normalizeStockUnit(s.unit);
    const existing = out.find((x) => normalizeText(x.name) === normalizeText(cleanName));
    if (existing) {
      const conv = convertStockAmount(amt, unit, existing.unit, cleanName);
      if (conv !== null && conv > 0) {
        existing.amount = roundQty((Number(existing.amount) || 0) + conv);
      }
    } else {
      out.push({
        id: s.id || `stk-${Math.random().toString(36).slice(2, 8)}`,
        name: cleanName,
        amount: amt,
        unit,
        aisle: AISLES.includes(s.aisle) ? s.aisle : getDefaultStockSpec(cleanName).aisle
      });
    }
  }

  for (const rawTag of pantryTags || []) {
    const clean = canonicalizeFoodName(rawTag);
    if (!clean) continue;
    const exists = out.some((s) => normalizeText(s.name) === normalizeText(clean));
    if (!exists) {
      const spec = getDefaultStockSpec(clean);
      out.push({
        id: `stk-${Math.random().toString(36).slice(2, 8)}`,
        name: clean,
        amount: spec.amount,
        unit: spec.unit,
        aisle: spec.aisle
      });
    }
  }
  return out;
}

export function syncPantryTagsFromStock(stockItems = []) {
  return (stockItems || [])
    .filter((s) => s && s.name && Number(s.amount) > 0)
    .map((s) => s.name);
}

/**
 * Gleicht eine fertige Einkaufsliste exakt gegen den Mengen-Vorrat ab:
 * - Reicht der Vorrat vollständig -> inPantry = true
 * - Reicht der Vorrat teilweise (z. B. 3 Eier da, 5 benötigt) -> reduziert die Einkaufsmenge exakt auf die Fehlmenge (2 Stk.)
 * - Ist der Vorrat auf 0 -> inPantry = false mit Hinweis «Vorrat leer»
 */
export function applyExactStockToShoppingList(shoppingItems = [], stockItems = []) {
  if (!Array.isArray(stockItems) || stockItems.length === 0) {
    return shoppingItems;
  }
  const availByStockId = new Map(stockItems.map((s) => [s.id, roundQty(Math.max(0, Number(s.amount) || 0))]));

  return shoppingItems.map((item) => {
    if (item.isCustom) return item;
    const match = findMatchingStockItem({ name: item.name }, stockItems);
    if (!match) return { ...item, inPantry: false };

    const avail = availByStockId.get(match.id) || 0;
    const neededInStockUnit = convertStockAmount(item.amount, item.unit || 'Stk.', match.unit, item.name || match.name);

    if (neededInStockUnit === null || neededInStockUnit <= 0) {
      return {
        ...item,
        inPantry: avail > 0,
        stockNote: avail > 0 ? `Im Vorrat (${formatStockAmount(avail, match.unit)})` : `Vorrat leer (0 ${match.unit})`
      };
    }

    if (avail >= neededInStockUnit) {
      availByStockId.set(match.id, roundQty(avail - neededInStockUnit));
      return {
        ...item,
        inPantry: true,
        stockNote: `Im Vorrat (${formatStockAmount(avail, match.unit)})`
      };
    }

    if (avail > 0) {
      const missingInStockUnit = roundQty(neededInStockUnit - avail);
      const ratio = missingInStockUnit / neededInStockUnit;
      const missingOrigAmt = roundQty((Number(item.amount) || 0) * ratio);
      const nextChf = Math.round(((Number(item.chf) || 0) * ratio) * 20) / 20;
      availByStockId.set(match.id, 0);
      return {
        ...item,
        amount: missingOrigAmt,
        chf: nextChf,
        amountLabel: formatIngredientAmount(missingOrigAmt, item.unit, item.name),
        inPantry: false,
        stockNote: `${formatStockAmount(avail, match.unit)} im Vorrat · Rest zukaufen`
      };
    }

    return {
      ...item,
      inPantry: false,
      stockNote: `Vorrat leer (0 ${match.unit})`
    };
  });
}
