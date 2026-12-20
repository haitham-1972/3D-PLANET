"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { takeLithophanePhoto } from "@/lib/scan3d";
import { useRouter } from "next/navigation";
import { go } from "@/components/PreviewNav";
import { useLang } from "@/lib/i18n";
import { QUALITY } from "@/lib/data";
import { useCatalog, lithoPrice } from "@/lib/catalog";
import CropBox from "@/components/CropBox";
import { NO_CROP, type LithoCrop, lithoAspect, cropFit, clampCrop, NO_ADJUST, type LithoAdjust, FREE_SHAPES, freeAspect, freeRect, LITHO, LITHO_TEX, LITHO_SIZES, lithoDims, lithoRes, type LithoSizeId, loadImage, renderLitho, sampleImage } from "@/lib/lithophane";
import { lithoShapeGeometryAsync } from "@/lib/lithoAsync";
import { ModelViewer } from "@/components/ModelViewer";
import { download, stlBlob } from "@/lib/scan";
import type * as THREE from "three";
import { useCart } from "@/lib/cart";
import { PageHero } from "@/components/Section";
import { Icon } from "@/components/Icon";
import { LithoPreview3D, LITHO_SHAPES, type LithoShape } from "@/components/LithoPreview3D";

const SHAPES = LITHO_SHAPES;

