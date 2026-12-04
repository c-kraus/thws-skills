"""One HeyGen upload batch for the clips of several videos (series production: a whole chapter or book).

Usage (always with python3 -I; run in the course folder, e.g. ~/Movies/THWS-Videos/<course>/):
  python3 -I batch.py files SLUG [SLUG ...]
      -> prints the "files" list for create_asset_upload_batch: every SLUG/clips/c*.mp4, sorted, slug by slug.
  python3 -I batch.py expand TEMPLATE.txt LINES.txt BATCH_ID OUT.json
      -> rebuilds the full batch response from a compact transcript (see below) and checks it.
  python3 -I batch.py upload OUT.json SLUG [SLUG ...]
      -> splits the batch over the slugs (same order as `files`), writes SLUG/clips/batch.json, runs upload.py.

Why a compact transcript: the batch response has to be written to disk by hand, and each presigned URL is ~600
characters. All URLs of one batch share everything except the asset id and the signature. So save
  TEMPLATE.txt  the first item's upload_url, verbatim (one line)
  LINES.txt     one line per item: "<asset_id> <signature>"  (the X-Amz-Signature value, 64 hex characters)
`expand` checks every line (32-hex asset id, 64-hex signature, no duplicates) and that the count matches.
A typo in a signature still passes the format check and shows up as 403 for that file: request a one-item batch
for it, upload it alone and add its asset id to that slug's clips/assets.json.

After `upload`: complete_asset_batch, then get_asset_batch until every item is "completed". Rendering before that
fails with 400 "asset not found" (no credits charged, but wasted rounds).
The template URL contains account-specific path parts: keep TEMPLATE.txt in the course folder, never in a repo.
"""
import json, os, pathlib, re, subprocess, sys

UPLOAD = pathlib.Path(__file__).with_name("upload.py")


def clips(slug):
    files = sorted((pathlib.Path(slug) / "clips").glob("c*.mp4"))
    if not files:
        sys.exit(f"{slug}: no clips/c*.mp4")
    return files


def cmd_files(slugs):
    out = []
    for s in slugs:
        for f in clips(s):
            out.append({"filename": f"{pathlib.Path(s).name}_{f.name}", "content_type": "video/mp4",
                        "size_bytes": f.stat().st_size})
    print(json.dumps(out))
    print(f"{len(out)} files", file=sys.stderr)


def cmd_expand(template, lines, batch_id, out):
    tpl = pathlib.Path(template).read_text().strip()
    m = re.match(r"(https://[^?]+/)([0-9a-f]{32})(\?.*X-Amz-Signature=)([0-9a-f]{64})(.*)$", tpl)
    if not m:
        sys.exit("TEMPLATE.txt is not an upload_url with asset id and X-Amz-Signature")
    head, _, mid, _, tail = m.groups()
    items, seen, bad = [], set(), 0
    for n, line in enumerate(pathlib.Path(lines).read_text().split("\n"), 1):
        if not line.strip():
            continue
        parts = line.split()
        if len(parts) != 2 or not re.fullmatch(r"[0-9a-f]{32}", parts[0]) or not re.fullmatch(r"[0-9a-f]{64}", parts[1]):
            print(f"line {n}: expected '<32-hex asset_id> <64-hex signature>': {line!r}"); bad += 1; continue
        if parts[0] in seen:
            print(f"line {n}: duplicate asset id {parts[0]}"); bad += 1
        seen.add(parts[0])
        items.append({"asset_id": parts[0], "upload_url": f"{head}{parts[0]}{mid}{parts[1]}{tail}",
                      "upload_headers": {"content-type": "video/mp4", "x-amz-server-side-encryption": "AES256"}})
    if bad:
        sys.exit(f"{bad} bad line(s); compare LINES.txt with the batch response")
    pathlib.Path(out).write_text(json.dumps({"batch_id": batch_id, "items": items}))
    print(f"{len(items)} items -> {out}")


def cmd_upload(batch_path, slugs):
    batch = json.loads(pathlib.Path(batch_path).read_text())
    items, i, failed = batch["items"], 0, []
    need = sum(len(clips(s)) for s in slugs)
    if need != len(items):
        sys.exit(f"batch has {len(items)} items, the slugs have {need} clips: same slugs, same order as `files`?")
    for s in slugs:
        files = clips(s)
        sub = {"batch_id": batch["batch_id"], "items": items[i:i + len(files)]}
        i += len(files)
        bj = pathlib.Path(s) / "clips" / "batch.json"
        bj.write_text(json.dumps(sub))
        r = subprocess.run([sys.executable, "-I", str(UPLOAD), str(bj), *map(str, files)], capture_output=True, text=True)
        ok = r.returncode == 0
        print(f"{s}: {'ok' if ok else 'FAILED'} ({len(files)} clips)")
        if not ok:
            print(r.stdout + r.stderr); failed.append(s)
    if failed:
        sys.exit(f"failed: {' '.join(failed)}")


def main():
    a = sys.argv[1:]
    if not a:
        sys.exit(__doc__)
    if a[0] == "files" and len(a) > 1:
        cmd_files(a[1:])
    elif a[0] == "expand" and len(a) == 5:
        cmd_expand(*a[1:])
    elif a[0] == "upload" and len(a) > 2:
        cmd_upload(a[1], a[2:])
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
