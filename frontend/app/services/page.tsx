import Link from "next/link";
import type { Metadata } from "next";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import PageHeader from "@/components/layout/PageHeader";

export const metadata: Metadata = { title: "Plans | Waystone", description: "Waystone plans for small teams, growing operations and large fleets." };

const plans = [
  {
    name: "Starter",
    price: "Free",
    desc: "For small teams getting started with logistics visibility.",
    features: ["Up to 10 active shipments", "Real-time GPS tracking", "Basic alerts", "Dashboard access", "Community support"],
    cta: "Get started",
    highlighted: false,
  },
  {
    name: "Professional",
    price: "Free",
    desc: "For growing operations that need AI-powered intelligence.",
    features: ["Unlimited shipments", "AI delay analysis", "Weather & traffic alerts", "Route optimization", "Shipment assistant", "Priority support", "API access"],
    cta: "Get started",
    highlighted: true,
  },
  {
    name: "Enterprise",
    price: "Free",
    desc: "For large-scale supply chain operations with custom needs.",
    features: ["Everything in Professional", "Custom integrations", "Dedicated account manager", "SLA guarantees", "On-premise deployment", "SOC 2 compliance", "24/7 support"],
    cta: "Get started",
    highlighted: false,
  },
];

export default function ServicesPage() {
  return (
    <>
      <Navbar />
      <main>
        <PageHeader title="Free to start, free to grow" intro="Every plan is free today. Pick the one that matches the size of your operation." />
        <div className="wrap pb-24">
          <div className="panel grid overflow-hidden lg:grid-cols-3">
            {plans.map((plan) => (
              <section
                key={plan.name}
                className={`flex flex-col p-8 ${plan.highlighted ? "bg-[var(--marker)] text-[#17191b]" : ""}`}
              >
                <h2 className="text-2xl font-extrabold tracking-[-0.03em]">{plan.name}</h2>
                <p className="mt-2 min-h-[3.2em]">{plan.desc}</p>
                <p className="mt-6 text-5xl font-black tracking-[-0.045em]">{plan.price}</p>
                <ul className="mt-6 mb-8 flex-1 space-y-2 text-[15px]">
                  {plan.features.map((f) => (
                    <li key={f} className="border-t border-current/20 pt-2">{f}</li>
                  ))}
                </ul>
                <Link href="/contact" className={`btn ${plan.highlighted ? "bg-[#17191b] text-white hover:bg-[#2b2f31]" : "btn-outline"}`}>{plan.cta}</Link>
              </section>
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
