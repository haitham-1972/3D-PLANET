"use client";
import { useEffect, useRef, useState } from "react";
import { LITHO, LITHO_K } from "@/lib/lithophane";
import { lithoShapeGeometryAsync } from "@/lib/lithoAsync";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export type LithoShape = "lamp" | "shadow" | "sphere" | "cylinder" | "heart" | "cube" | "star" | "panel";
export const LITHO_SHAPES: { id: LithoShape; ar: string; en: string }[] = [
  { id: "lamp", ar: "مصباح", en: "Lamp" }, { id: "shadow", ar: "صورة الظل", en: "Shadow Picture" },
  { id: "sphere", ar: "كرة", en: "Sphere" }, { id: "cylinder", ar: "أسطوانة", en: "Cylinder" },
  { id: "heart", ar: "قلب", en: "Heart" }, { id: "cube", ar: "مكعب", en: "Cube" },
  { id: "star", ar: "نجمة", en: "Star" }, { id: "panel", ar: "لوحة", en: "Panel" },
];

const VERT = /* glsl */ `
attribute float thick;
varying float vT; varying vec3 vN;
void main() {
  vT = thick; vN = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
// Unlit: pale plastic where the relief shows in shading. Lit: light through the plastic, exp(-k·thickness).
const FRAG = /* glsl */ `
uniform float lit;
varying float vT; varying vec3 vN;
void main() {
  vec3 n = normalize(vN);
  float d = max(dot(n, normalize(vec3(0.35, 0.55, 0.75))), 0.0);
  vec3 plastic = vec3(0.93, 0.91, 0.86) * (0.32 + 0.68 * d);
  float T = exp(-${LITHO_K.toFixed(3)} * (vT - ${LITHO.thinnest.toFixed(3)})); // same Beer–Lambert law as the print
  vec3 glow = vec3(1.0, 0.80, 0.52) * pow(T, 1.0 / 2.2) * 1.08;           // linear light -> screen
  gl_FragColor = vec4(mix(plastic, glow + plastic * 0.06, lit), 1.0);
}`;

/**
 * Lit preview built from the real printable lithophane: the same relief that gets printed,
 * with light shining through it (thin = bright, thick = dark).
 */
export function LithoPreview3D({ shape, srcs, boost, lit, sizeMM = 100, className = "" }:
  { shape: LithoShape; srcs: (CanvasImageSource | null)[]; boost: boolean; lit: number; sizeMM?: number; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const matRef = useRef<THREE.ShaderMaterial | null>(null);
  const [geo, setGeo] = useState<THREE.BufferGeometry | null>(null);

  useEffect(() => {
    if (!srcs.length) return;
    const ac = new AbortController();
    lithoShapeGeometryAsync(shape, srcs, boost, -1, "preview", sizeMM, ac.signal).then(setGeo).catch(() => {});
    return () => ac.abort();
  }, [shape, srcs, boost, sizeMM]);

  useEffect(() => {
    const el = host.current!;
    if (!geo) return;
    let renderer: THREE.WebGLRenderer;
    // some browsers / phones have WebGL switched off: show a note instead of crashing the page
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { el.dataset.nogl = "1"; return; }
    delete el.dataset.nogl;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    cam.position.set(1.4, 1.5, 4.2);
    const ctl = new OrbitControls(cam, renderer.domElement);
    ctl.enableDamping = true; ctl.autoRotate = true; ctl.autoRotateSpeed = 1.2; ctl.target.set(0, 0, 0);

    const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { lit: { value: 1 } } });
    matRef.current = mat;
    // model is Z-up in mm: turn to Y-up, centre, scale to ~2 units
    const g = geo.clone(); g.rotateX(-Math.PI / 2); g.computeBoundingBox();
    const bb = g.boundingBox!, c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
    const k = 2 / Math.max(sz.x, sz.y, sz.z); g.translate(-c.x, -c.y, -c.z); g.scale(k, k, k); // normals already rotate with the mesh
    const mesh = new THREE.Mesh(g, mat);
    const grp = new THREE.Group(); grp.add(mesh);
    if (shape === "lamp" || shape === "cube" || shape === "cylinder" || shape === "sphere") {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.82, 0.14, 48), new THREE.MeshBasicMaterial({ color: 0x1c1f33 }));
      base.position.y = -(sz.y * k) / 2 - 0.07; grp.add(base);
    } else {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(sz.x * k * 0.9, 0.1, 0.45), new THREE.MeshBasicMaterial({ color: 0x1c1f33 }));
      stand.position.y = -(sz.y * k) / 2 - 0.05; grp.add(stand);
    }
    scene.add(grp);

    const resize = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();
    let raf = 0;
    const loop = () => { ctl.update(); renderer.render(scene, cam); raf = requestAnimationFrame(loop); };
    loop();
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); ctl.dispose(); renderer.dispose(); g.dispose(); mat.dispose();
      el.removeChild(renderer.domElement); matRef.current = null;
    };
  }, [geo, shape]);

  useEffect(() => { if (matRef.current) matRef.current.uniforms.lit.value = lit; });

  return (
    <div ref={host} className={`relative touch-none ${className}`}
      style={{ background: `radial-gradient(circle at 50% 50%, rgba(255,190,100,${0.35 * lit}), transparent 60%)` }}>
      {!geo && <span className="absolute inset-0 grid place-items-center text-sm text-muted">…</span>}
    </div>
  );
}
