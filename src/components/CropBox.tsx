"use client";
import { useEffect, useRef, useState } from "react";
import { cropRect, cropFromRect, cropFit, type LithoCrop } from "@/lib/lithophane";

type Rect = { x: number; y: number; w: number; h: number };
// handle: 0..3 corners (tl, tr, bl, br), 4..7 sides (t, r, b, l)
type Drag = { mode: "move" | "handle"; hd: number; px: number; py: number; r: Rect; view: Rect };

const H = 340;      // canvas height (css px)
const HANDLE = 22;  // touch size of a handle

/**
 * The photo with a crop box on top, like a photo editor.
 * Drag inside the box to move it (any direction), drag a corner or a side to resize.
 * Free crop: width and height change on their own; the chosen part is fitted whole into the shape.
 * Locked: the box keeps the shape's proportions.
 */
export default function CropBox({ src, aspect: shapeAspect, crop: saved, onChange, fix = (c) => c, outline, free, follow = true }: {
  src: CanvasImageSource; aspect: number; crop: LithoCrop; onChange: (c: LithoCrop) => void; fix?: (c: LithoCrop) => LithoCrop; outline?: "heart" | "star" | "circle"; free: boolean; follow?: boolean;
}) {
  // while dragging, the box lives here and is drawn at once; the page (thumbnails, 3D model) gets it on release
  const [live, setLiveState] = useState<LithoCrop | null>(null);
  const liveRef = useRef<LithoCrop | null>(null);
  const setLive = (c: LithoCrop | null) => { liveRef.current = c; setLiveState(c); };
  const crop = live ?? saved;
  const cv = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [cssW, setCssW] = useState(320);
  const drag = useRef<Drag | null>(null);
  const [, setDragging] = useState(false);
  const w = (src as HTMLImageElement).naturalWidth || (src as HTMLCanvasElement).width;
  const h = (src as HTMLImageElement).naturalHeight || (src as HTMLCanvasElement).height;
  // follow: the print takes the selection's proportions (panel, frames); otherwise the selection is fitted into the shape
  const aspect = free && follow && crop.r ? Math.min(3.3, Math.max(0.3, (crop.r[2] * w) / (crop.r[3] * h))) : shapeAspect;
  const [px0, py0, pw0, ph0] = cropRect(w, h, aspect, crop);
  const print: Rect = { x: px0, y: py0, w: pw0, h: ph0 };           // what the shape shows
  const box: Rect = free && crop.r ? { x: crop.r[0] * w, y: crop.r[1] * h, w: crop.r[2] * w, h: crop.r[3] * h } : print; // what the customer drags

  const pad = (r: Rect, k: number): Rect => ({ x: r.x - r.w * k, y: r.y - r.h * k, w: r.w * (1 + 2 * k), h: r.h * (1 + 2 * k) });
  const union = (a: Rect, b: Rect): Rect => { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; };
  // fixed stage like a photo editor: the photo (and room for "fit whole picture"), never rescaled while editing
  const [fx0, fy0, fw0, fh0] = cropRect(w, h, aspect, cropFit(w, h, aspect));
  const liveView = pad(free && follow ? { x: 0, y: 0, w, h } : union({ x: 0, y: 0, w, h }, { x: fx0, y: fy0, w: fw0, h: fh0 }), 0.03);
  const view = liveView;
  const scale = Math.min(cssW / view.w, H / view.h);
  const ox = (cssW - view.w * scale) / 2 - view.x * scale, oy = (H - view.h * scale) / 2 - view.y * scale;
  const toScreen = (r: Rect) => ({ x: ox + r.x * scale, y: oy + r.y * scale, w: r.w * scale, h: r.h * scale });
  const handles = (b: Rect) => [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h],
    [b.x + b.w / 2, b.y], [b.x + b.w, b.y + b.h / 2], [b.x + b.w / 2, b.y + b.h], [b.x, b.y + b.h / 2]];

  const make = (r: Rect): LithoCrop => fix(free ? { ...crop, r: [r.x / w, r.y / h, r.w / w, r.h / h] } : cropFromRect(w, h, shapeAspect, r.x + r.w / 2, r.y + r.h / 2, r.w));
  const emit = (r: Rect) => (drag.current ? setLive(make(r)) : onChange(make(r)));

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
    x.globalAlpha = 0.35; x.drawImage(src, p.x, p.y, p.w, p.h); x.globalAlpha = 1;
    const pr = toScreen(print), b = toScreen(box);
    // print area: plain bright where there is no photo
    x.save(); x.beginPath(); x.rect(pr.x, pr.y, pr.w, pr.h); x.clip();
    x.fillStyle = "#f4efe4"; x.fillRect(pr.x, pr.y, pr.w, pr.h);
    x.globalAlpha = free ? 0.55 : 1; x.drawImage(src, p.x, p.y, p.w, p.h); x.globalAlpha = 1;
    x.restore();
    // the chosen part at full strength
    x.save(); x.beginPath(); x.rect(b.x, b.y, b.w, b.h); x.clip(); x.drawImage(src, p.x, p.y, p.w, p.h);
    x.restore();
    if (outline) {
      x.save(); x.beginPath(); x.rect(pr.x, pr.y, pr.w, pr.h);
      const cx = pr.x + pr.w / 2, cy = pr.y + pr.h / 2, r = Math.min(pr.w, pr.h) / 2;
      if (outline === "circle") x.arc(cx, cy, r * 0.98, 0, Math.PI * 2, true);
      else if (outline === "star") { for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 - (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r * 0.98; i ? x.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a)) : x.moveTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a)); } }
      else { x.moveTo(cx, cy + r * 0.9); x.bezierCurveTo(cx - r * 1.3, cy, cx - r * 0.9, cy - r * 1.05, cx, cy - r * 0.45); x.bezierCurveTo(cx + r * 0.9, cy - r * 1.05, cx + r * 1.3, cy, cx, cy + r * 0.9); }
      x.fillStyle = "rgba(7,7,13,.55)"; x.fill("evenodd"); x.restore();
    }
    if (free) { x.setLineDash([6, 5]); x.strokeStyle = "rgba(255,255,255,.7)"; x.lineWidth = 1.5; x.strokeRect(pr.x, pr.y, pr.w, pr.h); x.setLineDash([]); }
    x.strokeStyle = "rgba(255,255,255,.35)"; x.lineWidth = 1; x.beginPath();
    for (let i = 1; i < 3; i++) { x.moveTo(b.x + (b.w * i) / 3, b.y); x.lineTo(b.x + (b.w * i) / 3, b.y + b.h); x.moveTo(b.x, b.y + (b.h * i) / 3); x.lineTo(b.x + b.w, b.y + (b.h * i) / 3); }
    x.stroke();
    x.strokeStyle = "#8b5cf6"; x.lineWidth = 2.5; x.strokeRect(b.x, b.y, b.w, b.h);
    handles(b).forEach(([hx, hy], i) => {
      if (i > 3) return;
      x.beginPath(); x.fillStyle = "#fff";
      if (i < 4) x.arc(hx, hy, 7, 0, Math.PI * 2); else x.rect(hx - 5, hy - 5, 10, 10);
      x.fill(); x.strokeStyle = "#8b5cf6"; x.lineWidth = 2.5; x.stroke();
    });
  });

  const [cursor, setCursor] = useState("default");
  /** corner under the pointer (0..3), or -1 */
  const hit = (px: number, py: number) => handles(toScreen(box)).findIndex(([hx, hy], i) => i < 4 && Math.abs(px - hx) < HANDLE && Math.abs(py - hy) < HANDLE);
  function hover(px: number, py: number) {
    const b = toScreen(box), hd = hit(px, py);
    const inside = px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h;
    setCursor(hd === 0 || hd === 3 ? "nwse-resize" : hd === 1 || hd === 2 ? "nesw-resize" : inside ? "move" : "default");
  }
  const at = (e: React.PointerEvent) => { const r = cv.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function down(e: React.PointerEvent) {
    cv.current!.focus();
    const [px, py] = at(e); const b = toScreen(box);
    const hd = hit(px, py);
    const inside = px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h;
    if (hd < 0 && !inside) return;
    e.preventDefault(); cv.current!.setPointerCapture(e.pointerId);
    drag.current = { mode: hd >= 0 ? "handle" : "move", hd, px, py, r: box, view: liveView };
    setDragging(true);
  }
  function move(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) { const [hx, hy] = at(e); hover(hx, hy); return; }
    const [px, py] = at(e); const dx = (px - d.px) / scale, dy = (py - d.py) / scale;
    const r = d.r;
    if (d.mode === "move") return emit({ ...r, x: r.x + dx, y: r.y + dy }); // both directions together
    const min = 12 / scale;
    if (free) {
      // each edge follows the pointer on its own
      let l = r.x, t = r.y, rt = r.x + r.w, bt = r.y + r.h;
      const L = [0, 2, 7].includes(d.hd), R = [1, 3, 5].includes(d.hd), T = [0, 1, 4].includes(d.hd), B = [2, 3, 6].includes(d.hd);
      if (L) l = Math.min(rt - min, l + dx);
      if (R) rt = Math.max(l + min, rt + dx);
      if (T) t = Math.min(bt - min, t + dy);
      if (B) bt = Math.max(t + min, bt + dy);
      return emit({ x: l, y: t, w: rt - l, h: bt - t });
    }
    // locked: the opposite corner stays put, keep the shape's proportions
    const left = d.hd % 2 === 0, top = d.hd < 2;
    const fx = left ? r.x + r.w : r.x, fy = top ? r.y + r.h : r.y;
    const gx = (left ? r.x : r.x + r.w) + dx, gy = (top ? r.y : r.y + r.h) + dy;
    const nw = Math.max(Math.abs(gx - fx), Math.abs(gy - fy) * aspect, min), nh = nw / aspect;
    emit({ x: left ? fx - nw : fx, y: top ? fy - nh : fy, w: nw, h: nh });
  }
  function up() { drag.current = null; setDragging(false); if (liveRef.current) onChange(liveRef.current); setLive(null); }

  // resize around the centre (mouse wheel, + / − keys) and nudge (arrow keys)
  const resize = (f: number) => { const cx = box.x + box.w / 2, cy = box.y + box.h / 2; emit({ x: cx - (box.w * f) / 2, y: cy - (box.h * f) / 2, w: box.w * f, h: box.h * f }); };
  const nudge = (dx: number, dy: number) => emit({ ...box, x: box.x + dx * box.w, y: box.y + dy * box.h });
  const latest = useRef(resize); latest.current = resize;
  useEffect(() => {
    const c = cv.current; if (!c) return;
    const wheel = (e: WheelEvent) => { e.preventDefault(); latest.current(Math.exp(Math.max(-0.25, Math.min(0.25, e.deltaY * 0.0015)))); };
    c.addEventListener("wheel", wheel, { passive: false });
    return () => c.removeEventListener("wheel", wheel);
  }, []);
  function key(e: React.KeyboardEvent) {
    const s = e.shiftKey ? 0.1 : 0.02, k = e.key;
    if (k === "ArrowLeft") nudge(-s, 0); else if (k === "ArrowRight") nudge(s, 0);
    else if (k === "ArrowUp") nudge(0, -s); else if (k === "ArrowDown") nudge(0, s);
    else if (k === "+" || k === "=") resize(1 / 1.05); else if (k === "-" || k === "_") resize(1.05);
    else return;
    e.preventDefault();
  }

  const shown = { w: Math.round(Math.min(box.x + box.w, w) - Math.max(box.x, 0)), h: Math.round(Math.min(box.y + box.h, h) - Math.max(box.y, 0)) };
  return (
    <div>
      <div ref={wrap} className="overflow-hidden rounded-2xl border border-line focus-within:border-violet">
        <canvas ref={cv} style={{ width: cssW, height: H, touchAction: "none", cursor }}
          title="اسحب الزوايا لتغيّر حجم المربّع، واسحب من جوّا المربّع لتحرّكه · Drag a corner to resize, drag inside to move"
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key} tabIndex={0} aria-label="crop box" data-sel={`${Math.max(0, shown.w)} × ${Math.max(0, shown.h)} px`} data-box={(() => { const b = toScreen(box); return [b.x, b.y, b.w, b.h].map(Math.round).join(","); })()} className="outline-none" />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl bg-white/5 px-3 py-2"><span className="block text-xs text-muted">التحديد · Selection</span><b dir="ltr">{Math.max(0, shown.w)} × {Math.max(0, shown.h)} px</b></div>
        <div className="rounded-xl bg-white/5 px-3 py-2"><span className="block text-xs text-muted">الصورة · Photo</span><b dir="ltr">{w} × {h} px</b></div>
      </div>
    </div>
  );
}
