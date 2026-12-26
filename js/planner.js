import { STORES, CATEGORIES, AISLES, WEEKDAYS, INGREDIENT_PRICE_HINTS } from './config.js';

/**
 * Normalisiert Text für den Vorrats- & Zutatenvergleich (CH-Deutsch, ohne Umlaut-Probleme).
 */
export function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .trim()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ');
}

export function getStoreFactor(storeId) {
  const found = STORES.find((s) => s.id === storeId);
  return found ? found.factor : 1.0;
}

export function roundChf(value) {
  // Auf 5 Rappen runden (Schweizer Standard)
  return Math.round(value * 20) / 20;
}

export function formatChf(value) {
  return `CHF ${roundChf(value).toFixed(2)}`;
}

/**
 * Prüft, ob ein Rezept mit den gewählten Küchengeräten kochbar ist.
 * Ein Rezept ist kochbar, wenn ALLE benötigten Geräte vorhanden sind.
 * Ausnahme: Hat das Rezept nur 'kochherd' + 'stabmixer', zählt es nur als kompatibel,
 * wenn beide gewählt wurden.
 */
export function isRecipeCompatibleWithAppliances(recipe, appliances) {
  if (!appliances || appliances.length === 0) return true;
  if (!recipe.appliances || recipe.appliances.length === 0) return true;
  const set = new Set(appliances);
  return recipe.appliances.every((app) => set.has(app));
}

/**
 * Prüft, ob eine Zutat durch einen Eintrag in den Vorräten abgedeckt wird.
 */
export function isIngredientInPantry(ingredient, pantryTags) {
  if (!pantryTags || pantryTags.length === 0) return false;
  const normalizedPantry = pantryTags.map(normalizeText).filter(Boolean);
  if (normalizedPantry.length === 0) return false;

  const candidates = [
    ingredient.name,
    ...(ingredient.tags || [])
  ].map(normalizeText);

  return normalizedPantry.some((p) => {
    if (p.length < 2) return false;
    return candidates.some((c) => c.includes(p) || p.includes(c));
  });
}

export function getNextDayId(dayId) {
  const order = WEEKDAYS.map((w) => w.id);
  const idx = order.indexOf(dayId);
  if (idx === -1) return 'di';
  return order[(idx + 1) % order.length];
}

/**
 * Normalisiert ein Wochenschema (Mo-So mit kochen, essen, arbeit-reste, abends vorkochen).
 * Unterstützt auch Legacy-Eingaben ohne weekSchedule (nur days + workLunch).
 */
export function resolveWeekSchedule(planInput = {}) {
  const order = WEEKDAYS.map((w) => w.id);
  const schedule = {};
  for (const id of order) {
    schedule[id] = { cook: false, eat: false, workLeftover: false, prepForNextDays: false, extraPortions: 0 };
  }

  if (planInput.weekSchedule && typeof planInput.weekSchedule === 'object') {
    for (const id of order) {
      const dayCfg = planInput.weekSchedule[id] || {};
      schedule[id] = {
        cook: Boolean(dayCfg.cook),
        eat: Boolean(dayCfg.eat),
        workLeftover: Boolean(dayCfg.workLeftover),
        prepForNextDays: Boolean(dayCfg.prepForNextDays),
        extraPortions: Math.max(0, Math.min(12, Math.round(Number(dayCfg.extraPortions) || 0)))
      };
    }
    return schedule;
  }

  const days = Array.isArray(planInput.days) && planInput.days.length > 0 ? planInput.days : ['mo', 'do'];
  const legacyPortions = Math.max(1, Number(planInput.portionsPerRecipe || 4));
  const workLunch = planInput.workLunch !== false && legacyPortions >= 2;
  for (const d of days) {
    if (!schedule[d]) continue;
    schedule[d].cook = true;
    schedule[d].eat = true;
    if (workLunch) {
      const next = getNextDayId(d);
      schedule[next].workLeftover = true;
    }
  }
  return schedule;
}

