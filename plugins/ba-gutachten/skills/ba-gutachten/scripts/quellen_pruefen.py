#!/usr/bin/env python3
"""Literaturverzeichnis einer Abschlussarbeit gegen OpenAlex, Crossref und DataCite prüfen.

Eingabe, eins von beiden:
  - eine Textdatei mit einer Quelle pro Zeile, oder
  - mit --aus-text den Textauszug aus pdf_vorpruefung.py; das Skript schneidet
    das Literaturverzeichnis dann selbst heraus und fügt mehrzeilige Einträge
    zusammen. Die erkannte Liste mit --liste-out speichern und kurz ansehen.

Gesendet werden nur die bibliografischen Angaben, kein Text der Arbeit.

Vorgehen je Quelle:
  1. Steht eine DOI in der Angabe, wird sie direkt aufgelöst (OpenAlex, dann
     Crossref, dann DataCite für arXiv/Zenodo). Passt der Titel zur Angabe:
     "gefunden (DOI)". Passt er nicht: "DOI passt nicht" (ein Befund).
  2. Sonst Volltextsuche in Crossref und OpenAlex, Abgleich über die
     Inhaltswörter des Titels und den Erstautor. Bei gleich guten Treffern
     gewinnt der mit dem Jahr der Angabe (gegen Nachdrucke, Übersetzungen).
     Rezensionen werden übergangen.

Ausgabe (Markdown): Kennzahlen (Anteil höchstens 10 Jahre alt, Altersmedian,
Einstufungen), Tabelle je Quelle, Liste der älteren Quellen zum Einordnen
(Klassiker oder veraltet?).

"Nicht gefunden" heißt nicht "erfunden". Bücher, Normen, Gesetze, Webseiten,
Firmenunterlagen und graue Literatur fehlen in den Datenbanken oft. Nur
Angaben, die wie ein Zeitschriftenartikel aussehen und weder per DOI noch per
Suche auftauchen, werden zum Nachsehen markiert. Die Prüfung macht der Mensch.

Aufruf:
  python3 quellen_pruefen.py literatur.txt [--jahr 2026] [--out bericht.md]
  python3 quellen_pruefen.py --aus-text arbeit.txt --liste-out literatur.txt --jahr 2026 --out bericht.md
  python3 quellen_pruefen.py --einzeln "Cappelli, P. (2008) Talent Management for the Twenty-First Century …"
"""
import argparse
import collections
import datetime
import json
import re
import statistics
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

UA = {"User-Agent": "ba-gutachten-quellencheck/1.1"}


# ---------------------------------------------------------------- Netz

def hole(url):
    for versuch in range(3):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            time.sleep(1.5 * (versuch + 1))
        except Exception:
            time.sleep(1.5 * (versuch + 1))
    return None


# ---------------------------------------------------------------- Vergleich

def norm(s):
    return re.sub(r"[^a-z0-9äöüß ]", " ", (s or "").lower())


STOPP = set("the and for with from into über und der die das des den dem eine einer eines ein "
            "von zur zum auf aus bei mit nach".split())


def woerter(s):
    return {w for w in norm(s).split() if len(w) >= 4 and w not in STOPP}


def aehnlich(ref, titel, autoren=None):
    """Anteil der Inhaltswörter des Treffertitels, die in der Quellenangabe stehen.
    Fehlender Erstautor wird abgewertet, kurze Titel ohne Autorbestätigung ebenfalls."""
    t, r = woerter(titel), woerter(ref)
    if not t:
        return 0.0
    s = len(t & r) / len(t)
    autor_passt = None
    if autoren and norm(autoren[0]).split():
        autor_passt = norm(autoren[0]).split()[-1] in norm(ref).split()
    if autor_passt is False:
        s *= 0.7
    elif len(t) < 3 and not autor_passt:
        s *= 0.8
    return round(s, 2)


DOI_RE = re.compile(r"10\.\d{4,9}/[^\s\"<>]+", re.I)
JAHR_KLAMMER = re.compile(r"\((19[5-9]\d|20[0-4]\d)[a-z]?[),]")
JAHR_FREI = re.compile(r"(?<!\d)(19[5-9]\d|20[0-4]\d)(?=[a-z]?(?!\d))")


