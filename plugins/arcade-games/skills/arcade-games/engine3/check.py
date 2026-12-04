"""Headless check of a v3 arcade game: screenshots (title, mid-game, end), scripted perfect and bad player, JS errors.

Usage:  python3 -I check.py GAME.html OUTDIR [--look neon|studio] [--lang de|en]
Needs Python Playwright and Google Chrome. The game is driven through window.ARCADE.step(dt), so a hidden tab
(stalled requestAnimationFrame) does not matter. Exit code 1 if a player does not reach the end screen or JS errors occur.
"""
import pathlib, sys
from playwright.sync_api import sync_playwright

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

# per game: JS run before every step; `g` = ARCADE.game, `A` = ARCADE. Must set keys/ship for the scripted player.
PLAYERS = {
    "invaders": {
        "perfect": """
          const cs = g.cards.filter(c => !c.dead);
          // lowest card per lane; shoot the lowest false card whose lane front is false
          const front = {}; for (const c of cs) if (!front[c.lane] || c.y > front[c.lane].y) front[c.lane] = c;
          const tgt = Object.values(front).filter(c => !c.isTrue && c.y > 0).sort((a, b) => b.y - a.y)[0];
          if (tgt) { g.ship.x = tgt.x + g.CARD_W / 2; g.ship.vx = 0; A.keys.fire = true; } else A.keys.fire = false;
        """,
        "bad": "A.keys.fire = false;",
    },
    "kart": {
        "perfect": "if (g.gate) g.kart.lane = g.gate.okLane;",
        "bad": "if (g.gate) g.kart.lane = (g.gate.okLane + 1) % 3;",
    },
}


def main():
    a = sys.argv[1:]
    if len(a) < 2:
        sys.exit(__doc__)
    page, out = pathlib.Path(a[0]).resolve(), pathlib.Path(a[1])
    look = a[a.index("--look") + 1] if "--look" in a else "neon"
    lang = a[a.index("--lang") + 1] if "--lang" in a else "de"
    kind = next((k for k in PLAYERS if k in page.name), "invaders")
    out.mkdir(parents=True, exist_ok=True)
    errors, ok = [], True
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=CHROME, headless=True, args=["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
        pg = br.new_page(viewport={"width": 820, "height": 1000}, device_scale_factor=1.5)
        pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errors.append(str(e)))
        url = f"{page.as_uri()}?look={look}&lang={lang}"
        pg.goto(url); pg.wait_for_function("window.ARCADE", timeout=15000); pg.wait_for_timeout(500)
        pg.screenshot(path=str(out / f"{look}_1_title.png"))
        for name, js in PLAYERS[kind].items():
            pg.goto(url); pg.wait_for_function("window.ARCADE", timeout=15000)
            res = pg.evaluate("""([js, shotAt]) => new Promise(done => {
                const A = window.ARCADE; A.start(); const f = new Function('g', 'A', js);
                let n = 0;
                const tick = () => {
                  for (let k = 0; k < 30 && A.run.state === 'play'; k++, n++) { f(A.game, A); A.step(1/60); }
                  if (A.run.state !== 'play' || n > 60 * 600) return done({ state: A.run.state, score: A.run.score, lives: A.run.lives, n });
                  if (shotAt && n >= shotAt && !window.__shot) { window.__shot = 1; return done({ pause: true, n }); }
                  setTimeout(tick, 0);
                };
                tick();
            })""", [js, 60 * 26 if name == "perfect" else 0])
            if res.get("pause"):                       # mid-game screenshot, then let it finish
                pg.wait_for_timeout(150); pg.screenshot(path=str(out / f"{look}_2_play.png"))
                res = pg.evaluate("""(js) => new Promise(done => {
                    const A = window.ARCADE, f = new Function('g', 'A', js); let n = 0;
                    const tick = () => { for (let k = 0; k < 30 && A.run.state === 'play'; k++, n++) { f(A.game, A); A.step(1/60); }
                      if (A.run.state !== 'play' || n > 60 * 600) return done({ state: A.run.state, score: A.run.score, lives: A.run.lives, n });
                      setTimeout(tick, 0); };
                    tick(); })""", js)
            pg.wait_for_timeout(300)
            pg.screenshot(path=str(out / f"{look}_3_end_{name}.png"))
            print(f"{name:8s} -> {res}")
            want_win = name == "perfect"
            if res.get("state") != "end" or (want_win and res.get("lives", 0) < 3) or (not want_win and res.get("lives", 1) > 0):
                ok = False; print(f"  !! {name} player did not end as expected")
        br.close()
    if errors:
        ok = False; print("JS errors:", *errors[:10], sep="\n  ")
    print("OK" if ok else "FAILED", "screenshots in", out)
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
