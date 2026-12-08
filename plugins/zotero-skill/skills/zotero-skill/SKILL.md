---
name: zotero-skill
description: |
  Arbeitet mit der EIGENEN Zotero-Bibliothek: lesen über die lokale API (localhost:23119), schreiben über die Zotero Web API.
  Verwenden, sobald der Nutzer Zotero erwähnt oder etwas in seiner Bibliothek suchen, lesen, anlegen oder aufräumen will:
  Einträge und Sammlungen suchen, Metadaten und Abstract holen, BibTeX oder Zitate exportieren, Einträge und Sammlungen anlegen
  (mit Dublettenprüfung per DOI und Titel), PDFs anhängen, das PDF eines Eintrags finden und lesen (verknüpfte Datei oder Zotero-Storage),
  Einträge in den Papierkorb legen, Liste der PDFs erstellen, die der Nutzer selbst beschaffen muss.
  Trigger: „suche in Zotero", „welche Papers habe ich in Zotero zu X", „hol mir die Quelle aus Zotero", „exportiere als BibTeX",
  „füge das zu Zotero hinzu", „leg eine Sammlung an", „häng das PDF an", „wo liegt das PDF zu X", „lies das Paper aus Zotero",
  „welche PDFs fehlen in der Sammlung", „räum die Dubletten auf", „search my library", „add to Zotero", „attach the PDF".
  NICHT für: neue Literatur im wissenschaftlichen Web suchen (→ literatursuche), Aussagen eines Textes an den Quellen prüfen
  (→ beleg-check), Quellen ins Wiki aufnehmen (→ thws-wiki).
---

# Zotero-Skill

Lesen läuft lokal und ohne Zugangsdaten, Schreiben läuft über die Web-API. Die lokale API
kann nicht schreiben (POST, PATCH, DELETE geben 400 oder 501), das nicht erneut versuchen.

Für alle Standardabläufe gibt es ein Skript ohne Fremdabhängigkeiten:

```bash
python3 ~/.claude/skills/zotero-skill/scripts/zotero.py <befehl>
```

## Drei Regeln, die immer gelten

1. **Zugangsdaten nur aus der Umgebung.** `ZOTERO_API_KEY` und `ZOTERO_USER_ID` stehen nie in
   Dateien, Skripten oder Commits. Oft kennt sie nur die interaktive Shell des Nutzers. Schreibende
   Befehle deshalb so starten:
   ```bash
   zsh -ic 'python3 ~/.claude/skills/zotero-skill/scripts/zotero.py status'
   ```
   Eigener Python-Code gehört in eine Datei im Scratchpad und wird mit `zsh -ic 'python3 datei.py'`
   gestartet. Inline-Python mit verschachtelten Anführungszeichen scheitert in `zsh -ic`.
2. **Nichts endgültig löschen.** Weg heißt Papierkorb (`trash`), der Nutzer kann alles
   wiederherstellen. Ein hartes DELETE führt der Skill nicht aus.
3. **Einträge des Nutzers nicht ohne Rückfrage anfassen.** Das Skript protokolliert, was es selbst
   angelegt hat (`~/.claude/zotero-skill/created.jsonl`). `trash` verschiebt nur diese Einträge und nur,
   wenn sie keine Anhänge oder Notizen haben. Alles andere erst nach einem ausdrücklichen Ja des
   Nutzers, dann mit `--user-confirmed` bzw. `--with-children`. Auch Metadaten bestehender Einträge
   ändern oder sie in andere Sammlungen legen ist eine Rückfrage wert.

## Befehle

| Aufgabe | Befehl | API |
|---|---|---|
| Erreichbarkeit prüfen | `status` | beide |
| Bibliothek durchsuchen | `search "begriff" [--fulltext] [--limit N]` | lokal |
| Metadaten, Abstract, PDF-Pfade | `item KEY` | lokal |
| Sammlungsbaum mit Keys | `collections` | lokal |
| Einträge einer Sammlung | `coll-items COLLKEY` | lokal |
| PDF finden und lesen | `pdf KEY [--text] [--pages 3-5]` | lokal |
| Dublette suchen | `dupes --doi DOI --title "Titel"` | lokal |
| Einträge anlegen | `create datei.json [--collection K] [--dry-run]` | Web |
| Sammlung anlegen | `new-collection "Name" [--parent K]` | Web |
| PDF anhängen | `attach KEY datei.pdf [--linked-dir ORDNER] [--name N]` | Web |
| Fehlende PDFs auflisten | `missing COLLKEY [--dir ORDNER]` | lokal |
| Eintrag in den Papierkorb | `trash KEY…` | Web |
| Sammlung in den Papierkorb | `trash-collection COLLKEY` | Web |

BibTeX-Export, formatierte Zitate, Annotationen, Metadaten ändern, Connector-API und
Better BibTeX stehen als Rohaufrufe in `references/api-rohaufrufe.md`. Nur lesen, wenn gebraucht.

## Einträge anlegen: erst Dubletten prüfen

Der Nutzer legt Quellen oft parallel selbst an. Deshalb nie blind anlegen. `create` lädt einmal
alle Einträge der Bibliothek und überspringt alles, was per DOI (normalisiert, auch aus `extra`
und der URL) oder per Titel (ohne Groß-/Kleinschreibung und Satzzeichen) schon da ist. Es meldet
den vorhandenen Key und dessen Sammlungen.

