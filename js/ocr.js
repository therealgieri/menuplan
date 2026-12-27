/**
 * Verbesserte Texterkennung für eigene Rezepte (Kochbuchseiten & Fotos):
 * 1. Lokal & kostenlos im Browser mit Tesseract.js (Deutsch):
 *    - Adaptive Schatten-/Beleuchtungskorrektur (entfernt Buchfalz-Schatten)
 *    - 2-Spalten-Layout-Erkennung anhand von Bounding-Boxes (z. B. Tiptopf / Betty Bossi)
 *    - OCR-Typo-Korrektur für Mengenangaben (l00 g -> 100 g, 2 El -> 2 EL, Brüche)
 * 2. Optional mit eigenem Google Gemini API-Key in den Einstellungen:
 *    - Strukturierte KI-Vision-Erkennung (höchste Genauigkeit, inkl. Handschrift)
 *    - Automatischer Fallback auf lokales OCR bei Offline/API-Fehler
 */

const TESSERACT_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash'];

let tesseractLoadPromise = null;

function cleanChText(text) {
  return String(text || '')
    .replace(/ß/g, 'ss')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[•▪◦●■◆·∙]/g, ' ')
    .replace(/[«»„“”]/g, '"')
    .replace(/\u00a0/g, ' ');
}

/**
 * Korrigiert typische Tesseract-Verwechslungen in deutschen Mengenangaben & Einheiten.
 */
