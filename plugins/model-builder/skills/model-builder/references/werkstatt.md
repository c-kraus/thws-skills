# Blender-Werkstatt

Blender baut nur die **statischen Gehäuseteile** (Kurbelgehäuse, Zylinder, Kopf, Kanäle, Pumpengehäuse, Getriebekasten) als echte Schnitte und backt die Ambient Occlusion. Alles, was sich bewegt, bleibt in three.js, weil es aus der Modellzeit berechnet wird.

## Ablauf

1. `werkstatt.py` neben `model.js` anlegen, Muster `assets/examples/viertakter/werkstatt.py`. Maße aus dem CALC-Block übernehmen (Kommentar, welche Konstante woher kommt).
2. Headless laufen lassen:
   ```bash
   /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python werkstatt.py -- --out werkstatt/
   ```
   Erster Lauf 3 bis 4 Minuten (Shader-Kompilierung), danach gut 20 Sekunden.
3. Bauen mit `--glb werkstatt/<name>.glb`; in `MODEL.asset` die Gruppen nennen, deren einfache Meshes ersetzt werden (`hide`), und die Blender-Objekte den Gruppen zuordnen (`map`).
4. Mit `?asset=0` und ohne Parameter vergleichen (`shoot.py` mit zwei Varianten).

Die Ausgabe (`.glb`, `.blend`, `ao_*.png`) bleibt im Arbeitsordner, nie im Skill-Repo.

## Bausteine (`scripts/blender_kit.py`)

Alle Koordinaten in three.js-Konvention (y oben, Schnittebene z = 0, hintere Hälfte z < 0); `T(x, y, z)` rechnet nach Blender um.

| Funktion | Zweck |
|---|---|
| `args()` | `--out` nach `--` lesen |
| `setup(ao_distance)` | leere Szene, Cycles auf Metal-GPU; `ao_distance` = Reichweite der AO in Modelleinheiten |
| `box(name, mitte, größe)`, `cyl(name, mitte, r, tiefe, axis)`, `cone(...)` | Grundkörper |
| `tube(name, punkte, r)` | Rohr entlang Kurve, auch als Werkzeug für Kanäle |
| `hollow_tube(name, punkte, r_außen, r_innen)` | Rohr mit offener Bohrung |
| `lathe_half(name, profil)` | Drehteil nur als hintere Hälfte, also fertiger Schnitt |
| `cut(ziel, werkzeug, op)` | Boolesche Operation (EXACT), angewendet, Werkzeug gelöscht |
| `section(obj)` | volles Teil an z = 0 halbieren |
| `join(ziel, andere)` | zusammenfügen |
| `finish(obj, bevel)` | Fase an harten Kanten, triangulieren, glätten nach Winkel, UV-Abwicklung |
| `bake_and_export(parts, out, name)` | Materialien `rolle__Objekt` und `cut__Objekt` (Flächen in der Schnittebene automatisch), AO backen, GLB (JPEG 88) und `.blend` schreiben |

Rollen sind die Schlüssel von `K.M` im Kit: `body`, `heat`, `steel`, `dark`, … Die Farben und Glanzwerte kommen aus dem Kit, nicht aus Blender; aus Blender kommt nur Geometrie und AO.

## Stolpersteine (aus dem Motor)

- `transform_apply(scale=True)` wendet ohne `location=False` auch die Position an; Teile landen sonst im Ursprung. Im Kit schon richtig.
- **Kein „Harden Normals“ in der Fase** und vor dem Backen triangulieren: Lange N-Gon-Fächer aus Booleschen Schnitten geben sonst Streifen in der AO.
- AO-Reichweite passend zur Modellgröße wählen (Motor: 0,35 bei 1,7 Einheiten Gehäusebreite). Zu groß wird alles grau, zu klein sieht man nichts.
- Texturgröße 2048 für große Teile, 512 für Rohre. JPEG statt PNG im GLB: 9 MB → 3,7 MB.
- Booleans scheitern still, wenn das Werkzeug die Fläche nur berührt: Werkzeuge immer etwas über die Fläche hinausragen lassen.
- Das GLB enthält nur die Gehäuse. Beschriftungen, Klickziele und Explosionsversatz kommen weiter aus `model.js` (die GLB-Objekte erben die Gruppe).