/**
 * Ordnet alle markierten Essens- und Arbeits-Reste-Tage den jeweiligen Kochtagen zu
 * und berechnet Portionen je Kochsession (inkl. abends Vorkochen für Folgetage,
 * z. B. Dienstag Abend für Mittwoch & Donnerstag, oder Sonntag für Montag & Dienstag).
 */
export function computeCookingSessions(weekSchedule, options = {}) {
  const order = WEEKDAYS.map((w) => w.id);
  const schedule = resolveWeekSchedule({ weekSchedule });
  const portionsPerMeal = Math.max(1, Math.min(8, Number(options.portionsPerMeal || 2)));
  const workPortionsPerDay = Math.max(1, Math.min(4, Number(options.workPortionsPerDay || 1)));

  const sessions = order
    .map((id, idx) => ({ id, idx, cfg: schedule[id] }))
    .filter((item) => item.cfg.cook)
    .map(({ id, idx, cfg }) => ({
      cookDay: id,
      cookDayIndex: idx,
      explicitPrepAhead: Boolean(cfg.prepForNextDays),
      isPrepAhead: Boolean(cfg.prepForNextDays) || !cfg.eat,
      eatDays: [],
      workDays: [],
      homePortions: 0,
      workPortions: 0,
      basePortions: 0,
      extraPortions: Math.max(0, Math.min(12, Math.round(Number(cfg.extraPortions) || 0))),
      totalPortions: 0,
      usedFallbackPortions: false
    }));

  const findSupplyingSession = (targetIdx, { allowSameDay = true, maxWrapDist = 3 } = {}) => {
    if (sessions.length === 0) return null;

    if (allowSameDay) {
      const sameDay = sessions.find((s) => s.cookDayIndex === targetIdx && !s.explicitPrepAhead);
      if (sameDay) return sameDay;
    }

    // Letzter Kochtag strikt vor targetIdx innerhalb derselben Woche
    let bestEarlier = null;
    for (const s of sessions) {
      if (s.cookDayIndex < targetIdx) {
        bestEarlier = s;
      }
    }
    if (bestEarlier) return bestEarlier;

    // Wochenübergang (z. B. Sonntag Abend kochen für Montag & Dienstag) innerhalb maxWrapDist Tagen
    const last = sessions[sessions.length - 1];
    const dist = (targetIdx - last.cookDayIndex + 7) % 7;
    if (dist > 0 && dist <= maxWrapDist) {
      return last;
    }

    return null;
  };

  const unassignedEatDays = [];
  const unassignedWorkDays = [];

  for (let idx = 0; idx < order.length; idx++) {
    const id = order[idx];
    const cfg = schedule[id];

    if (cfg.eat) {
      const supplier = findSupplyingSession(idx, { allowSameDay: true, maxWrapDist: 3 });
      if (supplier) {
        supplier.eatDays.push(id);
      } else {
        unassignedEatDays.push(id);
      }
    }

    if (cfg.workLeftover) {
      let supplier = findSupplyingSession(idx, { allowSameDay: false, maxWrapDist: 3 });
      // Fallback: falls kein früherer Kochtag existiert, aber am selben Tag gekocht wird
      if (!supplier) {
        supplier = sessions.find((s) => s.cookDayIndex === idx && !s.explicitPrepAhead) || null;
      }
      if (supplier) {
        supplier.workDays.push(id);
      } else {
        unassignedWorkDays.push(id);
      }
    }
  }

  let totalHomePortions = 0;
  let totalWorkPortions = 0;
  let totalBasePortions = 0;
  let totalExtraPortions = 0;
  let totalPortions = 0;

  for (const s of sessions) {
    s.homePortions = s.eatDays.length * portionsPerMeal;
    s.workPortions = s.workDays.length * workPortionsPerDay;
    if (s.homePortions + s.workPortions > 0) {
      s.basePortions = s.homePortions + s.workPortions;
      s.usedFallbackPortions = false;
    } else {
      s.basePortions = portionsPerMeal;
      s.usedFallbackPortions = true;
    }
    s.totalPortions = s.basePortions + s.extraPortions;
    s.isPrepAhead =
      s.explicitPrepAhead ||
      (!schedule[s.cookDay].eat && (s.eatDays.length > 0 || s.workDays.length > 0));

    totalHomePortions += s.homePortions;
    totalWorkPortions += s.workPortions;
    totalBasePortions += s.basePortions;
    totalExtraPortions += s.extraPortions;
    totalPortions += s.totalPortions;
  }

  return {
    sessions,
    cookDays: sessions.map((s) => s.cookDay),
    unassignedEatDays,
    unassignedWorkDays,
    totalHomePortions,
    totalWorkPortions,
    totalBasePortions,
    totalExtraPortions,
    totalPortions
  };
}

