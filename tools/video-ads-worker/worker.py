"""
Curator District video-ads render worker. Runs on the admin's PC next to ComfyUI.

It calls OUT to CD (CD never calls in):
  1. claim a queued job (only runs the admin approved)
  2. make the voice per line with ElevenLabs (natural speed, never sped up)
  3. render showcase clips with Wan 2.2 image-to-video from the seller's REAL photos (ComfyUI)
  4. render talking-head shots with InfiniteTalk (only when a face was chosen)
  5. assemble with FFmpeg: voice starts 0.5 s after each picture, CD caption style, end card, 9:16
  6. auto pre-check (length, sound in every beat), upload, and hand to the admin's human QA

Python 3.10+ standard library only. Settings come from environment variables / a .env file
next to this script (see README.md). Run:  python worker.py
"""
from __future__ import annotations

import json
import os
import random
import shutil
import subprocess
import sys
import tempfile
import time
import traceback
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

HERE = Path(__file__).resolve().parent


def load_env() -> None:
    env = HERE / ".env"
    if env.exists():
        for line in env.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"'))


load_env()
CD_URL = os.environ.get("CD_FUNCTIONS_URL", "").rstrip("/")  # https://<project>.supabase.co/functions/v1
WORKER_TOKEN = os.environ.get("VIDEO_ADS_WORKER_TOKEN", "")
COMFY = os.environ.get("COMFYUI_URL", "http://127.0.0.1:8188").rstrip("/")
ELEVEN_KEY = os.environ.get("ELEVENLABS_API_KEY", "")
ELEVEN_VOICE = os.environ.get("ELEVENLABS_VOICE_ID", "")  # a stock natural American voice
ELEVEN_MODEL = os.environ.get("ELEVENLABS_MODEL", "eleven_multilingual_v2")
FFMPEG = os.environ.get("FFMPEG", "ffmpeg")
FFPROBE = os.environ.get("FFPROBE", "ffprobe")
WAN_WORKFLOW = Path(os.environ.get("WAN_WORKFLOW", HERE / "workflows" / "wan22_i2v_api.json"))
TALK_WORKFLOW = Path(os.environ.get("TALK_WORKFLOW", HERE / "workflows" / "infinitetalk_api.json"))
AVATAR_DIR = Path(os.environ.get("AVATAR_DIR", HERE / "avatars"))  # creator_1.png … approved AI creators
END_CARD = os.environ.get("END_CARD", "")  # optional 1080x1920 PNG
FONT_BOLD = os.environ.get("CAPTION_FONT", "Montserrat ExtraBold")
FONT_ACCENT = os.environ.get("ACCENT_FONT", "Great Vibes")
POLL_SECONDS = int(os.environ.get("POLL_SECONDS", "20"))
CLIP_SECONDS = 5.0
VOICE_DELAY = 0.5  # FR-23: the voice waits for the picture

NEGATIVE = (
    "text on screen, subtitles, watermark, extra fingers, extra hands, warped hands, deformed face, face change, "
    "different person, identity change, double face, hair change, clothing change, objects disappearing, objects merging, "
    "two objects in one hand, floating objects, morphing, flicker, jitter, blurry, plastic skin, waxy skin, "
    "beige washed-out colors, AI-looking colors, oversaturated colors, AI-looking lighting, artificial glow, fake lighting, "
    "ghosting, ghost trails, transparent body, see-through hands, double exposure, motion smear, motion trails, fast movement, "
    "CGI, 3D render, cartoon, video game look, HDR look, glowing skin, dreamy haze, soft-focus glow, over-smoothed skin, "
    "product changes color, product changes shape, product changes size, wrong label"
)
LOOK = (
    "Real phone-shot UGC look, natural uneven daylight, real home textures, 35mm lens, true natural colors, "
    "light film grain. The product stays exactly as in the reference photo: same color, shape, details, label and true scale. "
    "Slow, simple movement."
)
FACE_LOCK = "Keep the exact same face and same age as the reference image; do not change or age the face. Wide or medium shot only."


# ---------------------------------------------------------------- CD API
def cd(action: str, **body):
    data = json.dumps({"action": action, **body}).encode()
    req = urllib.request.Request(
        f"{CD_URL}/video-ads-worker", data=data, method="POST",
        headers={"Content-Type": "application/json", "x-worker-token": WORKER_TOKEN},
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"CD {action}: {e.code} {e.read()[:300]!r}") from e


