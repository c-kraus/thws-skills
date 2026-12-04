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

## Essay (`essay.html`, mit `essay.js` und `essay.css`)

**Wofür:** begriffliche und ethische Inhalte ohne Rechenweg: Denker, Begriffe, Gedankenexperimente, Dilemmata (Werteseminar, Values: Schleier des Nichtwissens, kategorischer Imperativ, Tugend, Verantwortung, Alignment). Stilvorbild sind erzählende Philosophie-Erklärvideos: eine These, ein Alltagsfall, eine Wendung, ein Zitat, ruhige Collage auf Papier.

| Szene | Bild | Sprechtext-Kern |
|---|---|---|
| Intro | Avatar | Provokation oder Gedankenspiel in zwei, drei Sätzen; die These anreißen, nicht erklären |
| Titel | Titel in Versalien, kurzer orangefarbener Strich, Denker · Werk · Jahr | ein Satz: wer, wann, welche Frage |
| Übliche Sicht | zwei Cut-out-Figuren mit Attribut (Heiligenschein, Hörner …), Fragezeichen | was man gewöhnlich denkt, dann die Wendung des Denkers |
| Alltagsfall | ein banales Objekt als Papierschnitt (Kuchen, Kaffeetasse, Ampel) und ein, zwei Figuren | der Fall trägt das Argument, noch ohne Fachbegriff |
| Gedankenexperiment | Figur, Zettel mit Begriffen, ein Bildzeichen für die Idee (z. B. Schleier) | die Methode des Denkers, an den Fall angeschlossen |
| Probe | einfaches Bild mit Zahlen oder Varianten (Balken, Karten) | die Zuschauer entscheiden lassen, rhetorisch („Which would you pick?“), keine Pause |
| Wendung | eine Karte wird gezogen, ein Detail leuchtet orange | warum die naheliegende Antwort nicht reicht |
| Begriff | Begriff in Versalien, Definition kursiv, das Bild klein daneben | Begriff nennen und sofort übersetzen („That is, …“) |
| Zitat | großes Anführungszeichen, Zitat kursiv, Quelle grau | ein kurzes, wörtliches Zitat mit Fundstelle |
| Anwendung | Bezug zur eigenen Arbeit (Ingenieurpraxis, Unternehmen, Design) | was man morgen damit anders machen kann |
| Outro | Avatar | milde Pointe, offene Frage oder Kritik als Ausblick aufs Kapitel |

Hinweise:

- **Bildsprache:** warmer Papiergrund, alles als Papierschnitt mit weißem Rand und Schatten, leicht gedreht. Pro Tableau ein oder zwei Objekte und viel leeres Papier. Orange markiert genau das, worauf es gerade ankommt (die gezogene Karte, die schlechteste Position, der Schleier). Text nur für Titel, Begriff, Definition, Zitat und kurze Zettel.
- **Bewegung wie auf dem Tisch:** Cut-outs fallen herein (`drop`), werden hereingeschoben (`swing`) und wieder hinausgeschoben (`away`); Köpfe nicken oder neigen sich (`nod`, `tilt`); Gruppen zoomen (`zoom`). Etwa alle 3 bis 5 Sekunden passiert etwas, aber nie zwei Dinge gleichzeitig.
- **Figuren** sind neutrale Piktogramme (`person` mit `acc`: `halo`, `horns`, `hat`, `cap`). Keine Porträts realer Personen, keine Bilder oder Figuren aus fremden Videos. Gemeinfreie Abbildungen (z. B. Stiche aus Wikimedia Commons mit PD-Vermerk) dürfen mit `cutout(…, '<img src="…">')` aus dem Arbeitsordner kommen, nie aus dem Repo; Quelle im Storyboard notieren.
- **Zahlen und Zitate** aus dem Kapitel übernehmen und prüfen: Zahlen per Python, Zitate am Originaltext oder an einer zuverlässigen Ausgabe, mit Fundstelle im Bild.
- Länge 2,5 bis 3,5 Minuten, sieben bis zehn Tableaus. Mehr als eine These pro Video: teilen.
- Vollständiges Beispiel: `essay.html` selbst (Values Kap. 6, Rawls: Schleier des Nichtwissens, Ordnungen A/B/C, Maximin). Für ein neues Thema CONFIG ändern und die Tableaus mit den Bausteinen aus `essay.js` neu zusammensetzen ([engine.md](engine.md)).

