import type { Metadata } from "next";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import PageHeader from "@/components/layout/PageHeader";

export const metadata: Metadata = { title: "About | Waystone", description: "Why Waystone exists, who builds it and what it runs on." };

const stack = [
  { part: "Web app", uses: "Next.js, React, TypeScript, Tailwind CSS" },
  { part: "API and alert rules", uses: "FastAPI, Python" },
  { part: "Live updates", uses: "Socket.IO, Supabase Realtime" },
  { part: "Data", uses: "Supabase, PostgreSQL" },
  { part: "Maps and routing", uses: "Leaflet, OSRM, OpenStreetMap" },
  { part: "Weather", uses: "Open-Meteo" },
  { part: "Assistant", uses: "Google Gemini" },
];

export default function AboutPage() {
  return (
    <>
      <Navbar />
      <main>
        <PageHeader title="Named after the stones by the road" intro="Milestones told travellers how far they had come and how far was left. Waystone does the same for freight." />
        <div className="wrap grid gap-16 pb-24 lg:grid-cols-[1fr_1.2fr]">
          <section>
            <h2 className="title">Why we build it</h2>
            <p className="mt-5 text-[17px] text-[var(--text-secondary)] max-w-[52ch]">
              Most dispatchers learn about a problem from a phone call, hours after it started. We want
              them to see it on a map while they can still do something about it.
            </p>
            <h2 className="title mt-14">Who builds it</h2>
            <p className="mt-5 text-[17px] text-[var(--text-secondary)] max-w-[52ch]">
              <strong className="text-[var(--text)]">Sushant Shetty</strong>, full-stack developer, builds Waystone
              from the database to the deployment, on top of a lot of excellent open-source software.
            </p>
          </section>
          <section>
            <h2 className="title">What it runs on</h2>
            <dl className="mt-6 border-t-2 border-[var(--border-strong)]">
              {stack.map((s) => (
                <div key={s.part} className="grid gap-x-6 border-b border-[var(--border)] py-4 sm:grid-cols-[180px_1fr]">
                  <dt className="font-bold">{s.part}</dt>
                  <dd className="text-[var(--text-secondary)]">{s.uses}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
