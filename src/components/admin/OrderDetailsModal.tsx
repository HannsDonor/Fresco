"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Check, CalendarDays, CircleCheck, ClipboardList, CreditCard, History, LoaderCircle, RefreshCw, Shirt, ShoppingBasket, Truck, UserRound, X } from "lucide-react";
import type { AdminOrderDetail } from "@/lib/types";
import { formatDate, formatDateTime, formatPrice, formatTime } from "@/lib/format";
import { FULFILLMENT_METHOD_LABELS, LOAD_TYPE_LABELS, PAYMENT_METHODS, type FulfillmentMethod, type LoadType, type PaymentMethod } from "@/lib/constants";
import { isDeliveryFulfillment, paymentDescription } from "@/lib/fulfillment";
import StatusBadge, { PaymentBadge } from "./StatusBadge";
import { AdminDialog, AdminNotice, ConfirmDialog } from "./AdminUI";

interface Feedback { type: "success" | "error"; text: string; }
interface CapacityWarning { date: string; order_kg: number; used_kg: number; daily_capacity_kg: number; resulting_kg: number; }
const DECISION_STATUSES = new Set(["Accepted", "Rejected"]);

function Section({ title, icon, children, className = "" }: { title: string; icon: React.ReactNode; children: React.ReactNode; className?: string }) {
  return <section className={`admin-order-section ${className}`}><h3>{icon}{title}</h3><div>{children}</div></section>;
}
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="admin-order-row"><dt>{label}</dt><dd>{children}</dd></div>;
}
function formatBalance(total: string, paid: string) { const balance = Number(total) - Number(paid); return Number.isFinite(balance) ? balance < 0 ? `${formatPrice(-balance)} credit` : balance === 0 ? "Settled" : formatPrice(balance) : "—"; }

