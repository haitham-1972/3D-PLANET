"use client";
/**
 * In-browser mesh pipeline for customer uploads (phone or computer):
 *   read file (STL / OBJ / 3MF, incl. Bambu Studio 3MF)  ->  weld + clean
 *   ->  repair holes  ->  compress below 20 MB  ->  binary STL.
 * Everything runs on typed arrays so 1-2 million triangle files stay fast and
 * light on memory (no per-triangle objects, no string keys).
 */
import * as THREE from "three";

export type Mesh = { verts: Float32Array; idx: Uint32Array };
export type MeshReport = {
  fileMB: number; trisIn: number;
  trisOut: number; outMB: number;
  removed: number;            // degenerate + duplicate triangles removed
  holesFound: number; holesFilled: number;
  openEdges: number;          // left after repair
  compressed: boolean;
};

export const MAX_MB = 20;                                    // target file size
export const stlMB = (tris: number) => (84 + 50 * tris) / 1048576;
export const TARGET_TRIS = Math.floor((MAX_MB * 0.95 * 1048576 - 84) / 50); // ≈ 398k
const tick = () => new Promise((r) => setTimeout(r, 0));

/* ------------------------------------------------------------------ */
/* Welding: exact-position hashing (open addressing on float bits).    */
/* ------------------------------------------------------------------ */
class Welder {
  private cap: number; private keys: Int32Array; private bits = new Uint32Array(3); private f = new Float32Array(this.bits.buffer);
  verts: Float32Array; count = 0;
  constructor(expected: number) {
    this.cap = 1 << Math.ceil(Math.log2(Math.max(1024, expected * 2)));
    this.keys = new Int32Array(this.cap).fill(-1);
    this.verts = new Float32Array(Math.max(1024, expected) * 3);
  }
  private hash(x: number, y: number, z: number) {
    return (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0;
  }
  private grow() {
    const old = this.keys; this.cap *= 2; this.keys = new Int32Array(this.cap).fill(-1);
    const m = this.cap - 1, v = this.verts, f = this.f, b = this.bits;
    for (let i = 0; i < old.length; i++) {
      const id = old[i]; if (id < 0) continue;
      f[0] = v[id * 3]; f[1] = v[id * 3 + 1]; f[2] = v[id * 3 + 2];
      let h = this.hash(b[0], b[1], b[2]) & m;
      while (this.keys[h] >= 0) h = (h + 1) & m;
      this.keys[h] = id;
    }
  }
  add(x: number, y: number, z: number) {
    const f = this.f, b = this.bits;
    f[0] = x; f[1] = y; f[2] = z;
    if (f[0] === 0) f[0] = 0; if (f[1] === 0) f[1] = 0; if (f[2] === 0) f[2] = 0; // -0 -> 0
    const bx = b[0], by = b[1], bz = b[2];
    const m = this.cap - 1, v = this.verts;
    let h = this.hash(bx, by, bz) & m;
    for (;;) {
      const id = this.keys[h];
      if (id < 0) break;
      if (v[id * 3] === f[0] && v[id * 3 + 1] === f[1] && v[id * 3 + 2] === f[2]) return id;
      h = (h + 1) & m;
    }
    const id = this.count++;
    if (id * 3 + 3 > v.length) { const nv = new Float32Array(v.length * 2); nv.set(v); this.verts = nv; }
    this.verts[id * 3] = f[0]; this.verts[id * 3 + 1] = f[1]; this.verts[id * 3 + 2] = f[2];
    this.keys[h] = id;
    if (this.count > this.cap * 0.6) this.grow();
    return id;
  }
  result() { return this.verts.slice(0, this.count * 3); }
}

class IdxBuf {
  a: Uint32Array; n = 0;
  constructor(n: number) { this.a = new Uint32Array(Math.max(3, n)); }
  push3(x: number, y: number, z: number) {
    if (this.n + 3 > this.a.length) { const b = new Uint32Array(this.a.length * 2); b.set(this.a); this.a = b; }
    this.a[this.n++] = x; this.a[this.n++] = y; this.a[this.n++] = z;
  }
  result() { return this.a.slice(0, this.n); }
}

/** Weld a triangle soup (9 floats per triangle). */
export function weldSoup(pos: ArrayLike<number>): Mesh {
  const tris = Math.floor(pos.length / 9);
  const w = new Welder(tris), idx = new Uint32Array(tris * 3);
  for (let i = 0; i < tris * 3; i++) idx[i] = w.add(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  return { verts: w.result(), idx };
}

/* ------------------------------------------------------------------ */
/* Readers                                                             */
/* ------------------------------------------------------------------ */
function isBinarySTL(buf: ArrayBuffer) {
  if (buf.byteLength < 84) return false;
  const n = new DataView(buf).getUint32(80, true);
  if (84 + n * 50 === buf.byteLength) return true;
  const head = new TextDecoder().decode(new Uint8Array(buf, 0, Math.min(512, buf.byteLength))).trimStart().toLowerCase();
  return !(head.startsWith("solid") && head.includes("facet"));
}

function readBinarySTL(buf: ArrayBuffer): Mesh {
  const dv = new DataView(buf);
  const n = Math.min(dv.getUint32(80, true), Math.floor((buf.byteLength - 84) / 50));
  const w = new Welder(n), idx = new Uint32Array(n * 3);
  let o = 84;
  for (let t = 0; t < n; t++, o += 50) {
    for (let k = 0; k < 3; k++) {
      const p = o + 12 + k * 12;
      idx[t * 3 + k] = w.add(dv.getFloat32(p, true), dv.getFloat32(p + 4, true), dv.getFloat32(p + 8, true));
    }
  }
  return { verts: w.result(), idx };
}

function readAsciiSTL(text: string): Mesh {
  const re = /vertex\s+([-+\d.eE]+)\s+([-+\d.eE]+)\s+([-+\d.eE]+)/g;
  const w = new Welder(text.length / 250), ib = new IdxBuf(text.length / 80);
  let m: RegExpExecArray | null; const tri: number[] = [];
  while ((m = re.exec(text))) {
    tri.push(w.add(+m[1], +m[2], +m[3]));
    if (tri.length === 3) { ib.push3(tri[0], tri[1], tri[2]); tri.length = 0; }
  }
  return { verts: w.result(), idx: ib.result() };
}

/** OBJ: v / f lines, polygons fanned, negative indices supported. Converted Y-up -> Z-up. */
function readOBJ(text: string): Mesh {
  const vs: number[] = []; const w = new Welder(text.length / 60), ib = new IdxBuf(text.length / 20);
  let map: Int32Array = new Int32Array(0);
  const lines = text.split(/\r?\n/);
  for (const raw of lines) {
    const l = raw.trim();
    if (l.startsWith("v ")) { const p = l.split(/\s+/); vs.push(+p[1], -(+p[3] || 0), +p[2]); } // (x, y, z)Yup -> (x, -z, y)Zup
    else if (l.startsWith("f ")) {
      if (map.length < vs.length / 3) { const nm = new Int32Array(Math.max(vs.length / 3, map.length * 2)).fill(-1); nm.set(map); map = nm; }
      const p = l.split(/\s+/).slice(1).map((s) => { const i = parseInt(s, 10); return i < 0 ? vs.length / 3 + i : i - 1; });
      const id = p.map((i) => { if (map[i] < 0) map[i] = w.add(vs[i * 3], vs[i * 3 + 1], vs[i * 3 + 2]); return map[i]; });
      for (let k = 1; k + 1 < id.length; k++) ib.push3(id[0], id[k], id[k + 1]);
    }
  }
  return { verts: w.result(), idx: ib.result() };
}

/** 3MF incl. Bambu Studio / PrusaSlicer production extension (objects in 3D/Objects/*.model). */
async function read3MF(buf: ArrayBuffer): Promise<Mesh> {
  const { unzipSync, strFromU8 } = await import("three/examples/jsm/libs/fflate.module.js");
  const zip = unzipSync(new Uint8Array(buf));
  const files: Record<string, Document> = {};
  for (const name of Object.keys(zip)) {
    if (!/\.model$/i.test(name)) continue;
    files["/" + name.replace(/^\//, "")] = new DOMParser().parseFromString(strFromU8(zip[name]), "application/xml");
  }
  const root = Object.keys(files).find((k) => /^\/3D\/3dmodel\.model$/i.test(k)) || Object.keys(files)[0];
  if (!root) throw new Error("no model");
  const tag = (el: Element | Document, n: string) => Array.from(el.getElementsByTagNameNS("*", n));
  const attr = (el: Element, n: string) => el.getAttribute(n) ?? el.getAttributeNS("http://schemas.microsoft.com/3dmanufacturing/production/2015/06", n.replace(/^p:/, "")) ?? null;
  const mat = (s: string | null) => {
    const m = new THREE.Matrix4();
    if (!s) return m;
    const v = s.trim().split(/\s+/).map(Number);
    if (v.length === 12) m.set(v[0], v[3], v[6], v[9], v[1], v[4], v[7], v[10], v[2], v[5], v[8], v[11], 0, 0, 0, 1);
    return m;
  };
  const w = new Welder(1 << 16), ib = new IdxBuf(1 << 16);
  const objById = (path: string, id: string) => tag(files[path] || files[root], "object").find((o) => o.getAttribute("id") === id);
  const v = new THREE.Vector3();
  const emit = (path: string, id: string, m: THREE.Matrix4, depth: number) => {
    const o = objById(path, id); if (!o || depth > 8) return;
    const mesh = tag(o, "mesh")[0];
    if (mesh) {
      const vx = tag(mesh, "vertex"); const ids = new Int32Array(vx.length);
      vx.forEach((e, i) => { v.set(+e.getAttribute("x")!, +e.getAttribute("y")!, +e.getAttribute("z")!).applyMatrix4(m); ids[i] = w.add(v.x, v.y, v.z); });
      for (const t of tag(mesh, "triangle")) ib.push3(ids[+t.getAttribute("v1")!], ids[+t.getAttribute("v2")!], ids[+t.getAttribute("v3")!]);
    }
    for (const c of tag(o, "component")) {
      const p = attr(c, "p:path") || c.getAttribute("path") || path;
      emit(p.startsWith("/") ? p : "/" + p, c.getAttribute("objectid")!, m.clone().multiply(mat(c.getAttribute("transform"))), depth + 1);
    }
  };
  const items = tag(files[root], "item");
  if (items.length) for (const it of items) emit(attr(it, "p:path") || root, it.getAttribute("objectid")!, mat(it.getAttribute("transform")), 0);
  else for (const o of tag(files[root], "object")) emit(root, o.getAttribute("id")!, new THREE.Matrix4(), 0);
  if (!ib.n) for (const path of Object.keys(files)) for (const o of tag(files[path], "object")) if (tag(o, "mesh").length) emit(path, o.getAttribute("id")!, new THREE.Matrix4(), 0);
  return { verts: w.result(), idx: ib.result() };
}

/** GLB / glTF binary (what AI photo-to-3D services return). Y-up -> Z-up.
 *  With carve: the model's colour texture is turned into shallow relief (see carveDetail). */
export async function readGLB(buf: ArrayBuffer, opts: { carve?: boolean } = {}): Promise<Mesh> {
  const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
  const gltf = await new GLTFLoader().parseAsync(buf, "");
  gltf.scene.updateMatrixWorld(true);
  const w = new Welder(1 << 16), ib = new IdxBuf(1 << 16), v = new THREE.Vector3();
  const upZ = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  // per welded vertex: summed "darker than around it" from the texture, and how many samples
  let dSum = new Float32Array(1 << 16), dCnt = new Uint16Array(1 << 16);
  const grow = (n: number) => { if (n < dSum.length) return; let l = dSum.length; while (l <= n) l *= 2; const a = new Float32Array(l); a.set(dSum); dSum = a; const c = new Uint16Array(l); c.set(dCnt); dCnt = c; };
  const detailCache = new Map<unknown, { d: Float32Array; W: number; H: number } | null>();
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    const pos = m.geometry.getAttribute("position"); const mat = upZ.clone().multiply(m.matrixWorld);
    const uv = m.geometry.getAttribute("uv");
    const map = opts.carve && uv ? ((Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial)?.map : null;
    let det: { d: Float32Array; W: number; H: number } | null = null;
    if (map?.image) {
      if (!detailCache.has(map.image)) detailCache.set(map.image, textureDetail(map.image as CanvasImageSource & { width: number; height: number }));
      det = detailCache.get(map.image) ?? null;
    }
    const ids = new Uint32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mat); ids[i] = w.add(v.x, v.y, v.z);
      if (det && uv) {
        const u = uv.getX(i) - Math.floor(uv.getX(i)), t = uv.getY(i) - Math.floor(uv.getY(i));
        const x = Math.min(det.W - 1, Math.floor(u * det.W)), y = Math.min(det.H - 1, Math.floor(t * det.H));
        grow(ids[i]); dSum[ids[i]] += det.d[y * det.W + x]; dCnt[ids[i]]++;
      }
    }
    const ix = m.geometry.index;
    const n = ix ? ix.count : pos.count;
    for (let i = 0; i + 2 < n; i += 3) ib.push3(ids[ix ? ix.getX(i) : i], ids[ix ? ix.getX(i + 1) : i + 1], ids[ix ? ix.getX(i + 2) : i + 2]);
  });
  const mesh = { verts: w.result(), idx: ib.result() };
  if (opts.carve && detailCache.size) {
    const N = mesh.verts.length / 3, d = new Float32Array(N);
    for (let i = 0; i < N && i < dCnt.length; i++) if (dCnt[i]) d[i] = dSum[i] / dCnt[i];
    carveDetail(mesh, d);
  }
  return mesh;
}

/** From a colour texture: how much darker each pixel is than its surroundings (0..1).
 *  Only small dark features count (pupils, iris rims, lid lines, brows, beard hair); broad shadows and dark
 *  clothes are about as dark as their surroundings, so they stay flat. */
function textureDetail(img: CanvasImageSource & { width: number; height: number }) {
  const S = Math.min(1024, img.width || 1024);
  const W = S, H = Math.max(1, Math.round((S * (img.height || S)) / (img.width || S)));
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d", { willReadFrequently: true }); if (!x) return null;
  x.drawImage(img, 0, 0, W, H);
  const px = x.getImageData(0, 0, W, H).data, L = new Float32Array(W * H);
  for (let i = 0; i < L.length; i++) L[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) / 255;
  const r = Math.max(2, Math.round(W * 0.012)); // ~ the size of an eye in the texture
  const B = boxBlur(boxBlur(L, W, H, r), W, H, r);
  const d = new Float32Array(W * H);
  for (let i = 0; i < d.length; i++) d[i] = Math.max(0, B[i] - L[i]);
  return { d, W, H };
}

function boxBlur(src: Float32Array, W: number, H: number, r: number) {
  const tmp = new Float32Array(W * H), out = new Float32Array(W * H), k = 1 / (2 * r + 1);
  for (let y = 0; y < H; y++) { let s = 0; const o = y * W; for (let i = -r; i <= r; i++) s += src[o + Math.min(W - 1, Math.max(0, i))];
    for (let x = 0; x < W; x++) { tmp[o + x] = s * k; s += src[o + Math.min(W - 1, x + r + 1)] - src[o + Math.max(0, x - r)]; } }
  for (let x = 0; x < W; x++) { let s = 0; for (let i = -r; i <= r; i++) s += tmp[Math.min(H - 1, Math.max(0, i)) * W + x];
    for (let y = 0; y < H; y++) { out[y * W + x] = s * k; s += tmp[Math.min(H - 1, y + r + 1) * W + x] - tmp[Math.max(0, y - r) * W + x]; } }
  return out;
}

/** Push vertices inward along their normal where the texture is darker than around it:
 *  up to ~0.6 % of the model size (0.6 mm on a 10 cm bust), a little smoothed so it prints clean. */
export function carveDetail(m: Mesh, d: Float32Array) {
  const V = m.verts, I = m.idx, N = V.length / 3, nrm = new Float32Array(V.length);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], vx = V[c] - V[a], vy = V[c + 1] - V[a + 1], vz = V[c + 2] - V[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const k of [a, b, c]) { nrm[k] += nx; nrm[k + 1] += ny; nrm[k + 2] += nz; }
  }
  // one smoothing pass over neighbours so single noisy vertices don't spike
  const sum = new Float32Array(N), cnt = new Uint16Array(N);
  for (let t = 0; t < I.length; t += 3) for (let j = 0; j < 3; j++) { const p = I[t + j], q = I[t + (j + 1) % 3]; sum[p] += d[q]; cnt[p]++; sum[q] += d[p]; cnt[q]++; }
  let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < V.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], V[i + k]); max[k] = Math.max(max[k], V[i + k]); }
  const size = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  const depthMax = size * 0.006, thr = 0.04;
  for (let i = 0; i < N; i++) {
    const s = cnt[i] ? (d[i] * 0.5 + (sum[i] / cnt[i]) * 0.5) : d[i];
    if (s <= thr) continue;
    const depth = Math.min(depthMax, ((s - thr) / 0.25) * depthMax);
    const l = Math.hypot(nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]) || 1;
    for (let k = 0; k < 3; k++) V[i * 3 + k] -= (nrm[i * 3 + k] / l) * depth;
  }
}

