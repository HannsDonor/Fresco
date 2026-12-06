import { formatPrice } from "@/lib/format";
import type { DashboardPeriod } from "@/lib/types";

export function DashboardPeriodSelect({ period, disabled, onChange }: {
  period: DashboardPeriod;
  disabled: boolean;
  onChange: (period: DashboardPeriod) => void;
}) {
  return (
    <select
      aria-label="Chart time range"
      value={period}
      disabled={disabled}
      onChange={event => onChange(event.target.value as DashboardPeriod)}
    >
      <option value="daily">Daily · last 14 days</option>
      <option value="weekly">Weekly · last 12 weeks</option>
      <option value="monthly">Monthly · last 12 months</option>
    </select>
  );
}

export function DashboardTrend({ metric, series }: {
  metric: "orders" | "collected";
  series: { date: string; label: string; value: number }[];
}) {
  const isRevenue = metric === "collected";
  const total = series.reduce((sum, point) => sum + point.value, 0);
  const peak = Math.max(...series.map(point => point.value), 1);
  const formatValue = (value: number) => isRevenue ? formatPrice(value) : value.toLocaleString();

  return (
    <section className="admin-card admin-chart-panel">
      <div className="admin-card-heading">
        <div>
          <h2>{isRevenue ? "Revenue Overview" : "Order Trends"}</h2>
          <p>{isRevenue ? "Confirmed payments collected in this period" : "Orders created in this period"}</p>
        </div>
        <strong className="admin-chart-total">{formatValue(total)}</strong>
      </div>
      {total === 0 ? (
        <p className="admin-chart-empty">{isRevenue ? "No confirmed payments in this period." : "No orders in this period."}</p>
      ) : (
        <>
          <div className="admin-chart-axis"><span>{formatValue(peak)}</span><span>{isRevenue ? "collected" : "orders"}</span></div>
          <div className="admin-bars" data-cy={`chart-${metric}`}>
            {series.map(point => {
              const valueLabel = `${formatValue(point.value)} ${isRevenue ? "collected" : "orders"}`;
              return (
                <div key={point.date} className="admin-bar-column" tabIndex={0} role="img" aria-label={`${point.label}: ${valueLabel}`}>
                  <span className="admin-bar-space"><span className="admin-bar" style={{ height: `${(point.value / peak) * 100}%` }} /></span>
                  <span className="admin-bar-label">{point.label}</span>
                  <span className="admin-chart-tooltip" role="tooltip">{point.label}<strong>{valueLabel}</strong></span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
