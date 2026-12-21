#!/bin/bash
# Sketch SVGs -> 1024x1024 PNGs for bedrock_art.py, using headless Chrome.
cd "$(dirname "$0")/../.."
C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
for f in .agents/art/sketch/*.svg; do
  "$C" --headless --disable-gpu --hide-scrollbars --window-size=1024,1024 --screenshot="${f%.svg}.png" "file://$PWD/$f" >/dev/null 2>&1
done
echo rasterized