export function fixOcrTypos(line) {
  let s = String(line || '').trim();
  // Führende OCR-Fehler wie "l00 g", "I50 g", "|00 g", "40O g", "20o ml", "l EL", "l/2"
  s = s.replace(/^[lI|](\d{1,3})\b/g, '1$1');
  s = s.replace(/\b(\d{1,3})[Oo]\b(?=\s*(?:g|kg|ml|dl|cl|l|EL|TL|Min|°C))/gi, '$10');
  s = s.replace(/\b(\d)[Oo]{2}\b(?=\s*(?:g|ml))/gi, '$100');
  s = s.replace(/^[lI|]\s*\/\s*([234])\b/g, '1/$1');
  s = s.replace(/^[lI|]\s+(EL|TL|dl|ml|kg|g|Bund|Dose|Stk\.?|Stück|Zehe|Zehen|Zwiebel|Knoblauch|Prise|Pack|Päckli)\b/i, '1 $1');
  // Einheiten-Normalisierung (z. B. "2 dI" -> "2 dl", "2 El" -> "2 EL", "1 Tl" -> "1 TL")
  s = s.replace(/(\d+(?:[.,]\d+)?)\s*d[I1|]\b/g, '$1 dl');
  s = s.replace(/(\d+(?:[.,]\d+)?)\s*m[I1|]\b/g, '$1 ml');
  s = s.replace(/(\d+(?:[.,]\d+)?)\s*E[l1|]\b/g, '$1 EL');
  s = s.replace(/(\d+(?:[.,]\d+)?)\s*T[l1|]\b/g, '$1 TL');
  s = s.replace(/[|_~]+/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

function normalizeFractions(line) {
  return String(line || '')
    .replace(/(\d+)\s*½/g, '$1.5')
    .replace(/(\d+)\s*¼/g, '$1.25')
    .replace(/(\d+)\s*¾/g, '$1.75')
    .replace(/½/g, '0.5')
    .replace(/¼/g, '0.25')
    .replace(/¾/g, '0.75')
    .replace(/⅓/g, '0.3')
    .replace(/⅔/g, '0.7')
    .replace(/\b(\d+)\s+1\s*\/\s*2\b/g, '$1.5')
    .replace(/\b1\s*\/\s*2\b/g, '0.5')
    .replace(/\b1\s*\/\s*4\b/g, '0.25')
    .replace(/\b3\s*\/\s*4\b/g, '0.75');
}

/**
 * Rekonstruiert saubere Lesereihenfolge aus Tesseract-Zeilen inkl. 2-Spalten-Erkennung
 * (z. B. linke Spalte Zutaten, rechte Spalte Zubereitung wie in Schweizer Kochbüchern).
 */
export function reconstructColumnText(lines, pageWidth = 1000) {
  const valid = (Array.isArray(lines) ? lines : [])
    .filter((l) => {
      if (!l || !l.text) return false;
      const t = cleanChText(l.text).trim();
      if (!t || !/[a-zA-ZäöüÄÖÜ0-9]/.test(t)) return false;
      if (typeof l.confidence === 'number' && l.confidence < 22 && t.length < 6) return false;
      return true;
    })
    .map((l) => ({
      text: cleanChText(l.text).trim(),
      x0: Number(l.bbox?.x0 || 0),
      y0: Number(l.bbox?.y0 || 0),
      x1: Number(l.bbox?.x1 || 0),
      y1: Number(l.bbox?.y1 || 0)
    }));

  if (valid.length < 6 || !pageWidth || pageWidth < 200) {
    return valid
      .sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)
      .map((l) => l.text)
      .join('\n');
  }

  // Suche nach einem klaren vertikalen Spalten-Trenner zwischen 30 % und 62 % der Seitenbreite
  let bestSplit = null;
  let bestScore = 0;

  for (let pct = 30; pct <= 62; pct += 2) {
    const splitX = (pageWidth * pct) / 100;
    let leftCount = 0;
    let rightCount = 0;
    let crossCount = 0;
    const leftYs = [];
    const rightYs = [];

    for (const l of valid) {
      if (l.x1 <= splitX + pageWidth * 0.015) {
        leftCount += 1;
        leftYs.push(l.y0);
      } else if (l.x0 >= splitX - pageWidth * 0.015) {
        rightCount += 1;
        rightYs.push(l.y0);
      } else {
        crossCount += 1;
      }
    }

    if (leftCount >= 3 && rightCount >= 3) {
      // Prüfe vertikale Überlappung (echte Nebeneinander-Spalten!)
      const minL = Math.min(...leftYs);
      const maxL = Math.max(...leftYs);
      const minR = Math.min(...rightYs);
      const maxR = Math.max(...rightYs);
      const overlap = Math.min(maxL, maxR) - Math.max(minL, minR);
      if (overlap > 40) {
        const score = Math.min(leftCount, rightCount) * 3 - crossCount * 1.5;
        if (score > bestScore) {
          bestScore = score;
          bestSplit = splitX;
        }
      }
    }
  }

  if (bestSplit === null || bestScore < 6) {
    return valid
      .sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)
      .map((l) => l.text)
      .join('\n');
  }

  const headerLines = [];
  const leftCol = [];
  const rightCol = [];
  const footerLines = [];

  const colCandidatesY = valid
    .filter((l) => l.x1 <= bestSplit + pageWidth * 0.015 || l.x0 >= bestSplit - pageWidth * 0.015)
    .map((l) => l.y0);
  const colStartY = colCandidatesY.length > 0 ? Math.min(...colCandidatesY) : 0;
  const colEndY = colCandidatesY.length > 0 ? Math.max(...colCandidatesY) : Infinity;

  for (const l of valid) {
    const isLeft = l.x1 <= bestSplit + pageWidth * 0.015;
    const isRight = l.x0 >= bestSplit - pageWidth * 0.015;
    if (!isLeft && !isRight) {
      if (l.y0 <= colStartY + 25) headerLines.push(l);
      else if (l.y0 >= colEndY - 10) footerLines.push(l);
      else rightCol.push(l);
    } else if (isLeft) {
      leftCol.push(l);
    } else {
      rightCol.push(l);
    }
  }

  const sortByY = (arr) => arr.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0).map((l) => l.text);
  const blocks = [];
  if (headerLines.length > 0) blocks.push(sortByY(headerLines).join('\n'));
  if (leftCol.length > 0) blocks.push(sortByY(leftCol).join('\n'));
  if (rightCol.length > 0) blocks.push(sortByY(rightCol).join('\n'));
  if (footerLines.length > 0) blocks.push(sortByY(footerLines).join('\n'));

  return blocks.join('\n\n');
}

