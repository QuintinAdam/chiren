# ChiRen (血練)

**Audio-first Japanese Hiragana & Katakana real-word trainer built in [Blood](https://github.com/anomalyco/blood) (`v0.0.28`) and Blood UI — compiling from one shared codebase to both an offline, phone-installable WebAssembly PWA and a native macOS Metal/CoreText desktop app.**

---

## Why ChiRen Exists

Most kana apps drill single characters in gojūon row order (`か き く け こ`). Learners quickly memorize chart position instead of recognizing kana inside real words, and guess multi-choice answers from the first character alone.

ChiRen enforces five non-negotiable learning principles — verified automatically by Blood's `pkg/verify` property tests and state-machine model checker:

1. **Never teach or display kana in gojūon row order** — not in unlock order, drills, lists, or mastery maps. Your mastery progress is plotted as an **Archimedean spiral Constellation** in exact unlock order.
2. **Never build a single-kana quiz.** A lone kana appears *only* in a brief `KanaMeet` warm-up right after unlocking it, immediately paired with 3 real words showing it in initial, medial, and final positions.
3. **Real words from Lesson 1.** You start with a 5-kana non-gojūon Hiragana seed (`あ・い・か・し・た`) that immediately unlocks **23 real Japanese words**. Every subsequent kana is chosen by **unlock yield** (how many newly readable real words it unlocks, minus row/confusable clashes) across a clean-room **916-word** Hiragana (643) + Katakana (273) curriculum.
4. **Defeat guessing.** Every multiple-choice distractor is a **real readable word sharing the target's starting kana**, differing in the middle or end. Option order rotates, Japanese fonts rotate across 5 styles (`Noto Sans JP`, `Noto Serif JP`, `Klee One`, `Zen Maru Gothic`, `Yomogi`) so prompt and options use different typefaces, and `"None of these"` appears once your readable pool grows.
5. **100% local-first neural audio & speaking loop.** No cloud API keys or backend required:
   - **Pre-generated 2-voice VOICEVOX audio pack**: Every one of the 916 words and 185 kana units ships with crisp, compact neural MP3 clips in **two distinct voices** (`VOICEVOX:春日部つむぎ` female and `VOICEVOX:玄野武宏` male), automatically alternating/shuffling voices on playback and cached on-demand for offline use.
   - **Automatic TTS fallback**: If an audio clip is unavailable or fails to play, the PWA falls back seamlessly to the browser's local Web Speech API (`ja-JP`), and the macOS desktop app falls back to built-in `say -v Kyoko`.
   - **Focused Kana-Reading Drill Loop** (no English-meaning or vocabulary-translation quizzes; English glosses appear only as non-tested context after answering or on `KanaMeet` examples):
     - **Meet (`KanaMeet`)**: Brief, ungraded warm-up when a new kana unlocks, immediately paired with 3 real words showing it at the start, middle, and end.
     - **Listen (`AudioPick`, ~2/3 of drills)**: Hear native-like Japanese audio → pick the written kana word from real same-start distractors in rotated fonts.
     - **Speak Aloud (`SpeakCheck`, ~1/3 of drills)**: Read the written kana word in a rotated font → speak it aloud → tap **"I spoke it — Check audio"** (or optional browser mic) → hear VOICEVOX audio and self-grade **Missed / Almost / Got it**, feeding directly into **FSRS-6**.

---

## Architecture

One pure-Blood learning engine and one shared Blood UI drive **two native targets** with zero duplicated UI or pedagogy logic:

```
                   ┌──────────────────────────────────────────┐
                   │   chiren_core  (pure Blood, caps: [])    │
                   │  • 916-word clean-room Hira+Kata lexicon │
                   │  • FSRS-6 (21-param) + daily review cap  │
                   │  • Yield-based non-gojūon unlock planner │
                   │  • Same-start real-word distractors      │
                   │  • pkg/verify property + model checks    │
                   └────────────────────┬─────────────────────┘
                                        │
                   ┌────────────────────▼─────────────────────┐
                   │   chiren_ui  (shared Blood `pkg/ui`)     │
                   │  • Instrument Light & Dark themes        │
                   │  • Home, KanaMeet, Drills, SpeakCheck    │
                   │  • Calm unit-by-unit DiffWord miss UI    │
                   │  • Archimedean spiral Constellation      │
                   │  • Headless `ui.FakeShell` UI tests      │
                   └──────────┬────────────────────┬──────────┘
                              │                    │
         ┌────────────────────▼────┐      ┌────────▼────────────────────┐
         │  chiren_web (`ui.web`)  │      │ chiren_desktop (`ui.app`)   │
         │  • 0-import WASM32      │      │ • Native macOS arm64 binary │
         │    (~397 KB gzipped)    │      │   (AppKit/Metal/CoreText)   │
         │  • WebGPU / Canvas 2D   │      │ • VOICEVOX MP3 (`afplay`)   │
         │  • VOICEVOX 2-voice MP3 │      │   + macOS `say` fallback    │
         │    + Web Speech fallback│      │ • Local JSON state file     │
         │  • Web Audio SFX + SW   │      └─────────────────────────────┘
         └─────────────────────────┘
```

### Workspace Layout

```text
chiren/
├── workspace.blood          # Blood workspace: core, ui, desktop, web
├── core/                    # chiren_core (pure Blood engine + verify tests)
├── ui/                      # chiren_ui (shared Blood UI + FakeShell tests)
├── desktop/                 # chiren_desktop (native macOS Metal/CoreText app)
├── web/                     # chiren_web (ui.web WASM cdylib + offline PWA)
│   ├── package.blood        # WASM cdylib manifest (0 imports)
│   ├── frame.blood          # ui.web.Surface + host action/state exports
│   ├── index.html           # Mobile-first PWA shell
│   ├── app.js               # VOICEVOX MP3 player + Web Speech fallback, SFX, localStorage
│   ├── audio/               # Pre-generated 2-voice VOICEVOX MP3 pack + manifest.json
│   ├── manifest.json        # Android/Chrome standalone PWA manifest
│   ├── sw.js                # Cache-first offline Service Worker + runtime audio cache
│   ├── host/                # Vendored & CJK-enhanced Blood ui.web JS host
│   └── icons/               # Vermilion hanko seal SVG + PNG (192/512/maskable)
└── scripts/
    ├── build-web.sh         # Builds web/surface.wasm (auto release LTO / dev)
    ├── build-desktop.sh     # Builds dist/chiren (macOS arm64)
    ├── gen-audio.py         # Regenerates 2-voice VOICEVOX MP3 audio pack via local engine
    └── serve-web.py         # Local static server (127.0.0.1:4173)
```

---

## Quick Start

### Prerequisites

- **[Blood `v0.0.28`](https://github.com/anomalyco/blood)** on `PATH` (`export PATH="$HOME/.blood/bin:$PATH"`).
- **For WebAssembly builds** on macOS: Homebrew `llvm@22` + `lld@22` for compact `--release --opt z` LTO builds (`brew install llvm@22 lld@22`). If `lld@22` is not installed, `scripts/build-web.sh` falls back automatically to `wasm-ld` in `--dev` mode.
- **For macOS native desktop builds**: Xcode Command Line Tools (`clang` 16+).

### 1. Check, Lint & Run Tests (Unit + Property + Model Checking + Headless UI)

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood pkg lock
blood check
blood lint
blood test
```

### 2. Build & Run the Offline PWA Locally

```sh
./scripts/build-web.sh
python3 scripts/serve-web.py
# Open http://127.0.0.1:4173
```

Override the port with `PORT=8080 python3 scripts/serve-web.py`.

### 3. Install on an Android Phone (Pixel / Chrome PWA)

Because ChiRen is a **100% static, zero-backend PWA**:
- Serve `web/` over **HTTPS** (e.g., **GitHub Pages**, Cloudflare Pages, or Tailscale Serve on your local network).
- Open it in **Android Chrome** (e.g., Pixel 10 Pro XL) and tap **Install** (or Chrome's *Add to Home screen*).
- ChiRen caches `surface.wasm`, JS host modules, `audio/manifest.json`, and icons upfront via `web/sw.js`, and lazily caches each VOICEVOX MP3 clip into `chiren-audio-v1` on first playback — keeping initial install fast while every word you hear works **fully offline** (with automatic fallback to your phone's local Google `ja-JP` Web Speech API if an uncached clip is played offline).

### 4. Deploy to GitHub Pages

Build `web/surface.wasm` via `./scripts/build-web.sh` and publish the `web/` directory directly to GitHub Pages (every path in `index.html`, `manifest.json`, and `sw.js` is relative `./`, so subpath deploys like `https://<user>.github.io/chiren/` work out of the box).

### 5. Build & Run the Native macOS Desktop App

```sh
./scripts/build-desktop.sh
./dist/chiren
```

Progress is persisted locally at `~/.local/share/chiren/state.json`. Spoken audio plays the pre-generated VOICEVOX MP3 pack via macOS `afplay` (alternating voices; override location with `CHIREN_AUDIO_DIR`), automatically falling back to macOS's built-in `say -v Kyoko` if the pack is absent.

### 6. Regenerating the Pre-Generated VOICEVOX Audio Pack

The repository ships with pre-generated 32 kbps mono 24 kHz MP3 clips under `web/audio/{v0,v1}/<fnv1a64>.mp3` plus `web/audio/manifest.json`, indexed by 64-bit FNV-1a hex over UTF-8 kana bytes.

To regenerate or extend the pack after editing `core/lexicon.blood` (requires a local [VOICEVOX Engine](https://github.com/VOICEVOX/voicevox_engine) on `http://127.0.0.1:50021` and `ffmpeg`):

```sh
python3 scripts/gen-audio.py --resume
```

---

## What Worked & What's Experimental in Blood `v0.0.28`

Notes for engineers exploring Blood:

- **Single-codebase Blood UI really works across macOS Metal + WebAssembly.** The exact same `chiren_ui.draw` / `chiren_ui.on` compiles cleanly into both a `2.3 MB` native arm64 macOS binary (`AppKit` + `Metal` + `CoreText`) and a **0-import** `wasm32-unknown-unknown` cdylib (`~971 KB` raw / `~397 KB` gzipped with `--release --opt z`, including the full 916-word lexicon, FSRS-6 engine, and retained-mode UI layout engine).
- **`pkg/verify` property tests & state-machine model checking are a standout.** Writing randomized properties for FSRS-6 monotonicity, daily review caps, distractor non-guessability, and unlock-graph convergence right beside the engine code caught subtle edge cases immediately and runs fast via `blood test`.
- **Zero-import WASM + synchronous host action draining keeps mobile audio clean.** Rather than fighting custom WASM host imports, `web/frame.blood` exports `take_host_actions`, `hydrate_state`, and `push_host_event` alongside `ui.web.Surface`. Draining actions synchronously inside `host.js`'s `send()` keeps `speechSynthesis.speak()` and Web Audio `AudioContext` inside Android Chrome's user-gesture call stack.
- **Release WASM LTO needs matching LLVM & LLD major versions.** Blood `v0.0.28` requires LTO (`--lto thin|full`) for `--release` WebAssembly builds. On macOS with Homebrew `llvm@22`, installing matching `brew install lld@22` unlocks compact `--release --opt z` LTO (~397 KB gzipped vs ~718 KB gzipped in `--dev`).
- **`ui.web` CJK measurement caveat & fix.** `ui.web.Surface` currently lays out text using `ui.OutlineText`, which approximates every Unicode scalar at ~0.54 em (good for Latin, narrow for full-width Japanese Kana at ~1.0 em). ChiRen's vendored `web/host/render.js` detects wide CJK/Kana runs, expands the Canvas 2D clip box to measured glyph ink width (clamped to container bounds), and maps `ui.FACE_USER + 0..6` to Instrument Serif + 5 rotating Japanese fonts.
- **Native Android (`pkg/ui/android`) is promising but heavy to package today.** Blood ships a full C23 Vulkan + `BloodView.java` + JNI Android host, but it requires Android SDK/NDK (API 28+), Gradle, and copying 6 C host sources into the app package. For instant, zero-store Android installation, the `ui.web` offline PWA is far lighter and works today on any phone.
- **Pre-alpha caveat.** Blood `v0.0.28` is pre-alpha with no backward-compatibility guarantees before 1.0.

---

## License & Data Provenance

- **Code & Curriculum**: [MIT License](./LICENSE).
- **Clean-room Lexicon**: All 916 Hiragana & Katakana words and English glosses in `core/lexicon.blood` are original, standard everyday Japanese vocabulary created specifically for ChiRen with zero proprietary dictionary data.
- **Pre-generated Audio Credits**: Synthesized offline with [VOICEVOX](https://voicevox.hiroshiba.jp/) using **VOICEVOX:春日部つむぎ** (`v0`, speaker 8) and **VOICEVOX:玄野武宏** (`v1`, speaker 11). Please retain these VOICEVOX speaker credits in any redistribution or deployment using the audio pack.
- **Vendored Web Host**: `web/host/*` is adapted from [`anomalyco/blood`](https://github.com/anomalyco/blood) (`v0.0.28`, `pkg/ui/web/js/`, MIT License) with CJK rendering, high-DPR mobile support, touch scrolling, and host-bridge extensions.