## Aufbau (Anatomie-Figur aus dem Fork `anatomy-thws`)

**Wofür:** Konzepte, deren Kern ein Mechanismus ist: Eine Anlage, ein Gerät oder ein Regelkreis mit beweglichen Teilen, und eine Zahl entsteht aus dem Mechanismus (Engpass und Durchsatz an einer Fließlinie, Übersetzung im Stirnradgetriebe, Kanban-Regelkreis, Meldebestand und Sicherheitsbestand, Bullwhip-Effekt, Füllstandsregler, Break-even als Balkenwaage). **Nicht** für Rechenwege mit vielen Zwischenschritten (Rechenweg), Abwägungen oder Begriffe ohne Mechanismus (Konzept, Essay).

**3D auf Wunsch:** Soll die Anlage dreh- und zoombar sein oder braucht der Stoff Material, Schnitt und Licht (Motor, Pumpe, Getriebe), baut der Skill `model-builder` das Modell in three.js, Stufe Basis (THWS-Look) oder Kino (Studio-Licht, Partikel, optional Blender-Gehäuse). Dieselbe Seite liefert die Clips über `capture.py clips` (gleicher Vertrag, Einstellungslängen aus dem Sprechtext) und als Beigabe das Widget für Moodle oder Quarto. Danach hier ab Schritt 5 weiter. Die 2D-Figur bleibt der Standard, wenn eine Ansicht reicht.

Die Figur ist eine isometrische SVG-Zeichnung mit eigener Simulation. Sie entsteht nicht aus einer Vorlage in `assets/anim/`, sondern im Fork `~/Dev/anatomy-thws` (GitHub `c-kraus/anatomy`, Zweig `main`; einrichten mit `git clone https://github.com/c-kraus/anatomy ~/Dev/anatomy-thws`). Vorlagen dort: `examples/foerderband/` (Fluss mit Puffer) und `examples/venturi/` (Drehkörper, Teilchenströmung), je mit Modell `model.mjs` und Bau `build.mjs`. Die Videofassung erfüllt denselben Vertrag wie `engine.js` (`window.render(s, t)`, `window.SCENES`, `E.check()`, `?s=&t=`), darum laufen `capture.py check`, `stills` und `clips` unverändert.

| Szene | Bild | Sprechtext-Kern |
|---|---|---|
| Intro | Avatar | Rätsel aus der Praxis mit Zahl („bought two thirds more capacity, output went up by only a third“), Auflösung nicht verraten |
| a01 Totale | Figur steht, die besprochene Baugruppe leuchtet orange, Anzeige mit den Kennwerten | was man sieht, ein Satz pro Baugruppe, Fachbegriff einmal und übersetzt |
| a02 Mechanismus | Anlage läuft (Simulation), ein Teil leuchtet, Anzeige zählt (Puffer, Füllstand) | was im Mechanismus passiert, in Zahlen pro Sekunde oder Stück |
| a03 Gesetz | Fokus auf das bestimmende Teil, Formelkarte oben rechts | wie aus dem Mechanismus die Zahl wird, Rechnung mit denselben Zahlen wie in der Karte |
| a04 Eingriff | ein Parameter ändert sich per Tween (Taktzeit, Übersetzung, Kartenzahl) | was der Eingriff verspricht, als Erwartung formuliert („on its own, it could do fifty“) |
| a05 Überraschung | Wirkung an anderer Stelle (Engpass wandert, Bestand schwingt), zweite Formelkarte | die eigentliche Einsicht, mit Zahl |
| a06 Merkregel | Figur gedimmt, Merksatz-Karte | Regel in ein, zwei Sätzen |
| Outro | Avatar | Frage für die Praxis oder Hinweis aufs Kapitel |

