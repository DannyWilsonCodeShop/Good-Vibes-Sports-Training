"""Vintage varsity VYBE SPORTS logo -> app assets.

Removes only the OUTER cream background (flood fill from the edges), so the cream strokes inside
the orange outlines stay. The two dark-purple rule lines beside SPORTS are recolored to lavender
so they read on the dark navy app background.

Outputs (app/public/): logo-dark.png, apple-touch-icon.png, icon-192.png, icon-512.png, favicon.png,
and the iOS app icon + launch logo when app/ios exists.
Run: python3 app/scripts/make_logo_varsity.py
"""
import json
from collections import deque
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "videos" / "Docs" / "Vintage varsity VYBE SPORTS logo.png"
OUT = ROOT / "app" / "public"
NAVY = (15, 23, 42, 255)
LAVENDER = (210, 183, 230)

src = Image.open(SRC).convert("RGBA")
w, h = src.size
px = src.load()
bg = px[5, 5][:3]


def is_bg(c, tol=38):
    return sum(abs(c[i] - bg[i]) for i in range(3)) <= tol


# Flood fill the outer background from every edge pixel.
outer = bytearray(w * h)
q = deque()
for x in range(w):
    q.append((x, 0))
    q.append((x, h - 1))
for y in range(h):
    q.append((0, y))
    q.append((w - 1, y))
while q:
    x, y = q.popleft()
    i = y * w + x
    if outer[i] or not is_bg(px[x, y]):
        continue
    outer[i] = 1
    if x > 0:
        q.append((x - 1, y))
    if x < w - 1:
        q.append((x + 1, y))
    if y > 0:
        q.append((x, y - 1))
    if y < h - 1:
        q.append((x, y + 1))

out = Image.new("RGBA", (w, h))
op = out.load()
for y in range(h):
    for x in range(w):
        i = y * w + x
        r, g, b, a = px[x, y]
        # SPORTS has no cream stroke, so its letter holes (O, P, R) are background too.
        if outer[i] or (y > h * 0.74 and is_bg((r, g, b), 60)):
            op[x, y] = (0, 0, 0, 0)
            continue
        # Soften the edge: pixels touching the removed background fade by closeness to cream.
        edge = (x > 0 and outer[i - 1]) or (x < w - 1 and outer[i + 1]) or (y > 0 and outer[i - w]) or (y < h - 1 and outer[i + w])
        alpha = 255
        if edge:
            d = sum(abs((r, g, b)[k] - bg[k]) for k in range(3))
            alpha = max(60, min(255, int(d * 2.2)))
        op[x, y] = (r, g, b, alpha)

# Recolor the dark-purple rule lines (left and right of SPORTS) to lavender.
bbox = out.getbbox()
sports_top = int(h * 0.74)
for y in range(sports_top, h):
    for x in range(w):
        r, g, b, a = op[x, y]
        if a and r < 110 and g < 60 and b < 110 and (x < w * 0.25 or x > w * 0.75):
            op[x, y] = (*LAVENDER, a)

logo = out.crop(bbox)
small = logo.copy()
small.thumbnail((900, 900), Image.LANCZOS)
small.save(OUT / "logo-dark.png", optimize=True)

# Icon mark: the VYBE arc only, centered on navy.
vybe = out.crop((bbox[0], bbox[1], bbox[2], int(h * 0.73)))
vybe = vybe.crop(vybe.getbbox())


def icon(size, path, frac=0.86):
    canvas = Image.new("RGBA", (size, size), NAVY)
    tw = int(size * frac)
    mark = vybe.resize((tw, int(vybe.height * tw / vybe.width)), Image.LANCZOS)
    canvas.alpha_composite(mark, ((size - mark.width) // 2, (size - mark.height) // 2))
    canvas.convert("RGB").save(path, optimize=True)


icon(180, OUT / "apple-touch-icon.png")
icon(512, OUT / "icon-512.png")
icon(192, OUT / "icon-192.png")
icon(64, OUT / "favicon.png", 0.94)

IOS = ROOT / "app" / "ios" / "App" / "App" / "Assets.xcassets"
if IOS.exists():
    icon(1024, IOS / "AppIcon.appiconset" / "AppIcon-512@2x.png", 0.82)
    sd = IOS / "Splash.imageset"
    for old in sd.glob("*.png"):
        old.unlink()
    images = []
    for scale in (1, 2, 3):
        tw = 240 * scale
        img = logo.resize((tw, round(logo.height * tw / logo.width)), Image.LANCZOS)
        name = f"splash-logo@{scale}x.png"
        img.save(sd / name, optimize=True)
        images.append({"idiom": "universal", "filename": name, "scale": f"{scale}x"})
    (sd / "Contents.json").write_text(json.dumps({"images": images, "info": {"version": 1, "author": "xcode"}}, indent=2))
    print("launch logo height (pt):", round(logo.height * 240 / logo.width))
print("logo", small.size)
