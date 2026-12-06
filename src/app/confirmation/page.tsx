import type { Metadata } from "next";
import OrderConfirmation from "@/components/OrderConfirmation";
import { bookingFont } from "@/lib/bookingFont";

export const metadata: Metadata = {
  title: "Laundry Request Submitted | FresCo",
  description:
    "Your laundry request has been submitted. Keep your tracking ID to monitor your order.",
};

export default async function ConfirmationPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  const token = params?.token ?? "";
  return <div className={bookingFont.className}><OrderConfirmation token={token} /></div>;
}
