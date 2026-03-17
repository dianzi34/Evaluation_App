#!/usr/bin/env bash
# One-click run of API smoke tests. Backend must be running on port 8000.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$BACKEND_DIR"
echo "==> Running API smoke tests (backend: http://127.0.0.1:8000)"
python3 "$SCRIPT_DIR/run_api_smoke_tests.py"
