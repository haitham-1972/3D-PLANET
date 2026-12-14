/// <reference lib="webworker" />
// Builds lithophane meshes off the page so the browser never freezes.
import { lithoShapeGeometry, type LithoKind, type LithoQuality } from "./lithophane";

self.onmessage = async (e: MessageEvent<{ kind: LithoKind; bitmaps: (ImageBitmap | null)[]; boost: boolean; side: number; quality: LithoQuality }>) => {
  try {
    const { kind, bitmaps, boost, side, quality } = e.data;
    const g = await lithoShapeGeometry(kind, bitmaps, boost, side, quality);
    const pos = g.getAttribute("position").array as Float32Array, th = g.getAttribute("thick").array as Float32Array, nor = g.getAttribute("normal").array as Float32Array;
    (self as unknown as Worker).postMessage({ pos, th, nor }, [pos.buffer, th.buffer, nor.buffer]);
  } catch (err) {
    (self as unknown as Worker).postMessage({ error: String(err) });
  }
};
