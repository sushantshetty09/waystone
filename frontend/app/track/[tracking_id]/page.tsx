"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { apiGet, apiPost } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import dynamic from "next/dynamic";
import Link from "next/link";
import Logo from "@/components/ui/Logo";
import ThemeToggle from "@/components/ui/ThemeToggle";

const TrackingMap = dynamic(() => import("@/components/MapView"), { ssr: false });

interface Shipment {
  id: string;
  tracking_id: string;
  driver_name: string;
  driver_phone: string;
  origin: string;
  destination: string;
  origin_lat: number;
  origin_lng: number;
  dest_lat: number;
  dest_lng: number;
  status: string;
  total_distance_km: number;
  estimated_arrival: string;
  started_at: string;
  created_at: string;
}

interface Segment {
  id: string;
  segment_index: number;
  start_lat: number;
  start_lng: number;
  end_lat: number;
  end_lng: number;
  distance_km: number;
  avg_speed_kmh: number | null;
  entered_at: string | null;
  exited_at: string | null;
}

interface LocationPing {
  lat: number;
  lng: number;
  speed_kmh: number;
  heading: number;
  is_predicted: boolean;
  recorded_at: string;
  network_status?: "online" | "offline";
}

interface AlertItem {
  id: string;
  type: string;
  message: string;
  severity: string;
  resolved: boolean;
  created_at: string;
}

interface Weather {
  description: string;
  wind_kmh: number;
  precipitation_mm: number;
  rain_chance_next_2hr: number;
  weather_code: number;
  is_severe: boolean;
  fetchTime?: string;
}

interface ShipmentResponse {
  shipment: Shipment;
  last_location: LocationPing | null;
  segments: Segment[];
  route_geometry: number[][] | null;
  location_history: LocationPing[];
}

