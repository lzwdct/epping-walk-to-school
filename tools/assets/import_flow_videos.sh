#!/usr/bin/env bash
set -euo pipefail

# Import & transcode Google Flow (Veo 3) cutscene clips to web-ready 720p H.264 + AAC (<= 4MB).
# Usage:
#   ./tools/assets/import_flow_videos.sh [source_dir]
# Defaults to client/public/assets/cutscenes/raw/ (or ~/Downloads if raw/ is empty).

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
OUT_DIR="${REPO_ROOT}/client/public/assets/cutscenes"
DEFAULT_RAW_DIR="${OUT_DIR}/raw"

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "❌ Error: ffmpeg is not installed. Install with: brew install ffmpeg" >&2
  exit 1
fi

mkdir -p "${OUT_DIR}" "${DEFAULT_RAW_DIR}"

if [[ $# -ge 1 ]]; then
  SRC_DIR="$1"
else
  if find "${DEFAULT_RAW_DIR}" -maxdepth 1 -type f \( -iname "*.mp4" -o -iname "*.mov" -o -iname "*.webm" \) | grep -q .; then
    SRC_DIR="${DEFAULT_RAW_DIR}"
  else
    SRC_DIR="${HOME}/Downloads"
  fi
fi

if [[ ! -d "${SRC_DIR}" ]]; then
  echo "❌ Source directory does not exist: ${SRC_DIR}" >&2
  exit 1
fi

SCENES=(
  "00-dad-checklist"
  "01-reversing-driveway"
  "02-stranger-car"
  "03-unmarked-crossing"
  "04-pembroke-zebra"
  "05-e-scooter-footpath"
  "06-magpie-swoop"
  "07-devlins-creek-snake"
  "08-school-bus-blindspot"
)

MAX_BYTES=$((4 * 1024 * 1024))
IMPORTED=0
READY=0

echo "🎬 Scanning for Google Flow cutscene videos in: ${SRC_DIR}"
echo "📦 Output directory: ${OUT_DIR}"
echo "--------------------------------------------------------------------"

for ID in "${SCENES[@]}"; do
  MATCH=""
  for EXT in mp4 mov webm MP4 MOV WEBM; do
    CANDIDATE="${SRC_DIR}/${ID}.${EXT}"
    if [[ -f "${CANDIDATE}" ]]; then
      MATCH="${CANDIDATE}"
      break
    fi
  done

  OUT_FILE="${OUT_DIR}/${ID}.mp4"

  if [[ -n "${MATCH}" ]]; then
    echo "⚙️  Transcoding ${ID} from $(basename "${MATCH}") -> 720p H.264 + AAC..."
    ffmpeg -y -hide_banner -loglevel error \
      -i "${MATCH}" \
      -vf "scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,format=yuv420p" \
      -c:v libx264 -preset medium -crf 24 -maxrate 2800k -bufsize 5600k \
      -c:a aac -b:a 128k -ac 2 \
      -movflags +faststart \
      "${OUT_FILE}"

    SIZE_BYTES=$(wc -c < "${OUT_FILE}" | tr -d ' ')
    if (( SIZE_BYTES > MAX_BYTES )); then
      echo "   ↳ File exceeded 4MB ($((SIZE_BYTES / 1024)) KB); re-encoding tighter..."
      ffmpeg -y -hide_banner -loglevel error \
        -i "${MATCH}" \
        -vf "scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,format=yuv420p" \
        -c:v libx264 -preset slow -crf 28 -maxrate 1900k -bufsize 3800k \
        -c:a aac -b:a 96k -ac 2 \
        -movflags +faststart \
        "${OUT_FILE}"
    fi
    IMPORTED=$((IMPORTED + 1))
  fi
done

echo ""
echo "📊 Cutscene Readiness Report (${OUT_DIR}):"
printf "  %-28s %-10s %s\n" "SCENE ID" "SIZE" "STATUS"
printf "  %-28s %-10s %s\n" "----------------------------" "----------" "----------------"

for ID in "${SCENES[@]}"; do
  OUT_FILE="${OUT_DIR}/${ID}.mp4"
  if [[ -f "${OUT_FILE}" ]]; then
    BYTES=$(wc -c < "${OUT_FILE}" | tr -d ' ')
    MB=$(awk "BEGIN { printf \"%.2f MB\", ${BYTES}/1048576 }")
    if (( BYTES <= MAX_BYTES )); then
      STATUS="✅ READY (<= 4MB)"
    else
      STATUS="⚠️ READY (> 4MB)"
    fi
    READY=$((READY + 1))
    printf "  %-28s %-10s %s\n" "${ID}.mp4" "${MB}" "${STATUS}"
  else
    printf "  %-28s %-10s %s\n" "${ID}.mp4" "-" "⏳ MISSING (fallback active)"
  fi
done

echo "--------------------------------------------------------------------"
echo "✨ Imported this run: ${IMPORTED} | Total MP4 cutscenes ready: ${READY} / ${#SCENES[@]}"
