"""
Waystone — FastAPI Backend
Shipment management, geocoding, weather, traffic, and rule engine.
"""

import asyncio
import logging
import os
import re
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Literal, Optional

import httpx
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Path, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field
from supabase import create_client, Client

from geocode import geocode, geocode_autocomplete, get_route, split_route_into_segments
from predictor import predict_location, calculate_avg_speed
from rules import RuleEngine
from security import RateLimit, require_staff
from weather import get_weather, check_traffic

load_dotenv()

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("waystone.api")

# Supabase client (service key bypasses row-level security, so it stays on the server)
SUPABASE_URL = os.getenv("SUPABASE_URL", "")
SUPABASE_SERVICE_KEY = os.getenv("SUPABASE_SERVICE_KEY", "")
sb: Client = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY) if SUPABASE_URL and SUPABASE_SERVICE_KEY else None

GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent"
ASSISTANT_PROMPT = (
    "You are the shipment assistant for Waystone, an expert logistics analyst. "
    "Diagnose shipment delays, predict route risks, analyze supply chain bottlenecks. "
    "Be concise, precise, and professional."
)

PHONE_RE = r"^\+?[0-9]{10,15}$"
TRACKING_RE = r"^[A-Z]{2}-[A-Z0-9]{6,20}$"
TOKEN_RE = r"^[a-f0-9]{32}$"
UUID_RE = r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"

# Limits per client IP (per server instance)
public_read_limit = RateLimit(60, 60)
external_limit = RateLimit(30, 60)
contact_limit = RateLimit(5, 600)
assistant_limit = RateLimit(20, 60)

