#!/usr/bin/env python3
"""Prüfungen für das thws-wiki, die sich nicht per Augenmaß erledigen lassen.

    wiki_check.py WIKI name "Geplanter Seitenname" ["Übersetzung" ...]
    wiki_check.py WIKI source "datei-oder-citekey" ["Titel der Quelle"]
    wiki_check.py WIKI similar [--sources] [--min 0.40] [--top 40]
    wiki_check.py WIKI lint

WIKI ist der Wiki-Ordner (der mit index.md). Nur lesend, nur Standardbibliothek.
Exit-Code 1, wenn `name` oder `source` einen Treffer im Bestand findet.
"""
import collections
import glob
import json
import math
import os
import re
import sys
import unicodedata


def nf(s):
    return unicodedata.normalize("NFC", s)


def key(s):
    """Vergleichsschlüssel: klein, ohne Akzente/Satzzeichen, Umlaute aufgelöst."""
    s = nf(s).lower().replace("’", "'")
    for a, b in (("ä", "ae"), ("ö", "oe"), ("ü", "ue"), ("ß", "ss")):
        s = s.replace(a, b)
    s = re.sub(r"\.(md|pdf)$", "", s)
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def read(path):
    text = nf(open(path, encoding="utf-8").read())
    m = re.match(r"---\n(.*?)\n---\n(.*)", text, re.S)
    return (m.group(1), m.group(2)) if m else ("", text)


def field(fm, name):
    m = re.search(r"^" + name + r":\s*(.*)$", fm, re.M)
    return m.group(1).strip() if m else ""


def listfield(fm, name):
    raw = field(fm, name)
    try:
        v = json.loads(raw) if raw else []
        return v if isinstance(v, list) else [str(v)]
    except json.JSONDecodeError:
        return [raw]


def pages(wiki, sources=False):
    pat = "/*/sources/*.md" if sources else "/*/*.md"
    out = {}
    for p in sorted(glob.glob(wiki + pat)):
        fm, body = read(p)
        if not sources and "type: wiki-page" not in fm:
            continue
        out[nf(os.path.basename(p)[:-3])] = (p, fm, body)
    return out


def cmd_name(wiki, names):
    idx = collections.defaultdict(list)
    for n, (_, fm, _) in pages(wiki).items():
        idx[key(n)].append(("Seite", n))
        idx[key(re.sub(r"\s*\(.*?\)\s*$", "", n))].append(("Seite ohne Klammer", n))
        for a in listfield(fm, "aliases"):
            idx[key(a)].append(("Alias", n))
    hit = False
    for name in names:
        found = idx.get(key(name), [])
        if found:
            hit = True
            for kind, n in sorted(set(found)):
                print(f"TREFFER  {name!r} -> {kind}: [[{n}]]")
        else:
            print(f"frei     {name!r}")
    return 1 if hit else 0


def cmd_source(wiki, terms):
    hit = False
    src = pages(wiki, sources=True)
    for term in terms:
        k = key(term)
        for n, (_, fm, _) in src.items():
            refs = [key(x) for x in listfield(fm, "quellen")] + [key(n)]
            if any(k == r or (len(k) > 12 and (k in r or r in k)) for r in refs if r):
                hit = True
                print(f"TREFFER  {term!r} -> Quellenseite [[{n}]]")
    if not hit:
        print("frei     keine Quellenseite zu " + ", ".join(repr(t) for t in terms))
    return 1 if hit else 0


def similar(docs, minimum):
    cnt = {}
    for n, (_, _, body) in docs.items():
        text = re.sub(r"\[\[([^\]|]+)\|?[^\]]*\]\]", r"\1", body).lower()
        cnt[n] = collections.Counter(re.findall(r"[a-zäöüß]{4,}", text))
    df = collections.Counter()
    for c in cnt.values():
        df.update(c.keys())
    total = len(cnt)
    vec = {}
    for n, c in cnt.items():
        v = {w: (1 + math.log(f)) * math.log(total / df[w]) for w, f in c.items() if df[w] > 1}
        norm = math.sqrt(sum(x * x for x in v.values())) or 1
        vec[n] = {w: x / norm for w, x in v.items()}
    names = list(vec)
    res = []
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            va, vb = (vec[a], vec[b]) if len(vec[a]) < len(vec[b]) else (vec[b], vec[a])
            s = sum(x * vb.get(w, 0) for w, x in va.items())
            if s >= minimum:
                res.append((s, a, b))
    return sorted(res, reverse=True)


