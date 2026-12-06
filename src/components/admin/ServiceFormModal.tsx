"use client";

import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { AdminDialog, AdminNotice, ConfirmDialog } from "@/components/admin/AdminUI";
import type { AdminServiceRow } from "@/lib/types";
import { SERVICE_ICONS } from "@/lib/constants";
import { ServiceIconGlyph } from "@/components/admin/ServiceIconGlyph";

const inputClasses =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm outline-none transition-colors focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10";

const selectClasses =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm outline-none transition-colors focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10";

export default function ServiceFormModal({
  service,
  onClose,
  onSaved,
}: {
  service?: AdminServiceRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = Boolean(service);

  const [name, setName] = useState(service?.name ?? "");
  const [description, setDescription] = useState(service?.description ?? "");
  const [price, setPrice] = useState(service?.starting_price ?? "");
  const [icon, setIcon] = useState(service?.icon ?? "");
  const [isActive, setIsActive] = useState(service ? service.is_active === 1 : true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [confirmDeactivate, setConfirmDeactivate] = useState(false);

  async function handleSubmit(confirmed = false) {
    if (submitting) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Please enter a service name.");
      return;
    }

    const amount = Number(price);
    if (price === "" || !Number.isFinite(amount) || amount < 0) {
      setError("Please enter a valid starting price.");
      return;
    }
    if (amount > 999999.99) {
      setError("Starting price is too large.");
      return;
    }

    if (service?.is_active === 1 && !isActive && !confirmed) { setConfirmDeactivate(true); return; }
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch(
        isEdit ? `/api/admin/services/${service!.service_id}` : "/api/admin/services",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: trimmedName,
            description: description.trim() || null,
            starting_price: amount,
            icon: icon || null,
            is_active: isActive,
          }),
        }
      );
      const json = await response.json().catch(() => null);
      if (!response.ok) {
        setError(json?.error ?? "Failed to save service.");
        return;
      }
      onSaved();
    } catch {
      setError("Unable to reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return <>
    <AdminDialog title={isEdit ? "Edit Service" : "Add Service"} subtitle={isEdit ? "Update the service details below." : "Add a new service to the laundry shop."} testId="service-form-modal" onClose={onClose} busy={submitting} footer={<><button className="admin-button admin-button-secondary" disabled={submitting} onClick={onClose}>Cancel</button><button data-cy="service-save" className="admin-button admin-button-primary" disabled={submitting} onClick={() => handleSubmit()}>{submitting && <LoaderCircle size={16} className="animate-spin" />}{submitting ? "Saving..." : isEdit ? "Save Changes" : "Add Service"}</button></>}>
      <div className="space-y-5">{error && <AdminNotice type="error">{error}</AdminNotice>}
          <div>
            <label htmlFor="service-name" className="mb-2 block text-sm font-semibold text-slate-700">
              Service Name <span className="text-red-500">*</span>
            </label>
            <input
              data-autofocus
              aria-required="true"
              data-cy="service-name"
              id="service-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Wash & Fold"
              maxLength={100}
              className={inputClasses}
            />
          </div>

          <div>
            <label htmlFor="service-description" className="mb-2 block text-sm font-semibold text-slate-700">
              Description
            </label>
            <textarea
              data-cy="service-description"
              id="service-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Short description shown to customers."
              rows={3}
              className={`${inputClasses} resize-none`}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="service-price" className="mb-2 block text-sm font-semibold text-slate-700">
                Starting Price (₱) <span className="text-red-500">*</span>
              </label>
              <input
                aria-required="true"
              data-cy="service-price"
                id="service-price"
                type="number"
                min="0"
                max="999999.99"
                maxLength={9}
                step="0.01"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                placeholder="e.g. 80"
                className={inputClasses}
              />
            </div>

            <div>
              <label htmlFor="service-icon" className="mb-2 block text-sm font-semibold text-slate-700">
                Icon
              </label>
              <div className="flex items-center gap-3">
                <select
                  id="service-icon"
                  value={icon}
                  onChange={(event) => setIcon(event.target.value)}
                  className={selectClasses}
                >
                  <option value="">No icon</option>
                  {SERVICE_ICONS.map((key) => (
                    <option key={key} value={key}>
                      {key}
                    </option>
                  ))}
                </select>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-500 ring-1 ring-brand-100">
                  <ServiceIconGlyph icon={icon} className="h-5 w-5" />
                </span>
              </div>
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-slate-200 px-4 py-3.5">
            <span>
              <span className="block text-sm font-semibold text-slate-700">Active</span>
              <span className="block text-xs text-slate-500">
                Visible to customers when booking.
              </span>
            </span>
            <button
              type="button"
              role="switch"
              aria-label="Service available for booking"
              aria-checked={isActive}
              onClick={() => setIsActive((value) => !value)}
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                isActive ? "bg-brand-500" : "bg-slate-200"
              }`}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                  isActive ? "left-[22px]" : "left-0.5"
                }`}
              />
            </button>
          </label>
      </div>
    </AdminDialog>
    {confirmDeactivate && <ConfirmDialog title="Deactivate service?" confirmLabel="Deactivate" busy={submitting} onClose={() => setConfirmDeactivate(false)} onConfirm={() => handleSubmit(true)}>Customers will no longer be able to select this service for new bookings. Existing orders are retained.{error && <AdminNotice type="error">{error}</AdminNotice>}</ConfirmDialog>}
  </>;
}
