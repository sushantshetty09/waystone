import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import HeroSection from "@/components/home/HeroSection";
import AlertRules from "@/components/home/AlertRules";
import TwoSides from "@/components/home/TwoSides";

export default function HomePage() {
  return (
    <>
      <Navbar />
      <main>
        <HeroSection />
        <AlertRules />
        <TwoSides />
      </main>
      <Footer />
    </>
  );
}
