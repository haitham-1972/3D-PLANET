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
    const tMin = Math.exp(-1.6 * (LITHO.thickest - LITHO.thinnest));  // same Beer–Lambert mapping as the printed model
    const trans = tMin + v ** 2.2 * (1 - tMin);
    const thick = LITHO.thinnest - Math.log(trans) / 1.6;
    const litV = trans ** (1 / 2.2);                                  // light through, on screen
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

/* ------------------------------------------------------------------ */
/*  Printable lithophane for every shape                               */
/* ------------------------------------------------------------------ */

export type LithoKind = "lamp" | "shadow" | "sphere" | "cylinder" | "heart" | "cube" | "star" | "panel";
export type LithoQuality = "print" | "preview";

/** Light lost per mm of white PLA (Beer–Lambert). The preview shader uses the same number. */
export const LITHO_K = 1.6;
/** Distance between surface points (mm). 0.25 mm ≈ half a 0.4 mm nozzle: finest detail the printer can show. */
export const LITHO_RES = { flat: 0.25, curved: 0.35 };

/** Sizes the customer can pick (cm). Prices live in the admin settings (services.lithoSizes). */
export type LithoSizeId = "s" | "m" | "l" | "xl";
export const LITHO_SIZES: { id: LithoSizeId; cm: number; ar: string; en: string }[] = [
  { id: "s", cm: 10, ar: "صغير", en: "Small" }, { id: "m", cm: 12.5, ar: "وسط", en: "Medium" },
  { id: "l", cm: 15, ar: "كبير", en: "Large" }, { id: "xl", cm: 20, ar: "كبير جداً", en: "XL" },
];
/** Real dimensions of a shape at a size (S = size in mm). */
export function lithoDims(kind: LithoKind, S: number): { ar: string; en: string } {
  const c = (mm: number) => `${+(mm / 10).toFixed(1)}`;
  switch (kind) {
    case "lamp": return { ar: `مصباح 4 جوانب، كل جانب ${c(S)} × ${c(S)} سم`, en: `4-sided lamp, each side ${c(S)} × ${c(S)} cm` };
    case "cube": return { ar: `مكعب ${c(S)} سم، 5 وجوه`, en: `${c(S)} cm cube, 5 faces` };
    case "cylinder": return { ar: `أسطوانة ارتفاع ${c(S)} سم، قطر ${c(S * 0.8)} سم`, en: `Cylinder ${c(S)} cm tall, Ø${c(S * 0.8)} cm` };
    case "sphere": return { ar: `كرة قطر ${c(S)} سم`, en: `Sphere Ø${c(S)} cm` };
    case "heart": return { ar: `قلب ${c(S)} سم`, en: `${c(S)} cm heart` };
    case "star": return { ar: `نجمة ${c(S)} سم`, en: `${c(S)} cm star` };
    default: return { ar: `لوحة ${c(S)} × ${c(S)} سم`, en: `${c(S)} × ${c(S)} cm panel` };
  }
}
/** Detail (mm between points) for a shape at size S: finest 0.25 / 0.35 mm, coarser on big pieces so the STL stays under ~20 MB. */
export function lithoRes(kind: LithoKind, S: number, quality: LithoQuality = "print") {
  if (quality === "preview") return kind === "cylinder" || kind === "sphere" ? Math.max(0.6, S / 160) : Math.max(0.5, S / (kind === "cube" || kind === "lamp" ? 130 : 200));
  if (kind === "cylinder") return Math.max(LITHO_RES.curved, Math.sqrt((2 * Math.PI * 0.4 * S * S) / 300000));
  if (kind === "sphere") return Math.max(LITHO_RES.curved, Math.sqrt((2 * 0.96 * S * S) / 150000));
  if (kind === "cube") return Math.max(0.44, S * 0.0053);
  return Math.max(LITHO_RES.flat, Math.sqrt((2 * S * S) / 380000));
}

const srgbToLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/**
 * Light the print should let through (linear 0..1) for each point of the photo,
 * cover-cropped to `aspect` (w/h), one pixel per 0.2 mm. Bilinear sampling, v = 1 is the top.
 * Boost: stretch the 1%–99% range and add a gentle S-curve (in perceptual space).
 */
