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

/* ------------------------------------------------------------------ */
/*  Printable lithophane for every shape                               */
/* ------------------------------------------------------------------ */

export type LithoKind = "lamp" | "shadow" | "sphere" | "cylinder" | "heart" | "cube" | "star" | "panel";

/** Size shown to the customer for each shape (mm). */
export const LITHO_SIZE: Record<LithoKind, { ar: string; en: string }> = {
  lamp: { ar: "4 جوانب × 80 مم", en: "4 sides × 80 mm" },
  cube: { ar: "مكعب 80 مم، 5 وجوه", en: "80 mm cube, 5 faces" },
  panel: { ar: "لوحة 80 × 80 مم", en: "80 × 80 mm panel" },
  shadow: { ar: "لوحة 100 × 100 مم", en: "100 × 100 mm panel" },
  heart: { ar: "قلب 90 مم", en: "90 mm heart" },
  star: { ar: "نجمة 90 مم", en: "90 mm star" },
  cylinder: { ar: "أسطوانة قطر 80 × ارتفاع 100 مم", en: "Cylinder Ø80 × 100 mm" },
  sphere: { ar: "كرة قطر 90 مم", en: "Sphere Ø90 mm" },
};

/** Brightness 0..1, cover-cropped to an aspect ratio (w/h). Row 0 is the top of the photo. */
function brightnessRect(src: CanvasImageSource | null, boost: boolean, aspect: number, W = 320) {
  const H = Math.max(16, Math.round(W / aspect));
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
  if (src) {
    const w = (src as HTMLImageElement).naturalWidth || (src as HTMLCanvasElement).width;
    const h = (src as HTMLImageElement).naturalHeight || (src as HTMLCanvasElement).height;
    let sw = w, sh = w / aspect; if (sh > h) { sh = h; sw = h * aspect; }
    x.drawImage(src, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, W, H);
  }
  const d = x.getImageData(0, 0, W, H).data;
  const L = new Float32Array(W * H); let lo = 255, hi = 0;
  for (let i = 0, j = 0; i < d.length; i += 4, j++) { const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; L[j] = l; if (l < lo) lo = l; if (l > hi) hi = l; }
  const range = Math.max(1, hi - lo);
  for (let j = 0; j < L.length; j++) {
    let v = boost ? (L[j] - lo) / range : L[j] / 255;
    if (boost) v = v < 0.5 ? 2 * v * v : 1 - 2 * (1 - v) * (1 - v);
    L[j] = v;
  }
  return (u: number, v: number) => L[Math.min(H - 1, Math.max(0, Math.floor((1 - v) * H))) * W + Math.min(W - 1, Math.max(0, Math.floor(u * W)))];
}
const thick = (b: number) => LITHO.thinnest + (1 - b) * (LITHO.thickest - LITHO.thinnest);
const RIM_H = LITHO.thickest + 1;

type V3 = [number, number, number];
/**
 * A closed solid sheet over a (Nu × Nv) grid: inner surface `base`, outer surface
 * base + normal × thickness, side walls wherever a used cell meets an unused one.
 * `wrap` joins the u ends (cylinder / sphere). Returns indexed positions.
 */
function sheet(Nu: number, Nv: number, wrap: boolean, base: (i: number, j: number) => { p: V3; n: V3 }, t: (i: number, j: number) => number, used: (i: number, j: number) => boolean) {
  const cols = wrap ? Nu : Nu + 1, rows = Nv + 1;
  const vid = (i: number, j: number) => (wrap ? ((i % Nu) + Nu) % Nu : i) + j * cols;
  const nv = cols * rows;
  const pos = new Float32Array(nv * 2 * 3), th = new Float32Array(nv * 2);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const { p, n } = base(i, j); const k = vid(i, j), h = t(i, j);
    pos.set(p, k * 3); th[k] = th[nv + k] = h;
    pos.set([p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h], (nv + k) * 3);
  }
  const idx: number[] = [];
  const inn = (i: number, j: number) => vid(i, j), out = (i: number, j: number) => nv + vid(i, j);
  const isUsed = (i: number, j: number) => { if (j < 0 || j >= Nv) return false; if (wrap) i = ((i % Nu) + Nu) % Nu; else if (i < 0 || i >= Nu) return false; return used(i, j); };
  const wall = (i1: number, j1: number, i2: number, j2: number) => idx.push(inn(i1, j1), inn(i2, j2), out(i2, j2), inn(i1, j1), out(i2, j2), out(i1, j1));
  for (let j = 0; j < Nv; j++) for (let i = 0; i < Nu; i++) {
    if (!used(i, j)) continue;
    idx.push(out(i, j), out(i + 1, j), out(i + 1, j + 1), out(i, j), out(i + 1, j + 1), out(i, j + 1)); // outer (relief)
    idx.push(inn(i, j), inn(i + 1, j + 1), inn(i + 1, j), inn(i, j), inn(i, j + 1), inn(i + 1, j + 1)); // inner
    if (!isUsed(i, j - 1)) wall(i, j, i + 1, j);
    if (!isUsed(i + 1, j)) wall(i + 1, j, i + 1, j + 1);
    if (!isUsed(i, j + 1)) wall(i + 1, j + 1, i, j + 1);
    if (!isUsed(i - 1, j)) wall(i, j + 1, i, j);
  }
  return { pos, idx, th };
}

