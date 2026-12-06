import {
  FULFILLMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  type PaymentMethod,
} from "@/lib/constants";

export function isDeliveryFulfillment(method: string): boolean {
  return method === FULFILLMENT_METHODS[1];
}

export function paymentDescription(paymentMethod: string, fulfillmentMethod: string): string {
  if (paymentMethod === "Cash") {
    if (fulfillmentMethod === FULFILLMENT_METHODS[0]) {
      return "Pay in cash at the laundry shop.";
    }
    if (isDeliveryFulfillment(fulfillmentMethod)) {
      return "Pay the delivery rider in cash.";
    }
  }
  return PAYMENT_METHOD_LABELS[paymentMethod as PaymentMethod] ?? "";
}
