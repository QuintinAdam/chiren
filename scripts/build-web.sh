#!/usr/bin/env bash
# Build ChiRen's Blood `ui.web` WebAssembly cdylib -> web/surface.wasm
# Auto-detects Homebrew LLVM 22 + LLD 22 for compact `--release --opt z` LTO builds,
# falling back cleanly to rustup's `wasm-ld` (`--dev`) when LLD 22 is absent.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$ROOT/web/surface.wasm}"
export PATH="$HOME/.blood/bin:$PATH"

if ! command -v blood >/dev/null 2>&1; then
  echo "error: 'blood' not found on PATH (install from https://github.com/anomalyco/blood)" >&2
  exit 1
fi

# Locate wasm32-capable Clang (Homebrew llvm@22, llvm, or $BLOOD_CC)
if [[ -z "${BLOOD_CC:-}" ]]; then
  for cand in \
    /opt/homebrew/opt/llvm@22/bin/clang \
    /opt/homebrew/opt/llvm/bin/clang \
    /usr/local/opt/llvm@22/bin/clang \
    /usr/local/opt/llvm/bin/clang \
    "$(command -v clang || true)"; do
    if [[ -n "$cand" && -x "$cand" ]]; then
      if "$cand" --target=wasm32-unknown-unknown -x c -c -o /dev/null - <<<'int f(void){return 0;}' 2>/dev/null; then
        export BLOOD_CC="$cand"
        break
      fi
    fi
  done
fi

if [[ -z "${BLOOD_CC:-}" ]]; then
  echo "error: no wasm32-capable clang found. On macOS run: brew install llvm@22 lld@22" >&2
  exit 1
fi

# Locate wasm-ld; prefer lld@22 / lld matching LLVM 22 for compact `--release --opt z` LTO
BUILD_MODE="${CHIREN_WASM_MODE:-auto}"
if [[ -z "${BLOOD_WASM_LD:-}" ]]; then
  for cand in \
    /opt/homebrew/opt/lld@22/bin/wasm-ld \
    /opt/homebrew/opt/lld/bin/wasm-ld \
    /usr/local/opt/lld@22/bin/wasm-ld \
    /usr/local/opt/lld/bin/wasm-ld \
    "$(command -v wasm-ld || true)"; do
    if [[ -n "$cand" && -x "$cand" ]]; then
      export BLOOD_WASM_LD="$cand"
      break
    fi
  done
fi

USING_RUSTUP_LLD=0
if [[ -z "${BLOOD_WASM_LD:-}" ]]; then
  RUST_WASM_LD="$(find "$HOME/.rustup/toolchains" -name wasm-ld -type f 2>/dev/null | head -n 1 || true)"
  if [[ -n "$RUST_WASM_LD" && -x "$RUST_WASM_LD" ]]; then
    export BLOOD_WASM_LD="$RUST_WASM_LD"
    USING_RUSTUP_LLD=1
  fi
fi

if [[ -z "${BLOOD_WASM_LD:-}" ]]; then
  echo "error: 'wasm-ld' not found. On macOS run: brew install lld@22" >&2
  exit 1
fi

# Verify clang & wasm-ld major versions match when choosing release LTO
CLANG_MAJOR="$("$BLOOD_CC" --version | head -n 1 | grep -oE '[0-9]+\.[0-9]+' | head -n 1 | cut -d. -f1 || echo 0)"
LLD_MAJOR="$("$BLOOD_WASM_LD" --version | head -n 1 | grep -oE '[0-9]+\.[0-9]+' | head -n 1 | cut -d. -f1 || echo 0)"

if [[ "$BUILD_MODE" == "auto" ]]; then
  if [[ "$USING_RUSTUP_LLD" -eq 0 && "$LLD_MAJOR" -ge "$CLANG_MAJOR" && "$LLD_MAJOR" -gt 0 ]]; then
    BUILD_MODE="release"
  else
    BUILD_MODE="dev"
  fi
fi

echo "Building ChiRen WASM ($BUILD_MODE):"
echo "  BLOOD_CC=$BLOOD_CC (v$CLANG_MAJOR)"
echo "  BLOOD_WASM_LD=$BLOOD_WASM_LD (v$LLD_MAJOR)"

cd "$ROOT"
if [[ "$BUILD_MODE" == "release" ]]; then
  blood build chiren_web --emit cdylib --release --opt z --target wasm32-unknown-unknown -o "$OUT"
else
  blood build chiren_web --emit cdylib --dev --target wasm32-unknown-unknown -o "$OUT"
fi

RAW_SIZE="$(wc -c < "$OUT" | tr -d ' ')"
GZIP_SIZE="$(gzip -9 -n -c "$OUT" | wc -c | tr -d ' ')"
echo "Built $OUT (${RAW_SIZE} bytes raw, ${GZIP_SIZE} bytes gzip)"
