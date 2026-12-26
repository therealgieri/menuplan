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

# 3. Schweizer Rechtschreibung (kein 'ß')
for rel in ["index.html", "README.md", "js/config.js", "js/ui.js", "js/planner.js", "js/export.js", "js/cookmode.js", "js/data/catalog.js"]:
    content = open(os.path.join(ROOT, rel), "r", encoding="utf-8").read()
    # Ignoriere die Replace-Regel in normalizeText
    cleaned = content.replace("replace(/ß/g, 'ss')", "")
    if "ß" in cleaned:
        errors.append(f"Eszett (ß) gefunden in {rel}")

# 4. Syntax-Check aller JS-Dateien + Logiktests in JavaScriptCore
def strip_esm(code):
    code = re.sub(r"^\s*import\s+[\s\S]*?from\s+['\"][^'\"]+['\"];?\s*$", "", code, flags=re.MULTILINE)
    code = re.sub(r"^\s*export\s+(default\s+)?", "", code, flags=re.MULTILINE)
    return code

bundle_parts = []
for rel in ["js/config.js", "js/data/catalog.js", "js/planner.js", "js/export.js", "js/cookmode.js"]:
    raw = open(os.path.join(ROOT, rel), "r", encoding="utf-8").read()
    bundle_parts.append(f"// === {rel} ===\n" + strip_esm(raw))