# Rule engine instance
rule_engine: RuleEngine = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Start rule engine on startup, stop on shutdown."""
    global rule_engine
    if sb:
        rule_engine = RuleEngine(sb)
        asyncio.create_task(rule_engine.start())
        logger.info("Rule engine background task started")
    yield
    if rule_engine:
        rule_engine.stop()


# API docs are hidden unless ENABLE_DOCS=1 is set
_docs_enabled = os.getenv("ENABLE_DOCS") == "1"
app = FastAPI(
    title="Waystone API",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs" if _docs_enabled else None,
    redoc_url="/redoc" if _docs_enabled else None,
    openapi_url="/openapi.json" if _docs_enabled else None,
)

# Only the listed sites may call the API from a browser (comma-separated)
ALLOWED_ORIGINS = [
    o.strip() for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",") if o.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)


# ============================================
# Pydantic Models
# ============================================

class ShipmentCreateRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    driver_phone: str = Field(pattern=PHONE_RE)
    driver_name: str = Field(default="", max_length=80)
    origin: str = Field(min_length=2, max_length=200)
    destination: str = Field(min_length=2, max_length=200)


class ShipmentCreateResponse(BaseModel):
    tracking_id: str
    share_token: str
    segment_count: int
    total_distance_km: float
    estimated_arrival: str


class ContactRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=120)
    email: str = Field(max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    company: str = Field(default="", max_length=160)
    message: str = Field(min_length=1, max_length=5000)
    website: str = Field(default="", max_length=200)  # Honeypot: hidden in the form, so only bots fill it


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class AssistantRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=4000)
    history: list[ChatTurn] = Field(default_factory=list, max_length=20)


# ============================================
# Helpers
# ============================================

def _stop_shipment(shipment_id: str, tracking_id: str, note: str) -> dict:
    """Deactivate the tracking session and mark the shipment stopped."""
    now = datetime.now(timezone.utc).isoformat()
    sb.table("tracking_sessions").update({
        "active": False,
        "stopped_at": now,
    }).eq("shipment_id", shipment_id).eq("active", True).execute()
    sb.table("shipments").update({"status": "stopped"}).eq("id", shipment_id).execute()
    sb.table("driver_status_log").insert({
        "shipment_id": shipment_id,
        "status": "stopped",
        "note": note,
    }).execute()
    return {"status": "stopped", "tracking_id": tracking_id}


def _find_shipment_id(tracking_id: str) -> str:
    result = sb.table("shipments").select("id").eq("tracking_id", tracking_id).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Shipment not found")
    return result.data[0]["id"]


def _assistant_reply(data: dict) -> str:
    candidates = data.get("candidates") or []
    if not candidates:
        return "I could not generate a response. Please try again."
    parts = (candidates[0].get("content") or {}).get("parts") or []
    text = parts[0].get("text") if parts else None
    return text or "I could not generate a response. Please try again."


# ============================================
# Endpoints
# ============================================

@app.get("/health")
async def health():
    return {"status": "ok", "service": "waystone-api"}


@app.post("/contact", status_code=201, dependencies=[Depends(contact_limit)])
def create_contact_message(req: ContactRequest):
    """Store a message from the public contact form."""
    if req.website:
        return {"status": "received"}
    if not sb:
        raise HTTPException(status_code=500, detail="Database not configured")

    try:
        sb.table("contact_messages").insert(req.model_dump(exclude={"website"})).execute()
    except Exception:
        logger.exception("Failed to store contact message")
        raise HTTPException(status_code=502, detail="Could not save your message")
    return {"status": "received"}


@app.post("/shipment/create", response_model=ShipmentCreateResponse)
async def create_shipment(req: ShipmentCreateRequest, _user: dict = Depends(require_staff)):
    """Create a new shipment with geocoded origin/destination and route segments."""
    if not sb:
        raise HTTPException(status_code=500, detail="Database not configured")

    # Geocode origin
    origin_geo = await geocode(req.origin)
    if not origin_geo:
        raise HTTPException(status_code=400, detail="Could not find that origin")

    # Geocode destination
    dest_geo = await geocode(req.destination)
    if not dest_geo:
        raise HTTPException(status_code=400, detail="Could not find that destination")

    # Get route from OSRM
    route = await get_route(
        origin_geo["lat"], origin_geo["lng"],
        dest_geo["lat"], dest_geo["lng"]
    )
    if not route:
        raise HTTPException(status_code=400, detail="Could not calculate route between origin and destination")

    # Generate IDs (tracking ID is shown to people, so it is long and random; the share token is the driver's secret)
    tracking_id = f"WS-{uuid.uuid4().hex[:12].upper()}"
    share_token = uuid.uuid4().hex

    # Calculate ETA (route duration + buffer)
    now = datetime.now(timezone.utc)
    eta = now + timedelta(seconds=route["duration_sec"] * 1.15)  # 15% buffer

    # Insert shipment
    shipment_data = {
        "tracking_id": tracking_id,
        "driver_phone": req.driver_phone,
        "driver_name": req.driver_name,
        "origin": origin_geo["display_name"],
        "origin_lat": origin_geo["lat"],
        "origin_lng": origin_geo["lng"],
        "destination": dest_geo["display_name"],
        "dest_lat": dest_geo["lat"],
        "dest_lng": dest_geo["lng"],
        "status": "pending",
        "total_distance_km": round(route["distance_km"], 2),
        "estimated_arrival": eta.isoformat(),
    }

    result = sb.table("shipments").insert(shipment_data).execute()
    if not result.data:
        raise HTTPException(status_code=500, detail="Failed to create shipment")

    shipment_id = result.data[0]["id"]

    # Split route into 30km segments
    segments = split_route_into_segments(route["geometry_coords"], segment_length_km=30.0)

    for seg in segments:
        sb.table("route_segments").insert({
            "shipment_id": shipment_id,
            "segment_index": seg["segment_index"],
            "start_lat": seg["start_lat"],
            "start_lng": seg["start_lng"],
            "end_lat": seg["end_lat"],
            "end_lng": seg["end_lng"],
            "distance_km": seg["distance_km"],
        }).execute()

    # Create tracking session
    sb.table("tracking_sessions").insert({
        "shipment_id": shipment_id,
        "driver_phone": req.driver_phone,
        "share_token": share_token,
    }).execute()

    return ShipmentCreateResponse(
        tracking_id=tracking_id,
        share_token=share_token,
        segment_count=len(segments),
        total_distance_km=round(route["distance_km"], 2),
        estimated_arrival=eta.isoformat(),
    )


@app.get("/shipment/{tracking_id}", dependencies=[Depends(public_read_limit)])
async def get_shipment(tracking_id: str = Path(pattern=TRACKING_RE)):
    """Public tracking view. Driver phone and share token are never included."""
    if not sb:
        raise HTTPException(status_code=500, detail="Database not configured")

    # Get shipment
    result = sb.table("shipments").select("*").eq("tracking_id", tracking_id).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Shipment not found")

    shipment = {k: v for k, v in result.data[0].items() if k != "driver_phone"}
    shipment_id = shipment["id"]

    # Get last location (real ping preferred)
    last_ping = sb.table("location_pings").select("*").eq(
        "shipment_id", shipment_id
    ).order("recorded_at", desc=True).limit(1).execute()

    # Get location history for plotting actual driven route
    history_pings = sb.table("location_pings").select("lat,lng,is_predicted,network_status,recorded_at").eq(
        "shipment_id", shipment_id
    ).order("recorded_at", desc=False).limit(500).execute()

    # Get segments
    segments = sb.table("route_segments").select("*").eq(
        "shipment_id", shipment_id
    ).order("segment_index").execute()

    # Get tracking session (only the status fields; the share token is a driver secret)
    session = sb.table("tracking_sessions").select("active,started_at,stopped_at").eq(
        "shipment_id", shipment_id
    ).order("started_at", desc=True).limit(1).execute()

    # Get route geometry from OSRM
    route = await get_route(
        shipment["origin_lat"], shipment["origin_lng"],
        shipment["dest_lat"], shipment["dest_lng"]
    )

    return {
        "shipment": shipment,
        "last_location": last_ping.data[0] if last_ping.data else None,
        "segments": segments.data or [],
        "tracking_session": session.data[0] if session.data else None,
        "route_geometry": route["geometry_coords"] if route else None,
        "location_history": history_pings.data or [],
    }


@app.post("/shipment/{tracking_id}/stop-tracking", dependencies=[Depends(public_read_limit)])
async def stop_tracking(tracking_id: str = Path(pattern=TRACKING_RE), _user: dict = Depends(require_staff)):
    """Dispatch stops a shipment's tracking (staff only)."""
    if not sb:
        raise HTTPException(status_code=500, detail="Database not configured")
    shipment_id = _find_shipment_id(tracking_id)
    return _stop_shipment(shipment_id, tracking_id, "Tracking stopped by dispatch")


