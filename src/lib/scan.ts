"use client";
import * as THREE from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { config, isScanPipelineOn } from "./config";

export const PIPELINE_STEPS = [
  { id: "cloud", ar: "سحابة النقاط من المسح", en: "Point cloud from scan" },
  { id: "mesh", ar: "تحويل إلى مجسم (Mesh)", en: "Convert to mesh" },
  { id: "improve", ar: "تحسين: إزالة التشويش، سد الفتحات، تنعيم، إصلاح", en: "Improve: remove noise, close holes, smooth, repair" },
  { id: "compress", ar: "ضغط مع الحفاظ على الشكل 100%", en: "Compress, keeping shape 100%" },
  { id: "stl", ar: "تحويل إلى STL", en: "Convert to STL" },
  { id: "preview", ar: "معاينة مجانية قبل الدفع", en: "Free preview before payment" },
] as const;

export type PipelineResult = {
  hi: THREE.BufferGeometry;      // high-detail STL for printing
  light: THREE.BufferGeometry;   // decimated file for phone preview
  holes: number;
  before: { mb: number; tris: number };
  after: { mb: number; tris: number };
};

/** Demo object: a scanned "vase" (Z-up, mm). `holes` removes a few faces like a real scan gap. */
export function demoScanGeometry(segments = 96, holes = true) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 40; i++) {
    const y = (i / 40) * 110;
    const r = 26 + 12 * Math.sin((i / 40) * Math.PI * 1.1) - 6 * Math.sin((i / 40) * Math.PI * 3);
    pts.push(new THREE.Vector2(Math.max(4, r), y));
  }
  pts.unshift(new THREE.Vector2(0, 0)); pts.push(new THREE.Vector2(0, 110));
  let g: THREE.BufferGeometry = new THREE.LatheGeometry(pts, segments);
  g.rotateX(Math.PI / 2); // Y-up -> Z-up
  g = g.toNonIndexed();
  if (holes) {
    const pos = g.getAttribute("position") as THREE.BufferAttribute;
    const arr = Array.from(pos.array as Float32Array);
    const tri = arr.length / 9; const keep: number[] = [];
    for (let t = 0; t < tri; t++) {
      const z = arr[t * 9 + 2], x = arr[t * 9], y = arr[t * 9 + 1];
      const ang = Math.atan2(y, x);
      const gap = (z > 60 && z < 68 && ang > 0.2 && ang < 0.35) || (z > 20 && z < 25 && ang > -2.1 && ang < -2.0);
      if (!gap) keep.push(...arr.slice(t * 9, t * 9 + 9));
    }
    g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(keep, 3));
  }
  g.computeVertexNormals();
  return g;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Backend pipeline. Live: uploads frames to SCAN_PIPELINE_URL which runs
 * photogrammetry (e.g. COLMAP/OpenMVS or Apple Object Capture) -> mesh ->
 * repair (noise/holes/smooth) -> quadric decimation -> STL, and polls status.
 * Demo: simulates each stage on a sample scan.
 */
export async function runPipeline(frames: Blob[], onStep: (i: number, pct: number) => void): Promise<PipelineResult> {
  if (isScanPipelineOn()) {
    const fd = new FormData();
    frames.forEach((f, i) => fd.append("frames", f, `frame_${i}.jpg`));
    const { jobId } = await (await fetch(`${config.scanPipeline.endpoint}/jobs`, { method: "POST", body: fd })).json();
    for (;;) {
      await wait(2000);
      const s = await (await fetch(`${config.scanPipeline.endpoint}/jobs/${jobId}`)).json();
      onStep(s.step, s.pct);
      if (s.done) {
        const { STLLoader } = await import("three/examples/jsm/loaders/STLLoader.js");
        const loader = new STLLoader();
        const hi = loader.parse(await (await fetch(s.stlUrl)).arrayBuffer());
        const light = loader.parse(await (await fetch(s.previewUrl)).arrayBuffer());
        return { hi, light, holes: s.holes, before: s.before, after: s.after };
      }
    }
  }
  for (let i = 0; i < PIPELINE_STEPS.length; i++) {
    for (let p = 0; p <= 100; p += 20) { onStep(i, p); await wait(140 + i * 40); }
  }
  const hi = demoScanGeometry(160, true);
  const light = demoScanGeometry(32, true);
  return { hi, light, holes: 2, before: { mb: 500, tris: 2_000_000 }, after: { mb: 20, tris: 200_000 } };
}

/** Paid hole-fix (30 AED) returns a watertight version. */
export async function fixHoles(): Promise<THREE.BufferGeometry> {
  await wait(1200);
  return demoScanGeometry(160, false);
}

export function stlBlob(g: THREE.BufferGeometry) {
  const mesh = new THREE.Mesh(mergeVertices(g.clone()));
  const data = new STLExporter().parse(mesh, { binary: true }) as DataView;
  return new Blob([data.buffer as ArrayBuffer], { type: "model/stl" });
}
export function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