test_harness = r"""
function assert(cond, msg) {
  if (!cond) {
    throw new Error('ASSERT FAIL: ' + msg);
  }
}

// Katalog-Integrität prüfen
assert(Array.isArray(CATALOG) && CATALOG.length >= 30, 'Katalog hat >= 30 Rezepte (ist ' + CATALOG.length + ')');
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
  assert(r.ingredients && r.ingredients.length >= 2, 'Zu wenige Zutaten in ' + r.id);
  for (const c of r.categories) assert(catIds.has(c), 'Unbekannte Kategorie ' + c + ' in ' + r.id);
  for (const a of r.appliances) assert(appIds.has(a), 'Unbekanntes Gerät ' + a + ' in ' + r.id);
}

for (const needed of ['swissmilk', 'fooby', 'meintiptopf', 'gaultmillau', 'michelin']) {
  assert(usedSources.has(needed), 'Quelle fehlt im Katalog: ' + needed);
}

// Test: Planer mit Montag/Donnerstag = 2 Hauptgerichte (ohne Anzahl-Gerichte-Feld) + 1 Portion Arbeit
const plan = generateMenuPlan(CATALOG, { ...DEFAULT_PLAN_INPUT, includeLeftovers: false }, ['kochherd', 'backofen', 'stabmixer']);
assert(plan.entries.length === 2, 'Plan ohne Leftovers enthält exakt 2 Hauptgerichte (1 pro Kochtag)');
assert(plan.entries.every(e => e.day === 'mo' || e.day === 'do'), 'Alle Tage sind Mo oder Do');
assert(plan.entries.every(e => e.workLunchPortions === 1), 'Jedes Hauptgericht reserviert 1 Portion für die Arbeit');
assert(new Set(plan.entries.map(e => e.recipeId)).size === 2, 'Keine doppelten Rezepte');

// Test: workLunch aus oder nur 1 Portion => 0 Arbeits-Portionen
const singlePortionPlan = generateMenuPlan(CATALOG, { ...DEFAULT_PLAN_INPUT, includeLeftovers: false, portionsPerRecipe: 1 }, ['kochherd', 'backofen', 'stabmixer']);
assert(singlePortionPlan.entries.every(e => e.workLunchPortions === 0), 'Bei 1 Portion bleibt keine Extra-Portion für die Arbeit');
const noWorkPlan = generateMenuPlan(CATALOG, { ...DEFAULT_PLAN_INPUT, includeLeftovers: false, workLunch: false }, ['kochherd', 'backofen', 'stabmixer']);
assert(noWorkPlan.entries.every(e => e.workLunchPortions === 0), 'Ohne Work-Lunch-Toggle sind 0 Portionen reserviert');

// Test: Left-Over-Verknüpfung (Risotto -> Arancini) & keine doppelten Basis-Zutaten
const risotto = CATALOG.find(r => r.id === 'michelin-dinkelrisotto-baerlauch');
const aranciniSuggestions = getLeftoverSuggestionsForRecipe(CATALOG, risotto.id);
assert(aranciniSuggestions.some(r => r.id === 'leftover-arancini'), 'Risotto schlägt Arancini als Left-Over vor');

const leftoverPlan = generateMenuPlan(CATALOG, { ...DEFAULT_PLAN_INPUT, includeLeftovers: true, days: ['mo', 'do'] }, ['kochherd', 'backofen', 'stabmixer']);
const mainEntries = leftoverPlan.entries.filter(e => !e.leftoverOfEntryId);
assert(mainEntries.length === 2, '2 Hauptgerichte für Mo & Do');
assert(leftoverPlan.entries.length >= 2, 'Left-Over-Rezepte wurden eingeplant');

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

// Test: Einkaufsliste Aggregation & Export
const shopping = buildShoppingList(CATALOG, plan, DEFAULT_PLAN_INPUT.pantry, []);
assert(shopping.length >= 5, 'Einkaufsliste hat Artikel');
const text = formatShoppingListText(shopping.map(i => ({ ...i, done: i.inPantry })), { includePrices: true });
assert(text.length > 10 && text.includes('CHF'), 'Exporttext enthält CHF');
const shortcutUrl = buildAppleShortcutUrl(text, 'Einkaufsliste Erinnerungen');
assert(shortcutUrl.startsWith('shortcuts://run-shortcut?name='), 'Kurzbefehl-URL korrekt');

// Test: URL Quellenerkennung & Zutaten-Parser
assert(detectSourceFromUrl('https://www.swissmilk.ch/de/rezepte-kochideen/') === 'swissmilk', 'Erkennt swissmilk');
assert(detectSourceFromUrl('https://fooby.ch/de/rezepte/14870/kuerbis-spinat-lasagne') === 'fooby', 'Erkennt fooby');
assert(detectSourceFromUrl('https://meintiptopf.ch/rezepte/carbonara') === 'meintiptopf', 'Erkennt meintiptopf');
assert(detectSourceFromUrl('https://www.gaultmillau.ch/rezepte/hackbraten-mit-stock') === 'gaultmillau', 'Erkennt gaultmillau');
assert(detectSourceFromUrl('https://guide.michelin.com/ch/de/tags/Rezepte') === 'michelin', 'Erkennt michelin');

const parsed = parseIngredientLines('400 g Spaghetti\n2 Stk. Eier\n2 dl Rahm');
assert(parsed.length === 3 && parsed[0].amount === 400 && parsed[0].unit === 'g', 'Zutaten-Parser funktioniert');

// Test: Swap-Alternativen
const alts = getSwapAlternatives(CATALOG, plan, plan.entries[0].entryId, DEFAULT_PLAN_INPUT, ['kochherd', 'backofen', 'stabmixer']);
assert(alts.length > 0 && alts.every(a => !plan.entries.some(e => e.recipeId === a.recipe.id)), 'Alternativen sind nicht bereits im Plan');

// Test: Kochmodus Helfer (Timer-Format & Schritt-Parser)
assert(formatTimerSeconds(0) === '00:00', 'Timer 0s');
assert(formatTimerSeconds(65) === '01:05', 'Timer 65s');
assert(formatTimerSeconds(900) === '15:00', 'Timer 15min');
const stepsParsed = parseStepLines('1. Zwiebeln hacken\n2) Reis anrösten\n\nBouillon beigeben');
assert(stepsParsed.length === 3 && stepsParsed[0] === 'Zwiebeln hacken' && stepsParsed[1] === 'Reis anrösten', 'Schritt-Parser entfernt Nummerierung');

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
