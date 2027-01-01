#!/usr/bin/env bash
# Package ChiRen's native macOS Blood UI binary, VOICEVOX audio pack, and
# arterial crimson hanko seal icon into a double-clickable `dist/ChiRen.app` bundle.
#
# Usage:
#   ./scripts/bundle-macos-app.sh               # builds dist/chiren + packages dist/ChiRen.app
#   ./scripts/bundle-macos-app.sh --skip-build  # re-packages existing dist/chiren
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIST_DIR="$ROOT/dist"
BIN_PATH="$DIST_DIR/chiren"
APP_BUNDLE="$DIST_DIR/ChiRen.app"
CONTENTS_DIR="$APP_BUNDLE/Contents"
MACOS_DIR="$CONTENTS_DIR/MacOS"
RESOURCES_DIR="$CONTENTS_DIR/Resources"
AUDIO_SRC="$ROOT/web/audio"
ICON_MASTER_PNG="$ROOT/web/icons/icon-1024.png"
ICON_SVG="$ROOT/web/icons/icon.svg"
ICON_PNG_FALLBACK="$ROOT/web/icons/icon-512.png"
APP_VERSION="${CHIREN_VERSION:-0.1.0}"
SKIP_BUILD=0

if [[ "${1:-}" == "--skip-build" ]]; then
  SKIP_BUILD=1
fi

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "error: bundle-macos-app.sh must run on macOS" >&2
  exit 1
fi

if [[ "$SKIP_BUILD" -eq 0 ]]; then
  "$ROOT/scripts/build-desktop.sh" "$BIN_PATH"
elif [[ ! -x "$BIN_PATH" ]]; then
  echo "error: $BIN_PATH not found (run without --skip-build first)" >&2
  exit 1
fi

WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/chiren-app-bundle.XXXXXX")"
cleanup() {
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

# 1. Generate ChiRen.icns from generated master web/icons/icon-1024.png (with macOS squircle padding),
#    falling back to icon.svg or icon-512.png if needed.
ICONSET_DIR="$WORK_DIR/ChiRen.iconset"
BASE_PNG="$WORK_DIR/icon-1024.png"
ICNS_PATH="$WORK_DIR/ChiRen.icns"
mkdir -p "$ICONSET_DIR"

if [[ -f "$ICON_MASTER_PNG" ]] && command -v python3 >/dev/null 2>&1 && python3 -c "import PIL" 2>/dev/null; then
  python3 - "$ICON_MASTER_PNG" "$BASE_PNG" <<'PY'
import sys
from PIL import Image, ImageDraw, ImageFilter

src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src).convert("RGBA").resize((840, 840), Image.Resampling.LANCZOS)
mask = Image.new("L", (840, 840), 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, 839, 839), radius=188, fill=255)
rounded = Image.new("RGBA", (840, 840), (0, 0, 0, 0))
rounded.paste(im, (0, 0), mask)

canvas = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
shadow = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
shadow_shape = Image.new("RGBA", (840, 840), (0, 0, 0, 120))
shadow.paste(shadow_shape, (92, 108), mask)
shadow = shadow.filter(ImageFilter.GaussianBlur(22))
canvas.alpha_composite(shadow)
canvas.alpha_composite(rounded, (92, 92))
canvas.save(dst, "PNG")
PY
elif [[ -f "$ICON_MASTER_PNG" ]]; then
  cp "$ICON_MASTER_PNG" "$BASE_PNG"
elif command -v rsvg-convert >/dev/null 2>&1 && [[ -f "$ICON_SVG" ]]; then
  rsvg-convert -w 1024 -h 1024 "$ICON_SVG" -o "$BASE_PNG"
elif command -v sips >/dev/null 2>&1 && [[ -f "$ICON_PNG_FALLBACK" ]]; then
  sips -z 1024 1024 "$ICON_PNG_FALLBACK" --out "$BASE_PNG" >/dev/null
else
  echo "error: cannot rasterize icon (need web/icons/icon-1024.png, rsvg-convert, or sips)" >&2
  exit 1
fi

for sz in 16 32 128 256 512; do
  double=$((sz * 2))
  sips -z "$sz" "$sz" "$BASE_PNG" --out "$ICONSET_DIR/icon_${sz}x${sz}.png" >/dev/null
  sips -z "$double" "$double" "$BASE_PNG" --out "$ICONSET_DIR/icon_${sz}x${sz}@2x.png" >/dev/null
done

iconutil -c icns "$ICONSET_DIR" -o "$ICNS_PATH"

# 2. Assemble dist/ChiRen.app
STAGE_BUNDLE="$WORK_DIR/ChiRen.app"
mkdir -p "$STAGE_BUNDLE/Contents/MacOS" "$STAGE_BUNDLE/Contents/Resources"
cp "$BIN_PATH" "$STAGE_BUNDLE/Contents/MacOS/chiren"
chmod 755 "$STAGE_BUNDLE/Contents/MacOS/chiren"
cp "$ICNS_PATH" "$STAGE_BUNDLE/Contents/Resources/ChiRen.icns"

if [[ -d "$AUDIO_SRC" ]]; then
  cp -R "$AUDIO_SRC" "$STAGE_BUNDLE/Contents/Resources/audio"
else
  echo "warning: $AUDIO_SRC not found; ChiRen.app will fall back to macOS 'say' TTS" >&2
fi

cat > "$STAGE_BUNDLE/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key>
  <string>ChiRen</string>
  <key>CFBundleDisplayName</key>
  <string>ChiRen — 知練</string>
  <key>CFBundleIdentifier</key>
  <string>com.chiren.app</string>
  <key>CFBundleVersion</key>
  <string>${APP_VERSION}</string>
  <key>CFBundleShortVersionString</key>
  <string>${APP_VERSION}</string>
  <key>CFBundleExecutable</key>
  <string>chiren</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleIconFile</key>
  <string>ChiRen</string>
  <key>LSMinimumSystemVersion</key>
  <string>15.0</string>
  <key>LSApplicationCategoryType</key>
  <string>public.app-category.education</string>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSSupportsAutomaticGraphicsSwitching</key>
  <true/>
</dict>
</plist>
EOF

# Replace existing bundle cleanly
mkdir -p "$DIST_DIR"
rm -rf "$APP_BUNDLE"
mv "$STAGE_BUNDLE" "$APP_BUNDLE"

# 3. Ad-hoc code sign for clean Apple Silicon Finder launch
if command -v codesign >/dev/null 2>&1; then
  codesign --force --deep --sign - "$APP_BUNDLE"
fi

echo "Bundled $APP_BUNDLE ($(du -sh "$APP_BUNDLE" | awk '{print $1}'))"
echo "Launch with: open \"$APP_BUNDLE\""
