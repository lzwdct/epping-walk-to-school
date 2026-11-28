#!/usr/bin/env bash
# Optimize Veo / Google Flow video clips to web-ready 720p H.264 MP4 (<= 3MB target).
# Usage:
#   ./tools/assets/optimize_video.sh                          # Optimizes all videos in client/public/assets/cutscenes
#   ./tools/assets/optimize_video.sh path/to/clip.mp4         # Optimizes a single clip in place
#   ./tools/assets/optimize_video.sh path/to/in.mp4 out.mp4   # Optimizes to a specific output path

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEFAULT_DIR="${SCRIPT_DIR}/../../client/public/assets/cutscenes"

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "Error: ffmpeg is required. Install via 'brew install ffmpeg' (macOS) or 'sudo apt install ffmpeg'." >&2
  exit 1
fi

optimize_one() {
  local input="$1"
  local output="$2"
  local tmp_out
  tmp_out="$(mktemp "${TMPDIR:-/tmp}/epping_vid_XXXXXX.mp4")"

  echo "Optimizing: ${input} -> ${output}"
  ffmpeg -y -hide_banner -loglevel error \
    -i "${input}" \
    -vf "scale=-2:720:force_original_aspect_ratio=decrease" \
    -c:v libx264 -preset slow -crf 24 -maxrate 3200k -bufsize 6400k \
    -pix_fmt yuv420p -movflags +faststart \
    -c:a aac -b:a 96k \
    "${tmp_out}"

  # If still above 3 MB (3145728 bytes), re-encode slightly tighter
  local bytes
  bytes="$(wc -c < "${tmp_out}" | tr -d '[:space:]')"
  if [ "${bytes}" -gt 3145728 ]; then
    echo "  Size ${bytes} bytes > 3 MB; tightening bitrate..."
    ffmpeg -y -hide_banner -loglevel error \
      -i "${input}" \
      -vf "scale=-2:720:force_original_aspect_ratio=decrease" \
      -c:v libx264 -preset slow -crf 28 -maxrate 2100k -bufsize 4200k \
      -pix_fmt yuv420p -movflags +faststart \
      -c:a aac -b:a 96k \
      "${tmp_out}"
    bytes="$(wc -c < "${tmp_out}" | tr -d '[:space:]')"
  fi

  mkdir -p "$(dirname "${output}")"
  mv -f "${tmp_out}" "${output}"
  echo "  Done ($(awk "BEGIN { printf \"%.2f\", ${bytes}/1048576 }") MB)"
}

if [ "$#" -eq 0 ]; then
  if [ ! -d "${DEFAULT_DIR}" ]; then
    echo "Cutscenes directory not found: ${DEFAULT_DIR}" >&2
    exit 1
  fi
  shopt -s nullglob
  found=0
  for file in "${DEFAULT_DIR}"/*.mp4 "${DEFAULT_DIR}"/*.mov "${DEFAULT_DIR}"/*.webm; do
    found=1
    base="${file%.*}"
    optimize_one "${file}" "${base}.mp4"
    if [ "${file}" != "${base}.mp4" ]; then
      rm -f "${file}"
    fi
  done
  if [ "${found}" -eq 0 ]; then
    echo "No .mp4/.mov/.webm clips found in ${DEFAULT_DIR}"
  fi
elif [ "$#" -eq 1 ]; then
  if [ -d "$1" ]; then
    shopt -s nullglob
    for file in "$1"/*.mp4 "$1"/*.mov "$1"/*.webm; do
      base="${file%.*}"
      optimize_one "${file}" "${base}.mp4"
    done
  else
    base="${1%.*}"
    optimize_one "$1" "${base}.mp4"
  fi
elif [ "$#" -eq 2 ]; then
  optimize_one "$1" "$2"
else
  echo "Usage: $0 [input_file_or_dir] [output_file]" >&2
  exit 1
fi