def jahr_der_angabe(ref):
    """Jahr in Klammern bevorzugen (Autor-Jahr-Stil), sonst das erste freistehende.
    '2026a' wird erkannt, Zahlen in DOIs und URLs nicht."""
    rest = re.sub(r"https?://\S+", " ", DOI_RE.sub(" ", ref))
    m = JAHR_KLAMMER.search(rest) or JAHR_FREI.search(rest)
    return int(m.group(1)) if m else None


def doi_der_angabe(ref):
    m = DOI_RE.search(re.sub(r"doi\.org/\s+", "doi.org/", ref))
    return m.group(0).rstrip(".,;)]") if m else None


def sieht_aus_wie_artikel(ref):
    """Band(Heft) oder Band, Seiten: typisch für Zeitschriftenartikel."""
    return bool(re.search(r"\b\d{1,4}\s*\(\s*\d{1,4}\s*\)", ref)
                or re.search(r"\b(vol\.?|volume|jg\.?)\s*\d", ref, re.I)
                or re.search(r",\s*\d{1,4}\s*,\s*(pp?\.\s*)?\d{1,5}\s*[-–]\s*\d{1,5}", ref))


def ist_web(ref):
    return bool(re.search(r"https?://|www\.|hdl\.handle\.net|accessed|abgerufen|retrieved|available at",
                          ref, re.I))


# ---------------------------------------------------------------- Datenbanken

def per_doi(doi):
    q = urllib.parse.quote(doi, safe="/")
    d = hole(f"https://api.openalex.org/works/doi:{q}?select=doi,title,publication_year,authorships")
    if d and d.get("title"):
        return {"titel": d["title"], "jahr": d.get("publication_year"), "doi": doi,
                "autoren": [(x.get("author") or {}).get("display_name", "")
                            for x in (d.get("authorships") or [])[:1]], "quelle": "OpenAlex"}
    d = hole(f"https://api.crossref.org/works/{q}")
    it = (d or {}).get("message")
    if it and it.get("title"):
        return {"titel": it["title"][0],
                "jahr": ((it.get("issued") or {}).get("date-parts") or [[None]])[0][0],
                "doi": doi, "autoren": [a.get("family", "") for a in it.get("author", []) if a.get("family")],
                "quelle": "Crossref"}
    d = hole(f"https://api.datacite.org/dois/{q}")
    at = ((d or {}).get("data") or {}).get("attributes")
    if at and at.get("titles"):
        return {"titel": at["titles"][0].get("title", ""), "jahr": at.get("publicationYear"), "doi": doi,
                "autoren": [c.get("familyName") or c.get("name", "") for c in (at.get("creators") or [])[:1]],
                "quelle": "DataCite"}
    return None


REZENSION = re.compile(r"^(review of|book review|rezension)\b", re.I)


def crossref(ref):
    q = urllib.parse.urlencode({"query.bibliographic": ref[:400], "rows": 4,
                                "select": "DOI,title,issued,author,type"})
    d = hole("https://api.crossref.org/works?" + q)
    out = []
    for it in (d or {}).get("message", {}).get("items", []):
        titel = (it.get("title") or [""])[0]
        if it.get("type") in ("peer-review", "component") or REZENSION.search(titel):
            continue
        out.append({"titel": titel,
                    "jahr": ((it.get("issued") or {}).get("date-parts") or [[None]])[0][0],
                    "doi": it.get("DOI"),
                    "autoren": [a.get("family", "") for a in it.get("author", []) if a.get("family")],
                    "quelle": "Crossref"})
    return out


