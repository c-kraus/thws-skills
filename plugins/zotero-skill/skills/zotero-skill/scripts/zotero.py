#!/usr/bin/env python3
"""zotero.py — Werkzeug des zotero-skill (nur Standardbibliothek).

Lesen läuft über die lokale API (localhost:23119), Schreiben über die Web-API.
Zugangsdaten kommen ausschließlich aus der Umgebung (ZOTERO_API_KEY,
ZOTERO_USER_ID). Liegen sie nur in der interaktiven Shell, so aufrufen:

    zsh -ic 'python3 ~/.claude/skills/zotero-skill/scripts/zotero.py status'

Befehle (Details: --help je Befehl):
  status                         lokale API und Web-API prüfen
  search BEGRIFF                 Bibliothek durchsuchen
  item KEY                       Metadaten und Abstract eines Eintrags
  collections                    Sammlungen auflisten
  coll-items COLLKEY             Einträge einer Sammlung
  pdf KEY [--text] [--pages A-B] PDF-Anhänge finden (verknüpft oder im Storage), optional Text
  dupes --doi D --title T        Dublettenprüfung gegen die ganze Bibliothek
  create DATEI.json [--collection K]   Einträge anlegen, Dubletten werden übersprungen
  new-collection NAME [--parent K]     Sammlung anlegen
  attach KEY PDF [--linked-dir ORDNER] PDF anhängen (Upload oder verknüpfte Datei)
  missing COLLKEY [--dir ORDNER] Einträge ohne lesbares PDF: Liste zum Selbstbeschaffen
  trash KEY…                     Einträge in den Papierkorb (nie endgültig löschen)
  trash-collection COLLKEY       Sammlung in den Papierkorb
"""
import argparse
import datetime as dt
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

LOCAL = "http://localhost:23119/api/users/0"
WEB = "https://api.zotero.org"
LOG = os.path.expanduser("~/.claude/zotero-skill/created.jsonl")
DATA_DIR = os.environ.get("ZOTERO_DATA_DIR", os.path.expanduser("~/Zotero"))


# ---------------------------------------------------------------- HTTP

class NotSynced(Exception):
    """Eintrag ist der lokalen API (noch) nicht bekannt."""


