#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$PROJECT_ROOT"

echo "==> Using project directory: $PROJECT_ROOT"

if [ ! -d "venv" ]; then
  echo "ERROR: venv not found at $PROJECT_ROOT/venv"
  echo "Run scripts/setup_backend.sh first to create and install requirements."
  exit 1
fi

echo "==> Activating venv"
source venv/bin/activate

HOST="${HOST:-0.0.0.0}"
PORT="${PORT:-8000}"

echo "==> Starting backend server on http://$HOST:$PORT"
exec uvicorn main:app --reload --host "$HOST" --port "$PORT"

