---
name: beleg-check
description: |
  Prüft, ob die Quellen eines Textes tragen, was der Text über sie behauptet. Geht Aussage für Aussage durch einen Antrag,
  ein Paper, ein Kapitel oder ein Vortragsmanuskript, liest die zitierte Stelle im Volltext nach und schreibt eine Belegtabelle
  ins Projekt-Repo: Aussage im Text, Befund in der Quelle mit Fundstelle, geprüfte Fassung (Preprint oder Verlagsfassung), Urteil,
  Vorschlag. Führt bei Bedarf den ganzen Weg vom Text zur belegten Aussage: Quellen sammeln, in Zotero ablegen, PDFs beschaffen,
  prüfen, Tabelle schreiben.
  Trigger: „prüf die Quellen im Antrag", „stimmen meine Belege", „trägt die Quelle die Aussage", „Aussagen am Volltext prüfen",
  „Belegtabelle", „Quellencheck fürs Paper", „steht das wirklich so bei X", „prüf die Zitate in Kapitel 2", „fact-check my citations",
  „verify the claims against the sources".
  NICHT für: neue Literatur zu einem Thema finden (→ literatursuche), reine Zotero-Verwaltung (→ zotero-skill), Zahlen und Normen
  in Rechnungswesen-Lehrmaterial nachrechnen (→ accounting-qa), Quellen ins Wiki aufnehmen (→ thws-wiki).
---

# Beleg-Check

Ein Text behauptet etwas und nennt dafür eine Quelle. Dieser Skill liest nach, ob die Quelle das
hergibt, und hält das Ergebnis so fest, dass es jemand anderes nachprüfen kann. Das Ergebnis ist
eine Datei im Projekt, die Belegtabelle. Suchen, Ablegen und Lesen erledigen die Nachbar-Skills:

| Station | Wer |
|---|---|
| Fehlende Quellen finden, Metadaten und OA-Volltext holen | `literatursuche` |
| Sammlung, Einträge, PDFs, Liste fehlender PDFs | `zotero-skill` (`scripts/zotero.py`) |
| Aussagen prüfen, Belegtabelle schreiben | dieser Skill |
| Gewonnenes Wissen dauerhaft ablegen | `thws-wiki` (nur auf Wunsch) |

## Grundsätze

- **Nur der Volltext zählt.** Ein Abstract, eine Zusammenfassung oder das eigene Wissen über ein
  Paper ist kein Beleg. Liegt kein Volltext vor, lautet das Urteil „ungeprüft", nie „trägt".
- **Die Fundstelle gehört dazu.** Seite, Tabelle, Abbildung oder Abschnitt. Ohne Fundstelle ist die
  Prüfung nicht nachvollziehbar und gilt als nicht gemacht.
- **Die Fassung festhalten.** Preprint und Verlagsfassung unterscheiden sich öfter als gedacht, bei
  Stichprobe, Effektgrößen und manchmal im Ergebnis. Notieren, welche Fassung gelesen wurde und
  welche der Text zitiert. Passen sie nicht zusammen, steht das in der Tabelle.
- **Den Text nicht ungefragt ändern.** Der Skill schlägt Formulierungen vor. In den Text schreibt
  er erst, wenn der Nutzer das will.
- **Lieber streng.** Im Zweifel „trägt eingeschränkt" mit Begründung statt eines großzügigen „trägt".

## Ablauf

### 1. Aussagen einsammeln

