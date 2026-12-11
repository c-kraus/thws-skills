#!/usr/bin/env python3
"""Gegenprüfung der Befunde (Schritt 5): Stehen die Zitate wörtlich auf der genannten Seite?

Eingabe: das PDF der Arbeit und eine TSV-Datei mit einem Befund pro Zeile:

    Seite<TAB>Zitat[<TAB>Kurzbezeichnung]

  - Seite: gedruckte Seitenzahl wie in der Arbeit ("12", "iv"), ein Bereich
    ("12-13") oder "pdf:20" für eine PDF-Seite.
  - Zitat: der wörtliche Suchanker, am besten 3 bis 12 Wörter.
    Für Befunde aus Abbildungen oder Tabellen, die nur als Bild vorliegen,
    "(Bild)" als Zitat eintragen; sie werden als "von Hand" gemeldet.
  - Befunde über etwas Fehlendes als eigene Zeile:
        fehlt<TAB>Begriff1|Begriff2|…[<TAB>Kurzbezeichnung]
    Das Skript sucht die Begriffe (Wortanfang genügt: "saturat" findet
    "saturation") im ganzen Text samt Anhang.
  - Zeilen mit # am Anfang werden übergangen.

Der Vergleich ist robust gegen Zeilen- und Seitenumbrüche, Silbentrennung,
Ligaturen, Anführungszeichen und Satzzeichen. Gesucht wird im Text mit und ohne
Layout-Modus (Tabellenzellen), zuerst auf der genannten Seite samt Übergang zur
nächsten, dann auf den Nachbarseiten, dann im ganzen Dokument.

Ergebnis je Befund:
  OK                 steht auf der genannten Seite
  andere Seite       steht wörtlich, aber auf einer anderen Seite (Fundstelle korrigieren)
  teilweise          nur ein Teil der Wörter steht auf der Seite (umformuliert? nachsehen)
  nicht gefunden     steht so nicht in der Arbeit (streichen oder korrigieren)
  von Hand           Bildbefund, am Seitenbild prüfen
  bestätigt          fehlt-Befund: keiner der Begriffe kommt vor
  prüfen             fehlt-Befund: Begriffe kommen vor (Seiten genannt), Stellen lesen

Ob die Stelle die Aussage des Befunds im Zusammenhang trägt, prüft das Skript
nicht. Das bleibt Lesearbeit.

Aufruf:
  python3 befunde_pruefen.py arbeit.pdf befunde.tsv [--out bericht.md]
Mit --out steht der volle Bericht in der Datei, auf dem Bildschirm nur die Zusammenfassung
und die Zeilen, die nicht OK sind.
"""
import argparse
import collections
import re
import subprocess
import sys
import unicodedata


