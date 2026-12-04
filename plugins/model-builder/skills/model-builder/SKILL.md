---
name: model-builder
description: "Builds zoomable, rotatable 3D models of technical processes and machines as one standalone HTML file (three.js) for Moodle or Quarto, and on request short films from the same model for the video-builder. Two levels: Basis (THWS look: white, grey, exactly one orange part; for flow lines, control loops, logistics, simple mechanisms) and Kino (PBR studio light, bloom, depth of field, particles for gas and fluids, optional Blender workshop that turns housings into real sections with baked ambient occlusion). One model file holds a node-testable CALC block, the parts, pose(t), exploded view, shots and DE/EN texts; build.mjs bundles kit and model into one page that is widget and film at once (?mode=film, capture contract window.render/SCENES). Use for '3D-Modell', 'dreh- und zoombares Modell', 'Funktionsmodell', 'Explosionsansicht', 'Schnittmodell', 'Motor/Getriebe/Pumpe/Anlage in 3D', 'Prozess in 3D', 'Kinolook', '3D-Film', 'Aufbau-Video in 3D', 'three.js-Widget', also when the video-builder format Aufbau should be 3D instead of the isometric 2D figure."
---

# Model Builder

Macht aus einem technischen Mechanismus ein 3D-Modell, das man im Browser drehen, zoomen, anklicken und auseinandernehmen kann. Aus demselben Modell entsteht auf Wunsch ein kurzer Film in 1080p, den der video-builder wie jede andere Animation weiterverarbeitet.

Drei Grundsätze:

1. **Eine Zahl, ein Modell.** Jede Zahl, die im Text, in der Anzeige oder im Sprechtext steht, kommt aus dem CALC-Block der Modelldatei und wird vorher in node nachgerechnet (`scripts/calc.mjs`). Die Bewegung im Bild ist dieselbe Funktion, nicht eine Nachahmung.
2. **Bild = f(t).** Alles, was sich bewegt, hängt nur von der Modellzeit `t` ab (Kurbelwinkel, Simulationssekunden). Simulationen mit Zustand laufen mit festem Zeitschritt und spielen bei Rücksprung von 0 an neu. Nur so liefert `capture.py` für dieselbe Zeit dasselbe Bild.
3. **Genau ein Teil leuchtet orange:** das, worüber gerade gesprochen wird. Alles andere bleibt grau oder metallisch.

## Ausbaustufen

| Stufe | Wann | Look | Aufwand |
|---|---|---|---|
| 2D | Mechanismus ist flach, Film steht im Vordergrund | isometrische Figur im video-builder (Format Aufbau) | dort |
| **Basis** (Standard) | Fließlinien, Regelkreise, Logistik, einfache Mechanik; Zahlen wichtiger als Material | weiß, Grautöne, ein Orange, dünne Kanten | 1 bis 2 Stunden |
| **Kino** (auf Nachfrage) | Maschinen mit Innenleben (Motor, Pumpe, Getriebe), wo Material, Schnitt und Licht erklären helfen | Studio-Licht, Metall, Bloom für Glut und Funken, Tiefenschärfe, Partikel | halber bis ganzer Tag |
| Kino + Werkstatt | Gehäuse sollen als echte Schnitte mit Kanälen und Bohrungen zu sehen sein | wie Kino, Gehäuse aus Blender mit gebackener AO | plus 1 bis 2 Stunden, Blender nötig |

Basis vorschlagen, Kino nur, wenn die Lehrperson es will oder der Stoff es braucht. Der Look lässt sich jederzeit umschalten (`?look=basis|kino|dark`), weil die Materialien in beiden Stufen dieselben Rollen haben. Details und Entscheidungshilfe: [references/stufen.md](references/stufen.md).

## Voraussetzungen (beim ersten Lauf prüfen)

- node ab 18 (für `build.mjs` und `calc.mjs`)
- Python-Playwright und Google Chrome (für `shoot.py` und den Film über `capture.py` des video-builder)
- ffmpeg (Kontaktbögen, Clips)
- nur für die Werkstatt: Blender ab 4.2 (`/Applications/Blender.app`), headless aufrufbar
- three.js kommt im Normalfall vom CDN (jsDelivr, Version 0.170). Für Seiten ohne Netz `--offline` bauen (+2 MB).

## Ablauf

