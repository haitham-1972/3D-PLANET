// Photo -> 3D model, server side, through fal.ai (Hunyuan3D v3.1 Pro).
// The key stays on the server: set FAL_KEY in Vercel (Production) and redeploy.
// GET ?ping=1 tells the scan page whether the key is there.
//   POST  multipart: front (required), back (optional)  -> { id }
//   GET   ?id=...                                        -> { status, position?, url? }
// Price (Dec 2026): $0.375 per model, +$0.15 when a back photo is added.
import { fal } from "@fal-ai/client";

const MODEL = process.env.FAL_IMAGE_TO_3D_MODEL || "fal-ai/hunyuan-3d/v3.1/pro/image-to-3d";
const MAX_BYTES = 4 * 1024 * 1024;     // per photo, after the browser has shrunk it
const DAILY_LIMIT = Number(process.env.SCAN3D_DAILY_LIMIT_PER_IP || 5);

// light abuse guard (per server instance): each preview costs real money
const hits = new Map<string, { day: string; n: number }>();
function allow(ip: string) {
  const day = new Date().toISOString().slice(0, 10);
  const h = hits.get(ip);
  if (!h || h.day !== day) { hits.set(ip, { day, n: 1 }); return true; }
  if (h.n >= DAILY_LIMIT) return false;
  h.n++; return true;
}

function ready() {
  if (!process.env.FAL_KEY) return false;
  fal.config({ credentials: process.env.FAL_KEY });
  return true;
}

export async function POST(req: Request) {
  try { return await post(req); } catch (e) { return failed(e); }
}

function failed(e: unknown) {
  // pass fal's reason through (e.g. no balance, bad key) so the page can show it
  const err = e as { message?: string; status?: number; body?: { detail?: unknown } };
  const detail = typeof err.body?.detail === "string" ? err.body.detail : JSON.stringify(err.body?.detail ?? err.message ?? "unknown").slice(0, 300);
  console.error("scan3d", err.status, detail);
  return Response.json({ error: "fal_error", status: err.status, detail }, { status: 502 });
}

async function post(req: Request) {
  if (!ready()) return Response.json({ error: "not_configured" }, { status: 501 });
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "local";
  if (!allow(ip)) return Response.json({ error: "daily_limit" }, { status: 429 });

  const form = await req.formData();
  const front = form.get("front"), back = form.get("back");
  if (!(front instanceof Blob) || !front.type.startsWith("image/") || front.size > MAX_BYTES) {
    return Response.json({ error: "bad_image" }, { status: 400 });
  }
  const input: Record<string, unknown> = {
    input_image_url: await fal.storage.upload(front),
    generate_type: "Geometry",   // shape only: we print in filament colours, no texture needed
  };
  if (back instanceof Blob && back.type.startsWith("image/") && back.size <= MAX_BYTES) {
    input.back_image_url = await fal.storage.upload(back);
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { request_id } = await fal.queue.submit(MODEL as any, { input: input as any });
  return Response.json({ id: request_id });
}

export async function GET(req: Request) {
  try { return await get(req); } catch (e) { return failed(e); }
}

async function get(req: Request) {
  const q = new URL(req.url).searchParams;
  if (q.has("ping")) return Response.json({ ready: !!process.env.FAL_KEY });
  if (!ready()) return Response.json({ error: "not_configured" }, { status: 501 });
  const id = q.get("id");
  if (!id || !/^[\w-]{8,80}$/.test(id)) return Response.json({ error: "bad_id" }, { status: 400 });
  const st = await fal.queue.status(MODEL, { requestId: id });
  if (st.status !== "COMPLETED") {
    return Response.json({ status: st.status, position: "queue_position" in st ? st.queue_position : undefined });
  }
  const res = await fal.queue.result(MODEL, { requestId: id });
  const d = res.data as { model_glb?: { url: string }; model_mesh?: { url: string }; model_urls?: { glb?: { url: string } } };
  const url = d.model_glb?.url || d.model_urls?.glb?.url || d.model_mesh?.url;
  if (!url) return Response.json({ status: "FAILED" }, { status: 502 });
  return Response.json({ status: "COMPLETED", url });
}
