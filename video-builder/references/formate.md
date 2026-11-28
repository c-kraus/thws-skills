# Videoformate

Alle Formate haben denselben Rahmen: **Avatar-Intro** (10–15 s, sagt, worum es geht und was man danach kann), **Animationsszenen** (die eigentliche Erklärung, nur Stimme), **Avatar-Outro** (10 s, eine Merkregel oder der Hinweis, worauf man selbst achten soll). Länge gesamt 2–3 Minuten; mehr Stoff lieber auf zwei Videos verteilen.

Szenen-Präfixe in den Vorlagen (`r01_…`, `k01_…`) sind nur Namen; die Reihenfolge im Studio-Plan bestimmt `plan.json`.

---

## Rechenweg (`rechenweg.html`)

**Wofür:** Rechenaufgaben aus Tutorium oder Kapitel, bei denen die Reihenfolge der Schritte der Lernstoff ist (Abschreibung, Abgangserfolg, Zuschlagskalkulation, Kapitalwert).

| Szene | Bild | Sprechtext-Kern |
|---|---|---|
| Intro | Avatar | Frage der Aufgabe in einem Satz, Ergebnis nicht verraten |
| Angaben | „Given“-Karte baut sich auf | nur die Angaben nennen, die gebraucht werden |
| Schritt 1…n | Schrittzeile gleitet ein, benutzte Angaben blinken, Ergebnis zählt hoch | *warum* dieser Schritt, dann die Rechnung, dann das Ergebnis |
| Ergebnis | Ergebnis-Badge | Ergebnis in einem Satz mit Einheit und Vorzeichen-Bedeutung (Gewinn/Verlust) |
| Typischer Fehler | rote Karte, Schritte gedimmt | der häufigste Fehler mit Zahl, warum er falsch ist |
| Outro | Avatar | Merkregel |

Hinweise: höchstens 5 Schritte pro Video. `uses` in `CONFIG.steps` verknüpft Schritt und Angaben; das Blinken zeigt, woher eine Zahl kommt. Ausdrücke im Bild so schreiben wie im Skript (gleiche Zeichen, gleiche Rundung).

## Konzept (`konzept.html`)

**Wofür:** Begriffe und Prinzipien, die man erst versteht, wenn man sie erlebt hat (Periodenabgrenzung, Vorsichtsprinzip, Opportunitätskosten, Meistbegünstigung).

| Szene | Bild | Sprechtext-Kern |
|---|---|---|
| Intro | Avatar | Alltagsfrage, die jeder beantworten kann |
| Beispiel | Beispielkarte + einfaches Bild (Balken, Zeitachse) | Alltagsfall durchspielen, noch **ohne** Fachbegriff |
| Auflösung | Bild füllt sich, Beschriftungen | was im Beispiel eigentlich passiert ist |
| Begriff | Begriff erscheint in der Mitte, Beispiel wandert klein nach links | „Genau das nennt man …“ |
| Bausteine 1…4 | Knoten mit Linie zum Begriff | je ein Merkmal, jeweils mit Rückgriff aufs Beispiel |
| Definition | Definitionskarte unten | Definition wörtlich wie im Skript |
| Kontrollfrage | Frage + Pause-Hinweis | neue Situation, gleiche Logik |
| Antwort | Antwortkarte | Lösung mit Begründung in einem Satz |
| Outro | Avatar | wo der Begriff im Kurs wieder auftaucht |

Hinweise: erst erleben, dann benennen (wie in `marp-slides`). Das Beispielbild (Segmentbalken) ist austauschbar; es soll *eine* Sache zeigen. Höchstens vier Bausteine.

## Abwägung (`abwaegung.html`)

**Wofür:** Pro/Contra, Entscheidungen unter Zielkonflikten (Kaufen oder Leasen, Zentralisierung, Bewertungswahlrechte, Handelspolitik).

| Szene | Bild | Sprechtext-Kern |
|---|---|---|
| Intro | Avatar (oder Dialog: Gast stellt die Frage) | Entscheidungssituation, konkret mit Firma und Zahl |
| Frage | Überschrift, leere Waage | „Was spricht dafür, was dagegen?“ |
| Argument 1…6 | Karte gleitet ein, Gewicht fällt in die Schale, Waage neigt sich | Argument, warum es wiegt, wie schwer |
| Kriterien | Karten gedimmt, „It depends on“ mit 2–3 Kriterien | wovon die Entscheidung wirklich abhängt |
| Schluss | Satz unten | Aufforderung, mit den Kriterien zu entscheiden |
| Outro | Avatar | Einordnung, kein Urteil von oben |

Hinweise: Gewichte (1–3) sind eine didaktische Behauptung und müssen im Sprechtext begründet werden. Die Waage soll am Ende **nicht** die Entscheidung abnehmen; sie zeigt, dass Zählen nicht reicht. Abwechselnd pro und contra einblenden, sonst kippt die Waage früh. **Dialogvariante:** Intro und Outro als Wechsel zwischen Lehrperson und Gast-Avatar (`people.guest`), der Gast bringt die Gegenposition; die Animationsszenen bleiben bei der Stimme der Lehrperson.

## Fehlersuche (`fehlersuche.html`)

**Wofür:** typische Fehler sichtbar machen, MC-Aufgaben mit Fallen, Plausibilitätsprüfungen (Probebilanz, Vorzeichen, falsche Bezugsgröße).

