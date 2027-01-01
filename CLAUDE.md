# ChiRen (知練) — Engineering Guide

Audio-first Japanese Hiragana & Katakana real-word trainer written in **[Blood](https://github.com/anomalyco/blood) `v0.0.30` (pre-alpha)** and Blood UI (`pkg/ui`). One shared codebase compiles to both a **zero-import WebAssembly PWA** and a **native macOS Metal / CoreText `.app` bundle**, with zero backend, zero accounts, and 100% same-origin/local offline audio.

> **Pre-Alpha Toolchain Note:** Blood `v0.0.30` is pre-alpha. Syntax, standard library APIs, `pkg/ui`, `pkg/verify`, and compiler flags may change before Blood 1.0. Keep `package.lock` and the pinned Blood version intact unless explicitly upgrading the toolchain.

---

## Non-Negotiable Learning Rules

Every change must preserve these five pedagogy invariants (verified by `core/verify_tests.blood`):

1. **Never teach or display kana in gojūon row order** (`か き く け こ`) — not in unlock order, drills, word lists, or mastery maps.
2. **Never build a single-kana quiz.** Single kana appear only in the brief, ungraded `KanaMeet` warm-up paired with 3 real words (Start / Middle / End positions).
3. **Real words from Lesson 1.** Each unlock maximizes newly readable real-word yield (with row and visual-confusable clash penalties).
4. **Defeat guessing.** Multiple-choice distractors are real readable words sharing the target's starting kana and differing in the middle or end. Options shuffle, 5 Japanese fonts rotate, and `"None of these"` activates once the pool reaches 18+ words.
5. **Clean-room & local-first.** All vocabulary in `core/lexicon.blood` (`1,975` words + `260` graded 4-rung Ladder phrases) is original, everyday modern Japanese — never copy Kanjium, JMdict, or proprietary corpora. Core learning never requires cloud API keys or backend services.

---

## Architecture & Package Map

| Path | Package / Role |
| --- | --- |
| `core/` | `chiren_core` — Pure Blood (`caps: []`) engine: `types`, `lexicon`, `ladder` (4-rung bunsetsu/particle renderer), `srs` (FSRS-6 + `flash_exposure_ms`), `unlock` (yield planner & empirical Bayes fluency), `distractors`, `session` (reading-first composer + Speed Rush), `codec`, `bench`, `verify_tests`. |
| `ui/` | `chiren_ui` — Platform-neutral Blood `pkg/ui` screens & reducer: `theme` (Instrument Dark/Light), `model`, `view`, `words` (`All \| Hira \| Kata \| Weak \| Phrases`), `constellation`, `ui_tests`. |
| `web/` | `chiren_web` — Zero-import WASM32 cdylib (`frame.blood`), JS host bridge (`app.js`, `audio-compare.js`, `host/*`), Service Worker (`sw.js`), PWA manifest, icons, and pre-generated 2-voice VOICEVOX MP3 pack (`web/audio/`). |
| `desktop/` | `chiren_desktop` — Native macOS `AppKit + Metal + CoreText` shell (`main.blood`) reusing `chiren_ui` directly, playing bundled MP3s via `afplay` with `say -v Kyoko` fallback. |
| `docs/guide/` | Standalone responsive GitHub Pages Guide & Download Hub (`docs/guide/index.html`). |
| `docs/wiki/` | Source-of-truth Wiki pages synced automatically to GitHub Wiki by `.github/workflows/wiki-sync.yml`. |
| `scripts/` | Build (`build-web.sh`, `build-desktop.sh`, `bundle-macos-app.sh`), local dev server (`serve-web.py`), and offline audio generator (`gen-audio.py`). |
| `.github/` | CI, Pages deploy, CodeQL, OpenSSF Scorecard, Dependabot, link check, tag-driven releases, wiki sync, issue/PR templates, and `CODEOWNERS`. |

---

## Key Engineering Invariants

- **Zero WASM imports:** `chiren_core` declares `caps: []`, and CI + Pages + Release workflows verify `web/surface.wasm` has `0` WASM import entries.
- **Forward-safe state persistence (`core/codec.blood`):** `STATE_VERSION` stays `1`; `try_decode_state` cascades current → `LegacyLearnerStateV4` → `V3` → `V2` → `V1` and validates `unlock_order` and settings bounds via `sanitize_state`. Keep new `LearnerState` / `Settings` fields backward-compatible with legacy decoders and defaults.
- **Ladder & bridging phrase isolation:** `PHRASES_TSV` (`260` phrases with 8th `chunks` column using `|` bunsetsu and `*` particle markers) parses into `Lexicon.phrases` (separate from `lex.words`). Particle `を` stays out of `UNITS_TSV` so it never enters single-word distractor pools or phantom `UnitState` entries. `Exercise.LadderRung` and `Exercise.PhraseBridge` never mutate `cards`, `attempts`, `units`, or `streak_days` (`LadderRung` updates only `ladder_clears` and gentle `ms_per_mora`).
- **Reading-first autoplay invariant:** `FlashPick`, `SilentRead`, `SpeakCheck`, `LadderRung`, and `PhraseBridge` NEVER autoplay audio on entry; `AudioPick`, `KanaBuild`, and `KanaMeet` autoplay. Native `ui.Cmds.after(std.time.millis(...))` drives `FlashHide`, `RushTick`, and `RushNext` identically on WebAssembly and macOS Desktop.
- **Host action ↔ event protocol (`web/app.js` ↔ `ui/model.blood` ↔ `desktop/main.blood`):**
  - Actions drained synchronously via `take_host_actions` so audio starts inside the user-gesture stack: `speak:<tenths>:<kana>`, `speak_stop`, `voice_mode:<0..3>`, `audio_repeat:<0..2>`, `preload:<tab-joined>`, `sfx:<kind>`, `save:<json>`, `export_state:<json>`, `import_state`, `theme:<light|dark>`, `listen_start`/`listen_stop`, `rec_*`, `audio_pack_download|cancel|clear|status`.
  - Async events sent back via `push_host_event`: `audio_pack:<state>|<done>|<total>|<bytes>|<scope>` (`idle|downloading|ready|bundled|error|unavailable`, `v0|v1|all`), `rec_*`, `import_json:<json>`, `telemetry:...`.
  - `desktop/main.blood` reports `audio_pack:bundled|0|0|0|all` because all MP3s ship locally inside `ChiRen.app/Contents/Resources/audio`.
- **Offline audio & iOS compatibility:**
  - Runtime audio is **100% same-origin static files** (`./audio/{v0,v1}/<fnv1a64>.mp3`) into Cache Storage `chiren-audio-v2`. Zero runtime calls to `localhost` or external audio servers.
  - `web/sw.js` synthesizes `206 Partial Content` responses for iOS Safari `<audio>` range probes on cached MP3s.
  - Pitch / Waveform Compare (`web/audio-compare.js`) keeps mic recordings strictly in RAM (`Blob` URL).
- **Attribution & licensing:** Retain exact VOICEVOX speaker credits (**`VOICEVOX:春日部つむぎ`** and **`VOICEVOX:玄野武宏`**) in `README.md`, `THIRD_PARTY_NOTICES.md`, `web/audio/manifest.json`, and `ui/view.blood`.

---

## Verification & Build Commands

```sh
export PATH="$HOME/.blood/bin:$PATH"

# Full Blood quality gate (0 errors, 0 lint findings, 0 dead defs, 43/43 tests)
blood pkg fetch
blood pkg graph --json > /dev/null
blood check && blood lint && blood lint --dead && blood test

# Microbenchmarks (-O3)
blood bench --samples 3 --warmup-ms 20 --min-ms 10

# Web JS, manifest, workflow YAML, and shell validation
node --check web/app.js web/audio-compare.js web/sw.js web/host/host.js
jq . web/manifest.json > /dev/null && jq . web/audio/manifest.json > /dev/null
bash -n scripts/build-web.sh scripts/build-desktop.sh scripts/bundle-macos-app.sh

# Build artifacts (gitignored)
./scripts/build-web.sh                # web/surface.wasm (requires llvm@22 + lld@22 for --release LTO)
./scripts/build-desktop.sh            # dist/chiren (macOS arm64)
./scripts/bundle-macos-app.sh         # dist/ChiRen.app (~36 MB, includes 4,926 MP3s)

# Local preview server
python3 scripts/serve-web.py          # http://127.0.0.1:4173

# Regenerate new VOICEVOX audio clips after lexicon edits (requires local VOICEVOX :50021 + ffmpeg)
python3 scripts/gen-audio.py --resume
```

---

## Conventions

- **Bump `CACHE_VERSION` in `web/sw.js`** whenever `surface.wasm`, `app.js`, `audio-compare.js`, `index.html`, or `host/*` changes. Add any new `web/` file to both `PRECACHE` in `web/sw.js` and `.github/workflows/pages.yml` (plus `.github/workflows/release.yml`).
- **Keep `web/audio/` and `web/surface.wasm` accurate:** commit regenerated `web/audio/` clips + `manifest.json`; never commit `dist/`, `web/surface.wasm`, or `.env`.
- **Commit hygiene:** plain imperative commit subjects, small focused commits, never `--no-verify`, never add AI `Co-Authored-By:` trailers.
