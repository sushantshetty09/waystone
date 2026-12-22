import Link from "next/link";
import MilestoneRoute from "@/components/home/MilestoneRoute";
import Logo from "@/components/ui/Logo";

export default function HeroSection() {
  return (
    <section>
      <div className="wrap pt-10">
        <Logo />
      </div>
      <div className="wrap grid gap-8 pt-12 pb-12 sm:pt-16 lg:grid-cols-[1.75fr_1fr] lg:items-end lg:gap-14">
        <h1 className="display">Know where every truck is, every 30&nbsp;km.</h1>
        <div>
          <p className="lede">
            Send a driver a link. Waystone follows the trip from their phone, marks the route in
            30&nbsp;km segments, and warns dispatch when a truck stops, drops offline or runs late.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/dashboard" className="btn btn-primary">Open control tower</Link>
            <Link href="/features" className="btn btn-outline">See how it works</Link>
          </div>
        </div>
      </div>
      <MilestoneRoute />
    </section>
  );
}
