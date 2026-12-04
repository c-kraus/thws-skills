"""Screenshots of the widget (not the film) and its JS errors, for the check after every build.

Usage (with python3 -I):
  python3 -I shoot.py PAGE.html OUTDIR [variant ...]
A variant is  name|query|js  : URL query appended to the page, then JavaScript run after loading
(2 s later the screenshot is taken). Without variants: widget, widget ?look=basis, widget ?lang=en, exploded view.
Example:  "kino-explode|?look=kino|document.querySelector('#tools button:nth-child(2)').click()"

Needs: Python Playwright, Google Chrome (system install), ffmpeg (contact sheet).
"""
import os, pathlib, subprocess, sys
from playwright.sync_api import sync_playwright

CHROME = os.environ.get("CHROME_PATH", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
DEFAULT = [
    "widget||",
    "basis|?look=basis|",
    "en|?lang=en|",
    "explode||[...document.querySelectorAll('#tools button')].find(b => /Explosion|Exploded/.test(b.textContent))?.click()",
]


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    page, out = pathlib.Path(sys.argv[1]).resolve(), pathlib.Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    variants = sys.argv[3:] or DEFAULT
    errors, files = [], []
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=CHROME, headless=True)
        pg = br.new_page(viewport={"width": 900, "height": 640})
        pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errors.append(str(e)))
        for v in variants:
            name, query, js = (v.split("|", 2) + ["", ""])[:3]
            pg.goto(page.as_uri() + query)
            pg.wait_for_timeout(1200)
            if js:
                pg.evaluate(js)
                pg.wait_for_timeout(2000)
            f = out / f"w_{name}.png"
            pg.screenshot(path=str(f), full_page=True)
            files.append(f)
            print(f)
        br.close()
    if len(files) > 1:
        args = sum((["-i", str(f)] for f in files), [])
        n = len(files)
        layout = "|".join(f"{'+'.join(['w0'] * (i % 2)) or '0'}_{'+'.join(['h0'] * (i // 2)) or '0'}" for i in range(n))
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *args, "-filter_complex",
                        f"{''.join(f'[{i}]scale=900:-1[v{i}];' for i in range(n))}"
                        f"{''.join(f'[v{i}]' for i in range(n))}xstack=inputs={n}:layout={layout}:fill=white", str(out / "widget_sheet.png")], check=True)
        print(out / "widget_sheet.png")
    print("JS errors:\n  " + "\n  ".join(errors) if errors else "no JS errors")


if __name__ == "__main__":
    main()
