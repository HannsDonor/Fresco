"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  BadgeCheck,
  Banknote,
  BedDouble,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  Clock,
  Copy,
  LoaderCircle,
  MapPin,
  Phone,
  Shirt,
  Sparkles,
  User,
  WashingMachine,
  Wind,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  DEFAULT_GCASH_NUMBER,
  DEFAULT_GCASH_QR_IMAGE,
  FULFILLMENT_METHOD_LABELS,
  FULFILLMENT_METHODS,
  LOAD_TYPES,
  LOAD_TYPE_LABELS,
  PAYMENT_METHODS,
} from "@/lib/constants";
import { getBookingTotal, getDeliveryFee, isDeliveryFulfillment, paymentDescription } from "@/lib/fulfillment";
import { getShopDate, hasPickupLeadTime, PICKUP_LEAD_TIME_MESSAGE } from "@/lib/pickupSchedule";
import BookingHeader from "./BookingHeader";
import WaterBubbles from "./WaterBubbles";
import LaundryLoadArt from "./LaundryLoadArt";
import "@/app/booking.css";

interface Service {
  service_id: number;
  name: string;
  description: string | null;
  starting_price: string | number;
  icon: string | null;
}

interface ShopInfo {
  shop_name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  gcash_number?: string | null;
  gcash_qr_path?: string | null;
  monday_hours: string | null;
  tuesday_hours: string | null;
  wednesday_hours: string | null;
  thursday_hours: string | null;
  friday_hours: string | null;
  saturday_hours: string | null;
  sunday_hours: string | null;
}

interface BookingForm {
  name: string;
  phone: string;
  address: string;
  serviceId: number;
  loadType: string;
  instructions: string;
  fulfillmentMethod: string;
  paymentMethod: string;
  pickupDate: string;
  pickupTime: string;
}

const STEPS = [
  { number: "01", title: "Customer Info" },
  { number: "02", title: "Laundry Details" },
  { number: "03", title: "Pickup & Payment" },
  { number: "04", title: "Review" },
];

const STEP_HEADINGS = [
  "Customer Information",
  "Laundry Details",
  "Pickup & Payment",
  "Review Your Order",
];

const STEP_DESCRIPTIONS = [
  "Let's start with a few details so we can take care of your laundry.",
  "Choose the care your clothes need, then tell us about your load.",
  "Choose how and when you'd like your laundry taken care of.",
  "One last look. Make sure everything is just how you'd like it.",
];

const ICONS: Record<string, LucideIcon> = {
  "check-circle": BadgeCheck,
  "circle-check": BadgeCheck,
  cloud: Cloud,
  sparkles: Sparkles,
  wash: WashingMachine,
  droplets: WashingMachine,
  wind: Wind,
  bed: BedDouble,
  shirt: Shirt,
  iron: Shirt,
};

const inputClasses =
  "booking-input w-full rounded-2xl border border-slate-200 bg-white py-3.5 pl-12 pr-4 text-[15px] text-slate-900 placeholder:text-slate-400 shadow-sm outline-none transition-colors focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10";

const phoneInputClasses =
  "booking-input w-full rounded-2xl border border-slate-200 bg-white py-3.5 pl-[5.25rem] pr-4 text-[15px] text-slate-900 placeholder:text-slate-400 shadow-sm outline-none transition-colors focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10";

const BOOKING_FORM_STORAGE_KEY = "frescoBookingForm";
const BOOKING_STEP_STORAGE_KEY = "frescoBookingStep";

const SAVED_FORM_FIELDS = [
  "name",
  "phone",
  "address",
  "serviceId",
  "loadType",
  "instructions",
  "fulfillmentMethod",
  "paymentMethod",
  "pickupDate",
  "pickupTime",
] as const satisfies readonly (keyof BookingForm)[];

type SavedBookingForm = Partial<Pick<BookingForm, (typeof SAVED_FORM_FIELDS)[number]>>;

function pickSavedFields(form: BookingForm): SavedBookingForm {
  const saved: SavedBookingForm = {};
  for (const field of SAVED_FORM_FIELDS) {
    Object.assign(saved, { [field]: form[field] });
  }
  return saved;
}

const labelClasses = "mb-2 block text-sm font-semibold text-slate-700";

function formatCurrency(value: string | number): string {
  const amount = Number(value);
  const text = Number.isInteger(amount) ? amount.toString() : amount.toFixed(2);
  return `₱${text}`;
}

function iconForService(service: Service): LucideIcon {
  const key = (service.icon ?? "").toLowerCase();
  if (key && ICONS[key]) return ICONS[key];

  const name = (service.name ?? "").toLowerCase();
  if (/wash.*fold|fold/.test(name)) return WashingMachine;
  if (/dry clean/.test(name)) return Sparkles;
  if (/dry/.test(name)) return Wind;
  if (/iron|press/.test(name)) return Shirt;
  if (/wash/.test(name)) return WashingMachine;
  if (/blanket|bed|quilt/.test(name)) return BedDouble;
  return Shirt;
}

