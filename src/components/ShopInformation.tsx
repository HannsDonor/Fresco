"use client";

import { useEffect, useState } from "react";
import { Clock, Phone, Mail, MapPin, Navigation, RefreshCw } from "lucide-react";
import { reportLandingLoad, subscribeLandingRetry } from "@/lib/landingData";
import LandingReveal from "./LandingReveal";
import { LaundryShopArt } from "./LaundryIllustrations";

interface ShopInfo {
  shop_name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  monday_hours: string | null;
  tuesday_hours: string | null;
  wednesday_hours: string | null;
  thursday_hours: string | null;
  friday_hours: string | null;
  saturday_hours: string | null;
  sunday_hours: string | null;
}

const weekdays = [
  "monday_hours",
  "tuesday_hours",
  "wednesday_hours",
  "thursday_hours",
  "friday_hours",
] as const;

function operatingHours(info: ShopInfo): [string, string][] {
  const days = weekdays.map((day) => info[day] ?? null);
  const first = days[0];
  const allSame = first !== null && days.every((hours) => hours === first);

  if (allSame) {
    return [
      ["Monday – Friday", first],
      ["Saturday", info.saturday_hours ?? "Please call for hours"],
      ["Sunday", info.sunday_hours ?? "Please call for hours"],
    ];
  }

  return [
    ["Monday", info.monday_hours ?? "Closed"],
    ["Tuesday", info.tuesday_hours ?? "Closed"],
    ["Wednesday", info.wednesday_hours ?? "Closed"],
    ["Thursday", info.thursday_hours ?? "Closed"],
    ["Friday", info.friday_hours ?? "Closed"],
    ["Saturday", info.saturday_hours ?? "Please call for hours"],
    ["Sunday", info.sunday_hours ?? "Please call for hours"],
  ];
}

function CardSkeleton() {
  return (
    <div className="landing-info-card" aria-hidden="true">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 animate-pulse rounded-xl bg-brand-100" />
        <div className="h-5 w-32 animate-pulse rounded-md bg-brand-100" />
      </div>
      <div className="mt-6 space-y-3">
        <div className="h-4 w-full animate-pulse rounded bg-brand-100" />
        <div className="h-4 w-4/5 animate-pulse rounded bg-brand-100" />
        <div className="h-4 w-3/5 animate-pulse rounded bg-brand-100" />
      </div>
    </div>
  );
}

export default function ShopInformation() {
  const [info, setInfo] = useState<ShopInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadShop() {
      try {
        const response = await fetch("/api/shop-information");
        const data = await response.json().catch(() => null);

        if (cancelled) return;
        if (!response.ok || !data?.success) {
          setError(true);
          reportLandingLoad("shop-info", false);
          return;
        }
        setInfo(data.data ?? null);
        reportLandingLoad("shop-info", true);
      } catch {
        if (!cancelled) setError(true);
        reportLandingLoad("shop-info", false);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadShop();
    const unsubscribeRetry = subscribeLandingRetry(() => {
      if (cancelled) return;
      setError(false);
      setLoading(true);
      setReloadTick((tick) => tick + 1);
    });
    return () => {
      cancelled = true;
      unsubscribeRetry();
    };
  }, [reloadTick]);

  function retry() {
    setError(false);
    setLoading(true);
    setReloadTick((tick) => tick + 1);
  }

  return (
    <section id="contact" className="landing-section landing-shop" aria-labelledby="shop-title" aria-busy={loading}>
      <div className="landing-container">
        <LandingReveal className="landing-section-heading">
          <span className="landing-eyebrow">Your neighborhood laundry, with a little extra care</span>
          <h2 id="shop-title">Shop Information</h2>
          <p>Plan your laundry around your day. We’ll take care of the rest.</p>
        </LandingReveal>

        {loading ? (
          <div className="landing-shop-grid">
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : error || !info ? (
          <div className="landing-empty-state" role="status">
            <p>Unable to load shop information.</p>
            <button type="button" onClick={retry} className="landing-button landing-button-primary mt-5">
              <RefreshCw size={16} />Try Again
            </button>
          </div>
        ) : (
          <div className="landing-shop-layout">
            <LandingReveal className="landing-shop-visit">
              <figure>
                <div className="landing-shop-art"><LaundryShopArt /></div>
                <figcaption>
                  <span className="landing-eyebrow">A fresh start, close to home</span>
                  <h3>{info.shop_name}</h3>
                  <p className="landing-location-address"><MapPin size={18} strokeWidth={1.7} aria-hidden="true" />{info.address}</p>
                  {info.address && (
                    <a className="landing-directions" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(info.address)}`} target="_blank" rel="noopener noreferrer">
                      <Navigation size={16} strokeWidth={1.7} aria-hidden="true" />Get directions
                    </a>
                  )}
                </figcaption>
              </figure>
            </LandingReveal>

            <LandingReveal className="landing-shop-details" delay={100}>
              <div className="landing-hours">
                <div className="landing-info-heading">
                  <Clock size={23} strokeWidth={1.7} aria-hidden="true" />
                  <h3>Operating Hours</h3>
                </div>
                <dl>
                  {operatingHours(info).map(([label, hours]) => (
                    <div key={label} className={`landing-hours-row${label === "Saturday" || label === "Sunday" ? " is-weekend" : ""}`}>
                      <dt>{label}</dt>
                      <dd>{hours}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div className="landing-shop-contact">
                <h3>Let’s talk laundry.</h3>
                <p>A question about your order? We’re happy to help.</p>
                <ul className="landing-contact-list">
                  <li>
                    <span><Phone size={20} strokeWidth={1.7} aria-hidden="true" /></span>
                    <div>
                      <span className="landing-contact-label">Give us a call</span>
                      <a href={`tel:${info.phone ?? ""}`} className="landing-contact-value">{info.phone}</a>
                    </div>
                  </li>
                  <li>
                    <span><Mail size={20} strokeWidth={1.7} aria-hidden="true" /></span>
                    <div>
                      <span className="landing-contact-label">Send a message</span>
                      <a href={`mailto:${info.email ?? ""}`} className="landing-contact-value">{info.email}</a>
                    </div>
                  </li>
                </ul>
              </div>
            </LandingReveal>
          </div>
        )}
      </div>
    </section>
  );
}
