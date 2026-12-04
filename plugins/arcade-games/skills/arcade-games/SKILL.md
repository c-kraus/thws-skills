---
name: arcade-games
description: "Builds small arcade-style knowledge-check games (Space-Invaders shooter, three-lane kart race, jump'n'run, debate duel, point-and-click adventure, falling-cards sorter, Frogger river crossing, Pac-Man maze) as standalone single-file bilingual (German/English) HTML for e-learning gimmicks. Engine v3 renders them in real 3D with three.js (inlined, works offline): lit low-poly objects, bloom, shadows, particles, shattering cards, camera shake, two looks (Neon arcade, THWS Studio). Content comes from verified course material (chapters, slides, Moodle question banks); every item carries a short explanation. Output goes into a `Spiele/` folder of the course repo, NOT embedded in the chapters. Use when the user asks for 'Spiele', 'Arcade', 'Wissenskontrollspiel', 'Quiz-Spiel', 'Gamification', 'Gimmick fürs eLearning', 'ein Spiel zu Kapitel X', or wants existing games to look better / in 3D."
---

# Arcade Games for Knowledge Checks (engine v3, 3D, bilingual)

Mini-games that test a chapter's key ideas. One game = one self-contained `.html` file (no server, no CDN, no tracking) that runs offline, from disk or as a Moodle file upload. German and English in the same file with a language button (default: browser language, remembered in `localStorage`; `?lang=de|en` forces one).

## Conventions (decided with the user)