### 1. Quelle, Lernziel, Stufe

Kapitel oder Aufgabe lesen. Dann in zwei, drei Sätzen festhalten: Welcher Mechanismus, welche Zahl entsteht aus ihm (Durchsatz, Verdichtung, Übersetzung, Füllstand), was soll man nach dem Drehen und Klicken verstanden haben. Stufe vorschlagen, mit einem Satz Begründung. Film nur, wenn danach gefragt wird; das Widget gibt es immer.

### 2. Arbeitsordner und Modell anlegen

Ein Ordner pro Modell, z. B. `~/Movies/THWS-Videos/<Kurs>/<slug>/model/` (mit Film) oder neben den Widgets des Kurses (nur Widget). Darin `model.js`, bei Bedarf `werkstatt.py`. Als Vorlage das passende Beispiel kopieren:

- `assets/examples/foerderband/model.js`: Basis, Simulation mit Zustand (Ereignisse, Warteschlangen), Parameter-Slider, Klick mit Live-Kennzahlen, Film mit Parameteränderung über die Zeit
- `assets/examples/getriebe/model.js`: Basis, Kinematik aus Zähnezahlen, Slider bauen Teile neu (`K.clear`), Balkendiagramme, Röntgenblick auf verdeckte Teile, Bauchbinden aus dem CALC-Block, Panel je Einstellung
- `assets/examples/viertakter/model.js`: Kino, geschlossene Kinematik (Kurbeltrieb, Nocken), Partikelgas mit Flammenfront, Explosionsansicht, p-V-Diagramm, Ton, Blender-Asset, sieben Einstellungen

Aufbau der Modelldatei und alle Kit-Funktionen: [references/kit-api.md](references/kit-api.md).

### 3. CALC zuerst, dann nachrechnen

Den CALC-Block schreiben (reine Funktionen, keine three.js-Aufrufe), dann jede Zahl, die später irgendwo steht, mit `calc.mjs` prüfen:

```bash
node ~/.claude/skills/model-builder/scripts/calc.mjs model.js "CR" "theoThroughput({arrival:1, cycle:[0.8,2,0.8]})"
node ~/.claude/skills/model-builder/scripts/calc.mjs model.js --assert "Math.abs(CR - 8.17) < 0.01"
```

Plausibilität gegen die Quelle: Größenordnungen (Drücke, Drehzahlen, Taktzeiten) mit Lehrbuch oder Kapitel abgleichen und im Modellkopf als Kommentar notieren, was idealisiert ist. Bei Fachfragen außerhalb der eigenen Sicherheit einen Subagenten mit Quelle und CALC-Block gegenlesen lassen.

### 4. Teile, Pose, Widget

`build(K)` legt die Teilegruppen an (je Gruppe ein Klickziel und ein Versatz für die Explosionsansicht), `pose(t, e)` setzt alles für Modellzeit und Explosionsgrad. Danach Anzeige (`hud`), Karten (`cards`, z. B. ein Diagramm), Steuerung (`speed`, `chapters`, `params`), Klickinfos (`T.parts` oder `info`). Bauen:

```bash
node ~/.claude/skills/model-builder/scripts/build.mjs model.js --out <slug>.html            # CDN
node ~/.claude/skills/model-builder/scripts/build.mjs model.js --out <slug>.html --offline  # ohne Netz
```

### 5. Prüfen (nach jedem Bau)

```bash
python3 -I ~/.claude/skills/model-builder/scripts/shoot.py <slug>.html check/
```

macht Screenshots (Widget, Basis-Look, Englisch, Explosionsansicht), einen Kontaktbogen und meldet JS-Fehler. Den Kontaktbogen ansehen, nicht nur die Fehlermeldungen. Typische Befunde: Beschriftungen überlappen in der Explosionsansicht (Labelpositionen auseinanderziehen), Teile durchdringen sich bei bestimmten Winkeln (`pose` an den Takt-Grenzen prüfen), orange leuchtet mehr als ein Teil, Kamera schneidet die Explosionsansicht ab (`stage.far`). Bei leerem Bild erst die Szene inspizieren (Kamera, near/far, Sichtbarkeit), dann ändern.

### 6. Werkstatt (nur Kino, optional)

