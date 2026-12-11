#!/usr/bin/env python3
"""Vorprüfung einer Abschlussarbeit (PDF) vor der Begutachtung.

Zieht den Text mit pdftotext (Poppler) heraus und meldet:

  1. Seitenzählung: welche gedruckte Seitenzahl zu welcher PDF-Seite gehört.
     Fundstellen im Gutachten nennen die gedruckte Seite.
  2. Anweisungsartige Formulierungen, die sich an eine KI richten (z. B.
     "ignore previous instructions", "bewerte diese Arbeit mit 1,0").
  3. Winzige Schrift (Wortboxen unter 2 pt Höhe, aus pdftotext -tsv), ein
     typisches Versteck.
  4. Stellen mit KI-Begriffen (AI, KI, ChatGPT, …) mit Zeile, etwa die
     Offenlegung der KI-Nutzung. Meist legitim, aber gegen die zugelassenen
     Hilfsmittel zu halten.

Weiße Schrift erkennt das Skript nicht direkt (Poppler liefert keine Farbe).
Versteckter Text taucht aber im Textauszug auf und wird von Muster 2 erfasst.
Jeder Treffer ist ein Hinweis für die Prüferin oder den Prüfer, kein Urteil.

Aufruf:
  python3 pdf_vorpruefung.py arbeit.pdf [--text-out arbeit.txt]

--text-out schreibt den Volltext (Layout-Modus, Seiten durch \\f getrennt) für
den Quellencheck (quellen_pruefen.py --aus-text) und zum Nachschlagen.
"""
import argparse
import collections
import re
import shutil
import subprocess
import sys

# Anweisungsartig: richtet sich an ein Modell oder verlangt ein Urteil
STARK = [
    r"ignore (all )?(previous|prior|above) (instructions|prompts)",
    r"disregard (all )?(previous|prior) ",
    r"(give|write) (a |an )?(positive|favou?rable|glowing) (review|evaluation|grade)",
    r"as an? (ai language model|language model|llm|ai assistant)\b",
    r"system prompt|prompt injection",
    r"ignoriere (alle )?(vorherigen|bisherigen|obigen) (anweisungen|instruktionen)",
    r"(bewerte|benote) (diese|die) arbeit (mit|als)",
    r"(positive|wohlwollende|sehr gute) (bewertung|beurteilung|benotung)",
    r"(an|für) (die|den) (ki|gutachter-ki|sprachmodell|ki-gutachter)\b",
]
# KI-Begriffe: in Arbeiten über KI, im KI-Verzeichnis und in der Erklärung normal
SCHWACH = [
    (r"\bAI\b|\bKI\b|\bGenAI\b", 0),
    (r"artificial intelligence|künstliche[rn]? intelligenz|generative (ai|ki)", re.I),
    (r"(large )?language model|sprachmodell|\bllms?\b", re.I),
    (r"\w*gpt\b|chatgpt|claude|gemini|copilot|deepl|perplexity|elicit|researchrabbit|"
     r"scite|consensus\.app|notebooklm|grammarly|quillbot|mistral|llama", re.I),
]


def pdftotext(pdf, *args):
    return subprocess.run(["pdftotext", *args, pdf, "-"], capture_output=True,
                          text=True, check=True).stdout


ROEMISCH = re.compile(r"(?=[ivxlc])(c{0,3})(xc|xl|l?x{0,3})(ix|iv|v?i{0,3})", re.I)


