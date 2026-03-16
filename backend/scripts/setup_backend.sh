#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$PROJECT_ROOT"

echo "==> Using project directory: $PROJECT_ROOT"

PY_BIN="${PY_BIN:-python3.11}"

echo "==> Ensuring virtual environment with $PY_BIN"
if ! command -v "$PY_BIN" >/dev/null 2>&1; then
  echo "ERROR: $PY_BIN not found on PATH."
  echo "Please install it, e.g.: brew install python@3.11"
  exit 1
fi

if [ -d "venv" ]; then
  echo "==> Existing venv found at $PROJECT_ROOT/venv"
else
  echo "==> Creating venv with $PY_BIN"
  "$PY_BIN" -m venv venv
fi

echo "==> Activating venv"
source venv/bin/activate

echo "==> Upgrading pip"
pip install --upgrade pip

echo "==> Installing backend requirements"
pip install -r requirements.txt

echo "==> Backend dependencies installed successfully"

echo "==> Applying database migrations"
alembic upgrade head

echo "==> Creating test data (if script exists)"
if [ -f "scripts/create_test_data.py" ]; then
  python3 scripts/create_test_data.py
else
  echo "WARN: scripts/create_test_data.py not found, skipping test data creation"
fi

echo "==> Backend setup complete"

