/**
 * Lokaler Foto-Speicher & Bildkompression für eigene Rezepte (z. B. Kochbuch-Fotos).
 * 100 % lokal im Browser (IndexedDB + In-Memory-Cache + localStorage-Fallback),
 * kein Server-Upload, offlinefähig.
 */

const DB_NAME = 'menuplan_ch_photos_v1';
const STORE_NAME = 'photos';
const FALLBACK_KEY = 'menuplan_ch_photos_fallback_v1';

const photoCache = new Map();
let dbPromise = null;

/**
 * Berechnet skalierte Zielmasse unter Beibehaltung des Seitenverhältnisses.
 */
export function computeScaledDimensions(width, height, maxEdge = 1400) {
  const w = Math.max(1, Number(width) || 1);
  const h = Math.max(1, Number(height) || 1);
  const limit = Math.max(64, Number(maxEdge) || 1400);
  const longest = Math.max(w, h);
  if (longest <= limit) {
    return { width: Math.round(w), height: Math.round(h) };
  }
  const scale = limit / longest;
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale))
  };
}

function openDb() {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === 'undefined') {
    dbPromise = Promise.resolve(null);
    return dbPromise;
  }
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function loadFallbackMap() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(FALLBACK_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveFallbackMap(obj) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(FALLBACK_KEY, JSON.stringify(obj));
  } catch {
    // Speicher voll
  }
}

/**
 * Lädt alle gespeicherten Fotos beim App-Start in den schnellen In-Memory-Cache.
 */
export async function initPhotoStore() {
  const db = await openDb();
  if (db) {
    try {
      const records = await new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      });
      for (const rec of records) {
        if (rec && rec.id) photoCache.set(rec.id, rec);
      }
      return photoCache.size;
    } catch {
      // weiter mit Fallback
    }
  }
  const fallback = loadFallbackMap();
  for (const [id, rec] of Object.entries(fallback)) {
    if (rec && rec.id) photoCache.set(id, rec);
  }
  return photoCache.size;
}

export async function savePhotoRecord(record) {
  if (!record || !record.id) return;
  photoCache.set(record.id, record);
  const db = await openDb();
  if (db) {
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return;
    } catch {
      // Fallback unten
    }
  }
  const fallback = loadFallbackMap();
  fallback[record.id] = record;
  saveFallbackMap(fallback);
}

export async function deletePhotos(ids) {
  const list = Array.isArray(ids) ? ids.filter(Boolean) : [];
  if (list.length === 0) return;
  for (const id of list) photoCache.delete(id);

  const db = await openDb();
  if (db) {
    try {
      await new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        for (const id of list) store.delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      return;
    } catch {
      // weiter mit Fallback
    }
  }
  const fallback = loadFallbackMap();
  let changed = false;
  for (const id of list) {
    if (id in fallback) {
      delete fallback[id];
      changed = true;
    }
  }
  if (changed) saveFallbackMap(fallback);
}

export async function clearAllPhotos() {
  photoCache.clear();
  const db = await openDb();
  if (db) {
    try {
      await new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // egal
    }
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(FALLBACK_KEY);
    }
  } catch {
    // egal
  }
}

export function getPhotoRecord(id) {
  return photoCache.get(id) || null;
}

/**
 * Liefert alle verfügbaren Foto-Einträge für ein Rezept (synchron aus Cache).
 */
export function getPhotosForRecipe(recipe) {
  if (!recipe) return [];
  const ids = Array.isArray(recipe.photoIds) ? recipe.photoIds : [];
  const resolved = [];
  for (const id of ids) {
    const rec = photoCache.get(id);
    if (rec && rec.dataUrl) {
      resolved.push(rec);
    }
  }
  // Optionaler Inline-Fallback (z. B. für Tests oder direkte Datenobjekte)
  if (resolved.length === 0 && Array.isArray(recipe.photos)) {
    for (const p of recipe.photos) {
      if (p && p.dataUrl) resolved.push(p);
    }
  }
  return resolved;
}

function loadImageElementFromFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Datei konnte nicht gelesen werden'));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Bildformat wird vom Browser nicht unterstützt'));
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function renderToJpegDataUrl(source, srcW, srcH, maxEdge, quality) {
  const { width, height } = computeScaledDimensions(srcW, srcH, maxEdge);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);
  return {
    dataUrl: canvas.toDataURL('image/jpeg', quality),
    width,
    height
  };
}

/**
 * Komprimiert eine Bilddatei (Kamera oder Foto-Mediathek) clientseitig in:
 * - lesbares Vollbild (max. 1400 px, scharf für Kochbuchtext)
 * - kompaktes Vorschaubild (max. 360 px)
 */
export async function compressImageFile(file) {
  if (!file) throw new Error('Keine Datei gewählt');
  let source = null;
  let srcW = 0;
  let srcH = 0;
  let bitmap = null;

  if (typeof createImageBitmap === 'function') {
    try {
      bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      source = bitmap;
      srcW = bitmap.width;
      srcH = bitmap.height;
    } catch {
      bitmap = null;
    }
  }

  if (!source) {
    const img = await loadImageElementFromFile(file);
    source = img;
    srcW = img.naturalWidth || img.width;
    srcH = img.naturalHeight || img.height;
  }

  try {
    const full = renderToJpegDataUrl(source, srcW, srcH, 1400, 0.8);
    const thumb = renderToJpegDataUrl(source, srcW, srcH, 360, 0.72);
    return {
      id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      dataUrl: full.dataUrl,
      thumbUrl: thumb.dataUrl,
      width: full.width,
      height: full.height,
      createdAt: new Date().toISOString()
    };
  } finally {
    if (bitmap && typeof bitmap.close === 'function') {
      bitmap.close();
    }
  }
}

/**
 * Dreht ein Foto (0/90/180/270 Grad) und schneidet Ränder (top/bottom/left/right in Prozent 0..45)
 * sauber zu — verbessert die Texterkennung bei Kochbuchseiten enorm.
 */
export function rotateAndCropDataUrl(dataUrl, { rotationDeg = 0, top = 0, bottom = 0, left = 0, right = 0 } = {}) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('Foto konnte nicht bearbeitet werden'));
    img.onload = () => {
      try {
        const deg = ((Number(rotationDeg) || 0) % 360 + 360) % 360;
        const srcW = img.naturalWidth || img.width;
        const srcH = img.naturalHeight || img.height;
        const swap = deg === 90 || deg === 270;
        const rotW = swap ? srcH : srcW;
        const rotH = swap ? srcW : srcH;

        const rotCanvas = document.createElement('canvas');
        rotCanvas.width = rotW;
        rotCanvas.height = rotH;
        const rctx = rotCanvas.getContext('2d');
        rctx.fillStyle = '#ffffff';
        rctx.fillRect(0, 0, rotW, rotH);
        rctx.translate(rotW / 2, rotH / 2);
        rctx.rotate((deg * Math.PI) / 180);
        rctx.drawImage(img, -srcW / 2, -srcH / 2);

        const clampPct = (v) => Math.max(0, Math.min(45, Number(v) || 0)) / 100;
        const t = clampPct(top);
        const b = clampPct(bottom);
        const l = clampPct(left);
        const r = clampPct(right);

        const cropX = Math.round(rotW * l);
        const cropY = Math.round(rotH * t);
        const cropW = Math.max(40, Math.round(rotW * (1 - l - r)));
        const cropH = Math.max(40, Math.round(rotH * (1 - t - b)));

        const cropCanvas = document.createElement('canvas');
        cropCanvas.width = cropW;
        cropCanvas.height = cropH;
        const cctx = cropCanvas.getContext('2d');
        cctx.fillStyle = '#ffffff';
        cctx.fillRect(0, 0, cropW, cropH);
        cctx.drawImage(rotCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

        const full = renderToJpegDataUrl(cropCanvas, cropW, cropH, 1600, 0.86);
        const thumb = renderToJpegDataUrl(cropCanvas, cropW, cropH, 360, 0.72);
        resolve({
          dataUrl: full.dataUrl,
          thumbUrl: thumb.dataUrl,
          width: full.width,
          height: full.height
        });
      } catch (err) {
        reject(err);
      }
    };
    img.src = dataUrl;
  });
}
