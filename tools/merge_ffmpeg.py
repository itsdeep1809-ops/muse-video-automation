#!/usr/bin/env python3
"""Merge clips into one MP4 with FFmpeg: aspect preset, captions, voiceover, music.

Examples:
  python3 tools/merge_ffmpeg.py clips/scene-01.mp4 clips/scene-02.mp4 --ratio 9:16 --out final.mp4
  python3 tools/merge_ffmpeg.py clips/*.mp4 --ratio 9:16 --captions captions.srt \
      --voiceover hindi-voice.mp3 --music music.mp3 --music-volume 0.12 --size 1080 --out final.mp4

1080/2160 output is an upscale of 720p Muse API clips, not native resolution.
Requires ffmpeg on PATH. Hindi voiceover: record your own file, or generate one
with a local TTS you control (for example Piper) and pass it with --voiceover.
"""
import argparse, shutil, subprocess, sys
from pathlib import Path

SIZES = {
    ("9:16", 720): (720, 1280), ("9:16", 1080): (1080, 1920), ("9:16", 2160): (2160, 3840),
    ("16:9", 720): (1280, 720), ("16:9", 1080): (1920, 1080), ("16:9", 2160): (3840, 2160),
    ("1:1", 720): (720, 720), ("1:1", 1080): (1080, 1080), ("1:1", 2160): (2160, 2160),
    ("4:3", 720): (960, 720), ("3:4", 720): (720, 960), ("21:9", 720): (1680, 720),
}

def esc(path: Path) -> str:
    return str(path.resolve()).replace("\\", "/").replace(":", "\\:").replace("'", "\\'")

def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("clips", nargs="+")
    ap.add_argument("--ratio", default="9:16", choices=["9:16", "16:9", "1:1", "4:3", "3:4", "21:9"])
    ap.add_argument("--size", type=int, default=720, choices=[720, 1080, 2160])
    ap.add_argument("--captions", help="SRT file to burn in")
    ap.add_argument("--voiceover", help="Voiceover audio file (replaces clip audio)")
    ap.add_argument("--music", help="Background music file")
    ap.add_argument("--music-volume", type=float, default=0.12)
    ap.add_argument("--fade", type=float, default=0.25, help="Fade in/out seconds per clip (0 = hard cuts)")
    ap.add_argument("--out", default="final.mp4")
    args = ap.parse_args()

    if not shutil.which("ffmpeg"):
        print("ffmpeg not found on PATH. Install it, then re-run.", file=sys.stderr)
        return 2
    clips = [Path(c) for c in args.clips]
    missing = [str(c) for c in clips if not c.exists()]
    if missing:
        print(f"Missing clips: {missing}", file=sys.stderr)
        return 2
    w, h = SIZES.get((args.ratio, args.size), SIZES[(args.ratio, 720)])

    cmd = ["ffmpeg", "-y"]
    for c in clips:
        cmd += ["-i", str(c)]
    extra = []
    if args.voiceover:
        cmd += ["-i", args.voiceover]; extra.append("voice")
    if args.music:
        cmd += ["-stream_loop", "-1", "-i", args.music]; extra.append("music")

    filters = []
    for i in range(len(clips)):
        fade = f",fade=t=in:st=0:d={args.fade},fade=t=out:st=999:d={args.fade}" if args.fade else ""
        # fade-out start is corrected by trim below via reverse trick is complex;
        # keep fade-in only for reliability across unknown clip lengths.
        fade = f",fade=t=in:st=0:d={args.fade}" if args.fade else ""
        filters.append(
            f"[{i}:v]scale={w}:{h}:force_original_aspect_ratio=increase,"
            f"crop={w}:{h},setsar=1,fps=30{fade}[v{i}]")
    filters.append("".join(f"[v{i}]" for i in range(len(clips))) +
                   f"concat=n={len(clips)}:v=1:a=0[joined]")
    video_label = "joined"
    if args.captions:
        filters.append(
            f"[joined]subtitles='{esc(Path(args.captions))}':"
            "force_style='FontSize=22,PrimaryColour=&HFFFFFF,OutlineColour=&H80000000,"
            "BorderStyle=1,Outline=2,Alignment=2,MarginV=48'[vout]")
        video_label = "vout"

    audio_inputs = []
    idx = len(clips)
    if args.voiceover:
        filters.append(f"[{idx}:a]aresample=48000[voice]"); audio_inputs.append("[voice]"); idx += 1
    if args.music:
        filters.append(f"[{idx}:a]volume={args.music_volume},aresample=48000[music]")
        audio_inputs.append("[music]"); idx += 1

    if len(audio_inputs) == 2:
        filters.append("[voice][music]amix=inputs=2:duration=first:dropout_transition=0[aout]")
        audio_map = "[aout]"
    elif audio_inputs:
        audio_map = audio_inputs[0]
    else:
        audio_map = None
    cmd += ["-filter_complex", ";".join(filters), "-map", f"[{video_label}]"]
    if audio_map:
        cmd += ["-map", audio_map, "-c:a", "aac", "-b:a", "160k", "-shortest"]
    cmd += ["-c:v", "libx264", "-preset", "medium", "-crf", "19",
            "-pix_fmt", "yuv420p", "-movflags", "+faststart", args.out]

    print("Running:", " ".join(cmd))
    result = subprocess.run(cmd)
    if result.returncode == 0:
        print(f"Saved {args.out} ({w}x{h}{' upscale' if args.size > 720 else ''})")
    return result.returncode

if __name__ == "__main__":
    raise SystemExit(main())
