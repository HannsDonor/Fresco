import Link from "next/link";
import { Home, WashingMachine } from "lucide-react";

export default function BookingHeader() {
  return (
    <header className="booking-header">
      <div className="booking-header-inner">
        <Link href="/" className="booking-brand" aria-label="FresCo home">
          <span className="booking-brand-mark">
            <WashingMachine size={23} strokeWidth={1.7} aria-hidden="true" />
          </span>
          <span>Fres<span className="booking-brand-accent">Co</span></span>
        </Link>
        <Link href="/" className="booking-home-link">
          <Home size={18} strokeWidth={1.7} aria-hidden="true" />
          Back to Home
        </Link>
      </div>
    </header>
  );
}
