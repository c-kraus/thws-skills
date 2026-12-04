---
name: arcade-games
description: "Builds small arcade-style knowledge-check games (Space-Invaders shooter, three-lane kart race, jump'n'run, falling-cards sorter, Frogger river crossing, Pac-Man maze, Breakout, timing meter) as standalone single-file bilingual (German/English) HTML for e-learning gimmicks. Engine v3 renders them in real 3D with three.js (inlined, works offline): lit low-poly objects, bloom, shadows, particles, shattering cards, camera shake, two looks (Neon arcade, THWS Studio). Content comes from verified course material (chapters, slides, Moodle question banks); every item carries a short explanation. Output goes into a `Spiele/` folder of the course repo, NOT embedded in the chapters. Use when the user asks for 'Spiele', 'Arcade', 'Wissenskontrollspiel', 'Quiz-Spiel', 'Gamification', 'Gimmick fürs eLearning', 'ein Spiel zu Kapitel X', or wants existing games to look better / in 3D."
---

# Arcade Games for Knowledge Checks (engine v3, 3D, bilingual)

Mini-games that test a chapter's key ideas. One game = one self-contained `.html` file (no server, no CDN, no tracking) that runs offline, from disk or as a Moodle file upload. German and English in the same file with a language button (default: browser language, remembered in `localStorage`; `?lang=de|en` forces one).

## Conventions (decided with the user)

- **Where:** subfolder `Spiele/` in the course repo, one file per game, named `NN_<topic>_<type>.html` (e.g. `Spiele/04_deontologie_invaders.html`). Sources (data files) in `Spiele/_src/NN_<topic>.data.js`. **Do not embed games into chapters or slides** and do not add them to a book project. They are optional extras ("Gimmick") that the user packs into the e-learning course by hand.
- The first three BUA1 games (chapters 1–3, English only, engine v1) sit in `BUA1/Widgets/kapitel-0N/` and are embedded; leave them as they are.
- **Content:** only from verified course material (chapter text, deck, Moodle questions, teaching notes). Each item has a one-sentence explanation in both languages. No invented facts; facts that are only partly verified do not go into a game. German and English items must correspond one-to-one (same order and structure); write each language naturally.
- **Quality:** no time pressure beyond slow, readable movement; slow mode and pause; keyboard plus on-screen buttons; sound off by default; high score only in `localStorage` (wrapped in try/catch); `prefers-reduced-motion` turns off shake and flash and thins out particles.
- **Look:** two looks in every file, switchable by the player (🎨 button, remembered) or `?look=neon|studio`. `--look` sets the default. Neon = dark arcade stage with bloom, for self-study; Studio = light THWS look (white, greys, one orange), for projection in class and print-like screenshots.
- **Size:** about 780 KB per game (three.js is inlined). Fine for Moodle and Git; say so if the user asks about size.

## Engines

| Engine | Folder | Types | When |
|---|---|---|---|
| **v3 (3D, default)** | `engine3/` | invaders, kart, jump, hopper | every new game whose type is ported |
| v2 (2D canvas, retro) | `engine/` | drop, maze, breakout, meter (and the old invaders, hopper) | types not yet ported to v3; rebuilding old games unchanged |

The data file contract is identical in v2 and v3, so an existing `_src/*.data.js` builds with either engine. When a v2 type gets ported, rebuild that course's games of that type with v3 after asking the user.

### Build (v3)

```bash
node ~/.claude/skills/arcade-games/engine3/build.mjs --type invaders --data Spiele/_src/04_deontologie.data.js --out Spiele/04_deontologie_invaders.html [--look neon|studio]
```

The first build fetches three.js 0.170 (minified) and six addons once into `~/.cache/arcade-games/`; after that it builds without network. v2: `python3 engine/build.py --type <type> --data … --out …`.

## Data file contract

```js
const GAME_KEY = 'werte-ch04-invaders';          // high-score key, unique per game
const DATA = { en: { title, subtitle, keys, ...content }, de: { title, subtitle, keys, ...content } };
```
`keys` is the short control hint shown under the board. Content by type:

