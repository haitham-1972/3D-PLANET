import type { ZoneId } from "./data";

export const VAT_RATE = 0.05;
/** All prices already include 5% VAT; this returns the VAT part. */
export const vatPortion = (gross: number) => round2((gross * VAT_RATE) / (1 + VAT_RATE));
export const round2 = (n: number) => Math.round(n * 100) / 100;

export type DeliverySettings = { zones: Record<ZoneId, { fee: number; available: boolean }>; freeOver: number };
export function deliveryFee(zone: ZoneId | "", subtotal: number, d: DeliverySettings) {
  if (!zone) return 0;
  const z = d.zones[zone];
  if (!z || !z.available) return 0;
  return subtotal >= d.freeOver ? 0 : z.fee;
}
