# Kit und Modelldatei

`build.mjs` hängt `assets/kit/core.js, parts.js, fx.js, chart.js, film.js, widget.js`, die Modelldatei und `K.start(MODEL)` in ein Modul-Skript und setzt es in `assets/kit/shell.html` ein. `THREE` und die Addons (OrbitControls, CSS2DRenderer, RoomEnvironment, EffectComposer, RenderPass, UnrealBloomPass, BokehPass, OutputPass, GLTFLoader, RoundedBoxGeometry) sind importiert und überall sichtbar. Das Kit hängt alles an das Objekt `K`.

## Aufbau der Modelldatei

```js
// CALC START
const LINE = { ... };                       // reine Daten und Funktionen, in node prüfbar (calc.mjs)
function bottleneck(p) { ... }
// CALC END

let T, P, ...;                              // Modulvariablen, in build() belegt

const MODEL = {
  look:'basis',                             // 'basis' | 'kino' | 'dark'  (URL ?look= und build --look gehen vor)
  stage:{ ... },
  i18n:{ de:{ ... }, en:{ ... } },
  build(K) { ... },                         // Teile anlegen (einmal)
  pose(t, e, ctx) { ... },                  // alles Sichtbare aus Modellzeit t und Explosionsgrad e (0..1)
  // optional: Widget
  speed, chapters, chip, params, reset, cards, hud, info, onPick, views, sound, tick, t0, rate,
  // optional: Film
  shots, film, panel,
  // optional: Blender-Asset
  asset,
};
```

`ctx` in `pose`: `{ film:true|false, shot, u }`. Damit kann eine Simulation im Film andere Parameter nehmen als im Widget.

## stage

| Feld | Bedeutung | Standard |
|---|---|---|
| `home:{pos, target}` | Startkamera, Knopf „Ansicht“ | `[3,3,7]`, `[0,1,0]` |
| `far:{pos, target}` | Kamera der Explosionsansicht | home × 1,6 |
| `ground` | Höhe des Schattenbodens | 0 |
| `shadow:{left,right,top,bottom,near,far}` | Schattenkamera, eng um das Modell legen | ±6 |
| `keyPos` | Position des Hauptlichts | `[4,9,6]` |
| `fov`, `filmFov` | Brennweite Widget / Film | 35 / 30 |
| `dist:[min,max]` | Zoomgrenzen | `[1.2,16]` |
| `maxPolar` | nicht unter den Boden drehen, z. B. `Math.PI*0.48` | – |
| `clip:[near,far]` | Clipping-Ebenen der Kamera | `[0.05,200]` |
| `height` | Bühnenhöhe im Widget in px | 440 |

## i18n

Wird über die Kit-Texte gelegt (`view, explode, assemble, soundOn, soundOff, play, pause, step, speed, reset, jump, hint`, alle überschreibbar). Vom Kit gelesen:

- `title` (HTML erlaubt, `<span>` wird orange), `sub`: Titelkarte im Film und `<title>`
- `parts:{ name:['Bezeichnung', 'Ein Satz, was es tut'] }`: Klickinfo und Beschriftung der Explosionsansicht
- `chapters:['Ansaugen', ...]`: Kapitelknöpfe und Chip im Film
- `say:{ shotName:'Sprechtext' }`, `lower:{ shotName:'Bauchbinde' }`
- Einheiten und Labels, die `speed.unit`, `params[].label/unit`, `cards[].title` per Schlüssel nennen

Zahlen immer mit `K.nf(wert, nachkommastellen)` formatieren (de-DE bzw. en-GB). Texte mit Zahlen (Bauchbinden, Formeln) nicht von Hand in `i18n` schreiben, sondern in `build(K)` aus dem CALC-Block füllen, z. B. aus einer Vorlage `lowerTpl` mit Platzhaltern `{i1}` nach `T.lower` (Muster: Getriebe).

## Teile (parts.js)