function brightnessRect(src: CanvasImageSource | null, boost: boolean, aspect: number, widthMM: number) {
  const W = Math.max(32, Math.min(1400, Math.round(widthMM / 0.2))), H = Math.max(32, Math.round(W / aspect));
  // works on the page and inside the background worker (no document there)
  const c: HTMLCanvasElement | OffscreenCanvas = typeof document !== "undefined" ? Object.assign(document.createElement("canvas"), { width: W, height: H }) : new OffscreenCanvas(W, H);
  const x = c.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
  x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
  if (src) {
    const w = (src as HTMLImageElement).naturalWidth || (src as HTMLCanvasElement).width;
    const h = (src as HTMLImageElement).naturalHeight || (src as HTMLCanvasElement).height;
    let sw = w, sh = w / aspect; if (sh > h) { sh = h; sw = h * aspect; }
    x.drawImage(src, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, W, H);
  }
  const d = x.getImageData(0, 0, W, H).data;
  const P = new Float32Array(W * H); // perceptual luma 0..1
  const hist = new Uint32Array(256);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const y = srgbToLinear(d[i] / 255) * 0.2126 + srgbToLinear(d[i + 1] / 255) * 0.7152 + srgbToLinear(d[i + 2] / 255) * 0.0722;
    const pv = y ** (1 / 2.2); P[j] = pv; hist[Math.min(255, Math.floor(pv * 256))]++;
  }
  let lo = 0, hi = 1;
  if (boost) {
    const n = P.length; let acc = 0;
    for (let b = 0; b < 256; b++) { acc += hist[b]; if (acc >= n * 0.01) { lo = b / 255; break; } }
    acc = 0;
    for (let b = 255; b >= 0; b--) { acc += hist[b]; if (acc >= n * 0.01) { hi = (b + 1) / 255; break; } }
    if (hi - lo < 0.1) { lo = 0; hi = 1; }
  }
  const L = new Float32Array(W * H);
  for (let j = 0; j < L.length; j++) {
    let v = Math.min(1, Math.max(0, (P[j] - lo) / (hi - lo)));
    if (boost) v = v + 0.35 * (v - (v < 0.5 ? 2 * v * v : 1 - 2 * (1 - v) * (1 - v))) * -1; // 35 % S-curve
    L[j] = Math.min(1, Math.max(0, v)) ** 2.2; // back to linear light
  }
  return (u: number, v: number) => {
    const fx = Math.min(W - 1, Math.max(0, u * W - 0.5)), fy = Math.min(H - 1, Math.max(0, (1 - v) * H - 0.5));
    const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1), ax = fx - x0, ay = fy - y0;
    return (L[y0 * W + x0] * (1 - ax) + L[y0 * W + x1] * ax) * (1 - ay) + (L[y1 * W + x0] * (1 - ax) + L[y1 * W + x1] * ax) * ay;
  };
}
/** Beer–Lambert: thickness that lets through `b` (linear 0..1) of the light, between thinnest and thickest. */
const T_MIN = Math.exp(-LITHO_K * (LITHO.thickest - LITHO.thinnest));
const thick = (b: number) => LITHO.thinnest - Math.log(T_MIN + Math.min(1, Math.max(0, b)) * (1 - T_MIN)) / LITHO_K;
const RIM_H = LITHO.thickest + 1;

/** n equal steps from a to b (b included, a left out unless `first`). */
const span = (a: number, b: number, n: number, first = false) => { const o: number[] = first ? [a] : []; n = Math.max(1, Math.round(n)); for (let k = 1; k <= n; k++) o.push(a + ((b - a) * k) / n); return o; };

type V3 = [number, number, number];
type Inner = { kind: "cap" } | { kind: "rows"; rows: number[] };
type XY = { x: number; y: number };
type ShapeUtilsT = { triangulateShape: (c: XY[], h: XY[][]) => number[][]; v2: (x: number, y: number) => XY };
/**
 * A closed solid sheet. Grid columns `us` (wrap: joined end to start) × rows `vs`.
 * Inner surface = base, outer = base + normal × thickness, walls where a used cell meets an unused one.
 * Inner side: "cap" = flat back triangulated from the outline (flat shapes), "rows" = only the listed rows (curved).
 * Each vertex carries its thickness (`th`) for the lit preview.
 */
