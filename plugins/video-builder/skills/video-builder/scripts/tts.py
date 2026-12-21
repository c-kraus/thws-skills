"""Local narration: speak every scene of a plan with a cloned voice in VoiceStudio and measure when each word falls.

Usage (always with python3 -I):
  python3 -I tts.py PLAN.json [--cast PATH] [--force] [--only NAME ...]
  python3 -I tts.py --check                      is VoiceStudio installed, running, and are both models there?

The local path has no avatar and costs no credits: VoiceStudio (https://github.com/debpalash/voicestudio) runs on this
computer. The plan is the same file studio.py reads, with "path": "local" and only video scenes:

{
  "title": "...", "lang": "de", "path": "local",
  "scenes": [
    {"type": "video", "clip": "clips/s01_titel.mp4", "script": "..."},
    {"type": "video", "clip": "clips/s02_schritt.mp4", "script": "...", "speak": "optional respelling for the voice",
     "seed": 11}                                   # optional: speak this scene again with another seed
  ]
}

For every scene it writes audio/<name>.wav (name = clip file name without .mp4 = scene name in the animation),
transcribes it again and aligns the transcript with the script. Results:
  audio/timing.json   per scene: audio length, scene length (audio + tail), words per second, start of every script word
  anim/timing.js      the same as window.TIMING, for E.say() in the animation (see references/lokal.md)
A scene is spoken again only when its text, voice, speed or seed changed (or with --force).
The table shows what the transcript heard differently: digits for number words are normal, missing or changed
words are not. Listen to those scenes.

The cast file (default ~/.config/thws-video/cast.json) names the saved voices:
  "people": {"lecturer": {"local": {"voices": {"de": "<name>", "en": "<name>"}, "speed": {"de": 1.0, "en": 1.0}, "seed": 7}}}
Needs: VoiceStudio with its command line tool, a TTS model and a Whisper model installed there; ffprobe.
"""
import difflib, hashlib, json, os, pathlib, re, shutil, subprocess, sys, urllib.request, uuid

LANG = {"de": "german", "en": "english"}
CLI_PLACES = ["~/.local/bin/voicestudio", "/Applications/VoiceStudio.app/Contents/Resources/cli/voicestudio"]
TAIL = 0.5          # seconds of silence after the last word before the next scene starts


def cli():
    c = shutil.which("voicestudio")
    if c:
        return c
    for p in CLI_PLACES:
        p = os.path.expanduser(p)
        if os.path.exists(p):
            return p
    return None


def run(*args, timeout=900):
    return subprocess.run([cli(), *args], capture_output=True, text=True, timeout=timeout)


def server():
    """URL of the running backend, or None."""
    m = re.search(r"https?://[\w.:\[\]-]+", run("status", timeout=60).stdout)
    return m.group(0).rstrip(".") if m else None


def check():
    if not cli():
        return ["VoiceStudio is not installed (brew install --cask debpalash/tap/voicestudio, then finish setup in the app)"]
    url = server()
    if not url:
        return ["VoiceStudio is not running or has not finished setup: open the app"]
    out, rows = [], run("models", "list", timeout=120).stdout.splitlines()
    for kind in ("TTS", "ASR"):
        if not any(re.search(rf"\tyes\t{kind}\t", r) for r in rows):
            out.append(f"no {kind} model installed in VoiceStudio (voicestudio models list; the licence is the lecturer's decision)")
    return out


def norm(w):
    return re.sub(r"[^\w]", "", w.lower(), flags=re.UNICODE)


def seconds(path):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                                capture_output=True, text=True, check=True).stdout.strip())


