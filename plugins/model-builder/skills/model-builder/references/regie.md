# Regie: Einstellungen, Timing, Übergabe an den video-builder

## Vertrag

Die gebaute Seite erfüllt denselben Vertrag wie die Animationen des video-builder: `window.SCENES = [{name, dur, last}]`, `window.render(s, t)`, URL `?s=&t=`. `capture.py check|stills|clips` laufen unverändert, Format 1920 × 1080, 30 fps. `last` ist der Zeitpunkt, ab dem die Kamera ruht (`settle × dur`); der Mechanismus darf danach weiterlaufen.

## Einstellung (shot)

```js
{ name:'s03_ansaugen',                   // Clipname; Sprechtext T.say[name], Bauchbinde T.lower[name]
  t:u => 720 + 178 * K.ease(u),          // Modellzeit über die Einstellung (u = 0..1)
  ex:u => 0,                             // Explosionsgrad
  cam:(u, t) => ({ pos:[...], target:[...] }),
  ap:1.2,                                // Tiefenschärfe (nur Kino), 0 = scharf
  settle:0.8,                            // Kamera ruht ab 80 %
  chip:0 | 'auto', lower:true, panel:true, chart:true, title:true, fov:30 }
```

- Ohne `t` gilt `film.clock(g)` mit `g` = Sekunden seit Filmbeginn. Für Simulationen (Förderband) ist das der Normalfall: Die Anlage läuft über alle Einstellungen durch, Clip 2 beginnt mit dem letzten Bild von Clip 1. Für Kinematik (Motor) bekommt jede Einstellung ihren Winkelbereich; dann die Grenzen anschließen lassen (900 → 1060 → 1200).
- Parameteränderungen im Film als Funktion der Modellzeit schreiben, nicht als Zustand: `filmParams(t)` mit `K.shotStart('k03_eingriff')` als Bezug.
- `chip:'auto'` zeigt das Kapitel aus `MODEL.chip(t)`, `panel` das HTML aus `MODEL.panel(t)`, `chart` die Karte `film.chart` (Index in `cards`).

## Timing aus dem Sprechtext

- Ohne `dur` rechnet das Kit `dur = Wörter / WPS − 0,6 s` (DE 2,3, EN 2,8 Wörter/s, änderbar über `MODEL.wps`). Wie im video-builder: Die Stimme spricht meist etwas schneller als geplant, HeyGen friert sonst das letzte Bild ein.
- Kamerafahrten in ein Teilfenster legen: `K.ease(K.win(u, 0, 0.8))`. Dann steht das Bild, bevor der Satz endet, und der Mechanismus läuft sichtbar weiter.
- Bewegung an ein Wort koppeln: `K.cue('s05_zuendung', 'zündet')` liefert das u, an dem die Stimme das Wort sagt; z. B. `t:u => 1060 + 140 * K.smooth(K.cue('s05_zuendung','zündet') - 0.05, 1, u)`.
- Nach der Sprachaufnahme die echte Länge prüfen (`studio.py` warnt). Weicht das Tempo stark ab, `MODEL.wps` anpassen und neu rendern.

## Kamera

- **Eine Bewegung pro Einstellung**, weich ein- und ausgeschwungen (`K.ease`). Keine Fahrt während einer Zahl im Panel.
- **Totale – Detail – Totale.** Erst zeigen, wo man ist, dann ins Detail, am Ende zurück zum Zusammenhang (Diagramm, Kennzahl).
- **Titel links, Modell rechts oder unten.** Die Titelkarte steht links in 40 % Höhe; Ziel der Kamera so wählen, dass das Modell nicht darunter liegt.
- **Tiefenschärfe nur im Detail** (`ap` 1 bis 1,6), in Totalen aus. Der Fokus liegt automatisch auf dem Kameraziel.
- **Mitführen statt springen:** Folgt die Kamera einem bewegten Teil (Kolben), das Ziel aus der Modellzeit berechnen (`cam:(u, t) => …CROWN(t)…`).
- Explosionsansicht als Auftakt wirkt gut (Teile fliegen zusammen, dazu der Titel).

## Overlays

| Overlay | Inhalt | Regel |
|---|---|---|
| Titel | `T.title`, `T.sub` | nur erste Einstellung, blendet 1,8 s vor Ende aus |
| Chip | Kapitelnummer und -name, oben links | wenn die Einstellung zu einem Kapitel gehört |
| Bauchbinde | ein Satz, unten links | Kern des Sprechtexts, nicht wörtlich |
| Panel | eine bis zwei Zahlen, oben rechts | dieselben Zahlen wie im Sprechtext, aus CALC |
| Diagramm | Karte aus `cards`, unten rechts | am Ende, wenn die Zahl aus dem Mechanismus wird |

