import { redirect } from "next/navigation";
import { LockKeyhole } from "lucide-react";
import AdminLoginForm from "@/components/AdminLoginForm";
import BookingHeader from "@/components/BookingHeader";
import WaterBubbles from "@/components/WaterBubbles";
import { getSession } from "@/lib/auth";
import { bookingFont } from "@/lib/bookingFont";
import "@/app/booking.css";
import "@/app/admin.css";

export const metadata = { title: "Admin Login | FresCo" };
export const dynamic = "force-dynamic";

export default async function AdminLoginPage() {
  const session = await getSession();
  if (session) redirect("/admin");
  return <div className={bookingFont.className}><div className="booking-page admin-portal admin-login-page">
    <BookingHeader />
    <main className="admin-login-main water-background">
      <WaterBubbles />
      <section className="admin-card admin-login-card" aria-labelledby="admin-login-heading">
        <div className="admin-login-intro"><span className="admin-login-mark"><LockKeyhole size={27} aria-hidden="true" /></span>
          <h1 id="admin-login-heading">Admin Login</h1><p>Welcome back. Sign in to manage your laundry shop.</p>
        </div>
        <AdminLoginForm />
        <p className="admin-login-note">FresCo shop management · Authorized access only</p>
      </section>
    </main>
  </div></div>;
}
