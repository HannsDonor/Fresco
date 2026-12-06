"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  LoaderCircle,
  Radar,
} from "lucide-react";
import { TRACKING_TOKEN_STORAGE_KEY } from "@/lib/constants";
import { isDeliveryFulfillment } from "@/lib/fulfillment";
import { formatDateTime } from "@/lib/format";
import BookingHeader from "./BookingHeader";
import OrderReceipt, { OrderStatusIcon, orderTone, type CustomerOrder } from "./OrderReceipt";
import "@/app/booking.css";
import "@/app/order-experience.css";

const REFRESH_INTERVAL_MS = 30_000;

interface TimelineStep {
  status: string;
  label: string;
  description: string;
}

const PICKUP_TIMELINE: TimelineStep[] = [
  {
    status: "Pending",
    label: "Request Received",
    description: "Your booking was received. FRESCO will review it shortly.",
  },
  {
    status: "Accepted",
    label: "Order Confirmed",
    description: "Order confirmed! You'll collect your clean laundry at the shop when it's ready.",
  },
  {
    status: "In Progress",
    label: "Cleaning in Progress",
    description: "Your laundry is being washed, dried, and folded.",
  },
  {
    status: "Ready for Pickup",
    label: "Ready for Pickup",
    description: "Ready! Collect your laundry at the shop during opening hours.",
  },
  {
    status: "Completed",
    label: "Completed",
    description: "You've collected your laundry. Thank you!",
  },
];

const DELIVERY_TIMELINE: TimelineStep[] = [
  {
    status: "Pending",
    label: "Request Received",
    description: "Your booking was received. FRESCO will review it shortly.",
  },
  {
    status: "Accepted",
    label: "Order Confirmed",
    description: "Order confirmed! Our rider will collect your laundry on your pickup date.",
  },
  {
    status: "In Progress",
    label: "Cleaning in Progress",
    description: "Your laundry is being washed, dried, and folded.",
  },
  {
    status: "Ready for Delivery",
    label: "Ready for Delivery",
    description: "Your laundry is ready and will be delivered back to you.",
  },
  {
    status: "Delivered",
    label: "Delivered",
    description: "Your laundry has been delivered. Thank you!",
  },
];

interface TimelineEntry {
  status_id: number;
  status: string;
  note: string | null;
  updated_at: string;
}

interface OrderData extends CustomerOrder {
  timeline: TimelineEntry[];
}

