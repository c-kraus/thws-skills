---
name: video-builder
description: "Builds short tutorial and explainer videos for lecture material with a HeyGen avatar of the lecturer: avatar intro and outro, in between precise HTML/JS animations (THWS style) narrated in the lecturer's cloned voice. Eight formats with their own dramaturgy and template: Rechenweg (calculation walkthrough), Konzept (concept with everyday example), Abwägung (pros and cons on a balance, ends with criteria), Fehlersuche (find the mistake), Prüfschema (step-by-step legal or rule test), Herleitung (derivation: formula built term by term with KaTeX, special case, parameter sweep over a family of curves, zoom on the result), Essay (ethics and philosophy: thesis, everyday case, twist, term, quote, as a paper collage), Aufbau (anatomy of a machine or process: isometric figure from the anatomy-thws fork with a running simulation, one lit part, the number emerging from the mechanism); plus a quick slide video from MARP stills. Avatar cast with several looks per person and an optional second person for dialogues, kept in a local file outside the repo. Workflow: source → format → storyboard (approved) → animation → check sheet → clips → upload → studio plan with cost estimate and timing warnings → render only after confirmation → AI disclosure label and final check → MP4 → optional upload to Nextcloud with a public link to embed in Moodle or Quarto. Use for 'Lehrvideo', 'Erklärvideo', 'Tutorial-Video', 'Video zur Aufgabe', 'Avatar-Video', 'HeyGen', 'Rechenweg als Video', 'erklär das im Video', 'Video zu Exercise X', 'Herleitung als Video', 'Mathe mit Animation', 'Ethik-Video', 'Werteseminar-Video', 'Gedankenexperiment als Video', 'Aufbau als Video', 'Anlage/Maschine erklären', 'Engpass/Fließlinie als Video', 'Video in Nextcloud', 'Video einbinden', also when the user wants calculation steps, concepts, ethical ideas or trade-offs from a chapter or tutorial explained on video."
---

# Video Builder

Macht aus Vorlesungs- und Tutoriumsmaterial kurze Erklärvideos (2–3 Minuten): Der Avatar der Lehrperson eröffnet und schließt, dazwischen laufen Animationen, die die Stimme der Lehrperson erklärt. Die Animationen sind keine KI-Bewegtbilder, sondern deterministisches HTML/JS. Nur so stimmen Zahlen, Konten und Pfeile auf den Pixel, und jeder Frame lässt sich prüfen.

Zwei Grundsätze tragen alles:

1. **Der Sprechtext bestimmt das Tempo.** Animationsszenen laufen in HeyGen als Video mit `playback: {mode: "freeze", mute: true}`; ist der Text länger als der Clip, bleibt das letzte Bild stehen. Deshalb plant man Text zuerst und Animation danach.
2. **Nichts kostet Credits ohne Freigabe.** Rendern, Looks oder Avatare anlegen, Stimmen klonen: vorher Umfang und geschätzte Credits nennen und auf ein Ja warten. Veröffentlichen (`publish_video_to_social` u. ä.) nie; die Videos lädt die Lehrperson selbst auf ihre Videoplattform.

## Voraussetzungen (beim ersten Lauf prüfen)

| Was | Prüfen | Wenn es fehlt |
|---|---|---|
| HeyGen-Connector | Tools `mcp__…__create_video_from_studio` vorhanden | Connector-Karte anbieten (`suggest_connectors`), nicht selbst anmelden |
| Besetzung | `~/.config/thws-video/cast.json` | aus [references/cast.example.json](references/cast.example.json) anlegen; IDs mit `list_avatar_groups`, `list_avatar_looks`, `list_voices` holen und mit der Lehrperson abstimmen |
| Chrome, Playwright, ffmpeg | `python3 -I -c "import playwright"`, `ffmpeg -version` | Chrome-Pfad per `CHROME_PATH` setzen; ohne Playwright im System-Python: `uv run --with playwright python -I scripts/capture.py …` (ebenso `finish.py`, das den KI-Hinweis mit Playwright setzt) (nutzt das installierte Chrome, lädt keinen Browser) |
| Nextcloud (optional, für die Ablage) | `python3 -I scripts/nextcloud.py check` | `nextcloud.py login`, die Lehrperson meldet sich im Browser selbst an |

Die Besetzung enthält Avatar- und Voice-IDs und bleibt **lokal**. Dieses Repo ist öffentlich: keine IDs, keine Kontodaten in Skill-Dateien, Commits oder Beispielen.

## Ablauf

### 1. Quelle und Format