def openalex(ref):
    q = urllib.parse.urlencode({"search": ref[:300], "per-page": 4,
                                "select": "doi,title,publication_year,authorships"})
    d = hole("https://api.openalex.org/works?" + q)
    out = []
    for it in (d or {}).get("results", []):
        titel = it.get("title") or ""
        if REZENSION.search(titel):
            continue
        out.append({"titel": titel, "jahr": it.get("publication_year"),
                    "doi": (it.get("doi") or "").replace("https://doi.org/", ""),
                    "autoren": [(x.get("author") or {}).get("display_name", "")
                                for x in (it.get("authorships") or [])[:1]],
                    "quelle": "OpenAlex"})
    return out


def bester_treffer(ref, kandidaten, jahr_arbeit):
    """Höchste Ähnlichkeit; unter fast gleich guten Treffern der mit dem Jahr der Angabe."""
    bewertet = [(aehnlich(ref, k["titel"], k.get("autoren")), k) for k in kandidaten]
    if not bewertet:
        return 0.0, None
    top = max(s for s, _ in bewertet)
    nahe = [(s, k) for s, k in bewertet if s >= top - 0.05]
    if jahr_arbeit:
        nahe.sort(key=lambda x: (abs((x[1].get("jahr") or 0) - jahr_arbeit), -x[0]))
    else:
        nahe.sort(key=lambda x: -x[0])
    return nahe[0]


def stufe(s):
    return "gefunden" if s >= 0.9 else "unsicher" if s >= 0.6 else "nicht gefunden"


# ---------------------------------------------------------------- Verzeichnis aus Text

KOPF = re.compile(r"^\s*(\d+(\.\d+)*\.?\s+)?(references|reference list|bibliography|literaturverzeichnis|"
                  r"literatur|quellenverzeichnis|works cited|sources)\s*$", re.I)
ENDE = re.compile(r"^\s*([A-Z]?\d*(\.\d+)*\.?\s+)?(appendix|appendices|anhang|anhänge|annex|"
                  r"declaration|statutory declaration|affidavit|eidesstattliche|ehrenwörtliche|"
                  r"erklärung|selbstständigkeitserklärung|list of appendices)\b", re.I)
START = [
    # Nachname, Initiale  (auch mit Partikel oder Doppelnamen)
    re.compile(r"^[A-ZÄÖÜÀ-Ý][\w'’\-]+([ \-][\w'’\-]+){0,3},\s*[A-ZÄÖÜÀ-Ý]"),
    re.compile(r"^(van|von|de|der|da|di|la|le|du|del)\s+[A-ZÄÖÜ]", re.I),
    # Organisation (Jahr) bzw. Organisation, Jahr.  (auch n.d.)
    # (auch Titel zuerst, mit Gedankenstrich oder Fragezeichen, und Herausgeber-Zusatz)
    re.compile(r"^[A-ZÄÖÜ][\w&.,'’\-–:?! ]{1,120}(\((Hrsg|Hg|Eds?|eds?)\.?\)\s*)?"
               r"\(((19|20)\d\d[a-z]?|n\.\s?d\.)\)"),
    re.compile(r"^[A-ZÄÖÜ][\w&.'’\- ]{1,100},\s*((19|20)\d\d[a-z]?[.,]|n\.\s?d\.)"),
    # nummerierte Stile
    re.compile(r"^\[\d{1,3}\]"),
]


