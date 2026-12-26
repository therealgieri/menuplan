/**
 * Zentrale Konfiguration für Menüplan Schweiz.
 * Schweizer Rechtschreibung (ss statt scharfem s).
 */

export const WEEKDAYS = [
  { id: 'mo', short: 'Mo', label: 'Montag' },
  { id: 'di', short: 'Di', label: 'Dienstag' },
  { id: 'mi', short: 'Mi', label: 'Mittwoch' },
  { id: 'do', short: 'Do', label: 'Donnerstag' },
  { id: 'fr', short: 'Fr', label: 'Freitag' },
  { id: 'sa', short: 'Sa', label: 'Samstag' },
  { id: 'so', short: 'So', label: 'Sonntag' }
];

export const CATEGORIES = [
  { id: 'vegetarisch', label: 'Vegetarisch', short: 'Vegi', icon: 'leaf' },
  { id: 'proteinreich', label: 'Proteinreich', short: 'Protein', icon: 'bolt' },
  { id: 'gesund', label: 'Gesund / ausgewogen', short: 'Gesund', icon: 'heart' },
  { id: 'vegan', label: 'Vegan', short: 'Vegan', icon: 'sprout' },
  { id: 'schnell', label: 'Schnell (< 30 Min.)', short: 'Schnell', icon: 'clock' },
  { id: 'lowcarb', label: 'Low-Carb', short: 'Low-Carb', icon: 'flame' },
  { id: 'fischfleisch', label: 'Fisch / Fleisch', short: 'Fisch/Fleisch', icon: 'utensils' },
  { id: 'gourmet', label: 'Gourmet / Spezial', short: 'Gourmet', icon: 'star' },
  { id: 'familienfreundlich', label: 'Familienfreundlich', short: 'Familie', icon: 'users' }
];

export const APPLIANCES = [
  { id: 'kochherd', label: 'Kochherd (Pfannen)', hint: 'Standard-Herdplatte' },
  { id: 'backofen', label: 'Backofen', hint: 'Gratin, Wähe, Ofengemüse' },
  { id: 'steamer', label: 'Steamer / Dampfgarer', hint: 'Schonendes Garen' },
  { id: 'airfryer', label: 'Airfryer / Heissluftfritteuse', hint: 'Knusprig & schnell' },
  { id: 'thermomix', label: 'Thermomix / Küchenmaschine', hint: 'Hacken, Kneten, Mixen' },
  { id: 'stabmixer', label: 'Stabmixer / Blender', hint: 'Suppen & Saucen' },
  { id: 'reiskocher', label: 'Reiskocher', hint: 'Reis & Bowls' },
  { id: 'mikrowelle', label: 'Mikrowelle', hint: 'Schnelles Aufwärmen' },
  { id: 'grill', label: 'Grill / Grillpfanne', hint: 'Röstaromen' }
];

/**
 * Laden-Preisprofile als grober Faktor relativ zu einem CH-Basispreis (1.00 = Migros-Richtwert).
 * Reine Schätzwerte für die Budgetplanung — keine Live-Ladenpreise.
 */
export const STORES = [
  { id: 'discounter', label: 'Lidl / Aldi', factor: 0.78, note: 'Discounter-Richtwert (−22 %)' },
  { id: 'denner', label: 'Denner', factor: 0.90, note: 'Richtwert (−10 %)' },
  { id: 'migros', label: 'Migros', factor: 1.00, note: 'CH-Basis-Richtwert' },
  { id: 'coop', label: 'Coop', factor: 1.06, note: 'Richtwert (+6 %)' }
];