Kapitel, Tutoriumsaufgabe oder Musterlösung lesen. Dann das Format vorschlagen, mit einem Satz Begründung; die Lehrperson entscheidet.

| Format | Passt für | Vorlage |
|---|---|---|
| **Rechenweg** | Rechenaufgaben, Schritt für Schritt mit Zwischenergebnissen | `rechenweg.html` |
| **Konzept** | Begriffe und Prinzipien: erst Alltagsbeispiel, dann Begriff | `konzept.html` |
| **Abwägung** | Pro/Contra, Entscheidungen; endet mit Kriterien, nicht mit Urteil | `abwaegung.html` |
| **Fehlersuche** | typische Fehler, Multiple Choice mit Fallen, Plausibilitätschecks | `fehlersuche.html` |
| **Prüfschema** | Normanwendung, Tatbestand für Tatbestand | `pruefschema.html` |
| **Herleitung** | Formeln und Modelle: Formel Term für Term, Spezialfall, Parameter-Sweep über eine Kurvenschar, Ergebnis mit Zoom | `herleitung.html` |
| **Essay** | Begriffe, Denker, Gedankenexperimente, Ethik (Werteseminar, Values): These, Alltagsfall, Wendung, Begriff, Zitat; Papiercollage | `essay.html` + `essay.js`/`essay.css` |
| **Aufbau** | Mechanismen: Anlage, Gerät oder Regelkreis mit beweglichen Teilen, eine Zahl entsteht aus dem Mechanismus (Engpass, Getriebe, Kanban, Meldebestand) | Figur im Fork `~/Dev/anatomy-thws`, Muster `examples/foerderband/` + `anim/story.js`; 3D auf Wunsch über `model-builder` |
| **Folienvideo** | schnell, wenn MARP-Folien schon existieren | MARP → PNG, `image`-Szenen |

Dramaturgie, Szenenmuster und Sprechtext-Hinweise je Format: [references/formate.md](references/formate.md). Spezialfälle (T-Konten, Probebilanz, das Portfolio-Video als vollständige Herleitung) liegen fertig in `assets/anim/beispiele/` und dürfen als Bauteilkiste dienen.

### 2. Storyboard (Checkpoint)

Storyboard nach [references/storyboard-vorlage.md](references/storyboard-vorlage.md): je Szene Bild, Animation, Sprechtext, geschätzte Sekunden; dazu Look und Format. Danach der Abschnitt **Nachgerechnet**:

- Jede Zahl im Storyboard per Python aus den Angaben neu rechnen. Bei Accounting- und Finance-Stoff zusätzlich `accounting-qa` im Modus Datei auf das Storyboard anwenden; bei Normen den Originaltext prüfen.
- Sprechtext nach [references/stil.md](references/stil.md): Englisch immer britisch (Locale `en-GB`), Zahlen so schreiben, wie sie gesprochen werden sollen, kurze Sätze, eine Pause-Aufforderung bei Aufgaben.
- Vorwissen klären: Gibt es ein Übungsblatt oder Kapitel, das die Zuschauer vorher kennen? Wenn nicht, muss das Video sich selbst erklären. Dann jede Größe und jeden Begriff im Sprechtext einführen, bevor er benutzt wird (z. B. Standardabweichung als Risiko, Korrelation, MVP), und Werte im Bild beschriften, nicht nur als Zahl zeigen.
- Fachliche Prüfung am besten von einem Subagenten mit `accounting-qa`, der Storyboard und Kapitel unabhängig liest. Im Portfolio-Video fand er keine Rechenfehler, aber elf unsaubere Formulierungen, z. B. „zero correlation = no connection“ (Unkorreliertheit ist nicht Unabhängigkeit) oder „safe fund“ (klingt nach risikoloser Anlage).

- Dichte prüfen: neue Begriffe, Größen und Gedankenschritte je Minute zählen und im Storyboard nennen (z. B. „9 neue Begriffe in 4:30“). Mehr als etwa zwei neue Begriffe pro Minute, mehrere Szenen hintereinander ohne Rückgriff aufs Beispiel oder ein Video über 3 Minuten sind Warnzeichen. Dann bei der Freigabe **ausdrücklich fragen**, ob es zu dicht ist, und Alternativen anbieten: kürzen, eine Wiederholungs- oder Beispielszene einbauen, Sprechpausen zulassen oder auf zwei Videos teilen.

Storyboard der Lehrperson zeigen und **auf Freigabe warten**. Änderungen jetzt sind billig, nach dem Rendern kosten sie Credits.

### 3. Animation bauen

