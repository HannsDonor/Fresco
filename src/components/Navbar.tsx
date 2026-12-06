"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { WashingMachine, Menu, X } from "lucide-react";

const navLinks = [
  { label: "Services", href: "#services" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "Contact", href: "#contact" },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState("");
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      setScrolled(window.scrollY > 12);
      let current = "";
      for (const { href } of navLinks) {
        const section = document.getElementById(href.slice(1));
        if (section && section.getBoundingClientRect().top <= 180) current = href;
      }
      setActive(current);
      frame = 0;
    };
    const onScroll = () => { if (!frame) frame = window.requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (desktop.matches) setOpen(false); };
    document.addEventListener("keydown", closeOnEscape);
    desktop.addEventListener("change", closeOnDesktop);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      desktop.removeEventListener("change", closeOnDesktop);
    };
  }, [open]);

  return (
    <header className={`landing-header${scrolled ? " is-scrolled" : ""}`}>
      <nav className="landing-container landing-nav" aria-label="Main navigation">
        <Link href="/" className="landing-brand" aria-label="FresCo home">
          <span className="landing-brand-mark"><WashingMachine size={23} strokeWidth={1.8} /></span>
          <span>Fres<span className="brand-accent">Co</span></span>
        </Link>
        <div className="landing-desktop-links">
          {navLinks.map((link) => (
            <a key={link.href} href={link.href} className="landing-nav-link" aria-current={active === link.href ? "location" : undefined}>{link.label}</a>
          ))}
        </div>
        <div className="landing-nav-actions">
          <button ref={toggleRef} type="button" onClick={() => setOpen((value) => !value)} aria-label={open ? "Close navigation menu" : "Open navigation menu"} aria-expanded={open} aria-controls="landing-mobile-menu" className="landing-menu-toggle">
            {open ? <X size={23} /> : <Menu size={23} />}
          </button>
        </div>
        {open && (
          <div id="landing-mobile-menu" className="landing-mobile-menu">
            {navLinks.map((link) => (
              <a key={link.href} href={link.href} onClick={() => setOpen(false)} aria-current={active === link.href ? "location" : undefined}>{link.label}</a>
            ))}
            <Link href="/tracking" onClick={() => setOpen(false)}>Track My Laundry</Link>
            <Link href="/book" onClick={() => setOpen(false)} className="landing-button landing-button-primary">Book a Laundry Service</Link>
          </div>
        )}
      </nav>
    </header>
  );
}
