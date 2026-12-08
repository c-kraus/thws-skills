# PDF-Anhänge über die Web-API

Hintergrund zu `scripts/zotero.py attach`. Nur lesen, wenn der Upload von Hand nachgebaut
oder ein Fehler gesucht werden muss.

## Gespeicherter Anhang (`imported_file`), vier Schritte

1. **Anhang-Eintrag anlegen.** `POST /users/UID/items` mit
   `{"itemType": "attachment", "parentItem": KEY, "linkMode": "imported_file", "title": …,
   "filename": …, "contentType": "application/pdf"}`. Die Antwort nennt den Anhang-Key.
2. **Upload anmelden.** `POST /users/UID/items/ANHANG/file`, formularkodiert, mit `md5`,
   `filename`, `filesize`, `mtime` (Millisekunden) und dem Header `If-None-Match: *`.
   - Antwort `{"exists": 1}`: Die Datei liegt schon auf dem Server, fertig. Das ist normal.
   - Sonst kommen `url`, `contentType`, `prefix`, `suffix` und `uploadKey` zurück.
3. **Hochladen.** `POST` an `url` mit dem Körper `prefix + Dateibytes + suffix` und dem
   gelieferten `Content-Type`.
4. **Registrieren.** Noch einmal `POST /users/UID/items/ANHANG/file` mit `upload=<uploadKey>`
   und `If-None-Match: *`.

Stolperstein: Schickt man in Schritt 2 zusätzlich `params=1`, antwortet der Server mit einem
Feld `params` für einen Multipart-Upload und ohne `prefix` und `suffix`. Der Ablauf oben bricht
dann mit einem KeyError ab und es bleibt ein Anhang-Eintrag ohne Datei zurück. Also weglassen.

## Verknüpfte Datei (`linked_file`)

Hier gibt es keinen Upload. `POST /users/UID/items` mit `"linkMode": "linked_file"` und dem
absoluten Pfad in `"path"` genügt, die Datei muss dort schon liegen. Zotero synchronisiert nur
den Pfad, nicht die Datei.

Relative Pfade der Form `attachments:unterordner/datei.pdf` beziehen sich auf das in Zotero
eingestellte Basisverzeichnis. Das Skript löst sie über die Umgebungsvariable
`ZOTERO_LINKED_BASE` auf. Beim Nutzer sind die Pfade absolut.

## Attanger

Das Add-on Attanger verschiebt gespeicherte Anhänge nach dem Sync in
`<Basisordner>/<Name der Sammlung>/` und macht daraus verknüpfte Dateien. Der ursprüngliche
Anhang-Key verschwindet dabei, ein neuer entsteht. Liegt der Eintrag in einer neuen Sammlung,
legt Attanger auch den Ordner dafür an. Wer in einer Testsammlung hochlädt, findet danach
also einen Ordner mit deren Namen im Basisverzeichnis und sollte ihn wieder entfernen.

## Papierkorb

`PATCH /users/UID/items/KEY` mit `{"deleted": 1}` und `If-Unmodified-Since-Version`. Anhänge
und Notizen wandern mit dem Elterneintrag in den Papierkorb. Für Sammlungen
`PATCH /users/UID/collections/KEY` mit `{"deleted": true}`; die Einträge darin bleiben in der
Bibliothek. Gelöschte Einträge zeigt die Web-API nur mit `includeTrashed=1`.