export function getLeftoverSuggestionsForRecipe(allRecipes, recipeId) {
  return allRecipes.filter(
    (r) => r.isLeftover && Array.isArray(r.leftoverFromIds) && r.leftoverFromIds.includes(recipeId)
  );
}

/**
 * Berechnet Kosten (Zukäufe, Vorratsersparnis, Gesamt) für ein Rezept bei gegebener Portionenzahl.
 */
export function evaluateRecipeCost(recipe, portions, storeId, pantryTags) {
  const factor = getStoreFactor(storeId);
  const scale = (portions || recipe.basePortions || 2) / (recipe.basePortions || 2);

  let totalCost = 0;
  let buyCost = 0;
  let savedCost = 0;
  const matchedPantry = [];
  const missingIngredients = [];

  for (const ing of recipe.ingredients || []) {
    if (ing.isLeftoverBase) continue;
    const scaledCost = (ing.chf || 0) * scale * factor;
    totalCost += scaledCost;
    if (isIngredientInPantry(ing, pantryTags)) {
      savedCost += scaledCost;
      matchedPantry.push(ing.name);
    } else {
      buyCost += scaledCost;
      missingIngredients.push(ing.name);
    }
  }

  return {
    totalCost: roundChf(totalCost),
    buyCost: roundChf(buyCost),
    savedCost: roundChf(savedCost),
    matchedPantry,
    missingIngredients,
    pantryRatio:
      (recipe.ingredients || []).length > 0
        ? matchedPantry.length / recipe.ingredients.length
        : 0
  };
}

/**
 * Verteilt die Anzahl Gerichte gleichmässig auf die gewählten Kochtage.
 */
export function assignDays(count, days) {
  const activeDays = days && days.length > 0 ? days : ['mo', 'do'];
  const assigned = [];
  for (let i = 0; i < count; i++) {
    assigned.push(activeDays[i % activeDays.length]);
  }
  return assigned;
}

/**
 * Berechnet wie gut ein aktueller Plan die Kategorie-Zählwerte erfüllt.
 */
export function evaluateTargets(recipes, targets) {
  const results = [];
  for (const cat of CATEGORIES) {
    const desired = Math.max(0, Number(targets[cat.id] || 0));
    const actual = recipes.filter((r) => (r.categories || []).includes(cat.id)).length;
    if (desired > 0 || actual > 0) {
      results.push({
        id: cat.id,
        label: cat.label,
        short: cat.short,
        desired,
        actual,
        met: actual >= desired
      });
    }
  }
  return results;
}

