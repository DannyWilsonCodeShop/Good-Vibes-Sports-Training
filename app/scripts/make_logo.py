"""Builds app logo assets from the VYBE SPORTS source PNG.

Outputs (app/public/):
  logo-dark.png        transparent background, "SPORTS" recolored white (for the dark app UI)
  apple-touch-icon.png 180x180 home-screen icon (VYBE on dark navy)
  icon-512.png         512x512 PWA icon
  favicon.png          64x64
Run: python3 app/scripts/make_logo.py
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "videos" / "VYBE SPORTS purple athletic logo.png"
OUT = ROOT / "app" / "public"
OUT.mkdir(parents=True, exist_ok=True)
NAVY = (15, 23, 42, 255)

src = Image.open(SRC).convert("RGBA")
w, h = src.size
px = src.load()

# Where the "SPORTS" line starts: first mostly-blank row band below the big letters.
row_ink = [sum(1 for x in range(0, w, 4) if sum(px[x, y][:3]) < 600) for y in range(h)]
sports_top = next(y for y in range(int(h * 0.6), int(h * 0.85)) if row_ink[y] == 0)

out = Image.new("RGBA", (w, h))
op = out.load()
for y in range(h):
    for x in range(w):
        r, g, b, a = px[x, y]
        # White-ness -> transparency, with soft edges.
        whiteness = min(r, g, b)
        # >= 235 is background; 185-235 is the anti-aliased edge.
        alpha = 255 if whiteness <= 185 else max(0, int((235 - whiteness) * 255 / 50))
        if alpha == 0:
            op[x, y] = (0, 0, 0, 0)
            continue
        if y >= sports_top:
            op[x, y] = (255, 255, 255, alpha)  # SPORTS in white on dark backgrounds
        else:
            op[x, y] = (r, g, b, alpha)

bbox = out.getbbox()
logo = out.crop(bbox)
small = logo.copy()
small.thumbnail((720, 720), Image.LANCZOS)  # shown at ~240px wide; 3x for retina
small.save(OUT / "logo-dark.png", optimize=True)

# Icons: the VYBE letters only, centered on navy.
vybe = out.crop((bbox[0], bbox[1], bbox[2], sports_top)).crop(out.crop((bbox[0], bbox[1], bbox[2], sports_top)).getbbox())


def icon(size: int, name: str) -> None:
    canvas = Image.new("RGBA", (size, size), NAVY)
    target_w = int(size * 0.84)
    scale = target_w / vybe.width
    mark = vybe.resize((target_w, int(vybe.height * scale)), Image.LANCZOS)
    canvas.alpha_composite(mark, ((size - mark.width) // 2, (size - mark.height) // 2))
    canvas.convert("RGB").save(OUT / name, optimize=True)


icon(180, "apple-touch-icon.png")
icon(512, "icon-512.png")
icon(192, "icon-192.png")
icon(64, "favicon.png")
print("logo", logo.size, "sports_top", sports_top)
