import Link from "next/link";
import LandingReveal from "./LandingReveal";
import { FoldedLaundryArt } from "./LaundryIllustrations";

export default function CallToAction() {
  return (
    <section className="landing-cta-section" aria-labelledby="cta-title">
      <div className="landing-container">
        <LandingReveal className="landing-cta">
          <div className="landing-cta-copy">
            <span className="landing-eyebrow">A little less laundry. A little more life.</span>
            <h2 id="cta-title">Ready for <span>clean laundry?</span></h2>
            <p>Fresh clothes, folded and ready for whatever comes next. Let us take laundry day off your hands.</p>
            <div className="landing-cta-action">
              <Link href="/book" className="landing-button landing-button-primary">Book a Service Now</Link>
              <span>No account required.</span>
            </div>
          </div>
          <div className="landing-cta-art">
            <span className="landing-cta-bubble" />
            <span className="landing-cta-bubble" />
            <FoldedLaundryArt />
          </div>
        </LandingReveal>
      </div>
    </section>
  );
}
