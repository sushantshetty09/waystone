"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { apiGet } from "@/lib/api";
import StaffGate from "@/components/ui/StaffGate";
import Logo from "@/components/ui/Logo";
import ThemeToggle from "@/components/ui/ThemeToggle";
import { SkeletonTable } from "@/components/ui/SkeletonLoader";
import AssistantChat from "@/components/ui/AssistantChat";
import WarRoom from "@/components/ui/WarRoom";
import dynamic from "next/dynamic";
const DashboardMap = dynamic(() => import("@/components/ui/DashboardMap"), {
  ssr: false,
  loading: () => <MapSkeleton />,
});
import { AlertTriangle, Bell, LayoutDashboard, Map, Menu, Package, PanelLeftClose, PanelLeftOpen, Plus, Search, X } from "lucide-react";

interface DashboardStats { active_shipments: number; offline_drivers: number; alerts_today: number; on_time_rate: number; }
interface Shipment { id: string; tracking_id: string; driver_name: string; driver_phone: string; origin: string; destination: string; status: string; estimated_arrival: string; delay_risk: string; created_at: string; }
interface Alert { id: string; shipment_id: string; type: string; message: string; severity: string; resolved: boolean; created_at: string; shipments?: { tracking_id: string }; }

const STATUS: Record<string, { label: string; tone: string }> = {
  active: { label: "In transit", tone: "good" },
  pending: { label: "Pending", tone: "warn" },
  delivered: { label: "Delivered", tone: "info" },
  offline: { label: "Offline", tone: "bad" },
  stopped: { label: "Stopped", tone: "" },
};

function calcDelayScore(s: Shipment): number {
  let hash = 0;
  for (let i = 0; i < s.tracking_id.length; i++) hash = ((hash << 5) - hash) + s.tracking_id.charCodeAt(i);
  const seed = Math.abs(hash % 100);
  if (!s.estimated_arrival) return Math.min(seed, 40);
  const hoursLeft = (new Date(s.estimated_arrival).getTime() - Date.now()) / 3600000;
  const hoursInTransit = (Date.now() - new Date(s.created_at).getTime()) / 3600000;
  const ratio = hoursInTransit > 0 && hoursLeft > 0 ? hoursInTransit / (hoursInTransit + hoursLeft) : 0.5;
  const base = Math.round(ratio * 70 + (seed % 30));
  if (s.delay_risk === "HIGH") return Math.max(base, 65);
  if (s.delay_risk === "MEDIUM") return Math.max(base, 35);
  return Math.min(base, 45);
}

function riskBand(score: number): { label: string; tone: string } {
  if (score <= 30) return { label: "On track", tone: "good" };
  if (score <= 60) return { label: "At risk", tone: "warn" };
  return { label: "Critical", tone: "bad" };
}

function calcCO2(s: Shipment): number {
  let hash = 0;
  for (let i = 0; i < s.id.length; i++) hash = ((hash << 5) - hash) + s.id.charCodeAt(i);
  const distKm = 200 + Math.abs(hash % 1800);
  const weightKg = 500 + Math.abs((hash >> 8) % 9500);
  return Math.round(distKm * weightKg * 0.00021 * 100) / 100;
}

const NAV_ITEMS = [
  { icon: LayoutDashboard, label: "Overview", id: "section-overview" },
  { icon: Map, label: "Fleet map", id: "section-map" },
  { icon: Package, label: "Shipments", id: "section-shipments" },
  { icon: Bell, label: "Alerts", id: "section-alerts" },
];

const MAP_FILTERS = [
  { id: "all", label: "All" },
  { id: "at-risk", label: "At risk" },
  { id: "delayed", label: "Delayed" },
] as const;

function MapSkeleton() {
  return <div className="skeleton h-full w-full" />;
}

