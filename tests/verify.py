#!/usr/bin/env python3
"""
Verifikations-Skript für Menüplan Schweiz:
1. Prüft manifest.webmanifest und alle referenzierten lokalen Dateien
2. Prüft Rezept-Katalog, Config, Export und Planungs-Engine mit JavaScriptCore (jsc)
3. Prüft auf unerwartetes 'ß' in UI/Config/README (Schweizer Rechtschreibung)
"""

import json
import os
import re
import subprocess
import sys
import tempfile

ROOT = "/Users/therealgieri/App"
JSC = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc"

errors = []

# 1. Manifest prüfen
manifest_path = os.path.join(ROOT, "manifest.webmanifest")
with open(manifest_path, "r", encoding="utf-8") as f:
    manifest = json.load(f)

for icon in manifest.get("icons", []):
    rel = icon["src"].lstrip("./")
    full = os.path.join(ROOT, rel)
    if not os.path.exists(full):
        errors.append(f"Icon fehlt: {full}")

# 2. Service Worker Assets prüfen
sw_text = open(os.path.join(ROOT, "sw.js"), "r", encoding="utf-8").read()
for m in re.findall(r"'(\./[^']+)'", sw_text):
    if m == "./":
        continue
    full = os.path.join(ROOT, m.lstrip("./"))
    if not os.path.exists(full):
        errors.append(f"SW Asset fehlt: {full}")

# 3. Schweizer Rechtschreibung (kein 'ß') & keine Emojis in UI/Daten
EMOJI_RE = re.compile(r"[\U0001F300-\U0001FAFF\U00002300-\U000023FF\U00002600-\U000027BF\U0001F1E6-\U0001F1FF\uFE0F]")
for rel in ["index.html", "README.md", "js/config.js", "js/icons.js", "js/ui.js", "js/planner.js", "js/stock.js", "js/receipt.js", "js/export.js", "js/data/catalog.js"]:
    content = open(os.path.join(ROOT, rel), "r", encoding="utf-8").read()
    # Ignoriere die Replace-Regel in normalizeText
    cleaned = content.replace("replace(/ß/g, 'ss')", "")
    if "ß" in cleaned:
        errors.append(f"Eszett (ß) gefunden in {rel}")
    if rel != "README.md":
        emojis = [c for c in EMOJI_RE.findall(content) if c != "\u2713"]
        if emojis:
            errors.append(f"Emoji(s) gefunden in {rel}: {''.join(set(emojis))}")

# 4. Syntax-Check aller JS-Dateien + Logiktests in JavaScriptCore
def strip_esm(code):
    code = re.sub(r"^\s*import\s+[\s\S]*?from\s+['\"][^'\"]+['\"];?\s*$", "", code, flags=re.MULTILINE)
    code = re.sub(r"^\s*export\s+(default\s+)?", "", code, flags=re.MULTILINE)
    return code

bundle_parts = []
for rel in ["js/config.js", "js/icons.js", "js/data/catalog.js", "js/planner.js", "js/stock.js", "js/receipt.js", "js/export.js"]:
    raw = open(os.path.join(ROOT, rel), "r", encoding="utf-8").read()
    bundle_parts.append(f"// === {rel} ===\n" + strip_esm(raw))

