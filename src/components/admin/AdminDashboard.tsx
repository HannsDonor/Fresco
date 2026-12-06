"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, CheckCircle2, ClipboardList, Clock, Eye, Info, ShoppingBasket, WashingMachine, type LucideIcon } from "lucide-react";
import type { AdminOrderRow, DashboardData, DashboardPeriod, DashboardStatusCount } from "@/lib/types";
import { formatDate, formatDateShort, formatPrice, formatTime } from "@/lib/format";
import { isDeliveryFulfillment } from "@/lib/fulfillment";
import StatusBadge from "./StatusBadge";
import { AdminNotice } from "./AdminUI";

const DASHBOARD_POLL_INTERVAL_MS = 5 * 60_000;

const KPI_CARDS: { key: keyof DashboardData["summary"]; label: string; icon: LucideIcon; help: string }[] = [
  { key: "total", label: "Total Orders", icon: ClipboardList, help: "All recorded orders, including cancelled and rejected requests." },
  { key: "pending", label: "Pending Orders", icon: Clock, help: "Requests with Pending status, awaiting the shop's decision." },
  { key: "active", label: "Active Orders", icon: WashingMachine, help: "Orders with Accepted or In Progress status." },
  { key: "readyForPickup", label: "Ready Orders", icon: ShoppingBasket, help: "Orders marked Ready for Pickup or Ready for Delivery." },
  { key: "completed", label: "Completed Orders", icon: CheckCircle2, help: "Orders marked Completed or Delivered." },
  { key: "todayOrders", label: "Today's Orders", icon: CalendarDays, help: "Orders created today, based on the shop server's calendar date." },
];
const STATUS_HEX: Record<string, string> = { Pending: "#b17b23", Accepted: "#087eae", "In Progress": "#0ba1d9", "Ready for Pickup": "#0784bb", "Ready for Delivery": "#556b7a", Completed: "#23776b", Delivered: "#638f83", Cancelled: "#ad4a52", Rejected: "#9b5168" };
const color = (status: string) => STATUS_HEX[status] ?? "#7a8c98";

function KpiCard({ card, data }: { card: (typeof KPI_CARDS)[number]; data: DashboardData }) {
  const id = useId();
  const [dismissed, setDismissed] = useState(false);
  const detailStatuses = card.key === "active" ? ["Accepted", "In Progress"]
    : card.key === "readyForPickup" ? ["Ready for Pickup", "Ready for Delivery"]
      : card.key === "completed" ? ["Completed", "Delivered"] : [];
  return <div className="admin-card admin-kpi" data-cy={`kpi-${card.key}`} tabIndex={0}
    aria-label={`${card.label}: ${data.summary[card.key]}`} aria-describedby={id} data-tip-dismissed={dismissed}
    onMouseEnter={() => setDismissed(false)} onFocus={() => setDismissed(false)}
    onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); setDismissed(true); } }}>
    <div className="admin-kpi-top"><span className="admin-kpi-icon"><card.icon size={19} aria-hidden="true" /></span><Info size={15} className="admin-kpi-info" aria-hidden="true" /></div>
    <strong>{data.summary[card.key].toLocaleString()}</strong><span className="admin-kpi-label">{card.label}</span>
    <div id={id} role="tooltip" className="admin-kpi-tooltip"><p>{card.help}</p>{detailStatuses.length > 0 && <dl>{detailStatuses.map(status => <div key={status}><dt>{status}</dt><dd>{data.statusCounts.find(item => item.status === status)?.count ?? 0}</dd></div>)}</dl>}</div>
  </div>;
}
function Empty({ children }: { children: React.ReactNode }) { return <p className="admin-chart-empty">{children}</p>; }