| Szene | Bild | Sprechtext-Kern |
|---|---|---|
| Intro | Avatar | „Ein Student hat gerechnet, eine Zeile stimmt nicht.“ |
| Aufgabe | Angaben-Karte | Angaben vorlesen |
| Lösung | Lösungsweg Zeile für Zeile | Lösung neutral vorlesen, nicht betonen, wo der Fehler sitzt |
| Pause | Pause-Hinweis | „Pause the video and find the line.“ |
| Prüfen | ✓ je Zeile, ✗ beim Fehler, Folgefehler markiert | jede Zeile kurz prüfen, beim Fehler stoppen |
| Korrektur | Fehlerzeile durchgestrichen, Korrektur klappt darunter auf | richtige Rechnung, Folgefehler mitkorrigieren |
| Lehre | Merkkarte | warum der Fehler passiert und wie man ihn erkennt |
| Outro | Avatar | Kontrollfrage für die eigene Lösung |

Hinweise: genau **ein** gesetzter Fehler, sonst wird es Rätselraten. Korrekturzeilen öffnen sich erst in der Korrekturszene, damit keine Lücke den Fehler vorher verrät. Eine Variante mit mehreren Optionen (MC) zeigt `beispiele/trialbalance.html`.

## Prüfschema (`pruefschema.html`)

**Wofür:** Normanwendung und regelgeleitete Prüfungen (GATT-Artikel, Ansatz- und Bewertungsregeln, Tatbestandsmerkmale, Investitionsregeln).

| Szene | Bild | Sprechtext-Kern |
|---|---|---|
| Intro | Avatar | Fallfrage |
| Sachverhalt | Sachverhaltskarte, Satz für Satz | Sachverhalt vorlesen |
| Prüfschritt 1…n | Schritt erscheint, passende Sätze im Sachverhalt werden markiert, dann Ja/Nein mit Begründung | Merkmal nennen, Sachverhalt subsumieren, Ergebnis |
| Ergebnis | Ergebniskarte | Ergebnis mit Norm |
| Outro | Avatar | welches Merkmal in Klausuren am häufigsten falsch geprüft wird |

Hinweise: Prüfungsreihenfolge und Merkmale aus der Quelle des Kurses übernehmen, nicht frei formulieren; Normen am Originaltext prüfen. Höchstens fünf Prüfschritte. `refs` verbindet jeden Schritt mit den Sätzen des Sachverhalts.

## Herleitung (`herleitung.html`)

**Wofür:** Formeln und Modelle, bei denen man sehen soll, *warum* das Ergebnis so ist (Portfoliovarianz und Diversifikation, Leverage-Effekt, Zinseszins, Elastizitäten, Break-even). Für Zuschauer, die beeindruckende Mathe sehen sollen, ohne den Faden zu verlieren.

| Szene | Bild | Sprechtext-Kern |
|---|---|---|
| Intro | Avatar | ein Rätsel mit Alltagsbezug, Ergebnis nicht verraten |
| Angaben | Karten mit beschrifteten Werten, Punkte im Diagramm | alle Größen einführen, die später vorkommen; die Aufgabe |
| (Begriffe) | z. B. kleine Verlaufsdiagramme, Balken | nur wenn es kein Übungsblatt vorher gibt: Gewichte, Korrelation o. Ä. erklären |
| Herleitung | Formel baut sich Term für Term auf, Schlüsselterm leuchtet | jeden Term in Worten, dann sagen, welcher die Geschichte trägt |
| Spezialfall | Parameter einsetzen, Formel fällt zusammen (z. B. binomische Formel), Kurve zeichnet sich | was in diesem Fall passiert und warum das langweilig ist |
| Sweep | Regler läuft, Kurvenschar mit Geisterkurven, Gewinn als Pfeil | was sich ändert, während der Parameter läuft |
| Ergebnis | Formel mit eingesetzten Zahlen, Markierung auf der Kurve, Zoom auf die entscheidende Stelle, Vergleichskarte | das überraschende Ergebnis mit Zahl, Fachbegriff erklären |
| Kontrollfrage, Antwort | Frage mit Pause-Hinweis, dann Bedingung und Gegenbeispiel im Diagramm | Grenze des Ergebnisses |
| Outro | Avatar | Merkregel |

Hinweise: Formeln mit KaTeX (`E.tex`), im Bild dieselbe Notation wie im Kapitel. Das Diagramm ist eine Kurvenschar `point(p, s)` mit Parameter `p` und Kurvenposition `s`; der Zoom zeigt Unterschiede, die im vollen Diagramm nur wenige Pixel ausmachen (2,85 % gegen 3 %). Spezialfälle mit extremen Parameterwerten (ρ = −1) als Grenzfall benennen und danach zu einem realistischen Wert zurückkehren. Vollständiges Beispiel mit Begriffsszene: `beispiele/portfolio.html` (Finance Master Kap. 6, 3:13, 9 Credits).

## Folienvideo (ohne Animation)

**Wofür:** schnelle Videos, wenn MARP-Folien schon existieren oder die Zahl der Schritte klein ist.

Kleines Deck nur für das Video bauen (eine Rechenstufe pro Folie, große Schrift), mit dem THWS-Theme rendern:

```bash
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
npx --no-install @marp-team/marp-cli deck.md --theme-set <thws-theme-ordner> \
  --images png --image-scale 1.5 --html --allow-local-files -o png/deck.png
```

PNGs wie Clips hochladen (`image/png`), im Plan als `"type": "image"`. Layout „abwechselnd“: Avatar vollformatig für Intro und Outro, Folien dazwischen nur mit Stimme. Der Pilot (BUA1 Kap. 5, Abgang einer Anlage, knapp 3 Minuten) lief so.
