"""Turn a video plan into the arguments for HeyGen create_video_from_studio, with timing and cost estimate.

Usage (always with python3 -I):
  python3 -I studio.py PLAN.json [--cast PATH]

The cast file (default ~/.config/thws-video/cast.json, template: references/cast.example.json)
holds avatar and voice IDs; they never go into the skill repo.

PLAN.json:
{
  "title": "BUA1 Tutorial 2 – Exercise 3",
  "lang": "en",                         # en -> the person's English locale (en-GB), de -> none
  "locale": "en-US",                    # optional: overrides the cast locale (check get_video_voice_capabilities: heygen_voice has none for German)
  "format": "rechenweg",                # picks the look whose "formats" list contains it
  "assets": "clips/assets.json",        # optional, written by upload.py
  "scenes": [
    {"type": "avatar", "script": "..."},                       # look from format, or "look": "study"
    {"type": "video", "clip": "clips/r02_step1.mp4", "script": "..."},
    {"type": "image", "asset_id": "...", "script": "..."},
    {"type": "avatar", "person": "guest", "look": "default", "script": "..."}
  ]
}
Writes PLAN.studio.json (pass its content to create_video_from_studio) and prints a table:
words, estimated narration seconds, clip length, warnings, total length and credit estimate.
"""
import json, os, pathlib, subprocess, sys


def clip_seconds(path):
    try:
        out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                             capture_output=True, text=True, check=True).stdout
        return float(out.strip())
    except Exception:
        return None


def main():
    args = sys.argv[1:]
    if not args:
        sys.exit(__doc__)
    cast_path = pathlib.Path(os.path.expanduser("~/.config/thws-video/cast.json"))
    if "--cast" in args:
        i = args.index("--cast"); cast_path = pathlib.Path(os.path.expanduser(args[i + 1])); del args[i:i + 2]
    plan_path = pathlib.Path(args[0])
    plan = json.loads(plan_path.read_text())
    if plan.get("path") == "local":
        sys.exit('this plan has "path": "local": use tts.py and compose.py (references/lokal.md), not studio.py')
    if not cast_path.exists():
        sys.exit(f"cast file missing: {cast_path} (copy references/cast.example.json and fill in the IDs)")
    cast = json.loads(cast_path.read_text())
    d = cast["defaults"]
    base = plan_path.parent
    assets = {}
    if plan.get("assets"):
        assets = json.loads((base / plan["assets"]).read_text())

    def person(sc):
        key = sc.get("person", plan.get("person", d["person"]))
        if key not in cast["people"]:
            sys.exit(f"unknown person {key!r}; cast has {list(cast['people'])}")
        return key, cast["people"][key]

    def look(p, sc):
        looks = p["looks"]
        if "look" in sc:
            if sc["look"] not in looks:
                sys.exit(f"unknown look {sc['look']!r}; available {list(looks)}")
            return sc["look"]
        fmt = plan.get("format")
        for k, v in looks.items():
            if fmt and fmt in v.get("formats", []):
                return k
        return p.get("default_look", d.get("look")) if p.get("default_look", d.get("look")) in looks else next(iter(looks))

    def voice(p):
        vs = {"engine_settings": p["voice_engine"]}
        loc = plan.get("locale") or p.get("locales", {}).get(plan.get("lang", "en"))
        if loc:
            vs["locale"] = loc
        return vs

    # measured 2026-12: English (en-GB) 2.7-2.9 words/s, German (no locale) 2.33 words/s; plan may override
    wps = plan.get("words_per_second") or (2.3 if plan.get("lang") == "de" else d.get("words_per_second", 2.8))
    fast = wps * 1.08          # the clone sometimes speaks faster (measured 2.7 to 2.9 words/s)
    timing = {}                # clips/scenes.json from capture.py: end of the last motion per clip
    for sc in plan["scenes"]:
        if sc.get("clip"):
            tj = (base / sc["clip"]).parent / "scenes.json"
            if tj.exists():
                timing.update({k + ".mp4": v for k, v in json.loads(tj.read_text()).items()})
    scenes, rows, total, warn = [], [], 0.0, 0
    for n, sc in enumerate(plan["scenes"], 1):
        key, p = person(sc)
        script = sc["script"].strip()
        words = len(script.split())
        est = words / wps
        clip, note = None, ""
        if sc["type"] == "avatar":
            lk = look(p, sc)
            scenes.append({"type": "avatar_video", "input": {
                "type": "avatar", "avatar_id": p["looks"][lk]["avatar_id"], "voice_id": p["voice_id"],
                "voice_settings": voice(p), "engine": {"type": d["engine"]}, "script": script}})
            who = f"{key}/{lk}"
        elif sc["type"] in ("video", "image"):
            aid = sc.get("asset_id") or assets.get(pathlib.Path(sc.get("clip", "")).name)
            if not aid:
                sys.exit(f"scene {n}: no asset_id and {sc.get('clip')!r} not in assets.json; upload first")
            s = {"type": sc["type"], "source": {"type": "asset_id", "asset_id": aid},
                 "voice_id": p["voice_id"], "voice_settings": voice(p), "script": script}
            if sc["type"] == "video":
                s["playback"] = {"mode": "freeze", "mute": True}   # narration sets the pace, last frame holds
                if sc.get("clip"):
                    clip = clip_seconds(base / sc["clip"])
                    if clip and clip > est + 1.0:
                        note = f"clip {clip - est:.1f} s longer than narration: lengthen script or shorten scene"; warn += 1
                    last = timing.get(pathlib.Path(sc["clip"]).name, {}).get("last")
                    # 1.5 s margin: with 1.0 s the voice still overtook the last motion (BUA1 08c, 2026-12)
                    if last and last > words / fast - 1.5:
                        note = (note + "; " if note else "") + f"last motion ends at {last:.1f} s, narration may end at {words / fast:.1f} s: move it earlier"; warn += 1
            scenes.append(s)
            who = f"{key} voice"
        else:
            sys.exit(f"scene {n}: unknown type {sc['type']!r}")
        if words > 90:
            note = (note + "; " if note else "") + "long scene, consider splitting"
        total += max(est, clip or 0)
        rows.append((n, sc["type"], who, words, est, clip, note))

    out = {"title": plan["title"], "aspectRatio": d.get("aspect_ratio", "16:9"), "resolution": d.get("resolution", "1080p"), "scenes": scenes}
    out_path = plan_path.with_suffix(".studio.json")
    out_path.write_text(json.dumps(out, indent=2, ensure_ascii=False))
    print(f"{'#':>2}  {'type':6} {'who':22} {'words':>5} {'narr s':>6} {'clip s':>6}  note")
    for n, t, who, w, est, clip, note in rows:
        print(f"{n:>2}  {t:6} {who:22} {w:>5} {est:>6.1f} {(f'{clip:.1f}' if clip else '–'):>6}  {note}")
    mins = total / 60
    cpm = d.get("credits_per_minute", 4.4)   # measured 4.0-4.4 on 82 videos (BUA1, 2026-12)
    print(f"\nabout {int(total // 60)}:{int(total % 60):02d} min, about {mins * cpm:.0f} credits (estimate, {cpm}/min)")
    print(f"studio arguments -> {out_path}")
    if warn:
        print(f"{warn} warning(s): fix before rendering")


if __name__ == "__main__":
    main()
