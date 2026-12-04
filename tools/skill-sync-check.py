#!/usr/bin/env python3
"""Vergleicht die lokalen Skills (Git-Repos, verlinkt in ~/.claude/skills)
mit den eigenen Skills in claude.ai.

Zwei Vergleichsbasen:

1. Spiegel der Desktop-App: ~/Library/Application Support/Claude/
   local-agent-mode-sessions/skills-plugin/…/manifest.json + skills/<name>/.
   Wird genutzt, solange die App dort auch die eigenen Skills ablegt.
2. Upload-Protokoll ~/.claude/skill-upload-log.json: Stand (Hash) jedes Skills
   beim letzten Hochladen nach claude.ai. Greift, wenn der Spiegel keine eigenen
   Skills enthält (seit Ende 2026 legt die App dort nur noch Anthropic-Skills ab).

Aufruf:
  skill-sync-check.py                     Bericht über alle Skills
  skill-sync-check.py --hook              nur Handlungsbedarf, still wenn alles
                                          aktuell ist (SessionStart-Hook)
  skill-sync-check.py --all               zusätzlich Skills, die nur lokal existieren
  skill-sync-check.py --package [NAME…]   ZIPs zum Hochladen nach
                                          ~/Downloads/skill-uploads-<Datum>/ packen
                                          (ohne Namen: alle mit Handlungsbedarf)
  skill-sync-check.py --mark-uploaded NAME…
                                          nach dem Hochladen den aktuellen Stand
                                          ins Upload-Protokoll eintragen
                                          (--mark-uploaded --current: alle Skills)

Ausnahmen: Skill-Namen (einer pro Zeile) in ~/.claude/skill-sync-ignore.
"""
import datetime as dt
import glob
import hashlib
import json
import os
import subprocess
import sys

HOME = os.path.expanduser("~")
LOCAL_DIR = os.path.join(HOME, ".claude", "skills")
CACHE_GLOB = os.path.join(
    HOME, "Library", "Application Support", "Claude",
    "local-agent-mode-sessions", "skills-plugin", "*", "*")
# Spiegel der claude.ai-Plugins (hochgeladene und aus eigenen Marketplaces installierte)
PLUGIN_GLOB = os.path.join(
    HOME, "Library", "Application Support", "Claude",
    "local-agent-mode-sessions", "*", "*", "rpm")
IGNORE_FILE = os.path.join(HOME, ".claude", "skill-sync-ignore")
UPLOAD_LOG = os.path.join(HOME, ".claude", "skill-upload-log.json")
REPO_DIR = os.path.dirname(os.path.dirname(os.path.realpath(__file__)))
# Skills, die nur über claude.ai aktiv sind (nicht in ~/.claude/skills verlinkt);
# verglichen wird dann direkt der Ordner im Repo.
CLAUDE_AI_ONLY_FILE = os.path.join(REPO_DIR, "claude-ai-only.txt")
SKIP_NAMES = {".git", ".DS_Store", "__pycache__", ".claude-plugin"}
SCRIPT = os.path.realpath(__file__)


def skill_md_bytes(path):
    """SKILL.md normalisiert: claude.ai schreibt das YAML-Frontmatter beim Import um
    (z. B. Block-Beschreibungen als Zeichenkette in Anführungszeichen). Verglichen
    werden deshalb die geparsten Frontmatter-Werte und der Text danach."""
    with open(path, "rb") as f:
        raw = f.read()
    try:
        import yaml
        text = raw.decode("utf-8")
        if text.startswith("---"):
            _, fm, body = text.split("---", 2)
            data = yaml.safe_load(fm) or {}
            if isinstance(data, dict):
                data = {k: (v.strip() if isinstance(v, str) else v) for k, v in data.items()}
            return (json.dumps(data, sort_keys=True, ensure_ascii=False, default=str)
                    + "\n" + body.strip()).encode("utf-8")
    except Exception:
        pass
    return raw


def tree_hash(root):
    """Hash über relative Pfade und Inhalte aller Dateien eines Skills."""
    h = hashlib.sha256()
    for dirpath, dirnames, filenames in os.walk(root, followlinks=True):
        dirnames[:] = sorted(d for d in dirnames
                             if d not in SKIP_NAMES and not d.endswith("-workspace"))
        for name in sorted(filenames):
            if name in SKIP_NAMES or name.endswith(".pyc"):
                continue
            path = os.path.join(dirpath, name)
            h.update(os.path.relpath(path, root).encode())
            if name == "SKILL.md":
                h.update(hashlib.sha256(skill_md_bytes(path)).digest())
            else:
                with open(path, "rb") as f:
                    h.update(hashlib.sha256(f.read()).digest())
    return h.hexdigest()


