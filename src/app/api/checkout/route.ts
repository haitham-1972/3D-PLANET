// Creates a hosted payment session (Apple Pay + Google Pay + card) for the FULL amount.
// Wire one UAE-capable gateway here. Never trust the client amount in production:
// re-price the order server-side from Supabase before charging.
export async function POST(req: Request) {
  const { orderId, amount, currency } = await req.json();
  const key = process.env.PAYMENT_SECRET_KEY;
  if (!key) return Response.json({ error: "Payments not configured (set PAYMENT_SECRET_KEY)" }, { status: 501 });

  if (process.env.NEXT_PUBLIC_PAYMENT_PROVIDER === "stripe") {
    const body = new URLSearchParams({
      mode: "payment",
      "line_items[0][price_data][currency]": String(currency).toLowerCase(),
      "line_items[0][price_data][product_data][name]": `3D PLANET order ${orderId}`,
      "line_items[0][price_data][unit_amount]": String(amount),
      "line_items[0][quantity]": "1",
      client_reference_id: orderId,
      success_url: `${process.env.SITE_URL}/track#${orderId}`,
      cancel_url: `${process.env.SITE_URL}/checkout`,
    });
    const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST", headers: { Authorization: `Bearer ${key}`, "content-type": "application/x-www-form-urlencoded" }, body,
    });
    const s = await r.json();
    if (!r.ok) return Response.json({ error: s.error?.message ?? "Stripe error" }, { status: 502 });
    return Response.json({ redirectUrl: s.url, reference: s.id });
  }
  return Response.json({ error: "Unknown payment provider" }, { status: 501 });
}
