# CD video-ads render worker

Runs on the admin's PC next to ComfyUI. It **calls out** to Curator District; CD never calls into the PC.

```
Seller (CD "Make video ads")  →  video-ads function  →  run waits for admin to approve ElevenLabs credits
                                                          ↓ approved
PC worker  ──claim──▶  video-ads-worker function
   │  ElevenLabs voice (one line at a time, natural speed)
   │  ComfyUI Wan 2.2 image-to-video  (showcase shots from the seller's REAL photos)
   │  ComfyUI InfiniteTalk            (talking head, only if a face was chosen)
   │  FFmpeg: voice 0.5 s after each picture, CD captions, end card, 1080×1920 MP4 + cover
   │  auto check: 30–45 s, sound in every beat
   └──upload──▶  status "qa"  →  admin passes human QA  →  seller reviews, approves, posts
```

## One-time setup (Windows)

1. **ComfyUI** running (Comfy Desktop, port 8188) with the Wan 2.2 image-to-video and InfiniteTalk models and nodes installed.
2. Build each workflow in ComfyUI, then **Workflow → Export (API)** and save to `workflows/`:
   - `wan22_i2v_api.json` — put these exact placeholders in the node inputs: `{{IMAGE}}` (Load Image), `{{PROMPT}}`, `{{NEGATIVE}}`, `{{SEED}}`. Output must be a video (mp4) node.
   - `infinitetalk_api.json` — placeholders `{{IMAGE}}`, `{{AUDIO}}` (full local path of the voice file), `{{PROMPT}}`, `{{NEGATIVE}}`, `{{SEED}}`.
3. **FFmpeg** on PATH (`winget install Gyan.FFmpeg`), and Python 3.10+.
4. Caption fonts installed in Windows: a bold sans (default `Montserrat ExtraBold`) and a cursive (default `Great Vibes`) — both free on Google Fonts.
5. Approved AI creator images (clearly AI) in `avatars/creator_1.png`, `creator_2.png`, `creator_3.png`.
6. Copy `.env.example` to `.env` and fill it in. Never commit `.env`.
7. In Supabase → Edge Function secrets, set `VIDEO_ADS_WORKER_TOKEN` to the same long random value as in `.env`. Optional: `FIRECRAWL_API_KEY` turns on the research agent.

## Run

```
cd tools\video-ads-worker
python worker.py
```

Leave the window open while videos are in the queue. Stop with Ctrl+C. A job left half-done goes back to the queue after 90 minutes.

## Rules the worker keeps (from the PRD)

- Never invents a product: fewer than 2 real photos → job fails and asks.
- Faces wide/medium only; face-lock and the standard negative list on every render.
- Voice is never sped up; the script was sized to 30–45 s before voice.
- On-screen text: white bold, one yellow cursive accent word, small see-through black box, no colons / periods / dashes, inside the safe zone.
- Nothing reaches the seller until a person passes QA in CD admin → Seller video ads.
