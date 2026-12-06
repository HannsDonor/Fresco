import type { Metadata } from "next";
import TrackLookup from "@/components/TrackLookup";
import { bookingFont } from "@/lib/bookingFont";

export const metadata: Metadata = {
  title: "Track My Laundry | FresCo",
  description:
    "Enter your tracking ID to see your laundry order's status anytime — no account required.",
};

export default function TrackingPage() {
  return <div className={bookingFont.className}><TrackLookup /></div>;
}
