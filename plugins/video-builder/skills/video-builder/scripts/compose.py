"""Local path: cut the animation clips and the spoken audio of a plan into one MP4. No credits, no upload.

Usage (always with python3 -I):
  python3 -I compose.py PLAN.json OUT.mp4 [--lufs -16] [--tail S]

For every scene of the plan it takes clips/<name>.mp4 (from capture.py) and audio/<name>.wav (from tts.py). The voice
starts with the clip. A scene lasts as long as the longer of the two: the clip, or the audio plus the tail (silence
before the next scene, default from audio/timing.json, 0.5 s). If the clip is shorter its last frame holds; if it is
longer the scene ends in silence. With E.say() in the animation both have the same length anyway.
The loudness of the whole video is set to --lufs (default -16) with one gain, so the voice keeps its dynamics;
a limiter catches single peaks above -1.5 dB.

Writes OUT.mp4 (1920x1080, 30 fps, H.264, AAC) and OUT.cuts.json with start and end of every scene; finish.py and
sound.py read it with --cuts and need no scene detection. Prints a table with warnings:
  - the clip is more than 1.5 s longer than the audio: the scene ends in a long silence (old timing.js? capture again)
  - the last motion ends after the voice: it runs into the silence (move it to a word with E.say)
  - audio/timing.json is older than the plan's text: run tts.py again
Needs ffmpeg and ffprobe.
"""
import json, math, pathlib, re, subprocess, sys, tempfile

FPS = 30


def arg(flag, default=None):
    if flag in sys.argv:
        i = sys.argv.index(flag); v = sys.argv[i + 1]; del sys.argv[i:i + 2]; return v
    return default


def seconds(path):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                                capture_output=True, text=True, check=True).stdout.strip())


def ff(*args):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *args], check=True)


def main():
    lufs = float(arg("--lufs", "-16"))
    tail_arg = arg("--tail")
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    plan_path, dst = pathlib.Path(sys.argv[1]).resolve(), pathlib.Path(sys.argv[2]).resolve()
    base = plan_path.parent
    plan = json.loads(plan_path.read_text())
    tj = base / "audio" / "timing.json"
    if not tj.exists():
        sys.exit(f"{tj} missing: run tts.py first")
    timing = json.loads(tj.read_text())
    tail = float(tail_arg) if tail_arg else float(timing.get("tail", 0.5))
    rows, warn, t = [], 0, 0.0
    with tempfile.TemporaryDirectory() as tmp:
        tmp = pathlib.Path(tmp)
        parts = []
        for n, sc in enumerate(plan["scenes"], 1):
            if sc.get("type") != "video" or not sc.get("clip"):
                sys.exit(f"scene {n}: the local path has only video scenes (no avatar)")
            clip = base / sc["clip"]; name = clip.stem
            wav = base / "audio" / f"{name}.wav"
            for f in (clip, wav):
                if not f.exists():
                    sys.exit(f"scene {n}: {f} missing ({'capture.py clips' if f is clip else 'tts.py'})")
            cd, ad = seconds(clip), seconds(wav)
            frames = math.ceil(round(max(cd, ad + tail) * FPS, 3))
            length = frames / FPS
            note = []
            if cd > ad + tail + 1.5:
                note.append(f"clip {cd - ad:.1f} s longer than the voice"); warn += 1
            sj = clip.parent / "scenes.json"
            last = json.loads(sj.read_text()).get(name, {}).get("last") if sj.exists() else None
            if last and last > ad + 0.2:
                note.append(f"last motion ends at {last:.1f} s, voice at {ad:.1f} s"); warn += 1
            if timing["scenes"].get(name, {}).get("words") and \
               len(timing["scenes"][name]["words"]) != len([w for w in sc["script"].split() if re.sub(r"[^\w]", "", w)]):
                note.append("script changed since tts.py"); warn += 1
            seg = tmp / f"{n:03d}.mkv"
            hold = max(0.0, length - cd) + 0.2
            ff("-i", str(clip), "-i", str(wav), "-filter_complex",
               f"[0:v]fps={FPS},scale=1920:1080,format=yuv420p,tpad=stop_mode=clone:stop_duration={hold:.3f}[v];"
               f"[1:a]aresample=48000,aformat=channel_layouts=stereo,apad,atrim=0:{length:.5f}[a]",
               "-map", "[v]", "-map", "[a]", "-frames:v", str(frames),
               "-c:v", "libx264", "-crf", "18", "-preset", "medium", "-c:a", "pcm_s16le", str(seg))
            parts.append(seg)
            rows.append({"n": n, "name": name, "start": round(t, 3), "end": round(t + length, 3),
                         "audio": round(ad, 2), "clip": round(cd, 2), "held": round(max(0.0, length - cd), 2), "note": "; ".join(note)})
            t += length
            print(f"  {name}: {length:.1f} s", flush=True)
        lst = tmp / "list.txt"
        lst.write_text("".join(f"file '{p}'\n" for p in parts))
        raw = tmp / "raw.mkv"
        ff("-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", str(raw))
        err = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(raw), "-vn", "-af", "loudnorm=print_format=json", "-f", "null", "-"],
                             capture_output=True, text=True).stderr
        m = json.loads(err[err.rindex("{"):err.rindex("}") + 1])
        gain = lufs - float(m["input_i"])                # one gain keeps the dynamics; the limiter only catches peaks
        ff("-i", str(raw), "-c:v", "copy", "-af", f"volume={gain:.2f}dB,alimiter=limit=0.84:level=false:attack=3:release=60",
           "-c:a", "aac", "-b:a", "192k",
           "-movflags", "+faststart", str(dst))
    cuts = dst.with_suffix(".cuts.json")
    cuts.write_text(json.dumps({"total": round(t, 3), "scenes": rows}, ensure_ascii=False, indent=1))
    print(f"\n{'#':>2}  {'scene':22} {'start':>7} {'end':>7} {'voice s':>7} {'clip s':>6} {'held':>5}  note")
    for r in rows:
        print(f"{r['n']:>2}  {r['name']:22} {r['start']:>7.2f} {r['end']:>7.2f} {r['audio']:>7.1f} {r['clip']:>6.1f} {r['held']:>5.1f}  {r['note']}")
    print(f"\n{int(t // 60)}:{int(t % 60):02d} min, loudness about {lufs:g} LUFS (gain {gain:+.1f} dB) -> {dst}")
    print(f"cuts -> {cuts}")
    if warn:
        print(f"{warn} warning(s): look at the notes")


if __name__ == "__main__":
    main()
