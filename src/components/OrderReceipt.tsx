import {
  CalendarDays, Check, CircleCheck, ClipboardList, Clock, Radar,
  Shirt, ShoppingBasket, Truck, WashingMachine, XCircle,
} from "lucide-react";
import { FULFILLMENT_METHOD_LABELS, LOAD_TYPE_LABELS, type FulfillmentMethod, type LoadType } from "@/lib/constants";
import { formatDateTime, formatPrice } from "@/lib/format";
import { paymentDescription } from "@/lib/fulfillment";

export interface CustomerOrder {
  order_reference: string;
  tracking_token: string;
  order_status: string;
  created_at: string;
  pickup_date: string;
  pickup_time: string;
  fulfillment_method: string;
  payment_method: string;
  total_amount?: string | number | null;
  load_type?: string;
  special_instructions?: string | null;
  service: { name: string; starting_price: string | number };
  customer: { name: string };
}

const STATUS_ICONS = {
  Pending: ClipboardList,
  Accepted: Check,
  "In Progress": WashingMachine,
  "Ready for Pickup": ShoppingBasket,
  "Ready for Delivery": Truck,
  Completed: CircleCheck,
  Delivered: CircleCheck,
  Cancelled: XCircle,
  Rejected: XCircle,
};

export function orderTone(status: string) {
  if (status === "Cancelled" || status === "Rejected") return "danger";
  if (status === "Completed" || status === "Delivered") return "success";
  return "brand";
}

export function OrderStatusIcon({ status, size = 20 }: { status: string; size?: number }) {
  const Icon = STATUS_ICONS[status as keyof typeof STATUS_ICONS] ?? Radar;
  return <Icon size={size} strokeWidth={1.7} aria-hidden="true" />;
}

export function OrderStatusBadge({ status }: { status: string }) {
  return (
    <span className="order-status-badge" data-tone={orderTone(status)}>
      {status === "Pending" ? <Clock size={16} strokeWidth={1.7} aria-hidden="true" /> : <OrderStatusIcon status={status} size={16} />}
      {status}
    </span>
  );
}

function formatSchedule(date: string, time: string) {
  if (!date) return "—";
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return "—";
  const dateLabel = parsed.toLocaleDateString("en-US", {
    weekday: "long", month: "long", day: "numeric", year: "numeric",
  });
  if (!time) return dateLabel;
  const [hours, minutes] = time.split(":");
  const hour = Number(hours);
  const timeLabel = `${hour % 12 || 12}${minutes === "00" ? "" : `:${minutes}`} ${hour >= 12 ? "PM" : "AM"}`;
  return `${dateLabel} at ${timeLabel}`;
}

function ReceiptRow({ label, value, description }: { label: string; value: string; description?: string }) {
  return (
    <div className="order-receipt-row">
      <dt>{label}</dt>
      <dd>{value}{description ? <small>{description}</small> : null}</dd>
    </div>
  );
}

export default function OrderReceipt({ order, showReference = true, showTitle = true }: {
  order: CustomerOrder;
  showReference?: boolean;
  showTitle?: boolean;
}) {
  return (
    <div className="order-receipt">
      {showTitle ? (
        <div className="order-receipt-title">
          <WashingMachine size={21} strokeWidth={1.7} aria-hidden="true" />
          <h2>{showReference ? "Booking receipt" : "Order summary"}</h2>
        </div>
      ) : null}
      {showReference ? (
        <div className="order-reference-strip">
          <div><span>Order Reference</span><strong>{order.order_reference}</strong></div>
          <OrderStatusBadge status={order.order_status} />
        </div>
      ) : null}

      <section className="order-receipt-section" aria-label="Customer and laundry details">
        <h3><Shirt size={18} strokeWidth={1.7} aria-hidden="true" />Your laundry</h3>
        <dl>
          <ReceiptRow label="Customer" value={order.customer.name} />
          <ReceiptRow label="Service" value={order.service.name} />
          {order.load_type ? <ReceiptRow label="Load Type" value={LOAD_TYPE_LABELS[order.load_type as LoadType] ?? order.load_type} /> : null}
          {order.special_instructions ? <ReceiptRow label="Special Instructions" value={order.special_instructions} /> : null}
        </dl>
      </section>

      <section className="order-receipt-section" aria-label="Pickup and payment details">
        <h3><CalendarDays size={18} strokeWidth={1.7} aria-hidden="true" />Pickup &amp; payment</h3>
        <dl>
          {order.fulfillment_method ? (
            <ReceiptRow label="Method" value={order.fulfillment_method} description={FULFILLMENT_METHOD_LABELS[order.fulfillment_method as FulfillmentMethod]} />
          ) : null}
          <ReceiptRow label="Preferred Pickup" value={formatSchedule(order.pickup_date, order.pickup_time)} />
          {order.payment_method ? (
            <ReceiptRow label="Payment Method" value={order.payment_method} description={paymentDescription(order.payment_method, order.fulfillment_method)} />
          ) : null}
          <ReceiptRow label="Date Submitted" value={formatDateTime(order.created_at)} />
        </dl>
      </section>

      {order.total_amount != null ? (
        <div className="order-amount-block">
          <div><span>{order.order_status === "Pending" ? "Estimated Total" : "Order Total"}</span><strong>{formatPrice(order.total_amount)}</strong></div>
          <p>{order.order_status === "Pending"
            ? "Final amount may be adjusted after weighing your laundry."
            : "The amount currently recorded for your order."}</p>
        </div>
      ) : null}
    </div>
  );
}