def transcribe(url, wav, lang):
    b = uuid.uuid4().hex
    parts = []
    for k, v in (("language", lang), ("response_format", "verbose_json"), ("timestamp_granularities[]", "word")):
        parts.append(f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
    parts.append(f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="{wav.name}"\r\nContent-Type: audio/wav\r\n\r\n'.encode()
                 + wav.read_bytes() + b"\r\n")
    parts.append(f"--{b}--\r\n".encode())
    req = urllib.request.Request(url + "/v1/audio/transcriptions", data=b"".join(parts),
                                 headers={"Content-Type": f"multipart/form-data; boundary={b}"})
    with urllib.request.urlopen(req, timeout=900) as r:
        j = json.load(r)
    return [(norm(w["word"]), float(w["start"]), float(w["end"])) for w in j.get("words") or [] if norm(w["word"])]


def align(script, heard, total):
    """Start time for every word of the script. Words the transcript wrote differently (digits, compounds) get
    times spread evenly over the stretch where they were spoken. Returns (words, differences)."""
    a = [w for w in script.split() if norm(w)]
    an, bn = [norm(w) for w in a], [h[0] for h in heard]
    times, diff = [None] * len(a), []
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, an, bn, autojunk=False).get_opcodes():
        if op == "equal":
            for k in range(i2 - i1):
                times[i1 + k] = (heard[j1 + k][1], heard[j1 + k][2])
        elif op in ("replace", "delete"):
            t0 = heard[j1][1] if j1 < len(heard) and op == "replace" else (heard[j1 - 1][2] if j1 else 0.0)
            t1 = heard[j2 - 1][2] if op == "replace" else (heard[j1][1] if j1 < len(heard) else total)
            n = i2 - i1
            for k in range(n):
                times[i1 + k] = (t0 + (t1 - t0) * k / n, t0 + (t1 - t0) * (k + 1) / n)
            diff.append((" ".join(a[i1:i2]), " ".join(bn[j1:j2])))
        else:
            diff.append(("", " ".join(bn[j1:j2])))
    return [[a[i], round(times[i][0], 2), round(times[i][1], 2)] for i in range(len(a))], diff


def harmless(said, heard):
    """digits for number words, per cent as a sign, split or joined compounds"""
    if not said:
        return False
    if norm(said) == norm(heard):
        return True
    us = lambda w: re.sub(r"is(e|es|ed|ing|ation)\b", r"iz\1", norm(w).replace("our", "or").replace("tre", "ter").replace("programme", "program"))
    if us(said) == us(heard):                               # British script, transcript in American spelling
        return True
    if re.fullmatch(r"[\d ]*", heard):                      # 'hunderttausend' -> '100000', 'per cent' -> ''
        return len(said.split()) <= 6
    return False


