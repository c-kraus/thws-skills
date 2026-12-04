# Serie: Videos für ein ganzes Buch oder Kapitel

Erfahrungen aus BUA1 (Financial Accounting, 2026-12): 82 Videos in fünf Runden, je Kapitel 3–4 Erklärvideos und je Übungsaufgabe ein Lösungsvideo. Was für ein einzelnes Video in SKILL.md steht, gilt weiter; hier steht, was bei vielen Videos dazukommt.

## 1. Landkarte (vor jeder Produktion)

Eine Datei `<Kursordner>/_landkarte.md` mit je Kapitel einer Tabelle: Kürzel (`05a`, `L05-1`), Titel, Format, Platz im Kapitel, Lernziele, Inhalt in einem Satz. Die Lehrperson streicht und ergänzt einmal, dann wird kapitelweise produziert.

1. `_curriculum.md` lesen: Kapitel, Lernziele, Leitfragen.
2. Überschriften der Kapitel (`^##`, `^###`) und Tutorien (`## Exercise`, `#### Task`) per grep holen, nicht ganze Dateien lesen.
3. **Bestand prüfen:** Moodle-Kursseite und Arbeitsordner nach vorhandenen Videos durchsuchen. Sonst plant man Dubletten.
4. Je Kapitel 3–4 Kernstellen. Kriterien:
   - ein Schwellenbegriff: ist er verstanden, fällt der Rest leichter;
   - ein typischer Fehler;
   - eine Dynamik oder Rechnung, die der Text schlecht zeigt.
   Die Formate innerhalb eines Kapitels mischen.
5. Den Platz jedes Videos an einer konkreten Überschrift festmachen: „vor“ (Einstieg) oder „nach“ (Abschluss).
6. Lösungsvideos: in der Regel eins pro Exercise. Rechenlastige Aufgaben teilen, Multiple Choice und Verständnisfragen als Fehlersuche bündeln.
7. **Vor der Produktion klären** (Pflichtteil der Landkarte): Passt das Kapitel zu den Lernzielen? Sind die Beispielzahlen einheitlich (eine Maschine für alle Methoden statt drei)? Ist die Gliederung die übliche? Kapitel-Fixes kommen **vor** die Storyboards, sonst passt das Video nicht zum Buch.
8. Reihenfolge: Läuft das Semester, in Kursreihenfolge ab der aktuellen Unit. Sonst Schwellenbegriffe zuerst.

## 2. Storyboards als Serie

- Ein Generator je Kapitel (`_storyboards_chN.py`) schreibt alle Storyboards. Er braucht `if __name__ == "__main__":`. Sonst schreibt jedes Skript, das ihn importiert (etwa um die Szenenliste zu lesen), die `storyboard.md` neu, und angehängte `## Result`-Abschnitte gehen verloren.
- **Kein `|` in Tabellenzellen** (Bild, Animation, Sprechtext). Ein `|` zerbricht die Markdown-Tabelle und jedes Skript, das sie liest. Ersatz: `ǀ` (U+01C0) oder ausschreiben.
- **Fachliche QA** von einem unabhängigen Subagenten mit `accounting-qa` (bzw. der passenden QA) über alle Storyboards eines Kapitels zusammen. In jeder BUA1-Runde fand sie wenig Rechenfehler und viele Ungenauigkeiten: Begriff nicht eingeführt, veraltete Normformulierung, Zahl aus der falschen Teilaufgabe, Widerspruch zwischen zwei Szenen. Fast jedes Mal fand sie auch Fehler im **Kapitel oder Tutorium selbst**. Diese als eigene Liste melden und mit Freigabe im Buch korrigieren, getrennt von den Videos.
- Die „Next:“-Sätze am Videoende gegen die tatsächliche Reihenfolge im Kapitel lesen. In BUA1 waren zwei Videos in umgekehrter Reihenfolge platziert.
- **Stil:**
  - Lösungsvideos im normalen THWS-Stil (`rechenweg.html`, `engine.css`), mit der Kopfzeile „Tutorial N · Exercise M · Solution“.
  - Die Papieroptik nur für Erklärvideos in Essay, Konzept oder Abwägung.
  - Lösungsvideos werden kurz (1:10–2:00), Erklärvideos 1:40–2:15.

## 3. Arbeitsteilung mit Subagenten

| Schritt | wer |
|---|---|
| Storyboards, QA, Animation (HTML, `capture.py check` und `clips`) | Subagenten, je 3–6 Videos, parallel |
| `create_asset_upload_batch`, Upload, `complete_asset_batch`, `create_video_from_studio` | **nur die Hauptsession**. Subagenten wurden dafür vom Berechtigungs-Klassifikator blockiert. |
| `get_video`, Download, `finish.py`, Nextcloud, `## Result` im Storyboard | Subagenten |

