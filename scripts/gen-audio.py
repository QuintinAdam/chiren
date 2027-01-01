#!/usr/bin/env python3
"""Generate pre-generated 2-voice VOICEVOX neural MP3 audio clips for ChiRen.

Reads all unique Japanese words (Hiragana + Katakana) and kana units from
`core/lexicon.blood`, synthesizes each entry through a local VOICEVOX engine
using two distinct voices (using kanji input for Hiragana words when VOICEVOX's
reading matches the kana key), normalizes loudness with the Candidate Apre
pipeline, encodes to 48 kbps CBR mono 24 kHz MP3 via ffmpeg, and writes
`web/audio/manifest.json`.

Usage:
    python3 scripts/gen-audio.py
    python3 scripts/gen-audio.py --resume --workers 6
"""

from __future__ import annotations

import argparse
import array
import concurrent.futures
import json
import math
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from pathlib import Path

FNV1A_64_OFFSET = 0xCBF29CE484222325
FNV1A_64_PRIME = 0x100000001B3
FNV1A_64_MASK = 0xFFFFFFFFFFFFFFFF

MIN_CLIP_BYTES = 400
SAMPLE_RATE = 24000
PRE_PHONEME_LENGTH = 0.06
POST_PHONEME_LENGTH = 0.12
TARGET_RMS_DB = -16.0
TARGET_PEAK_DB = -3.0
MIN_GAIN_DB = -12.0
MAX_GAIN_DB = 18.0
MP3_BITRATE = "48k"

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

MEASURE_TRIM_FILTER = (
    "silenceremove=start_periods=1:start_threshold=-50dB:detection=peak,"
    "areverse,"
    "silenceremove=start_periods=1:start_threshold=-50dB:detection=peak,"
    "areverse"
)

# Maps hiragana characters (including small combining vowels) to their ending vowel.
_VOWEL_GROUPS: dict[str, str] = {
    "a": "あかがさざただなはばぱまやらわぁゃゎ",
    "i": "いきぎしじちぢにひびぴみりゐぃ",
    "u": "うくぐすずっつづぬふぶぷむゆるぅゅゔ",
    "e": "えけげせぜてでねへべぺめれゑぇ",
    "o": "おこごそぞとどのほぼぽもよろをぉょ",
}
_CHAR_TO_VOWEL: dict[str, str] = {
    ch: vowel for vowel, chars in _VOWEL_GROUPS.items() for ch in chars
}
_VOWEL_TO_KANA: dict[str, str] = {
    "a": "あ",
    "i": "い",
    "u": "う",
    "e": "え",
    "o": "お",
}
_STRIP_MARKERS_RE = re.compile(r"[\s'’/／_＿、。・,.!?！？]+")
_PHRASE_PARTICLE_MAP = str.maketrans({"を": "お", "は": "わ", "へ": "え"})


@dataclass(frozen=True)
class LexiconEntry:
    kana: str
    kanji: str | None = None
    is_phrase: bool = False


@dataclass(frozen=True)
class ReadingMismatch:
    voice_id: str
    kana: str
    kanji: str
    expected_norm: str
    actual_raw: str
    actual_norm: str


@dataclass(frozen=True)
class ClipResult:
    voice_id: str
    clip_hash: str
    size: int
    skipped: bool
    used_kanji: bool
    used_untrimmed_fallback: bool
    retries: int
    mismatch: ReadingMismatch | None
    ffmpeg_errors: tuple[str, ...]


def fnv1a64_hex(text: str) -> str:
    """Compute 64-bit FNV-1a over UTF-8 bytes, formatted as 16 lowercase hex chars."""
    h = FNV1A_64_OFFSET
    for b in text.encode("utf-8"):
        h ^= b
        h = (h * FNV1A_64_PRIME) & FNV1A_64_MASK
    return f"{h:016x}"


