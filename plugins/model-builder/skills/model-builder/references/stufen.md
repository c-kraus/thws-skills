# Ausbaustufen: welche wann

## Entscheidung in drei Fragen

1. **Muss man es drehen können, um es zu verstehen?** Nein (Ablauf ist flach, eine Seitenansicht reicht): 2D im video-builder, Format Aufbau. Ja: 3D hier.
2. **Erklärt das Material etwas?** Glut, Gas, Schnittflächen, glänzende gegen raue Teile, Licht im Brennraum: Kino. Sonst: Basis.
3. **Sollen Gehäuse innen echt aussehen** (Kanäle, Bohrungen, Wandstärken, Schatten in Ecken)? Dann zusätzlich die Blender-Werkstatt. Bewegliche Teile bleiben immer in three.js.

## Basis

- Hintergrund weiß, Hemisphären- plus Richtlicht mit weichem Schatten, keine Nachbearbeitung, Kantenglättung des Browsers.
- Materialien matt (`MeshStandardMaterial`, Rauheit 0,6, kein Metall), Rollen: `body` #c9c9c9, `frame` #8a8a8a, `belt` #2b2b2b, `part` #f2f2f2, `accent` #ff6a00; `K.hot(m)` färbt komplett orange.
- Abgerundete Quader (`K.rbox`) mit dünner Kante (`K.edges`): wirkt wie ein sauberes Lehrbuchmodell.
- Läuft auf jedem Laptop flüssig, Datei unter 100 KB (ohne `--offline`).

## Kino

- Studio-Verlauf als Hintergrund, Umgebungslicht aus `RoomEnvironment`, Haupt-, Kanten- und Fülllicht, Schattenboden.
- Physikalische Materialien (Metall, Keramik mit Klarlack, Schnittflächen hell und matt), Tonemapping `Neutral`.
- Nachbearbeitung: Bloom nur für HDR-Farben (Schwelle 3,0), Tiefenschärfe pro Einstellung (`ap`), MSAA im Render-Target.
- `K.hot(m)` mischt Orange ein und lässt das Teil leicht glühen.
- `?look=dark`: dunkles Studio mit bläulichem Kantenlicht, für Folien mit dunklem Hintergrund.
- Grafikkarte zählt: Auf schwachen Geräten ruckelt der Kino-Look im Widget. Im Film egal (Bild für Bild).

## Werkstatt (Blender)

- Gehäuseteile werden in Blender als Volumenkörper gebaut, mit Booleschen Schnitten ausgehöhlt und an der Schnittebene z = 0 halbiert. Die Ambient Occlusion wird in Cycles gebacken (gut 20 s auf der GPU) und als Textur im GLB mitgeliefert.
- Ergebnis: echte Wandstärken, Kanäle, Ventilsitze, weiche Schatten in Ecken und Bohrungen. Die Seite wird 4 bis 6 MB groß.
- Blender rendert nie den Film. Ein Blender-Rendering desselben Films dauerte im Test 14 Minuten für 10 Sekunden; three.js plus `capture.py` braucht für 45 Sekunden rund eine Minute.

## Was für Themen passt

| Thema | Stufe | Mechanismus und Zahl |
|---|---|---|
| Fließlinie, Engpass | Basis | Stationen, Puffer; Durchsatz = 60 / größte Taktzeit |
| Kanban-Regelkreis | Basis | Karten, Behälter, Lieferant; Bestand aus Kartenzahl |
| Meldebestand, Sicherheitsbestand | Basis | Lager mit Füllstand, Lieferzeit; Bestellpunkt |
| Stirnradgetriebe | Basis oder Kino | Zahnräder; Übersetzung aus Zähnezahlen, Drehmoment |
| Viertaktmotor | Kino + Werkstatt | Kurbeltrieb, Ventile, Gas; Verdichtung, p-V-Schleife |
| Kreiselpumpe | Kino | Laufrad, Spirale, Partikel; Förderhöhe und Volumenstrom |
| Hydraulikpresse | Kino | zwei Kolben, Öl; Kraftübersetzung aus Flächen |
