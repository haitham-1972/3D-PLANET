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
    const out: Blob[] = [];
    for (let i = 0; i < count; i++) {
      const t = (dur * (i + 0.5)) / count;
      if (Math.abs(v.currentTime - t) > 0.01) { v.currentTime = t; await once(v, "seeked", 8000); }
      out.push(await shrink(v, v.videoWidth, v.videoHeight));
    }
    return out;
  } finally { URL.revokeObjectURL(v.src); }
}

async function shrink(src: CanvasImageSource, w: number, h: number, max = 1280): Promise<Blob> {
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext("2d")!.drawImage(src, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.88));
}

async function shrinkFile(f: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(f);
  const b = await shrink(bmp, bmp.width, bmp.height); bmp.close(); return b;
}

/** Up to 4 views spread round the object (front, side, back, other side), in that order. */
export async function pickViews(files: Blob[]): Promise<Blob[]> {
  const vid = files.find(isVideo);
  if (vid) return videoFrames(vid, 4);
  const imgs = files.filter((f) => !isVideo(f));
  if (!imgs.length) throw new Error("no_images");
  const n = Math.min(4, imgs.length);
  const picks = Array.from({ length: n }, (_, i) => imgs[Math.floor((i * imgs.length) / n)]);
  return Promise.all(picks.map(shrinkFile));
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function photosTo3D(files: Blob[], onStatus: (s: AIStatus) => void): Promise<{ mesh: Mesh; report: MeshReport; stl: Blob }> {
  onStatus({ phase: "prepare" });
  const views = await pickViews(files);
  onStatus({ phase: "upload" });
  const fd = new FormData(); views.forEach((v, i) => fd.append("view", v, `view${i + 1}.jpg`));
  const sub = await fetch("/api/scan3d", { method: "POST", body: fd });
  if (!sub.ok) { const j = await sub.json().catch(() => ({})); throw new Error(j.detail ? `${j.error}: ${j.detail}` : j.error || `submit_failed ${sub.status}`); }
  const { id } = await sub.json();
  const started = Date.now();
  let url = "";
  while (!url) {
    await wait(3000);
    if (Date.now() - started > 8 * 60 * 1000) throw new Error("timeout");
    const r = await fetch(`/api/scan3d?id=${encodeURIComponent(id)}`);
    const s = await r.json();
    if (s.status === "COMPLETED" && s.url) url = s.url;
    else if (s.status === "IN_QUEUE") onStatus({ phase: "queue", position: s.position });
    else if (s.status === "IN_PROGRESS") onStatus({ phase: "build" });
    else if (!r.ok) throw new Error(s.detail ? `${s.error}: ${s.detail}` : s.error || `failed ${r.status}`);
  }
  onStatus({ phase: "download" });
  const gr = await fetch(url).catch(() => null);
  if (!gr || !gr.ok) throw new Error(`download_failed ${gr?.status ?? ""}`);
  const glb = await gr.arrayBuffer();
  onStatus({ phase: "repair" });
  const raw = fitTo(await readGLB(glb), DEFAULT_SIZE_MM);
  const done = await processMesh(raw, glb.byteLength / 1048576);
  return { mesh: done.mesh, report: done.report, stl: done.stl };
}
