"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  LoaderCircle,
  Radar,
  X,
} from "lucide-react";
import { TRACKING_TOKEN_STORAGE_KEY } from "@/lib/constants";
import { isDeliveryFulfillment } from "@/lib/fulfillment";
import { formatDateTime } from "@/lib/format";
import BookingHeader from "./BookingHeader";
import OrderReceipt, { OrderStatusIcon, orderTone, type CustomerOrder } from "./OrderReceipt";
import WaterBubbles from "./WaterBubbles";
import "@/app/booking.css";
import "@/app/order-experience.css";

const REFRESH_INTERVAL_MS = 30_000;

interface TimelineStep {
  status: string;
  label: string;
}

const PICKUP_TIMELINE: TimelineStep[] = [
  { status: "Pending", label: "Request Received" },
  { status: "Accepted", label: "Order Confirmed" },
  { status: "In Progress", label: "Cleaning in Progress" },
  { status: "Ready for Pickup", label: "Ready for Pickup" },
  { status: "Completed", label: "Completed" },
];

const DELIVERY_TIMELINE: TimelineStep[] = [
  { status: "Pending", label: "Request Received" },
  { status: "Accepted", label: "Order Confirmed" },
  { status: "In Progress", label: "Cleaning in Progress" },
  { status: "Ready for Delivery", label: "Ready for Delivery" },
  { status: "Delivered", label: "Delivered" },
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
  const [order, setOrder] = useState<OrderData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const summaryDialog = useRef<HTMLDialogElement>(null);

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
    <div data-cy="tracking-view" data-ready={!loading} className="booking-page order-page order-tracking-page">
      <BookingHeader />
      <main className="booking-main water-background">
        <WaterBubbles />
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
                  <h1 key={order.order_status} className="order-status-change">{order.order_status}</h1>
                </div>
                <dl className="order-tracking-identifiers">
                  <div><dt>Tracking ID</dt><dd>{order.tracking_token}</dd></div>
                  <div><dt>Order Reference</dt><dd>{order.order_reference}</dd></div>
                </dl>
              </header>

              <section className="order-paper order-progress-panel order-enter" aria-labelledby="order-timeline-heading">
                <div className="order-section-heading">
                  <h2 id="order-timeline-heading">Order Timeline</h2>
                  <button
                    className="booking-button booking-button-secondary order-summary-toggle"
                    type="button"
                    aria-haspopup="dialog"
                    aria-controls="tracking-order-summary"
                    onClick={() => summaryDialog.current?.showModal()}
                  >
                    Show order summary
                  </button>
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
                        <span className="order-stage-marker">
                          <OrderStatusIcon status={stage.status} size={18} />
                        </span>
                        <div className="order-stage-copy">
                          <h3>{stage.label}</h3>
                          {stage.status !== "Pending" && entry?.note ? <p>{entry.note}</p> : null}
                          {entry?.updated_at ? <time dateTime={entry.updated_at}>{formatDateTime(entry.updated_at)}</time> : null}
                        </div>
                      </li>
                    );
                  })}
                </ol>
                {isCancelled || isDeclined ? order.timeline.filter((entry) => entry.status === order.order_status).map((entry) => (
                  <div key={entry.status_id} className="order-stopped-note">
                    {entry.note ? <p>{entry.note}</p> : null}
                    {entry.updated_at ? <time dateTime={entry.updated_at}>{formatDateTime(entry.updated_at)}</time> : null}
                  </div>
                )) : null}
              </section>
              <dialog ref={summaryDialog} id="tracking-order-summary" className="order-summary-dialog" aria-labelledby="order-summary-heading">
                <div className="order-summary-heading">
                  <h2 id="order-summary-heading">Order summary</h2>
                  <button
                    className="order-summary-close"
                    type="button"
                    aria-label="Close order summary"
                    onClick={() => summaryDialog.current?.close()}
                  >
                    <X size={20} aria-hidden="true" />
                  </button>
                </div>
                <OrderReceipt order={order} showReference={false} showTitle={false} />
              </dialog>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