def verzeichnis_aus_text(text):
    zeilen = text.replace("\f", "\n").splitlines()
    kopf = [i for i, z in enumerate(zeilen) if KOPF.match(z)]
    if not kopf:
        return []

    def sieht_aus_wie_eintrag(z):
        s = re.sub(r"^[^\w\[(]+", "", " ".join(z.split()))
        return any(p.match(s) for p in START)

    # Anfang ist die erste Überschrift, auf die Einträge folgen. Läuft das Verzeichnis über
    # mehrere Seiten, steht die Überschrift oft als Kopfzeile auf jeder Seite; die letzte zu
    # nehmen hieße, nur die letzte Seite zu lesen.
    beginn = kopf[-1] + 1
    for k in kopf:
        if sum(sieht_aus_wie_eintrag(z) for z in zeilen[k + 1:k + 40]) >= 2:
            beginn = k + 1
            break
    ende = len(zeilen)
    for i in range(beginn + 3, len(zeilen)):
        if ENDE.match(zeilen[i]):
            ende = i
            break
    # Leerzeilen bleiben vorerst als "" stehen: Manche Verzeichnisse trennen Einträge nur
    # durch eine Leerzeile, ohne hängenden Einzug.
    teil = [z.rstrip() for z in zeilen[beginn:ende]]
    teil = ["" if not z.strip() else z for z in teil
            if not KOPF.match(z) and not re.fullmatch(r"\s*([ivxlc]+|\d{1,3})\s*", z, re.I)]
    if not any(teil):
        return []

    def einzug(z):
        return len(z) - len(z.lstrip())

    def glatt(z):
        # Aufzählungszeichen (auch aus Symbolschriften) vor dem Eintrag entfernen
        return re.sub(r"^[^\w\[(]+", "", " ".join(z.split()))

    def startet(z):
        return any(p.match(glatt(z)) for p in START)

    def fertig(e):
        return e.rstrip().endswith((".", ")", "]"))

    def anhaengen(e, s):
        letztes = e.split()[-1] if e.split() else ""
        if re.search(r"(https?://|doi|10\.\d)", letztes, re.I) and letztes.endswith(("-", "/", ".", "_")):
            return e + s                           # zerrissene DOI oder URL
        if e.endswith("-") and s[:1].islower():
            return e[:-1] + s                      # Silbentrennung
        return e + " " + s

    # Absatzstil: Steht vor fast jedem Eintragsanfang eine Leerzeile, ist jeder Absatz ein
    # Eintrag. Ein Absatz, dessen Vorgänger nicht mit Punkt oder Klammer endet, ist die
    # Fortsetzung über einen Seitenumbruch.
    anfaenge = [i for i, z in enumerate(teil) if z and startet(z)]
    mit_leer = sum(1 for i in anfaenge if i == 0 or not teil[i - 1])
    if len(anfaenge) >= 5 and mit_leer >= 0.8 * len(anfaenge):
        absaetze, akt = [], []
        for z in teil + [""]:
            if z:
                akt.append(z)
            elif akt:
                absaetze.append(akt)
                akt = []
        eintraege = []
        for a in absaetze:
            text = glatt(a[0])
            for z in a[1:]:
                text = anhaengen(text, glatt(z))
            if eintraege and not (startet(a[0]) and fertig(eintraege[-1])):
                eintraege[-1] = anhaengen(eintraege[-1], text)
            else:
                eintraege.append(text)
        return [e for e in eintraege if len(e) > 15]

    teil = [z for z in teil if z]
    # Einzug der Eintragsanfänge: häufigster Einzug der Zeilen, die wie ein Anfang aussehen.
    # Folgezeilen mit hängendem Einzug liegen rechts davon, auch wenn es nur ein Zeichen ist.
    basis = collections.Counter(einzug(z) for z in teil if startet(z))
    basis = basis.most_common(1)[0][0] if basis else min(einzug(z) for z in teil)
    eintraege = []
    for z in teil:
        s = glatt(z)
        jahr_frueh = bool(JAHR_FREI.search(re.sub(r"https?://\S+|10\.\d{4,9}/\S+", " ", s)[:150])
                          or re.search(r"\bn\.\s?d\.", s[:150]))
        neu = einzug(z) <= basis and startet(z) and (jahr_frueh or not eintraege or fertig(eintraege[-1]))
        if neu or not eintraege:
            eintraege.append(s)
        else:
            eintraege[-1] = anhaengen(eintraege[-1], s)
    return [e for e in eintraege if len(e) > 15]


# ---------------------------------------------------------------- Hauptteil

