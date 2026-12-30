# Official API notes (checked 2026-12-31)

Sources: https://dev.meta.ai/docs/muse-video and https://dev.meta.ai/docs/overview

- Base URL: https://api.meta.ai/v1 · Model: muse-video-2.0
- Create: POST /v1/videos (JSON) · Poll: GET /v1/videos/{id}
- Download: GET /v1/videos/{id}/content · Auth: Bearer MODEL_API_KEY
- Duration: 4-30 whole seconds per clip · Resolution: 720p only
- Ratios: 16:9 (1280x720), 9:16 (720x1280), 4:3, 3:4, 1:1, 21:9
- Output: MP4, H.264 24fps, AAC audio · Render: usually 1-4 minutes
- Retention: finished video kept 30 days, then deleted — download promptly
- Pricing at check time: $0.08/second generated + $0.08/second input video
- Reference images/videos/audio and previous_video continuation are supported
  by the API; this tool's prompt-based queue is the safe default path.
- Muse app credits are a different system from Model API billing. No official
  endpoint in these docs reads remaining Muse app credits.