/** Scale a mesh so its longest side is `mm` and it sits on the bed (z = 0). */
export function fitTo(m: Mesh, mm: number): Mesh {
  const V = m.verts; const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < V.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], V[i + k]); max[k] = Math.max(max[k], V[i + k]); }
  const s = mm / Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2], 1e-9);
  const c = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, min[2]];
  const out = new Float32Array(V.length);
  for (let i = 0; i < V.length; i += 3) for (let k = 0; k < 3; k++) out[i + k] = (V[i + k] - c[k]) * s;
  return { verts: out, idx: m.idx };
}

export type ReadResult = { kind: "mesh"; mesh: Mesh } | { kind: "step" } | { kind: "photo" };

/** Detects the format from the name AND the content (phones often send files with no/odd extension). */
export async function readModelFile(file: File): Promise<ReadResult> {
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  if (/^image\//.test(file.type) || ["jpg", "jpeg", "jfif", "png", "heic", "heif", "webp", "avif", "gif", "bmp", "tif", "tiff"].includes(ext)) return { kind: "photo" };
  if (["step", "stp"].includes(ext)) return { kind: "step" };
  const buf = await file.arrayBuffer();
  const head = new Uint8Array(buf, 0, Math.min(12, buf.byteLength));
  // photos with no / wrong extension: JPEG, PNG, WebP, HEIC by their first bytes
  const sig = String.fromCharCode(...head.slice(4, 12));
  if ((head[0] === 0xff && head[1] === 0xd8) || (head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e) || (String.fromCharCode(...head.slice(0, 4)) === "RIFF" && sig.includes("WEBP")) || /ftyp(heic|heix|mif1|avif)/.test(sig)) return { kind: "photo" };
  const isZip = head[0] === 0x50 && head[1] === 0x4b;
  let mesh: Mesh;
  const isGLB = head[0] === 0x67 && head[1] === 0x6c && head[2] === 0x54 && head[3] === 0x46; // "glTF"
  if (ext === "glb" || isGLB) mesh = await readGLB(buf);
  else if (ext === "3mf" || isZip) mesh = await read3MF(buf);
  else if (ext === "obj") mesh = readOBJ(new TextDecoder().decode(buf));
  else if (ext === "stl" || isBinarySTL(buf) || /solid/i.test(new TextDecoder().decode(new Uint8Array(buf, 0, Math.min(80, buf.byteLength))))) {
    mesh = isBinarySTL(buf) ? readBinarySTL(buf) : readAsciiSTL(new TextDecoder().decode(buf));
  } else {
    const text = new TextDecoder().decode(new Uint8Array(buf, 0, Math.min(4096, buf.byteLength)));
    if (/^\s*(v|vn|vt|f|o|g|#|mtllib)\s/m.test(text)) mesh = readOBJ(new TextDecoder().decode(buf));
    else if (/ISO-10303/.test(text)) return { kind: "step" };
    else throw new Error("unsupported");
  }
  if (mesh.idx.length < 3) throw new Error("empty");
  return { kind: "mesh", mesh };
}

/* ------------------------------------------------------------------ */
/* Clean, repair, compress                                             */
/* ------------------------------------------------------------------ */
/** Remove degenerate triangles (repeated vertex / zero area) and exact duplicates. */
export function clean(m: Mesh) {
  const { verts: V, idx } = m; const n = idx.length / 3;
  const seen = new Set<number>(); const out = new IdxBuf(idx.length); const N = V.length / 3;
  const big = N > 2 ** 17; // keys would overflow 2^53 -> fall back to string keys for very large meshes
  const seenS = new Set<string>();
  for (let t = 0; t < n; t++) {
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
    if (a === b || b === c || a === c) continue;
    const ux = V[b * 3] - V[a * 3], uy = V[b * 3 + 1] - V[a * 3 + 1], uz = V[b * 3 + 2] - V[a * 3 + 2];
    const vx = V[c * 3] - V[a * 3], vy = V[c * 3 + 1] - V[a * 3 + 1], vz = V[c * 3 + 2] - V[a * 3 + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * cx + cy * cy + cz * cz < 1e-20) continue;
    // canonical rotation so the same oriented triangle hashes the same
    let p = a, q = b, r = c;
    if (b < p && b < c) { p = b; q = c; r = a; } else if (c < p && c < b) { p = c; q = a; r = b; }
    if (big) { const k = `${p},${q},${r}`; if (seenS.has(k)) continue; seenS.add(k); }
    else { const k = (p * N + q) * N + r; if (seen.has(k)) continue; seen.add(k); }
    out.push3(a, b, c);
  }
  const idx2 = out.result();
  return { mesh: { verts: V, idx: idx2 }, removed: n - idx2.length / 3 };
}

/** Directed half-edge map: key a*N+b -> count. Boundary = half-edge whose twin is missing. */
function boundaryHalfEdges(m: Mesh) {
  const N = m.verts.length / 3, idx = m.idx;
  const he = new Map<number, number>();
  for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = idx[i + k], b = idx[i + ((k + 1) % 3)];
    const key = a * N + b; he.set(key, (he.get(key) || 0) + 1);
  }
  const out: [number, number][] = [];
  he.forEach((_, key) => { const a = Math.floor(key / N), b = key - a * N; if (!he.has(b * N + a)) out.push([a, b]); });
  return out;
}

export function countOpenEdges(m: Mesh) { return boundaryHalfEdges(m).length; }

/** Close each boundary loop with a fan around its centre. */
export function fillHoles(m: Mesh, maxLoop = 20000) {
  const bnd = boundaryHalfEdges(m);
  if (!bnd.length) return { mesh: m, found: 0, filled: 0 };
  // walking the boundary opposite to the existing half-edges gives correctly oriented patches
  const next = new Map<number, number>(); const bad = new Set<number>();
  for (const [a, b] of bnd) { if (next.has(b)) bad.add(b); next.set(b, a); }
  const used = new Set<number>(); const loops: number[][] = []; let skipped = 0;
  for (const start of next.keys()) {
    if (used.has(start) || bad.has(start)) continue;
    const loop: number[] = []; let v = start; let ok = true;
    while (true) {
      if (used.has(v) || bad.has(v)) { ok = false; break; }
      used.add(v); loop.push(v);
      const nv = next.get(v); if (nv === undefined) { ok = false; break; }
      v = nv; if (v === start) break;
      if (loop.length > maxLoop) { ok = false; break; }
    }
    if (ok && loop.length >= 3) loops.push(loop); else skipped++;
  }
  const V = m.verts; const extra: number[] = []; const ib = new IdxBuf(m.idx.length + bnd.length * 3);
  ib.a.set(m.idx); ib.n = m.idx.length;
  let nv = V.length / 3;
  for (const loop of loops) {
    if (loop.length === 3) { ib.push3(loop[0], loop[1], loop[2]); continue; }
    let cx = 0, cy = 0, cz = 0;
    for (const i of loop) { cx += V[i * 3]; cy += V[i * 3 + 1]; cz += V[i * 3 + 2]; }
    extra.push(cx / loop.length, cy / loop.length, cz / loop.length);
    const c = nv++;
    for (let k = 0; k < loop.length; k++) ib.push3(loop[k], loop[(k + 1) % loop.length], c);
  }
  const verts = new Float32Array(V.length + extra.length); verts.set(V); verts.set(extra, V.length);
  return { mesh: { verts, idx: ib.result() }, found: loops.length + skipped, filled: loops.length };
}

/** Vertex-clustering decimation to at most `target` triangles (shape kept, detail evened out). */
export async function compress(m: Mesh, target = TARGET_TRIS): Promise<Mesh> {
  const n = m.idx.length / 3;
  if (n <= target) return m;
  const V = m.verts, N = V.length / 3;
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < N; i++) {
    const x = V[i * 3], y = V[i * 3 + 1], z = V[i * 3 + 2];
    if (x < minX) minX = x; if (y < minY) minY = y; if (z < minZ) minZ = z;
    if (x > maxX) maxX = x; if (y > maxY) maxY = y; if (z > maxZ) maxZ = z;
  }
  let area = 0;
  for (let t = 0; t < n; t++) {
    const a = m.idx[t * 3] * 3, b = m.idx[t * 3 + 1] * 3, c = m.idx[t * 3 + 2] * 3;
    const ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2];
    const vx = V[c] - V[a], vy = V[c + 1] - V[a + 1], vz = V[c + 2] - V[a + 2];
    area += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
  }
  let cell = Math.sqrt((2 * area) / target) * 0.9;
  let best: Mesh | null = null;
  for (let iter = 0; iter < 6; iter++) {
    await tick();
    const res = cluster(m, cell, minX, minY, minZ);
    const got = res.idx.length / 3;
    if (got <= target) { if (!best || got > best.idx.length / 3) best = res; if (got > target * 0.85) break; cell *= Math.sqrt(got / target) * 0.98; }
    else cell *= Math.sqrt(got / target) * 1.03;
  }
  if (!best) best = cluster(m, cell * 1.5, minX, minY, minZ);
  return best;
}

