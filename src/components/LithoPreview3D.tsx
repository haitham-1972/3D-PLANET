"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export type LithoShape = "lamp" | "shadow" | "sphere" | "cylinder" | "heart" | "cube" | "star" | "panel";
export const LITHO_SHAPES: { id: LithoShape; ar: string; en: string }[] = [
  { id: "lamp", ar: "مصباح", en: "Lamp" }, { id: "shadow", ar: "صورة الظل", en: "Shadow Picture" },
  { id: "sphere", ar: "كرة", en: "Sphere" }, { id: "cylinder", ar: "أسطوانة", en: "Cylinder" },
  { id: "heart", ar: "قلب", en: "Heart" }, { id: "cube", ar: "مكعب", en: "Cube" },
  { id: "star", ar: "نجمة", en: "Star" }, { id: "panel", ar: "لوحة", en: "Panel" },
];

function maskShape(kind: "heart" | "star") {
  const s = new THREE.Shape();
  if (kind === "heart") {
    s.moveTo(0, -0.9);
    s.bezierCurveTo(-0.2, -0.65, -1, -0.25, -1, 0.3);
    s.bezierCurveTo(-1, 0.85, -0.35, 1, 0, 0.55);
    s.bezierCurveTo(0.35, 1, 1, 0.85, 1, 0.3);
    s.bezierCurveTo(1, -0.25, 0.2, -0.65, 0, -0.9);
  } else {
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.45 : 1, a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
  }
  const g = new THREE.ShapeGeometry(s, 24);
  // planar UVs from -1..1
  const pos = g.getAttribute("position"); const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) { uv[i * 2] = (pos.getX(i) + 1) / 2; uv[i * 2 + 1] = (pos.getY(i) + 1) / 2; }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return g;
}

export function LithoPreview3D({ shape, faces, version, lit, className = "" }:
  { shape: LithoShape; faces: HTMLCanvasElement[]; version: number; lit: number; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const texRef = useRef<THREE.CanvasTexture[]>([]);
  const glowRef = useRef<THREE.PointLight | null>(null);
  const bgRef = useRef<THREE.Mesh | null>(null);

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    // some browsers / phones have WebGL switched off: show a note instead of crashing the page
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { el.dataset.nogl = "1"; return; }
    delete el.dataset.nogl;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    cam.position.set(2.6, 1.6, 3.4);
    const ctl = new OrbitControls(cam, renderer.domElement);
    ctl.enableDamping = true; ctl.autoRotate = true; ctl.autoRotateSpeed = 1.2; ctl.target.set(0, 0.1, 0);
    scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const glow = new THREE.PointLight(0xffc46b, 4, 6); glow.position.set(0, 0, 0); scene.add(glow); glowRef.current = glow;

    const texs = faces.map((f) => { const tx = new THREE.CanvasTexture(f); tx.colorSpace = THREE.SRGBColorSpace; return tx; });
    texRef.current = texs;
    const mat = (i: number) => new THREE.MeshBasicMaterial({ map: texs[i % texs.length], side: THREE.DoubleSide });
    const rimMat = new THREE.MeshBasicMaterial({ color: 0xe8e2d4 });
    const grp = new THREE.Group();
    const S = 1.6; const rim = (4 / 80) * S;

    if (shape === "lamp" || shape === "cube") {
      const sides = shape === "lamp" ? 4 : 4;
      for (let i = 0; i < sides; i++) {
        const pl = new THREE.Mesh(new THREE.PlaneGeometry(S, S), mat(i));
        const a = (i / 4) * Math.PI * 2;
        pl.position.set(Math.sin(a) * S / 2, 0, Math.cos(a) * S / 2); pl.rotation.y = a; grp.add(pl);
      }
      const frame = new THREE.BoxGeometry(S + rim * 2, rim, S + rim * 2);
      const top = new THREE.Mesh(frame, rimMat); top.position.y = S / 2 + rim / 2;
      const bot = new THREE.Mesh(frame, rimMat); bot.position.y = -S / 2 - rim / 2;
      if (shape === "cube") { const capT = new THREE.Mesh(new THREE.PlaneGeometry(S, S), mat(0)); capT.rotation.x = -Math.PI / 2; capT.position.y = S / 2 + rim; grp.add(capT); }
      grp.add(top, bot);
      for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(rim, S, rim), rimMat); post.position.set((x * S) / 2, 0, (z * S) / 2); grp.add(post);
      }
      const base = new THREE.Mesh(new THREE.CylinderGeometry(S * 0.75, S * 0.8, 0.18, 40), new THREE.MeshStandardMaterial({ color: 0x23263a }));
      base.position.y = -S / 2 - rim - 0.09; grp.add(base);
    } else if (shape === "sphere") {
      grp.add(new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), mat(0)));
    } else if (shape === "cylinder") {
      grp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.8, 64, 1, true), mat(0)));
    } else if (shape === "heart" || shape === "star") {
      const m = new THREE.Mesh(maskShape(shape), mat(0)); m.scale.setScalar(1.1); grp.add(m);
    } else if (shape === "panel" || shape === "shadow") {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat(0)); grp.add(m);
      const stand = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.4), rimMat); stand.position.y = -1.06; grp.add(stand);
      if (shape === "shadow") {
        const wall = new THREE.Mesh(new THREE.PlaneGeometry(4, 3), new THREE.MeshBasicMaterial({ map: texs[0], transparent: true, opacity: 0.35 }));
        wall.position.set(0, 0.2, -1.6); grp.add(wall); bgRef.current = wall;
      }
    }
    scene.add(grp);

    const resize = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();
    let raf = 0;
    const loop = () => { ctl.update(); renderer.render(scene, cam); raf = requestAnimationFrame(loop); };
    loop();
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); ctl.dispose(); renderer.dispose(); texs.forEach((tx) => tx.dispose());
      el.removeChild(renderer.domElement); bgRef.current = null;
    };
  }, [shape, faces]);

  useEffect(() => { texRef.current.forEach((tx) => (tx.needsUpdate = true)); }, [version]);
  useEffect(() => { if (glowRef.current) glowRef.current.intensity = 4 * lit; }, [lit]);

  return (
    <div ref={host} className={`relative touch-none ${className}`}
      style={{ background: `radial-gradient(circle at 50% 50%, rgba(255,190,100,${0.35 * lit}), transparent 60%)` }} />
  );
}