function outline(kind: "heart" | "star"): [number, number][] {
  const pts: [number, number][] = [];
  if (kind === "star") {
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.45 : 1, a = (i / 10) * Math.PI * 2 + Math.PI / 2; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
  } else {
    for (let k = 0; k < 200; k++) { // classic heart curve, scaled to -1..1
      const a = (k / 200) * Math.PI * 2;
      const x = 16 * Math.sin(a) ** 3, y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
      pts.push([x / 17, (y + 2.5) / 15.5]);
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

/** Flat lithophane of `size` mm, optional heart / star outline, rim along the edge. Z = thickness. */
function flatLitho(src: CanvasImageSource | null, boost: boolean, size: number, mask?: "heart" | "star", flipU = false, G = 160) {
  const img = brightnessRect(src, boost, 1);
  const step = size / G, rimCells = LITHO.rim / step;
  const pts = mask ? outline(mask) : null;
  const ins = new Uint8Array((G + 1) * (G + 1));
  for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) ins[j * (G + 1) + i] = !pts || inside(pts, (i / G) * 2 - 1, (j / G) * 2 - 1) ? 1 : 0;
  // distance (in cells) from each grid point to the outside: chamfer transform
  const D = new Float32Array((G + 1) * (G + 1));
  for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) { const k = j * (G + 1) + i; D[k] = ins[k] ? Math.min(i, j, G - i, G - j) : 0; }
  const at = (i: number, j: number) => (i < 0 || j < 0 || i > G || j > G ? 0 : D[j * (G + 1) + i]);
  for (let pass = 0; pass < 2; pass++) {
    const fw = pass === 0;
    for (let jj = 0; jj <= G; jj++) for (let ii = 0; ii <= G; ii++) {
      const i = fw ? ii : G - ii, j = fw ? jj : G - jj, s = fw ? -1 : 1, k = j * (G + 1) + i;
      if (!D[k]) continue;
      D[k] = Math.min(D[k], at(i + s, j) + 1, at(i, j + s) + 1, at(i + s, j + s) + Math.SQRT2, at(i - s, j + s) + Math.SQRT2);
    }
  }
  return sheet(G, G, false,
    (i, j) => ({ p: [i * step - size / 2, j * step - size / 2, 0], n: [0, 0, 1] }),
    (i, j) => (D[j * (G + 1) + i] <= rimCells ? RIM_H : thick(img(flipU ? 1 - i / G : i / G, j / G))),
    (i, j) => !!(ins[j * (G + 1) + i] && ins[j * (G + 1) + i + 1] && ins[(j + 1) * (G + 1) + i] && ins[(j + 1) * (G + 1) + i + 1]));
}

/** Cylinder Ø80 × 100: photo on the front half, top and bottom rims, open inside for the light. */
function cylinderLitho(src: CanvasImageSource | null, boost: boolean) {
  const R = 40, H = 100, Nu = 360, Nv = 125, arc = Math.PI; // photo covers 180°
  const imgH = H - 2 * LITHO.rim, img = brightnessRect(src, boost, (R * arc) / imgH);
  return sheet(Nu, Nv, true, (i, j) => {
    const a = (i / Nu) * Math.PI * 2 - Math.PI / 2 - arc / 2; // photo centred facing -Y (the viewer)
    return { p: [Math.cos(a) * R, Math.sin(a) * R, (j / Nv) * H], n: [Math.cos(a), Math.sin(a), 0] };
  }, (i, j) => {
    const z = (j / Nv) * H; if (z <= LITHO.rim || z >= H - LITHO.rim) return RIM_H;
    const u = i / Nu / (arc / (Math.PI * 2)); if (u > 1) return LITHO.thickest;
    return thick(img(u, (z - LITHO.rim) / imgH));
  }, () => true);
}

/** Sphere Ø90 with a light opening at the bottom; photo on the front. */
function sphereLitho(src: CanvasImageSource | null, boost: boolean) {
  const R = 45, Nu = 360, Nv = 150, lat0 = (-50 * Math.PI) / 180, lat1 = (82 * Math.PI) / 180;
  const ua = (150 * Math.PI) / 180, va0 = (-32 * Math.PI) / 180, va1 = (52 * Math.PI) / 180; // photo window
  const img = brightnessRect(src, boost, ua / (va1 - va0));
  const rimLat = LITHO.rim / R;
  return sheet(Nu, Nv, true, (i, j) => {
    const a = (i / Nu) * Math.PI * 2 - Math.PI / 2 - ua / 2, f = lat0 + (j / Nv) * (lat1 - lat0);
    const n: V3 = [Math.cos(f) * Math.cos(a), Math.cos(f) * Math.sin(a), Math.sin(f)];
    return { p: [n[0] * R, n[1] * R, n[2] * R + R], n };
  }, (i, j) => {
    const f = lat0 + (j / Nv) * (lat1 - lat0); if (f <= lat0 + rimLat || f >= lat1 - rimLat / 2) return RIM_H;
    const a = (i / Nu) * Math.PI * 2;
    if (a > ua || f < va0 || f > va1) return LITHO.thickest;
    return thick(img(a / ua, (f - va0) / (va1 - va0)));
  }, () => true);
}

/**
 * Printable lithophane for a shape (Z-up, mm, closed solids, ready for STL).
 * `srcs` = one photo per side for the lamp; other shapes use the first.
 * Lamp: `side` 0..3 gives that printable panel, -1 the assembled lamp (preview).
 * Every vertex carries `thick` (mm) so the preview can shine light through it.
 */
export async function lithoShapeGeometry(kind: LithoKind, srcs: (CanvasImageSource | null)[], boost: boolean, side = 0): Promise<import("three").BufferGeometry> {
  const THREE = await import("three");
  const make = ({ pos, idx, th }: { pos: Float32Array; idx: number[]; th: Float32Array }) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("thick", new THREE.BufferAttribute(th, 1)); g.setIndex(idx);
    return g;
  };
  const first = srcs.find(Boolean) ?? null;
  let g: import("three").BufferGeometry;
  if (kind === "cylinder") g = make(cylinderLitho(first, boost));
  else if (kind === "sphere") g = make(sphereLitho(first, boost));
  else if (kind === "cube" || (kind === "lamp" && side < 0)) {
    // box of flat panels: relief outside, panels overlap in their rims at the corners
    const { mergeGeometries } = await import("three/examples/jsm/utils/BufferGeometryUtils.js");
    const S = LITHO.side, inset = S / 2 - LITHO.rim, parts: import("three").BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      const p = make(flatLitho(kind === "lamp" ? (srcs[i] ?? first) : first, boost, S, undefined, false, 120)).toNonIndexed();
      p.rotateX(Math.PI / 2); p.translate(0, -inset, 0); p.rotateZ((i * Math.PI) / 2); parts.push(p);
    }
    if (kind === "cube") { const top = make(flatLitho(first, boost, S, undefined, false, 120)).toNonIndexed(); top.translate(0, 0, inset); parts.push(top); }
    g = mergeGeometries(parts)!; g.translate(0, 0, S / 2);
  } else {
    const size = kind === "shadow" ? 100 : kind === "heart" || kind === "star" ? 90 : LITHO.side;
    const src = kind === "lamp" ? (srcs[side] ?? first) : first;
    g = make(flatLitho(src, boost, size, kind === "heart" || kind === "star" ? kind : undefined));
    g.rotateX(Math.PI / 2); // stand upright: how flat lithophanes are printed and shown
  }
  g = g.index ? g.toNonIndexed() : g;
  g.computeVertexNormals();
  return g;
}
