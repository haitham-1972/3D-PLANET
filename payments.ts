"use client";
import { isPaymentsOn } from "./config";

export type PayMethod = "apple_pay" | "google_pay" | "card";
export type PayResult = { ok: true; reference: string; demo: boolean } | { ok: false; error: string };

/**
 * Takes FULL payment upfront. No cash on delivery anywhere.
 * Live mode: POST /api/checkout creates a payment session with the configured
 * gateway (Apple Pay / Google Pay / card) and the browser is redirected to it.
 * Demo mode (no keys): resolves after a short delay so the flow can be reviewed.
 */
export async function pay(orderId: string, amountAed: number, method: PayMethod): Promise<PayResult> {
  if (!isPaymentsOn()) {
    await new Promise((r) => setTimeout(r, 1200));
    return { ok: true, reference: `DEMO-${orderId}`, demo: true };
  }
  try {
    const res = await fetch("/api/checkout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ orderId, amount: Math.round(amountAed * 100), currency: "AED", method }),
    });
    const data = await res.json();
    if (data.redirectUrl) { window.location.href = data.redirectUrl; return { ok: true, reference: data.reference, demo: false }; }
    return { ok: false, error: data.error || "Payment failed" };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}
