/**
 * Kassenbeleg-Erfassung (Kamera & Fotomediathek) für Menüplan Schweiz.
 * - 100 % lokal im Browser (Tesseract.js, ohne Server/Backend)
 * - Bild-Vorverarbeitung für Thermopapier-Kassenbelege (Schatten- & Kontrastausgleich)
 * - Strenge Lebensmittel-Erkennung: klare Non-Food-Artikel werden komplett ausgeschlossen,
 *   unklare Zeilen werden als Rückfrage markiert (nichts stillschweigend annehmen)
 * - Vereinheitlicht Bio-, Fairtrade-, Herkunfts- und Eigenmarken-Bezeichnungen
 * - Übernimmt ausschliesslich Produkt (name), Menge (amount) und Mengeneinheit (unit)
 */

import { INGREDIENT_PRICE_HINTS, PANTRY_SUGGESTIONS, BASIC_SIDES, VEG_SIDES } from './config.js';
import { CATALOG } from './data/catalog.js';
import { normalizeText } from './planner.js';
import { canonicalizeFoodName, normalizeStockUnit, roundQty } from './stock.js';

const TESSERACT_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';

let tesseractLoadPromise = null;
let foodVocabCache = null;

function cleanReceiptRawText(text) {
  return String(text || '')
    .replace(/\u00df/g, 'ss')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[•▪◦●■◆·∙]/g, ' ')
    .replace(/[«»„“”]/g, '"')
    .replace(/\u00a0/g, ' ');
}

