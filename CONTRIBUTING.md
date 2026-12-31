# Contributing to ChiRen (血練)

Thank you for your interest in improving ChiRen! ChiRen is an MIT-licensed, local-first Japanese Hiragana & Katakana real-word trainer written in [Blood](https://github.com/anomalyco/blood) (`v0.0.28`) and Blood UI (`pkg/ui`), compiling from one shared codebase to both a zero-import WebAssembly PWA and a native macOS Metal/CoreText desktop app.

---

## Non-Negotiable Learning Rules

Every pull request must preserve ChiRen's five core pedagogy invariants (verified automatically by `core/verify_tests.blood`):

1. **Never teach or display kana in gojūon row order** (`か き く け こ`) — not in unlock order, drills, word lists, or mastery maps.
2. **Never build a single-kana quiz.** A lone kana may appear only in the brief, ungraded `KanaMeet` warm-up immediately paired with 3 real words.
3. **Real words from Lesson 1.** Every unlock step chooses the next kana by unlock yield across clean-room real Japanese words.
4. **Defeat guessing.** Multiple-choice distractors must be real readable words sharing the target's starting kana and differing in the middle or end. Rotate fonts and option positions.
5. **Clean-room & local-first.** All vocabulary in `core/lexicon.blood` must be original, standard everyday Japanese vocabulary (no proprietary dictionary dumps or copyrighted corpora). Never require cloud API keys or backend services for core learning.

---

## Development Setup

### Prerequisites

- **Blood `v0.0.28`**:
  ```sh
  curl -fsSL https://blood-lang.org/install.sh | sh
  export PATH="$HOME/.blood/bin:$PATH"
  blood --version
  ```
- **For WebAssembly builds** (`web/surface.wasm`):
  - **macOS**: `brew install llvm@22 lld@22` (matching LLVM/LLD majors unlock compact `--release --opt z` LTO builds).
  - **Linux (Ubuntu 24.04+)**: `sudo apt-get install -y clang lld`.
- **For macOS native desktop builds** (`dist/chiren` / `dist/ChiRen.app`): Xcode Command Line Tools (`clang` 16+), plus optional `librsvg` (`brew install librsvg`) for SVG icon rasterization.

### Workspace Structure

- `core/` (`chiren_core`) — Pure Blood learning engine (`caps: []`), FSRS-6 scheduler, yield-based unlock planner, same-start distractors, `pkg/verify` properties & model check, and `blood bench` suite.
- `ui/` (`chiren_ui`) — Platform-neutral Blood `pkg/ui` screens, Instrument Light & Dark themes, Archimedean spiral Constellation, and headless `ui.FakeShell` tests.
- `web/` (`chiren_web`) — Zero-import WASM32 cdylib (`frame.blood`), JS host bridge (`app.js`, `host/*`), offline Service Worker (`sw.js`), PWA manifest, icons, and pre-generated 2-voice VOICEVOX MP3 audio pack (`web/audio/`).
- `desktop/` (`chiren_desktop`) — Native macOS Metal/CoreText app (`ui.app.run`) sharing `chiren_ui` directly.
- `scripts/` — Build, bundling, local static serving, and audio generation helpers.

---

## Verification Checklist Before Opening a PR

Run the full Blood quality gate from the repository root:

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood pkg fetch --frozen
blood check
blood lint
blood test
blood bench --samples 3 --warmup-ms 20 --min-ms 10
./scripts/build-web.sh
```

If you changed any web JS, manifest, or shell scripts, also validate them:

```sh
node --check web/app.js web/sw.js web/host/host.js
jq . web/manifest.json > /dev/null
bash -n scripts/build-web.sh scripts/build-desktop.sh scripts/bundle-macos-app.sh
```

If you edited `web/surface.wasm`, `web/app.js`, `web/index.html`, or `web/host/*`, bump `CACHE_VERSION` in `web/sw.js` so installed PWAs surface the `"Update ready · Reload"` toast cleanly.

### Editing the Lexicon or Audio Pack

- Keep `core/lexicon.blood` 100% clean-room (standard everyday Hiragana/Katakana words, concise English glosses).
- Every new word must have `>= 2` mora and pass all `core/verify_tests.blood` invariants (including 100% unlock convergence and same-start pickability).
- If you add words or kana units, regenerate missing clips with a local [VOICEVOX Engine](https://github.com/VOICEVOX/voicevox_engine) and `ffmpeg`:
  ```sh
  python3 scripts/gen-audio.py --resume
  ```
- Retain VOICEVOX speaker credits (`VOICEVOX:春日部つむぎ` and `VOICEVOX:玄野武宏`) in `README.md`, `THIRD_PARTY_NOTICES.md`, `web/audio/manifest.json`, and in-app credits.

---

## License

By contributing to ChiRen, you agree that your contributions will be licensed under the [MIT License](./LICENSE).