function scoreCandidate({
  recipe,
  currentSelected,
  targets,
  remainingBudget,
  remainingSlots,
  storeId,
  pantryTags,
  pantryMode,
  portionsPerRecipe,
  sourceCounts
}) {
  const costInfo = evaluateRecipeCost(recipe, portionsPerRecipe, storeId, pantryTags);
  let score = 0;

  // 1. Kategorie-Zielerfüllung (höchste Priorität)
  for (const cat of CATEGORIES) {
    const desired = Number(targets[cat.id] || 0);
    if (desired <= 0) continue;
    const currentHave = currentSelected.filter((r) =>
      (r.categories || []).includes(cat.id)
    ).length;
    const needed = desired - currentHave;
    if (needed > 0 && (recipe.categories || []).includes(cat.id)) {
      score += 45 + Math.min(needed, 4) * 12;
    } else if (needed <= 0 && (recipe.categories || []).includes(cat.id)) {
      // Übererfüllung leicht dämpfen, aber nicht blockieren
      score += 2;
    }
  }

  // 2. Vorrats-Abdeckung (stark erhöht im Vorrats-Modus)
  const pantryWeight = pantryMode ? 110 : 28;
  score += costInfo.pantryRatio * pantryWeight;
  if (pantryMode && costInfo.matchedPantry.length > 0) {
    score += costInfo.matchedPantry.length * 10;
  }

  // 3. Budget-Treue
  const targetPerSlot = remainingSlots > 0 ? remainingBudget / remainingSlots : 0;
  if (costInfo.buyCost <= Math.max(0, targetPerSlot)) {
    score += 18;
  } else {
    const over = costInfo.buyCost - Math.max(0, targetPerSlot);
    score -= Math.min(75, over * 3.2);
  }

  // 4. Im Vorrats-Modus günstige Zukäufe extra belohnen
  if (pantryMode) {
    score -= costInfo.buyCost * 1.4;
  }

  // 5. Quellenvielfalt leicht belohnen
  const sameSourceCount = sourceCounts[recipe.source] || 0;
  score -= sameSourceCount * 4;

  // 6. Minimale Zufallsvariation für «Neu generieren»
  score += Math.random() * 6;

  return { score, costInfo };
}

/**
 * Erstellt einen intelligenten Menüplan (rein regelbasiert, lokal, CHF 0).
 * 1 Hauptgericht pro gewähltem Kochtag inkl. Essens- & Arbeits-Reste-Zuordnung
 * (auch Vorkochen am Vorabend, z. B. Di Abend für Mi & Do).
 */