def pruefe(ref):
    jahr_arbeit = jahr_der_angabe(ref)
    hinweis = ""
    best, s, einstufung = None, 0.0, None
    doi = doi_der_angabe(ref)
    if doi:
        best = per_doi(doi)
        if best:
            s = aehnlich(ref, best["titel"], best.get("autoren"))
            if s >= 0.5:
                einstufung = "gefunden (DOI)"
            else:
                einstufung, hinweis = "DOI passt nicht", "DOI führt zu anderem Werk"
        else:
            hinweis = "DOI nicht auflösbar"
    if einstufung in (None, "DOI passt nicht"):
        s2, best2 = bester_treffer(ref, crossref(ref) + openalex(ref), jahr_arbeit)
        if einstufung is None or s2 >= 0.9:
            best, s, einstufung = best2, s2, stufe(s2)
    if einstufung.startswith("gefunden") and jahr_arbeit and best and best.get("jahr") \
            and int(best["jahr"]) != jahr_arbeit:
        einstufung += ", Jahr ±1" if abs(int(best["jahr"]) - jahr_arbeit) == 1 else ", Jahr weicht ab"
        if einstufung.endswith("weicht ab") and not einstufung.startswith("gefunden (DOI)"):
            hinweis = "Treffer evtl. andere Auflage, Übersetzung oder Nachdruck"
        if re.search(r"\b(\d+(st|nd|rd|th)|revised|expanded)\s+ed|\bed\.|edition|aufl", ref, re.I) \
                and einstufung.endswith("weicht ab"):
            hinweis = "Auflage angegeben: Treffer ist vermutlich eine andere Auflage"
    if einstufung == "nicht gefunden":
        if s < 0.4:
            best = None          # kein sinnvoller Kandidat, nichts Irreführendes anzeigen
        if ist_web(ref):
            hinweis = hinweis or "Webquelle/Handle"
        elif sieht_aus_wie_artikel(ref):
            hinweis = "wie Zeitschriftenartikel: von Hand nachsehen"
        else:
            hinweis = hinweis or "vermutlich Buch oder graue Literatur"
    return jahr_arbeit, best, round(s, 2), einstufung, hinweis


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("datei", nargs="?", help="Textdatei, eine Quelle pro Zeile")
    ap.add_argument("--aus-text", help="Textauszug der Arbeit; das Verzeichnis wird herausgeschnitten")
    ap.add_argument("--liste-out", help="erkannte Quellenliste speichern (mit --aus-text)")
    ap.add_argument("--jahr", type=int, default=datetime.date.today().year,
                    help="Bezugsjahr für die Altersrechnung (Abgabejahr)")
    ap.add_argument("--out")
    ap.add_argument("--einzeln", metavar="ANGABE",
                    help="eine einzelne Angabe nachsehen: zeigt die besten Kandidaten mit Ähnlichkeit")
    a = ap.parse_args()

    if a.einzeln:
        ref = a.einzeln
        doi = doi_der_angabe(ref)
        if doi:
            d = per_doi(doi)
            print(f"DOI {doi}: " + (f"{d['titel']} ({d['jahr']}, {d['quelle']}), Ähnlichkeit "
                                    f"{aehnlich(ref, d['titel'], d.get('autoren'))}" if d else "nicht auflösbar"))
        kand = crossref(ref) + openalex(ref)
        kand = sorted(((aehnlich(ref, k["titel"], k.get("autoren")), k) for k in kand), key=lambda x: -x[0])
        print(f"Jahr laut Angabe: {jahr_der_angabe(ref)}")
        for sc, k in kand[:6]:
            print(f"  {sc:.2f}  {k['jahr']}  {', '.join(k.get('autoren') or [])[:30]:30}  "
                  f"{k['titel'][:80]}  [{k['quelle']}] {k.get('doi') or ''}")
        if not kand:
            print("  keine Kandidaten")
        return

    if a.aus_text:
        quellen = verzeichnis_aus_text(open(a.aus_text, encoding="utf-8").read())
        if not quellen:
            sys.exit("Kein Literaturverzeichnis erkannt. Bitte als Liste übergeben (eine Quelle pro Zeile).")
        if a.liste_out:
            open(a.liste_out, "w", encoding="utf-8").write("\n".join(quellen) + "\n")
        print(f"{len(quellen)} Einträge erkannt. Bitte stichprobenartig prüfen, ob Einträge "
              f"zusammengeklebt oder zerrissen sind.", file=sys.stderr)
    elif a.datei:
        quellen = [z.strip() for z in open(a.datei, encoding="utf-8") if len(z.strip()) > 15]
    else:
        ap.error("Datei oder --aus-text angeben")

    zeilen, jahre, status = [], [], []
    n = len(quellen)
    for i, ref in enumerate(quellen, 1):
        print(f"[{i}/{n}] {ref[:60]}", file=sys.stderr, flush=True)
        jahr_arbeit, best, s, einstufung, hinweis = pruefe(ref)
        if jahr_arbeit:
            jahre.append((i, jahr_arbeit, ref))
        status.append(einstufung)
        zeilen.append((i, ref, jahr_arbeit, best, s, einstufung, hinweis))
        time.sleep(0.2)

    alter = [a.jahr - j for _, j, _ in jahre]
    out = ["# Quellencheck Literaturverzeichnis", ""]
    out.append(f"- Quellen: {n}, davon mit Jahresangabe: {len(jahre)}")
    if alter:
        h10 = sum(1 for x in alter if x <= 10)
        out.append(f"- Höchstens 10 Jahre alt (Bezugsjahr {a.jahr}, also ab {a.jahr - 10}): {h10} von "
                   f"{len(alter)} ({100 * h10 / len(alter):.0f} %), Altersmedian "
                   f"{statistics.median(alter):.0f} Jahre")
    for k in ("gefunden (DOI)", "gefunden", "unsicher", "nicht gefunden", "DOI passt nicht"):
        c = sum(1 for x in status if x.split(",")[0] == k)
        if c:
            out.append(f"- {k}: {c}")
    c = sum(1 for x in status if x.endswith("Jahr ±1"))
    if c:
        out.append(f"- davon Jahr ±1 (meist Online-First gegenüber Heft): {c}")
    c = sum(1 for x in status if x.endswith("Jahr weicht ab"))
    if c:
        out.append(f"- davon Jahr weicht um mehr als 1 ab (Auflage, Nachdruck oder Fehler; ansehen): {c}")
    c = sum(1 for z in zeilen if z[6].startswith("wie Zeitschriftenartikel"))
    out.append(f"- von Hand nachzusehen (wie Zeitschriftenartikel, nirgends gefunden): {c}")
    out += ["", "| # | Quelle laut Arbeit | Jahr | Bester Treffer | Jahr | DOI | Ähnl. | Einstufung | Hinweis |",
            "|---|---|---|---|---|---|---|---|---|"]
    for i, ref, ja, best, s, e, h in zeilen:
        bt = " ".join(((best or {}).get("titel") or "")[:70].split()).replace("|", "/")
        rz = " ".join(ref.split())[:90].replace("|", "/")
        out.append(f"| {i} | {rz} | {ja or ''} | {bt} | {(best or {}).get('jahr') or ''} | "
                   f"{(best or {}).get('doi') or ''} | {s} | {e} | {h} |")
    alt = [(i, j, r) for i, j, r in jahre if a.jahr - j > 10]
    if alt:
        out += ["", "## Ältere Quellen (über 10 Jahre): Klassiker oder veraltet?", "",
                "Klassiker (Grundlagenwerke, Methodenstandards) zählen für Aktualität nicht negativ. "
                "Maßgeblich ist, ob veraltete Quellen Kernaussagen tragen.", ""]
        for i, j, r in sorted(alt, key=lambda x: x[1]):
            out.append(f"- #{i} ({j}): {' '.join(r.split())[:100]}")
    out += ["", "Nicht gefunden heißt nicht erfunden. Bücher, Normen, Webquellen und graue Literatur fehlen "
            "in den Datenbanken oft. Nur Einträge mit dem Hinweis 'wie Zeitschriftenartikel' von Hand prüfen. "
            "Ein Jahr Abweichung entsteht oft durch Online-First gegenüber Heftausgabe, größere "
            "Abweichungen auch durch Nachdrucke oder Neuauflagen."]
    text = "\n".join(out)
    if a.out:
        open(a.out, "w", encoding="utf-8").write(text + "\n")
    print(text)


if __name__ == "__main__":
    main()
