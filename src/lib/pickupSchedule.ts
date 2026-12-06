const shopDateFormatter = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Manila",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export const PICKUP_LEAD_TIME_MESSAGE = "Choose a pickup time at least one hour from now.";

export function getShopDate(now: Date): string {
  return shopDateFormatter.format(now);
}

export function hasPickupLeadTime(date: string, time: string, now: Date): boolean {
  const pickup = Date.parse(`${date}T${time}:00+08:00`);
  return pickup - now.getTime() >= 60 * 60 * 1000;
}
