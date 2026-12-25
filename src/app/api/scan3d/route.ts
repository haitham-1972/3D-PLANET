// Photo -> 3D model, server side, through fal.ai.
// Main: Meshy 7.5 multi-image (up to 4 views of the object from around it), shape only.
// Fallback: Hunyuan3D v3.1 Pro (front + optional back) if Meshy refuses the job.
// The key stays on the server: set FAL_KEY in Vercel (Production) and redeploy.
// GET ?ping=1 tells the scan page whether the key is there.
//   POST  multipart: view (1-4, in order around the object)  -> { id }
//         (older pages send front / back: still accepted)
//   GET   ?id=...                                              -> { status, position?, url? }
// Price (Dec 2026): Meshy 7.5 $1.20 textured ($0.80 untextured); Rodin 2.5 $0.40; Hunyuan $0.375, +$0.15 with a back photo.
// Default engine "both": Meshy + Rodin together ($1.60 a scan), the customer picks the closer one.
import { fal } from "@fal-ai/client";

const MESHY = process.env.FAL_MULTI_IMAGE_TO_3D_MODEL || "meshy/v7.5/multi-image-to-3d";
const HUNYUAN = process.env.FAL_IMAGE_TO_3D_MODEL || "fal-ai/hunyuan-3d/v3.1/pro/image-to-3d";
const RODIN = process.env.FAL_RODIN_MODEL || "fal-ai/hyper3d/rodin/v2.5";
// the job id the page gets carries which model made it: "m_<id>" Meshy, "h_<id>" Hunyuan, "r_<id>" Rodin
const modelOf = (id: string) => (id.startsWith("h_") ? HUNYUAN : id.startsWith("r_") ? RODIN : MESHY);
// which engine builds the model: env SCAN3D_ENGINE (meshy | rodin | hunyuan); the admin can force one per request to compare
const ENGINES = ["both", "meshy", "rodin", "hunyuan"] as const; // both = Meshy + Rodin, the customer picks the closer one
type Engine = (typeof ENGINES)[number];
const DEFAULT_ENGINE: Engine = (ENGINES as readonly string[]).includes(process.env.SCAN3D_ENGINE || "") ? (process.env.SCAN3D_ENGINE as Engine) : "both";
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
  const ok = (b: FormDataEntryValue | null): b is File => b instanceof Blob && b.type.startsWith("image/") && b.size <= MAX_BYTES;
  let views = form.getAll("view").filter(ok).slice(0, 4);
  if (!views.length) views = [form.get("front"), form.get("back")].filter(ok);
  if (!views.length) return Response.json({ error: "bad_image" }, { status: 400 });
  const urls = await Promise.all(views.map((v) => fal.storage.upload(v)));
  const forced = form.get("engine"), admin = form.get("admin") === (process.env.ADMIN_PASSWORD || process.env.NEXT_PUBLIC_ADMIN_PASSWORD || "1234");
  let engine: Engine = admin && typeof forced === "string" && (ENGINES as readonly string[]).includes(forced) ? (forced as Engine) : DEFAULT_ENGINE;
  if (engine === "both" && form.get("single") === "1") engine = "meshy"; // pages that show one model only

  if (engine === "hunyuan") return hunyuan(urls);
  const ids = (await Promise.all([
    engine !== "rodin" ? meshy(urls) : null,
    engine !== "meshy" ? rodin(urls) : null,
  ])).filter((x): x is string => !!x);
  if (!ids.length) return hunyuan(urls);
  return Response.json({ id: ids[0], ids });
}

async function meshy(urls: string[]) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { request_id } = await fal.queue.submit(MESHY as any, { input: {
      image_urls: urls,
      should_texture: true,         // the colours are carved into the shape on the page (eyes, brows, beard): $1.20 instead of $0.80
      texture_resolution: "2k",
      should_remesh: true,          // keep it to target_polycount (raw output can be 3M+ triangles, too heavy for phones)
      target_polycount: 300000,     // Meshy's maximum: finer face and surface detail
      symmetry_mode: "off",         // real faces and objects aren't perfectly symmetric; keep them as photographed
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any });
    return `m_${request_id}`;
  } catch (e) { console.error("scan3d meshy submit failed", (e as Error).message); return null; }
}

async function rodin(urls: string[]) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { request_id } = await fal.queue.submit(RODIN as any, { input: {
      image_urls: urls.slice(0, 5),
      tier: "Gen-2.5-High",
      geometry_file_format: "glb",
      material: "PBR",             // colour texture, carved into the shape on the page (same $0.40)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any });
    return `r_${request_id}`;
  } catch (e) { console.error("scan3d rodin submit failed", (e as Error).message); return null; }
}

async function hunyuan(urls: string[]) {
  const input: Record<string, unknown> = { input_image_url: urls[0], generate_type: "Geometry" };
  if (urls.length >= 3) input.back_image_url = urls[2]; // views go round the object: the 3rd of 4 is the back
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { request_id } = await fal.queue.submit(HUNYUAN as any, { input: input as any });
  return Response.json({ id: `h_${request_id}` });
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
  const model = modelOf(id), requestId = id.replace(/^[mhr]_/, "");
  const st = await fal.queue.status(model, { requestId });
  if (st.status !== "COMPLETED") {
    return Response.json({ status: st.status, position: "queue_position" in st ? st.queue_position : undefined });
  }
  const res = await fal.queue.result(model, { requestId });
  const d = res.data as { model_glb?: { url: string }; model_mesh?: { url: string }; model_urls?: { glb?: { url: string } } };
  const url = d.model_glb?.url || d.model_urls?.glb?.url || d.model_mesh?.url;
  if (!url) return Response.json({ status: "FAILED" }, { status: 502 });
  return Response.json({ status: "COMPLETED", url });
}
