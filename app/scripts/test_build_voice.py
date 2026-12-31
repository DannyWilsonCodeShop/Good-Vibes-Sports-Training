#!/usr/bin/env python3
"""Unit tests for the seven recorded-coach archive manifests and validator."""

from __future__ import annotations

from dataclasses import replace
import io
from pathlib import Path
import tempfile
import unittest
import warnings
import wave
import zipfile

from build_voice import (
    VOICE_BATCHES,
    VoiceBuildError,
    expected_output_paths,
    resolve_archive_paths,
    validate_archive,
    validate_batch_definitions,
)


def wav_bytes(*, channels: int = 1, sample_rate: int = 48_000, sample_width: int = 3) -> bytes:
    output = io.BytesIO()
    with wave.open(output, "wb") as wav:
        wav.setnchannels(channels)
        wav.setframerate(sample_rate)
        wav.setsampwidth(sample_width)
        wav.writeframes(b"\0" * channels * sample_width * 4)
    return output.getvalue()


def write_archive(
    path: Path,
    batch_index: int,
    *,
    omit: set[str] | None = None,
    additions: list[tuple[str, bytes]] | None = None,
    replacements: dict[str, bytes] | None = None,
) -> None:
    batch = VOICE_BATCHES[batch_index]
    omitted = omit or set()
    changed = replacements or {}
    with zipfile.ZipFile(path, "w") as archive:
        for filename in batch.filenames:
            if filename not in omitted:
                archive.writestr(filename, changed.get(filename, wav_bytes()))
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", UserWarning)
            for filename, payload in additions or []:
                archive.writestr(filename, payload)


class ArchiveValidationTests(unittest.TestCase):
    def test_all_seven_exact_manifests_are_unique_and_validate_expected_metadata(self) -> None:
        expected_counts = [66, 12, 21, 50, 64, 41, 58]
        self.assertEqual([len(batch.filenames) for batch in VOICE_BATCHES], expected_counts)
        validate_batch_definitions()
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            cues = []
            for index, batch in enumerate(VOICE_BATCHES):
                archive = root / batch.archive_filename
                write_archive(archive, index)
                validated = validate_archive(archive, batch)
                self.assertEqual([cue.filename for cue in validated], list(batch.filenames))
                cues.extend(validated)
        self.assertEqual(len(cues), 312)
        self.assertEqual(len({cue.cue_id for cue in cues}), 312)
        self.assertTrue(all(cue.duration_seconds > 0 for cue in cues))

    def test_rejects_duplicate_ids_across_batch_manifests(self) -> None:
        duplicate = replace(
            VOICE_BATCHES[1],
            filenames=(VOICE_BATCHES[0].filenames[0], *VOICE_BATCHES[1].filenames[1:]),
        )
        with self.assertRaisesRegex(VoiceBuildError, "Duplicate cue id"):
            validate_batch_definitions([VOICE_BATCHES[0], duplicate, *VOICE_BATCHES[2:]])

    def test_rejects_missing_extra_and_duplicate_names(self) -> None:
        batch = VOICE_BATCHES[0]
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            missing = root / batch.archive_filename
            write_archive(missing, 0, omit={batch.filenames[0]})
            with self.assertRaisesRegex(VoiceBuildError, "missing: coach-sample.wav"):
                validate_archive(missing, batch)

            extra = root / "extra.zip"
            write_archive(extra, 0, additions=[("extra.wav", wav_bytes())])
            with self.assertRaisesRegex(VoiceBuildError, "extra: extra.wav"):
                validate_archive(extra, batch)

            duplicate = root / "duplicate.zip"
            write_archive(duplicate, 0, additions=[(batch.filenames[0], wav_bytes())])
            with self.assertRaisesRegex(VoiceBuildError, "Duplicate archive filename"):
                validate_archive(duplicate, batch)

    def test_rejects_traversal_wrong_extension_and_non_wav_entries(self) -> None:
        batch = VOICE_BATCHES[2]
        first = batch.filenames[0]
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            traversal = root / "traversal.zip"
            write_archive(traversal, 2, omit={first}, additions=[(f"../{first}", wav_bytes())])
            with self.assertRaisesRegex(VoiceBuildError, "Unsafe archive path"):
                validate_archive(traversal, batch)

            wrong_case = root / "wrong-case.zip"
            write_archive(wrong_case, 2, omit={first}, additions=[(Path(first).with_suffix(".WAV").name, wav_bytes())])
            with self.assertRaisesRegex(VoiceBuildError, "Non-WAV archive entry"):
                validate_archive(wrong_case, batch)

            non_wav = root / "non-wav.zip"
            write_archive(non_wav, 2, additions=[("notes.txt", b"not audio")])
            with self.assertRaisesRegex(VoiceBuildError, "Non-WAV archive entry"):
                validate_archive(non_wav, batch)

    def test_rejects_wrong_channel_rate_or_bit_depth(self) -> None:
        batch = VOICE_BATCHES[4]
        first = batch.filenames[0]
        invalid = (
            (wav_bytes(channels=2), "expected mono"),
            (wav_bytes(sample_rate=44_100), "expected 48000"),
            (wav_bytes(sample_width=2), "expected 24-bit"),
        )
        with tempfile.TemporaryDirectory() as temporary:
            for index, (payload, message) in enumerate(invalid):
                with self.subTest(message=message):
                    archive = Path(temporary) / f"format-{index}.zip"
                    write_archive(archive, 4, replacements={first: payload})
                    with self.assertRaisesRegex(VoiceBuildError, message):
                        validate_archive(archive, batch)

    def test_output_structure_is_complete_unique_and_reproducible(self) -> None:
        first = expected_output_paths()
        second = expected_output_paths()
        self.assertEqual(first, second)
        self.assertEqual(len(first), 312)
        self.assertEqual(len(set(first)), 312)
        self.assertTrue(all(path.endswith(".m4a") for path in first))
        self.assertEqual({path.split("/", 1)[0] for path in first}, {batch.folder for batch in VOICE_BATCHES})

    def test_cli_accepts_seven_paths_or_batch_one_plus_directory(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            batch_dir = root / "batches"
            batch_dir.mkdir()
            paths = []
            for batch in VOICE_BATCHES:
                path = (root if batch.number == 1 else batch_dir) / batch.archive_filename
                path.touch()
                paths.append(path)
            self.assertEqual(resolve_archive_paths(paths), paths)
            self.assertEqual(resolve_archive_paths([paths[0], batch_dir]), paths)
            with self.assertRaisesRegex(VoiceBuildError, "Provide all seven"):
                resolve_archive_paths(paths[:3])


if __name__ == "__main__":
    unittest.main()
