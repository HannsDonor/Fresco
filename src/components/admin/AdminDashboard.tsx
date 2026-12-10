"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, CheckCircle2, ClipboardList, Clock, Eye, Info, ShoppingBasket, WashingMachine, type LucideIcon } from "lucide-react";
import type { AdminOrderRow, DashboardPeriod, DashboardStatusCount, OperationsDashboardData, ReadyDelivery } from "@/lib/types";
import { formatDate, formatDateShort, formatTime } from "@/lib/format";
import { isDeliveryFulfillment } from "@/lib/fulfillment";
import StatusBadge from "./StatusBadge";
import { AdminNotice } from "./AdminUI";
import { DashboardPeriodSelect, DashboardTrend } from "./DashboardTrend";

const DASHBOARD_POLL_INTERVAL_MS = 5 * 60_000;

const KPI_CARDS: { key: keyof OperationsDashboardData["summary"]; label: string; icon: LucideIcon; href: string; help: string }[] = [
  { key: "total", href: "/admin/orders", label: "Total Orders", icon: ClipboardList, help: "All recorded orders, including cancelled and rejected requests." },
  { key: "pending", href: "/admin/orders?status=Pending", label: "Pending Orders", icon: Clock, help: "Requests with Pending status, awaiting the shop's decision." },
  { key: "active", href: "/admin/orders?status=Active+Orders", label: "Active Orders", icon: WashingMachine, help: "Orders with Accepted or In Progress status." },
  { key: "readyForPickup", href: "/admin/orders?status=Ready+Orders", label: "Ready Orders", icon: ShoppingBasket, help: "Orders marked Ready for Pickup or Ready for Delivery." },
  { key: "completed", href: "/admin/orders?status=Completed+Orders", label: "Completed Orders", icon: CheckCircle2, help: "Orders marked Completed or Delivered." },
  { key: "todayOrders", href: "/admin/orders?date=today", label: "Today's Orders", icon: CalendarDays, help: "Orders created today, based on the shop server's calendar date." },
];
const STATUS_HEX: Record<string, string> = { Pending: "#b17b23", Accepted: "#087eae", "In Progress": "#0ba1d9", "Ready for Pickup": "#0784bb", "Ready for Delivery": "#556b7a", Completed: "#23776b", Delivered: "#638f83", Cancelled: "#ad4a52", Rejected: "#9b5168" };
const color = (status: string) => STATUS_HEX[status] ?? "#7a8c98";

function KpiCard({ card, data }: { card: (typeof KPI_CARDS)[number]; data: OperationsDashboardData }) {
  const id = useId();
  const [dismissed, setDismissed] = useState(false);
  const detailStatuses = card.key === "active" ? ["Accepted", "In Progress"]
    : card.key === "readyForPickup" ? ["Ready for Pickup", "Ready for Delivery"]
      : card.key === "completed" ? ["Completed", "Delivered"] : [];
  return <Link href={card.href} className="admin-card admin-kpi" data-cy={`kpi-${card.key}`}
    aria-label={`${card.label}: ${data.summary[card.key]}`} aria-describedby={id} data-tip-dismissed={dismissed}
    onMouseEnter={() => setDismissed(false)} onFocus={() => setDismissed(false)}
    onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); setDismissed(true); } }}>
    <div className="admin-kpi-top"><span className="admin-kpi-icon"><card.icon size={19} aria-hidden="true" /></span><Info size={15} className="admin-kpi-info" aria-hidden="true" /></div>
    <strong>{data.summary[card.key].toLocaleString()}</strong><span className="admin-kpi-label">{card.label}</span>
    <div id={id} role="tooltip" className="admin-kpi-tooltip"><p>{card.help}</p>{detailStatuses.length > 0 && <dl>{detailStatuses.map(status => <div key={status}><dt>{status}</dt><dd>{data.statusCounts.find(item => item.status === status)?.count ?? 0}</dd></div>)}</dl>}</div>
  </Link>;
}
function Empty({ children }: { children: React.ReactNode }) { return <p className="admin-chart-empty">{children}</p>; }