export default function OrderTracking({ token }: { token: string }) {
  const [ready, setReady] = useState(false);
  const [order, setOrder] = useState<OrderData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => setReady(true), []);

  useEffect(() => {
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
        try {
          window.localStorage.setItem(TRACKING_TOKEN_STORAGE_KEY, data.order.tracking_token);
        } catch {
          // Storage unavailable — ignore.
        }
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

  useEffect(() => {
    const interval = window.setInterval(async () => {
      try {
        const response = await fetch(`/api/tracking/${encodeURIComponent(token)}`);
        const data = await response.json().catch(() => null);
        if (response.ok && data?.success) {
          setOrder(data.order);
        }
      } catch {
        // Keep showing the last known status if a refresh fails.
      }
    }, REFRESH_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [token]);

  const isDelivery = isDeliveryFulfillment(order?.fulfillment_method ?? "");
  const timelineSteps: TimelineStep[] = order
    ? isDelivery
      ? DELIVERY_TIMELINE
      : PICKUP_TIMELINE
    : [];
  const currentIndex = order
    ? timelineSteps.findIndex((step) => step.status === order.order_status)
    : -1;
  const isCancelled = order?.order_status === "Cancelled";
  const isDeclined = order?.order_status === "Rejected";

  return (
    <div data-cy="tracking-view" data-ready={ready} className="booking-page order-page order-tracking-page">
      <BookingHeader />
      <main className="booking-main">
        <div className="order-tracking-shell">
          {loading ? (
            <div className="booking-panel booking-empty-state order-enter" role="status">
              <LoaderCircle className="h-8 w-8 animate-spin" aria-hidden="true" />
              <p>Loading your order...</p>
            </div>
          ) : error || !order ? (
            <div className="booking-panel booking-empty-state order-enter">
              <span className="booking-not-found-icon"><Radar size={30} strokeWidth={1.7} aria-hidden="true" /></span>
              <h1>Order not found</h1>
              <p>We couldn&apos;t find an order with that tracking ID. Please double-check your link or contact FRESCO directly.</p>
              <Link href="/tracking" className="booking-button booking-button-primary">
                <Radar size={18} strokeWidth={1.7} aria-hidden="true" />Track Another Order
              </Link>
            </div>
          ) : (
            <>
              <header className="order-tracking-heading order-enter">
                <div className="order-current-status" data-tone={orderTone(order.order_status)} aria-live="polite" aria-atomic="true">
                  <span key={`icon-${order.order_status}`} className="order-current-marker order-status-change">
                    <OrderStatusIcon status={order.order_status} size={28} />
                  </span>
                  <div>
                    <span className="booking-eyebrow">Your laundry status</span>
                    <h1 key={order.order_status} className="order-status-change">{order.order_status}</h1>
                    <p>{isCancelled
                      ? "This order has been cancelled. Contact FRESCO if you have questions."
                      : isDeclined
                        ? "This order was not accepted. Contact FRESCO if you have questions."
                        : timelineSteps[currentIndex]?.description ?? "Check the timeline for your latest order details."}</p>
                  </div>
                </div>
                <dl className="order-tracking-identifiers">
                  <div><dt>Tracking ID</dt><dd>{order.tracking_token}</dd></div>
                  <div><dt>Order Reference</dt><dd>{order.order_reference}</dd></div>
                </dl>
              </header>

              <div className="order-tracking-layout">
                <section className="order-progress-panel order-enter" aria-labelledby="order-timeline-heading">
                  <div className="order-section-heading">
                    <h2 id="order-timeline-heading">Order Timeline</h2>
                    <p>A little care, every step of the way.</p>
                  </div>
                  <ol className="order-timeline">
                    {timelineSteps.map((stage, index) => {
                      const entry = order.timeline.find((item) => item.status === stage.status);
                      const reached = currentIndex >= index || Boolean(entry);
                      const active = currentIndex === index;
                      const nextRecorded = order.timeline.some((item) => item.status === timelineSteps[index + 1]?.status);
                      const connected = currentIndex > index || nextRecorded;
                      return (
                        <li key={stage.status} data-state={active ? "current" : reached ? "complete" : "upcoming"} aria-current={active ? "step" : undefined}>
                          {index < timelineSteps.length - 1 ? (
                            <span className="order-stage-line" aria-hidden="true"><span data-filled={connected} /></span>
                          ) : null}
                          <span className="order-stage-marker" data-pulse={active && index < timelineSteps.length - 1}>
                            <OrderStatusIcon status={stage.status} size={21} />
                          </span>
                          <div className="order-stage-copy">
                            <h3>{stage.label}</h3>
                            {entry?.note || reached ? <p>{entry?.note || stage.description}</p> : null}
                            {entry?.updated_at ? <time dateTime={entry.updated_at}>{formatDateTime(entry.updated_at)}</time> : null}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                  {isCancelled || isDeclined ? order.timeline.filter((entry) => entry.status === order.order_status).map((entry) => (
                    <div key={entry.status_id} className="order-stopped-note">
                      <strong>{entry.status}</strong>
                      {entry.note ? <p>{entry.note}</p> : null}
                      {entry.updated_at ? <time dateTime={entry.updated_at}>{formatDateTime(entry.updated_at)}</time> : null}
                    </div>
                  )) : null}
                </section>
                <aside className="order-paper order-summary-paper order-enter" aria-label="Order summary">
                  <OrderReceipt order={order} showReference={false} />
                </aside>
              </div>
              <p className="order-page-note">Keep this link to check your laundry anytime. No account required.</p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
