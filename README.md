# Muse Video Automation

An open-source, mobile-friendly tool that helps you generate videos efficiently
with Muse — **within your own credits or API budget**. It splits a long script
into scenes, writes a consistent prompt for each scene, runs a one-by-one queue,
tracks usage, and merges the clips with captions, voiceover and music.

> **Honest limits first.** Muse app subscription credits and Meta Model API
> billing are separate systems. There is no official way for this tool to spend
> your Muse app credits automatically or read your remaining app credits, and
> it will never ask for session tokens. The official API is pay-as-you-go.
> Nothing here bypasses generation limits, payment, CAPTCHA or authentication,
> and generation is never "unlimited" unless your own quota says so.

## Two modes

### A. Muse App credits (assisted, ₹0 extra)
Use the video credits already in your Muse account.

1. Enter the remaining credits Muse shows you.
2. Paste your script and split it into scenes.
3. Copy scene 1's prompt into Muse, generate one clip, download it.
4. Import the clip back into the scene and mark it generated. Your credit
   tracker decreases by one. Repeat for the next scene.
5. Merge clips in the browser, or with the FFmpeg pipeline below.

### B. Official Meta Model API (automated, pay-as-you-go)
For hands-off batch generation with your own API key.

- Model: `muse-video-2.0` · `POST https://api.meta.ai/v1/videos`
- One clip per request, 4–30 seconds, **720p only**, MP4 with sound
- Ratios: 16:9, 9:16, 4:3, 3:4, 1:1, 21:9
- Pricing when checked on 2026-12-31: **$0.08/second** generated
  (plus $0.08/second of input video). Verify current pricing in the docs.
- Renders usually take 1–4 minutes; finished files are kept for 30 days.
- Official docs: https://dev.meta.ai/docs/muse-video

The queue creates a job, polls it, downloads the MP4, retries a failed job at
most twice, and **hard-stops before any scene that would exceed your budget cap**.

## Quick start

### Just the web app (app-assisted mode)
Open `index.html` in any browser, or serve the folder:

```bash
npx serve .
```

### Web app + API mode (recommended: local proxy)
Your API key stays in your own server environment — never in the browser,
never in this repo.

```bash
# 1. Create a key at dev.meta.ai (Model API → API keys)
# 2. Run the local proxy + app
MODEL_API_KEY=your_key_here node server/proxy.mjs
# 3. Open http://localhost:8787 and choose "Official Meta Model API"
```

Node 18+ is required. Do not expose the proxy publicly with your key in it.

### Batch CLI (API mode)

```bash
python3 tools/muse_video_cli.py split examples/script-hindi.txt --seconds 8 --ratio 9:16 --out project.json
MODEL_API_KEY=your_key_here python3 tools/muse_video_cli.py generate project.json --budget 2.00 --outdir clips
```

### Merge with captions, Hindi voiceover and music (FFmpeg)

```bash
python3 tools/merge_ffmpeg.py clips/scene-01.mp4 clips/scene-02.mp4 \
  --ratio 9:16 --captions captions.srt \
  --voiceover hindi-voice.mp3 --music music.mp3 --music-volume 0.12 \
  --size 1080 --out final.mp4
```

1080p/4K output is an **upscale** of 720p source clips, labelled as such.
For a Hindi voice file, record your own or use a local TTS you control
(for example Piper with a Hindi voice). The web app also offers a browser
Hindi voiceover preview and downloads the voiceover script + `.srt` captions.

## Features

- Script splitter (Hindi `।` and English punctuation, narration-timed scenes)
- Character bible + style/camera block injected into every prompt for consistency
- One-by-one queue with pause, status, retries (max 2) and budget/credit stop
- Credit tracker (app mode) and estimated spend tracker (API mode)
- Import clips generated in the Muse app; preview and download each scene
- Auto captions (`.srt` download, burned-in option), Hindi TTS preview
- Browser merge/export to WebM at 9:16, 16:9, 1:1 (and 4:3, 3:4, 21:9)
- FFmpeg merge to MP4 with voiceover, music, captions and fade-in transitions
- Facebook Reels / YouTube Shorts / YouTube / square presets
- Generation history and project JSON export
- API key is never saved: browser mode keeps it in tab memory only;
  proxy/CLI modes read it from your environment

## Repository structure

```text
muse-video-automation/
├── index.html                  # Mobile-friendly web app
├── assets/
│   ├── app.js                  # Splitter, queue, API client, merge/export
│   └── styles.css
├── server/
│   └── proxy.mjs               # Local static server + API proxy (key in env)
├── tools/
│   ├── muse_video_cli.py       # Batch split + generate with budget cap
│   └── merge_ffmpeg.py         # Merge, captions, voiceover, music, presets
├── examples/
│   ├── script-hindi.txt
│   └── project.example.json
├── docs/
│   ├── SETUP.md
│   └── API_NOTES.md
├── tests/
│   └── test_splitter.py
└── .github/workflows/pages.yml # GitHub Pages deploy for the web app
```

## Publish on GitHub

```bash
git init
git add .
git commit -m "Muse Video Automation v1.0.0"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/muse-video-automation.git
git push -u origin main
```

Then enable **Settings → Pages → GitHub Actions** to publish the web app.
Never commit a real API key; `.env` is git-ignored.

## License

MIT — free and open source. Not affiliated with or endorsed by Meta.
Muse and Meta are trademarks of their respective owners.
