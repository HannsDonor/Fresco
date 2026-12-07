"use client";

import { useEffect, useId, useRef, useState, type RefObject, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Eye, EyeOff, Info, LoaderCircle, X } from "lucide-react";
import "@/app/admin.css";

let modalLocks = 0;
let originalOverflow = "";

export function useModalFocus(ref: RefObject<HTMLElement | null>, onClose: () => void, active = true) {
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!active || !ref.current) return;
    const element = ref.current;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (modalLocks++ === 0) { originalOverflow = document.body.style.overflow; document.body.style.overflow = "hidden"; }
    const focusable = () => [...element.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]')]
      .filter((item) => item.getClientRects().length > 0);
    const frame = window.requestAnimationFrame(() => (element.querySelector<HTMLElement>("[data-autofocus]") ?? focusable()[0] ?? element).focus());
    function handleKey(event: KeyboardEvent) {
      const dialogs = document.querySelectorAll('[role="dialog"], [role="alertdialog"]');
      if (dialogs[dialogs.length - 1] !== element) return;
      if (event.key === "Escape") { event.preventDefault(); closeRef.current(); }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) { event.preventDefault(); element.focus(); return; }
      if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items[items.length - 1].focus(); }
      else if (!event.shiftKey && document.activeElement === items[items.length - 1]) { event.preventDefault(); items[0].focus(); }
    }
    document.addEventListener("keydown", handleKey);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", handleKey);
      if (--modalLocks === 0) document.body.style.overflow = originalOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [ref, active]);
}

export function AdminDialog({ title, subtitle, children, footer, onClose, wide = false, busy = false, testId }: {
  title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode;
  onClose: () => void; wide?: boolean; busy?: boolean; testId?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useModalFocus(ref, () => { if (!busy) onClose(); });
  return (
    <div className="admin-portal admin-modal-layer" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <div ref={ref} className={`admin-dialog ${wide ? "admin-dialog-wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} data-cy={testId}>
        <header className="admin-dialog-header">
          <div className="min-w-0"><h2 id={id}>{title}</h2>{subtitle ? <div className="admin-dialog-subtitle">{subtitle}</div> : null}</div>
          <button type="button" className="admin-icon-button" onClick={onClose} disabled={busy} aria-label={`Close ${title.toLowerCase()}`}><X size={20} /></button>
        </header>
        <div className="admin-dialog-body">{children}</div>
        {footer ? <footer className="admin-dialog-footer">{footer}</footer> : null}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, children, confirmLabel = "Confirm", busyLabel = "Saving...", busy = false, danger = false, onConfirm, onClose }: {
  title: string; children: ReactNode; confirmLabel?: string; busyLabel?: string; busy?: boolean; danger?: boolean; onConfirm: () => void; onClose: () => void;
}) {
  return <AdminDialog title={title} onClose={onClose} busy={busy} footer={<>
    <button type="button" className="admin-button admin-button-secondary" onClick={onClose} disabled={busy} data-autofocus>Cancel</button>
    <button type="button" className={`admin-button ${danger ? "admin-button-danger" : "admin-button-primary"}`} onClick={onConfirm} disabled={busy} aria-busy={busy}>
      {busy ? <LoaderCircle size={17} className="animate-spin" /> : null}{busy ? busyLabel : confirmLabel}
    </button>
  </>}><div className="admin-confirm-copy">{children}</div></AdminDialog>;
}

export function AdminNotice({ type, children }: { type: "success" | "error" | "warning" | "info"; children: ReactNode }) {
  const Icon = type === "success" ? CheckCircle2 : type === "info" ? Info : AlertTriangle;
  return <div className="admin-notice" data-tone={type} role={type === "error" ? "alert" : "status"}><Icon size={18} aria-hidden="true" /><div>{children}</div></div>;
}

export function usePagination<T>(rows: T[], key = "", size = 10) {
  const [state, setState] = useState({ key, page: 1 });
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const page = state.key === key ? Math.min(state.page, pages) : 1;
  return { rows: rows.slice((page - 1) * size, page * size), page, pages, total: rows.length, size, onPage: (next: number) => setState({ key, page: Math.max(1, Math.min(pages, next)) }) };
}

export function Pagination({ page, pages, total, size, onPage, label = "records" }: { page: number; pages: number; total: number; size: number; onPage: (page: number) => void; label?: string }) {
  if (total <= size) return null;
  return <nav className="admin-pagination" aria-label="Table pagination">
    <p>{(page - 1) * size + 1}–{Math.min(page * size, total)} of {total} {label}</p>
    <div><button type="button" className="admin-icon-button" aria-label="Previous page" disabled={page === 1} onClick={() => onPage(page - 1)}><ChevronLeft size={18} /></button>
      <span>Page {page} of {pages}</span><button type="button" className="admin-icon-button" aria-label="Next page" disabled={page === pages} onClick={() => onPage(page + 1)}><ChevronRight size={18} /></button></div>
  </nav>;
}

export function PasswordInput({ id, value, onChange, autoComplete, placeholder, maxLength, className = "" }: {
  id: string;
  value: string;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  autoComplete?: string;
  placeholder?: string;
  maxLength?: number;
  className?: string;
}) {
  const [visible, setVisible] = useState(false);
  return <div className="admin-password-wrap"><input id={id} type={visible ? "text" : "password"} value={value} onChange={onChange} autoComplete={autoComplete} placeholder={placeholder} maxLength={maxLength} className={className} />
    <button type="button" className="admin-password-toggle" aria-label={`${visible ? "Hide" : "Show"} ${id.replace("profile-", "").replaceAll("-", " ")}`} aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>;
}