@app.post("/driver/{share_token}/stop", dependencies=[Depends(public_read_limit)])
async def driver_stop_tracking(share_token: str = Path(pattern=TOKEN_RE)):
    """Driver stops sharing their location, using the link they were sent."""
    if not sb:
        raise HTTPException(status_code=500, detail="Database not configured")
    session = sb.table("tracking_sessions").select("shipment_id").eq("share_token", share_token).execute()
    if not session.data:
        raise HTTPException(status_code=404, detail="Invalid share token")
    shipment_id = session.data[0]["shipment_id"]
    tracking = sb.table("shipments").select("tracking_id").eq("id", shipment_id).execute()
    tracking_id = tracking.data[0]["tracking_id"] if tracking.data else ""
    return _stop_shipment(shipment_id, tracking_id, "Tracking stopped by driver")


@app.get("/shipment/{tracking_id}/segments", dependencies=[Depends(public_read_limit)])
async def get_segments(tracking_id: str = Path(pattern=TRACKING_RE)):
    """Get all route segments for a shipment."""
    if not sb:
        raise HTTPException(status_code=500, detail="Database not configured")

    shipment_id = _find_shipment_id(tracking_id)
    segments = sb.table("route_segments").select("*").eq(
        "shipment_id", shipment_id
    ).order("segment_index").execute()

    return {"segments": segments.data or []}


