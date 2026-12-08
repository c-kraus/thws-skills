# Obsidian über MCP

Läuft in Obsidian das Plugin „MCP Connector" und ist es in Claude eingetragen, stehen Werkzeuge
mit dem Präfix `mcp__obsidian_<vault>__` bereit (beim Nutzer `mcp__obsidian_thws_wiki__`). Sie
fragen Obsidians eigenen Index ab und sind für Links, Eigenschaften und Suche schneller und
genauer als das Absuchen der Dateien.

## Prüfen und Rückfall

Einmal je Session `get_server_info` aufrufen. Antwortet der Server mit `status: ok`, die
Werkzeuge unten nutzen. Fehlen die Werkzeuge oder antwortet der Server nicht (Obsidian ist zu),
ohne Aufhebens auf den Dateiweg zurückfallen, der im Skill beschrieben ist. Das ist kein Fehler
und braucht keine Rückfrage, nur einen Halbsatz im Bericht.

Pfade sind relativ zum Vault und mit Endung: `wiki/Ethik/Verantwortung.md`.

## Arbeitsteilung

| Aufgabe | Weg |
|---|---|
| Suchen, Links, Waisen, Eigenschaften, Tags, Statuszahlen | MCP |
| Notiz dem Nutzer in Obsidian zeigen | MCP (`show_file_in_obsidian`) |
| Wiki-Seiten, Ideen, `index.md`, `log.md` schreiben | direkt in die Datei |
| Löschen, Umbenennen, Suchen-und-Ersetzen über viele Dateien | nur auf ausdrücklichen Auftrag |

Geschrieben wird weiter direkt in die Dateien: Das geht auch ohne laufendes Obsidian, und
lange Seiten mit Backslashes oder Formeln kommen unverändert an. Obsidian übernimmt die
Änderung von selbst. Die löschenden Werkzeuge des Servers gehören nicht zu den Abläufen dieses
Skills.

## Lint

- `find_broken_links` mit `scope: ["wiki"]` und hohem `limit` liefert alle unaufgelösten Links
  mit Quelle, Zeile und Ziel. Treffer aus `wiki/log.md`, `wiki/index.md` und `wiki/wiki-schema.md`
  getrennt behandeln: Im Log stehen historische Namen, im Schema Beispiele. Kaputte Links dort
  sind höchstens eine Info, keine Fehler.
  Die Ziele nach Häufigkeit zählen: Ein Ziel, das von drei oder mehr Seiten verlangt wird, ist
  die Warnung „Fehlende Seite", die übrigen sind der Fehler „Kaputter Wikilink".
- `find_orphaned_notes` mit `exclude_folders: ["raw", "ideen"]` liefert Seiten ohne eingehende
  Links. `index.md`, `log.md`, `wiki-schema.md` und Seiten mit anderem `type` als `wiki-page`
  herausnehmen.
- `list_property_values` mit `key: "type"` und `folder: "wiki"` zeigt, wie viele Seiten welchen
  Typ tragen. Die Differenz zur Zahl der Dateien sind die Seiten ohne Frontmatter.
- Der Abgleich mit `index.md` und die Prüfung der `[!norm]`-Callouts bleiben Dateiarbeit.

## Query

1. `search_vault_smart` mit der Frage als ganzem Satz, `filter: {includeFolders: ["wiki"]}`,
   `groupByFile: true`, `limit: 10`. Findet auch Seiten, die das Thema mit anderen Wörtern
   behandeln. Meldet der Server `index_building`, ist der semantische Index noch nicht fertig:
   dann ohne Warten mit Schritt 2 weitermachen und das im Bericht erwähnen.
2. `search_vault_simple` mit den Schlüsselbegriffen, deutsch und englisch, `scope: ["wiki"]`.
3. Für die zwei, drei besten Treffer `get_backlinks` und `get_outgoing_links`, um die
   Nachbarschaft zu sehen, bevor die Seiten gelesen werden.

Die Treffer ersetzen den Blick in `index.md` nicht, sie ergänzen ihn. Gelesen werden die
Seiten danach wie bisher vollständig.

## Status

`get_vault_overview` liefert Notizzahl, Verteilung auf die Ordner und die zuletzt geänderten
Dateien in einem Aufruf. Die Zahl der Ideen je Status kommt aus `list_property_values` mit
`key: "status"` und `folder: "ideen"`.

## Ideen

- Beim Festhalten: `search_vault_smart` mit dem Gedanken als Satz und `limit: 3` für die ein,
  zwei passenden Wiki-Seiten in der Bestätigung. Ist der Index nicht bereit, weglassen.
- Beim Sichten: `list_property_values` für den Überblick, die Tabelle selbst aus den Dateien.
- Beim Aufarbeiten und bei `ideen für: …`: semantische Suche über `wiki` und `ideen`.
- Nach dem Aufarbeiten die Idee mit `show_file_in_obsidian` öffnen, wenn der Nutzer sie sehen will.

## Ingest

Nach dem Schreiben eines Laufs `find_broken_links` mit `scope` auf die neuen und geänderten
Seiten. So fallen Tippfehler in Wikilinks sofort auf und nicht erst beim nächsten Lint.