Arbeitsordner außerhalb jedes Kurs-Repos anlegen, Standard `~/Movies/THWS-Videos/<Kurs>/<slug>/` mit `anim/`, `clips/`, `storyboard.md`, `plan.json`. Dann `assets/anim/engine.js`, `engine.css` und die Formatvorlage nach `anim/` kopieren (beim Essay auch `essay.js` und `essay.css`) und nur den `CONFIG`-Block anpassen. Beim Format **Aufbau** stattdessen die Figur im Fork bauen bzw. wiederverwenden und nur `anim/story.js` im Arbeitsordner schreiben (Ablauf in [references/formate.md](references/formate.md#aufbau-anatomie-figur-aus-dem-fork-anatomy-thws)); Kit-Dateien nicht in den Arbeitsordner kopieren. Reicht die Vorlage nicht, Szenen mit der Engine ergänzen ([references/engine.md](references/engine.md)).

Eine Szene pro Storyboard-Zeile mit Animation. Der Clip soll nicht länger sein als der Sprechtext der Szene, sonst laufen Bild und Ton auseinander. Lieber etwas kürzer: Das letzte Bild bleibt stehen, bis der Text zu Ende ist. Bewegungen auf die Stelle im Text legen, an der sie gesagt werden (bei 2,8 Wörtern pro Sekunde liegt Wort 28 bei etwa 10 s; Deutsch spricht die Stimme mit rund 2,3). Für zwei Sprachen dieselben Tableaus nehmen und die Zeiten aus Stichwörtern im Sprechtext berechnen statt von Hand: Muster `sc()`/`tw()` in [references/engine.md](references/engine.md). Die geklonte Stimme spricht zwischen 2,7 und 2,9 Wörtern pro Sekunde; die **letzte** Bewegung einer Szene deshalb mindestens eine Sekunde vor das Ende des Sprechtexts legen, sonst schneidet die nächste Szene sie ab.

Für Formeln und Diagramme: KaTeX einbinden und Formeln mit `E.tex()` setzen, Diagramme als SVG aus einem Zustandsobjekt zeichnen, das Tweens verändern, und die Zeichenfunktion mit `E.afterRender()` anmelden (Muster in `herleitung.html`, Details in [references/engine.md](references/engine.md)).

### 4. Prüfen

```bash
python3 -I <skill>/scripts/capture.py anim/<datei>.html check check/
```

Liefert Endbild jeder Szene, `check/sheet.png` (Kontaktbogen) und Layout-Warnungen (außerhalb des Bildes, Textüberlauf, `.one`-Elemente zu lang). Kontaktbogen **ansehen**, nicht nur die Warnungen lesen: Überlappungen und verrutschte Hinweise findet nur der Blick. Für Zwischenzustände `stills check/ "3,4.5"`. Zwei bis drei Schlüsselbilder der Lehrperson schicken, bevor Clips entstehen.

### 5. Clips und Upload

```bash
python3 -I <skill>/scripts/capture.py anim/<datei>.html clips clips/
```

Dann `create_asset_upload_batch` mit Dateiname, `video/mp4` und Größe je Clip (Reihenfolge merken), die Antwort wörtlich als `clips/batch.json` speichern und

```bash
python3 -I <skill>/scripts/upload.py clips/batch.json clips/<a>.mp4 clips/<b>.mp4 …
```

Danach `complete_asset_batch` und `get_asset_batch`, bis alle Einträge `completed` sind. `upload.py` schreibt `clips/assets.json` (Dateiname → asset_id). `capture.py clips` legt außerdem `clips/scenes.json` an (Cliplänge und Ende der letzten Bewegung je Szene), das `studio.py` liest.

### 6. Studio-Plan, Kosten, Freigabe, Rendern

`plan.json` aus dem Storyboard schreiben (Schema im Kopf von `scripts/studio.py`) und

```bash
python3 -I <skill>/scripts/studio.py plan.json
```

Das Skript setzt Look, Stimme, Locale und Engine aus der Besetzung ein, meldet zu lange Clips und letzte Bewegungen, die bei schneller Stimme zu spät kämen, und schätzt Länge und Credits. Warnungen beheben. Dann der Lehrperson nennen: Titel, Länge, Look(s), geschätzte Credits, aktueller Stand (`get_account_info`). **Erst nach dem Ja** `create_video_from_studio` mit dem Inhalt von `plan.studio.json` aufrufen. Status mit `get_video` abfragen (nicht im Sekundentakt), fertiges Video mit `show_video` zeigen und die tatsächlichen Credits nachtragen.

Details zu Szenentypen, Upload-Headern, Stimmeinstellungen und Stolperfallen: [references/heygen.md](references/heygen.md).

### 7. Kennzeichnen und Endkontrolle

MP4 über die `video_url` aus `get_video` in den Arbeitsordner laden und dann

```bash
python3 -I <skill>/scripts/finish.py <name>_heygen.mp4 <name>.mp4 --plan plan.json --label "AI-generated avatar and voice · content by <Name>"
```

Ein Avatar, der aussieht und klingt wie die Lehrperson, gilt nach dem AI Act als Deepfake und muss seit dem 2. August 2026 als künstlich erzeugt gekennzeichnet werden (Art. 50 Abs. 4). `finish.py` blendet den Hinweis unten links ein, solange ein Avatar zu sehen ist. Mit `--plan plan.json` ordnet es die erkannten Schnitte den Szenen des Plans zu und kennzeichnet **jede** Avatar-Szene, auch einen Gast-Avatar mitten im Dialog. Passen Schnitte und Plan nicht zusammen, sagt es das und kennzeichnet nur Intro und Outro; dann alle Avatar-Abschnitte mit `--avatar "a-b,c-d"` angeben. Es schreibt zwei Bögen:
- `*.ends.png` mit dem letzten Bild vor jedem Schnitt. Ansehen: Zeigt jede Animation dort ihr Endbild? Ein Bild mitten in der Bewegung heißt, die nächste Szene hat sie abgeschnitten.
- `*.sheet.png` mit einem Bild alle 3 s. Ansehen: Steht der Hinweis nur auf dem Avatar? Kostet keine Credits. Zusätzlich in der Beschreibung auf der Videoplattform kennzeichnen.

### 7b. Ton (optional, ohne Credits)

Für Filme aus dem model-builder (Kit ab 1.1) legt `sound.py` ein leises Musikbett und Effekte unter das gekennzeichnete Video:

```bash
python3 -I <skill>/scripts/sound.py <name>.mp4 <name>_ton.mp4 --plan plan.json --page <seite>.html
```

Das Skript holt die Tonmarken aus `window.filmEvents()` der Seite, sucht jeden Clip über seine ersten Sekunden im HeyGen-Video und prüft, dass jeder Schnitt in einer Sprechpause liegt (sonst Warnung). Die Musik ist ein selbst erzeugtes Pad in Moll (`--key`), sie wird unter der Stimme um weitere 6 dB abgesenkt; mit `--music datei` stattdessen ein lizenzierter Titel, mit `--no-music` nur Effekte. Pegel über `--music-db` (Standard −24) und `--sfx-db` (−12), Lautheit am Ende −16 LUFS. `<name>_ton.cues.json` zeigt, wo jeder Clip und jede Marke gelandet ist. Erst eine Hörprobe schneiden und der Lehrperson schicken, dann das ganze Video ausliefern.

### 8. Ablage

Video-ID, Länge, Credits und das gemessene Sprechtempo in `storyboard.md` notieren. Videos kommen **nicht** in Git-Repos.

Ist Nextcloud eingerichtet (`~/.config/thws-video/nextcloud.json` existiert), lädt man das fertige Video mit Hinweis hoch:

```bash
python3 -I <skill>/scripts/nextcloud.py upload <final>.mp4 --dir <Kurs> --note storyboard.md
```

Das Skript legt `Lehrvideos/<Kurs>/` an, lädt hoch (gleicher Name überschreibt, der Link bleibt) und erzeugt einen schreibgeschützten öffentlichen Link oder nimmt den vorhandenen. Der Direktlink endet auf `/download/<datei>.mp4`: Moodle zeigt dafür seinen Player, in HTML und Quarto geht er als `<video data-external="1" controls preload="metadata" src="…">`. Das `data-external="1"` ist Pflicht, sobald das Format `self-contained` oder `embed-resources` ist: Sonst bettet Pandoc das MP4 als base64 in die Seite ein (ein Kapitel mit fünf Videos wurde 233 MB groß, der CI-Build lief in den Speicherfehler). Mit `--expire JJJJ-MM-TT` läuft ein neuer Link ab, z. B. zum Semesterende. Ein öffentlicher Link heißt: Wer ihn hat, sieht das Video. Ein Ablaufdatum nur auf Wunsch der Lehrperson setzen, denn danach ist das Video in Moodle tot.

Einrichtung einmalig mit `nextcloud.py login`: Der Browser öffnet die Nextcloud-Anmeldung, die Lehrperson meldet sich selbst an und gewährt den Zugriff, das App-Passwort geht direkt in den macOS-Schlüsselbund. Nie selbst Zugangsdaten eingeben. `nextcloud.py check` prüft die Verbindung. Ohne Nextcloud lädt die Lehrperson das Video auf ihre Videoplattform. Den Link baut man nur auf Wunsch ins Kapitel oder Tutorium ein, als Diff zum Absegnen. Ist das Repo öffentlich, ist der Link danach öffentlich: nur, wenn die Lehrperson das ausdrücklich so entschieden hat.

## Serie: ein ganzes Buch oder Kapitel

Bei vielen Videos auf einmal kommen hinzu:
- eine Landkarte der Kernstellen, die die Lehrperson einmal absegnet;
- Storyboard-Generatoren je Kapitel und eine QA aller Storyboards zusammen, die oft auch Fehler im Kapitel findet;
- Subagenten für Animation und Fertigstellung. Upload und Rendern bleiben in der Hauptsession.
- ein Upload-Batch je Kapitel mit `scripts/batch.py`;
- ein Einbettungsskript fürs Buch.

Ablauf, Briefs und Stolperfallen: [references/serie.md](references/serie.md).

## Avatare und Abwechslung

Die Besetzung (`cast.json`) kennt Personen, je Person mehrere Looks, und je Look die Formate, für die er Standard ist. `studio.py` wählt den Look über `plan.format`; eine Szene kann ihn mit `"look"` überschreiben.

- **Look nach Format**: z. B. Büro für Rechenweg, Fehlersuche und Aufbau, Studierzimmer für Konzept, Abwägung, Prüfschema und Essay. So erkennen Studierende am Bild, was für ein Video kommt.
- **Rotation**: Innerhalb eines Kapitels nicht zweimal hintereinander denselben Look, wenn das Format es zulässt. Intro und Outro eines Videos dürfen verschiedene Looks haben.
- **Zweite Person** (`people.guest`): für Abwägungen als Dialog, z. B. ein HeyGen-Stock-Avatar als Studentin oder CFO, der Einwände bringt; abwechselnde `avatar`-Szenen mit `"person": "guest"`. Nie reale Kolleginnen, Kollegen oder Studierende nachbilden.
- **Neue Looks** (`create_avatar_looks`, Look-Remix, Foto-Avatar) kosten Credits und ändern das Konto: nur auf ausdrücklichen Wunsch, mit Kostenangabe vorher. Hintergründe ohne erkennbare reale Orte, wenn die Lehrperson das so wünscht (Notiz in `cast.json`).

## Häufige Fehler

- Positionen geschätzt statt gemessen: Ziele für Flugbewegungen immer mit `E.centre(el)` bzw. `getBoundingClientRect()` bestimmen.
- Clips länger als der Sprechtext: Bild und Ton laufen auseinander. `studio.py` warnt.
- Englisch ohne `en-GB`: der Akzent der geklonten Stimme wird deutlich stärker.
- Zahlen im Sprechtext anders als im Bild (gerundet, andere Einheit). Beim Nachrechnen Bild und Text gegeneinander lesen.
- Fachbegriffe aus dem Lehrbuch statt aus dem Kurs: Beschriftungen und Sprechtext nehmen die Begriffe der Musterlösung und des Kapitels (z. B. „Saldo“ für den Betrag auf der kleineren Seite, „debit/credit balance“ für die Art), nicht eine fremde Notation wie „Balance c/d“. Vor dem Storyboard die Begriffe aus Lösung, Kapitel und Folien heraussuchen und gegen Bild und Text lesen.
- Rendern ohne Freigabe, weil „nur ein Test“: auch ein 15-Sekunden-Test kostet rund 4 Credits.
- Letzte Bewegung zu knapp am Szenenende: Spricht die Stimme schneller als geplant, kommt sie erst, wenn die nächste Szene schon beginnt (im Portfolio-Video war das dritte Mini-Diagramm nur 1,5 s zu sehen, in BUA1 08c wurde bei 1,0 s Abstand eine Bewegung abgeschnitten). `studio.py` warnt jetzt unter 1,5 s Abstand; diese Warnung ernst nehmen.
- Gast-Avatar mitten im Video ohne KI-Hinweis: `finish.py` ohne `--plan` sieht nur Intro und Outro.
- Zu früh gerendert: Solange `get_asset_batch` nicht alle Einträge als `completed` meldet, antwortet `create_video_from_studio` mit 400 „asset not found“.
- Video ohne KI-Kennzeichnung veröffentlicht: `finish.py` vor dem Hochladen.