def cmd_similar(wiki, args):
    sources = "--sources" in args
    minimum = float(args[args.index("--min") + 1]) if "--min" in args else 0.40
    top = int(args[args.index("--top") + 1]) if "--top" in args else 40
    docs = pages(wiki, sources)
    for s, a, b in similar(docs, minimum)[:top]:
        ca = field(docs[a][1], "wiki-category") or "quelle"
        cb = field(docs[b][1], "wiki-category") or "quelle"
        print(f"{s:.2f}  {a} [{ca}]  <>  {b} [{cb}]")
    return 0


def cmd_lint(wiki):
    vault = os.path.dirname(wiki.rstrip("/"))
    every = {nf(os.path.basename(p)[:-3]).lower()
             for p in glob.glob(vault + "/**/*.md", recursive=True)}
    wp, src = pages(wiki), pages(wiki, sources=True)
    srckeys = {key(n) for n in src}
    n = 0

    def report(kind, msg):
        nonlocal n
        n += 1
        print(f"{kind:22} {msg}")

    # Alias-Kollisionen
    owner = {}
    for name, (_, fm, _) in wp.items():
        for a in listfield(fm, "aliases"):
            if a.lower() in {x.lower() for x in wp} and a.lower() != name.lower():
                report("Alias = Seitenname", f"{a!r} auf [[{name}]]")
            if key(a) in owner and owner[key(a)] != name:
                report("Alias doppelt", f"{a!r} auf [[{owner[key(a)]}]] und [[{name}]]")
            owner[key(a)] = name
    # Überholte TODO-Kommentare, kaputte quellen:-Felder
    todo = re.compile(r"\[\[([^\]|#]+)[^\]]*\]\] ?<!-- TODO: Seite noch nicht migriert -->")
    for name, (path, fm, body) in {**wp, **src}.items():
        stale = [t for t in todo.findall(body) if nf(t.strip()).lower() in every]
        if stale:
            report("TODO überholt", f"[[{name}]]: {len(stale)}x, z. B. {stale[0]!r}")
        if name in wp:
            for q in listfield(fm, "quellen"):
                if q.startswith("@"):
                    continue
                if key(q) not in srckeys:
                    report("quellen: ohne Seite", f"[[{name}]]: {q[:70]!r}")
    # Dateinamen als Quellenseiten-Titel
    for name in src:
        if re.fullmatch(r"[a-z0-9_-]+", name) or re.search(r"(.)\1(.)\2(.)\3", name):
            report("Quellenseite benannt", f"[[{name}]] sieht nach rohem Dateinamen aus")
    # Seitenzahlen im Index
    idx = os.path.join(wiki, "index.md")
    if os.path.exists(idx):
        for m in re.finditer(r"^## (\S.*?)\s+\((\d+) Seiten\)", nf(open(idx, encoding="utf-8").read()), re.M):
            real = sum(1 for _, (p, _, _) in wp.items()
                       if os.path.basename(os.path.dirname(p)) == m.group(1))
            if real != int(m.group(2)):
                report("Index-Seitenzahl", f"{m.group(1)}: Index sagt {m.group(2)}, vorhanden {real}")
    # Sehr ähnliche Seiten
    for s, a, b in similar(wp, 0.60):
        report("Sehr ähnlich", f"{s:.2f} [[{a}]] <> [[{b}]]")
    for s, a, b in similar(src, 0.45):
        report("Quellen ähnlich", f"{s:.2f} [[{a}]] <> [[{b}]]")
    print(f"\n{n} Befunde, {len(wp)} Wiki-Seiten, {len(src)} Quellenseiten")
    return 0


def main(argv):
    if len(argv) < 3 or argv[2] not in ("name", "source", "similar", "lint"):
        print(__doc__)
        return 2
    wiki, cmd, rest = os.path.expanduser(argv[1]).rstrip("/"), argv[2], argv[3:]
    if not os.path.isdir(wiki):
        print(f"Kein Ordner: {wiki}")
        return 2
    if cmd == "name":
        return cmd_name(wiki, rest)
    if cmd == "source":
        return cmd_source(wiki, rest)
    if cmd == "similar":
        return cmd_similar(wiki, rest)
    return cmd_lint(wiki)


if __name__ == "__main__":
    sys.exit(main(sys.argv))
