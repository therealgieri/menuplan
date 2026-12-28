import { DEFAULT_SETUP, DEFAULT_PLAN_INPUT, DEFAULT_WEEK_SCHEDULE, WEEKDAYS, CATEGORIES } from './config.js';

const STORAGE_KEY = 'menuplan_ch_state_v1';

function cloneWeekSchedule(source = DEFAULT_WEEK_SCHEDULE) {
  const result = {};
  for (const w of WEEKDAYS) {
    const entry = (source && source[w.id]) || {};
    result[w.id] = {
      cook: Boolean(entry.cook),
      eat: Boolean(entry.eat),
      workLeftover: Boolean(entry.workLeftover),
      prepForNextDays: Boolean(entry.prepForNextDays),
      extraPortions: Math.max(0, Math.min(12, Math.round(Number(entry.extraPortions) || 0)))
    };
  }
  return result;
}

function deriveScheduleFromLegacyPlanInput(legacy) {
  const days = Array.isArray(legacy?.days) && legacy.days.length > 0 ? legacy.days : ['mo', 'do'];
  const workLunch = legacy?.workLunch !== false;
  const order = WEEKDAYS.map((w) => w.id);
  const schedule = {};
  for (const id of order) {
    schedule[id] = { cook: false, eat: false, workLeftover: false, prepForNextDays: false, extraPortions: 0 };
  }
  for (const d of days) {
    if (!schedule[d]) continue;
    schedule[d].cook = true;
    schedule[d].eat = true;
    if (workLunch) {
      const next = order[(order.indexOf(d) + 1) % order.length];
      schedule[next].workLeftover = true;
    }
  }
  return schedule;
}

export function createInitialState() {
  return {
    setup: { ...DEFAULT_SETUP, appliances: [...DEFAULT_SETUP.appliances] },
    planInput: {
      ...DEFAULT_PLAN_INPUT,
      days: [...DEFAULT_PLAN_INPUT.days],
      weekSchedule: cloneWeekSchedule(DEFAULT_WEEK_SCHEDULE),
      pantry: [...DEFAULT_PLAN_INPUT.pantry],
      targets: { ...DEFAULT_PLAN_INPUT.targets },
      enabledSources: [...DEFAULT_PLAN_INPUT.enabledSources]
    },
    currentPlan: null,
    checkedItems: {},
    customShoppingItems: [],
    customRecipes: [],
    recipeSteps: {},
    recentRecipeIds: [],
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
    const parsedInput = parsed.planInput || {};
    const weekSchedule = parsedInput.weekSchedule
      ? cloneWeekSchedule(parsedInput.weekSchedule)
      : deriveScheduleFromLegacyPlanInput(parsedInput);
    const cookDays = WEEKDAYS.map((w) => w.id).filter((id) => weekSchedule[id].cook);
    const setupMerged = { ...base.setup, ...(parsed.setup || {}) };
    const portionsPerMeal =
      parsedInput.portionsPerMeal !== undefined
        ? Math.max(1, Math.min(8, Number(parsedInput.portionsPerMeal) || 2))
        : Math.max(1, Math.min(8, Number(setupMerged.defaultPortions) || 2));
    const workPortionsPerDay =
      parsedInput.workPortionsPerDay !== undefined
        ? Math.max(1, Math.min(4, Number(parsedInput.workPortionsPerDay) || 1))
        : 1;

    const mergedTargets = {};
    for (const cat of CATEGORIES) {
      const savedVal = parsedInput.targets && parsedInput.targets[cat.id];
      mergedTargets[cat.id] =
        savedVal !== undefined ? Math.max(0, Number(savedVal) || 0) : base.planInput.targets[cat.id] || 0;
    }
    // Migration von altem Kombizähler «fischfleisch» auf «fleisch»
    if (
      parsedInput.targets &&
      parsedInput.targets.fischfleisch !== undefined &&
      parsedInput.targets.fleisch === undefined &&
      parsedInput.targets.fisch === undefined
    ) {
      mergedTargets.fleisch = Math.max(0, Number(parsedInput.targets.fischfleisch) || 0);
    }

    const migratedCustomRecipes = (Array.isArray(parsed.customRecipes) ? parsed.customRecipes : []).map((r) => {
      if (!r || !Array.isArray(r.categories) || !r.categories.includes('fischfleisch')) return r;
      const hay = `${r.title || ''} ${(r.ingredients || []).map((i) => i.name || '').join(' ')}`.toLowerCase();
      const isFish = /(lachs|dorsch|forelle|fisch|thunfisch|crevette|garnele|zander|saibling|egli|muschel)/.test(hay);
      const nextCats = r.categories.map((c) => (c === 'fischfleisch' ? (isFish ? 'fisch' : 'fleisch') : c));
      return { ...r, categories: Array.from(new Set(nextCats)) };
    });

    let enabledSources = Array.isArray(parsedInput.enabledSources) && parsedInput.enabledSources.length > 0
      ? [...parsedInput.enabledSources]
      : [...base.planInput.enabledSources];
    // Neue Quellen Betty Bossi & Schweizer Fleisch automatisch aktivieren, sofern alte Standardquellen aktiv waren
    if (!enabledSources.includes('bettybossi') && enabledSources.length >= 4) {
      enabledSources.push('bettybossi');
    }
    if (!enabledSources.includes('schweizerfleisch') && enabledSources.length >= 4) {
      enabledSources.push('schweizerfleisch');
    }

    return {
      ...base,
      ...parsed,
      setup: setupMerged,
      planInput: {
        ...base.planInput,
        ...parsedInput,
        weekSchedule,
        days: cookDays.length > 0 ? cookDays : base.planInput.days,
        portionsPerMeal,
        workPortionsPerDay,
        targets: mergedTargets,
        enabledSources
      },
      checkedItems: parsed.checkedItems || {},
      customShoppingItems: Array.isArray(parsed.customShoppingItems)
        ? parsed.customShoppingItems
        : [],
      customRecipes: migratedCustomRecipes,
      recipeSteps: parsed.recipeSteps && typeof parsed.recipeSteps === 'object'
        ? parsed.recipeSteps
        : {},
      recentRecipeIds: Array.isArray(parsed.recentRecipeIds)
        ? parsed.recentRecipeIds.slice(0, 28)
        : []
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
