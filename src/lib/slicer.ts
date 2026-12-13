import * as THREE from "three";
import { countOpenEdges, weldSoup } from "./meshtools";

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
  // works on indexed meshes directly; triangle soups are welded first
  const m = geo.index
    ? { verts: geo.getAttribute("position").array as Float32Array, idx: geo.index.array as Uint32Array }
    : weldSoup(geo.getAttribute("position").array as Float32Array);
  const V = m.verts, I = m.idx;
  let vol = 0, area = 0;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const ax = V[a], ay = V[a + 1], az = V[a + 2], bx = V[b], by = V[b + 1], bz = V[b + 2], cx = V[c], cy = V[c + 1], cz = V[c + 2];
    vol += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    area += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
  }
  const box = new THREE.Box3().setFromBufferAttribute(new THREE.BufferAttribute(V, 3));
  const size = new THREE.Vector3(); box.getSize(size);
  return { volume: Math.abs(vol), area, size, triangles: I.length / 3, openEdges: countOpenEdges(m) };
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