const INGREDIENT_HEADING_RE = /^(zutaten|einkaufsliste|man braucht|für die zutaten|zutatenliste)\b/i;
const STEP_HEADING_RE = /^(zubereitung|anleitung|vorgehen|herstellung|so geht'?s|und so wird'?s gemacht|schritte|zubereiten)\b/i;
const SUB_INGREDIENT_HEADING_RE = /^für\s+(die|den|das)\s+[a-zäöü]{3,}/i;

const QTY_LINE_RE =
  /^(?:ca\.?\s*)?(?:(\d+(?:[.,]\d+)?(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?)\s*(kg|g|gr\.?|ml|dl|cl|l|EL|TL|Esslöffel|Teelöffel|Stk\.?|Stück|Zehen?|Bund|Dose|Dosen|Pack|Päckli|Beutel|Scheiben?|Zweige?|Stangen?|Prisen?|Kopf|Blatt|Blätter|Tassen?)?\s+[A-ZÄÖÜa-zäöü]|(?:wenig|etwas|nach bedarf|reichlich|je\s+\d+)\s+[A-ZÄÖÜa-zäöü])/i;

const COOKING_VERBS_RE =
  /\b(hacken|schneiden|würfeln|dünsten|andünsten|braten|anbraten|kochen|köcheln|aufkochen|backen|vorheizen|mischen|vermengen|rühren|unterrühren|würzen|abschmecken|servieren|anrichten|geben|beigeben|dazugeben|zufügen|ablöschen|pürieren|erhitzen|dämpfen|schälen|reiben|waschen|abgiessen|abtropfen|bestreuen|beträufeln|verteilen|erwärmen|schmoren|rösten|ziehen lassen|belegen|wenden|auswallen|füllen|legen|stellen)\b/i;

function looksLikeIngredientLine(line) {
  const s = fixOcrTypos(normalizeFractions(line));
  if (!s || s.length < 3 || s.length > 88) return false;
  if (/[.!?]$/.test(s) && COOKING_VERBS_RE.test(s) && s.split(/\s+/).length >= 6) {
    return false;
  }
  if (QTY_LINE_RE.test(s)) return true;
  if (/^(salz|pfeffer|muskat|paprika|olivenöl|rapsöl|bratbutter|butter|öl|kräuter|petersilie|schnittlauch|basilikum|curry|bouillon)\b/i.test(s) && s.length <= 44) {
    return true;
  }
  return false;
}

function normalizeIngredientLine(line) {
  let s = fixOcrTypos(normalizeFractions(line))
    .replace(/^[-–—*+]\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
  s = s
    .replace(/^(\d+(?:[.,]\d+)?)\s*gr\.?\b/i, '$1 g')
    .replace(/^(\d+(?:[.,]\d+)?)\s*esslöffel\b/i, '$1 EL')
    .replace(/^(\d+(?:[.,]\d+)?)\s*teelöffel\b/i, '$1 TL')
    .replace(/^(\d+(?:[.,]\d+)?)\s*stück\b/i, '$1 Stk.')
    .replace(/^(\d+(?:[.,]\d+)?)\s*stk\b\.?/i, '$1 Stk.')
    .replace(/^(\d+(?:[.,]\d+)?)\s*dl\b/i, '$1 dl')
    .replace(/^(\d+(?:[.,]\d+)?)\s*ml\b/i, '$1 ml')
    .replace(/^(\d+(?:[.,]\d+)?)\s*kg\b/i, '$1 kg')
    .replace(/^(\d+(?:[.,]\d+)?)\s*g\b/i, '$1 g')
    .replace(/^(\d+(?:[.,]\d+)?)\s*el\b/i, '$1 EL')
    .replace(/^(\d+(?:[.,]\d+)?)\s*tl\b/i, '$1 TL');
  return s;
}

function mergeWrappedSteps(lines) {
  const steps = [];
  let buffer = '';

  const flush = () => {
    const clean = buffer.replace(/\s+/g, ' ').trim();
    if (clean.length >= 6) steps.push(clean);
    buffer = '';
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flush();
      continue;
    }

    const numbered = line.match(/^(?:schritt\s*)?(\d+)[.)]\s*(.+)$/i);
    if (numbered) {
      flush();
      buffer = numbered[2].trim();
      continue;
    }

    if (!buffer) {
      buffer = line;
      continue;
    }

    if (/[a-zäöü]-$/.test(buffer) && /^[a-zäöü]/.test(line)) {
      buffer = buffer.slice(0, -1) + line;
      continue;
    }

    if (/[.!?]$/.test(buffer) && /^[A-ZÄÖÜ]/.test(line) && buffer.length >= 36) {
      flush();
      buffer = line;
    } else {
      buffer = `${buffer} ${line}`;
    }
  }
  flush();
  return steps;
}