export const SOURCES = [
  {
    id: 'swissmilk',
    label: 'Swissmilk',
    domain: 'swissmilk.ch',
    homeUrl: 'https://www.swissmilk.ch/de/rezepte-kochideen/',
    color: '#2d7a4f'
  },
  {
    id: 'fooby',
    label: 'Fooby',
    domain: 'fooby.ch',
    homeUrl: 'https://fooby.ch/de/rezepte.html',
    color: '#c95c2d'
  },
  {
    id: 'meintiptopf',
    label: 'Mein Tiptopf',
    domain: 'meintiptopf.ch',
    homeUrl: 'https://meintiptopf.ch/rezepte',
    color: '#34649c'
  },
  {
    id: 'gaultmillau',
    label: 'GaultMillau',
    domain: 'gaultmillau.ch',
    homeUrl: 'https://www.gaultmillau.ch/rezepte',
    color: '#8f3a50'
  },
  {
    id: 'michelin',
    label: 'Guide MICHELIN',
    domain: 'guide.michelin.com',
    homeUrl: 'https://guide.michelin.com/ch/de/articles/dining-in',
    color: '#a3242b'
  },
  {
    id: 'custom',
    label: 'Eigenes Rezept',
    domain: 'lokal',
    homeUrl: '',
    color: '#5c6670'
  }
];

export const AISLES = [
  'Gemüse & Obst',
  'Milchprodukte & Eier',
  'Fleisch & Fisch',
  'Trockenwaren & Konserven',
  'Gewürze & Öle',
  'Sonstiges'
];

export const PANTRY_SUGGESTIONS = [
  'Zwiebeln',
  'Knoblauch',
  'Eier',
  'Pasta',
  'Reis',
  'Kartoffeln',
  'Rahm',
  'Butter',
  'Parmesan',
  'Olivenöl',
  'Pelati / Tomaten',
  'Bouillon',
  'Linsen',
  'Tofu',
  'Poulet',
  'Mehl',
  'Milch',
  'Spinat',
  'Rüebli',
  'Kichererbsen'
];

export const DEFAULT_SHORTCUT_NAME = 'Einkaufsliste Erinnerungen';

export const DEFAULT_WEEK_SCHEDULE = {
  mo: { cook: true, eat: true, workLeftover: false, prepForNextDays: false, extraPortions: 0 },
  di: { cook: false, eat: false, workLeftover: true, prepForNextDays: false, extraPortions: 0 },
  mi: { cook: false, eat: false, workLeftover: false, prepForNextDays: false, extraPortions: 0 },
  do: { cook: true, eat: true, workLeftover: false, prepForNextDays: false, extraPortions: 0 },
  fr: { cook: false, eat: false, workLeftover: true, prepForNextDays: false, extraPortions: 0 },
  sa: { cook: false, eat: false, workLeftover: false, prepForNextDays: false, extraPortions: 0 },
  so: { cook: false, eat: false, workLeftover: false, prepForNextDays: false, extraPortions: 0 }
};

export const DEFAULT_SETUP = {
  completed: false,
  appliances: ['kochherd', 'backofen', 'stabmixer'],
  store: 'migros',
  defaultPortions: 2,
  shortcutName: DEFAULT_SHORTCUT_NAME,
  includePricesInExport: true
};

export const DEFAULT_PLAN_INPUT = {
  days: ['mo', 'do'],
  weekSchedule: DEFAULT_WEEK_SCHEDULE,
  portionsPerMeal: 2,
  workPortionsPerDay: 1,
  portionsPerRecipe: 3,
  workLunch: true,
  includeLeftovers: true,
  budgetChf: 75,
  store: 'migros',
  pantryMode: false,
  pantry: ['Zwiebeln', 'Knoblauch', 'Olivenöl', 'Bouillon'],
  targets: {
    vegetarisch: 1,
    proteinreich: 1,
    gesund: 1,
    vegan: 0,
    schnell: 1,
    lowcarb: 0,
    fischfleisch: 1,
    gourmet: 0,
    familienfreundlich: 1
  },
  enabledSources: ['swissmilk', 'fooby', 'meintiptopf', 'gaultmillau', 'michelin', 'custom']
};