function cluster(m: Mesh, cell: number, ox: number, oy: number, oz: number): Mesh {
  const V = m.verts, N = V.length / 3, inv = 1 / cell;
  const cellOf = new Int32Array(N); const map = new Map<number, number>();
  const sums: number[] = []; const cnt: number[] = [];
  const K = 2 ** 17;
  for (let i = 0; i < N; i++) {
    const ix = Math.floor((V[i * 3] - ox) * inv), iy = Math.floor((V[i * 3 + 1] - oy) * inv), iz = Math.floor((V[i * 3 + 2] - oz) * inv);
    const key = (ix * K + iy) * K + iz;
    let id = map.get(key);
    if (id === undefined) { id = cnt.length; map.set(key, id); sums.push(0, 0, 0); cnt.push(0); }
    sums[id * 3] += V[i * 3]; sums[id * 3 + 1] += V[i * 3 + 1]; sums[id * 3 + 2] += V[i * 3 + 2]; cnt[id]++;
    cellOf[i] = id;
  }
  const verts = new Float32Array(cnt.length * 3);
  for (let i = 0; i < cnt.length; i++) { verts[i * 3] = sums[i * 3] / cnt[i]; verts[i * 3 + 1] = sums[i * 3 + 1] / cnt[i]; verts[i * 3 + 2] = sums[i * 3 + 2] / cnt[i]; }
  const ib = new IdxBuf(m.idx.length / 3);
  for (let t = 0; t < m.idx.length; t += 3) {
    const a = cellOf[m.idx[t]], b = cellOf[m.idx[t + 1]], c = cellOf[m.idx[t + 2]];
    if (a !== b && b !== c && a !== c) ib.push3(a, b, c);
  }
  return clean({ verts, idx: ib.result() }).mesh;
}

