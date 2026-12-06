"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  AlertTriangle,
  Banknote,
  Check,
  Eye,
  LoaderCircle,
  RefreshCw,
  Search,
  Wallet,
} from "lucide-react";
import type { AdminPaymentRow } from "@/lib/types";
import { formatDateTime, formatPrice } from "@/lib/format";
import { PAYMENT_STATUSES } from "@/lib/constants";
import { PaymentBadge } from "@/components/admin/StatusBadge";
import { AdminNotice, AdminDialog, ConfirmDialog, Pagination, usePagination } from "@/components/admin/AdminUI";
import OrderDetailsModal from "@/components/admin/OrderDetailsModal";
import PaymentsOverview from "@/components/admin/PaymentsOverview";

type StatusFilter = "all" | (typeof PAYMENT_STATUSES)[number];
type DateFilter = "all" | "today";

const PAYMENT_TABS = [
  { id: "payments", label: "Payments" },
  { id: "overview", label: "Payments Overview" },
] as const;

type PaymentTab = (typeof PAYMENT_TABS)[number]["id"];

const DATE_FILTER_OPTIONS: { value: DateFilter; label: string }[] = [
  { value: "all", label: "All dates" },
  { value: "today", label: "Today" },
];

const selectClasses =
  "rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm outline-none transition-colors focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10";

