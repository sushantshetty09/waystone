"""Staff sign-in check and per-IP rate limiting for the Waystone API."""

import os
import time
from collections import deque
from threading import Lock

import httpx
from fastapi import HTTPException, Request

SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_SERVICE_KEY = os.getenv("SUPABASE_SERVICE_KEY", "")
MAX_TRACKED_IPS = 10000


async def require_staff(request: Request) -> dict:
    """Allow only signed-in staff. The login token is checked with Supabase itself."""
    header = request.headers.get("authorization", "")
    if not header.startswith("Bearer ") or len(header) > 4096:
        raise HTTPException(status_code=401, detail="Sign in required")
    token = header[len("Bearer "):].strip()
    if not SUPABASE_URL or not SUPABASE_SERVICE_KEY:
        raise HTTPException(status_code=500, detail="Authentication is not configured")

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                f"{SUPABASE_URL}/auth/v1/user",
                headers={"Authorization": f"Bearer {token}", "apikey": SUPABASE_SERVICE_KEY},
            )
    except httpx.HTTPError:
        raise HTTPException(status_code=503, detail="Could not verify sign-in, try again")

    if resp.status_code != 200:
        raise HTTPException(status_code=401, detail="Sign in required")
    user = resp.json()
    if (user.get("app_metadata") or {}).get("role") != "staff":
        raise HTTPException(status_code=403, detail="Staff access only")
    return user


def client_ip(request: Request) -> str:
    """The proxy appends the real client address, so the last forwarded entry is the one to trust."""
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[-1].strip()
    return request.client.host if request.client else "unknown"


class RateLimit:
    """Sliding-window limit per client IP. Counts live in memory, so each server instance counts separately."""

    def __init__(self, limit: int, window_seconds: int):
        self.limit = limit
        self.window = window_seconds
        self._hits: dict[str, deque] = {}
        self._lock = Lock()

    def __call__(self, request: Request) -> None:
        now = time.monotonic()
        ip = client_ip(request)
        with self._lock:
            hits = self._hits.setdefault(ip, deque())
            while hits and now - hits[0] > self.window:
                hits.popleft()
            if len(hits) >= self.limit:
                raise HTTPException(status_code=429, detail="Too many requests, slow down")
            hits.append(now)
            if len(self._hits) > MAX_TRACKED_IPS:
                self._hits = {
                    k: v for k, v in self._hits.items() if v and now - v[-1] <= self.window
                }
