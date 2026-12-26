#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [ -d "$ROOT_DIR/.tools/node/bin" ]; then
  export PATH="$ROOT_DIR/.tools/node/bin:$PATH"
fi

(cd "$ROOT_DIR/frontend" && npm run build)
mkdir -p "$ROOT_DIR/bin"
go build -tags production,server -trimpath -buildvcs=false -ldflags="-w -s" -o "$ROOT_DIR/bin/worklog-server" .
ls -lh "$ROOT_DIR/bin/worklog-server"