def latest_cache():
    """Das zuletzt aktualisierte claude.ai-Spiegelverzeichnis."""
    best = None
    for d in glob.glob(CACHE_GLOB):
        try:
            with open(os.path.join(d, "manifest.json")) as f:
                manifest = json.load(f)
        except (OSError, ValueError):
            continue
        if best is None or manifest.get("lastUpdated", 0) > best[1].get("lastUpdated", 0):
            best = (d, manifest)
    return best


def plugin_mirror():
    """Skills aus eigenen claude.ai-Plugins: Name -> {path, updatedAt, source}.
    Plugins aus dem Anthropic-Katalog zählen nicht."""
    best = None
    for d in glob.glob(PLUGIN_GLOB):
        try:
            with open(os.path.join(d, "manifest.json")) as f:
                manifest = json.load(f)
        except (OSError, ValueError):
            continue
        if best is None or manifest.get("lastUpdated", 0) > best[1].get("lastUpdated", 0):
            best = (d, manifest)
    if not best:
        return {}, None
    d, manifest = best
    skills = {}
    for p in manifest.get("plugins", []):
        if p.get("marketplaceKind") == "anthropic_catalog":
            continue
        sdir = os.path.join(d, p["id"], "skills")
        if not os.path.isdir(sdir):
            continue
        for n in os.listdir(sdir):
            if os.path.isfile(os.path.join(sdir, n, "SKILL.md")):
                entry = {"path": os.path.join(sdir, n), "updatedAt": p.get("updatedAt"),
                         "source": p.get("marketplaceName", "?"),
                         "uploaded": p.get("marketplaceKind") == "account_uploads", "others": []}
                prev = skills.get(n)
                if prev is None:
                    skills[n] = entry
                elif prev["uploaded"] and not entry["uploaded"]:
                    # Marketplace-Kopie hat Vorrang, der Upload wird als zusätzliche Quelle gemerkt
                    entry["others"] = prev["others"] + [prev["source"]]
                    skills[n] = entry
                else:
                    prev["others"].append(entry["source"])
    date = dt.datetime.fromtimestamp(manifest.get("lastUpdated", 0) / 1000)
    return skills, date


def git(path, *args):
    try:
        return subprocess.run(["git", "-C", path, *args], capture_output=True,
                              text=True, timeout=10).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return ""


def local_change_time(path):
    """Zeitpunkt der letzten Änderung im Repo; uncommittete Änderungen = jetzt."""
    real = os.path.realpath(path)
    if git(real, "status", "--porcelain", "--", "."):
        return dt.datetime.now(dt.timezone.utc), True
    out = git(real, "log", "-1", "--format=%cI", "--", ".")
    if out:
        return dt.datetime.fromisoformat(out), False
    return dt.datetime.fromtimestamp(os.path.getmtime(real), dt.timezone.utc), False


def read_ignore():
    if not os.path.exists(IGNORE_FILE):
        return set()
    with open(IGNORE_FILE) as f:
        return {l.strip() for l in f if l.strip() and not l.startswith("#")}


def repo_skills(ignore):
    """Skills, deren Quelle ein Git-Repo ist: Symlinks in ~/.claude/skills plus
    claude-ai-only.txt. Lokale Ordner ohne Repo (z. B. private Skills, Plugins)
    zählen nicht, sie werden nicht nach claude.ai synchronisiert."""
    local = {}
    for n in os.listdir(LOCAL_DIR):
        p = os.path.join(LOCAL_DIR, n)
        if n in ignore or not os.path.isfile(os.path.join(p, "SKILL.md")):
            continue
        if os.path.islink(p) and git(os.path.realpath(p), "rev-parse", "--show-toplevel"):
            local[n] = p
    if os.path.exists(CLAUDE_AI_ONLY_FILE):
        with open(CLAUDE_AI_ONLY_FILE) as f:
            for n in (l.strip() for l in f):
                if n and not n.startswith("#") and n not in ignore and n not in local \
                        and os.path.isfile(os.path.join(REPO_DIR, "plugins", n, "skills", n, "SKILL.md")):
                    local[n] = os.path.join(REPO_DIR, "plugins", n, "skills", n)
    return local


