# Animations-Engine (`assets/anim/engine.js`)

Jedes Bild ist eine reine Funktion von (Szene, Zeit). `render(s, t)` setzt die Bühne zurück, spielt alle Tweens früherer Szenen auf ihren Endzustand und die der aktuellen Szene bis `t`. Darum kann `capture.py` Frame für Frame exakt aufnehmen, und im Browser springt man mit `datei.html?s=3&t=4.5` an jede Stelle.

## Gerüst einer Animationsdatei

```html
<!doctype html><html lang="en-GB"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="engine.css">
<style>/* eigenes Layout */</style></head><body>
<div id="stage"></div>
<script src="engine.js"></script>
<script>
const { el, T, fade, slideIn, count } = E;
const title = el(null, 'h1', 'Title');
E.scene('s01_intro', 4, [T(.3, .8, fade(title))]);
E.start();
</script></body></html>
```

`lang` steuert das Zahlenformat von `E.fmt` (en-GB: `30,400`; de-DE: `30.400`).

## Elemente

| Funktion | Zweck |
|---|---|
| `el(parent, cls, html, css, opt)` | Element anlegen; `parent` null = Bühne. Standard: absolut positioniert, unsichtbar bis zum ersten Tween. `opt.visible` = von Anfang an sichtbar, `opt.flow` = im Fluss des Elternelements (für Zeilen in Karten), `opt.tag` |
| `line(x1, y1, x2, y2, {stroke, width})` | SVG-Linie, wird mit `draw()` gezeichnet |
| `centre(e)` | gemessene Lage `{x, y, w, h, l, t, r, b}` in Bühnenkoordinaten, auch solange unsichtbar |
| `centreAt(e, x, y)` | Element mittig auf einen Punkt setzen |
| `fmt(n, dec)` | Zahl mit Tausendertrennung und typografischem Minus |
| `tex(parent, cls, src, css)` | Element mit KaTeX-Formel (`src` in LaTeX, Backslashes in JS doppelt); KaTeX-CSS und -JS im Kopf der Seite einbinden |

## Tweens: `T(start, dauer, fn)`

| Tween | Wirkung |
|---|---|
| `fade(e, a, b)`, `fadeOut(e)`, `dim(e, bis)` | Deckkraft |
| `slideIn(e, dx, dy)` | einblenden und aus Versatz hineingleiten |
| `growX(e)`, `growY(e)` | Linie oder Balken wächst |
| `count(e, von, bis, {dec, step, sel})` | Zahl zählt hoch; `sel` = Unterelement mit der Zahl |
| `type(e)` | Schreibmaschine für reinen Text |
| `setHTML(e, html)` | Inhalt ab Tween-Start ersetzen |
| `flash(e)`, `mark(e)` | kurzes Aufleuchten bzw. bleibende Hinterlegung in Orange |
| `move(e, {x,y}, {x,y})` | „fliegende“ Zahl von A nach B (nur während der Bewegung sichtbar) |
| `place(e, [x,y,s], [x,y,s])` | ganze Gruppe verschieben und skalieren |
| `pulse(e)`, `pop(e)`, `flip(e)` | Betonung, Erscheinen mit Federn, Umdrehen |
| `rotate(e, a, b)` | Drehung in Grad |
| `draw(line)` | SVG-Linie zeichnen |
| `addClass(e, c)` | Klasse ab Tween-Start setzen (z. B. `strike`, `on`) |
| `call(p => …)` | eigener Tween; muss für jedes `p` in [0, 1] denselben Zustand erzeugen |

Diagramme aus Zustand: ein Objekt `S` halten, mit `E.onReset` auf den Anfangswert setzen, in Tweens nur `S` ändern (`call(p => { S.rho = lerp(1, -1, p); })`) und eine Zeichenfunktion mit `E.afterRender(draw)` anmelden, die nach jedem Frame das SVG aus `S` neu schreibt. So bleiben auch Kurvenscharen, Regler und Zoom deterministisch. `SCENES[i].last` ist das Ende der letzten Bewegung einer Szene; `capture.py clips` schreibt es nach `scenes.json`.

Eigene Zustände, die `reset()` nicht kennt (z. B. `maxHeight`, Drehwinkel), mit `E.onReset(fn)` zurücksetzen.

## Zeiten aus dem gesprochenen Ton: `E.say(name)` (lokaler Weg)

Im lokalen Weg schreibt `tts.py` die gemessenen Wortzeiten nach `anim/timing.js`. Die Seite lädt die Datei vor `engine.js`; `E.say('<szene>')` liefert dann `dur` (Ton plus Pause, die Länge der Szene), `audio` (Ton allein), `at('wort')` (Sekunde, in der die Stimme das Wort beginnt; `'wort#2'` = zweites Vorkommen, auch Wortfolgen) und `tw('wort', dauer, tween, versatz)` (Tween, der an diesem Wort startet). Gerüst in `assets/anim/lokal.html`, Ablauf in [lokal.md](lokal.md). Das Muster `sc()`/`tw()` weiter unten schätzt dieselben Zeiten für den Avatar-Weg.

## Regeln aus der Praxis

