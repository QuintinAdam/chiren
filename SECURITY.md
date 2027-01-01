# Security Policy

## Security Model

ChiRen is a **static, local-first application** with no backend server, no user accounts, no database, and no cloud API keys:

- The learning engine and UI layout compile to a **zero-import** `wasm32-unknown-unknown` binary (`chiren_core` uses `caps: []`).
- All runtime audio files are same-origin static MP3s (or bundled locally inside `ChiRen.app` on macOS).
- Local mic recordings for Pitch / Waveform Compare stay strictly in RAM (`Blob` URL) and are never uploaded or written to disk.
- Backup JSON imports are capped at `5 MiB` and strictly validated inside WASM (`core/codec.blood`) before touching live state.
- Note that ChiRen is built with **Blood `v0.0.28` (pre-alpha)**; toolchain security updates will follow upstream Blood releases.

## Supported Versions

Only the latest commit on `main` (and the currently deployed GitHub Pages build) is actively maintained.

## Reporting a Vulnerability

Please **do not** open a public issue for security vulnerabilities.

Instead, report privately through **GitHub Security Advisories** (*Security → Advisories → Report a vulnerability*) on this repository. Include:

1. A clear description of the issue and its potential impact.
2. Steps to reproduce (browser/OS version, PWA vs macOS desktop).
3. Any minimal proof-of-concept input (e.g., crafted backup JSON) if applicable.

We will acknowledge reports as promptly as possible and coordinate a fix before public disclosure.
