"""Lay a quiet music bed and sound effects under a finished explainer video. No credits, no downloads.

Usage (always with python3 -I):
  python3 -I sound.py IN.mp4 OUT.mp4 --plan plan.json --page ANIM.html [options]
  python3 -I sound.py IN.mp4 OUT.mp4 --plan plan.json --events events.json [options]

The cues come from the animation page: model-builder films define window.filmEvents() (camera moves, new formula
lines, changing values, flying numbers, chapters, title). Where each clip sits in the HeyGen video is found by
matching its first seconds against the video frames (clips/ next to plan.json, order from plan.json), so cues land
on the frame even when the voice ran faster or slower than planned.

Options:
  --cuts FILE       local path: OUT.cuts.json from compose.py, the clip starts are known and nothing is matched
  --music FILE      licensed music instead of the built-in pad (looped, faded)
  --no-music        effects only          --no-sfx    music only
  --music-db -24    music level relative to the voice in speech pauses (it ducks 6 dB further under the voice)
  --sfx-db -12      effect level relative to the voice
  --key d           key of the pad and of the effect notes (c, d, e, f, g, a)

Writes OUT.mp4 (video copied, audio new, loudness -16 LUFS) and OUT.cues.json (placed cues, for a check).
Needs: numpy, scipy, ffmpeg; Playwright and Chrome only with --page.
"""
import argparse, json, os, pathlib, subprocess, sys, tempfile
import numpy as np
from scipy import signal

SR = 48000
CHROME = os.environ.get("CHROME_PATH", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")


def ff(*args):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *args], check=True)


def frames(path, fps, dur=None, w=48, h=27):
    """grey thumbnails of a video, shape (n, h*w), float32"""
    cmd = ["ffmpeg", "-loglevel", "error", "-i", str(path)]
    if dur:
        cmd += ["-t", str(dur)]
    cmd += ["-vf", f"fps={fps},scale={w}:{h},format=gray", "-f", "rawvideo", "-"]
    raw = subprocess.run(cmd, check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, h * w).astype(np.float32)


def audio(path):
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(path), "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).copy()


# ---------------------------------------------------------------- where does each clip start in the video?
def place(video, clips):
    V = frames(video, 10)
    out, lo = [], 0
    for name, path, dur in clips:
        W = int(min(4.0, dur) * 10)
        C = frames(path, 10, W / 10 + 0.2)[:W]
        W = len(C)
        hi = len(V) - W
        cost = np.array([np.abs(V[j:j + W] - C).mean() for j in range(lo, hi)])
        j = lo + int(cost.argmin())
        out.append({"name": name, "start": j / 10, "cost": round(float(cost.min()), 2)})
        lo = j + 10
    # refine to 1/30 s
    V30 = frames(video, 30)
    for o, (name, path, dur) in zip(out, clips):
        C = frames(path, 30, 2.2)[:60]
        j0 = int(o["start"] * 30)
        cand = range(max(0, j0 - 6), min(len(V30) - len(C), j0 + 7))
        j = min(cand, key=lambda j: np.abs(V30[j:j + len(C)] - C).mean())
        o["start"] = round(j / 30, 3)
    return out


def page_events(page):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=CHROME, headless=True)
        pg = br.new_page(viewport={"width": 1920, "height": 1080})
        pg.goto(pathlib.Path(page).resolve().as_uri() + "?s=0&t=0")
        pg.evaluate("document.fonts.ready")
        pg.wait_for_timeout(500)
        if not pg.evaluate("typeof window.filmEvents === 'function'"):
            sys.exit("the page has no window.filmEvents() (model-builder kit from 1.1 on); use --events")
        ev = pg.evaluate("filmEvents()")
        br.close()
    return ev


# ---------------------------------------------------------------- synthesis
KEYS = {"c": 48, "d": 50, "e": 52, "f": 53, "g": 55, "a": 57}
hz = lambda m: 440.0 * 2 ** ((m - 69) / 12)
rng = np.random.default_rng(7)


def env_exp(n, tau, att=0.004):
    t = np.arange(n) / SR
    return np.minimum(1, t / att) * np.exp(-t / tau)


def saw(f, n, phase=0.0):
    t = np.arange(n) / SR
    return 2 * ((f * t + phase) % 1.0) - 1