- **Messen statt schätzen.** Ziele von Bewegungen mit `centre()` bestimmen, nachdem das Layout steht. Geschätzte Koordinaten waren die häufigste Fehlerquelle.
- **Kein Zustand außerhalb von `render`.** Kein `setTimeout`, keine CSS-Transitions, kein `Date.now()`; sonst stimmen die Frames nicht.
- **Szenen unabhängig halten.** Was eine Szene verändert, muss beim Endzustand (`fn(1)`) stabil sein, weil spätere Szenen darauf aufbauen.
- **Bewegungen erst ab 0,2–0,4 s.** Die Clips stehen ohne Übergang hintereinander; ein Clip, der mit Bewegung beginnt, wirkt abgehackt.
- **`.one` für Einzeiler** (Badges, Hinweise): `check` meldet, wenn der Text nicht in seine Box passt.
- **Tabellenziffern nur für Zahlen.** Inter verbreitert sonst Bindestriche in Überschriften; `engine.css` schaltet sie für Titel und Labels ab.
- **Gruppen skalieren statt neu setzen.** Für „Konto A rückt zur Seite, Konto B kommt“ beide Konten in eigene Container und mit `place()` bewegen.

## Bausteine für das Format Essay (`essay.js`, `essay.css`)

`essay.js` nach `engine.js` laden, `essay.css` nach `engine.css`. Es stellt `P` bereit:

| Funktion | Zweck |
|---|---|
| `person(parent, {x, y, h, fill, acc, label, rot})` | Piktogramm-Figur als Papierschnitt; `y` = Füße, `h` = Höhe; `fill`: `ink`, `stone`, `orange`, `cream`; `acc`: `halo`, `horns`, `hat`, `cap`; liefert `.head` und `.body` für Puppenbewegungen |
| `tag(parent, html, {x, y, cls, rot})` | Papierzettel mit Wort; `cls` `o` (orange) oder `k` (dunkel) |
| `cutout(parent, html, {x, y, rot})` | beliebiges SVG oder Bild mit Schnittschatten |
| `drop(e, dy, r)` | fällt herein, federt nach, Drehung legt sich |
| `swing(e, dx, r)` | wird seitlich hereingeschoben |
| `away(e, dx, dy)` | wird aus dem Bild geschoben |
| `tilt(part, a, b)`, `nod(part, amp, n)` | Kopf neigen bzw. nicken/schütteln (Teil wird jedes Frame zurückgesetzt) |
| `wobble(e, amp)` | kurzes Wackeln statt Hervorhebungsrahmen |
| `rise(e)` | Balken wächst von unten |
| `zoom(e, [x,y,s], [x,y,s])` | ganze Szene verschieben und skalieren (wie `place`) |

CSS-Klassen: `.eh` (Titel in Versalien), `.rule` (oranger Strich), `.esub`, `.def` (Definition/Zitat kursiv), `.qmark`, `.src`, `.word`, `.small`, `.veil` (Schleier, mit `E.growY` herablassen), `.bubble` (Denkblase), `.parrow` (Papierpfeil, mit `E.growX`; Richtung über `style.rotate`).

Feste Schräglage immer über die CSS-Eigenschaft `rotate` (`o.rot`), nicht über `transform`: Tweens überschreiben `transform`, `rotate` bleibt stehen. Große Gruppen für `zoom` als `el(null, 'grp', '', null, {visible: true})` anlegen und mit `[0, y, s]` statt negativem x verschieben, sonst meldet `check` den Rahmen der Gruppe als außerhalb des Bildes.

### Zwei Sprachen, Zeiten aus dem Sprechtext (Muster aus dem Non-Identity-Video)

Für EN und DE die Tableaus in eine gemeinsame Datei (z. B. `nonid.js`) legen; jede Sprachfassung ist eine kleine HTML-Datei mit `lang`, Bildtexten (`TXT.img`), dem Sprechtext je Clip (`TXT.say`, aus dem Storyboard erzeugt, damit Plan und Animation denselben Text haben) und Stichwörtern (`TXT.cue`: Schlüssel → Wortanfang im Sprechtext, `"ask#2"` = zweites Vorkommen). Eine Hilfsfunktion rechnet daraus Zeiten:

```js
function sc(name) {                       // per clip: duration and cue times from the narration
  const words = TXT.say[name].split(/\s+/).map(norm);
  const narr = words.length / WPS, limit = narr / 1.08 - 1.2;      // last motion ends 1.2 s before a fast voice
  const at = (key, d) => clamp(indexOf(words, TXT.cue[name][key]) / WPS / 1.04, .3, limit - d);
  return { dur: narr - .6, tw: (key, d, fn, off = 0) => T(at(key, d) + off, d, fn) };
}
// s.tw('dent', .6, pop(dent))  -> the star pops when the voice says "dent" / "verbeulen"
```

So passen sich Cliplängen und Bewegungen beider Sprachen von selbst an; `WPS` je Sprache setzen (EN 2,8, DE 2,3). Elemente mit langer Übersetzung (Zitat) an einer Kante verankern (`bottom`), nicht beim Aufbau messen: Beim Aufbau ist die Webschrift oft noch nicht geladen. Farben für `.bar` u. ä. über CSS-Klassen setzen; `background: var(--…)` im Inline-Style von `el()` ging verloren.
