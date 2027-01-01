# Changelog

All notable changes to ChiRen (知練) are documented in this file. The project follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) conventions.

> **Pre-Alpha Note:** ChiRen is built on **Blood `v0.0.30` (pre-alpha)**. Toolchain upgrades before Blood 1.0 may require source compatibility updates.

## [Unreleased]

### Changed
- **Kanji branding update (`血練` → `知練`):** updated displayed kanji to `知練` (*chi* = knowledge, *ren* = training, "honing knowledge") across the in-app hanko header, hero banner, OG card, promo video/GIF, screenshots, docs, and macOS bundle while keeping the hiragana `ち` app icon and Blood-language theme/tagline intact (`chiren-v19`).
- **Blood toolchain upgrade (`v0.0.28` → `v0.0.30`):** refreshed `package.lock`, added required `allow_ffi: true` on `ui.web` in `web/package.blood`, updated CI/Pages/Release pins and SHA-256 verification, and bumped `web/sw.js` (`chiren-v18`). Zero-import `web/surface.wasm` shrunk from `1,289,417` B raw / `514,607` B gzip to `1,263,673` B raw (`-2.00%`) / `506,277` B gzip (`-1.62%`).
- **Blood `v0.0.30` feature adoption & cleanup:** sealed 22 invariant-bearing `chiren_core` structs with `@sealed`; removed 4 dead definitions (`day_index`, `day_end_ts`, `SEED_SIZE`, `kana_font_name`); simplified `unit_example_words` and `list_readable_phrases` sorting with `Vec.sorted_by_key`; added structured `std.Log` telemetry on host/lifecycle boundaries (with `std.Log.Sim` test coverage and `std.Log.Null` on zero-import WASM); upgraded tests to `std.test.{assert_ne, assert_close, assert_contains}` (`43/43` passing); renamed `bench_unlock_convergence_916` → `bench_unlock_convergence` (guard `260`) and refreshed `README.md` benchmarks for the full `1,975`-word curriculum; aligned `blood pkg fetch` doc snippets with CI; and bumped `web/sw.js` (`chiren-v19`). `web/surface.wasm` is `1,262,647` B raw / `508,070` B gzip (`0` imports).

### Added
- **GitHub Pages Guide & Download Hub** (`docs/guide/index.html`, staged at `/guide/` and `/docs/guide/`) in Obsidian Dark / Bone-Washi Light design.
- **Project Wiki** (`docs/wiki/`): Home, How ChiRen Works, Study Guide (Best Results), Install & Offline Setup, Architecture & Blood, and Audio/Privacy/Licensing.
- **Open-source community files:** `CODE_OF_CONDUCT.md`, `SECURITY.md`, `CHANGELOG.md`, PR template, and structured GitHub Issue templates (bug report, feature request, clean-room lexicon suggestion).
- **macOS Desktop bundled audio state:** Settings → Offline Audio now displays *"Bundled locally · all VOICEVOX MP3 clips ready offline"* instead of a non-functional web download control.
- **Offline audio download resilience:** retries with backoff for transient HTTP `429`/`5xx` errors and deduplicated `cache.put()` checks in `web/app.js`.
- **iOS Safari offline audio playback:** `206 Partial Content` range-request synthesis in `web/sw.js` (`chiren-v15`).

### Fixed
- **GitHub Pages deployment blocker:** staged `web/audio-compare.js` and `web/favicon.ico` in `.github/workflows/pages.yml` and added `node --check web/audio-compare.js` to `.github/workflows/ci.yml`.
- **Stale metadata & credits:** updated `web/index.html` OG/Twitter descriptions to `1,975 real words, 60 bridging phrases`; aligned in-app credit to `VOICEVOX:春日部つむぎ · VOICEVOX:玄野武宏`.
- **Zero lint findings:** removed needless `.clone()` in `core/verify_tests.blood`.

## [0.2.0] — Kana Combos, Bridging Phrases, Offline Pack & Pitch Compare

### Added
- Expanded clean-room curriculum from `916` to **`1,975` real words** (`1,123` Hiragana + `852` Katakana), **`234` kana units** (`+49` modern Katakana yōon & small-vowel combos including `ティ`, `ディ`, `デュ`, `シェ`, `ジェ`, `チェ`, `ウィ`, `ウォ`, `ヴァ–ヴォ`, `ツァ–ツォ`, `クァ–クォ`, `グァ`, `フュ`, `テュ`, `ヴ`), and **`60` bridging phrases** (`PHRASES_TSV`).
- **Spiral reinforcement** reserving up to `4` non-review slots for newly unlocked + previously learned kana.
- **Progressive word-length scaling** (`2–3` → `3–5` → `5–8+` mora) with `mora >= 7` `.KanaBuild` guard.
- **Non-graded `PhraseBridge` card** (unlocks at `15+` Hiragana) and **Word Bank `Phrases` filter** (`12+` Hiragana).
- **One-tap Offline Audio download** in Settings (`chiren-audio-v2`), caching `2,269` clips per voice (`4,538` total, `18.5 MiB` at `48 kbps`).
- **Optional voice recording, A/B playback (`You → Native`), and local pitch/waveform compare** (`web/audio-compare.js`, RAM only).
- Full-bleed crimson lacquer hiragana `ち` app icon set.

## [0.1.0] — Initial Blood Release

### Added
- Pure-Blood `chiren_core` engine (`caps: []`) with FSRS-6 scheduling, yield-based non-gojūon unlocking, same-start real-word distractors, 5-font rotation, `pkg/verify` properties & BFS model checking, and `blood bench`.
- Shared `chiren_ui` targeting both **0-import WASM32 PWA** and **native macOS Metal/CoreText `.app`**.
- Pre-generated 2-voice VOICEVOX audio pack (`春日部つむぎ` and `玄野武宏`), Audio Repeat mode, Quiet Mode, Kanji-after-answer setting, and portable JSON backup export/import.