function extractPortions(text) {
  const m =
    text.match(/(?:für|ergibt|zutaten\s+für)\s+(\d{1,2})\s*(?:personen|pers\.?|portionen|port\.?)/i) ||
    text.match(/\b(\d{1,2})\s*(?:personen|pers\.?|portionen|port\.?)\b/i);
  if (m) {
    const n = parseInt(m[1], 10);
    if (n >= 1 && n <= 12) return n;
  }
  return null;
}

function extractPrepMinutes(text) {
  const hm = text.match(/(\d+)\s*(?:std\.?|stunden?|h)\s*(?:(\d{1,2})\s*(?:min\.?|minuten?))?/i);
  if (hm) {
    const mins = parseInt(hm[1], 10) * 60 + (hm[2] ? parseInt(hm[2], 10) : 0);
    if (mins >= 10 && mins <= 300) return mins;
  }
  const mm = text.match(/(?:ca\.?\s*)?(\d{1,3})\s*(?:min\.?|minuten?)\b/i);
  if (mm) {
    const mins = parseInt(mm[1], 10);
    if (mins >= 5 && mins <= 300) return mins;
  }
  return null;
}

function inferMetadataFromOcr(title, ingredientLines, steps, prepMinutes) {
  const hay = `${title} ${ingredientLines.join(' ')} ${steps.join(' ')}`.toLowerCase();
  const hasMeat = /\b(poulet|huhn|hähnchen|rind|kalb|schwein|lamm|hackfleisch|speck|schinken|wurst|fleisch|ente|wild|geschnetzeltes|schnitzel|bratwurst)\b/i.test(hay);
  const hasFish = /\b(lachs|dorsch|forelle|fisch|thunfisch|crevetten|garnelen|zander|saibling|egli|kabeljau|scampi|muschel)\b/i.test(hay);
  const dairyEgg = /\b(ei|eier|milch|rahm|sahne|butter|käse|parmesan|gruyère|mozzarella|feta|ricotta|quark|joghurt|crème fraîche|mascarpone)\b/i.test(hay);
  const categories = [];

  if (hasMeat || hasFish) {
    if (hasMeat) categories.push('fleisch');
    if (hasFish) categories.push('fisch');
    categories.push('proteinreich');
  } else {
    categories.push('vegetarisch');
    if (!dairyEgg && ingredientLines.length >= 2) {
      categories.push('vegan');
    }
    if (/\b(tofu|linsen|kichererbsen|bohnen|eier|quark|feta|cottage|käse|quinoa)\b/i.test(hay)) {
      categories.push('proteinreich');
    }
  }
  if (prepMinutes && prepMinutes <= 30) {
    categories.push('schnell');
  }

  const appliances = [];
  if (/\b(backofen|ofen|grad|°c|umluft|gratinieren|überbacken|backen|blech)\b/i.test(hay)) {
    appliances.push('backofen');
  }
  if (/\b(airfryer|heissluftfritteuse)\b/i.test(hay)) appliances.push('airfryer');
  if (/\b(steamer|dampfgarer|dämpfen)\b/i.test(hay)) appliances.push('steamer');
  if (/\b(stabmixer|pürieren|mixer|blender)\b/i.test(hay)) appliances.push('stabmixer');
  if (/\b(grill|grillieren)\b/i.test(hay)) appliances.push('grill');
  if (/\b(mikrowelle)\b/i.test(hay)) appliances.push('mikrowelle');
  if (/\b(thermomix)\b/i.test(hay)) appliances.push('thermomix');
  if (
    appliances.length === 0 ||
    /\b(pfanne|topf|kochen|köcheln|anbraten|dünsten|erhitzen|herd)\b/i.test(hay)
  ) {
    if (!appliances.includes('kochherd')) appliances.unshift('kochherd');
  }

  return { categories, appliances };
}