/* ------------------------------------------------------------------ */
/* Output                                                              */
/* ------------------------------------------------------------------ */
export function toGeometry(m: Mesh) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(m.verts, 3));
  g.setIndex(new THREE.BufferAttribute(m.idx, 1));
  return g;
}

export function meshToSTL(m: Mesh): Blob {
  const n = m.idx.length / 3, V = m.verts;
  const buf = new ArrayBuffer(84 + 50 * n), dv = new DataView(buf);
  new Uint8Array(buf).set(new TextEncoder().encode("3D PLANET processed mesh"));
  dv.setUint32(80, n, true);
  let o = 84;
  for (let t = 0; t < n; t++, o += 50) {
    const a = m.idx[t * 3] * 3, b = m.idx[t * 3 + 1] * 3, c = m.idx[t * 3 + 2] * 3;
    const ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2];
    const vx = V[c] - V[a], vy = V[c + 1] - V[a + 1], vz = V[c + 2] - V[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    dv.setFloat32(o, nx, true); dv.setFloat32(o + 4, ny, true); dv.setFloat32(o + 8, nz, true);
    for (const [k, p] of [[a, 12], [b, 24], [c, 36]] as const) {
      dv.setFloat32(o + p, V[k], true); dv.setFloat32(o + p + 4, V[k + 1], true); dv.setFloat32(o + p + 8, V[k + 2], true);
    }
  }
  return new Blob([buf], { type: "model/stl" });
}

