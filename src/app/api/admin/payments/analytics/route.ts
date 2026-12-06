import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getPaymentAnalytics, parseDashboardPeriod } from "@/lib/dashboardAnalytics";
import pool from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!await getSession()) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    const period = parseDashboardPeriod(new URL(request.url).searchParams.get("period"));
    const analytics = await getPaymentAnalytics(pool, period, new Date());
    return NextResponse.json({ success: true, analytics });
  } catch {
    return NextResponse.json({ success: false, error: "Failed to load payment analytics." }, { status: 500 });
  }
}
