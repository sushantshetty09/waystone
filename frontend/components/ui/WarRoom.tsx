"use client";

import { useState, useEffect } from "react";
import { X } from "lucide-react";

interface Shipment {
  id: string;
  tracking_id: string;
  driver_name: string;
  origin: string;
  destination: string;
  status: string;
  estimated_arrival: string;
  delay_risk: string;
}

interface WarRoomProps {
  shipments: Shipment[];
  onClose: () => void;
  onAskAssistant: (prompt: string) => void;
}

function getDelayHours(eta: string): number {
  if (!eta) return 0;
  const diff = (new Date(eta).getTime() - Date.now()) / (1000 * 60 * 60);
  return diff < 0 ? Math.abs(diff) : 0;
}

export default function WarRoom({ shipments, onClose, onAskAssistant }: WarRoomProps) {
  const [visible, setVisible] = useState(false);

  const criticalShipments = shipments.filter(
    (s) => s.delay_risk === "HIGH" || s.status === "stopped" || getDelayHours(s.estimated_arrival) > 2
  );

  useEffect(() => {
    requestAnimationFrame(() => setVisible(true));
  }, []);

  function handleClose() {
    setVisible(false);
    setTimeout(onClose, 200);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="war-room-title"
      className={`fixed inset-0 z-[100] flex flex-col bg-[#17191b] text-[#f1f3f2] transition-opacity duration-200 ${visible ? "opacity-100" : "opacity-0"}`}
    >
      <div className="flex items-center justify-between gap-4 bg-[#b3261e] px-5 py-4 text-white sm:px-8">
        <div>
          <h1 id="war-room-title" className="text-2xl font-extrabold tracking-[-0.03em]">War room</h1>
          <p className="text-sm">
            {criticalShipments.length === 1 ? "1 shipment needs attention" : `${criticalShipments.length} shipments need attention`}
          </p>
        </div>
        <button type="button" autoFocus onClick={handleClose} className="btn btn-sm border-white/60 text-white hover:bg-white/15">
          <X className="w-4 h-4" /> Close
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-8">
        {criticalShipments.length === 0 ? (
          <p className="py-20 text-center text-lg text-[#bdc3c1]">Nothing critical right now.</p>
        ) : (
          <ul>
            {criticalShipments.map((s) => {
              const delayH = Math.round(getDelayHours(s.estimated_arrival));
              return (
                <li key={s.id} className="grid gap-x-8 gap-y-3 border-b border-[#393e40] py-6 md:grid-cols-[220px_1fr_auto] md:items-center">
                  <div className="text-3xl font-black tracking-[-0.04em] text-[#ff8d80]">
                    {delayH > 0 ? `${delayH}h late` : "At risk"}
                  </div>
                  <div>
                    <div className="text-lg font-bold">{s.origin?.split(",")[0]} to {s.destination?.split(",")[0]}</div>
                    <div className="text-sm text-[#bdc3c1]">
                      <span className="font-mono">{s.tracking_id}</span>, {s.driver_name || "no driver name"}, {s.status}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm justify-self-start"
                    onClick={() =>
                      onAskAssistant(
                        `Shipment ${s.tracking_id} from ${s.origin} to ${s.destination} is ${delayH} hours delayed. Driver: ${s.driver_name || "Unknown"}. Diagnose root cause and give 3 actionable recommendations.`
                      )
                    }
                  >
                    Ask why
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
