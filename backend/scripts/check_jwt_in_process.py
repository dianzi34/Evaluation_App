#!/usr/bin/env python3
"""Run from backend dir: python scripts/check_jwt_in_process.py
   Creates a token with app's SECRET_KEY then decodes it in the same process.
   If this fails, the problem is config/code; if this passes, the problem is token in transit."""
import os
import sys
_backend = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, _backend)

from app.core.config import settings
from app.core.security import create_access_token, decode_access_token
from datetime import timedelta

payload = {"sub": "1", "role": "organizer"}
token = create_access_token(data=payload, expires_delta=timedelta(minutes=30))
decoded = decode_access_token(token)
print("SECRET_KEY length:", len(settings.SECRET_KEY))
print("Token length:", len(token))
print("Decode OK:", decoded)
if decoded and decoded.get("sub") in (1, "1"):
    print("-> In-process JWT encode/decode works. 401 is likely token not reaching server correctly.")
else:
    print("-> In-process decode failed. Check SECRET_KEY / .env.")