| Funktion | Zweck |
|---|---|
| `K.group(name, ex=[0,0,0])` | Teilegruppe = Klickziel; `ex` ist ihr Versatz in der Explosionsansicht. Liegt in `K.P[name]`. |
| `K.mesh(geo, mat, part, pos, parent)` | Mesh mit Schatten, klickbar als `part` (Standard: Gruppe des Elternteils) |
| `K.clear(name)` | Gruppe leeren (Meshes, Schilder, Klickziele), um sie neu aufzubauen, z. B. wenn ein Slider Zähnezahlen ändert; in `pose` prüfen, ob sich der Schlüssel geändert hat, und dann neu bauen |
| `K.off(name, e)` | Explosionsversatz als Vector3, in `pose` zur Position addieren |
| `K.explodeStatic(names, e)` | Gruppen ohne eigene Bewegung auf ihren Versatz setzen |
| `K.label(group, part, pos)` | Name aus `T.parts`, nur in der Explosionsansicht sichtbar |
| `K.tag(parent, html, pos, cls)` | immer sichtbares Schild (Stationsname, Wert); gibt das `div` zurück |
| `K.lathe(profil, seg, phiStart, phiLen)` | Drehteil aus `[r, y]`; `Math.PI/2, Math.PI` = hintere Hälfte (Schnitt) |
| `K.ext(shape, tiefe, fase)` | extrudierte 2D-Kontur mit Fase, in der Tiefe zentriert |
| `K.cylZ/K.cylX(r, länge)` | Zylinder entlang z bzw. x |
| `K.tube(punkte, r)` | Rohr entlang einer glatten Kurve |
| `K.rbox(w, h, d, r)` | abgerundeter Quader |
| `K.spring(r, windungen, draht)` | Schraubenfeder der Höhe 1 (Länge über `scale.y`) |
| `K.shape(punkte)`, `K.V2`, `K.V3` | Kurzformen für Shape und Vektorlisten |
| `K.edges(mesh)` | dünne Kanten, nur im Basis-Look |
| `K.flyTo({pos, target})` | Kamerafahrt im Widget |

Schnittmodelle: Gehäuse nur als hintere Hälfte bauen (Lathe mit `phiStart=Math.PI/2, phiLen=Math.PI`, Quader mit z < 0) und die Schnittfläche mit `K.M.cut` belegen (bei Box-Geometrien über ein Material-Array, Index 4 ist +z).

## Materialien (core.js)

`K.M.body, cut, steel, dark, bright, heat, ceramic, accent, belt, part, frame, glass`: in Basis und Kino unterschiedlich umgesetzt, aber dieselben Rollen. `K.hot(m)` liefert die orange Variante; einmal in `build` anlegen und in `pose` umschalten, nicht pro Bild klonen. `K.ORANGE`, `K.DARK`, `K.KINO` für eigene Fälle.

## Effekte (fx.js)

| Funktion | Zweck |
|---|---|
| `K.rng(seed)` | deterministische Zufallszahlen (gleich bei jedem Laden) |
| `K.particles(n, size)` | Punktwolke: `set(k, x, y, z, color)`, `hide(k)`, `commit()` |
| `K.lerpPath(punkte, s)` | Punkt auf einem Polygonzug, s in 0..1 (Ein- und Ausströmen) |
| `K.glowBall(r, color, pos)` | leuchtende Kugel (Funke, Lampe); Farbe > 1 blüht im Kino-Look |
| `K.audio()` | Web Audio: `channel(type, f, q)` gefiltertes Rauschen mit eigenem Pegel, `set(gain, v)`, `thump()` Schlag, `tick()` Klick |

Partikel: Eigenschaften pro Teilchen einmal mit `K.rng` würfeln, die Position in `pose` nur aus `t` und diesen Eigenschaften berechnen.

## Diagramm (chart.js)

`K.chart(canvas, spec, big)` mit `spec = { x:[min,max], y:[min,max], yStep, xTicks:[[v,'OT'],...], xLabel, yLabel, series:[{pts:[[x,y],...], active}], dot:[x,y] }` oder `{ bars:[{label, value, hot, text}] }`. Aktive Reihe und Punkt sind orange.

## Widget (widget.js)

| Feld | Wirkung |
|---|---|
| `speed:{min,max,value,step,dec,unit,rate}` | Tempo-Slider; `rate(v)` = Modellzeit pro Sekunde (Drehzahl → Grad/s) |
| `rate` | feste Rate, wenn kein Slider |
| `chapters:{period, at:[...]}` + `chip(t)` | Kapitelknöpfe (springen), „Weiter“ läuft bis zum nächsten Kapitel |
| `params:[{label,min,max,step,get,set,unit,dec,hot}]` | Slider-Raster; `hot()` färbt das Label orange |
| `reset()` | Knopf „Neustart“, setzt auch `t` auf `t0` |
| `cards:[{title, draw(cv,t,big)} \| {title, html(t)}]` | Karten in der Seitenspalte; ohne Karten volle Breite |
| `hud(t)` | Anzeige oben links (HTML; `.big`, `.row`, `.hot`) |
| `info(part, t)` | eigene Klickinfo (z. B. Auslastung live), sonst `T.parts` |
| `onPick(part)` | z. B. `K.flyTo` zur angeklickten Station |
| `views:[{label, view}]` | zusätzliche Kameraknöpfe |
| `sound:{init(A), update(A,t,prev,e)}` | Ton-Knopf; `prev` erkennt Ereignisse (Zündung) |
| `tick(dt, t)` | Hook pro Bild, nur Widget (nichts Sichtbares hier berechnen) |

