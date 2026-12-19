"use client";
import { useEffect, useRef, useState } from "react";
import { LITHO, LITHO_K, type LithoCrop } from "@/lib/lithophane";
import { lithoShapeGeometryAsync } from "@/lib/lithoAsync";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export type LithoShape = "lamp" | "shadow" | "sphere" | "cylinder" | "heart" | "cube" | "star" | "panel" | "frame_land" | "frame_port" | "moon" | "ceiling" | "tablelamp";
export const LITHO_SHAPES: { id: LithoShape; ar: string; en: string }[] = [
  { id: "lamp", ar: "مصباح", en: "Lamp" }, { id: "shadow", ar: "صورة الظل", en: "Shadow Picture" },
  { id: "sphere", ar: "كرة", en: "Sphere" }, { id: "cylinder", ar: "أسطوانة", en: "Cylinder" },
  { id: "heart", ar: "قلب", en: "Heart" }, { id: "cube", ar: "مكعب", en: "Cube" },
  { id: "star", ar: "نجمة", en: "Star" }, { id: "panel", ar: "لوحة", en: "Panel" },
  { id: "frame_land", ar: "برواز مضيء", en: "Light frame" }, { id: "frame_port", ar: "برواز LED", en: "LED frame" },
  { id: "moon", ar: "مصباح قمر", en: "Moon lamp" }, { id: "ceiling", ar: "أباجورة سقف", en: "Ceiling shade" },
  { id: "tablelamp", ar: "أباجورة طاولة", en: "Table lamp" },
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
export function LithoPreview3D({ shape, srcs, crops, boost, lit, sizeMM = 100, className = "" }:
  { shape: LithoShape; srcs: (CanvasImageSource | null)[]; crops?: LithoCrop[]; boost: boolean; lit: number; sizeMM?: number; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const matRef = useRef<THREE.ShaderMaterial | null>(null);
  const [geo, setGeo] = useState<THREE.BufferGeometry | null>(null);

  useEffect(() => {
    if (!srcs.length) return;
    const ac = new AbortController();
    lithoShapeGeometryAsync(shape, srcs, boost, -1, "preview", sizeMM, ac.signal, crops).then(setGeo).catch(() => {});
    return () => ac.abort();
  }, [shape, srcs, boost, sizeMM, crops]);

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
    const k = (shape === "moon" || shape === "ceiling" || shape === "tablelamp" ? 1.55 : 2) / Math.max(sz.x, sz.y, sz.z); g.translate(-c.x, -c.y, -c.z); g.scale(k, k, k); // normals already rotate with the mesh
    const mesh = new THREE.Mesh(g, mat);
    const grp = new THREE.Group(); grp.add(mesh);
    const W = sz.x * k, Hy = sz.y * k, D = sz.z * k, bottom = -Hy / 2;
    const dark = new THREE.MeshBasicMaterial({ color: 0x1c1f33 }), black = new THREE.MeshBasicMaterial({ color: 0x111114 });
    const wood = new THREE.MeshBasicMaterial({ color: 0x8a5a32 });
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); grp.add(o); return o; };
    if (shape === "frame_land" || shape === "frame_port") {
      // deep black light-box frame around the picture
      const f = 0.09, d = 0.3;
      add(new THREE.BoxGeometry(W + 2 * f, f, d), black, 0, Hy / 2 + f / 2, -d / 2 + D / 2);
      add(new THREE.BoxGeometry(W + 2 * f, f, d), black, 0, -Hy / 2 - f / 2, -d / 2 + D / 2);
      add(new THREE.BoxGeometry(f, Hy, d), black, W / 2 + f / 2, 0, -d / 2 + D / 2);
      add(new THREE.BoxGeometry(f, Hy, d), black, -W / 2 - f / 2, 0, -d / 2 + D / 2);
    } else if (shape === "moon") {
      // wooden tripod cradle
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        const leg = add(new THREE.CylinderGeometry(0.035, 0.035, 0.75, 10), wood, Math.cos(a) * 0.32, bottom - 0.12, Math.sin(a) * 0.32);
        leg.lookAt(0, bottom + 0.3, 0); leg.rotateX(Math.PI / 2);
      }
    } else if (shape === "ceiling") {
      add(new THREE.CylinderGeometry(0.012, 0.012, 2.2, 8), black, 0, Hy / 2 + 1.1, 0);
      add(new THREE.CylinderGeometry(0.12, 0.16, 0.08, 24), black, 0, Hy / 2 + 0.05, 0);
    } else if (shape === "tablelamp") {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const leg = add(new THREE.CylinderGeometry(0.03, 0.04, 0.7, 10), black, Math.cos(a) * 0.38, bottom - 0.3, Math.sin(a) * 0.38);
        leg.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
      }
      add(new THREE.CylinderGeometry(0.06, 0.06, 0.2, 12), black, 0, bottom - 0.05, 0);
    } else if (shape === "lamp" || shape === "cube" || shape === "cylinder" || shape === "sphere") {
      add(new THREE.CylinderGeometry(0.75, 0.82, 0.14, 48), dark, 0, bottom - 0.07, 0);
    } else {
      add(new THREE.BoxGeometry(W * 0.9, 0.1, 0.45), dark, 0, bottom - 0.05, 0);
    }
    if (shape === "tablelamp" || shape === "moon") grp.position.y = 0.3; else if (shape === "ceiling") grp.position.y = -0.25;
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
