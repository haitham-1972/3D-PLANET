"use client";
/**
 * Customer photos / video -> printable 3D model.
 * The browser picks the best front (and back) view, shrinks it, sends it to
 * /api/scan3d (fal.ai Meshy 7.5, Hunyuan3D as fallback; key on the server), polls until the model is
 * ready, then repairs + compresses the result with the same pipeline as uploads.
 */
import { useEffect, useState } from "react";
import { readGLB, fitTo, processMesh, type Mesh, type MeshReport } from "./meshtools";
import { isPreview } from "@/components/PreviewNav";

/** Is photo -> 3D available? Asks the server (FAL_KEY set?). */
export function useAIReady() {
  const [st, setSt] = useState<"checking" | "ready" | "off">(isPreview ? "off" : "checking");
  useEffect(() => {
    if (isPreview) return;
    fetch("/api/scan3d?ping=1").then((r) => r.json()).then((j) => setSt(j.ready ? "ready" : "off")).catch(() => setSt("off"));
  }, []);
  return st;
}

/** Hand a photo to the lithophane page (kept for this tab only). */
const LITHO_KEY = "3dp-litho-photo";
export async function sendToLithophane(file: Blob) {
  let small: Blob = file;
  try { small = await shrinkFile(file); } catch { /* browser can't decode it (e.g. HEIC on Chrome): pass as is */ }
  const url = await new Promise<string>((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result as string); fr.readAsDataURL(small); });
  try { sessionStorage.setItem(LITHO_KEY, url); } catch { /* storage full: page still opens */ }
}
export function takeLithophanePhoto(): string | null {
  try { const v = sessionStorage.getItem(LITHO_KEY); sessionStorage.removeItem(LITHO_KEY); return v; } catch { return null; }
}

export type AIStatus = { phase: "prepare" | "upload" | "queue" | "build" | "download" | "repair"; position?: number };
const DEFAULT_SIZE_MM = 100; // AI models have no real size: start at 10 cm, the customer can rescale

const isVideo = (f: Blob) => f.type.startsWith("video/") || (f instanceof File && /\.(mp4|mov|webm)$/i.test(f.name));

/** Wait for a media event, or give up after ms (some phones never fire it). */
function once(el: HTMLMediaElement, ev: string, ms: number) {
  return new Promise<void>((res, rej) => {
    const t = setTimeout(() => { el.removeEventListener(ev, ok); rej(new Error("video_unreadable")); }, ms);
    const ok = () => { clearTimeout(t); el.removeEventListener(ev, ok); res(); };
    el.addEventListener(ev, ok);
  });
}

const VIEW_MAX = 1600; // px, longest side of each view sent to the 3D model (4 views stay under the 4.5 MB upload limit)

async function videoFrames(file: Blob, count: number): Promise<Blob[]> {
  const v = document.createElement("video");
  v.muted = true; v.playsInline = true; v.preload = "auto";
  v.setAttribute("muted", ""); v.setAttribute("playsinline", "");
  v.src = URL.createObjectURL(file);
  try {
    v.load();
    await once(v, "loadeddata", 20000);
    // iPhone Safari only seeks a video that has started playing once
    try { await v.play(); v.pause(); } catch { /* not allowed: seeking usually still works */ }
    let dur = v.duration;
    if (!isFinite(dur) || dur <= 0) { v.currentTime = 1e7; await once(v, "seeked", 8000).catch(() => {}); dur = v.currentTime || 1; }
    // 3 candidate frames in each quarter of the video; keep the sharpest of each quarter
    const out: Blob[] = [];
    for (let i = 0; i < count; i++) {
      const c = document.createElement("canvas");
      let bestS = -1;
      for (const f of [0.2, 0.5, 0.8]) {
        const t = (dur * (i + f)) / count;
        if (Math.abs(v.currentTime - t) > 0.01) { v.currentTime = t; await once(v, "seeked", 8000); }
        const s = sharpness(v, v.videoWidth, v.videoHeight);
        if (s > bestS) { bestS = s; c.width = v.videoWidth; c.height = v.videoHeight; c.getContext("2d")!.drawImage(v, 0, 0); }
      }
      out.push(await shrink(c, c.width, c.height, VIEW_MAX));
    }
    return fitUpload(out);
  } finally { URL.revokeObjectURL(v.src); }
}

async function shrink(src: CanvasImageSource, w: number, h: number, max = 1280): Promise<Blob> {
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext("2d")!.drawImage(src, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob((b) => r(b!), "image/jpeg", max > 1280 ? 0.9 : 0.88));
}

async function shrinkFile(f: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(f);
  const b = await shrink(bmp, bmp.width, bmp.height); bmp.close(); return b;
}