function sheet(us: number[], vs: number[], wrap: boolean, base: (i: number, j: number) => { p: V3; n: V3 }, t: (i: number, j: number) => number,
  used: (i: number, j: number) => boolean, inner: Inner, SU: ShapeUtilsT) {
  const cols = us.length, Nu = wrap ? cols : cols - 1, Nv = vs.length - 1, rows = vs.length;
  const vid = (i: number, j: number) => (wrap ? ((i % cols) + cols) % cols : i) + j * cols;
  const nv = cols * rows;
  const pos = new Float32Array(nv * 2 * 3), th = new Float32Array(nv * 2), H = new Float32Array(nv);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const { p, n } = base(i, j); const k = vid(i, j), h = t(i, j);
    H[k] = h; pos.set(p, k * 3); th[k] = th[nv + k] = h;
    pos.set([p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h], (nv + k) * 3);
  }
  const idx: number[] = [];
  const inn = (i: number, j: number) => vid(i, j), out = (i: number, j: number) => nv + vid(i, j);
  const isUsed = (i: number, j: number) => { if (j < 0 || j >= Nv) return false; if (wrap) i = ((i % Nu) + Nu) % Nu; else if (i < 0 || i >= Nu) return false; return used(i, j); };
  const edges = new Map<number, number>(); // inner outline, for the flat back
  const wall = (i1: number, j1: number, i2: number, j2: number) => {
    idx.push(inn(i1, j1), inn(i2, j2), out(i2, j2), inn(i1, j1), out(i2, j2), out(i1, j1));
    edges.set(inn(i1, j1), inn(i2, j2));
  };
  for (let j = 0; j < Nv; j++) for (let i = 0; i < Nu; i++) {
    if (!used(i, j)) continue;
    const a = vid(i, j), b = vid(i + 1, j), c = vid(i + 1, j + 1), d = vid(i, j + 1);
    // outer relief: split each quad along the diagonal with the smaller height jump (sharper detail)
    if (Math.abs(H[a] - H[c]) <= Math.abs(H[b] - H[d])) idx.push(nv + a, nv + b, nv + c, nv + a, nv + c, nv + d);
    else idx.push(nv + a, nv + b, nv + d, nv + b, nv + c, nv + d);
    if (!isUsed(i, j - 1)) wall(i, j, i + 1, j);
    if (!isUsed(i + 1, j)) wall(i + 1, j, i + 1, j + 1);
    if (!isUsed(i, j + 1)) wall(i + 1, j + 1, i, j + 1);
    if (!isUsed(i - 1, j)) wall(i, j + 1, i, j);
  }
  if (inner.kind === "rows") {
    for (let r = 0; r + 1 < inner.rows.length; r++) {
      const ja = inner.rows[r], jb = inner.rows[r + 1];
      for (let i = 0; i < Nu; i++) idx.push(inn(i, ja), inn(i + 1, jb), inn(i + 1, ja), inn(i, ja), inn(i, jb), inn(i + 1, jb));
    }
  } else {
    // flat back: follow each outline loop and triangulate it (normals face -Z)
    const seen = new Set<number>();
    for (const startV of edges.keys()) {
      if (seen.has(startV)) continue;
      const loop: number[] = []; let v = startV;
      while (!seen.has(v)) { seen.add(v); loop.push(v); const nx = edges.get(v); if (nx === undefined) break; v = nx; }
      if (loop.length < 3) continue;
      const pts = loop.map((k) => SU.v2(pos[k * 3], pos[k * 3 + 1]));
      for (const [a, b, c] of SU.triangulateShape(pts, [])) {
        const A = pts[a], B = pts[b], C = pts[c];
        const area = (B.x - A.x) * (C.y - A.y) - (C.x - A.x) * (B.y - A.y);
        if (area > 0) idx.push(loop[a], loop[c], loop[b]); else idx.push(loop[a], loop[b], loop[c]);
      }
    }
  }
  return { pos, idx, th };
}

