#!/usr/bin/env python3
"""Build the Starting Line iOS app icon from the original logo artwork.

Only the original STARTING and LINE letters are used. The track sits at source
x=38..439, so every word crop starts at x=440 or later. The two words are
cropped independently, alpha-trimmed, scaled without stretching, and stacked
on the Fresh palette mint background.

Source (2172x724):
  STARTING crop: (440, 240, 1580, 510)
  LINE crop:     (1580, 240, 2168, 510)

Layout (1024x1024):
  STARTING: 800 px wide
  LINE:     520 px wide
  Gap:       44 px
  Both words and the complete stack are centered.

Run from the repository root:
  python3 app/scripts/make_starting_line_icon.py
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Iterable

from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parents[2]
SOURCE_PATH = ROOT / ".agents" / "mockups" / "Recolored Starting Line track logo.png"
APP_ICON_SET = ROOT / "app" / "ios" / "App" / "App" / "Assets.xcassets" / "AppIcon.appiconset"
CONTENTS_PATH = APP_ICON_SET / "Contents.json"
PREVIEW_DIR = Path("/tmp/starting-line-icon-previews")

SOURCE_SIZE = (2172, 724)
# The Track_Mark's rightmost source column is 439. Word artwork must come from
# source x >= 440 so no navy track, mint lane, or coral start-line pixels enter.
TRACK_SOURCE_X_MAX = 439
STARTING_SOURCE_BOX = (440, 240, 1580, 510)
LINE_SOURCE_BOX = (1580, 240, 2168, 510)

ICON_SIZE = 1024
MINT_RGB = (0xE7, 0xF7, 0xF5)
STARTING_WIDTH = 800
LINE_WIDTH = 520
WORD_GAP = 44
SAFE_MARGIN = 96
ALPHA_TRIM_THRESHOLD = 8
PREVIEW_SIZES = (180, 120, 60, 40)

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


def resize_to_width(image: Image.Image, width: int) -> Image.Image:
    """Resize to an exact width while preserving the source aspect ratio."""

    height = round(image.height * width / image.width)
    return image.resize((width, height), LANCZOS)


def compose_icon(source: Image.Image) -> tuple[Image.Image, dict[str, tuple[int, int, int, int]]]:
    """Compose and return the opaque RGB icon plus rendered word bounds."""

    starting_source, line_source = source_word_crops(source)
    starting = resize_to_width(starting_source, STARTING_WIDTH)
    line = resize_to_width(line_source, LINE_WIDTH)

    stack_height = starting.height + WORD_GAP + line.height
    starting_left = (ICON_SIZE - starting.width) // 2
    starting_top = (ICON_SIZE - stack_height) // 2
    line_left = (ICON_SIZE - line.width) // 2
    line_top = starting_top + starting.height + WORD_GAP

    canvas = Image.new("RGBA", (ICON_SIZE, ICON_SIZE), (*MINT_RGB, 255))
    canvas.alpha_composite(starting, (starting_left, starting_top))
    canvas.alpha_composite(line, (line_left, line_top))

    bounds = {
        "STARTING": (
            starting_left,
            starting_top,
            starting_left + starting.width,
            starting_top + starting.height,
        ),
        "LINE": (line_left, line_top, line_left + line.width, line_top + line.height),
    }
    return canvas.convert("RGB"), bounds


def non_background_bbox(image: Image.Image) -> tuple[int, int, int, int] | None:
    background = Image.new("RGB", image.size, MINT_RGB)
    return ImageChops.difference(image.convert("RGB"), background).getbbox()


def _corner_blocks(image: Image.Image, size: int = 32) -> Iterable[Image.Image]:
    width, height = image.size
    yield image.crop((0, 0, size, size))
    yield image.crop((width - size, 0, width, size))
    yield image.crop((0, height - size, size, height))
    yield image.crop((width - size, height - size, width, height))


def validate_icon(image: Image.Image) -> tuple[int, int, int, int]:
    """Validate App Store format, mint corners, safe bounds, and no coral."""

    if image.size != (ICON_SIZE, ICON_SIZE):
        raise ValueError(f"Icon must be {ICON_SIZE}x{ICON_SIZE}, got {image.size}")
    if image.mode != "RGB" or "A" in image.getbands():
        raise ValueError(f"Icon must be opaque RGB with no alpha, got {image.mode}")
    if any(any(pixel != MINT_RGB for pixel in pixel_data(block)) for block in _corner_blocks(image)):
        raise ValueError("All four icon corners must be mint #E7F7F5")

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
    coral_count = coral_pixel_count(image)
    if coral_count:
        raise ValueError(f"Icon contains {coral_count} coral-dominant pixels")
    return artwork_bounds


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
        icon, word_bounds = compose_icon(source_file.convert("RGBA"))
    artwork_bounds = validate_icon(icon)

    destination = icon_path or app_icon_path()
    destination.parent.mkdir(parents=True, exist_ok=True)
    icon.save(destination, format="PNG", optimize=True)

    preview_dir.mkdir(parents=True, exist_ok=True)
    for size in PREVIEW_SIZES:
        preview = icon.resize((size, size), LANCZOS)
        preview.save(preview_dir / f"icon-{size}.png", format="PNG", optimize=True)

    return destination, artwork_bounds, word_bounds


def main() -> None:
    destination, artwork_bounds, word_bounds = write_outputs()
    print(f"AppIcon: {destination}")
    print(f"Format: {ICON_SIZE}x{ICON_SIZE} RGB, background #E7F7F5")
    print(f"Source crops: STARTING={STARTING_SOURCE_BOX}, LINE={LINE_SOURCE_BOX}")
    print(f"Track exclusion: source x <= {TRACK_SOURCE_X_MAX}")
    print(f"Layout bounds: {word_bounds}")
    print(f"Non-background bounds: {artwork_bounds}")
    print("Checks: square, RGB/no alpha, mint corners, safe bounds, no coral, no track crop")
    print(f"Previews: {', '.join(str(PREVIEW_DIR / f'icon-{size}.png') for size in PREVIEW_SIZES)}")


if __name__ == "__main__":
    main()
