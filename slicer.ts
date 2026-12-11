import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Bambu-Studio-style estimate for the fixed HIGH quality profile (0.12 mm).
 * Settings mirror Bambu's "0.12mm Fine" defaults: 2 walls of 0.42 mm,
 * 5 top / 4 bottom layers, 15% gyroid infill. Tune the rates below to match
 * your real slicer output once you compare a few jobs.
 */
export const PROFILE = {
  layer: 0.12,           // mm (the ONLY quality offered)
  wallLine: 0.42, walls: 2,
  topLayers: 5, bottomLayers: 4,
  infill: 0.15,
  flow: 9,               // effective mm³/s at 0.12 mm on A1/P1S incl. travel
  perLayerSec: 3.2,      // overhead per layer (z-hop, wipe, accel)
};
export const RATES = {
  machinePerHour: 8,     // AED / hour of printer time
  setup: 20,             // AED handling per job
  materialMarkup: 2.2,   // × spool cost per gram
  minimum: 35,           // AED minimum per job
};

export type MeshStats = {
  volume: number;        // mm³
  area: number;          // mm²
  size: THREE.Vector3;   // mm
  triangles: number;
  openEdges: number;     // >0 means holes / non-manifold
};

export function meshStats(geo: THREE.BufferGeometry): MeshStats {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.getAttribute("position");
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const ab = new THREE.Vector3(), ac = new THREE.Vector3();
  let vol = 0, area = 0;
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
    vol += a.dot(b.clone().cross(c)) / 6;
    ab.subVectors(b, a); ac.subVectors(c, a);
    area += ab.cross(ac).length() / 2;
  }
  g.computeBoundingBox();
  const size = new THREE.Vector3(); g.boundingBox!.getSize(size);

  // open-edge check on welded mesh
  const welded = mergeVertices(new THREE.BufferGeometry().setAttribute("position", pos.clone()), 1e-4);
  const idx = welded.index!;
  const edges = new Map<string, number>();
  for (let i = 0; i < idx.count; i += 3) {
    const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)];
    if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue; // degenerate
    for (let k = 0; k < 3; k++) {
      const u = t[k], v = t[(k + 1) % 3];
      const key = u < v ? `${u}_${v}` : `${v}_${u}`;
      edges.set(key, (edges.get(key) || 0) + 1);
    }
  }
  let open = 0; edges.forEach((n) => { if (n !== 2) open++; });
  return { volume: Math.abs(vol), area, size, triangles: pos.count / 3, openEdges: open };
}

export function estimate(stats: MeshStats, densityGcm3: number, spoolPriceAed: number, rates: { perHour: number; setup: number; minimum: number; markup?: number } = { perHour: RATES.machinePerHour, setup: RATES.setup, minimum: RATES.minimum }) {
  const P = PROFILE;
  const shellT = P.walls * P.wallLine;
  const sideShell = Math.min(stats.volume, stats.area * shellT * 0.75);
  const footprint = stats.volume / Math.max(stats.size.z, 1);
  const caps = Math.min(stats.volume - sideShell, footprint * (P.topLayers + P.bottomLayers) * P.layer);
  const solid = sideShell + Math.max(0, caps);
  const inner = Math.max(0, stats.volume - solid);
  const extruded = solid + inner * P.infill;            // mm³
  const grams = (extruded / 1000) * densityGcm3 * 1.03; // + purge/skirt
  const layers = Math.ceil(stats.size.z / P.layer);
  const seconds = extruded / P.flow + layers * P.perLayerSec + 6 * 60; // + heat / calibrate
  const hours = seconds / 3600;
  const material = grams * (spoolPriceAed / 1000) * (rates.markup ?? RATES.materialMarkup);
  const price = Math.max(rates.minimum, Math.ceil(rates.setup + material + hours * rates.perHour));
  return { grams: Math.round(grams), hours, layers, price };
}

export const fmtHours = (h: number, lang: "ar" | "en") => {
  const hh = Math.floor(h), mm = Math.round((h - hh) * 60);
  return lang === "ar" ? `${hh} س ${mm} د` : `${hh}h ${mm}m`;
};
