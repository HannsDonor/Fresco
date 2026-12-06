"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import LandingReveal from "./LandingReveal";
import WaterBubbles from "./WaterBubbles";
import { RefreshCw } from "lucide-react";
import { reportLandingLoad, subscribeLandingRetry } from "@/lib/landingData";
import {
  WashingMachine,
  Droplets,
  Sparkles,
  Wind,
  BedDouble,
  Shirt,
  BadgeCheck,
  Cloud,
  type LucideIcon,
} from "lucide-react";

interface Service {
  service_id: number;
  name: string;
  description: string | null;
  starting_price: string | number;
  icon: string | null;
}

function iconForService(service: Pick<Service, "name" | "icon">): LucideIcon {
  const iconByKey: Record<string, LucideIcon> = {
    "check-circle": BadgeCheck,
    "circle-check": BadgeCheck,
    cloud: Cloud,
    sparkles: Sparkles,
    wash: WashingMachine,
    droplets: Droplets,
    wind: Wind,
    bed: BedDouble,
    shirt: Shirt,
    iron: Shirt,
  };
  const iconKey = (service.icon ?? "").toLowerCase();
  if (iconKey && iconByKey[iconKey]) return iconByKey[iconKey];

  const name = (service.name ?? "").toLowerCase();
  if (/wash.*fold|fold/.test(name)) return WashingMachine;
  if (/dry clean/.test(name)) return Sparkles;
  if (/dry/.test(name)) return Wind;
  if (/iron|press/.test(name)) return Shirt;
  if (/wash/.test(name)) return Droplets;
  if (/blanket|bed|quilt/.test(name)) return BedDouble;
  return Shirt;
}

function formatPrice(price: string | number): string {
  const value = Number(price);
  const amount = Number.isInteger(value) ? value.toString() : value.toFixed(2);
  return `₱${amount}`;
}

function SkeletonCard() {
  return (
    <div className="landing-service-card landing-skeleton" aria-hidden="true">
      <div className="h-14 w-14 animate-pulse rounded-2xl bg-brand-100" />
      <div className="mt-5 h-5 w-3/4 animate-pulse rounded-md bg-brand-100" />
      <div className="mt-3 space-y-2">
        <div className="h-3.5 w-full animate-pulse rounded bg-brand-100" />
        <div className="h-3.5 w-5/6 animate-pulse rounded bg-brand-100" />
      </div>
      <div className="mt-7 flex items-center justify-between">
        <div className="h-5 w-16 animate-pulse rounded bg-brand-100" />
        <div className="h-10 w-20 animate-pulse rounded-xl bg-brand-100" />
      </div>
    </div>
  );
}

export default function ServicesSection() {
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadServices() {
      try {
        const response = await fetch("/api/services");
        const data = await response.json().catch(() => null);

        if (cancelled) return;
        if (!response.ok || !data?.success) {
          setError(true);
          reportLandingLoad("services", false);
          return;
        }
        setServices(data.services ?? []);
        reportLandingLoad("services", true);
      } catch {
        if (!cancelled) setError(true);
        reportLandingLoad("services", false);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadServices();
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
    <section id="services" className="landing-section water-background" aria-labelledby="services-title" aria-busy={loading}>
      <WaterBubbles />
      <div className="landing-container">
        <LandingReveal className="landing-section-heading">
          <span className="landing-eyebrow">
            Our Services
          </span>
          <h2 id="services-title">
            Everything your laundry needs
          </h2>
          <p>
            Professional laundry care for every type of garment — handled with
            attention and delivered with care.
          </p>
        </LandingReveal>

        {loading ? (
          <div className="landing-services-grid">
            {Array.from({ length: 4 }).map((_, index) => (
              <SkeletonCard key={index} />
            ))}
          </div>
        ) : error ? (
          <div className="landing-empty-state" role="status">
            <p className="text-base font-medium text-slate-600">
              Unable to load services at the moment.
            </p>
            <button
              type="button"
              onClick={retry}
              className="landing-button landing-button-primary mt-5"
            >
              <RefreshCw className="h-4 w-4" />
              Try Again
            </button>
          </div>
        ) : services.length === 0 ? (
          <div className="landing-empty-state" role="status">
            <p className="text-base font-medium text-slate-600">
              No services are currently available.
            </p>
          </div>
        ) : (
          <div className="landing-services-grid">
            {services.map((service, index) => {
              const Icon = iconForService(service);
              return (
                <LandingReveal
                  key={service.service_id}
                  delay={(index % 4) * 80}
                >
                  <article className="landing-service-card">
                    <div className="landing-service-icon">
                      <Icon size={25} strokeWidth={1.7} />
                    </div>
                    <h3>{service.name}</h3>
                    <p>{service.description}</p>
                    <div className="landing-service-bottom">
                      <span className="landing-service-price">
                        <small>Starting from</small>
                        {formatPrice(service.starting_price)}
                      </span>
                      <Link
                        href={`/book?service_id=${service.service_id}`}
                        className="landing-button landing-button-primary landing-service-book"
                        aria-label={`Book ${service.name}`}
                      >
                        Book
                      </Link>
                    </div>
                  </article>
                </LandingReveal>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
