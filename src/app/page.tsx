import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import Navbar from "@/components/Navbar";
import DataLoadBanner from "@/components/DataLoadBanner";
import Hero from "@/components/Hero";
import ServicesSection from "@/components/ServicesSection";
import HowItWorks from "@/components/HowItWorks";
import ShopInformation from "@/components/ShopInformation";
import CallToAction from "@/components/CallToAction";
import Footer from "@/components/Footer";
import "./landing.css";

const poppins = Poppins({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "FresCo | Laundry Made Simple",
  description: "Fresh laundry, one less thing to worry about. Explore FresCo's laundry services, book without an account, and track your order in real time.",
  icons: { icon: { url: "/fresco-icon.svg", type: "image/svg+xml" } },
  openGraph: {
    title: "FresCo | Laundry Made Simple",
    description: "Book your laundry, follow its progress, and pick it up fresh. No account needed.",
    type: "website",
  },
};

export default function Home() {
  return (
    <div className={`landing-page ${poppins.className}`}>
      <a className="landing-skip" href="#main-content">Skip to content</a>
      <Navbar />
      <main id="main-content" tabIndex={-1}>
        <DataLoadBanner />
        <Hero />
        <ServicesSection />
        <HowItWorks />
        <ShopInformation />
        <CallToAction />
      </main>
      <Footer />
    </div>
  );
}
