"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { WashingMachine, Radar, Phone, Mail, MapPin, Clock, Shirt } from "lucide-react";
import { subscribeLandingRetry } from "@/lib/landingData";

interface Service {
  service_id: number;
  name: string;
}

interface ShopInfo {
  shop_name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  saturday_hours: string | null;
  sunday_hours: string | null;
}

const navigateLinks = [
  { label: "Services", href: "#services" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "Contact", href: "#contact" },
];

function SkeletonLine({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded bg-white/10 ${className}`} />;
}

export default function Footer() {
  const [services, setServices] = useState<Service[] | null>(null);
  const [info, setInfo] = useState<ShopInfo | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadFooter() {
      const [servicesRes, shopRes] = await Promise.all([
        fetch("/api/services"),
        fetch("/api/shop-information"),
      ]);

      const [servicesData, shopData] = await Promise.all([
        servicesRes.json().catch(() => null),
        shopRes.json().catch(() => null),
      ]);

      if (cancelled) return;
      if (servicesData?.success) setServices(servicesData.services ?? null);
      if (shopData?.success) setInfo(shopData.data ?? null);
    }

    loadFooter();
    const unsubscribeRetry = subscribeLandingRetry(() => {
      if (!cancelled) loadFooter();
    });
    return () => {
      cancelled = true;
      unsubscribeRetry();
    };
  }, []);

  return (
    <footer className="landing-footer">
      <svg className="landing-footer-curve" viewBox="0 0 1440 40" preserveAspectRatio="none" fill="currentColor" aria-hidden="true" focusable="false">
        <path d="M0 20C240 0 480 40 720 20S1200 0 1440 20V40H0Z" />
      </svg>
      <div className="landing-container">
        <div className="landing-footer-grid">
          <div className="landing-footer-brand">
            <Link href="/" className="landing-brand" aria-label="FresCo home">
              <span className="landing-brand-mark">
                <WashingMachine size={23} strokeWidth={1.7} aria-hidden="true" />
              </span>
              <span>
                Fres<span className="brand-accent">Co</span>
              </span>
            </Link>
            <p className="landing-footer-description">
              A little care for your clothes. A little more time for you. Fresh laundry starts here.
            </p>
            <span className="landing-footer-care"><Shirt size={19} strokeWidth={1.5} aria-hidden="true" />Care in every cycle.</span>
          </div>

          <div>
            <h3>Explore</h3>
            <ul>
              {navigateLinks.map((link) => (
                <li key={link.label}>
                  <Link href={link.href}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3>Services</h3>
            <ul>
              {services === null ? (
                <>
                  <li><SkeletonLine className="h-4 w-2/3" /></li>
                  <li><SkeletonLine className="h-4 w-3/4" /></li>
                  <li><SkeletonLine className="h-4 w-1/2" /></li>
                </>
              ) : (
                services.map((service) => (
                  <li key={service.service_id}>
                    <Link href={`/book?service_id=${service.service_id}`}>
                      {service.name}
                    </Link>
                  </li>
                ))
              )}
            </ul>
          </div>

          <div>
            <h3>Contact</h3>
            <ul className="landing-footer-contact">
              <li>
                <Phone size={17} strokeWidth={1.7} aria-hidden="true" />
                {info === null ? (
                  <SkeletonLine className="h-4 w-32" />
                ) : (
                  <a href={`tel:${info.phone ?? ""}`}>{info.phone}</a>
                )}
              </li>
              <li>
                <Mail size={17} strokeWidth={1.7} aria-hidden="true" />
                {info === null ? (
                  <SkeletonLine className="h-4 w-40" />
                ) : (
                  <a href={`mailto:${info.email ?? ""}`}>
                    {info.email}
                  </a>
                )}
              </li>
              <li>
                <MapPin size={17} strokeWidth={1.7} aria-hidden="true" />
                {info === null ? (
                  <SkeletonLine className="h-8 w-40" />
                ) : (
                  <span>{info.address}</span>
                )}
              </li>
            </ul>
            <div className="landing-footer-hours">
              <h4><Clock size={16} strokeWidth={1.7} aria-hidden="true" />Weekend hours</h4>
              {info === null ? <SkeletonLine className="mt-3 h-8 w-40" /> : (
                <dl>
                  <div><dt>Saturday</dt><dd>{info.saturday_hours ?? "Please call for hours"}</dd></div>
                  <div><dt>Sunday</dt><dd>{info.sunday_hours ?? "Please call for hours"}</dd></div>
                </dl>
              )}
            </div>
          </div>
        </div>

        <div className="landing-footer-bottom">
          <p>
            © 2026 FRESCO. All rights reserved.
          </p>
          <Link href="/tracking">
            Track My Laundry
            <Radar className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </footer>
  );
}