Hinweise:

- **Eine Figur, ein Kamerastandpunkt.** Bewegung kommt aus dem Mechanismus, nicht aus Kamerafahrten. Genau ein Teil leuchtet orange: das, worüber gerade gesprochen wird; Erledigtes geht zurück auf Grau.
- **Zahlen aus einem Modell.** Sprechtext, Anzeige, Formelkarten und Simulation rufen dasselbe `model.mjs` auf. Beim Nachrechnen das Modell selbst laufen lassen (z. B. Durchsatz im 5-s-Mittel), nicht nur die Formel.
- **Keine Wörter in der Zeichnung** außer höchstens einer Gravur (`S1`…`S3`). Beschriftungen stehen im Untertitel der Szene, in der Anzeige oder in einer Karte (`overlays`).
- **Dramaturgie im Arbeitsordner, nicht im Fork.** `anim/story.js` setzt `const STORY = { state, scenes, overlays }`; die Zeiten kommen mit `sc()`/`tw()` aus dem Sprechtext ([engine.md](engine.md)). Gebaut wird mit
  `node ~/Dev/anatomy-thws/examples/<figur>/build.mjs --video --lang en --story anim/story.js --out anim/<slug>.html`.
  Eine neue Figur (neues Thema) entsteht im Fork als `examples/<figur>/` nach dem Muster `foerderband` und wird dort committet; der Arbeitsordner bekommt nur `story.js`.
- **Simulation über die globale Zeit.** Die Anlage läuft über alle Szenen weiter, Clip 2 beginnt genau beim letzten Bild von Clip 1. `last` in `scenes.json` ist das Ende der letzten Tween-Bewegung, nicht das Ende der Simulation; Dauerbewegung braucht keinen Abstand zum Schnitt. Den Clip trotzdem nicht länger als den Sprechtext planen, sonst steht das Band im Standbild still.
- **Sichtbar machen, was gesagt wird:** Puffer, Lampen und Kennzahlen müssen auf 1080p lesbar sein (Linien 1,5 px im Video). Die Figur füllt bei langen Anlagen nur rund 60 % der Kartenhöhe; Details, die nur wenige Pixel groß sind, im Sprechtext nicht zum Beweis machen.
- **Beigabe:** Dieselbe Figur gibt es als interaktive Seite (Hover, Tastatur, Deutsch/Englisch) für Moodle oder Quarto. Das rechtfertigt die Bauzeit: eine Figur mittlerer Größe braucht rund eine Stunde, eine dichte Anlage zwei bis vier.
- Länge 1:45 bis 2:30, sechs Animationsszenen. Vollständiges Beispiel: „Why the slowest station sets the pace“ (Förderband, Theory of Constraints, en-GB, 1:51, 7 Credits; Arbeitsordner `~/Movies/THWS-Videos/Operations/bottleneck/`). Die Stimme sprach dort 3,0 Wörter/s statt der geplanten 2,8, das Video wurde entsprechend kürzer als geschätzt.

## Folienvideo (ohne Animation)

**Wofür:** schnelle Videos, wenn MARP-Folien schon existieren oder die Zahl der Schritte klein ist.

Kleines Deck nur für das Video bauen (eine Rechenstufe pro Folie, große Schrift), mit dem THWS-Theme rendern:

```bash
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
npx --no-install @marp-team/marp-cli deck.md --theme-set <thws-theme-ordner> \
  --images png --image-scale 1.5 --html --allow-local-files -o png/deck.png
```

PNGs wie Clips hochladen (`image/png`), im Plan als `"type": "image"`. Layout „abwechselnd“: Avatar vollformatig für Intro und Outro, Folien dazwischen nur mit Stimme. Der Pilot (BUA1 Kap. 5, Abgang einer Anlage, knapp 3 Minuten) lief so.
