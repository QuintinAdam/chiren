#!/usr/bin/env python3
"""Generate pre-generated 2-voice VOICEVOX neural MP3 audio clips for ChiRen.

Reads all unique Japanese words (Hiragana + Katakana) and kana units from
`core/lexicon.blood`, synthesizes each entry through a local VOICEVOX engine
using two distinct voices, trims leading/trailing silence, encodes to compact
32 kbps mono 24 kHz MP3 via ffmpeg, and writes `web/audio/manifest.json`.

Usage:
    python3 scripts/gen-audio.py
    python3 scripts/gen-audio.py --resume --workers 6
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

FNV1A_64_OFFSET = 0xCBF29CE484222325
FNV1A_64_PRIME = 0x100000001B3
FNV1A_64_MASK = 0xFFFFFFFFFFFFFFFF

MIN_CLIP_BYTES = 400

VOICES = [
    {
        "id": "v0",
        "name": "春日部つむぎ",
        "credit": "VOICEVOX:春日部つむぎ",
        "speaker_id": 8,
    },
    {
        "id": "v1",
        "name": "玄野武宏",
        "credit": "VOICEVOX:玄野武宏",
        "speaker_id": 11,
    },
]

# Isolated symbols that VOICEVOX synthesizes silently or nearly silently if
# passed bare. The filename hash is always computed from the exact kana key,
# while VOICEVOX speaks the natural Japanese reading.
SPEAK_TEXT_OVERRIDES: dict[str, str] = {
    "っ": "ちいさいつ",
    "ッ": "ちいさいつ",
    "ー": "のばすおと",
    "ん": "んー",
    "ン": "んー",
}

TRIM_FILTER = (
    "silenceremove=start_periods=1:start_threshold=-45dB:detection=peak,"
    "areverse,"
    "silenceremove=start_periods=1:start_threshold=-45dB:detection=peak,"
    "areverse"
)


def fnv1a64_hex(text: str) -> str:
    """Compute 64-bit FNV-1a over UTF-8 bytes, formatted as 16 lowercase hex chars."""
    h = FNV1A_64_OFFSET
    for b in text.encode("utf-8"):
        h ^= b
        h = (h * FNV1A_64_PRIME) & FNV1A_64_MASK
    return f"{h:016x}"


def extract_tsv_const(src: str, const_name: str) -> list[str]:
    m = re.search(rf'priv const {re.escape(const_name)}: str = """\n(.*?)"""', src, re.S)
    if not m:
        raise RuntimeError(f"Could not locate {const_name} in lexicon.blood")
    return [line.strip() for line in m.group(1).splitlines() if line.strip()]


def collect_lexicon_keys(lexicon_path: Path) -> tuple[list[str], dict[str, int]]:
    src = lexicon_path.read_text(encoding="utf-8")
    unit_lines = extract_tsv_const(src, "UNITS_TSV")
    hira_lines = extract_tsv_const(src, "HIRA_WORDS_TSV")
    kata_lines = extract_tsv_const(src, "KATA_WORDS_TSV")

    units = [line.split("\t")[1].strip() for line in unit_lines if len(line.split("\t")) >= 2]
    hira = [line.split("\t")[3].strip() for line in hira_lines if len(line.split("\t")) >= 4]
    kata = [line.split("\t")[3].strip() for line in kata_lines if len(line.split("\t")) >= 4]

    ordered_unique: list[str] = list(dict.fromkeys(units + hira + kata))
    counts = {
        "units": len(units),
        "hira_words": len(hira),
        "kata_words": len(kata),
        "total_unique": len(ordered_unique),
    }
    return ordered_unique, counts


def synthesize_voicevox_wav(
    base_url: str,
    text: str,
    speaker_id: int,
    speed_scale: float,
    timeout: float = 30.0,
) -> bytes:
    q_url = (
        f"{base_url.rstrip('/')}/audio_query?"
        f"text={urllib.parse.quote(text)}&speaker={speaker_id}"
    )
    q_req = urllib.request.Request(q_url, method="POST")
    with urllib.request.urlopen(q_req, timeout=timeout) as resp:
        query = json.loads(resp.read().decode("utf-8"))

    query["speedScale"] = speed_scale

    s_url = f"{base_url.rstrip('/')}/synthesis?speaker={speaker_id}"
    s_req = urllib.request.Request(
        s_url,
        data=json.dumps(query).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(s_req, timeout=timeout) as resp:
        return resp.read()


def encode_mp3(ffmpeg_bin: str, wav_bytes: bytes, out_path: Path) -> int:
    tmp_path = out_path.with_suffix(".mp3.tmp")

    def run_ffmpeg(use_trim: bool) -> int:
        cmd = [
            ffmpeg_bin,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            "-",
            "-ac",
            "1",
            "-ar",
            "24000",
            "-b:a",
            "32k",
        ]
        if use_trim:
            cmd.extend(["-af", TRIM_FILTER])
        cmd.extend(["-f", "mp3", str(tmp_path)])
        proc = subprocess.run(cmd, input=wav_bytes, capture_output=True)
        if proc.returncode != 0:
            return 0
        return tmp_path.stat().st_size if tmp_path.exists() else 0

    try:
        size = run_ffmpeg(use_trim=True)
        if size < MIN_CLIP_BYTES:
            # Very short single-kana clips can over-trim; fall back cleanly.
            size = run_ffmpeg(use_trim=False)
        if size < MIN_CLIP_BYTES:
            raise RuntimeError(f"Encoded MP3 too small ({size} bytes) for {out_path.name}")
        tmp_path.replace(out_path)
        return size
    finally:
        if tmp_path.exists():
            try:
                tmp_path.unlink()
            except OSError:
                pass


def generate_one(
    base_url: str,
    ffmpeg_bin: str,
    out_dir: Path,
    voice: dict,
    kana_key: str,
    clip_hash: str,
    speed_scale: float,
    resume: bool,
) -> tuple[str, str, int, bool]:
    out_path = out_dir / voice["id"] / f"{clip_hash}.mp3"
    if resume and out_path.exists() and out_path.stat().st_size >= MIN_CLIP_BYTES:
        return (voice["id"], clip_hash, out_path.stat().st_size, True)

    speak_text = SPEAK_TEXT_OVERRIDES.get(kana_key, kana_key)
    last_err: Exception | None = None
    for attempt in range(3):
        try:
            wav = synthesize_voicevox_wav(
                base_url, speak_text, voice["speaker_id"], speed_scale
            )
            size = encode_mp3(ffmpeg_bin, wav, out_path)
            return (voice["id"], clip_hash, size, False)
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            time.sleep(0.25 * (attempt + 1))

    raise RuntimeError(
        f"Failed synthesizing voice={voice['id']} kana={kana_key!r} hash={clip_hash}: {last_err}"
    )


def check_voicevox_ready(base_url: str) -> str:
    url = f"{base_url.rstrip('/')}/version"
    with urllib.request.urlopen(url, timeout=5.0) as resp:
        return resp.read().decode("utf-8").strip().strip('"')


def main() -> int:
    repo_root = Path(__file__).resolve().parent.parent
    default_ffmpeg = shutil.which("ffmpeg") or "/opt/homebrew/bin/ffmpeg"

    parser = argparse.ArgumentParser(
        description="Generate 2-voice VOICEVOX MP3 audio library for ChiRen."
    )
    parser.add_argument(
        "--voicevox-url",
        default=os.environ.get("VOICEVOX_URL", "http://127.0.0.1:50021"),
        help="Base URL of local VOICEVOX engine (default: http://127.0.0.1:50021)",
    )
    parser.add_argument(
        "--ffmpeg",
        default=default_ffmpeg,
        help=f"Path to ffmpeg binary (default: {default_ffmpeg})",
    )
    parser.add_argument(
        "--lexicon",
        type=Path,
        default=repo_root / "core" / "lexicon.blood",
        help="Path to core/lexicon.blood",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=repo_root / "web" / "audio",
        help="Output audio directory (default: web/audio)",
    )
    parser.add_argument(
        "--workers",
        type=int,
        default=6,
        help="Number of concurrent VOICEVOX/ffmpeg workers (default: 6)",
    )
    parser.add_argument(
        "--speed",
        type=float,
        default=0.95,
        help="VOICEVOX speedScale (default: 0.95)",
    )
    parser.add_argument(
        "--resume",
        action="store_true",
        help="Skip existing MP3 clips >= 400 bytes",
    )
    args = parser.parse_args()

    if not Path(args.ffmpeg).exists():
        print(f"error: ffmpeg not found at {args.ffmpeg}", file=sys.stderr)
        return 1

    try:
        vv_ver = check_voicevox_ready(args.voicevox_url)
    except Exception as exc:  # noqa: BLE001
        print(
            f"error: VOICEVOX not reachable at {args.voicevox_url}: {exc}",
            file=sys.stderr,
        )
        return 1

    keys, counts = collect_lexicon_keys(args.lexicon)
    hash_to_key: dict[str, str] = {}
    key_hashes: list[tuple[str, str]] = []
    for key in keys:
        h = fnv1a64_hex(key)
        if h in hash_to_key and hash_to_key[h] != key:
            raise RuntimeError(f"FNV-1a hash collision: {hash_to_key[h]!r} vs {key!r}")
        hash_to_key[h] = key
        key_hashes.append((key, h))

    for voice in VOICES:
        (args.out_dir / voice["id"]).mkdir(parents=True, exist_ok=True)

    total_jobs = len(key_hashes) * len(VOICES)
    print(
        f"VOICEVOX v{vv_ver} @ {args.voicevox_url} | "
        f"units={counts['units']} hira={counts['hira_words']} kata={counts['kata_words']} "
        f"unique={counts['total_unique']} | voices={len(VOICES)} | total_clips={total_jobs}"
    )

    t0 = time.monotonic()
    completed = 0
    skipped = 0
    failures: list[str] = []
    sizes: list[int] = []

    jobs = [(voice, kana_key, clip_hash) for voice in VOICES for kana_key, clip_hash in key_hashes]
    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futs = [
            pool.submit(
                generate_one,
                args.voicevox_url,
                args.ffmpeg,
                args.out_dir,
                voice,
                kana_key,
                clip_hash,
                args.speed,
                args.resume,
            )
            for voice, kana_key, clip_hash in jobs
        ]
        for fut in concurrent.futures.as_completed(futs):
            try:
                _vid, _h, sz, was_skipped = fut.result()
                completed += 1
                if was_skipped:
                    skipped += 1
                sizes.append(sz)
            except Exception as exc:  # noqa: BLE001
                failures.append(str(exc))
                print(f"FAIL: {exc}", file=sys.stderr)

            if completed % 250 == 0 or completed + len(failures) == total_jobs:
                elapsed = time.monotonic() - t0
                rate = completed / elapsed if elapsed > 0 else 0.0
                print(
                    f"  progress: {completed}/{total_jobs} "
                    f"(skipped={skipped}, failed={len(failures)}, {rate:.1f} clips/s)",
                    flush=True,
                )

    if failures:
        print(f"error: {len(failures)} clips failed to generate", file=sys.stderr)
        return 1

    # Full post-run audit across both voices
    tiny_files: list[str] = []
    total_bytes = 0
    for voice in VOICES:
        for kana_key, clip_hash in key_hashes:
            p = args.out_dir / voice["id"] / f"{clip_hash}.mp3"
            if not p.exists():
                tiny_files.append(f"{voice['id']}/{clip_hash}.mp3 ({kana_key}): missing")
                continue
            sz = p.stat().st_size
            total_bytes += sz
            if sz < MIN_CLIP_BYTES:
                tiny_files.append(f"{voice['id']}/{clip_hash}.mp3 ({kana_key}): {sz}B")

    if tiny_files:
        print(f"error: {len(tiny_files)} missing or tiny (<{MIN_CLIP_BYTES}B) clips:", file=sys.stderr)
        for item in tiny_files[:20]:
            print(f"  - {item}", file=sys.stderr)
        return 1

    manifest = {
        "version": 1,
        "hash": "fnv1a64-utf8",
        "ext": "mp3",
        "voices": VOICES,
        "clips": sorted(hash_to_key.keys()),
    }
    manifest_path = args.out_dir / "manifest.json"
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    elapsed = time.monotonic() - t0
    min_sz = min(sizes) if sizes else 0
    max_sz = max(sizes) if sizes else 0
    avg_sz = (total_bytes / len(sizes)) if sizes else 0.0
    print(
        f"done in {elapsed:.1f}s | clips={len(hash_to_key)}x{len(VOICES)}={len(sizes)} "
        f"| min={min_sz}B avg={avg_sz:.0f}B max={max_sz}B "
        f"| total={total_bytes / (1024 * 1024):.2f} MB ({total_bytes} bytes)"
    )
    print(f"wrote {manifest_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