test_harness = r"""
function assert(cond, msg) {
  if (!cond) {
    throw new Error('ASSERT FAIL: ' + msg);
  }
}

// Katalog-Integrität prüfen
assert(Array.isArray(CATALOG) && CATALOG.length >= 2500, 'Katalog hat >= 2500 Rezepte (ist ' + CATALOG.length + ')');
const ids = new Set();
const sourceIds = new Set(SOURCES.map(s => s.id));
const catIds = new Set(CATEGORIES.map(c => c.id));
const appIds = new Set(APPLIANCES.map(a => a.id));
const usedSources = new Set();

for (const r of CATALOG) {
  assert(!ids.has(r.id), 'Doppelte Rezept-ID: ' + r.id);
  ids.add(r.id);
  assert(sourceIds.has(r.source), 'Unbekannte Quelle: ' + r.source + ' in ' + r.id);
  usedSources.add(r.source);
  assert(typeof r.url === 'string' && r.url.startsWith('https://'), 'Ungültige URL in ' + r.id);
  assert(r.linkType === 'direct', 'Kein direkter Rezept-Link in ' + r.id);
  assert(detectSourceFromUrl(r.url) === r.source, 'URL passt nicht zur Quelle in ' + r.id + ': ' + r.url);
  assert(r.ingredients && r.ingredients.length >= 2, 'Zu wenige Zutaten in ' + r.id);
  for (const c of r.categories) assert(catIds.has(c), 'Unbekannte Kategorie ' + c + ' in ' + r.id);
  for (const a of r.appliances) assert(appIds.has(a), 'Unbekanntes Gerät ' + a + ' in ' + r.id);
}

for (const needed of ['swissmilk', 'fooby', 'meintiptopf', 'gaultmillau', 'michelin', 'bettybossi', 'schweizerfleisch']) {
  assert(usedSources.has(needed), 'Quelle fehlt im Katalog: ' + needed);
}

// Test: Planer mit Standard-Wochenschema (Mo/Do kochen & essen, Di/Fr Arbeit Reste; Left-Overs standardmässig aus)
assert(DEFAULT_PLAN_INPUT.includeLeftovers === false, 'Left-Over-Rezepte sind standardmässig nicht angewählt');
const plan = generateMenuPlan(CATALOG, { ...DEFAULT_PLAN_INPUT }, ['kochherd', 'backofen', 'stabmixer']);
assert(plan.entries.length === 2, 'Plan ohne Leftovers enthält exakt 2 Hauptgerichte (1 pro Kochtag)');
assert(plan.entries.every(e => e.day === 'mo' || e.day === 'do'), 'Alle Tage sind Mo oder Do');
assert(plan.entries.every(e => e.workLunchPortions === 1), 'Jedes Hauptgericht reserviert 1 Portion für die Arbeit');
assert(plan.entries.every(e => e.portions === 3 && e.homePortions === 2), 'Standard: 2 Port. Essen + 1 Port. Arbeit = 3 Port.');
assert(new Set(plan.entries.map(e => e.recipeId)).size === 2, 'Keine doppelten Rezepte');

// Test: Dienstag Abend vorkochen für Mittwoch & Donnerstag (inkl. Reste zur Arbeit)
const tuePrepSchedule = {
  mo: { cook: false, eat: false, workLeftover: false, prepForNextDays: false },
  di: { cook: true,  eat: false, workLeftover: false, prepForNextDays: false },
  mi: { cook: false, eat: true,  workLeftover: true,  prepForNextDays: false },
  do: { cook: false, eat: true,  workLeftover: true,  prepForNextDays: false },
  fr: { cook: false, eat: false, workLeftover: false, prepForNextDays: false },
  sa: { cook: false, eat: false, workLeftover: false, prepForNextDays: false },
  so: { cook: false, eat: false, workLeftover: false, prepForNextDays: false }
};
const tueSessions = computeCookingSessions(tuePrepSchedule, { portionsPerMeal: 2, workPortionsPerDay: 1 });
assert(tueSessions.sessions.length === 1, 'Genau 1 Kochsession am Dienstag');
assert(tueSessions.sessions[0].cookDay === 'di', 'Kochtag ist Dienstag');
assert(tueSessions.sessions[0].isPrepAhead === true, 'Dienstag wird automatisch als Vorkoch-Abend erkannt');
assert(tueSessions.sessions[0].eatDays.join(',') === 'mi,do', 'Dienstag versorgt Essen an Mi & Do');
assert(tueSessions.sessions[0].workDays.join(',') === 'mi,do', 'Dienstag versorgt Arbeits-Reste an Mi & Do');
assert(tueSessions.sessions[0].homePortions === 4 && tueSessions.sessions[0].workPortions === 2 && tueSessions.sessions[0].totalPortions === 6, 'Portionen: 4 Essen + 2 Arbeit = 6 Portionen');
assert(tueSessions.unassignedEatDays.length === 0 && tueSessions.unassignedWorkDays.length === 0, 'Keine unzugeordneten Tage');

const tuePrepPlan = generateMenuPlan(CATALOG, {
  ...DEFAULT_PLAN_INPUT,
  includeLeftovers: false,
  weekSchedule: tuePrepSchedule,
  portionsPerMeal: 2,
  workPortionsPerDay: 1
}, ['kochherd', 'backofen', 'stabmixer']);
assert(tuePrepPlan.entries.length === 1, 'Dienstag-Vorkoch-Plan enthält 1 Hauptgericht');
assert(tuePrepPlan.entries[0].day === 'di' && tuePrepPlan.entries[0].prepForNextDays === true, 'Eintrag ist als Di-Abend-Vorkochen markiert');
assert(tuePrepPlan.entries[0].portions === 6 && tuePrepPlan.entries[0].workLunchPortions === 2, 'Eintrag skaliert auf 6 Portionen (2 davon Arbeit)');

// Test: Grundportionen + Extra-Portionen pro einzelner Kochsession getrennt sichtbar & summiert
const extraSchedule = {
  mo: { cook: true,  eat: true,  workLeftover: false, prepForNextDays: false, extraPortions: 0 },
  di: { cook: false, eat: false, workLeftover: true,  prepForNextDays: false, extraPortions: 0 },
  mi: { cook: false, eat: false, workLeftover: false, prepForNextDays: false, extraPortions: 0 },
  do: { cook: true,  eat: true,  workLeftover: false, prepForNextDays: false, extraPortions: 3 },
  fr: { cook: false, eat: false, workLeftover: true,  prepForNextDays: false, extraPortions: 0 },
  sa: { cook: false, eat: false, workLeftover: false, prepForNextDays: false, extraPortions: 0 },
  so: { cook: false, eat: false, workLeftover: false, prepForNextDays: false, extraPortions: 0 }
};
const extraSessions = computeCookingSessions(extraSchedule, { portionsPerMeal: 2, workPortionsPerDay: 1 });
assert(extraSessions.sessions[0].basePortions === 3 && extraSessions.sessions[0].extraPortions === 0 && extraSessions.sessions[0].totalPortions === 3, 'Montag: 3 Basis + 0 Extra = 3');
assert(extraSessions.sessions[1].basePortions === 3 && extraSessions.sessions[1].extraPortions === 3 && extraSessions.sessions[1].totalPortions === 6, 'Donnerstag: 3 Basis + 3 Extra = 6');
assert(extraSessions.totalBasePortions === 6 && extraSessions.totalExtraPortions === 3 && extraSessions.totalPortions === 9, 'Summe: 6 Basis + 3 Extra = 9 Portionen');
const extraPlan = generateMenuPlan(CATALOG, {
  ...DEFAULT_PLAN_INPUT,
  includeLeftovers: false,
  weekSchedule: extraSchedule,
  portionsPerMeal: 2,
  workPortionsPerDay: 1
}, ['kochherd', 'backofen', 'stabmixer']);
assert(extraPlan.entries[1].basePortions === 3 && extraPlan.entries[1].extraPortions === 3 && extraPlan.entries[1].portions === 6, 'Plan-Eintrag übernimmt Basis + Extra korrekt');

// Test: Montag kocht für Mo+Di, Dienstag Abend kocht explizit vor (prepForNextDays=true) für Mi+Do
const overlapPrepSchedule = {
  mo: { cook: true,  eat: true,  workLeftover: false, prepForNextDays: false },
  di: { cook: true,  eat: true,  workLeftover: true,  prepForNextDays: true  },
  mi: { cook: false, eat: true,  workLeftover: true,  prepForNextDays: false },
  do: { cook: false, eat: true,  workLeftover: true,  prepForNextDays: false },
  fr: { cook: false, eat: false, workLeftover: false, prepForNextDays: false },
  sa: { cook: false, eat: false, workLeftover: false, prepForNextDays: false },
  so: { cook: false, eat: false, workLeftover: false, prepForNextDays: false }
};
const overlapSessions = computeCookingSessions(overlapPrepSchedule, { portionsPerMeal: 1, workPortionsPerDay: 1 });
assert(overlapSessions.sessions.length === 2, '2 Kochsessions (Mo & Di Abend)');
assert(overlapSessions.sessions[0].eatDays.join(',') === 'mo,di' && overlapSessions.sessions[0].workDays.join(',') === 'di', 'Montag versorgt Mo+Di Essen und Di Arbeit');
assert(overlapSessions.sessions[1].isPrepAhead === true && overlapSessions.sessions[1].eatDays.join(',') === 'mi,do' && overlapSessions.sessions[1].workDays.join(',') === 'mi,do', 'Dienstag Abend versorgt Mi+Do Essen und Mi+Do Arbeit');

// Test: Sonntag Abend kochen versorgt Montag & Dienstag (Wochenübergang)
const sunPrepSchedule = {
  mo: { cook: false, eat: true,  workLeftover: true,  prepForNextDays: false },
  di: { cook: false, eat: true,  workLeftover: true,  prepForNextDays: false },
  mi: { cook: false, eat: false, workLeftover: false, prepForNextDays: false },
  do: { cook: false, eat: false, workLeftover: false, prepForNextDays: false },
  fr: { cook: false, eat: false, workLeftover: false, prepForNextDays: false },
  sa: { cook: false, eat: false, workLeftover: false, prepForNextDays: false },
  so: { cook: true,  eat: false, workLeftover: false, prepForNextDays: false }
};
const sunSessions = computeCookingSessions(sunPrepSchedule, { portionsPerMeal: 1, workPortionsPerDay: 1 });
assert(sunSessions.sessions.length === 1 && sunSessions.sessions[0].cookDay === 'so', 'Sonntag ist Kochtag');
assert(sunSessions.sessions[0].eatDays.join(',') === 'mo,di' && sunSessions.sessions[0].workDays.join(',') === 'mo,di', 'Sonntag versorgt Mo & Di');

// Test: Unzugeordnete Tage werden erkannt (z. B. Mo Essen bei nur Di Kochen)
const unassignedSchedule = {
  mo: { cook: false, eat: true,  workLeftover: false, prepForNextDays: false },
  di: { cook: true,  eat: true,  workLeftover: false, prepForNextDays: false },
  mi: { cook: false, eat: false, workLeftover: false, prepForNextDays: false },
  do: { cook: false, eat: false, workLeftover: false, prepForNextDays: false },
  fr: { cook: false, eat: false, workLeftover: false, prepForNextDays: false },
  sa: { cook: false, eat: false, workLeftover: false, prepForNextDays: false },
  so: { cook: false, eat: false, workLeftover: false, prepForNextDays: false }
};
const unassignedRes = computeCookingSessions(unassignedSchedule, { portionsPerMeal: 2, workPortionsPerDay: 1 });
assert(unassignedRes.unassignedEatDays.join(',') === 'mo', 'Montag ohne vorherigen Kochtag wird als unzugeordnet gemeldet');

// Test: Gekocht wird grundsätzlich abends — Reste vom Montag können NICHT am selben Montag zur Arbeit mitgenommen werden
const sameDayWorkSchedule = {
  mo: { cook: true,  eat: true,  workLeftover: true,  prepForNextDays: false },
  di: { cook: false, eat: false, workLeftover: true,  prepForNextDays: false },
  mi: { cook: false, eat: false, workLeftover: false, prepForNextDays: false },
  do: { cook: false, eat: false, workLeftover: false, prepForNextDays: false },
  fr: { cook: false, eat: false, workLeftover: false, prepForNextDays: false },
  sa: { cook: false, eat: false, workLeftover: false, prepForNextDays: false },
  so: { cook: false, eat: false, workLeftover: false, prepForNextDays: false }
};
const sameDayWorkRes = computeCookingSessions(sameDayWorkSchedule, { portionsPerMeal: 2, workPortionsPerDay: 1 });
assert(sameDayWorkRes.sessions[0].workDays.join(',') === 'di', 'Montag-Abend-Kochen versorgt nur Di (nicht Mo!) für die Arbeit');
assert(sameDayWorkRes.unassignedWorkDays.join(',') === 'mo', 'Montag-Arbeit ohne früheren Kochabend wird als unzugeordnet gemeldet');
assert(sameDayWorkRes.sessions[0].totalPortions === 3, 'Montag kocht 2 Essen + 1 Arbeit (Di) = 3 Portionen');

// Test: Mittag & Abend getrennt, Sperre für Reste zur Arbeit bei Mittag Kochen/Essen & individuelle Portionen pro Tag/Mahlzeit
const lunchDinnerSchedule = {
  mo: { cookLunch: true, cookDinner: false, eatLunch: true, eatDinner: true, workLeftover: true, lunchPortions: 3, dinnerPortions: 4 },
  di: { cookLunch: false, cookDinner: true, eatLunch: true, eatDinner: true, workLeftover: true, lunchPortions: 2, dinnerPortions: 5 },
  mi: { cookLunch: false, cookDinner: false, eatLunch: false, eatDinner: false, workLeftover: true, workPortions: 2 },
  do: { cookLunch: false, cookDinner: false, eatLunch: false, eatDinner: false, workLeftover: false },
  fr: { cookLunch: false, cookDinner: false, eatLunch: false, eatDinner: false, workLeftover: false },
  sa: { cookLunch: false, cookDinner: false, eatLunch: false, eatDinner: false, workLeftover: false },
  so: { cookLunch: false, cookDinner: false, eatLunch: false, eatDinner: false, workLeftover: false }
};
const ldResolved = resolveWeekSchedule({ weekSchedule: lunchDinnerSchedule });
assert(isWorkLeftoverBlockedForDay(ldResolved.mo) === true && ldResolved.mo.workLeftover === false, 'Mo Mittag Kochen/Essen sperrt Reste zur Arbeit am selben Tag');
assert(isWorkLeftoverBlockedForDay(ldResolved.di) === true && ldResolved.di.workLeftover === false, 'Di Mittag Essen sperrt Reste zur Arbeit am selben Tag');
assert(isWorkLeftoverBlockedForDay(ldResolved.mi) === false && ldResolved.mi.workLeftover === true, 'Mi ohne Mittag zu Hause erlaubt Reste zur Arbeit');

const ldRes = computeCookingSessions(lunchDinnerSchedule, { portionsPerMeal: 2, workPortionsPerDay: 1 });
assert(ldRes.sessions.length === 2, 'Genau 2 Kochsessions (Mo Mittag & Di Abend)');
assert(ldRes.sessions[0].cookDay === 'mo' && ldRes.sessions[0].meal === 'lunch', 'Erste Session ist Montag Mittag');
assert(ldRes.sessions[0].homePortions === 9 && ldRes.sessions[0].totalPortions === 9, 'Mo Mittag versorgt Mo Mittag (3) + Mo Abend (4) + Di Mittag (2) = 9 Port. (ist ' + ldRes.sessions[0].totalPortions + ')');
assert(ldRes.sessions[1].cookDay === 'di' && ldRes.sessions[1].meal === 'dinner', 'Zweite Session ist Dienstag Abend');
assert(ldRes.sessions[1].homePortions === 5 && ldRes.sessions[1].workPortions === 2 && ldRes.sessions[1].totalPortions === 7, 'Di Abend versorgt Di Abend (5) + Mi Arbeit (2) = 7 Port.');

const ldPlan = generateMenuPlan(CATALOG, {
  ...DEFAULT_PLAN_INPUT,
  includeLeftovers: false,
  weekSchedule: lunchDinnerSchedule,
  portionsPerMeal: 2,
  workPortionsPerDay: 1
}, ['kochherd', 'backofen', 'stabmixer']);
assert(ldPlan.entries.length === 2 && ldPlan.entries[0].meal === 'lunch' && ldPlan.entries[0].portions === 9 && ldPlan.entries[1].meal === 'dinner' && ldPlan.entries[1].portions === 7, 'Plan übernimmt Mittag/Abend-Sessions und individuelle Portionen korrekt');

// Test: Suppe zur Arbeit nicht möglich (Erkennung, Planung, Budget-Swap, Alternativen & Einzel-Neu-Würfeln)
assert(isSoupRecipe({ title: 'Cremige Kürbissuppe' }) === true, 'Erkennt Kürbissuppe als Suppe');
assert(isSoupRecipe({ title: 'Bündner Gerstensuppe' }) === true, 'Erkennt Gerstensuppe als Suppe');
assert(isSoupRecipe({ title: 'Pho Bo - vietnamesische Nudelsuppe' }) === true, 'Erkennt Pho als Suppe');
assert(isSoupRecipe({ title: 'Grünes Kräuter-Gazpacho mit Bio-Ei' }) === true, 'Erkennt Gazpacho als Suppe');
assert(isSoupRecipe({ title: 'Tantanmen mit Ramen-Nudeln' }) === true, 'Erkennt Ramen/Tantanmen als Suppe');
assert(isSoupRecipe({ title: 'Tom Kha Goong by Miss Chatsorn' }) === true, 'Erkennt Tom Kha als Suppe');
assert(isSoupRecipe({ title: 'Siedfleisch mit Suppengemüse und Meerrettich' }) === false, 'Suppengemüse wird NICHT fälschlich als Suppe eingestuft');
assert(isSoupRecipe({ title: 'Sugo vom Suppenhuhn und Nudeln mit Biss' }) === false, 'Suppenhuhn-Sugo wird NICHT fälschlich als Suppe eingestuft');
assert(isSoupRecipe({ title: 'Zürcher Geschnetzeltes' }) === false, 'Geschnetzeltes ist keine Suppe');

const soupOnlyCatalog = CATALOG.filter((r) => isSoupRecipe(r));
assert(soupOnlyCatalog.length >= 180, 'Katalog enthält >= 180 erkannte Suppen (ist ' + soupOnlyCatalog.length + ')');

// 50 Durchläufe inkl. knappem Budget, Vorrats-Modus mit Suppen-Zutaten & Neu-Würfeln:
// Kein einziger Eintrag mit workLunchPortions > 0 darf jemals eine Suppe sein!
const soupStressSeasons = ['winter', 'fruehling', 'sommer', 'herbst'];
for (let run = 0; run < 50; run++) {
  const seasonId = soupStressSeasons[run % soupStressSeasons.length];
  const stressPlan = generateMenuPlan(CATALOG, {
    ...DEFAULT_PLAN_INPUT,
    includeLeftovers: run % 2 === 0,
    budgetChf: run % 3 === 0 ? 22 : 75,
    pantryMode: run % 4 === 0,
    pantry: run % 4 === 0 ? ['Kürbis', 'Kartoffeln', 'Lauch', 'Bouillon', 'Rahm', 'Zwiebeln', 'Rüebli'] : [],
    targets: { fleisch: 0, fisch: 0, vegetarisch: 2, gesund: 2, schnell: 2, proteinreich: 0, vegan: 0, lowcarb: 0, gourmet: 0 }
  }, ['kochherd', 'backofen', 'stabmixer'], { seasonId, reroll: run % 2 === 1 });

  for (const e of stressPlan.entries) {
    const r = CATALOG.find((x) => x.id === e.recipeId);
    if (e.workLunchPortions > 0) {
      assert(!isSoupRecipe(r), 'Durchlauf ' + run + ': Suppe «' + r.title + '» darf NICHT für Arbeit-Reste eingeplant werden');
    }
  }

  // Auch Swap-Alternativen und Einzel-Neu-Würfeln dürfen für Arbeit-Tage keine Suppen vorschlagen
  if (run < 10 && stressPlan.entries.length > 0) {
    const workEntry = stressPlan.entries.find((e) => e.workLunchPortions > 0);
    if (workEntry) {
      const swapAlts = getSwapAlternatives(CATALOG, stressPlan, workEntry.entryId, DEFAULT_PLAN_INPUT, ['kochherd', 'backofen', 'stabmixer'], 25, { seasonId });
      assert(swapAlts.length > 0 && swapAlts.every((a) => !isSoupRecipe(a.recipe)), 'Swap-Alternativen für Arbeitstag enthalten keine Suppe');
      const rerolled = pickRerollRecipeForEntry(CATALOG, stressPlan, workEntry.entryId, DEFAULT_PLAN_INPUT, ['kochherd', 'backofen', 'stabmixer'], { seasonId });
      assert(rerolled && !isSoupRecipe(rerolled), 'Einzel-Neu-Würfeln für Arbeitstag liefert keine Suppe');
    }
  }
}

// Test: Legacy-Eingaben ohne weekSchedule (Abwärtskompatibilität)
const legacySingle = generateMenuPlan(CATALOG, { days: ['mo', 'do'], includeLeftovers: false, portionsPerRecipe: 1, workLunch: true }, ['kochherd', 'backofen', 'stabmixer']);
assert(legacySingle.entries.every(e => e.workLunchPortions === 0), 'Legacy: Bei 1 Portion bleibt keine Extra-Portion für die Arbeit');
const legacyNoWork = generateMenuPlan(CATALOG, { days: ['mo', 'do'], includeLeftovers: false, portionsPerRecipe: 4, workLunch: false }, ['kochherd', 'backofen', 'stabmixer']);
assert(legacyNoWork.entries.every(e => e.workLunchPortions === 0 && e.portions === 4), 'Legacy: Ohne Work-Lunch-Toggle sind 0 Portionen reserviert');

// Test: Left-Over-Verknüpfung (Risotto -> Arancini) & Anwendung direkt am Folgekochtag (max. 3 Tage)
const risotto = CATALOG.find(r => r.id === 'michelin-dinkelrisotto-baerlauch');
const aranciniSuggestions = getLeftoverSuggestionsForRecipe(CATALOG, risotto.id);
assert(aranciniSuggestions.some(r => r.id === 'leftover-arancini'), 'Risotto schlägt Arancini als Left-Over vor');

// Mo & Do (Abstand 3 Tage <= 3): Reste-Idee ersetzt Do direkt (kein ungeplanter Extra-Tag dazwischen!)
const leftoverPlan = generateMenuPlan(CATALOG, { ...DEFAULT_PLAN_INPUT, includeLeftovers: true }, ['kochherd', 'backofen', 'stabmixer']);
assert(leftoverPlan.entries.length === 2, 'Mo & Do mit Leftovers bleibt bei exakt 2 Kochtagen (kein ungeplanter Zwischentag)');
assert(leftoverPlan.entries[0].day === 'mo' && !leftoverPlan.entries[0].leftoverOfEntryId, 'Montag ist Hauptgericht');
assert(leftoverPlan.entries[1].day === 'do', 'Folgekochtag ist Donnerstag');
if (leftoverPlan.entries[1].leftoverOfEntryId) {
  assert(leftoverPlan.entries[1].leftoverOfEntryId === leftoverPlan.entries[0].entryId, 'Donnerstag ist Left-Over von Montag');
  assert(leftoverPlan.entries[1].portions === 3 && leftoverPlan.entries[1].workLunchPortions === 1, 'Donnerstag behält geplante Portionen & Arbeit-Reste');
}

// Mo & Fr (Abstand 4 Tage > 3): KEIN Left-Over am Folgekochtag
const farSchedule = {
  mo: { cook: true,  eat: true,  workLeftover: false, prepForNextDays: false, extraPortions: 0 },
  di: { cook: false, eat: false, workLeftover: false, prepForNextDays: false, extraPortions: 0 },
  mi: { cook: false, eat: false, workLeftover: false, prepForNextDays: false, extraPortions: 0 },
  do: { cook: false, eat: false, workLeftover: false, prepForNextDays: false, extraPortions: 0 },
  fr: { cook: true,  eat: true,  workLeftover: false, prepForNextDays: false, extraPortions: 0 },
  sa: { cook: false, eat: false, workLeftover: false, prepForNextDays: false, extraPortions: 0 },
  so: { cook: false, eat: false, workLeftover: false, prepForNextDays: false, extraPortions: 0 }
};
const farPlan = generateMenuPlan(CATALOG, { ...DEFAULT_PLAN_INPUT, weekSchedule: farSchedule, includeLeftovers: true }, ['kochherd', 'backofen', 'stabmixer']);
assert(farPlan.entries.length === 2 && farPlan.entries.every(e => !e.leftoverOfEntryId), 'Bei > 3 Tagen Abstand (Mo -> Fr) wird kein Left-Over angewendet');

// Einzelner Kochtag (nur Mo): kein ungeplanter Dienstag hinzugefügt
const singleDaySchedule = {
  mo: { cook: true,  eat: true,  workLeftover: false, prepForNextDays: false, extraPortions: 0 },
  di: { cook: false, eat: false, workLeftover: false, prepForNextDays: false, extraPortions: 0 },
  mi: { cook: false, eat: false, workLeftover: false, prepForNextDays: false, extraPortions: 0 },
  do: { cook: false, eat: false, workLeftover: false, prepForNextDays: false, extraPortions: 0 },
  fr: { cook: false, eat: false, workLeftover: false, prepForNextDays: false, extraPortions: 0 },
  sa: { cook: false, eat: false, workLeftover: false, prepForNextDays: false, extraPortions: 0 },
  so: { cook: false, eat: false, workLeftover: false, prepForNextDays: false, extraPortions: 0 }
};
const singleDayPlan = generateMenuPlan(CATALOG, { ...DEFAULT_PLAN_INPUT, weekSchedule: singleDaySchedule, includeLeftovers: true }, ['kochherd', 'backofen', 'stabmixer']);
assert(singleDayPlan.entries.length === 1 && singleDayPlan.entries[0].day === 'mo', 'Beim letzten/einzigen Kochtag wird kein ungeplanter Folgetag erzeugt');

// Manuelles Anwenden einer Reste-Idee via findNextCookEntry & applyLeftoverToNextCookDay
const mockEntries = [
  { entryId: 'e1', recipeId: 'michelin-dinkelrisotto-baerlauch', day: 'mo', portions: 4, eatDays: ['mo'], workDays: ['di'], workLunchPortions: 1, extraPortions: 1, leftoverOfEntryId: null },
  { entryId: 'e2', recipeId: 'fooby-shakshuka', day: 'mi', portions: 5, eatDays: ['mi', 'do'], workDays: ['do'], workLunchPortions: 1, extraPortions: 2, leftoverOfEntryId: null },
  { entryId: 'e3', recipeId: 'tiptopf-roesti', day: 'so', portions: 2, eatDays: ['so'], workDays: [], workLunchPortions: 0, extraPortions: 0, leftoverOfEntryId: null }
];
assert(findNextCookEntry(mockEntries, 'e1', 3)?.entryId === 'e2', 'Folgekochtag von Mo ist Mi (2 Tage)');
assert(findNextCookEntry(mockEntries, 'e2', 3) === null, 'So ist 4 Tage nach Mi (> 3 Tage) => kein Folgekochtag');
assert(findNextCookEntry(mockEntries, 'e3', 3) === null, 'Letzter Kochtag der Woche hat keinen Folgekochtag');
const applied = applyLeftoverToNextCookDay(mockEntries, 'e1', 'e2', 'leftover-arancini');
assert(applied.length === 3, 'Anzahl Kochtage bleibt unverändert');
assert(applied[1].recipeId === 'leftover-arancini' && applied[1].leftoverOfEntryId === 'e1', 'Mi wurde durch Arancini ersetzt');
assert(applied[1].portions === 5 && applied[1].extraPortions === 2 && applied[1].eatDays.join(',') === 'mi,do', 'Portionen & Essens-Tage von Mi blieben erhalten');

const arancini = CATALOG.find(r => r.id === 'leftover-arancini');
const aranciniCost = evaluateRecipeCost(arancini, 2, 'migros', []);
assert(aranciniCost.buyCost > 0 && aranciniCost.buyCost < 6, 'Arancini zählt nur Zusatz-Zutaten (nicht das Risotto)');

const aranciniOnlyPlan = {
  store: 'migros',
  entries: [{ entryId: 'lo-1', recipeId: 'leftover-arancini', day: 'di', portions: 2, leftoverOfEntryId: 'main-1' }]
};
const aranciniList = buildShoppingList(CATALOG, aranciniOnlyPlan, [], []);
assert(!aranciniList.some(i => i.name.includes('Reste vom Vortag')), 'Left-Over-Basis wird nicht doppelt auf die Einkaufsliste gesetzt');

// Test: Vorrats-Modus
const pantryInput = {
  ...DEFAULT_PLAN_INPUT,
  includeLeftovers: false,
  pantryMode: true,
  pantry: ['Kartoffeln', 'Rüebli', 'Zucchetti', 'Zwiebeln', 'Olivenöl', 'Pasta', 'Rahm', 'Parmesan', 'Eier', 'Bouillon'],
  budgetChf: 35,
  store: 'discounter'
};
const pantryPlan = generateMenuPlan(CATALOG, pantryInput, ['kochherd', 'backofen', 'stabmixer']);
assert(pantryPlan.entries.length === 2, 'Vorratsplan enthält 2 Hauptgerichte');

// Test: Laden-Preisfaktor
assert(getStoreFactor('discounter') < getStoreFactor('migros'), 'Discounter günstiger als Migros');
assert(getStoreFactor('coop') > getStoreFactor('migros'), 'Coop teurer als Migros');

// Test: Vollständige Zutaten ohne Abschneiden (z. B. Emmentaler-Knöpfli-Pfanne enthält Emmentaler, Bauernschinken & Halbrahm auf der Einkaufsliste!)
const emmRecipe = CATALOG.find(r => r.title === 'Emmentaler-Knöpfli-Pfanne');
assert(emmRecipe && emmRecipe.ingredients.length >= 12, 'Emmentaler-Knöpfli-Pfanne hat vollständige ungekürzte Zutaten (' + (emmRecipe ? emmRecipe.ingredients.length : 0) + ')');
const emmList = buildShoppingList(CATALOG, { store: 'migros', entries: [{ entryId: 'e-emm', recipeId: emmRecipe.id, day: 'mo', portions: 4 }] }, [], []);
assert(emmList.some(i => /emmentaler/i.test(i.name)), 'Emmentaler landet auf der Einkaufsliste für Emmentaler-Knöpfli-Pfanne');
assert(emmList.some(i => /schinken/i.test(i.name)), 'Bauernschinken landet auf der Einkaufsliste für Emmentaler-Knöpfli-Pfanne');
assert(emmList.some(i => /rahm/i.test(i.name)), 'Halbrahm landet auf der Einkaufsliste für Emmentaler-Knöpfli-Pfanne');

// Test: Einkaufsliste Aggregation & Export
const shopping = buildShoppingList(CATALOG, plan, DEFAULT_PLAN_INPUT.pantry, []);
assert(shopping.length >= 5, 'Einkaufsliste hat Artikel');
assert(shopping.every(i => i.inPantry === false), 'Ohne angegebene Vorräte ist kein Artikel fälschlicherweise abgehakt/vorrätig');
const text = formatShoppingListText(shopping.map(i => ({ ...i, done: i.inPantry })), { includePrices: true });
assert(text.length > 10 && text.includes('CHF'), 'Exporttext enthält CHF');

// Test: Strenge Vorrats-Erkennung (keine Fehl-Treffer bei ähnlichen Namen!)
assert(isIngredientInPantry({ name: 'Knoblauchzehen' }, ['Knoblauch']) === true, 'Knoblauch matcht Knoblauchzehen');
assert(isIngredientInPantry({ name: 'Lauch' }, ['Knoblauch']) === false, 'Knoblauch matcht NICHT Lauch');
assert(isIngredientInPantry({ name: 'Olivenöl extra vergine' }, ['Olivenöl']) === true, 'Olivenöl matcht natives Olivenöl');
assert(isIngredientInPantry({ name: 'Oliven schwarz' }, ['Olivenöl']) === false, 'Olivenöl matcht NICHT Oliven');
assert(isIngredientInPantry({ name: 'Rapsöl' }, ['Olivenöl']) === false, 'Olivenöl matcht NICHT Rapsöl');
assert(isIngredientInPantry({ name: 'Eier' }, ['Reis']) === false, 'Reis matcht NICHT Eier');
assert(isIngredientInPantry({ name: 'Reisnudeln' }, ['Reis']) === false, 'Reis matcht NICHT Reisnudeln');
assert(isIngredientInPantry({ name: 'Basmatireis' }, ['Reis']) === true, 'Reis matcht Basmatireis');
assert(isIngredientInPantry({ name: 'Kokosmilch' }, ['Milch']) === false, 'Milch matcht NICHT Kokosmilch');
assert(isIngredientInPantry({ name: 'Vollmilch' }, ['Milch']) === true, 'Milch matcht Vollmilch');
assert(isIngredientInPantry({ name: 'Paniermehl' }, ['Mehl']) === false, 'Mehl matcht NICHT Paniermehl');
assert(isIngredientInPantry({ name: 'mehligkochende Kartoffeln' }, ['Mehl']) === false, 'Mehl matcht NICHT mehligkochende Kartoffeln');
assert(isIngredientInPantry({ name: 'Weissmehl' }, ['Mehl']) === true, 'Mehl matcht Weissmehl');
assert(isIngredientInPantry({ name: 'Süsskartoffeln' }, ['Kartoffeln']) === false, 'Kartoffeln matcht NICHT Süsskartoffeln');
assert(isIngredientInPantry({ name: 'Kartoffeln festkochend' }, ['Kartoffeln']) === true, 'Kartoffeln matcht festkochende Kartoffeln');
assert(isIngredientInPantry({ name: 'Butternut-Kürbis' }, ['Butter']) === false, 'Butter matcht NICHT Butternut-Kürbis');
assert(isIngredientInPantry({ name: 'Frühlingszwiebeln' }, ['Zwiebeln']) === false, 'Zwiebeln matcht NICHT Frühlingszwiebeln');
assert(isIngredientInPantry({ name: 'rote Zwiebel' }, ['Zwiebeln']) === true, 'Zwiebeln matcht rote Zwiebel');
assert(isIngredientInPantry({ name: 'Salzwasser' }, []) === false, 'Salzwasser nicht vorrätig');
assert(isIngredientInPantry({ name: 'Meersalz' }, ['Salz']) === true, 'Gewürz Salz matcht Meersalz');
assert(isIngredientInPantry({ name: 'schwarze Pfefferkörner' }, ['Pfeffer']) === true, 'Gewürz Pfeffer matcht Pfefferkörner');
assert(isIngredientInPantry({ name: 'Paprikapulver' }, ['Paprika']) === true, 'Gewürz Paprika matcht Paprikapulver');
assert(isIngredientInPantry({ name: 'Muskatnuss' }, ['Muskat']) === true, 'Gewürz Muskat matcht Muskatnuss');
assert(isIngredientInPantry({ name: 'Lorbeerblatt' }, ['Lorbeerblätter']) === true, 'Lorbeerblätter matcht Lorbeerblatt');
assert(PANTRY_SUGGESTION_GROUPS.length === 3 && PANTRY_SUGGESTIONS.length >= 50, 'Schnell hinzufügen enthält >= 50 Vorräte inkl. Gewürze');
const shortcutUrl = buildAppleShortcutUrl(text, 'Einkaufsliste Erinnerungen');
assert(shortcutUrl.startsWith('shortcuts://run-shortcut?name='), 'Kurzbefehl-URL korrekt');

// Test: Intelligente Einkaufslisten-Angaben (Stück + g/kg-Äquivalent & Einheiten-Normalisierung)
assert(formatIngredientAmount(0.8, 'Stk.', 'Karotten') === '0,8 Stk. (ca. 70 g)', '0,8 Stk. Karotten zeigt Gramm-Äquivalent: ' + formatIngredientAmount(0.8, 'Stk.', 'Karotten'));
assert(formatIngredientAmount(0.8, 'Stk.', 'Rüebli') === '0,8 Stk. (ca. 70 g)', '0,8 Stk. Rüebli zeigt Gramm-Äquivalent');
assert(formatIngredientAmount(12, 'Stk.', 'Rüebli') === '12 Stk. (ca. 1 kg)', '12 Stk. Rüebli wechselt auf kg: ' + formatIngredientAmount(12, 'Stk.', 'Rüebli'));
assert(formatIngredientAmount(0.5, 'Stk.', 'Zucchetti') === '0,5 Stk. (ca. 130 g)', '0,5 Stk. Zucchetti zeigt Gramm-Äquivalent: ' + formatIngredientAmount(0.5, 'Stk.', 'Zucchetti'));
assert(formatIngredientAmount(2, 'Stk.', 'Eier') === '2 Stk.', 'Ganze Eier bleiben ohne Grammangabe');
assert(formatIngredientAmount(1250, 'g', 'Kartoffeln') === '1,25 kg', '1250 g wechselt automatisch auf 1,25 kg');
assert(formatIngredientAmount(15, 'dl', 'Milch') === '1,5 l', '15 dl wechselt automatisch auf 1,5 l');

// Test: Menüplan PDF-Export (Mo–So Wochenübersicht + Zutatenliste pro Gericht)
const pdfHtml = buildMenuPlanPdfHtml({
  plan: tuePrepPlan,
  allRecipes: CATALOG,
  pantryTags: DEFAULT_PLAN_INPUT.pantry,
  storeLabel: 'Migros',
  seasonLabel: 'Winter'
});
assert(pdfHtml.includes('Montag') && pdfHtml.includes('Sonntag'), 'PDF enthält alle Wochentage Mo–So');
assert(pdfHtml.includes('Abends vorkochen'), 'PDF markiert Vorkoch-Abend (Dienstag)');
assert(pdfHtml.includes('vorgekocht am Di'), 'PDF zeigt an den Folgetagen, wann vorgekocht wurde');
assert(pdfHtml.includes('Zutatenliste pro Gericht'), 'PDF enthält Zutatenliste pro Gericht');
assert(pdfHtml.includes('migros.ch'), 'PDF nennt Migros als Preisbasis');

// Test: Einkaufsliste PDF-Export (buildShoppingListPdfHtml)
const shopPdfHtml = buildShoppingListPdfHtml({
  items: shopping.map((i, idx) => ({ ...i, done: idx === 0 })),
  storeLabel: 'Migros',
  includePrices: true,
  dishTitles: ['Testgericht']
});
assert(shopPdfHtml.includes('<h1>Einkaufsliste</h1>'), 'Einkaufsliste-PDF enthält Titel');
assert(shopPdfHtml.includes('pdf-shop-box'), 'Einkaufsliste-PDF enthält Abhak-Kästchen');
assert(shopPdfHtml.includes('Bereits vorrätig / abgehakt (1)'), 'Einkaufsliste-PDF trennt abgehakte/vorrätige Artikel sauber');
assert(shopPdfHtml.includes('migros.ch'), 'Einkaufsliste-PDF nennt Preisbasis migros.ch');

// Test: URL Quellenerkennung & Zutaten-Parser
assert(detectSourceFromUrl('https://www.swissmilk.ch/de/rezepte-kochideen/') === 'swissmilk', 'Erkennt swissmilk');
assert(detectSourceFromUrl('https://fooby.ch/de/rezepte/14870/kuerbis-spinat-lasagne') === 'fooby', 'Erkennt fooby');
assert(detectSourceFromUrl('https://meintiptopf.ch/rezepte/317') === 'meintiptopf', 'Erkennt meintiptopf');
assert(detectSourceFromUrl('https://www.gaultmillau.ch/rezepte/hackbraten-mit-stock-122677') === 'gaultmillau', 'Erkennt gaultmillau');
assert(detectSourceFromUrl('https://guide.michelin.com/de/de/article/dining-in/rezept-dinkelrisotto-baerlauch-confiertes-eigelb') === 'michelin', 'Erkennt michelin');
assert(detectSourceFromUrl('https://www.bettybossi.ch/de/rezepte/rezept/zwiebel-im-pouletmantel-10002343/') === 'bettybossi', 'Erkennt bettybossi');
assert(detectSourceFromUrl('https://schweizerfleisch.ch/rezepte/gerstensuppe-mit-siedfleisch-und-speck') === 'schweizerfleisch', 'Erkennt schweizerfleisch');

const parsed = parseIngredientLines('400 g Spaghetti\n2 Stk. Eier\n2 dl Rahm');
assert(parsed.length === 3 && parsed[0].amount === 400 && parsed[0].unit === 'g', 'Zutaten-Parser funktioniert');

// Test: Swap-Alternativen
const alts = getSwapAlternatives(CATALOG, plan, plan.entries[0].entryId, DEFAULT_PLAN_INPUT, ['kochherd', 'backofen', 'stabmixer']);
assert(alts.length > 0 && alts.every(a => !plan.entries.some(e => e.recipeId === a.recipe.id)), 'Alternativen sind nicht bereits im Plan');

// Test: Schweizer Saisonalität (Winter / Frühling / Sommer)
const winterFondue = CATALOG.find(r => r.id === 'swissmilk-fondue-klassisch');
const springSpargel = CATALOG.find(r => r.id === 'michelin-spargel-miso-lammhuefte');
const summerGazpacho = CATALOG.find(r => r.id === 'michelin-gruenes-kraeuter-gazpacho');
const yearRoundCarbonara = CATALOG.find(r => r.id === 'tiptopf-carbonara');
assert(evaluateSeasonality(winterFondue, 'winter').status === 'seasonal' && evaluateSeasonality(winterFondue, 'winter').scoreDelta > 0, 'Fondue ist im Winter saisonal');
assert(evaluateSeasonality(springSpargel, 'winter').status === 'offseason' && evaluateSeasonality(springSpargel, 'winter').scoreDelta < 0, 'Spargel wird im Winter abgewertet');
assert(evaluateSeasonality(springSpargel, 'fruehling').status === 'seasonal' && evaluateSeasonality(springSpargel, 'fruehling').scoreDelta > 0, 'Spargel ist im Frühling saisonal');
assert(evaluateSeasonality(summerGazpacho, 'sommer').status === 'seasonal' && evaluateSeasonality(summerGazpacho, 'winter').status === 'offseason', 'Gazpacho ist im Sommer saisonal und im Winter off-season');
assert(evaluateSeasonality(yearRoundCarbonara, 'winter').status === 'yearround', 'Carbonara ist ganzjährig passend');

// Test: «Neu würfeln» erstellt kompletten Plan von Grund auf mit anderen Rezepten
const baseIds = plan.entries.map(e => e.recipeId);
const rerolledPlan = generateMenuPlan(CATALOG, { ...DEFAULT_PLAN_INPUT, includeLeftovers: false }, ['kochherd', 'backofen', 'stabmixer'], {
  excludeRecipeIds: baseIds,
  reroll: true,
  seasonId: 'winter'
});
assert(rerolledPlan.entries.length === 2, 'Neu gewürfelter Plan hat 2 Einträge');
assert(rerolledPlan.entries.every(e => !baseIds.includes(e.recipeId)), 'Neu gewürfelter Plan enthält komplett andere Rezepte');

// Test: Einzelnes Gericht neu würfeln
const firstEntryId = plan.entries[0].entryId;
const rerolledSingle = pickRerollRecipeForEntry(CATALOG, plan, firstEntryId, DEFAULT_PLAN_INPUT, ['kochherd', 'backofen', 'stabmixer'], {
  excludeRecipeIds: [plan.entries[0].recipeId],
  seasonId: 'winter'
});
assert(rerolledSingle && !plan.entries.some(e => e.recipeId === rerolledSingle.id), 'Einzel-Neu-Würfeln liefert neues unbenutztes Rezept');

// Test: Kulinarische Abwechslung (Profil-Erkennung, Doppel-Abwertung & Wochen-Cooldown)
const pastaProfile = extractRecipeProfile(CATALOG.find(r => r.id === 'tiptopf-carbonara'));
assert(pastaProfile.carb === 'pasta', 'Carbonara wird als Pasta erkannt: ' + pastaProfile.carb);
const lasagne = CATALOG.find(r => r.id === 'fooby-kuerbis-spinat-lasagne');
const curry = CATALOG.find(r => r.id === 'fooby-gruenes-gemuese-curry');
const dupVariety = evaluateVariety(lasagne, [lasagne], []);
const freshVariety = evaluateVariety(curry, [lasagne], []);
assert(dupVariety.scoreDelta < 0 && freshVariety.scoreDelta > dupVariety.scoreDelta, 'Doppelte Gericht-Art/Basis wird stark abgewertet');
const cooldownVariety = evaluateVariety(curry, [], [curry.id]);
assert(cooldownVariety.scoreDelta <= -30, 'Kürzlich gekochtes Rezept erhält starken Cooldown-Abzug');

// 4-Kochtage-Woche liefert abwechslungsreiche Gerichte (keine doppelten IDs, gemischte Profile/Quellen)
const fourDaySchedule = {
  mo: { cook: true,  eat: true,  workLeftover: false, prepForNextDays: false },
  di: { cook: false, eat: false, workLeftover: true,  prepForNextDays: false },
  mi: { cook: true,  eat: true,  workLeftover: false, prepForNextDays: false },
  do: { cook: false, eat: false, workLeftover: true,  prepForNextDays: false },
  fr: { cook: true,  eat: true,  workLeftover: false, prepForNextDays: false },
  sa: { cook: false, eat: false, workLeftover: false, prepForNextDays: false },
  so: { cook: true,  eat: true,  workLeftover: false, prepForNextDays: false }
};
const diversePlan = generateMenuPlan(CATALOG, {
  ...DEFAULT_PLAN_INPUT,
  weekSchedule: fourDaySchedule,
  includeLeftovers: false,
  budgetChf: 120
}, ['kochherd', 'backofen', 'stabmixer'], { seasonId: 'winter' });
assert(diversePlan.entries.length === 4 && new Set(diversePlan.entries.map(e => e.recipeId)).size === 4, '4-Tage-Plan enthält 4 unterschiedliche Rezepte');
const diverseSources = new Set(diversePlan.entries.map(e => CATALOG.find(r => r.id === e.recipeId)?.source));
assert(diverseSources.size >= 2, '4-Tage-Plan mischt mindestens 2 verschiedene Rezeptquellen');

// Test: Ganze Mahlzeiten (keine reinen Dips/Saucen + automatische Basic-Beilagen)
assert(isStandaloneMainMeal(CATALOG.find(r => r.id === 'tiptopf-745-zitronensauce')) === false, 'Reine Zitronensauce wird nicht als Hauptgericht vorgeschlagen');
assert(isStandaloneMainMeal(CATALOG.find(r => r.id === 'gm-777608-currysauce-by-bernadette')) === false, 'Reine Currysauce wird nicht als Hauptgericht vorgeschlagen');
assert(isStandaloneMainMeal(CATALOG.find(r => r.id === 'fooby-25865-kuerbis-feta-dip')) === false, 'Kürbis-Feta-Dip wird nicht als Hauptgericht vorgeschlagen');
assert(isStandaloneMainMeal(CATALOG.find(r => r.id === 'gm-842023-kartoffelpueree-by-camin')) === false, 'Reines Kartoffelpüree wird nicht als Hauptgericht vorgeschlagen');
assert(isStandaloneMainMeal(CATALOG.find(r => r.id === 'gm-841974-forelle-blau-sauce-bearn')) === true, 'Forelle blau mit Sauce Béarnaise bleibt als Hauptgericht verfügbar');

const lachsRagout = CATALOG.find(r => r.id === 'gm-lachsragout');
const kalbsHaxe = CATALOG.find(r => r.id === 'gm-kalbshaxe');
const lowCarbPoulet = CATALOG.find(r => r.id === 'fooby-airfryer-poulet-gemuese');
assert(pickBestSideDishForRecipe(lachsRagout, []) !== null, 'Lachsragout an Weissweinsauce erhält automatisch eine Basic-Beilage');
assert(pickBestSideDishForRecipe(kalbsHaxe, []) === 'side-polenta', 'Kalbshaxe erhält automatisch Polenta als Beilage');
assert(pickBestSideDishForRecipe(lasagne, []) === null, 'Komplette Lasagne braucht keine zusätzliche Stärkebeilage');
assert(pickBestSideDishForRecipe(lowCarbPoulet, [], { keepLowCarb: true }) === null, 'Bei aktivem Low-Carb-Wunsch erhält ein Low-Carb-Gericht keine Stärkebeilage');
assert(pickBestSideDishForRecipe(lowCarbPoulet, [], { keepLowCarb: false }) !== null, 'Ohne Low-Carb-Wunsch wird auch Poulet mit Gemüse zur ganzen Mahlzeit ergänzt');

// Einkaufsliste & PDF übernehmen die Basic-Beilage + optionale Gemüse-Beilage inkl. Kosten
const sidePlan = {
  store: 'migros',
  entries: [{ entryId: 's1', recipeId: 'gm-lachsragout', day: 'mo', eatDays: ['mo'], workDays: ['di'], portions: 4, sideId: 'side-reis', vegSideId: 'veg-ofengemuese' }]
};
const sideShopping = buildShoppingList(CATALOG, sidePlan, [], []);
assert(sideShopping.some(i => i.name === 'Basmatireis' && i.amount === 300), 'Beilage (300 g Basmatireis für 4 Port.) landet korrekt auf der Einkaufsliste');
assert(sideShopping.some(i => i.name === 'Peperoni' && i.amount === 300), 'Gemüse-Beilage (Ofengemüse, skaliert auf 4 Port.) landet korrekt auf der Einkaufsliste');
assert(BASIC_SIDES.every(s => s.source === 'meintiptopf' && typeof s.url === 'string' && s.url.startsWith('https://meintiptopf.ch/rezepte/')), 'Alle Beilagen verweisen auf verifizierte Mein-Tiptopf-Rezepte');
assert(!BASIC_SIDES.some(s => s.id === 'side-salat'), 'Grüner Blattsalat wurde aus den Stärke-Beilagen entfernt');
assert(VEG_SIDES.length >= 9 && VEG_SIDES.some(v => v.id === 'veg-blattsalat') && VEG_SIDES.every(v => v.source === 'meintiptopf' && typeof v.url === 'string' && v.url.startsWith('https://meintiptopf.ch/rezepte/')), 'Alle Gemüse-Beilagen inkl. Blattsalat verweisen auf verifizierte Mein-Tiptopf-Rezepte');
assert(Array.isArray(TARGET_PRIORITY_LABELS) && TARGET_PRIORITY_LABELS.join(',') === 'Egal,Wenig,Mittel,Viel', 'Schieberegler-Prioritätsstufen sind korrekt definiert');
assert(!(plan.notices || []).some(n => n.includes('Nicht alle Zählwerte konnten exakt erfüllt werden')), 'Hinweis zu unerfüllten Zählwerten wird nicht mehr angezeigt');
assert(plan.entries.every(e => e.vegSideId === null), 'Gemüse-Beilage ist bei neu erstelltem Plan standardmässig leer (optional)');
const costWithVeg = evaluateRecipeCost(lachsRagout, 4, 'migros', [], 'side-reis', 'veg-ofengemuese');
const costWithoutVeg = evaluateRecipeCost(lachsRagout, 4, 'migros', [], 'side-reis', null);
assert(costWithVeg.buyCost > costWithoutVeg.buyCost, 'Gemüse-Beilage wird korrekt in die Kosten eingerechnet');
const sidePdf = buildMenuPlanPdfHtml({ plan: sidePlan, allRecipes: CATALOG, pantryTags: [], storeLabel: 'Migros', seasonLabel: 'Winter' });
assert(sidePdf.includes('Basmatireis') && sidePdf.includes('Beilage'), 'PDF-Export zeigt die Basic-Beilage im Wochenplan und in den Zutaten');
assert(sidePdf.includes('Ofengemüse') && sidePdf.includes('Gemüse'), 'PDF-Export zeigt die Gemüse-Beilage im Wochenplan und in den Zutaten');

// Test: Einzelrezept-Suche nach vorhandenen Lebensmitteln im Vorrat (findRecipesByPantry)
const emptyPantryRes = findRecipesByPantry(CATALOG, []);
assert(emptyPantryRes.totalMatches === 0 && emptyPantryRes.items.length === 0, 'Leerer Vorrat liefert 0 Treffer');
const pantrySearchRes = findRecipesByPantry(
  CATALOG,
  ['Kartoffeln', 'Zwiebeln', 'Butter', 'Rahm', 'Eier', 'Pasta'],
  { portions: 2, storeId: 'migros', appliances: ['kochherd', 'backofen'], onlyCompatible: true, sortBy: 'coverage', limit: 20 }
);
assert(pantrySearchRes.totalMatches >= 20, 'Vorrats-Einzelsuche findet viele passende Rezepte (' + pantrySearchRes.totalMatches + ')');
assert(pantrySearchRes.items[0].pantryRatio >= pantrySearchRes.items[pantrySearchRes.items.length - 1].pantryRatio, 'Ergebnisse sind nach Vorrats-Abdeckung absteigend sortiert');
assert(pantrySearchRes.items.every(x => x.matchCount >= 1 && x.compatible), 'Alle Treffer haben >= 1 Vorrats-Treffer und passen zu den Küchengeräten');
const cheapestRes = findRecipesByPantry(
  CATALOG,
  ['Kartoffeln', 'Zwiebeln', 'Butter', 'Rahm', 'Eier', 'Pasta'],
  { portions: 2, storeId: 'migros', sortBy: 'cheapest', limit: 10 }
);
assert(cheapestRes.items[0].costInfo.buyCost <= cheapestRes.items[cheapestRes.items.length - 1].costInfo.buyCost, 'Sortierung nach günstigstem Zukauf funktioniert');

// Test: Fleisch & Fisch getrennt + ausgewogene Winter-Saisonalität (nicht nur Kürbis!)
assert(CATEGORIES.some(c => c.id === 'fleisch') && CATEGORIES.some(c => c.id === 'fisch') && !CATEGORIES.some(c => c.id === 'fischfleisch'), 'Fleisch und Fisch sind getrennt ausgewiesen');
const meatFishPlan = generateMenuPlan(CATALOG, {
  ...DEFAULT_PLAN_INPUT,
  weekSchedule: fourDaySchedule,
  includeLeftovers: false,
  budgetChf: 150,
  targets: { fleisch: 1, fisch: 1, vegetarisch: 1, gesund: 0, schnell: 0, proteinreich: 0, vegan: 0, lowcarb: 0, gourmet: 0 }
}, ['kochherd', 'backofen', 'stabmixer'], { seasonId: 'winter' });
const mfRecipes = meatFishPlan.entries.map(e => CATALOG.find(r => r.id === e.recipeId));
assert(mfRecipes.some(r => r.categories.includes('fleisch')), 'Plan erfüllt separates Ziel Fleisch');
assert(mfRecipes.some(r => r.categories.includes('fisch')), 'Plan erfüllt separates Ziel Fisch');
const pumpkinCount = mfRecipes.filter(r => /kuerbis|hokkaido|butternut/.test(normalizeText(r.title))).length;
assert(pumpkinCount <= 1, 'Im Winter enthält eine 4-Tage-Woche höchstens 1 Kürbisgericht (gefunden: ' + pumpkinCount + ')');

// Test: Rezept-Datenbanken Auswahl (kein 'custom' mehr, Filterung nach ausgewählten Quellen)
assert(!SOURCES.some(s => s.id === 'custom'), 'Keine custom-Quelle mehr in SOURCES');
assert(SOURCES.length === 7, 'Genau 7 Schweizer Rezept-Datenbanken in SOURCES (ist ' + SOURCES.length + ')');
const onlySwissmilkBetty = generateMenuPlan(CATALOG, {
  ...DEFAULT_PLAN_INPUT,
  includeLeftovers: false,
  enabledSources: ['swissmilk', 'bettybossi']
}, ['kochherd', 'backofen', 'stabmixer'], { seasonId: 'winter' });
assert(onlySwissmilkBetty.entries.length === 2, 'Plan mit nur Swissmilk & Betty Bossi hat 2 Einträge');
assert(onlySwissmilkBetty.entries.every(e => {
  const r = CATALOG.find(x => x.id === e.recipeId);
  return r && (r.source === 'swissmilk' || r.source === 'bettybossi');
}), 'Plan enthält ausschliesslich Rezepte aus den gewählten Datenbanken');

const filteredPantrySearch = findRecipesByPantry(CATALOG, ['Eier', 'Rahm', 'Butter'], {
  enabledSources: ['swissmilk'],
  limit: 15
});
assert(filteredPantrySearch.items.length > 0 && filteredPantrySearch.items.every(x => x.recipe.source === 'swissmilk'), 'Vorrats-Suche respektiert enabledSources');

// Test: Exakter & intelligenter Vorrat (Umrechnung, Abzug beim Kochen, Rückgängig, Warnungen, Einkaufsliste)
assert(convertStockAmount(500, 'g', 'kg', 'Kartoffeln') === 0.5, '500 g -> 0.5 kg');
assert(convertStockAmount(2.5, 'dl', 'ml', 'Halbrahm') === 250, '2.5 dl -> 250 ml');
assert(convertStockAmount(2, 'Stk.', 'g', 'Rüebli') === 180, '2 Stk. Rüebli -> 180 g');
assert(convertStockAmount(1, 'Dose', 'g', 'Pelati') === 400, '1 Dose Pelati -> 400 g');

const mockEggRecipe = {
  id: 'test-omelette',
  title: 'Test-Omelette',
  basePortions: 2,
  ingredients: [
    { name: 'Eier', amount: 3, unit: 'Stk.', aisle: 'Milchprodukte & Eier', chf: 2.1 },
    { name: 'Halbrahm', amount: 1.5, unit: 'dl', aisle: 'Milchprodukte & Eier', chf: 1.2 },
    { name: 'Butter', amount: 30, unit: 'g', aisle: 'Milchprodukte & Eier', chf: 0.5 }
  ]
};
const initialStock = [
  { id: 'stk-eier', name: 'Eier', amount: 6, unit: 'Stk.', aisle: 'Milchprodukte & Eier' },
  { id: 'stk-rahm', name: 'Halbrahm', amount: 1.5, unit: 'dl', aisle: 'Milchprodukte & Eier' },
  { id: 'stk-butter', name: 'Butter', amount: 250, unit: 'g', aisle: 'Milchprodukte & Eier' }
];

// Beispiel aus User-Anfrage: 6 Eier im Vorrat, 3 Eier im Rezept -> exakt 3 Eier übrig!
const cookedRes = applyRecipeCookedToStock(initialStock, mockEggRecipe, 2);
const eggsAfter = cookedRes.nextStock.find(s => s.id === 'stk-eier');
const rahmAfter = cookedRes.nextStock.find(s => s.id === 'stk-rahm');
const butterAfter = cookedRes.nextStock.find(s => s.id === 'stk-butter');
assert(eggsAfter.amount === 3, '6 Eier minus 3 Eier = exakt 3 Eier (ist ' + eggsAfter.amount + ')');
assert(rahmAfter.amount === 0, '1.5 dl Rahm minus 1.5 dl = 0 dl');
assert(butterAfter.amount === 220, '250 g Butter minus 30 g = 220 g');

// Rückgängig stellt exakten Ausgangsbestand wieder her
const revertedStock = revertRecipeCookedOnStock(cookedRes.nextStock, cookedRes.deducted);
assert(revertedStock.find(s => s.id === 'stk-eier').amount === 6, 'Rückgängig stellt 6 Eier wieder her');
assert(revertedStock.find(s => s.id === 'stk-rahm').amount === 1.5, 'Rückgängig stellt 1.5 dl Rahm wieder her');
assert(revertedStock.find(s => s.id === 'stk-butter').amount === 250, 'Rückgängig stellt 250 g Butter wieder her');

// Warnungen: NUR bei leer (0), nicht ausreichend oder nach Plan auf 0 — KEINE Warnung wenn genug übrig bleibt!
const stockForForecast = [
  { id: 'stk-eier', name: 'Eier', amount: 2, unit: 'Stk.', aisle: 'Milchprodukte & Eier' },      // 2 da, 3 gebraucht -> short!
  { id: 'stk-rahm', name: 'Halbrahm', amount: 1.5, unit: 'dl', aisle: 'Milchprodukte & Eier' }, // 1.5 da, 1.5 gebraucht -> will_empty!
  { id: 'stk-butter', name: 'Butter', amount: 250, unit: 'g', aisle: 'Milchprodukte & Eier' },  // 250 da, 30 gebraucht -> ok (keine Warnung!)
  { id: 'stk-milch', name: 'Milch', amount: 0, unit: 'dl', aisle: 'Milchprodukte & Eier' }      // 0 da -> empty!
];
const mockStockPlan = {
  store: 'migros',
  entries: [{ entryId: 'me1', recipeId: 'test-omelette', day: 'mo', portions: 2, cooked: false }]
};
const forecast = computePlanStockForecast([mockEggRecipe], mockStockPlan, stockForForecast);
assert(forecast.byStockId['stk-eier'].status === 'short' && forecast.byStockId['stk-eier'].shortage === 1, 'Eier (2 da, 3 gebraucht) meldet 1 Stk. Fehlmenge');
assert(forecast.byStockId['stk-rahm'].status === 'will_empty' && forecast.byStockId['stk-rahm'].remainingAfterPlan === 0, 'Halbrahm meldet will_empty nach Plan');
assert(forecast.byStockId['stk-butter'].status === 'ok' && forecast.byStockId['stk-butter'].remainingAfterPlan === 220, 'Butter (220 g übrig) meldet KEINE Warnung');
assert(forecast.byStockId['stk-milch'].status === 'empty', 'Milch (0 dl) meldet leer');
assert(forecast.alerts.length === 3 && !forecast.alerts.some(a => a.stockId === 'stk-butter'), 'Exakt 3 Warnungen (empty, short, will_empty), keine für Butter');

// Einkaufsliste zieht Teilbestände exakt ab (z. B. 2 Eier im Vorrat, 3 gebraucht -> nur 1 Stk. zukaufen!)
const rawMockShop = buildShoppingList([mockEggRecipe], mockStockPlan, syncPantryTagsFromStock(stockForForecast), []);
const exactMockShop = applyExactStockToShoppingList(rawMockShop, stockForForecast);
const eggShopItem = exactMockShop.find(i => i.name === 'Eier');
const butterShopItem = exactMockShop.find(i => i.name === 'Butter');
assert(eggShopItem && eggShopItem.inPantry === false && eggShopItem.amount === 1, 'Einkaufsliste reduziert Eier auf exakt 1 Stk. Fehlmenge (ist ' + (eggShopItem ? eggShopItem.amount : 'missing') + ')');
assert(butterShopItem && butterShopItem.inPantry === true, 'Ausreichend vorhandene Butter ist als vorrätig markiert');

// Bereits gekochte Gerichte erscheinen nicht mehr auf der Einkaufsliste
const cookedPlanShop = buildShoppingList([mockEggRecipe], {
  store: 'migros',
  entries: [{ entryId: 'me1', recipeId: 'test-omelette', day: 'mo', portions: 2, cooked: true }]
}, [], []);
assert(cookedPlanShop.length === 0, 'Gekochtes Gericht wird von der Einkaufsliste entfernt');

// Gekaufte Artikel in den Vorrat übernehmen
const replenished = addPurchasedItemsToStock(stockForForecast, [
  { name: 'Eier', amount: 6, unit: 'Stk.', aisle: 'Milchprodukte & Eier' },
  { name: 'Pasta', amount: 500, unit: 'g', aisle: 'Trockenwaren & Konserven' }
]);
assert(replenished.addedCount === 2, '2 gekaufte Artikel in Vorrat übernommen');
assert(replenished.nextStock.find(s => s.id === 'stk-eier').amount === 8, 'Eier wurden von 2 auf 8 Stk. aufgestockt');
assert(replenished.nextStock.some(s => s.name === 'Pasta' && s.amount === 500 && s.unit === 'g'), 'Neue Pasta (500 g) im Vorrat angelegt');

// Test: Einheitliche Lebensmittelnamen überall im Vorrat (keine Unterscheidung Bio / Fairtrade / Demeter / Freiland / Eigenmarken)
assert(canonicalizeFoodName('Bio Eier') === 'Eier', 'Bio Eier -> Eier');
assert(canonicalizeFoodName('Bio-Eier') === 'Eier', 'Bio-Eier -> Eier');
assert(canonicalizeFoodName('Freilandeier') === 'Eier', 'Freilandeier -> Eier');
assert(canonicalizeFoodName('Coop Naturaplan Bio Freilandeier') === 'Eier', 'Coop Naturaplan Bio Freilandeier -> Eier');
assert(canonicalizeFoodName('Fairtrade Bananen') === 'Bananen', 'Fairtrade Bananen -> Bananen');
assert(canonicalizeFoodName('Max Havelaar Fairtrade-Bananen') === 'Bananen', 'Max Havelaar Fairtrade-Bananen -> Bananen');
assert(canonicalizeFoodName('Demeter Vollmilch Past') === 'Vollmilch', 'Demeter Vollmilch Past -> Vollmilch');
assert(canonicalizeFoodName('IP-Suisse Halbrahm UHT') === 'Halbrahm', 'IP-Suisse Halbrahm UHT -> Halbrahm');
assert(canonicalizeFoodName('Frischkäse') === 'Frischkäse', 'Frischkäse bleibt erhalten');
assert(canonicalizeFoodName('Bergkäse') === 'Bergkäse', 'Bergkäse bleibt erhalten');

// Test: Keine Markennamen im Vorrat (Marken werden entfernt oder auf generische Lebensmittel reduziert)
assert(canonicalizeFoodName('Barilla Spaghetti') === 'Spaghetti', 'Barilla Spaghetti -> Spaghetti');
assert(canonicalizeFoodName('Thomy Senf') === 'Senf', 'Thomy Senf -> Senf');
assert(canonicalizeFoodName('Emmi Halbrahm') === 'Halbrahm', 'Emmi Halbrahm -> Halbrahm');
assert(canonicalizeFoodName('Knorr Gemüsebouillon') === 'Gemüsebouillon', 'Knorr Gemüsebouillon -> Gemüsebouillon');
assert(canonicalizeFoodName('Mutti Pelati') === 'Pelati', 'Mutti Pelati -> Pelati');
assert(canonicalizeFoodName('Oatly Haferdrink') === 'Haferdrink', 'Oatly Haferdrink -> Haferdrink');
assert(canonicalizeFoodName('Philadelphia') === 'Frischkäse', 'Philadelphia -> Frischkäse');
assert(canonicalizeFoodName('Philadelphia Kräuter') === 'Frischkäse', 'Philadelphia Kräuter -> Frischkäse');
assert(canonicalizeFoodName('Nutella') === 'Haselnusscreme', 'Nutella -> Haselnusscreme');
assert(canonicalizeFoodName('Rivella Rot') === 'Limonade', 'Rivella Rot -> Limonade');
assert(canonicalizeFoodName('Maizena') === 'Speisestärke', 'Maizena -> Speisestärke');
assert(canonicalizeFoodName('Valser') === 'Mineralwasser', 'Valser -> Mineralwasser');

// Unbekannter Markenname neben bekanntem Lebensmittel löst Rückfrage aus
const brandAskBackItems = parseReceiptText('Barilla Spaghetti 500g 2.40\nPhiladelphia 200g 3.20\nBellavista Spaghetti 500g 2.90\nGrüne Bohnen 300g 2.50');
assert(brandAskBackItems.length === 4, '4 Positionen im Marken-Test erkannt');
assert(brandAskBackItems[0].name === 'Spaghetti' && !brandAskBackItems[0].needsConfirmation, 'Bekannte Marke Barilla wird sauber entfernt ohne Rückfrage');
assert(brandAskBackItems[1].name === 'Frischkäse' && !brandAskBackItems[1].needsConfirmation, 'Reines Markenprodukt Philadelphia wird generisch zu Frischkäse');
assert(brandAskBackItems[2].hasPossibleBrand === true && brandAskBackItems[2].needsConfirmation === true, 'Unbekannte Marke Bellavista neben Spaghetti löst Rückfrage aus');
assert(brandAskBackItems[3].name === 'Grüne Bohnen' && !brandAskBackItems[3].hasPossibleBrand && !brandAskBackItems[3].needsConfirmation, 'Kulinarisches Adjektiv Grüne Bohnen löst KEINE falsche Marken-Rückfrage aus');

// Migration führt doppelte Bio/Standard-Einträge zusammen
const migratedUnified = migratePantryTagsToStock([], [
  { id: 'a1', name: 'Bio Eier', amount: 4, unit: 'Stk.' },
  { id: 'a2', name: 'Freilandeier', amount: 6, unit: 'Stk.' },
  { id: 'a3', name: 'Fairtrade Bananen', amount: 3, unit: 'Stk.' }
]);
assert(migratedUnified.length === 2, 'Migration führt Bio Eier + Freilandeier zu 1 Eintrag zusammen');
assert(migratedUnified.find(s => s.name === 'Eier')?.amount === 10, '4 Bio Eier + 6 Freilandeier = 10 Eier');
assert(migratedUnified.some(s => s.name === 'Bananen' && s.amount === 3), 'Fairtrade Bananen -> Bananen');

// Test: Kassenbeleg-Parser — nur Lebensmittel, kein Non-Food, keine Bio/Fairtrade-Unterscheidung, nichts stillschweigend annehmen!
const migrosReceipt = `
MIGROS
Genossenschaft Migros Zürich
Bahnhofstrasse 42
8001 Zürich
12.04.2026 17:42 Kasse 04
M-Classic Vollmilch Past 1L   2   1.65   3.30  2
M-Budget Spaghetti 500g       1   1.40   1.40  2
Fairtrade Bananen         0.652   2.75   1.80  2
IP-Suisse Halbrahm UHT 2.5dl  1   2.30   2.30  2
Shampoo Apfel 250ml           1   4.50   4.50  1
Katzenfutter Poulet 400g      1   2.20   2.20  1
Spülmittel Zitrone 500ml      1   3.10   3.10  1
Tragtasche                    1   0.40   0.40  1
TOTAL CHF                               19.00
TWINT                                   19.00
CUMULUS-Punkte                             19
MWST 2.6%                                0.22
Vielen Dank für Ihren Einkauf
`;
const migrosItems = parseReceiptText(migrosReceipt);
assert(migrosItems.length === 4, 'Migros-Beleg erkennt exakt 4 Lebensmittel (Shampoo Apfel, Katzenfutter Poulet, Spülmittel Zitrone & Tragtasche komplett ausgeschlossen), gefunden: ' + migrosItems.length);
assert(migrosItems.every(i => i.isKnownFood === true && i.needsConfirmation === false), 'Alle 4 vollständigen Migros-Lebensmittel sind eindeutig & ohne offene Rückfrage');
assert(migrosItems[0].name === 'Vollmilch' && migrosItems[0].amount === 2 && migrosItems[0].unit === 'l', '2x Vollmilch 1L -> Vollmilch 2 l (ist ' + JSON.stringify(migrosItems[0]) + ')');
assert(migrosItems[1].name === 'Spaghetti' && migrosItems[1].amount === 500 && migrosItems[1].unit === 'g', 'Spaghetti 500g -> Spaghetti 500 g (ist ' + JSON.stringify(migrosItems[1]) + ')');
assert(migrosItems[2].name === 'Bananen' && migrosItems[2].amount === 652 && migrosItems[2].unit === 'g', 'Fairtrade Bananen 0.652 kg -> Bananen 652 g (ist ' + JSON.stringify(migrosItems[2]) + ')');
assert(migrosItems[3].name === 'Halbrahm' && migrosItems[3].amount === 2.5 && migrosItems[3].unit === 'dl', 'Halbrahm 2.5dl -> Halbrahm 2.5 dl (ist ' + JSON.stringify(migrosItems[3]) + ')');

const coopReceipt = `
COOP SUPERMARKT
Coop Naturaplan Bio Eier 6 Stk    4.50
Pouletbrust CH
  0.320 kg x 28.00/kg             8.95
Bio Avocado                       5.90
  2 x 2.95
Tomaten                           3.20
Pelati 2x400g                     2.80
Petersilie Bund                   1.50
Xylophant Spezial                 4.90
Aktion Rabatt                    -1.00
Toilettenpapier 12er              6.90
Zahnpasta Minze 75ml              3.40
TOTAL CHF                        41.05
SUPERCARD Punkte                    41
`;
const coopItems = parseReceiptText(coopReceipt);
assert(coopItems.length === 7, 'Coop-Beleg enthält 6 Lebensmittel + 1 unklare Rückfrage-Zeile (ohne WC-Papier/Zahnpasta/Rabatt/Total), gefunden: ' + coopItems.length);
assert(coopItems[0].name === 'Eier' && coopItems[0].amount === 6 && coopItems[0].unit === 'Stk.' && !coopItems[0].needsConfirmation, 'Coop Bio Eier 6 Stk -> Eier 6 Stk. ohne Rückfrage');
assert(coopItems[1].name === 'Pouletbrust' && coopItems[1].amount === 320 && coopItems[1].unit === 'g' && !coopItems[1].needsConfirmation, 'Pouletbrust 0.320 kg -> Pouletbrust 320 g');
assert(coopItems[2].name === 'Avocado' && coopItems[2].amount === 2 && coopItems[2].unit === '' && coopItems[2].needsUnit === true && coopItems[2].needsConfirmation === true, 'Avocado (2 x 2.95 ohne Einheit) nimmt keine Einheit stillschweigend an, sondern fragt rück');
assert(coopItems[3].name === 'Tomaten' && coopItems[3].amount === null && coopItems[3].unit === '' && coopItems[3].needsAmount === true && coopItems[3].needsUnit === true, 'Tomaten ohne Menge/Einheit auf Beleg werden NICHT als 1 Stk. angenommen, sondern rückgefragt');
assert(coopItems[4].name === 'Pelati' && coopItems[4].amount === 800 && coopItems[4].unit === 'g' && !coopItems[4].needsConfirmation, 'Pelati 2x400g -> Pelati 800 g');
assert(coopItems[5].name === 'Petersilie' && coopItems[5].amount === 1 && coopItems[5].unit === 'Bund' && !coopItems[5].needsConfirmation, 'Petersilie Bund -> Petersilie 1 Bund');
assert(coopItems[6].name === 'Xylophant Spezial' && coopItems[6].isKnownFood === false && coopItems[6].needsConfirmation === true, 'Unbekannte Position Xylophant wird NICHT als Lebensmittel angenommen, sondern als Rückfrage markiert');

// Import in Vorrat: vereinheitlicht Bio/Fairtrade, übernimmt nur Produkt/Menge/Einheit und verweigert unvollständige Zeilen ohne Menge/Einheit
const receiptImportRes = addReceiptItemsToStock(
  [
    { id: 'stk-eier', name: 'Eier', amount: 2, unit: 'Stk.', aisle: 'Milchprodukte & Eier' },
    { id: 'stk-kart', name: 'Kartoffeln', amount: 500, unit: 'g', aisle: 'Gemüse & Obst' }
  ],
  [
    { name: 'Bio Freilandeier', amount: 6, unit: 'Stk.', price: 4.5, store: 'Coop', date: '2026-04-12' },
    { name: 'Max Havelaar Kartoffeln', amount: 1, unit: 'kg', price: 2.5 },
    { name: 'Fairtrade Pouletbrust', amount: 320, unit: 'g', price: 8.95 },
    { name: 'Tomaten', amount: null, unit: '' }
  ]
);
assert(receiptImportRes.addedCount === 3, 'Nur 3 vollständige Lebensmittel übernommen (unvollständige Zeile ohne Menge/Einheit wird nicht stillschweigend importiert)');
assert(receiptImportRes.nextStock.find(s => s.id === 'stk-eier').amount === 8, 'Bio Freilandeier (6 Stk.) wurden auf bestehende Eier (2 Stk.) -> 8 Stk. addiert');
assert(receiptImportRes.nextStock.find(s => s.id === 'stk-kart').amount === 1500, 'Kartoffeln 500 g + 1 kg = 1500 g');
const addedPoulet = receiptImportRes.nextStock.find(s => s.name === 'Pouletbrust');
assert(addedPoulet && addedPoulet.amount === 320 && addedPoulet.unit === 'g', 'Fairtrade Pouletbrust wurde als Pouletbrust (320 g) im Vorrat gespeichert');
assert(!('price' in addedPoulet) && !('store' in addedPoulet) && !('date' in addedPoulet), 'Keine Preise, Geschäfte oder Datumsangaben im Vorrat gespeichert');

print('ALL_JS_TESTS_PASSED | recipes=' + CATALOG.length + ' | shoppingItems=' + shopping.length + ' | alts=' + alts.length);
"""

