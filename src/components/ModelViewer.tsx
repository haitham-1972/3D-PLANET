"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

/** Interactive 3D preview of a mesh (drag to rotate, pinch/scroll to zoom). */
export function ModelViewer({ geometry, color = "#8b5cf6", className = "", wireframe = false, autoRotate = true }:
  { geometry: THREE.BufferGeometry | null; color?: string; className?: string; wireframe?: boolean; autoRotate?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const matRef = useRef<THREE.MeshStandardMaterial | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el || !geometry) return;
    let renderer: THREE.WebGLRenderer;
    // some browsers / phones have WebGL switched off: show a note instead of crashing the page
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { el.dataset.nogl = "1"; return; }
    delete el.dataset.nogl;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 5000);
    scene.add(new THREE.HemisphereLight(0xc7d2fe, 0x1e1b4b, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(1, 2, 1.5); scene.add(key);
    const rim = new THREE.DirectionalLight(0xa78bfa, 1.5); rim.position.set(-2, 1, -2); scene.add(rim);

    const g = geometry.clone();
    g.computeVertexNormals();
    g.computeBoundingBox();
    const box = g.boundingBox!; const c = new THREE.Vector3(); box.getCenter(c);
    g.translate(-c.x, -c.y, -c.z);
    const s = new THREE.Vector3(); box.getSize(s);
    const r = Math.max(s.x, s.y, s.z) || 1;
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, wireframe, flatShading: true });
    matRef.current = mat;
    const mesh = new THREE.Mesh(g, mat);
    mesh.rotation.x = -Math.PI / 2; // printer Z-up -> three Y-up
    scene.add(mesh);
    const grid = new THREE.GridHelper(r * 2.2, 22, 0x6366f1, 0x272a5e);
    grid.position.y = -s.z / 2; scene.add(grid);

    cam.position.set(r * 1.4, r * 1.0, r * 1.6);
    const ctl = new OrbitControls(cam, renderer.domElement);
    ctl.enableDamping = true; ctl.autoRotate = autoRotate; ctl.autoRotateSpeed = 1.6;

    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();
    let raf = 0;
    const loop = () => { ctl.update(); renderer.render(scene, cam); raf = requestAnimationFrame(loop); };
    loop();
    return () => { cancelAnimationFrame(raf); ro.disconnect(); ctl.dispose(); renderer.dispose(); g.dispose(); mat.dispose(); el.removeChild(renderer.domElement); };
  }, [geometry, wireframe, autoRotate]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { matRef.current?.color.set(color); }, [color]);

  return <div ref={host} className={`relative touch-none ${className}`} />;
}