def katakana_to_hiragana(text: str) -> str:
    out: list[str] = []
    for ch in text:
        code = ord(ch)
        if 0x30A1 <= code <= 0x30F6:
            out.append(chr(code - 0x60))
        else:
            out.append(ch)
    return "".join(out)


def normalize_reading(text: str) -> str:
    """Normalize kana reading for comparison with standard long-vowel assimilation.

    Converts katakana to hiragana, strips accent/pause markers, resolves 'ー'
    to the preceding vowel kana, and assimilates e+i -> e+e and o+u -> o+o.
    """
    hira = _STRIP_MARKERS_RE.sub("", katakana_to_hiragana(text))
    out: list[str] = []
    prev_vowel: str | None = None
    for ch in hira:
        if ch == "ー" and prev_vowel is not None:
            out.append(_VOWEL_TO_KANA[prev_vowel])
            continue
        if ch == "い" and prev_vowel == "e":
            out.append("え")
            prev_vowel = "e"
            continue
        if ch == "う" and prev_vowel == "o":
            out.append("お")
            prev_vowel = "o"
            continue
        out.append(ch)
        if ch in _CHAR_TO_VOWEL:
            prev_vowel = _CHAR_TO_VOWEL[ch]
        elif ch == "ん":
            prev_vowel = None
    return "".join(out)


def readings_match(expected_norm: str, actual_norm: str, *, is_phrase: bool = False) -> bool:
    """Compare normalized readings, allowing particle spelling equivalences for phrases only."""
    if actual_norm == expected_norm:
        return True
    if not is_phrase:
        return False
    return (
        actual_norm.translate(_PHRASE_PARTICLE_MAP)
        == expected_norm.translate(_PHRASE_PARTICLE_MAP)
    )


def extract_query_reading(query: dict) -> str:
    """Extract raw kana reading from VOICEVOX /audio_query response."""
    phrases = query.get("accent_phrases") or []
    moras = "".join(
        mora.get("text", "")
        for phrase in phrases
        for mora in (phrase.get("moras") or [])
    )
    if moras:
        return moras
    return str(query.get("kana") or "")


def extract_tsv_const(src: str, const_name: str, *, required: bool = True) -> list[str]:
    m = re.search(rf'priv const {re.escape(const_name)}: str = """\n(.*?)"""', src, re.S)
    if not m:
        if required:
            raise RuntimeError(f"Could not locate {const_name} in lexicon.blood")
        return []
    return [line.strip() for line in m.group(1).splitlines() if line.strip()]


def collect_lexicon_entries(lexicon_path: Path) -> tuple[list[LexiconEntry], dict[str, int]]:
    src = lexicon_path.read_text(encoding="utf-8")
    unit_lines = extract_tsv_const(src, "UNITS_TSV")
    hira_lines = extract_tsv_const(src, "HIRA_WORDS_TSV")
    kata_lines = extract_tsv_const(src, "KATA_WORDS_TSV")
    phrase_lines = extract_tsv_const(src, "PHRASES_TSV", required=False)

    entries_by_kana: dict[str, LexiconEntry] = {}

    units_count = 0
    for line in unit_lines:
        cols = line.split("\t")
        if len(cols) >= 2:
            kana = cols[1].strip()
            entries_by_kana.setdefault(kana, LexiconEntry(kana=kana))
            units_count += 1

    hira_count = 0
    hira_with_kanji = 0
    for line in hira_lines:
        cols = line.split("\t")
        if len(cols) >= 4:
            kana = cols[3].strip()
            kanji: str | None = None
            if len(cols) >= 6 and cols[5].strip():
                primary = cols[5].split("/")[0].strip()
                if primary:
                    kanji = primary
                    hira_with_kanji += 1
            existing = entries_by_kana.get(kana)
            if existing is None or (existing.kanji is None and kanji is not None):
                entries_by_kana[kana] = LexiconEntry(kana=kana, kanji=kanji)
            hira_count += 1

    kata_count = 0
    for line in kata_lines:
        cols = line.split("\t")
        if len(cols) >= 4:
            kana = cols[3].strip()
            entries_by_kana.setdefault(kana, LexiconEntry(kana=kana))
            kata_count += 1

    phrases_count = 0
    phrases_with_kanji = 0
    for line in phrase_lines:
        cols = line.split("\t")
        if len(cols) >= 4:
            kana = cols[3].strip()
            if not kana:
                continue
            kanji: str | None = None
            if len(cols) >= 6 and cols[5].strip():
                primary = cols[5].split("/")[0].strip()
                if primary:
                    kanji = primary
                    phrases_with_kanji += 1
            if kana not in entries_by_kana:
                entries_by_kana[kana] = LexiconEntry(kana=kana, kanji=kanji, is_phrase=True)
            phrases_count += 1

    ordered = list(entries_by_kana.values())
    counts = {
        "units": units_count,
        "hira_words": hira_count,
        "hira_with_kanji": hira_with_kanji,
        "kata_words": kata_count,
        "phrases": phrases_count,
        "phrases_with_kanji": phrases_with_kanji,
        "total_unique": len(ordered),
    }
    return ordered, counts


