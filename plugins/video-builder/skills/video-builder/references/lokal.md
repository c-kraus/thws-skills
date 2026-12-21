# Lokaler Weg: ohne Avatar, Stimme aus VoiceStudio

Der lokale Weg braucht kein HeyGen und kostet keine Credits. Die geklonte Stimme der Lehrperson kommt aus [VoiceStudio](https://github.com/debpalash/voicestudio), das auf dem eigenen Rechner läuft. Statt Avatar-Intro und -Outro gibt es eine Titelkarte und eine Schlusskarte als Animation.

Der wichtigste Unterschied zum Avatar-Weg ist die Reihenfolge: **erst der Ton, dann die Animation.** `tts.py` spricht jede Szene und misst, wann jedes Wort fällt. Die Animation hängt ihre Bewegungen an diese Wörter. Es wird nichts geschätzt, und es gibt kein eingefrorenes Endbild, das auf den Text wartet.

## Einrichtung (einmalig)

| Was | Prüfen | Wenn es fehlt |
|---|---|---|
| VoiceStudio mit Sprach- und Whisper-Modell | `python3 -I scripts/tts.py --check` | Installation nur auf Wunsch der Lehrperson: `brew install --cask debpalash/tap/voicestudio`, dann die Einrichtung in der App abschließen (das Fenster muss die Lehrperson selbst bedienen). Modelle mit `voicestudio models install <id>`. |
| Lizenz des Sprachmodells | `voicestudio models license show k2-fsa/OmniVoice` | Die Lehrperson entscheidet und stimmt selbst zu. Das Standardmodell OmniVoice ist **nur nicht-kommerziell** nutzbar (CC-BY-NC): Lehre an der Hochschule ja, Kundenprojekte und bezahlte Weiterbildung nein. Nie stillschweigend `--accept-license` setzen. |
| Gespeicherte Stimme je Sprache | `voicestudio voices list` | Die Lehrperson nimmt je Sprache 10–15 s auf (ruhiger Raum, Erklärton, Text mitliefern). Stille abschneiden, Mono-WAV, Spitzen bei etwa −2 dB, **entrauschen** (siehe unten), dann `voicestudio voices clone --name <Name> --language german --audio ref.wav --ref-text "<Text>"`. Mit Transkript darf die Aufnahme höchstens 20 s lang sein. Nur die eigene Stimme klonen, nie die anderer Personen. |
| Besetzung | `people.<person>.local` in `~/.config/thws-video/cast.json` | `{"voices": {"de": "<Name>", "en": "<Name>"}, "speed": {"de": 1.0, "en": 1.0}, "seed": 7}` eintragen. Die HeyGen-Felder braucht der lokale Weg nicht. |

**Referenz entrauschen.** Der Klon übernimmt das Raumrauschen der Referenzaufnahme als Teil der Stimme: Lag der Rauschteppich der Aufnahme bei −50 dB, rauschten auch alle erzeugten Szenen bei −50 dB. Mit einer kräftig entrauschten Referenz lagen sie bei −64 bis −81 dB (HeyGen: −67 dB). `voicestudio audio clean` brachte dabei nichts Messbares, ffmpeg schon:

```bash
ffmpeg -i ref.wav -af "highpass=f=70,afftdn=nr=30:nf=-48:tn=1,afftdn=nr=12:nf=-60,agate=threshold=0.006:ratio=3:attack=5:release=180:range=0.12" ref_clean.wav
```

`nf` ist der gemessene Rauschteppich der Aufnahme. Die Lehrperson hört eine Szene mit roher und mit entrauschter Referenz im Vergleich und entscheidet, denn zu starkes Entrauschen kann die Stimme dumpfer machen. Rauscht ein fertiges Video, liegt es an der Referenz, nicht am Schnitt: Stimme neu anlegen, dann `tts.py --force`.

Gemessen im Dezember 2026 auf einem Mac mini mit Apple Silicon: OmniVoice spricht Deutsch und Englisch mit rund 2,2 bis 2,3 Wörtern pro Sekunde (HeyGen: 2,7 bis 2,9), `speed` 1.15 bringt das HeyGen-Tempo. Die Rechenzeit liegt beim 1,5-Fachen der Audiolänge.

## Ablauf

Die Schritte 1 (Quelle und Format) und 2 (Storyboard mit Freigabe) sind dieselben wie im Avatar-Weg. Im Storyboard stehen statt der Avatar-Zeilen eine **Titelkarte** (Thema und Leitfrage) und eine **Schlusskarte** (Merksatz, nächster Schritt). Für die Sekunden rechnet man mit 2,3 Wörtern pro Sekunde.

### 3. Plan und Ton

`plan.json` wie für `studio.py`, aber mit `"path": "local"` und nur `video`-Szenen. Der Clipname ist zugleich der Szenenname in der Animation:

```json
{"title": "…", "lang": "de", "path": "local", "format": "konzept",
 "scenes": [
  {"type": "video", "clip": "clips/s01_titel.mp4", "script": "…"},
  {"type": "video", "clip": "clips/s02_beispiel.mp4", "script": "…", "speak": "optional: andere Schreibweise nur für die Stimme"}
 ]}
```

```bash
python3 -I <skill>/scripts/tts.py plan.json
```

Das Skript schreibt `audio/<szene>.wav`, `audio/timing.json` und `anim/timing.js`. Es schreibt jede Aufnahme mit Whisper zurück und vergleicht sie mit dem Sprechtext. Ziffern statt Zahlwörtern gelten als gleich. Alles andere steht in der Spalte `note`, z. B. `'fließen' heard as 'vom fließend'`. **Diese Szenen anhören**, bevor die Animation entsteht. Abhilfe in dieser Reihenfolge:

1. Satz umstellen oder das Wort ersetzen (im Storyboard und im Plan).
2. `"speak"` in der Szene: Der Text für die Stimme weicht vom Sprechtext ab, z. B. „W A C C“ oder „Wack“ für WACC. Die Wortzeiten gelten weiter für den Sprechtext.
3. `"seed": 11` in der Szene: Die Stimme spricht nur diese Szene neu, mit anderem Startwert. Hilft bei einem eingefügten oder verschluckten Wort und bei schiefer Betonung.
4. Eine Ausspracheregel in VoiceStudio (`voicestudio pronunciation`), wenn der Begriff in vielen Videos vorkommt.

Eine Szene wird nur neu gesprochen, wenn sich Text, Stimme, Tempo oder Seed geändert haben. Der Lehrperson zwei bis drei Szenen als Hörprobe schicken und das Tempo bestätigen lassen (`"speed"` im Plan oder in der Besetzung), bevor die Animation gebaut wird.

### 4. Animation an den Ton hängen

`assets/anim/lokal.html` ist das Gerüst mit Titelkarte, einer Beispielszene und Schlusskarte. Die Szenen des gewählten Formats kommen aus dessen Vorlage dazwischen. Die Seite lädt `timing.js` **vor** der Animation:

```html
<script src="timing.js"></script>
<script src="engine.js"></script>
```

```js
const s = E.say('s02_beispiel');                       // Szenenname = Clipname im Plan
E.scene('s02_beispiel', s.dur, [
  T(.3, .6, fade(titel)),
  s.tw('hunderttausend', .6, slideIn(zeile1, -40, 0)), // startet, wenn die Stimme das Wort beginnt
  s.tw('zehn Jahre', .6, slideIn(zeile2, -40, 0)),     // auch Wortfolgen
  s.tw('Abschreibung#2', .5, mark(betrag), -.2),       // zweites Vorkommen, 0,2 s früher
]);
```

`s.dur` ist die Länge des Tons plus die Pause vor der nächsten Szene (Standard 0,5 s), `s.audio` die Länge des Tons allein, `s.at('wort')` die Sekunde eines Worts. Stichwörter so schreiben, wie sie im Sprechtext stehen; ein Stichwort, das dort nicht vorkommt, meldet `capture.py` als JS-Fehler. Ändert sich der Sprechtext, erst `tts.py`, dann die Clips neu aufnehmen.

Regeln:
- Eine Bewegung beginnt mit dem Wort oder bis zu 0,3 s davor, nie danach.
- Die letzte Bewegung endet, bevor die Stimme endet. `compose.py` warnt sonst.
- Die linke untere Ecke von Titel- und Schlusskarte bleibt frei: Dort sitzt der KI-Hinweis.
- Zwei Sprachen: dieselben Tableaus, je Sprache ein eigener Plan und ein eigener Arbeitsordner (jede Fassung hat ihr `timing.js`), Stichwörter je Sprache in `TXT.cue` wie im Muster aus [engine.md](engine.md).

Prüfen wie in Schritt 4 des Hauptablaufs (`capture.py … check`, Kontaktbogen ansehen), dann die Clips:

```bash
python3 -I <skill>/scripts/capture.py anim/<datei>.html clips clips/
```

### 5. Schneiden

```bash
python3 -I <skill>/scripts/compose.py plan.json <name>_roh.mp4
```

Legt Clip und Ton jeder Szene übereinander, hängt die Szenen aneinander und bringt das Ganze auf −16 LUFS. Die Tabelle zeigt je Szene Start, Ende, Ton- und Cliplänge. `<name>_roh.cuts.json` hält die Schnittpunkte fest. Warnungen heißen fast immer: Der Sprechtext wurde nach `tts.py` geändert oder die Clips stammen von einem älteren `timing.js`.

Kein Upload, keine Credits, also auch keine Kostenfreigabe. Die Freigabe des Storyboards bleibt.

### 6. Kennzeichnen und Endkontrolle

```bash
python3 -I <skill>/scripts/finish.py <name>_roh.mp4 <name>.mp4 --cuts <name>_roh.cuts.json --label "KI-generierte Stimme · Inhalt von <Name>"
```

Auch ohne Avatar ist die Stimme künstlich erzeugt und klingt wie die Lehrperson; das fällt unter die Kennzeichnungspflicht für Deepfakes (AI Act, Art. 50 Abs. 4). `finish.py` setzt den Hinweis mit `--cuts` auf die erste und die letzte Szene. Soll er durchgehend stehen, `--avatar "0-<Länge>"` angeben; dann in allen Szenen die Ecke unten links freihalten. Zusätzlich in der Beschreibung auf der Videoplattform kennzeichnen. Englisch: `"AI-generated voice · content by <Name>"`. Beide Bögen ansehen (`*.ends.png`, `*.sheet.png`) und das Video einmal ganz anhören.

Ton und Musik für Filme aus dem model-builder: `sound.py … --cuts <name>_roh.cuts.json`; die Clips müssen dann nicht im Video gesucht werden.

Ablage (Schritt 8 des Hauptablaufs) unverändert. In `storyboard.md` notieren: Stimme, Tempo, Länge, gemessenes Sprechtempo.

## Stolperfallen

- Rauschen in der Stimme: kommt aus der Referenzaufnahme (Einrichtung oben).
- Sprechtempo schwankt von Szene zu Szene (gemessen 2,3 bis 2,9 Wörter pro Sekunde): Das ist für den Schnitt egal, weil jede Szene gemessen wird. Stört es beim Hören, die Szene mit anderem `seed` neu sprechen.
- VoiceStudio läuft nicht: `tts.py` sagt es. Die App muss offen sein; nach einem Neustart dauert die erste Szene länger, weil das Modell geladen wird.
- Sprechtext nach dem Ton geändert, Clips nicht neu aufgenommen: Bild und Ton laufen auseinander. Reihenfolge immer `tts.py` → `capture.py clips` → `compose.py`.
- Abkürzungen und Zahlen: so schreiben, wie sie gesprochen werden sollen ([stil.md](stil.md)). Was die Rücktranskription anders hört, anhören und nicht wegdiskutieren.
- `timing.js` nach `engine.js` geladen oder gar nicht: `E.say` meldet „no timing“ und alle Bewegungen starten bei 0,3 s.
- Kommerzielle Nutzung mit OmniVoice: nicht erlaubt. Vor einem Kundenprojekt die Lizenz des gewählten Modells prüfen (`voicestudio models license show <id>`).
- Die Besetzung und die Referenzaufnahmen bleiben lokal, wie die HeyGen-IDs. Nichts davon gehört in ein Repo.
