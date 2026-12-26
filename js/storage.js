import { DEFAULT_SETUP, DEFAULT_PLAN_INPUT } from './config.js';

const STORAGE_KEY = 'menuplan_ch_state_v1';

export function createInitialState() {
  return {
    setup: { ...DEFAULT_SETUP, appliances: [...DEFAULT_SETUP.appliances] },
    planInput: {
      ...DEFAULT_PLAN_INPUT,
      days: [...DEFAULT_PLAN_INPUT.days],
      pantry: [...DEFAULT_PLAN_INPUT.pantry],
      targets: { ...DEFAULT_PLAN_INPUT.targets },
      enabledSources: [...DEFAULT_PLAN_INPUT.enabledSources]
    },
    currentPlan: null,
    checkedItems: {},
    customShoppingItems: [],
    customRecipes: [],
    recipeSteps: {},
    theme: null
  };
}

function getStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadState() {
  const base = createInitialState();
  const storage = getStorage();
  if (!storage) return base;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    return {
      ...base,
      ...parsed,
      setup: { ...base.setup, ...(parsed.setup || {}) },
      planInput: {
        ...base.planInput,
        ...(parsed.planInput || {}),
        targets: {
          ...base.planInput.targets,
          ...((parsed.planInput && parsed.planInput.targets) || {})
        }
      },
      checkedItems: parsed.checkedItems || {},
      customShoppingItems: Array.isArray(parsed.customShoppingItems)
        ? parsed.customShoppingItems
        : [],
      customRecipes: Array.isArray(parsed.customRecipes)
        ? parsed.customRecipes
        : [],
      recipeSteps: parsed.recipeSteps && typeof parsed.recipeSteps === 'object'
        ? parsed.recipeSteps
        : {}
    };
  } catch {
    return base;
  }
}

export function saveState(state) {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Speicher voll oder blockiert
  }
}

export function clearAllState() {
  const storage = getStorage();
  if (storage) {
    storage.removeItem(STORAGE_KEY);
  }
  return createInitialState();
}