def reverb(x, secs=2.6, wet=0.3):
    n = int(secs * SR)
    t = np.arange(n) / SR
    out = np.zeros((len(x) + n - 1, 2), np.float32)
    for c in range(2):
        ir = rng.standard_normal(n) * np.exp(-t / (secs / 5))
        ir = signal.sosfilt(signal.butter(2, 5000, "low", fs=SR, output="sos"), ir)
        ir /= np.sqrt((ir ** 2).sum())
        out[:, c] = signal.fftconvolve(x[:, c], ir)
    out *= wet
    out[:len(x)] += x * (1 - wet)
    return out[:len(x)]


def pad(T, key):
    """slow four-chord pad: i - VI - III - VII in minor, 8 s per chord, soft and dark"""
    r = KEYS[key]
    prog = [[r, r + 7, r + 12, r + 15, r + 19], [r - 4, r + 8, r + 12, r + 15, r + 20],
            [r + 3, r + 7, r + 10, r + 15, r + 19], [r - 2, r + 5, r + 10, r + 14, r + 17]]
    n, seg, fade = int(T * SR), 8.0, 3.0
    out = np.zeros((n, 2), np.float32)
    lp = signal.butter(2, 900, "low", fs=SR, output="sos")
    k = 0
    while k * seg < T:
        a = int(max(0, k * seg - fade) * SR)
        b = min(n, int((k * seg + seg + fade) * SR))
        m = b - a
        if m <= 0:
            break
        tt = np.arange(m) / SR
        w = np.minimum(1, tt / fade) * np.minimum(1, (m / SR - tt) / fade)
        w = np.sin(w * np.pi / 2) ** 2
        chord = prog[k % 4]
        x = np.zeros((m, 2))
        for i, note in enumerate(chord):
            f = hz(note)
            for c, det in enumerate((-0.07, 0.07)):
                v = saw(f * 2 ** (det / 12), m, rng.random()) * 0.5 + np.sin(2 * np.pi * f * tt) * 0.5
                x[:, c] += v * (0.55 if i == 0 else 0.3)
        bass = np.sin(2 * np.pi * hz(chord[0] - 12) * tt) * 0.5
        x = signal.sosfilt(lp, x, axis=0)
        x[:, 0] += bass; x[:, 1] += bass
        x *= (1 + 0.15 * np.sin(2 * np.pi * tt / 5.3 + k))[:, None]
        out[a:b] += (x * w[:, None]).astype(np.float32)
        k += 1
    out = reverb(out, 3.5, 0.45)
    return out / (np.abs(out).max() + 1e-9)


def noise_band(n, f0, f1, q=1.2):
    """band noise whose centre slides from f0 to f1 (12 short filtered blocks, crossfaded)"""
    x = rng.standard_normal(n)
    out, blocks = np.zeros(n), 12
    for i in range(blocks):
        fc = f0 * (f1 / f0) ** (i / (blocks - 1))
        y = signal.sosfilt(signal.butter(2, [fc / (1 + 1 / q), fc * (1 + 1 / q)], "band", fs=SR, output="sos"), x)
        c = (np.arange(n) / n) * (blocks - 1) - i
        out += y * np.clip(1 - np.abs(c), 0, 1)
    return out


def tone(f, n, tau, partials=((1, 1.0), (2, 0.25))):
    t = np.arange(n) / SR
    return sum(a * np.sin(2 * np.pi * f * r * t) for r, a in partials) * env_exp(n, tau)


def glide(f0, f1, d):
    """soft tonal sweep with air: the signal running through the net (up = forward, down = backward)"""
    n = int(d * SR); t = np.arange(n) / SR
    f = f0 * (f1 / f0) ** (t / d)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + 0.3 * np.sin(2 * ph)
    air = noise_band(n, f0 * 2, f1 * 2, 2.0); air /= np.abs(air).max() + 1e-9
    e = np.sin(np.linspace(0, np.pi, n)) ** 1.5
    return (0.6 * x + 0.35 * air) * e


