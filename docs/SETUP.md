# Setup

## Option 1 — Muse App assisted mode (no key, no extra cost)
Open `index.html`, enter the credits Muse shows you, split your script,
copy each prompt into Muse one by one, import each downloaded clip back,
then merge. This uses your existing Muse account exactly as Muse intends.

## Option 2 — Official API mode
1. Go to https://dev.meta.ai and create a Model API account/key.
   API billing is separate from a Muse app subscription; add a payment
   method there if Meta requires it for your account.
2. Install Node 18+ and FFmpeg.
3. Run: `MODEL_API_KEY=your_key node server/proxy.mjs`
4. Open http://localhost:8787, choose API mode, set a USD budget cap.
5. Split a script and run the queue. Each 8-second scene is about $0.64
   at $0.08/second (verify current pricing before spending).

## Safety rules built in
- No session tokens, no login automation, no CAPTCHA handling.
- Budget hard-stop before a scene that would exceed your cap.
- Maximum 2 retries per scene; one generation at a time.
- API key never saved to disk by the web app; proxy/CLI read your env.
