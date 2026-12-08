# Ideenablage

Der dritte Eingang des Wikis neben Zotero und `raw/`. Hier landet, was noch keine Quelle und
kein Konzept ist: ein Zeitungsartikel, der hängen blieb, eine Webseite, eine Podcast-Folge, ein
Gedankenblitz. Ziel ist, dass nichts verloren geht und dass sich die Ideen später für eine
Veranstaltung, einen Vortrag oder eine Arbeit wiederfinden lassen.

Ideen liegen in `[VAULT-ROOT]/ideen/`, neben `raw/` und `wiki/`, eine Markdown-Datei je Idee.
Sie sind keine Wiki-Seiten: Der Tiefenstandard gilt nicht, Lint und Index erfassen sie nicht.

## Datei

Dateiname: `JJJJ-MM-TT Kurztitel.md` (Datum des Festhaltens, Titel in wenigen Wörtern).

```markdown
---
type: idee
status: eingang            # eingang | aufbereitet | verwendet | verworfen
anlass: artikel            # artikel | webseite | podcast | gedanke | gespraech | vortrag | buch
quelle: "https://…"        # URL, oder "Podcast X, Folge Y, ca. Min. 23", oder leer
raw: "raw/dateiname.md"    # nur wenn der Text gesichert wurde
thema: [Ethik]             # Themaordner des Wikis, soweit passend
verwendung: []             # wofür gedacht: "Vorlesung KI-Ethik", "Vortrag IHK", "Paper Feedback"
created: JJJJ-MM-TT
updated: JJJJ-MM-TT
---

# Kurztitel

## Der Gedanke
Zwei bis fünf Sätze in den Worten des Nutzers. Was ist die Beobachtung, was daran ist interessant?

## Anlass
Was er gelesen oder gehört hat, mit Autor, Medium und Datum, soweit bekannt.

## Aufbereitung
(erst nach „idee aufarbeiten")

## Verwendet in
(Datum und Ort, sobald die Idee irgendwo eingeflossen ist)
```

## Festhalten (`idee: …`)

Schnell und ohne Rückfragen, der Nutzer ist gerade mit etwas anderem beschäftigt.

1. Ordner `ideen/` anlegen, falls er fehlt.
2. Den Gedanken in seinen Worten übernehmen, nicht glätten und nicht ausbauen. Kurztitel bilden.
3. Kommt eine URL mit: Seite abrufen und als Markdown nach `raw/` legen (derselbe Eingang wie der
   Web Clipper), in `raw:` verlinken. Gelingt das nicht (Paywall, Login), nur die URL notieren
   und das dazusagen. Bei Podcasts Sendung, Folge und ungefähre Stelle notieren; ein Transkript
   nur ablegen, wenn es frei verfügbar ist.
4. `thema:` setzen, wenn es offensichtlich ist. `verwendung:` nur füllen, wenn der Nutzer es sagt.
5. Mit einer Zeile bestätigen: Dateiname und, falls vorhanden, ein oder zwei Wiki-Seiten, die
   dazu passen (ein schneller Blick in `index.md`, keine Recherche).

Mehrere Ideen in einer Nachricht ergeben mehrere Dateien. Kein Eintrag in `log.md`, das Log
gehört den Ingests.

## Sichten (`ideen sichten`)

Alle Dateien in `ideen/` lesen und als Tabelle zeigen, sortiert nach Status und Alter:
Datum, Kurztitel, Anlass, Thema, Verwendung. Den Eingang zuerst. Dazu ein Satz, was auffällt
(drei Ideen zum selben Thema, eine liegt seit Monaten). Nichts schreiben.

Danach fragen, welche er aufarbeiten, liegen lassen oder verwerfen will. Verwerfen heißt
`status: verworfen` mit einem Satz Begründung; Dateien werden nicht gelöscht.

## Aufarbeiten (`idee aufarbeiten: …`)

Aus der Notiz wird etwas, womit sich arbeiten lässt. Das geschieht im Gespräch.

1. Idee und, falls vorhanden, die `raw/`-Datei vollständig lesen.
2. Den Kern in einem Satz vorschlagen und vom Nutzer bestätigen oder korrigieren lassen.
3. Bestand prüfen: `query wiki` zum Thema, dazu die anderen Ideen. Was weiß das Wiki schon, wo
   widerspricht oder ergänzt die Idee? Verwandte Seiten und Ideen als `[[Wikilinks]]` eintragen.
4. Einordnen, wozu sie taugt: Einstieg oder Beispiel für eine Lehrveranstaltung, These für einen
   Vortrag, Forschungsfrage für eine Arbeit. Bei einer Forschungsfrage sie einmal scharf fassen
   (wer, was, im Vergleich wozu, woran gemessen).
5. Sagen, was an Belegen fehlt. Braucht die Idee Literatur, die Suche über `literatursuche`
   anbieten. Ist die gesicherte Quelle selbst substanziell, `ingest raw/…` anbieten. Beides
   erst nach einem Ja.
6. Abschnitt „Aufbereitung" schreiben: Kern, Bezug zum Bestand, mögliche Verwendung, offene
   Belege, nächster Schritt. `status: aufbereitet`, `verwendung:` und `updated:` setzen.

Wird aus der Idee ein Projekt mit eigenem Repo, bleibt die Idee hier liegen und verweist
darauf; Text, Belegtabelle und Daten gehören ins Projekt.

## Wiederfinden (`ideen für: …`)

Zu einer Veranstaltung, einem Vortrag oder einem Thema alle passenden Ideen heraussuchen: über
`verwendung:`, `thema:` und eine Textsuche in `ideen/`. Aufbereitete zuerst, dann der Eingang.
Je Idee Kern und Anlass in einem Satz. Auch `lecture-factory` und `query wiki` dürfen `ideen/`
als Fundgrube für Einstiege und Beispiele lesen, zitieren aber die Quelle der Idee, nicht die Idee.

## Verwendet

Fließt eine Idee irgendwo ein, unter „Verwendet in" Datum und Ort eintragen und
`status: verwendet` setzen. Eine Idee darf mehrfach verwendet werden.