/**
 * Parst rohen OCR-Text (z. B. einer abfotografierten Kochbuchseite) in strukturierte
 * Rezept-Felder: Titel, Basis-Portionen, Zeit, Zutaten mit Mengen und Zubereitungsschritte.
 */
export function parseRecipeFromOcrText(rawText) {
  const cleaned = cleanChText(rawText);
  const rawLines = cleaned.split('\n').map((l) => l.replace(/\s+/g, ' ').trim());
  const nonEmpty = rawLines.filter(Boolean);

  const basePortions = extractPortions(cleaned);
  const prepMinutes = extractPrepMinutes(cleaned);

  let title = '';
  const ingredientLines = [];
  const stepRawLines = [];
  let section = 'header'; // 'header' | 'ingredients' | 'steps'

  for (const rawLine of rawLines) {
    if (!rawLine) {
      if (section === 'steps') stepRawLines.push('');
      continue;
    }

    const line = fixOcrTypos(rawLine);
    if (!line || /^\d{1,3}$/.test(line)) {
      // Isolierte Seitenzahlen überspringen
      continue;
    }

    const isMetaOnly =
      (/^(?:für\s+)?\d{1,2}\s*(?:personen|pers\.?|portionen|port\.?)\b/i.test(line) && line.length <= 55) ||
      /^(?:zubereitungszeit|zeit|dauer|aktiv|gesamt|ca\.?)\s*:?\s*\d+\s*(?:min|std|h)/i.test(line) ||
      /^seite\s+\d+$/i.test(line);

    if (INGREDIENT_HEADING_RE.test(line)) {
      section = 'ingredients';
      const rest = line.replace(INGREDIENT_HEADING_RE, '').replace(/^[:\s-]+/, '').trim();
      if (rest && looksLikeIngredientLine(rest)) {
        ingredientLines.push(normalizeIngredientLine(rest));
      }
      continue;
    }

    if (STEP_HEADING_RE.test(line)) {
      section = 'steps';
      const rest = line.replace(STEP_HEADING_RE, '').replace(/^[:\s-]+/, '').trim();
      if (rest && rest.length >= 6) {
        stepRawLines.push(rest);
      }
      continue;
    }

    if (isMetaOnly) {
      if (section === 'header' && /zutaten/i.test(line)) {
        section = 'ingredients';
      }
      continue;
    }

    if (section === 'header') {
      if (looksLikeIngredientLine(line)) {
        section = 'ingredients';
        ingredientLines.push(normalizeIngredientLine(line));
        continue;
      }
      if (!title && line.length >= 3 && line.length <= 85) {
        title = line.replace(/^[-–—:|]+|[-–—:|]+$/g, '').trim();
        continue;
      }
      if (COOKING_VERBS_RE.test(line) && line.length >= 32) {
        section = 'steps';
        stepRawLines.push(line);
        continue;
      }
      if (title && title.length < 28 && line.length <= 45 && !SUB_INGREDIENT_HEADING_RE.test(line)) {
        title = `${title} ${line}`.trim();
        continue;
      }
      continue;
    }

    if (section === 'ingredients') {
      if (SUB_INGREDIENT_HEADING_RE.test(line) && line.length <= 45) {
        continue;
      }
      const startsStepNumber = /^(?:schritt\s*)?\d+[.)]\s+[A-ZÄÖÜ]/i.test(line) && COOKING_VERBS_RE.test(line);
      const isLongProse = line.length > 62 && COOKING_VERBS_RE.test(line);
      const isSentenceWithVerb = /[.!?]$/.test(line) && COOKING_VERBS_RE.test(line) && line.split(/\s+/).length >= 5;
      if (startsStepNumber || isLongProse || isSentenceWithVerb) {
        section = 'steps';
        stepRawLines.push(line);
        continue;
      }
      if (looksLikeIngredientLine(line) || (line.length <= 52 && !COOKING_VERBS_RE.test(line))) {
        ingredientLines.push(normalizeIngredientLine(line));
      } else {
        section = 'steps';
        stepRawLines.push(line);
      }
      continue;
    }

    if (section === 'steps') {
      // Falls auf Seite 2 plötzlich ein neuer Zutatenblock beginnt, nur erkennen wenn explizit Zutaten-Heading kam
      stepRawLines.push(line);
    }
  }

  if (!title && nonEmpty.length > 0) {
    title = fixOcrTypos(nonEmpty[0]).slice(0, 64);
  }

  const steps = mergeWrappedSteps(stepRawLines);
  const { categories, appliances } = inferMetadataFromOcr(
    title,
    ingredientLines,
    steps,
    prepMinutes
  );

  return {
    title,
    basePortions: basePortions || 2,
    prepMinutes: prepMinutes || 30,
    ingredientsText: ingredientLines.join('\n'),
    ingredientLines,
    steps,
    stepsText: steps.join('\n'),
    categories,
    appliances,
    rawText: cleaned.trim(),
    engine: 'local'
  };
}

function loadTesseractScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Kein Browser-Kontext für OCR verfügbar'));
  }
  if (window.Tesseract && typeof window.Tesseract.createWorker === 'function') {
    return Promise.resolve(window.Tesseract);
  }
  if (tesseractLoadPromise) return tesseractLoadPromise;

  tesseractLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = TESSERACT_CDN;
    script.async = true;
    script.onload = () => {
      if (window.Tesseract) resolve(window.Tesseract);
      else reject(new Error('Tesseract.js konnte nicht initialisiert werden'));
    };
    script.onerror = () => {
      tesseractLoadPromise = null;
      reject(new Error('Texterkennung konnte nicht geladen werden (Internetverbindung für ersten Start prüfen)'));
    };
    document.head.appendChild(script);
  });

  return tesseractLoadPromise;
}

/**
 * Adaptive Beleuchtungs- & Schattenkorrektur für Kochbuchfotos:
 * Berechnet eine weiche lokale Hintergrund-Helligkeitskarte und normalisiert jeden Pixel dagegen,
 * sodass Buchfalz-Schatten und gelbliches Papier zu sauberem Schwarz-auf-Weiss werden.
 */
function preprocessImageForOcr(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const srcW = img.naturalWidth || img.width;
        const srcH = img.naturalHeight || img.height;
        const maxEdge = 2200;
        const minTarget = 1400;
        const longest = Math.max(srcW, srcH);
        let scale = 1;
        if (longest > maxEdge) scale = maxEdge / longest;
        else if (longest < minTarget && longest > 300) scale = Math.min(2, minTarget / longest);

        const w = Math.max(1, Math.round(srcW * scale));
        const h = Math.max(1, Math.round(srcH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        // 1. Lokale Hintergrund-Schätzung (stark herunterskaliert -> weicher Schatten-Ausgleich)
        const bgW = Math.max(16, Math.round(w / 32));
        const bgH = Math.max(16, Math.round(h / 32));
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
          // Schatten normalisieren: Papier wird ~245, Tinte bleibt tiefdunkel
          let norm = (gray / bgGray) * 245;
          // Sanfter S-Kontrast für gestochen scharfe Buchstaben
          norm = (norm - 165) * 1.65 + 170;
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

function translateStatus(status) {
  const s = String(status || '').toLowerCase();
  if (s.includes('loading tesseract')) return 'Texterkennung wird vorbereitet';
  if (s.includes('loading language')) return 'Deutsches Sprachmodell wird geladen';
  if (s.includes('initializing')) return 'Texterkennung wird gestartet';
  if (s.includes('recognizing text')) return 'Rezepttext wird erkannt';
  return 'Foto wird analysiert';
}

/**
 * Optionale KI-Vision-Erkennung via Google Gemini API (mit eigenem API-Key aus den Einstellungen).
 */
export async function recognizeRecipeWithGemini(photos, apiKey, onProgress) {
  const key = String(apiKey || '').trim();
  if (!key) throw new Error('Kein Gemini API-Key hinterlegt');

  const report = (pct, label) => {
    if (typeof onProgress === 'function') {
      onProgress({ progress: Math.max(0, Math.min(100, Math.round(pct))), label });
    }
  };

  report(18, 'KI-Texterkennung (Gemini) analysiert Foto...');

  const parts = [
    {
      text:
        'Extrahiere das Rezept aus diesen Kochbuch-Fotos als reines JSON-Objekt auf Schweizerdeutsch/Hochdeutsch (IMMER ss statt Eszett). ' +
        'Antworte ausschliesslich mit diesem JSON-Format:\n' +
        '{\n' +
        '  "title": "Rezepttitel",\n' +
        '  "basePortions": 4,\n' +
        '  "prepMinutes": 30,\n' +
        '  "ingredients": ["400 g Spaghetti", "2 EL Olivenöl"],\n' +
        '  "steps": ["Klarer Schritt 1.", "Klarer Schritt 2."],\n' +
        '  "categories": ["vegetarisch", "schnell"],\n' +
        '  "appliances": ["kochherd", "backofen"]\n' +
        '}\n' +
        'Erlaubte categories: fleisch, fisch, vegetarisch, gesund, schnell, proteinreich, vegan, lowcarb, gourmet. ' +
        'Erlaubte appliances: kochherd, backofen, steamer, airfryer, thermomix, stabmixer, reiskocher, mikrowelle, grill. ' +
        'Normalisiere Brüche wie 1/2 auf 0.5 und trenne jede Zutat mit Menge und Einheit als eigene Zeile.'
    }
  ];

  for (const photo of photos) {
    const match = String(photo.dataUrl || '').match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (!match) continue;
    parts.push({
      inline_data: {
        mime_type: match[1],
        data: match[2]
      }
    });
  }

  let lastError = null;
  for (const model of GEMINI_MODELS) {
    try {
      report(48, `KI-Texterkennung (${model}) liest Zutaten & Anleitung...`);
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: 'application/json'
            }
          })
        }
      );

      if (!res.ok) {
        lastError = new Error(`Gemini API Fehler (${res.status})`);
        continue;
      }

      const payload = await res.json();
      const textOut = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const jsonMatch = textOut.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        lastError = new Error('KI-Antwort konnte nicht geparst werden');
        continue;
      }

      const parsed = JSON.parse(jsonMatch[0]);
      const ingredientLines = (Array.isArray(parsed.ingredients) ? parsed.ingredients : [])
        .map((x) => normalizeIngredientLine(cleanChText(x)))
        .filter(Boolean);
      const steps = (Array.isArray(parsed.steps) ? parsed.steps : [])
        .map((x) => cleanChText(x).trim())
        .filter(Boolean);
      const title = cleanChText(parsed.title || '').trim();
      const basePortions = Math.max(1, Math.min(12, Math.round(Number(parsed.basePortions) || 2)));
      const prepMinutes = Math.max(5, Math.min(300, Math.round(Number(parsed.prepMinutes) || 30)));
      const fallbackMeta = inferMetadataFromOcr(title, ingredientLines, steps, prepMinutes);

      const validCats = new Set(['fleisch', 'fisch', 'vegetarisch', 'gesund', 'schnell', 'proteinreich', 'vegan', 'lowcarb', 'gourmet']);
      const validApps = new Set(['kochherd', 'backofen', 'steamer', 'airfryer', 'thermomix', 'stabmixer', 'reiskocher', 'mikrowelle', 'grill']);
      const categories = (Array.isArray(parsed.categories) ? parsed.categories : []).filter((c) => validCats.has(c));
      const appliances = (Array.isArray(parsed.appliances) ? parsed.appliances : []).filter((a) => validApps.has(a));

      report(100, 'KI-Texterkennung abgeschlossen');
      return {
        title,
        basePortions,
        prepMinutes,
        ingredientsText: ingredientLines.join('\n'),
        ingredientLines,
        steps,
        stepsText: steps.join('\n'),
        categories: categories.length > 0 ? categories : fallbackMeta.categories,
        appliances: appliances.length > 0 ? appliances : fallbackMeta.appliances,
        rawText: `${title}\n\nZutaten:\n${ingredientLines.join('\n')}\n\nZubereitung:\n${steps.join('\n')}`,
        engine: 'gemini'
      };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('Gemini API nicht erreichbar');
}