@app.get("/shipment/{tracking_id}/alerts", dependencies=[Depends(public_read_limit)])
async def get_alerts(tracking_id: str = Path(pattern=TRACKING_RE)):
    """Get all alerts for a shipment, unresolved first."""
    if not sb:
        raise HTTPException(status_code=500, detail="Database not configured")

    shipment_id = _find_shipment_id(tracking_id)
    alerts = sb.table("alerts").select("*").eq(
        "shipment_id", shipment_id
    ).order("resolved").order("created_at", desc=True).execute()

    return {"alerts": alerts.data or []}


@app.post("/alert/{alert_id}/resolve")
async def resolve_alert(alert_id: str = Path(pattern=UUID_RE), _user: dict = Depends(require_staff)):
    """Mark an alert as resolved (staff only)."""
    if not sb:
        raise HTTPException(status_code=500, detail="Database not configured")

    sb.table("alerts").update({"resolved": True}).eq("id", alert_id).execute()
    return {"status": "resolved", "alert_id": alert_id}


@app.get("/weather", dependencies=[Depends(external_limit)])
async def weather_endpoint(
    lat: float = Query(..., ge=-90, le=90, description="Latitude"),
    lng: float = Query(..., ge=-180, le=180, description="Longitude"),
):
    """Get current weather for a location."""
    try:
        weather = await get_weather(lat, lng)
        return weather
    except Exception:
        logger.exception("Weather lookup failed")
        raise HTTPException(status_code=502, detail="Weather is unavailable right now")


@app.get("/traffic-check", dependencies=[Depends(external_limit)])
async def traffic_endpoint(
    lat: float = Query(..., ge=-90, le=90, description="Latitude"),
    lng: float = Query(..., ge=-180, le=180, description="Longitude"),
    radius_m: int = Query(2000, ge=100, le=5000, description="Search radius in meters"),
):
    """Check for road incidents near coordinates."""
    try:
        traffic = await check_traffic(lat, lng, radius_m)
        return traffic
    except Exception:
        logger.exception("Traffic lookup failed")
        raise HTTPException(status_code=502, detail="Traffic data is unavailable right now")


@app.get("/geocode/autocomplete", dependencies=[Depends(external_limit)])
async def geocode_autocomplete_endpoint(
    q: str = Query(..., min_length=1, max_length=200, description="Search query"),
    limit: int = Query(5, ge=1, le=10, description="Max results"),
    _user: dict = Depends(require_staff),
):
    """Geocode autocomplete using Nominatim (staff only)."""
    try:
        results = await geocode_autocomplete(q, limit)
        return {"results": results}
    except Exception:
        logger.exception("Geocode lookup failed")
        raise HTTPException(status_code=502, detail="Place search is unavailable right now")


@app.post("/assistant/ask", dependencies=[Depends(assistant_limit)])
async def assistant_ask(req: AssistantRequest, _user: dict = Depends(require_staff)):
    """Shipment assistant (staff only). The Gemini key stays on the server."""
    key = os.getenv("GEMINI_API_KEY", "")
    if not key:
        raise HTTPException(status_code=503, detail="The assistant is not configured")

    contents = [
        {"role": "model" if turn.role == "assistant" else "user", "parts": [{"text": turn.content}]}
        for turn in req.history
    ]
    contents.append({"role": "user", "parts": [{"text": req.prompt}]})

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                GEMINI_URL,
                headers={"x-goog-api-key": key, "Content-Type": "application/json"},
                json={"system_instruction": {"parts": [{"text": ASSISTANT_PROMPT}]}, "contents": contents},
            )
    except httpx.HTTPError:
        logger.exception("Assistant request failed")
        raise HTTPException(status_code=502, detail="The assistant is unavailable right now")

    if resp.status_code != 200:
        logger.error("Assistant returned HTTP %s", resp.status_code)
        raise HTTPException(status_code=502, detail="The assistant is unavailable right now")
    return {"reply": _assistant_reply(resp.json())}


