/**
 * Lokale Texterkennung (OCR) im Browser via Tesseract.js (Deutsch)
 * + strukturierter Rezept-Parser für Kochbuchseiten (Titel, Portionen, Zeit,
 * Zutaten mit Mengenangaben und Zubereitungsschritte).
 *
 * 100 % kostenlos, kein API-Key, kein Server-Upload der Fotos.
 */

const TESSERACT_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';

let tesseractLoadPromise = null;

function cleanChText(text) {
  return String(text || '')
    .replace(/ß/g, 'ss')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[•▪◦●■◆·]/g, ' ')
    .replace(/[«»„“”]/g, '"')
    .replace(/\u00a0/g, ' ');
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
    .replace(/\b1\s*\/\s*2\b/g, '0.5')
    .replace(/\b1\s*\/\s*4\b/g, '0.25')
    .replace(/\b3\s*\/\s*4\b/g, '0.75');
}

const INGREDIENT_HEADING_RE = /^(zutaten|einkaufsliste|man braucht|für die zutaten|zutatenliste)\b/i;
const STEP_HEADING_RE = /^(zubereitung|anleitung|vorgehen|herstellung|so geht'?s|und so wird'?s gemacht|schritte|zubereiten)\b/i;
const SUB_INGREDIENT_HEADING_RE = /^für\s+(die|den|das)\s+[a-zäöü]{3,}/i;

