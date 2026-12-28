#!/usr/bin/env bash
# Verifikasi sdk.js repo ini identik dengan embed backend (untuk CI).
set -euo pipefail

here="$(cd "$(dirname "$0")/.." && pwd)"
backend_dir="${BACKEND_DIR:-$here/../maingame.ai.id}"
target="$backend_dir/backend/internal/web/sdk.js"

if ! diff -q "$here/sdk.js" "$target" >/dev/null 2>&1; then
  echo "error: sdk.js divergen dari $target" >&2
  echo "jalankan: ./scripts/sync-to-backend.sh" >&2
  diff -u "$target" "$here/sdk.js" | head -n 80 || true
  exit 1
fi
echo "sdk.js sinkron dengan $target"