`panel(t, shot)` bekommt den Namen der Einstellung, so zeigt jede Einstellung ihre eigenen Zahlen.

## Formel-Flug

Wenn eine Zahl aus dem Modell in eine Rechnung eingeht, soll man das sehen: Die Zahl löst sich vom Schild im Modell, fliegt im Bogen in die Formel und landet in einer Lücke, die bis dahin leer bleibt. So wird aus „hier steht eine Formel“ ein „dieser Wert wird hier eingesetzt“.

```js
// Panel: die Stelle markieren
f += R_`\cdot ` + K.slot('sp', n2(EX.sp));
// Einstellung: woher, wann
{ name:'s09_produkt', …, fly:[{ id:'sp', from:() => tags.k2, at:'steigung' }] }
```

- Nur Zahlen fliegen lassen, die vorher im Bild standen. Eine Zahl, die erst in der Formel entsteht (das Ergebnis), erscheint dort an ihrem eigenen Stichwort.
- Höchstens drei Flüge pro Satz; mehrere Faktoren derselben Zeile mit `delay` um 0,4 bis 0,6 s versetzen.
- Keine Kamerafahrt während eines Flugs (Regel „keine Fahrt während einer Zahl im Panel“).

## Ton

Der Film selbst bleibt stumm, die Stimme kommt aus HeyGen. Nach `finish.py` legt `sound.py` des video-builder ein leises Musikbett und Effekte darunter. Die Regel dahinter: **Der Ton folgt dem Auge.** Er klingt nur dort, wo im Bild etwas passiert, auf das man gerade schaut, und dasselbe Ereignis klingt immer gleich.

| Ereignis | Ton | Quelle |
|---|---|---|
| Kamerafahrt | weiches Rauschen, Länge wie die Fahrt | automatisch |
| neue Formelzeile | kurzer Ton, immer dieselbe Höhe | automatisch |
| oranges Ergebnis | zwei Töne aufwärts (Quinte, Oktave) | automatisch |
| Zahl landet in der Formel | heller kurzer Ton | `fly` |
| Signal läuft vorwärts / Fehler läuft rückwärts | steigender / fallender Gleitton | `sfx` der Einstellung |
| Folge kleiner Ereignisse (neun Fragezeichen) | leiser Klick je Ereignis | `sfx` |
| Kapitelwechsel, Titel | tiefer Schlag mit Glocke | automatisch |

Schilder im Modell klingen nicht von selbst. Im ersten Backprop-Versuch klickte es bei jedem kleinen Schild („Eingang“, „b₁ = 0“), während der Signalfluss stumm blieb; das wirkte willkürlich. Deshalb trägt man die Bewegungen, die die Geschichte tragen, mit `sfx` in der Einstellung ein, mit denselben Stichwörtern wie die Bewegung selbst.

## Verdeckte Teile: Röntgenblick

Liegt das Thema hinter einem anderen Teil (zweite Getriebestufe hinter Rad 2, Laufrad im Gehäuse), die davorliegenden Teile in dieser Einstellung durchscheinend machen statt die Kamera zu verrenken: eine Kopie des Materials mit `transparent:true, opacity:0.18, depthWrite:false`, in `pose` abhängig von `ctx.shot` bzw. dem angeklickten Teil zuweisen. Die dünnen Kanten des Basis-Looks bleiben sichtbar und zeichnen die Umrisse wie eine Röntgenaufnahme. Im Widget dieselbe Regel für den Klick, damit beide gleich erklären.

Keine Wörter ins 3D-Bild außer Stations- oder Teileschildern; Erklärungen gehören in Bauchbinde und Sprechtext.

## Übergabe

1. `capture.py <seite> check film-check/` → Kontaktbogen der Endbilder, Stichproben mit `stills` an kritischen Stellen (Zündung, Engpass, Titel).
2. `capture.py <seite> clips clips/` → ein MP4 je Einstellung plus `scenes.json`.
3. Im video-builder ab Schritt 5 (Clips und Upload) weiter; der Sprechtext steht schon in `T.say` und wird ins Storyboard bzw. den Studio-Plan übernommen.

Rechenzeit: 45 s Kino-Film mit Werkstatt-Gehäuse rund 1 Minute auf einem M-Mac.