| type | `DATA[lang]` content |
|---|---|
| invaders | `statements: [[text, isTrue, why], ...]` (>= 9 true and >= 9 false; text <= ~110 characters) |
| drop | `levels: [{ name, lanes: ['A','B',...] (2–5), items: [[card, laneIndex, why], ...] (>= 8) }]` (1–3 levels) |
| hopper | `rounds: [{ name, rows: [{ prompt, options: [{label, ok, why}, ...] (>= 3, exactly one ok) }] (6–8 rows) }]` |
| maze | `rounds: [{ target, items: [{label, ok, why}, ...] (4–5 ok + 4–6 wrong, <= 12, labels <= 22 characters) }]` (3 rounds) |
| meter | `axis: ['TOO LITTLE','TOO MUCH']`, `rounds: [{ situation, mean: 0-4, options: [{label, why} x5] }]` (>= 8 rounds, `mean` varied) |
| breakout | `prompts: [{ prompt, options: [{label, ok, why}, ...] (>= 4, exactly one ok) }]` (>= 8) |
| kart (v3 only) | same `prompts` as breakout (>= 10 for a full race, >= 3 options, labels <= ~24 characters, prompt <= ~110); per question the right option and two random wrong ones go onto the three lanes |
| jump (v3 only) | same `rounds` as hopper (rows keep their order, so a round can be a sequence of steps; every finished round gives a life back) or `prompts` as breakout; labels <= ~24 characters. One station per row, so 18 to 20 rows are a long game (3 to 4 minutes) |

**Two games from one data file:** `DATA[lang].as = { kart: { title, keys } }` overrides title, subtitle and keys when the file is built as another type (e.g. a breakout file as a kart race). The high-score key then gets the type as suffix automatically.

## Choosing the mechanic

| Content type | Game |
|---|---|
| Statements to judge true/false, misconceptions | invaders |
| Items to classify into categories | drop |
| Steps in order, or situation → category | **jump** (first choice), hopper |
| Collect everything that fits a category, avoid the rest | maze |
| Match a question or definition to the right answer (multiple choice) | **kart** (first choice), breakout |
| Find the appropriate degree between too little and too much | meter |
| End of course | invaders with statements from all chapters ("Boss Level") |

## How v3 looks good (rules for building and porting)

These come from the model-builder kit and from what went wrong in the first v3 builds.

1. **Board logic stays 2D.** Games compute in a 640 × 480 board exactly as in v2 (`update(dt)` changes plain objects). `draw(dt)` only syncs 3D objects to that state; `S.at(x, y, h)` maps a board point onto the floor (x → X, y → Z). This keeps the rules testable and makes porting a matter of replacing `draw`.
2. **Material roles, never colours.** Use `S.mat('hull'|'card'|'dark'|'paint')` and `S.glow('accent'|'good'|'bad'|'info'|'bullet')`. Each role has a value per look in `S.C`, so both looks work without touching the game.
3. **Only HDR colours glow.** Bloom threshold is 1.0 (neon) and 3.5 (studio). Glow roles carry values above 1; lit surfaces and text stay below. In the studio look lit white cards reach about 2 in linear light: a lower threshold washes them out (first build: text unreadable). Neon rims and lines at most ~2, otherwise the halo covers the text.
4. **Text is a texture on a billboarded card** (`S.card(lines, w, h)`): rounded slab, glowing rim, canvas text at 3 px per board unit, oriented to the camera, so it is never distorted. Wrap with `S.wrap` (measures in the real font). Low clearcoat in neon, or the rim lights put a white hotspot on the text.
5. **Keep the HUD free.** The top 50 board units sit under the HUD chips; spawn below (`TOP_Y`), let cards pop in by scale, not by flying in from above.
6. **Game feel for every outcome.** Right: burst + ring + `+points` popup + sound. Wrong: red tint, shake (`S.shake`), red edge flash (`S.flash('bad')`), `−1 ♥` popup. Removal: `S.shatter` (tiles that bounce on the floor) or a tween into the target. Something always moves (grid drift, engine trail, bobbing), but slowly.
7. **Feedback text stays the teaching part.** The explanation goes into `#msg` under the stage after every move and into the review list at the end. Effects never replace it.

## Workflow

