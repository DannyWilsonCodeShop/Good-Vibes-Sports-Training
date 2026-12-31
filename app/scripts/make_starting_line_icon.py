#!/usr/bin/env python3
"""Build the Starting Line iOS app icon ("A - Teal glow") from the original logo.

Only the original STARTING and LINE letters are used. The track sits at source
x=38..439, so every word crop starts at x=440 or later. The two words are
cropped independently, alpha-trimmed, recolored, scaled without stretching, and
stacked on a teal gradient background.

Source (2172x724):
  STARTING crop: (440, 240, 1580, 510)
  LINE crop:     (1580, 240, 2168, 510)

Recolor (pixel mapping, no retyped text): the source letters are a teal fill
(about RGB 0,150,150) with a navy outline (about RGB 30,41,59). For each pixel
the "teal-ness" t = clamp((((G + B) / 2) - R - NAVY_SCORE) / (TEAL_SCORE - NAVY_SCORE))
is computed; the new color is the linear blend navy + t * (white - navy), so
teal becomes #FFFFFF, navy becomes #1E293B and anti-aliased edge pixels
interpolate smoothly. The source alpha is preserved.

Layout (1024x1024, opaque RGB, full square; iOS applies the rounded mask):
  Background: vertical gradient #14B8B3 (top) -> #0A7A7A (bottom), plus a white
              highlight at 22% opacity at the top fading linearly to 0 at y=512.
  STARTING: 800 px wide, LINE: 520 px wide, gap 44 px.
  Coral bar #FF7A59: 40% of LINE width (208 px), 20 px tall, fully rounded,
              centered under LINE with a 28 px gap.
  Shadow: navy #0B1E2D, 35% opacity, 12 px blur (Gaussian radius 6), 12 px down,
          under the letters only.
  The group (STARTING, LINE, bar) is centered vertically and horizontally.

Run from the repository root:
  python3 app/scripts/make_starting_line_icon.py
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Iterable

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SOURCE_PATH = ROOT / ".agents" / "mockups" / "Recolored Starting Line track logo.png"
APP_ICON_SET = ROOT / "app" / "ios" / "App" / "App" / "Assets.xcassets" / "AppIcon.appiconset"
CONTENTS_PATH = APP_ICON_SET / "Contents.json"
PREVIEW_DIR = Path("/tmp/starting-line-icon-previews")

SOURCE_SIZE = (2172, 724)
# The Track_Mark's rightmost source column is 439. Word artwork must come from
# source x >= 440 so no navy track, lane, or coral start-line pixels enter.
TRACK_SOURCE_X_MAX = 439
STARTING_SOURCE_BOX = (440, 240, 1580, 510)
LINE_SOURCE_BOX = (1580, 240, 2168, 510)

ICON_SIZE = 1024
GRADIENT_TOP_RGB = (0x14, 0xB8, 0xB3)
GRADIENT_BOTTOM_RGB = (0x0A, 0x7A, 0x7A)
HIGHLIGHT_OPACITY = 0.22
HIGHLIGHT_END_Y = ICON_SIZE // 2
WHITE_RGB = (0xFF, 0xFF, 0xFF)
NAVY_RGB = (0x1E, 0x29, 0x3B)
SHADOW_RGB = (0x0B, 0x1E, 0x2D)
SHADOW_OPACITY = 0.35
SHADOW_BLUR_RADIUS = 6  # Gaussian radius; about 12 px of visible blur
SHADOW_OFFSET_Y = 12
CORAL_RGB = (0xFF, 0x7A, 0x59)
BAR_WIDTH_RATIO = 0.40
BAR_HEIGHT = 20
BAR_GAP = 28
# Teal-ness score (((G + B) / 2) - R) measured on source pixels.
NAVY_SCORE = 35.0
TEAL_SCORE = 150.0

STARTING_WIDTH = 800
LINE_WIDTH = 520
WORD_GAP = 44
SAFE_MARGIN = 96
ALPHA_TRIM_THRESHOLD = 8
PREVIEW_SIZES = (180, 120, 60, 40)
ROUNDED_PREVIEW_SIZE = 180
ROUNDED_RADIUS_RATIO = 0.2237  # iOS continuous-corner approximation

LANCZOS = Image.Resampling.LANCZOS


def is_coral_dominant(pixel: tuple[int, ...]) -> bool:
    """Return whether a visible pixel is red/coral dominant."""

    red, green, blue = pixel[:3]
    alpha = pixel[3] if len(pixel) == 4 else 255
    return alpha > 0 and red >= 180 and red - green >= 35 and red - blue >= 35


def pixel_data(image: Image.Image) -> Iterable[tuple[int, ...]]:
    """Return flattened pixels without Pillow's deprecated getdata API."""

    return image.get_flattened_data()


