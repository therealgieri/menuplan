/**
 * Kuratierter Rezept-Katalog (nur Metadaten & Links — KEINE Volltext-Anleitungen).
 * Preise sind grobe CH-Basis-Richtwerte (Migros = 1.00) für die angegebenen basePortions.
 * Bei linkType === 'source' führt der Link direkt auf die offizielle Rezeptübersicht
 * der jeweiligen Quelle (inkl. searchQuery zum schnellen Auffinden des Rezepts).
 */

export const CATALOG = [
  // ===================== FOOBY =====================
  {
    id: 'fooby-kuerbis-spinat-lasagne',
    title: 'Kürbis-Spinat-Lasagne',
    source: 'fooby',
    url: 'https://fooby.ch/de/rezepte/14870/kuerbis-spinat-lasagne',
    linkType: 'direct',
    prepMinutes: 55,
    basePortions: 4,
    categories: ['vegetarisch', 'gesund', 'familienfreundlich'],
    appliances: ['kochherd', 'backofen'],
    ingredients: [
      { name: 'Hokkaido-Kürbis', amount: 600, unit: 'g', aisle: 'Gemüse & Obst', chf: 3.9, tags: ['kürbis'] },
      { name: 'Blattspinat', amount: 300, unit: 'g', aisle: 'Gemüse & Obst', chf: 3.8, tags: ['spinat'] },
      { name: 'Lasagneblätter', amount: 250, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 2.2, tags: ['pasta', 'lasagne'] },
      { name: 'Ricotta', amount: 250, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 3.2, tags: ['ricotta', 'käse'] },
      { name: 'Parmesan', amount: 80, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 2.9, tags: ['parmesan', 'käse'] },
      { name: 'Milch', amount: 4, unit: 'dl', aisle: 'Milchprodukte & Eier', chf: 0.9, tags: ['milch'] },
      { name: 'Zwiebel', amount: 1, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.45, tags: ['zwiebeln', 'zwiebel'] },
      { name: 'Butter', amount: 30, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 0.8, tags: ['butter'] }
    ]
  },
  {
    id: 'fooby-cottage-cheese-pizza',
    title: 'Cottage-Cheese-Pizza',
    source: 'fooby',
    url: 'https://fooby.ch/de/rezepte/28111/cottage-cheese-pizza',
    linkType: 'direct',
    prepMinutes: 28,
    basePortions: 2,
    categories: ['vegetarisch', 'proteinreich', 'schnell', 'lowcarb'],
    appliances: ['backofen', 'stabmixer'],
    ingredients: [
      { name: 'Cottage Cheese', amount: 250, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 3.4, tags: ['cottage', 'käse'] },
      { name: 'Eier', amount: 2, unit: 'Stk.', aisle: 'Milchprodukte & Eier', chf: 1.3, tags: ['eier', 'ei'] },
      { name: 'Mozzarella light', amount: 125, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 1.9, tags: ['mozzarella', 'käse'] },
      { name: 'Tomatensauce / Passata', amount: 150, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 1.2, tags: ['tomaten', 'passata', 'pelati'] },
      { name: 'Rucola', amount: 60, unit: 'g', aisle: 'Gemüse & Obst', chf: 2.2, tags: ['rucola', 'salat'] },
      { name: 'Cherrytomaten', amount: 150, unit: 'g', aisle: 'Gemüse & Obst', chf: 2.1, tags: ['tomaten'] }
    ]
  },
  {
    id: 'fooby-gruenes-gemuese-curry',
    title: 'Grünes Gemüse-Curry mit Udon-Nudeln',
    source: 'fooby',
    url: 'https://fooby.ch/de/rezepte/21001/gruenes-gemuese-curry-mit-udon-nudeln',
    linkType: 'direct',
    prepMinutes: 25,
    basePortions: 4,
    categories: ['vegetarisch', 'vegan', 'gesund', 'schnell'],
    appliances: ['kochherd'],
    ingredients: [
      { name: 'Udon-Nudeln', amount: 400, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 4.5, tags: ['nudeln', 'pasta', 'udon'] },
      { name: 'Broccoli', amount: 350, unit: 'g', aisle: 'Gemüse & Obst', chf: 3.2, tags: ['broccoli'] },
      { name: 'Zucchetti', amount: 2, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 2.4, tags: ['zucchetti'] },
      { name: 'Grüne Currypaste', amount: 2, unit: 'EL', aisle: 'Gewürze & Öle', chf: 1.8, tags: ['currypaste', 'curry'] },
      { name: 'Kokosmilch', amount: 400, unit: 'ml', aisle: 'Trockenwaren & Konserven', chf: 2.4, tags: ['kokosmilch'] },
      { name: 'Edamame / Erbsen', amount: 200, unit: 'g', aisle: 'Gemüse & Obst', chf: 3.2, tags: ['edamame', 'erbsen'] },
      { name: 'Limette', amount: 1, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.9, tags: ['limette', 'zitrone'] }
    ]
  },
  {
    id: 'fooby-veganes-pad-thai',
    title: 'Veganes Pad Thai',
    source: 'fooby',
    url: 'https://fooby.ch/de/rezepte/17187/veganes-pad-thai',
    linkType: 'direct',
    prepMinutes: 25,
    basePortions: 2,
    categories: ['vegetarisch', 'vegan', 'proteinreich', 'schnell', 'gesund'],
    appliances: ['kochherd'],
    ingredients: [
      { name: 'Reisnudeln', amount: 180, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 2.4, tags: ['reisnudeln', 'nudeln', 'reis'] },
      { name: 'Tofu nature', amount: 200, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 2.6, tags: ['tofu'] },
      { name: 'Rüebli', amount: 2, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.9, tags: ['rüebli'] },
      { name: 'Frühlingszwiebeln', amount: 1, unit: 'Bund', aisle: 'Gemüse & Obst', chf: 1.9, tags: ['zwiebeln', 'frühlingszwiebeln'] },
      { name: 'Sojasauce', amount: 2, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.6, tags: ['sojasauce'] },
      { name: 'Erdnüsse geröstet', amount: 40, unit: 'g', aisle: 'Sonstiges', chf: 1.2, tags: ['erdnüsse', 'nüsse'] },
      { name: 'Limette', amount: 1, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.9, tags: ['limette'] }
    ]
  },
  {
    id: 'fooby-mediterrane-dorschfilets',
    title: 'Mediterrane Dorschfilets',
    source: 'fooby',
    url: 'https://fooby.ch/de/rezepte/15995/mediterrane-dorschfilets',
    linkType: 'direct',
    prepMinutes: 25,
    basePortions: 4,
    categories: ['fischfleisch', 'proteinreich', 'gesund', 'schnell', 'lowcarb'],
    appliances: ['backofen'],
    ingredients: [
      { name: 'Dorschfilets', amount: 600, unit: 'g', aisle: 'Fleisch & Fisch', chf: 18.5, tags: ['dorsch', 'fisch'] },
      { name: 'Cherrytomaten', amount: 300, unit: 'g', aisle: 'Gemüse & Obst', chf: 3.4, tags: ['tomaten'] },
      { name: 'Oliven schwarz', amount: 80, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 1.9, tags: ['oliven'] },
      { name: 'Knoblauch', amount: 2, unit: 'Zehen', aisle: 'Gemüse & Obst', chf: 0.4, tags: ['knoblauch'] },
      { name: 'Olivenöl', amount: 3, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.75, tags: ['olivenöl', 'öl'] },
      { name: 'Zitrone', amount: 1, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.85, tags: ['zitrone'] }
    ]
  },
  {
    id: 'fooby-suesskartoffel-curry',
    title: 'Süsskartoffel-Curry',
    source: 'fooby',
    url: 'https://fooby.ch/de/rezepte/12501/suesskartoffel-curry',
    linkType: 'direct',
    prepMinutes: 35,
    basePortions: 4,
    categories: ['vegetarisch', 'vegan', 'gesund', 'familienfreundlich'],
    appliances: ['kochherd'],
    ingredients: [
      { name: 'Süsskartoffeln', amount: 700, unit: 'g', aisle: 'Gemüse & Obst', chf: 3.8, tags: ['süsskartoffeln', 'kartoffeln'] },
      { name: 'Kichererbsen (Dose)', amount: 400, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 1.9, tags: ['kichererbsen'] },
      { name: 'Kokosmilch', amount: 400, unit: 'ml', aisle: 'Trockenwaren & Konserven', chf: 2.4, tags: ['kokosmilch'] },
      { name: 'Zwiebel', amount: 1, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.45, tags: ['zwiebeln', 'zwiebel'] },
      { name: 'Knoblauch', amount: 2, unit: 'Zehen', aisle: 'Gemüse & Obst', chf: 0.4, tags: ['knoblauch'] },
      { name: 'Jasminreis', amount: 280, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 1.7, tags: ['reis'] },
      { name: 'Spinat', amount: 150, unit: 'g', aisle: 'Gemüse & Obst', chf: 2.2, tags: ['spinat'] }
    ]
  },
  {
    id: 'fooby-spinat-lasagne-pesto',
    title: 'Spinat-Lasagne mit Pesto',
    source: 'fooby',
    url: 'https://fooby.ch/de/rezepte/28174/spinat-lasagne-mit-pesto',
    linkType: 'direct',
    prepMinutes: 45,
    basePortions: 4,
    categories: ['vegetarisch', 'familienfreundlich'],
    appliances: ['kochherd', 'backofen'],
    ingredients: [
      { name: 'Spinat', amount: 400, unit: 'g', aisle: 'Gemüse & Obst', chf: 4.5, tags: ['spinat'] },
      { name: 'Lasagneblätter', amount: 250, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 2.2, tags: ['pasta', 'lasagne'] },
      { name: 'Pesto Verde', amount: 150, unit: 'g', aisle: 'Gewürze & Öle', chf: 3.4, tags: ['pesto'] },
      { name: 'Mozzarella', amount: 250, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 3.4, tags: ['mozzarella', 'käse'] },
      { name: 'Halbrahm', amount: 2, unit: 'dl', aisle: 'Milchprodukte & Eier', chf: 2.1, tags: ['rahm'] },
      { name: 'Parmesan', amount: 60, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 2.3, tags: ['parmesan', 'käse'] }
    ]
  },
  {
    id: 'fooby-airfryer-poulet-gemuese',
    title: 'Pouletbrüstli mit Spargel-Broccoli aus dem Airfryer',
    source: 'fooby',
    url: 'https://fooby.ch/de/rezepte/',
    linkType: 'source',
    searchQuery: 'Pouletbrüstli Spargel Broccoli Airfryer',
    prepMinutes: 22,
    basePortions: 2,
    categories: ['fischfleisch', 'proteinreich', 'gesund', 'schnell', 'lowcarb'],
    appliances: ['airfryer'],
    ingredients: [
      { name: 'Pouletbrüstli', amount: 320, unit: 'g', aisle: 'Fleisch & Fisch', chf: 8.9, tags: ['poulet'] },
      { name: 'Broccoli', amount: 250, unit: 'g', aisle: 'Gemüse & Obst', chf: 2.4, tags: ['broccoli'] },
      { name: 'Grüne Spargeln', amount: 250, unit: 'g', aisle: 'Gemüse & Obst', chf: 4.5, tags: ['spargel', 'spargeln'] },
      { name: 'Olivenöl', amount: 2, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.5, tags: ['olivenöl', 'öl'] },
      { name: 'Zitrone', amount: 0.5, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.45, tags: ['zitrone'] }
    ]
  },
  {
    id: 'fooby-airfryer-lachs',
    title: 'Knuspriger Lachs aus dem Airfryer mit Reis',
    source: 'fooby',
    url: 'https://fooby.ch/de/rezepte/',
    linkType: 'source',
    searchQuery: 'Lachs Airfryer',
    prepMinutes: 20,
    basePortions: 2,
    categories: ['fischfleisch', 'proteinreich', 'gesund', 'schnell'],
    appliances: ['airfryer', 'reiskocher'],
    ingredients: [
      { name: 'Lachsfilets', amount: 300, unit: 'g', aisle: 'Fleisch & Fisch', chf: 12.8, tags: ['lachs', 'fisch'] },
      { name: 'Basmatireis', amount: 160, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 1.1, tags: ['reis'] },
      { name: 'Sojasauce', amount: 2, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.6, tags: ['sojasauce'] },
      { name: 'Gurke', amount: 1, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 1.4, tags: ['gurke'] },
      { name: 'Sesam', amount: 1, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.4, tags: ['sesam'] }
    ]
  },
  {
    id: 'fooby-shakshuka',
    title: 'Shakshuka mit frischen Tomaten',
    source: 'fooby',
    url: 'https://fooby.ch/de/rezepte/',
    linkType: 'source',
    searchQuery: 'Shakshuka mit frischen Tomaten',
    prepMinutes: 25,
    basePortions: 2,
    categories: ['vegetarisch', 'proteinreich', 'gesund', 'schnell', 'lowcarb'],
    appliances: ['kochherd'],
    ingredients: [
      { name: 'Tomaten / Pelati', amount: 500, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 2.8, tags: ['tomaten', 'pelati'] },
      { name: 'Peperoni rot', amount: 1, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 1.6, tags: ['peperoni'] },
      { name: 'Eier', amount: 4, unit: 'Stk.', aisle: 'Milchprodukte & Eier', chf: 2.6, tags: ['eier', 'ei'] },
      { name: 'Feta', amount: 100, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 2.4, tags: ['feta', 'käse'] },
      { name: 'Zwiebel', amount: 1, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.45, tags: ['zwiebeln', 'zwiebel'] },
      { name: 'Knoblauch', amount: 2, unit: 'Zehen', aisle: 'Gemüse & Obst', chf: 0.4, tags: ['knoblauch'] }
    ]
  },
  {
    id: 'fooby-poke-bowl-lachs',
    title: 'Poké Bowl mit Lachs und Reis',
    source: 'fooby',
    url: 'https://fooby.ch/de/rezepte/',
    linkType: 'source',
    searchQuery: 'Poké Bowl Lachs',
    prepMinutes: 25,
    basePortions: 2,
    categories: ['fischfleisch', 'proteinreich', 'gesund', 'schnell'],
    appliances: ['reiskocher'],
    ingredients: [
      { name: 'Sushi-Reis', amount: 180, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 1.6, tags: ['reis'] },
      { name: 'Lachs (Sushi-Qualität)', amount: 240, unit: 'g', aisle: 'Fleisch & Fisch', chf: 11.9, tags: ['lachs', 'fisch'] },
      { name: 'Avocado', amount: 1, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 2.5, tags: ['avocado'] },
      { name: 'Edamame', amount: 120, unit: 'g', aisle: 'Gemüse & Obst', chf: 2.2, tags: ['edamame'] },
      { name: 'Gurke', amount: 0.5, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.75, tags: ['gurke'] },
      { name: 'Sojasauce', amount: 2, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.6, tags: ['sojasauce'] }
    ]
  },

  // ===================== SWISSMILK =====================
  {
    id: 'swissmilk-fondue-klassisch',
    title: 'Fondue klassisch',
    source: 'swissmilk',
    url: 'https://www.swissmilk.ch/de/rezepte-kochideen/rezepte/LM200701_32/fondue-klassisch/',
    linkType: 'direct',
    prepMinutes: 20,
    basePortions: 4,
    categories: ['vegetarisch', 'schnell', 'familienfreundlich'],
    appliances: ['kochherd'],
    ingredients: [
      { name: 'Fondue-Käsemischung', amount: 800, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 19.5, tags: ['käse', 'fondue'] },
      { name: 'Weisswein (Kochwein)', amount: 3, unit: 'dl', aisle: 'Sonstiges', chf: 3.5, tags: ['weisswein'] },
      { name: 'Ruchbrot / Halbweissbrot', amount: 500, unit: 'g', aisle: 'Sonstiges', chf: 3.6, tags: ['brot'] },
      { name: 'Knoblauch', amount: 1, unit: 'Zehe', aisle: 'Gemüse & Obst', chf: 0.25, tags: ['knoblauch'] },
      { name: 'Maizena', amount: 2, unit: 'TL', aisle: 'Trockenwaren & Konserven', chf: 0.3, tags: ['maizena'] }
    ]
  },
  {
    id: 'swissmilk-linsen-gemuese-curry',
    title: 'Linsen-Gemüse-Curry',
    source: 'swissmilk',
    url: 'https://www.swissmilk.ch/de/rezepte-kochideen/rezepte/',
    linkType: 'source',
    searchQuery: 'Linsen-Gemüse-Curry',
    prepMinutes: 30,
    basePortions: 4,
    categories: ['vegetarisch', 'vegan', 'proteinreich', 'gesund', 'familienfreundlich'],
    appliances: ['kochherd'],
    ingredients: [
      { name: 'Rote Linsen', amount: 250, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 1.9, tags: ['linsen'] },
      { name: 'Rüebli', amount: 300, unit: 'g', aisle: 'Gemüse & Obst', chf: 1.3, tags: ['rüebli'] },
      { name: 'Pelati (Dose)', amount: 400, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 1.6, tags: ['pelati', 'tomaten'] },
      { name: 'Kokosmilch', amount: 250, unit: 'ml', aisle: 'Trockenwaren & Konserven', chf: 1.9, tags: ['kokosmilch'] },
      { name: 'Zwiebel', amount: 1, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.45, tags: ['zwiebeln', 'zwiebel'] },
      { name: 'Gemüsebouillon', amount: 4, unit: 'dl', aisle: 'Gewürze & Öle', chf: 0.4, tags: ['bouillon'] },
      { name: 'Basmatireis', amount: 240, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 1.6, tags: ['reis'] }
    ]
  },
  {
    id: 'swissmilk-broccoli-lachs-quiche',
    title: 'Broccoli-Lachs-Quiche',
    source: 'swissmilk',
    url: 'https://www.swissmilk.ch/de/rezepte-kochideen/rezepte/',
    linkType: 'source',
    searchQuery: 'Broccoli-Lachs-Quiche',
    prepMinutes: 50,
    basePortions: 4,
    categories: ['fischfleisch', 'proteinreich', 'gesund', 'familienfreundlich'],
    appliances: ['backofen', 'kochherd'],
    ingredients: [
      { name: 'Kuchenteig ausgewallt', amount: 1, unit: 'Stk.', aisle: 'Trockenwaren & Konserven', chf: 2.9, tags: ['teig'] },
      { name: 'Broccoli', amount: 400, unit: 'g', aisle: 'Gemüse & Obst', chf: 3.6, tags: ['broccoli'] },
      { name: 'Lachsfilet', amount: 300, unit: 'g', aisle: 'Fleisch & Fisch', chf: 12.8, tags: ['lachs', 'fisch'] },
      { name: 'Eier', amount: 3, unit: 'Stk.', aisle: 'Milchprodukte & Eier', chf: 1.95, tags: ['eier', 'ei'] },
      { name: 'Halbrahm', amount: 2, unit: 'dl', aisle: 'Milchprodukte & Eier', chf: 2.1, tags: ['rahm'] },
      { name: 'Reibkäse', amount: 80, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 2.0, tags: ['käse'] }
    ]
  },
  {
    id: 'swissmilk-ruebli-kaese-quiche',
    title: 'Rüebli-Käse-Quiche',
    source: 'swissmilk',
    url: 'https://www.swissmilk.ch/de/rezepte-kochideen/rezepte/',
    linkType: 'source',
    searchQuery: 'Rüebli-Käse-Quiche',
    prepMinutes: 45,
    basePortions: 4,
    categories: ['vegetarisch', 'familienfreundlich'],
    appliances: ['backofen'],
    ingredients: [
      { name: 'Kuchenteig ausgewallt', amount: 1, unit: 'Stk.', aisle: 'Trockenwaren & Konserven', chf: 2.9, tags: ['teig'] },
      { name: 'Rüebli', amount: 500, unit: 'g', aisle: 'Gemüse & Obst', chf: 1.8, tags: ['rüebli'] },
      { name: 'Gruyère gerieben', amount: 150, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 3.9, tags: ['käse', 'gruyère'] },
      { name: 'Eier', amount: 3, unit: 'Stk.', aisle: 'Milchprodukte & Eier', chf: 1.95, tags: ['eier', 'ei'] },
      { name: 'Milch', amount: 2, unit: 'dl', aisle: 'Milchprodukte & Eier', chf: 0.5, tags: ['milch'] }
    ]
  },
  {
    id: 'swissmilk-bulgur-bowl-randen',
    title: 'Bulgur-Bowl mit Randen und Federkohl',
    source: 'swissmilk',
    url: 'https://www.swissmilk.ch/de/rezepte-kochideen/rezepte/',
    linkType: 'source',
    searchQuery: 'Bulgur-Bowl Randen Federkohl',
    prepMinutes: 30,
    basePortions: 2,
    categories: ['vegetarisch', 'gesund', 'proteinreich', 'schnell'],
    appliances: ['kochherd', 'steamer'],
    ingredients: [
      { name: 'Bulgur', amount: 160, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 1.5, tags: ['bulgur'] },
      { name: 'Randen gekocht', amount: 250, unit: 'g', aisle: 'Gemüse & Obst', chf: 2.2, tags: ['randen'] },
      { name: 'Federkohl', amount: 150, unit: 'g', aisle: 'Gemüse & Obst', chf: 2.6, tags: ['federkohl', 'kohl'] },
      { name: 'Hüttenkäse / Feta', amount: 150, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 2.8, tags: ['käse', 'feta', 'cottage'] },
      { name: 'Kürbiskerne', amount: 30, unit: 'g', aisle: 'Sonstiges', chf: 1.1, tags: ['kerne', 'nüsse'] },
      { name: 'Olivenöl', amount: 2, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.5, tags: ['olivenöl', 'öl'] }
    ]
  },
  {
    id: 'swissmilk-kuerbissuppe',
    title: 'Cremige Kürbissuppe',
    source: 'swissmilk',
    url: 'https://www.swissmilk.ch/de/rezepte-kochideen/rezepte/',
    linkType: 'source',
    searchQuery: 'Kürbissuppe',
    prepMinutes: 30,
    basePortions: 4,
    categories: ['vegetarisch', 'gesund', 'schnell', 'familienfreundlich'],
    appliances: ['kochherd', 'stabmixer'],
    ingredients: [
      { name: 'Kürbis (Butternut/Hokkaido)', amount: 800, unit: 'g', aisle: 'Gemüse & Obst', chf: 4.5, tags: ['kürbis'] },
      { name: 'Kartoffeln', amount: 250, unit: 'g', aisle: 'Gemüse & Obst', chf: 1.1, tags: ['kartoffeln'] },
      { name: 'Zwiebel', amount: 1, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.45, tags: ['zwiebeln', 'zwiebel'] },
      { name: 'Gemüsebouillon', amount: 8, unit: 'dl', aisle: 'Gewürze & Öle', chf: 0.6, tags: ['bouillon'] },
      { name: 'Halbrahm', amount: 1.5, unit: 'dl', aisle: 'Milchprodukte & Eier', chf: 1.7, tags: ['rahm'] },
      { name: 'Butter', amount: 20, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 0.5, tags: ['butter'] }
    ]
  },
  {
    id: 'swissmilk-safranreis-tofu',
    title: 'Safranreis mit Tofu und Joghurt',
    source: 'swissmilk',
    url: 'https://www.swissmilk.ch/de/rezepte-kochideen/rezepte/',
    linkType: 'source',
    searchQuery: 'Safranreis mit Tofu und Joghurt',
    prepMinutes: 28,
    basePortions: 4,
    categories: ['vegetarisch', 'proteinreich', 'gesund', 'schnell'],
    appliances: ['kochherd', 'reiskocher'],
    ingredients: [
      { name: 'Reis (Langkorn/Basmati)', amount: 280, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 1.8, tags: ['reis'] },
      { name: 'Tofu nature', amount: 300, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 3.9, tags: ['tofu'] },
      { name: 'Naturjoghurt', amount: 200, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 1.6, tags: ['joghurt'] },
      { name: 'Safran', amount: 1, unit: 'Briefchen', aisle: 'Gewürze & Öle', chf: 1.5, tags: ['safran'] },
      { name: 'Gemüsebouillon', amount: 5, unit: 'dl', aisle: 'Gewürze & Öle', chf: 0.4, tags: ['bouillon'] },
      { name: 'Zwiebel', amount: 1, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.45, tags: ['zwiebeln', 'zwiebel'] }
    ]
  },
  {
    id: 'swissmilk-one-pot-poulet',
    title: 'One-Pot-Pasta mit Poulet und Rahmsauce',
    source: 'swissmilk',
    url: 'https://www.swissmilk.ch/de/rezepte-kochideen/rezepte/',
    linkType: 'source',
    searchQuery: 'One-Pot Poulet Pasta',
    prepMinutes: 25,
    basePortions: 4,
    categories: ['fischfleisch', 'proteinreich', 'schnell', 'familienfreundlich'],
    appliances: ['kochherd'],
    ingredients: [
      { name: 'Pouletgeschnetzeltes', amount: 450, unit: 'g', aisle: 'Fleisch & Fisch', chf: 11.9, tags: ['poulet'] },
      { name: 'Penne / Teigwaren', amount: 350, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 1.9, tags: ['pasta', 'penne'] },
      { name: 'Halbrahm', amount: 2.5, unit: 'dl', aisle: 'Milchprodukte & Eier', chf: 2.4, tags: ['rahm'] },
      { name: 'Bouillon', amount: 6, unit: 'dl', aisle: 'Gewürze & Öle', chf: 0.45, tags: ['bouillon'] },
      { name: 'Baby-Spinat', amount: 150, unit: 'g', aisle: 'Gemüse & Obst', chf: 2.4, tags: ['spinat'] },
      { name: 'Parmesan', amount: 60, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 2.2, tags: ['parmesan', 'käse'] }
    ]
  },

  // ===================== MEIN TIPTOPF =====================
  {
    id: 'tiptopf-roesti',
    title: 'Rösti aus gekochten Kartoffeln',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/roesti-aus-gekochten-kartoffeln',
    linkType: 'direct',
    prepMinutes: 25,
    basePortions: 4,
    categories: ['vegetarisch', 'schnell', 'familienfreundlich'],
    appliances: ['kochherd'],
    ingredients: [
      { name: 'Kartoffeln festkochend', amount: 1000, unit: 'g', aisle: 'Gemüse & Obst', chf: 3.6, tags: ['kartoffeln'] },
      { name: 'Bratbutter / Butter', amount: 40, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 1.1, tags: ['butter'] },
      { name: 'Spiegeleier (Beilage)', amount: 4, unit: 'Stk.', aisle: 'Milchprodukte & Eier', chf: 2.6, tags: ['eier', 'ei'] }
    ]
  },
  {
    id: 'tiptopf-buendner-gerstensuppe',
    title: 'Bündner Gerstensuppe',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/buendner-gerstensuppe',
    linkType: 'direct',
    prepMinutes: 65,
    basePortions: 4,
    categories: ['fischfleisch', 'gesund', 'familienfreundlich'],
    appliances: ['kochherd'],
    ingredients: [
      { name: 'Rollgerste', amount: 120, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 1.3, tags: ['gerste'] },
      { name: 'Speck / Bündnerfleisch', amount: 120, unit: 'g', aisle: 'Fleisch & Fisch', chf: 4.5, tags: ['speck', 'fleisch'] },
      { name: 'Rüebli', amount: 200, unit: 'g', aisle: 'Gemüse & Obst', chf: 0.9, tags: ['rüebli'] },
      { name: 'Lauch', amount: 1, unit: 'Stange', aisle: 'Gemüse & Obst', chf: 1.4, tags: ['lauch'] },
      { name: 'Sellerie', amount: 150, unit: 'g', aisle: 'Gemüse & Obst', chf: 1.3, tags: ['sellerie'] },
      { name: 'Bouillon', amount: 12, unit: 'dl', aisle: 'Gewürze & Öle', chf: 0.8, tags: ['bouillon'] },
      { name: 'Halbrahm', amount: 1, unit: 'dl', aisle: 'Milchprodukte & Eier', chf: 1.3, tags: ['rahm'] }
    ]
  },
  {
    id: 'tiptopf-kartoffel-gemuese-roesti',
    title: 'Kartoffel-Gemüse-Rösti',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/kartoffel-gemuese-roesti',
    linkType: 'direct',
    prepMinutes: 30,
    basePortions: 4,
    categories: ['vegetarisch', 'vegan', 'gesund', 'schnell', 'familienfreundlich'],
    appliances: ['kochherd'],
    ingredients: [
      { name: 'Kartoffeln', amount: 600, unit: 'g', aisle: 'Gemüse & Obst', chf: 2.2, tags: ['kartoffeln'] },
      { name: 'Rüebli', amount: 250, unit: 'g', aisle: 'Gemüse & Obst', chf: 1.1, tags: ['rüebli'] },
      { name: 'Zucchetti', amount: 1, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 1.4, tags: ['zucchetti'] },
      { name: 'Zwiebel', amount: 1, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.45, tags: ['zwiebeln', 'zwiebel'] },
      { name: 'Rapsöl / Olivenöl', amount: 3, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.65, tags: ['olivenöl', 'öl'] }
    ]
  },
  {
    id: 'tiptopf-glasnudelsalat',
    title: 'Glasnudelsalat',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/glasnudelsalat',
    linkType: 'direct',
    prepMinutes: 20,
    basePortions: 4,
    categories: ['vegetarisch', 'vegan', 'gesund', 'schnell'],
    appliances: ['kochherd'],
    ingredients: [
      { name: 'Glasnudeln', amount: 200, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 2.8, tags: ['glasnudeln', 'nudeln'] },
      { name: 'Rüebli', amount: 2, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.9, tags: ['rüebli'] },
      { name: 'Gurke', amount: 0.5, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.8, tags: ['gurke'] },
      { name: 'Peperoni', amount: 1, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 1.6, tags: ['peperoni'] },
      { name: 'Sojasauce', amount: 3, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.8, tags: ['sojasauce'] },
      { name: 'Limette', amount: 1, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.9, tags: ['limette'] }
    ]
  },
  {
    id: 'tiptopf-hamburger',
    title: 'Hamburger selbst gemacht',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/hamburger',
    linkType: 'direct',
    prepMinutes: 30,
    basePortions: 4,
    categories: ['fischfleisch', 'proteinreich', 'schnell', 'familienfreundlich'],
    appliances: ['kochherd', 'grill'],
    ingredients: [
      { name: 'Rindshackfleisch', amount: 500, unit: 'g', aisle: 'Fleisch & Fisch', chf: 10.9, tags: ['hackfleisch', 'rind'] },
      { name: 'Hamburger-Brötchen', amount: 4, unit: 'Stk.', aisle: 'Sonstiges', chf: 3.2, tags: ['brot', 'brötchen'] },
      { name: 'Tomaten', amount: 2, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 1.4, tags: ['tomaten'] },
      { name: 'Zwiebel', amount: 1, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.45, tags: ['zwiebeln', 'zwiebel'] },
      { name: 'Salat', amount: 100, unit: 'g', aisle: 'Gemüse & Obst', chf: 1.8, tags: ['salat'] },
      { name: 'Käsescheiben', amount: 4, unit: 'Stk.', aisle: 'Milchprodukte & Eier', chf: 2.6, tags: ['käse'] }
    ]
  },
  {
    id: 'tiptopf-pasta-cinque-pi',
    title: 'Pasta Cinque Pi',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/pasta-cinque-pi',
    linkType: 'direct',
    prepMinutes: 20,
    basePortions: 4,
    categories: ['vegetarisch', 'schnell', 'familienfreundlich'],
    appliances: ['kochherd'],
    ingredients: [
      { name: 'Penne / Pasta', amount: 400, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 2.1, tags: ['pasta', 'penne'] },
      { name: 'Halbrahm', amount: 2.5, unit: 'dl', aisle: 'Milchprodukte & Eier', chf: 2.4, tags: ['rahm'] },
      { name: 'Tomatenpüree', amount: 3, unit: 'EL', aisle: 'Trockenwaren & Konserven', chf: 0.8, tags: ['tomaten', 'tomatenpüree'] },
      { name: 'Parmesan', amount: 80, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 2.8, tags: ['parmesan', 'käse'] },
      { name: 'Petersilie', amount: 0.5, unit: 'Bund', aisle: 'Gemüse & Obst', chf: 1.2, tags: ['petersilie'] }
    ]
  },
  {
    id: 'tiptopf-carbonara',
    title: 'Spaghetti Carbonara',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/carbonara',
    linkType: 'direct',
    prepMinutes: 20,
    basePortions: 4,
    categories: ['fischfleisch', 'proteinreich', 'schnell', 'familienfreundlich'],
    appliances: ['kochherd'],
    ingredients: [
      { name: 'Spaghetti', amount: 400, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 2.1, tags: ['pasta', 'spaghetti'] },
      { name: 'Speckwürfeli', amount: 180, unit: 'g', aisle: 'Fleisch & Fisch', chf: 4.8, tags: ['speck'] },
      { name: 'Eier', amount: 4, unit: 'Stk.', aisle: 'Milchprodukte & Eier', chf: 2.6, tags: ['eier', 'ei'] },
      { name: 'Parmesan', amount: 80, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 2.8, tags: ['parmesan', 'käse'] }
    ]
  },
  {
    id: 'tiptopf-nudelsuppe',
    title: 'Einfache Nudelsuppe mit Gemüse',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/nudelsuppe',
    linkType: 'direct',
    prepMinutes: 25,
    basePortions: 4,
    categories: ['vegetarisch', 'vegan', 'gesund', 'schnell', 'familienfreundlich'],
    appliances: ['kochherd'],
    ingredients: [
      { name: 'Suppennudeln / Pasta', amount: 120, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 1.2, tags: ['pasta', 'nudeln'] },
      { name: 'Rüebli', amount: 2, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.9, tags: ['rüebli'] },
      { name: 'Lauch', amount: 0.5, unit: 'Stange', aisle: 'Gemüse & Obst', chf: 0.9, tags: ['lauch'] },
      { name: 'Gemüsebouillon', amount: 12, unit: 'dl', aisle: 'Gewürze & Öle', chf: 0.7, tags: ['bouillon'] }
    ]
  },

  // ===================== GAULTMILLAU =====================
  {
    id: 'gm-kartoffel-curry-grandits',
    title: 'Kartoffel-Curry mit Thymian (Tanja Grandits)',
    source: 'gaultmillau',
    url: 'https://www.gaultmillau.ch/rezepte/rezept-kartoffel-curry-mit-thymian-by-tanja-grandits',
    linkType: 'direct',
    prepMinutes: 40,
    basePortions: 4,
    categories: ['vegetarisch', 'vegan', 'gesund', 'gourmet'],
    appliances: ['kochherd'],
    ingredients: [
      { name: 'Kartoffeln', amount: 700, unit: 'g', aisle: 'Gemüse & Obst', chf: 2.8, tags: ['kartoffeln'] },
      { name: 'Kokosmilch', amount: 400, unit: 'ml', aisle: 'Trockenwaren & Konserven', chf: 2.4, tags: ['kokosmilch'] },
      { name: 'Schalotten / Zwiebeln', amount: 2, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 1.1, tags: ['zwiebeln', 'zwiebel'] },
      { name: 'Thymian frisch', amount: 1, unit: 'Bund', aisle: 'Gemüse & Obst', chf: 2.2, tags: ['thymian'] },
      { name: 'Currypulver', amount: 2, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.8, tags: ['curry'] },
      { name: 'Reis', amount: 250, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 1.5, tags: ['reis'] }
    ]
  },
  {
    id: 'gm-kalbshaxe',
    title: 'Geschmorte Kalbshaxe aus dem Ofen',
    source: 'gaultmillau',
    url: 'https://www.gaultmillau.ch/rezepte/geschmorte-kalbshaxe-aus-dem-ofen',
    linkType: 'direct',
    prepMinutes: 140,
    basePortions: 4,
    categories: ['fischfleisch', 'proteinreich', 'gourmet'],
    appliances: ['kochherd', 'backofen'],
    ingredients: [
      { name: 'Kalbshaxe (Ossobuco)', amount: 1000, unit: 'g', aisle: 'Fleisch & Fisch', chf: 36.0, tags: ['kalb', 'fleisch'] },
      { name: 'Rüebli', amount: 250, unit: 'g', aisle: 'Gemüse & Obst', chf: 1.1, tags: ['rüebli'] },
      { name: 'Zwiebeln', amount: 2, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.9, tags: ['zwiebeln', 'zwiebel'] },
      { name: 'Pelati', amount: 400, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 1.8, tags: ['pelati', 'tomaten'] },
      { name: 'Weisswein', amount: 2.5, unit: 'dl', aisle: 'Sonstiges', chf: 3.0, tags: ['weisswein'] },
      { name: 'Bouillon', amount: 4, unit: 'dl', aisle: 'Gewürze & Öle', chf: 0.4, tags: ['bouillon'] }
    ]
  },
  {
    id: 'gm-hackbraten-stock',
    title: 'Hackbraten mit Stock',
    source: 'gaultmillau',
    url: 'https://www.gaultmillau.ch/rezepte/hackbraten-mit-stock',
    linkType: 'direct',
    prepMinutes: 70,
    basePortions: 4,
    categories: ['fischfleisch', 'proteinreich', 'familienfreundlich'],
    appliances: ['kochherd', 'backofen'],
    ingredients: [
      { name: 'Hackfleisch gemischt', amount: 650, unit: 'g', aisle: 'Fleisch & Fisch', chf: 13.5, tags: ['hackfleisch'] },
      { name: 'Kartoffeln mehlig', amount: 800, unit: 'g', aisle: 'Gemüse & Obst', chf: 3.1, tags: ['kartoffeln'] },
      { name: 'Eier', amount: 1, unit: 'Stk.', aisle: 'Milchprodukte & Eier', chf: 0.65, tags: ['eier', 'ei'] },
      { name: 'Milch', amount: 2.5, unit: 'dl', aisle: 'Milchprodukte & Eier', chf: 0.65, tags: ['milch'] },
      { name: 'Butter', amount: 40, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 1.1, tags: ['butter'] },
      { name: 'Zwiebel', amount: 1, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.45, tags: ['zwiebeln', 'zwiebel'] }
    ]
  },
  {
    id: 'gm-paccheri-vittorio',
    title: 'Paccheri «Vittorio Style» (Familie Cerea)',
    source: 'gaultmillau',
    url: 'https://www.gaultmillau.ch/rezepte/pasta-rezept-von-familie-cerea-paccheri-vittorio-style',
    linkType: 'direct',
    prepMinutes: 35,
    basePortions: 4,
    categories: ['vegetarisch', 'gourmet', 'familienfreundlich'],
    appliances: ['kochherd', 'stabmixer'],
    ingredients: [
      { name: 'Paccheri / Rigatoni', amount: 400, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 3.9, tags: ['pasta'] },
      { name: 'San-Marzano-Tomaten / Pelati', amount: 800, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 4.5, tags: ['tomaten', 'pelati'] },
      { name: 'Parmesan', amount: 100, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 3.5, tags: ['parmesan', 'käse'] },
      { name: 'Butter', amount: 50, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 1.3, tags: ['butter'] },
      { name: 'Basilikum frisch', amount: 1, unit: 'Bund', aisle: 'Gemüse & Obst', chf: 2.2, tags: ['basilikum'] }
    ]
  },
  {
    id: 'gm-carbonara-ortolani',
    title: 'Carbonara (Marco Ortolani)',
    source: 'gaultmillau',
    url: 'https://www.gaultmillau.ch/rezepte/carbonara-by-marco-ortolani',
    linkType: 'direct',
    prepMinutes: 25,
    basePortions: 4,
    categories: ['fischfleisch', 'proteinreich', 'schnell', 'gourmet'],
    appliances: ['kochherd'],
    ingredients: [
      { name: 'Spaghetti', amount: 400, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 2.6, tags: ['pasta', 'spaghetti'] },
      { name: 'Guanciale / Pancetta', amount: 180, unit: 'g', aisle: 'Fleisch & Fisch', chf: 6.5, tags: ['speck', 'guanciale'] },
      { name: 'Eier', amount: 4, unit: 'Stk.', aisle: 'Milchprodukte & Eier', chf: 2.6, tags: ['eier', 'ei'] },
      { name: 'Pecorino / Parmesan', amount: 100, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 3.9, tags: ['parmesan', 'pecorino', 'käse'] }
    ]
  },
  {
    id: 'gm-lachsragout',
    title: 'Lachsragout an Lindenblüten-Weissweinsauce',
    source: 'gaultmillau',
    url: 'https://www.gaultmillau.ch/rezepte',
    linkType: 'source',
    searchQuery: 'Lachsragout Lindenblüten',
    prepMinutes: 35,
    basePortions: 4,
    categories: ['fischfleisch', 'proteinreich', 'gourmet', 'lowcarb'],
    appliances: ['kochherd'],
    ingredients: [
      { name: 'Lachsfilet', amount: 600, unit: 'g', aisle: 'Fleisch & Fisch', chf: 24.0, tags: ['lachs', 'fisch'] },
      { name: 'Weisswein', amount: 2, unit: 'dl', aisle: 'Sonstiges', chf: 2.5, tags: ['weisswein'] },
      { name: 'Halbrahm', amount: 2, unit: 'dl', aisle: 'Milchprodukte & Eier', chf: 2.1, tags: ['rahm'] },
      { name: 'Schalotte', amount: 1, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.6, tags: ['zwiebeln', 'zwiebel'] },
      { name: 'Butter', amount: 30, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 0.8, tags: ['butter'] }
    ]
  },

  // ===================== GUIDE MICHELIN =====================
  {
    id: 'michelin-spaghettoni-ofentomaten',
    title: 'Spaghettoni mit Ofentomaten-Sauce und Parmesan-Bröseln',
    source: 'michelin',
    url: 'https://guide.michelin.com/ch/de/tags/Rezepte',
    linkType: 'source',
    searchQuery: 'Spaghettoni Ofentomaten Parmesan',
    prepMinutes: 40,
    basePortions: 4,
    categories: ['vegetarisch', 'gourmet', 'familienfreundlich'],
    appliances: ['kochherd', 'backofen', 'thermomix'],
    ingredients: [
      { name: 'Spaghettoni / Spaghetti', amount: 400, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 2.9, tags: ['pasta', 'spaghetti'] },
      { name: 'Strauchtomaten', amount: 800, unit: 'g', aisle: 'Gemüse & Obst', chf: 5.5, tags: ['tomaten'] },
      { name: 'Parmesan', amount: 80, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 2.9, tags: ['parmesan', 'käse'] },
      { name: 'Ciabatta / altes Brot', amount: 100, unit: 'g', aisle: 'Sonstiges', chf: 1.5, tags: ['brot'] },
      { name: 'Knoblauch', amount: 3, unit: 'Zehen', aisle: 'Gemüse & Obst', chf: 0.5, tags: ['knoblauch'] },
      { name: 'Olivenöl', amount: 4, unit: 'EL', aisle: 'Gewürze & Öle', chf: 1.0, tags: ['olivenöl', 'öl'] }
    ]
  },
  {
    id: 'michelin-lauwarmer-lachs',
    title: 'Lauwarmer Lachs mit Kokos-Zitronengras-Fond',
    source: 'michelin',
    url: 'https://guide.michelin.com/ch/de/tags/Rezepte',
    linkType: 'source',
    searchQuery: 'Lauwarmer Lachs Kokos Zitronengras',
    prepMinutes: 35,
    basePortions: 4,
    categories: ['fischfleisch', 'proteinreich', 'gesund', 'lowcarb', 'gourmet'],
    appliances: ['backofen', 'kochherd'],
    ingredients: [
      { name: 'Lachsfilet', amount: 600, unit: 'g', aisle: 'Fleisch & Fisch', chf: 24.5, tags: ['lachs', 'fisch'] },
      { name: 'Kokosmilch', amount: 400, unit: 'ml', aisle: 'Trockenwaren & Konserven', chf: 2.4, tags: ['kokosmilch'] },
      { name: 'Zuckerschoten / Kefen', amount: 250, unit: 'g', aisle: 'Gemüse & Obst', chf: 3.9, tags: ['kefen', 'zuckerschoten'] },
      { name: 'Zitronengras', amount: 2, unit: 'Stängel', aisle: 'Gemüse & Obst', chf: 2.4, tags: ['zitronengras'] },
      { name: 'Limette', amount: 1, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.9, tags: ['limette'] }
    ]
  },
  {
    id: 'michelin-dinkelrisotto-baerlauch',
    title: 'Dinkelrisotto mit Bärlauch und confiertem Eigelb',
    source: 'michelin',
    url: 'https://guide.michelin.com/ch/de/tags/Rezepte',
    linkType: 'source',
    searchQuery: 'Dinkelrisotto Bärlauch',
    prepMinutes: 40,
    basePortions: 4,
    categories: ['vegetarisch', 'gesund', 'gourmet'],
    appliances: ['kochherd', 'stabmixer'],
    ingredients: [
      { name: 'Urdinkel / Risottoreis', amount: 300, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 2.9, tags: ['dinkel', 'risotto', 'reis'] },
      { name: 'Bärlauch oder Spinat', amount: 150, unit: 'g', aisle: 'Gemüse & Obst', chf: 3.4, tags: ['bärlauch', 'spinat'] },
      { name: 'Eier', amount: 4, unit: 'Stk.', aisle: 'Milchprodukte & Eier', chf: 2.6, tags: ['eier', 'ei'] },
      { name: 'Parmesan', amount: 70, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 2.5, tags: ['parmesan', 'käse'] },
      { name: 'Gemüsebouillon', amount: 10, unit: 'dl', aisle: 'Gewürze & Öle', chf: 0.7, tags: ['bouillon'] },
      { name: 'Butter', amount: 40, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 1.1, tags: ['butter'] }
    ]
  },
  {
    id: 'michelin-rote-bete-risotto',
    title: 'Rote-Bete-«Urkorn-Risotto»',
    source: 'michelin',
    url: 'https://guide.michelin.com/ch/de/tags/Rezepte',
    linkType: 'source',
    searchQuery: 'Rote-Bete Urkorn-Risotto',
    prepMinutes: 45,
    basePortions: 4,
    categories: ['vegetarisch', 'gesund', 'gourmet'],
    appliances: ['kochherd', 'stabmixer'],
    ingredients: [
      { name: 'Urkorn / Risottoreis', amount: 300, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 3.1, tags: ['risotto', 'reis'] },
      { name: 'Randen / Rote Bete', amount: 400, unit: 'g', aisle: 'Gemüse & Obst', chf: 2.9, tags: ['randen'] },
      { name: 'Zwiebel', amount: 1, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.45, tags: ['zwiebeln', 'zwiebel'] },
      { name: 'Gemüsebouillon', amount: 10, unit: 'dl', aisle: 'Gewürze & Öle', chf: 0.7, tags: ['bouillon'] },
      { name: 'Parmesan', amount: 60, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 2.2, tags: ['parmesan', 'käse'] }
    ]
  },
  {
    id: 'michelin-buchweizen-pilz-risotto',
    title: 'Buchweizen-Pilz-«Risotto»',
    source: 'michelin',
    url: 'https://guide.michelin.com/ch/de/tags/Rezepte',
    linkType: 'source',
    searchQuery: 'Buchweizen-Pilz-Risotto',
    prepMinutes: 35,
    basePortions: 4,
    categories: ['vegetarisch', 'vegan', 'gesund', 'gourmet'],
    appliances: ['kochherd'],
    ingredients: [
      { name: 'Buchweizen', amount: 280, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 2.8, tags: ['buchweizen'] },
      { name: 'Champignons / Mischpilze', amount: 400, unit: 'g', aisle: 'Gemüse & Obst', chf: 5.5, tags: ['pilze', 'champignons'] },
      { name: 'Schalotte', amount: 2, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 1.0, tags: ['zwiebeln', 'zwiebel'] },
      { name: 'Gemüsebouillon', amount: 9, unit: 'dl', aisle: 'Gewürze & Öle', chf: 0.6, tags: ['bouillon'] },
      { name: 'Olivenöl', amount: 3, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.75, tags: ['olivenöl', 'öl'] }
    ]
  },
  {
    id: 'michelin-grill-pak-choi-huhn',
    title: 'Freilandhuhn mit Miso-Jus und Pak Choi',
    source: 'michelin',
    url: 'https://guide.michelin.com/ch/de/tags/Rezepte',
    linkType: 'source',
    searchQuery: 'Freilandhuhn Miso Pak Choi',
    prepMinutes: 50,
    basePortions: 4,
    categories: ['fischfleisch', 'proteinreich', 'lowcarb', 'gourmet'],
    appliances: ['kochherd', 'backofen', 'grill'],
    ingredients: [
      { name: 'Pouletbrüstli / -schenkel', amount: 650, unit: 'g', aisle: 'Fleisch & Fisch', chf: 17.5, tags: ['poulet'] },
      { name: 'Pak Choi', amount: 2, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 4.5, tags: ['pak choi', 'kohl'] },
      { name: 'Sellerie', amount: 350, unit: 'g', aisle: 'Gemüse & Obst', chf: 2.8, tags: ['sellerie'] },
      { name: 'Kokosmilch', amount: 200, unit: 'ml', aisle: 'Trockenwaren & Konserven', chf: 1.6, tags: ['kokosmilch'] },
      { name: 'Misopaste', amount: 2, unit: 'EL', aisle: 'Gewürze & Öle', chf: 1.8, tags: ['miso'] }
    ]
  },

  // ===================== ZUSÄTZLICHE GERÄTE (Thermomix, Mikrowelle, Steamer) =====================
  {
    id: 'tiptopf-kartoffel-lauch-creme',
    title: 'Schnelle Kartoffel-Lauch-Cremesuppe',
    source: 'swissmilk',
    url: 'https://www.swissmilk.ch/de/rezepte-kochideen/rezepte/',
    linkType: 'source',
    searchQuery: 'Kartoffel-Lauch-Suppe',
    prepMinutes: 25,
    basePortions: 4,
    categories: ['vegetarisch', 'gesund', 'schnell', 'familienfreundlich'],
    appliances: ['thermomix', 'stabmixer', 'kochherd'],
    ingredients: [
      { name: 'Kartoffeln', amount: 600, unit: 'g', aisle: 'Gemüse & Obst', chf: 2.2, tags: ['kartoffeln'] },
      { name: 'Lauch', amount: 2, unit: 'Stangen', aisle: 'Gemüse & Obst', chf: 2.6, tags: ['lauch'] },
      { name: 'Gemüsebouillon', amount: 10, unit: 'dl', aisle: 'Gewürze & Öle', chf: 0.7, tags: ['bouillon'] },
      { name: 'Halbrahm', amount: 1.5, unit: 'dl', aisle: 'Milchprodukte & Eier', chf: 1.7, tags: ['rahm'] }
    ]
  },
  {
    id: 'fooby-steamer-lachs-gemuese',
    title: 'Gedämpfter Lachs mit Gemüse (Steamer)',
    source: 'fooby',
    url: 'https://fooby.ch/de/rezepte/',
    linkType: 'source',
    searchQuery: 'Lachs Steamer Gemüse',
    prepMinutes: 20,
    basePortions: 2,
    categories: ['fischfleisch', 'proteinreich', 'gesund', 'schnell', 'lowcarb'],
    appliances: ['steamer'],
    ingredients: [
      { name: 'Lachsfilets', amount: 300, unit: 'g', aisle: 'Fleisch & Fisch', chf: 12.8, tags: ['lachs', 'fisch'] },
      { name: 'Broccoli', amount: 250, unit: 'g', aisle: 'Gemüse & Obst', chf: 2.4, tags: ['broccoli'] },
      { name: 'Rüebli', amount: 200, unit: 'g', aisle: 'Gemüse & Obst', chf: 0.9, tags: ['rüebli'] },
      { name: 'Zitrone', amount: 0.5, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.45, tags: ['zitrone'] },
      { name: 'Olivenöl', amount: 1, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.25, tags: ['olivenöl', 'öl'] }
    ]
  },
  {
    id: 'fooby-mikrowelle-kartoffeln-quark',
    title: 'Express-Ofenkartoffeln mit Kräuterquark',
    source: 'swissmilk',
    url: 'https://www.swissmilk.ch/de/rezepte-kochideen/rezepte/',
    linkType: 'source',
    searchQuery: 'Kräuterquark Kartoffeln',
    prepMinutes: 15,
    basePortions: 2,
    categories: ['vegetarisch', 'proteinreich', 'gesund', 'schnell', 'familienfreundlich'],
    appliances: ['mikrowelle'],
    ingredients: [
      { name: 'Kartoffeln', amount: 600, unit: 'g', aisle: 'Gemüse & Obst', chf: 2.2, tags: ['kartoffeln'] },
      { name: 'Magerquark', amount: 250, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 1.9, tags: ['quark', 'joghurt'] },
      { name: 'Schnittlauch / Kräuter', amount: 0.5, unit: 'Bund', aisle: 'Gemüse & Obst', chf: 1.2, tags: ['kräuter', 'schnittlauch'] },
      { name: 'Zitrone', amount: 0.5, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.45, tags: ['zitrone'] }
    ]
  },

  // ===================== LEFT-OVER REZEPTE (RESTEVERWERTUNG) =====================
  {
    id: 'leftover-arancini',
    title: 'Arancini (knusprige Risotto-Bällchen)',
    source: 'fooby',
    url: 'https://fooby.ch/de/rezepte/',
    linkType: 'source',
    searchQuery: 'Arancini Risottobällchen',
    prepMinutes: 25,
    basePortions: 2,
    categories: ['vegetarisch', 'schnell', 'familienfreundlich'],
    appliances: ['kochherd', 'airfryer', 'backofen'],
    isLeftover: true,
    leftoverBaseLabel: 'Risotto',
    leftoverFromIds: [
      'michelin-dinkelrisotto-baerlauch',
      'michelin-rote-bete-risotto',
      'michelin-buchweizen-pilz-risotto'
    ],
    ingredients: [
      { name: 'Risotto (Reste vom Vortag)', amount: 400, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 0, tags: ['risotto', 'reis'], isLeftoverBase: true },
      { name: 'Mozzarella', amount: 125, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 1.8, tags: ['mozzarella', 'käse'] },
      { name: 'Ei', amount: 1, unit: 'Stk.', aisle: 'Milchprodukte & Eier', chf: 0.65, tags: ['eier', 'ei'] },
      { name: 'Paniermehl', amount: 80, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 0.9, tags: ['paniermehl'] },
      { name: 'Rapsöl / Olivenöl', amount: 3, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.6, tags: ['olivenöl', 'öl'] }
    ]
  },
  {
    id: 'leftover-pasta-frittata',
    title: 'Pasta-Frittata aus Resten',
    source: 'swissmilk',
    url: 'https://www.swissmilk.ch/de/rezepte-kochideen/rezepte/',
    linkType: 'source',
    searchQuery: 'Pasta Frittata Resten',
    prepMinutes: 20,
    basePortions: 2,
    categories: ['vegetarisch', 'proteinreich', 'schnell', 'familienfreundlich'],
    appliances: ['kochherd'],
    isLeftover: true,
    leftoverBaseLabel: 'Pasta',
    leftoverFromIds: [
      'tiptopf-pasta-cinque-pi',
      'tiptopf-carbonara',
      'gm-paccheri-vittorio',
      'gm-carbonara-ortolani',
      'michelin-spaghettoni-ofentomaten',
      'swissmilk-one-pot-poulet'
    ],
    ingredients: [
      { name: 'Gekochte Pasta (Reste)', amount: 250, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 0, tags: ['pasta', 'spaghetti'], isLeftoverBase: true },
      { name: 'Eier', amount: 4, unit: 'Stk.', aisle: 'Milchprodukte & Eier', chf: 2.6, tags: ['eier', 'ei'] },
      { name: 'Parmesan', amount: 40, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 1.5, tags: ['parmesan', 'käse'] },
      { name: 'Schnittlauch / Kräuter', amount: 0.5, unit: 'Bund', aisle: 'Gemüse & Obst', chf: 1.2, tags: ['kräuter', 'schnittlauch'] }
    ]
  },
  {
    id: 'leftover-roesti-pfanne',
    title: 'Schnelle Kartoffel-Gemüse-Rösti (Resteverwertung)',
    source: 'meintiptopf',
    url: 'https://meintiptopf.ch/rezepte/kartoffel-gemuese-roesti',
    linkType: 'direct',
    prepMinutes: 20,
    basePortions: 2,
    categories: ['vegetarisch', 'schnell', 'gesund', 'familienfreundlich'],
    appliances: ['kochherd'],
    isLeftover: true,
    leftoverBaseLabel: 'Kartoffeln / Stock',
    leftoverFromIds: [
      'tiptopf-roesti',
      'gm-hackbraten-stock',
      'gm-kartoffel-curry-grandits',
      'fooby-mikrowelle-kartoffeln-quark'
    ],
    ingredients: [
      { name: 'Gekochte Kartoffeln (Reste)', amount: 400, unit: 'g', aisle: 'Gemüse & Obst', chf: 0, tags: ['kartoffeln'], isLeftoverBase: true },
      { name: 'Eier', amount: 2, unit: 'Stk.', aisle: 'Milchprodukte & Eier', chf: 1.3, tags: ['eier', 'ei'] },
      { name: 'Frühlingszwiebeln', amount: 0.5, unit: 'Bund', aisle: 'Gemüse & Obst', chf: 0.95, tags: ['zwiebeln'] },
      { name: 'Butter / Bratbutter', amount: 20, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 0.55, tags: ['butter'] }
    ]
  },
  {
    id: 'leftover-curry-suppe',
    title: 'Aromatische Curry-Linsensuppe',
    source: 'fooby',
    url: 'https://fooby.ch/de/rezepte/',
    linkType: 'source',
    searchQuery: 'Curry Linsensuppe',
    prepMinutes: 15,
    basePortions: 2,
    categories: ['vegetarisch', 'vegan', 'gesund', 'schnell'],
    appliances: ['kochherd', 'stabmixer'],
    isLeftover: true,
    leftoverBaseLabel: 'Curry',
    leftoverFromIds: [
      'fooby-gruenes-gemuese-curry',
      'fooby-suesskartoffel-curry',
      'swissmilk-linsen-gemuese-curry',
      'gm-kartoffel-curry-grandits'
    ],
    ingredients: [
      { name: 'Curry-Reste vom Vortag', amount: 400, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 0, tags: ['curry'], isLeftoverBase: true },
      { name: 'Gemüsebouillon', amount: 4, unit: 'dl', aisle: 'Gewürze & Öle', chf: 0.4, tags: ['bouillon'] },
      { name: 'Limette', amount: 0.5, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.45, tags: ['limette', 'zitrone'] },
      { name: 'Brot / Naan', amount: 150, unit: 'g', aisle: 'Sonstiges', chf: 1.8, tags: ['brot'] }
    ]
  },
  {
    id: 'leftover-fisch-bowl',
    title: 'Reis-Bowl mit übrigem Lachs oder Dorsch',
    source: 'fooby',
    url: 'https://fooby.ch/de/rezepte/',
    linkType: 'source',
    searchQuery: 'Bowl Lachs Reis',
    prepMinutes: 15,
    basePortions: 2,
    categories: ['fischfleisch', 'proteinreich', 'gesund', 'schnell'],
    appliances: ['kochherd'],
    isLeftover: true,
    leftoverBaseLabel: 'Fisch',
    leftoverFromIds: [
      'fooby-mediterrane-dorschfilets',
      'fooby-airfryer-lachs',
      'fooby-steamer-lachs-gemuese',
      'gm-lachsragout',
      'michelin-lauwarmer-lachs',
      'swissmilk-broccoli-lachs-quiche'
    ],
    ingredients: [
      { name: 'Gegarter Fisch (Reste)', amount: 200, unit: 'g', aisle: 'Fleisch & Fisch', chf: 0, tags: ['lachs', 'dorsch', 'fisch'], isLeftoverBase: true },
      { name: 'Salatgurke', amount: 0.5, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.75, tags: ['gurke'] },
      { name: 'Avocado', amount: 1, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 2.5, tags: ['avocado'] },
      { name: 'Sojasauce', amount: 1, unit: 'EL', aisle: 'Gewürze & Öle', chf: 0.3, tags: ['sojasauce'] },
      { name: 'Jasminreis', amount: 140, unit: 'g', aisle: 'Trockenwaren & Konserven', chf: 0.9, tags: ['reis'] }
    ]
  },
  {
    id: 'leftover-poulet-wrap',
    title: 'Poulet-Gemüse-Wraps (Resteverwertung)',
    source: 'swissmilk',
    url: 'https://www.swissmilk.ch/de/rezepte-kochideen/rezepte/',
    linkType: 'source',
    searchQuery: 'Poulet Wrap Resten',
    prepMinutes: 15,
    basePortions: 2,
    categories: ['fischfleisch', 'proteinreich', 'schnell', 'familienfreundlich'],
    appliances: ['kochherd', 'mikrowelle'],
    isLeftover: true,
    leftoverBaseLabel: 'Poulet',
    leftoverFromIds: [
      'fooby-airfryer-poulet-gemuese',
      'michelin-grill-pak-choi-huhn'
    ],
    ingredients: [
      { name: 'Gebratenes Poulet (Reste)', amount: 200, unit: 'g', aisle: 'Fleisch & Fisch', chf: 0, tags: ['poulet'], isLeftoverBase: true },
      { name: 'Tortilla-Wraps', amount: 2, unit: 'Stk.', aisle: 'Sonstiges', chf: 1.9, tags: ['wrap', 'brot'] },
      { name: 'Salat', amount: 80, unit: 'g', aisle: 'Gemüse & Obst', chf: 1.4, tags: ['salat'] },
      { name: 'Naturjoghurt', amount: 100, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 0.85, tags: ['joghurt'] },
      { name: 'Peperoni', amount: 0.5, unit: 'Stk.', aisle: 'Gemüse & Obst', chf: 0.8, tags: ['peperoni'] }
    ]
  }
];