def sfx(kind, ev, root):
    """mono effect, peak about 1. Fixed pitches: the same event always sounds the same."""
    if kind == "pop":                                                  # a new formula line
        return tone(hz(root + 24), int(0.4 * SR), 0.1) * 0.8
    if kind == "land":                                                 # a number arrives in the formula
        return tone(hz(root + 31), int(0.4 * SR), 0.09) * 0.75
    if kind == "result":                                               # an orange result: fifth, then octave
        a = tone(hz(root + 31), int(0.6 * SR), 0.12); b = tone(hz(root + 36), int(0.9 * SR), 0.25)
        x = np.zeros(int(0.12 * SR) + len(b)); x[:len(a)] += a * 0.7; x[int(0.12 * SR):] += b * 0.8
        return x
    if kind in ("forward", "backward"):
        d = float(np.clip(ev.get("dur", 0.9), 0.5, 2.0))
        lo, hi = hz(root + 12), hz(root + 24)
        return glide(lo, hi, d) * 0.7 if kind == "forward" else glide(hi * 0.94, lo * 0.94, d) * 0.7
    if kind == "tick":
        n = int(0.06 * SR); t = np.arange(n) / SR
        return (np.sin(2 * np.pi * 2350 * t) * env_exp(n, 0.012) + 0.3 * rng.standard_normal(n) * env_exp(n, 0.004)) * 0.45
    if kind in ("move", "swish"):
        d = float(np.clip(ev.get("dur", 0.6), 0.35, 3.0)); n = int(d * SR)
        x = noise_band(n, 350, 1400) if kind == "move" else noise_band(n, 700, 3200)
        e = np.sin(np.linspace(0, np.pi, n)) ** 2
        lvl = 0.55 * min(1.0, 0.4 + ev.get("peak", 0.5)) if kind == "move" else 0.5
        return x / (np.abs(x).max() + 1e-9) * e * lvl
    if kind in ("chapter", "hit", "title"):
        n = int(2.2 * SR); t = np.arange(n) / SR
        f = hz(root - 12)
        boom = np.sin(2 * np.pi * f * t * (1 + 0.3 * np.exp(-t / 0.05))) * env_exp(n, 0.5, 0.01)
        bell = sum(a * np.sin(2 * np.pi * hz(root + 24) * r * t) * env_exp(n, tau)
                   for a, r, tau in ((0.5, 1, 1.1), (0.2, 2.76, 0.5), (0.1, 5.4, 0.25)))
        x = 0.7 * boom + 0.5 * bell
        if kind == "title":
            m = int(1.2 * SR)
            sw = noise_band(m, 300, 2500) * np.linspace(0, 1, m) ** 2
            x = np.concatenate([sw / (np.abs(sw).max() + 1e-9) * 0.4, x])
        return x
    return np.zeros(1)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("src"); ap.add_argument("dst")
    ap.add_argument("--plan", required=True)
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--page"); g.add_argument("--events")
    ap.add_argument("--music"); ap.add_argument("--no-music", action="store_true"); ap.add_argument("--no-sfx", action="store_true")
    ap.add_argument("--music-db", type=float, default=-24); ap.add_argument("--sfx-db", type=float, default=-12)
    ap.add_argument("--key", default="d", choices=sorted(KEYS))
    ap.add_argument("--cuts", help="OUT.cuts.json from compose.py (local path): scene starts are known, no matching")
    a = ap.parse_args()

    plan_path = pathlib.Path(a.plan).resolve(); base = plan_path.parent
    plan = json.loads(plan_path.read_text())
    clips = []
    meta = json.loads((base / "clips" / "scenes.json").read_text()) if (base / "clips" / "scenes.json").exists() else {}
    for sc in plan["scenes"]:
        f = sc.get("clip") or sc.get("file")
        if sc.get("type") == "video" and f:
            p = (base / f).resolve(); name = p.stem
            clips.append((name, p, meta.get(name, {}).get("dur", 5)))
    ev = page_events(a.page) if a.page else json.loads(pathlib.Path(a.events).read_text())

    if a.cuts:
        known = {c["name"]: c["start"] for c in json.loads(pathlib.Path(a.cuts).read_text())["scenes"]}
        pl = [{"name": name, "start": known[name], "cost": 0.0} for name, _, _ in clips if name in known]
        clips = [c for c in clips if c[0] in known]
    else:
        print(f"placing {len(clips)} clips in {a.src} ...")
        pl = place(a.src, clips)
    total = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", a.src],
                                 capture_output=True, text=True).stdout)
    voice = audio(a.src); n = len(voice)
    vr = np.sqrt(np.mean(voice ** 2, axis=1))
    win = int(0.03 * SR)
    env = np.sqrt(np.convolve(vr ** 2, np.ones(win) / win, "same"))
    speech = env > np.percentile(env, 60) * 0.25
    v_rms = float(np.sqrt(np.mean(voice[speech] ** 2))) if speech.any() else 0.1
    for i, o in enumerate(pl):
        o["end"] = pl[i + 1]["start"] if i + 1 < len(pl) else min(total, o["start"] + clips[i][2])
        k = int(o["start"] * SR); quiet = env[max(0, k - SR // 8):k + SR // 8].mean() < 0.15 * env.mean()
        o["pause"] = bool(quiet)                                      # every scene starts in a speech pause
        flag = "" if quiet else "  <- no speech pause here: check this cut"
        print(f"  {o['name']:<18} {o['start']:7.2f}-{o['end']:7.2f} s  match {o['cost']:5.1f}{flag}")
    where = {o["name"]: o for o in pl}
    cues = []
    for e in ev:
        o = where.get(e["name"])
        if o and e["t"] < o["end"] - o["start"] - 0.15:
            cues.append({**e, "at": round(o["start"] + e["t"], 3)})
    print(f"{len(cues)} of {len(ev)} cues placed")

    db = lambda d: 10 ** (d / 20)

    mix = voice.copy()
    if not a.no_music:
        if a.music:
            m = audio(a.music); reps = int(np.ceil(n / len(m))); m = np.tile(m, (reps, 1))[:n]
        else:
            m = pad(n / SR + 0.1, a.key)[:n]
        m /= np.sqrt(np.mean(m ** 2)) + 1e-9
        # ducking: -6 dB more while the voice speaks (attack 80 ms, release 600 ms)
        target = np.where(speech, db(-6), 1.0)
        duck = np.empty(n); g_ = 1.0
        att, rel = np.exp(-1 / (0.08 * SR)), np.exp(-1 / (0.6 * SR))
        step = 64
        for i in range(0, n, step):
            tg = target[i]; c = att if tg < g_ else rel
            g_ = tg + (g_ - tg) * c ** step; duck[i:i + step] = g_
        fade = np.minimum(1, np.arange(n) / (2.0 * SR)) * np.minimum(1, (n - np.arange(n)) / (4.0 * SR))
        mix += m * (v_rms * db(a.music_db) * duck * fade)[:, None]
    if not a.no_sfx:
        root = KEYS[a.key]
        fx = np.zeros((n, 2))
        level = {"tick": -8, "pop": -2, "land": 0, "result": 0, "forward": -3, "backward": -3, "move": -4, "swish": -3,
                 "chapter": 0, "hit": 0, "title": 0}
        # one sound per moment: a click right next to a stronger cue is dropped
        strong = [c["at"] for c in cues if c["kind"] in ("pop", "land", "result", "chapter", "forward", "backward")]
        cues = [c for c in cues if c["kind"] != "tick" or all(abs(c["at"] - t) > 0.4 for t in strong)]
        for c in cues:
            x = sfx(c["kind"], c, root)
            if c["kind"] == "title":
                start = int((c["at"] - 1.2) * SR)
            else:
                start = int(c["at"] * SR)
            start = max(0, start); x = x[:n - start]
            pan = 0.5 + 0.15 * np.sin(c["at"])
            fx[start:start + len(x), 0] += x * np.sqrt(1 - pan) * db(level.get(c["kind"], 0))
            fx[start:start + len(x), 1] += x * np.sqrt(pan) * db(level.get(c["kind"], 0))
        fx = reverb(fx.astype(np.float32), 1.8, 0.25)
        mix += fx * v_rms * db(a.sfx_db) / 0.35
    peak = np.abs(mix).max()
    if peak > 0.98:
        mix *= 0.98 / peak

    with tempfile.TemporaryDirectory() as td:
        wav = pathlib.Path(td) / "mix.f32"
        mix.astype("<f4").tofile(wav)
        ff("-i", a.src, "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", str(wav),
           "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
           "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", a.dst)
    cue_path = pathlib.Path(a.dst).with_suffix(".cues.json")
    cue_path.write_text(json.dumps({"clips": pl, "cues": cues}, ensure_ascii=False, indent=1))
    print(f"-> {a.dst}\n-> {cue_path}")


if __name__ == "__main__":
    main()