def coral_pixel_count(image: Image.Image) -> int:
    return sum(1 for pixel in pixel_data(image) if is_coral_dominant(pixel))


def trim_alpha(image: Image.Image) -> Image.Image:
    """Trim transparent source padding while retaining antialiased artwork."""

    rgba = image.convert("RGBA")
    alpha_mask = rgba.getchannel("A").point(
        lambda alpha: 255 if alpha >= ALPHA_TRIM_THRESHOLD else 0
    )
    bounds = alpha_mask.getbbox()
    if bounds is None:
        raise ValueError("Source word crop contains no visible pixels")
    cropped = rgba.crop(bounds)
    cleaned_alpha = cropped.getchannel("A").point(
        lambda alpha: 0 if alpha < ALPHA_TRIM_THRESHOLD else alpha
    )
    cropped.putalpha(cleaned_alpha)
    return cropped


def source_word_crops(source: Image.Image) -> tuple[Image.Image, Image.Image]:
    """Extract independent, alpha-trimmed STARTING and LINE source artwork."""

    if source.size != SOURCE_SIZE:
        raise ValueError(f"Expected source size {SOURCE_SIZE}, got {source.size}")
    if STARTING_SOURCE_BOX[0] <= TRACK_SOURCE_X_MAX:
        raise ValueError("STARTING crop overlaps the Track_Mark source columns")
    if LINE_SOURCE_BOX[0] <= TRACK_SOURCE_X_MAX:
        raise ValueError("LINE crop overlaps the Track_Mark source columns")

    starting = trim_alpha(source.crop(STARTING_SOURCE_BOX))
    line = trim_alpha(source.crop(LINE_SOURCE_BOX))
    if coral_pixel_count(starting) or coral_pixel_count(line):
        raise ValueError("Word crops contain coral-dominant Track_Mark pixels")
    return starting, line


def recolor_letters(word: Image.Image) -> Image.Image:
    """Map teal fill to white and navy outline to navy, keeping source alpha."""

    rgba = word.convert("RGBA")
    red, green, blue, alpha = rgba.split()
    # score = (G + B) / 2 - R, scaled so NAVY_SCORE -> 0 and TEAL_SCORE -> 255.
    gain = 255.0 / (TEAL_SCORE - NAVY_SCORE)
    half_gb = ImageChops.add(green, blue, scale=2.0)
    score = ImageChops.subtract(half_gb, red)
    t_mask = score.point(lambda s: max(0, min(255, round((s - NAVY_SCORE) * gain))))
    navy = Image.new("RGB", rgba.size, NAVY_RGB)
    white = Image.new("RGB", rgba.size, WHITE_RGB)
    recolored = Image.composite(white, navy, t_mask)
    recolored.putalpha(alpha)
    return recolored


def resize_to_width(image: Image.Image, width: int) -> Image.Image:
    """Resize to an exact width while preserving the source aspect ratio."""

    height = round(image.height * width / image.width)
    return image.resize((width, height), LANCZOS)


def background_image() -> Image.Image:
    """Teal vertical gradient with a soft white highlight over the top half."""

    column = Image.new("RGB", (1, ICON_SIZE))
    for y in range(ICON_SIZE):
        f = y / (ICON_SIZE - 1)
        base = [
            top + (bottom - top) * f
            for top, bottom in zip(GRADIENT_TOP_RGB, GRADIENT_BOTTOM_RGB)
        ]
        glow = HIGHLIGHT_OPACITY * max(0.0, 1.0 - y / HIGHLIGHT_END_Y)
        column.putpixel(
            (0, y), tuple(round(c + (255 - c) * glow) for c in base)
        )
    return column.resize((ICON_SIZE, ICON_SIZE), Image.Resampling.NEAREST)


