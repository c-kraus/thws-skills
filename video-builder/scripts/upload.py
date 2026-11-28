"""Upload clips or slide images to the presigned URLs of a HeyGen asset batch.

Usage (always with python3 -I):
  python3 -I upload.py BATCH.json FILE [FILE ...]

BATCH.json is the text result of the HeyGen tool create_asset_upload_batch, saved verbatim
(it contains "items" with "asset_id", "upload_url" and "upload_headers"). The files must be
given in the same order as in the create_asset_upload_batch call.

Writes assets.json next to the first file: {"<filename>": "<asset_id>", ...}. studio.py reads it,
so scenes can refer to clips by file name. After the upload call complete_asset_batch and poll
get_asset_batch until every item is "completed".
"""
import json, pathlib, sys, urllib.request


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    batch = json.loads(pathlib.Path(sys.argv[1]).read_text())
    files = [pathlib.Path(f) for f in sys.argv[2:]]
    items = batch["items"]
    if len(items) != len(files):
        sys.exit(f"batch has {len(items)} items, but {len(files)} files were given")
    mapping, failed = {}, 0
    for it, f in zip(items, files):
        data = f.read_bytes()
        req = urllib.request.Request(it["upload_url"], data=data, method="PUT", headers=it.get("upload_headers", {}))
        try:
            with urllib.request.urlopen(req) as r:
                status = r.status
        except urllib.error.HTTPError as e:
            status = e.code
        ok = 200 <= status < 300
        failed += not ok
        print(f"{'ok ' if ok else 'ERR'} {status} {f.name} -> {it['asset_id']}")
        mapping[f.name] = it["asset_id"]
    out = files[0].parent / "assets.json"
    old = json.loads(out.read_text()) if out.exists() else {}
    out.write_text(json.dumps({**old, **mapping}, indent=2))
    print(f"asset ids -> {out}")
    if failed:
        sys.exit(f"{failed} upload(s) failed; presigned URLs expire after 24 h, request a new batch if needed")


if __name__ == "__main__":
    main()
