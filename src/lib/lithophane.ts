"use client";
/**
 * Lithophane look: bright pixels -> thin plastic (0.8 mm), dark -> thick (3.0 mm).
 * Transmitted light ≈ exp(-k·thickness). We render a canvas that shows how the
 * print will look with the light behind it (lit 0..1) and contrast boost.
 */
export const LITHO = { side: 80, rim: 4, thinnest: 0.8, thickest: 3.0 };
const SIZE = 320;
export const LITHO_TEX = SIZE; // size of the preview canvases (fixed)

export async function loadImage(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

export function sampleImage(n: number): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = c.height = SIZE;
  const x = c.getContext("2d")!;
  const sky = x.createLinearGradient(0, 0, 0, SIZE);
  sky.addColorStop(0, "#9ab"); sky.addColorStop(1, "#eee"); x.fillStyle = sky; x.fillRect(0, 0, SIZE, SIZE);
  x.fillStyle = "#fff"; x.beginPath(); x.arc(80 + n * 50, 90, 34, 0, 7); x.fill();
  const hills = ["#555", "#333", "#222", "#444"];
  for (let i = 0; i < 3; i++) {
    x.fillStyle = hills[(i + n) % 4]; x.beginPath(); x.moveTo(0, SIZE);
    for (let k = 0; k <= 8; k++) x.lineTo((k / 8) * SIZE, 200 + i * 35 + Math.sin(k * 1.3 + n + i) * 30);
    x.lineTo(SIZE, SIZE); x.fill();
  }
  x.fillStyle = "#111"; x.font = "900 54px sans-serif"; x.textAlign = "center"; x.fillText(String(n + 1), SIZE / 2, SIZE - 30);
  return c;
}

/** Brightness 0..1 per pixel (after crop + optional contrast boost). */
export function brightness(src: CanvasImageSource | null, boost: boolean, size = SIZE) {
  const c = document.createElement("canvas"); c.width = c.height = size;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.fillStyle = "#fff"; x.fillRect(0, 0, size, size);
  if (src) {
    const w = (src as HTMLImageElement).naturalWidth || (src as HTMLCanvasElement).width;
    const h = (src as HTMLImageElement).naturalHeight || (src as HTMLCanvasElement).height;
    const s = Math.min(w, h);
    x.drawImage(src, (w - s) / 2, (h - s) / 2, s, s, 0, 0, size, size);
  }
  const d = x.getImageData(0, 0, size, size).data;
  const L = new Float32Array(size * size); let lo = 255, hi = 0;
  for (let i = 0, j = 0; i < d.length; i += 4, j++) { const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; L[j] = l; if (l < lo) lo = l; if (l > hi) hi = l; }
  const range = Math.max(1, hi - lo);
  for (let j = 0; j < L.length; j++) {
    let v = boost ? (L[j] - lo) / range : L[j] / 255;
    if (boost) v = v < 0.5 ? 2 * v * v : 1 - 2 * (1 - v) * (1 - v);
    L[j] = v;
  }
  return L;
}

/**
 * Real printable lithophane panel (Z-up, mm): 80×80 mm, 4 mm rim, image area
 * 0.8 mm (bright) to 3.0 mm (dark), flat back, closed solid -> STL-ready.
 */
export async function lithoPanelGeometry(src: CanvasImageSource | null, boost: boolean, grid = 144) {
  const THREE = await import("three");
  const { side, rim, thinnest, thickest } = LITHO;
  const rimH = thickest + 1;
  const G = grid, step = side / G;
  const inner = side - 2 * rim;
  const L = brightness(src, boost, 256);
  const h = (i: number, j: number) => {
    const x = i * step, y = j * step;
    if (x <= rim || y <= rim || x >= side - rim || y >= side - rim) return rimH;
    const u = (x - rim) / inner, v = 1 - (y - rim) / inner;
    const b = L[Math.min(255, Math.floor(v * 256)) * 256 + Math.min(255, Math.floor(u * 256))];
    return thinnest + (1 - b) * (thickest - thinnest);
  };
  const pos: number[] = [];
  const P = (i: number, j: number, z: number) => [i * step - side / 2, j * step - side / 2, z];
  const tri = (a: number[], b: number[], c: number[]) => pos.push(...a, ...b, ...c);
  for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) {
    const a = P(i, j, h(i, j)), b = P(i + 1, j, h(i + 1, j)), c = P(i + 1, j + 1, h(i + 1, j + 1)), d = P(i, j + 1, h(i, j + 1));
    tri(a, b, c); tri(a, c, d);                                   // top relief
    const a0 = P(i, j, 0), b0 = P(i + 1, j, 0), c0 = P(i + 1, j + 1, 0), d0 = P(i, j + 1, 0);
    tri(a0, c0, b0); tri(a0, d0, c0);                             // flat back
  }
  for (let k = 0; k < G; k++) {                                   // side walls
    const wall = (p1: [number, number], p2: [number, number]) => {
      const t1 = P(p1[0], p1[1], h(...p1)), t2 = P(p2[0], p2[1], h(...p2)), b1 = P(p1[0], p1[1], 0), b2 = P(p2[0], p2[1], 0);
      tri(b1, b2, t2); tri(b1, t2, t1);
    };
    wall([k, 0], [k + 1, 0]); wall([G, k], [G, k + 1]); wall([k + 1, G], [k, G]); wall([0, k + 1], [0, k]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function renderLitho(src: CanvasImageSource | null, lit: number, boost: boolean, out?: HTMLCanvasElement) {
  const c = out ?? document.createElement("canvas"); c.width = c.height = SIZE;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.fillStyle = "#fff"; x.fillRect(0, 0, SIZE, SIZE);
  if (src) {
    // cover-crop square
    const w = (src as HTMLImageElement).naturalWidth || (src as HTMLCanvasElement).width;
    const h = (src as HTMLImageElement).naturalHeight || (src as HTMLCanvasElement).height;
    const s = Math.min(w, h);
    x.drawImage(src, (w - s) / 2, (h - s) / 2, s, s, 0, 0, SIZE, SIZE);
  }
  const img = x.getImageData(0, 0, SIZE, SIZE); const d = img.data;
  // luminance + optional contrast stretch
  let lo = 255, hi = 0; const L = new Float32Array(SIZE * SIZE);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) { const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; L[j] = l; if (l < lo) lo = l; if (l > hi) hi = l; }
  const range = Math.max(1, hi - lo);
  for (let j = 0; j < L.length; j++) {
    let v = boost ? (L[j] - lo) / range : L[j] / 255;
    if (boost) v = v < 0.5 ? 2 * v * v : 1 - 2 * (1 - v) * (1 - v); // S-curve
    const thick = LITHO.thinnest + (1 - v) * (LITHO.thickest - LITHO.thinnest);
    const trans = Math.exp(-1.25 * (thick - LITHO.thinnest));        // 1 at thinnest
    const litV = trans;                                               // light through
    const unlit = 0.86 - (thick - LITHO.thinnest) * 0.03;             // pale plastic
    const val = unlit * (1 - lit) + litV * lit;
    const i = j * 4;
    d[i] = Math.min(255, val * 255 * (1 + 0.05 * lit));
    d[i + 1] = Math.min(255, val * 235);
    d[i + 2] = Math.min(255, val * (210 - 40 * lit));
  }
  x.putImageData(img, 0, 0);
  return c;
}