export const INGREDIENT_PRICE_HINTS = {
  poulet: { price: 2.8, unit: '100 g', aisle: 'Fleisch & Fisch' },
  lachs: { price: 4.5, unit: '100 g', aisle: 'Fleisch & Fisch' },
  fisch: { price: 3.8, unit: '100 g', aisle: 'Fleisch & Fisch' },
  dorsch: { price: 3.6, unit: '100 g', aisle: 'Fleisch & Fisch' },
  forelle: { price: 3.9, unit: '100 g', aisle: 'Fleisch & Fisch' },
  eglifilet: { price: 5.2, unit: '100 g', aisle: 'Fleisch & Fisch' },
  hackfleisch: { price: 2.4, unit: '100 g', aisle: 'Fleisch & Fisch' },
  rind: { price: 3.8, unit: '100 g', aisle: 'Fleisch & Fisch' },
  kalb: { price: 4.6, unit: '100 g', aisle: 'Fleisch & Fisch' },
  speck: { price: 2.9, unit: '100 g', aisle: 'Fleisch & Fisch' },
  tofu: { price: 1.5, unit: '100 g', aisle: 'Milchprodukte & Eier' },
  eier: { price: 0.65, unit: 'Stk.', aisle: 'Milchprodukte & Eier' },
  ei: { price: 0.65, unit: 'Stk.', aisle: 'Milchprodukte & Eier' },
  rahm: { price: 1.9, unit: 'dl', aisle: 'Milchprodukte & Eier' },
  milch: { price: 0.25, unit: 'dl', aisle: 'Milchprodukte & Eier' },
  butter: { price: 0.45, unit: '10 g', aisle: 'Milchprodukte & Eier' },
  käse: { price: 2.6, unit: '100 g', aisle: 'Milchprodukte & Eier' },
  parmesan: { price: 3.2, unit: '100 g', aisle: 'Milchprodukte & Eier' },
  mozzarella: { price: 1.8, unit: 'Stk.', aisle: 'Milchprodukte & Eier' },
  cottage: { price: 1.6, unit: '100 g', aisle: 'Milchprodukte & Eier' },
  joghurt: { price: 0.9, unit: '100 g', aisle: 'Milchprodukte & Eier' },
  spinat: { price: 1.4, unit: '100 g', aisle: 'Gemüse & Obst' },
  rüebli: { price: 0.45, unit: '100 g', aisle: 'Gemüse & Obst' },
  kartoffeln: { price: 0.45, unit: '100 g', aisle: 'Gemüse & Obst' },
  tomaten: { price: 0.85, unit: '100 g', aisle: 'Gemüse & Obst' },
  broccoli: { price: 0.95, unit: '100 g', aisle: 'Gemüse & Obst' },
  kürbis: { price: 0.65, unit: '100 g', aisle: 'Gemüse & Obst' },
  zwiebel: { price: 0.45, unit: 'Stk.', aisle: 'Gemüse & Obst' },
  knoblauch: { price: 0.25, unit: 'Zehe', aisle: 'Gemüse & Obst' },
  zitrone: { price: 0.8, unit: 'Stk.', aisle: 'Gemüse & Obst' },
  pasta: { price: 0.55, unit: '100 g', aisle: 'Trockenwaren & Konserven' },
  spaghetti: { price: 0.55, unit: '100 g', aisle: 'Trockenwaren & Konserven' },
  reis: { price: 0.5, unit: '100 g', aisle: 'Trockenwaren & Konserven' },
  risotto: { price: 0.65, unit: '100 g', aisle: 'Trockenwaren & Konserven' },
  linsen: { price: 0.65, unit: '100 g', aisle: 'Trockenwaren & Konserven' },
  kichererbsen: { price: 0.85, unit: '100 g', aisle: 'Trockenwaren & Konserven' },
  pelati: { price: 1.8, unit: 'Dose', aisle: 'Trockenwaren & Konserven' },
  kokosmilch: { price: 2.2, unit: 'Dose', aisle: 'Trockenwaren & Konserven' },
  olivenöl: { price: 0.25, unit: 'EL', aisle: 'Gewürze & Öle' },
  bouillon: { price: 0.2, unit: 'EL', aisle: 'Gewürze & Öle' }
};
