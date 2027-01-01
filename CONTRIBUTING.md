# Contributing to ChiRen (血練)

Thank you for your interest in improving ChiRen! ChiRen is an MIT-licensed, local-first Japanese Hiragana & Katakana real-word trainer written in [Blood](https://github.com/anomalyco/blood) (`v0.0.30`, **pre-alpha**) and Blood UI (`pkg/ui`), compiling from one shared codebase to both a zero-import WebAssembly PWA and a native macOS Metal/CoreText desktop app.

> [!WARNING]
> **Pre-Alpha Blood Language Notice:** ChiRen targets **Blood `v0.0.30` (pre-alpha)**, whose language syntax, standard library, `pkg/ui`, `pkg/verify`, and build flags are actively evolving and expected to break before Blood 1.0. Keep `package.lock` and the pinned Blood version intact unless your PR is specifically upgrading the Blood toolchain.

Please also review our [Code of Conduct](./CODE_OF_CONDUCT.md) and [Security Policy](./SECURITY.md) before participating.

---

## Non-Negotiable Learning Rules

Every pull request must preserve ChiRen's five core pedagogy invariants (verified automatically by `core/verify_tests.blood`):

1. **Never teach or display kana in gojūon row order** (`か き く け こ`) — not in unlock order, drills, word lists, or mastery maps.
2. **Never build a single-kana quiz.** A lone kana may appear only in the brief, ungraded `KanaMeet` warm-up immediately paired with 3 real words.
3. **Real words from Lesson 1.** Every unlock step chooses the next kana by unlock yield across clean-room real Japanese words.
4. **Defeat guessing.** Multiple-choice distractors must be real readable words sharing the target's starting kana and differing in the middle or end. Rotate fonts and option positions.
5. **Clean-room & local-first.** All vocabulary in `core/lexicon.blood` (words and `PHRASES_TSV`) must be original, standard everyday Japanese vocabulary (no proprietary dictionary dumps or Kanjium/JMdict data). Never require cloud API keys or backend services for core learning.

---

## Development Setup

### Prerequisites

- **Blood `v0.0.30` (pre-alpha)**:
  ```sh
  curl -fsSL https://blood-lang.org/install.sh | sh
  export PATH="$HOME/.blood/bin:$PATH"
  blood --version
  ```
- **For WebAssembly builds** (`web/surface.wasm`):
  - **macOS**: `brew install llvm@22 lld@22` (matching LLVM/LLD majors unlock compact `--release --opt z` LTO builds).
  - **Linux (Ubuntu 24.04+)**: `sudo apt-get install -y clang lld`.
- **For macOS native desktop builds** (`dist/chiren` / `dist/ChiRen.app`): Xcode Command Line Tools (Apple Clang 17+ / upstream Clang 18+), plus optional `librsvg` (`brew install librsvg`) for SVG icon rasterization.

### Workspace Structure

- `core/` (`chiren_core`) — Pure Blood learning engine (`caps: []`), 1,975-word + 60-phrase clean-room lexicon, FSRS-6 scheduler, yield-based unlock planner, same-start distractors, `pkg/verify` properties & model check, and `blood bench` suite.
- `ui/` (`chiren_ui`) — Platform-neutral Blood `pkg/ui` screens, Instrument Light & Dark themes, Archimedean spiral Constellation, Word Bank (`All | Hira | Kata | Weak | Phrases`), and headless `ui.FakeShell` tests.
- `web/` (`chiren_web`) — Zero-import WASM32 cdylib (`frame.blood`), JS host bridge (`app.js`, `audio-compare.js`, `host/*`), offline Service Worker (`sw.js`), PWA manifest, icons, and pre-generated 2-voice VOICEVOX MP3 audio pack (`web/audio/`).
- `desktop/` (`chiren_desktop`) — Native macOS Metal/CoreText app (`ui.app.run`) sharing `chiren_ui` directly.
- `docs/` — GitHub Pages Guide & Download Hub (`docs/guide/index.html`), Wiki pages (`docs/wiki/`), screenshots, and promo assets.
- `scripts/` — Build, bundling, local static serving, and audio generation helpers.

---

## Verification Checklist Before Opening a PR

Run the full Blood quality gate from the repository root:

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood pkg fetch --frozen
blood check
blood lint                                          # expect 0 findings
blood test                                          # expect 42/42 passed
blood bench --samples 3 --warmup-ms 20 --min-ms 10
./scripts/build-web.sh
```

Validate all web JS, JSON, and shell scripts:

```sh
node --check web/app.js web/audio-compare.js web/sw.js web/host/host.js
jq . web/manifest.json > /dev/null
jq . web/audio/manifest.json > /dev/null
bash -n scripts/build-web.sh scripts/build-desktop.sh scripts/bundle-macos-app.sh
```

If you edited `web/surface.wasm`, `web/app.js`, `web/audio-compare.js`, `web/index.html`, or `web/host/*`, bump `CACHE_VERSION` in `web/sw.js` so installed PWAs surface the `"Update ready · Reload"` toast cleanly. If you added a new file under `web/`, also add it to `.github/workflows/pages.yml` and `PRECACHE` in `web/sw.js`.

### Editing the Lexicon or Bridging Phrases

- Keep `core/lexicon.blood` (`UNITS_TSV`, `HIRA_WORDS_TSV`, `KATA_WORDS_TSV`, `PHRASES_TSV`) 100% clean-room (standard everyday Japanese, concise English glosses).
- Every word must have `>= 2` mora and pass all `core/verify_tests.blood` invariants (including 100% unlock convergence, DAG prereqs, and same-start pickability).
- Keep bridging phrases inside `PHRASES_TSV` (separate from `lex.words` so `を` never enters single-word distractor pools or FSRS cards).
- If you add words, kana units, or phrases, regenerate missing clips with a local [VOICEVOX Engine](https://github.com/VOICEVOX/voicevox_engine) and `ffmpeg`:
  ```sh
  python3 scripts/gen-audio.py --resume
  ```
- Retain exact VOICEVOX speaker credits (**`VOICEVOX:春日部つむぎ`** and **`VOICEVOX:玄野武宏`**) in `README.md`, `THIRD_PARTY_NOTICES.md`, `web/audio/manifest.json`, and in-app credits.

### Updating Docs & Wiki

- User-facing feature changes should update `docs/guide/index.html` and the relevant page(s) in `docs/wiki/` alongside `README.md`.

---

## License

By contributing to ChiRen, you agree that your contributions will be licensed under the [MIT License](./LICENSE).
