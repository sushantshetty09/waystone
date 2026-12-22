"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import L from "leaflet";
import { baseTiles } from "@/lib/map-tiles";

// Fix default Leaflet icons (only in browser)
if (typeof window !== "undefined") {
  delete (L.Icon.Default.prototype as any)._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: "/marker-icon-2x.png",
    iconUrl: "/marker-icon.png",
    shadowUrl: "/marker-shadow.png",
  });
}

// ── Types ──
interface Shipment {
  id: string; tracking_id: string; origin: string; destination: string;
  status: string; driver_name: string; estimated_arrival: string;
  delay_risk?: string; coords?: [number, number]; eta?: string;
  origin_lat?: number; origin_lng?: number; dest_lat?: number; dest_lng?: number;
}

interface DriverState {
  id: string; shipment: Shipment;
  currentPos: [number, number]; routeCoords: [number, number][];
  traveledCoords: [number, number][]; routeIndex: number;
  speed: number; etaMinutes: number; distLeftKm: number;
  rerouted: boolean; rerouteTime: number;
  marker: L.Marker | null; routeLine: L.Polyline | null;
  traveledLine: L.Polyline | null; rerouteLine: L.Polyline | null;
}

interface DashboardMapProps {
  shipments: Shipment[];
  filter: "all" | "at-risk" | "delayed";
  onAskAssistant: (prompt: string) => void;
  fitAllTrigger: number;
}

// ── Constants ──
const DEMO_SHIPMENTS: Shipment[] = [
  { id:"WS-001", tracking_id:"WS-001", origin:"Mumbai", destination:"Delhi", coords:[19.076,72.877], status:"delayed", driver_name:"Rajan K", eta:"2h overdue", estimated_arrival:"" },
  { id:"WS-002", tracking_id:"WS-002", origin:"Bengaluru", destination:"Chennai", coords:[12.971,77.594], status:"active", driver_name:"Suresh M", eta:"On time", estimated_arrival:"" },
  { id:"WS-003", tracking_id:"WS-003", origin:"Kolkata", destination:"Hyderabad", coords:[22.572,88.363], status:"pending", driver_name:"Amit P", eta:"45min delay", estimated_arrival:"" },
  { id:"WS-004", tracking_id:"WS-004", origin:"Pune", destination:"Ahmedabad", coords:[18.520,73.856], status:"delayed", driver_name:"Vikram S", eta:"3h overdue", estimated_arrival:"" },
  { id:"WS-005", tracking_id:"WS-005", origin:"Jaipur", destination:"Lucknow", coords:[26.912,75.787], status:"active", driver_name:"Deepak R", eta:"On time", estimated_arrival:"" },
  { id:"WS-006", tracking_id:"WS-006", origin:"Surat", destination:"Nagpur", coords:[21.170,72.831], status:"pending", driver_name:"Kiran B", eta:"1h delay", estimated_arrival:"" },
];

const DEST_COORDS: Record<string, [number, number]> = {
  Delhi:[28.7041,77.1025], Chennai:[13.0827,80.2707], Hyderabad:[17.385,78.4867],
  Ahmedabad:[23.0225,72.5714], Lucknow:[26.8467,80.9462], Nagpur:[21.1458,79.0882],
  Mumbai:[19.076,72.877], Bengaluru:[12.9716,77.5946], Kolkata:[22.5726,88.3639],
  Pune:[18.5204,73.8567], Jaipur:[26.9124,75.7873], Surat:[21.1702,72.8311],
};

const HEATZONES = [
  { name:"Delhi", coords:[28.7041,77.1025] as [number,number] },
  { name:"Mumbai", coords:[19.076,72.877] as [number,number] },
  { name:"Chennai", coords:[13.0827,80.2707] as [number,number] },
  { name:"Kolkata", coords:[22.5726,88.3639] as [number,number] },
  { name:"Hyderabad", coords:[17.385,78.4867] as [number,number] },
];