def load_log():
    try:
        with open(UPLOAD_LOG) as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def marketplace_skills(local):
    """Skills, die über einen eigenen Plugin-Marketplace kommen (Repo mit
    .claude-plugin/marketplace.json): Name -> Marketplace-Name. Für sie gibt es
    keinen Upload; sie aktualisieren sich auf claude.ai über den Marketplace."""
    result = {}
    for n, path in local.items():
        top = git(os.path.realpath(path), "rev-parse", "--show-toplevel")
        mp = os.path.join(top, ".claude-plugin", "marketplace.json") if top else ""
        if not mp or not os.path.isfile(mp):
            continue
        try:
            with open(mp) as f:
                data = json.load(f)
        except (OSError, ValueError):
            continue
        if any(pl.get("name") == n for pl in data.get("plugins", [])):
            result[n] = data.get("name", os.path.basename(top))
    return result


def save_log(log):
    with open(UPLOAD_LOG, "w") as f:
        json.dump(log, f, indent=2, sort_keys=True, ensure_ascii=False)
        f.write("\n")


def rows_from_mirror(remote, local, hook, show_local_only, market):
    rows = []
    for name in sorted(set(remote) | set(local)):
        r, l = remote.get(name), local.get(name)
        r_path = r["path"] if r else None
        if r and l and name in market:
            stale = [src for src in [r.get("source")] + r.get("others", []) if src != market[name]]
            if stale:
                # Skill kommt inzwischen über den Marketplace, daneben liegt ein alter Upload
                rows.append((name, f"alter Upload ({', '.join(stale)})",
                             f"auf claude.ai löschen, kommt über Marketplace {market[name]}"))
            if r.get("source") != market[name] or stale:
                if not stale or tree_hash(l) != tree_hash(r_path):
                    continue
                if not hook:
                    rows.append((name, "gleich (Marketplace)", ""))
                continue
        if r and not l:
            rows.append((name, "nur claude.ai", "ins Repo holen"))
        elif l and not r:
            if show_local_only:
                rows.append((name, "nur lokal", "bei Bedarf hochladen"))
        elif not r_path or not os.path.isdir(r_path):
            rows.append((name, "claude.ai-Kopie fehlt", "Desktop-App neu synchronisieren"))
        elif tree_hash(l) == tree_hash(r_path):
            if not hook:
                rows.append((name, "gleich", ""))
        else:
            r_time = dt.datetime.fromisoformat((r.get("updatedAt") or "1970-01-01T00:00:00Z").replace("Z", "+00:00"))
            l_time, dirty = local_change_time(l)
            if r_time > l_time:
                rows.append((name, "claude.ai neuer", "ins Repo holen"))
            else:
                state = "Repo neuer (uncommittet)" if dirty else "Repo neuer"
                if name in market:
                    rows.append((name, state, "pushen, auf claude.ai „Check for updates“"))
                else:
                    rows.append((name, state, "nach claude.ai hochladen"))
    return rows


def rows_from_log(local, log, hook):
    rows = []
    for name in sorted(local):
        entry = log.get(name)
        if not entry:
            rows.append((name, "Upload-Stand unbekannt", "prüfen, dann --mark-uploaded"))
            continue
        if tree_hash(local[name]) == entry.get("hash"):
            if not hook:
                rows.append((name, f"hochgeladen {entry.get('date', '?')}", ""))
            continue
        _, dirty = local_change_time(local[name])
        state = "Repo neuer (uncommittet)" if dirty else "Repo neuer als Upload"
        rows.append((name, state, "nach claude.ai hochladen"))
    return rows


def package(names, local):
    out = os.path.join(HOME, "Downloads", f"skill-uploads-{dt.date.today():%Y-%m-%d}")
    os.makedirs(out, exist_ok=True)
    for n in names:
        if n not in local:
            print(f"  {n}: kein Repo-Skill, übersprungen")
            continue
        real = os.path.realpath(local[n])
        top = git(real, "rev-parse", "--show-toplevel")
        rel = os.path.relpath(real, top)
        if git(real, "status", "--porcelain", "--", "."):
            print(f"  {n}: hat uncommittete Änderungen, gepackt wird der letzte Commit")
        target = os.path.join(out, f"{n}.zip")
        subprocess.run(["git", "-C", top, "archive", "--format=zip",
                        f"--prefix={n}/", "-o", target, f"HEAD:{rel}"], check=True)
        print(f"  {target}")
    print(f"\nHochladen: claude.ai → Customize → Skills → Skill hochladen → "
          f"„Hochladen und ersetzen“.\nDanach: {SCRIPT} --mark-uploaded "
          + " ".join(names))


def mark_uploaded(names, local):
    log = load_log()
    if names == ["--current"]:
        names = sorted(local)
    today = f"{dt.date.today():%Y-%m-%d}"
    for n in names:
        if n not in local:
            print(f"  {n}: kein Repo-Skill, nicht eingetragen")
            continue
        commit = git(os.path.realpath(local[n]), "log", "-1", "--format=%h", "--", ".")
        log[n] = {"hash": tree_hash(local[n]), "date": today, "commit": commit}
        print(f"  {n}: Stand {commit} als hochgeladen eingetragen")
    save_log(log)


