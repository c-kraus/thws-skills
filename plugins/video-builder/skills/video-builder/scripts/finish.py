"""Finish a rendered HeyGen video: AI disclosure label on the avatar scenes, plus a contact sheet for the final check.

Usage (always with python3 -I):
  python3 -I finish.py VIDEO.mp4 OUT.mp4 [--plan plan.json] [--label TEXT] [--no-label]
                       [--avatar "a-b,c-d"] [--intro-end S] [--outro-start S] [--every S]
  python3 -I finish.py VIDEO.mp4 OUT.mp4 --cuts VIDEO.cuts.json --label TEXT        local path (compose.py)

- Label: the EU AI Act (Art. 50(4), in force since 2 Aug 2026) requires disclosure of deepfakes, and an avatar that
  looks and sounds like the lecturer is one. The script renders TEXT (default below) as a small dark badge with an
  orange edge and overlays it bottom left while the avatar is on screen. No HeyGen credits.
- Avatar scenes: found by scene-cut detection. With --plan (the plan.json given to studio.py) the cuts are matched to the
  plan's scenes, and EVERY avatar scene is labelled, including a guest or the lecturer in the middle of a dialogue.
  This works when the number of cuts is the number of scenes minus one; otherwise the script says so and falls back
  to intro and outro (first and last cut), which misses avatar scenes in the middle: then pass --avatar "a-b,c-d"
  with the intervals in seconds (read them off the printed cuts). --intro-end / --outro-start fix only the fallback.
- Local path (--cuts, written by compose.py): no avatar, but the cloned voice is AI-generated too. The cuts come
  from the file instead of scene detection, and the label sits on the first and the last scene (the title card and
  the closing card); --avatar "a-b,c-d" sets other intervals, e.g. "0-<end>" for the whole video.
- Contact sheet: one frame every S seconds (default 3) -> OUT.sheet.png. Look at it: the label must sit only on the
  avatar. End frames: the last frame before every cut and before the end -> OUT.ends.png. Look at it: every
  animation must show its end state there; a frame caught mid-motion means the next scene cut it off.

Needs ffmpeg and ffprobe on PATH, Python Playwright and Google Chrome (CHROME_PATH) for the label.
"""
import math, os, pathlib, re, subprocess, sys, tempfile

CHROME = os.environ.get("CHROME_PATH", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
DEFAULT_LABEL = "AI-generated avatar and voice"


def arg(flag, default=None):
    if flag in sys.argv:
        i = sys.argv.index(flag); v = sys.argv[i + 1]; del sys.argv[i:i + 2]; return v
    return default


def duration(path):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                                capture_output=True, text=True, check=True).stdout.strip())


def cuts(path, threshold=0.3):
    err = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(path), "-vf", f"select='gt(scene,{threshold})',showinfo",
                          "-an", "-f", "null", "-"], capture_output=True, text=True).stderr
    return [float(x) for x in re.findall(r"pts_time:([0-9.]+)", err)]


def merge_cuts(found, gap=0.5):
    out = []
    for c in found:
        if not out or c - out[-1] > gap:
            out.append(c)
    return out


def avatar_intervals(plan_path, found, total):
    """Match cuts to the plan. Cuts between two animation clips often go undetected (same background), so the plan's
    scenes are grouped into runs: consecutive clip scenes form one run, consecutive avatar scenes only when person and
    look are the same (a change of avatar is a visible cut). One run per segment between cuts. Returns (intervals, table) or (None, reason)."""
    import json
    scenes = json.loads(pathlib.Path(plan_path).read_text())["scenes"]
    runs = []
    for i, sc in enumerate(scenes):
        kind = f"avatar {sc.get('person', '')}/{sc.get('look', '')}".rstrip("/ ") if sc["type"] == "avatar" else "clips"
        if runs and runs[-1][0] == kind:
            runs[-1][1].append(i + 1)
        else:
            runs.append((kind, [i + 1]))
    if len(found) != len(runs) - 1:
        return None, (f"{len(found)} cuts, but the plan has {len(runs)} avatar/clip runs (need {len(runs) - 1} cuts)")
    bounds = [0.0] + found + [total]
    iv, table = [], []
    for k, (kind, nums) in enumerate(runs):
        a, b = bounds[k], bounds[k + 1]
        table.append(f"  scenes {','.join(map(str, nums)):10} {a:6.2f}–{b:6.2f} s  {kind}")
        if kind.startswith("avatar"):
            iv.append((a, b))
    return iv, "\n".join(table)