export default function AdminDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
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
        const response = await fetch(`/api/admin/dashboard${period === "daily" ? "" : `?period=${period}`}`, {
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
    <div className="admin-page-heading"><div><h1>Dashboard</h1><p className="admin-page-description">A clear view of your laundry shop, from requests to collections.</p></div></div>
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
        <section className="admin-card admin-chart-panel"><div className="admin-card-heading"><div><h2>Payment Method Distribution</h2><p>Confirmed payment transactions · all time</p></div></div>
          {!analytics?.methods.length ? <Empty>No confirmed payments recorded yet.</Empty> : <>
            <div className="admin-payment-count"><strong>{analytics.methods.reduce((sum, item) => sum + item.count, 0).toLocaleString()}</strong><span>confirmed transactions</span></div>
            <div className="admin-method-stack" aria-hidden="true">{analytics.methods.map((item, index) => <span key={item.method} style={{ flex: item.count, background: index % 2 ? "#556b7a" : "#087eae" }} />)}</div>
            <ul className="admin-method-legend">{analytics.methods.map((item, index) => {
              const total = analytics.methods.reduce((sum, method) => sum + method.count, 0);
              return <li key={item.method}><span className="admin-legend-dot" style={{ background: index % 2 ? "#556b7a" : "#087eae" }} /><div><strong>{item.method}</strong><small>{formatPrice(item.collected)} collected</small></div><span>{item.count} <small>({((item.count / total) * 100).toFixed(1)}%)</small></span></li>;
            })}</ul>
            <p className="admin-chart-footnote">Collected: {formatPrice(analytics.collectedTotal)}. Pending records: {formatPrice(analytics.pendingTotal)}.</p>
          </>}
        </section>
      </div>
      <section className="admin-trends-section" aria-labelledby="trends-heading"><div className="admin-trends-heading"><div><h2 id="trends-heading">Activity over time</h2><p className="admin-page-description">Orders by booking date. Collected revenue by payment date.</p></div>
        <select aria-label="Chart time range" value={period} disabled={changingPeriod} onChange={(event) => { setPeriod(event.target.value as DashboardPeriod); setChangingPeriod(true); }}><option value="daily">Daily · last 14 days</option><option value="weekly">Weekly · last 12 weeks</option><option value="monthly">Monthly · last 12 months</option></select>
      </div><div className="admin-dashboard-charts" aria-busy={changingPeriod}>
        <TrendChart title="Order Trends" metric="orders" series={analytics?.series ?? []} />
        <TrendChart title="Revenue Overview" metric="collected" series={analytics?.series ?? []} />
      </div>{analytics && analytics.undatedCollected > 0 ? <p className="admin-chart-footnote">{formatPrice(analytics.undatedCollected)} in confirmed payments has no payment date and is included in all-time collected revenue only.</p> : null}</section>
      <section className="admin-card admin-chart-panel"><div className="admin-card-heading"><div><h2>Most Requested Laundry Services</h2><p>Top 5 services by actual order count · all time</p></div><Link href="/admin/services" className="admin-text-link">Manage services<ArrowUpRight size={15} /></Link></div>
        {!analytics?.services.length ? <Empty>No service requests recorded yet.</Empty> : <div className="admin-service-bars">{analytics.services.slice(0, 5).map((service) => <div key={service.name} title={`${service.name}: ${service.count} orders`}><div><span>{service.name}</span><strong>{service.count.toLocaleString()} <small>orders</small></strong></div><span className="admin-service-track"><span style={{ width: `${(service.count / Math.max(...analytics.services.map((item) => item.count), 1)) * 100}%` }} /></span></div>)}</div>}
      </section>
      <RecentOrders orders={data.recentOrders} />
      <TodayPickups orders={data.todayPickups} date={data.capacity.date} />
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

function TrendChart({ title, metric, series }: { title: string; metric: "orders" | "collected"; series: NonNullable<DashboardData["analytics"]>["series"] }) {
  const total = series.reduce((sum, point) => sum + point[metric], 0);
  const peak = Math.max(...series.map((point) => point[metric]), 1);
  return <section className="admin-card admin-chart-panel"><div className="admin-card-heading"><div><h2>{title}</h2><p>{metric === "orders" ? "Orders created in this period" : "Confirmed payments collected in this period"}</p></div><strong className="admin-chart-total">{metric === "orders" ? total.toLocaleString() : formatPrice(Number(total.toFixed(2)))}</strong></div>
    {!series.length || !total ? <Empty>{metric === "orders" ? "No orders in this period." : "No confirmed payments in this period."}</Empty> : <><div className="admin-chart-axis"><span>{metric === "orders" ? peak : formatPrice(peak)}</span><span>{metric === "orders" ? "orders" : "collected"}</span></div>
      <div className="admin-bars" data-cy={`chart-${metric}`}>{series.map((point) => <div key={point.date} className="admin-bar-column" tabIndex={0} role="img" aria-label={`${point.label}: ${metric === "orders" ? `${point[metric]} orders` : `${formatPrice(point[metric])} collected`}`}>
        <span className="admin-bar-space"><span className="admin-bar" style={{ height: `${(point[metric] / peak) * 100}%` }} /></span><span className="admin-bar-label">{point.label}</span>
        <span className="admin-chart-tooltip" role="tooltip">{point.label}<strong>{metric === "orders" ? `${point[metric]} orders` : formatPrice(point[metric])}</strong></span>
      </div>)}</div></>}
  </section>;
}

function RecentOrders({ orders }: { orders: AdminOrderRow[] }) {
  return <section className="admin-card admin-recent-orders"><div className="admin-card-heading"><h2>Recent Orders</h2><Link href="/admin/orders" className="admin-text-link">View all<ArrowUpRight size={15} /></Link></div>
    {!orders.length ? <Empty>No orders yet.</Empty> : <>
      <div className="admin-table-desktop admin-table-scroll" role="region" aria-label="Recent orders table" tabIndex={0}>
        <table className="admin-table"><thead><tr><th>Order reference</th><th>Customer / service</th><th>Pickup date</th><th>Status</th><th className="text-right">Total</th><th className="text-right">Action</th></tr></thead>
          <tbody>{orders.map(order => <tr key={order.order_id}>
            <td><strong>{order.order_reference}</strong></td><td><strong className="admin-cell-name" title={order.customer_name}>{order.customer_name}</strong><small className="admin-cell-secondary" title={order.service_name}>{order.service_name}</small></td>
            <td>{formatDateShort(order.pickup_date)}</td><td><StatusBadge status={order.order_status} /></td><td className="text-right"><strong>{formatPrice(order.total_amount)}</strong></td>
            <td className="text-right"><Link href={`/admin/orders?order=${order.order_id}`} className="admin-view-button" aria-label={`View order ${order.order_reference}`} title="View order"><Eye size={17} aria-hidden="true" /></Link></td>
          </tr>)}</tbody>
        </table>
      </div>
      <div className="admin-table-mobile admin-recent-mobile" role="region" aria-label="Recent orders list" tabIndex={0}>{orders.map(order => <Link key={order.order_id} href={`/admin/orders?order=${order.order_id}`} aria-label={`View order ${order.order_reference}`}><div><strong>{order.order_reference}</strong><StatusBadge status={order.order_status} /><span className="admin-view-button" aria-hidden="true"><Eye size={17} /></span></div><p>{order.customer_name}</p><div><span>{order.service_name}</span><strong>{formatPrice(order.total_amount)}</strong></div></Link>)}</div>
    </>}
  </section>;
}

function TodayPickups({ orders, date }: { orders: AdminOrderRow[]; date: string }) {
  return <section className="admin-card admin-chart-panel"><div className="admin-card-heading"><div><h2>Today&apos;s Pickup Schedule</h2><p>{formatDate(date)} · shop collections and pickup &amp; delivery bookings</p></div><Link href={`/admin/orders?from=${date}&to=${date}`} className="admin-text-link">View all<ArrowUpRight size={15} /></Link></div>
    {!orders.length ? <Empty>No pickups scheduled for today.</Empty> : <><div className="admin-schedule">{orders.slice(0, 6).map((order) => <Link href={`/admin/orders?order=${order.order_id}`} key={order.order_id}><span className="admin-schedule-time">{formatTime(order.pickup_time)}</span><div className="min-w-0"><strong>{order.customer_name}</strong><p>{order.order_reference} · {order.service_name}</p><small>{isDeliveryFulfillment(order.fulfillment_method) ? "Pickup & Deliver" : "Shop collection"}</small></div><StatusBadge status={order.order_status} /></Link>)}</div>{orders.length > 6 ? <p className="admin-chart-footnote">Showing 6 of {orders.length} scheduled orders. Use View all for the full schedule.</p> : null}</>}
  </section>;
}
