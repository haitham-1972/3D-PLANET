// Live print status from Bambu Cloud. Bambu has no official public REST API;
// the usual route is the cloud MQTT broker (us.mqtt.bambulab.com:8883) with the
// shop account token, subscribing to device/<serial>/report. Run that in a small
// worker that writes progress into Supabase `print_jobs`, and read it here.
export async function GET(req: Request) {
  const order = new URL(req.url).searchParams.get("order");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !order) return Response.json({ error: "Bambu tracking not configured" }, { status: 501 });
  const r = await fetch(`${url}/rest/v1/print_jobs?order_id=eq.${encodeURIComponent(order)}&select=*&order=updated_at.desc&limit=1`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  const [job] = await r.json();
  if (!job) return Response.json({ state: "queued", progress: 0, layer: 0, totalLayers: 0, remainingMin: 0, printer: "—" });
  return Response.json({ state: job.state, progress: job.progress, layer: job.layer, totalLayers: job.total_layers, remainingMin: job.remaining_min, printer: job.printer });
}