Die Eingabedatei ist ein JSON-Array im Zotero-Format und liegt im Scratchpad:

```json
[{"itemType": "journalArticle", "title": "…",
  "creators": [{"creatorType": "author", "firstName": "…", "lastName": "…"}],
  "date": "2024", "DOI": "10.…", "publicationTitle": "…"}]
```

Metadaten kommen aus einer API-Antwort (Crossref, OpenAlex), nie aus dem Gedächtnis. Weichen
die Dienste voneinander ab, etwa beim Erscheinungsjahr, gilt die Angabe im Paper selbst, danach
Crossref. Preprints bekommen `itemType: preprint`, nicht `journalArticle`.

Meldet `create` eine Dublette, dem Nutzer den vorhandenen Eintrag nennen und fragen, ob er in die
Zielsammlung soll. Nicht stillschweigend selbst hineinlegen und keinen zweiten Eintrag erzwingen.

## PDFs: verknüpft oder im Storage

Ein Anhang liegt je nach `linkMode` woanders. `pdf KEY` löst beides auf und sagt, ob die Datei
wirklich auf der Platte liegt:

- `linked_file`: absoluter Pfad in `data.path`. So legt der Nutzer seine PDFs ab, unter iCloud in
  `01_THWS/02_Forschung/Zoteroverzeichnis/<Sammlung>/`. Bei „FEHLT" ist die Datei oft nur noch
  nicht aus iCloud geladen.
- `imported_file` und `imported_url`: `~/Zotero/storage/<Anhang-Key>/<Dateiname>`.

`pdf KEY --text` gibt den Text über `pdftotext -layout` aus, mit `--pages` seitenweise. Für
Tabellen, Abbildungen und gescannte PDFs die Datei mit dem Read-Tool öffnen.

## PDF anhängen

```bash
zsh -ic 'python3 ~/.claude/skills/zotero-skill/scripts/zotero.py attach KEY /pfad/datei.pdf'
```

Das lädt die Datei als gespeicherten Anhang hoch. Beim Nutzer läuft das Add-on Attanger: Sobald
Zotero synchronisiert, verschiebt es die Datei von selbst in den verknüpften Ordner der Sammlung
und benennt sie um. Der Upload ist also der richtige Weg, auch wenn am Ende eine verknüpfte
Datei herauskommt. Der Anhang-Key ändert sich dabei, danach also `pdf KEY` über den Eintrag
aufrufen statt sich den Anhang-Key zu merken.

`--linked-dir ORDNER` kopiert die Datei stattdessen direkt in den Ordner und trägt nur den Pfad ein.
Das ist für den Fall gedacht, dass Zotero gerade nicht läuft oder Attanger nicht eingerichtet ist.

Das Skript prüft, dass es wirklich ein PDF ist (Paywalls liefern gern HTML), und hängt dieselbe
Datei kein zweites Mal an. Die Antwort „exists" des Servers ist normal und heißt, dass die Datei
dort schon lag. Was hinter dem Upload steckt, steht in `references/pdf-anhaenge.md`.

## PDFs, die der Nutzer selbst holen muss

Frei verfügbare Volltexte beschafft `literatursuche` (Unpaywall, arXiv). Hinter Paywalls von
Verlagen wie PNAS, Springer oder Elsevier nicht herumprobieren. Stattdessen:

```bash
python3 ~/.claude/skills/zotero-skill/scripts/zotero.py missing COLLKEY --dir "<Ordner der Sammlung>"
```

Das ergibt eine Tabelle aller Einträge ohne lesbares PDF mit DOI-Link, vorgeschlagenem Dateinamen
und Zielordner. Die Tabelle dem Nutzer vollständig zeigen. Legt er die Dateien ab, hängt `attach`
sie an.

## Nach dem Schreiben: Sync abwarten

Was über die Web-API entsteht, sieht die lokale API erst nach dem nächsten Sync von Zotero, meist
nach wenigen Sekunden. Meldet ein lesender Befehl „lokal nicht gefunden", kurz warten und
wiederholen. `attach` und `trash` fragen deshalb direkt die Web-API.

## Ausgabe an den Nutzer

Treffer als knappe Liste mit Titel, Autoren, Jahr, Key und DOI. Keys immer nennen, damit er darauf
Bezug nehmen kann. Nach Schreibvorgängen sagen, was angelegt, was übersprungen und was in den
Papierkorb gelegt wurde.

## Fehler

| Meldung | Ursache | Abhilfe |
|---|---|---|
| Lokale API nicht erreichbar | Zotero läuft nicht | Zotero starten |
| Zugangsdaten fehlen | Variablen nur in der interaktiven Shell | Aufruf über `zsh -ic '…'` |
| HTTP 403 der Web-API | Schlüssel ohne Schreibrecht | Nutzer prüft zotero.org/settings/keys |
| HTTP 412 | Eintrag wurde zwischenzeitlich geändert | Befehl wiederholen |
| lokal nicht gefunden | noch nicht synchronisiert | kurz warten |
| `pdf` meldet FEHLT | Datei nicht aus iCloud geladen oder verschoben | Nutzer fragen, nicht raten |
