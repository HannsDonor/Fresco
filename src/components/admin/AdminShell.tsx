"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ClipboardList, ExternalLink, LayoutDashboard, LoaderCircle, LogOut, Menu, Settings, SlidersHorizontal, Shirt, Store, Wallet, WashingMachine, X, type LucideIcon } from "lucide-react";
import { ConfirmDialog, useModalFocus } from "./AdminUI";
import "@/app/booking.css";
import "@/app/admin.css";

const NAV_ITEMS: { href: string; label: string; icon: LucideIcon; exact: boolean }[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/orders", label: "Orders", icon: ClipboardList, exact: false },
  { href: "/admin/payments", label: "Payments", icon: Wallet, exact: false },
  { href: "/admin/services", label: "Services", icon: Shirt, exact: false },
  { href: "/admin/shop-information", label: "Shop Information", icon: Store, exact: false },
  { href: "/admin/shop-settings", label: "Shop Settings", icon: SlidersHorizontal, exact: false },
  { href: "/admin/profile", label: "Profile", icon: Settings, exact: false },
];

function Brand({ onClick }: { onClick?: () => void }) {
  return <Link href="/admin" className="booking-brand" aria-label="FresCo admin home" onClick={onClick}>
    <span className="booking-brand-mark"><WashingMachine size={23} strokeWidth={1.7} aria-hidden="true" /></span>
    <span>Fres<span className="booking-brand-accent">Co</span></span>
  </Link>;
}

export default function AdminShell({ adminName, children }: { adminName: string; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLElement>(null);
  useModalFocus(sidebarRef, () => setOpen(false), open);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (media.matches) setOpen(false); };
    media.addEventListener("change", closeOnDesktop);
    return () => media.removeEventListener("change", closeOnDesktop);
  }, []);
  useEffect(() => { contentRef.current?.scrollTo({ top: 0 }); }, [pathname]);
  const activeItem = NAV_ITEMS.find((item) => item.exact ? pathname === item.href : pathname.startsWith(item.href));

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try { await fetch("/api/auth/logout", { method: "POST" }); }
    finally { router.push("/admin/login"); router.refresh(); }
  }

  return <div className="booking-page admin-portal admin-shell">
    <aside ref={sidebarRef} className="admin-sidebar" data-open={open} role={open ? "dialog" : undefined} aria-modal={open || undefined} aria-label="Admin navigation" tabIndex={-1}>
      <div className="admin-sidebar-brand"><Brand onClick={() => setOpen(false)} /><button type="button" className="admin-icon-button admin-sidebar-close" onClick={() => setOpen(false)} aria-label="Close menu"><X size={19} /></button></div>
      <p className="admin-sidebar-label">Shop management</p>
      <nav aria-label="Admin pages">{NAV_ITEMS.map((item) => <Link key={item.href} href={item.href} className="admin-nav-link" aria-current={activeItem?.href === item.href ? "page" : undefined} onClick={() => setOpen(false)}>
        <item.icon size={19} aria-hidden="true" />{item.label}
      </Link>)}</nav>
      <div className="admin-account">
        <div className="admin-account-identity"><span className="admin-account-avatar" aria-hidden="true">{adminName.trim().charAt(0).toUpperCase()}</span><div className="min-w-0"><strong title={adminName}>{adminName}</strong><small>Shop administrator</small></div></div>
        <button data-cy="admin-logout" type="button" className="admin-logout" disabled={loggingOut} onClick={() => setConfirmLogout(true)} aria-busy={loggingOut}>{loggingOut ? <LoaderCircle className="animate-spin" size={17} /> : <LogOut size={17} />}Log out</button>
      </div>
    </aside>
    {open ? <button type="button" className="admin-mobile-backdrop" onClick={() => setOpen(false)} aria-label="Close navigation overlay" tabIndex={-1} /> : null}
    <div className="admin-workspace">
      <header className="admin-topbar">
        <div className="admin-topbar-location">FresCo<span>/</span><strong>{activeItem?.label ?? "Admin portal"}</strong></div>
        <div className="admin-mobile-brand"><Brand /></div>
        <Link href="/" className="admin-site-link">View website<ExternalLink size={15} aria-hidden="true" /></Link>
        <button type="button" className="admin-icon-button admin-menu-toggle" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}><Menu size={21} /></button>
      </header>
      <main ref={contentRef} className="admin-content" id="admin-content"><div className="admin-content-inner">{children}</div></main>
    </div>
    {confirmLogout && <ConfirmDialog title="Log out?" confirmLabel="Yes, log out" busyLabel="Logging out..." busy={loggingOut} onClose={() => setConfirmLogout(false)} onConfirm={handleLogout}>Are you sure you want to log out of the FresCo admin portal?</ConfirmDialog>}
  </div>;
}