@app.get("/dashboard/stats")
async def dashboard_stats(_user: dict = Depends(require_staff)):
    """Get dashboard statistics (staff only)."""
    if not sb:
        raise HTTPException(status_code=500, detail="Database not configured")

    # Active shipments
    active = sb.table("shipments").select("id", count="exact").in_(
        "status", ["active", "pending"]
    ).execute()

    # Offline drivers
    offline = sb.table("shipments").select("id", count="exact").eq(
        "status", "offline"
    ).execute()

    # Alerts today
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0).isoformat()
    alerts_today = sb.table("alerts").select("id", count="exact").gte(
        "created_at", today_start
    ).execute()

    # All shipments for on-time rate
    all_shipments = sb.table("shipments").select("id,status,estimated_arrival").not_.eq(
        "status", "pending"
    ).execute()

    total = len(all_shipments.data) if all_shipments.data else 0
    on_time = 0
    if all_shipments.data:
        for s in all_shipments.data:
            if s["status"] == "delivered":
                on_time += 1
            elif s["status"] in ("active",) and s.get("estimated_arrival"):
                eta = datetime.fromisoformat(s["estimated_arrival"].replace("Z", "+00:00"))
                if eta > datetime.now(timezone.utc):
                    on_time += 1

    on_time_rate = round((on_time / total * 100), 1) if total > 0 else 100.0

    return {
        "active_shipments": active.count or 0,
        "offline_drivers": offline.count or 0,
        "alerts_today": alerts_today.count or 0,
        "on_time_rate": on_time_rate,
    }


@app.get("/dashboard/shipments")
async def dashboard_shipments(_user: dict = Depends(require_staff)):
    """Get all shipments for dashboard table (staff only)."""
    if not sb:
        raise HTTPException(status_code=500, detail="Database not configured")

    result = sb.table("shipments").select("*").order("created_at", desc=True).execute()
    shipments = result.data or []

    # Enrich with delay risk
    enriched = []
    for s in shipments:
        delay_risk = "LOW"
        if s.get("estimated_arrival") and s["status"] in ("active", "offline"):
            eta = datetime.fromisoformat(s["estimated_arrival"].replace("Z", "+00:00"))
            now = datetime.now(timezone.utc)
            if s["status"] == "offline":
                delay_risk = "MEDIUM"
            if eta < now:
                delay_risk = "HIGH"
            elif eta < now + timedelta(hours=1):
                delay_risk = "MEDIUM"

        enriched.append({**s, "delay_risk": delay_risk})

    return {"shipments": enriched}


@app.get("/dashboard/alerts")
async def dashboard_alerts(
    severity: Optional[str] = Query(None, pattern="^(info|warning|critical)$", description="Filter by severity"),
    _user: dict = Depends(require_staff),
):
    """Get all recent alerts across all shipments (staff only)."""
    if not sb:
        raise HTTPException(status_code=500, detail="Database not configured")

    query = sb.table("alerts").select("*, shipments(tracking_id)").order(
        "created_at", desc=True
    ).limit(50)

    if severity:
        query = query.eq("severity", severity)

    result = query.execute()
    return {"alerts": result.data or []}


@app.get("/shipment-by-token/{share_token}", dependencies=[Depends(external_limit)])
async def get_shipment_by_token(share_token: str = Path(pattern=TOKEN_RE)):
    """Driver page data, looked up by the driver's share token. Returns only what the driver needs."""
    if not sb:
        raise HTTPException(status_code=500, detail="Database not configured")

    session = sb.table("tracking_sessions").select("*").eq("share_token", share_token).execute()
    if not session.data:
        raise HTTPException(status_code=404, detail="Invalid share token")

    session_data = session.data[0]
    shipment = sb.table("shipments").select(
        "tracking_id,driver_name,origin,destination,status,estimated_arrival"
    ).eq("id", session_data["shipment_id"]).execute()
    if not shipment.data:
        raise HTTPException(status_code=404, detail="Shipment not found")

    return {
        "shipment": shipment.data[0],
        "session": {"active": session_data["active"]},
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