def pdftotext(pdf, *args):
    r = subprocess.run(["pdftotext", *args, pdf, "-"], capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit("pdftotext fehlgeschlagen: " + r.stderr[:200])
    seiten = r.stdout.split("\f")
    return seiten[:-1] if seiten and not seiten[-1].strip() else seiten


def norm(s):
    """Kleinschreibung, Ligaturen auflösen, Trennungen und Satzzeichen entfernen."""
    s = unicodedata.normalize("NFKC", s).replace("­", "")
    s = re.sub(r"(\w)[-‐‑]\s+(\w)", r"\1\2", s)        # Silbentrennung, auch "num- ber" im Anker
    s = re.sub(r"[-‐‑–—]", "", s)                       # Bindestriche ganz weg (beidseitig gleich)
    s = re.sub(r"[^\w\s]", " ", s.lower())
    return " ".join(s.split())


ROEMISCH = re.compile(r"(?=[ivxlc])(c{0,3})(xc|xl|l?x{0,3})(ix|iv|v?i{0,3})", re.I)


def seitenlabels(seiten):
    """Gedruckte Seitenzahl je PDF-Seite (wie in pdf_vorpruefung.py)."""
    arab, rom, rom_rein = {}, {}, {}
    for nr, s in enumerate(seiten, 1):
        z = [x.strip() for x in s.splitlines() if x.strip()]
        for zeile in z[-3:] + z[:3]:
            m = re.search(r"\b(?:page|seite)\s+(\d{1,3})\b", zeile, re.I)
            if m:
                arab.setdefault(nr, set()).add(int(m.group(1)))
            for t in [zeile] + zeile.split()[:1] + zeile.split()[-1:]:
                t = t.strip(" -–|.")
                if re.fullmatch(r"\d{1,3}", t):
                    arab.setdefault(nr, set()).add(int(t))
                elif len(t) <= 6 and ROEMISCH.fullmatch(t):
                    rom.setdefault(nr, t.lower())
                    if t == zeile.strip(" -–|."):      # Zeile besteht nur aus der Zahl
                        rom_rein.setdefault(nr, t.lower())
    versatz = collections.Counter(nr - n for nr, ns in arab.items() for n in ns if nr - n >= 0)
    labels = [None] * len(seiten)
    off, anzahl = (versatz.most_common(1)[0] if versatz else (None, 0))
    if off is not None and anzahl >= max(3, len(seiten) // 5):
        erste = min(nr for nr, ns in arab.items() if (nr - off) in ns)
        for nr in range(erste, len(seiten) + 1):
            # Verzeichnisse und Anhang hinter dem Text sind oft wieder römisch nummeriert:
            # eine Seite mit eigener römischer Zahl und ohne passende arabische bleibt römisch.
            if (nr - off) in arab.get(nr, ()) or nr not in rom_rein:
                labels[nr - 1] = str(nr - off)
    for nr, r in rom.items():
        if labels[nr - 1] is None:
            # eine Zeile, die nur aus der Zahl besteht, schlägt das letzte Wort einer Zeile
            labels[nr - 1] = rom_rein.get(nr, r)
    return labels


def ziel_seiten(angabe, labels):
    """PDF-Seitennummern (1-basiert) zur Seitenangabe."""
    angabe = angabe.strip().lower().replace("s.", "").strip()
    if angabe.startswith("pdf:"):
        a = angabe[4:]
        if "-" in a:
            x, y = a.split("-", 1)
            return list(range(int(x), int(y) + 1))
        return [int(a)]
    teile = re.split(r"\s*[-–]\s*", angabe)
    treffer = [i for i, l in enumerate(labels, 1) if l and l.lower() == teile[0]]
    if not treffer:
        return []
    if len(teile) == 2:
        ende = [i for i, l in enumerate(labels, 1) if l and l.lower() == teile[1]]
        if ende:
            return list(range(treffer[0], ende[0] + 1))
    return treffer[:1]


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("pdf")
    ap.add_argument("befunde")
    ap.add_argument("--out")
    a = ap.parse_args()

    roh = pdftotext(a.pdf)
    lay = pdftotext(a.pdf, "-layout")
    labels = seitenlabels(lay)
    n = len(roh)
    seiten = [(norm(roh[i]), norm(lay[i] if i < len(lay) else "")) for i in range(n)]

    def auf(q, idx):
        """'ganz' = steht auf PDF-Seite idx; 'umbruch' = beginnt dort und läuft auf die nächste."""
        if not 1 <= idx <= n:
            return None
        r, l = seiten[idx - 1]
        if q in r or q in l:
            return "ganz"
        if idx < n:
            r2, l2 = seiten[idx]
            if (q in r + " " + r2 or q in l + " " + l2) and not (q in r2 or q in l2):
                return "umbruch"
        return None

    def lab(idx):
        return labels[idx - 1] or f"pdf:{idx}"

    zeilen, zaehler = [], collections.Counter()
    for nr, zeile in enumerate(open(a.befunde, encoding="utf-8"), 1):
        if not zeile.strip() or zeile.lstrip().startswith("#"):
            continue
        f = zeile.rstrip("\n").split("\t")
        if len(f) < 2:
            zeilen.append((nr, "", zeile.strip()[:60], "Format", "Seite<TAB>Zitat erwartet"))
            zaehler["Format"] += 1
            continue
        seite, zitat = f[0].strip(), f[1].strip().strip('"„“”«»‚‘’')
        name = f[2].strip() if len(f) > 2 else ""
        if seite.lower() == "fehlt":
            treffer = []
            for begriff in [b for b in zitat.split("|") if b.strip()]:
                muster = re.compile(r"(?<!\w)" + re.escape(norm(begriff)))
                orte = [lab(i) for i in range(1, n + 1)
                        if muster.search(seiten[i - 1][0]) or muster.search(seiten[i - 1][1])]
                if orte:
                    treffer.append(f"„{begriff.strip()}“ S. {', '.join(orte[:6])}{' …' if len(orte) > 6 else ''}")
            if treffer:
                ergebnis, info = "prüfen", "; ".join(treffer)
            else:
                ergebnis, info = "bestätigt", "keiner der Begriffe im Text"
            zaehler[ergebnis] += 1
            zeilen.append((nr, "fehlt", name or zitat[:60], ergebnis, info))
            continue
        if zitat.lower() in ("(bild)", "bild", ""):
            zeilen.append((nr, seite, name or "(Bild)", "von Hand", "Bildbefund am Seitenbild prüfen"))
            zaehler["von Hand"] += 1
            continue
        q = norm(zitat)
        ziel = ziel_seiten(seite, labels)
        if not ziel:
            ergebnis, info = None, f"Seite {seite} nicht zuordenbar"
        else:
            ergebnis, info = None, ""
        if ziel and any(auf(q, i) for i in ziel):
            ergebnis = "OK"
            if not any(auf(q, i) == "ganz" for i in ziel):
                info = "läuft über den Seitenumbruch"
        if ergebnis is None:
            nachbarn = sorted({j for i in ziel for j in (i - 2, i - 1, i + 1, i + 2)} - set(ziel))
            alle = nachbarn + [i for i in range(1, n + 1) if i not in nachbarn and i not in ziel]
            fund = [(i, auf(q, i)) for i in alle]
            fund = [f"{lab(i)}" if w == "ganz" else f"{lab(i)}/{lab(i + 1)}" for i, w in fund if w]
            if fund:
                ergebnis = "andere Seite"
                info = "steht auf S. " + ", ".join(fund[:3])
        if ergebnis is None:
            w = set(q.split())
            best = (0.0, None)
            for i in (ziel or range(1, n + 1)):
                tw = set((seiten[i - 1][0] + " " + seiten[i - 1][1]).split())
                anteil = len(w & tw) / len(w) if w else 0
                best = max(best, (anteil, i), key=lambda x: x[0])
            if best[0] >= 0.6:
                ergebnis = "teilweise"
                info = f"{best[0]:.0%} der Wörter auf S. {lab(best[1])}; umformuliert? nachsehen"
            else:
                ergebnis = "nicht gefunden"
                info = (info + "; " if info else "") + "streichen oder korrigieren"
        zaehler[ergebnis] += 1
        zeilen.append((nr, seite, name or zitat[:60], ergebnis, info))

    out = ["# Gegenprüfung der Befunde", "",
           f"- geprüft: {sum(zaehler.values())}"]
    for k in ("OK", "andere Seite", "teilweise", "nicht gefunden", "von Hand", "bestätigt", "prüfen", "Format"):
        if zaehler[k]:
            out.append(f"- {k}: {zaehler[k]}")
    out += ["", "| Zeile | Seite | Befund / Zitat | Ergebnis | Hinweis |", "|---|---|---|---|---|"]
    for nr, seite, name, e, info in zeilen:
        out.append(f"| {nr} | {seite} | {name.replace('|', '/')} | {e} | {info} |")
    out += ["", "Ob die Stelle die Aussage des Befunds im Zusammenhang trägt, ist damit nicht geprüft. "
            "Bei „prüfen“ die genannten Stellen lesen: Ein Treffer heißt nicht, dass das Fehlende doch da ist."]
    text = "\n".join(out)
    if a.out:
        open(a.out, "w", encoding="utf-8").write(text + "\n")
        kurz = [z for z in out if not z.startswith("| ") or " | OK |" not in z and " | bestätigt |" not in z]
        print("\n".join(kurz[:-1]) + f"\n\nVoller Bericht: {a.out}")
    else:
        print(text)


if __name__ == "__main__":
    main()
