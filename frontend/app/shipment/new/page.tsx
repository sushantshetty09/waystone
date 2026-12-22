"use client";

import { useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { apiPost, apiGet } from "@/lib/api";
import Link from "next/link";
import { Check, Copy, Crosshair } from "lucide-react";
import Logo from "@/components/ui/Logo";
import StaffGate from "@/components/ui/StaffGate";
import ThemeToggle from "@/components/ui/ThemeToggle";

interface GeoResult { lat: number; lng: number; display_name: string; }
interface CreateResult { tracking_id: string; share_token: string; segment_count: number; total_distance_km: number; estimated_arrival: string; }

function NewShipmentContent() {
  const router = useRouter();
  const getSiteUrl = () => process.env.NEXT_PUBLIC_SITE_URL || (typeof window !== "undefined" ? window.location.origin : "");
  const [driverName, setDriverName] = useState("");
  const [driverPhone, setDriverPhone] = useState("");
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [originResults, setOriginResults] = useState<GeoResult[]>([]);
  const [destResults, setDestResults] = useState<GeoResult[]>([]);
  const [showOriginAC, setShowOriginAC] = useState(false);
  const [showDestAC, setShowDestAC] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<CreateResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [locating, setLocating] = useState(false);
  const originTimer = useRef<NodeJS.Timeout | null>(null);
  const destTimer = useRef<NodeJS.Timeout | null>(null);

  async function useCurrentLocation() {
    if (!navigator.geolocation) { setError("Geolocation not supported by your browser."); return; }
    setLocating(true); setError("");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json&zoom=16`);
          const data = await res.json();
          const addr = data.display_name || `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
          setOrigin(addr);
        } catch {
          setOrigin(`${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);
        }
        setLocating(false);
      },
      (err) => { setError(`Location error: ${err.message}`); setLocating(false); },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  const fetchAutocomplete = useCallback(async (query: string, setter: (r: GeoResult[]) => void) => {
    if (query.length < 3) { setter([]); return; }
    try {
      const data = await apiGet<{ results: GeoResult[] }>(`/geocode/autocomplete?q=${encodeURIComponent(query)}&limit=5`);
      setter(data.results);
    } catch { setter([]); }
  }, []);

  function handleOriginChange(value: string) {
    setOrigin(value); setShowOriginAC(true);
    if (originTimer.current) clearTimeout(originTimer.current);
    originTimer.current = setTimeout(() => fetchAutocomplete(value, setOriginResults), 500);
  }

  function handleDestChange(value: string) {
    setDestination(value); setShowDestAC(true);
    if (destTimer.current) clearTimeout(destTimer.current);
    destTimer.current = setTimeout(() => fetchAutocomplete(value, setDestResults), 500);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!origin || !destination || !driverPhone) { setError("Origin, destination, and phone are required."); return; }
    setLoading(true); setError("");
    try {
      const data = await apiPost<CreateResult>("/shipment/create", {
        driver_phone: `+91${driverPhone.replace(/\D/g, "")}`, driver_name: driverName.trim(),
        origin: origin.trim(), destination: destination.trim(),
      });
      setResult(data);
      const link = `${getSiteUrl()}/driver/${data.share_token}`;
      const msg = `Delivery Assignment\n\nHello Driver,\n\nYou have a new delivery. Open your route:\n${link}\n\nDispatched by Waystone`;
      window.open(`https://wa.me/91${driverPhone.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`, '_blank');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : JSON.stringify(err);
      setError(`Failed: ${msg}`);
    } finally { setLoading(false); }
  }

  function getSmsBody() {
    if (!result) return "";
    const link = `${getSiteUrl()}/driver/${result.share_token}`;
    return `Delivery Assignment\n\nHello Driver,\n\nYou have a new delivery. Open your route:\n${link}\n\nDispatched by Waystone`;
  }

  function copyLink() {
    if (!result) return;
    navigator.clipboard?.writeText(getSmsBody()).catch(() => {});
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  }

  const suggestions = (results: GeoResult[], pick: (name: string) => void) => (
    <div className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-lg)]">
      {results.map((r) => (
        <button key={`${r.lat},${r.lng}`} type="button" tabIndex={-1} className="block w-full border-b border-[var(--border)] px-4 py-2.5 text-left text-[15px] last:border-0 hover:bg-[var(--surface-elevated)]" onMouseDown={() => pick(r.display_name)}>
          {r.display_name}
        </button>
      ))}
    </div>
  );

  const topBar = (
    <div className="border-b border-[var(--border)]">
      <div className="wrap flex h-16 items-center justify-between">
        <Link href="/dashboard" aria-label="Back to control tower"><Logo /></Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href="/dashboard" className="btn btn-outline btn-sm">Control tower</Link>
        </div>
      </div>
    </div>
  );

  if (result) {
    const driverLink = `${getSiteUrl()}/driver/${result.share_token}`;
    const facts = [
      { label: "Tracking ID", value: result.tracking_id },
      { label: "Distance", value: `${result.total_distance_km} km` },
      { label: "Segments", value: result.segment_count },
      { label: "Arrives", value: new Date(result.estimated_arrival).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) },
    ];
    return (
      <>
        {topBar}
        <main className="wrap grid gap-12 py-12 sm:py-16 lg:grid-cols-[1fr_1.2fr] lg:gap-20">
          <div>
            <h1 className="title">Shipment created. Now send the driver the link.</h1>
            <dl className="mt-8 border-t-2 border-[var(--border-strong)]">
              {facts.map((f) => (
                <div key={f.label} className="flex justify-between gap-6 border-b border-[var(--border)] py-3">
                  <dt className="text-[var(--text-secondary)]">{f.label}</dt>
                  <dd className="font-bold">{f.value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="panel self-start p-6 sm:p-8">
            <label htmlFor="driver-link" className="field-label">Driver link</label>
            <input id="driver-link" className="field font-mono !text-sm" value={driverLink} readOnly onClick={(e) => (e.target as HTMLInputElement).select()} />
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <a href={`https://wa.me/91${driverPhone.replace(/\D/g, "")}?text=${encodeURIComponent(getSmsBody())}`} target="_blank" rel="noopener noreferrer" className="btn btn-primary">WhatsApp</a>
              <a href={`sms:+91${driverPhone}?body=${encodeURIComponent(getSmsBody())}`} className="btn btn-outline">SMS</a>
              <button type="button" onClick={copyLink} className="btn btn-outline">
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}{copied ? "Copied" : "Copy"}
              </button>
            </div>
            <button type="button" onClick={() => router.push(`/track/${result.tracking_id}`)} className="text-link mt-6">Open this shipment on the map</button>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      {topBar}
      <main className="wrap grid gap-10 py-12 sm:py-16 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
        <div>
          <h1 className="title">New shipment</h1>
          <p className="mt-4 text-[17px] text-[var(--text-secondary)] max-w-[42ch]">
            We plan the route, split it into 30 km segments and open WhatsApp with a message for the driver.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-7">
          <div className="relative">
            <div className="flex items-baseline justify-between">
              <label className="field-label" htmlFor="origin">From</label>
              <button type="button" onClick={useCurrentLocation} disabled={locating} className="mb-1.5 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--link)] hover:underline disabled:opacity-60">
                <Crosshair className="w-3.5 h-3.5" />{locating ? "Finding you…" : "Use my location"}
              </button>
            </div>
            <div className="relative">
              <input id="origin" className="field" autoComplete="off" value={origin} onChange={(e) => handleOriginChange(e.target.value)} onBlur={() => setTimeout(() => setShowOriginAC(false), 200)} onFocus={() => originResults.length > 0 && setShowOriginAC(true)} placeholder="Mumbai, Maharashtra" required />
              {showOriginAC && originResults.length > 0 && suggestions(originResults, (name) => { setOrigin(name); setShowOriginAC(false); setOriginResults([]); })}
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="destination">To</label>
            <div className="relative">
              <input id="destination" className="field" autoComplete="off" value={destination} onChange={(e) => handleDestChange(e.target.value)} onBlur={() => setTimeout(() => setShowDestAC(false), 200)} onFocus={() => destResults.length > 0 && setShowDestAC(true)} placeholder="Pune, Maharashtra" required />
              {showDestAC && destResults.length > 0 && suggestions(destResults, (name) => { setDestination(name); setShowDestAC(false); setDestResults([]); })}
            </div>
          </div>

          <div className="grid gap-7 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="driver-phone">Driver&apos;s phone</label>
              <div className="flex">
                <span className="inline-flex items-center rounded-l-md border border-r-0 border-[var(--text-muted)] bg-[var(--surface-elevated)] px-3 pt-0.5">+91</span>
                <input id="driver-phone" className="field !rounded-l-none" type="tel" inputMode="numeric" value={driverPhone} onChange={(e) => setDriverPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} placeholder="98765 43210" required maxLength={10} />
              </div>
            </div>
            <div>
              <label className="field-label" htmlFor="driver-name">Driver&apos;s name (optional)</label>
              <input id="driver-name" className="field" value={driverName} onChange={(e) => setDriverName(e.target.value)} />
            </div>
          </div>

          {error && <p role="alert" className="notice bad">{error}</p>}

          <div className="flex flex-wrap gap-3 border-t border-[var(--border)] pt-7">
            <button type="submit" disabled={loading} className="btn btn-primary">{loading ? "Creating…" : "Create shipment"}</button>
            <Link href="/dashboard" className="btn btn-outline">Cancel</Link>
          </div>
        </form>
      </main>
    </>
  );
}

export default function NewShipmentPage() {
  return (
    <StaffGate>
      <NewShipmentContent />
    </StaffGate>
  );
}
