// Gateway calls this when payment succeeds -> mark order "paid" in Supabase
// (service-role key, server only) and push print jobs to the queue.
// TODO: verify the gateway signature before trusting the event.
export async function POST(req: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return new Response("not configured", { status: 501 });
  const event = await req.json();
  const orderId = event?.data?.object?.client_reference_id;
  if (!orderId) return new Response("ignored");
  await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/orders?id=eq.${encodeURIComponent(orderId)}`, {
    method: "PATCH",
    headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ status: "paid" }),
  });
  return new Response("ok");
}
