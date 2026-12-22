import type { Metadata } from "next";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import PageHeader from "@/components/layout/PageHeader";

export const metadata: Metadata = {
  title: "Features | Waystone",
  description: "Phone-based GPS tracking, 30 km route segments, offline prediction, delay alerts and a live control tower.",
};

const features = [
  { title: "Tracking from a phone link", desc: "The driver taps a link and starts sharing. Nothing to install.", details: ["A position every 10 seconds", "Speed and heading from the phone's GPS", "Screen kept awake while tracking"] },
  { title: "Dead zones covered", desc: "Losing signal doesn't lose the trip. Real and predicted positions are drawn differently, so nobody mistakes one for the other.", details: ["Positions saved on the phone while offline", "Automatic sync on reconnect", "Predicted position with a confidence score"] },
  { title: "Routes in 30 km segments", desc: "Each route is planned on real roads and split up, so you can see which stretch cost you the time.", details: ["Road routing by OSRM", "Distance and average speed per segment", "Drift of more than 500 m from the route highlighted"] },
  { title: "Alerts with a reason", desc: "When a truck stops, Waystone looks at conditions around it before it raises the alarm.", details: ["Warning at 45 minutes, critical at 2 hours", "Weather checks by Open-Meteo", "Late-arrival estimate from recent speed"] },
  { title: "One control tower", desc: "Every shipment, driver and alert on one live screen, with a war room for the ones in trouble.", details: ["Live fleet map", "Search by ID, driver or place", "Filters for at-risk and delayed trips"] },
  { title: "An assistant that knows the shipment", desc: "Ask about any trip from the table, the map or the war room. The shipment's details go along with your question.", details: ["Likely causes for a delay", "Recommended next steps", "Powered by Google Gemini"] },
];

export default function FeaturesPage() {
  return (
    <>
      <Navbar />
      <main>
        <PageHeader title="Built around the drive" intro="What Waystone does from the moment a driver taps start to the moment the truck is unloaded." />
        <div className="wrap pb-24">
          {features.map((f) => (
            <section key={f.title} className="grid gap-x-12 gap-y-4 border-t border-[var(--border)] py-10 md:grid-cols-[1.1fr_1.2fr_1fr]">
              <h2 className="text-2xl font-extrabold tracking-[-0.03em] leading-tight">{f.title}</h2>
              <p className="text-[17px] text-[var(--text-secondary)]">{f.desc}</p>
              <ul className="space-y-1.5 text-[15px]">
                {f.details.map((d) => (
                  <li key={d} className="border-l-[3px] border-[var(--marker)] pl-3">{d}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </main>
      <Footer />
    </>
  );
}