Die Zeit steht, solange die Explosionsansicht offen ist.

## Film (film.js)

Siehe [regie.md](regie.md). Kurz: `shots:[{name, dur?, t(u,g), ex(u), cam(u,t), ap, settle, title, chip, lower, panel, chart, fov, fly, sfx}]`, `film:{clock(g), chart}`, `panel(t, shotName)`, `K.cue(name, wort)`, `K.shotStart(name)`.

- `fly:[{id, from, at, delay, dur}]`: Zahl fliegt aus dem Modell in die Formel. `id` nennt die Stelle `K.slot(id, …)` im Panel, `from` ist ein Punkt `[x,y,z]`, ein Object3D (z. B. das CSS2DObject eines Schilds), ein DOM-Element oder eine Funktion `(mt) => …`, `at` ein Stichwort, `['wort', n]` oder ein u. Die Stelle bleibt leer, bis die Zahl ankommt (Standard 0,7 s), dann leuchtet sie kurz orange nach.
- `sfx:[[at, art, verzögerung, dauer], …]`: Tonmarken für das, dem das Auge im Modell folgt: `forward` und `backward` (ein Signal läuft durch, steigender bzw. fallender Ton), `tick` (Folge kleiner Ereignisse), `pop`, `result`, `hit`, `swish`. `at` wie bei `fly`, Verzögerung und Dauer in Sekunden.
- `window.filmEvents()` liefert die Tonmarken des ganzen Films aus einem Trockenlauf ohne Zeichnen: Kamerafahrten (`move` mit Dauer und Tempo), neue Panelzeilen (`pop`, mit orangem Ergebnis `result`), geänderte Werte in einer Panelzeile (`tick`), Flüge (`swish`, `land`), Kapitelwechsel (`chapter`), Titel und die `sfx` der Einstellungen. Schilder im Modell klingen nicht von selbst: Die meisten sind klein, das Auge ist woanders. `sound.py` im video-builder legt Musik und Effekte darauf.

## Asset (parts.js)

`asset:{ hide:['case', ...], map:{ Blenderobjekt:'gruppe' | ['gruppe','klickteil'] } }`. Beim Laden blendet das Kit die einfachen Meshes der `hide`-Gruppen aus, hängt die GLB-Objekte in die Gruppen und tauscht die Materialien gegen die Kit-Rollen (Name `rolle__Objekt`), die AO-Textur bleibt. `?asset=0` zeigt den Zustand ohne GLB. `window.ASSET_READY` wird `true`, wenn fertig.

## Formeln (core.js)

`K.tex(quelle, display)` setzt eine Formel mit KaTeX und gibt HTML zurück, z. B. für `panel(t, shot)` oder ein Schild (`K.tag`). Sobald die Modelldatei `K.tex(` enthält, lädt `build.mjs` KaTeX vom CDN (auch mit `--offline`), und das Kit lädt die Schriften beim Start vor, damit `capture.py` auf sie wartet. Quelle am besten als `String.raw` schreiben; Dezimalkomma als `0{,}54`, Orange über `\textcolor{#ff6a00}{…}`. `K.slot(id, quelle)` markiert eine Zahl in der Formel als Ziel eines Flugs (`shot.fly`). Im Panel: `<span class="tex">…</span>` je Zeile, `tex dim` für Erledigtes. Muster: Backpropagation-Film (Kettenregel mit eingesetzten Zahlen).

## Helfer (core.js)

`K.rad, K.clamp, K.smooth(a,b,x), K.ease(u), K.easeIn(u,k), K.easeOut(u,k), K.lerp, K.lv(a,b,u)` (Arrays), `K.win(u,a,b)` (Teilfenster), `K.wrap(a,p)`. Im CALC-Block eigene Helfer definieren, weil er ohne Kit laufen muss.
