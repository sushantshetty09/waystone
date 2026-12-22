"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useParams } from "next/navigation";
import { apiGet, apiPost } from "@/lib/api";
import { getSocket, disconnectSocket } from "@/lib/socket";
import Logo from "@/components/ui/Logo";

interface ShipmentInfo {
  tracking_id: string;
  origin: string;
  destination: string;
  driver_phone: string;
}

interface SessionInfo {
  active: boolean;
  share_token: string;
  shipment_id: string;
}

/** A buffered GPS ping waiting to be sent */
interface BufferedPing {
  lat: number;
  lng: number;
  speed_kmh: number;
  heading: number;
  timestamp: number; // ms epoch
  networkStatus: "online" | "offline";
}

// Keeps its original name so pings already saved on drivers' phones still sync.
const DB_NAME = "astra_tracking";
const DB_STORE = "ping_buffer";
const DB_VERSION = 1;

/** Open IndexedDB for ping buffering */
function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DB_STORE)) {
        db.createObjectStore(DB_STORE, {
          keyPath: "id",
          autoIncrement: true,
        });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Save a ping to local buffer */
async function bufferPing(ping: BufferedPing) {
  try {
    const db = await openDB();
    const tx = db.transaction(DB_STORE, "readwrite");
    tx.objectStore(DB_STORE).add(ping);
    await new Promise<void>((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    db.close();
  } catch (e) {
    console.warn("Failed to buffer ping:", e);
  }
}

/** Read and clear all buffered pings */
async function drainBuffer(): Promise<BufferedPing[]> {
  try {
    const db = await openDB();
    const tx = db.transaction(DB_STORE, "readwrite");
    const store = tx.objectStore(DB_STORE);

    const all: BufferedPing[] = await new Promise((res, rej) => {
      const req = store.getAll();
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });

    // Clear all after reading
    store.clear();
    await new Promise<void>((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    db.close();
    return all;
  } catch {
    return [];
  }
}

export default function DriverTrackingPage() {
  const params = useParams();
  const shareToken = params.share_token as string;

  const [shipment, setShipment] = useState<ShipmentInfo | null>(null);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [tracking, setTracking] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [status, setStatus] = useState<
    "idle" | "requesting" | "active" | "reconnecting" | "stopped" | "error" | "background" | "offline"
  >("idle");
  const [error, setError] = useState("");
  const [pingCount, setPingCount] = useState(0);
  const [bufferedCount, setBufferedCount] = useState(0);
  const [networkOnline, setNetworkOnline] = useState(true);

  const watchId = useRef<number | null>(null);
  const lastPosition = useRef<{
    lat: number;
    lng: number;
    time: number;
  } | null>(null);
  const pingInterval = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttempts = useRef(0);
  const currentPosition = useRef<{
    lat: number;
    lng: number;
    speed: number;
    heading: number;
  } | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const visibilityHandlerRef = useRef<(() => void) | null>(null);

  // Load shipment info
  useEffect(() => {
    (async () => {
      try {
        const data = await apiGet<{
          shipment: ShipmentInfo;
          session: SessionInfo;
        }>(`/shipment-by-token/${shareToken}`);
        setShipment(data.shipment);
        setSession(data.session);
        if (!data.session.active) {
          setStopped(true);
          setStatus("stopped");
        }
      } catch {
        setError("Invalid or expired tracking link.");
      }
    })();
  }, [shareToken]);

  // Network status detection
  useEffect(() => {
    const handleOnline = () => {
      setNetworkOnline(true);
      if (tracking) flushBuffer();
    };
    const handleOffline = () => {
      setNetworkOnline(false);
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    setNetworkOnline(navigator.onLine);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [tracking]);

  // Calculate speed & heading from two positions
  const calcSpeedAndHeading = useCallback(
    (
      lat: number,
      lng: number
    ): { speed: number; heading: number } => {
      if (!lastPosition.current) {
        lastPosition.current = { lat, lng, time: Date.now() };
        return { speed: 0, heading: 0 };
      }

      const prev = lastPosition.current;
      const timeDiffSec = (Date.now() - prev.time) / 1000;
      if (timeDiffSec < 1) return { speed: 0, heading: 0 };

      // Haversine distance
      const R = 6371;
      const dLat = ((lat - prev.lat) * Math.PI) / 180;
      const dLng = ((lng - prev.lng) * Math.PI) / 180;
      const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos((prev.lat * Math.PI) / 180) *
          Math.cos((lat * Math.PI) / 180) *
          Math.sin(dLng / 2) ** 2;
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      const dist = R * c; // km

      const speed = (dist / timeDiffSec) * 3600; // km/h

      // Bearing
      const y =
        Math.sin(((lng - prev.lng) * Math.PI) / 180) *
        Math.cos((lat * Math.PI) / 180);
      const x =
        Math.cos((prev.lat * Math.PI) / 180) *
          Math.sin((lat * Math.PI) / 180) -
        Math.sin((prev.lat * Math.PI) / 180) *
          Math.cos((lat * Math.PI) / 180) *
          Math.cos(((lng - prev.lng) * Math.PI) / 180);
      const heading =
        ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;

      lastPosition.current = { lat, lng, time: Date.now() };
      return {
        speed: Math.round(speed * 10) / 10,
        heading: Math.round(heading),
      };
    },
    []
  );

  /** Request Screen Wake Lock to keep tracking alive in background */
  async function requestWakeLock() {
    try {
      if ("wakeLock" in navigator) {
        wakeLockRef.current = await (
          navigator as Navigator & {
            wakeLock: {
              request: (
                type: string
              ) => Promise<WakeLockSentinel>;
            };
          }
        ).wakeLock.request("screen");
        console.log("[WakeLock] Acquired");
      }
    } catch (e) {
      console.warn("[WakeLock] Failed:", e);
    }
  }

  function releaseWakeLock() {
    if (wakeLockRef.current) {
      wakeLockRef.current.release();
      wakeLockRef.current = null;
      console.log("[WakeLock] Released");
    }
  }

  /** Flush buffered pings to server via socket */
  async function flushBuffer() {
    const buffered = await drainBuffer();
    if (buffered.length === 0) return;

    const socket = getSocket();
    if (!socket.connected || !shipment) return;

    console.log(
      `[Buffer] Flushing ${buffered.length} buffered pings`
    );

    for (const ping of buffered) {
      socket.emit("driver:ping", {
        tracking_id: shipment.tracking_id,
        share_token: shareToken,
        lat: ping.lat,
        lng: ping.lng,
        speed_kmh: ping.speed_kmh,
        heading: ping.heading,
        network_status: ping.networkStatus,
        buffered_at: new Date(ping.timestamp).toISOString(),
      });
    }

    setBufferedCount(0);
    setPingCount((p) => p + buffered.length);
  }

  function startTracking() {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by your browser.");
      return;
    }
    if (!session || !shipment) return;

    setTracking(true);
    setStatus("active");

    // Request wake lock for background tracking
    requestWakeLock();

    const socket = getSocket();
    socket.connect();

    // Handle socket events
    socket.on("tracking:stopped", () => {
      stopTracking();
    });

    socket.on("disconnect", () => {
      if (tracking && !stopped) {
        setStatus("reconnecting");
        reconnectAttempts.current = 0;
        attemptReconnect();
      }
    });

    socket.on("connect", () => {
      if (
        status === "reconnecting" ||
        status === "background"
      ) {
        setStatus("active");
        reconnectAttempts.current = 0;
        flushBuffer();
      }
    });

    // Handle visibility change for background tracking
    const handleVisibility = () => {
      if (document.hidden) {
        setStatus("background");
        requestWakeLock();
      } else {
        if (tracking && !stopped) {
          setStatus("active");
          requestWakeLock();
          flushBuffer();
        }
      }
    };
    document.addEventListener(
      "visibilitychange",
      handleVisibility
    );
    visibilityHandlerRef.current = handleVisibility;

    // Watch position with high accuracy
    watchId.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const { speed, heading } = calcSpeedAndHeading(
          latitude,
          longitude
        );
        currentPosition.current = {
          lat: latitude,
          lng: longitude,
          speed,
          heading,
        };
      },
      (err) => {
        console.error("Geolocation error:", err);
        setError(`Location error: ${err.message}`);
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 10000,
      }
    );

    // Send pings every 10 seconds — buffer if offline/background
    pingInterval.current = setInterval(async () => {
      if (!currentPosition.current) return;
      const pos = currentPosition.current;
      const isOnline = navigator.onLine;

      const pingData: BufferedPing = {
        lat: pos.lat,
        lng: pos.lng,
        speed_kmh: pos.speed,
        heading: pos.heading,
        timestamp: Date.now(),
        networkStatus: isOnline ? "online" : "offline",
      };

      if (isOnline && socket.connected) {
        socket.emit("driver:ping", {
          tracking_id: shipment.tracking_id,
          share_token: shareToken,
          lat: pos.lat,
          lng: pos.lng,
          speed_kmh: pos.speed,
          heading: pos.heading,
          network_status: isOnline ? "online" : "offline",
        });
        setPingCount((p) => p + 1);
      } else {
        await bufferPing(pingData);
        setBufferedCount((c) => c + 1);
      }
    }, 10000);
  }

  function attemptReconnect() {
    const maxAttempts = 10;
    const interval = setInterval(() => {
      reconnectAttempts.current += 1;
      const socket = getSocket();

      if (socket.connected) {
        clearInterval(interval);
        setStatus("active");
        flushBuffer();
        return;
      }

      if (reconnectAttempts.current >= maxAttempts) {
        clearInterval(interval);
        setStatus("error");
        setError(
          "Could not reconnect. Please refresh the page."
        );
        return;
      }

      socket.connect();
    }, 15000);
  }

  async function stopTracking() {
    setTracking(false);
    setStopped(true);
    setStatus("stopped");

    // Release wake lock
    releaseWakeLock();

    // Remove visibility listener
    if (visibilityHandlerRef.current) {
      document.removeEventListener(
        "visibilitychange",
        visibilityHandlerRef.current
      );
      visibilityHandlerRef.current = null;
    }

    // Flush any remaining buffered pings before stopping
    await flushBuffer();

    // Stop watching position
    if (watchId.current !== null) {
      navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
    }

    // Stop ping interval
    if (pingInterval.current) {
      clearInterval(pingInterval.current);
      pingInterval.current = null;
    }

    // Disconnect socket
    disconnectSocket();

    // Call API to stop tracking
    if (shipment) {
      try {
        await apiPost(
          `/shipment/${shipment.tracking_id}/stop-tracking`
        );
      } catch {
        // Best effort
      }
    }
  }

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (watchId.current !== null)
        navigator.geolocation.clearWatch(watchId.current);
      if (pingInterval.current)
        clearInterval(pingInterval.current);
      releaseWakeLock();
      if (visibilityHandlerRef.current) {
        document.removeEventListener(
          "visibilitychange",
          visibilityHandlerRef.current
        );
      }
      disconnectSocket();
    };
  }, []);

  if (error && !shipment) {
    return (
      <main className="driver-page">
        <Logo />
        <h1 className="title mt-16">This link doesn&apos;t work</h1>
        <p className="lede mt-4">It may have expired, or the connection dropped. Reload the page, and if it still fails ask dispatch for a new link.</p>
        <button type="button" className="btn btn-primary mt-8" onClick={() => window.location.reload()}>Reload</button>
      </main>
    );
  }

  if (!shipment || !session) return <div className="loading-state">Loading your trip…</div>;

  const position = currentPosition.current;
  const offline = tracking && !networkOnline;

  return (
    <main className="driver-page">
      <div className="flex items-center justify-between">
        <Logo />
        <span className="font-mono text-sm text-[var(--text-muted)]">{shipment.tracking_id}</span>
      </div>

      <h1 className="mt-10 text-[40px] font-black leading-[1.02] tracking-[-0.045em]">
        {shipment.origin.split(",")[0]} to {shipment.destination.split(",")[0]}
      </h1>

      <div className="mt-8" role="status">
        {status === "idle" && <p className="lede">Tap start when you leave. Dispatch will see your location until you tap stop.</p>}
        {status === "requesting" && <p className="notice">Asking for your location. Tap Allow if your phone asks.</p>}
        {offline && (
          <div className="notice warn">
            <p className="text-lg font-extrabold">No signal. Keep driving.</p>
            <p className="font-normal text-[var(--text)]">{bufferedCount} positions saved on this phone. They send themselves when the signal is back.</p>
          </div>
        )}
        {!offline && (status === "active" || status === "background") && (position || !error) && (
          <div className="notice good">
            <p className="text-lg font-extrabold">Sharing your location</p>
            <p className="font-normal text-[var(--text)]">{position ? "Keep this page open while you drive." : "Finding your position…"}</p>
          </div>
        )}
        {!offline && status === "reconnecting" && (
          <div className="notice warn">
            <p className="text-lg font-extrabold">Reconnecting</p>
            <p className="font-normal text-[var(--text)]">Your trip is still being recorded.</p>
          </div>
        )}
        {status === "stopped" && (
          <div className="notice">
            <p className="text-lg font-extrabold">Tracking stopped</p>
            <p className="font-normal text-[var(--text-secondary)]">Your location is no longer shared. You can close this page.</p>
          </div>
        )}
      </div>

      {error && <p role="alert" className="notice bad mt-4">{error}</p>}

      {tracking && position && (
        <dl className="mt-8 grid grid-cols-3 gap-4 border-y border-[var(--border)] py-5">
          {[
            { label: "km/h", value: Math.round(position.speed) },
            { label: "sent", value: pingCount },
            { label: "saved on phone", value: bufferedCount },
          ].map((d) => (
            <div key={d.label} className="flex flex-col-reverse justify-end">
              <dt className="text-sm text-[var(--text-muted)]">{d.label}</dt>
              <dd className="text-4xl font-black leading-none tracking-[-0.045em] tabular-nums">{d.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {!stopped && (
        <div className="sticky bottom-0 mt-auto bg-[var(--bg)] pt-8 pb-2">
          {!tracking && (status === "idle" || status === "error") && (
            <button
              type="button"
              className="btn btn-primary w-full !min-h-[72px] !text-2xl !font-extrabold"
              onClick={() => {
                setStatus("requesting");
                startTracking();
              }}
            >
              Start trip
            </button>
          )}
          {tracking && (
            <button type="button" className="btn btn-stop w-full !min-h-[72px] !text-2xl !font-extrabold" onClick={stopTracking}>
              Stop sharing
            </button>
          )}
        </div>
      )}
    </main>
  );
}