def put_file(url: str, path: Path, ctype: str):
    req = urllib.request.Request(url, data=path.read_bytes(), method="PUT", headers={"Content-Type": ctype})
    with urllib.request.urlopen(req, timeout=600):
        pass


def download(url: str, dest: Path) -> Path:
    with urllib.request.urlopen(url, timeout=120) as r, open(dest, "wb") as f:
        shutil.copyfileobj(r, f)
    return dest


# ---------------------------------------------------------------- tools
def run(cmd: list[str]) -> str:
    p = subprocess.run(cmd, capture_output=True, text=True)
    if p.returncode != 0:
        raise RuntimeError(f"{cmd[0]} failed: {p.stderr[-800:]}")
    return p.stdout + p.stderr


def duration(path: Path) -> float:
    out = run([FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", str(path)])
    return float(out.strip().splitlines()[0])


def mean_volume(path: Path, start: float, length: float) -> float:
    out = run([FFMPEG, "-hide_banner", "-ss", f"{start:.2f}", "-t", f"{length:.2f}", "-i", str(path),
               "-af", "volumedetect", "-f", "null", "-"])
    for line in out.splitlines():
        if "mean_volume" in line:
            return float(line.split(":")[1].strip().split()[0])
    return -99.0


# ---------------------------------------------------------------- ElevenLabs
def tts(text: str, dest: Path) -> int:
    """One line of voice. Returns characters billed (≈ credits)."""
    if not ELEVEN_KEY or not ELEVEN_VOICE:
        raise RuntimeError("Set ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID in .env")
    body = json.dumps({
        "text": text, "model_id": ELEVEN_MODEL,
        "voice_settings": {"stability": 0.5, "similarity_boost": 0.8, "style": 0.2, "use_speaker_boost": True, "speed": 1.0},
    }).encode()
    req = urllib.request.Request(
        f"https://api.elevenlabs.io/v1/text-to-speech/{ELEVEN_VOICE}?output_format=mp3_44100_128",
        data=body, method="POST", headers={"xi-api-key": ELEVEN_KEY, "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=120) as r, open(dest, "wb") as f:
        shutil.copyfileobj(r, f)
    return len(text)


# ---------------------------------------------------------------- ComfyUI
def comfy_upload(path: Path) -> str:
    boundary = uuid.uuid4().hex
    body = (
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"image\"; filename=\"{path.name}\"\r\n"
        f"Content-Type: application/octet-stream\r\n\r\n"
    ).encode() + path.read_bytes() + f"\r\n--{boundary}\r\nContent-Disposition: form-data; name=\"overwrite\"\r\n\r\ntrue\r\n--{boundary}--\r\n".encode()
    req = urllib.request.Request(f"{COMFY}/upload/image", data=body, method="POST",
                                 headers={"Content-Type": f"multipart/form-data; boundary={boundary}"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read())["name"]


def fill(workflow: dict, values: dict) -> dict:
    """Replaces "{{KEY}}" placeholders anywhere in an API-format workflow."""
    text = json.dumps(workflow)
    for k, v in values.items():
        text = text.replace(f'"{{{{{k}}}}}"', json.dumps(v)).replace(f"{{{{{k}}}}}", str(v).replace('"', '\\"'))
    return json.loads(text)


def comfy_render(workflow_path: Path, values: dict, dest: Path) -> Path:
    if not workflow_path.exists():
        raise RuntimeError(f"Missing ComfyUI workflow {workflow_path}. Export it with 'Save (API format)'.")
    wf = fill(json.loads(workflow_path.read_text(encoding="utf-8")), values)
    req = urllib.request.Request(f"{COMFY}/prompt", data=json.dumps({"prompt": wf}).encode(), method="POST",
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        prompt_id = json.loads(r.read())["prompt_id"]
    deadline = time.time() + 60 * 60
    while time.time() < deadline:
        time.sleep(5)
        with urllib.request.urlopen(f"{COMFY}/history/{prompt_id}", timeout=30) as r:
            hist = json.loads(r.read()).get(prompt_id)
        if not hist:
            continue
        if hist.get("status", {}).get("status_str") == "error":
            raise RuntimeError(f"ComfyUI error: {json.dumps(hist['status'])[:500]}")
        for node in hist.get("outputs", {}).values():
            for key in ("gifs", "videos", "images"):
                for f in node.get(key, []):
                    if str(f.get("filename", "")).lower().endswith((".mp4", ".webm", ".mov")):
                        q = urllib.parse.urlencode({"filename": f["filename"], "subfolder": f.get("subfolder", ""), "type": f.get("type", "output")})
                        return download(f"{COMFY}/view?{q}", dest)
    raise RuntimeError("ComfyUI render timed out")


# ---------------------------------------------------------------- captions (CD style)
def screen_text(s: str) -> str:
    for ch in ":.-–—":
        s = s.replace(ch, " ")
    return " ".join(s.split())


def ass_time(t: float) -> str:
    h, rem = divmod(max(t, 0), 3600)
    m, s = divmod(rem, 60)
    return f"{int(h)}:{int(m):02d}:{s:05.2f}"


def write_ass(beats: list[dict], accent: str, dest: Path):
    """White bold text, ONE yellow cursive accent word, small see-through black box, safe zone (~19% down)."""
    head = f"""[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: CD,{FONT_BOLD},64,&H00FFFFFF,&H00FFFFFF,&H80000000,&H80000000,-1,0,0,0,100,100,0,0,3,14,0,8,90,90,360,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines, used_accent = [], False
    for b in beats:
        words = screen_text(b["text"]).split()
        out = []
        for w in words:
            if not used_accent and accent and w.lower().strip("!?,'") == accent.lower():
                out.append(f"{{\\fn{FONT_ACCENT}\\c&H0063D7FF&\\b0}}{w}{{\\fn{FONT_BOLD}\\c&H00FFFFFF&\\b1}}")
                used_accent = True
            else:
                out.append(w)
        lines.append(f"Dialogue: 0,{ass_time(b['start'])},{ass_time(b['end'])},CD,,0,0,0,,{' '.join(out)}")
    dest.write_text(head + "\n".join(lines) + "\n", encoding="utf-8")


# ---------------------------------------------------------------- one job
def shot_prompt(shot: str) -> str:
    return f"{shot}. {LOOK}"


def make_video(job: dict, work: Path) -> tuple[Path, Path, float, dict, int]:
    script = job["script"]
    photos = [download(u, work / f"photo{i}{Path(urllib.parse.urlparse(u).path).suffix or '.jpg'}") for i, u in enumerate(job["photos"])]
    if len(photos) < 2:
        raise RuntimeError("Fewer than 2 real product photos; stopping (never invent a product).")
    photo_names = [comfy_upload(p) for p in photos]

    face_name = None
    if job["face_choice"] == "own" and job.get("face_url"):
        face_name = comfy_upload(download(job["face_url"], work / "face.png"))
    elif job["face_choice"] == "ai_creator":
        avatar = AVATAR_DIR / f"{job.get('avatar_id')}.png"
        if not avatar.exists():
            raise RuntimeError(f"Missing approved AI creator image {avatar}")
        face_name = comfy_upload(avatar)

    # Segments in FR-22 order: hook → talking head lines → showcase beats → CTA.
    segs = [{"text": script["hook"], "kind": "talk" if face_name else "show", "shot": "the product in hand, held up to camera"}]
    segs += [{"text": l, "kind": "talk" if face_name else "show", "shot": "the product on a real table at home"} for l in script["lines"]]
    segs += [{"text": b["line"], "kind": "show", "shot": b["shot"]} for b in script["beats"]]
    segs += [{"text": script["cta"], "kind": "show", "shot": "the product close up, slowly turning"}]

    credits, timeline, parts, t = 0, [], [], 0.0
    for i, seg in enumerate(segs):
        audio = work / f"v{i}.mp3"
        credits += tts(seg["text"], audio)
        seg_len = VOICE_DELAY + duration(audio) + 0.25
        seed = random.randint(1, 2**31 - 1)
        clip = work / f"c{i}.mp4"
        if seg["kind"] == "talk":
            comfy_render(TALK_WORKFLOW, {"IMAGE": face_name, "AUDIO": str(audio), "PROMPT": f"A person talking naturally to camera at home. {FACE_LOCK} {LOOK}", "NEGATIVE": NEGATIVE, "SEED": seed}, clip)
        else:
            comfy_render(WAN_WORKFLOW, {"IMAGE": photo_names[i % len(photo_names)], "PROMPT": shot_prompt(seg["shot"]), "NEGATIVE": NEGATIVE, "SEED": seed, "SECONDS": CLIP_SECONDS}, clip)
        part = work / f"p{i}.mp4"
        # Picture first; voice joins 0.5 s later. Clip is looped/trimmed to the line, never the voice sped up.
        run([FFMPEG, "-y", "-stream_loop", "-1", "-i", str(clip), "-i", str(audio), "-t", f"{seg_len:.2f}",
             "-filter_complex",
             f"[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,setsar=1[v];"
             f"[1:a]adelay={int(VOICE_DELAY*1000)}|{int(VOICE_DELAY*1000)},apad,aresample=44100[a]",
             "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
             "-c:a", "aac", "-b:a", "192k", "-shortest", str(part)])
        timeline.append({"text": seg["text"], "start": t + VOICE_DELAY, "end": t + seg_len})
        parts.append(part)
        t += seg_len

    if END_CARD and Path(END_CARD).exists():
        card = work / "end.mp4"
        run([FFMPEG, "-y", "-loop", "1", "-i", END_CARD, "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-t", "2.5",
             "-vf", "scale=1080:1920,fps=30,setsar=1", "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p",
             "-c:a", "aac", "-shortest", str(card)])
        parts.append(card)

    listing = work / "list.txt"
    listing.write_text("".join(f"file '{p.as_posix()}'\n" for p in parts), encoding="utf-8")
    joined = work / "joined.mp4"
    run([FFMPEG, "-y", "-f", "concat", "-safe", "0", "-i", str(listing), "-c", "copy", str(joined)])

    ass = work / "captions.ass"
    write_ass(timeline, script.get("accent_word", ""), ass)
    final = work / "final.mp4"
    ass_arg = str(ass).replace("\\", "/").replace(":", "\\:")
    run([FFMPEG, "-y", "-i", str(joined), "-vf", f"ass='{ass_arg}'", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
         "-pix_fmt", "yuv420p", "-c:a", "copy", "-movflags", "+faststart", str(final)])
    cover = work / "cover.jpg"
    run([FFMPEG, "-y", "-ss", "1.0", "-i", str(final), "-frames:v", "1", "-q:v", "2", str(cover)])

    # Automatic pre-check (flags only — the admin's human QA still decides).
    total = duration(final)
    flags = []
    if not 30 <= total <= 47.5:  # 30–45 s + optional 2.5 s end card
        flags.append(f"length {total:.1f}s")
    for i, b in enumerate(timeline):
        if mean_volume(final, b["start"], max(0.5, b["end"] - b["start"] - 0.25)) < -45:
            flags.append(f"silent beat {i + 1}")
    return final, cover, total, {"pass": not flags, "flags": flags, "beats": len(timeline)}, credits


def handle(job: dict):
    work = Path(tempfile.mkdtemp(prefix="cdva_"))
    print(f"[job] {job['item_id']} · {job['card_text']}")
    try:
        final, cover, total, auto, credits = make_video(job, work)
        urls = cd("upload_urls", item_id=job["item_id"])
        put_file(urls["video"]["upload_url"], final, "video/mp4")
        put_file(urls["cover"]["upload_url"], cover, "image/jpeg")
        cd("complete", item_id=job["item_id"], video_path=urls["video"]["path"], cover_path=urls["cover"]["path"],
           duration_seconds=round(total, 2), auto_qa=auto, voice_credits_used=credits)
        print(f"[done] {total:.1f}s · auto check {'passed' if auto['pass'] else auto['flags']} · ~{credits} credits")
    except Exception as e:  # report and keep the worker alive
        traceback.print_exc()
        try:
            cd("fail", item_id=job["item_id"], error=str(e)[:900])
        except Exception:
            traceback.print_exc()
    finally:
        shutil.rmtree(work, ignore_errors=True)


def main():
    if not CD_URL or not WORKER_TOKEN:
        sys.exit("Set CD_FUNCTIONS_URL and VIDEO_ADS_WORKER_TOKEN in tools/video-ads-worker/.env")
    print(f"CD video-ads worker · ComfyUI {COMFY} · checking every {POLL_SECONDS}s (Ctrl+C to stop)")
    while True:
        try:
            job = cd("claim").get("job")
            if job:
                handle(job)
                continue
        except Exception as e:
            print(f"[warn] {e}")
        time.sleep(POLL_SECONDS)


if __name__ == "__main__":
    main()
