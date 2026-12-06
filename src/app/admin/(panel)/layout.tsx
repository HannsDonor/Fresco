import { redirect } from "next/navigation";
import AdminShell from "@/components/admin/AdminShell";
import { getSession } from "@/lib/auth";
import { bookingFont } from "@/lib/bookingFont";

export const dynamic = "force-dynamic";

export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) {
    redirect("/admin/login");
  }

  return <div className={bookingFont.className}><AdminShell adminName={session.name}>{children}</AdminShell></div>;
}