function outline(kind: "heart" | "star"): [number, number][] {
  const pts: [number, number][] = [];
  if (kind === "star") {
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.45 : 1, a = (i / 10) * Math.PI * 2 + Math.PI / 2; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
  } else {
    for (let k = 0; k < 400; k++) { // classic heart curve, scaled to -1..1
      const a = (k / 400) * Math.PI * 2;
      const x = 16 * Math.sin(a) ** 3, y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
      pts.push([x / 16, (y + 2.5) / 14.75]);
    }
  }
  return pts;
}
function inside(pts: [number, number][], x: number, y: number) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** Flat lithophane of `size` mm (heart / star outline optional), rim along the edge, relief on +Z, flat back. */
function flatLitho(src: CanvasImageSource | null, boost: boolean, size: number, res: number, SU: ShapeUtilsT, mask?: "heart" | "star", flipU = false) {
  const G = Math.round(size / res), step = size / G, rimCells = LITHO.rim / step, R = G + 1;
  const img = brightnessRect(src, boost, 1, size);
  const pts = mask ? outline(mask) : null;
  // cells inside the outline (cell centre test), then remove corner-only contacts so the outline is one clean loop
  const cell = new Uint8Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) cell[j * G + i] = !pts || inside(pts, ((i + 0.5) / G) * 2 - 1, ((j + 0.5) / G) * 2 - 1) ? 1 : 0;
  const C = (i: number, j: number) => (i < 0 || j < 0 || i >= G || j >= G ? 0 : cell[j * G + i]);
  for (let changed = true; changed;) {
    changed = false;
    for (let j = 1; j < G; j++) for (let i = 1; i < G; i++) {
      const a = C(i - 1, j - 1), b = C(i, j - 1), c = C(i - 1, j), d = C(i, j);
      if (a && d && !b && !c) { cell[j * G + i] = 0; changed = true; } else if (b && c && !a && !d) { cell[j * G + i - 1] = 0; changed = true; }
    }
  }
  // distance (cells) from each grid point to the outside: chamfer transform
  const D = new Float32Array(R * R);
  for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) D[j * R + i] = C(i - 1, j - 1) && C(i, j - 1) && C(i - 1, j) && C(i, j) ? 1e9 : 0;
  const at = (i: number, j: number) => (i < 0 || j < 0 || i > G || j > G ? 0 : D[j * R + i]);
  for (let pass = 0; pass < 2; pass++) {
    const fw = pass === 0;
    for (let jj = 0; jj <= G; jj++) for (let ii = 0; ii <= G; ii++) {
      const i = fw ? ii : G - ii, j = fw ? jj : G - jj, s = fw ? -1 : 1, k = j * R + i;
      if (!D[k]) continue;
      D[k] = Math.min(D[k], at(i + s, j) + 1, at(i, j + s) + 1, at(i + s, j + s) + Math.SQRT2, at(i - s, j + s) + Math.SQRT2);
    }
  }
  const us = span(0, 1, G, true);
  return sheet(us, us, false,
    (i, j) => ({ p: [us[i] * size - size / 2, us[j] * size - size / 2, 0], n: [0, 0, 1] }),
    (i, j) => {
      const dd = D[j * R + i];
      if (dd <= rimCells) return RIM_H;
      const tt = thick(img(flipU ? 1 - us[i] : us[i], us[j]));
      return dd <= rimCells + 1 ? (RIM_H + tt) / 2 : tt; // one-step bevel from rim to picture
    },
    (i, j) => !!cell[j * G + i], { kind: "cap" }, SU);
}

/** Cylinder S tall, Ø0.8·S: photo on the front half, rims top and bottom, open inside for the light. */
function cylinderLitho(src: CanvasImageSource | null, boost: boolean, res: number, SU: ShapeUtilsT, S = 100) {
  const R = S * 0.4, Hh = S, arc = Math.PI, rim = LITHO.rim, imgH = Hh - 2 * rim;
  const img = brightnessRect(src, boost, (R * arc) / imgH, R * arc);
  const fa = arc / (Math.PI * 2);
  const us = [...span(0, fa, (R * arc) / res, true), ...span(fa, 1, (R * (2 * Math.PI - arc)) / 2)]; us.pop(); // wrap: drop u = 1
  const vs = [...span(0, rim, 2, true), ...span(rim, Hh - rim, imgH / res), ...span(Hh - rim, Hh, 2)];
  return sheet(us, vs, true, (i, j) => {
    const a = us[i] * Math.PI * 2 - Math.PI / 2 - arc / 2; // photo centred facing -Y (the viewer)
    return { p: [Math.cos(a) * R, Math.sin(a) * R, vs[j]], n: [Math.cos(a), Math.sin(a), 0] };
  }, (i, j) => {
    const z = vs[j]; if (z <= rim + 1e-6 || z >= Hh - rim - 1e-6) return RIM_H;
    if (us[i] > fa + 1e-9) return LITHO.thickest;
    return thick(img(us[i] / fa, (z - rim) / imgH));
  }, () => true, { kind: "rows", rows: [0, vs.length - 1] }, SU);
}