export default function AdminDashboard() {
  const [data, setData] = useState<OperationsDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [changingPeriod, setChangingPeriod] = useState(false);
  const [period, setPeriod] = useState<DashboardPeriod>("daily");
  useEffect(() => {
    let activeRequest: AbortController | undefined;

    async function fetchDashboard() {
      activeRequest?.abort();
      const controller = new AbortController();
      activeRequest = controller;

      try {
        const response = await fetch(`/api/admin/dashboard?view=operations&period=${period}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        const json = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok || !json?.success) {
          setError(true);
          return;
        }
        setData(json);
        setError(false);
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setChangingPeriod(false);
        }
      }
    }
    fetchDashboard();
    const interval = window.setInterval(fetchDashboard, DASHBOARD_POLL_INTERVAL_MS);
    return () => {
      window.clearInterval(interval);
      activeRequest?.abort();
    };
  }, [period]);
  const analytics = data?.analytics;
  const utilization = data ? (data.capacity.usedKg / Math.max(data.capacity.dailyCapacityKg, 1)) * 100 : 0;

  return <div className="admin-dashboard space-y-6" data-cy="admin-dashboard">
    <div className="admin-page-heading"><div><h1>Dashboard</h1><p className="admin-page-description">Manage recent orders, deliveries, and pickups.</p></div></div>
    {error ? <AdminNotice type="error">Unable to load dashboard data. The dashboard will retry automatically.</AdminNotice> : null}
    {loading ? <div className="admin-kpi-grid" aria-label="Loading dashboard" role="status">{KPI_CARDS.map((card) => <div key={card.key} className="admin-card admin-kpi"><span className="admin-skeleton" /><span className="admin-skeleton" /></div>)}</div> : data ? <>
      <div className="admin-kpi-grid">{KPI_CARDS.map(card => <KpiCard key={card.key} card={card} data={data} />)}</div>
      <section className="admin-card admin-capacity" data-tone={utilization >= 100 ? "full" : utilization >= 85 ? "near" : "normal"} aria-labelledby="capacity-title">
        <div className="admin-capacity-heading"><div><h2 id="capacity-title">Today&apos;s Capacity</h2><p>Accepted and In Progress orders scheduled for {formatDate(data.capacity.date)}</p></div><strong>{data.capacity.usedKg} <small>/ {data.capacity.dailyCapacityKg} kg</small></strong></div>
        <div className="admin-capacity-bar" role="progressbar" aria-label="Today's capacity utilization" aria-valuenow={Math.min(utilization, 100)} aria-valuemin={0} aria-valuemax={100} aria-valuetext={`${data.capacity.usedKg} of ${data.capacity.dailyCapacityKg} kg, ${Math.round(utilization)} percent used`}><span style={{ width: `${Math.min(utilization, 100)}%` }} /></div>
        <div className="admin-capacity-meta"><span>{data.capacity.remainingKg} kg remaining</span><span>{Math.round(utilization)}% used{utilization >= 100 ? " · Capacity reached" : utilization >= 85 ? " · Nearly full" : ""}</span></div>
      </section>
      <div className="admin-dashboard-charts">
        <StatusOverview statusCounts={data.statusCounts} />
        <section className="admin-card admin-chart-panel"><div className="admin-card-heading"><div><h2>Most Requested Laundry Services</h2><p>Top 5 services by actual order count · all time</p></div><Link href="/admin/services" className="admin-text-link">Manage services<ArrowUpRight size={15} /></Link></div>
          {!analytics?.services.length ? <Empty>No service requests recorded yet.</Empty> : <div className="admin-service-bars">{analytics.services.slice(0, 5).map((service) => <div key={service.name} title={`${service.name}: ${service.count} orders`}><div><span>{service.name}</span><strong>{service.count.toLocaleString()} <small>orders</small></strong></div><span className="admin-service-track"><span style={{ width: `${(service.count / Math.max(...analytics.services.map((item) => item.count), 1)) * 100}%` }} /></span></div>)}</div>}
        </section>
      </div>
      <RecentOrders orders={data.recentOrders.slice(0, 5)} />
      <div className="admin-dashboard-schedules">
        <DeliveryQueue orders={data.readyDeliveries ?? []} />
        <TodayPickups orders={data.todayPickups} date={data.capacity.date} />
      </div>
      <section aria-labelledby="trends-heading">
        <div className="admin-trends-heading">
          <h2 id="trends-heading">Booking Activity</h2>
          <DashboardPeriodSelect period={period} disabled={changingPeriod} onChange={nextPeriod => { setPeriod(nextPeriod); setChangingPeriod(true); }} />
        </div>
        <div aria-busy={changingPeriod}>
          <DashboardTrend metric="orders" series={analytics?.series.map(point => ({ ...point, value: point.orders })) ?? []} />
        </div>
      </section>
    </> : !error ? <AdminNotice type="info">Dashboard data is unavailable.</AdminNotice> : null}
  </div>;
}

function StatusOverview({ statusCounts }: { statusCounts: DashboardStatusCount[] }) {
  const recordedStatuses = statusCounts.filter(item => item.status.trim().length > 0);
  const total = recordedStatuses.reduce((sum, item) => sum + item.count, 0);
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const segments = recordedStatuses.filter(item => item.count > 0);
  return <section className="admin-card admin-chart-panel"><div className="admin-card-heading"><div><h2>Order Status Overview</h2><p>Orders with a recorded status</p></div></div>
    {!total ? <Empty>No orders with a recorded status yet.</Empty> : <div className="admin-status-chart"><div className="admin-donut"><svg viewBox="0 0 168 168" role="img" aria-label={`Order status distribution, ${total} orders with a recorded status`}>
      <circle cx="84" cy="84" r={radius} fill="none" stroke="#edf2f5" strokeWidth="21" />
      {segments.map((item, index) => { const dash = (item.count / total) * circumference; const offset = -segments.slice(0, index).reduce((sum, previous) => sum + previous.count, 0) / total * circumference; return <circle key={item.status} cx="84" cy="84" r={radius} fill="none" stroke={color(item.status)} strokeWidth="21" strokeDasharray={`${dash} ${circumference - dash}`} strokeDashoffset={offset} transform="rotate(-90 84 84)"><title>{`${item.status}: ${item.count} (${((item.count / total) * 100).toFixed(1)}%)`}</title></circle>; })}
    </svg><div><strong>{total.toLocaleString()}</strong><span>orders</span></div></div>
      <ul className="admin-status-legend">{recordedStatuses.map((item) => <li key={item.status} data-cy="status-count" data-status={item.status} data-count={item.count}><span className="admin-legend-dot" style={{ background: color(item.status) }} /><span>{item.status}</span><strong>{item.count.toLocaleString()}</strong><small>{((item.count / total) * 100).toFixed(1)}%</small></li>)}</ul>
    </div>}
  </section>;
}

function RecentOrders({ orders }: { orders: AdminOrderRow[] }) {
  return <section className="admin-card admin-recent-orders"><div className="admin-card-heading"><h2>Recent Orders</h2><Link href="/admin/orders" className="admin-text-link">View all<ArrowUpRight size={15} /></Link></div>
    {!orders.length ? <Empty>No orders yet.</Empty> : <>
      <div className="admin-table-desktop admin-table-scroll" role="region" aria-label="Recent orders table" tabIndex={0}>
        <table className="admin-table"><thead><tr><th>Order reference</th><th>Customer / service</th><th>Pickup date</th><th>Method</th><th>Status</th><th className="text-right">Action</th></tr></thead>
          <tbody>{orders.map(order => <tr key={order.order_id}>
            <td><strong>{order.order_reference}</strong></td><td><strong className="admin-cell-name" title={order.customer_name}>{order.customer_name}</strong><small className="admin-cell-secondary" title={order.service_name}>{order.service_name}</small></td>
            <td>{formatDateShort(order.pickup_date)}</td><td>{order.fulfillment_method}</td><td><StatusBadge status={order.order_status} /></td>
            <td className="text-right"><Link href={`/admin/orders?order=${order.order_id}`} className="admin-view-button" aria-label={`View order ${order.order_reference}`} title="View order"><Eye size={17} aria-hidden="true" /></Link></td>
          </tr>)}</tbody>
        </table>
      </div>
      <div className="admin-table-mobile admin-recent-mobile" role="region" aria-label="Recent orders list" tabIndex={0}>{orders.map(order => <Link key={order.order_id} href={`/admin/orders?order=${order.order_id}`} aria-label={`View order ${order.order_reference}`}><div><strong>{order.order_reference}</strong><StatusBadge status={order.order_status} /><span className="admin-view-button" aria-hidden="true"><Eye size={17} /></span></div><p>{order.customer_name}</p><div><span>{order.service_name}</span><span>{order.fulfillment_method}</span></div></Link>)}</div>
    </>}
  </section>;
}

function DeliveryQueue({ orders }: { orders: ReadyDelivery[] }) {
  return (
    <section className="admin-card admin-chart-panel" aria-labelledby="delivery-queue-heading">
      <div className="admin-card-heading">
        <div><h2 id="delivery-queue-heading">Deliveries to Dispatch</h2><p>Orders ready to go out, oldest pickup first.</p></div>
        <Link href="/admin/orders?status=Ready+for+Delivery" className="admin-text-link">View all<ArrowUpRight size={15} /></Link>
      </div>
      {orders.length === 0 ? (
        <p className="text-sm text-slate-500">No orders are ready for delivery.</p>
      ) : (
        <>
          <ul className="divide-y divide-slate-100">
            {orders.slice(0, 6).map(order => (
              <li key={order.order_id}>
                <Link href={`/admin/orders?order=${order.order_id}`} className="flex items-center justify-between gap-3 rounded py-3 text-sm">
                  <span className="min-w-0">
                    <strong className="block wrap-break-word font-medium">{order.customer_name}</strong>
                    <small className="block wrap-break-word text-slate-500">
                      {order.order_reference} · {order.delivery_address || "No delivery address recorded"}
                    </small>
                  </span>
                  <ArrowUpRight className="shrink-0 text-brand-600" size={16} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
          {orders.length > 6 ? <p className="admin-chart-footnote">Showing 6 of {orders.length} deliveries.</p> : null}
        </>
      )}
    </section>
  );
}

function TodayPickups({ orders, date }: { orders: AdminOrderRow[]; date: string }) {
  return <section className="admin-card admin-chart-panel"><div className="admin-card-heading"><div><h2>Today&apos;s Pickup Schedule</h2><p>{formatDate(date)} · shop collections and pickup &amp; delivery bookings</p></div><Link href={`/admin/orders?from=${date}&to=${date}`} className="admin-text-link">View all<ArrowUpRight size={15} /></Link></div>
    {!orders.length ? <Empty>No pickups scheduled for today.</Empty> : <><div className="admin-schedule">{orders.slice(0, 6).map((order) => <Link href={`/admin/orders?order=${order.order_id}`} key={order.order_id}><span className="admin-schedule-time">{formatTime(order.pickup_time)}</span><div className="min-w-0"><strong>{order.customer_name}</strong><p>{order.order_reference} · {order.service_name}</p><small>{isDeliveryFulfillment(order.fulfillment_method) ? "Pickup & Deliver" : "Shop collection"}</small></div><StatusBadge status={order.order_status} /></Link>)}</div>{orders.length > 6 ? <p className="admin-chart-footnote">Showing 6 of {orders.length} scheduled orders. Use View all for the full schedule.</p> : null}</>}
  </section>;
}
