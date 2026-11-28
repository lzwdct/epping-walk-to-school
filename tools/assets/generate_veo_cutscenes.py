#!/usr/bin/env python3
"""Generate 720p Veo 3.1 cutscenes for Epping Safe Walk.

Supports both:
  1. Gemini API (set GEMINI_API_KEY; uses google-genai SDK if installed, else REST)
  2. Vertex AI  (set GCP_PROJECT_ID and authenticate via gcloud CLI)

Examples:
  python3 tools/assets/generate_veo_cutscenes.py --dry-run
  GEMINI_API_KEY=... python3 tools/assets/generate_veo_cutscenes.py --only 00-dad-checklist
  GCP_PROJECT_ID=my-proj python3 tools/assets/generate_veo_cutscenes.py --backend vertex --model veo-3.1-fast-generate-001
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
DEFAULT_PROMPTS_FILE = SCRIPT_DIR / "veo_prompts.json"
DEFAULT_OUT_DIR = SCRIPT_DIR.parent.parent / "client" / "public" / "assets" / "cutscenes"

# Approximate indicative USD per second for dry-run cost estimation
INDICATIVE_COST_PER_SEC_USD: dict[str, float] = {
    "veo-3.1-lite-generate-001": 0.15,
    "veo-3.1-fast-generate-001": 0.25,
    "veo-3.1-generate-001": 0.40,
}


def load_prompts(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def resolve_backend(requested: str) -> str:
    if requested in ("gemini", "vertex"):
        return requested
    if os.environ.get("GEMINI_API_KEY"):
        return "gemini"
    if os.environ.get("GCP_PROJECT_ID"):
        return "vertex"
    return "gemini"


def compress_mp4(raw_path: Path, out_path: Path, max_mb: float = 3.0) -> None:
    """Compress raw Veo output to web-friendly 720p H.264 MP4 (<= 3MB target)."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        print("  [warn] ffmpeg not found; copying raw MP4 without compression.")
        shutil.copy2(raw_path, out_path)
        return

    with tempfile.NamedTemporaryFile(suffix=".mp4", delete=False) as tmp:
        tmp_path = Path(tmp.name)

    try:
        # Target ~3.2 Mbps max video bitrate for 6s clip => comfortably <= 2.5MB
        cmd = [
            ffmpeg,
            "-y",
            "-i",
            str(raw_path),
            "-vf",
            "scale=-2:720:force_original_aspect_ratio=decrease",
            "-c:v",
            "libx264",
            "-preset",
            "slow",
            "-crf",
            "24",
            "-maxrate",
            "3200k",
            "-bufsize",
            "6400k",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            "-c:a",
            "aac",
            "-b:a",
            "96k",
            str(tmp_path),
        ]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        size_mb = tmp_path.stat().st_size / (1024 * 1024)
        if size_mb > max_mb:
            # Second pass slightly tighter CRF to guarantee <= max_mb
            cmd[cmd.index("24")] = "28"
            cmd[cmd.index("3200k")] = "2200k"
            subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
            size_mb = tmp_path.stat().st_size / (1024 * 1024)

        shutil.move(str(tmp_path), str(out_path))
        print(f"  [ok] Saved {out_path} ({size_mb:.2f} MB)")
    finally:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)