def label_png(text, out):
    from playwright.sync_api import sync_playwright
    html = out.with_suffix(".html")
    html.write_text(f"""<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@600&display=swap" rel="stylesheet">
<style>html,body{{margin:0;background:transparent}}
#l{{display:inline-block;font:600 26px Inter,sans-serif;color:#fff;background:rgba(17,17,17,.62);padding:10px 20px;
border-radius:10px;border-left:6px solid #FF6A00}}</style></head><body><div id="l">{text}</div></body></html>""")
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=CHROME, headless=True)
        pg = br.new_page(viewport={"width": 1600, "height": 200})
        pg.goto(html.as_uri()); pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(400)
        pg.locator("#l").screenshot(path=str(out), omit_background=True)
        br.close()


def main():
    text = arg("--label", DEFAULT_LABEL)
    no_label = "--no-label" in sys.argv
    if no_label:
        sys.argv.remove("--no-label")
    intro, outro, every = arg("--intro-end"), arg("--outro-start"), float(arg("--every", "3"))
    plan, manual, cutfile = arg("--plan"), arg("--avatar"), arg("--cuts")
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    src, dst = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
    total = duration(src)
    if cutfile:
        import json
        known = json.loads(pathlib.Path(cutfile).read_text())["scenes"]
        found = [sc["start"] for sc in known[1:]]
    else:
        found = merge_cuts(cuts(src))
    print(f"{total:.1f} s, scene cuts at: {', '.join(f'{c:.2f}' for c in found) or 'none'}")
    iv = None
    if cutfile and not manual:
        iv = [(0.0, known[0]["end"])] + ([(known[-1]["start"], total)] if len(known) > 1 else [])
    if manual:
        iv = [tuple(map(float, p.split("-"))) for p in manual.split(",")]
    elif plan and not cutfile:
        iv, info = avatar_intervals(plan, found, total)
        print(info if iv is not None else f"WARNING plan does not match the cuts: {info}")
        if iv is None:
            import json
            types = [s["type"] for s in json.loads(pathlib.Path(plan).read_text())["scenes"]]
            if "avatar" in types[1:-1]:
                print("WARNING the plan has avatar scenes in the middle; the fallback labels only intro and outro. "
                      "Pass --avatar with all avatar intervals.")
    if iv is None:
        a = float(intro) if intro else (found[0] if found else 0.0)
        b = float(outro) if outro else (found[-1] if len(found) > 1 else total)
        iv = [(0.0, a), (b, total)]
    print("label on: " + ", ".join(f"{a:.2f}–{b:.2f} s" for a, b in iv))

    if no_label:
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(src), "-c", "copy", str(dst)], check=True)
    else:
        enable = "+".join(f"between(t,{a:.2f},{b - 0.01:.2f})" for a, b in iv)
        with tempfile.TemporaryDirectory() as tmp:
            png = pathlib.Path(tmp) / "label.png"
            label_png(text, png)
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(src), "-i", str(png), "-filter_complex",
                            f"[0:v][1:v]overlay=x=48:y=H-h-44:enable='{enable}'",
                            "-c:v", "libx264", "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p",
                            "-c:a", "copy", "-movflags", "+faststart", str(dst)], check=True)
        print(f"label '{text}' -> {dst}")

    ends = dst.with_suffix(".ends.png")
    with tempfile.TemporaryDirectory() as tmp:
        frames = []
        for k, c in enumerate(found + [total]):
            f = pathlib.Path(tmp) / f"e{k:02d}.png"
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-ss", f"{max(c - 0.2, 0):.2f}", "-i", str(dst),
                            "-frames:v", "1", "-vf", "scale=480:-1", str(f)], check=True)
            frames.append(f)
        cols = min(4, len(frames))
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-framerate", "1", "-i", str(pathlib.Path(tmp) / "e%02d.png"),
                        "-vf", f"tile={cols}x{math.ceil(len(frames) / cols)}:padding=4:color=gray",
                        "-frames:v", "1", str(ends)], check=True)
    print(f"end frames before each cut ({len(frames)}) -> {ends}")

    sheet = dst.with_suffix(".sheet.png")
    n = math.ceil(total / every)
    cols = 8
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(dst), "-vf",
                    f"fps=1/{every},scale=320:-1,tile={cols}x{math.ceil(n / cols)}:padding=4:color=gray",
                    "-frames:v", "1", str(sheet)], check=True)
    print(f"contact sheet ({n} frames, every {every:g} s) -> {sheet}")


if __name__ == "__main__":
    main()