export default function AiImageTo3D() {
  const { t, p, aed } = useLang();
  const { add } = useCart();
  const { settings } = useCatalog();
  const [size, setSize] = useState<LithoSizeId>("s");
  const sizeMM = LITHO_SIZES.find((z) => z.id === size)!.cm * 10;
  const LITHOPHANE_PRICE = lithoPrice(settings, size);
  const router = useRouter();
  const [sources, setSources] = useState<(CanvasImageSource | null)[]>([null, null, null, null]);
  const [names, setNames] = useState<string[]>(["", "", "", ""]);
  const [shape, setShape] = useState<LithoShape>("lamp");
  const [lit, setLit] = useState(85);
  const [boost, setBoost] = useState(true);
  const [faces, setFaces] = useState<HTMLCanvasElement[]>([]);
  const [version, setVersion] = useState(0);
  const [drag, setDrag] = useState(false);
  const [upErr, setUpErr] = useState("");
  const thumbs = useRef<(HTMLCanvasElement | null)[]>([]);
  const replaceSlot = useRef<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<"lit" | "model">("lit");
  // where the photo sits inside the lithophane, one per side; the 3D model follows a moment after the sliders stop
  const [crops, setCrops] = useState<LithoCrop[]>([NO_CROP, NO_CROP, NO_CROP, NO_CROP]);
  const [cropsDeb, setCropsDeb] = useState<LithoCrop[]>(crops);
  // picture adjustments (all photos): invert, contrast, brightness; the model follows a moment after the sliders stop
  const [adj, setAdj] = useState<LithoAdjust>(NO_ADJUST);
  const [adjDeb, setAdjDeb] = useState<LithoAdjust>(adj);
  useEffect(() => { const id = setTimeout(() => setAdjDeb(adj), 300); return () => clearTimeout(id); }, [adj]);
  const cropsOut = useMemo(() => cropsDeb.map((c) => ({ ...c, adj: adjDeb })), [cropsDeb, adjDeb]);
  const updating = crops !== cropsDeb || adj !== adjDeb;
  useEffect(() => { const id = setTimeout(() => setCropsDeb(crops), 300); return () => clearTimeout(id); }, [crops]);
  const [edit, setEdit] = useState(0);
  // keep the box on the photo (no empty bright part) unless the customer chose to show the whole photo
  const [keepIn, setKeepIn] = useState(true);
  // free crop: the box's width and height change on their own (the chosen part is fitted whole into the shape)
  const [free, setFree] = useState(true);
  const freeShape = FREE_SHAPES.includes(shape);
  // shapes with a fixed face (lamp, cube, round ones…): the box keeps the face's proportions so the photo always fills it, no bright margins
  useEffect(() => { if (!freeShape) setCrops((all) => (all.some((c) => c.r) ? all.map(({ r: _r, ...c }) => c) : all)); }, [freeShape]); // eslint-disable-line react-hooks/exhaustive-deps
  // the box follows the shape's proportions on shapes that can't change outline: drop any free crop there
  /** A crop made valid: zoom / move limits, and kept on the photo when asked. */
  const normCrop = (i: number, x: LithoCrop, c: Partial<LithoCrop>, inside = keepIn): LithoCrop => {
    const n: LithoCrop = { z: Math.min(3, Math.max(0.4, c.z ?? x.z)), x: Math.min(1, Math.max(-1, c.x ?? x.x)), y: Math.min(1, Math.max(-1, c.y ?? x.y)) };
    if (c.r) n.r = c.r;
    else if (x.r && !("z" in c && "x" in c && "y" in c)) {
      // zoom / arrow buttons on a free crop: scale it around its centre, move it by part of its size
      const [l, t, rw, rh] = x.r, f = x.z / n.z, cx = l + rw / 2 + ((n.x - x.x) * rw) / 2, cy = t + rh / 2 - ((n.y - x.y) * rh) / 2;
      n.r = [cx - (rw * f) / 2, cy - (rh * f) / 2, rw * f, rh * f];
    }
    const src = sources[i];
    if (!inside || !src) return n;
    const w = (src as HTMLImageElement).naturalWidth || (src as HTMLCanvasElement).width, h = (src as HTMLImageElement).naturalHeight || (src as HTMLCanvasElement).height;
    return clampCrop(w, h, lithoAspect(shape, sizeMM), n);
  };
  const setCrop = (i: number, c: Partial<LithoCrop>, inside = keepIn) => setCrops((all) => all.map((x, k) => (k === i ? normCrop(i, x, c, inside) : x)));
  const [stlBusy, setStlBusy] = useState(false);
  async function downloadSTL() {
    setStlBusy(true);
    try {
      const sides = shape === "lamp" ? [0, 1, 2, 3] : [0]; // the lamp prints as 4 separate panels
      for (const sd of sides) {
        const g = await lithoShapeGeometryAsync(shape, previewSrcs, boost, sd, "print", sizeMM, undefined, crops.map((c) => ({ ...c, adj })));
        download(stlBlob(g), `3dplanet-lithophane-${shape}-${sizeMM / 10}cm${shape === "lamp" ? `-side${sd + 1}` : ""}.stl`);
      }
    } finally { setStlBusy(false); }
  }
  const [side, setSide] = useState(0);
  const [panel, setPanel] = useState<THREE.BufferGeometry | null>(null);
  const samples = useMemo(() => (faces.length ? [0, 1, 2, 3].map((i) => sampleImage(i)) : []), [faces.length]);
  const dimsIdx = Math.max(0, sources.findIndex(Boolean));
  const dimsRect = freeRect(shape, sizeMM, sources[dimsIdx] ?? null, crops[dimsIdx]);
  const previewSrcs = useMemo(() => (sources.some(Boolean) ? sources : samples), [sources, samples]);

  // faces keep one fixed size: WebGL textures can't change size after the first upload (that made the lamp sides black)
  useEffect(() => { setFaces([0, 1, 2, 3].map(() => { const c = document.createElement("canvas"); c.width = c.height = LITHO_TEX; return c; })); }, []);
  // shape picked on the print page (?shape=heart)
  useEffect(() => {
    const q = new URLSearchParams(location.search).get("shape");
    if (q && SHAPES.some((x) => x.id === q)) setShape(q as LithoShape); // eslint-disable-line react-hooks/set-state-in-effect
  }, []);
  // photo sent from the print / scan page
  useEffect(() => {
    const url = takeLithophanePhoto(); if (!url) return;
    const img = new Image(); img.src = url;
    img.decode().then(() => { setSources((s) => [img, s[1], s[2], s[3]]); setNames((n) => [t("صورتك", "Your photo"), n[1], n[2], n[3]]); }).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!faces.length) return;
    const firstIdx = sources.findIndex(Boolean), first = firstIdx >= 0 ? sources[firstIdx] : null;
    faces.forEach((c, i) => {
      renderLitho(sources[i] ?? first ?? sampleImage(i), lit / 100, boost, c, { ...(sources[i] ? crops[i] : firstIdx >= 0 ? crops[firstIdx] : NO_CROP), adj });
      const th = thumbs.current[i];
      if (th) { th.width = th.height = 160; th.getContext("2d")!.drawImage(c, 0, 0, 160, 160); }
    });
    setVersion((v) => v + 1);
  }, [faces, sources, lit, boost, crops, adj]);

  useEffect(() => {
    if (view !== "model") return;
    let alive = true;
    const srcs = previewSrcs;
    setPanel(null); // eslint-disable-line react-hooks/set-state-in-effect
    const ac = new AbortController();
    lithoShapeGeometryAsync(shape, srcs, boost, side, "print", sizeMM, ac.signal, cropsOut).then((g) => { if (alive) setPanel(g); }).catch(() => {});
    return () => { alive = false; ac.abort(); };
  }, [view, side, previewSrcs, boost, shape, sizeMM, cropsOut]);

  const slots = shape === "lamp" ? 4 : 1;
  const filled = sources.slice(0, slots).filter(Boolean).length;

  async function addFiles(files: FileList | File[]) {
    setUpErr("");
    // any photo type: JPG, PNG, WebP, iPhone HEIC (where the browser can open it), files with no type
    const list = Array.from(files).filter((f) => !f.type || f.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif|gif|bmp)$/i.test(f.name));
    if (!list.length) { setUpErr(t("هذا مش ملف صورة. اختار صورة JPG أو PNG.", "That is not an image. Choose a JPG or PNG photo.")); return; }
    const next = [...sources]; const nn = [...names]; let failed = 0; const changed: number[] = [];
    for (const f of list) {
      let slot = replaceSlot.current ?? next.findIndex((s, i) => !s && i < slots);
      if (slot === -1 || slot == null) slot = 0;
      try { next[slot] = await loadImage(f); nn[slot] = f.name; changed.push(slot); } catch { failed++; }
      replaceSlot.current = null;
    }
    if (failed) setUpErr(t("ما قدرنا نفتح الصورة. إذا كانت من آيفون (HEIC)، صوّرها كـ JPG أو ابعتها لنفسك على واتساب وارفعها من هناك.", "We couldn't open that photo. If it's an iPhone HEIC photo, save it as JPG (or send it to yourself on WhatsApp) and upload that."));
    setSources(next); setNames(nn);
    if (changed.length) setCrops((all) => all.map((x, k) => (changed.includes(k) ? NO_CROP : x)));
  }

  const flow = [t("ارفع صورة", "Upload photo"), t("اختار الشكل", "Choose shape"), t("شوف المعاينة مضاءة", "See lit preview"), t(`ادفع ${LITHOPHANE_PRICE} درهم`, `Pay ${LITHOPHANE_PRICE} AED`), t("نطبع", "Print")];
  const stepNow = filled === 0 ? 0 : 2;

  return (
    <>
      <PageHero title={t("ذكاء اصطناعي: من صورة إلى 3D", "AI IMAGE TO 3D")} sub={t("حوّل أي صورة لمجسم 3D مضيء بالذكاء الاصطناعي", "Turn any photo into 3D with AI")}>
        <ol className="mt-6 flex flex-wrap gap-2">
          {flow.map((s, i) => <li key={s} className={`chip text-sm ${i < stepNow ? "bg-emerald-500/15 text-emerald-300" : i === stepNow ? "grad text-white" : "bg-white/5 text-muted"}`}>{i + 1}. {s}</li>)}
        </ol>
      </PageHero>

      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 lg:grid-cols-[1.15fr_1fr]">
        {/* preview, with the photo position controls right under the model */}
        <div className="lg:self-start">
          <div className="overflow-hidden rounded-3xl border border-line bg-[#07081a]">
            <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
              <div className="flex gap-1 rounded-full bg-white/5 p-1 text-sm">
                {([["lit", t("معاينة مضاءة", "Lit preview")], ["model", t("المجسم 3D", "3D model")]] as const).map(([v, l]) => (
                  <button key={v} onClick={() => setView(v)} className={`min-h-9 rounded-full px-3 font-bold ${view === v ? "bg-violet text-white" : "text-muted"}`}>{l}</button>
                ))}
              </div>
              {view === "model" && slots > 1 && (
                <div className="flex gap-1">
                  {[0, 1, 2, 3].map((i) => (
                    <button key={i} onClick={() => setSide(i)} aria-label={t(`الجانب ${i + 1}`, `Side ${i + 1}`)} className={`h-9 w-9 rounded-full text-sm font-black ${side === i ? "grad text-white" : "bg-white/5 text-muted"}`}>{i + 1}</button>
                  ))}
                </div>
              )}
            </div>
            {view === "lit"
              ? faces.length > 0 && <LithoPreview3D shape={shape} srcs={previewSrcs} crops={cropsOut} boost={boost} sizeMM={sizeMM} lit={lit / 100} className="h-[340px] sm:h-[460px]" />
              : <ModelViewer geometry={panel} color="#f1ece0" className="h-[340px] sm:h-[460px]" />}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-sm">
              {view === "lit"
                ? <><span className="font-bold">{t("هيك بيطلع مع الضو من الخلف", "How it looks lit from behind")}</span><span className="flex items-center gap-3 text-muted">{sources.some(Boolean) && <span className={`flex items-center gap-1.5 rounded-full bg-white/5 px-2.5 py-1 text-xs font-bold ${updating ? "text-violet" : "text-emerald-400"}`}><span className={`h-2 w-2 rounded-full ${updating ? "animate-pulse bg-violet" : "bg-emerald-400"}`} />{updating ? t("عم نحدّث المجسم…", "Updating model…") : t("المجسم محدّث", "Model up to date")}</span>}{t("اسحب للتدوير", "Drag to rotate")}</span></>
                : <>
                    <span className="text-muted">{p(lithoDims(shape, sizeMM, dimsRect))} · <span dir="ltr">{LITHO.thinnest}–{LITHO.thickest} mm · {t("دقة", "detail")} {+lithoRes(shape === "lamp" ? "panel" : shape, sizeMM).toFixed(2)} mm{panel ? ` · ${(panel.getAttribute("position").count / 3 / 1000).toFixed(0)}K tris` : ""}</span>{!panel && ` · ${t("عم نجهّز المجسم…", "Building the model…")}`}</span>
                    {panel && <button className="btn btn-ghost !min-h-9 !px-3 text-sm" onClick={() => download(stlBlob(panel), `3dplanet-lithophane-${shape}${shape === "lamp" ? `-side${side + 1}` : ""}.stl`)}><Icon name="download" className="h-4 w-4" />STL</button>}
                  </>}
            </div>
          </div>
          {/* upload, under the model */}
          <label onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files); }}
            onClick={() => { replaceSlot.current = null; }}
            className={`mt-4 block cursor-pointer rounded-3xl border-2 border-dashed p-6 text-center transition ${drag ? "border-cyan bg-cyan/10" : "border-line bg-card hover:border-violet"}`}>
            <Icon name="image" className="mx-auto h-10 w-10 text-violet" />
            <p className="mt-2 text-lg font-black">{t("اسحب وأفلت الصور هنا", "Drag & Drop photos here")}</p>
            <p className="text-sm text-muted">JPG, PNG, WebP · {t("أو اضغط للاختيار", "or tap to choose")}</p>
            <input ref={fileInput} type="file" accept="image/*" multiple={slots > 1} className="sr-only" onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }} />
          </label>
          {upErr && <p className="mt-3 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm font-bold text-amber-200">{upErr}</p>}
        </div>

        {/* controls */}
        <div className="space-y-6">
          {/* photo position: zoom and move */}
          {sources.some(Boolean) && (() => {
                const ei = slots > 1 ? Math.min(edit, slots - 1) : Math.max(0, sources.findIndex(Boolean));
                const c = crops[ei];
                const step = 0.1;
                const src = sources[ei] ?? null;
                const aspect = (freeShape && freeAspect(src, c)) || lithoAspect(shape, sizeMM);
                const arrow = (label: string, icon: string, dx: number, dy: number) => (
                  <button type="button" aria-label={label} title={label} onClick={() => setCrop(ei, { x: c.x - dx, y: c.y - dy })}
                    className="grid h-11 w-11 place-items-center rounded-xl border border-line bg-white/5 text-lg font-black hover:border-violet">{icon}</button>
                );
                return (
                  <div className="rounded-3xl border border-violet/40 bg-card p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <b>{t("مكان الصورة", "Photo position")}</b>
                      {slots > 1 && (
                        <div className="flex gap-1">
                          {[0, 1, 2, 3].map((i) => (
                            <button key={i} type="button" onClick={() => setEdit(i)} className={`h-8 min-w-8 rounded-full px-2 text-sm font-black ${ei === i ? "grad text-white" : "bg-white/5 text-muted"}`}>{i + 1}</button>
                          ))}
                        </div>
                      )}
                      <button type="button" onClick={() => setCrop(ei, NO_CROP)} className="text-sm text-muted underline">{t("رجّع زي ما كانت", "Reset")}</button>
                    </div>
                    {src && (
                      <>
                        <CropBox src={src} aspect={aspect} crop={c} free={free && freeShape} follow={freeShape} fix={(n) => normCrop(ei, c, n)} onChange={(n) => setCrop(ei, n)}
                          outline={shape === "heart" || shape === "star" ? shape : shape === "moon" ? "circle" : undefined} />
                        <p className="mt-2 text-xs text-muted">{t("بالماوس: اسحب المربّع لتحرّكه بكل الاتجاهات، واسحب الزوايا لتغيّر العرض والطول، ودوّر العجلة لتكبّر أو تصغّر. بالكيبورد: اكبس عالصورة، بعدين الأسهم للتحريك و + / − للحجم. اللي جوّا المربّع هو اللي بينطبع.", "Mouse: drag the box to move it, scroll the wheel to resize. Keyboard: click the photo, then arrows to move and + / − to resize. What is inside the box gets printed.")}</p>
                        <div className={`mt-3 grid gap-2 ${freeShape ? "grid-cols-2" : "grid-cols-1"}`}>
                          <button type="button" onClick={() => { setKeepIn(true); setCrop(ei, NO_CROP, true); }} className={`btn !min-h-11 text-sm ${!c.r && c.z === 1 && c.x === 0 && c.y === 0 ? "grad text-white" : "btn-ghost"}`}>{freeShape ? t("عبّي الشكل", "Fill the shape") : t("أكبر مربّع يعبّي الوجه", "Biggest box that fills the face")}</button>
                          {freeShape && <button type="button" onClick={() => { const fw = (src as HTMLImageElement).naturalWidth || (src as HTMLCanvasElement).width, fh = (src as HTMLImageElement).naturalHeight || (src as HTMLCanvasElement).height; setCrop(ei, free ? { ...NO_CROP, r: [0, 0, 1, 1] } : cropFit(fw, fh, aspect), free ? keepIn : false); }} className="btn btn-ghost !min-h-11 text-sm">{t("الصورة كلها جوّا", "Fit whole picture")}</button>}
                        </div>
                        <label className="mt-3 flex cursor-pointer items-center justify-between gap-3 rounded-2xl bg-white/5 px-4 py-3 text-sm">
                          <span><b>{t("قص حر", "Free crop")}</b><span className="block text-xs text-muted">{freeShape ? t("اسحب الزاوية لأي اتجاه وبيتغيّر العرض والطول بحرّية. اللوحة بتاخد نفس شكل التحديد بالزبط.", "Drag a corner any way: width and height change freely. The print takes exactly the shape of your selection.") : t("هالشكل وجهه ثابت، فالمربّع بياخد نفس شكل الوجه، وبيكبر ويصغر ويتحرّك لكل الاتجاهات. هيك الصورة دايماً بتعبّي الوجه كلّه بلا فراغ.", "This shape has a fixed face, so the box keeps the face's proportions; it grows, shrinks and moves any way, and the photo always fills the whole face.")}</span></span>
                          <input type="checkbox" disabled={!freeShape} checked={free && freeShape} onChange={(e) => { setFree(e.target.checked); if (!e.target.checked) setCrop(ei, NO_CROP, keepIn); }} className="h-5 w-5 accent-violet-500 disabled:opacity-40" />
                        </label>
                        <label className="mt-2 flex cursor-pointer items-center justify-between gap-3 rounded-2xl bg-white/5 px-4 py-3 text-sm">
                          <span><b>{t("خلّي المربّع على الصورة", "Keep the box on the photo")}</b><span className="block text-xs text-muted">{t("المربّع بيوقف عند حدود الصورة، ما بيطلع مكان فاضي", "The box stops at the photo's edges, no empty part")}</span></span>
                          <input type="checkbox" checked={keepIn} onChange={(e) => { setKeepIn(e.target.checked); if (e.target.checked) setCrop(ei, c, true); }} className="h-5 w-5 accent-violet-500" />
                        </label>
                      </>
                    )}
                    <div className="mt-4" />
                    <div dir="ltr" className="flex items-center gap-3">
                      <button type="button" aria-label={t("صغّر", "Zoom out")} onClick={() => setCrop(ei, { z: c.z - 0.1 })} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line bg-white/5 text-xl font-black">−</button>
                      <label className="flex-1">
                        <span className="mb-1 flex justify-between text-sm font-bold"><span dir="ltr">{Math.round(c.z * 100)}%</span><span>{t("تكبير", "Zoom")}</span></span>
                        <input aria-label={t("تكبير", "Zoom")} type="range" min={40} max={300} value={Math.round(c.z * 100)} onChange={(e) => setCrop(ei, { z: +e.target.value / 100 })} className="w-full accent-violet-500" />
                      </label>
                      <button type="button" aria-label={t("كبّر", "Zoom in")} onClick={() => setCrop(ei, { z: c.z + 0.1 })} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line bg-white/5 text-xl font-black">+</button>
                    </div>
                    <div className="mt-3 flex items-center gap-4">
                      <div dir="ltr" className="grid grid-cols-3 gap-1">
                        <span />{arrow(t("فوق", "Up"), "↑", 0, step)}<span />
                        {arrow(t("يسار", "Left"), "←", -step, 0)}
                        <button type="button" aria-label={t("بالنص", "Centre")} onClick={() => setCrop(ei, { x: 0, y: 0 })} className="grid h-11 w-11 place-items-center rounded-xl bg-white/5 text-xs text-muted">●</button>
                        {arrow(t("يمين", "Right"), "→", step, 0)}
                        <span />{arrow(t("تحت", "Down"), "↓", 0, -step)}<span />
                      </div>
                      <div className="flex-1 space-y-2 text-sm">
                        <label className="block"><span className="font-bold">{t("يمين / يسار", "Left / right")}</span>
                          <input dir="ltr" aria-label={t("يمين / يسار", "Left / right")} type="range" min={-100} max={100} value={Math.round(-c.x * 100)} onChange={(e) => setCrop(ei, { x: -e.target.value / 100 })} className="w-full accent-violet-500" /></label>
                        <label className="block"><span className="font-bold">{t("فوق / تحت", "Up / down")}</span>
                          <input dir="ltr" aria-label={t("فوق / تحت", "Up / down")} type="range" min={-100} max={100} value={Math.round(-c.y * 100)} onChange={(e) => setCrop(ei, { y: -e.target.value / 100 })} className="w-full accent-violet-500" /></label>
                      </div>
                    </div>
                    <p className="mt-2 text-xs text-muted">{keepIn ? t("المربّع واقف على حدود الصورة. لتصغّر لحد 40% وتخلّي مكان فاضي، شيل علامة \"خلّي المربّع على الصورة\".", "The box stays on the photo. To zoom out to 40% with an empty margin, untick \"Keep the box on the photo\".") : t("صغّر لحد 40% أو كبّر لحد 300%. المكان الفاضي بيطلع فاتح ومضيء.", "Zoom from 40% to 300%. Any empty part prints plain and bright.")}</p>
                  </div>
                );
              })()}

          {/* picture adjustments */}
          <div className="rounded-3xl border border-line bg-card p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-black">{t("تعديل الصورة", "Image adjustments")}</h2>
              <button type="button" onClick={() => setAdj(NO_ADJUST)} className="text-sm text-muted underline">{t("رجّع زي ما كانت", "Reset")}</button>
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-white/5 px-3">
              <input type="checkbox" checked={adj.inv} onChange={(e) => setAdj((a) => ({ ...a, inv: e.target.checked }))} className="h-5 w-5 accent-violet-500" />
              <span className="font-bold">{t("اعكس الألوان (أبيض ↔ أسود)", "Invert grayscale")}</span>
            </label>
            <label className="mt-4 block">
              <span className="mb-1 flex justify-between font-bold"><span>{t("تباين الصورة", "Image contrast")}</span><span dir="ltr">{adj.con.toFixed(2)}</span></span>
              <input dir="ltr" type="range" min={20} max={200} value={Math.round(adj.con * 100)} onChange={(e) => setAdj((a) => ({ ...a, con: +e.target.value / 100 }))} className="w-full accent-violet-500" />
            </label>
            <label className="mt-4 block">
              <span className="mb-1 flex justify-between font-bold"><span>{t("إضاءة الصورة", "Image brightness")}</span><span dir="ltr">{adj.bri >= 0 ? "+" : ""}{adj.bri.toFixed(2)}</span></span>
              <input dir="ltr" type="range" min={-50} max={50} value={Math.round(adj.bri * 100)} onChange={(e) => setAdj((a) => ({ ...a, bri: +e.target.value / 100 }))} className="w-full accent-violet-500" />
            </label>
            <p className="mt-2 text-xs text-muted">{t("الصورة الأفتح بتطلع أرق وبيمرق منها ضو أكتر. التعديل بيمشي على كل الصور.", "Lighter means thinner plastic and more light through. Applies to all photos.")}</p>
          </div>

          {/* lamp configurator */}
          <div className="rounded-3xl border border-line bg-card p-5">
            <h2 className="font-black">{shape === "lamp" ? t("مصباح ليثوفين مكعب", "Lamp Lithophane Configurator") : t(`ليثوفين ${SHAPES.find((s) => s.id === shape)!.ar}`, `${SHAPES.find((s) => s.id === shape)!.en} lithophane`)}</h2>
            {shape === "lamp" && (
              <p className="mt-1 text-sm text-muted" dir="auto">
                {t(`مصباح مكعب · 4 جوانب · صورة لكل جانب · ${LITHO.side} مم لكل جانب · إطار ${LITHO.rim} مم · أرق نقطة ${LITHO.thinnest} مم`, `Cube Lamp · 4 sides · one photo per side · ${LITHO.side}mm each · Rim ${LITHO.rim}mm · Thinnest ${LITHO.thinnest}mm`)}
              </p>
            )}
            <div className={`mt-4 grid gap-3 ${slots > 1 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2"}`}>
              {Array.from({ length: slots }, (_, i) => (
                <button key={i} onClick={() => { replaceSlot.current = i; fileInput.current?.click(); }} className="group text-start">
                  <div className="relative aspect-square overflow-hidden rounded-2xl border border-line bg-black">
                    <canvas ref={(el) => { thumbs.current[i] = el; }} className="h-full w-full" />
                    {!sources[i] && <span className="absolute inset-0 grid place-items-center bg-black/55 text-sm font-bold"><span className="flex items-center gap-1"><Icon name="upload" className="h-4 w-4" />{t("أضف صورة", "Add photo")}</span></span>}
                    {sources[i] && (
                      <span role="button" tabIndex={0} aria-label={t("احذف الصورة", "Remove photo")}
                        onClick={(e) => { e.stopPropagation(); setSources((s) => s.map((x, k) => (k === i ? null : x))); setNames((n) => n.map((x, k) => (k === i ? "" : x))); }}
                        className="absolute top-1.5 end-1.5 grid h-8 w-8 place-items-center rounded-full bg-black/70 hover:bg-red-500/80"><Icon name="x" className="h-4 w-4" /></span>
                    )}
                  </div>
                  <div className="mt-1 truncate text-xs font-bold">{slots > 1 ? t(`الجانب ${i + 1}`, `Side ${i + 1}`) : t("الصورة", "Photo")} {names[i] && <span className="text-muted">· {names[i]}</span>}</div>
                </button>
              ))}
            </div>


            <div className="mt-5 space-y-4">
              <label className="block">
                <span className="mb-1 flex justify-between font-bold"><span>{t("الإضاءة من الخلف", "Lit from behind")}</span><span dir="ltr">{lit}%</span></span>
                <input type="range" min={0} max={100} value={lit} onChange={(e) => setLit(+e.target.value)} className="w-full accent-violet-500" />
              </label>
              <label className="flex min-h-11 cursor-pointer items-center justify-between rounded-xl bg-white/5 px-3">
                <span className="font-bold">{t("تعزيز التباين", "Boost contrast")}</span>
                <button role="switch" aria-checked={boost} onClick={() => setBoost((b) => !b)} className={`relative h-7 w-12 rounded-full transition ${boost ? "grad" : "bg-white/20"}`}>
                  <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${boost ? "start-6" : "start-1"}`} />
                </button>
              </label>
              <div className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2.5">
                <span className="font-bold">{t("الدقة", "Detail")}</span>
                <span className="chip grad text-white"><Icon name="lock" className="h-3.5 w-3.5" />{t("ناعمة", "Fine")} · {p(QUALITY)}</span>
              </div>
            </div>
          </div>

          {/* shape: picture cards */}
          <div>
            <h2 className="mb-2 font-black">{t("1. اختار الشكل", "1. Choose shape")}</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {SHAPES.map((sh) => (
                <button key={sh.id} onClick={() => setShape(sh.id)}
                  className={`group overflow-hidden rounded-2xl border text-start transition ${shape === sh.id ? "border-violet ring-2 ring-violet" : "border-line hover:border-violet/60"}`}>
                  <span className="relative block aspect-square overflow-hidden bg-[#07081a]">
                    <img src={`/litho/${sh.id}.webp`} alt="" loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" /> {/* eslint-disable-line @next/next/no-img-element */}
                    {shape === sh.id && <span className="absolute top-1.5 start-1.5 grid h-6 w-6 place-items-center rounded-full grad"><Icon name="check" className="h-3.5 w-3.5 text-white" /></span>}
                  </span>
                  <span className="block px-2 py-1.5">
                    <b className="block text-sm">{t(sh.ar, sh.en)}</b>
                    <span className="text-xs text-muted">{t("من", "from")} {aed(lithoPrice(settings, "s"))}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* size */}
          <div>
            <h2 className="mb-2 font-black">{t("2. اختار القياس", "2. Choose size")}</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {LITHO_SIZES.map((z) => (
                <button key={z.id} onClick={() => setSize(z.id)}
                  className={`rounded-xl border px-2 py-2.5 text-center ${size === z.id ? "border-violet bg-violet/20" : "border-line bg-white/5"}`}>
                  <b className="block">{t(z.ar, z.en)}</b>
                  <span className="block text-sm text-muted" dir="ltr">{z.cm} cm</span>
                  <span className="mt-0.5 block font-black text-cyan">{aed(lithoPrice(settings, z.id))}</span>
                </button>
              ))}
            </div>
            <p className="mt-2 text-sm text-muted">{p(lithoDims(shape, sizeMM, dimsRect))}</p>
          </div>

          {/* STL */}
          <button onClick={downloadSTL} disabled={stlBusy} className="btn btn-ghost w-full text-lg disabled:opacity-60">
            {stlBusy ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Icon name="download" />}
            {stlBusy ? t("عم نجهّز ملف STL…", "Preparing STL…") : shape === "lamp" ? t("حوّل لـ STL ونزّل (4 ملفات)", "Convert to STL and download (4 files)") : t("حوّل لـ STL ونزّل", "Convert to STL and download")}
          </button>

          {/* price */}
          <div className="rounded-3xl border border-violet/50 bg-card p-5">
            <div className="flex items-end justify-between">
              <div>
                <div className="text-sm text-muted">{t("السعر شامل الضريبة", "Price, includes VAT")}</div>
                <div className="text-3xl font-black">{aed(LITHOPHANE_PRICE)}</div>
              </div>
              <button id="litho-pay" className="btn btn-primary text-lg" disabled={filled === 0}
                onClick={() => {
                  const shapeName = SHAPES.find((s) => s.id === shape)!;
                  add({ kind: "lithophane", name: { ar: `ليثوفين ${shapeName.ar} · ${sizeMM / 10} سم`, en: `Lithophane ${shapeName.en} · ${sizeMM / 10} cm` }, price: LITHOPHANE_PRICE,
                    details: [{ ar: `${lithoDims(shape, sizeMM, dimsRect).ar} · ${filled} صورة · ${QUALITY.ar} · تعزيز التباين ${boost ? "مفعل" : "متوقف"}${adj.inv || adj.con !== 1 || adj.bri !== 0 ? ` · تعديل الصورة: ${adj.inv ? "معكوسة، " : ""}تباين ${adj.con.toFixed(2)}، إضاءة ${adj.bri.toFixed(2)}` : ""}`, en: `${lithoDims(shape, sizeMM, dimsRect).en} · ${filled} photo(s) · ${QUALITY.en} · contrast boost ${boost ? "on" : "off"}${adj.inv || adj.con !== 1 || adj.bri !== 0 ? ` · adjust: ${adj.inv ? "inverted, " : ""}contrast ${adj.con.toFixed(2)}, brightness ${adj.bri.toFixed(2)}` : ""}` }] });
                  go("/checkout", router.push);
                }}>
                <Icon name="lock" />{t(`ادفع ${LITHOPHANE_PRICE} درهم`, `Pay ${LITHOPHANE_PRICE} AED`)}
              </button>
            </div>
            {filled === 0 && <p className="mt-2 text-sm text-muted">{t("المعاينة بصور تجريبية. ارفع صورك للمتابعة.", "Preview uses sample photos. Upload yours to continue.")}</p>}
            {shape === "lamp" && filled > 0 && filled < 4 && <p className="mt-2 text-sm text-amber-200">{t(`رفعت ${filled} من 4. الجوانب الفاضية بتتطبع بنفس أول صورة إذا ما رفعت غيرها.`, `${filled} of 4 uploaded. Empty sides use your first photo unless you add more.`)}</p>}
          </div>
        </div>
      </div>

      {/* mobile pay bar */}
      <div className="no-print fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-line bg-space/95 px-4 py-3 backdrop-blur lg:hidden">
        <div><div className="text-xs text-muted">{t("شامل الضريبة", "Incl. VAT")}</div><b className="text-xl">{aed(LITHOPHANE_PRICE)}</b></div>
        <button className="btn btn-primary" disabled={filled === 0} onClick={() => document.getElementById("litho-pay")?.click()}>
          <Icon name="lock" />{filled === 0 ? t("ارفع صورة", "Add a photo") : t(`ادفع ${LITHOPHANE_PRICE} درهم`, `Pay ${LITHOPHANE_PRICE} AED`)}
        </button>
      </div>
      <div className="h-20 lg:hidden" />
    </>
  );
}