def compose_icon(source: Image.Image) -> tuple[Image.Image, dict[str, tuple[int, int, int, int]]]:
    """Compose and return the opaque RGB icon plus rendered element bounds."""

    starting_source, line_source = source_word_crops(source)
    starting = resize_to_width(recolor_letters(starting_source), STARTING_WIDTH)
    line = resize_to_width(recolor_letters(line_source), LINE_WIDTH)
    bar_width = round(line.width * BAR_WIDTH_RATIO)

    stack_height = starting.height + WORD_GAP + line.height + BAR_GAP + BAR_HEIGHT
    starting_left = (ICON_SIZE - starting.width) // 2
    starting_top = (ICON_SIZE - stack_height) // 2
    line_left = (ICON_SIZE - line.width) // 2
    line_top = starting_top + starting.height + WORD_GAP
    bar_left = (ICON_SIZE - bar_width) // 2
    bar_top = line_top + line.height + BAR_GAP

    # Letter layer (RGBA) for shadow and compositing.
    letters = Image.new("RGBA", (ICON_SIZE, ICON_SIZE), (0, 0, 0, 0))
    letters.alpha_composite(starting, (starting_left, starting_top))
    letters.alpha_composite(line, (line_left, line_top))

    shadow_alpha = letters.getchannel("A").point(lambda a: round(a * SHADOW_OPACITY))
    shadow_alpha = ImageChops.offset(shadow_alpha, 0, SHADOW_OFFSET_Y)
    shadow_alpha = shadow_alpha.filter(ImageFilter.GaussianBlur(SHADOW_BLUR_RADIUS))
    shadow = Image.new("RGBA", (ICON_SIZE, ICON_SIZE), (*SHADOW_RGB, 0))
    shadow.putalpha(shadow_alpha)

    canvas = background_image().convert("RGBA")
    canvas.alpha_composite(shadow)
    canvas.alpha_composite(letters)

    # Rounded coral bar, supersampled 4x for smooth ends.
    scale = 4
    bar = Image.new("L", (bar_width * scale, BAR_HEIGHT * scale), 0)
    ImageDraw.Draw(bar).rounded_rectangle(
        (0, 0, bar_width * scale - 1, BAR_HEIGHT * scale - 1),
        radius=BAR_HEIGHT * scale // 2,
        fill=255,
    )
    bar = bar.resize((bar_width, BAR_HEIGHT), LANCZOS)
    canvas.paste(Image.new("RGB", bar.size, CORAL_RGB), (bar_left, bar_top), bar)

    bounds = {
        "STARTING": (
            starting_left,
            starting_top,
            starting_left + starting.width,
            starting_top + starting.height,
        ),
        "LINE": (line_left, line_top, line_left + line.width, line_top + line.height),
        "BAR": (bar_left, bar_top, bar_left + bar_width, bar_top + BAR_HEIGHT),
    }
    return canvas.convert("RGB"), bounds


def non_background_bbox(image: Image.Image) -> tuple[int, int, int, int] | None:
    return ImageChops.difference(image.convert("RGB"), background_image()).getbbox()


def _corner_blocks(image: Image.Image, size: int = 32) -> Iterable[Image.Image]:
    width, height = image.size
    yield image.crop((0, 0, size, size))
    yield image.crop((width - size, 0, width, size))
    yield image.crop((0, height - size, size, height))
    yield image.crop((width - size, height - size, width, height))


def white_letter_pixel_count(image: Image.Image) -> int:
    return sum(1 for p in pixel_data(image.convert("RGB")) if min(p) >= 250)


def coral_bar_pixel_count(image: Image.Image) -> int:
    return sum(
        1
        for p in pixel_data(image.convert("RGB"))
        if all(abs(a - b) <= 6 for a, b in zip(p, CORAL_RGB))
    )