export function generateMenuPlan(allRecipes, planInput, appliances) {
  const hasExplicitSchedule = Boolean(planInput.weekSchedule && typeof planInput.weekSchedule === 'object');
  const schedule = resolveWeekSchedule(planInput);
  const legacyPortions = Math.max(1, Math.min(20, Number(planInput.portionsPerRecipe || 4)));
  const legacyWorkLunch = planInput.workLunch !== false && legacyPortions >= 2;
  const portionsPerMeal = hasExplicitSchedule
    ? Math.max(1, Math.min(8, Number(planInput.portionsPerMeal || 2)))
    : Math.max(1, legacyPortions - (legacyWorkLunch ? 1 : 0));
  const workPortionsPerDay = hasExplicitSchedule
    ? Math.max(1, Math.min(4, Number(planInput.workPortionsPerDay || 1)))
    : 1;

  const sessionSummary = computeCookingSessions(schedule, {
    portionsPerMeal,
    workPortionsPerDay
  });

  const notices = [];
  let sessions = sessionSummary.sessions;

  if (sessions.length === 0) {
    sessions = [
      {
        cookDay: 'mo',
        cookDayIndex: 0,
        explicitPrepAhead: false,
        isPrepAhead: false,
        eatDays: ['mo'],
        workDays: [],
        homePortions: portionsPerMeal,
        workPortions: 0,
        basePortions: portionsPerMeal,
        extraPortions: 0,
        totalPortions: portionsPerMeal,
        usedFallbackPortions: true
      }
    ];
    notices.push('Kein Kochtag markiert — es wurde automatisch Montag als Kochtag gewählt.');
  }

  const count = sessions.length;
  const budget = Math.max(0, Number(planInput.budgetChf || 0));
  const storeId = planInput.store || 'migros';
  const pantryTags = planInput.pantry || [];
  const pantryMode = Boolean(planInput.pantryMode);
  const workLunch = sessionSummary.totalWorkPortions > 0;
  const includeLeftovers = planInput.includeLeftovers !== false;
  const targets = planInput.targets || {};
  const enabledSources = new Set(
    planInput.enabledSources && planInput.enabledSources.length > 0
      ? planInput.enabledSources
      : ['swissmilk', 'fooby', 'meintiptopf', 'gaultmillau', 'michelin', 'custom']
  );

  // Hauptgerichte-Pool (ohne reine Left-Over-Rezepte)
  let pool = allRecipes.filter((r) => !r.isLeftover && enabledSources.has(r.source));
  if (pool.length === 0) {
    pool = allRecipes.filter((r) => !r.isLeftover);
    notices.push('Keine Quelle aktiv — alle verfügbaren Hauptgerichte wurden berücksichtigt.');
  }

  // Filtern nach Küchengeräten
  const compatible = pool.filter((r) => isRecipeCompatibleWithAppliances(r, appliances));
  if (compatible.length >= count) {
    pool = compatible;
  } else if (compatible.length > 0) {
    pool = compatible;
    notices.push(
      `Mit deinen gewählten Küchengeräten passen ${compatible.length} von ${count} Kochtagen. Aktiviere bei Bedarf weitere Geräte in den Einstellungen.`
    );
  } else {
    notices.push(
      'Für die gewählten Küchengeräte gab es keine exakten Treffer — es wurden alle Rezepte als Ausweichlösung berücksichtigt.'
    );
  }

  const chosen = [];
  const chosenIds = new Set();
  const sourceCounts = {};
  let spentSoFar = 0;

  // Greedy-Auswahl mit mehrdimensionalem Scoring (skaliert pro Kochsession-Portionenzahl)
  const maxSlots = Math.min(count, pool.length);
  for (let slot = 0; slot < maxSlots; slot++) {
    const slotPortions = sessions[slot].totalPortions;
    const remainingBudget = budget - spentSoFar;
    const remainingSlots = maxSlots - slot;
    let best = null;

    for (const recipe of pool) {
      if (chosenIds.has(recipe.id)) continue;
      let { score, costInfo } = scoreCandidate({
        recipe,
        currentSelected: chosen,
        targets,
        remainingBudget,
        remainingSlots,
        storeId,
        pantryTags,
        pantryMode,
        portionsPerRecipe: slotPortions,
        sourceCounts
      });
      // Bonus für Hauptgerichte mit passendem Left-Over-Rezept
      if (includeLeftovers && getLeftoverSuggestionsForRecipe(allRecipes, recipe.id).length > 0) {
        score += 14;
      }
      if (!best || score > best.score) {
        best = { recipe, score, costInfo };
      }
    }

    if (!best) break;
    chosen.push(best.recipe);
    chosenIds.add(best.recipe.id);
    spentSoFar += best.costInfo.buyCost;
    sourceCounts[best.recipe.source] = (sourceCounts[best.recipe.source] || 0) + 1;
  }

  // 2. Durchgang: Wenn über Budget, versuche teures Gericht gegen günstigeres zu tauschen
  if (budget > 0 && spentSoFar > budget) {
    for (let i = 0; i < chosen.length && spentSoFar > budget; i++) {
      const slotPortions = sessions[i].totalPortions;
      const current = chosen[i];
      const currentCost = evaluateRecipeCost(current, slotPortions, storeId, pantryTags).buyCost;
      let betterSwap = null;

      for (const candidate of pool) {
        if (chosenIds.has(candidate.id)) continue;
        const candCost = evaluateRecipeCost(candidate, slotPortions, storeId, pantryTags).buyCost;
        if (candCost >= currentCost - 0.5) continue;

        const beforeMet = evaluateTargets(chosen, targets).filter(
          (t) => t.desired > 0 && t.met
        ).length;
        const trial = [...chosen];
        trial[i] = candidate;
        const afterMet = evaluateTargets(trial, targets).filter(
          (t) => t.desired > 0 && t.met
        ).length;

        if (afterMet >= beforeMet) {
          if (!betterSwap || candCost < betterSwap.cost) {
            betterSwap = { recipe: candidate, cost: candCost };
          }
        }
      }

      if (betterSwap) {
        chosenIds.delete(current.id);
        chosenIds.add(betterSwap.recipe.id);
        chosen[i] = betterSwap.recipe;
        spentSoFar = spentSoFar - currentCost + betterSwap.cost;
      }
    }
  }

  // 1 Hauptgericht pro gewähltem Kochtag inkl. Essens- & Arbeits-Tagen
  const entries = chosen.map((recipe, index) => {
    const session = sessions[index];
    return {
      entryId: `entry-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
      recipeId: recipe.id,
      day: session.cookDay,
      prepForNextDays: session.isPrepAhead,
      eatDays: [...session.eatDays],
      workDays: [...session.workDays],
      homePortions: session.homePortions,
      basePortions: session.basePortions,
      extraPortions: session.extraPortions,
      portions: session.totalPortions,
      workLunchPortions: session.workPortions,
      note: '',
      leftoverOfEntryId: null
    };
  });

  // Optional: Passende Left-Over-Rezepte automatisch für den Folgetag einplanen
  if (includeLeftovers) {
    const usedLeftoverIds = new Set();
    const occupiedDays = new Set(entries.map((e) => e.day));
    const leftoverEntries = [];

    for (const mainEntry of entries) {
      const suggestions = getLeftoverSuggestionsForRecipe(allRecipes, mainEntry.recipeId).filter(
        (lo) => !usedLeftoverIds.has(lo.id) && enabledSources.has(lo.source)
      );
      if (suggestions.length === 0) continue;

      const loRecipe = suggestions[0];
      const baseDay =
        mainEntry.prepForNextDays && mainEntry.eatDays && mainEntry.eatDays.length > 0
          ? mainEntry.eatDays[mainEntry.eatDays.length - 1]
          : mainEntry.day;
      const nextDay = getNextDayId(baseDay);
      if (occupiedDays.has(nextDay)) continue;

      const availableForLeftover = mainEntry.portions - (mainEntry.workLunchPortions || 0);
      if (availableForLeftover < 2) continue;

      const loPortions = Math.max(1, Math.min(4, Math.floor(availableForLeftover / 2) || 1));
      usedLeftoverIds.add(loRecipe.id);
      occupiedDays.add(nextDay);
      leftoverEntries.push({
        entryId: `leftover-${Date.now()}-${leftoverEntries.length}-${Math.random().toString(36).slice(2, 6)}`,
        recipeId: loRecipe.id,
        day: nextDay,
        prepForNextDays: false,
        eatDays: [nextDay],
        workDays: [],
        homePortions: loPortions,
        portions: loPortions,
        workLunchPortions: 0,
        note: '',
        leftoverOfEntryId: mainEntry.entryId
      });
      spentSoFar += evaluateRecipeCost(loRecipe, loPortions, storeId, pantryTags).buyCost;
    }

    entries.push(...leftoverEntries);
  }

  const allChosenRecipes = entries
    .map((e) => allRecipes.find((r) => r.id === e.recipeId))
    .filter(Boolean);

  if (count > pool.length) {
    notices.push(
      `Der Katalog enthält aktuell ${pool.length} passende Hauptgerichte. Füge eigene Rezepte hinzu, um noch mehr Vielfalt zu planen.`
    );
  }

  if (sessionSummary.unassignedEatDays.length > 0) {
    const labels = sessionSummary.unassignedEatDays
      .map((id) => WEEKDAYS.find((w) => w.id === id)?.short || id)
      .join(', ');
    notices.push(
      `Für Essen an ${labels} war kein vorheriger Kochtag markiert. Markiere bei Bedarf einen früheren Kochtag (z. B. am Vortag oder Sonntag).`
    );
  }

  if (sessionSummary.unassignedWorkDays.length > 0) {
    const labels = sessionSummary.unassignedWorkDays
      .map((id) => WEEKDAYS.find((w) => w.id === id)?.short || id)
      .join(', ');
    notices.push(
      `Für Reste zur Arbeit an ${labels} war kein vorheriger Kochtag markiert.`
    );
  }

  const targetSummary = evaluateTargets(allChosenRecipes, targets);
  const unmet = targetSummary.filter((t) => t.desired > 0 && !t.met);
  if (unmet.length > 0) {
    notices.push(
      `Nicht alle Zählwerte konnten exakt erfüllt werden (${unmet
        .map((u) => `${u.short}: ${u.actual}/${u.desired}`)
        .join(', ')}).`
    );
  }

  if (budget > 0 && roundChf(spentSoFar) > budget) {
    notices.push(
      `Geschätzte Zukäufe (${formatChf(spentSoFar)}) liegen über dem Wochenbudget (${formatChf(budget)}). Tipp: Discounter wählen, Vorräte ergänzen oder Gourmet-Gerichte tauschen.`
    );
  }

  return {
    createdAt: new Date().toISOString(),
    store: storeId,
    budgetChf: budget,
    pantryMode,
    workLunch,
    includeLeftovers,
    entries,
    notices
  };
}

/**
 * Liefert passende Alternativen zum Tauschen eines einzelnen Menüplan-Eintrags.
 */
export function getSwapAlternatives(allRecipes, plan, entryId, planInput, appliances, limit = 8) {
  const entry = plan.entries.find((e) => e.entryId === entryId);
  if (!entry) return [];

  const usedIds = new Set(plan.entries.map((e) => e.recipeId));
  const enabledSources = new Set(
    planInput.enabledSources && planInput.enabledSources.length > 0
      ? planInput.enabledSources
      : ['swissmilk', 'fooby', 'meintiptopf', 'gaultmillau', 'michelin', 'custom']
  );

  const others = plan.entries
    .filter((e) => e.entryId !== entryId)
    .map((e) => allRecipes.find((r) => r.id === e.recipeId))
    .filter(Boolean);

  const storeId = plan.store || planInput.store || 'migros';
  const pantryTags = planInput.pantry || [];

  const currentRecipe = allRecipes.find((r) => r.id === entry.recipeId);
  const swappingLeftover = Boolean(currentRecipe && currentRecipe.isLeftover);

  const candidates = allRecipes
    .filter((r) => {
      if (usedIds.has(r.id) || !enabledSources.has(r.source)) return false;
      if (!swappingLeftover && r.isLeftover) return false;
      return true;
    })
    .map((recipe) => {
      const compatible = isRecipeCompatibleWithAppliances(recipe, appliances);
      const { score, costInfo } = scoreCandidate({
        recipe,
        currentSelected: others,
        targets: planInput.targets || {},
        remainingBudget: Math.max(0, (plan.budgetChf || 0) - 0),
        remainingSlots: Math.max(1, plan.entries.length),
        storeId,
        pantryTags,
        pantryMode: plan.pantryMode,
        portionsPerRecipe: entry.portions,
        sourceCounts: {}
      });
      return {
        recipe,
        compatible,
        score: compatible ? score + 20 : score - 40,
        costInfo
      };
    })
    .sort((a, b) => b.score - a.score);

  return candidates.slice(0, limit);
}

/**
 * Fasst alle Zutaten des aktuellen Menüplans zu einer Einkaufsliste zusammen.
 */
export function buildShoppingList(allRecipes, plan, pantryTags, customItems = []) {
  const storeId = (plan && plan.store) || 'migros';
  const factor = getStoreFactor(storeId);
  const map = new Map();

  for (const entry of (plan && plan.entries) || []) {
    const recipe = allRecipes.find((r) => r.id === entry.recipeId);
    if (!recipe) continue;
    const scale = (entry.portions || recipe.basePortions || 2) / (recipe.basePortions || 2);

    for (const ing of recipe.ingredients || []) {
      if (ing.isLeftoverBase) continue;
      const key = `${normalizeText(ing.name)}|${normalizeText(ing.unit || '')}`;
      const inPantry = isIngredientInPantry(ing, pantryTags);
      const amount = (Number(ing.amount) || 0) * scale;
      const chf = (Number(ing.chf) || 0) * scale * factor;

      if (map.has(key)) {
        const existing = map.get(key);
        existing.amount += amount;
        existing.chf += chf;
        if (!existing.sources.includes(recipe.title)) {
          existing.sources.push(recipe.title);
        }
        existing.inPantry = existing.inPantry && inPantry;
      } else {
        map.set(key, {
          key,
          name: ing.name,
          amount,
          unit: ing.unit || '',
          aisle: AISLES.includes(ing.aisle) ? ing.aisle : 'Sonstiges',
          chf,
          inPantry,
          sources: [recipe.title],
          isCustom: false
        });
      }
    }
  }

  for (const custom of customItems) {
    const key = `custom-${custom.id}`;
    map.set(key, {
      key,
      customId: custom.id,
      name: custom.name,
      amount: custom.amount || 0,
      unit: custom.unit || '',
      aisle: custom.aisle || 'Sonstiges',
      chf: Number(custom.chf || 0) * factor,
      inPantry: false,
      sources: ['Manuell ergänzt'],
      isCustom: true
    });
  }

  return Array.from(map.values())
    .map((item) => ({
      ...item,
      chf: roundChf(item.chf),
      amountLabel: formatIngredientAmount(item.amount, item.unit)
    }))
    .sort((a, b) => {
      const ai = AISLES.indexOf(a.aisle);
      const bi = AISLES.indexOf(b.aisle);
      if (ai !== bi) return ai - bi;
      return a.name.localeCompare(b.name, 'de-CH');
    });
}

export function formatIngredientAmount(amount, unit) {
  if (!amount || amount <= 0) return unit ? unit : '';
  const rounded = amount >= 10 ? Math.round(amount) : Math.round(amount * 10) / 10;
  const formatted = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(1).replace('.', ',');
  return unit ? `${formatted} ${unit}` : formatted;
}

/**
 * Parst einfache Freitext-Zutatenzeilen für eigene Rezepte (z. B. «400 g Spaghetti»).
 */
export function parseIngredientLines(text) {
  const lines = String(text || '')
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  return lines.map((line) => {
    const match = line.match(/^(\d+(?:[.,]\d+)?)\s*(g|kg|ml|dl|l|EL|TL|Stk\.?|Stück|Zehen?|Bund|Dose|Dosen)?\s+(.+)$/i);
    let amount = 1;
    let unit = 'Stk.';
    let name = line;

    if (match) {
      amount = parseFloat(match[1].replace(',', '.')) || 1;
      unit = (match[2] || 'Stk.').trim();
      name = match[3].trim();
    }

    const norm = normalizeText(name);
    let aisle = 'Sonstiges';
    let chf = 2.2;

    for (const [hintKey, info] of Object.entries(INGREDIENT_PRICE_HINTS)) {
      if (norm.includes(normalizeText(hintKey))) {
        aisle = info.aisle;
        // Grobe Schätzung je nach Einheit
        if (unit.toLowerCase() === 'g') {
          chf = (amount / 100) * info.price;
        } else if (unit.toLowerCase() === 'kg') {
          chf = amount * 10 * info.price;
        } else if (unit.toLowerCase() === 'dl') {
          chf = Math.max(0.4, amount * 0.8);
        } else if (unit.toLowerCase() === 'el' || unit.toLowerCase() === 'tl') {
          chf = Math.max(0.3, amount * 0.35);
        } else {
          chf = Math.max(0.6, amount * info.price);
        }
        break;
      }
    }

    return {
      name,
      amount,
      unit,
      aisle,
      chf: roundChf(Math.min(35, Math.max(0.3, chf))),
      tags: norm.split(' ').filter((t) => t.length >= 3)
    };
  });
}

/**
 * Erkennt automatisch eine der 5 bekannten Schweizer Rezeptquellen aus einer URL.
 */
export function detectSourceFromUrl(url) {
  const lower = String(url || '').toLowerCase();
  if (lower.includes('swissmilk.ch')) return 'swissmilk';
  if (lower.includes('fooby.ch')) return 'fooby';
  if (lower.includes('meintiptopf.ch') || lower.includes('derkleinetiptopf.ch')) return 'meintiptopf';
  if (lower.includes('gaultmillau.ch')) return 'gaultmillau';
  if (lower.includes('guide.michelin.com') || lower.includes('michelin.com')) return 'michelin';
  return 'custom';
}
