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
  { id: 'fleisch', label: 'Fleisch', short: 'Fleisch', icon: 'utensils' },
  { id: 'fisch', label: 'Fisch', short: 'Fisch', icon: 'utensils' },
  { id: 'vegetarisch', label: 'Vegetarisch', short: 'Vegi', icon: 'leaf' },
  { id: 'gesund', label: 'Gesund', short: 'Gesund', icon: 'heart' },
  { id: 'schnell', label: 'Schnell unter 30 Min.', short: 'Schnell', icon: 'clock' },
  { id: 'proteinreich', label: 'Proteinreich', short: 'Protein', icon: 'bolt' },
  { id: 'vegan', label: 'Vegan', short: 'Vegan', icon: 'sprout' },
  { id: 'lowcarb', label: 'Low-Carb', short: 'Low-Carb', icon: 'flame' },
  { id: 'gourmet', label: 'Gourmet', short: 'Gourmet', icon: 'star' }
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
 * Preis-Referenzquelle für die CH-Richtpreise (Basis = Migros = Faktor 1.00).
 */
export const PRICE_SOURCE = {
  label: 'migros.ch',
  url: 'https://www.migros.ch/de/category/home?context=instore',
  updated: '2026-12'
};

/**
 * Laden-Preisprofile als grober Faktor relativ zum Migros-CH-Basispreis (1.00 = migros.ch Richtwert).
 * Kalibrierte Richtwerte für die Budgetplanung — keine Live-API-Preise.
 */