def validate_icon(image: Image.Image) -> tuple[int, int, int, int]:
    """Validate format, gradient corners, safe bounds, white letters, coral bar."""

    if image.size != (ICON_SIZE, ICON_SIZE):
        raise ValueError(f"Icon must be {ICON_SIZE}x{ICON_SIZE}, got {image.size}")
    if image.mode != "RGB" or "A" in image.getbands():
        raise ValueError(f"Icon must be opaque RGB with no alpha, got {image.mode}")
    background = background_image()
    for block, expected in zip(
        _corner_blocks(image), _corner_blocks(background)
    ):
        if ImageChops.difference(block, expected).getbbox() is not None:
            raise ValueError("Icon corners must match the teal gradient background")

    artwork_bounds = non_background_bbox(image)
    if artwork_bounds is None:
        raise ValueError("Icon contains no non-background artwork")
    left, top, right, bottom = artwork_bounds
    if (
        left < SAFE_MARGIN
        or top < SAFE_MARGIN
        or right > ICON_SIZE - SAFE_MARGIN
        or bottom > ICON_SIZE - SAFE_MARGIN
    ):
        raise ValueError(
            f"Artwork bounds {artwork_bounds} violate the {SAFE_MARGIN}px safe margin"
        )
    if white_letter_pixel_count(image) == 0:
        raise ValueError("Icon contains no white letter pixels")
    if coral_bar_pixel_count(image) == 0:
        raise ValueError("Icon contains no coral bar pixels")
    return artwork_bounds


def rounded_preview(icon: Image.Image, size: int = ROUNDED_PREVIEW_SIZE) -> Image.Image:
    """Preview with an iOS-style rounded mask (transparent corners)."""

    scale = 4
    mask = Image.new("L", (size * scale, size * scale), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        (0, 0, size * scale - 1, size * scale - 1),
        radius=round(size * scale * ROUNDED_RADIUS_RATIO),
        fill=255,
    )
    mask = mask.resize((size, size), LANCZOS)
    out = icon.resize((size, size), LANCZOS).convert("RGBA")
    out.putalpha(mask)
    return out


def app_icon_path(contents_path: Path = CONTENTS_PATH) -> Path:
    """Resolve the output filename declared by AppIcon.appiconset/Contents.json."""

    catalog = json.loads(contents_path.read_text(encoding="utf-8"))
    filenames = {
        image["filename"]
        for image in catalog.get("images", [])
        if image.get("filename") and image.get("size") == "1024x1024"
    }
    if len(filenames) != 1:
        raise ValueError(
            f"Expected one 1024x1024 AppIcon filename in {contents_path}, got {sorted(filenames)}"
        )
    return contents_path.parent / filenames.pop()


def write_outputs(
    source_path: Path = SOURCE_PATH,
    icon_path: Path | None = None,
    preview_dir: Path = PREVIEW_DIR,
) -> tuple[Path, tuple[int, int, int, int], dict[str, tuple[int, int, int, int]]]:
    """Generate the catalog icon and requested thumbnail previews."""

    with Image.open(source_path) as source_file:
        icon, element_bounds = compose_icon(source_file.convert("RGBA"))
    artwork_bounds = validate_icon(icon)

    destination = icon_path or app_icon_path()
    destination.parent.mkdir(parents=True, exist_ok=True)
    icon.save(destination, format="PNG", optimize=True)

    preview_dir.mkdir(parents=True, exist_ok=True)
    for size in PREVIEW_SIZES:
        preview = icon.resize((size, size), LANCZOS)
        preview.save(preview_dir / f"icon-{size}.png", format="PNG", optimize=True)
    rounded_preview(icon).save(
        preview_dir / f"icon-rounded-{ROUNDED_PREVIEW_SIZE}.png", format="PNG", optimize=True
    )

    return destination, artwork_bounds, element_bounds


def main() -> None:
    destination, artwork_bounds, element_bounds = write_outputs()
    print(f"AppIcon: {destination}")
    print(f"Format: {ICON_SIZE}x{ICON_SIZE} RGB, gradient #14B8B3 -> #0A7A7A")
    print(f"Source crops: STARTING={STARTING_SOURCE_BOX}, LINE={LINE_SOURCE_BOX}")
    print(f"Track exclusion: source x <= {TRACK_SOURCE_X_MAX}")
    print(f"Layout bounds: {element_bounds}")
    print(f"Non-background bounds (incl. shadow): {artwork_bounds}")
    print("Checks: square, RGB/no alpha, gradient corners, safe bounds, white letters, coral bar")
    print(f"Previews: {PREVIEW_DIR}")


if __name__ == "__main__":
    main()
