#!/usr/bin/env bash
# Salin sdk.js canonical repo ini ke embed backend maingame.ai.id.
# Override lokasi backend dengan env BACKEND_DIR bila perlu.
set -euo pipefail

here="$(cd "$(dirname "$0")/.." && pwd)"
backend_dir="${BACKEND_DIR:-$here/../maingame.ai.id}"
target="$backend_dir/backend/internal/web/sdk.js"

if [[ ! -d "$backend_dir/backend/internal/web" ]]; then
  echo "error: direktori backend tidak ditemukan: $backend_dir" >&2
  echo "set BACKEND_DIR ke checkout maingame.ai.id" >&2
  exit 1
fi

cp "$here/sdk.js" "$target"
echo "synced: $here/sdk.js -> $target"
