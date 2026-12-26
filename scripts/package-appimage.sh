#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

# Include local workspace node fallback if present
if [ -d "$ROOT_DIR/.tools/node/bin" ]; then
  export PATH="$ROOT_DIR/.tools/node/bin:$PATH"
fi

RT_DIR="$ROOT_DIR/build/linux/appimage/.runtime-root"
STAGE_DIR="$(mktemp -d /tmp/worklog-appimage-stage.XXXXXX)"

cleanup() {
  rm -f "$ROOT_DIR/wails.yaml"
  rm -rf "$RT_DIR" "$STAGE_DIR"
}
trap cleanup EXIT

# 1. Build frontend production bundle
(cd "$ROOT_DIR/frontend" && npm run build)

# 2. Build native Linux binary into bin/worklog
mkdir -p "$ROOT_DIR/bin"
go build -tags production -trimpath -buildvcs=false -ldflags="-w -s" -o "$ROOT_DIR/bin/worklog" .

# 3. Initial AppImage package using Wails v3's built-in Go AppImage packager
cp "$ROOT_DIR/build/linux/wails-appimage.yaml" "$ROOT_DIR/wails.yaml"
WAILS_EXP_USE_WAKE=1 wails3 build --targets linux/amd64 --formats appimage

APPIMAGE="$ROOT_DIR/bin/worklog-0.1.0-amd64.AppImage"

# 4. Workaround for Wails v3.2.0 usrmerge bug on Ubuntu/Pop!_OS 24.04:
# When /lib is a symlink to /usr/lib, Wails resolves /lib/x86_64-linux-gnu/webkitgtk-6.0
# first and patches only the suffix inside "/usr/lib/x86_64-linux-gnu/webkitgtk-6.0\0",
# corrupting it to "/usr././webkitgtk-6.0/". Re-packaging via a clean runtime_root
# without the top-level /lib symlink makes Wails relocate the full path cleanly to "././webkitgtk-6.0/".
(
  cd "$STAGE_DIR"
  "$APPIMAGE" --appimage-extract >/dev/null
)
strings "$STAGE_DIR/squashfs-root/usr/lib/libwebkitgtk-6.0.so.4" > "$STAGE_DIR/webkit_strings.txt" 2>/dev/null || true
if grep -qF '/usr././' "$STAGE_DIR/webkit_strings.txt"; then
  echo "Detected Wails v3.2.0 usrmerge WebKit path bug — repacking with clean runtime_root..."
  rm -rf "$RT_DIR"
  mkdir -p "$RT_DIR/usr/lib"
  mv "$STAGE_DIR/squashfs-root/usr/lib" "$RT_DIR/usr/lib/x86_64-linux-gnu"
  mv "$STAGE_DIR/squashfs-root/usr/share" "$RT_DIR/usr/share"
  cp -fL /usr/lib/x86_64-linux-gnu/libwebkitgtk-6.0.so.4 "$RT_DIR/usr/lib/x86_64-linux-gnu/libwebkitgtk-6.0.so.4"

  cp "$ROOT_DIR/build/linux/wails-appimage.yaml" "$ROOT_DIR/wails.yaml"
  printf "    runtime_root: build/linux/appimage/.runtime-root\n" >> "$ROOT_DIR/wails.yaml"
  WAILS_EXP_USE_WAKE=1 wails3 build --force --targets linux/amd64 --formats appimage
fi

ls -lh "$APPIMAGE"