1. Read the chapter, the deck, the Moodle questions and the teaching note (verified facts); pick unambiguous items. Every item gets an explanation that teaches.
2. Write the data file with both languages, build into `Spiele/` (v3 if the type is ported, else v2).
3. Test (v3):
   ```bash
   python3 -I ~/.claude/skills/arcade-games/engine3/check.py Spiele/NN_x_invaders.html /tmp/check --look neon
   python3 -I ~/.claude/skills/arcade-games/engine3/check.py Spiele/NN_x_invaders.html /tmp/check --look studio --lang en
   ```
   It drives the game through `window.ARCADE.step(dt)` (works in hidden tabs), runs a scripted perfect player (must win with 3 lives) and a bad player (must lose), reports JS errors and saves screenshots of title, mid-game and end screens. **Look at the mid-game screenshots of both looks**: text readable, nothing under the HUD, no blown-out highlights. Real-time feel and touch need a manual try-out by the user: say so.
   v2 types: drive `update(dt)`/`draw()` by hand with the per-type hints in `engine/games/<type>.js` (perfect player and bad player must reach the end screen).
4. Commit in the course repo (only `Spiele/`); do not touch chapters. Report the items for proofreading.

## Kart race (notes)

- Own game in the genre: own kart, driver and track in the THWS look. No characters, names, tracks or look of existing racing games.
- The player only changes lanes (← →); the kart drives by itself. The question stands in an HTML panel at the top with the three answers in lane order, the chip of the current lane is marked. The gate cards repeat the answers in 3D. Reading never depends on the 3D text.
- Reading time decides the distance to the next gate (4.5 s + 0.28 s per word, 6.5 to 11 s at normal speed; slow mode stretches it by 1/0.6). No clock, no opponents.
- Right lane: boost (speed, wider camera angle, exhaust flames). Wrong lane: spin-out, minus one life, the right card turns green and the feedback names the right answer.
- Moving worlds use `const STAGE = { floor, fog, fov, far, shadow }` in the game file, set `S.camHome` / `S.camLook` in `draw()` and call `S.follow(point)` so floor, grid, shadow light and stars travel along. Sky colour = fog colour (`S.C.bg0`), otherwise a seam shows at the horizon.

## Jump'n'run (notes)

- Own game in the genre: own robot and world. No characters, blocks or look of existing platformers.
- At every station the question stands in the HTML panel; three answer boxes hang over the path. Bumping the right one from below opens the barrier; a wrong one costs a life and drops away, the others stay.
- Platforming is for fun, not for punishment: falling into a gap costs nothing and puts the robot back on the station floor in front of the last opened barrier (never behind it: the gap may start right there; `check.py` has a fall test for this). Jump buffer and coyote time make jumps forgiving; slow mode slows the whole physics.
- Physics runs in 1/120 s substeps on plain boxes `{x0, x1, top, bot, kind}`; gaps at most 3 m, steps 1 m (jump: 4.8 m far, 2.4 m high).
- The floor plane lies 9 m below the path as the bottom of the gaps; in the studio look it is darker than the path, otherwise a gap does not read as depth.

## Hopper / river crossing (notes)

- Same data and rules as v2. The answers stand on billboarded signs on the logs; the question in the HTML panel. Rounds with more than 4 rows are split into two crossings so the rows have air between them.
- The three logs of a row sway as a group inside the board (sine, 6 to 9 s per cycle), so all three answers are fully readable at any time. Do not let logs run through and wrap around: an answer that is off the board cannot be read, and logs popping in at the edge looked bad (user feedback on the first build).
- A hop into a gap costs only time, never a life: the game tests the answer, not the timing.
- A solved row becomes a green bridge the robot walks on; the wrong logs sink. The bridge colour is NOT HDR: a glowing plane across the whole board washes out every sign (first build).
- The robot is the shared figure `S.makeBot()` (also used by jump).

## Porting a v2 type to v3

Copy `engine/games/<type>.js` to `engine3/games/`, keep `GT`, the data contract and `update` (swap `run`-feedback calls for `const pts = award(..)` and set an `fx` on the object, as in `invaders.js`). Add `setupScene()` (static 3D set), `legend()`, `resetBoard()`, `testState()` and a `draw(dt)` that creates/syncs meshes. Add the type to `TYPES` in `build.mjs` and a perfect/bad player to `PLAYERS` in `check.py`. Then build a real course game with it and check both looks.
