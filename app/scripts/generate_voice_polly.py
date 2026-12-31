#!/usr/bin/env python3
"""Generate the Starting Line coach library with Amazon Polly (generative engine, Matthew).

Source of truth for the shipped library (Requirement 12). Reads
.kiro/specs/starting-line-redesign/voice-scripts.json (cue id -> spoken text), requests
each cue from Polly through the AWS CLI, trims and loudness-matches it, and converts it to
48 kHz mono AAC M4A in app/public/audio/coach/<batch-folder>/<id>.m4a.

Everything is built in a /tmp staging directory first. The app folders are replaced only
after all cues succeed. To add a cue: add its script to voice-scripts.json, add it to the
manifests in build_voice.py, and rerun. Unchanged scripts come from the /tmp cache.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tempfile
import time
import wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Callable

import numpy as np
from scipy.signal import resample_poly

from build_voice import (
    MAX_SHIPPED_BYTES,
    REPORT_FILENAME,
    TARGET_BITRATE_BPS,
    VOICE_BATCHES,
    VoiceBuildError,
    _write_stable_report,
    expected_output_paths,
    validate_batch_definitions,
)

PROFILE = "DWilson19"
REGION = "us-east-1"
ENGINE = "generative"
VOICE_ID = "Matthew"
LANGUAGE_CODE = "en-US"
POLLY_SAMPLE_RATE = 24_000
OUTPUT_SAMPLE_RATE = 48_000
SILENCE_THRESHOLD_DB = -45.0
MAX_LEADING_SILENCE_S = 0.15
MAX_TRAILING_SILENCE_S = 0.25
KEEP_LEADING_S = 0.10
KEEP_TRAILING_S = 0.20
TARGET_RMS_DB = -20.0
PEAK_LIMIT_DB = -1.5
MAX_ATTEMPTS = 6

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_SCRIPTS = REPO_ROOT / ".kiro" / "specs" / "starting-line-redesign" / "voice-scripts.json"
DEFAULT_OUTPUT = Path(__file__).resolve().parents[1] / "public" / "audio" / "coach"
DEFAULT_CACHE = Path("/tmp/starting-line-polly-cache")

SynthFn = Callable[[str], bytes]
_THROTTLE = re.compile(r"throttl|too\s*many|rate exceeded|429|serviceunavailable|timed out|timeout", re.I)


def cache_key(text: str) -> str:
    """Stable hash of everything that changes Polly's output for a script."""
    material = "\0".join([VOICE_ID, ENGINE, LANGUAGE_CODE, str(POLLY_SAMPLE_RATE), "pcm", "text", text])
    return hashlib.sha256(material.encode("utf-8")).hexdigest()


def load_scripts(path: Path) -> dict[str, str]:
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or not all(isinstance(k, str) and isinstance(v, str) and v.strip() for k, v in data.items()):
        raise VoiceBuildError("voice-scripts.json must map cue ids to non-empty strings")
    expected = {Path(p).stem for p in (f.split("/", 1)[1] for f in expected_output_paths())}
    missing = sorted(expected - data.keys())
    extra = sorted(data.keys() - expected)
    if missing or extra:
        raise VoiceBuildError(f"Scripts do not match manifest; missing: {missing}; extra: {extra}")
    return data


def decode_mp3(mp3: Path) -> bytes:
    """Decode Polly MP3 to raw 16-bit mono PCM at 24 kHz with macOS afconvert."""
    afconvert = shutil.which("afconvert")
    if afconvert is None:
        raise VoiceBuildError("afconvert is unavailable")
    wav = mp3.with_suffix(".wav")
    result = subprocess.run(
        [afconvert, "-f", "WAVE", "-d", f"LEI16@{POLLY_SAMPLE_RATE}", "-c", "1", str(mp3), str(wav)],
        capture_output=True, text=True, check=False,
    )
    if result.returncode != 0 or not wav.is_file():
        raise VoiceBuildError(f"Could not decode Polly MP3: {(result.stderr or result.stdout).strip()}")
    with wave.open(str(wav), "rb") as source:
        if source.getframerate() != POLLY_SAMPLE_RATE or source.getsampwidth() != 2 or source.getnchannels() != 1:
            raise VoiceBuildError("Decoded Polly audio is not 24 kHz mono 16-bit")
        return source.readframes(source.getnframes())


