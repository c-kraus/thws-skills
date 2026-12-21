# THWS Skills für Claude Code

Eine Sammlung von [Claude Code Skills](https://docs.anthropic.com/en/docs/claude-code/skills) für die Lehre an der THWS — von der Vorlesungserstellung über interaktive Widgets bis zur Qualitätssicherung.

## Voraussetzungen

- [Claude Code](https://claude.ai/code) installiert (`npm install -g @anthropic-ai/claude-code`)
- macOS oder Linux

## Installation

### Als Plugin-Marketplace (claude.ai, Cowork, Claude Code)

Das Repo ist ein Plugin-Marketplace, jeder Skill ist ein eigenes Plugin unter `plugins/<name>/skills/<name>/`.

- **claude.ai / Cowork:** *Customize → Plugins → Add → Add marketplace → Add from a repository*, dann `c-kraus/thws-skills` eintragen und die gewünschten Plugins installieren. Mit *Sync automatically* kommen neue Versionen von selbst, sonst *Check for updates*.
- **Claude Code:** `/plugin marketplace add c-kraus/thws-skills`, dann `/plugin install <name>@thws-skills`.

### Als Symlinks für die Arbeit am Repo

```bash
git clone <repo-url> ~/Dev/thws-skills
cd ~/Dev/thws-skills
bash install.sh
```

Das Skript legt für jeden Skill einen Symlink in `~/.claude/skills/` an und schaltet den Versions-Hook ein. Änderungen im Repo wirken dann sofort in Claude Code, ohne Push.

**Update:** Einfach `git pull` und `bash install.sh` erneut ausführen — bestehende Symlinks werden aktualisiert.

---

## Skills im Überblick

### Vorlesungserstellung

| Skill | Aufruf | Was er tut | Benötigt |
|---|---|---|---|
| **lecture-factory** | `/lecture-factory` | Orchestrator mit vier Modi: **CREATE** (Rohmaterial → fertiges Kapitel + Widgets), **RE-REVIEW** (bestehendes `.qmd` → Review + QA + Quality Gate + Render-Check), **SERIE** (ganzen Kurs neu bauen: Plan einmal freigeben, Pilotkapitel als Muster abnehmen, Parallelbau, in dem jeder Subagent die Skills selbst aufruft, kursweiter Konsistenzlauf) und **TRANSLATE** (Zweitsprachfassung in eigenem Repo mit Glossar, Box-Regeln und Strukturabgleich). Pre-Flight: `_curriculum.md`, `_running_case.md`, Wiki. Empfohlener Einstiegspunkt. | `quarto-lecture`, `widget-pipeline`, `accounting-qa`, `curriculum-architect`, `tutorial-builder`, `case-builder`, `teaching-note` |
| **quarto-lecture** | `/quarto-lecture` | Schreibt ein hybrides Quarto-Skript für Single Source Publishing (Moodle-Website + PDF-Skriptum), einzeln oder als Buchkapitel im BUA-Stil (`NN_slug.qmd`, kein YAML, 3.500–5.000 Wörter). Pflicht: Lernziel-Callout, Methodenabschnitte mit Alltagsbeispiel, Herleitung im Deep Dive und Tutoriumsverweis, Rundungsregel, Leselast-Prüfung (`scripts/reading_load.py`). Hält die kanonischen Referenzen der Pipeline: `review-protocol.md`, `qmd-quality-gate.md` (14 Checks), `element-placement.md`, `book-mode.md`, `chapter-patterns.md`. | — |
| **curriculum-architect** | `/curriculum-architect` | Erstellt und pflegt die `_curriculum.md`: Lehrformat, Kohorte & tatsächliches Vorwissen, kritische Themenauswahl, kursweit nummerierte Lernziele je Kapitel, Material je Kapitel, Terminologie. Legt bei durchgehendem Fallunternehmen das Faktenblatt `_running_case.md` mit verbindlicher Zeitachse an und trägt `FACT SHEET ADDITIONS` ein. | — |
| **marp-slides** | `/marp-slides` | Entwirft Lehreinheiten als MARP-Folien im THWS-Design: kalter Einstieg statt Agenda, erst erleben dann benennen, strukturierte Übungen, „Zum Mitnehmen", Anhang, Faktenprüfung und Überlauf-Check. Auch zum Überarbeiten bestehender Folien und für DE/EN parallel. Statisch, ohne Setup — die kürzere Route, wenn keine Interaktion gebraucht wird. | — |
| **revealjs-slides** | `/revealjs-slides` | Erstellt interaktive Quarto-Reveal.js-Folien im THWS-Design (Format-Extension `c-kraus/thws-revealjs`): Zwischenfragen mit Quiz-Plugin, Tabsets, Hervorhebungen, Laserpointer, Speaker Notes und PDF-Handout aus derselben Datei. Für Sitzungen mit Interaktion oder Web-Auslieferung. | `quarto` ≥ 1.9.36 |
| **slides-to-notes** | `/slides-to-notes` | Wandelt MARP-Folien in ein vollständiges Quarto-Begleitskript (Skriptum) um: Stichpunkte → Fließtext, Inline-Zitate → BibTeX, fehlende Quellen per CrossRef/arXiv automatisch ergänzt. | — |
| **qmd-corrector** | `/qmd-corrector` | Liest ein `.qmd`, findet und behebt alle YAML- und Div-Syntaxfehler in-place (Regeln aus dem kanonischen `qmd-quality-gate.md`), verifiziert per `quarto render` und gibt einen strukturierten Fehlerbericht aus. | `quarto-lecture` (Regeln) |
| **quarto-book-setup** | `/quarto-book-setup` | Wandelt eine Sammlung einzelner `.qmd`-Kapitel in ein vollständiges Quarto-Book-Projekt um: `_quarto.yml`, YAML-Patches, moodle-html-Extension und GitHub-Actions-Workflow für automatisches Deployment auf GitHub Pages. | — |

### Interaktive Widgets

| Skill | Aufruf | Was er tut | Benötigt |
|---|---|---|---|
| **widget-pipeline** | `/widget-pipeline` | Analysiert ein `.qmd` auf Widget-Potenziale, baut die drei didaktisch wertvollsten Widgets, testet sie gegen das Kapitel und integriert sie als IFRAMEs. Weitere Modi: reine Analyse; **AUDIT** bestehender Widgets gegen ihre Kapitel inkl. Suche nach verwaisten Widgets (`scripts/widget_inventory.py`). | `html-builder`, `widget-analyzer` (Muster) |
| **html-builder** | `/html-builder` | Baut einzelne interaktive HTML/JS-Widgets als standalone, IFRAME-einbettbare Dateien, eine Datei für alle Sprachen (`?lang=en`). Pflicht-Funktionstest: Standardwerte rechnen das Kapitelbeispiel exakt nach, Regler decken alle Textwerte ab, Konventionen wie im Kapitel. | — |
| **widget-analyzer** | `/widget-analyzer` | Standalone-Analyse eines `.qmd` auf Widget-Potenziale mit konkreten Spezifikationen — ohne Build. Kanonische Analyselogik liegt in `widget-pipeline/references/analyzer-patterns.md`. | — |
| **model-builder** | `/model-builder` | Dreh- und zoombare 3D-Modelle technischer Prozesse und Maschinen als eine HTML-Datei (three.js) für Moodle und Quarto: Teile anklicken, Explosionsansicht, Kennzahlen und Diagramm live aus einem in node prüfbaren CALC-Block. Zwei Stufen: **Basis** (THWS-Look, weiß, grau, ein Orange) und **Kino** (Studio-Licht, Bloom, Tiefenschärfe, Partikel), optional Gehäuse als echte Schnitte mit gebackener AO aus einer Blender-Werkstatt (`scripts/blender_kit.py`). Dieselbe Seite ist auch Film (`?mode=film`, Vertrag von `capture.py`) und geht an den video-builder; Einstellungslängen kommen aus dem Sprechtext. Beispiele: Förderband mit Engpass (Basis), Viertaktmotor (Kino + Werkstatt). | node; Chrome + Python-Playwright; Blender nur für die Werkstatt |

### Lehrmaterialien & Aufgaben

| Skill | Aufruf | Was er tut | Benötigt |
|---|---|---|---|
| **tutorial-builder** | `/tutorial-builder` | Erstellt knappe Übungsblätter als `.qmd` im **`tutorial-typst`**-Format (Single Source: Angabe- + Lösungsblatt über `show_solutions`). Plant aus den Lernzielen in `_curriculum.md`: Lernziel- und Minutenzeile je Aufgabe, Abdeckungstabelle, ca. 75 von 90 Minuten. Sechs Aufgabentypen inkl. Kurzfall, Serienmodus für alle Blätter, Python-Arithmetik-Check, Typst-Fallen. | `tutorial-typst`-Extension im Projekt (`_extensions/c-kraus/tutorial/`) |
| **exam-builder-skill** | `/exam-builder-skill` | Erstellt vollständige Klausuren als `.qmd` mit der **`exam-typst`**-Extension: Fallstudie nach Kupp & Mueller, Deckblatt, automatische Punktsummen, strukturierte Aufgaben. DE und EN. | `exam-typst`-Extension im Projekt |
| **case-builder** | `/case-builder` | Erstellt Business-Fallstudien nach Kupp & Mueller als `.qmd`. Zwei Modi: **Kurzfall** (max. 400 Wörter, eine Entscheidung, ca. 30 Minuten, Standard fürs Tutorium) und **Langfall** (1.500–3.000 Wörter, Teaching Note mit 90-Minuten-Plan). Python-Arithmetikprüfung, Lernziel-Tags, Faktenblatt-Regel. | — |
| **moodle-questions** | `/moodle-questions` | Generiert Moodle-XML-Quizfragen (Multiple Choice, Cloze, Matching, Numerisch, Wahr/Falsch, Essay) aus Lehrinhalt. Klärt Fragetyp und Sprache im Vorfeld, prüft Bijektionen bei Matching und verifiziert numerische Lösungen per Python. | — |
| **video-builder** | `/video-builder` | Kurze Erklärvideos aus präzisen HTML/JS-Animationen im THWS-Stil mit der geklonten Stimme der Lehrperson, auf zwei Wegen: mit HeyGen-Avatar (Avatar-Intro und -Outro, kostet Credits) oder lokal ohne Avatar (Stimme aus VoiceStudio auf dem eigenen Rechner, Titel- und Schlusskarte, Bewegungen an den gemessenen Wortzeiten, keine Credits; `scripts/tts.py`, `scripts/compose.py`). Der Skill fragt, welcher Weg es sein soll. Acht Formate mit eigener Dramaturgie und Vorlage (Rechenweg, Konzept, Abwägung, Fehlersuche, Prüfschema, Herleitung mit KaTeX-Formeln und Kurvenschar, Essay für Ethik und Philosophie als Papiercollage, Aufbau einer Anlage oder Maschine als isometrische Figur mit laufender Simulation, auf Wunsch in 3D über den model-builder) plus Folienvideo aus MARP. Optional eine zweite Person für Abwägungen als Dialog (Stock-Avatar, nie reale Personen). Storyboard mit Nachrechnen als Checkpoint, Kontaktbogen und Layout-Check (`scripts/capture.py`), Upload und Studio-Plan mit Kostenschätzung und Timing-Warnungen (`scripts/upload.py`, `scripts/studio.py`); gerendert wird erst nach Freigabe. Danach KI-Kennzeichnung nach AI Act und Endkontrolle (`scripts/finish.py`). Ablage in Nextcloud mit öffentlichem Link zum Einbinden in Moodle oder Quarto (`scripts/nextcloud.py`, Anmeldung per Browser, App-Passwort im macOS-Schlüsselbund). Für Serien ein Upload-Batch je Kapitel (`scripts/batch.py`), für model-builder-Filme ein leises Musikbett mit Effekten (`scripts/sound.py`). Avatare und Looks kommen aus einer lokalen Besetzungsliste (`~/.config/thws-video/cast.json`), nie aus dem Repo. | Chrome, Python-Playwright, ffmpeg; dazu HeyGen-Connector (Avatar-Weg) oder VoiceStudio (lokaler Weg) |
| **arcade-games** | `/arcade-games` | Kleine Lernspiele zur Wissenskontrolle als eine HTML-Datei je Spiel, offline lauffähig und direkt als Moodle-Datei hochladbar, Deutsch und Englisch in derselben Datei. Engine v3 in echtem 3D (three.js eingebettet) mit zwei Looks (Neon, THWS-Studio) und sechs Typen: Shooter, Kart-Rennen, Jump'n'Run, Flussüberquerung, Debattenduell und Point-and-Click-Adventure mit Rahmengeschichte. Fragen kommen aus den Lernzielen nach fester Fragenregel (kein Detailwissen, Distraktoren als typische Fehlvorstellungen) und werden vor dem Bau als Liste vorgelegt. Ablage in `Spiele/` des Kursrepos, nicht in den Kapiteln. Pflichtprüfung mit skriptgesteuerten Spielern in beiden Looks und Sprachen (`engine3/check.py`), dazu die Handy-Ansicht. | node; Python-Playwright |
| **accounting-qa** | `/accounting-qa` | Qualitätssicherung für Accounting-, Finance- und andere quantitative Inhalte: Zahlen per Python aus den Sachverhaltsangaben neu herleiten, Widget-Werte und Regler, Normzitate gegen den Originaltext (ifrs.org, gesetze-im-internet.de), Sachverhalts-Trigger, Literatur (APA). Umfang: Datei, Material-Set oder ganzer Kurs; parallel oder inline. | — |

### Verwaltung & Kommunikation

| Skill | Aufruf | Was er tut | Benötigt |
|---|---|---|---|
| **thws-brief** | `/thws-brief` | Erstellt THWS-Briefe im Corporate-Design als PDF (Quarto + brief-typst-Extension). Trigger: jeder Hinweis auf einen zu schreibenden Brief oder ein Anschreiben. | — |
| **ba-gutachten** | `/ba-gutachten` | Erstellt akademische Kurzgutachten für Bachelor- und Masterarbeiten an der THWS (Fakultät Wirtschaftsingenieurwesen) als `.qmd`, das als THWS-Hochschulbrief rendert. | — |

### Tools & Integrationen

| Skill | Aufruf | Was er tut | Benötigt |
|---|---|---|---|
| **zotero-skill** | `/zotero-skill` | Arbeitet mit der eigenen Zotero-Bibliothek über `scripts/zotero.py`: suchen, BibTeX exportieren, Einträge und Sammlungen anlegen (mit Dublettenprüfung), PDFs anhängen, finden und lesen, Papierkorb statt Löschen, Liste fehlender PDFs. | Zotero 7 läuft lokal; zum Schreiben `ZOTERO_API_KEY` und `ZOTERO_USER_ID` in der Shell |
| **beleg-check** | `/beleg-check` | Prüft die Aussagen eines Antrags, Papers oder Kapitels am Volltext der zitierten Quellen und schreibt eine Belegtabelle ins Projekt (Aussage, Befund, Fundstelle, Fassung, Urteil). Nutzt `zotero-skill` und `literatursuche`. | zotero-skill |
| **notebooklm** | `/notebooklm` | Vollständiger API-Zugriff auf Google NotebookLM — Notebooks anlegen, Quellen hinzufügen, alle Artefakttypen generieren (inkl. Podcast), Formate herunterladen. Auch für Features, die die Web-UI nicht bietet. | Google-Konto |
| **excalidraw-diagram** | `/excalidraw-diagram` | Erstellt Excalidraw-Diagramme (Workflows, Architekturen, Konzepte). Datei-Pipeline läuft über `scripts/build_diagram.py`: kompakte Spec → fertiges `.excalidraw` mit gemessenen Textmaßen, auto-dimensionierten Boxen und gebundenen Labels — ein Verifikationsrender statt Korrektur-Loop. Live-Canvas via Excalidraw-MCP weiterhin möglich. | Canvas-Server für PNG-Render |

---

## Typischer Workflow

```
Rohmaterial (PDF, Notizen, RAG-Output)
        ↓
  /lecture-factory          ← Schreibt .qmd + baut Widgets in einem Zug
        ↓
  /accounting-qa            ← Optional: Berechnungen, Normen und Literatur prüfen
        ↓
  /marp-slides              ← Optional: Folien aus dem fertigen Kapitel
        ↓
  /moodle-questions         ← Optional: Prüfungsfragen für Moodle exportieren
```

---

## Moodle-Hinweise

### Klausur vs. Lernstandskontrolle

Der `/moodle-questions`-Skill erzeugt immer vollständiges Feedback im XML. Ob Studierende dieses Feedback sehen, wird nicht im XML, sondern in den **Moodle-Quiz-Einstellungen** unter *Überprüfungsoptionen* gesteuert:

| | Während der Klausur | Direkt danach | Später (Quiz offen) | Nach Abschluss |
|---|:---:|:---:|:---:|:---:|
| Punkte | ✗ | ✗ | ✗ | ✓ |
| Feedback | ✗ | ✗ | ✗ | ✓ |
| Richtige Antwort | ✗ | ✗ | ✗ | ✓ |

**Empfehlung für Klausuren:** Alle Häkchen auf „Nach Abschluss" setzen — Studierende sehen Feedback und Lösungen erst nachdem das Quiz vom Dozenten geschlossen wurde. So können die Fragen auch nach der Klausur als Lernmaterial genutzt werden.

Für **Lernstandskontrollen** (formativ) hingegen „Direkt danach" aktivieren, damit das Feedback sofort als Lernanlass wirkt.

---

## Neuen Skill hinzufügen

1. Ordner `plugins/<skill-name>/skills/<skill-name>/` anlegen
2. `SKILL.md` mit YAML-Frontmatter (`name`, `description`) und Skill-Logik schreiben
3. `plugins/<skill-name>/.claude-plugin/plugin.json` mit `name`, `version` (`1.0.0`) und `description` anlegen
4. Den Skill in `.claude-plugin/marketplace.json` unter `plugins` eintragen
5. `bash install.sh` ausführen

Versionen pflegt der Hook `.githooks/pre-commit`: Er hebt bei jedem Commit die Patch-Version der geänderten Plugins an und prüft alles mit `claude plugin validate`. claude.ai holt ein Update nur, wenn sich die Version bewegt.

---



---

## Abgleich mit claude.ai

Die Repos sind maßgeblich. thws-skills kommt über den Marketplace nach claude.ai (siehe Installation). Skills aus anderen, nicht als Marketplace eingerichteten Repos werden weiter von Hand hochgeladen (*Customize → Skills → Skill hochladen*, „Hochladen und ersetzen“ behält die Versionshistorie).

Die Claude-Desktop-App lädt auf claude.ai installierte Plugins auch in lokale Claude-Code-Sessions. Wer die Skills zusätzlich mit `install.sh` verlinkt, sieht sie deshalb doppelt (`name` und `name:name`). Abhilfe je Computer: die Plugin-Kopien in `~/.claude/settings.json` abschalten, auf claude.ai bleiben sie aktiv.

```json
"enabledPlugins": { "accounting-qa@inline": false, "arcade-games@inline": false }
```

Ein Eintrag je installiertem Plugin. Skills in `claude-ai-only.txt` (derzeit keine) verlinkt `install.sh` nicht, `skill-sync-check.py` vergleicht sie direkt mit dem Repo-Ordner.

`tools/skill-sync-check.py` vergleicht jeden Repo-Skill mit dem Stand auf claude.ai. Vergleichsbasis sind die Kopien, die die Claude-Desktop-App von deinen claude.ai-Skills und -Plugins anlegt. Für Skills, die dort fehlen, nimmt das Skript das Upload-Protokoll `~/.claude/skill-upload-log.json`, in dem der Stand jedes Skills beim letzten Hochladen steht. Gemeldet wird je Skill *gleich* bzw. *hochgeladen*, *Repo neuer* (hochladen), *claude.ai neuer* (ins Repo holen), *nur claude.ai* oder *Upload-Stand unbekannt*.

```bash
python3 tools/skill-sync-check.py                       # vollständiger Bericht
python3 tools/skill-sync-check.py --all                 # inkl. Skills, die nur lokal existieren
python3 tools/skill-sync-check.py --hook                # nur Handlungsbedarf (SessionStart-Hook)
python3 tools/skill-sync-check.py --package             # ZIPs nach ~/Downloads/skill-uploads-<Datum>/
python3 tools/skill-sync-check.py --mark-uploaded NAME  # nach dem Hochladen ins Protokoll eintragen
```

Ablauf mit Upload-Protokoll: `--package` packt alle Skills mit Handlungsbedarf aus dem letzten Commit, du lädst sie auf claude.ai hoch, danach trägt `--mark-uploaded NAME …` den Stand ein. Das Hochladen geht nur von Hand, Claude in Chrome darf die Customize-Seiten von claude.ai nicht bedienen.

Als SessionStart-Hook in `~/.claude/settings.json` meldet der Check Handlungsbedarf beim Start jeder Claude-Code-Session. Skills, die bewusst nicht abgeglichen werden, kommen zeilenweise in `~/.claude/skill-sync-ignore`.