function fixReceiptOcrTypos(line) {
  let s = String(line || '').trim();
  s = s.replace(/\b(\d{1,3})[Oo]\b(?=\s*(?:g|gr|kg|ml|dl|cl|l|stk\.?|st\.?))/gi, '$10');
  s = s.replace(/\b(\d)[Oo]{2}\b(?=\s*(?:g|gr|ml))/gi, '$100');
  s = s.replace(/(\d+(?:[.,]\d+)?)\s*d[I1|]\b/g, '$1 dl');
  s = s.replace(/(\d+(?:[.,]\d+)?)\s*m[I1|]\b/g, '$1 ml');
  s = s.replace(/(\d+(?:[.,]\d+)?)\s*c[I1|]\b/g, '$1 cl');
  s = s.replace(/(\d+(?:[.,]\d+)?)\s*L\b/g, '$1 l');
  s = s.replace(/[|_~]+/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

// Stopp-Zeilen: Ab Endsumme folgen nur noch Zahlungs-, MwSt- und Treue-Infos
const FOOTER_STOP_RE =
  /^\s*(?:gesamt\s*)?(?:total|endtotal|endsumme|gesamtsumme|zu\s+zahlen|total\s+chf|total\s+eur|summe\s+chf|endbetrag|betrag\s+chf)\b/i;

// Reine Laden-Kopfzeilen (nicht jedoch Produktzeilen wie "Migros Bio Eier 6 Stk 4.50")
const STORE_HEADER_RE =
  /^\s*(?:genossenschaft\s+)?(?:migros|coop|denner|lidl|aldi|volg|spar|manor|landi|globus|alnatura)(?:\s+(?:ag|gmbh|schweiz|suisse|supermarkt|city|pronto|express|markt|center|filiale|zürich|zuerich|bern|basel|genf|lausanne|luzern|winterthur|st\.?\s*gallen))*\s*$/i;

// Kopf-, Meta-, Zahlungs-, Rabatt- und Treuezeilen, die niemals Produkte sind
const IGNORED_META_RE =
  /\b(genossenschaft|filiale|supermarkt|kassenzettel|kassenbon|kassenbeleg|quittung|rechnung|verkaufsbeleg|kundenbeleg|duplikat|telefon|telefax|fax|www\.|https?:|uid|che-\d|mwst|ust-id|kasse\b|kassier|bedienung|verkäufer|verkaeufer|beleg-?nr|bon-?nr|datum|uhrzeit|oeffnungszeit|öffnungszeit|subito|passabene|self-?checkout|scan\s*&\s*go|artikel-?nr|bezeichnung|einzelpreis|subtotal|zwischentotal|zwischensumme|total|summe|twint|visa|mastercard|maestro|postfinance|v-?pay|apple\s*pay|google\s*pay|kontaktlos|barzahlung|bargeld|rückgeld|rueckgeld|wechselgeld|ec-?direct|debit|kreditkarte|zahlung|bezahlt|gegeben|cumulus|supercard|punkte|bonuspunkte|rabatt|aktionsrabatt|ersparnis|gespart|abzug|gutschein|pfand|depot|leergut|rücknahme|ruecknahme|netto|brutto|steuer|mwst-?satz|vielen\s+dank|merci|danke|auf\s+wiedersehen|schönen\s+tag|schoenen\s+tag|garantie|umtausch|transaktion|terminal|referenz|buchung|autorisierung|belegdatum|artikel\s+anzahl|menge\s+preis|preise\s+in\s+chf|aldi\s+suisse|lidl\s+schweiz)\b/i;

// Umfassende Non-Food-Sperrliste (läuft VOR der Lebensmittel-Erkennung, sodass z. B. "Shampoo Apfel" oder "Katzenfutter Poulet" sicher ausgeschlossen werden)
const NON_FOOD_RE =
  /\b((?:kühl|kuehl|papier|stoff|plastik|baumwoll|einkaufs)?trag[e]?tasche|papiertasche|stofftasche|kühltasche|kuehltasche|plastiksack|plastikbeutel|kehrichtsack|gebührensack|gebuehrensack|abfallsack|müllsack|muellsack|müllbeutel|muellbeutel|zürisack|zuerisack|toilettenpapier|wc-?papier|haushaltspapier|küchenrolle|kuechenrolle|küchenpapier|kuechenpapier|servietten|taschentücher|taschentuecher|tempo\b|kosmetiktücher|kosmetiktuecher|wattepads|wattestäbchen|wattestaebchen|tampons|binden|slipeinlagen|windeln|pampers|feuchttücher|feuchttuecher|waschmittel|persil|ariel|weichspüler|weichspueler|fleckentferner|spülmittel|spuelmittel|handspülmittel|geschirrspül|geschirrspuel|spülmaschinentabs|spuelmaschinentabs|klarspüler|klarspueler|abwaschmittel|allzweckreiniger|badreiniger|glasreiniger|wc-?reiniger|entkalker|reiniger|putzmittel|scheuermilch|desinfektionsmittel|desinfektion|putzschwamm|schwamm|putztuch|mikrofasertuch|besen|bürste|buerste|gummihandschuhe|haushaltshandschuhe|shampoo|haarspülung|haarspuelung|conditioner|haarspray|haargel|duschgel|duschmittel|schaumbad|badesalz|zahnpasta|zahnbürste|zahnbuerste|zahnseide|mundspülung|mundspuelung|listerine|handseife|flüssigseife|fluessigseife|seife|deodorant|deo\b|antitranspirant|bodylotion|körperlotion|koerperlotion|gesichtscreme|handcreme|sonnencreme|sonnenschutz|lippenbalsam|labello|nivea|rasierer|rasierklingen|rasierschaum|rasiergel|nagellack|make-?up|parfüm|parfuem|pflaster|verband|kondome|schmerzmittel|nasenspray|hustensaft|katzenfutter|hundefutter|katzenstreu|tierfutter|vogelfutter|hundesnack|katzensnack|whiskas|felix\b|pedigree|sheba|purina|zigaretten|tabak|e-?zigarette|vape|feuerzeug|streichhölzer|streichhoelzer|zündhölzer|zuendhoelzer|batterien|duracell|glühbirne|gluehbirne|led-?lampe|leuchtmittel|kerzen|teelichter|duftkerze|alufolie|backpapier|frischhaltefolie|gefrierbeutel|kaffeefilter|teefilter|strohhalme|einweggeschirr|pappbecher|pappteller|zeitschrift|zeitung|magazin|briefmarke|briefumschlag|kuvert|kugelschreiber|bleistift|klebeband|klebstoff|schere|notizblock|blumenstrauss|schnittblumen|topfpflanze|blumenerde|dünger|duenger|geschenkkarte|gutscheinkarte|geschenkpapier|glückwunschkarte|glueckwunschkarte|rubbellos|socken|strumpfhose|unterwäsche|unterwaesche|spielzeug|kochtopf|bratpfanne|pfanne|tupperware|vorratsdose|thermoskanne|regenschirm|oecoplan)\b/i;

// Generische Wörter, die allein kein Lebensmittel belegen
const FOOD_STOPWORDS = new Set([
  'und', 'oder', 'mit', 'ohne', 'fuer', 'zum', 'zur', 'von', 'aus', 'der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen',
  'frisch', 'frische', 'frischer', 'frisches', 'klein', 'kleine', 'gross', 'grosse', 'grosser', 'grosses', 'mittel', 'fein', 'grob',
  'rot', 'rote', 'roter', 'gruen', 'gruene', 'gruener', 'gelb', 'gelbe', 'weiss', 'weisse', 'schwarz', 'schwarze', 'braun', 'braune',
  'mild', 'milde', 'scharf', 'scharfe', 'suess', 'suesse', 'sauer', 'saure', 'salzig', 'natur', 'classic', 'klassisch', 'original',
  'etwas', 'wenig', 'viel', 'nach', 'bedarf', 'geschmack', 'belieben', 'wahl', 'sorte', 'stueck', 'stuecke', 'scheiben', 'scheibe',
  'wuerfel', 'streifen', 'gehackt', 'gerieben', 'geschnitten', 'gekocht', 'geroestet', 'getrocknet', 'gefroren', 'tiefgekuehlt',
  'warm', 'kalt', 'heiss', 'lauwarm', 'ganz', 'ganze', 'halb', 'halbe', 'dose', 'glas', 'pack', 'packung', 'beutel', 'flasche',
  'bund', 'zweig', 'zweige', 'blatt', 'blaetter', 'zehe', 'zehen', 'schale', 'saft', 'abrieb', 'mix', 'mischung', 'spezial',
  'extra', 'light', 'zero', 'plus', 'mini', 'maxi', 'jumbo', 'lang', 'kurz', 'dunkel', 'hell', 'jung', 'alt', 'reif', 'reife',
  'festkochend', 'mehligkochend', 'mehlig', 'vorwiegend', 'entsteint', 'geschaelt', 'ungeschaelt', 'ungesalzen', 'gesalzen',
  'fettarm', 'vollfett', 'halbfett', 'mager', 'cremig', 'knusprig', 'zart', 'geraeuchert', 'mariniert', 'paniert', 'gefuellt',
  'vergine', 'kaltgepresst', 'nativ', 'natives', 'vollkorn', 'halbweiss', 'passiert', 'passierte', 'roh', 'rohe', 'gedaempft',
  'gebraten', 'rustico', 'italienisch', 'franzoesisch', 'griechisch', 'asiatisch', 'mexikanisch', 'indisch', 'mediterran',
  'wasser', 'eis', 'papier', 'folie', 'becher', 'box', 'set', 'duo', 'trio', 'aktion', 'hit'
]);

// Ergänzendes Schweizer Supermarkt-Lebensmittel-Vokabular (für Produkte, die über reine Rezept-Zutaten hinausgehen)
const EXTRA_FOOD_WORDS = [
  'apfel', 'aepfel', 'birne', 'birnen', 'banane', 'bananen', 'traube', 'trauben', 'erdbeere', 'erdbeeren', 'himbeere', 'himbeeren',
  'heidelbeere', 'heidelbeeren', 'blaubeere', 'blaubeeren', 'brombeere', 'brombeeren', 'johannisbeere', 'kirsche', 'kirschen',
  'zwetschge', 'zwetschgen', 'pflaume', 'pflaumen', 'aprikose', 'aprikosen', 'pfirsich', 'pfirsiche', 'nektarine', 'nektarinen',
  'orange', 'orangen', 'mandarine', 'mandarinen', 'clementine', 'clementinen', 'grapefruit', 'zitrone', 'zitronen', 'limette', 'limetten',
  'kiwi', 'kiwis', 'mango', 'mangos', 'ananas', 'melone', 'wassermelone', 'honigmelone', 'granatapfel', 'feige', 'feigen',
  'dattel', 'datteln', 'rosine', 'rosinen', 'avocado', 'avocados', 'rhabarber', 'quitte',
  'tomate', 'tomaten', 'cherrytomaten', 'datteltomaten', 'strauchtomaten', 'rispentomaten', 'gurke', 'gurken', 'salatgurke',
  'zucchetti', 'zucchini', 'aubergine', 'auberginen', 'peperoni', 'paprika', 'chili', 'ruebli', 'rueebli', 'karotte', 'karotten',
  'kartoffel', 'kartoffeln', 'suesskartoffel', 'suesskartoffeln', 'zwiebel', 'zwiebeln', 'schalotte', 'schalotten', 'fruehlingszwiebel',
  'knoblauch', 'lauch', 'porree', 'sellerie', 'stangensellerie', 'knollensellerie', 'fenchel', 'broccoli', 'brokkoli', 'blumenkohl',
  'weisskohl', 'rotkohl', 'rotkraut', 'kabis', 'wirz', 'wirsing', 'rosenkohl', 'federkohl', 'gruenkohl', 'chinakohl', 'pakchoi',
  'spinat', 'mangold', 'krautstiel', 'rucola', 'nuesslisalat', 'kopfsalat', 'eisbergsalat', 'blattsalat', 'salat', 'chicoree',
  'endivie', 'radicchio', 'lattich', 'radiesli', 'radieschen', 'rettich', 'rande', 'randen', 'kuerbis', 'hokkaido', 'butternut',
  'spargel', 'bohne', 'bohnen', 'kefen', 'zuckerschoten', 'erbse', 'erbsen', 'mais', 'zuckermais', 'champignon', 'champignons',
  'pilz', 'pilze', 'steinpilz', 'pfifferling', 'eierschwaemmli', 'shiitake', 'austernpilz', 'ingwer', 'kurkuma', 'meerrettich',
  'petersilie', 'schnittlauch', 'basilikum', 'koriander', 'thymian', 'rosmarin', 'salbei', 'oregano', 'majoran', 'dill', 'minze',
  'pfefferminze', 'kerbel', 'estragon', 'lorbeer', 'kresse', 'baerlauch', 'sprossen', 'sojasprossen',
  'milch', 'vollmilch', 'drinkmilch', 'hafermilch', 'haferdrink', 'mandelmilch', 'mandeldrink', 'sojamilch', 'sojadrink', 'reismilch',
  'kokosmilch', 'buttermilch', 'kefir', 'rahm', 'halbrahm', 'vollrahm', 'sauerrahm', 'kaffeerahm', 'sahne', 'schlagrahm',
  'creme fraiche', 'schmand', 'butter', 'bratbutter', 'kraeuterbutter', 'margarine', 'joghurt', 'jogurt', 'skyr', 'quark', 'magerquark',
  'speisequark', 'blanc battu', 'hüttenkäse', 'huettenkaese', 'cottage', 'ricotta', 'mascarpone', 'frischkaese',
  'streichkaese', 'schmelzkaese', 'kaese', 'gruyere', 'emmentaler', 'appenzeller', 'tilsiter', 'sbrinz', 'parmesan', 'grana', 'pecorino',
  'mozzarella', 'burrata', 'feta', 'halloumi', 'camembert', 'brie', 'gorgonzola', 'roquefort', 'raclette', 'fondue', 'vacherin',
  'cheddar', 'gouda', 'edamer', 'bergkaese', 'alpkäse', 'alpkaese', 'ziegenkaese', 'schafkaese', 'ei', 'eier', 'eigelb', 'eiweiss',
  'poulet', 'pouletbrust', 'pouletschenkel', 'pouletgeschnetzeltes', 'haehnchen', 'huhn', 'truten', 'pute', 'ente', 'kalb', 'kalbfleisch',
  'rind', 'rindfleisch', 'entrecote', 'huft', 'filet', 'hackfleisch', 'fleisch', 'schwein', 'schweinefleisch', 'lamm', 'lammfleisch',
  'hirsch', 'reh', 'wild', 'speck', 'bratspeck', 'schinken', 'rohschinken', 'bauernschinken', 'kochschinken', 'salami', 'chorizo',
  'cervelat', 'bratwurst', 'kalbsbratwurst', 'wienerli', 'schueblig', 'wurst', 'wuerstli', 'fleischkaese', 'leberkaese', 'buendnerfleisch',
  'mostbroeckli', 'landjaeger', 'mortadella', 'lyoner', 'kotelett', 'schnitzel', 'plaetzli', 'geschnetzeltes', 'voressen', 'braten',
  'siedfleisch', 'hackbraten', 'fleischbaellchen', 'cordon bleu',
  'fisch', 'lachs', 'lachsfilet', 'raecherlachs', 'raeucherlachs', 'forelle', 'dorsch', 'kabeljau', 'egli', 'eglifilet', 'zander',
  'felchen', 'pangasius', 'seelachs', 'thunfisch', 'sardinen', 'sardellen', 'makrele', 'hering', 'crevetten', 'garnelen', 'scampi',
  'muscheln', 'calamari', 'tintenfisch', 'fischstaebchen', 'tofu', 'seitan', 'tempeh', 'falafel', 'fleischersatz', 'hummus',
  'pasta', 'spaghetti', 'penne', 'fusilli', 'tagliatelle', 'fettuccine', 'linguine', 'macaroni', 'makkaroni', 'hoernli', 'farfalle',
  'rigatoni', 'lasagne', 'cannelloni', 'nudeln', 'eiernudeln', 'reisnudeln', 'glasnudeln', 'udon', 'ramen', 'gnocchi', 'ravioli',
  'tortellini', 'tortelloni', 'spaetzli', 'knoepfli', 'pizokel', 'reis', 'basmatireis', 'jasminreis', 'risotto', 'risottoreis',
  'vollkornreis', 'wildreis', 'polenta', 'maisgriess', 'griess', 'couscous', 'bulgur', 'quinoa', 'hirse', 'buchweizen', 'dinkel',
  'gerste', 'rollgerste', 'hafer', 'haferflocken', 'flocken', 'muesli', 'mueesli', 'granola', 'cornflakes', 'porridge',
  'linsen', 'kichererbsen', 'weisse bohnen', 'kidneybohnen', 'schwarze bohnen', 'edamame', 'sojabohnen',
  'mehl', 'weissmehl', 'halbweissmehl', 'vollkornmehl', 'dinkelmehl', 'roggenmehl', 'maismehl', 'paniermehl', 'semmelbroesel',
  'speisestaerke', 'kartoffelstaerke', 'hefe', 'trockenhefe', 'backpulver', 'natron', 'vanillezucker', 'puderzucker',
  'zucker', 'rohrzucker', 'brauner zucker', 'gelierzucker', 'gelatine', 'agar',
  'brot', 'vollkornbrot', 'rueblibrot', 'bauernbrot', 'halbweissbrot', 'rustico', 'baguette', 'ciabatta', 'focaccia', 'zopf',
  'butterzopf', 'gipfeli', 'croissant', 'broetli', 'semmeli', 'toast', 'toastbrot', 'knaeckebrot', 'zwieback', 'pita', 'tortilla',
  'wrap', 'wraps', 'taco', 'tacos', 'naan', 'blaetterteig', 'kuchenteig', 'pizzateig', 'muerbeteig', 'strudelteig', 'filoteig',
  'pizza', 'flammkuchen', 'waehe', 'quiche', 'roesti', 'pommes', 'kroketten',
  'pelati', 'passata', 'tomatenpueree', 'tomatenmark', 'sugo', 'pesto', 'tomatensauce', 'bolognese', 'currypaste', 'miso', 'tahini',
  'sojasauce', 'teriyaki', 'worcester', 'chilisauce', 'sriracha', 'sambal', 'ketchup', 'mayonnaise', 'mayo', 'senf', 'essig',
  'apfelessig', 'weissweinessig', 'rotweinessig', 'balsamico', 'aceto', 'salatsauce', 'dressing',
  'oel', 'olivenoel', 'rapsoel', 'sonnenblumenoel', 'kokosoel', 'sesamoel', 'erdnussoel', 'leinöl', 'leinoel', 'walnussoel', 'bratoel',
  'bouillon', 'gemuesebouillon', 'fleischbouillon', 'huehnerbouillon', 'bruehe', 'fond', 'salz', 'meersalz', 'pfeffer', 'muskat',
  'kreuzkuemmel', 'cumin', 'curry', 'paprikapulver', 'zimt', 'kardamom', 'nelken', 'anis', 'vanille', 'safran', 'gewuerz', 'streuwuerze', 'wuerze', 'kraeutersalz',
  'honig', 'ahornsirup', 'agavendicksaft', 'konfituere', 'konfi', 'marmelade', 'gelee', 'haselnusscreme', 'erdnussbutter', 'mandelmus',
  'aufstrich', 'brotaufstrich', 'schokolade', 'schoggi', 'kakao', 'kakaopulver', 'malzpulver',
  'nuesse', 'nuss', 'mandeln', 'walnuesse', 'baumnuesse', 'haselnuesse', 'cashew', 'cashews', 'pistazien', 'erdnuesse', 'pecannuesse',
  'pinienkerne', 'sonnenblumenkerne', 'kuerbiskerne', 'sesam', 'leinsamen', 'chiasamen', 'mohn', 'kokosraspel', 'kokosflocken',
  'oliven', 'cornichons', 'essiggurken', 'kapern', 'artischocken', 'peperoncini', 'sauerkraut', 'kimchi',
  'kaffee', 'kaffeebohnen', 'espresso', 'kapseln', 'tee', 'schwarztee', 'gruentee', 'kraeutertee', 'fruechtetee', 'eistee',
  'mineralwasser', 'mineral', 'apfelsaft', 'orangensaft', 'fruchtsaft', 'saft', 'smoothie', 'sirup', 'cola', 'limonade', 'energydrink',
  'bier', 'weisswein', 'rotwein', 'rosewein', 'wein', 'prosecco', 'sekt', 'champagner', 'cidre', 'most',
  'chips', 'salzstangen', 'brezeln', 'cracker', 'reiswaffeln', 'popcorn', 'guetzli', 'kekse', 'biskuit', 'kuchen', 'torte', 'muffin',
  'fruchtgummi', 'kraeuterbonbons', 'glace', 'eiscreme', 'sorbet', 'pudding', 'mousse', 'tirami'
];

function getFoodVocabulary() {
  if (foodVocabCache) return foodVocabCache;

  const exactPhrases = new Set();
  const singleWords = new Set();

  const addEntry = (raw) => {
    const norm = normalizeText(raw);
    if (!norm || norm.length < 2) return;
    if (norm.length >= 3 && !FOOD_STOPWORDS.has(norm)) {
      exactPhrases.add(norm);
    }
    const parts = norm.split(/[\s-]+/).filter(Boolean);
    for (const part of parts) {
      if (part.length >= 3 && !FOOD_STOPWORDS.has(part) && !/^\d+$/.test(part)) {
        singleWords.add(part);
      }
    }
  };

  for (const w of EXTRA_FOOD_WORDS) addEntry(w);
  for (const key of Object.keys(INGREDIENT_PRICE_HINTS || {})) addEntry(key);
  for (const item of PANTRY_SUGGESTIONS || []) addEntry(item);
  for (const side of [...(BASIC_SIDES || []), ...(VEG_SIDES || [])]) {
    for (const ing of side.ingredients || []) addEntry(ing.name);
  }
  for (const recipe of CATALOG || []) {
    for (const ing of recipe.ingredients || []) {
      if (ing && ing.name && !ing.isLeftoverBase) {
        addEntry(canonicalizeFoodName(ing.name));
      }
    }
  }

  // Kurze/mehrdeutige Wörter entfernen, die keine klaren Lebensmittel sind
  for (const stop of FOOD_STOPWORDS) {
    singleWords.delete(stop);
    exactPhrases.delete(stop);
  }

  // Komposita-Grundwörter (dt. Wortende >= 5 Buchstaben, z. B. "Dinkelspaghetti", "Cherrytomaten", "Haferjoghurt")
  const compoundStems = Array.from(singleWords).filter((w) => w.length >= 5);

  foodVocabCache = { exactPhrases, singleWords, compoundStems };
  return foodVocabCache;
}

function isSingleTokenFoodWord(tok, vocab) {
  const { singleWords, compoundStems } = vocab;
  if (singleWords.has(tok)) return true;
  if (tok.endsWith('s') && singleWords.has(tok.slice(0, -1))) return true;
  if (tok.endsWith('n') && singleWords.has(tok.slice(0, -1))) return true;
  if (tok.endsWith('en') && singleWords.has(tok.slice(0, -2))) return true;
  if (singleWords.has(`${tok}n`) || singleWords.has(`${tok}en`) || singleWords.has(`${tok}s`)) return true;
  if (tok.length >= 7) {
    for (const stem of compoundStems) {
      if (tok.length > stem.length && tok.endsWith(stem)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Prüft positiv, ob ein bereinigter Produktname als Lebensmittel erkannt wird.
 * Non-Food wird vorab konsequent ausgeschlossen.
 */
export function isRecognizedFoodName(name) {
  const clean = String(name || '').trim();
  if (!clean || clean.length < 2) return false;
  if (NON_FOOD_RE.test(clean) || IGNORED_META_RE.test(clean)) return false;

  const norm = normalizeText(clean);
  if (!norm || norm.length < 2) return false;

  const vocab = getFoodVocabulary();
  if (vocab.exactPhrases.has(norm)) return true;

  const tokens = norm.split(/[\s-]+/).filter((t) => t.length >= 2 && !FOOD_STOPWORDS.has(t));
  if (tokens.length === 0) return false;

  for (const tok of tokens) {
    if (isSingleTokenFoodWord(tok, vocab)) return true;
  }

  return false;
}

const DATE_OR_TIME_RE = /\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b|\b\d{1,2}:\d{2}(?::\d{2})?\b/;
const SWISS_PLZ_RE = /^\s*(?:CH[-\s]?)?\d{4}\s+[A-ZÄÖÜ][a-zäöüéèà]+/;
const STREET_ADDR_RE = /(?:strasse|str\.|weg|platz|gasse|allee|ring)\s+\d+[a-z]?\b/i;
const NEGATIVE_PRICE_RE = /(?:-\s*\d+[.,]\d{2}|\d+[.,]\d{2}\s*-|-\s*\d+\s*%)\s*[A-Da-d1-3*]?\s*$/;

// Zeile mit Gewichts-/Volumenangabe zu vorherigem Produkt (z. B. "0.652 kg x 2.75/kg" oder "0,320 kg à 28.00 8.95")
const WEIGHT_CONTINUATION_RE =
  /^\s*(\d+(?:[.,]\d+)?)\s*(kg|g|gr|l|dl|cl|ml)\s*(?:x|\*|×|à|a|@)\s*(?:chf|fr\.?)?\s*\d+(?:[.,]\d+)?/i;

// Zeile mit Stückzahl-Multiplikator zu vorherigem Produkt (z. B. "2 x 2.95" oder "3 Stk x 1.50")
const COUNT_CONTINUATION_RE =
  /^\s*(\d{1,2})\s*(stk\.?|st\.?|stück|stueck)?\s*(?:x|\*|×|à|a|@)\s*(?:chf|fr\.?)?\s*\d+[.,]\d{2}\b/i;

function parseNum(str) {
  const n = Number(String(str || '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

/**
 * Konvertiert erkannte Menge + Einheit sauber in eine unterstützte Vorrats-Einheit (STOCK_UNITS).
 */
function normalizeQuantityAndUnit(amount, rawUnit) {
  let val = Number(amount);
  if (!Number.isFinite(val) || val <= 0) return { amount: null, unit: '' };

  const raw = String(rawUnit || '').trim().toLowerCase().replace(/\.$/, '');
  if (!raw) return { amount: roundQty(val), unit: '' };

  if (raw === 'cl') {
    val = val * 10;
    rawUnit = 'ml';
  }

  let unit = normalizeStockUnit(rawUnit);

  if (unit === 'kg' && val < 1) {
    val = Math.round(val * 1000);
    unit = 'g';
  } else if (unit === 'g' && val >= 1000 && val % 250 === 0) {
    val = val / 1000;
    unit = 'kg';
  }

  if (unit === 'ml' && val >= 1000 && val % 250 === 0) {
    val = val / 1000;
    unit = 'l';
  } else if (unit === 'dl' && val >= 10 && val % 5 === 0) {
    val = val / 10;
    unit = 'l';
  }

  return { amount: roundQty(val), unit };
}

function toTitleCaseIfAllCaps(name) {
  const letters = name.replace(/[^a-zA-ZäöüÄÖÜéèàÉÈÀ]/g, '');
  if (letters.length < 3) return name;
  const upperCount = (letters.match(/[A-ZÄÖÜÉÈÀ]/g) || []).length;
  if (upperCount / letters.length < 0.78) return name;

  return name
    .toLowerCase()
    .replace(/(^|[\s\-/])([a-zäöüéèà])/g, (_, sep, ch) => sep + ch.toUpperCase());
}

function cleanProductName(rawName) {
  let s = String(rawName || '').trim();
  // Führende Artikelnummern / Barcodes entfernen (z. B. "1042812 ", "0042 ")
  s = s.replace(/^\s*\d{4,}\s+/, '');
  // Prozentangaben am Rand wie "3.5%" (Fettgehalt) beibehalten oder überflüssige Zeichen am Rand entfernen
  s = s.replace(/\s*[-–—:/|,;*]+\s*$/, '');
  s = s.replace(/^\s*[-–—:/|,;.*]+\s*/, '');

  // Einheitliche Lebensmittel-Bezeichnung (ohne Bio, Fairtrade, Demeter, IP-Suisse, Eigenmarken usw.)
  s = canonicalizeFoodName(s);
  s = toTitleCaseIfAllCaps(s);
  if (s && /^[a-zäöüéèà]/.test(s)) {
    s = s.charAt(0).toUpperCase() + s.slice(1);
  }
  return s;
}

/**
 * Entfernt Preis- und MwSt-Spalten am Zeilenende und erkennt dabei ggf.
 * die Migros/Coop-Mengenspalte (z. B. "<Artikel>  2  1.65  3.30  2" oder "<Artikel>  0.480  3.90  1.85").
 */
function stripTrailingPriceColumns(line) {
  let s = String(line || '').trim();
  let colWeightKg = null;
  let colCount = null;

  const vatTailRe = /\s+(?:[A-Da-d*]|2[.,]6%|8[.,]1%|[0123])(?:\s*\*?)?$/;
  let withoutVat = s;
  if (/\d+[.,]\d{2}\s+(?:[A-Da-d*]|2[.,]6%|8[.,]1%|[0123])\s*$/.test(s)) {
    withoutVat = s.replace(vatTailRe, '').trim();
  }

  // Fall 1: 3-Spalten-Muster am Zeilenende: <Menge> <Einzelpreis> <Total>
  const threeColMatch = withoutVat.match(
    /^(.*?)\s+(\d+(?:[.,]\d{1,3})?)\s+(?:chf\s*)?(\d+[.,]\d{2})\s+(?:chf\s*)?(\d+[.,]\d{2})\s*$/i
  );
  if (threeColMatch) {
    const qStr = threeColMatch[2];
    const q = parseNum(qStr);
    const up = parseNum(threeColMatch[3]);
    const tp = parseNum(threeColMatch[4]);
    const tol = Math.max(0.15, tp * 0.04);
    if (q > 0 && up > 0 && tp > 0 && Math.abs(q * up - tp) <= tol) {
      s = threeColMatch[1].trim();
      if (/[.,]\d{2,3}$/.test(qStr) || !Number.isInteger(q)) {
        colWeightKg = q;
      } else if (q >= 1 && q <= 50) {
        colCount = Math.round(q);
      }
      return { text: s, colWeightKg, colCount };
    }
  }

  // Fall 2: Inline-Multiplikator + Preis am Zeilenende: "... 2 x 1.65 3.30"
  const inlineMultMatch = withoutVat.match(
    /^(.*?)\s+(\d{1,2})\s*[x×*]\s*(?:chf\s*)?(\d+[.,]\d{2})(?:\s+(?:chf\s*)?(\d+[.,]\d{2}))?\s*$/i
  );
  if (inlineMultMatch) {
    const cnt = parseInt(inlineMultMatch[2], 10);
    if (cnt >= 1 && cnt <= 50) {
      s = inlineMultMatch[1].trim();
      colCount = cnt;
      return { text: s, colWeightKg, colCount };
    }
  }

  // Fall 3: 1 oder 2 normale Preise am Zeilenende entfernen
  s = withoutVat.replace(/(?:\s+(?:chf|fr\.?)?\s*\d+[.,]\d{2}){1,2}\s*$/i, '').trim();
  s = s.replace(/\s+(?:chf|fr\.?)?\s*\d+[.,]\d{2}\s*[A-Da-d1-3*]?\s*$/i, '').trim();

  return { text: s, colWeightKg, colCount };
}

/**
 * Extrahiert eine eingebettete oder führende Menge & Einheit aus dem Produkttext.
 */
function extractEmbeddedQuantity(text) {
  let s = String(text || '').trim();
  let leadingCount = null;
  let embeddedAmount = null;
  let embeddedUnit = null;

  // 1. Führende Menge mit Einheit: "400 g Pouletbrust", "0.5 kg Rüebli", "2 Stk. Peperoni"
  const leadUnitMatch = s.match(
    /^(\d+(?:[.,]\d+)?)\s*(kg|g|gr|gramm|l|liter|dl|cl|ml|stk\.?|st\.?|stück|stueck|bund|dose|dosen|pck\.?|pack|packung|beutel|el|tl)\s+(.+)$/i
  );
  if (leadUnitMatch) {
    embeddedAmount = parseNum(leadUnitMatch[1]);
    embeddedUnit = leadUnitMatch[2];
    s = leadUnitMatch[3].trim();
  } else {
    // 2. Führender Stückzahl-Multiplikator: "2 x Milch 1L", "3x Zitrone", "2  Gurken"
    const leadMultMatch = s.match(/^(\d{1,2})\s*(?:[x×*]|\s{2,})\s*([A-Za-zÄÖÜäöü].+)$/);
    if (leadMultMatch) {
      const cnt = parseInt(leadMultMatch[1], 10);
      if (cnt >= 1 && cnt <= 50) {
        leadingCount = cnt;
        s = leadMultMatch[2].trim();
      }
    } else {
      const leadSimpleCount = s.match(/^(\d{1,2})\s+([A-ZÄÖÜ][a-zäöü]{2,}.*)$/);
      if (leadSimpleCount) {
        const cnt = parseInt(leadSimpleCount[1], 10);
        if (cnt >= 1 && cnt <= 30) {
          leadingCount = cnt;
          s = leadSimpleCount[2].trim();
        }
      }
    }
  }

  // 3. Multipack im Produktnamen: "Pelati 2x400g", "Joghurt 4 x 150 g", "Milch 6x1L", "Eier 2x6 Stk"
  if (embeddedAmount === null) {
    const multiPackRe =
      /(?:^|\s)(\d{1,2})\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*(kg|g|gr|gramm|l|liter|dl|cl|ml|stk\.?|st\.?|stück|stueck|dose|dosen|pck\.?|pack)\b/i;
    const mp = s.match(multiPackRe);
    if (mp) {
      const mult = parseInt(mp[1], 10);
      const each = parseNum(mp[2]);
      if (mult >= 1 && mult <= 48 && each > 0) {
        embeddedAmount = mult * each;
        embeddedUnit = mp[3];
        s = s.replace(mp[0], ' ').replace(/\s+/g, ' ').trim();
      }
    }
  }

  // 4. Einfache Packungsgrösse im Produktnamen: "Spaghetti 500g", "Halbrahm 2.5dl", "Vollmilch 1L", "Eier 6 Stk."
  if (embeddedAmount === null) {
    const singlePackRe =
      /(?:^|\s)(\d+(?:[.,]\d+)?)\s*(kg|g|gr|gramm|l|liter|dl|cl|ml|stk\.?|st\.?|stück|stueck|bund|dose|dosen|pck\.?|pack|packung|beutel|el|tl)(?=\s|$|[.,;/)])/i;
    const sp = s.match(singlePackRe);
    if (sp) {
      const val = parseNum(sp[1]);
      if (val > 0) {
        embeddedAmount = val;
        embeddedUnit = sp[2];
        s = s.replace(sp[0], ' ').replace(/\s+/g, ' ').trim();
      }
    }
  }

  // 5. Schweizer Stück-Suffixe wie "Eier 6er", "Eier 10er-Pack", "Mozzarella 2pcs"
  if (embeddedAmount === null) {
    const erPackRe = /(?:^|\s)(\d{1,2})\s*(?:er(?:-?pack)?|pcs)\b/i;
    const ep = s.match(erPackRe);
    if (ep) {
      const val = parseInt(ep[1], 10);
      if (val >= 1 && val <= 50) {
        embeddedAmount = val;
        embeddedUnit = 'Stk.';
        s = s.replace(ep[0], ' ').replace(/\s+/g, ' ').trim();
      }
    }
  }

  // 6. Alleinstehende Einheit ohne Zahl: "Petersilie Bund", "Pelati Dose"
  if (embeddedAmount === null) {
    const bareUnitRe = /\b(bund|dose|packung|pck\.?)\b/i;
    const bu = s.match(bareUnitRe);
    if (bu) {
      embeddedAmount = 1;
      embeddedUnit = bu[1];
      s = s.replace(bu[0], ' ').replace(/\s+/g, ' ').trim();
    }
  }

  return {
    nameText: s,
    leadingCount,
    embeddedAmount,
    embeddedUnit
  };
}

function isLikelyProductLine(rawLine) {
  const s = String(rawLine || '').trim();
  if (!s || s.length < 2) return false;
  if (!/[a-zA-ZäöüÄÖÜ]{2}/.test(s)) return false;
  if (STORE_HEADER_RE.test(s)) return false;
  if (DATE_OR_TIME_RE.test(s)) return false;
  if (SWISS_PLZ_RE.test(s)) return false;
  if (STREET_ADDR_RE.test(s)) return false;
  if (NEGATIVE_PRICE_RE.test(s)) return false;
  if (IGNORED_META_RE.test(s)) return false;
  if (NON_FOOD_RE.test(s)) return false;
  if (/^[\s=*_\-#+.]+$/.test(s)) return false;
  return true;
}

/**
 * Prüft, ob neben einem erkannten Lebensmittel noch ein unbekanntes Wort steht,
 * das vermutlich ein ungelisteter Markenname ist (z. B. «Bellavista Spaghetti»).
 */
export function hasUnrecognizedBrandWord(name) {
  const clean = String(name || '').trim();
  if (!clean) return false;
  const norm = normalizeText(clean);
  const vocab = getFoodVocabulary();
  if (vocab.exactPhrases.has(norm)) return false;

  const tokens = norm.split(/[\s-]+/).filter((t) => t.length >= 2);
  if (tokens.length < 2) return false;

  let knownFoodTokens = 0;
  let unknownTokens = 0;
  for (const tok of tokens) {
    if (FOOD_STOPWORDS.has(tok) || /^\d+$/.test(tok)) continue;
    if (isSingleTokenFoodWord(tok, vocab)) {
      knownFoodTokens += 1;
    } else if (tok.length >= 3) {
      unknownTokens += 1;
    }
  }
  return knownFoodTokens >= 1 && unknownTokens >= 1;
}

function hasAbbreviatedName(name) {
  const s = String(name || '').trim();
  if (!s) return true;
  if (s.length <= 2) return true;
  // Z. B. "Kart. festk." oder "Zucc." (Abkürzungen mit Punkt)
  return /[a-zA-ZäöüÄÖÜ]{2,}\./.test(s);
}

function buildItemQuestions(item) {
  const questions = [];
  if (!item.isKnownFood) {
    questions.push('Lebensmittel? Bitte bestätigen');
  }
  if (item.needsAmount && item.needsUnit) {
    questions.push('Menge & Einheit fehlen');
  } else if (item.needsAmount) {
    questions.push('Menge fehlt');
  } else if (item.needsUnit) {
    questions.push('Mengeneinheit wählen');
  }
  if (item.hasPossibleBrand) {
    questions.push('Markenname enthalten? Bitte prüfen');
  } else if (item.needsNameCheck) {
    questions.push('Produktname prüfen');
  }
  return questions;
}

/**
 * Parst den OCR-Rohtext eines (oder mehrerer) Kassenbelege.
 * - Klare Non-Food-Artikel & Meta-Zeilen werden komplett verworfen.
 * - Bio-, Fairtrade-, Herkunfts- und Eigenmarken-Zusätze werden entfernt.
 * - Fehlende Mengen/Einheiten oder unbekannte Zeilen werden NICHT stillschweigend angenommen,
 *   sondern explizit als Rückfrage markiert (needsConfirmation / questions).
 */
export function parseReceiptText(rawText) {
  const cleaned = cleanReceiptRawText(rawText);
  if (!cleaned.trim()) return [];

  const pages = cleaned.split(/\f|\n\s*---PAGE---\s*\n/);
  const items = [];

  for (const page of pages) {
    const rawLines = page
      .split('\n')
      .map(fixReceiptOcrTypos)
      .filter(Boolean);

    let pageItemCount = 0;

    for (const line of rawLines) {
      if (pageItemCount > 0 && FOOTER_STOP_RE.test(line)) {
        break;
      }

      // 1. Gewichts-Folgezeile (z. B. "0.652 kg x 2.75/kg") an vorheriges Produkt hängen
      const weightMatch = line.match(WEIGHT_CONTINUATION_RE);
      if (weightMatch && items.length > 0) {
        const last = items[items.length - 1];
        const norm = normalizeQuantityAndUnit(parseNum(weightMatch[1]), weightMatch[2]);
        last.amount = norm.amount;
        last.unit = norm.unit;
        last._hasExplicitAmount = norm.amount !== null;
        last._hasExplicitUnit = Boolean(norm.unit);
        continue;
      }

      // 2. Stückzahl-Folgezeile (z. B. "2 x 2.95" oder "3 Stk x 1.50") an vorheriges Produkt hängen
      const countMatch = line.match(COUNT_CONTINUATION_RE);
      if (countMatch && items.length > 0) {
        const mult = parseInt(countMatch[1], 10);
        const explicitUnitToken = countMatch[2] || '';
        if (mult >= 1 && mult <= 50) {
          const last = items[items.length - 1];
          if (last._hasEmbeddedPack && last.amount && last.unit) {
            const norm = normalizeQuantityAndUnit(last.amount * mult, last.unit);
            last.amount = norm.amount;
            last.unit = norm.unit;
            last._hasExplicitAmount = true;
            last._hasExplicitUnit = true;
          } else {
            last.amount = mult;
            last._hasExplicitAmount = true;
            if (explicitUnitToken) {
              last.unit = normalizeStockUnit(explicitUnitToken);
              last._hasExplicitUnit = true;
            }
            // Falls keine Einheit wie "Stk" auf der Zeile stand, NICHT annehmen -> unit bleibt '' zur Rückfrage!
          }
          continue;
        }
      }

      // 3. Nicht-Produkt- & klare Non-Food-Zeilen sofort ausschliessen
      if (!isLikelyProductLine(line)) continue;

      // 4. Preisspalten entfernen & ggf. Mengen-Spalte erkennen
      const { text: withoutPrices, colWeightKg, colCount } = stripTrailingPriceColumns(line);
      if (!withoutPrices || !/[a-zA-ZäöüÄÖÜ]{2}/.test(withoutPrices)) continue;
      if (IGNORED_META_RE.test(withoutPrices) || NON_FOOD_RE.test(withoutPrices)) continue;

      // 5. Eingebettete oder führende Menge & Einheit extrahieren
      const { nameText, leadingCount, embeddedAmount, embeddedUnit } = extractEmbeddedQuantity(withoutPrices);
      const productName = cleanProductName(nameText);
      if (!productName || productName.length < 2 || !/[a-zA-ZäöüÄÖÜ]{2}/.test(productName)) continue;
      if (STORE_HEADER_RE.test(productName) || IGNORED_META_RE.test(productName) || NON_FOOD_RE.test(productName)) {
        continue;
      }

      // 6. Menge & Einheit NUR übernehmen, wenn explizit auf dem Beleg vorhanden (niemals stillschweigend raten!)
      let finalAmount = null;
      let finalUnit = '';
      let hasEmbeddedPack = false;

      const explicitMult = colCount || leadingCount || null;

      if (colWeightKg !== null) {
        const norm = normalizeQuantityAndUnit(colWeightKg, 'kg');
        finalAmount = norm.amount;
        finalUnit = norm.unit;
      } else if (embeddedAmount !== null && embeddedUnit) {
        const mult = explicitMult || 1;
        const norm = normalizeQuantityAndUnit(embeddedAmount * mult, embeddedUnit);
        finalAmount = norm.amount;
        finalUnit = norm.unit;
        hasEmbeddedPack = true;
      } else if (explicitMult !== null) {
        // Menge stand explizit auf dem Beleg (z. B. "2 x" oder Spalte "1"), aber keine Einheit -> Einheit nachfragen!
        finalAmount = explicitMult;
        finalUnit = '';
      }

      items.push({
        name: productName,
        amount: finalAmount,
        unit: finalUnit,
        _hasEmbeddedPack: hasEmbeddedPack,
        _hasExplicitAmount: finalAmount !== null,
        _hasExplicitUnit: Boolean(finalUnit)
      });
      pageItemCount += 1;
    }
  }

  // Finale Bewertung: Lebensmittel-Check + offene Rückfragen (ohne Preis-/Beleg-Metadaten!)
  return items.map((entry) => {
    const isKnownFood = isRecognizedFoodName(entry.name);
    const needsAmount = entry.amount === null || !(Number(entry.amount) > 0);
    const needsUnit = !entry.unit;
    const hasPossibleBrand = isKnownFood && hasUnrecognizedBrandWord(entry.name);
    const needsNameCheck = hasAbbreviatedName(entry.name) || hasPossibleBrand;
    const base = {
      name: entry.name,
      amount: needsAmount ? null : entry.amount,
      unit: needsUnit ? '' : entry.unit,
      isKnownFood,
      needsAmount,
      needsUnit,
      hasPossibleBrand,
      needsNameCheck
    };
    const questions = buildItemQuestions(base);
    return {
      ...base,
      needsConfirmation: questions.length > 0,
      questions
    };
  });
}

/**
 * Liest eine Bild-Datei (Kamera oder Fotomediathek) als Data-URL ein.
 */
export function readImageFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('Keine Datei gewählt'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Foto konnte nicht gelesen werden'));
    reader.readAsDataURL(file);
  });
}

/**
 * Optimiert ein Kassenbeleg-Foto lokal im Browser für maximale OCR-Genauigkeit.
 */
export function preprocessReceiptImage(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const srcW = img.naturalWidth || img.width;
        const srcH = img.naturalHeight || img.height;

        let scale = 1;
        if (srcW > 1800) scale = 1800 / srcW;
        else if (srcW < 1100 && srcW > 200) scale = Math.min(2.2, 1400 / srcW);

        if (srcH * scale > 4200) {
          scale = 4200 / srcH;
        }

        const w = Math.max(1, Math.round(srcW * scale));
        const h = Math.max(1, Math.round(srcH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        const bgW = Math.max(16, Math.round(w / 28));
        const bgH = Math.max(16, Math.round(h / 28));
        const small = document.createElement('canvas');
        small.width = bgW;
        small.height = bgH;
        const sctx = small.getContext('2d');
        sctx.imageSmoothingEnabled = true;
        sctx.drawImage(canvas, 0, 0, bgW, bgH);

        const bgCanvas = document.createElement('canvas');
        bgCanvas.width = w;
        bgCanvas.height = h;
        const bgCtx = bgCanvas.getContext('2d', { willReadFrequently: true });
        bgCtx.imageSmoothingEnabled = true;
        bgCtx.drawImage(small, 0, 0, w, h);

        const fgData = ctx.getImageData(0, 0, w, h);
        const bgData = bgCtx.getImageData(0, 0, w, h);
        const d = fgData.data;
        const b = bgData.data;

        for (let i = 0; i < d.length; i += 4) {
          const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          const bgGray = Math.max(45, 0.299 * b[i] + 0.587 * b[i + 1] + 0.114 * b[i + 2]);
          let norm = (gray / bgGray) * 245;
          norm = (norm - 170) * 1.85 + 175;
          if (norm < 0) norm = 0;
          else if (norm > 255) norm = 255;
          d[i] = d[i + 1] = d[i + 2] = norm;
        }
        ctx.putImageData(fgData, 0, 0);
        resolve({ dataUrl: canvas.toDataURL('image/jpeg', 0.92), width: w, height: h });
      } catch {
        resolve({ dataUrl, width: img.naturalWidth || 1000, height: img.naturalHeight || 1000 });
      }
    };
    img.onerror = () => resolve({ dataUrl, width: 1000, height: 1000 });
    img.src = dataUrl;
  });
}

function loadTesseractScript() {
  if (typeof window !== 'undefined' && window.Tesseract) {
    return Promise.resolve(window.Tesseract);
  }
  if (tesseractLoadPromise) return tesseractLoadPromise;

  tesseractLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = TESSERACT_CDN;
    script.async = true;
    script.onload = () => {
      if (window.Tesseract) resolve(window.Tesseract);
      else {
        tesseractLoadPromise = null;
        reject(new Error('Texterkennung konnte nicht initialisiert werden'));
      }
    };
    script.onerror = () => {
      tesseractLoadPromise = null;
      reject(new Error('Texterkennung benötigt beim ersten Start eine Internetverbindung'));
    };
    document.head.appendChild(script);
  });

  return tesseractLoadPromise;
}

function translateOcrStatus(status) {
  const s = String(status || '').toLowerCase();
  if (s.includes('loading tesseract')) return 'Texterkennung wird vorbereitet';
  if (s.includes('loading language')) return 'Deutsches Sprachmodell wird geladen';
  if (s.includes('initializing')) return 'Texterkennung wird gestartet';
  if (s.includes('recognizing text')) return 'Kassenbeleg wird ausgelesen';
  return 'Foto wird analysiert';
}

function reconstructReceiptLines(data) {
  const words = data && Array.isArray(data.words) ? data.words : [];
  if (words.length < 3) {
    return data && data.text ? String(data.text) : '';
  }

  const cleanWords = words
    .filter((w) => w && w.text && w.text.trim() && w.bbox)
    .map((w) => ({
      text: w.text.trim(),
      x0: Number(w.bbox.x0 || 0),
      x1: Number(w.bbox.x1 || 0),
      y0: Number(w.bbox.y0 || 0),
      y1: Number(w.bbox.y1 || 0),
      yMid: (Number(w.bbox.y0 || 0) + Number(w.bbox.y1 || 0)) / 2,
      h: Math.max(8, Number(w.bbox.y1 || 0) - Number(w.bbox.y0 || 0))
    }))
    .sort((a, b) => a.yMid - b.yMid || a.x0 - b.x0);

  if (cleanWords.length === 0) return data && data.text ? String(data.text) : '';

  const rows = [];
  for (const word of cleanWords) {
    let matchedRow = null;
    for (let i = rows.length - 1; i >= Math.max(0, rows.length - 4); i--) {
      const row = rows[i];
      const tol = Math.max(row.avgH, word.h) * 0.55;
      if (Math.abs(word.yMid - row.avgY) <= tol) {
        matchedRow = row;
        break;
      }
    }
    if (matchedRow) {
      matchedRow.words.push(word);
      const n = matchedRow.words.length;
      matchedRow.avgY = matchedRow.avgY + (word.yMid - matchedRow.avgY) / n;
      matchedRow.avgH = matchedRow.avgH + (word.h - matchedRow.avgH) / n;
    } else {
      rows.push({ avgY: word.yMid, avgH: word.h, words: [word] });
    }
  }

  return rows
    .sort((a, b) => a.avgY - b.avgY)
    .map((row) =>
      row.words
        .sort((a, b) => a.x0 - b.x0)
        .map((w) => w.text)
        .join(' ')
    )
    .join('\n');
}

/**
 * Liest ein oder mehrere Kassenbeleg-Fotos lokal mit Tesseract.js aus
 * und liefert strukturierte Lebensmittel-Kandidaten (inkl. Rückfrage-Hinweisen).
 */
export async function recognizeReceiptFromImages(dataUrls, onProgress) {
  const list = Array.isArray(dataUrls) ? dataUrls.filter(Boolean) : [];
  if (list.length === 0) {
    throw new Error('Kein Foto zum Auslesen vorhanden');
  }

  const report = (pct, label) => {
    if (typeof onProgress === 'function') {
      onProgress({ progress: Math.max(0, Math.min(100, Math.round(pct))), label });
    }
  };

  report(5, 'Lokale Texterkennung wird vorbereitet...');
  const Tesseract = await loadTesseractScript();

  const total = list.length;
  let currentIdx = 0;

  const worker = await Tesseract.createWorker('deu', 1, {
    logger: (m) => {
      if (!m) return;
      const p = typeof m.progress === 'number' ? m.progress : 0;
      const label = translateOcrStatus(m.status);
      if (m.status === 'recognizing text') {
        const overall = ((currentIdx + p) / total) * 82 + 15;
        report(
          overall,
          total > 1
            ? `${label} (Foto ${currentIdx + 1}/${total}) — ${Math.round(p * 100)} %`
            : `${label} — ${Math.round(p * 100)} %`
        );
      } else {
        report(Math.min(14, 5 + p * 9), `${label}...`);
      }
    }
  });

  try {
    if (typeof worker.setParameters === 'function') {
      await worker.setParameters({
        tessedit_pageseg_mode: '6',
        preserve_interword_spaces: '1'
      });
    }

    const pageTexts = [];
    for (let i = 0; i < total; i++) {
      currentIdx = i;
      report(12 + (i / total) * 4, `Foto ${i + 1}/${total} wird optimiert...`);
      const prepared = await preprocessReceiptImage(list[i]);
      const result = await worker.recognize(prepared.dataUrl);
      const data = result && result.data ? result.data : null;
      const text = reconstructReceiptLines(data) || (data && data.text ? String(data.text) : '');
      if (text.trim()) pageTexts.push(text.trim());
    }

    report(100, 'Kassenbeleg ausgelesen');
    const rawText = pageTexts.join('\n---PAGE---\n');
    const items = parseReceiptText(rawText);
    return { items, rawText };
  } finally {
    try {
      await worker.terminate();
    } catch {
      // ignore
    }
  }
}