def polly_synthesize(text: str) -> bytes:
    """Return raw 16-bit mono little-endian PCM at 24 kHz from Polly, retrying on throttling."""
    with tempfile.TemporaryDirectory(prefix="polly-req-") as temporary:
        # Polly PCM output only allows 8/16 kHz; 24 kHz generative audio comes as MP3,
        # which is decoded to 16-bit PCM before processing.
        out = Path(temporary) / "out.mp3"
        command = [
            "aws", "polly", "synthesize-speech", "--profile", PROFILE, "--region", REGION,
            "--engine", ENGINE, "--voice-id", VOICE_ID, "--language-code", LANGUAGE_CODE,
            "--output-format", "mp3", "--sample-rate", str(POLLY_SAMPLE_RATE),
            "--text-type", "text", "--text", text, str(out),
        ]
        delay = 1.0
        last = ""
        for attempt in range(1, MAX_ATTEMPTS + 1):
            result = subprocess.run(command, capture_output=True, text=True, check=False)
            if result.returncode == 0 and out.is_file() and out.stat().st_size > 0:
                return decode_mp3(out)
            last = (result.stderr or result.stdout or "no output").strip()
            if not _THROTTLE.search(last) or attempt == MAX_ATTEMPTS:
                break
            time.sleep(delay)
            delay *= 2
        raise VoiceBuildError(f"Polly request failed for {text!r}: {last}")


