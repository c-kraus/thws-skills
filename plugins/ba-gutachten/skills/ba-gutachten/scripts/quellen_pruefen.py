#!/usr/bin/env python3
"""Literaturverzeichnis einer Abschlussarbeit gegen Crossref und OpenAlex prüfen.

Eingabe: Textdatei mit einer Quelle pro Zeile (so, wie sie im
Literaturverzeichnis steht). Gesendet werden nur diese bibliografischen
Angaben, kein Text der Arbeit.

Ausgabe (Markdown):
  - je Quelle: Jahr laut Arbeit, bester Treffer (Titel, Jahr, DOI), Ähnlichkeit,
    Einstufung "gefunden", "unsicher" oder "nicht gefunden"
  - Kennzahlen: Anteil der Quellen jünger als 10 Jahre, Altersmedian,
    Anteil nicht auffindbarer Quellen

"Nicht gefunden" heißt nicht "erfunden": Bücher, Normen, Gesetze, Webseiten,
Firmenunterlagen und graue Literatur fehlen in beiden Datenbanken oft.
Verdächtig ist ein Zeitschriftenartikel, der nirgends auftaucht, oder ein
Treffer mit anderem Jahr oder anderen Autoren. Die Stichprobe prüft der Mensch.

Aufruf:
  python3 quellen_pruefen.py literatur.txt [--jahr 2026] [--out bericht.md]
"""
import argparse
import datetime
import difflib
import json
import re
import statistics
import time
import urllib.parse
import urllib.request

UA = {"User-Agent": "ba-gutachten-quellencheck/1.0"}


def hole(url):
    for versuch in range(3):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.loads(r.read())
        except Exception:
            time.sleep(1.5 * (versuch + 1))
    return None


def norm(s):
    return re.sub(r"[^a-z0-9äöüß ]", " ", (s or "").lower())


STOPP = set("the and for with from into über und der die das des den dem eine einer eines ein von zur zum auf aus bei mit nach".split())


def woerter(s):
    return {w for w in norm(s).split() if len(w) >= 4 and w not in STOPP}


def aehnlich(ref, titel, autoren=None):
    """Anteil der Inhaltswörter des Treffertitels, die in der Quellenangabe stehen.
    Kurze Titel werden abgewertet, ein fehlender Erstautor ebenfalls."""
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


def crossref(ref):
    q = urllib.parse.urlencode({"query.bibliographic": ref, "rows": 3,
                                "select": "DOI,title,issued,author,type"})
    d = hole("https://api.crossref.org/works?" + q)
    out = []
    for it in (d or {}).get("message", {}).get("items", []):
        titel = (it.get("title") or [""])[0]
        jahr = ((it.get("issued") or {}).get("date-parts") or [[None]])[0][0]
        autoren = [a.get("family", "") for a in it.get("author", []) if a.get("family")]
        out.append({"titel": titel, "jahr": jahr, "doi": it.get("DOI"), "autoren": autoren,
                    "quelle": "Crossref"})
    return out


def openalex(ref):
    q = urllib.parse.urlencode({"search": ref[:300], "per-page": 3,
                                "select": "doi,title,publication_year,authorships"})
    d = hole("https://api.openalex.org/works?" + q)
    out = []
    for it in (d or {}).get("results", []):
        out.append({"titel": it.get("title") or "", "jahr": it.get("publication_year"),
                    "doi": (it.get("doi") or "").replace("https://doi.org/", ""),
                    "autoren": [(x.get("author") or {}).get("display_name", "")
                                for x in (it.get("authorships") or [])[:1]],
                    "quelle": "OpenAlex"})
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("datei")
    ap.add_argument("--jahr", type=int, default=datetime.date.today().year,
                    help="Bezugsjahr für die Altersrechnung (Abgabejahr)")
    ap.add_argument("--out")
    a = ap.parse_args()

    quellen = [z.strip() for z in open(a.datei, encoding="utf-8") if len(z.strip()) > 15]
    zeilen, jahre, status = [], [], []
    for i, ref in enumerate(quellen, 1):
        m = re.findall(r"\b(19[5-9]\d|20[0-4]\d)\b", ref)
        jahr_arbeit = int(m[0]) if m else None
        if jahr_arbeit:
            jahre.append(jahr_arbeit)
        kandidaten = crossref(ref) + openalex(ref)
        bewertet = [(aehnlich(ref, k["titel"], k.get("autoren")), k) for k in kandidaten]
        s, best = max(bewertet, key=lambda x: x[0], default=(0.0, None))
        if s >= 0.9:
            einstufung = "gefunden"
        elif s >= 0.6:
            einstufung = "unsicher"
        else:
            einstufung = "nicht gefunden"
        if einstufung == "gefunden" and jahr_arbeit and best["jahr"] and best["jahr"] != jahr_arbeit:
            einstufung = "gefunden, Jahr weicht ab"
        status.append(einstufung)
        zeilen.append((i, ref[:90], jahr_arbeit, best, round(s, 2), einstufung))
        time.sleep(0.3)

    alter = [a.jahr - j for j in jahre]
    n = len(quellen)
    jung = sum(1 for x in alter if x <= 10)
    out = ["# Quellencheck Literaturverzeichnis", ""]
    out.append(f"- Quellen: {n}, davon mit Jahresangabe: {len(jahre)}")
    if alter:
        out.append(f"- Jünger als 10 Jahre (Bezugsjahr {a.jahr}): {jung} von {len(alter)} "
                   f"({100 * jung / len(alter):.0f} %), Altersmedian {statistics.median(alter):.0f} Jahre")
    for k in ("gefunden", "gefunden, Jahr weicht ab", "unsicher", "nicht gefunden"):
        out.append(f"- {k}: {status.count(k)}")
    out += ["", "| # | Quelle laut Arbeit | Jahr | Bester Treffer | Jahr | DOI | Ähnl. | Einstufung |",
            "|---|---|---|---|---|---|---|---|"]
    for i, ref, ja, best, s, e in zeilen:
        bt = (best or {}).get("titel", "")[:70].replace("|", "/")
        out.append(f"| {i} | {ref.replace('|', '/')} | {ja or ''} | {bt} | "
                   f"{(best or {}).get('jahr') or ''} | {(best or {}).get('doi') or ''} | {s} | {e} |")
    out += ["", "Nicht gefunden heißt nicht erfunden. Bücher, Normen, Webquellen und graue "
            "Literatur fehlen in Crossref und OpenAlex oft. Auffällige Zeitschriftenartikel von Hand prüfen. "
            "Ein Jahr Abweichung entsteht oft durch Online-First gegenüber Heftausgabe."]
    text = "\n".join(out)
    if a.out:
        open(a.out, "w", encoding="utf-8").write(text + "\n")
    print(text)


if __name__ == "__main__":
    main()