- **Where:** subfolder `Spiele/` in the course repo, one file per game, named `NN_<topic>_<type>.html` (e.g. `Spiele/04_deontologie_invaders.html`). Sources (data files) in `Spiele/_src/NN_<topic>.data.js`. **Do not embed games into chapters or slides** and do not add them to a book project. They are optional extras ("Gimmick") that the user packs into the e-learning course by hand.
- The first three BUA1 games (chapters 1–3, English only, engine v1) sit in `BUA1/Widgets/kapitel-0N/` and are embedded; leave them as they are.
- **Wording (German):** „Unternehmen“, not „Firma“, for the organisation: in business law the Firma is only the name under which a merchant trades (author's correction).
- **Content:** only from verified course material (chapter text, deck, Moodle questions, teaching notes), chosen from the learning objectives and approved by the author as a list before anything is built (see "Choosing the questions"). Each item has a one-sentence explanation in both languages. No invented facts; facts that are only partly verified do not go into a game. German and English items must correspond one-to-one (same order and structure); write each language naturally.
- **Quality:** no time pressure beyond slow, readable movement; slow mode and pause; keyboard plus on-screen buttons; sound off by default; high score only in `localStorage` (wrapped in try/catch); `prefers-reduced-motion` turns off shake and flash and thins out particles.
- **Look:** two looks in every file, switchable by the player (🎨 button, remembered) or `?look=neon|studio`. `--look` sets the default. Neon = dark arcade stage with bloom, for self-study; Studio = light THWS look (white, greys, one orange), for projection in class and print-like screenshots.
- **Size:** about 780 KB per game (three.js is inlined). Fine for Moodle and Git; say so if the user asks about size.

## Engines

| Engine | Folder | Types | When |
|---|---|---|---|
| **v3 (3D, default)** | `engine3/` | invaders, kart, jump, hopper, duel, adventure | every new game whose type is ported |
| v2 (2D canvas, retro) | `engine/` | drop, maze (and the old invaders, hopper) | types not yet ported to v3; rebuilding old games unchanged |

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
| kart (v3 only) | `prompts: [{ prompt, options: [{label, ok, why}, ...] (>= 4, exactly one ok) }]` (>= 10 for a full race, >= 3 options, labels <= ~24 characters, prompt <= ~110); per question the right option and two random wrong ones go onto the three lanes |
| jump (v3 only) | same `rounds` as hopper (rows keep their order, so a round can be a sequence of steps; every finished round gives a life back) or `prompts` as kart; labels <= ~24 characters. One station per row, so 18 to 20 rows are a long game (3 to 4 minutes) |
| duel (v3 only) | same `rounds` as hopper. `name` is the opponent (<= 18 characters, e.g. "Der Zyniker"), every `prompt` is a claim the opponent throws (<= ~130 characters), the options are replies (labels <= ~40). Per claim the right reply and two random wrong ones are shown. 3 to 4 opponents with 3 to 5 claims each |
| adventure (v3 only) | `story: { intro, outro, start, goals, items, rooms: [{ id, name, tint, props, people }] }`; the full contract stands at the top of `engine3/games/adventure.js`, a complete bilingual story in `examples/sample_adventure.js` (copy it and rewrite) |

**Two games from one data file:** `DATA[lang].as = { kart: { title, keys } }` overrides title, subtitle and keys when the file is built as another type (e.g. a hopper file as a duel). The high-score key then gets the type as suffix automatically.

## Choosing the mechanic

| Content type | Game |
|---|---|
| Statements to judge true/false, misconceptions | invaders |
| Items to classify into categories | drop |
| Steps in order, or situation → category | **jump** (first choice), hopper |
| Collect everything that fits a category, avoid the rest | maze |
| Match a question or definition to the right answer (multiple choice) | **kart** |
| Contradict a claim, spot the flaw in an argument, answer an objection | **duel** |
| Work through a case: who knows what, who is responsible, what to do, in which order | **adventure** (one per course or block, not per chapter: it needs a story) |
| End of course | invaders with statements from all chapters ("Boss Level") |

## Choosing the questions (before any data file is written)

The first games asked for too much detail knowledge and for names ("Who wrote …?"). The author's rule since 12/2026: questions come from the learning objectives, mix difficulty levels, and are proposed as a list before the game is built.

1. **Start from the learning objectives.** Read the chapter's objectives: the `Lernziele` callout at the top of the chapter and the numbered course-wide objectives in `_curriculum.md` that belong to it. If there are none, write down two to four objectives you read out of the chapter and have the author confirm them first.
2. **Every item serves one objective, but no quota.** Note the objective per item. An item that fits none is dropped, however nice the fact. An objective gets as many items as it carries: a small thought gets one, an objective that cannot be played (calculating, comparing a table, writing) gets none, and you say so in the proposal. Do not fill up objectives to a fixed number or to fixed level shares; the first Rawls proposal did that and produced constructed nonsense (author: "das ist doch Quatsch").
3. **No detail knowledge, no name-dropping.** Not allowed unless an objective asks for exactly that: who said or wrote something, years, book titles, counts ("how many principles …"), wording of a definition, examples that only appear in a side remark. Test: can the item be answered by remembering a name or a keyword, without having understood the idea? Then turn it into a small case ("A company does X. Which principle is violated?") or drop it.
4. **Every item stands on its own and fits the game.**
   - Understandable without the chapter open: no reference to "the table", "order A", an exercise or an earlier question. Numbers only when the item needs nothing but a comparison (80 against 70).
   - No arithmetic. Calculation belongs in the tutorial, not in front of moving objects.
   - The right answer is a sentence a student would say. A half sentence lifted from the chapter ("Fair rules follow from the situation") is detail knowledge in disguise. Test: read the right answer aloud without the question; if it sounds cryptic, rewrite the item.
   - Read the finished item as a student in ten seconds: is exactly one answer right, and for a reason you could name?
5. **Mix difficulty, not taxonomy.** Mark each item leicht / mittel / schwer: leicht = tell a concept from its neighbour; mittel = a short situation from engineering or business practice; schwer = a situation in which a wrong reason is tempting (right verdict with the wrong reason as a distractor, or a popular misreading of the theory). Mostly mittel, a few of the others. Real analysis does not fit into an answer of 40 characters; do not fake it.
6. **Distractors are typical mistakes.** Each wrong option is a misconception students really hold or a neighbouring concept from the same chapter, in the same form and about the same length as the right answer. No joke options, no option that is wrong for a formal reason, no "all of the above". The `why` of a distractor says what is wrong with it.
7. **Propose the list to the author and wait.** In German, as a table in the chat (as a Markdown file next to the data file only if the author asks): number, difficulty, question, right answer, distractors; sorted by objective. Under it what is left out and why, and the items you are unsure about yourself. The explanations (`why`) are written after the approval. Build the data file and the game only after the author has approved or corrected the list; translate into English after the approval.

This also applies when an existing game is rebuilt with a new engine and the author has asked for better questions: go through the old items with rules 2 to 4 first and say which ones fall out.

## How v3 looks good (rules for building and porting)

These come from the model-builder kit and from what went wrong in the first v3 builds.

1. **Board logic stays 2D.** Games compute in a 640 × 480 board exactly as in v2 (`update(dt)` changes plain objects). `draw(dt)` only syncs 3D objects to that state; `S.at(x, y, h)` maps a board point onto the floor (x → X, y → Z). This keeps the rules testable and makes porting a matter of replacing `draw`.
2. **Material roles, never colours.** Use `S.mat('hull'|'card'|'dark'|'paint')` and `S.glow('accent'|'good'|'bad'|'info'|'bullet')`. Each role has a value per look in `S.C`, so both looks work without touching the game.
3. **Only HDR colours glow.** Bloom threshold is 1.0 (neon) and 3.5 (studio). Glow roles carry values above 1; lit surfaces and text stay below. In the studio look lit white cards reach about 2 in linear light: a lower threshold washes them out (first build: text unreadable). Neon rims and lines at most ~2, otherwise the halo covers the text.
4. **Text is a texture on a billboarded card** (`S.card(lines, w, h)`): rounded slab, glowing rim, canvas text at 3 px per board unit, oriented to the camera, so it is never distorted. Wrap with `S.wrap` (measures in the real font). Low clearcoat in neon, or the rim lights put a white hotspot on the text.
5. **Keep the HUD free.** The top 50 board units sit under the HUD chips; spawn below (`TOP_Y`), let cards pop in by scale, not by flying in from above.
6. **Game feel for every outcome.** Right: burst + ring + `+points` popup + sound. Wrong: red tint, shake (`S.shake`), red edge flash (`S.flash('bad')`), `−1 ♥` popup. Removal: `S.shatter` (tiles that bounce on the floor) or a tween into the target. Something always moves (grid drift, engine trail, bobbing), but slowly.
7. **Feedback text stays the teaching part.** The explanation goes into `#msg` under the stage after every move and into the review list at the end. Effects never replace it.

## Phones (checked 12/2026 in an emulated iPhone, portrait 390 px)

- The stage is only about 370 x 280 px there. Whatever must be read does not stand on the stage: `dockPanel()` in `core.js` moves every question panel under the stage below 560 px (`qPanel()` does it by itself, `qPanel(true)` keeps it there on every screen), the legend is hidden, hopper repeats the three answers under the question, invaders repeats the statement in front of the ship. A new type follows the same rule: 3D text on cards or signs is decoration on a phone, the readable copy stands in a panel.
- Landscape on a phone is too low for stage and controls; the page shows a hint to hold the phone upright instead of a broken layout.
- Touch: pad buttons, answer chips and adventure labels work with taps. Check a new or changed type in a narrow touch context as well (Playwright `devices['iPhone 13']`, viewport 390 x 664), not only at 820 px.
- Not covered by the emulation: real Safari, frame rate on weak phones.

## Workflow

1. Read the chapter, the deck, the Moodle questions and the teaching note (verified facts). Follow "Choosing the questions": objectives, items per objective in three levels, proposal list with answers and distractors, approval by the author.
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
- Only the row of the current question shows its answer signs; later rows are bare logs. Signs of the next row were otherwise read as answers to the current question.
- A solved row becomes a green bridge the robot walks on; the wrong logs sink. The bridge colour is NOT HDR: a glowing plane across the whole board washes out every sign (first build).
- The robot is the shared figure `S.makeBot()` (also used by jump).

## Debate duel (notes)

- Two robots at lecterns, side view. The claim is a beam struggle (the first version threw a slow ball; author, 12/2026: "ein bisschen lame"): both fire a beam, the glowing clash point creeps towards the player within 12 to 18 seconds (longer for longer texts and in slow mode) while sparks fly and the ticking gets faster. The player picks one of three replies with ← → and ↑ or by tapping it. A right reply blasts the clash back into the opponent (hit-stop, camera punch, the hat hops, combo popup from the third in a row); a wrong one or none throws the player's robot on its back, costs a life and shows the rule. When all claims of an opponent are answered, the opponent is launched off the podium in slow motion and the next one drops in from above (other colour, other hat). Keep this level of impact when changing the game: every answer needs a visible, audible consequence. Impact, not wobble (author on the second version: "der Übergang beim Schuss wackelt sehr"): no camera shake and no body jitter while the beams hold, poses blend in and out (`anim.fight`), the beams grow out of the hands, the camera eases into its punch; shake only on the impact itself and at most 0.6.
- Content: it is the funny one, so write the claims as things a person would really say, in quotation marks and with attitude ("Gewinn ist Gewinn, egal wie."), and give the opponents telling names. The humour sits in the claims and names; the replies and explanations stay precise. The question rules below apply unchanged: a reply is a sentence a student would say, wrong replies are typical misconceptions (the best wrong reply agrees with the right verdict for a wrong reason).
- A wrong reply stays greyed out and the same claim comes again, so with three options the third try is always right.
- On narrow screens (< 560 px) the claim panel moves below the stage, otherwise it covers the figures.
- Retired types: breakout and meter were removed on the author's wish (12/2026); do not offer or rebuild them. Old breakout content plays as kart, a meter topic needs new questions for another type.

## Adventure (notes)

- A small point-and-click story of 8 to 10 minutes: 3 to 4 rooms as dioramas, 3 to 4 people, 4 to 6 clues. The robot walks where the player taps, looks at things, takes clues and talks. Learning sits in the talks: a person makes a **claim** and the player picks one of three replies, or a person asks for **proof** and the player picks the right clue from those collected. Wrong replies cost trust (the three hearts), a person who is through gives one heart back. Doors can need a flag or clue, people can wait for one, so there is an order without dead ends.
- Controls (after the author's first test, 12/2026: "schwammig", "man kann durch Möbel laufen", "gewöhnungsbedürftig"): a tap on a label, on a thing (within 46 px) or on the floor walks there, with a ring on the floor as feedback; arrow keys move directly and stop at once; the thing in reach gets an orange label and OK, space or Enter acts on it. In talks arrows choose, OK, space or Enter confirms, 1 to 4 pick directly. Furniture and people are solid circles (`RAD` in `adventure.js`); the robot walks around them. Do not go back to target-stepping for keys or to exact mesh hits for taps.
- Not trivial (same test: "an manchen Stellen sehr trivial"): the panel does not say what to do next; `goals` are hints behind the 💡 chip and are written as a nudge ("Wer hatte ein Interesse an einem glatten Bericht?"), never as an instruction ("Geh in die Kantine"). No joke or obviously wrong reply: every wrong reply is one a reasonable person would give, the best one has the right verdict for a wrong reason. A proof step offers up to four clues.
- Frame story first (author, 12/2026: without it "weiß man nicht, um was es geht"): `story.intro` is an array of two or three short paragraphs shown as a card after START and again via the 📖 chip: who the player is, what is going on, what the player is after. It names the task, not the solution. The proposal to the author contains this text.
- It is an original game in the genre. Never take characters, rooms, puzzles, jokes or the look of an existing adventure game, also not when the user names one as inspiration.
- **Proposal before the data file** (in addition to the question rules below): (1) the case in three sentences and the learning objectives it serves, (2) a table of the claims and proof steps: person, claim, right reply, two wrong replies, objective, difficulty, (3) the route: which room, which clue, what unlocks what. Wait for approval, then write the story file. 6 to 9 claims or proof steps carry a story; more makes it a quiz with walking.
- Writing: people talk like people, with an attitude and a reason for it. Dry jokes go into the things you can look at (the coffee machine, the plant), never into right answers or explanations. Every room has two or three such things besides the ones the story needs. Invented companies only.
- A proof step needs at least two other clues in the bag to be a choice, so place it late and add one clue that looks right but proves something else (in the sample: the printed report against the raw data).
- Layout: props stand at the back wall (y 70 to 100, x 90 to 570, about 110 apart, door names short), people in the room (y 280 to 330), nothing in front of y 350 (the camera crops the front). Prop kinds: desk, printer, plant, coffee, table, board, server, box, shelf, door. `goals` gives the line "what to do next"; every flag used there must be set by a step or a clue.
- Texts: person names <= ~28 characters, claims <= ~130, replies <= ~70, look texts one sentence.
- Check: the scripted players of `check.py` walk at random over all hotspots, so a passed check also proves that the story can be finished. Also run it in the second language.

## Porting a v2 type to v3

Copy `engine/games/<type>.js` to `engine3/games/`, keep `GT`, the data contract and `update` (swap `run`-feedback calls for `const pts = award(..)` and set an `fx` on the object, as in `invaders.js`). Add `setupScene()` (static 3D set), `legend()`, `resetBoard()`, `testState()` and a `draw(dt)` that creates/syncs meshes. Add the type to `TYPES` in `build.mjs` and a perfect/bad player to `PLAYERS` in `check.py`. Then build a real course game with it and check both looks.
