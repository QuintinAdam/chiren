# Architecture & Blood

> [!WARNING]
> **Pre-Alpha Language Stability Notice:** ChiRen is built on **[Blood](https://github.com/anomalyco/blood) `v0.0.30` (pre-alpha)**. Blood does not promise backward compatibility before `1.0`. Syntax, standard library APIs, `pkg/ui`, `pkg/verify`, compiler flags, and WASM LTO toolchain requirements are **expected to change** as Blood matures. Always keep `package.lock` and the pinned toolchain version (`v0.0.30`) in sync when building from source.

---

## One Codebase, Two Native Targets

```
                   ┌──────────────────────────────────────────┐
                   │   chiren_core  (pure Blood, caps: [])    │
                   │  • 1,975-word clean-room lexicon + 60 ph │
                   │  • 234 kana & modern combo units         │
                   │  • FSRS-6 (21-param) + 4 AM TZ rollover  │
                   │  • Yield-based non-gojūon unlock planner │
                   │  • Same-start distractors + KanaBuild    │
                   │  • pkg/verify property + model checks    │
                   └────────────────────┬─────────────────────┘
                                        │
                   ┌────────────────────▼─────────────────────┐
                   │     chiren_ui  (shared Blood pkg/ui)     │
                   │  • Instrument Dark & Light lacquer theme │
                   │  • Practice · Words (+Phrases) · Map · ⚙ │
                   │  • Spiral Constellation + DiffWord       │
                   │  • Headless ui.FakeShell tests           │
                   └──────────┬────────────────────┬──────────┘
                              │                    │
              ┌───────────────▼────────┐  ┌────────▼──────────────┐
              │  chiren_web (WASM32)   │  │ chiren_desktop (arm64)│
              │  • 0-import cdylib     │  │ • AppKit + Metal      │
              │  • WebGPU / Canvas 2D  │  │ • CoreText CJK        │
              │  • SW + offline packs  │  │ • afplay + say fallback│
              │  • local pitch compare │  │ • bundled MP3 pack    │
              └────────────────────────┘  └───────────────────────┘
```

---

## Workspace Packages

| Package | Path | Purpose |
| --- | --- | --- |
| `chiren_core` | `core/` | Pure Blood (`caps: []`) engine: `types`, `lexicon`, `srs`, `unlock`, `distractors`, `session`, `codec`, `bench`, `verify_tests` |
| `chiren_ui` | `ui/` | Shared Blood `pkg/ui` views & state reducer: `theme`, `model`, `view`, `words`, `constellation`, `ui_tests` |
| `chiren_web` | `web/` | Zero-import WASM32 cdylib (`frame.blood`), JS host bridge (`app.js`, `audio-compare.js`, `sw.js`, `host/*`) |
| `chiren_desktop` | `desktop/` | Native macOS `AppKit + Metal + CoreText` shell (`main.blood`) |

---

## Zero-Import WASM Host Bridge

Instead of declaring custom WASM imports, `web/frame.blood` exports three clean entry points alongside `ui.web.Surface`:

- **`hydrate_state(handle, json)`** — loads saved progress from `localStorage` on startup.
- **`take_host_actions(handle, out)`** — drains newline-delimited action strings synchronously inside the user-gesture call stack so audio playback works cleanly on Android Chrome and iOS Safari (`speak:...`, `voice_mode:...`, `audio_pack_download`, `rec_start`, `save:...`, etc.).
- **`push_host_event(handle, data)`** — pushes async host events back into Blood UI and triggers `FrameKind.Rebuild` (`audio_pack:<state>|<done>|<total>|<bytes>|<scope>`, `rec_*`, `import_json:...`, `telemetry:...`).

---

## Verification & Quality Gates

- **`blood check`** — type, borrow, effect-capability (`caps: []`), and exhaustiveness checks.
- **`blood lint`** — static lint checks (`0` findings across the workspace), plus **`blood lint --dead`** (`0` dead definitions) and **`blood pkg graph`** dependency inspection.
- **`blood test`** — **43/43** tests covering unit invariants, `pkg/verify` randomized properties, 600-state BFS model checking, `ui.FakeShell` screen/flow tests, `std.Log.Sim` host-lifecycle logging tests, and desktop checks.
- **`blood bench`** — Apple Silicon `-O3` microbenchmarks for FSRS-6 reviews, distractor generation, JSON state round-trips, session composition, and full curriculum convergence.
- **GitHub Actions CI (`.github/workflows/ci.yml`):** pins Blood `v0.0.30` with SHA-256 verification, runs `check`, `lint`, `test`, `bench`, builds `web/surface.wasm`, asserts `0` WASM imports, and syntax-checks JS/JSON/shell scripts.

---

## Known Blood `v0.0.30` Quirks Handled in ChiRen

- **Release WASM LTO:** Requires matching LLVM & LLD major versions (`brew install llvm@22 lld@22` on macOS). `scripts/build-web.sh` auto-detects and falls back to `--dev` if `lld@22` is missing.
- **Native AArch64 Clang floor:** Non-Windows AArch64 builds (including macOS arm64) require Apple Clang 17+ or upstream Clang 18+.
- **FFI forwarding manifest rule:** `web/package.blood` sets `allow_ffi: true` on `ui.web` because it forwards `ui`'s FFI authority.
- **CJK glyph measurement in `ui.web`:** `ui.OutlineText` approximates every Unicode scalar at ~`0.54 em`. ChiRen's vendored `web/host/render.js` detects wide Kana/CJK runs and expands the Canvas 2D clip box to measured glyph ink width (clamped to container bounds).
- **Pre-alpha tracking:** If you fork ChiRen and upgrade Blood past `v0.0.30`, expect to adjust syntax, `std.*` signatures, and `pkg/ui` layout APIs.
