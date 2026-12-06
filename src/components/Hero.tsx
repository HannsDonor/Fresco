import Link from "next/link";
import { Check, Radar } from "lucide-react";
import WashingMachineArt from "./WashingMachineArt";

export default function Hero() {
  return (
    <section className="landing-hero" aria-labelledby="hero-title">
      <div className="landing-container landing-hero-grid">
        <div className="landing-hero-copy">
          <span className="landing-eyebrow landing-hero-enter">A fresh take on laundry day</span>
          <h1 id="hero-title" className="landing-hero-enter">Laundry<br /><span>Made Simple.</span></h1>
          <p className="landing-hero-description landing-hero-enter">Book your laundry service, track its progress in real time, and pick it up when it&apos;s ready. One less thing on your to-do list.</p>
          <div className="landing-hero-buttons landing-hero-enter">
            <Link href="/book" className="landing-button landing-button-primary">Book a Laundry Service</Link>
            <Link href="/tracking" className="landing-button landing-button-secondary"><Radar size={18} />Track My Laundry</Link>
          </div>
          <div className="landing-hero-note landing-hero-enter"><Check size={16} /> No account needed. Just fresh, clean laundry.</div>
        </div>
        <div className="landing-hero-visual landing-hero-enter"><WashingMachineArt /></div>
      </div>
      <div className="landing-container landing-hero-bottom"><span>Less laundry. More living.</span><span>Book. Track. Pick up fresh.</span></div>
    </section>
  );
}