export const STORES = [
  { id: 'discounter', label: 'Lidl / Aldi', factor: 0.78, note: 'Discounter-Richtwert (−22 %)' },
  { id: 'denner', label: 'Denner', factor: 0.90, note: 'Richtwert (−10 %)' },
  { id: 'migros', label: 'Migros', factor: 1.00, note: 'Basis: migros.ch' },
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
    id: 'bettybossi',
    label: 'Betty Bossi',
    domain: 'bettybossi.ch',
    homeUrl: 'https://www.bettybossi.ch/de/rezepte/',
    color: '#b91c1c'
  },
  {
    id: 'schweizerfleisch',
    label: 'Schweizer Fleisch',
    domain: 'schweizerfleisch.ch',
    homeUrl: 'https://schweizerfleisch.ch/rezepte',
    color: '#9e2a2b'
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

export const PANTRY_SUGGESTION_GROUPS = [
  {
    label: 'Frisches & Kühlschrank',
    short: 'Kühlschrank',
    items: [
      'Zwiebeln',
      'Knoblauch',
      'Rüebli',
      'Tomaten',
      'Lauch',
      'Zucchetti',
      'Peperoni',
      'Spinat',
      'Broccoli',
      'Champignons',
      'Zitrone',
      'Eier',
      'Milch',
      'Butter',
      'Rahm',
      'Parmesan',
      'Gruyère',
      'Mozzarella',
      'Joghurt',
      'Tofu',
      'Poulet'
    ]
  },
  {
    label: 'Grundzutaten & Vorrat',
    short: 'Vorrat',
    items: [
      'Pasta',
      'Reis',
      'Kartoffeln',
      'Mehl',
      'Pelati',
      'Tomatenpüree',
      'Kokosmilch',
      'Linsen',
      'Kichererbsen',
      'Polenta',
      'Couscous',
      'Quinoa',
      'Paniermehl',
      'Zucker',
      'Honig',
      'Senf',
      'Sojasauce',
      'Weisswein'
    ]
  },
  {
    label: 'Gewürze, Kräuter & Öle',
    short: 'Gewürze & Öle',
    items: [
      'Salz',
      'Pfeffer',
      'Olivenöl',
      'Rapsöl',
      'Aceto balsamico',
      'Apfelessig',
      'Bouillon',
      'Paprika',
      'Curry',
      'Muskat',
      'Kreuzkümmel',
      'Oregano',
      'Thymian',
      'Rosmarin',
      'Basilikum',
      'Petersilie',
      'Schnittlauch',
      'Chili',
      'Kurkuma',
      'Zimt',
      'Lorbeerblätter'
    ]
  }
];

export const PANTRY_SUGGESTIONS = PANTRY_SUGGESTION_GROUPS.flatMap((g) => g.items);

export const DEFAULT_SHORTCUT_NAME = 'Einkaufsliste Erinnerungen';

/**
 * Beilagen (hauptsächlich von Mein Tiptopf, mit Migros-CH-Richtpreisen für 2 Portionen)
 * zur automatischen Ergänzung von Gerichten ohne eigene Stärkebeilage (z. B. Fisch an Sauce, Braten).
 */
export const BASIC_SIDES = [
  {
    id: 'side-reis',
    label: 'Basmatireis',
    short: 'Reis',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/289',
    prepMinutes: 15,
    basePortions: 2,
    categories: ['vegetarisch', 'vegan'],
    ingredients: [
      { name: 'Basmatireis', amount: 150, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 0.55, tags: ['reis'] }
    ]
  },
  {
    id: 'side-pasta',
    label: 'Pasta',
    short: 'Pasta',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/307',
    prepMinutes: 12,
    basePortions: 2,
    categories: ['vegetarisch', 'vegan'],
    ingredients: [
      { name: 'Pasta', amount: 180, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 0.7, tags: ['pasta'] }
    ]
  },
  {
    id: 'side-polenta',
    label: 'Cremige Polenta',
    short: 'Polenta',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/521',
    prepMinutes: 15,
    basePortions: 2,
    categories: ['vegetarisch'],
    ingredients: [
      { name: 'Polenta (Maisgriess)', amount: 140, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 0.6, tags: ['polenta'] },
      { name: 'Gemüsebouillon', amount: 1, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.15, tags: ['bouillon'] },
      { name: 'Butter', amount: 15, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 0.25, tags: ['butter'] }
    ]
  },
  {
    id: 'side-kartoffeln',
    label: 'Salzkartoffeln',
    short: 'Kartoffeln',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/265',
    prepMinutes: 20,
    basePortions: 2,
    categories: ['vegetarisch', 'vegan'],
    ingredients: [
      { name: 'Kartoffeln festkochend', amount: 350, unit: 'g', aisle: 'Gemüse & Obst', chf: 0.9, tags: ['kartoffeln'] }
    ]
  },
  {
    id: 'side-bratkartoffeln',
    label: 'Bratkartoffeln',
    short: 'Bratkartoffeln',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/272',
    prepMinutes: 25,
    basePortions: 2,
    categories: ['vegetarisch', 'vegan'],
    ingredients: [
      { name: 'Kartoffeln festkochend', amount: 400, unit: 'g', aisle: 'Gemüse & Obst', chf: 1.0, tags: ['kartoffeln'] },
      { name: 'Rapsöl', amount: 2, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.2, tags: ['rapsöl'] }
    ]
  },
  {
    id: 'side-roesti',
    label: 'Rösti',
    short: 'Rösti',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/270',
    prepMinutes: 20,
    basePortions: 2,
    categories: ['vegetarisch'],
    ingredients: [
      { name: 'Kartoffeln festkochend', amount: 450, unit: 'g', aisle: 'Gemüse & Obst', chf: 1.15, tags: ['kartoffeln', 'rösti'] },
      { name: 'Butter', amount: 20, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 0.35, tags: ['butter'] }
    ]
  },
  {
    id: 'side-kartoffelstock',
    label: 'Kartoffelstock',
    short: 'Kartoffelstock',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/267',
    prepMinutes: 25,
    basePortions: 2,
    categories: ['vegetarisch'],
    ingredients: [
      { name: 'Kartoffeln mehligkochend', amount: 500, unit: 'g', aisle: 'Gemüse & Obst', chf: 1.25, tags: ['kartoffeln'] },
      { name: 'Milch', amount: 1, unit: 'dl', aisle: 'Milchprodukte & Eier', chf: 0.2, tags: ['milch'] },
      { name: 'Butter', amount: 15, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 0.25, tags: ['butter'] }
    ]
  },
  {
    id: 'side-pommes',
    label: 'Pommes',
    short: 'Pommes',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/274',
    prepMinutes: 25,
    basePortions: 2,
    categories: ['vegetarisch', 'vegan'],
    ingredients: [
      { name: 'Kartoffeln festkochend', amount: 450, unit: 'g', aisle: 'Gemüse & Obst', chf: 1.15, tags: ['pommes', 'kartoffeln'] },
      { name: 'Rapsöl', amount: 2, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.2, tags: ['rapsöl'] }
    ]
  },
  {
    id: 'side-quinoa',
    label: 'Quinoa',
    short: 'Quinoa',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/630',
    prepMinutes: 15,
    basePortions: 2,
    categories: ['vegetarisch', 'vegan', 'proteinreich', 'gesund'],
    ingredients: [
      { name: 'Quinoa', amount: 140, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 1.35, tags: ['quinoa'] }
    ]
  },
  {
    id: 'side-couscous',
    label: 'Couscous',
    short: 'Couscous',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/300',
    prepMinutes: 8,
    basePortions: 2,
    categories: ['vegetarisch', 'vegan'],
    ingredients: [
      { name: 'Couscous', amount: 120, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 0.55, tags: ['couscous'] },
      { name: 'Gemüsebouillon', amount: 1, unit: 'TL', aisle: 'Gewürze & Öle', chf: 0.1, tags: ['bouillon'] }
    ]
  },
  {
    id: 'side-baguette',
    label: 'Knuspriges Baguette / Brot',
    short: 'Brot / Baguette',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/701',
    prepMinutes: 5,
    basePortions: 2,
    categories: ['vegetarisch', 'vegan'],
    ingredients: [
      { name: 'Baguette / Rustico-Brot', amount: 200, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 1.3, tags: ['brot', 'baguette'] }
    ]
  },
  {
    id: 'side-salat',
    label: 'Grüner Blattsalat',
    short: 'Grüner Salat',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/440',
    prepMinutes: 5,
    basePortions: 2,
    categories: ['vegetarisch', 'vegan', 'lowcarb', 'gesund'],
    ingredients: [
      { name: 'Grüner Blattsalat', amount: 150, unit: 'g', aisle: 'Gemüse & Obst', chf: 1.8, tags: ['salat'] },
      { name: 'Olivenöl', amount: 1, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.2, tags: ['olivenöl'] }
    ]
  }
];

/**
 * Optionale Gemüse-Beilagen (mit Mein-Tiptopf-Links & Migros-CH-Richtpreisen für 2 Portionen),
 * manuell pro Gericht wählbar (standardmässig leer).
 */
export const VEG_SIDES = [
  {
    id: 'veg-ofengemuese',
    label: 'Ofengemüse',
    short: 'Ofengemüse',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/571',
    prepMinutes: 30,
    basePortions: 2,
    categories: ['vegetarisch', 'vegan', 'lowcarb', 'gesund'],
    ingredients: [
      { name: 'Rüebli', amount: 200, unit: 'g', aisle: 'Gemüse & Obst', chf: 0.4, tags: ['rüebli'] },
      { name: 'Zucchetti', amount: 200, unit: 'g', aisle: 'Gemüse & Obst', chf: 0.95, tags: ['zucchetti'] },
      { name: 'Peperoni', amount: 150, unit: 'g', aisle: 'Gemüse & Obst', chf: 1.0, tags: ['peperoni'] },
      { name: 'Olivenöl', amount: 2, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.4, tags: ['olivenöl'] }
    ]
  },
  {
    id: 'veg-blattsalat',
    label: 'Grüner Blattsalat',
    short: 'Blattsalat',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/440',
    prepMinutes: 5,
    basePortions: 2,
    categories: ['vegetarisch', 'vegan', 'lowcarb', 'gesund'],
    ingredients: [
      { name: 'Grüner Blattsalat', amount: 150, unit: 'g', aisle: 'Gemüse & Obst', chf: 1.8, tags: ['salat'] },
      { name: 'Olivenöl', amount: 1, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.2, tags: ['olivenöl'] },
      { name: 'Aceto balsamico', amount: 1, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.15, tags: ['essig', 'balsamico'] }
    ]
  },
  {
    id: 'veg-gemischter-salat',
    label: 'Gemischter Saisonsalat',
    short: 'Gemischter Salat',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/451',
    prepMinutes: 10,
    basePortions: 2,
    categories: ['vegetarisch', 'vegan', 'lowcarb', 'gesund'],
    ingredients: [
      { name: 'Grüner Blattsalat', amount: 120, unit: 'g', aisle: 'Gemüse & Obst', chf: 1.45, tags: ['salat'] },
      { name: 'Rüebli', amount: 100, unit: 'g', aisle: 'Gemüse & Obst', chf: 0.2, tags: ['rüebli'] },
      { name: 'Cherrytomaten', amount: 100, unit: 'g', aisle: 'Gemüse & Obst', chf: 0.85, tags: ['tomaten', 'cherrytomaten'] },
      { name: 'Gurke', amount: 100, unit: 'g', aisle: 'Gemüse & Obst', chf: 0.5, tags: ['gurke'] },
      { name: 'Olivenöl', amount: 1, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.2, tags: ['olivenöl'] }
    ]
  },
  {
    id: 'veg-glasiertes-gemuese',
    label: 'Glasiertes Gemüse (Rüebli)',
    short: 'Glasiertes Gemüse',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/446',
    prepMinutes: 15,
    basePortions: 2,
    categories: ['vegetarisch', 'lowcarb', 'gesund'],
    ingredients: [
      { name: 'Rüebli', amount: 350, unit: 'g', aisle: 'Gemüse & Obst', chf: 0.7, tags: ['rüebli'] },
      { name: 'Butter', amount: 15, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 0.25, tags: ['butter'] },
      { name: 'Gemüsebouillon', amount: 1, unit: 'dl', aisle: 'Gewürze & Öle', chf: 0.15, tags: ['bouillon'] }
    ]
  },
  {
    id: 'veg-broccoli',
    label: 'Gedämpfter Broccoli',
    short: 'Broccoli',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/565',
    prepMinutes: 10,
    basePortions: 2,
    categories: ['vegetarisch', 'vegan', 'lowcarb', 'gesund'],
    ingredients: [
      { name: 'Broccoli', amount: 350, unit: 'g', aisle: 'Gemüse & Obst', chf: 2.1, tags: ['broccoli'] },
      { name: 'Olivenöl', amount: 1, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.2, tags: ['olivenöl'] }
    ]
  },
  {
    id: 'veg-bohnen',
    label: 'Grüne Bohnen',
    short: 'Grüne Bohnen',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/454',
    prepMinutes: 15,
    basePortions: 2,
    categories: ['vegetarisch', 'vegan', 'lowcarb', 'gesund'],
    ingredients: [
      { name: 'Grüne Bohnen', amount: 300, unit: 'g', aisle: 'Gemüse & Obst', chf: 1.95, tags: ['bohnen'] },
      { name: 'Butter', amount: 10, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 0.15, tags: ['butter'] }
    ]
  },
  {
    id: 'veg-zucchetti',
    label: 'Gebratene Zucchetti',
    short: 'Zucchetti',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/490',
    prepMinutes: 12,
    basePortions: 2,
    categories: ['vegetarisch', 'vegan', 'lowcarb', 'gesund'],
    ingredients: [
      { name: 'Zucchetti', amount: 350, unit: 'g', aisle: 'Gemüse & Obst', chf: 1.7, tags: ['zucchetti'] },
      { name: 'Knoblauch', amount: 1, unit: 'Zehe', aisle: 'Gemüse & Obst', chf: 0.2, tags: ['knoblauch'] },
      { name: 'Olivenöl', amount: 1, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.2, tags: ['olivenöl'] }
    ]
  },
  {
    id: 'veg-gurkensalat',
    label: 'Gurkensalat',
    short: 'Gurkensalat',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/443',
    prepMinutes: 8,
    basePortions: 2,
    categories: ['vegetarisch', 'vegan', 'lowcarb', 'gesund'],
    ingredients: [
      { name: 'Gurke', amount: 300, unit: 'g', aisle: 'Gemüse & Obst', chf: 1.5, tags: ['gurke', 'salat'] },
      { name: 'Dill / Schnittlauch', amount: 0.5, unit: 'Bund', aisle: 'Gemüse & Obst', chf: 0.9, tags: ['dill', 'schnittlauch'] },
      { name: 'Rapsöl', amount: 1, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.1, tags: ['rapsöl'] }
    ]
  },
  {
    id: 'veg-randensalat',
    label: 'Randensalat',
    short: 'Randensalat',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/450',
    prepMinutes: 10,
    basePortions: 2,
    categories: ['vegetarisch', 'vegan', 'lowcarb', 'gesund'],
    ingredients: [
      { name: 'Randen gekocht', amount: 300, unit: 'g', aisle: 'Gemüse & Obst', chf: 1.5, tags: ['randen'] },
      { name: 'Zwiebel', amount: 0.5, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.15, tags: ['zwiebel'] },
      { name: 'Rapsöl', amount: 1, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.1, tags: ['rapsöl'] }
    ]
  },
  {
    id: 'veg-ratatouille',
    label: 'Ratatouille',
    short: 'Ratatouille',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/461',
    prepMinutes: 25,
    basePortions: 2,
    categories: ['vegetarisch', 'vegan', 'lowcarb', 'gesund'],
    ingredients: [
      { name: 'Zucchetti', amount: 150, unit: 'g', aisle: 'Gemüse & Obst', chf: 0.75, tags: ['zucchetti'] },
      { name: 'Aubergine', amount: 150, unit: 'g', aisle: 'Gemüse & Obst', chf: 0.9, tags: ['aubergine'] },
      { name: 'Peperoni', amount: 120, unit: 'g', aisle: 'Gemüse & Obst', chf: 0.8, tags: ['peperoni'] },
      { name: 'Tomaten', amount: 200, unit: 'g', aisle: 'Gemüse & Obst', chf: 1.1, tags: ['tomaten'] },
      { name: 'Olivenöl', amount: 1, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.2, tags: ['olivenöl'] }
    ]
  }
];

export const DEFAULT_WEEK_SCHEDULE = {
  mo: {
    cookLunch: false,
    cookDinner: true,
    eatLunch: false,
    eatDinner: true,
    workLeftover: false,
    cook: true,
    eat: true,
    prepForNextDays: false,
    extraPortions: 0,
    extraPortionsLunch: 0,
    extraPortionsDinner: 0,
    lunchPortions: null,
    dinnerPortions: null,
    workPortions: null
  },
  di: {
    cookLunch: false,
    cookDinner: false,
    eatLunch: false,
    eatDinner: false,
    workLeftover: true,
    cook: false,
    eat: false,
    prepForNextDays: false,
    extraPortions: 0,
    extraPortionsLunch: 0,
    extraPortionsDinner: 0,
    lunchPortions: null,
    dinnerPortions: null,
    workPortions: null
  },
  mi: {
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
  },
  do: {
    cookLunch: false,
    cookDinner: true,
    eatLunch: false,
    eatDinner: true,
    workLeftover: false,
    cook: true,
    eat: true,
    prepForNextDays: false,
    extraPortions: 0,
    extraPortionsLunch: 0,
    extraPortionsDinner: 0,
    lunchPortions: null,
    dinnerPortions: null,
    workPortions: null
  },
  fr: {
    cookLunch: false,
    cookDinner: false,
    eatLunch: false,
    eatDinner: false,
    workLeftover: true,
    cook: false,
    eat: false,
    prepForNextDays: false,
    extraPortions: 0,
    extraPortionsLunch: 0,
    extraPortionsDinner: 0,
    lunchPortions: null,
    dinnerPortions: null,
    workPortions: null
  },
  sa: {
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
  },
  so: {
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
  }
};

export const DEFAULT_SETUP = {
  completed: false,
  appliances: ['kochherd', 'backofen', 'stabmixer'],
  store: 'migros',
  defaultPortions: 2,
  shortcutName: DEFAULT_SHORTCUT_NAME,
  includePricesInExport: true,
  geminiApiKey: ''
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
  pantry: [],
  targets: {
    fleisch: 1,
    fisch: 0,
    vegetarisch: 1,
    gesund: 1,
    schnell: 1,
    proteinreich: 1,
    vegan: 0,
    lowcarb: 0,
    gourmet: 0
  },
  enabledSources: ['swissmilk', 'fooby', 'meintiptopf', 'gaultmillau', 'michelin', 'bettybossi', 'schweizerfleisch', 'custom']
};

/**
 * Kalibrierte Migros-CH-Richtpreise (Basis: migros.ch, auf 5 Rappen gerundet).
 */
export const INGREDIENT_PRICE_HINTS = {
  poulet: { price: 3.35, unit: '100 g', aisle: 'Fleisch & Fisch' },
  lachs: { price: 3.95, unit: '100 g', aisle: 'Fleisch & Fisch' },
  dorsch: { price: 5.95, unit: '100 g', aisle: 'Fleisch & Fisch' },
  forelle: { price: 3.8, unit: '100 g', aisle: 'Fleisch & Fisch' },
  eglifilet: { price: 5.6, unit: '100 g', aisle: 'Fleisch & Fisch' },
  crevetten: { price: 4.2, unit: '100 g', aisle: 'Fleisch & Fisch' },
  fisch: { price: 4.2, unit: '100 g', aisle: 'Fleisch & Fisch' },
  hackfleisch: { price: 2.2, unit: '100 g', aisle: 'Fleisch & Fisch' },
  kalb: { price: 5.2, unit: '100 g', aisle: 'Fleisch & Fisch' },
  lamm: { price: 4.9, unit: '100 g', aisle: 'Fleisch & Fisch' },
  rind: { price: 4.2, unit: '100 g', aisle: 'Fleisch & Fisch' },
  schwein: { price: 2.45, unit: '100 g', aisle: 'Fleisch & Fisch' },
  speck: { price: 2.75, unit: '100 g', aisle: 'Fleisch & Fisch' },
  schinken: { price: 2.8, unit: '100 g', aisle: 'Fleisch & Fisch' },
  wurst: { price: 2.1, unit: '100 g', aisle: 'Fleisch & Fisch' },
  tofu: { price: 1.35, unit: '100 g', aisle: 'Milchprodukte & Eier' },
  eier: { price: 0.75, unit: 'Stk.', aisle: 'Milchprodukte & Eier' },
  ei: { price: 0.75, unit: 'Stk.', aisle: 'Milchprodukte & Eier' },
  halbrahm: { price: 0.9, unit: 'dl', aisle: 'Milchprodukte & Eier' },
  rahm: { price: 0.95, unit: 'dl', aisle: 'Milchprodukte & Eier' },
  'crème fraîche': { price: 1.15, unit: '100 g', aisle: 'Milchprodukte & Eier' },
  milch: { price: 0.18, unit: 'dl', aisle: 'Milchprodukte & Eier' },
  butter: { price: 1.6, unit: '100 g', aisle: 'Milchprodukte & Eier' },
  gruyère: { price: 2.65, unit: '100 g', aisle: 'Milchprodukte & Eier' },
  parmesan: { price: 3.1, unit: '100 g', aisle: 'Milchprodukte & Eier' },
  mozzarella: { price: 1.65, unit: 'Stk.', aisle: 'Milchprodukte & Eier' },
  feta: { price: 2.2, unit: '100 g', aisle: 'Milchprodukte & Eier' },
  ricotta: { price: 1.15, unit: '100 g', aisle: 'Milchprodukte & Eier' },
  halloumi: { price: 2.1, unit: '100 g', aisle: 'Milchprodukte & Eier' },
  burrata: { price: 3.2, unit: 'Stk.', aisle: 'Milchprodukte & Eier' },
  cottage: { price: 1.1, unit: '100 g', aisle: 'Milchprodukte & Eier' },
  joghurt: { price: 0.55, unit: '100 g', aisle: 'Milchprodukte & Eier' },
  quark: { price: 0.6, unit: '100 g', aisle: 'Milchprodukte & Eier' },
  käse: { price: 2.4, unit: '100 g', aisle: 'Milchprodukte & Eier' },
  spinat: { price: 0.95, unit: '100 g', aisle: 'Gemüse & Obst' },
  rüebli: { price: 0.2, unit: '100 g', aisle: 'Gemüse & Obst' },
  süsskartoffeln: { price: 0.45, unit: '100 g', aisle: 'Gemüse & Obst' },
  kartoffeln: { price: 0.25, unit: '100 g', aisle: 'Gemüse & Obst' },
  cherrytomaten: { price: 0.85, unit: '100 g', aisle: 'Gemüse & Obst' },
  tomaten: { price: 0.55, unit: '100 g', aisle: 'Gemüse & Obst' },
  broccoli: { price: 0.6, unit: '100 g', aisle: 'Gemüse & Obst' },
  zucchetti: { price: 0.48, unit: '100 g', aisle: 'Gemüse & Obst' },
  aubergine: { price: 0.6, unit: '100 g', aisle: 'Gemüse & Obst' },
  peperoni: { price: 0.65, unit: '100 g', aisle: 'Gemüse & Obst' },
  lauch: { price: 0.45, unit: '100 g', aisle: 'Gemüse & Obst' },
  champignons: { price: 1.45, unit: '100 g', aisle: 'Gemüse & Obst' },
  pilze: { price: 1.45, unit: '100 g', aisle: 'Gemüse & Obst' },
  kürbis: { price: 0.45, unit: '100 g', aisle: 'Gemüse & Obst' },
  spargel: { price: 1.35, unit: '100 g', aisle: 'Gemüse & Obst' },
  rucola: { price: 2.2, unit: '100 g', aisle: 'Gemüse & Obst' },
  avocado: { price: 1.95, unit: 'Stk.', aisle: 'Gemüse & Obst' },
  zwiebel: { price: 0.3, unit: 'Stk.', aisle: 'Gemüse & Obst' },
  knoblauch: { price: 0.2, unit: 'Zehe', aisle: 'Gemüse & Obst' },
  zitrone: { price: 0.75, unit: 'Stk.', aisle: 'Gemüse & Obst' },
  limette: { price: 0.75, unit: 'Stk.', aisle: 'Gemüse & Obst' },
  pasta: { price: 0.35, unit: '100 g', aisle: 'Trockenwaren & Konserven' },
  spaghetti: { price: 0.35, unit: '100 g', aisle: 'Trockenwaren & Konserven' },
  nudeln: { price: 0.4, unit: '100 g', aisle: 'Trockenwaren & Konserven' },
  gnocchi: { price: 0.65, unit: '100 g', aisle: 'Trockenwaren & Konserven' },
  risotto: { price: 0.52, unit: '100 g', aisle: 'Trockenwaren & Konserven' },
  reis: { price: 0.35, unit: '100 g', aisle: 'Trockenwaren & Konserven' },
  polenta: { price: 0.4, unit: '100 g', aisle: 'Trockenwaren & Konserven' },
  couscous: { price: 0.45, unit: '100 g', aisle: 'Trockenwaren & Konserven' },
  quinoa: { price: 0.95, unit: '100 g', aisle: 'Trockenwaren & Konserven' },
  linsen: { price: 0.75, unit: '100 g', aisle: 'Trockenwaren & Konserven' },
  kichererbsen: { price: 0.55, unit: '100 g', aisle: 'Trockenwaren & Konserven' },
  bohnen: { price: 0.55, unit: '100 g', aisle: 'Trockenwaren & Konserven' },
  mehl: { price: 0.22, unit: '100 g', aisle: 'Trockenwaren & Konserven' },
  brot: { price: 0.65, unit: '100 g', aisle: 'Trockenwaren & Konserven' },
  pelati: { price: 1.4, unit: 'Dose', aisle: 'Trockenwaren & Konserven' },
  kokosmilch: { price: 2.75, unit: 'Dose', aisle: 'Trockenwaren & Konserven' },
  olivenöl: { price: 0.2, unit: 'EL', aisle: 'Gewürze & Öle' },
  rapsöl: { price: 0.1, unit: 'EL', aisle: 'Gewürze & Öle' },
  bouillon: { price: 0.15, unit: 'EL', aisle: 'Gewürze & Öle' },
  sojasauce: { price: 0.25, unit: 'EL', aisle: 'Gewürze & Öle' }
};