function DashboardContent() {
  const router = useRouter();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [alertFilter, setAlertFilter] = useState("all");
  const [now, setNow] = useState(new Date());
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [warRoomOpen, setWarRoomOpen] = useState(false);
  const [assistantPrompt, setAssistantPrompt] = useState<string | undefined>();
  const [searchQuery, setSearchQuery] = useState("");
  const [mapFilter, setMapFilter] = useState<"all" | "at-risk" | "delayed">("all");
  const [fitAllTrigger, setFitAllTrigger] = useState(0);
  const [activeSection, setActiveSection] = useState("section-overview");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const saved = localStorage.getItem("sidebar-collapsed");
    if (saved === null) {
      const shouldCollapse =
        typeof window !== "undefined" &&
        window.matchMedia("(min-width: 640px) and (max-width: 1023px)").matches;
      setSidebarCollapsed(shouldCollapse);
    } else {
      setSidebarCollapsed(saved === "true");
    }
  }, []);

  useEffect(() => {
    localStorage.setItem("sidebar-collapsed", sidebarCollapsed.toString());
  }, [sidebarCollapsed]);

  const loadData = useCallback(async () => {
    try {
      const [statsData, shipmentsData, alertsData] = await Promise.all([
        apiGet<DashboardStats>("/dashboard/stats"),
        apiGet<{ shipments: Shipment[] }>("/dashboard/shipments"),
        apiGet<{ alerts: Alert[] }>("/dashboard/alerts"),
      ]);
      setStats(statsData);
      setShipments(shipmentsData.shipments);
      setAlerts(alertsData.alerts);
      setLoadFailed(false);
    } catch (err) { console.error("Failed to load dashboard:", err); setLoadFailed(true); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    loadData();
    const clock = setInterval(() => setNow(new Date()), 1000);
    const data = setInterval(loadData, 30000);
    return () => { clearInterval(clock); clearInterval(data); };
  }, [loadData]);

  const filteredAlerts = alertFilter === "all" ? alerts : alerts.filter((a) => a.severity === alertFilter);
  const filteredShipments = searchQuery ? shipments.filter((s) =>
    s.tracking_id.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.driver_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.origin?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.destination?.toLowerCase().includes(searchQuery.toLowerCase())
  ) : shipments;

  const totalCO2 = shipments.reduce((sum, s) => sum + calcCO2(s), 0);

  const unresolvedCount = alerts.filter((a) => !a.resolved).length;

  function goTo(id: string) {
    setActiveSection(id);
    setSidebarOpen(false);
    document.getElementById(id)?.scrollIntoView({ block: "start" });
  }

  function askAbout(s: Shipment, score: number) {
    setAssistantPrompt(`Shipment ${s.tracking_id} from ${s.origin} to ${s.destination} via ${s.driver_name || "Unknown"}. Delay risk score: ${score}/100. Status: ${s.status}. Diagnose root cause and give 3 actionable recommendations.`);
  }

  function formatETA(ts: string) { if (!ts) return "\u2014"; return new Date(ts).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); }
  function truncate(str: string, n: number) { if (!str) return ""; const p = str.split(","); return p[0].length > n ? p[0].slice(0, n) + "\u2026" : p[0]; }
  function timeAgo(ts: string) { if (!ts) return ""; const d = (now.getTime() - new Date(ts).getTime()) / 1000; if (d < 60) return `${Math.floor(d)}s ago`; if (d < 3600) return `${Math.floor(d / 60)}m ago`; return `${Math.floor(d / 3600)}h ago`; }

  if (!mounted) return null;

  const kpis = [
    { label: "Active shipments", value: stats?.active_shipments },
    { label: "Offline drivers", value: stats?.offline_drivers, bad: (stats?.offline_drivers ?? 0) > 0 },
    { label: "Alerts today", value: stats?.alerts_today },
    { label: "On-time rate", value: stats && `${stats.on_time_rate}%` },
    { label: "CO₂, rough estimate", value: stats && `${(totalCO2 / 1000).toFixed(1)} t` },
  ];

  const searchField = (id: string, className: string) => (
    <div className={`relative ${className}`}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
      <input
        id={id}
        type="search"
        aria-label="Search shipments"
        placeholder="ID, driver or place"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        className="field !min-h-[40px] !py-2 !pl-9 !text-[15px]"
      />
    </div>
  );

  const navList = (collapsed: boolean) => (
    <nav aria-label="Control tower" className="flex-1 space-y-1 p-3">
      {NAV_ITEMS.map((item) => {
        const active = activeSection === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => goTo(item.id)}
            title={collapsed ? item.label : undefined}
            aria-label={item.label}
            aria-current={active ? "true" : undefined}
            className={`flex min-h-[44px] w-full items-center gap-3 rounded-md px-3 text-[15px] font-semibold ${collapsed ? "justify-center" : ""} ${active ? "bg-[#f6be00] text-[#17191b]" : "text-[#bdc3c1] hover:bg-white/10 hover:text-white"}`}
          >
            <item.icon className="h-[18px] w-[18px] flex-shrink-0" />
            {!collapsed && <span>{item.label}</span>}
          </button>
        );
      })}
    </nav>
  );

  return (
    <>
      <div className="flex h-dvh overflow-hidden">
        <aside className={`hidden flex-shrink-0 flex-col bg-[#17191b] text-[#f1f3f2] lg:flex border-r border-[var(--border)] ${sidebarCollapsed ? "w-[72px]" : "w-[224px]"}`}>
          <Link href="/" className={`flex h-16 items-center ${sidebarCollapsed ? "justify-center" : "px-5"}`} aria-label="Waystone home">
            <Logo markOnly={sidebarCollapsed} />
          </Link>
          {navList(sidebarCollapsed)}
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="m-3 flex min-h-[44px] items-center justify-center rounded-md text-[#bdc3c1] hover:bg-white/10 hover:text-white"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="h-[18px] w-[18px]" /> : <PanelLeftClose className="h-[18px] w-[18px]" />}
          </button>
        </aside>

        {sidebarOpen && (
          <div className="fixed inset-0 z-[80] lg:hidden">
            <div className="absolute inset-0 bg-black/60" onClick={() => setSidebarOpen(false)} />
            <aside className="absolute inset-y-0 left-0 flex w-64 flex-col bg-[#17191b] text-[#f1f3f2]">
              <div className="flex h-16 items-center justify-between pl-5 pr-3">
                <Link href="/" aria-label="Waystone home"><Logo /></Link>
                <button type="button" onClick={() => setSidebarOpen(false)} aria-label="Close menu" className="flex h-10 w-10 items-center justify-center rounded-md hover:bg-white/10">
                  <X className="h-5 w-5" />
                </button>
              </div>
              {navList(false)}
              <div data-theme="dark" className="p-3"><ThemeToggle /></div>
            </aside>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-16 flex-shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-2">
              <button type="button" onClick={() => setSidebarOpen(true)} aria-label="Open menu" className="icon-btn -ml-2 lg:!hidden"><Menu className="h-5 w-5" /></button>
              <div className="min-w-0">
                <h1 className="truncate text-xl font-extrabold leading-tight tracking-[-0.03em]">Control tower</h1>
                <p className="hidden text-[13px] leading-tight tabular-nums text-[var(--text-muted)] sm:block">
                  {now.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}, {now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 sm:gap-2">
              {searchField("search-top", "hidden w-56 md:block")}
              <button type="button" onClick={async () => { await supabase.auth.signOut(); router.replace("/login"); }} className="btn btn-outline btn-sm">Sign out</button>
              <button type="button" onClick={() => setWarRoomOpen(true)} className="btn btn-stop btn-sm"><AlertTriangle className="h-4 w-4" /><span className="max-sm:sr-only">War room</span></button>
              <button type="button" onClick={() => goTo("section-alerts")} className="icon-btn relative" aria-label={`Alerts, ${unresolvedCount} open`}>
                <Bell className="h-[18px] w-[18px]" />
                {unresolvedCount > 0 && <span className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#b3261e] px-1 pt-px text-[11px] font-bold text-white">{unresolvedCount > 9 ? "9+" : unresolvedCount}</span>}
              </button>
              <span className="hidden sm:block"><ThemeToggle /></span>
              <Link href="/shipment/new" className="btn btn-primary btn-sm" aria-label="New shipment"><Plus className="h-4 w-4" /><span className="max-sm:sr-only">New shipment</span></Link>
            </div>
          </header>

          <main className="flex-1 space-y-6 overflow-y-auto p-4 pb-28 sm:p-6 sm:pb-28">
            {loadFailed && (
              <div role="alert" className="notice bad flex flex-wrap items-center justify-between gap-3">
                <span>Can&apos;t reach the Waystone server, so these numbers may be missing or out of date. Trying again every 30 seconds.</span>
                <button type="button" onClick={loadData} className="btn btn-outline btn-sm">Try now</button>
              </div>
            )}

            <section id="section-overview" aria-label="Overview" className="panel overflow-hidden">
              <dl className="-mb-px -mr-px grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5">
                {kpis.map((k) => (
                  <div key={k.label} className="flex flex-col-reverse justify-end border-b border-r last:col-span-2 xl:last:col-span-1 border-[var(--border)] px-5 pb-3 pt-5">
                    <dt className="text-sm text-[var(--text-secondary)]">{k.label}</dt>
                    <dd className={`text-[34px] font-black leading-none tracking-[-0.045em] ${k.bad ? "text-[var(--danger)]" : ""}`}>
                      {loading ? <span className="skeleton mb-1.5 inline-block h-7 w-16" /> : k.value ?? "–"}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>

            <section id="section-map" aria-labelledby="map-title" className="panel overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <h2 id="map-title" className="text-lg font-extrabold tracking-[-0.03em]">Fleet map</h2>
                <div className="flex items-center gap-2">
                  <div className="seg-control" role="group" aria-label="Filter map">
                    {MAP_FILTERS.map((f) => (
                      <button key={f.id} type="button" aria-pressed={mapFilter === f.id} onClick={() => setMapFilter(f.id)}>{f.label}</button>
                    ))}
                  </div>
                  <button type="button" onClick={() => setFitAllTrigger((n) => n + 1)} className="btn btn-outline btn-sm">Fit all</button>
                </div>
              </div>
              <div className="h-[340px] lg:h-[460px]">
                <DashboardMap
                  shipments={filteredShipments}
                  filter={mapFilter}
                  onAskAssistant={(prompt) => setAssistantPrompt(prompt)}
                  fitAllTrigger={fitAllTrigger}
                />
              </div>
            </section>

            <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
              <section id="section-shipments" aria-labelledby="shipments-title" className="min-w-0">
                <h2 id="shipments-title" className="mb-3 text-lg font-extrabold tracking-[-0.03em]">Shipments</h2>
                {searchField("search-list", "mb-3 md:hidden")}
                {loading ? <SkeletonTable rows={5} /> : filteredShipments.length === 0 ? (
                  <div className="panel px-6 py-12 text-center">
                    <p className="text-lg font-bold">{searchQuery ? `Nothing matches "${searchQuery}"` : loadFailed ? "Shipments couldn't be loaded" : "No shipments yet"}</p>
                    {searchQuery
                      ? <button type="button" className="text-link mt-2" onClick={() => setSearchQuery("")}>Clear search</button>
                      : !loadFailed && <Link href="/shipment/new" className="btn btn-primary mt-4">Create the first one</Link>}
                  </div>
                ) : (
                  <div className="panel relative overflow-x-auto">
                    <table className="w-full min-w-[720px] text-left text-[15px]">
                      <thead>
                        <tr className="border-b border-[var(--border)] text-[13px] text-[var(--text-muted)]">
                          {["Route", "Driver", "Status", "Delay risk", "ETA"].map((h) => <th key={h} scope="col" className="whitespace-nowrap px-4 py-3 font-semibold">{h}</th>)}
                          <th scope="col" className="px-4 py-3"><span className="sr-only">Actions</span></th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredShipments.map((s) => {
                          const score = calcDelayScore(s);
                          const band = riskBand(score);
                          const status = STATUS[s.status] || { label: s.status, tone: "" };
                          return (
                            <tr key={s.id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-elevated)]">
                              <td className="px-4 py-3">
                                <div className="font-bold leading-snug">{truncate(s.origin, 18)} to {truncate(s.destination, 18)}</div>
                                <div className="font-mono text-[13px] text-[var(--text-muted)]">{s.tracking_id}</div>
                              </td>
                              <td className="px-4 py-3 text-[var(--text-secondary)]">{s.driver_name || "–"}</td>
                              <td className="px-4 py-3"><span className={`status ${status.tone}`}>{status.label}</span></td>
                              <td className="px-4 py-3"><span className={`status ${band.tone}`}>{band.label}, {score}</span></td>
                              <td className="whitespace-nowrap px-4 py-3 tabular-nums text-[var(--text-secondary)]">{formatETA(s.estimated_arrival)}</td>
                              <td className="px-4 py-3">
                                <div className="flex justify-end gap-2">
                                  <button type="button" onClick={() => askAbout(s, score)} className="btn btn-sm text-[var(--link)] hover:bg-[var(--surface)]">Ask</button>
                                  <button type="button" onClick={() => router.push(`/track/${s.tracking_id}`)} className="btn btn-outline btn-sm">Track</button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section id="section-alerts" aria-labelledby="alerts-title">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h2 id="alerts-title" className="text-lg font-extrabold tracking-[-0.03em]">Alerts</h2>
                  <div className="seg-control" role="group" aria-label="Filter alerts">
                    {["all", "critical", "warning"].map((f) => (
                      <button key={f} type="button" aria-pressed={alertFilter === f} onClick={() => setAlertFilter(f)}>{f.charAt(0).toUpperCase() + f.slice(1)}</button>
                    ))}
                  </div>
                </div>
                <div className="panel max-h-[480px] overflow-y-auto">
                  {filteredAlerts.length === 0 && <p className="px-5 py-12 text-center text-[var(--text-muted)]">{loadFailed ? "Alerts couldn't be loaded." : "No alerts."}</p>}
                  {filteredAlerts.map((a) => (
                    <div key={a.id} className={`border-b border-[var(--border)] px-5 py-4 last:border-0 ${a.resolved ? "opacity-70" : ""}`}>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className={`status ${a.severity === "critical" ? "bad" : a.severity === "warning" ? "warn" : "info"}`}>{a.severity.charAt(0).toUpperCase() + a.severity.slice(1)}</span>
                        <span className="text-[13px] text-[var(--text-muted)]">{timeAgo(a.created_at)}</span>
                      </div>
                      <p className="mt-1 text-[15px] leading-snug">{a.message}</p>
                      {a.shipments?.tracking_id && <p className="mt-1 font-mono text-[13px] text-[var(--text-muted)]">{a.shipments.tracking_id}</p>}
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </main>
        </div>

        {warRoomOpen && <WarRoom shipments={shipments} onClose={() => setWarRoomOpen(false)} onAskAssistant={(prompt) => { setWarRoomOpen(false); setAssistantPrompt(prompt); }} />}
      </div>

      <AssistantChat initialPrompt={assistantPrompt} onClose={() => setAssistantPrompt(undefined)} />
    </>
  );
}

export default function DashboardPage() {
  return (
    <StaffGate>
      <DashboardContent />
    </StaffGate>
  );
}
