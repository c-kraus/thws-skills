# Storyboard: <Kurs> <Kapitel/Tutorium>, <Aufgabe> – <Titel>

Quelle: `<pfad/zur/datei.qmd>`, <Abschnitt oder Aufgabe>
Format: <Rechenweg | Konzept | Abwägung | Fehlersuche | Prüfschema | Herleitung | Essay | Aufbau | Folienvideo>
Weg: <Avatar (HeyGen) | lokal (ohne Avatar, VoiceStudio)>
Besetzung: <Avatar: Person/Look Intro, Person/Look Outro | lokal: Stimme, Tempo> · Sprache <en (en-GB) | de> · 16:9, 1080p
Länge: ca. <m:ss> · geschätzte Credits: ca. <n | lokal: keine>
Dichte: <n neue Begriffe / Gedankenschritte in m:ss; bei der Freigabe gefragt: zu dicht? ja/nein>
Vorwissen: <Übungsblatt/Kapitel vorher bekannt | nichts vorher, Video erklärt sich selbst>

## Die Idee

<Zwei bis vier Sätze: Was sieht man, und warum versteht man es so besser als im Text?>

**Zahlen:** <Herkunft: aus der Aufgabe | illustrativ, im Tutorium nicht vorgegeben>

## Figur (nur Format Aufbau)

- **Objekt:** <Anlage/Gerät in einem Satz; Fork-Beispiel `examples/<figur>/`, neu oder vorhanden>
- **Teileliste:** <Baugruppen mit Funktion, 40–80 Teile; welches Teil in welcher Szene orange leuchtet>
- **Modell:** <Parameter und Formeln in `model.mjs`, z. B. Taktzeiten 1,0/2,0/1,5 s, Durchsatz = 60 ÷ größte Taktzeit; Schwellen und Kapazitäten>
- **Zustände der Zeitleiste:** <z. B. `on`, `focus`, `mode`, `c2`, `ov_<karte>`, mit Stichwort im Sprechtext, an dem sie wechseln>

## Szenen

Kein `|` in den Zellen: Es zerbricht die Tabelle und jedes Skript, das sie liest. Stattdessen `ǀ` (U+01C0) oder ausschreiben.

| # | Bild | Animation | Sprechtext | ca. |
|---|---|---|---|---|
| 1 | Avatar | – | … | 12 s |
| 2 | <Bildinhalt> | <was sich bewegt, in welcher Reihenfolge> | … | 15 s |
| … | | | | |
| n | Avatar | – | … | 10 s |

Sekunden = Wörter ÷ 2,8, aufgerundet (lokaler Weg: ÷ 2,3). Im lokalen Weg sind Szene 1 und n keine Avatar-Szenen, sondern Titelkarte und Schlusskarte.

## Nachgerechnet

- <jede Zahl aus Bild und Text, mit Rechenweg; per Python geprüft>
- <bei Normen: Fundstelle im Originaltext>
- <bei Aufbau: Modell simuliert, Anzeige in jedem Endbild = Sprechtext>
- <bei Zitaten (Essay): Wortlaut und Fundstelle geprüft an …>
- <Bildquellen (Essay): alles im Code gezeichnet | gemeinfreie Abbildung, Quelle und Lizenz>

## Ergebnis (nach dem Rendern)

- HeyGen-Video-ID: <id> · Länge <m:ss> · Credits <n> · Sprechtempo <Wörter/s>
- Lokaler Weg statt der Zeile oben: Stimme <Name>, Tempo <speed> · Länge <m:ss> · Sprechtempo <Wörter/s>
- KI-Hinweis: `finish.py`, Avatar-Szenen <0–x s, y–Ende> bzw. Titel- und Schlusskarte
- MP4: <pfad>
- Link auf der Videoplattform: <url, sobald vorhanden>
