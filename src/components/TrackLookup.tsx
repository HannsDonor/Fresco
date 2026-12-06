"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, CircleAlert, Hash, History, LoaderCircle, Radar } from "lucide-react";
import { TRACKING_TOKEN_STORAGE_KEY } from "@/lib/constants";
import BookingHeader from "./BookingHeader";
import WaterBubbles from "./WaterBubbles";
import "@/app/booking.css";
import "@/app/tracking-lookup.css";

const SAVED_TOKEN_EVENT = "fresco-track-saved-token";

function readSavedToken(): string {
  if (typeof window === "undefined") return "";
  try {
    return (window.localStorage.getItem(TRACKING_TOKEN_STORAGE_KEY) ?? "").toUpperCase();
  } catch {
    return "";
  }
}

function subscribeToSavedToken(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(SAVED_TOKEN_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(SAVED_TOKEN_EVENT, onStoreChange);
  };
}

function writeSavedToken(token: string) {
  try {
    window.localStorage.setItem(TRACKING_TOKEN_STORAGE_KEY, token);
  } catch {
    return;
  }
  window.dispatchEvent(new Event(SAVED_TOKEN_EVENT));
}

export default function TrackLookup() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const savedToken = useSyncExternalStore(subscribeToSavedToken, readSavedToken, () => "");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const token = (inputRef.current?.value ?? "").trim().toUpperCase();
    if (!token) {
      setError("Please enter your tracking ID.");
      return;
    }

    const normalized = /^TRK-[A-Z0-9]+$/.test(token)
      ? token
      : token.startsWith("TRK")
        ? token
        : `TRK-${token}`;

    writeSavedToken(normalized);

    setSubmitting(true);
    router.push(`/track/${encodeURIComponent(normalized)}`);
  }

  return (
    <div className="booking-page tracking-lookup">
      <BookingHeader />
      <main className="lookup-main water-background">
        <WaterBubbles />
        <section className="booking-panel lookup-panel" aria-labelledby="lookup-heading" data-submitting={submitting}>
          <div className="lookup-content">
            <div className="lookup-radar" aria-hidden="true">
              <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="1.7">
                <circle cx="32" cy="32" r="24" />
                <circle cx="32" cy="32" r="15" />
                <circle cx="32" cy="32" r="5" />
                <circle className="lookup-radar-dot" cx="21" cy="22" r="2.5" />
                <g className="lookup-radar-sweep"><path d="M32 32h24" strokeLinecap="round" /></g>
              </svg>
            </div>
            <header className="lookup-intro">
              <h1 id="lookup-heading">Track My Laundry</h1>
              <p>From fresh wash to ready to wear. Enter your tracking ID to see how your laundry is doing.</p>
            </header>
            <form data-cy="tracking-form" data-ready={ready} onSubmit={handleSubmit} className="lookup-form" aria-busy={submitting}>
              <label htmlFor="tracking-id">Tracking ID</label>
              <div className="lookup-input-wrap">
                <Hash size={19} strokeWidth={1.7} aria-hidden="true" />
                <input
                  data-cy="tracking-input"
                  id="tracking-id"
                  key={savedToken}
                  ref={inputRef}
                  type="text"
                  inputMode="text"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="Enter your tracking ID"
                  defaultValue={savedToken}
                  onChange={(event) => {
                    event.target.value = event.target.value.toUpperCase();
                  }}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? "tracking-hint tracking-error" : "tracking-hint"}
                  className="booking-input lookup-input"
                />
              </div>
              <p id="tracking-hint" className="lookup-hint">You&apos;ll find it on your booking confirmation.</p>
              {error ? (
                <p id="tracking-error" className="booking-error lookup-error" role="alert">
                  <CircleAlert size={16} strokeWidth={1.7} aria-hidden="true" />{error}
                </p>
              ) : null}
              <button
                data-cy="tracking-submit"
                type="submit"
                disabled={submitting}
                aria-busy={submitting}
                className="booking-button booking-button-primary lookup-submit"
              >
                {submitting ? (
                  <LoaderCircle className="lookup-loader" size={19} strokeWidth={1.7} aria-hidden="true" />
                ) : (
                  <Radar size={19} strokeWidth={1.7} aria-hidden="true" />
                )}
                <span key={String(submitting)} aria-live="polite">{submitting ? "Opening your order..." : "Track My Laundry"}</span>
              </button>
            </form>
            <p className="lookup-account-note">No account needed. Just your tracking ID.</p>
          </div>
          {savedToken ? (
            <Link
              href={`/track/${encodeURIComponent(savedToken)}`}
              className="lookup-history"
            >
              <span className="lookup-history-icon"><History size={20} strokeWidth={1.7} aria-hidden="true" /></span>
              <span className="lookup-history-copy">View your last tracked order<span>{savedToken}</span></span>
              <ArrowRight className="lookup-history-arrow" size={18} strokeWidth={1.7} aria-hidden="true" />
            </Link>
          ) : null}
        </section>
      </main>
    </div>
  );
}
