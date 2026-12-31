#!/usr/bin/env bash
# Build ChiRen's native desktop Blood UI application (macOS Metal + CoreText)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$ROOT/dist/chiren}"
export PATH="$HOME/.blood/bin:$PATH"

if ! command -v blood >/dev/null 2>&1; then
  echo "error: 'blood' not found on PATH (install from https://github.com/anomalyco/blood)" >&2
  exit 1
fi

mkdir -p "$(dirname "$OUT")"
cd "$ROOT"
blood build chiren_desktop.main -o "$OUT"
ls -lh "$OUT"
echo "Run with: $OUT"