- Jeder Subagent bekommt einen Brief als Datei im Kursordner (`_tools/ANIM_BRIEF.md`, `_tools/RENDER_BRIEF.md`) mit harten Regeln:
  - kein HeyGen-Tool außer den genannten;
  - je Video genau ein Render, kein Neu-Rendern;
  - nichts committen;
  - keine IDs aus dem Ordner tragen.
- Als Vorbild nennt der Brief je Format ein fertiges Video aus einer früheren Runde.
- Während die Erklärvideos noch animiert werden, lassen sich die fertigen Lösungsvideos schon hochladen und rendern. Das spart Wartezeit.

## 4. Upload für viele Videos: `scripts/batch.py`

Ein Batch für alle fertigen Clips eines Kapitels statt einer pro Video:

```bash
cd ~/Movies/THWS-Videos/<Kurs>
python3 -I <skill>/scripts/batch.py files 05a-… 05b-… L05-1-…   # -> "files" für create_asset_upload_batch
# Antwort kompakt sichern: TEMPLATE.txt = erste upload_url wörtlich, LINES.txt = "<asset_id> <signature>" je Eintrag
python3 -I <skill>/scripts/batch.py expand _tools/TEMPLATE.txt _tools/batch_N.txt <batch_id> _tools/batch_N.json
python3 -I <skill>/scripts/batch.py upload _tools/batch_N.json 05a-… 05b-… L05-1-…
```

- Dann `complete_asset_batch` und `get_asset_batch`, bis **alle** Einträge `completed` sind. Wer vorher rendert, bekommt 400 „asset not found“; das kostet nichts, aber eine Runde.
- Ein Tippfehler in einer Signatur fällt erst beim Upload als 403 auf. Dann einen Batch mit nur dieser Datei anfordern, sie einzeln hochladen und die neue `asset_id` in `clips/assets.json` des Videos eintragen.
- `TEMPLATE.txt` enthält kontobezogene Pfadteile: Sie bleibt im Kursordner und kommt in kein Repo.

## 5. Rendern und Fertigstellen

- Pläne mit einem kleinen Skript je Runde aus den Storyboards bauen (`_make_plans_chN.py`). Dann `studio.py plan.json` je Video und die Warnungen lesen.
- Render-Log `_render_chN.txt`: je Zeile `<slug> <video_id>`, sofort nach jedem `create_video_from_studio`.
- **Rendert HeyGen nicht** (`VIDEO_RENDER_FAILED`, z. B. „Failed to download edit …“), liegt das meist an HeyGen. Ein zweiter Render mit demselben Plan lief in BUA1 durch. Das ist ein neuer Render, also nur im freigegebenen Budget, und im Log vermerken.
- `finish.py --plan plan.json` kennzeichnet alle Avatar-Szenen, auch Gast-Avatare im Dialog. Zur Endkontrolle beide Bögen ansehen:
  - `*.ends.png`: Ist jede Animation fertig?
  - `*.sheet.png`: Steht der Hinweis nur auf dem Avatar?
- Nextcloud: Erklärvideos nach `<Kurs>/Konzepte`, Lösungsvideos nach `<Kurs>/Übungen`. Direktlinks antworten mit 303; zum Prüfen `curl -sIL`. Verschieben per WebDAV behält den öffentlichen Link.
- Kosten: 4,0–4,4 Credits pro Minute (Avatar 6 Turbo, 1080p), also ≈ 7–9 Credits pro Video. Am Ende `get_account_info` und die Differenz nennen.

## 6. Einbetten ins Buch

- Erklärvideos stehen an der Stelle laut Landkarte. Lösungsvideos sammelt die Tutorials-Seite unter „Solution videos: Tutorial N“; das Kapitelende verlinkt dorthin.
- Muster (Quarto):

  ````markdown
  ::: {.video}
  **▶ Video (m:ss): Titel** — ein Satz Inhalt.

  ```{=html}
  <video data-external="1" controls preload="metadata" style="width:100%;border-radius:6px" src="https://…/s/<token>/download/<datei>.mp4"></video>
  <p style="margin:4px 0 1.2em"><small>AI-generated avatar and voice · content by <Name></small></p>
  ```
  :::
  ````

- Ein Einbettungsskript je Runde liest Länge und Link aus dem `## Result`-Abschnitt jedes Storyboards und fügt die Blöcke vor bzw. nach den Ankerüberschriften ein. Es muss idempotent sein: Ist der Block schon da, bleibt er.
- Danach die geänderten Kapitel rendern und die `<video`-Tags zählen.
- Öffentliche Nextcloud-Links im Buch-Repo nur nach ausdrücklicher Entscheidung der Lehrperson.

## 7. Nachhalten

- Je Kursordner pflegen:
  - `video_ids.txt` (Slug, Video-ID);
  - `_links_chN.txt` (Slug, Nextcloud-Link, Länge);
  - in `_landkarte.md` ✓ hinter fertigen Kapiteln.
- Eine Notizdatei je Serie hält fest, was schiefging und was sich bewährt hat. Daraus wird der Skill gepflegt.
