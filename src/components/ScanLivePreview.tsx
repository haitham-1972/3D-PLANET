"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { demoScanGeometry } from "@/lib/scan";

/** Live point-cloud/mesh preview that fills in as the user walks around the object. */
export function ScanLivePreview({ bins, className = "" }: { bins: boolean[]; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const binsRef = useRef(bins);
  binsRef.current = bins;

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    // some browsers / phones have WebGL switched off: show a note instead of crashing the page
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { el.dataset.nogl = "1"; return; }
    delete el.dataset.nogl;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(38, 1, 1, 2000);
    cam.position.set(0, 120, 230); cam.lookAt(0, 50, 0);

    const g = demoScanGeometry(72, false);
    g.rotateX(-Math.PI / 2);
    const pos = g.getAttribute("position");
    const n = pos.count;
    const angles = new Float32Array(n);
    for (let i = 0; i < n; i++) angles[i] = (Math.atan2(pos.getZ(i), pos.getX(i)) + Math.PI) / (2 * Math.PI);
    const colors = new Float32Array(n * 3);
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.2, vertexColors: true, transparent: true }));
    const wire = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x6366f1, wireframe: true, transparent: true, opacity: 0.12 }));
    const grp = new THREE.Group(); grp.add(pts, wire); scene.add(grp);
    const ring = new THREE.Mesh(new THREE.RingGeometry(70, 72, 64), new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide, transparent: true, opacity: 0.5 }));
    ring.rotation.x = -Math.PI / 2; scene.add(ring);

    const resize = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();
    const ca = new THREE.Color(0x22d3ee), cb = new THREE.Color(0xa855f7), off = new THREE.Color(0x1b1f4a);
    let raf = 0;
    const loop = () => {
      const b = binsRef.current;
      for (let i = 0; i < n; i++) {
        const on = b[Math.min(b.length - 1, Math.floor(angles[i] * b.length))];
        const c = on ? ca.clone().lerp(cb, pos.getY(i) / 110) : off;
        colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
      }
      g.getAttribute("color").needsUpdate = true;
      grp.rotation.y += 0.006;
      renderer.render(scene, cam);
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => { cancelAnimationFrame(raf); ro.disconnect(); renderer.dispose(); g.dispose(); el.removeChild(renderer.domElement); };
  }, []);

  return <div ref={host} className={className} />;
}
