"""Capture a render(scene, t) animation: stills, a check sheet, or one MP4 per scene.

Usage (always with python3 -I):
  python3 -I capture.py ANIM.html check  OUTDIR             end frame of every scene, contact sheet, layout warnings
  python3 -I capture.py ANIM.html stills OUTDIR "s,t" ...   one PNG per (scene, time)
  python3 -I capture.py ANIM.html clips  OUTDIR [scene ...]  one MP4 per scene (30 fps, H.264, 1920x1080) + OUTDIR/scenes.json

Needs: Python Playwright, Google Chrome (system install), ffmpeg on PATH.
The animation must define window.render(scene, t) and window.SCENES (see assets/anim/engine.js).
"""
import json, math, os, pathlib, shutil, subprocess, sys
from playwright.sync_api import sync_playwright

CHROME = os.environ.get("CHROME_PATH", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
FPS = 30


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *args], check=True)


def main():
    if len(sys.argv) < 4:
        sys.exit(__doc__)
    page_path, mode, out = pathlib.Path(sys.argv[1]).resolve(), sys.argv[2], pathlib.Path(sys.argv[3])
    out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=CHROME, headless=True)
        pg = br.new_page(viewport={"width": 1920, "height": 1080})
        msgs = []
        pg.on("console", lambda m: msgs.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: msgs.append(str(e)))
        # load twice so web fonts are cached and the layout is measured with them
        for _ in range(2):
            pg.goto(page_path.as_uri() + "?s=0&t=0")
            pg.evaluate("document.fonts.ready")
            pg.wait_for_timeout(400)
        if msgs:
            print("JS errors:\n  " + "\n  ".join(msgs))
        scenes = pg.evaluate("SCENES")

        if mode == "check":
            warned = False
            for s, sc in enumerate(scenes):
                pg.evaluate(f"render({s},{sc['dur']})")
                pg.screenshot(path=str(out / f"end_{s:02d}.png"))
                for w in pg.evaluate("window.E && E.check ? E.check() : []"):
                    print(f"  scene {s:02d} {sc['name']}: {w}"); warned = True
            rows = math.ceil(len(scenes) / 3)
            ffmpeg("-start_number", "0", "-i", str(out / "end_%02d.png"),
                   "-vf", f"scale=640:-1,tile=3x{rows}:padding=8:margin=8:color=white", "-frames:v", "1", str(out / "sheet.png"))
            total = sum(sc["dur"] for sc in scenes)
            print(f"{len(scenes)} scenes, {total:.1f} s animation -> {out / 'sheet.png'}")
            print("layout: no warnings" if not warned else "layout: fix the warnings above, then check again")

        elif mode == "stills":
            for spec in sys.argv[4:]:
                s, t = spec.split(",")
                pg.evaluate(f"render({int(s)},{float(t)})")
                f = out / f"still_s{int(s):02d}_t{float(t):05.1f}.png"
                pg.screenshot(path=str(f)); print(f)

        elif mode == "clips":
            want = [int(x) for x in sys.argv[4:]] or list(range(len(scenes)))
            for s in want:
                name, dur = scenes[s]["name"], scenes[s]["dur"]
                fdir = out / f"frames_{name}"
                shutil.rmtree(fdir, ignore_errors=True); fdir.mkdir()
                n = int(round(dur * FPS))
                for i in range(n + 1):
                    pg.evaluate(f"render({s},{i / FPS})")
                    pg.screenshot(path=str(fdir / f"{i:05d}.jpg"), type="jpeg", quality=95)
                mp4 = out / f"{name}.mp4"
                ffmpeg("-framerate", str(FPS), "-i", str(fdir / "%05d.jpg"),
                       "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-movflags", "+faststart", str(mp4))
                shutil.rmtree(fdir)
                print(f"{name}: {n + 1} frames, {dur} s -> {mp4}", flush=True)
            # timing for studio.py: clip length and end of the last motion per clip
            tj = out / "scenes.json"
            timing = json.loads(tj.read_text()) if tj.exists() else {}
            timing.update({scenes[s]["name"]: {"dur": scenes[s]["dur"], "last": scenes[s].get("last")} for s in want})
            tj.write_text(json.dumps(timing, indent=1))
        else:
            sys.exit(f"unknown mode {mode!r}\n" + __doc__)
        br.close()


if __name__ == "__main__":
    main()
