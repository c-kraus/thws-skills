# Dubletten vermeiden, finden, zusammenführen

Dubletten entstehen fast immer im Sammellauf: derselbe Begriff unter deutschem und englischem
Namen, dieselbe Quelle ein zweites Mal unter ihrem Dateinamen. Die Regel „eine Seite pro Begriff"
reicht dagegen nicht, sie braucht einen Prüfschritt mit Ergebnis. Dafür gibt es
`scripts/wiki_check.py` (nur lesend, Standardbibliothek). `WIKI` ist der Wiki-Ordner mit `index.md`.

## 1. Vor dem Anlegen prüfen

**Wiki-Seite.** Den geplanten Namen und seine Übersetzung prüfen, bevor die Seite geschrieben wird:

```bash
python3 scripts/wiki_check.py "WIKI" name "Bilanz" "Balance Sheet"
```

Geprüft wird gegen Seitennamen, Seitennamen ohne Klammerzusatz und alle `aliases:`, ohne
Groß-/Kleinschreibung, Umlaute und Satzzeichen. `TREFFER` heißt: die genannte Seite erweitern,
keine neue anlegen. `frei` heißt: anlegen und den Fremdterm gleich als Alias eintragen.

**Quellenseite.** Vor dem Anlegen einer Seite in `sources/` prüfen, ob die Quelle schon eine hat:

```bash
python3 scripts/wiki_check.py "WIKI" source "dateiname.md" "Titel der Quelle"
```

Geprüft wird gegen die `quellen:`-Felder und Namen aller Quellenseiten. Bei `TREFFER` die
vorhandene Quellenseite ergänzen und die Wiki-Seiten darauf verweisen lassen.

Eine Quellenseite heißt nach Titel und Urheber (`Famine, Affluence, and Morality (Singer 1972)`),
nie nach dem rohen Dateinamen (`singer1972`, `module1-topic2-…`, `compute`). Im `quellen:`-Feld
einer Wiki-Seite steht der Name der Quellenseite oder ein `@citekey`, nicht der Dateiname. Titel
mit Komma bleiben ein Eintrag in Anführungszeichen und zerfallen nicht in mehrere.

**Standard ohne Schwerpunkt.** Bekommt ein Standard nur eine Orientierungsseite, genügt die
Standard-Seite (`IAS 41`). Eine zweite Kurzseite zum Fachkonzept (`Biologische Vermögenswerte
IAS 41`) mit demselben Inhalt ist eine Dublette. Das Konzept wird Alias der Standard-Seite.

## 2. Im Sammellauf

Die Prüfung aus Abschnitt 1 läuft für **jede** geplante Seite und jede Quelle gegen den Bestand,
nicht nur für die Kandidaten des Laufs untereinander. Der Abschlussbericht weist das Ergebnis aus:

```
→ geprüft: N geplante Seiten, N Quellen
→ neu angelegt: N Seiten · in bestehende eingearbeitet: N · Quellen schon vorhanden: N
```

Fehlt diese Zeile, ist die Prüfung nicht gelaufen.

## 3. Dubletten finden (`dubletten suchen`)

```bash
python3 scripts/wiki_check.py "WIKI" similar            # Wiki-Seiten, ähnlichste zuerst
python3 scripts/wiki_check.py "WIKI" similar --sources  # Quellenseiten
```

Die Liste ist ein Hinweis, kein Urteil. Die Ähnlichkeit misst gemeinsamen Wortschatz, deshalb
stehen dort auch gewollte Paare. Keine Dubletten sind:

- Standard und Fachkonzept mit eigenem Gehalt (`IFRS 2` / `Aktienbasierte Vergütung (IFRS 2)`)
- Person oder Institution und ihr Konzept (`Shalom Schwartz` / `Schwartz-Wertekreis`)
- Theorie und Methode (`Moderne Portfoliotheorie` / `Mean-Variance-Optimierung`)
- Oberbegriff und Detailseite, die im Text als solche benannt ist („Ausführlich: …")

Eine Dublette liegt vor, wenn beide Seiten denselben Gegenstand definieren und sich in Quelle
und Gliederung weitgehend decken. Bei jedem Kandidaten beide Seiten lesen, nicht nur die Titel.
Dem Nutzer die Paare mit Urteil und vorgeschlagenem Namen vorlegen, bevor etwas zusammengeführt
wird, außer er hat das Zusammenführen ausdrücklich mit beauftragt.

## 4. Zusammenführen (`dubletten zusammenführen: A + B`)

1. **Sichern.** Beide Dateien bleiben bis zum Schluss erhalten.
2. **Name wählen.** Deutsch primär, außer der Begriff ist im Deutschen englisch geläufig. Trifft
   keiner der beiden Namen den Begriff, einen dritten wählen und es begründen.
3. **Seite bauen.** Grundlage ist die Seite, die schon in der Vorlage steht (Definition /
   Kernaspekte / Bezüge / Verwandte / Quellen). Eigenständige Abschnitte der anderen Seite kommen
   wörtlich als weitere Kernaspekte dazu, Überschriften eine Ebene tiefer. Deckungsgleiche
   Abschnitte entfallen. Nichts Neues ergänzen und nichts umdeuten: die Seite ist danach so
   belastbar wie ihre Vorgänger, nicht mehr.
4. **Frontmatter.** `created` vom älteren Datum, `updated` heute, `quellen:` und `tags:` vereint,
   die alten Seitennamen und Fremdterme als `aliases:`. Ein alter Name, der den Begriff falsch
   bezeichnet hat, wird kein Alias.
5. **Links nachziehen.** Alle `[[alter Name]]` im Wiki auf den neuen Namen umschreiben. Stand ein
   Anzeigetext dabei, bleibt er. Ein nackter Link bekommt den alten Namen als Anzeigetext, außer
   der alte Name war ein Klammer- oder Hilfstitel. `log.md` bleibt unverändert.
6. **Index.** Alte Einträge entfernen, neuer Name genau einmal.
7. **Alte Dateien** in den Papierkorb des Systems, mit Zusatz „(zusammengeführt JJJJ-MM-TT)".
   Nicht endgültig löschen.
8. **Prüfen.** Kein Link zeigt mehr auf einen alten Namen (mit MCP `find_broken_links`, sonst
   `grep`), die Seite verlinkt nicht auf sich selbst.
9. **Log.** Was zusammengeführt wurde, welche Abschnitte entfielen, was ungeprüft ist.

**Quellenseiten** laufen einfacher: die ältere, sauber benannte Seite bleibt. Der Inhalt der
anderen kommt als Abschnitt „Ergänzung aus dem Ingest vom JJJJ-MM-TT" ans Ende. Verweise und
`quellen:`-Felder der Wiki-Seiten auf den verbliebenen Namen umstellen.

Zusammengeführte Seiten werden oft länger als die Richtgröße im Schema (rund 900 Wörter, höchstens
fünf `###`). Das im Bericht nennen und das Verdichten als eigenen Schritt anbieten, nicht beim
Zusammenführen stillschweigend kürzen.

## 5. Zusatzprüfungen im Lint

```bash
python3 scripts/wiki_check.py "WIKI" lint
```

| Befund | Schwere | Bedeutung |
|---|---|---|
| Alias = Seitenname, Alias doppelt | Fehler | fast immer eine Übersetzungs-Dublette |
| Sehr ähnlich (ab 0,60), Quellen ähnlich (ab 0,45) | Warnung | Kandidaten nach Abschnitt 3 beurteilen |
| Quellenseite benannt | Warnung | Titel ist ein roher Dateiname, vermutlich zweiter Ingest |
| TODO überholt | Warnung | Kommentar „Seite noch nicht migriert" hinter einem Link, der funktioniert |
| Index-Seitenzahl | Warnung | Zahl in der Index-Überschrift stimmt nicht mit den Dateien überein |
| quellen: ohne Seite | Info | Eintrag ist kein Quellenseiten-Name; zerfallene Titel (Komma) zuerst beheben |
