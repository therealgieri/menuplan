import { CATALOG } from './data/catalog.js';
import { createInitialState, loadState, saveState, clearAllState } from './storage.js';
import { initPhotoStore, clearAllPhotos } from './photos.js';
import { createUI } from './ui.js';

const isFreshPreview = (() => {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.has('neu') || params.has('fresh') || params.has('first');
  } catch {
    return false;
  }
})();

let state = isFreshPreview ? createInitialState() : loadState();

function persistState(nextState) {
  if (!isFreshPreview) {
    saveState(nextState);
  }
}

function resolveTheme() {
  if (state.theme === 'light' || state.theme === 'dark') {
    return state.theme;
  }
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

function applyTheme() {
  document.documentElement.setAttribute('data-theme', resolveTheme());
}

function toggleTheme() {
  const next = resolveTheme() === 'dark' ? 'light' : 'dark';
  state = { ...state, theme: next };
  persistState(state);
  applyTheme();
}

function getState() {
  return state;
}

function setState(patch) {
  state = { ...state, ...patch };
  persistState(state);
}

function getAllRecipes() {
  return [...state.customRecipes, ...CATALOG];
}

function resetAll() {
  state = isFreshPreview ? createInitialState() : clearAllState();
  if (!isFreshPreview) {
    clearAllPhotos();
  }
  applyTheme();
}

applyTheme();

const ui = createUI({
  getState,
  setState,
  getAllRecipes,
  resetAll,
  toggleTheme,
  getTheme: resolveTheme
});

ui.render();

if (!isFreshPreview) {
  initPhotoStore().then((count) => {
    if (count > 0) {
      ui.render();
    }
  });
}

if (window.matchMedia) {
  const darkMq = window.matchMedia('(prefers-color-scheme: dark)');
  const onThemeChange = () => {
    if (!state.theme) {
      applyTheme();
      ui.render();
    }
  };
  if (typeof darkMq.addEventListener === 'function') {
    darkMq.addEventListener('change', onThemeChange);
  } else if (typeof darkMq.addListener === 'function') {
    darkMq.addListener(onThemeChange);
  }
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Offline-Cache optional beim direkten Öffnen via file://
    });
  });
}
