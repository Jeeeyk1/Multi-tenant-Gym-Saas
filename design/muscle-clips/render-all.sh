#!/usr/bin/env bash
# Render the muscle-highlight clips listed in muscles.json.
#
#   ./render-all.sh                    render every clip to clips/<key>.mp4
#   ./render-all.sh chest lats         render only these keys
#   PREVIEW=1 ./render-all.sh chest    render a still to previews/<key>.png instead
#
# Needs Blender on PATH (brew install --cask blender). Downloads the Z-Anatomy model on first run.
set -euo pipefail
cd "$(dirname "$0")"

MODEL_DIR=.cache/Z-Anatomy
MODEL="$MODEL_DIR/Startup.blend"
if [[ ! -f "$MODEL" ]]; then
  echo "Downloading Z-Anatomy model (about 85 MB)..."
  mkdir -p .cache
  curl -fsSL -o .cache/Z-Anatomy.zip https://github.com/Z-Anatomy/The-blend/raw/master/Z-Anatomy.zip
  unzip -q -o .cache/Z-Anatomy.zip -d .cache
fi

if [[ -n "${PREVIEW:-}" ]]; then out_dir=previews; ext=png; else out_dir=clips; ext=mp4; fi
mkdir -p "$out_dir"

keys=("$@")
if [[ ${#keys[@]} -eq 0 ]]; then
  keys=($(python3 -c 'import json; print(" ".join(k for k in json.load(open("muscles.json")) if not k.startswith("_")))'))
fi

for key in "${keys[@]}"; do
  muscles=$(python3 -c 'import json,sys; print("|".join(json.load(open("muscles.json"))[sys.argv[1]]["muscles"]))' "$key")
  view=$(python3 -c 'import json,sys; print(json.load(open("muscles.json"))[sys.argv[1]]["view"])' "$key")
  hide=$(python3 -c 'import json,sys; print("|".join(json.load(open("muscles.json"))[sys.argv[1]].get("hide", [])))' "$key")
  echo "Rendering $key..."
  blender -b "$MODEL" --python render_muscle.py -- \
    --muscles "$muscles" --view "$view" --hide "$hide" --out "$PWD/$out_dir/$key.$ext" 2>&1 | grep -E 'RENDERED|Error|Traceback' || true
done
