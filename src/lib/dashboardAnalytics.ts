import type { Pool, RowDataPacket } from "mysql2/promise";
import type { DashboardAnalytics, DashboardPeriod } from "./types";

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export async function getDashboardAnalytics(pool: Pool, period: DashboardPeriod, today: Date): Promise<DashboardAnalytics> {
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const count = period === "daily" ? 14 : 12;
  if (period === "daily") start.setDate(start.getDate() - count + 1);
  else if (period === "weekly") start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - (count - 1) * 7);
  else { start.setDate(1); start.setMonth(start.getMonth() - count + 1); }

  const [[orderDays], [paymentDays], [serviceRows], [methodRows], [totals]] = await Promise.all([
    pool.query<RowDataPacket[]>(
      `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS date, COUNT(*) AS count
       FROM laundry_orders
       WHERE created_at >= ? AND created_at < ?
       GROUP BY date`,
      [dateKey(start), dateKey(end)],
    ),
    pool.query<RowDataPacket[]>(
      `SELECT DATE_FORMAT(payment_date, '%Y-%m-%d') AS date, SUM(amount) AS collected
       FROM payments
       WHERE payment_status = 'Paid' AND payment_date >= ? AND payment_date < ?
       GROUP BY date`,
      [dateKey(start), dateKey(end)],
    ),
    pool.query<RowDataPacket[]>("SELECT s.name, COUNT(*) AS count FROM laundry_orders o JOIN services_offered s ON s.service_id = o.service_id GROUP BY s.service_id, s.name ORDER BY count DESC, s.name ASC"),
    pool.query<RowDataPacket[]>("SELECT payment_method AS method, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS collected FROM payments WHERE payment_status = 'Paid' GROUP BY payment_method ORDER BY count DESC, payment_method ASC"),
    pool.query<RowDataPacket[]>("SELECT COALESCE(SUM(CASE WHEN payment_status = 'Paid' THEN amount ELSE 0 END), 0) AS collected, COALESCE(SUM(CASE WHEN payment_status = 'Pending' THEN amount ELSE 0 END), 0) AS pending, COALESCE(SUM(CASE WHEN payment_status = 'Paid' AND payment_date IS NULL THEN amount ELSE 0 END), 0) AS undated FROM payments"),
  ]);

  const series = Array.from({ length: count }, (_, index) => {
    const date = new Date(start);
    if (period === "monthly") date.setMonth(date.getMonth() + index);
    else date.setDate(date.getDate() + index * (period === "weekly" ? 7 : 1));
    const next = new Date(date);
    if (period === "monthly") next.setMonth(next.getMonth() + 1);
    else next.setDate(next.getDate() + (period === "weekly" ? 7 : 1));
    const key = dateKey(date);
    const until = dateKey(next);
    return {
      date: key,
      label: date.toLocaleDateString("en-US", period === "monthly" ? { month: "short", year: "numeric" } : { month: "short", day: "numeric" }),
      orders: orderDays.filter((row) => row.date >= key && row.date < until).reduce((sum, row) => sum + Number(row.count), 0),
      collected: Number(paymentDays.filter((row) => row.date >= key && row.date < until).reduce((sum, row) => sum + Number(row.collected), 0).toFixed(2)),
    };
  });
  return { period, series, services: serviceRows.map((row) => ({ name: String(row.name), count: Number(row.count) })), methods: methodRows.map((row) => ({ method: String(row.method), count: Number(row.count), collected: Number(row.collected) })), collectedTotal: Number(totals[0].collected), pendingTotal: Number(totals[0].pending), undatedCollected: Number(totals[0].undated) };
}
