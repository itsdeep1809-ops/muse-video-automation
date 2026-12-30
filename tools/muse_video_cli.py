#!/usr/bin/env python3
"""Batch Muse Video automation via the official Meta Model API.

Examples:
  python3 tools/muse_video_cli.py split examples/script-hindi.txt --seconds 8 --out project.json
  MODEL_API_KEY=... python3 tools/muse_video_cli.py generate project.json --budget 2.00 --outdir clips

The API is pay-as-you-go (about $0.08/second at 720p when checked 2026-12-31).
This script hard-stops at your budget, retries a failed job at most twice,
and never reads Muse app session tokens.
"""
import argparse, json, os, re, sys, time, urllib.request, urllib.error
from pathlib import Path

API = "https://api.meta.ai/v1/videos"
COST_PER_SECOND = 0.08

def split_script(text: str, seconds: int) -> list[str]:
    clean = re.sub(r"\s+", " ", text).strip()
    if not clean:
        return []
    sentences = re.findall(r"[^।.!?]+[।.!?]+|[^।.!?]+$", clean)
    max_words = max(8, round(seconds * 2.2))
    chunks, current, words = [], [], 0
    for raw in sentences:
        sentence = raw.strip()
        count = len(sentence.split())
        if count > max_words:
            if current:
                chunks.append(" ".join(current)); current, words = [], 0
            parts = sentence.split()
            for i in range(0, len(parts), max_words):
                chunks.append(" ".join(parts[i:i + max_words]))
            continue
        if words + count > max_words and current:
            chunks.append(" ".join(current)); current, words = [], 0
        current.append(sentence); words += count
    if current:
        chunks.append(" ".join(current))
    return chunks

def make_prompt(narration: str, index: int, total: int, seconds: int, ratio: str,
                character: str, style: str) -> str:
    return "\n".join([
        f"Scene {index + 1} of {total}. Create one continuous {seconds}-second {ratio} cinematic video clip with natural sound.",
        f"Story moment to show visually (do not render this text on screen): {narration}",
        f"Character consistency: {character}",
        f"Style and camera: {style}",
        "Natural human movement, believable expressions, smooth camera animation, consistent location, clothes, lighting and colour grade.",
        "No subtitles, no captions, no watermark, no logo, no morphing faces.",
    ])

def build_project(script: str, seconds: int, ratio: str, character: str, style: str, title: str) -> dict:
    chunks = split_script(script, seconds)
    return {
        "title": title, "preset": ratio,
        "scenes": [{
            "narration": c, "duration": seconds, "ratio": ratio, "status": "queued", "retries": 0,
            "prompt": make_prompt(c, i, len(chunks), seconds, ratio, character, style),
        } for i, c in enumerate(chunks)],
    }

def api(method: str, url: str, key: str, payload: dict | None = None) -> tuple[dict, bytes]:
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={
        "Authorization": f"Bearer {key}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=120) as res:
            body = res.read()
            ctype = res.headers.get("Content-Type", "")
            return (json.loads(body) if "json" in ctype else {}), body
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"API {e.code}: {e.read().decode(errors='replace')[:400]}") from e

def generate(project_path: Path, budget: float, outdir: Path) -> int:
    key = os.environ.get("MODEL_API_KEY", "")
    if not key:
        print("Set MODEL_API_KEY in your environment first (from dev.meta.ai).", file=sys.stderr)
        return 2
    project = json.loads(project_path.read_text(encoding="utf-8"))
    outdir.mkdir(parents=True, exist_ok=True)
    spent = 0.0
    for i, scene in enumerate(project["scenes"], 1):
        if scene.get("status") == "completed":
            continue
        estimate = scene["duration"] * COST_PER_SECOND
        if spent + estimate > budget:
            print(f"Budget stop before scene {i}: est. ${estimate:.2f}, spent ${spent:.2f}, cap ${budget:.2f}")
            break
        attempt = 0
        while True:
            try:
                job, _ = api("POST", API, key, {
                    "model": "muse-video-2.0", "prompt": scene["prompt"],
                    "duration": scene["duration"], "ratio": scene["ratio"], "resolution": "720p"})
                video_id = job.get("id") or job.get("video_id")
                if not video_id:
                    raise RuntimeError(f"No video id in response: {job}")
                print(f"Scene {i}: job {video_id} (est. ${estimate:.2f})")
                status = job.get("status", "queued")
                while status not in ("completed", "failed"):
                    time.sleep(15)
                    job, _ = api("GET", f"{API}/{video_id}", key)
                    status = job.get("status", "")
                    print(f"  status: {status}")
                if status == "failed":
                    raise RuntimeError("API job failed; see your Model API dashboard.")
                _, mp4 = api("GET", f"{API}/{video_id}/content", key)
                out = outdir / f"scene-{i:02d}-{video_id}.mp4"
                out.write_bytes(mp4)
                scene.update(status="completed", video_id=video_id, file=str(out), estimated_cost=estimate)
                spent += estimate
                print(f"  saved {out}")
                break
            except Exception as err:
                attempt += 1
                scene["retries"] = attempt
                print(f"  scene {i} attempt {attempt} failed: {err}", file=sys.stderr)
                if attempt > 2:
                    scene.update(status="failed", error=str(err))
                    break
                time.sleep(3)
        project_path.write_text(json.dumps(project, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Done. Estimated API spend this run: ${spent:.2f}")
    return 0

def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("split"); p.add_argument("script"); p.add_argument("--seconds", type=int, default=8)
    p.add_argument("--ratio", default="9:16"); p.add_argument("--title", default="Untitled video")
    p.add_argument("--character", default="Same lead character, face, age and clothes in every scene.")
    p.add_argument("--style", default="Ultra-realistic cinematic documentary, natural movement, slow push-in.")
    p.add_argument("--out", default="project.json")
    g = sub.add_parser("generate"); g.add_argument("project"); g.add_argument("--budget", type=float, required=True)
    g.add_argument("--outdir", default="clips")
    args = parser.parse_args()
    if args.cmd == "split":
        seconds = min(30, max(4, args.seconds))
        project = build_project(Path(args.script).read_text(encoding="utf-8"), seconds,
                                args.ratio, args.character, args.style, args.title)
        Path(args.out).write_text(json.dumps(project, ensure_ascii=False, indent=2), encoding="utf-8")
        total = len(project["scenes"]) * seconds
        print(f"{len(project['scenes'])} scenes, ~{total}s, API estimate ${total * COST_PER_SECOND:.2f} -> {args.out}")
        return 0
    return generate(Path(args.project), args.budget, Path(args.outdir))

if __name__ == "__main__":
    raise SystemExit(main())