def pcm16_to_float(pcm: bytes) -> np.ndarray:
    return np.frombuffer(pcm[: len(pcm) // 2 * 2], dtype="<i2").astype(np.float64) / 32768.0


def trim_silence(
    samples: np.ndarray,
    sample_rate: int,
    *,
    threshold_db: float = SILENCE_THRESHOLD_DB,
    keep_leading_s: float = KEEP_LEADING_S,
    keep_trailing_s: float = KEEP_TRAILING_S,
) -> np.ndarray:
    """Cut leading/trailing silence, leaving at most the given padding on each side."""
    threshold = 10 ** (threshold_db / 20)
    loud = np.flatnonzero(np.abs(samples) > threshold)
    if loud.size == 0:
        return samples
    start = max(0, int(loud[0]) - int(keep_leading_s * sample_rate))
    end = min(len(samples), int(loud[-1]) + 1 + int(keep_trailing_s * sample_rate))
    return samples[start:end]


def match_loudness(
    samples: np.ndarray,
    *,
    target_rms_db: float = TARGET_RMS_DB,
    peak_limit_db: float = PEAK_LIMIT_DB,
    gate_db: float = SILENCE_THRESHOLD_DB,
) -> np.ndarray:
    """Scale so the RMS of the non-silent part hits the target, never exceeding the peak limit."""
    gate = 10 ** (gate_db / 20)
    active = samples[np.abs(samples) > gate]
    if active.size == 0:
        return samples
    rms = float(np.sqrt(np.mean(active**2)))
    peak = float(np.max(np.abs(samples)))
    gain = 10 ** (target_rms_db / 20) / rms
    gain = min(gain, 10 ** (peak_limit_db / 20) / peak)
    return samples * gain


def process_pcm(pcm: bytes) -> np.ndarray:
    """24 kHz PCM16 -> trimmed, loudness-matched float samples at 48 kHz."""
    audio = pcm16_to_float(pcm)
    if audio.size == 0:
        raise VoiceBuildError("Polly returned no audio")
    audio = resample_poly(audio, OUTPUT_SAMPLE_RATE // POLLY_SAMPLE_RATE, 1)
    audio = trim_silence(audio, OUTPUT_SAMPLE_RATE)
    return match_loudness(audio)


def write_wav24(path: Path, samples: np.ndarray, sample_rate: int = OUTPUT_SAMPLE_RATE) -> None:
    ints = np.clip(np.round(samples * 8388607.0), -8388608, 8388607).astype("<i4")
    raw = ints.view(np.uint8).reshape(-1, 4)[:, :3].tobytes()
    with wave.open(str(path), "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(3)
        wav.setframerate(sample_rate)
        wav.writeframes(raw)


def _convert(afconvert: str, wav: Path, m4a: Path) -> None:
    result = subprocess.run(
        [afconvert, "-f", "m4af", "-d", "aac", "-b", str(TARGET_BITRATE_BPS),
         "-r", str(OUTPUT_SAMPLE_RATE), "-c", "1", str(wav), str(m4a)],
        capture_output=True, text=True, check=False,
    )
    if result.returncode != 0 or not m4a.is_file():
        raise VoiceBuildError(f"afconvert failed for {wav.name}: {(result.stderr or result.stdout).strip()}")


def _replace_output(stage: Path, output_root: Path) -> None:
    output_root.mkdir(parents=True, exist_ok=True)
    for batch in VOICE_BATCHES:
        existing = output_root / batch.folder
        if existing.exists():
            shutil.rmtree(existing)
    report = output_root / REPORT_FILENAME
    if report.exists():
        report.unlink()
    for built in stage.iterdir():
        shutil.move(str(built), str(output_root / built.name))


def generate_library(
    scripts: dict[str, str],
    output_root: Path,
    *,
    synth: SynthFn = polly_synthesize,
    cache_dir: Path = DEFAULT_CACHE,
    work_root: Path | None = None,
    workers: int = 4,
) -> dict[str, object]:
    validate_batch_definitions()
    afconvert = shutil.which("afconvert")
    if afconvert is None:
        raise VoiceBuildError("afconvert is unavailable; conversion requires macOS afconvert on PATH")
    cache_dir.mkdir(parents=True, exist_ok=True)
    cues = [(batch, Path(name).stem) for batch in VOICE_BATCHES for name in batch.filenames]
    stats = {"requested": 0, "cached": 0}

    def fetch(cue_id: str) -> bytes:
        text = scripts[cue_id]
        cached = cache_dir / f"{cache_key(text)}.pcm"
        if cached.is_file() and cached.stat().st_size > 0:
            stats["cached"] += 1
            return cached.read_bytes()
        pcm = synth(text)
        stats["requested"] += 1
        tmp = cached.with_suffix(f".{cue_id}.tmp")
        tmp.write_bytes(pcm)
        tmp.replace(cached)
        return pcm

    with tempfile.TemporaryDirectory(prefix="starting-line-polly-", dir=work_root) as temporary:
        temp = Path(temporary)
        wav_dir, stage = temp / "wav", temp / "stage"
        wav_dir.mkdir()
        stage.mkdir()
        for batch in VOICE_BATCHES:
            (stage / batch.folder).mkdir()

        def build(item: tuple[object, str]) -> dict[str, object]:
            batch, cue_id = item
            samples = process_pcm(fetch(cue_id))
            wav = wav_dir / f"{cue_id}.wav"
            write_wav24(wav, samples)
            m4a = stage / batch.folder / f"{cue_id}.m4a"  # type: ignore[attr-defined]
            _convert(afconvert, wav, m4a)
            wav.unlink()
            return {
                "cue": cue_id,
                "batch": batch.batch_id,  # type: ignore[attr-defined]
                "filename": f"{batch.folder}/{cue_id}.m4a",  # type: ignore[attr-defined]
                "voice": VOICE_ID,
                "engine": ENGINE,
                "durationSeconds": round(len(samples) / OUTPUT_SAMPLE_RATE, 3),
                "outputBytes": m4a.stat().st_size,
            }

        failures: list[str] = []
        entries: dict[str, dict[str, object]] = {}
        with ThreadPoolExecutor(max_workers=workers) as pool:
            futures = [(cue_id, pool.submit(build, (batch, cue_id))) for batch, cue_id in cues]
            for cue_id, future in futures:
                try:
                    entries[cue_id] = future.result()
                except Exception as error:  # noqa: BLE001 - report every failing cue
                    failures.append(f"{cue_id}: {error}")
        if failures:
            raise VoiceBuildError(f"{len(failures)} cue(s) failed; nothing was replaced:\n" + "\n".join(failures))

        all_entries = [entries[cue_id] for _, cue_id in cues]
        batch_reports = []
        for batch in VOICE_BATCHES:
            mine = [e for e in all_entries if e["batch"] == batch.batch_id]
            batch_reports.append({
                "batch": batch.batch_id,
                "folder": batch.folder,
                "count": len(mine),
                "durationSeconds": round(sum(float(e["durationSeconds"]) for e in mine), 3),
                "outputBytes": sum(int(e["outputBytes"]) for e in mine),
            })
        report: dict[str, object] = {
            "source": {
                "count": len(all_entries),
                "generator": "Amazon Polly",
                "engine": ENGINE,
                "voice": VOICE_ID,
                "languageCode": LANGUAGE_CODE,
                "scriptsFile": "voice-scripts.json",
                "totalDurationSeconds": round(sum(float(e["durationSeconds"]) for e in all_entries), 3),
            },
            "output": {
                "count": len(all_entries),
                "format": "AAC M4A",
                "channels": 1,
                "sampleRateHz": OUTPUT_SAMPLE_RATE,
                "targetBitrateBps": TARGET_BITRATE_BPS,
                "m4aBytes": sum(int(e["outputBytes"]) for e in all_entries),
                "maxBytesIncludingReport": MAX_SHIPPED_BYTES,
            },
            "batches": batch_reports,
            "files": all_entries,
        }
        report_bytes = _write_stable_report(stage / REPORT_FILENAME, report)
        shipped = int(report["output"]["m4aBytes"]) + report_bytes  # type: ignore[index]
        if shipped > MAX_SHIPPED_BYTES:
            raise VoiceBuildError(f"Library uses {shipped} bytes; limit is {MAX_SHIPPED_BYTES}")
        _replace_output(stage, output_root)
    report["stats"] = dict(stats)
    return report


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--scripts", type=Path, default=DEFAULT_SCRIPTS)
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--cache-dir", type=Path, default=DEFAULT_CACHE)
    args = parser.parse_args()
    try:
        report = generate_library(load_scripts(args.scripts), args.output_dir, cache_dir=args.cache_dir)
    except (OSError, VoiceBuildError) as error:
        print(f"voice generation failed: {error}", file=sys.stderr)
        return 1
    print(json.dumps({k: report[k] for k in ("source", "output", "batches", "stats")}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
