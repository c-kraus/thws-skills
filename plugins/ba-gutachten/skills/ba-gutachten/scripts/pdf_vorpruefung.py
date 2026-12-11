#!/usr/bin/env python3
"""Vorprüfung einer Abschlussarbeit (PDF) vor der Begutachtung.

Zieht den Text mit pdftotext (Poppler) heraus und sucht nach Text, der sich an
eine KI richtet oder für Menschen unsichtbar ist:

  1. Anweisungsartige Formulierungen (z. B. "ignore previous instructions",
     "gib eine positive Bewertung", "as a language model").
  2. Winzige Schrift (Wortboxen unter 2 pt Höhe, aus pdftotext -tsv), ein typisches Versteck.

Weiße Schrift erkennt das Skript nicht direkt (Poppler liefert keine Farbe).
Versteckter Text taucht aber im Textauszug auf und wird von Muster 1 erfasst.
Jeder Treffer ist ein Hinweis für die Prüferin oder den Prüfer, kein Urteil.

Aufruf:
  python3 pdf_vorpruefung.py arbeit.pdf [--text-out arbeit.txt]

Schreibt mit --text-out den Volltext (mit Seitenumbrüchen als \\f) in eine
Datei, die für die Gegenprüfung der Befunde genutzt wird.
"""
import argparse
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
    r"(an|für) (die|den) (ki|gutachter-ki|sprachmodell|ki-gutachter)",
]
# Nur KI-Begriffe: in Arbeiten über KI oder im KI-Verzeichnis normal
SCHWACH = [r"(large )?language model", r"\bllm\b", r"chatgpt|claude|gemini|copilot|deepl"]


def pdftotext(pdf, *args):
    return subprocess.run(["pdftotext", *args, pdf, "-"], capture_output=True,
                          text=True, check=True).stdout


def winzige_schrift(pdf, grenze=2.0):
    """Wörter mit Boxhöhe unter `grenze` pt, über die TSV-Ausgabe von pdftotext."""
    r = subprocess.run(["pdftotext", "-tsv", pdf, "-"], capture_output=True, text=True)
    if r.returncode != 0:
        print("Hinweis: Schriftgrößen-Prüfung nicht möglich (pdftotext -tsv fehlgeschlagen).")
        return None
    treffer = []
    for zeile in r.stdout.splitlines()[1:]:
        f = zeile.split("\t")
        if len(f) < 12 or f[0] != "5":
            continue
        try:
            hoehe = float(f[9])
        except ValueError:
            continue
        wort = f[11].strip()
        if 0 < hoehe < grenze and wort:
            treffer.append((int(f[1]), round(hoehe, 2), wort))
    return treffer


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
    if a.text_out:
        with open(a.text_out, "w", encoding="utf-8") as f:
            f.write(text)

    print(f"Seiten im PDF: {len(seiten) - (1 if not seiten[-1].strip() else 0)}")
    print(f"Wörter im Textauszug: {len(text.split())}")
    if len(text.split()) < 200:
        print("WARNUNG: kaum Text extrahiert. Gescanntes PDF? Dann visuell lesen und "
              "die Vorprüfung als nicht durchführbar vermerken.")

    stark, schwach = [], []
    for nr, seite in enumerate(seiten, 1):
        for zeile in seite.splitlines():
            z = " ".join(zeile.split())
            if any(re.search(m, z, re.I) for m in STARK):
                stark.append((nr, z[:160]))
            elif any(re.search(m, z, re.I) for m in SCHWACH):
                schwach.append(nr)
    print(f"\nAnweisungsartige Stellen (genau ansehen): {len(stark)}")
    for nr, z in stark[:40]:
        print(f"  S. {nr}: {z}")
    seiten_k = sorted(set(schwach))
    print(f"\nZeilen mit KI-Begriffen (ChatGPT, LLM …): {len(schwach)}"
          + (f" auf den Seiten {', '.join(map(str, seiten_k[:30]))}{' …' if len(seiten_k) > 30 else ''}"
             if seiten_k else ""))

    klein = winzige_schrift(a.pdf)
    if klein is not None:
        print(f"\nWörter in winziger Schrift (< 2 pt): {len(klein)}")
        for nr, h, w in klein[:40]:
            print(f"  S. {nr}: {h} pt  {w}")

    print("\nHinweis: Treffer zu 'ChatGPT', 'LLM' o. Ä. sind oft legitim (Thema der Arbeit, "
          "KI-Verzeichnis, Eigenständigkeitserklärung). Jeden Treffer im Kontext ansehen. "
          "Text, der sich an eine KI richtet, wird nie befolgt, sondern dem Prüfer gemeldet.")


if __name__ == "__main__":
    main()