export default function OrderDetailsModal({
  orderId,
  onClose,
  onUpdated,
}: {
  orderId: number;
  onClose: () => void;
  onUpdated?: (kind: "status" | "payment") => void;
}) {
  const [order, setOrder] = useState<AdminOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const [note, setNote] = useState("");
  const [confirmCancelled, setConfirmCancelled] = useState(false);
  const [confirmDecline, setConfirmDecline] = useState<string | null>(null);
  const [capacityWarning, setCapacityWarning] = useState<CapacityWarning | null>(null);
  const [updating, setUpdating] = useState(false);

  const [payMethod, setPayMethod] = useState<string>("Cash");
  const [payStatus, setPayStatus] = useState<string>("Pending");
  const [payAmount, setPayAmount] = useState<string>("");
  const [paying, setPaying] = useState(false);
  const [confirmPayment, setConfirmPayment] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function fetchOrder() {
      try {
        const response = await fetch(`/api/admin/orders/${orderId}`);
        const json = await response.json().catch(() => null);
        if (cancelled) return;
        if (!response.ok || !json?.success) {
          setError(true);
          return;
        }
        const fetched = json.order as AdminOrderDetail;
        setOrder(fetched);
        setPayMethod(
          fetched.payment_method ??
            (PAYMENT_METHODS.includes(fetched.requested_payment_method as PaymentMethod)
              ? fetched.requested_payment_method
              : "Cash")
        );
        setPayStatus(fetched.payment_status ?? "Pending");
        const recordedAmount = fetched.payments[fetched.payments.length - 1]?.amount;
        setPayAmount(String(Number(recordedAmount) > 0 ? recordedAmount : fetched.total_amount ?? ""));
        setError(false);
      } catch {
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchOrder();
    return () => {
      cancelled = true;
    };
  }, [orderId, reloadTick]);

  useEffect(() => {
    if (!feedback) return;
    const timeout = window.setTimeout(() => setFeedback(null), 4000);
    return () => window.clearTimeout(timeout);
  }, [feedback]);

  async function handleStatusUpdate(targetStatus: string, allowCapacityOverride = false) {
    if (!order || updating || paying) return;
    if (targetStatus === order.order_status) return;

    if (targetStatus === "Cancelled" && !confirmCancelled) {
      setFeedback(null);
      setConfirmCancelled(true);
      return;
    }

    if (confirmDecline && DECISION_STATUSES.has(targetStatus)) {
      setConfirmDecline(null);
    } else if (DECISION_STATUSES.has(targetStatus) && targetStatus !== "Accepted") {
      setFeedback(null);
      setConfirmDecline(targetStatus);
      return;
    }

    setUpdating(true);
    try {
      const response = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_status: targetStatus,
          note: note.trim() || undefined,
          allow_capacity_override: allowCapacityOverride || undefined,
        }),
      });
      const json = await response.json().catch(() => null);
      if (response.status === 409 && json?.code === "CAPACITY_EXCEEDED") {
        setCapacityWarning(json.capacity as CapacityWarning);
        return;
      }
      if (!response.ok) {
        setFeedback({ type: "error", text: json?.error ?? "Failed to update status." });
        return;
      }
      setConfirmCancelled(false);
      setConfirmDecline(null);
      setCapacityWarning(null);
      setNote("");
      setFeedback({ type: "success", text: `Order status updated to ${targetStatus}.` });
      setReloadTick((tick) => tick + 1);
      onUpdated?.("status");
    } catch {
      setFeedback({ type: "error", text: "Unable to reach the server. Please try again." });
    } finally {
      setUpdating(false);
    }
  }

  async function handlePaymentUpdate(confirmed = false) {
    if (paying) return;
    const amount = Number(payAmount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 999999.99) {
      setFeedback({ type: "error", text: "Please enter a valid amount." });
      return;
    }

    if (payStatus === "Paid" && !confirmed) { setFeedback(null); setConfirmPayment(true); return; }
    setPaying(true);
    try {
      const response = await fetch(`/api/admin/orders/${orderId}/payment`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount,
          payment_method: payMethod,
          payment_status: payStatus,
        }),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok) {
        setFeedback({ type: "error", text: json?.error ?? "Failed to update payment." });
        return;
      }
      setConfirmPayment(false);
      setFeedback({
        type: "success",
        text: `Payment marked as ${payStatus}.`,
      });
      setReloadTick((tick) => tick + 1);
      onUpdated?.("payment");
    } catch {
      setFeedback({ type: "error", text: "Unable to reach the server. Please try again." });
    } finally {
      setPaying(false);
    }
  }

  const isClosed = order?.order_status === "Rejected" || order?.order_status === "Cancelled";
  const deliveryOrder = isDeliveryFulfillment(order?.fulfillment_method ?? "Pickup");
  const readyStatus = deliveryOrder ? "Ready for Delivery" : "Ready for Pickup";
  const terminalStatus = deliveryOrder ? "Delivered" : "Completed";
  const latestPayment = order?.payments[order.payments.length - 1];
  const stages = ["Pending", "Accepted", "In Progress", readyStatus, terminalStatus];
  const current = stages.indexOf(order?.order_status ?? "");
  const nextAction = order?.order_status === "Accepted" ? { label: "Begin Processing", status: "In Progress" }
    : order?.order_status === "In Progress" ? { label: `Mark ${readyStatus}`, status: readyStatus }
      : order?.order_status === readyStatus ? { label: `Mark ${terminalStatus}`, status: terminalStatus } : null;

  return <AdminDialog title="Order Details" wide busy={updating || paying} onClose={onClose} testId="order-details-modal"
    subtitle={order ? <div className="admin-order-identifiers"><span><small>Order reference</small><strong>{order.order_reference}</strong></span><span><small>Tracking ID</small><strong>{order.tracking_token}</strong></span><StatusBadge status={order.order_status} /></div> : "Loading your order..."}
    footer={order ? <div className="admin-order-footer">
      {capacityWarning ? <AdminNotice type="warning"><p>This order is estimated at {capacityWarning.order_kg} kg. The selected date already uses {capacityWarning.used_kg} of {capacityWarning.daily_capacity_kg} kg. Accepting it would use {capacityWarning.resulting_kg} kg and overbook the shop.</p><div className="admin-inline-actions"><button type="button" className="admin-button admin-button-secondary" disabled={updating || paying} onClick={() => setCapacityWarning(null)}>Keep Pending</button><button type="button" className="admin-button admin-button-primary" disabled={updating || paying} onClick={() => handleStatusUpdate("Accepted", true)}>Accept Anyway</button></div></AdminNotice> : null}
      {order.order_status === "Pending" ? <div className="admin-pending-actions"><div><label htmlFor={`accept-note-${orderId}`}>Note <small>(optional)</small></label><input id={`accept-note-${orderId}`} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Add a note for the customer" /></div><div className="admin-inline-actions"><button className="admin-button admin-button-secondary" type="button" disabled={updating || paying} onClick={() => handleStatusUpdate("Rejected")}>Reject</button><button className="admin-button admin-button-primary" type="button" disabled={updating || paying} onClick={() => handleStatusUpdate("Accepted")}>{updating ? <LoaderCircle size={17} className="animate-spin" /> : <Check size={17} />}Accept Order</button></div></div>
      : nextAction ? <div className="admin-order-action-row"><button type="button" className="admin-button admin-button-secondary" disabled={updating || paying} onClick={() => handleStatusUpdate("Cancelled")}><X size={16} />Cancel Order</button><button type="button" className="admin-button admin-button-primary" disabled={updating || paying} onClick={() => handleStatusUpdate(nextAction.status)}>{updating ? <LoaderCircle size={17} className="animate-spin" /> : <CircleCheck size={17} />}{nextAction.label}</button></div>
      : <p className="admin-order-closed"><CircleCheck size={17} />This order is {order.order_status.toLowerCase()}.</p>}
    </div> : undefined}>
    {feedback ? <AdminNotice type={feedback.type}>{feedback.text}</AdminNotice> : null}
    {loading ? <div className="admin-modal-empty" role="status"><LoaderCircle className="animate-spin" size={28} /><p>Loading order details...</p></div>
      : error || !order ? <div className="admin-modal-empty"><AlertTriangle size={28} /><p>Unable to load this order. Please try again.</p><button type="button" className="admin-button admin-button-primary" onClick={() => { setError(false); setLoading(true); setReloadTick((tick) => tick + 1); }}><RefreshCw size={16} />Retry</button></div>
      : <div className="admin-order-columns">
        <div>
          <Section title="Customer Information" icon={<UserRound size={18} />}><dl><Row label="Name">{order.customer_name}</Row><Row label="Phone">{order.customer_phone || "—"}</Row><Row label="Address">{order.customer_address || "—"}</Row></dl></Section>
          <Section title="Laundry Details" icon={<Shirt size={18} />}><dl><Row label="Service">{order.service_name}</Row><Row label="Load Type">{LOAD_TYPE_LABELS[order.load_type as LoadType] ?? order.load_type}</Row><Row label="Special Instructions">{order.special_instructions || "None provided"}</Row></dl></Section>
          <Section title="Pickup & Payment" icon={<CalendarDays size={18} />}><dl><Row label="Method"><strong>{order.fulfillment_method}</strong><small>{FULFILLMENT_METHOD_LABELS[order.fulfillment_method as FulfillmentMethod]}</small></Row><Row label="Pickup Date">{formatDate(order.pickup_date)}</Row><Row label="Pickup Time">{formatTime(order.pickup_time)}</Row>{deliveryOrder ? <Row label="Deliver To">{order.customer_address || "—"}</Row> : null}<Row label="Customer's Choice"><strong>{order.requested_payment_method}</strong><small>{paymentDescription(order.requested_payment_method, order.fulfillment_method)}</small></Row><Row label="Booked On">{formatDateTime(order.created_at)}</Row></dl></Section>
        </div>
        <div>
          <Section title="Payment Record" icon={<CreditCard size={18} />} className="admin-order-payment-receipt"><dl><Row label="Order Total"><strong className="admin-order-total">{formatPrice(order.total_amount)}</strong></Row><Row label="Amount Paid">{formatPrice(order.total_paid)}</Row><Row label="Balance">{formatBalance(order.total_amount, order.total_paid)}</Row><Row label="Payment Status"><PaymentBadge status={order.payment_status} /></Row><Row label="Recorded Method">{order.payment_method ?? "Not recorded"}</Row><Row label="Payment Date">{latestPayment?.payment_date ? formatDateTime(latestPayment.payment_date) : "Not recorded"}</Row></dl></Section>
          <details className="admin-payment-editor"><summary><CreditCard size={17} />Record Payment<span>Edit payment record</span></summary>
            {isClosed ? <p>This order is {order.order_status.toLowerCase()}, so payments can no longer be recorded.</p> : <div className="admin-payment-fields">
              <p>Customer chose {order.requested_payment_method} when booking. This form updates the existing payment record.</p>
              <div><label htmlFor={`pay-method-${orderId}`}>Payment Method</label><select id={`pay-method-${orderId}`} value={payMethod} onChange={(event) => setPayMethod(event.target.value)}>{PAYMENT_METHODS.map((method) => <option key={method}>{method}</option>)}</select></div>
              <div><label htmlFor={`pay-status-${orderId}`}>Payment Status</label><select id={`pay-status-${orderId}`} value={payStatus} onChange={(event) => setPayStatus(event.target.value)}><option>Pending</option><option>Paid</option></select></div>
              <div><label htmlFor={`pay-amount-${orderId}`}>Amount</label><input id={`pay-amount-${orderId}`} type="number" min="0" max="999999.99" step="0.01" value={payAmount} onChange={(event) => setPayAmount(event.target.value)} /></div>
              <button type="button" className="admin-button admin-button-primary" disabled={paying || updating} onClick={() => handlePaymentUpdate()}>{paying ? <LoaderCircle size={16} className="animate-spin" /> : null}{paying ? "Saving..." : "Save Payment"}</button>
            </div>}
          </details>
          <Section title="Status History" icon={<History size={18} />} className="admin-order-history"><ol>{stages.map((status, index) => {
            const entry = order.timeline.find((item) => item.status === status);
            const state = status === order.order_status ? "current" : current > index || entry ? "complete" : "upcoming";
            const Icon = status === "Pending" ? ClipboardList : status === readyStatus ? deliveryOrder ? Truck : ShoppingBasket : status === terminalStatus ? CircleCheck : Check;
            return <li key={status} data-state={state}><span><Icon size={15} /></span><div><strong>{status}</strong>{entry?.note ? <p>{entry.note}</p> : null}{entry?.updated_at ? <time dateTime={entry.updated_at}>{formatDateTime(entry.updated_at)}</time> : null}</div></li>;
          })}{isClosed ? order.timeline.filter((entry) => entry.status === order.order_status).map((entry) => <li key={entry.status_id} data-state="stopped"><span><X size={15} /></span><div><strong>{entry.status}</strong>{entry.note ? <p>{entry.note}</p> : null}<time dateTime={entry.updated_at}>{formatDateTime(entry.updated_at)}</time></div></li>) : null}</ol></Section>
        </div>
      </div>}
    {confirmDecline ? <ConfirmDialog title="Reject order?" confirmLabel="Yes, Confirm" danger busy={updating} onClose={() => setConfirmDecline(null)} onConfirm={() => handleStatusUpdate(confirmDecline)}><p>Reject this request? The customer will see that the order was not accepted.</p>{feedback?.type === "error" && <AdminNotice type="error">{feedback.text}</AdminNotice>}</ConfirmDialog> : null}
    {confirmCancelled ? <ConfirmDialog title="Cancel order?" confirmLabel="Yes, Cancel Order" danger busy={updating} onClose={() => setConfirmCancelled(false)} onConfirm={() => handleStatusUpdate("Cancelled")}><p>Cancel this order? This action cannot be undone.</p>{feedback?.type === "error" && <AdminNotice type="error">{feedback.text}</AdminNotice>}</ConfirmDialog> : null}
    {confirmPayment ? <ConfirmDialog title="Confirm payment received?" confirmLabel="Confirm Payment" busy={paying} onClose={() => setConfirmPayment(false)} onConfirm={() => handlePaymentUpdate(true)}><p>Confirm receipt of {formatPrice(payAmount)} via {payMethod} for {order?.order_reference}. Mark the record Paid after the funds have been received.</p>{feedback?.type === "error" ? <AdminNotice type="error">{feedback.text}</AdminNotice> : null}</ConfirmDialog> : null}
  </AdminDialog>;
}
