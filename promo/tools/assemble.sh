#!/usr/bin/env bash
# Colle le son sur l'image : une version avec musique, une sans.
set -euo pipefail
cd "$(dirname "$0")/../out"
for v in full no-music; do
  ffmpeg -v error -y -i video.mp4 -i "audio-$v.wav" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 320k -ar 48000 -shortest -movflags +faststart -map_metadata -1 "meridian-reel-$v.mp4"
done