def fetch_audio_query(
    base_url: str,
    text: str,
    speaker_id: int,
    timeout: float = 30.0,
) -> dict:
    q_url = (
        f"{base_url.rstrip('/')}/audio_query?"
        f"text={urllib.parse.quote(text)}&speaker={speaker_id}"
    )
    q_req = urllib.request.Request(q_url, method="POST")
    with urllib.request.urlopen(q_req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def synthesize_from_query(
    base_url: str,
    query: dict,
    speaker_id: int,
    speed_scale: float,
    timeout: float = 30.0,
) -> bytes:
    payload = dict(query)
    payload["speedScale"] = speed_scale
    payload["prePhonemeLength"] = PRE_PHONEME_LENGTH
    payload["postPhonemeLength"] = POST_PHONEME_LENGTH
    payload["outputSamplingRate"] = SAMPLE_RATE
    payload["outputStereo"] = False

    s_url = f"{base_url.rstrip('/')}/synthesis?speaker={speaker_id}"
    s_req = urllib.request.Request(
        s_url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(s_req, timeout=timeout) as resp:
        return resp.read()


def decode_pcm_s16le(
    ffmpeg_bin: str,
    wav_bytes: bytes,
    use_trim: bool,
) -> tuple[array.array, str | None]:
    cmd = [
        ffmpeg_bin,
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        "-",
    ]
    if use_trim:
        cmd.extend(["-af", MEASURE_TRIM_FILTER])
    cmd.extend(["-ac", "1", "-ar", str(SAMPLE_RATE), "-f", "s16le", "-"])
    proc = subprocess.run(cmd, input=wav_bytes, capture_output=True)
    if proc.returncode != 0:
        err = proc.stderr.decode("utf-8", errors="replace").strip()
        return array.array("h"), f"pcm_decode(trim={use_trim}) rc={proc.returncode}: {err}"
    raw = proc.stdout
    even_len = len(raw) - (len(raw) % 2)
    samples = array.array("h")
    if even_len > 0:
        samples.frombytes(raw[:even_len])
        if sys.byteorder != "little":
            samples.byteswap()
    return samples, None


def compute_gain_db(
    ffmpeg_bin: str,
    wav_bytes: bytes,
) -> tuple[float, list[str]]:
    errors: list[str] = []
    samples, err = decode_pcm_s16le(ffmpeg_bin, wav_bytes, use_trim=True)
    if err:
        errors.append(err)
    if not samples:
        samples, err = decode_pcm_s16le(ffmpeg_bin, wav_bytes, use_trim=False)
        if err:
            errors.append(err)
    if not samples:
        raise RuntimeError(f"Could not decode PCM samples for gain measurement: {'; '.join(errors)}")

    sum_sq = 0.0
    peak = 0
    for s in samples:
        sum_sq += s * s
        mag = -s if s < 0 else s
        if mag > peak:
            peak = mag

    rms = math.sqrt(sum_sq / len(samples))
    rms_db = 20.0 * math.log10(rms / 32768.0) if rms > 0 else -120.0
    peak_db = 20.0 * math.log10(peak / 32768.0) if peak > 0 else -120.0
    gain_db = max(MIN_GAIN_DB, min(MAX_GAIN_DB, min(TARGET_RMS_DB - rms_db, TARGET_PEAK_DB - peak_db)))
    return gain_db, errors


def build_apre_filter(gain_db: float, use_trim: bool) -> str:
    if use_trim:
        return (
            f"volume={gain_db:.2f}dB,"
            "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.04:detection=peak,"
            "areverse,"
            "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.08:detection=peak,"
            "afade=t=in:d=0.008,"
            "areverse,"
            "afade=t=in:d=0.008,"
            f"aresample={SAMPLE_RATE},aformat=sample_fmts=s16p"
        )
    return (
        f"volume={gain_db:.2f}dB,"
        "afade=t=in:d=0.008,"
        "areverse,"
        "afade=t=in:d=0.008,"
        "areverse,"
        f"aresample={SAMPLE_RATE},aformat=sample_fmts=s16p"
    )


def encode_mp3(
    ffmpeg_bin: str,
    wav_bytes: bytes,
    gain_db: float,
    out_path: Path,
) -> tuple[int, bool, list[str]]:
    tmp_path = out_path.with_suffix(".mp3.tmp")
    errors: list[str] = []

    def run_ffmpeg(use_trim: bool) -> int:
        filt = build_apre_filter(gain_db, use_trim=use_trim)
        cmd = [
            ffmpeg_bin,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            "-",
            "-af",
            filt,
            "-ac",
            "1",
            "-ar",
            str(SAMPLE_RATE),
            "-b:a",
            MP3_BITRATE,
            "-f",
            "mp3",
            str(tmp_path),
        ]
        proc = subprocess.run(cmd, input=wav_bytes, capture_output=True)
        if proc.returncode != 0:
            err = proc.stderr.decode("utf-8", errors="replace").strip()
            errors.append(f"encode(trim={use_trim}) {out_path.name} rc={proc.returncode}: {err}")
            return 0
        return tmp_path.stat().st_size if tmp_path.exists() else 0

    try:
        used_fallback = False
        size = run_ffmpeg(use_trim=True)
        if size < MIN_CLIP_BYTES:
            # Very short single-kana clips can over-trim; fall back cleanly.
            used_fallback = True
            size = run_ffmpeg(use_trim=False)
        if size < MIN_CLIP_BYTES:
            raise RuntimeError(
                f"Encoded MP3 too small ({size} bytes) for {out_path.name}: {'; '.join(errors)}"
            )
        tmp_path.replace(out_path)
        return size, used_fallback, errors
    finally:
        if tmp_path.exists():
            try:
                tmp_path.unlink()
            except OSError:
                pass


def resolve_voicevox_query(
    base_url: str,
    voice_id: str,
    speaker_id: int,
    entry: LexiconEntry,
) -> tuple[dict, bool, ReadingMismatch | None]:
    bare_text = SPEAK_TEXT_OVERRIDES.get(entry.kana, entry.kana)
    if entry.kanji and entry.kana not in SPEAK_TEXT_OVERRIDES:
        kanji_query = fetch_audio_query(base_url, entry.kanji, speaker_id)
        expected_norm = normalize_reading(entry.kana)
        actual_raw = extract_query_reading(kanji_query)
        actual_norm = normalize_reading(actual_raw)
        if readings_match(expected_norm, actual_norm, is_phrase=entry.is_phrase):
            return kanji_query, True, None
        mismatch = ReadingMismatch(
            voice_id=voice_id,
            kana=entry.kana,
            kanji=entry.kanji,
            expected_norm=expected_norm,
            actual_raw=actual_raw,
            actual_norm=actual_norm,
        )
        kana_query = fetch_audio_query(base_url, bare_text, speaker_id)
        return kana_query, False, mismatch

    kana_query = fetch_audio_query(base_url, bare_text, speaker_id)
    return kana_query, False, None


def generate_one(
    base_url: str,
    ffmpeg_bin: str,
    out_dir: Path,
    voice: dict,
    entry: LexiconEntry,
    clip_hash: str,
    speed_scale: float,
    resume: bool,
) -> ClipResult:
    out_path = out_dir / voice["id"] / f"{clip_hash}.mp3"
    if resume and out_path.exists() and out_path.stat().st_size >= MIN_CLIP_BYTES:
        return ClipResult(
            voice_id=voice["id"],
            clip_hash=clip_hash,
            size=out_path.stat().st_size,
            skipped=True,
            used_kanji=False,
            used_untrimmed_fallback=False,
            retries=0,
            mismatch=None,
            ffmpeg_errors=(),
        )

    last_err: Exception | None = None
    for attempt in range(3):
        try:
            query, used_kanji, mismatch = resolve_voicevox_query(
                base_url, voice["id"], voice["speaker_id"], entry
            )
            wav = synthesize_from_query(base_url, query, voice["speaker_id"], speed_scale)
            gain_db, gain_errs = compute_gain_db(ffmpeg_bin, wav)
            size, used_fallback, enc_errs = encode_mp3(ffmpeg_bin, wav, gain_db, out_path)
            return ClipResult(
                voice_id=voice["id"],
                clip_hash=clip_hash,
                size=size,
                skipped=False,
                used_kanji=used_kanji,
                used_untrimmed_fallback=used_fallback,
                retries=attempt,
                mismatch=mismatch,
                ffmpeg_errors=tuple(gain_errs + enc_errs),
            )
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            time.sleep(0.25 * (attempt + 1))

    raise RuntimeError(
        f"Failed synthesizing voice={voice['id']} kana={entry.kana!r} hash={clip_hash}: {last_err}"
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

    entries, counts = collect_lexicon_entries(args.lexicon)
    hash_to_key: dict[str, str] = {}
    entry_hashes: list[tuple[LexiconEntry, str]] = []
    for entry in entries:
        h = fnv1a64_hex(entry.kana)
        if h in hash_to_key and hash_to_key[h] != entry.kana:
            raise RuntimeError(f"FNV-1a hash collision: {hash_to_key[h]!r} vs {entry.kana!r}")
        hash_to_key[h] = entry.kana
        entry_hashes.append((entry, h))

    for voice in VOICES:
        (args.out_dir / voice["id"]).mkdir(parents=True, exist_ok=True)

    total_jobs = len(entry_hashes) * len(VOICES)
    print(
        f"VOICEVOX v{vv_ver} @ {args.voicevox_url} | "
        f"units={counts['units']} hira={counts['hira_words']} (kanji={counts['hira_with_kanji']}) "
        f"kata={counts['kata_words']} phrases={counts['phrases']} (kanji={counts['phrases_with_kanji']}) "
        f"unique={counts['total_unique']} | "
        f"voices={len(VOICES)} | total_clips={total_jobs} | pipeline=Apre ({MP3_BITRATE} CBR)"
    )

    t0 = time.monotonic()
    completed = 0
    skipped = 0
    used_kanji = 0
    used_kana = 0
    untrimmed_fallbacks = 0
    total_retries = 0
    failures: list[str] = []
    mismatches: list[ReadingMismatch] = []
    ffmpeg_errors: list[str] = []
    sizes: list[int] = []

    jobs = [(voice, entry, clip_hash) for voice in VOICES for entry, clip_hash in entry_hashes]
    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futs = [
            pool.submit(
                generate_one,
                args.voicevox_url,
                args.ffmpeg,
                args.out_dir,
                voice,
                entry,
                clip_hash,
                args.speed,
                args.resume,
            )
            for voice, entry, clip_hash in jobs
        ]
        for fut in concurrent.futures.as_completed(futs):
            try:
                res = fut.result()
                completed += 1
                if res.skipped:
                    skipped += 1
                else:
                    if res.used_kanji:
                        used_kanji += 1
                    else:
                        used_kana += 1
                if res.used_untrimmed_fallback:
                    untrimmed_fallbacks += 1
                total_retries += res.retries
                if res.mismatch is not None:
                    mismatches.append(res.mismatch)
                if res.ffmpeg_errors:
                    ffmpeg_errors.extend(res.ffmpeg_errors)
                sizes.append(res.size)
            except Exception as exc:  # noqa: BLE001
                failures.append(str(exc))
                print(f"FAIL: {exc}", file=sys.stderr)

            if completed % 250 == 0 or completed + len(failures) == total_jobs:
                elapsed = time.monotonic() - t0
                rate = completed / elapsed if elapsed > 0 else 0.0
                print(
                    f"  progress: {completed}/{total_jobs} "
                    f"(skipped={skipped}, kanji={used_kanji}, kana={used_kana}, "
                    f"fallback={len(mismatches)}, failed={len(failures)}, {rate:.1f} clips/s)",
                    flush=True,
                )

    if failures:
        print(f"error: {len(failures)} clips failed to generate", file=sys.stderr)
        return 1

    # Full post-run audit across both voices (and check for unexpected stale files)
    expected_names = {f"{h}.mp3" for h in hash_to_key}
    tiny_files: list[str] = []
    stale_files: list[str] = []
    total_bytes = 0
    for voice in VOICES:
        vdir = args.out_dir / voice["id"]
        for child in sorted(vdir.iterdir()):
            if child.name not in expected_names:
                stale_files.append(f"{voice['id']}/{child.name}")
        for entry, clip_hash in entry_hashes:
            p = vdir / f"{clip_hash}.mp3"
            if not p.exists():
                tiny_files.append(f"{voice['id']}/{clip_hash}.mp3 ({entry.kana}): missing")
                continue
            sz = p.stat().st_size
            total_bytes += sz
            if sz < MIN_CLIP_BYTES:
                tiny_files.append(f"{voice['id']}/{clip_hash}.mp3 ({entry.kana}): {sz}B")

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
        f"| kanji={used_kanji} kana={used_kana} skipped={skipped} "
        f"| untrimmed_fallback={untrimmed_fallbacks} retries={total_retries} "
        f"ffmpeg_errors={len(ffmpeg_errors)}"
    )
    print(
        f"size: min={min_sz}B avg={avg_sz:.0f}B max={max_sz}B "
        f"| total={total_bytes / (1024 * 1024):.2f} MiB ({total_bytes} bytes)"
    )

    if mismatches:
        # Group by (kana, kanji, actual_raw) preserving sorted order.
        grouped: dict[tuple[str, str, str, str, str], list[str]] = {}
        for mm in sorted(mismatches, key=lambda m: (m.kana, m.kanji, m.voice_id)):
            key = (mm.kana, mm.kanji, mm.expected_norm, mm.actual_raw, mm.actual_norm)
            grouped.setdefault(key, []).append(mm.voice_id)
        print(f"reading_mismatches ({len(grouped)} unique words, {len(mismatches)} clip fallbacks to bare kana):")
        for (kana, kanji, exp_norm, act_raw, act_norm), vids in grouped.items():
            print(
                f"  - {kana} ({kanji}): expected={exp_norm} got={act_raw} ({act_norm}) "
                f"voices={','.join(sorted(vids))}"
            )
    else:
        print("reading_mismatches: 0")

    if ffmpeg_errors:
        print(f"ffmpeg_errors ({len(ffmpeg_errors)}):")
        for err in ffmpeg_errors[:40]:
            print(f"  - {err}")

    if stale_files:
        print(f"stale_files ({len(stale_files)}):")
        for sf in stale_files[:40]:
            print(f"  - {sf}")
    else:
        print("stale_files: 0")

    print(f"wrote {manifest_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
