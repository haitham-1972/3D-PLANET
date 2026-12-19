"use client";
import { lithoShapeGeometry, type LithoKind, type LithoQuality, type LithoCrop } from "./lithophane";
// Kept apart from lithophane.ts: the worker imports lithophane.ts, so it must not point back at the worker.

/**
 * Same as lithoShapeGeometry, but built in a background worker so the page never freezes.
 * Photos are copied to ImageBitmaps for the worker. Falls back to the page if workers are not available.
 */
export async function lithoShapeGeometryAsync(kind: LithoKind, srcs: (CanvasImageSource | null)[], boost: boolean, side = 0, quality: LithoQuality = "print", sizeMM = 100, signal?: AbortSignal, crops?: (LithoCrop | null)[]): Promise<import("three").BufferGeometry> {
  const THREE = await import("three");
  let worker: Worker | null = null;
  try { worker = new Worker(new URL("./litho.worker.ts", import.meta.url), { type: "module" }); } catch { worker = null; }
  if (!worker) return lithoShapeGeometry(kind, srcs, boost, side, quality, sizeMM, crops);
  const bitmaps = await Promise.all(srcs.map((s) => (s ? createImageBitmap(s as ImageBitmapSource) : Promise.resolve(null))));
  return new Promise((resolve, reject) => {
    const w = worker!;
    const stop = () => { w.terminate(); reject(new DOMException("aborted", "AbortError")); };
    signal?.addEventListener("abort", stop, { once: true });
    w.onmessage = (e: MessageEvent<{ pos?: Float32Array; th?: Float32Array; nor?: Float32Array; error?: string }>) => {
      signal?.removeEventListener("abort", stop); w.terminate();
      const { pos, th, nor, error } = e.data;
      if (error || !pos || !th || !nor) { lithoShapeGeometry(kind, srcs, boost, side, quality, sizeMM, crops).then(resolve, reject); return; }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("thick", new THREE.BufferAttribute(th, 1)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
      resolve(g);
    };
    w.onerror = () => { signal?.removeEventListener("abort", stop); w.terminate(); lithoShapeGeometry(kind, srcs, boost, side, quality, sizeMM, crops).then(resolve, reject); };
    w.postMessage({ kind, bitmaps, boost, side, quality, sizeMM, crops }, bitmaps.filter((b): b is ImageBitmap => !!b));
  });
}
