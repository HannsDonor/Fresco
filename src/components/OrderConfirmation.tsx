"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  LoaderCircle,
  Radar,
} from "lucide-react";
import BookingHeader from "./BookingHeader";
import OrderReceipt, { type CustomerOrder } from "./OrderReceipt";
import WaterBubbles from "./WaterBubbles";
import "@/app/booking.css";
import "@/app/order-experience.css";

export default function OrderConfirmation({ token }: { token: string }) {
  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [loading, setLoading] = useState(() => Boolean(token));
  const [error, setError] = useState(() => !token);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!token) return;

    let cancelled = false;

    async function loadOrder() {
      try {
        const response = await fetch(`/api/tracking/${encodeURIComponent(token)}`);
        const data = await response.json().catch(() => null);

        if (cancelled) return;
        if (!response.ok || !data?.success) {
          setError(true);
          return;
        }
        setOrder(data.order);
      } catch {
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadOrder();
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function copyToken() {
    if (!order) return;
    try {
      await navigator.clipboard.writeText(order.tracking_token);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="booking-page order-page order-confirmation-page">
      <BookingHeader />
      <main className="booking-main water-background">
        <WaterBubbles />
        <div className="order-confirmation-shell">
          {loading ? (
            <div className="booking-panel booking-empty-state order-enter" role="status">
              <LoaderCircle className="h-8 w-8 animate-spin" aria-hidden="true" />
              <p>Loading your booking...</p>
            </div>
          ) : error || !order ? (
            <div className="booking-panel booking-empty-state order-enter">
              <span className="booking-not-found-icon"><Radar size={30} strokeWidth={1.7} aria-hidden="true" /></span>
              <h1>We couldn&apos;t find your booking</h1>
              <p>The tracking ID may be invalid. Check your tracking link or contact FRESCO directly.</p>
              <Link href="/tracking" className="booking-button booking-button-primary">
                <Radar size={18} strokeWidth={1.7} aria-hidden="true" />Track Your Laundry
              </Link>
            </div>
          ) : (
            <article className="booking-panel order-paper order-enter" aria-labelledby="order-submitted-heading">
              <header className="order-submission-heading">
                <span className="booking-success-mark order-success-mark" aria-hidden="true">
                  <Check className="booking-check" size={30} strokeWidth={2} />
                </span>
                <div>
                  <span className="booking-eyebrow">Request received</span>
                  <h1 id="order-submitted-heading">Laundry Request Submitted!</h1>
                  <p>{order.order_status === "Pending"
                    ? "Your request is saved and awaiting the shop's review."
                    : "Your request is saved. Follow your current order status below."}</p>
                </div>
              </header>
              <div className="booking-confirmation-details">
                <OrderReceipt order={order} />
              </div>
              <section className="order-tracking-slip" aria-labelledby="receipt-tracking-heading">
                <div className="order-tracking-intro">
                  <h2 id="receipt-tracking-heading"><Radar size={21} strokeWidth={1.7} aria-hidden="true" />Track Your Laundry</h2>
                  <p>Your laundry updates, all in one place. Keep this ID or save your tracking link.</p>
                </div>
                <div className="order-tracking-code"><span>{order.tracking_token}</span></div>
                <div className="order-confirmation-actions">
                  <button type="button" onClick={copyToken} aria-live="polite" className="booking-button booking-button-secondary">
                    <span key={String(copied)} className="order-copy-feedback">
                      {copied ? <Check className="booking-check" size={17} strokeWidth={1.7} aria-hidden="true" /> : <Copy size={17} strokeWidth={1.7} aria-hidden="true" />}
                      {copied ? "Copied!" : "Copy Tracking ID"}
                    </span>
                  </button>
                  <Link href={`/track/${encodeURIComponent(order.tracking_token)}`} className="booking-button booking-button-primary">
                    <Radar size={18} strokeWidth={1.7} aria-hidden="true" />Track My Order
                  </Link>
                </div>
                <p className="order-account-note">No account required. Just your tracking ID.</p>
              </section>
            </article>
          )}
        </div>
      </main>
    </div>
  );
}
