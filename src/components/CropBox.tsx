"use client";
import { useEffect, useRef, useState } from "react";
import { cropRect, cropFromRect, type LithoCrop } from "@/lib/lithophane";

type Rect = { x: number; y: number; w: number; h: number };
type Drag = { mode: "move" | "corner"; corner: number; px: number; py: number; r: Rect; view: Rect };

const H = 300;      // canvas height (css px)
const HANDLE = 22;  // touch size of a corner handle

/**
 * The photo with a crop box on top, like a photo editor: drag inside the box to move it,
 * drag a corner to make it bigger or smaller. The box keeps the shape's proportions;
 * outside the photo the print stays plain (bright).
 */
export default function CropBox({ src, aspect, crop, onChange, outline }: {
  src: CanvasImageSource; aspect: number; crop: LithoCrop; onChange: (c: LithoCrop) => void; outline?: "heart" | "star" | "circle";
}) {
  const cv = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [cssW, setCssW] = useState(320);
  const drag = useRef<Drag | null>(null);
  const [dragging, setDragging] = useState(false);
  const w = (src as HTMLImageElement).naturalWidth || (src as HTMLCanvasElement).width;
  const h = (src as HTMLImageElement).naturalHeight || (src as HTMLCanvasElement).height;
  const [sx, sy, sw, sh] = cropRect(w, h, aspect, crop);
  const box: Rect = { x: sx, y: sy, w: sw, h: sh };

  // what part of "photo space" the canvas shows: the photo and the box, with a little room; fixed while dragging
  const pad = (r: Rect, k: number): Rect => ({ x: r.x - r.w * k, y: r.y - r.h * k, w: r.w * (1 + 2 * k), h: r.h * (1 + 2 * k) });
  const union = (a: Rect, b: Rect): Rect => { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; };
  const liveView = pad(union({ x: 0, y: 0, w, h }, box), 0.06);
  const view = dragging && drag.current ? drag.current.view : liveView;
  const scale = Math.min(cssW / view.w, H / view.h);
  const ox = (cssW - view.w * scale) / 2 - view.x * scale, oy = (H - view.h * scale) / 2 - view.y * scale;
  const toScreen = (r: Rect) => ({ x: ox + r.x * scale, y: oy + r.y * scale, w: r.w * scale, h: r.h * scale });

  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const ro = new ResizeObserver(() => setCssW(Math.max(200, el.clientWidth)));
    ro.observe(el); return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const c = cv.current; if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(cssW * dpr); c.height = Math.round(H * dpr);
    const x = c.getContext("2d")!; x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.fillStyle = "#07070d"; x.fillRect(0, 0, cssW, H);
    const p = toScreen({ x: 0, y: 0, w, h });
    x.globalAlpha = 0.4; x.drawImage(src, p.x, p.y, p.w, p.h); x.globalAlpha = 1;
    const b = toScreen(box);
    // inside the box: bright margin where there is no photo, then the photo at full strength
    x.save(); x.beginPath(); x.rect(b.x, b.y, b.w, b.h); x.clip();
    x.fillStyle = "#f4efe4"; x.fillRect(b.x, b.y, b.w, b.h);
    x.drawImage(src, p.x, p.y, p.w, p.h);
    if (outline) {
      // dim what falls outside the printed outline
      x.beginPath(); x.rect(b.x, b.y, b.w, b.h);
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2, r = Math.min(b.w, b.h) / 2;
      if (outline === "circle") x.arc(cx, cy, r * 0.98, 0, Math.PI * 2, true);
      else if (outline === "star") { for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 - (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r * 0.98; i ? x.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a)) : x.moveTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a)); } }
      else { x.moveTo(cx, cy + r * 0.9); x.bezierCurveTo(cx - r * 1.3, cy, cx - r * 0.9, cy - r * 1.05, cx, cy - r * 0.45); x.bezierCurveTo(cx + r * 0.9, cy - r * 1.05, cx + r * 1.3, cy, cx, cy + r * 0.9); }
      x.fillStyle = "rgba(7,7,13,.55)"; x.fill("evenodd");
    }
    x.restore();
    // grid of thirds, border, corner handles
    x.strokeStyle = "rgba(255,255,255,.35)"; x.lineWidth = 1; x.beginPath();
    for (let i = 1; i < 3; i++) { x.moveTo(b.x + (b.w * i) / 3, b.y); x.lineTo(b.x + (b.w * i) / 3, b.y + b.h); x.moveTo(b.x, b.y + (b.h * i) / 3); x.lineTo(b.x + b.w, b.y + (b.h * i) / 3); }
    x.stroke();
    x.strokeStyle = "#8b5cf6"; x.lineWidth = 2.5; x.strokeRect(b.x, b.y, b.w, b.h);
    x.fillStyle = "#fff";
    for (const [hx, hy] of [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]]) {
      x.beginPath(); x.arc(hx, hy, 7, 0, Math.PI * 2); x.fill(); x.strokeStyle = "#8b5cf6"; x.lineWidth = 2.5; x.stroke();
    }
  });

  const at = (e: React.PointerEvent) => { const r = cv.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function down(e: React.PointerEvent) {
    const [px, py] = at(e); const b = toScreen(box);
    const corners = [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]];
    const ci = corners.findIndex(([hx, hy]) => Math.abs(px - hx) < HANDLE && Math.abs(py - hy) < HANDLE);
    const inside = px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h;
    if (ci < 0 && !inside) { cv.current!.focus(); return; }
    e.preventDefault(); cv.current!.focus(); cv.current!.setPointerCapture(e.pointerId);
    drag.current = { mode: ci >= 0 ? "corner" : "move", corner: ci, px, py, r: box, view: liveView };
    setDragging(true);
  }
  function move(e: React.PointerEvent) {
    const d = drag.current; if (!d) return;
    const [px, py] = at(e); const dx = (px - d.px) / scale, dy = (py - d.py) / scale;
    if (d.mode === "move") {
      onChange(cropFromRect(w, h, aspect, d.r.x + d.r.w / 2 + dx, d.r.y + d.r.h / 2 + dy, d.r.w));
    } else {
      // the opposite corner stays put; keep the shape's proportions
      const left = d.corner % 2 === 0, top = d.corner < 2;
      const fx = left ? d.r.x + d.r.w : d.r.x, fy = top ? d.r.y + d.r.h : d.r.y;
      const gx = (left ? d.r.x : d.r.x + d.r.w) + dx, gy = (top ? d.r.y : d.r.y + d.r.h) + dy;
      const nw = Math.max(Math.abs(gx - fx), Math.abs(gy - fy) * aspect, 8);
      const nh = nw / aspect;
      const cx = left ? fx - nw / 2 : fx + nw / 2, cy = top ? fy - nh / 2 : fy + nh / 2;
      onChange(cropFromRect(w, h, aspect, cx, cy, nw));
    }
  }
  function up() { drag.current = null; setDragging(false); }
  // resize around the box centre (mouse wheel, + / − keys)
  const resize = (f: number) => onChange(cropFromRect(w, h, aspect, box.x + box.w / 2, box.y + box.h / 2, box.w * f));
  const nudge = (dx: number, dy: number) => onChange(cropFromRect(w, h, aspect, box.x + box.w / 2 + dx * box.w, box.y + box.h / 2 + dy * box.h, box.w));
  const latest = useRef(resize); latest.current = resize;
  useEffect(() => {
    // wheel needs a non-passive listener so the page does not scroll while resizing
    const c = cv.current; if (!c) return;
    const wheel = (e: WheelEvent) => { e.preventDefault(); latest.current(Math.exp(Math.max(-0.25, Math.min(0.25, e.deltaY * 0.0015)))); };
    c.addEventListener("wheel", wheel, { passive: false });
    return () => c.removeEventListener("wheel", wheel);
  }, []);
  function key(e: React.KeyboardEvent) {
    const s = e.shiftKey ? 0.1 : 0.02;
    const k = e.key;
    if (k === "ArrowLeft") nudge(-s, 0); else if (k === "ArrowRight") nudge(s, 0);
    else if (k === "ArrowUp") nudge(0, -s); else if (k === "ArrowDown") nudge(0, s);
    else if (k === "+" || k === "=") resize(1 / 1.05); else if (k === "-" || k === "_") resize(1.05);
    else return;
    e.preventDefault();
  }

  return (
    <div ref={wrap} className="overflow-hidden rounded-2xl border border-line focus-within:border-violet">
      <canvas ref={cv} style={{ width: cssW, height: H, touchAction: "none", cursor: dragging ? "grabbing" : "grab" }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key} tabIndex={0} aria-label="crop box" className="outline-none" />
    </div>
  );
}