def generate_via_gemini(
    scene: dict[str, Any],
    model: str,
    duration_sec: int,
    aspect_ratio: str,
    raw_out: Path,
) -> None:
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not set.")

    # Prefer official google-genai SDK when installed
    try:
        from google import genai  # type: ignore
        from google.genai import types  # type: ignore

        client = genai.Client(api_key=api_key)
        operation = client.models.generate_videos(
            model=model,
            prompt=scene["prompt"],
            config=types.GenerateVideosConfig(
                aspect_ratio=aspect_ratio,
                duration_seconds=duration_sec,
                negative_prompt=scene.get("negative_prompt", ""),
            ),
        )
        print("  [gemini-sdk] Waiting for Veo operation to finish...")
        while not operation.done:
            time.sleep(8)
            operation = client.operations.get(operation)

        generated = operation.response.generated_videos[0]
        client.files.download(file=generated.video)
        generated.video.save(str(raw_out))
        return
    except ImportError:
        pass

    # Fallback: Gemini REST API long-running predictLongRunning endpoint
    base_url = "https://generativelanguage.googleapis.com/v1beta"
    start_url = f"{base_url}/models/{model}:predictLongRunning?key={api_key}"
    payload = {
        "instances": [{"prompt": scene["prompt"]}],
        "parameters": {
            "aspectRatio": aspect_ratio,
            "durationSeconds": duration_sec,
            "negativePrompt": scene.get("negative_prompt", ""),
        },
    }
    req = urllib.request.Request(
        start_url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        op = json.loads(resp.read().decode("utf-8"))

    op_name = op["name"]
    print(f"  [gemini-rest] Polling operation {op_name}...")
    while not op.get("done"):
        time.sleep(8)
        poll_url = f"{base_url}/{op_name}?key={api_key}"
        with urllib.request.urlopen(poll_url, timeout=60) as resp:
            op = json.loads(resp.read().decode("utf-8"))

    if "error" in op:
        raise RuntimeError(f"Veo generation failed: {op['error']}")

    samples = (
        op.get("response", {})
        .get("generateVideoResponse", {})
        .get("generatedSamples", [])
    )
    if not samples:
        raise RuntimeError(f"Unexpected Veo response structure: {op}")

    video_uri = samples[0]["video"]["uri"]
    sep = "&" if "?" in video_uri else "?"
    dl_url = f"{video_uri}{sep}key={api_key}"
    with urllib.request.urlopen(dl_url, timeout=180) as resp:
        raw_out.write_bytes(resp.read())


def get_gcloud_access_token() -> str:
    gcloud = shutil.which("gcloud")
    if not gcloud:
        raise RuntimeError("gcloud CLI not found. Install Google Cloud SDK for Vertex AI backend.")
    res = subprocess.run(
        [gcloud, "auth", "print-access-token"],
        check=True,
        capture_output=True,
        text=True,
    )
    return res.stdout.strip()


def generate_via_vertex(
    scene: dict[str, Any],
    model: str,
    duration_sec: int,
    aspect_ratio: str,
    raw_out: Path,
) -> None:
    project_id = os.environ.get("GCP_PROJECT_ID")
    location = os.environ.get("GCP_LOCATION", "us-central1")
    if not project_id:
        raise RuntimeError("GCP_PROJECT_ID is not set.")

    token = get_gcloud_access_token()
    endpoint = (
        f"https://{location}-aiplatform.googleapis.com/v1/"
        f"projects/{project_id}/locations/{location}/publishers/google/models/{model}"
    )

    payload = {
        "instances": [{"prompt": scene["prompt"]}],
        "parameters": {
            "aspectRatio": aspect_ratio,
            "durationSeconds": duration_sec,
            "negativePrompt": scene.get("negative_prompt", ""),
            "sampleCount": 1,
        },
    }
    req = urllib.request.Request(
        f"{endpoint}:predictLongRunning",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        op = json.loads(resp.read().decode("utf-8"))

    op_name = op["name"]
    print(f"  [vertex-ai] Polling operation {op_name}...")
    while not op.get("done"):
        time.sleep(8)
        poll_req = urllib.request.Request(
            f"{endpoint}:fetchPredictOperation",
            data=json.dumps({"operationName": op_name}).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        with urllib.request.urlopen(poll_req, timeout=60) as resp:
            op = json.loads(resp.read().decode("utf-8"))

    if "error" in op:
        raise RuntimeError(f"Vertex AI Veo failed: {op['error']}")

    videos = op.get("response", {}).get("videos", [])
    if not videos:
        raise RuntimeError(f"Unexpected Vertex AI response structure: {op}")

    first = videos[0]
    if "bytesBase64Encoded" in first:
        raw_out.write_bytes(base64.b64decode(first["bytesBase64Encoded"]))
    elif "gcsUri" in first:
        subprocess.run(["gsutil", "cp", first["gcsUri"], str(raw_out)], check=True)
    else:
        raise RuntimeError(f"Unsupported Vertex video payload keys: {list(first.keys())}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate Veo 3.1 cutscenes for Epping Safe Walk.")
    parser.add_argument(
        "--prompts",
        type=Path,
        default=DEFAULT_PROMPTS_FILE,
        help="Path to veo_prompts.json",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=DEFAULT_OUT_DIR,
        help="Output directory for compressed MP4 files",
    )
    parser.add_argument(
        "--backend",
        choices=["auto", "gemini", "vertex"],
        default="auto",
        help="Generation backend (auto detects GEMINI_API_KEY or GCP_PROJECT_ID)",
    )
    parser.add_argument(
        "--model",
        default="veo-3.1-lite-generate-001",
        help="Veo model name (e.g. veo-3.1-lite-generate-001 or veo-3.1-fast-generate-001)",
    )
    parser.add_argument(
        "--only",
        action="append",
        help="Generate only specific scene ID(s), e.g. --only 00-dad-checklist",
    )
    parser.add_argument(
        "--skip-existing",
        action="store_true",
        help="Skip scenes whose MP4 already exists in --out-dir",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Print prompts and indicative cost estimate without calling any API",
    )
    args = parser.parse_args()

    spec = load_prompts(args.prompts)
    defaults = spec.get("defaults", {})
    duration_sec = int(defaults.get("duration_seconds", 6))
    aspect_ratio = str(defaults.get("aspect_ratio", "16:9"))
    max_mb = float(defaults.get("target_max_mb", 3.0))

    scenes: list[dict[str, Any]] = spec["scenes"]
    if args.only:
        wanted = set(args.only)
        scenes = [s for s in scenes if s["id"] in wanted]
        if not scenes:
            print(f"No matching scene IDs for --only {args.only}", file=sys.stderr)
            return 1

    backend = resolve_backend(args.backend)
    rate = INDICATIVE_COST_PER_SEC_USD.get(args.model, 0.25)
    total_sec = len(scenes) * duration_sec
    est_cost = total_sec * rate

    print(f"Epping Safe Walk — Veo Cutscene Pipeline")
    print(f"  Backend   : {backend}")
    print(f"  Model     : {args.model}")
    print(f"  Scenes    : {len(scenes)} ({total_sec}s total @ {aspect_ratio}, 720p)")
    print(f"  Output Dir: {args.out_dir}")
    print(f"  Est. Cost : ~US${est_cost:.2f} (indicative ~US${rate:.2f}/sec)\n")

    if args.dry_run:
        for s in scenes:
            out_file = args.out_dir / f"{s['id']}.mp4"
            status = "EXISTS" if out_file.exists() else "PENDING"
            print(f"[{status}] {s['id']} — {s['title']} ({duration_sec}s, ~US${duration_sec * rate:.2f})")
            print(f"         Prompt: {s['prompt'][:120]}...")
        print("\nDry run complete. No API calls were made.")
        return 0

    args.out_dir.mkdir(parents=True, exist_ok=True)
    for idx, scene in enumerate(scenes, start=1):
        out_path = args.out_dir / f"{scene['id']}.mp4"
        if args.skip_existing and out_path.exists():
            print(f"[{idx}/{len(scenes)}] Skipping {scene['id']} (already exists)")
            continue

        print(f"[{idx}/{len(scenes)}] Generating {scene['id']} — {scene['title']}...")
        with tempfile.NamedTemporaryFile(suffix=".mp4", delete=False) as tmp_raw:
            raw_path = Path(tmp_raw.name)

        try:
            if backend == "vertex":
                generate_via_vertex(scene, args.model, duration_sec, aspect_ratio, raw_path)
            else:
                generate_via_gemini(scene, args.model, duration_sec, aspect_ratio, raw_path)
            compress_mp4(raw_path, out_path, max_mb=max_mb)
        except urllib.error.HTTPError as err:
            body = err.read().decode("utf-8", errors="replace")
            print(f"  [error] HTTP {err.code}: {body}", file=sys.stderr)
            return 1
        finally:
            if raw_path.exists():
                raw_path.unlink(missing_ok=True)

    print("\nAll requested cutscenes generated successfully!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