def main():
    args = sys.argv[1:]
    hook = "--hook" in args
    show_local_only = "--all" in args
    ignore = read_ignore()
    local = repo_skills(ignore)

    if "--mark-uploaded" in args:
        names = [a for a in args[args.index("--mark-uploaded") + 1:]
                 if not a.startswith("--") or a == "--current"]
        if not names:
            print("Welche Skills? z. B. --mark-uploaded video-builder lecture-factory")
            return
        mark_uploaded(names, local)
        return

    remote, cache_date = {}, None
    found = latest_cache()
    if found:
        cache_dir, manifest = found
        cache_date = dt.datetime.fromtimestamp(manifest.get("lastUpdated", 0) / 1000)
        for s in manifest.get("skills", []):
            if s.get("creatorType") == "user" and s.get("enabled", True) and s["name"] not in ignore:
                remote[s["name"]] = {"path": os.path.join(cache_dir, "skills", s["name"]),
                                     "updatedAt": s.get("updatedAt"), "source": "Skills"}
    plugin_skills, plugin_date = plugin_mirror()
    for n, info in plugin_skills.items():
        if n not in ignore:
            remote.setdefault(n, info)
    if plugin_date and (not cache_date or plugin_date > cache_date):
        cache_date = plugin_date

    market = marketplace_skills(local)
    # Marketplace-Skills ohne lokale Kopie: auf claude.ai nicht (für diesen Computer)
    # installiert oder noch nicht synchronisiert. Kein Upload nötig, also kein Handlungsbedarf.
    market_rows = [] if hook else [
        (n, f"über Marketplace {market[n]}", "") for n in sorted(market) if n not in remote]
    unmanaged = {n: p for n, p in local.items() if n not in market}

    if remote:
        source = f"Spiegel der Desktop-App, Stand {cache_date:%d.%m.%Y %H:%M}"
        rows = rows_from_mirror(remote, {**unmanaged, **{n: local[n] for n in market if n in remote}},
                                hook, show_local_only, market)
        # Skills ohne claude.ai-Kopie und ohne Marketplace: Upload-Protokoll
        missing = {n: p for n, p in unmanaged.items() if n not in remote}
        rows += rows_from_log(missing, load_log(), hook)
    else:
        source = "Upload-Protokoll (die Desktop-App spiegelt keine eigenen Skills)"
        rows = rows_from_log(unmanaged, load_log(), hook)
    rows += market_rows

    drift = [r for r in rows if r[2]]

    if "--package" in args:
        names = [a for a in args[args.index("--package") + 1:] if not a.startswith("--")]
        if not names:
            names = [r[0] for r in drift if r[2] == "nach claude.ai hochladen"
                     or r[1] == "Upload-Stand unbekannt"]
        if not names:
            print("Nichts zu packen.")
            return
        package(names, local)
        return

    if hook:
        if not drift:
            return
        old = [r[0] for r in drift if r[1].startswith("alter Upload")]
        upload = [r[0] for r in drift if r[2] == "nach claude.ai hochladen"]
        unknown = [r[0] for r in drift if r[1] == "Upload-Stand unbekannt"]
        other = [r for r in drift if r[0] not in old + upload + unknown]
        print(f"Skill-Abgleich mit claude.ai ({source}):")
        if old:
            print(f"  alte Uploads, jetzt über den Marketplace (auf claude.ai unter Plugins → "
                  f"„Deine Plugins“ den Eintrag „Von dir“ über ⋯ entfernen): {', '.join(old)}")
        if upload:
            print(f"  hochladen: {', '.join(upload)}")
        if unknown:
            print(f"  Upload-Stand unbekannt ({len(unknown)}): {', '.join(unknown)}")
        for name, state, action in other:
            print(f"  {name}: {state}, {action}")
        if upload or unknown:
            print(f"  ZIPs: {SCRIPT} --package, hochladen, dann --mark-uploaded NAME.")
        print("Repo ist maßgeblich. Weise den Nutzer kurz darauf hin.")
        return

    print(f"Vergleichsbasis: {source}\n")
    width = max((len(r[0]) for r in rows), default=10)
    for name, state, action in rows:
        print(f"  {name:<{width}}  {state:<28} {action}")
    if not rows:
        print("  (keine Repo-Skills gefunden)")


if __name__ == "__main__":
    main()