def main():
    args = sys.argv[1:]
    if "--check" in args:
        problems = check()
        print("\n".join(problems) if problems else f"VoiceStudio ready at {server()}")
        sys.exit(1 if problems else 0)
    if not args:
        sys.exit(__doc__)
    cast_path = pathlib.Path(os.path.expanduser("~/.config/thws-video/cast.json"))
    if "--cast" in args:
        i = args.index("--cast"); cast_path = pathlib.Path(os.path.expanduser(args[i + 1])); del args[i:i + 2]
    force = "--force" in args
    if force:
        args.remove("--force")
    only = []
    if "--only" in args:
        i = args.index("--only"); only = args[i + 1:]; del args[i:]
    problems = check()
    if problems:
        sys.exit("\n".join(problems))
    url = server()
    plan_path = pathlib.Path(args[0]).resolve(); base = plan_path.parent
    plan = json.loads(plan_path.read_text())
    lang = plan.get("lang", "en")
    if not cast_path.exists():
        sys.exit(f"cast file missing: {cast_path} (copy references/cast.example.json)")
    cast = json.loads(cast_path.read_text())
    key = plan.get("person", cast["defaults"]["person"])
    loc = cast["people"][key].get("local")
    if not loc or not loc.get("voices", {}).get(lang):
        sys.exit(f"cast: people.{key}.local.voices.{lang} is missing. Saved voices: voicestudio voices list")
    voice = loc["voices"][lang]
    speed = float(plan.get("speed") or (loc.get("speed") or {}).get(lang) or 1.0)
    seed = int(loc.get("seed", 7))
    tail = float(plan.get("tail", loc.get("tail", TAIL)))
    language = (loc.get("languages") or {}).get(lang) or LANG.get(lang, lang)

    out = base / "audio"; out.mkdir(exist_ok=True)
    tj = out / "timing.json"
    timing = json.loads(tj.read_text()) if tj.exists() else {}
    scenes = timing.get("scenes", {}) if timing.get("voice") == voice else {}
    rows, bad = [], 0
    for n, sc in enumerate(plan["scenes"], 1):
        if sc.get("type") != "video" or not sc.get("clip"):
            sys.exit(f"scene {n}: the local path has only video scenes with a clip name (no avatar). "
                     "Make the opening and the ending a title card in the animation.")
        name = pathlib.Path(sc["clip"]).stem
        if only and name not in only:
            continue
        script = sc["script"].strip()
        text = (sc.get("speak") or script).strip()
        sd = int(sc.get("seed", seed))                    # another seed re-rolls one scene (a slip, an odd stress)
        h = hashlib.sha256(json.dumps([text, script, voice, language, speed, sd]).encode()).hexdigest()[:16]
        wav = out / f"{name}.wav"
        old = scenes.get(name)
        if force or not old or old.get("hash") != h or not wav.exists():
            txt = out / f"{name}.txt"; txt.write_text(text)
            r = run("speak", "--voice", voice, "--language", language, "--speed", str(speed), "--seed", str(sd),
                    "--text-file", str(txt), "-o", str(wav), "--overwrite")
            txt.unlink()
            if r.returncode or not wav.exists():
                sys.exit(f"scene {n} {name}: VoiceStudio failed\n{(r.stderr or r.stdout).strip()[-600:]}")
            dur = seconds(wav)
            words, diff = align(script, transcribe(url, wav, lang), dur)
            scenes[name] = {"hash": h, "audio": round(dur, 2), "dur": round(dur + tail, 2),
                            "wps": round(len(words) / dur, 2), "words": words,
                            "diff": [d for d in diff if not harmless(*d)]}
            state = "new"
        else:
            state = "kept"
        s = scenes[name]
        note = "; ".join(f"'{a}' heard as '{b}'" if a else f"extra '{b}'" for a, b in s["diff"])
        if s["diff"]:
            bad += 1
        rows.append((n, name, len(s["words"]), s["audio"], s["wps"], state, note))
        print(f"  {name}: {s['audio']:.1f} s ({state})", flush=True)

    order = [pathlib.Path(sc["clip"]).stem for sc in plan["scenes"]]
    scenes = {k: scenes[k] for k in order if k in scenes}
    timing = {"lang": lang, "voice": voice, "speed": speed, "tail": tail, "scenes": scenes}
    tj.write_text(json.dumps(timing, ensure_ascii=False, indent=1))
    js = base / "anim" / "timing.js"
    js.parent.mkdir(exist_ok=True)
    slim = {k: {"audio": v["audio"], "dur": v["dur"], "words": [[w, a] for w, a, _ in v["words"]]} for k, v in scenes.items()}
    js.write_text("// written by tts.py from the spoken audio; do not edit\nwindow.TIMING = "
                  + json.dumps({"lang": lang, "tail": tail, "scenes": slim}, ensure_ascii=False) + ";\n")

    print(f"\n{'#':>2}  {'scene':22} {'words':>5} {'audio s':>7} {'w/s':>5}  note")
    for n, name, w, dur, wps, state, note in rows:
        print(f"{n:>2}  {name:22} {w:>5} {dur:>7.1f} {wps:>5.2f}  {note}")
    total = sum(v["dur"] for v in scenes.values())
    print(f"\nvoice {voice}, speed {speed:g}: about {int(total // 60)}:{int(total % 60):02d} min with {tail:g} s between scenes, no credits")
    print(f"timing -> {tj} and {js}")
    if bad:
        print(f"{bad} scene(s) where the transcript heard other words: listen to them; fix with \"speak\" in the plan "
              "or a pronunciation rule (voicestudio pronunciation), then run again")


if __name__ == "__main__":
    main()