function SummaryCard({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}) {
  return (
    <div className="flex items-center gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-brand-100">
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${accent}`}>
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-400">{label}</p>
        <p className="truncate text-lg font-extrabold text-slate-900 sm:text-xl">{value}</p>
      </div>
    </div>
  );
}

export default function PaymentsManager() {
  const [activeTab, setActiveTab] = useState<PaymentTab>("payments");
  const tabButtons = useRef<Record<PaymentTab, HTMLButtonElement | null>>({ payments: null, overview: null });

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    let nextTab: PaymentTab;
    switch (event.key) {
      case "Home":
        nextTab = "payments";
        break;
      case "End":
        nextTab = "overview";
        break;
      case "ArrowLeft":
      case "ArrowRight":
        nextTab = activeTab === "payments" ? "overview" : "payments";
        break;
      default:
        return;
    }
    event.preventDefault();
    setActiveTab(nextTab);
    tabButtons.current[nextTab]?.focus();
  }

  return (
    <div className="admin-portal admin-payments space-y-6">
      <header className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Payments</h1>
          <p className="mt-1 text-[15px] text-slate-500">Track and confirm customer payments.</p>
        </div>

        <div role="tablist" aria-label="Payments" className="ml-auto flex w-fit max-w-full gap-1 rounded-xl border border-slate-200 bg-white p-1">
          {PAYMENT_TABS.map(({ id, label }) => (
            <button
              key={id}
              id={`payments-tab-${id}`}
              ref={button => { tabButtons.current[id] = button; }}
              type="button"
              role="tab"
              tabIndex={activeTab === id ? 0 : -1}
              aria-selected={activeTab === id}
              aria-controls={`payments-panel-${id}`}
              onClick={() => setActiveTab(id)}
              onKeyDown={handleTabKeyDown}
              className="min-h-11 cursor-pointer rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 aria-selected:bg-brand-50 aria-selected:text-brand-800 sm:px-4"
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <div id="payments-panel-payments" role="tabpanel" aria-labelledby="payments-tab-payments" tabIndex={0} hidden={activeTab !== "payments"}>
        <PaymentRecords active={activeTab === "payments"} />
      </div>
      <div id="payments-panel-overview" role="tabpanel" aria-labelledby="payments-tab-overview" tabIndex={0} hidden={activeTab !== "overview"}>
        <PaymentsOverview active={activeTab === "overview"} />
      </div>
    </div>
  );
}

function PaymentRecords({ active }: { active: boolean }) {
  const [payments, setPayments] = useState<AdminPaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [searchInput, setSearchInput] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [date, setDate] = useState<DateFilter>("all");
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedOrderId, setSelectedOrderId] = useState<number | undefined>(undefined);
  const [confirmPayment, setConfirmPayment] = useState<AdminPaymentRow | null>(null);
  const [receipt, setReceipt] = useState<AdminPaymentRow | null>(null);
  const [payingId, setPayingId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );
  const skipFirstDebounce = useRef(true);

  useEffect(() => {
    if (skipFirstDebounce.current) {
      skipFirstDebounce.current = false;
      return;
    }
    const trimmed = searchInput.trim();
    if (trimmed === q) return;
    const timeout = window.setTimeout(() => {
      setQ(trimmed);
      setError(false);
      setLoading(true);
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [searchInput, q]);

  useEffect(() => {
    if (!active) return;

    let cancelled = false;

    async function fetchPayments() {
      try {
        const params = new URLSearchParams();
        if (q) params.set("q", q);
        if (status !== "all") params.set("status", status);
        if (date !== "all") params.set("date", date);

        const response = await fetch(`/api/admin/payments?${params.toString()}`);
        const json = await response.json().catch(() => null);
        if (cancelled) return;
        if (!response.ok || !json?.success) {
          setError(true);
        } else {
          setPayments(json.payments ?? []);
          setError(false);
        }
      } catch {
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchPayments();
    const interval = window.setInterval(() => {
      fetchPayments();
    }, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [active, q, status, date, reloadKey]);

  useEffect(() => {
    if (!feedback) return;
    const timeout = window.setTimeout(() => setFeedback(null), 4000);
    return () => window.clearTimeout(timeout);
  }, [feedback]);

  const handleUpdated = useCallback(() => {
    setReloadKey((key) => key + 1);
  }, []);

  async function markPaid(paymentId: number) {
    if (payingId !== null) return;
    setPayingId(paymentId);
    try {
      const response = await fetch(`/api/admin/payments/${paymentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payment_status: "Paid" }),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok) {
        setFeedback({ type: "error", text: json?.error ?? "Failed to update payment." });
        return;
      }
      setConfirmPayment(null);
      setReceipt(null);
      setFeedback({ type: "success", text: "Payment marked as Paid." });
      setReloadKey((key) => key + 1);
    } catch {
      setFeedback({ type: "error", text: "Unable to reach the server. Please try again." });
    } finally {
      setPayingId(null);
    }
  }

  const totalCollected = payments.reduce(
    (sum, p) => (p.payment_status === "Paid" ? sum + Number(p.amount) : sum),
    0
  );
  const totalPending = payments.reduce(
    (sum, p) => (p.payment_status === "Pending" ? sum + Number(p.amount) : sum),
    0
  );

  const pagination = usePagination(payments, [q, status, date].join("|"));

  if (!active) return null;

  return (
    <div className="space-y-6">
      <h2>Payment Records</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <SummaryCard
          label="Records"
          value={payments.length.toLocaleString()}
          icon={Wallet}
          accent="bg-brand-50 text-brand-600"
        />
        <SummaryCard
          label="Collected"
          value={formatPrice(totalCollected)}
          icon={Banknote}
          accent="bg-emerald-50 text-emerald-600"
        />
        <SummaryCard
          label="Pending Amount"
          value={formatPrice(totalPending)}
          icon={AlertTriangle}
          accent="bg-amber-50 text-amber-600"
        />
      </div>

      <p className="admin-summary-scope">Summary of payments matching the current filters. Collected includes Paid records only.</p>

      {feedback && <AdminNotice type={feedback.type}>{feedback.text}</AdminNotice>}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            data-cy="payments-search"
            aria-label="Search payments"
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search by order reference or customer..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm outline-none transition-colors focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as StatusFilter);
                setError(false);
                setLoading(true);
              }}
              className={`${selectClasses} pr-9`}
              aria-label="Filter by payment status"
            >
              <option value="all">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Paid">Paid</option>
            </select>
          </div>
          <div className="relative">
            <select
              value={date}
              onChange={(event) => {
                setDate(event.target.value as DateFilter);
                setError(false);
                setLoading(true);
              }}
              className={`${selectClasses} pr-9`}
              aria-label="Filter by date"
            >
              {DATE_FILTER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl bg-white p-6 ring-1 ring-brand-100">
          <div className="space-y-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="flex items-center gap-4">
                {Array.from({ length: 7 }).map((__, col) => (
                  <div
                    key={col}
                    className={`h-3.5 animate-pulse rounded bg-brand-100 ${
                      col === 0 ? "w-28" : "flex-1"
                    }`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      ) : error ? (
        <div className="flex flex-col items-center gap-4 rounded-2xl bg-white px-6 py-16 text-center ring-1 ring-brand-100">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-500 ring-1 ring-red-100">
            <AlertTriangle className="h-7 w-7" />
          </span>
          <p className="text-[15px] font-medium text-slate-600">
            Unable to load payments. Please try again.
          </p>
          <button
            type="button"
            onClick={() => {
              setError(false);
              setLoading(true);
              setReloadKey((key) => key + 1);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-500 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-600"
          >
            <RefreshCw className="h-4 w-4" />
            Retry
          </button>
        </div>
      ) : payments.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-2xl bg-white px-6 py-16 text-center ring-1 ring-brand-100">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-500 ring-1 ring-brand-100">
            <Banknote className="h-7 w-7" />
          </span>
          <p className="text-[15px] font-medium text-slate-600">No payments found.</p>
          {(q || status !== "all" || date !== "all") && (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                setQ("");
                setStatus("all");
                setDate("all");
                setError(false);
                setLoading(true);
              }}
              className="text-sm font-semibold text-brand-600 transition-colors hover:text-brand-700"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-brand-100">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
            <p className="text-sm font-semibold text-slate-500">
              {payments.length.toLocaleString()}{" "}
              {payments.length === 1 ? "payment" : "payments"}
            </p>
          </div>
          <div className="admin-table-scroll admin-desktop-table" role="region" aria-label="Payments table" tabIndex={0}>
            <table className="admin-table admin-payments-table">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  <th className="sticky top-0 z-10 bg-white px-5 py-3">Payment</th>
                  <th className="sticky top-0 z-10 bg-white px-5 py-3">Order Reference</th>
                  <th className="sticky top-0 z-10 bg-white px-5 py-3">Customer</th>
                  <th className="sticky top-0 z-10 bg-white px-5 py-3">Method</th>
                  <th className="sticky top-0 z-10 bg-white px-5 py-3 text-right">Amount</th>
                  <th className="sticky top-0 z-10 bg-white px-5 py-3">Status</th>
                  <th className="sticky top-0 z-10 bg-white px-5 py-3">Payment Date</th>
                  <th className="sticky top-0 z-10 bg-white px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagination.rows.map((payment) => (
                  <tr key={payment.payment_id} className="text-sm transition-colors hover:bg-brand-50/40">
                    <td className="px-5 py-3.5 font-mono text-[13px] font-semibold text-slate-700">
                      PY-{String(payment.payment_id).padStart(4, "0")}
                    </td>
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => setSelectedOrderId(payment.order_id)}
                        className="font-mono text-[13px] font-semibold text-brand-600 transition-colors hover:text-brand-700"
                      >
                        {payment.order_reference}
                      </button>
                    </td>
                    <td className="px-5 py-3.5 font-medium text-slate-800">
                      {payment.customer_name}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500">{payment.payment_method}</td>
                    <td className="px-5 py-3.5 text-right font-bold text-slate-800">
                      {formatPrice(payment.amount)}
                    </td>
                    <td className="px-5 py-3.5">
                      <PaymentBadge status={payment.payment_status} />
                    </td>
                    <td className="px-5 py-3.5 text-slate-500">
                      {payment.payment_date ? formatDateTime(payment.payment_date) : "—"}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setReceipt(payment)}
                          aria-label={`View receipt PY-${String(payment.payment_id).padStart(4, "0")}`}
                          title="View payment receipt"
                          className="admin-view-button"
                        >
                          <Eye size={17} aria-hidden="true" />
                        </button>
                        {payment.payment_status === "Pending" ? (
                          <button
                            type="button"
                            disabled={payingId === payment.payment_id}
                            onClick={() => { setFeedback(null); if (Number(payment.amount) > 0) setConfirmPayment(payment); else setSelectedOrderId(payment.order_id); }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {payingId === payment.payment_id ? (
                              <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                            {Number(payment.amount) > 0 ? "Mark Paid" : "Set amount"}
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="admin-table-mobile space-y-3 p-4" role="region" aria-label="Payments list" tabIndex={0}>
            {pagination.rows.map((payment) => (
              <div
                key={payment.payment_id}
                className="rounded-2xl border border-slate-100 bg-white p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-[13px] font-semibold text-brand-600">
                      PY-{String(payment.payment_id).padStart(4, "0")}
                    </p>
                    <p className="mt-0.5 truncate font-semibold text-slate-800">
                      {payment.customer_name}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSelectedOrderId(payment.order_id)}
                      className="mt-0.5 font-mono text-xs font-semibold text-brand-600 transition-colors hover:text-brand-700"
                    >
                      {payment.order_reference}
                    </button>
                  </div>
                  <PaymentBadge status={payment.payment_status} />
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                  <div className="min-w-0">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Method
                    </dt>
                    <dd className="truncate text-slate-600">{payment.payment_method}</dd>
                  </div>
                  <div className="text-right">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Amount
                    </dt>
                    <dd className="font-bold text-slate-900">{formatPrice(payment.amount)}</dd>
                  </div>
                  <div className="col-span-2 min-w-0">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Payment Date
                    </dt>
                    <dd className="text-slate-600">
                      {payment.payment_date ? formatDateTime(payment.payment_date) : "—"}
                    </dd>
                  </div>
                </dl>

                <div className="mt-3 flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setReceipt(payment)}
                    aria-label={`View receipt PY-${String(payment.payment_id).padStart(4, "0")}`}
                    title="View payment receipt"
                    className="admin-view-button"
                  >
                    <Eye size={17} aria-hidden="true" />
                  </button>
                  {payment.payment_status === "Pending" ? (
                    <button
                      type="button"
                      disabled={payingId === payment.payment_id}
                      onClick={() => { setFeedback(null); if (Number(payment.amount) > 0) setConfirmPayment(payment); else setSelectedOrderId(payment.order_id); }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {payingId === payment.payment_id ? (
                        <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      {Number(payment.amount) > 0 ? "Mark Paid" : "Set amount"}
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && !error && <Pagination {...pagination} total={payments.length} label="payments" />}
      {receipt && <AdminDialog title="Payment receipt" subtitle={`PY-${String(receipt.payment_id).padStart(4, "0")} ? ${receipt.order_reference}`} onClose={() => setReceipt(null)} footer={<button className="admin-button admin-button-secondary" onClick={() => { setSelectedOrderId(receipt.order_id); setReceipt(null); }}>View order</button>}>
        <div className="admin-transaction-receipt"><PaymentBadge status={receipt.payment_status} /><strong>{formatPrice(receipt.amount)}</strong><span>{receipt.payment_status === "Paid" ? "Confirmed payment" : "Awaiting payment confirmation"}</span></div>
        <dl className="admin-receipt-lines"><div><dt>Customer</dt><dd>{receipt.customer_name}</dd></div><div><dt>Order reference</dt><dd>{receipt.order_reference}</dd></div><div><dt>Payment method</dt><dd>{receipt.payment_method}</dd></div><div><dt>Payment date</dt><dd>{receipt.payment_date ? formatDateTime(receipt.payment_date) : "Not recorded"}</dd></div></dl>
      </AdminDialog>}
      {confirmPayment && <ConfirmDialog title="Confirm payment" confirmLabel="Confirm payment" busy={payingId !== null} onClose={() => setConfirmPayment(null)} onConfirm={() => markPaid(confirmPayment.payment_id)}>
        Confirm receipt of <strong>{formatPrice(confirmPayment.amount)}</strong> via {confirmPayment.payment_method} for {confirmPayment.order_reference}? This updates the existing payment record.
        {feedback?.type === "error" && <AdminNotice type="error">{feedback.text}</AdminNotice>}
      </ConfirmDialog>}
      {selectedOrderId ? (
        <OrderDetailsModal
          orderId={selectedOrderId}
          onClose={() => setSelectedOrderId(undefined)}
          onUpdated={handleUpdated}
        />
      ) : null}
    </div>
  );
}