export default function TrackingPage() {
  const params = useParams();
  const trackingId = params.tracking_id as string;

  const [shipment, setShipment] = useState<Shipment | null>(null);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [routeGeometry, setRouteGeometry] = useState<number[][] | null>(null);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [lastPing, setLastPing] = useState<LocationPing | null>(null);
  const [predictionTrail, setPredictionTrail] = useState<LocationPing[]>([]);
  const [weather, setWeather] = useState<Weather | null>(null);
  const [now, setNow] = useState(new Date());
  const [locationHistory, setLocationHistory] = useState<LocationPing[]>([]);
  const [banner, setBanner] = useState<{
    type: "offline" | "online";
    time: string;
  } | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const prevStatus = useRef<string>("");

  const loadData = useCallback(async () => {
    try {
      const data = await apiGet<ShipmentResponse>(
        `/shipment/${trackingId}`
      );

      setShipment(data.shipment);
      setLoadFailed(false);
      setSegments(data.segments);
      setRouteGeometry(data.route_geometry);
      if (data.last_location) setLastPing(data.last_location);
      if (data.location_history) setLocationHistory(data.location_history);

      // Load alerts
      const alertsData = await apiGet<{ alerts: AlertItem[] }>(
        `/shipment/${trackingId}/alerts`
      );
      setAlerts(alertsData.alerts);

      // Detect status transition for banner
      const newStatus = data.shipment.status;
      if (prevStatus.current === "offline" && newStatus === "active") {
        setBanner({
          type: "online",
          time: new Date().toLocaleTimeString(),
        });
        setTimeout(() => setBanner(null), 8000);
      } else if (
        prevStatus.current !== "offline" &&
        newStatus === "offline"
      ) {
        setBanner({
          type: "offline",
          time: new Date().toLocaleTimeString(),
        });
      } else if (newStatus !== "offline" && banner?.type === "offline") {
        setBanner(null);
      }
      prevStatus.current = newStatus;

      // Load weather for last known position
      const lat = data.last_location?.lat || data.shipment.origin_lat;
      const lng = data.last_location?.lng || data.shipment.origin_lng;
      try {
        const w = await apiGet<Weather>(
          `/weather?lat=${lat}&lng=${lng}`
        );
        setWeather({ ...w, fetchTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
      } catch {
        /* weather is optional */
      }
    } catch (err) {
      console.error("Failed to load shipment:", err);
      setLoadFailed(true);
    }
  }, [trackingId]);

  useEffect(() => {
    loadData();

    // Clock
    const clock = setInterval(() => setNow(new Date()), 1000);

    // Socket.IO subscription
    const socket = getSocket();
    socket.connect();
    socket.emit("dashboard:subscribe", { tracking_id: trackingId });
    socket.on("location:update", (data: LocationPing) => {
      if (data.is_predicted) {
        setPredictionTrail((prev) => [...prev, data]);
      } else {
        setLastPing(data);
        setLocationHistory((prev) => [...prev, data]);
      }
      loadData();
    });

    // Supabase Realtime
    const pingChannel = supabase
      .channel(`pings-${trackingId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "location_pings",
        },
        (payload) => {
          const ping = payload.new as LocationPing & {
            shipment_id: string;
          };
          if (ping.is_predicted) {
            setPredictionTrail((prev) => [...prev, ping]);
          } else {
            setLastPing(ping);
          }
        }
      )
      .subscribe();

    const alertChannel = supabase
      .channel(`alerts-${trackingId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "alerts",
        },
        (payload) => {
          setAlerts((prev) => [payload.new as AlertItem, ...prev]);
        }
      )
      .subscribe();

    // Refresh weather every 5 min
    const weatherInterval = setInterval(async () => {
      if (lastPing) {
        try {
          const w = await apiGet<Weather>(
            `/weather?lat=${lastPing.lat}&lng=${lastPing.lng}`
          );
          setWeather({ ...w, fetchTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
        } catch {
          /* optional */
        }
      }
    }, 300000);

    return () => {
      clearInterval(clock);
      clearInterval(weatherInterval);
      socket.off("location:update");
      socket.disconnect();
      supabase.removeChannel(pingChannel);
      supabase.removeChannel(alertChannel);
    };
  }, [trackingId, loadData]);

  async function handleStopTracking() {
    if (!shipment) return;
    try {
      await apiPost(`/shipment/${shipment.tracking_id}/stop-tracking`);
      loadData();
    } catch (err) {
      console.error("Failed to stop tracking:", err);
    }
  }

  function formatTimeAgo(ts: string) {
    if (!ts) return "—";
    const secs = (now.getTime() - new Date(ts).getTime()) / 1000;
    if (secs < 60) return `${Math.floor(secs)}s ago`;
    if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
    return `${Math.floor(secs / 3600)}h ago`;
  }

  function segmentState(seg: Segment): { label: string; tone: string } {
    if (seg.exited_at) return { label: "Done", tone: "good" };
    if (seg.entered_at) return { label: "Now", tone: "info" };
    return { label: "Ahead", tone: "" };
  }

  const currentSegmentIdx = segments.findIndex(
    (s) => s.entered_at && !s.exited_at
  );

  if (!shipment) {
    if (!loadFailed) return <div className="loading-state">Loading shipment…</div>;
    return (
      <div className="loading-state">
        <div className="max-w-sm px-6 text-center">
          <h1 className="title !text-3xl text-[var(--text)]">We couldn&apos;t load {trackingId}</h1>
          <p className="mt-3">Check the tracking ID, or try again in a minute if the server is starting up.</p>
          <div className="mt-6 flex justify-center gap-3">
            <button type="button" onClick={loadData} className="btn btn-primary">Try again</button>
            <Link href="/dashboard" className="btn btn-outline">Control tower</Link>
          </div>
        </div>
      </div>
    );
  }

  const isOnline = shipment.status === "active";
  const isOffline = shipment.status === "offline";
  const canStop = shipment.status !== "stopped" && shipment.status !== "delivered";
  const statusText = isOnline ? "Live" : isOffline ? "Offline, position predicted" : shipment.status.charAt(0).toUpperCase() + shipment.status.slice(1);
  const statusTone = isOnline ? "good" : isOffline ? "bad" : shipment.status === "pending" ? "warn" : "";
  const eta = shipment.estimated_arrival
    ? new Date(shipment.estimated_arrival).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : "–";
  const doneCount = segments.filter((s) => s.exited_at).length;

  return (
    <div className="shipment-layout">
      <div className="shipment-panel">
        <div className="flex h-16 items-center justify-between pl-6 pr-4">
          <Link href="/dashboard" aria-label="Back to control tower"><Logo /></Link>
          <ThemeToggle />
        </div>

        {banner && (
          <div role="status" className={`notice ${banner.type === "offline" ? "bad" : "good"} !rounded-none !px-6`}>
            {banner.type === "offline"
              ? `Driver offline since ${banner.time}. The map shows a predicted position.`
              : `Driver back online at ${banner.time}.`}
          </div>
        )}

        <section>
          <span className={`status ${statusTone}`}>{statusText}</span>
          <h1 className="mt-2 text-[30px] font-black leading-[1.05] tracking-[-0.04em]">
            {shipment.origin.split(",")[0]} to {shipment.destination.split(",")[0]}
          </h1>
          <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[15px]">
            <dt className="text-[var(--text-muted)]">Arrives</dt><dd className="font-bold">{eta}</dd>
            <dt className="text-[var(--text-muted)]">Last position</dt><dd>{lastPing ? formatTimeAgo(lastPing.recorded_at) : "None yet"}</dd>
            <dt className="text-[var(--text-muted)]">Driver</dt><dd>{shipment.driver_name || "Not named"}, <a className="text-link" href={`tel:${shipment.driver_phone}`}>{shipment.driver_phone}</a></dd>
            <dt className="text-[var(--text-muted)]">Tracking ID</dt><dd className="font-mono">{shipment.tracking_id}</dd>
          </dl>
          {canStop && <button type="button" className="btn btn-outline btn-sm mt-5" onClick={handleStopTracking}>Stop tracking</button>}
        </section>

        {weather && (
          <section>
            <h2 className="text-lg font-extrabold tracking-[-0.03em]">Weather at the truck</h2>
            {weather.is_severe && <p className="notice bad mt-3">Severe weather warning</p>}
            <p className="mt-2 text-[15px]">
              <strong>{weather.description}</strong>. Wind {weather.wind_kmh} km/h, rain {weather.precipitation_mm} mm,
              {" "}{weather.rain_chance_next_2hr}% chance of rain in the next 2 hours.
            </p>
            <p className="mt-1 text-[13px] text-[var(--text-muted)]">Checked at {weather.fetchTime}</p>
          </section>
        )}

        <section>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-extrabold tracking-[-0.03em]">Segments</h2>
            <span className="text-sm text-[var(--text-muted)]">{doneCount} of {segments.length} done</span>
          </div>
          <ol className="mt-3">
            {segments.map((seg, i) => {
              const state = segmentState(seg);
              const current = i === currentSegmentIdx;
              return (
                <li key={seg.id} className={`-mx-3 grid grid-cols-[34px_1fr_auto_64px] items-center gap-3 rounded-md px-3 py-2 text-[15px] ${current ? "bg-[var(--surface-elevated)] font-bold" : ""}`}>
                  <span className={`flex h-[34px] w-[28px] items-end justify-center rounded-t-full border-[1.5px] border-[#17191b] pb-0.5 text-[13px] font-black text-[#17191b] ${seg.entered_at ? "bg-[#f6be00]" : "bg-white"}`}>{seg.segment_index + 1}</span>
                  <span className="tabular-nums">{seg.distance_km} km</span>
                  <span className="tabular-nums text-[var(--text-muted)]">{seg.avg_speed_kmh ? `${seg.avg_speed_kmh} km/h` : ""}</span>
                  <span className={`status ${state.tone}`}>{state.label}</span>
                </li>
              );
            })}
          </ol>
        </section>

        <section>
          <h2 className="text-lg font-extrabold tracking-[-0.03em]">Alerts</h2>
          {alerts.length === 0 && <p className="mt-2 text-[15px] text-[var(--text-muted)]">Nothing to report on this trip.</p>}
          {alerts.map((a) => (
            <div key={a.id} className={`border-b border-[var(--border)] py-3 last:border-0 ${a.resolved ? "opacity-70" : ""}`}>
              <div className="flex items-baseline justify-between gap-3">
                <span className={`status ${a.severity === "critical" ? "bad" : a.severity === "warning" ? "warn" : "info"}`}>{a.severity.charAt(0).toUpperCase() + a.severity.slice(1)}</span>
                <span className="text-[13px] text-[var(--text-muted)]">{formatTimeAgo(a.created_at)}</span>
              </div>
              <p className="mt-1 text-[15px] leading-snug">{a.message}</p>
            </div>
          ))}
        </section>
      </div>

      <div className="shipment-map">
        <TrackingMap
          shipment={shipment}
          routeGeometry={routeGeometry}
          segments={segments}
          lastPing={lastPing}
          predictionTrail={predictionTrail}
          locationHistory={locationHistory}
          isOnline={isOnline}
        />
      </div>
    </div>
  );
}
