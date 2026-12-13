#!/usr/bin/env bash
# Compress a downloaded hero clip into web-ready desktop (1080p) and mobile (720p) MP4 files.
# Usage: bash scripts/prepare-hero-video.sh path/to/downloaded-video.mp4
set -euo pipefail
IN="${1:?Give the path to the downloaded video}"
OUT="public/assets/video"; mkdir -p "$OUT"
# 12-second loop, no audio, H.264, fast-start for streaming
ffmpeg -y -i "$IN" -t 12 -an -vf "scale=1920:-2,fps=25" -c:v libx264 -preset slow -crf 26 -pix_fmt yuv420p -movflags +faststart "$OUT/hero-1080.mp4"
ffmpeg -y -i "$IN" -t 12 -an -vf "scale=1280:-2,fps=25" -c:v libx264 -preset slow -crf 28 -pix_fmt yuv420p -movflags +faststart "$OUT/hero-720.mp4"
ls -lh "$OUT"
echo "Done. Aim for under ~4 MB (desktop) and ~2 MB (mobile)."