const QTY_LINE_RE =
  /^(?:ca\.?\s*)?(?:(\d+(?:[.,]\d+)?(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?)\s*(kg|g|gr\.?|ml|dl|cl|l|EL|TL|Esslöffel|Teelöffel|Stk\.?|Stück|Zehen?|Bund|Dose|Dosen|Pack|Päckli|Beutel|Scheiben?|Zweige?|Stangen?|Prisen?|Kopf|Blatt|Blätter|Tassen?)?\s+[A-ZÄÖÜa-zäöü]|(?:wenig|etwas|nach bedarf|reichlich|je\s+\d+)\s+[A-ZÄÖÜa-zäöü])/i;

const COOKING_VERBS_RE =
  /\b(hacken|schneiden|würfeln|dünsten|andünsten|braten|anbraten|kochen|köcheln|aufkochen|backen|vorheizen|mischen|vermengen|rühren|unterrühren|würzen|abschmecken|servieren|anrichten|geben|beigeben|dazugeben|zufügen|ablöschen|pürieren|erhitzen|dämpfen|schälen|reiben|waschen|abgiessen|abtropfen|bestreuen|beträufeln|verteilen|erwärmen|schmoren|rösten|ziehen lassen|belegen|wenden|auswallen)\b/i;

function looksLikeIngredientLine(line) {
  const s = line.trim();
  if (!s || s.length < 3) return false;
  if (s.length > 85) return false;
  if (/[.!?]$/.test(s) && COOKING_VERBS_RE.test(s) && s.split(/\s+/).length >= 6) {
    return false;
  }
  if (QTY_LINE_RE.test(s)) return true;
  if (/^(salz|pfeffer|muskat|paprika|olivenöl|rapsöl|bratbutter|butter|öl|kräuter|petersilie|schnittlauch|basilikum)\b/i.test(s) && s.length <= 42) {
    return true;
  }
  return false;
}

function normalizeIngredientLine(line) {
  let s = normalizeFractions(line)
    .replace(/^[-–—*+]\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
  // Normalisiere gängige OCR-Verwechslungen bei Einheiten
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
    if (clean.length >= 4) steps.push(clean);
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

    // Silbentrennung am Zeilenende zusammenfügen (z. B. "vor-\nheizen")
    if (/[a-zäöü]-$/.test(buffer) && /^[a-zäöü]/.test(line)) {
      buffer = buffer.slice(0, -1) + line;
      continue;
    }

    // Wenn vorherige Zeile auf Satzzeichen endet und neue Zeile gross beginnt -> neuer Schritt
    if (/[.!?]$/.test(buffer) && /^[A-ZÄÖÜ]/.test(line) && buffer.length >= 38) {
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
  const meatFish = /\b(poulet|huhn|hähnchen|rind|kalb|schwein|lamm|hackfleisch|speck|schinken|wurst|lachs|dorsch|forelle|fisch|thunfisch|crevetten|garnelen|fleisch|ente|wild)\b/i.test(hay);
  const dairyEgg = /\b(ei|eier|milch|rahm|sahne|butter|käse|parmesan|gruyère|mozzarella|feta|ricotta|quark|joghurt|crème fraîche|mascarpone)\b/i.test(hay);
  const categories = [];

  if (meatFish) {
    categories.push('fischfleisch');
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

  for (const line of rawLines) {
    if (!line) {
      if (section === 'steps') stepRawLines.push('');
      continue;
    }

    // Reine Metazeilen (z. B. "Für 4 Personen · ca. 35 Min.") überspringen, nachdem Werte extrahiert wurden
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
      if (!title && line.length >= 3 && line.length <= 85 && !/^\d+$/.test(line)) {
        title = line.replace(/^[-–—:|]+|[-–—:|]+$/g, '').trim();
        continue;
      }
      if (COOKING_VERBS_RE.test(line) && line.length >= 35) {
        section = 'steps';
        stepRawLines.push(line);
        continue;
      }
      // Zweizeiliger Titel, falls erste Zeile sehr kurz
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
      // Übergang in Anleitung erkennen, auch wenn "Zubereitung" fehlt
      const startsStepNumber = /^(?:schritt\s*)?\d+[.)]\s+[A-ZÄÖÜ]/i.test(line) && COOKING_VERBS_RE.test(line);
      const isLongProse = line.length > 68 && COOKING_VERBS_RE.test(line);
      if (startsStepNumber || isLongProse) {
        section = 'steps';
        stepRawLines.push(line);
        continue;
      }
      if (looksLikeIngredientLine(line) || (line.length <= 55 && !COOKING_VERBS_RE.test(line))) {
        ingredientLines.push(normalizeIngredientLine(line));
      } else {
        section = 'steps';
        stepRawLines.push(line);
      }
      continue;
    }

    if (section === 'steps') {
      stepRawLines.push(line);
    }
  }

  // Fallback-Titel, falls kein Titel erkannt wurde
  if (!title && nonEmpty.length > 0) {
    title = nonEmpty[0].slice(0, 64);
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
    rawText: cleaned.trim()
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
 * Erhöht Kontrast & wandelt ein Kochbuch-Foto in sauberes Graustufenbild um,
 * damit gedruckter Text von Tesseract.js deutlich genauer erkannt wird.
 */
function preprocessImageForOcr(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxEdge = 1800;
        const longest = Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height);
        const scale = longest > maxEdge ? maxEdge / longest : 1;
        const w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        const imageData = ctx.getImageData(0, 0, w, h);
        const d = imageData.data;
        const contrast = 1.32;
        for (let i = 0; i < d.length; i += 4) {
          const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          let adj = (gray - 128) * contrast + 132;
          if (adj < 0) adj = 0;
          else if (adj > 255) adj = 255;
          d[i] = d[i + 1] = d[i + 2] = adj;
        }
        ctx.putImageData(imageData, 0, 0);
        resolve(canvas.toDataURL('image/jpeg', 0.9));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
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
 * Führt lokale Texterkennung (Tesseract.js, Deutsch) auf einem oder mehreren Rezept-Fotos aus
 * und liefert die geparsten Rezeptdaten zurück.
 */
export async function recognizeRecipeFromPhotos(photos, onProgress) {
  const list = Array.isArray(photos) ? photos.filter((p) => p && p.dataUrl) : [];
  if (list.length === 0) {
    throw new Error('Keine Fotos für die Texterkennung vorhanden');
  }

  const report = (pct, label) => {
    if (typeof onProgress === 'function') {
      onProgress({ progress: Math.max(0, Math.min(100, Math.round(pct))), label });
    }
  };

  report(5, 'Texterkennung wird geladen...');
  const Tesseract = await loadTesseractScript();

  const total = list.length;
  let currentIdx = 0;

  const worker = await Tesseract.createWorker('deu', 1, {
    logger: (m) => {
      if (!m) return;
      const p = typeof m.progress === 'number' ? m.progress : 0;
      const label = translateStatus(m.status);
      if (m.status === 'recognizing text') {
        const overall = ((currentIdx + p) / total) * 85 + 12;
        report(
          overall,
          total > 1
            ? `${label} (Seite ${currentIdx + 1}/${total}) — ${Math.round(p * 100)} %`
            : `${label} — ${Math.round(p * 100)} %`
        );
      } else {
        report(Math.min(12, 5 + p * 7), `${label}...`);
      }
    }
  });

  try {
    const pageTexts = [];
    for (let i = 0; i < total; i++) {
      currentIdx = i;
      const prepared = await preprocessImageForOcr(list[i].dataUrl);
      const result = await worker.recognize(prepared);
      const text = result && result.data && result.data.text ? result.data.text : '';
      if (text.trim()) pageTexts.push(text.trim());
    }
    report(100, 'Texterkennung abgeschlossen');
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