with tempfile.NamedTemporaryFile("w", suffix=".js", encoding="utf-8", delete=False) as tf:
    tf.write("\n\n".join(bundle_parts) + "\n\n" + test_harness)
    tmp_path = tf.name

try:
    res = subprocess.run([JSC, tmp_path], capture_output=True, text=True)
    if res.returncode != 0:
        errors.append(f"JSC Test fehlgeschlagen:\n{res.stdout}\n{res.stderr}")
    else:
        print(res.stdout.strip())
finally:
    os.unlink(tmp_path)

# 5. Syntax-Check für ui.js, storage.js, app.js (ohne DOM-Ausführung)
for rel in ["js/storage.js", "js/ui.js", "js/app.js"]:
    raw = open(os.path.join(ROOT, rel), "r", encoding="utf-8").read()
    wrapped = "function __syntaxCheck() {\n" + strip_esm(raw) + "\n}\nprint('SYNTAX_OK:" + rel + "');"
    with tempfile.NamedTemporaryFile("w", suffix=".js", encoding="utf-8", delete=False) as tf:
        tf.write(wrapped)
        p = tf.name
    try:
        res = subprocess.run([JSC, p], capture_output=True, text=True)
        if res.returncode != 0:
            errors.append(f"Syntaxfehler in {rel}:\n{res.stderr}")
        else:
            print(res.stdout.strip())
    finally:
        os.unlink(p)

if errors:
    print("\nFEHLER GEFUNDEN:")
    for e in errors:
        print(" -", e)
    sys.exit(1)

print("\nALLE PRÜFUNGEN ERFOLGREICH BESTANDEN.")