Den Text lesen und jede Stelle herausziehen, die eine Quelle nennt oder eine belegbedürftige
Tatsache behauptet (Zahlen, Studienergebnisse, „Studien zeigen", Zuschreibungen an Autoren).
Je Stelle: Fundort im Text, Aussage im Wortlaut, zitierte Quelle. Aussagen ohne Quelle gesondert
sammeln. Dem Nutzer die Liste kurz zeigen, bevor es weitergeht, damit er streichen oder ergänzen kann.
Bei mehr als etwa 25 Aussagen fragen, ob alles oder zuerst ein Abschnitt geprüft werden soll.

### 2. Quellen und Volltexte bereitstellen

Je zitierter Quelle mit `zotero.py dupes --doi … --title …` nachsehen, ob sie in Zotero liegt, und
mit `zotero.py pdf KEY` klären, ob ein lesbares PDF dranhängt. Für das Projekt gibt es in der Regel
eine eigene Sammlung; fehlt sie, den Nutzer nach Name und Ort fragen.

Was fehlt, läuft über die Nachbar-Skills: Metadaten aus Crossref oder OpenAlex, Anlegen mit
`zotero.py create`, frei verfügbarer Volltext über `literatursuche`, anhängen mit `zotero.py attach`.
Was hinter einer Paywall liegt, kommt in die Liste aus `zotero.py missing COLLKEY --dir …`. Diese
Liste dem Nutzer zeigen und mit den prüfbaren Quellen schon anfangen.

Metadaten nebenbei abgleichen. Weichen Zotero, Crossref, OpenAlex und das Paper voneinander ab
(Jahr, Band, Schreibweise der Namen), gilt das Paper, und die Abweichung kommt in die Tabelle.

### 3. Am Volltext prüfen

Je Aussage die Stelle im PDF suchen. `zotero.py pdf KEY --text` liefert den Text zum Durchsuchen;
Tabellen, Abbildungen und Zahlen danach im PDF selbst mit dem Read-Tool ansehen, weil die
Textextraktion Spalten und Vorzeichen verrutschen lässt. Vom Abstract zur Stelle im Ergebnisteil
gehen, nicht beim Abstract stehen bleiben.

Typische Befunde, auf die zu achten ist:

- Die Zahl stimmt, gilt aber nur für eine Teilgruppe oder eine von mehreren Bedingungen.
- Der Text macht aus einem Zusammenhang eine Ursache oder aus „in dieser Studie" ein „generell".
- Die Quelle berichtet selbst nur, was eine dritte Arbeit gefunden hat. Dann die Primärquelle nennen.
- Die Aussage stammt aus der Diskussion oder dem Ausblick, nicht aus den Ergebnissen.
- Der Text zitiert die Verlagsfassung, gelesen wurde ein Preprint mit anderen Zahlen.
- Die Quelle sagt zum Thema gar nichts; die Zuordnung ist verrutscht.

Urteile: **trägt** · **trägt eingeschränkt** (mit Begründung) · **trägt nicht** · **ungeprüft**
(kein Volltext oder Stelle nicht gefunden).

Bei vielen Quellen lohnt es, je Quelle einen Subagenten lesen zu lassen. Er bekommt die Aussagen
im Wortlaut und den PDF-Pfad, nicht die erwartete Antwort, und liefert Befund, Fundstelle und Fassung.

### 4. Belegtabelle schreiben

Vorlage: `references/belegtabelle-vorlage.md`. Ablage im Projekt-Repo neben dem geprüften Text,
üblich `belege/belegtabelle.md`; gibt es schon eine, wird sie fortgeschrieben, nicht ersetzt. Im
Kopf stehen Datum, geprüfte Datei mit Commit und die Zotero-Sammlung. Wörtliche Zitate aus den
Quellen kurz halten, den Befund sonst in eigenen Worten wiedergeben.

Ist der Ordner ein Git-Repo mit Remote, die Tabelle committen und pushen.

### 5. Bericht

Dem Nutzer erzählend und knapp sagen, wie viele Aussagen geprüft wurden und wie sie ausfielen,
dann jede Aussage nennen, die nicht oder nur eingeschränkt trägt, mit Fundstelle und Vorschlag.
Zum Schluss, was ungeprüft blieb und welche PDFs er selbst holen muss. Auf Wunsch die
Vorschläge in den Text einarbeiten oder die gelesenen Quellen mit `ingest @citekey` ins Wiki geben.

## Wiederholte Prüfung

Ändert sich der Text, nur die neuen oder geänderten Aussagen prüfen und die Tabelle ergänzen.
Der Commit im Kopf der Tabelle zeigt, gegen welchen Stand zuletzt geprüft wurde;
`git diff <commit> -- <datei>` zeigt, was dazukam.
