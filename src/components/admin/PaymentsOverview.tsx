"use client";

import { useEffect, useState } from "react";
import { formatPrice } from "@/lib/format";
import type { DashboardPeriod, PaymentAnalytics } from "@/lib/types";
import { AdminNotice } from "./AdminUI";
import { DashboardPeriodSelect, DashboardTrend } from "./DashboardTrend";

export default function PaymentsOverview({ active }: { active: boolean }) {
  const [period, setPeriod] = useState<DashboardPeriod>("daily");
  const [analytics, setAnalytics] = useState<PaymentAnalytics | null>(null);
  const [changingPeriod, setChangingPeriod] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!active) return;

    let activeRequest: AbortController | undefined;

    async function fetchAnalytics() {
      activeRequest?.abort();
      const controller = new AbortController();
      activeRequest = controller;
      try {
        const response = await fetch(`/api/admin/payments/analytics?period=${period}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const json = await response.json();
        if (!response.ok || !json.success) throw new Error("Unable to load the payments overview.");
        if (controller.signal.aborted) return;
        setAnalytics(json.analytics);
        setError(false);
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) {
          activeRequest = undefined;
          setChangingPeriod(false);
        }
      }
    }

    fetchAnalytics();
    const interval = window.setInterval(fetchAnalytics, 5 * 60_000);
    return () => {
      window.clearInterval(interval);
      activeRequest?.abort();
    };
  }, [active, period]);

  if (!active) return null;

  const confirmedCount = analytics?.methods.reduce((sum, method) => sum + method.count, 0) ?? 0;

  return (
    <section aria-labelledby="payments-overview-heading">
      <div className="admin-trends-heading">
        <h2 id="payments-overview-heading">Payments Overview</h2>
        <DashboardPeriodSelect period={period} disabled={changingPeriod} onChange={nextPeriod => { setPeriod(nextPeriod); setChangingPeriod(true); }} />
      </div>
      {error ? <AdminNotice type="error">Unable to load the payments overview. It will retry automatically.</AdminNotice> : null}
      {analytics ? (
        <>
          <div className="admin-dashboard-charts" aria-busy={changingPeriod}>
            <DashboardTrend metric="collected" series={analytics.series.map(point => ({ ...point, value: point.collected }))} />
            <section className="admin-card admin-chart-panel">
              <div className="admin-card-heading">
                <div><h2>Payment Method Distribution</h2><p>Confirmed payment transactions · all time</p></div>
              </div>
              {confirmedCount > 0 ? (
                <>
                  <div className="admin-payment-count"><strong>{confirmedCount.toLocaleString()}</strong><span>confirmed transactions</span></div>
                  <div className="admin-method-stack" aria-hidden="true">
                    {analytics.methods.map((method, index) => <span key={method.method} style={{ flex: method.count, background: index % 2 ? "#556b7a" : "#087eae" }} />)}
                  </div>
                  <ul className="admin-method-legend">
                    {analytics.methods.map((method, index) => (
                      <li key={method.method}>
                        <span className="admin-legend-dot" style={{ background: index % 2 ? "#556b7a" : "#087eae" }} />
                        <div><strong>{method.method}</strong><small>{formatPrice(method.collected)} collected</small></div>
                        <span>{method.count} <small>({((method.count / confirmedCount) * 100).toFixed(1)}%)</small></span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : <p className="admin-chart-empty">No confirmed payments recorded yet.</p>}
              <p className="admin-chart-footnote">Collected {formatPrice(analytics.collectedTotal)} · Pending {formatPrice(analytics.pendingTotal)}</p>
            </section>
          </div>
          {analytics.undatedCollected > 0 ? (
            <p className="admin-chart-footnote">{formatPrice(analytics.undatedCollected)} in confirmed payments has no payment date and is included in all-time collected revenue only.</p>
          ) : null}
        </>
      ) : changingPeriod ? (
        <p className="admin-card admin-chart-panel text-sm text-slate-500" role="status">Loading payments overview…</p>
      ) : null}
    </section>
  );
}