function parseHourLabel(label: string): number {
  const match = /^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i.exec(label.trim());
  if (!match) return 9 * 60;
  let hour = Number(match[1]);
  const minutes = Number(match[2] ?? 0);
  const period = match[3].toUpperCase();
  if (period === "AM" && hour === 12) hour = 0;
  if (period === "PM" && hour !== 12) hour += 12;
  return hour * 60 + minutes;
}

function toTimeValue(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

function timeValueToLabel(value: string): string {
  const [h, minutes] = value.split(":");
  const hour = Number(h);
  const period = hour >= 12 ? "PM" : "AM";
  return `${hour % 12 || 12}:${minutes} ${period}`;
}

function PickupTimePicker({ slots, value, onChange }: {
  slots: string[];
  value: string;
  onChange: (time: string) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const selectedIndex = slots.indexOf(value);

  useLayoutEffect(() => {
    const element = list.current;
    if (element && Math.round(element.scrollTop / element.clientHeight) !== selectedIndex) {
      element.scrollTop = selectedIndex * element.clientHeight;
    }
  }, [selectedIndex]);

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    let nextIndex: number;
    switch (event.key) {
      case "ArrowUp": nextIndex = selectedIndex - 1; break;
      case "ArrowDown": nextIndex = selectedIndex + 1; break;
      case "Home": nextIndex = 0; break;
      case "End": nextIndex = slots.length - 1; break;
      default: return;
    }
    event.preventDefault();
    if (slots[nextIndex] && nextIndex !== selectedIndex) onChange(slots[nextIndex]);
  }

  const arrowClasses =
    "grid h-12 w-12 place-items-center rounded-xl border border-slate-200 bg-white text-brand-500 enabled:cursor-pointer enabled:hover:bg-brand-50 disabled:bg-slate-50 disabled:text-slate-400";

  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
      <button
        type="button"
        aria-label="Earlier pickup time"
        className={arrowClasses}
        disabled={selectedIndex === 0}
        onClick={() => onChange(slots[selectedIndex - 1])}
      >
        <ChevronUp aria-hidden="true" size={20} />
      </button>
      <div
        ref={list}
        role="listbox"
        aria-labelledby="pickup-time-label"
        aria-activedescendant={`pickup-time-option-${value}`}
        tabIndex={0}
        data-cy="pickup-time-picker"
        className="h-12 snap-y snap-mandatory overflow-y-auto overscroll-y-contain rounded-xl bg-brand-50 text-center text-brand-800 [scrollbar-width:none] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 [&::-webkit-scrollbar]:hidden"
        onKeyDown={handleKeyDown}
        onScroll={({ currentTarget }) => {
          const snappedIndex = Math.round(currentTarget.scrollTop / currentTarget.clientHeight);
          if (slots[snappedIndex] && snappedIndex !== selectedIndex) onChange(slots[snappedIndex]);
        }}
      >
        {slots.map((time) => (
          <div
            key={time}
            id={`pickup-time-option-${time}`}
            role="option"
            aria-selected={time === value}
            className="grid h-12 snap-start snap-always select-none place-items-center font-semibold tabular-nums"
          >
            {timeValueToLabel(time)}
          </div>
        ))}
      </div>
      <button
        type="button"
        aria-label="Later pickup time"
        className={arrowClasses}
        disabled={selectedIndex === slots.length - 1}
        onClick={() => onChange(slots[selectedIndex + 1])}
      >
        <ChevronDown aria-hidden="true" size={20} />
      </button>
    </div>
  );
}

function formatPickupDisplay(date: string, time: string): string {
  if (!date) return "";
  const parsed = new Date(`${date}T00:00:00`);
  const dateLabel = parsed.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  const [h, m] = time.split(":");
  let hour = Number(h);
  const period = hour >= 12 ? "PM" : "AM";
  hour = hour % 12 || 12;
  const timeLabel = m === "00" ? `${hour} ${period}` : `${hour}:${m} ${period}`;
  return `${dateLabel} at ${timeLabel}`;
}

function blurActiveElement() {
  const active = document.activeElement;
  if (active && active instanceof HTMLElement && active !== document.body) {
    active.blur();
  }
}

function phoneCore(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (digits.startsWith("63")) digits = digits.slice(2);
  return digits.slice(0, 10);
}

function formatPhoneCore(core: string): string {
  if (!core) return "";
  return [core.slice(0, 3), core.slice(3, 6), core.slice(6)].filter(Boolean).join(" ");
}

