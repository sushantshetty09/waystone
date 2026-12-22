"use client";
import { useEffect, useState } from "react";

interface Stop {
  kmToGo: number;
  event: string;
  detail: string;
  tone: "good" | "warn" | "info";
  speed: string;
}

const STOPS: Stop[] = [
  { kmToGo: 150, event: "Left Mumbai", detail: "The driver opened the link and tapped start. Dispatch sees the truck right away.", tone: "good", speed: "46 km/h" },
  { kmToGo: 120, event: "On schedule", detail: "A new segment starts. Its speed and timing are recorded separately from the last one.", tone: "good", speed: "58 km/h" },
  { kmToGo: 90, event: "Stopped for 45 minutes", detail: "Waystone checks weather and road incidents nearby, then raises a warning.", tone: "warn", speed: "0 km/h" },
  { kmToGo: 60, event: "No signal", detail: "The phone keeps saving positions. The map shows a predicted one, marked as predicted.", tone: "info", speed: "Predicted" },
  { kmToGo: 30, event: "Back online", detail: "Saved positions sync, and the gap in the route fills in.", tone: "good", speed: "62 km/h" },
  { kmToGo: 0, event: "Arrived in Pune", detail: "Tracking stops, and the driver's location is no longer shared.", tone: "good", speed: "Parked" },
];
const LAST = STOPS.length - 1;
const STEP_MS = 3200;

function Truck() {
  return (
    <svg className="truck" viewBox="0 0 76 44" aria-hidden="true">
      <rect x="2" y="3" width="47" height="30" rx="2" fill="#f6be00" />
      <path d="M2 12h47M2 24h47" stroke="#17191b" strokeWidth="2" opacity=".25" />
      <path d="M52 10h11l10 11v12H52z" fill="#fbfcfb" />
      <path d="M56 14h6l6 7H56z" fill="#1b4f94" />
      <path d="M2 33h71v3H2z" fill="#17191b" />
      {[14, 34, 62].map((x) => (
        <g key={x}>
          <circle cx={x} cy="37" r="6" fill="#17191b" />
          <circle cx={x} cy="37" r="2.4" fill="#b9bfbd" />
        </g>
      ))}
    </svg>
  );
}

export default function MilestoneRoute() {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setIndex(2);
    else setPlaying(true);
  }, []);

  useEffect(() => {
    if (!playing) return;
    if (index === LAST) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setIndex(index + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, index]);

  const stop = STOPS[index];

  return (
    <div>
      <div className="route-scene pt-12 sm:pt-16">
        <div className="wrap">
          <div className="stones" role="group" aria-label="Example route from Mumbai to Pune">
            {STOPS.map((s, i) => (
              <button
                key={s.kmToGo}
                type="button"
                className={`stone ${i <= index ? "reached" : ""} ${i === index ? "current" : ""}`}
                aria-pressed={i === index}
                aria-label={`${s.kmToGo} km to Pune: ${s.event}`}
                onClick={() => { setPlaying(false); setIndex(i); }}
              >
                <span className="stone-km">{s.kmToGo}</span>
                <span className="stone-unit">km</span>
              </button>
            ))}
          </div>
        </div>
        <div className="road">
          <div className="wrap">
            <div className="relative" style={{ marginInline: "clamp(24px, 5.25vw, 56px)" }}>
              <div className="truck-track" style={{ transform: `translateX(${(index / LAST) * 100}%)` }}>
                <Truck />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="wrap grid gap-x-12 gap-y-3 py-7 md:grid-cols-[1fr_1.6fr_auto] md:items-baseline md:min-h-[116px]">
        <p className="text-2xl font-extrabold tracking-[-0.03em]">{stop.event}</p>
        <p className="text-[var(--text-secondary)] min-h-[3.2em] md:min-h-0" aria-live={playing ? "off" : "polite"}>{stop.detail}</p>
        <div className="flex items-baseline gap-5">
          <span className={`status ${stop.tone}`}>{stop.speed}</span>
          {!playing && index === LAST ? (
            <button type="button" className="text-link text-sm" onClick={() => { setIndex(0); setPlaying(true); }}>Replay</button>
          ) : (
            <span className="text-sm text-[var(--text-muted)]">Example trip</span>
          )}
        </div>
      </div>
    </div>
  );
}