def local(path, raw=False):
    req = urllib.request.Request(LOCAL + path, headers={"Zotero-Allowed-Request": "true"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            body = r.read()
            return body.decode() if raw else json.loads(body), r.headers
    except urllib.error.HTTPError as e:
        if e.code == 404:
            raise NotSynced(f"Lokal nicht gefunden: {path} (nach einem Schreibvorgang erst nach dem nächsten Sync sichtbar)")
        sys.exit(f"Lokale Zotero-API: HTTP {e.code} bei {path}")
    except urllib.error.URLError as e:
        sys.exit(f"Lokale Zotero-API nicht erreichbar ({e}). Läuft Zotero?")


def local_all(path):
    """Alle Seiten einer lokalen Abfrage (100 je Seite)."""
    out, start = [], 0
    sep = "&" if "?" in path else "?"
    while True:
        page, _ = local(f"{path}{sep}format=json&limit=100&start={start}")
        out.extend(page)
        if len(page) < 100:
            return out
        start += 100


def creds():
    key, uid = os.environ.get("ZOTERO_API_KEY"), os.environ.get("ZOTERO_USER_ID")
    if not (key and uid):
        sys.exit("ZOTERO_API_KEY / ZOTERO_USER_ID fehlen in der Umgebung. "
                 "Aufruf über: zsh -ic 'python3 <pfad>/zotero.py …'")
    return key, uid


def web(method, path, data=None, headers=None, form=False):
    key, uid = creds()
    h = {"Zotero-API-Key": key, "Zotero-API-Version": "3"}
    if data is not None:
        h["Content-Type"] = "application/x-www-form-urlencoded" if form else "application/json"
        data = (urllib.parse.urlencode(data) if form else json.dumps(data)).encode()
    h.update(headers or {})
    req = urllib.request.Request(f"{WEB}/users/{uid}{path}", data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            body = r.read()
            return r.status, (json.loads(body) if body.strip() else {})
    except urllib.error.HTTPError as e:
        sys.exit(f"Web-API {method} {path}: HTTP {e.code} {e.read().decode()[:300]}")


# ---------------------------------------------------------------- Helfer

def norm_doi(s):
    s = (s or "").strip().lower()
    s = re.sub(r"^(https?://(dx\.)?doi\.org/|doi:\s*)", "", s)
    return s.rstrip(".")


def norm_title(s):
    s = unicodedata.normalize("NFKD", s or "").lower()
    return re.sub(r"[^a-z0-9]+", "", s)


def item_doi(d):
    if d.get("DOI"):
        return norm_doi(d["DOI"])
    m = re.search(r"(?im)^doi:\s*(\S+)", d.get("extra") or "")
    if m:
        return norm_doi(m.group(1))
    m = re.search(r"doi\.org/(10\.\S+)", d.get("url") or "")
    return norm_doi(m.group(1)) if m else ""


def year_of(d):
    m = re.search(r"(1[5-9]|20)\d{2}", d.get("date") or "")
    return m.group(0) if m else ""


def short(d):
    cr = ", ".join(c.get("lastName") or c.get("name", "?") for c in d.get("creators", [])[:2])
    return f"{d.get('title', '(ohne Titel)')} — {cr} ({year_of(d)})"


def library_index():
    """Alle Top-Level-Einträge der Bibliothek, einmal geladen."""
    return [it["data"] for it in local_all("/items/top")
            if it["data"].get("itemType") not in ("attachment", "note", "annotation")]


def find_dupes(index, doi="", title=""):
    doi, nt = norm_doi(doi), norm_title(title)
    hits = []
    for d in index:
        if doi and item_doi(d) == doi:
            hits.append(("DOI", d))
        elif nt and len(nt) > 12 and norm_title(d.get("title")) == nt:
            hits.append(("Titel", d))
    return hits


def log_created(kind, key, title):
    os.makedirs(os.path.dirname(LOG), exist_ok=True)
    with open(LOG, "a") as f:
        f.write(json.dumps({"key": key, "kind": kind, "title": title,
                            "at": dt.datetime.now().isoformat(timespec="seconds")},
                           ensure_ascii=False) + "\n")


def created_keys():
    if not os.path.exists(LOG):
        return set()
    with open(LOG) as f:
        return {json.loads(l)["key"] for l in f if l.strip()}


def attachment_path(d):
    """Dateipfad eines Anhangs: verknüpfte Datei oder Zotero-Storage."""
    mode = d.get("linkMode")
    if mode == "linked_file":
        p = d.get("path") or ""
        if p.startswith("attachments:"):
            base = os.environ.get("ZOTERO_LINKED_BASE", "")
            p = os.path.join(base, p[len("attachments:"):])
        return p
    if mode in ("imported_file", "imported_url"):
        return os.path.join(DATA_DIR, "storage", d["key"], d.get("filename") or "")
    return ""


def pdf_attachments(item_key):
    kids, _ = local(f"/items/{item_key}/children?format=json")
    out = []
    for k in kids:
        d = k["data"]
        if d.get("itemType") != "attachment":
            continue
        p = attachment_path(d)
        is_pdf = d.get("contentType") == "application/pdf" or p.lower().endswith(".pdf")
        if is_pdf:
            out.append({"key": d["key"], "linkMode": d.get("linkMode"), "path": p,
                        "exists": bool(p) and os.path.isfile(p), "title": d.get("title")})
    return out


def safe_name(s):
    return re.sub(r'[/\\:*?"<>|]+', " ", s).strip()[:150]


def suggest_filename(d):
    cr = d.get("creators", [])
    last = (cr[0].get("lastName") or cr[0].get("name", "Unbekannt")) if cr else "Unbekannt"
    if len(cr) == 2:
        last += f" und {cr[1].get('lastName') or cr[1].get('name', '')}"
    elif len(cr) > 2:
        last += " et al."
    return safe_name(f"{last} - {year_of(d)} - {d.get('title', '')}") + ".pdf"


# ---------------------------------------------------------------- Befehle

def cmd_status(a):
    try:
        _, h = local("/items?limit=1&format=keys", raw=True)
        print(f"LOKAL: ok ({h.get('Total-Results', '?')} Einträge)")
    except SystemExit as e:
        print(f"LOKAL: {e}")
    if os.environ.get("ZOTERO_API_KEY") and os.environ.get("ZOTERO_USER_ID"):
        st, info = web("GET", "/collections?limit=1")
        print(f"WEB:   ok (HTTP {st}), Schreiben möglich")
    else:
        print("WEB:   keine Zugangsdaten in der Umgebung, Aufruf über zsh -ic '…' versuchen")
    print(f"Protokoll selbst angelegter Einträge: {LOG} ({len(created_keys())} Keys)")


def cmd_search(a):
    q = urllib.parse.quote(a.query)
    extra = "&qmode=everything" if a.fulltext else ""
    items, _ = local(f"/items/top?q={q}{extra}&limit={a.limit}&format=json")
    for it in items:
        d = it["data"]
        print(f"[{d.get('itemType')}] {short(d)}\n  Key: {d['key']}  DOI: {item_doi(d) or '-'}")


def cmd_item(a):
    it, _ = local(f"/items/{a.key}?format=json")
    d = it["data"]
    for label, val in (("Titel", d.get("title")), ("Typ", d.get("itemType")),
                       ("Autoren", "; ".join(f"{c.get('lastName', c.get('name', ''))}, {c.get('firstName', '')}".strip(", ")
                                             for c in d.get("creators", []))),
                       ("Datum", d.get("date")),
                       ("Quelle", d.get("publicationTitle") or d.get("bookTitle") or d.get("publisher")),
                       ("DOI", item_doi(d)), ("URL", d.get("url")),
                       ("Sammlungen", ", ".join(d.get("collections", []))),
                       ("Abstract", d.get("abstractNote"))):
        print(f"{label + ':':12}{val or '-'}")
    for p in pdf_attachments(a.key):
        print(f"PDF:        [{p['linkMode']}] {'vorhanden' if p['exists'] else 'FEHLT'} {p['path']}")


def cmd_collections(a):
    colls = local_all("/collections")
    by_parent = {}
    for c in colls:
        by_parent.setdefault(c["data"].get("parentCollection") or None, []).append(c)

    def walk(parent, depth):
        for c in sorted(by_parent.get(parent, []), key=lambda x: x["data"]["name"].lower()):
            print(f"{'  ' * depth}{c['data']['name']}  [{c['data']['key']}, {c.get('meta', {}).get('numItems', '?')}]")
            walk(c["data"]["key"], depth + 1)
    walk(None, 0)


def cmd_coll_items(a):
    for it in local_all(f"/collections/{a.key}/items/top"):
        d = it["data"]
        print(f"- {short(d)}  [Key: {d['key']}, DOI: {item_doi(d) or '-'}]")


def cmd_pdf(a):
    pdfs = pdf_attachments(a.key)
    if not pdfs:
        sys.exit("Kein PDF-Anhang an diesem Eintrag.")
    for p in pdfs:
        print(f"[{p['linkMode']}] {'vorhanden' if p['exists'] else 'FEHLT'}: {p['path']}")
    if a.text:
        p = next((p for p in pdfs if p["exists"]), None)
        if not p:
            sys.exit("Datei liegt nicht auf der Platte (iCloud noch nicht geladen?).")
        if not shutil.which("pdftotext"):
            sys.exit("pdftotext fehlt (brew install poppler). Alternativ die Datei mit dem Read-Tool lesen.")
        cmd = ["pdftotext", "-layout"]
        if a.pages:
            first, _, last = a.pages.partition("-")
            cmd += ["-f", first, "-l", last or first]
        print(subprocess.run(cmd + [p["path"], "-"], capture_output=True, text=True).stdout)


def cmd_dupes(a):
    hits = find_dupes(library_index(), a.doi or "", a.title or "")
    if not hits:
        print("Keine Dublette gefunden.")
        return
    for why, d in hits:
        n = len(pdf_attachments(d["key"]))
        print(f"DUBLETTE ({why}): {short(d)}\n  Key: {d['key']}  Sammlungen: {d.get('collections')}  PDFs: {n}")
    sys.exit(2)


def cmd_create(a):
    with open(a.file) as f:
        items = json.load(f)
    if isinstance(items, dict):
        items = [items]
    index = library_index()
    todo = []
    for it in items:
        hits = find_dupes(index, it.get("DOI", ""), it.get("title", ""))
        if hits and not a.allow_duplicates:
            why, d = hits[0]
            print(f"ÜBERSPRUNGEN, schon vorhanden ({why}): {it.get('title', '')[:70]}\n"
                  f"  vorhandener Key: {d.get('key', '(steht doppelt in dieser Datei)')}  Sammlungen: {d.get('collections')}")
            continue
        if a.collection:
            it.setdefault("collections", [])
            if a.collection not in it["collections"]:
                it["collections"].append(a.collection)
        todo.append(it)
        index.append(it)  # Dubletten innerhalb der Datei abfangen
    if a.dry_run:
        print(f"Probelauf: {len(todo)} würden angelegt.")
        return
    for i in range(0, len(todo), 50):
        chunk = todo[i:i + 50]
        _, res = web("POST", "/items", chunk)
        for idx, key in res.get("success", {}).items():
            title = chunk[int(idx)].get("title", "")
            log_created("item", key, title)
            print(f"ANGELEGT {key}: {title[:70]}")
        for idx, err in res.get("failed", {}).items():
            print(f"FEHLER: {chunk[int(idx)].get('title', '')[:50]}: {err.get('message')}")


def cmd_new_collection(a):
    body = {"name": a.name}
    if a.parent:
        body["parentCollection"] = a.parent
    _, res = web("POST", "/collections", [body])
    key = res["success"]["0"]
    log_created("collection", key, a.name)
    print(f"Sammlung angelegt: {key}")


def cmd_attach(a):
    if not os.path.isfile(a.pdf):
        sys.exit(f"Datei nicht gefunden: {a.pdf}")
    with open(a.pdf, "rb") as f:
        data = f.read()
    if data[:5] != b"%PDF-":
        sys.exit("Das ist kein PDF (vermutlich eine HTML-Seite der Paywall).")
    md5 = hashlib.md5(data).hexdigest()
    try:  # lokal prüfen, ob dieselbe Datei schon dranhängt (frisch angelegte Einträge sind lokal noch unbekannt)
        existing = pdf_attachments(a.key)
    except NotSynced:
        existing = []
    for p in existing:
        if p["exists"]:
            with open(p["path"], "rb") as f:
                if hashlib.md5(f.read()).hexdigest() == md5:
                    sys.exit(f"Dieselbe Datei hängt schon an {a.key} ({p['key']}). Nichts getan.")
    _, parent = web("GET", f"/items/{a.key}")
    filename = a.name or suggest_filename(parent["data"])
    att = {"itemType": "attachment", "parentItem": a.key, "title": filename,
           "contentType": "application/pdf", "tags": [], "relations": {}}

    if a.linked_dir:  # verknüpfte Datei: in den Ordner kopieren, nur den Pfad eintragen
        os.makedirs(a.linked_dir, exist_ok=True)
        target = os.path.join(a.linked_dir, filename)
        if os.path.abspath(a.pdf) != os.path.abspath(target):
            if os.path.exists(target):
                sys.exit(f"Zieldatei existiert schon: {target}")
            shutil.copy2(a.pdf, target)
        att.update({"linkMode": "linked_file", "path": target})
        _, res = web("POST", "/items", [att])
        key = res["success"]["0"]
        log_created("attachment", key, filename)
        print(f"Verknüpfter Anhang {key} → {target}")
        return

    att.update({"linkMode": "imported_file", "filename": filename})
    _, res = web("POST", "/items", [att])
    key = res["success"]["0"]
    log_created("attachment", key, filename)
    mtime = int(os.path.getmtime(a.pdf) * 1000)
    _, auth = web("POST", f"/items/{key}/file",
                  {"md5": md5, "filename": filename, "filesize": len(data), "mtime": mtime},
                  headers={"If-None-Match": "*"}, form=True)
    if auth.get("exists"):
        print(f"Anhang {key}: Datei lag schon auf dem Server (Antwort 'exists', das ist normal).")
        return
    body = auth["prefix"].encode() + data + auth["suffix"].encode()
    up = urllib.request.Request(auth["url"], data=body,
                                headers={"Content-Type": auth["contentType"]}, method="POST")
    urllib.request.urlopen(up, timeout=300)
    web("POST", f"/items/{key}/file", {"upload": auth["uploadKey"]},
        headers={"If-None-Match": "*"}, form=True)
    print(f"Anhang {key} hochgeladen ({len(data) // 1024} kB): {filename}")


def cmd_missing(a):
    rows = []
    for it in local_all(f"/collections/{a.key}/items/top"):
        d = it["data"]
        if d.get("itemType") in ("attachment", "note"):
            continue
        pdfs = pdf_attachments(d["key"])
        if any(p["exists"] for p in pdfs):
            continue
        rows.append((d, "PDF verknüpft, Datei fehlt" if pdfs else "kein PDF"))
    if not rows:
        print("Alle Einträge der Sammlung haben ein lesbares PDF.")
        return
    print(f"## Diese {len(rows)} PDFs bitte selbst beschaffen\n")
    if a.dir:
        print(f"Zielordner: `{a.dir}`\n")
    print("| Quelle | Link | Dateiname | Stand |\n|---|---|---|---|")
    for d, why in rows:
        doi = item_doi(d)
        link = f"https://doi.org/{doi}" if doi else (d.get("url") or "ohne DOI/URL")
        print(f"| {short(d)} [{d['key']}] | {link} | `{suggest_filename(d)}` | {why} |")
    print("\nDanach je Datei: zotero.py attach KEY DATEI" + (f' --linked-dir "{a.dir}"' if a.dir else ""))


def cmd_trash(a):
    mine = created_keys()
    for key in a.keys:
        st, it = web("GET", f"/items/{key}")
        d = it["data"]
        title = d.get("title", "")[:60]
        if d.get("deleted"):
            print(f"{key}: liegt schon im Papierkorb")
            continue
        _, kids = web("GET", f"/items/{key}/children")
        if kids and not a.with_children:
            print(f"{key}: NICHT verschoben, hat {len(kids)} Kinder (Anhänge/Notizen). "
                  f"Nur mit --with-children nach Rückfrage. {title}")
            continue
        if key not in mine and not a.user_confirmed:
            print(f"{key}: NICHT verschoben, steht nicht im Protokoll selbst angelegter Einträge. "
                  f"Erst den Nutzer fragen, dann --user-confirmed. {title}")
            continue
        web("PATCH", f"/items/{key}", {"deleted": 1},
            headers={"If-Unmodified-Since-Version": str(it["version"])})
        print(f"{key}: im Papierkorb (wiederherstellbar). {title}")


def cmd_trash_collection(a):
    st, c = web("GET", f"/collections/{a.key}")
    if a.key not in created_keys() and not a.user_confirmed:
        sys.exit("Sammlung steht nicht im Protokoll selbst angelegter Einträge. "
                 "Erst den Nutzer fragen, dann --user-confirmed.")
    web("PATCH", f"/collections/{a.key}", {"deleted": True},
        headers={"If-Unmodified-Since-Version": str(c["version"])})
    print(f"Sammlung {a.key} ({c['data']['name']}) im Papierkorb. Die Einträge darin bleiben unberührt.")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    s = p.add_subparsers(dest="cmd", required=True)
    s.add_parser("status").set_defaults(f=cmd_status)
    x = s.add_parser("search"); x.add_argument("query"); x.add_argument("--limit", type=int, default=20)
    x.add_argument("--fulltext", action="store_true", help="auch Volltext und alle Felder"); x.set_defaults(f=cmd_search)
    x = s.add_parser("item"); x.add_argument("key"); x.set_defaults(f=cmd_item)
    s.add_parser("collections").set_defaults(f=cmd_collections)
    x = s.add_parser("coll-items"); x.add_argument("key"); x.set_defaults(f=cmd_coll_items)
    x = s.add_parser("pdf"); x.add_argument("key"); x.add_argument("--text", action="store_true")
    x.add_argument("--pages", help="z. B. 3-5"); x.set_defaults(f=cmd_pdf)
    x = s.add_parser("dupes"); x.add_argument("--doi"); x.add_argument("--title"); x.set_defaults(f=cmd_dupes)
    x = s.add_parser("create"); x.add_argument("file"); x.add_argument("--collection")
    x.add_argument("--dry-run", action="store_true"); x.add_argument("--allow-duplicates", action="store_true")
    x.set_defaults(f=cmd_create)
    x = s.add_parser("new-collection"); x.add_argument("name"); x.add_argument("--parent"); x.set_defaults(f=cmd_new_collection)
    x = s.add_parser("attach"); x.add_argument("key"); x.add_argument("pdf")
    x.add_argument("--linked-dir", help="Datei dorthin kopieren und als verknüpfte Datei eintragen")
    x.add_argument("--name", help="Dateiname, sonst 'Autor - Jahr - Titel.pdf'"); x.set_defaults(f=cmd_attach)
    x = s.add_parser("missing"); x.add_argument("key"); x.add_argument("--dir"); x.set_defaults(f=cmd_missing)
    x = s.add_parser("trash"); x.add_argument("keys", nargs="+")
    x.add_argument("--with-children", action="store_true"); x.add_argument("--user-confirmed", action="store_true")
    x.set_defaults(f=cmd_trash)
    x = s.add_parser("trash-collection"); x.add_argument("key"); x.add_argument("--user-confirmed", action="store_true")
    x.set_defaults(f=cmd_trash_collection)
    a = p.parse_args()
    try:
        a.f(a)
    except NotSynced as e:
        sys.exit(str(e))


if __name__ == "__main__":
    main()