/** How sharp a picture is (spread of the Laplacian on a small grey copy): blurred or shaky shots score low. */
function sharpness(src: CanvasImageSource, w: number, h: number) {
  const W = 160, H = Math.max(1, Math.round((W * h) / w));
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(src, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data; const g = new Float32Array(W * H);
  for (let i = 0; i < g.length; i++) g[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
  let m = 0, v = 0, n = 0;
  for (let y = 1; y < H - 1; y++) for (let k = y * W + 1; k < y * W + W - 1; k++) { const l = 4 * g[k] - g[k - 1] - g[k + 1] - g[k - W] - g[k + W]; m += l; v += l * l; n++; }
  m /= n; return v / n - m * m;
}

/** Up to 4 views spread round the object (front, side, back, other side), in that order:
 *  the shots are split into 4 equal parts of the walk round, and the sharpest of each part is sent. */
export async function pickViews(files: Blob[]): Promise<Blob[]> {
  const vid = files.find(isVideo);
  if (vid) return videoFrames(vid, 4);
  const imgs = files.filter((f) => !isVideo(f));
  if (!imgs.length) throw new Error("no_images");
  const n = Math.min(4, imgs.length);
  const out: Blob[] = [];
  for (let part = 0; part < n; part++) {
    const from = Math.floor((part * imgs.length) / n), to = Math.max(from + 1, Math.floor(((part + 1) * imgs.length) / n));
    const group = imgs.slice(from, to);
    const step = Math.max(1, Math.ceil(group.length / 8)); // look at up to 8 shots per part
    let best: { s: number; bmp: ImageBitmap } | null = null;
    for (let i = 0; i < group.length; i += step) {
      try {
        const bmp = await createImageBitmap(group[i]);
        const s = sharpness(bmp, bmp.width, bmp.height);
        if (!best || s > best.s) { best?.bmp.close(); best = { s, bmp }; } else bmp.close();
      } catch { /* undecodable shot: skip it */ }
    }
    if (best) { out.push(await shrink(best.bmp, best.bmp.width, best.bmp.height, VIEW_MAX)); best.bmp.close(); }
    else out.push(group[0]);
  }
  return fitUpload(out);
}

/** Keep the 4 views together under the server's upload limit: shrink again if a very detailed scene made them big. */
async function fitUpload(views: Blob[]): Promise<Blob[]> {
  if (views.reduce((a, b) => a + b.size, 0) <= 3.6 * 1048576) return views;
  return Promise.all(views.map(async (v) => { try { const bmp = await createImageBitmap(v); const b = await shrink(bmp, bmp.width, bmp.height, 1280); bmp.close(); return b; } catch { return v; } }));
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type AIResult = { mesh: Mesh; report: MeshReport; stl: Blob; engine: string };

/** Photos -> one or two 3D models (the server can build with two engines; the customer then picks the closer one). */
export async function photosTo3D(files: Blob[], onStatus: (s: AIStatus) => void, opts: { single?: boolean } = {}): Promise<AIResult[]> {
  onStatus({ phase: "prepare" });
  const views = await pickViews(files);
  onStatus({ phase: "upload" });
  const fd = new FormData(); views.forEach((v, i) => fd.append("view", v, `view${i + 1}.jpg`));
  if (opts.single) fd.append("single", "1");
  const sub = await fetch("/api/scan3d", { method: "POST", body: fd });
  if (!sub.ok) { const j = await sub.json().catch(() => ({})); throw new Error(j.detail ? `${j.error}: ${j.detail}` : j.error || `submit_failed ${sub.status}`); }
  const j = await sub.json() as { id: string; ids?: string[] };
  const ids = j.ids?.length ? j.ids : [j.id];
  const started = Date.now();
  // wait for every job; one that fails is dropped as long as another one worked
  const urls = await Promise.all(ids.map(async (id) => {
    while (Date.now() - started < 8 * 60 * 1000) {
      await wait(3000);
      const r = await fetch(`/api/scan3d?id=${encodeURIComponent(id)}`).catch(() => null);
      if (!r) continue;
      const s = await r.json().catch(() => ({}));
      if (s.status === "COMPLETED" && s.url) return { id, url: s.url as string };
      if (s.status === "IN_QUEUE") onStatus({ phase: "queue", position: s.position });
      else if (s.status === "IN_PROGRESS") onStatus({ phase: "build" });
      else if (!r.ok) return { id, err: s.detail ? `${s.error}: ${s.detail}` : s.error || `failed ${r.status}` };
    }
    return { id, err: "timeout" };
  }));
  const out: AIResult[] = []; let lastErr = "";
  onStatus({ phase: "download" });
  for (const u of urls) {
    if (!("url" in u) || !u.url) { lastErr = (u as { err?: string }).err || "failed"; continue; }
    try {
      const gr = await fetch(u.url);
      if (!gr.ok) throw new Error(`download_failed ${gr.status}`);
      const glb = await gr.arrayBuffer();
      onStatus({ phase: "repair" });
      const raw = fitTo(await readGLB(glb, { carve: true }), DEFAULT_SIZE_MM); // eyes, lids, brows, beard from the colours
      const done = await processMesh(raw, glb.byteLength / 1048576);
      out.push({ mesh: done.mesh, report: done.report, stl: done.stl, engine: u.id.slice(0, 1) });
    } catch (e) { lastErr = (e as Error).message; }
  }
  if (!out.length) throw new Error(lastErr || "failed");
  return out;
}
