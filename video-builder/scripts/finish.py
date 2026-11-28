"""Finish a rendered HeyGen video: AI disclosure label on the avatar scenes, plus a contact sheet for the final check.

Usage (always with python3 -I):
  python3 -I finish.py VIDEO.mp4 OUT.mp4 [--label TEXT] [--no-label] [--intro-end S] [--outro-start S] [--every S]

- Label: the EU AI Act (Art. 50(4), in force since 2 Aug 2026) requires disclosure of deepfakes, and an avatar that
  looks and sounds like the lecturer is one. The script renders TEXT (default below) as a small dark badge with an
  orange edge and overlays it bottom left while the avatar is on screen. No HeyGen credits.
- Avatar scenes: found by scene-cut detection (first cut = end of intro, last cut = start of outro). The chosen times
  are printed; pass --intro-end / --outro-start if the detection picks a cut between two animation clips.
- Contact sheet: one frame every S seconds (default 3) -> OUT.sheet.png. Look at it: every animation must reach its end
  state before the next scene starts, and the label must sit only on the avatar.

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
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    src, dst = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
    total = duration(src)
    found = cuts(src)
    print(f"{total:.1f} s, scene cuts at: {', '.join(f'{c:.2f}' for c in found) or 'none'}")
    intro = float(intro) if intro else (found[0] if found else 0.0)
    outro = float(outro) if outro else (found[-1] if len(found) > 1 else total)
    print(f"avatar on screen: 0–{intro:.2f} s and {outro:.2f}–{total:.2f} s")

    if no_label:
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(src), "-c", "copy", str(dst)], check=True)
    else:
        with tempfile.TemporaryDirectory() as tmp:
            png = pathlib.Path(tmp) / "label.png"
            label_png(text, png)
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(src), "-i", str(png), "-filter_complex",
                            f"[0:v][1:v]overlay=x=48:y=H-h-44:enable='lt(t,{intro:.2f})+gte(t,{outro:.2f})'",
                            "-c:v", "libx264", "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p",
                            "-c:a", "copy", "-movflags", "+faststart", str(dst)], check=True)
        print(f"label '{text}' -> {dst}")

    sheet = dst.with_suffix(".sheet.png")
    n = math.ceil(total / every)
    cols = 8
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(dst), "-vf",
                    f"fps=1/{every},scale=320:-1,tile={cols}x{math.ceil(n / cols)}:padding=4:color=gray",
                    "-frames:v", "1", str(sheet)], check=True)
    print(f"contact sheet ({n} frames, every {every:g} s) -> {sheet}")


if __name__ == "__main__":
    main()