const CORRIDORS: [number,number][][] = [
  [[19.076,72.877],[28.7041,77.1025]], [[12.9716,77.5946],[13.0827,80.2707]],
  [[22.5726,88.3639],[17.385,78.4867]], [[28.7041,77.1025],[18.5204,73.8567]],
];

const COLORS = { good: "#1f8a54", warn: "#f6be00", bad: "#c9352b", route: "#2f6fbe" };

// ── Helpers ──
function escapeHtml(value: string): string {
  return (value || "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function haversine(a:[number,number], b:[number,number]): number {
  const R = 6371;
  const dLat = (b[0]-a[0]) * Math.PI/180;
  const dLng = (b[1]-a[1]) * Math.PI/180;
  const s = Math.sin(dLat/2)**2 + Math.cos(a[0]*Math.PI/180)*Math.cos(b[0]*Math.PI/180)*Math.sin(dLng/2)**2;
  return R * 2 * Math.asin(Math.sqrt(s));
}

function minDistFromRoute(pos:[number,number], route:[number,number][]): number {
  let min = Infinity;
  for (let i = 0; i < route.length; i++) {
    const d = haversine(pos, route[i]);
    if (d < min) min = d;
  }
  return min * 1000; // meters
}

function animateMarker(marker: L.Marker, newLL: L.LatLng, dur = 800) {
  const start = marker.getLatLng();
  const t0 = performance.now();
  function frame(now: number) {
    const t = Math.min((now - t0) / dur, 1);
    const ease = t < 0.5 ? 2*t*t : -1+(4-2*t)*t;
    marker.setLatLng([
      start.lat + (newLL.lat - start.lat) * ease,
      start.lng + (newLL.lng - start.lng) * ease,
    ]);
    if (t < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function originOf(s: Shipment): [number, number] {
  if (s.origin_lat != null && s.origin_lng != null) return [s.origin_lat, s.origin_lng];
  return s.coords || DEST_COORDS[s.origin] || [20, 78];
}

function destinationOf(s: Shipment): [number, number] {
  if (s.dest_lat != null && s.dest_lng != null) return [s.dest_lat, s.dest_lng];
  const origin = originOf(s);
  return DEST_COORDS[s.destination] || [origin[0] + 3, origin[1] + 2];
}

function statusColor(s: Shipment): string {
  if (s.status === "delayed" || s.status === "offline") return COLORS.bad;
  if (s.status === "pending" || s.delay_risk === "HIGH" || s.delay_risk === "MEDIUM") return COLORS.warn;
  return COLORS.good;
}

function driverIcon(): L.DivIcon {
  return L.divIcon({
    className: "",
    html: `<div class="pin live" style="--pin:${COLORS.route}"></div>`,
    iconSize: [16, 16], iconAnchor: [8, 8], popupAnchor: [0, -10],
  });
}

function shipmentIcon(color: string): L.DivIcon {
  return L.divIcon({
    className: "",
    html: `<div class="pin" style="--pin:${color}"></div>`,
    iconSize: [16, 16], iconAnchor: [8, 8], popupAnchor: [0, -10],
  });
}

async function fetchOSRMRoute(from:[number,number], to:[number,number]): Promise<[number,number][]|null> {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.routes?.[0]) {
      return data.routes[0].geometry.coordinates.map((c: number[]) => [c[1], c[0]] as [number,number]);
    }
  } catch (e) { console.warn("OSRM fetch failed", e); }
  return null;
}

function straightLineRoute(from:[number,number], to:[number,number]): [number,number][] {
  const pts: [number,number][] = [];
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push([from[0]+(to[0]-from[0])*t, from[1]+(to[1]-from[1])*t]);
  }
  return pts;
}

export default function DashboardMap({ shipments, filter, onAskAssistant, fitAllTrigger }: DashboardMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const driversRef = useRef<Map<string, DriverState>>(new Map());
  const intervalsRef = useRef<number[]>([]);
  const layersRef = useRef<L.Layer[]>([]);
  const [simMode] = useState(true);
  const [rerouteBanner, setRerouteBanner] = useState<string|null>(null);
  const onAskAssistantRef = useRef(onAskAssistant);
  onAskAssistantRef.current = onAskAssistant;

  const isDemo = shipments.length === 0;
  const displayShipments = isDemo ? DEMO_SHIPMENTS : shipments;

  const filtered = displayShipments.filter((s) => {
    if (filter === "all") return true;
    if (filter === "delayed" && (s.status === "delayed" || s.status === "offline")) return true;
    if (filter === "at-risk" && (s.status === "pending" || s.delay_risk === "HIGH" || s.delay_risk === "MEDIUM")) return true;
    return false;
  });

  // Init map
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [20.5937, 78.9629], zoom: 5, zoomControl: false,
      attributionControl: true,
    });
    L.control.zoom({ position: "topright" }).addTo(map);
    baseTiles().addTo(map);
    mapRef.current = map;

    // Static layers: corridors
    CORRIDORS.forEach(c => {
      const l = L.polyline(c, { color:COLORS.route, weight:8, opacity:0.12 }).addTo(map);
      layersRef.current.push(l);
    });
    // Heatzones
    HEATZONES.forEach(z => {
      const c = L.circle(z.coords, { radius:80000, color:COLORS.bad, fillColor:COLORS.bad, fillOpacity:0.10, weight:1 }).addTo(map);
      c.bindTooltip("Congestion-prone area", { direction:"top", className:"leaflet-tooltip-custom" });
      layersRef.current.push(c);
    });

    return () => { map.remove(); mapRef.current = null; };
  }, []);

  // Cleanup all driver layers
  const clearDrivers = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    driversRef.current.forEach(d => {
      if (d.marker) map.removeLayer(d.marker);
      if (d.routeLine) map.removeLayer(d.routeLine);
      if (d.traveledLine) map.removeLayer(d.traveledLine);
      if (d.rerouteLine) map.removeLayer(d.rerouteLine);
    });
    driversRef.current.clear();
    intervalsRef.current.forEach(id => clearInterval(id));
    intervalsRef.current = [];
  }, []);

  // Build popups
  const buildPopup = useCallback((d: DriverState) => {
    const s = d.shipment;
    const col = statusColor(s);
    const tone = col === COLORS.bad ? "bad" : col === COLORS.warn ? "warn" : "good";
    const statusLabel = s.status === "active" ? "On track" : escapeHtml(s.status);
    const row = (label: string, value: string) =>
      `<span style="color:var(--text-muted)">${label}</span><span style="text-align:right;font-weight:600">${value}</span>`;
    return `<div style="min-width:220px">
      <div style="display:flex;justify-content:space-between;gap:12px;margin-bottom:8px">
        <span style="font-family:var(--font-mono);font-weight:700">${escapeHtml(s.tracking_id)}</span>
        <span class="status ${tone}">${statusLabel}</span>
      </div>
      <div style="font-size:16px;font-weight:800;letter-spacing:-.02em;margin-bottom:8px">${escapeHtml(s.origin)} to ${escapeHtml(s.destination)}</div>
      <div style="display:grid;grid-template-columns:auto 1fr;gap:3px 12px;font-size:13px;margin-bottom:12px">
        ${row("Driver", escapeHtml(s.driver_name))}
        ${row("Speed", `${Math.round(d.speed)} km/h`)}
        ${row("Time left", d.etaMinutes > 0 ? `${Math.floor(d.etaMinutes / 60)}h ${d.etaMinutes % 60}m` : "Arrived")}
        ${row("Distance left", `${d.distLeftKm.toFixed(1)} km`)}
      </div>
      <button type="button" data-ask-shipment="${escapeHtml(s.id)}" class="btn btn-primary btn-sm" style="width:100%">Ask about this trip</button>
    </div>`;
  }, []);

  // Popups are plain HTML, so their button is handled by delegation.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const onClick = (e: MouseEvent) => {
      const button = (e.target as HTMLElement).closest<HTMLElement>("[data-ask-shipment]");
      const s = button && driversRef.current.get(button.dataset.askShipment || "")?.shipment;
      if (!s) return;
      onAskAssistantRef.current(`Shipment ${s.tracking_id} from ${s.origin} to ${s.destination} is ${s.status}. Analyze delay risks and suggest route optimizations.`);
    };
    container.addEventListener("click", onClick, true);
    return () => container.removeEventListener("click", onClick, true);
  }, []);

  // Init drivers + simulation
  useEffect(() => {
    const map = mapRef.current;
    if (!map || filtered.length === 0) return;

    clearDrivers();
    let cancelled = false;
    const originMarkers: L.Marker[] = [];

    const initDrivers = async () => {
      for (const s of filtered) {
        const origin = originOf(s);
        const destCoord = destinationOf(s);

        let route = await fetchOSRMRoute(origin, destCoord);
        if (cancelled) return;
        if (!route || route.length < 2) route = straightLineRoute(origin, destCoord);

        const color = statusColor(s);
        const isDelayed = color === COLORS.bad;

        // Origin/destination markers
        const originMarker = L.marker(origin, { icon: shipmentIcon(color) }).addTo(map);
        originMarker.bindTooltip(escapeHtml(s.origin), { direction: "top", className: "leaflet-tooltip-custom" });
        originMarkers.push(originMarker);

        // Route line
        const routeLine = L.polyline(route, {
          color: COLORS.route, weight: 3, opacity: 0.6,
          dashArray: isDelayed ? "8, 8" : undefined,
        }).addTo(map);

        // Traveled line
        const traveledLine = L.polyline([], { color: COLORS.good, weight: 3, opacity: 0.8 }).addTo(map);

        // Driver marker
        const marker = L.marker(origin, { icon: driverIcon(), zIndexOffset: 1000 }).addTo(map);

        const totalDist = route.reduce((sum, pt, i) => i === 0 ? 0 : sum + haversine(route[i-1], pt), 0);
        const baseSpeed = 40 + Math.random() * 30;

        const state: DriverState = {
          id: s.id, shipment: s, currentPos: [...origin],
          routeCoords: route, traveledCoords: [[...origin]],
          routeIndex: 0, speed: baseSpeed,
          etaMinutes: Math.round((totalDist / baseSpeed) * 60),
          distLeftKm: totalDist, rerouted: false, rerouteTime: 0,
          marker, routeLine, traveledLine, rerouteLine: null,
        };

        // Bind initial popup
        marker.bindPopup(buildPopup(state));
        driversRef.current.set(s.id, state);
      }

      // Fit map
      const allPts = filtered.flatMap(s => [originOf(s), destinationOf(s)]);
      if (allPts.length > 0) {
        map.fitBounds(L.latLngBounds(allPts), { padding: [50, 50], maxZoom: 10 });
      }

      // Simulation loop
      if (simMode) {
        const simInterval = window.setInterval(() => {
          driversRef.current.forEach((d) => {
            if (d.routeIndex >= d.routeCoords.length - 1) return;

            // Advance along route
            const stepsPerTick = 1 + Math.floor(Math.random() * 2);
            d.routeIndex = Math.min(d.routeIndex + stepsPerTick, d.routeCoords.length - 1);
            const newPos = d.routeCoords[d.routeIndex];
            d.currentPos = [...newPos];

            // Update traveled path (cap at 50)
            d.traveledCoords.push([...newPos]);
            if (d.traveledCoords.length > 50) d.traveledCoords.shift();
            d.traveledLine?.setLatLngs(d.traveledCoords);

            // Animate marker
            if (d.marker) {
              animateMarker(d.marker, L.latLng(newPos[0], newPos[1]), 2500);
            }

            // Recalc ETA
            let remaining = 0;
            for (let i = d.routeIndex; i < d.routeCoords.length - 1; i++) {
              remaining += haversine(d.routeCoords[i], d.routeCoords[i + 1]);
            }
            d.distLeftKm = remaining;
            d.speed = 40 + Math.random() * 30;
            d.etaMinutes = Math.round((remaining / d.speed) * 60);

            // Update popup content
            if (d.marker) d.marker.setPopupContent(buildPopup(d));
          });
        }, 3000);
        intervalsRef.current.push(simInterval);

        // Reroute simulation for delayed shipments after 15s
        const rerouteTimeout = window.setTimeout(() => {
          driversRef.current.forEach((d) => {
            if (d.shipment.status !== "delayed") return;
            if (d.rerouted) return;
            d.rerouted = true;

            setRerouteBanner(`${d.shipment.tracking_id}: off route, finding a new one`);
            setTimeout(() => setRerouteBanner(null), 4000);

            // Visual: mark old route orange briefly
            if (d.routeLine) d.routeLine.setStyle({ color: COLORS.warn, opacity: 0.9 });
            setTimeout(() => {
              if (d.routeLine) d.routeLine.setStyle({ color: COLORS.route, opacity: 0.4 });
            }, 3000);

            // Reroute from current position
            const dest = d.routeCoords[d.routeCoords.length - 1];
            fetchOSRMRoute(d.currentPos, dest).then(newRoute => {
              const currentMap = mapRef.current;
              if (newRoute && newRoute.length > 2 && currentMap) {
                // Remove old route, draw new
                if (d.routeLine) currentMap.removeLayer(d.routeLine);
                d.routeCoords = newRoute;
                d.routeIndex = 0;
                d.routeLine = L.polyline(newRoute, { color: COLORS.warn, weight: 3, opacity: 0.8 }).addTo(currentMap);
                // Fade to blue after 3s
                setTimeout(() => {
                  if (d.routeLine) d.routeLine.setStyle({ color: COLORS.route, opacity: 0.6 });
                }, 3000);
              }
            });
          });
        }, 15000);
        intervalsRef.current.push(rerouteTimeout as any);
      }
    };

    initDrivers();

    return () => {
      cancelled = true;
      originMarkers.forEach((m) => m.remove());
      clearDrivers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered.length, simMode, clearDrivers, buildPopup]);

  // Fit all trigger
  useEffect(() => {
    const map = mapRef.current;
    if (!map || fitAllTrigger === 0) return;
    const pts: [number, number][] = [];
    driversRef.current.forEach(d => pts.push(d.currentPos));
    if (pts.length > 0) map.fitBounds(L.latLngBounds(pts), { padding: [50, 50], maxZoom: 10 });
  }, [fitAllTrigger]);

  return (
    <div className="relative z-0 h-full w-full">
      <div ref={containerRef} className="h-full w-full" />

      <div className="pointer-events-none absolute left-3 top-3 z-[1000] flex max-w-[calc(100%-80px)] flex-col items-start gap-2">
        <div className="notice !bg-[var(--surface)] border border-[var(--border)] !py-2 !text-[13px]">{isDemo ? "Sample trips with simulated movement" : "Movement is simulated. Open a shipment for its live position."}</div>
        {rerouteBanner && <div role="status" className="notice !bg-[#f6be00] !py-2 !text-[13px] text-[#17191b]">{rerouteBanner}</div>}
      </div>

      <div className="map-legend hidden sm:block">
        {[
          [COLORS.route, "Truck", "legend-dot"],
          [COLORS.good, "Driven", "legend-line"],
          [COLORS.route, "Planned", "legend-line"],
          [COLORS.warn, "Rerouted", "legend-line"],
          [COLORS.bad, "Congestion-prone", "legend-dot"],
        ].map(([color, label, shape]) => (
          <div key={label} className="legend-item">
            <span className={shape} style={{ background: color }} />{label}
          </div>
        ))}
      </div>
    </div>
  );
}
