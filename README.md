# Menüplan Schweiz (Web-App / PWA)

Schlanke, kostenlose Web-App für die intelligente Menüplanung in der Schweiz — komplett lokal im Browser, ohne Login, ohne Backend und ohne Apple Developer Konto.

## Funktionen

- **Ersteinrichtung Küchengeräte:** Auswahl aus Kochherd, Backofen, Steamer, Airfryer, Thermomix/Küchenmaschine, Stabmixer, Reiskocher, Mikrowelle und Grill (jederzeit anpassbar).
- **Kochtage & Portionen getrennt:** Wähle beliebige Kochtage (z. B. Montag & Donnerstag) und stelle **Anzahl Gerichte** sowie **Portionen pro Gericht** (Standard: 2) unabhängig ein.
- **Zählwerte mit Überschneidungen:** Vegetarisch, Proteinreich, Gesund / ausgewogen, Vegan, Schnell (< 30 Min.), Low-Carb, Fisch / Fleisch, Gourmet / Spezial und Familienfreundlich.
- **Budget & Schweizer Laden-Richtpreise:** Wähle Migros, Coop, Lidl / Aldi oder Denner. Nur Zukäufe (ohne Vorräte) werden gegen das Wochenbudget gerechnet.
- **Vorräte & «Aus Vorräten kochen»-Modus:** Schnelle Tag-Eingabe für Vorräte zu Hause; reduziert Zukäufe automatisch und priorisiert im Vorrats-Modus Rezepte mit maximaler Abdeckung.
- **7 Schweizer Rezeptquellen (2'500 verifizierte Rezepte — nur Links & Metadaten):**
  - `swissmilk.ch`
  - `fooby.ch`
  - `meintiptopf.ch/rezepte`
  - `gaultmillau.ch/rezepte`
  - `guide.michelin.com/ch/de/tags/Rezepte`
  - `bettybossi.ch/de/rezepte`
  - `schweizerfleisch.ch/rezepte`
  - *(Es werden keine urheberrechtlich geschützten Volltext-Anleitungen gespeichert — nur Titel, Tags, Zutaten-Richtwerte, ungefähre CHF-Werte und Links auf die Originalquellen.)*
- **Korrekturen nach dem Plan:** Einzelnes Gericht tauschen (mit Alternativen-Vorschlägen), neu würfeln, Portionen/Kochtag anpassen, Notizen pro Menü speichern, Artikel auf der Einkaufsliste abhaken/entfernen, eigene Rezepte oder URLs ergänzen.
- **Apple Erinnerungen Export (1-Tap):** Übergibt die Einkaufsliste über den Apple-Kurzbefehl `Einkaufsliste Erinnerungen` (`shortcuts://run-shortcut?...`) inklusive Zwischenablage-Fallback und Teilen-Button.
- **Hell / Dunkel-Modus** und **Offline-PWA-Support** (`manifest.webmanifest` + `sw.js`).

## Lokal starten

Im Projektordner genügt Python (kein Node/npm nötig):

```bash
python3 -m http.server 8000
```

Danach im Browser öffnen: `http://localhost:8000`

## Kostenlos veröffentlichen (Static Hosting)

Da die App keinen Build-Schritt benötigt, kannst du diesen Ordner direkt auf einem kostenlosen Host veröffentlichen:

- **GitHub Pages:** Repository erstellen, Dateien pushen, unter *Settings → Pages* Branch `main` / Root auswählen.
- **Cloudflare Pages / Netlify:** Ordner per Drag & Drop hochladen oder mit Git-Repository verbinden.

Auf dem **iPhone** kannst du die veröffentlichte Seite in Safari öffnen und über **Teilen → Zum Home-Bildschirm** als App installieren.

## Apple Kurzbefehl einmalig einrichten

1. App **Kurzbefehle** auf iPhone/iPad/Mac öffnen → **+**
2. Namen exakt auf **`Einkaufsliste Erinnerungen`** setzen (änderbar in den App-Einstellungen)
3. Drei Aktionen hinzufügen:
   - **Text teilen**: `Kurzbefehleingabe` nach *Neue Zeilen*
   - **Mit jedem Objekt wiederholen** (`Wiederholungs-Objekt`)
   - Darin: **Neue Erinnerung hinzufügen** (`Wiederholungs-Objekt`) in deine Liste *Einkaufsliste*

## Hinweis zu Links & Preisen

- Einträge mit `linkType: 'direct'` führen direkt auf das verifizierte Rezept der jeweiligen Plattform.
- Einträge mit `linkType: 'source'` führen direkt auf die offizielle Rezept-Übersicht der Quelle und zeigen den Suchbegriff zum schnellen Auffinden.
- CHF-Beträge sind grobe Richtwerte zur Wochenbudget-Planung (keine Live-Supermarktpreise).
