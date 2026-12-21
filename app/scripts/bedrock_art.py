"""Turn pose sketches into finished exercise art with Amazon Bedrock (Stability AI Control Sketch).

Steps (run from the repo root):
  python3 app/scripts/exercise_art.py --sketch [keys]      # line-drawing sketches -> .agents/art/sketch/*.svg
  bash app/scripts/rasterize_sketches.sh                   # -> .agents/art/sketch/*.png (headless Chrome)
  python3 app/scripts/bedrock_art.py [keys]                # -> .agents/art/out/<key>-<start|end>.png
Uses AWS profile DWilson19, us-east-1. Costs a few cents per image.
"""
import base64
import json
import sys
import time
from pathlib import Path

import boto3

ROOT = Path(__file__).resolve().parents[2]
SKETCH = ROOT / ".agents" / "art" / "sketch"
OUT = ROOT / ".agents" / "art" / "out"
MODEL = "us.stability.stable-image-control-sketch-v1:0"

STYLE = (
    "clean flat vector illustration of the same athletic man every time: short dark hair, visible face, purple t-shirt, black shorts, white sneakers, both arms and both legs visible, hands gripping the equipment, "
    "side view, full body, smooth simple shading, gym equipment in purple (#7d27bd) with metal accents, "
    "plain solid dark navy background (#0f172a), soft rim light, modern fitness app icon style, centered, no text"
)
NEGATIVE = "faceless, mannequin, stick figure, ball head, missing arms, text, letters, watermark, logo, extra limbs, extra fingers, missing limbs, distorted hands, blurry, photo, realistic skin pores, busy background, crowd, mirror"

DESCRIBE = {
    "bench-press": {"start": "lying on a flat bench, barbell lowered to the chest", "end": "lying on a flat bench, barbell pressed straight up over the chest, arms extended"},
    "back-squat": {"start": "standing tall with a barbell across the upper back", "end": "deep squat with a barbell across the upper back, thighs parallel to the floor"},
    "leap-ups": {"start": "quarter squat with arms swung back, ready to jump", "end": "jumping straight up in the air, arms reaching overhead"},
    "db-curls": {"start": "standing, holding a dumbbell at the side, arm straight", "end": "standing, dumbbell curled up to the shoulder, elbow at the side"},
    "lat-pulldown": {"start": "seated at a lat pulldown machine, arms reaching up to the bar", "end": "seated at a lat pulldown machine, bar pulled down to the upper chest"},
    "push-ups": {"start": "high plank push up position, arms straight, body in a straight line", "end": "push up with chest lowered close to the floor, elbows bent"},
    "calf-raises": {"start": "standing on one foot on the edge of a step, heel lowered below the step", "end": "standing on one foot on the edge of a step, rising high onto the toes"},
}


def generate(client, key, which, seed):
    sketch = SKETCH / f"{key}-{which}.png"
    body = {
        "prompt": f"{STYLE}. The athlete is {DESCRIBE[key][which]}.",
        "negative_prompt": NEGATIVE,
        "image": base64.b64encode(sketch.read_bytes()).decode(),
        "control_strength": float(__import__("os").environ.get("STRENGTH", "0.55")),
        "seed": seed,
        "output_format": "png",
    }
    for attempt in range(3):
        try:
            res = client.invoke_model(modelId=MODEL, body=json.dumps(body), contentType="application/json", accept="application/json")
            out = json.loads(res["body"].read())
            reasons = out.get("finish_reasons", [None])
            if reasons and reasons[0]:
                raise RuntimeError(f"finish reason: {reasons[0]}")
            OUT.mkdir(parents=True, exist_ok=True)
            path = OUT / f"{key}-{which}.png"
            path.write_bytes(base64.b64decode(out["images"][0]))
            return path
        except client.exceptions.ThrottlingException:
            time.sleep(5 * (attempt + 1))
    raise RuntimeError("throttled")


if __name__ == "__main__":
    client = boto3.Session(profile_name="DWilson19", region_name="us-east-1").client("bedrock-runtime")
    keys = sys.argv[1:] or list(DESCRIBE)
    seed = 4242  # same seed everywhere keeps the look consistent
    for k in keys:
        for w in ("start", "end"):
            try:
                print("ok", generate(client, k, w, seed), flush=True)
            except Exception as e:  # noqa: BLE001
                print("FAIL", k, w, type(e).__name__, str(e)[:300], flush=True)
