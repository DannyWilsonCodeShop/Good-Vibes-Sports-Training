#!/usr/bin/env python3
"""Unit tests for the Polly coach-voice generator (the Polly call is replaced by a tone)."""

from __future__ import annotations

from pathlib import Path
import tempfile
import unittest

import numpy as np

from build_voice import VOICE_BATCHES, VoiceBuildError, expected_output_paths
import generate_voice_polly as gen


def tone_pcm(seconds: float = 0.5, lead: float = 0.4, trail: float = 0.6, amp: float = 0.05) -> bytes:
    rate = gen.POLLY_SAMPLE_RATE
    t = np.arange(int(seconds * rate)) / rate
    body = amp * np.sin(2 * np.pi * 200 * t)
    audio = np.concatenate([np.zeros(int(lead * rate)), body, np.zeros(int(trail * rate))])
    return (audio * 32767).astype("<i2").tobytes()


class ScriptsTests(unittest.TestCase):
    def test_scripts_file_covers_exactly_the_manifest_ids(self) -> None:
        scripts = gen.load_scripts(gen.DEFAULT_SCRIPTS)
        expected = {Path(p).stem for p in (f.split("/", 1)[1] for f in expected_output_paths())}
        self.assertEqual(set(scripts), expected)
        self.assertEqual(len(scripts), 312)

    def test_pronunciation_sensitive_scripts_are_plain_text_as_written(self) -> None:
        scripts = gen.load_scripts(gen.DEFAULT_SCRIPTS)
        self.assertIn("E Z Bar Curls", scripts["strength-ez-bar-curls"])
        self.assertIn("Three closing ohms", scripts["yoga-three-closing-oms"])
        self.assertIn("Seventeens", scripts["hoops-seventeens"])
        self.assertFalse(any(text.lstrip().startswith("<speak") for text in scripts.values()))

    def test_cache_key_is_stable_and_text_sensitive(self) -> None:
        self.assertEqual(gen.cache_key("Go."), gen.cache_key("Go."))
        self.assertNotEqual(gen.cache_key("Go."), gen.cache_key("Go!"))
        self.assertEqual(len(gen.cache_key("Go.")), 64)


class AudioHelperTests(unittest.TestCase):
    def test_trim_limits_leading_and_trailing_silence(self) -> None:
        samples = gen.process_pcm(tone_pcm())
        rate = gen.OUTPUT_SAMPLE_RATE
        loud = np.flatnonzero(np.abs(samples) > 10 ** (gen.SILENCE_THRESHOLD_DB / 20))
        self.assertLessEqual(loud[0] / rate, gen.MAX_LEADING_SILENCE_S)
        self.assertLessEqual((len(samples) - loud[-1]) / rate, gen.MAX_TRAILING_SILENCE_S)

    def test_loudness_matches_across_levels_and_respects_peak(self) -> None:
        quiet = gen.process_pcm(tone_pcm(amp=0.02))
        loud = gen.process_pcm(tone_pcm(amp=0.5))
        def rms(x: np.ndarray) -> float:
            active = x[np.abs(x) > 10 ** (gen.SILENCE_THRESHOLD_DB / 20)]
            return 20 * np.log10(np.sqrt(np.mean(active**2)))
        self.assertAlmostEqual(rms(quiet), rms(loud), delta=1.0)
        for clip in (quiet, loud):
            self.assertLessEqual(20 * np.log10(np.max(np.abs(clip))), -1.0)


class GenerateLibraryTests(unittest.TestCase):
    def scripts(self) -> dict[str, str]:
        return {Path(p).stem.split("/")[-1]: f"Cue {p}" for p in (f.split("/", 1)[1] for f in expected_output_paths())}

    def test_one_failing_cue_leaves_target_untouched(self) -> None:
        scripts = self.scripts()
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            target = root / "coach"
            (target / "core").mkdir(parents=True)
            sentinel = target / "core" / "old.m4a"
            sentinel.write_bytes(b"old")
            bad = scripts["go"]

            def synth(text: str) -> bytes:
                if text == bad:
                    raise VoiceBuildError("boom")
                return tone_pcm(0.2)

            with self.assertRaisesRegex(VoiceBuildError, "go: .*boom"):
                gen.generate_library(scripts, target, synth=synth, cache_dir=root / "cache", work_root=root)
            self.assertEqual(sentinel.read_bytes(), b"old")
            self.assertEqual([p.name for p in target.iterdir()], ["core"])

    def test_success_writes_all_cues_report_and_uses_cache_on_rerun(self) -> None:
        scripts = self.scripts()
        calls: list[str] = []

        def synth(text: str) -> bytes:
            calls.append(text)
            return tone_pcm(0.2)

        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            target = root / "coach"
            (target / "core").mkdir(parents=True)
            (target / "core" / "stale.m4a").write_bytes(b"x")
            report = gen.generate_library(scripts, target, synth=synth, cache_dir=root / "cache", work_root=root)
            self.assertEqual(len(calls), 312)
            self.assertEqual(report["output"]["count"], 312)  # type: ignore[index]
            self.assertFalse((target / "core" / "stale.m4a").exists())
            for rel in expected_output_paths():
                self.assertTrue((target / rel).is_file(), rel)
            self.assertTrue((target / "build-report.json").is_file())
            self.assertEqual([b["count"] for b in report["batches"]], [66, 12, 21, 50, 64, 41, 58])  # type: ignore[index]
            scripts["go"] = "Go now."
            calls.clear()
            gen.generate_library(scripts, target, synth=synth, cache_dir=root / "cache", work_root=root)
            self.assertEqual(calls, ["Go now."])


if __name__ == "__main__":
    unittest.main()