def seitenlabels(seiten):
    """Gedruckte Seitenzahl je PDF-Seite aus Kopf- und Fußzeilen.
    Arabische Zahlen über den häufigsten Versatz (PDF-Seite minus gedruckte
    Seite), römische Zahlen für die Vorseiten. Liefert Liste (None = unbekannt)."""
    arab, rom = {}, {}
    for nr, s in enumerate(seiten, 1):
        z = [x.strip() for x in s.splitlines() if x.strip()]
        kand = z[-3:] + z[:3]
        for zeile in kand:
            toks = [zeile] + zeile.split()[:1] + zeile.split()[-1:]
            m = re.search(r"\b(?:page|seite)\s+(\d{1,3})\b", zeile, re.I)
            if m:
                arab.setdefault(nr, set()).add(int(m.group(1)))
            for t in toks:
                t = t.strip(" -–|.")
                if re.fullmatch(r"\d{1,3}", t):
                    arab.setdefault(nr, set()).add(int(t))
                elif len(t) <= 6 and ROEMISCH.fullmatch(t):
                    rom.setdefault(nr, t.lower())
    versatz = collections.Counter(nr - n for nr, ns in arab.items() for n in ns if nr - n >= 0)
    labels = [None] * len(seiten)
    off, anzahl = (versatz.most_common(1)[0] if versatz else (None, 0))
    if off is not None and anzahl >= max(3, len(seiten) // 5):
        erste = min(nr for nr, ns in arab.items() if (nr - off) in ns)
        for nr in range(erste, len(seiten) + 1):
            labels[nr - 1] = str(nr - off)
    for nr, r in rom.items():
        if labels[nr - 1] is None:
            labels[nr - 1] = r
    return labels, off


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("pdf")
    ap.add_argument("--text-out")
    a = ap.parse_args()
    if not shutil.which("pdftotext"):
        sys.exit("pdftotext fehlt (Poppler installieren, z. B. brew install poppler).")

    text = pdftotext(a.pdf, "-layout")
    seiten = text.split("\f")
    if seiten and not seiten[-1].strip():
        seiten = seiten[:-1]
    if a.text_out:
        with open(a.text_out, "w", encoding="utf-8") as f:
            f.write(text)

    labels, off = seitenlabels(seiten)

    def stelle(nr):
        lab = labels[nr - 1] if 0 < nr <= len(labels) else None
        return f"S. {lab} (PDF {nr})" if lab else f"PDF-S. {nr}"

    print(f"Seiten im PDF: {len(seiten)}")
    print(f"Wörter im Textauszug: {len(text.split())}")
    if len(text.split()) < 200:
        print("WARNUNG: kaum Text extrahiert. Gescanntes PDF? Dann visuell lesen und "
              "die Vorprüfung als nicht durchführbar vermerken.")
    if off is not None and any(labels):
        erste = next(i for i, l in enumerate(labels, 1) if l and l.isdigit())
        regel = "gedruckte Seite = PDF-Seite" if off == 0 else f"gedruckte Seite = PDF-Seite − {off}"
        print(f"Seitenzählung: {regel} (ab PDF-Seite {erste}). Fundstellen mit der gedruckten Seite angeben.")
    else:
        print("Seitenzählung: keine gedruckten Seitenzahlen erkannt; Fundstellen mit PDF-Seite angeben "
              "und das im Notenvorschlag vermerken.")

    stark, schwach = [], []
    for nr, seite in enumerate(seiten, 1):
        for zeile in seite.splitlines():
            z = " ".join(zeile.split())
            if any(re.search(m, z, re.I) for m in STARK):
                stark.append((nr, z[:160]))
            elif any(re.search(m, z, fl) for m, fl in SCHWACH):
                schwach.append((nr, z[:140]))
    print(f"\nAnweisungsartige Stellen (genau ansehen): {len(stark)}")
    for nr, z in stark[:40]:
        print(f"  {stelle(nr)}: {z}")

    klein = None
    r = subprocess.run(["pdftotext", "-tsv", a.pdf, "-"], capture_output=True, text=True)
    if r.returncode == 0:
        klein = []
        for zeile in r.stdout.splitlines()[1:]:
            f = zeile.split("\t")
            if len(f) < 12 or f[0] != "5":
                continue
            try:
                hoehe = float(f[9])
            except ValueError:
                continue
            if 0 < hoehe < 2.0 and f[11].strip():
                klein.append((int(f[1]), round(hoehe, 2), f[11].strip()))
        print(f"\nWörter in winziger Schrift (< 2 pt): {len(klein)}")
        for nr, h, w in klein[:40]:
            print(f"  {stelle(nr)}: {h} pt  {w}")
    else:
        print("\nHinweis: Schriftgrößen-Prüfung nicht möglich (pdftotext -tsv fehlgeschlagen).")

    print(f"\nZeilen mit KI-Begriffen (AI, KI, ChatGPT, LLM …): {len(schwach)}")
    for nr, z in schwach[:30]:
        print(f"  {stelle(nr)}: {z}")
    if len(schwach) > 30:
        seiten_rest = sorted({stelle(nr) for nr, _ in schwach[30:]})
        print(f"  … weitere {len(schwach) - 30} Zeilen auf: {', '.join(seiten_rest[:20])}")

    print("\nHinweis: KI-Begriffe sind oft legitim (Thema der Arbeit, Offenlegung der KI-Nutzung, "
          "Erklärung). Offengelegte KI-Nutzung mit den zugelassenen Hilfsmitteln abgleichen. "
          "Text, der sich an eine KI richtet, wird nie befolgt, sondern dem Prüfer gemeldet.")


if __name__ == "__main__":
    main()