/**
 * Führt Texterkennung auf einem oder mehreren Rezept-Fotos aus:
 * - Mit Gemini API-Key: KI-Vision (Fallback auf lokal bei Fehler)
 * - Ohne Key: verbessertes lokales Tesseract.js OCR (Schatten-Ausgleich + 2-Spalten-Erkennung)
 */
export async function recognizeRecipeFromPhotos(photos, onProgress, options = {}) {
  const list = Array.isArray(photos) ? photos.filter((p) => p && p.dataUrl) : [];
  if (list.length === 0) {
    throw new Error('Keine Fotos für die Texterkennung vorhanden');
  }

  const report = (pct, label) => {
    if (typeof onProgress === 'function') {
      onProgress({ progress: Math.max(0, Math.min(100, Math.round(pct))), label });
    }
  };

  const apiKey = String(options.geminiApiKey || '').trim();
  if (apiKey) {
    try {
      return await recognizeRecipeWithGemini(list, apiKey, onProgress);
    } catch {
      report(8, 'Gemini nicht erreichbar — wechsle auf lokale Texterkennung...');
    }
  }

  report(5, 'Lokale Texterkennung wird geladen...');
  const Tesseract = await loadTesseractScript();

  const total = list.length;
  let currentIdx = 0;

  const worker = await Tesseract.createWorker('deu', 1, {
    logger: (m) => {
      if (!m) return;
      const p = typeof m.progress === 'number' ? m.progress : 0;
      const label = translateStatus(m.status);
      if (m.status === 'recognizing text') {
        const overall = ((currentIdx + p) / total) * 84 + 14;
        report(
          overall,
          total > 1
            ? `${label} (Seite ${currentIdx + 1}/${total}) — ${Math.round(p * 100)} %`
            : `${label} — ${Math.round(p * 100)} %`
        );
      } else {
        report(Math.min(14, 5 + p * 9), `${label}...`);
      }
    }
  });

  try {
    const pageTexts = [];
    for (let i = 0; i < total; i++) {
      currentIdx = i;
      report(12 + (i / total) * 4, `Bild ${i + 1}/${total} wird optimiert (Schatten-Ausgleich)...`);
      const prepared = await preprocessImageForOcr(list[i].dataUrl);
      const result = await worker.recognize(prepared.dataUrl);
      const tLines = result && result.data && Array.isArray(result.data.lines) ? result.data.lines : [];
      const reconstructed =
        tLines.length >= 6
          ? reconstructColumnText(tLines, prepared.width)
          : (result && result.data && result.data.text ? result.data.text : '');
      if (reconstructed.trim()) pageTexts.push(reconstructed.trim());
    }
    report(100, 'Lokale Texterkennung abgeschlossen');
    const combined = pageTexts.join('\n\n');
    return parseRecipeFromOcrText(combined);
  } finally {
    try {
      await worker.terminate();
    } catch {
      // egal
    }
  }
}
