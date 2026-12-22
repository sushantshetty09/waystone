import type { Metadata } from "next";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import PageHeader from "@/components/layout/PageHeader";

export const metadata: Metadata = {
  title: "Industries | Waystone",
  description: "How retail, pharma, automotive, e-commerce, cold chain and 3PL teams use Waystone.",
};

const industries = [
  { title: "Retail and FMCG", desc: "See which store deliveries will be late while there is still time to move staff or stock." },
  { title: "Pharmaceuticals", desc: "Keep a time-stamped record of where a consignment was, including any stretch without signal." },
  { title: "Automotive", desc: "Give the line warning when a just-in-time load slows down, not when it fails to show up." },
  { title: "E-commerce", desc: "Send each driver a link and follow the whole day's linehaul on one map." },
  { title: "Cold chain", desc: "Long stops matter most when the load is perishable. Get a warning at 45 minutes." },
  { title: "3PL and freight", desc: "Track drivers from any carrier, since all they need is a phone with a browser." },
];

export default function IndustriesPage() {
  return (
    <>
      <Navbar />
      <main>
        <PageHeader title="Whatever is in the truck" intro="The road is the same for everyone. What a late truck costs you is not." />
        <div className="wrap grid gap-x-16 pb-24 md:grid-cols-2">
          {industries.map((ind) => (
            <section key={ind.title} className="border-t-2 border-[var(--border-strong)] pt-5 pb-12">
              <h2 className="text-2xl font-extrabold tracking-[-0.03em]">{ind.title}</h2>
              <p className="mt-2 text-[17px] text-[var(--text-secondary)] max-w-[46ch]">{ind.desc}</p>
            </section>
          ))}
        </div>
      </main>
      <Footer />
    </>
  );
}