/** Sphere ØS with a light opening at the bottom; photo window on the front. */
function sphereLitho(src: CanvasImageSource | null, boost: boolean, res: number, SU: ShapeUtilsT, S = 90) {
  const R = S / 2, deg = Math.PI / 180, lat0 = -50 * deg, lat1 = 82 * deg;
  const ua = 150 * deg, va0 = -32 * deg, va1 = 52 * deg, rimLat = LITHO.rim / R;
  const img = brightnessRect(src, boost, ua / (va1 - va0), R * ua);
  const fu = ua / (Math.PI * 2);
  const us = [...span(0, fu, (R * ua) / res, true), ...span(fu, 1, (R * (2 * Math.PI - ua)) / 2)]; us.pop();
  const vs = [...span(lat0, lat0 + rimLat, 2, true), ...span(lat0 + rimLat, va0, (R * (va0 - lat0 - rimLat)) / 1.2), ...span(va0, va1, (R * (va1 - va0)) / res),
    ...span(va1, lat1 - rimLat / 2, (R * (lat1 - rimLat / 2 - va1)) / 1.2), ...span(lat1 - rimLat / 2, lat1, 1)];
  const innerRows: number[] = []; for (let j = 0; j < vs.length; j += 3) innerRows.push(j); if (innerRows.at(-1) !== vs.length - 1) innerRows.push(vs.length - 1);
  return sheet(us, vs, true, (i, j) => {
    const a = us[i] * Math.PI * 2 - Math.PI / 2 - ua / 2, f = vs[j];
    const n: V3 = [Math.cos(f) * Math.cos(a), Math.cos(f) * Math.sin(a), Math.sin(f)];
    return { p: [n[0] * R, n[1] * R, n[2] * R + R], n };
  }, (i, j) => {
    const f = vs[j]; if (f <= lat0 + rimLat + 1e-9 || f >= lat1 - rimLat / 2 - 1e-9) return RIM_H;
    if (us[i] > fu + 1e-9 || f < va0 - 1e-9 || f > va1 + 1e-9) return LITHO.thickest;
    return thick(img(us[i] / fu, (f - va0) / (va1 - va0)));
  }, () => true, { kind: "rows", rows: innerRows }, SU);
}

/**
 * Printable lithophane for a shape (Z-up, mm, closed solids, ready for STL).
 * `srcs` = one photo per side for the lamp; other shapes use the first.
 * Lamp: `side` 0..3 gives that printable panel, -1 the assembled lamp (preview).
 * Every vertex carries `thick` (mm) so the preview can shine light through it.
 * quality "print" = full detail (0.25 mm flat / 0.35 mm curved); "preview" = lighter mesh for the lit view.
 */
export async function lithoShapeGeometry(kind: LithoKind, srcs: (CanvasImageSource | null)[], boost: boolean, side = 0, quality: LithoQuality = "print", sizeMM = 100): Promise<import("three").BufferGeometry> {
  const THREE = await import("three");
  const SU: ShapeUtilsT = { triangulateShape: (c, h) => THREE.ShapeUtils.triangulateShape(c as import("three").Vector2[], h as import("three").Vector2[][]), v2: (x, y) => new THREE.Vector2(x, y) };
  const S = sizeMM;
  const make = ({ pos, idx, th }: { pos: Float32Array; idx: number[]; th: Float32Array }) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("thick", new THREE.BufferAttribute(th, 1)); g.setIndex(idx);
    return g;
  };
  const first = srcs.find(Boolean) ?? null;
  let g: import("three").BufferGeometry;
  if (kind === "cylinder") g = make(cylinderLitho(first, boost, lithoRes(kind, S, quality), SU, S));
  else if (kind === "sphere") g = make(sphereLitho(first, boost, lithoRes(kind, S, quality), SU, S));
  else if (kind === "cube" || (kind === "lamp" && side < 0)) {
    // box of flat panels: relief outside, panels overlap in their rims at the corners
    const { mergeGeometries } = await import("three/examples/jsm/utils/BufferGeometryUtils.js");
    const inset = S / 2 - LITHO.rim, parts: import("three").BufferGeometry[] = [];
    const r = lithoRes(kind === "lamp" && quality === "print" ? "cube" : kind, S, quality);
    for (let i = 0; i < 4; i++) {
      const p = make(flatLitho(kind === "lamp" ? (srcs[i] ?? first) : first, boost, S, r, SU)).toNonIndexed();
      p.rotateX(Math.PI / 2); p.translate(0, -inset, 0); p.rotateZ((i * Math.PI) / 2); parts.push(p);
    }
    if (kind === "cube") { const top = make(flatLitho(first, boost, S, r, SU)).toNonIndexed(); top.translate(0, 0, inset); parts.push(top); }
    g = mergeGeometries(parts)!; g.translate(0, 0, S / 2);
  } else {
    const src = kind === "lamp" ? (srcs[side] ?? first) : first;
    g = make(flatLitho(src, boost, S, lithoRes(kind, S, quality), SU, kind === "heart" || kind === "star" ? kind : undefined));
    g.rotateX(Math.PI / 2); // stand upright: how flat lithophanes are printed and shown
  }
  g = g.index ? g.toNonIndexed() : g;
  g.computeVertexNormals();
  return g;
}