Gehäuse als echte Schnitte mit Kanälen, Bohrungen und gebackener AO: `werkstatt.py` nach dem Muster des Motors schreiben, headless laufen lassen, GLB beim Bauen einbetten. Der Rest des Modells bleibt in three.js, die einfachen Gehäuse aus `build(K)` werden ausgeblendet (`asset.hide`). Anleitung und Stolpersteine: [references/werkstatt.md](references/werkstatt.md).

### 7. Einbinden

Eine Datei, keine weiteren Assets. In Quarto oder Moodle per iframe:

```html
<iframe src="widgets/<slug>.html" width="100%" height="540" style="border:none" loading="lazy"></iframe>
```

Höhe: Bühne (Standard 440, `stage.height`) plus Leiste und Slider, also etwa 520 bis 600. Englische Fassung mit `?lang=en`. Seiten mit Werkstatt-GLB sind 4 bis 6 MB groß: in Git-Repos von Kursen nur, wenn die Lehrperson zustimmt, sonst Basis-Look ohne GLB oder Ablage in Nextcloud.

### 8. Film (nur auf Nachfrage)

Derselbe Bau ist auch der Film: `?mode=film` spielt ihn im Browser, `capture.py` des video-builder rendert ihn. Ablauf:

1. **Storyboard** mit Einstellungen (Name, Sprechtext, Bild, Kamera, Overlay), Sprechtext nach dem Stil des video-builder (britisches Englisch, Zahlen ausgeschrieben, wie gesprochen). Freigabe abwarten.
2. Sprechtext in `T.say`, Bauchbinden in `T.lower`, Einstellungen in `shots`. Die Dauer jeder Einstellung kommt aus dem Sprechtext (Wörter durch Sprechtempo, DE 2,3, EN 2,8 Wörter/s), die Kamera kommt nach rund 80 % zur Ruhe, der Mechanismus läuft weiter.
3. Prüfen und rendern:
   ```bash
   python3 -I ~/.claude/skills/video-builder/scripts/capture.py <slug>.html check film-check/
   python3 -I ~/.claude/skills/video-builder/scripts/capture.py <slug>.html clips clips/
   ```
4. Ab hier weiter im video-builder bei Schritt 5 (Clips und Upload); `clips/scenes.json` trägt `dur` und `last` für die Timing-Warnungen von `studio.py`.

Kamera, Schnitt, Timing und Overlays: [references/regie.md](references/regie.md).

## Häufige Fehler

- **Zahl im Sprechtext passt nicht zur Anzeige.** Messgrößen aus der Simulation schwanken (Durchsatz im 10-s-Fenster zeigte 24 statt 26). Im Film die theoretische Größe zeigen und die Messung nur, wenn sie das Argument trägt (z. B. Warteschlange vor dem Engpass).
- **Namen im `stage`-Objekt verwechselt:** `stage.far` ist die Kamera der Explosionsansicht, die Clipping-Ebenen heißen `stage.clip`.
- **Zustand außerhalb von `pose`.** Was nur in `tick` oder in Event-Handlern passiert, fehlt im Film. Alles Sichtbare aus `t` ableiten.
- **Das Thema ist verdeckt.** Beim Getriebe sitzt die zweite Stufe koaxial hinter Rad 2 und ist von vorn unsichtbar. Vor dem Kamerabau prüfen, ob jedes Thema-Teil aus der geplanten Richtung zu sehen ist; sonst Röntgenblick ([references/regie.md](references/regie.md)).
- **Teile sind gleich grau und verschwimmen.** Teile in verschiedenen Ebenen mit zwei Grautönen (`steel`, `frame`) absetzen, im Basis-Look `K.edges` an überlappende Teile.
- **Titel deckt das Modell.** Die Kamera der Titeleinstellung so legen, dass das Modell in der unteren Hälfte oder rechts steht (Ziel höher oder seitlich setzen), und erst nach dem Ausblenden des Titels in die Totale fahren.
- **Bloom auf hellen Flächen.** Die Schwelle liegt bei 3,0: Nur Farben über 1 (z. B. `new THREE.Color(6, 1.9, 0.35)`) leuchten. Kein GTAO verwenden, es streift auf großen Schnittflächen.
- **Film ohne Ton.** Der Motorsound ist nur im Widget (Web Audio). Für den Film kommt der Ton aus dem Sprechtext; Geräusche gehören, wenn überhaupt, in den Schnitt.
