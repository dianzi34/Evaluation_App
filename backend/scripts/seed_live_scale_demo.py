#!/usr/bin/env python3
"""Forwards to organizer_live_progress_demo/seed_live_scale_demo.py (same argv)."""
import subprocess
import sys
from pathlib import Path

_here = Path(__file__).resolve().parent
_target = _here / "organizer_live_progress_demo" / "seed_live_scale_demo.py"
raise SystemExit(subprocess.call([sys.executable, str(_target), *sys.argv[1:]]))
