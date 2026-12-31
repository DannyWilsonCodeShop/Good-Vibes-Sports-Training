#!/usr/bin/env python3
"""Unit tests for the reproducible Starting Line iOS icon build."""

from __future__ import annotations

from pathlib import Path
import tempfile
import unittest

from PIL import Image

from make_starting_line_icon import (
    LINE_SOURCE_BOX,
    LINE_WIDTH,
    CORAL_RGB,
    GRADIENT_BOTTOM_RGB,
    GRADIENT_TOP_RGB,
    PREVIEW_SIZES,
    coral_bar_pixel_count,
    white_letter_pixel_count,
    SAFE_MARGIN,
    SOURCE_PATH,
    STARTING_SOURCE_BOX,
    STARTING_WIDTH,
    TRACK_SOURCE_X_MAX,
    app_icon_path,
    coral_pixel_count,
    resize_to_width,
    source_word_crops,
    validate_icon,
    write_outputs,
)


class StartingLineIconTests(unittest.TestCase):
    def test_source_word_crops_exclude_track_and_coral(self) -> None:
        self.assertGreater(STARTING_SOURCE_BOX[0], TRACK_SOURCE_X_MAX)
        self.assertGreater(LINE_SOURCE_BOX[0], TRACK_SOURCE_X_MAX)
        with Image.open(SOURCE_PATH) as source:
            starting, line = source_word_crops(source.convert("RGBA"))
        self.assertGreater(starting.width, 0)
        self.assertGreater(line.width, 0)
        self.assertEqual(coral_pixel_count(starting), 0)
        self.assertEqual(coral_pixel_count(line), 0)

    def test_word_resizing_preserves_each_source_aspect_ratio(self) -> None:
        with Image.open(SOURCE_PATH) as source:
            starting, line = source_word_crops(source.convert("RGBA"))
        rendered_starting = resize_to_width(starting, STARTING_WIDTH)
        rendered_line = resize_to_width(line, LINE_WIDTH)
        self.assertAlmostEqual(
            starting.width / starting.height,
            rendered_starting.width / rendered_starting.height,
            delta=0.02,
        )
        self.assertAlmostEqual(
            line.width / line.height,
            rendered_line.width / rendered_line.height,
            delta=0.02,
        )

    def test_generated_icon_and_all_thumbnail_previews_pass_checks(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            output = root / "CatalogIcon.png"
            previews = root / "previews"
            written, artwork_bounds, element_bounds = write_outputs(
                icon_path=output,
                preview_dir=previews,
            )
            self.assertEqual(written, output)
            with Image.open(output) as icon:
                self.assertEqual(icon.size, (1024, 1024))
                self.assertEqual(icon.mode, "RGB")
                self.assertEqual(validate_icon(icon), artwork_bounds)
                top, bottom = icon.getpixel((0, 0)), icon.getpixel((0, 1023))
                # Top is light teal plus the 22% white highlight; bottom is deep teal.
                self.assertTrue(all(abs(a - b) <= 2 for a, b in zip(bottom, GRADIENT_BOTTOM_RGB)))
                self.assertGreater(top[1], GRADIENT_TOP_RGB[1])
                self.assertGreater(top[0], bottom[0])
                self.assertGreater(white_letter_pixel_count(icon), 20000)
                self.assertGreater(coral_bar_pixel_count(icon), 3000)
                bar = element_bounds["BAR"]
                line = element_bounds["LINE"]
                self.assertAlmostEqual((bar[2] - bar[0]) / (line[2] - line[0]), 0.40, delta=0.01)
                self.assertEqual(bar[3] - bar[1], 20)
                self.assertEqual(icon.getpixel(((bar[0] + bar[2]) // 2, (bar[1] + bar[3]) // 2)), CORAL_RGB)
                self.assertEqual(element_bounds["STARTING"][2] - element_bounds["STARTING"][0], 800)
                self.assertEqual(line[2] - line[0], 520)
                group_top, group_bottom = element_bounds["STARTING"][1], bar[3]
                self.assertAlmostEqual(group_top, 1024 - group_bottom, delta=1)
                self.assertGreaterEqual(artwork_bounds[0], SAFE_MARGIN)
                self.assertGreaterEqual(artwork_bounds[1], SAFE_MARGIN)
                self.assertLessEqual(artwork_bounds[2], 1024 - SAFE_MARGIN)
                self.assertLessEqual(artwork_bounds[3], 1024 - SAFE_MARGIN)
            self.assertTrue((previews / "icon-rounded-180.png").is_file())
            for size in PREVIEW_SIZES:
                preview_path = previews / f"icon-{size}.png"
                self.assertTrue(preview_path.is_file())
                with Image.open(preview_path) as preview:
                    self.assertEqual(preview.size, (size, size))
                    self.assertEqual(preview.mode, "RGB")

    def test_catalog_output_uses_the_filename_declared_in_contents(self) -> None:
        self.assertEqual(app_icon_path().name, "AppIcon-512@2x.png")


if __name__ == "__main__":
    unittest.main()