export const PROCESS_STEPS = [
  { ar: "قراءة الملف", en: "Reading file" },
  { ar: "تحويل إلى Mesh: دمج النقاط وتنظيف المثلثات", en: "Mesh: weld vertices, clean triangles" },
  { ar: "إصلاح الفتحات", en: "Repair holes" },
  { ar: `ضغط لأقل من ${MAX_MB} ميغا`, en: `Compress below ${MAX_MB} MB` },
  { ar: "تجهيز ملف STL", en: "Build STL file" },
] as const;

/** Full pipeline with progress callbacks. */
export async function processUpload(file: File, onStep: (i: number) => void) {
  onStep(0); await tick();
  const r = await readModelFile(file);
  if (r.kind !== "mesh") return r;
  return processMesh(r.mesh, file.size / 1048576, onStep);
}

/** Steps 1-4 on a mesh that is already in memory (uploads and AI results). */
export async function processMesh(mesh: Mesh, fileMB: number, onStep: (i: number) => void = () => {}) {
  const trisIn = mesh.idx.length / 3;
  onStep(1); await tick();
  const c = clean(mesh);
  onStep(2); await tick();
  const f = fillHoles(c.mesh);
  onStep(3); await tick();
  const small = await compress(f.mesh);
  onStep(4); await tick();
  const stl = meshToSTL(small);
  const report: MeshReport = {
    fileMB, trisIn, trisOut: small.idx.length / 3, outMB: stl.size / 1048576,
    removed: c.removed, holesFound: f.found, holesFilled: f.filled,
    openEdges: countOpenEdges(small), compressed: small !== f.mesh,
  };
  return { kind: "mesh" as const, mesh: small, stl, report };
}