export default function BookingWizard({ initialServiceId }: { initialServiceId?: number }) {
  const router = useRouter();

  const [step, setStep] = useState(1);
  const [pickupClock, setPickupClock] = useState(() => new Date());
  const [direction, setDirection] = useState("forward");
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const navigationPending = useRef(false);
  const [cacheRestored, setCacheRestored] = useState(false);
  const [services, setServices] = useState<Service[]>([]);
  const [shop, setShop] = useState<ShopInfo | null>(null);
  const [form, setForm] = useState<BookingForm>(() =>
    ({
      name: "",
      phone: "",
      address: "",
      serviceId: initialServiceId ?? 0,
      loadType: "",
      instructions: "",
      fulfillmentMethod: "",
      paymentMethod: "",
      pickupDate: "",
      pickupTime: "",
    })
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [gcashCopied, setGcashCopied] = useState(false);
  const [gcashQrOpen, setGcashQrOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!navigationPending.current) return;
    navigationPending.current = false;
    const frame = window.requestAnimationFrame(() => {
      stepHeading.current?.focus({ preventScroll: true });
      stepHeading.current?.scrollIntoView({
        block: "start",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [step]);

  useEffect(() => {
    if (step !== 3) return;

    const refreshClock = () => setPickupClock(new Date());
    const initialRefresh = window.setTimeout(refreshClock, 0);
    const interval = window.setInterval(refreshClock, 1000);
    return () => {
      window.clearTimeout(initialRefresh);
      window.clearInterval(interval);
    };
  }, [step]);

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      const [serviceRes, shopRes] = await Promise.all([
        fetch("/api/services"),
        fetch("/api/shop-information"),
      ]);
      const [serviceData, shopData] = await Promise.all([
        serviceRes.json().catch(() => null),
        shopRes.json().catch(() => null),
      ]);

      if (cancelled) return;

      if (serviceData?.success) {
        const list: Service[] = serviceData.services ?? [];
        setServices(list);
        setForm((current) =>
          list.some((service) => service.service_id === current.serviceId)
            ? current
            : { ...current, serviceId: 0 }
        );
      }
      if (shopData?.success) setShop(shopData.data ?? null);
    }

    loadData();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!gcashQrOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setGcashQrOpen(false);
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [gcashQrOpen]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(BOOKING_FORM_STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw) as SavedBookingForm;
          setForm((current) => {
            const restored = { ...current };
            for (const field of SAVED_FORM_FIELDS) {
              const value = saved[field];
              if (value !== undefined && value !== null) {
                Object.assign(restored, { [field]: value });
              }
            }
            if (initialServiceId) restored.serviceId = initialServiceId;
            return restored;
          });
        }

        const savedStep = Number(window.localStorage.getItem(BOOKING_STEP_STORAGE_KEY));
        if (Number.isInteger(savedStep) && savedStep >= 1 && savedStep <= 4) {
          setStep(savedStep);
        }
      } catch {
        // Storage unavailable or invalid — use the empty booking form.
      } finally {
        setCacheRestored(true);
      }
    }, 0);

    return () => window.clearTimeout(timeout);
  }, [initialServiceId]);

  useEffect(() => {
    if (!cacheRestored) return;
    try {
      window.localStorage.setItem(BOOKING_FORM_STORAGE_KEY, JSON.stringify(pickSavedFields(form)));
      window.localStorage.setItem(BOOKING_STEP_STORAGE_KEY, String(step));
    } catch {
      // Storage unavailable — ignore.
    }
  }, [cacheRestored, form, step]);

  const selectedService = useMemo(
    () => services.find((service) => service.service_id === form.serviceId) ?? null,
    [services, form.serviceId]
  );
  const deliveryFee = getDeliveryFee(form.fulfillmentMethod);
  const estimatedTotal = selectedService
    ? getBookingTotal(selectedService.starting_price, form.fulfillmentMethod)
    : null;

  const timeSlots = useMemo(() => {
    if (!form.pickupDate) return [];
    const dayKey = [
      "sunday",
      "monday",
      "tuesday",
      "wednesday",
      "thursday",
      "friday",
      "saturday",
    ][new Date(`${form.pickupDate}T00:00:00`).getDay()];

    const hours = shop?.[`${dayKey}_hours` as keyof ShopInfo] as string | null;
    if (!hours) return [];

    let openMinutes = 8 * 60;
    let closeMinutes = 18 * 60;

    const [openLabel, closeLabel] = hours.split("–");
    if (openLabel) openMinutes = parseHourLabel(openLabel.trim());
    if (closeLabel) closeMinutes = parseHourLabel(closeLabel.trim());

    const slots: string[] = [];
    for (let minutes = openMinutes; minutes <= closeMinutes; minutes += 30) {
      slots.push(toTimeValue(minutes));
    }
    return slots;
  }, [form.pickupDate, shop]);

  const today = getShopDate(pickupClock);
  const availableTimes = timeSlots.filter((time) => hasPickupLeadTime(form.pickupDate, time, pickupClock));
  const pickerTime = availableTimes.includes(form.pickupTime) ? form.pickupTime : (availableTimes[0] ?? "");

  function setField(field: keyof BookingForm, value: string | number) {
    setForm((current) => ({
      ...current,
      [field]: value,
      ...(field === "pickupDate" ? { pickupTime: "" } : {}),
    }));
    setErrors((current) => {
      if (!current[field] && !(field === "pickupDate" && current.pickupTime)) return current;
      const next = { ...current };
      delete next[field];
      if (field === "pickupDate") delete next.pickupTime;
      return next;
    });
  }

  function selectPickupTime(time: string) {
    const now = new Date();
    if (hasPickupLeadTime(form.pickupDate, time, now)) setField("pickupTime", time);
    else setPickupClock(now);
  }

  const gcashNumber = shop?.gcash_number?.trim() || DEFAULT_GCASH_NUMBER;
  const gcashQrPath = shop?.gcash_qr_path?.trim() || DEFAULT_GCASH_QR_IMAGE;

  async function copyGcashNumber() {
    try {
      await navigator.clipboard.writeText(gcashNumber);
      setGcashCopied(true);
      window.setTimeout(() => setGcashCopied(false), 2000);
    } catch {
      setGcashCopied(false);
    }
  }

  function getStepErrors(current: number, pickupTime = form.pickupTime) {
    const next: Record<string, string> = {};

    if (current === 1) {
      if (!form.name.trim()) next.name = "Please enter your name.";
      else if (form.name.trim().length > 50)
        next.name = "Name must be 50 characters or fewer.";
      if (!form.phone.trim()) next.phone = "Please enter your contact number.";
      else if (!/^9[0-9]{9}$/.test(form.phone.trim()))
        next.phone = "Enter a valid Philippine mobile number (+63 9XX XXX XXXX).";
      if (!form.address.trim()) next.address = "Please enter your address.";
    }

    if (current === 2) {
      if (!form.serviceId) next.serviceId = "Please select a service.";
      if (!form.loadType) next.loadType = "Please select a load type.";
    }

    if (current === 3) {
      const now = new Date();
      if (!form.fulfillmentMethod)
        next.fulfillmentMethod = "Please choose a fulfillment method.";
      if (!form.paymentMethod) next.paymentMethod = "Please select a payment method.";
      if (!form.pickupDate) next.pickupDate = "Please choose a pickup date.";
      else if (form.pickupDate < getShopDate(now))
        next.pickupDate = "Pickup date cannot be in the past.";
      if (!pickupTime) next.pickupTime = "Please choose a pickup time.";
      else if (!hasPickupLeadTime(form.pickupDate, pickupTime, now))
        next.pickupTime = PICKUP_LEAD_TIME_MESSAGE;
      else if (!timeSlots.includes(pickupTime))
        next.pickupTime = "Please choose an available pickup time.";
    }

    return next;
  }

  function validateStep(current: number, pickupTime = form.pickupTime): boolean {
    const next = getStepErrors(current, pickupTime);
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function continueStep() {
    blurActiveElement();
    if (validateStep(step, pickerTime)) {
      if (step === 3) setField("pickupTime", pickerTime);
      setDirection("forward");
      navigationPending.current = true;
      setStep((value) => Math.min(value + 1, 4));
    }
  }

  function backStep() {
    setDirection("backward");
    navigationPending.current = true;
    setStep((value) => Math.max(value - 1, 1));
  }

  async function submitOrder() {
    setSubmitError(null);
    if (!validateStep(2) || !validateStep(3) || !validateStep(1)) {
      backStep();
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          phone: form.phone.trim() ? `+63${form.phone.trim()}` : "",
          address: form.address.trim(),
          service_id: form.serviceId,
          load_type: form.loadType,
          fulfillment_method: form.fulfillmentMethod,
          requested_payment_method: form.paymentMethod,
          special_instructions: form.instructions.trim() || null,
          pickup_date: form.pickupDate,
          pickup_time: form.pickupTime,
        }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.success) {
        setSubmitError(data?.error ?? "We couldn't submit your request. Please try again.");
        return;
      }

      try {
        window.localStorage.removeItem(BOOKING_FORM_STORAGE_KEY);
        window.localStorage.removeItem(BOOKING_STEP_STORAGE_KEY);
      } catch {
        // Storage unavailable — ignore.
      }
      router.push(`/confirmation?token=${encodeURIComponent(data.tracking_token)}`);
    } catch {
      setSubmitError("Unable to reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const submitDisabled = submitting || !selectedService;

  return (
    <div
      data-cy="booking-wizard"
      data-ready={cacheRestored}
      data-step={step}
      className="booking-page booking-flow"
    >
      <BookingHeader />

      <main className="booking-main water-background">
        <WaterBubbles />
        <div className="booking-shell">
          <div className="booking-intro">
            <span className="booking-eyebrow">
              Book a Laundry Service
            </span>
            <h1 ref={stepHeading} tabIndex={-1}>
              {STEP_HEADINGS[step - 1]}
            </h1>
            <p>{STEP_DESCRIPTIONS[step - 1]}</p>
          </div>

          <nav className="booking-progress" aria-label="Booking progress">
            <ol>
            {STEPS.map((item, index) => {
              const itemStep = index + 1;
              const active = itemStep === step;
              const complete = itemStep < step;
              return (
                <li key={item.number} data-state={active ? "active" : complete ? "complete" : "upcoming"} aria-current={active ? "step" : undefined}>
                    <span className="booking-progress-line" aria-hidden="true"><span /></span>
                    <span className="booking-step-marker" aria-hidden="true">
                      {complete ? <Check className="booking-check" size={18} strokeWidth={2} /> : item.number}
                    </span>
                    <span className="booking-step-label">
                      {item.title}
                      {complete ? <span className="sr-only">, completed</span> : null}
                    </span>
                </li>
              );
            })}
            </ol>
          </nav>

          <div className={`booking-panel ${step === 3 ? "booking-pickup-panel p-6 sm:p-9 lg:p-10" : ""}`}>
            <div key={step} className="booking-step-content" data-direction={direction}>
            {step === 1 ? (
              <div className="booking-customer-grid">
                <div className="booking-field">
                  <label htmlFor="name" className={labelClasses}>
                    Name <span className="text-red-500">*</span>
                  </label>
                  <div className="relative booking-input-wrap">
                    <User className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                    <input
                      data-cy="booking-name"
                      id="name"
                      type="text"
                      autoComplete="name"
                      maxLength={50}
                      aria-invalid={Boolean(errors.name)}
                      aria-describedby={errors.name ? "name-error" : undefined}
                      placeholder="e.g. Maria Santos"
                      value={form.name}
                      onChange={(event) => setField("name", event.target.value)}
                      className={inputClasses}
                    />
                  </div>
                  {errors.name ? (
                    <p id="name-error" role="alert" className="booking-error">{errors.name}</p>
                  ) : null}
                </div>

                <div className="booking-field">
                  <label htmlFor="phone" className={labelClasses}>
                    Contact Number <span className="text-red-500">*</span>
                  </label>
                  <div className="relative booking-input-wrap">
                    <Phone className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                    <span className="pointer-events-none absolute left-[2.7rem] top-1/2 -translate-y-1/2 text-[15px] font-semibold text-slate-600">
                      +63
                    </span>
                    <input
                      data-cy="booking-phone"
                      id="phone"
                      type="tel"
                      autoComplete="tel"
                      aria-invalid={Boolean(errors.phone)}
                      aria-describedby={errors.phone ? "phone-error" : undefined}
                      placeholder="917 123 4567"
                      value={formatPhoneCore(form.phone)}
                      onChange={(event) => setField("phone", phoneCore(event.target.value))}
                      className={phoneInputClasses}
                    />
                  </div>
                  {errors.phone ? (
                    <p id="phone-error" role="alert" className="booking-error">{errors.phone}</p>
                  ) : null}
                </div>

                <div className="booking-field booking-field-wide">
                  <label htmlFor="address" className={labelClasses}>
                    Address <span className="text-red-500">*</span>
                  </label>
                  <div className="relative booking-input-wrap">
                    <MapPin className="pointer-events-none absolute left-4 top-4 h-5 w-5 text-slate-400" />
                    <textarea
                      data-cy="booking-address"
                      id="address"
                      rows={3}
                      autoComplete="street-address"
                      aria-invalid={Boolean(errors.address)}
                      aria-describedby={errors.address ? "address-error" : undefined}
                      placeholder="e.g. 123 Rizal Street, Brgy. San Isidro"
                      value={form.address}
                      onChange={(event) => setField("address", event.target.value)}
                      className={`${inputClasses} resize-none py-3.5`}
                    />
                  </div>
                  {errors.address ? (
                    <p id="address-error" role="alert" className="booking-error">{errors.address}</p>
                  ) : null}
                </div>
              </div>
            ) : null}

            {step === 2 ? (
              <div className="booking-laundry-fields">
                <div>
                  <span className={labelClasses}>
                    Service Type <span className="text-red-500">*</span>
                  </span>
                  <div className="booking-service-grid" role="group" aria-label="Service type" aria-describedby={errors.serviceId ? "service-error" : undefined}>
                    {services.map((service) => {
                      const Icon = iconForService(service);
                      const selected = service.service_id === form.serviceId;
                      return (
                        <button
                          data-cy="service-option"
                          key={service.service_id}
                          type="button"
                          onClick={() => setField("serviceId", service.service_id)}
                          aria-pressed={selected}
                          className="booking-service-option"
                        >
                          <span className="booking-service-icon">
                            <Icon size={24} strokeWidth={1.7} aria-hidden="true" />
                          </span>
                          <span className="booking-selection-check" aria-hidden="true">
                            {selected ? <Check className="booking-check" size={14} strokeWidth={2} /> : null}
                          </span>
                          <span className="booking-service-copy">
                            <span className="booking-service-name">
                              {service.name}
                            </span>
                            <span className="booking-service-description">
                              {service.description}
                            </span>
                          </span>
                          <span className="booking-service-price">
                            From {formatCurrency(service.starting_price)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {errors.serviceId ? (
                    <p id="service-error" role="alert" className="booking-error">{errors.serviceId}</p>
                  ) : null}
                </div>

                <div>
                  <span className={labelClasses}>
                    Load Type <span className="text-red-500">*</span>
                  </span>
                  <div className="booking-load-grid" role="group" aria-label="Load type" aria-describedby={errors.loadType ? "load-error" : undefined}>
                    {LOAD_TYPES.map((loadType, index) => {
                      const selected = form.loadType === loadType;
                      return (
                        <button
                          data-cy={`load-type-${loadType}`}
                          key={loadType}
                          type="button"
                          onClick={() => setField("loadType", loadType)}
                          aria-pressed={selected}
                          className="booking-load-option"
                        >
                          <span className="booking-selection-check" aria-hidden="true">
                            {selected ? <Check className="booking-check" size={14} strokeWidth={2} /> : null}
                          </span>
                          <LaundryLoadArt size={index} />
                          <span className="booking-load-name">{loadType}</span>
                          <span className="booking-load-capacity">
                            {LOAD_TYPE_LABELS[loadType]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {errors.loadType ? (
                    <p id="load-error" role="alert" className="booking-error">{errors.loadType}</p>
                  ) : null}
                </div>

                <div>
                  <label htmlFor="instructions" className={labelClasses}>
                    Special Instructions
                  </label>
                  <textarea
                    id="instructions"
                    rows={3}
                    placeholder="e.g. Use unscented detergent, separate delicate clothes..."
                    value={form.instructions}
                    onChange={(event) => setField("instructions", event.target.value)}
                    className="booking-input booking-instructions"
                  />
                </div>
              </div>
            ) : null}

            {step === 3 ? (
              <div className="space-y-5">
                <div>
                  <span className={labelClasses}>
                    Fulfillment Method <span className="text-red-500">*</span>
                  </span>
                  <div className="grid grid-cols-2 gap-3">
                    {FULFILLMENT_METHODS.map((method) => {
                      const selected = form.fulfillmentMethod === method;
                      const fee = getDeliveryFee(method);
                      return (
                        <button
                          data-cy={`fulfillment-${method}`}
                          key={method}
                          type="button"
                          onClick={() => setField("fulfillmentMethod", method)}
                          aria-pressed={selected}
                          className={`rounded-2xl px-3 py-4 text-center ring-1 transition-all ${
                            selected
                              ? "bg-brand-500 text-white ring-2 ring-brand-500 shadow-lg shadow-brand-500/25"
                              : "bg-slate-50 text-slate-700 ring-slate-200 hover:ring-brand-300"
                          }`}
                        >
                          <span className="block text-base font-extrabold">{method}</span>
                          <span
                            className={`mt-1 hidden text-xs font-medium sm:block ${
                              selected ? "text-brand-50" : "text-slate-500"
                            }`}
                          >
                            {FULFILLMENT_METHOD_LABELS[method]}
                          </span>
                          {fee > 0 ? (
                            <span className="mt-1 block text-xs font-semibold">
                              +{formatCurrency(fee)} delivery fee
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                  {errors.fulfillmentMethod ? (
                    <p className="mt-1.5 text-sm font-medium text-red-600">
                      {errors.fulfillmentMethod}
                    </p>
                  ) : null}
                </div>
                <div>
                  <label htmlFor="pickupDate" className={labelClasses}>
                    Preferred Pickup Date <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <CalendarDays className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                    <input
                      data-cy="pickup-date"
                      id="pickupDate"
                      type="date"
                      min={today}
                      value={form.pickupDate}
                      onChange={(event) => setField("pickupDate", event.target.value)}
                      className={inputClasses}
                    />
                  </div>
                  {errors.pickupDate ? (
                    <p className="mt-1.5 text-sm font-medium text-red-600">{errors.pickupDate}</p>
                  ) : null}
                </div>

                <div role="group" aria-labelledby="pickup-time-label">
                  <span id="pickup-time-label" className={labelClasses}>
                    Preferred Pickup Time <span className="text-red-500">*</span>
                  </span>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3">
                    {pickerTime ? (
                      <>
                        <PickupTimePicker key={form.pickupDate} slots={availableTimes} value={pickerTime} onChange={selectPickupTime} />
                        <p className="mt-2 text-center text-xs text-slate-600">Swipe or scroll to change the time.</p>
                      </>
                    ) : (
                      <p className="px-2 py-2 text-sm text-slate-500">
                        {form.pickupDate ? "No pickup times are available. Please choose another date."
                          : "Choose a pickup date to see available times."}
                      </p>
                    )}
                  </div>
                  {form.pickupTime && pickerTime && form.pickupTime !== pickerTime ? (
                    <p role="status" className="mt-1.5 text-sm text-slate-600">
                      Your previous pickup time is no longer available.
                    </p>
                  ) : form.pickupDate === today && pickerTime ? (
                    <p className="mt-1.5 text-sm text-slate-600">
                      Same-day pickups require at least one hour of notice.
                    </p>
                  ) : null}
                  {errors.pickupTime ? (
                    <p className="mt-1.5 text-sm font-medium text-red-600">{errors.pickupTime}</p>
                  ) : null}
                </div>

                <div className="flex items-start gap-3 rounded-2xl border border-brand-100 bg-brand-50 px-4 py-3.5">
                  <Clock className="mt-0.5 h-5 w-5 shrink-0 text-brand-500" />
                  <p className="text-sm leading-relaxed text-brand-800">
                    Pickup times are subject to availability. We&apos;ll confirm your preferred
                    time after accepting your order.
                  </p>
                </div>
                <div>
                  <span className={labelClasses}>
                    Payment Method <span className="text-red-500">*</span>
                  </span>
                  <div className="grid grid-cols-2 gap-3">
                    {PAYMENT_METHODS.map((method) => {
                      const selected = form.paymentMethod === method;
                      return (
                        <button
                          data-cy={`payment-${method}`}
                          key={method}
                          type="button"
                          onClick={() => setField("paymentMethod", method)}
                          aria-pressed={selected}
                          className={`rounded-2xl px-3 py-4 text-center ring-1 transition-all ${
                            selected
                              ? "bg-brand-500 text-white ring-2 ring-brand-500 shadow-lg shadow-brand-500/25"
                              : "bg-slate-50 text-slate-700 ring-slate-200 hover:ring-brand-300"
                          }`}
                        >
                          <span className="block text-base font-extrabold">{method}</span>
                          <span
                            className={`mt-1 hidden text-xs font-medium sm:block ${
                              selected ? "text-brand-50" : "text-slate-500"
                            }`}
                          >
                            {paymentDescription(method, form.fulfillmentMethod)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {errors.paymentMethod ? (
                    <p className="mt-1.5 text-sm font-medium text-red-600">
                      {errors.paymentMethod}
                    </p>
                  ) : null}
                </div>

                {form.paymentMethod === "GCash" ? (
                  <div className="rounded-2xl border border-brand-100 bg-brand-50/70 p-4 sm:p-5">
                    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
                      <button
                        type="button"
                        onClick={() => setGcashQrOpen(true)}
                        aria-label="View GCash QR code"
                        className="shrink-0 cursor-zoom-in rounded-2xl bg-white p-2 text-left ring-1 ring-brand-100 transition-shadow hover:ring-2 hover:ring-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
                      >
                        <Image
                          src={gcashQrPath}
                          alt="GCash QR code"
                          width={400}
                          height={400}
                          className="h-36 w-36 object-contain"
                        />
                      </button>
                      <div className="text-center sm:text-left">
                        <p className="text-sm font-extrabold text-brand-900">Pay with GCash</p>
                        <p className="mt-1.5 text-sm leading-relaxed text-brand-800">
                          Scan the QR code with the GCash app, or send the amount to the GCash
                          number below. Include your order reference in the remarks.
                        </p>
                        <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 ring-1 ring-brand-100 sm:max-w-xs">
                          <span className="text-sm font-semibold text-slate-600">
                            Amount to send
                          </span>
                          <span className="text-xl font-extrabold text-brand-600">
                            {estimatedTotal !== null ? formatCurrency(estimatedTotal) : "—"}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs font-medium text-brand-700">
                          Based on the starting price. Final amount may be adjusted after weighing
                          your laundry.
                        </p>
                        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                          <span className="rounded-xl bg-white px-3 py-2 font-mono text-base font-extrabold tracking-wider text-brand-900 ring-1 ring-brand-100">
                            {gcashNumber}
                          </span>
                          <button
                            type="button"
                            onClick={copyGcashNumber}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-600"
                          >
                            <Copy className="h-4 w-4" />
                            {gcashCopied ? "Copied" : "Copy number"}
                          </button>
                        </div>
                        <p className="mt-2.5 text-xs font-medium text-brand-700">
                          {isDeliveryFulfillment(form.fulfillmentMethod)
                            ? "The rider or shop will confirm your payment."
                            : "The shop will confirm your payment."}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : null}

                {form.paymentMethod === "Cash" ? (
                  <div className="flex items-start gap-3 rounded-2xl border border-brand-100 bg-brand-50 px-4 py-3.5">
                    <Banknote className="mt-0.5 h-5 w-5 shrink-0 text-brand-500" />
                    <p className="text-sm leading-relaxed text-brand-800">
                      Please prepare the exact amount in cash. {paymentDescription("Cash", form.fulfillmentMethod)}
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}

            {step === 4 ? (
              <div className="booking-receipt">
                <div className="booking-receipt-heading">
                  <WashingMachine size={22} strokeWidth={1.7} aria-hidden="true" />
                  <span>Your laundry, all lined up.</span>
                </div>
                <section className="booking-review-section">
                  <h2><User size={19} strokeWidth={1.7} aria-hidden="true" />Customer Information</h2>
                  <dl className="booking-review-details">
                    <ReviewRow label="Name" value={form.name.trim()} />
                    <ReviewRow label="Phone" value={form.phone.trim() ? `+63 ${formatPhoneCore(form.phone.trim())}` : "—"} />
                    <ReviewRow label="Address" value={form.address.trim() || "—"} />
                  </dl>
                </section>

                <section className="booking-review-section">
                  <h2><Shirt size={19} strokeWidth={1.7} aria-hidden="true" />Laundry Details</h2>
                  <dl className="booking-review-details">
                    <ReviewRow label="Service" value={selectedService?.name ?? "—"} />
                    <ReviewRow
                      label="Load Type"
                      value={form.loadType ? LOAD_TYPE_LABELS[form.loadType as (typeof LOAD_TYPES)[number]] : "—"}
                    />
                    <ReviewRow
                      label="Special Instructions"
                      value={form.instructions.trim() || "—"}
                    />
                  </dl>
                </section>

                <section className="booking-review-section">
                  <h2><CalendarDays size={19} strokeWidth={1.7} aria-hidden="true" />Pickup &amp; Payment</h2>
                  <dl className="booking-review-details">
                    <ReviewRow
                      label="Method"
                      value={form.fulfillmentMethod || "—"}
                      description={FULFILLMENT_METHOD_LABELS[form.fulfillmentMethod as (typeof FULFILLMENT_METHODS)[number]]}
                    />
                    <ReviewRow
                      label="Payment Method"
                      value={form.paymentMethod || "—"}
                      description={paymentDescription(form.paymentMethod, form.fulfillmentMethod)}
                    />
                    {deliveryFee > 0 ? (
                      <ReviewRow label="Delivery Fee" value={formatCurrency(deliveryFee)} />
                    ) : null}
                    <ReviewRow
                      label="Date & Time"
                      value={
                        form.pickupDate && form.pickupTime
                          ? formatPickupDisplay(form.pickupDate, form.pickupTime)
                          : "—"
                      }
                    />
                  </dl>
                </section>

                <div className="booking-estimate">
                  <span>Estimated Total</span>
                  <strong>
                    {estimatedTotal !== null ? formatCurrency(estimatedTotal) : "—"}
                  </strong>
                </div>
                <p className="booking-price-disclaimer">
                  Final amount may be adjusted after weighing your laundry.
                </p>
              </div>
            ) : null}

            {submitError ? (
              <div
                role="alert"
                className="booking-submit-error"
              >
                {submitError}
              </div>
            ) : null}
            </div>

            <div className="booking-actions">
              {step === 1 ? (
                <Link
                  href="/"
                  className="booking-button booking-button-secondary"
                >
                  Cancel
                </Link>
              ) : (
                <button
                  type="button"
                  onPointerDown={blurActiveElement}
                  onClick={backStep}
                  className="booking-button booking-button-secondary"
                >
                  Back
                </button>
              )}

              {step < 4 ? (
                <button
                  data-cy="booking-continue"
                  type="button"
                  onPointerDown={blurActiveElement}
                  disabled={step === 1 && Object.keys(getStepErrors(1)).length > 0}
                  onClick={continueStep}
                  className="booking-button booking-button-primary"
                >
                  Continue
                </button>
              ) : (
                <button
                  data-cy="booking-submit"
                  type="button"
                  onPointerDown={blurActiveElement}
                  onClick={submitOrder}
                  disabled={submitDisabled}
                  aria-busy={submitting}
                  className="booking-button booking-button-primary booking-submit"
                >
                  {submitting ? (
                    <>
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    <>
                      Submit Laundry Request
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
          <p className="booking-bottom-note">A little care for your clothes. A little more time for you.</p>
        </div>
      </main>
      {gcashQrOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="GCash QR code"
          onClick={() => setGcashQrOpen(false)}
        >
          <div
            className="relative max-h-[90vh] max-w-[90vw] rounded-3xl bg-white p-3 shadow-2xl sm:p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setGcashQrOpen(false)}
              aria-label="Close GCash QR code"
              className="absolute -right-2 -top-2 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-white shadow-lg transition-colors hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-white"
            >
              <X className="h-5 w-5" />
            </button>
            <Image
              src={gcashQrPath}
              alt="GCash QR code enlarged"
              width={720}
              height={720}
              className="max-h-[82vh] max-w-[82vw] object-contain"
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ReviewRow({ label, value, description }: { label: string; value: string; description?: string }) {
  return (
    <div className="booking-review-row">
      <dt>{label}</dt>
      <dd>
        {value}
        {description ? <small className="booking-review-description">{description}</small> : null}
      </dd>
    </div>
  );
}
