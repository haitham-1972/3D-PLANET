"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type * as THREE from "three";
import { useLang } from "@/lib/i18n";
import { PIPELINE_STEPS, runPipeline, fixHoles, download, type PipelineResult } from "@/lib/scan";
import { useCatalog } from "@/lib/catalog";
import { useCart } from "@/lib/cart";
import { isScanPipelineOn } from "@/lib/config";
import { go } from "@/components/PreviewNav";
import { useRouter } from "next/navigation";
import { photosTo3D, useAIReady, sendToLithophane, type AIStatus } from "@/lib/scan3d";
import { PageHero } from "@/components/Section";
import { Icon } from "@/components/Icon";
import { ModelViewer } from "@/components/ModelViewer";
import { PrintQuote } from "@/components/PrintQuote";
import Link from "next/link";
import { processUpload, toGeometry, type MeshReport } from "@/lib/meshtools";
import { MeshReportCard } from "@/components/MeshReportCard";
import { LithoSide } from "@/components/LithoSide";
import { whatsappLink } from "@/lib/config";

/** True on a computer (mouse, no touch screen). False while rendering on the server. */
const noop = () => () => {};
function useDesktop() {
  return useSyncExternalStore(noop, () => !window.matchMedia("(pointer: coarse)").matches, () => false);
}

async function askMotionPermission() {
  const D = (typeof DeviceOrientationEvent !== "undefined" ? DeviceOrientationEvent : null) as unknown as { requestPermission?: () => Promise<string> } | null;
  if (D?.requestPermission) { try { await D.requestPermission(); } catch {} }
}

type Stage = "intro" | "capture" | "processing" | "result" | "model" | "few" | "ai";
const MIN_PHOTOS = 20; // photogrammetry needs many overlapping views
const MIN_SHOTS = 4;   // in-site camera: Meshy builds from up to 4 views, so 4 is enough to start
type Model3D = { geo: THREE.BufferGeometry; name: string; stl: Blob; report: MeshReport; ai?: boolean; photo?: Blob; options?: Model3D[] };
const isMediaFile = (f: File) => /^(image|video)\//.test(f.type) || /\.(jpe?g|png|heic|heif|webp|mp4|mov|webm)$/i.test(f.name);
const BINS = 36; // 10° each

export default function ScanPage() {
  const { t } = useLang();
  const [stage, setStage] = useState<Stage>("capture");
  useEffect(() => { document.documentElement.setAttribute("data-ready", "1"); }, []); // the load-error notice in the layout checks this
  const [frames, setFrames] = useState<Blob[]>([]);
  const [result, setResult] = useState<PipelineResult | null>(null);
  const [model, setModel] = useState<Model3D | null>(null);
  const [err, setErr] = useState("");
  const ai = useAIReady();

  async function onFiles(files: File[]) {
    setErr("");
    const mesh = files.find((f) => !isMediaFile(f));
    if (mesh) {
      // a real 3D file (STL / OBJ / 3MF): repair + compress it for real, no demo
      setStage("processing");
      try {
        const r = await processUpload(mesh, () => {});
        if (r.kind !== "mesh") throw new Error(r.kind);
        setModel({ geo: toGeometry(r.mesh), name: mesh.name, stl: r.stl, report: r.report }); setStage("model");
      } catch { setErr(t("ما قدرنا نقرأ الملف. جرّب STL أو 3MF أو OBJ.", "We couldn't read that file. Try STL, 3MF or OBJ.")); setStage("capture"); }
      return;
    }
    setFrames(files);
    setStage("few"); // show the photos with a clear "turn into 3D" button
  }

  return (
    <>
      <PageHero title={t("امسح من تلفونك", "Scan From Your Phone")}
        sub={t("افتح الكاميرا داخل الموقع، لف حول الغرض 360°، وشوف المجسم يتكوّن مباشرة. الباقي علينا وبشكل تلقائي.", "Open the camera right here, walk 360° around the object and watch the 3D mesh build live. The rest is automatic.")}>
        <Steps stage={stage} />
      </PageHero>
      <div className="mx-auto max-w-7xl px-4 py-8">
        {err && <p className="mb-4 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 font-bold text-amber-200">{err}</p>}
        {stage === "few" && <PhotosReady files={frames as File[]} ai={ai} onConvert={() => setStage("ai")} onDemo={() => setStage("processing")} onCamera={() => { askMotionPermission(); setStage("capture"); }} onBack={() => setStage("capture")} onFiles={onFiles} />}
        {stage === "model" && model && <ScanStatus state="done" />}
        {stage === "model" && model && <ModelResult model={model} onAnother={() => { setModel(null); setFrames([]); setStage("capture"); }} />}
        {stage === "capture" && <Capture onFiles={onFiles} onUpload={(f) => { setFrames(f); setStage(ai === "ready" ? "ai" : "processing"); }} />}
        {stage === "ai" && <AIProcessing frames={frames} onDone={(m) => { const photo = frames.find((f) => !f.type.startsWith("video/")); setModel({ ...m, photo, options: m.options?.map((o) => ({ ...o, photo })) }); setStage("model"); }} onFail={(e) => { setErr(e); setStage("capture"); }} />}
        {stage === "processing" && (model === null && frames.length ? <Processing frames={frames} onDone={(r) => { setResult(r); setStage("result"); }} /> : <div className="grid place-items-center rounded-3xl border border-line bg-card p-10 font-black"><span className="h-8 w-8 animate-spin rounded-full border-4 border-cyan border-t-transparent" /><span className="mt-3">{t("جاري معالجة الملف…", "Processing your file…")}</span></div>)}
        {stage === "result" && result && <Result result={result} onRescan={() => { setResult(null); setFrames([]); setStage("capture"); }} />}
      </div>
    </>
  );
}

function Steps({ stage }: { stage: Stage }) {
  const { t } = useLang();
  const all: [Stage, string][] = [["intro", t("ابدأ", "Start")], ["capture", t("امسح 360°", "Scan 360°")], ["processing", t("معالجة تلقائية", "Auto processing")], ["result", t("معاينة وطباعة", "Preview & print")]];
  const as: Stage = stage === "ai" ? "processing" : stage === "model" ? "result" : stage === "few" ? "intro" : stage;
  const idx = all.findIndex(([s]) => s === as);
  return (
    <ol className="mt-6 flex flex-wrap gap-2">
      {all.map(([s, label], i) => (
        <li key={s} className={`chip text-sm ${i < idx ? "bg-emerald-500/15 text-emerald-300" : i === idx ? "grad text-white" : "bg-white/5 text-muted"}`}>
          {i < idx ? <Icon name="check" className="h-4 w-4" /> : <span>{i + 1}</span>}{label}
        </li>
      ))}
    </ol>
  );
}

type Live = { light: "good" | "dark" | "bright"; dist: "near" | "far" | "ok"; sharp: number; black: boolean };

/** Read the camera frame: light, sharpness, how much of the view the object fills, and how much the view changed. */
function analyse(src: HTMLCanvasElement, tc: HTMLCanvasElement, last: Float32Array | null) {
  const W = 64, H = 48; tc.width = W; tc.height = H;
  const x = tc.getContext("2d", { willReadFrequently: true })!; x.drawImage(src, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data; const g = new Float32Array(W * H);
  let mean = 0; for (let i = 0; i < g.length; i++) { g[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11); mean += g[i]; }
  mean /= g.length;
  // sharpness: spread of the Laplacian (a blurred / shaky frame has little)
  let lm = 0, lv = 0, n = 0;
  for (let y = 1; y < H - 1; y++) for (let xx = 1; xx < W - 1; xx++) { const k = y * W + xx; const l = 4 * g[k] - g[k - 1] - g[k + 1] - g[k - W] - g[k + W]; lm += l; lv += l * l; n++; }
  lm /= n; const sharp = Math.min(1, (lv / n - lm * lm) / 250);
  // object size: pixels that differ from the frame's border colour
  let b = 0, bn = 0; for (let xx = 0; xx < W; xx++) { b += g[xx] + g[(H - 1) * W + xx]; bn += 2; } for (let y = 0; y < H; y++) { b += g[y * W] + g[y * W + W - 1]; bn += 2; } b /= bn;
  let fill = 0; for (let i = 0; i < g.length; i++) if (Math.abs(g[i] - b) > 28) fill++; fill /= g.length;
  let moved = 0; if (last && last.length === g.length) { let s = 0; for (let i = 0; i < g.length; i++) s += Math.abs(g[i] - last[i]); moved = s / g.length; }
  const live: Live = { light: mean < 60 ? "dark" : mean > 215 ? "bright" : "good", dist: fill < 0.12 ? "far" : fill > 0.7 ? "near" : "ok", sharp, black: mean < 10 && sharp < 0.05 };
  return { live, g, moved };
}

function Capture({ onFiles, onUpload }: { onFiles: (f: File[]) => void; onUpload: (f: Blob[]) => void }) {
  const { t } = useLang();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [cam, setCam] = useState<"off" | "starting" | "on" | "denied">("off");
  const [scanning, setScanning] = useState(false);
  const [bins, setBins] = useState<boolean[]>(() => Array(BINS).fill(false));
  const [hint, setHint] = useState<{ ar: string; en: string } | null>(null);
  const [live, setLive] = useState<Live | null>(null);
  const framesRef = useRef<Blob[]>([]);
  const lastAlpha = useRef<{ a: number; t: number } | null>(null);
  const usingSensor = useRef(false);
  const thumbC = useRef<HTMLCanvasElement | null>(null);
  const lastThumb = useRef<Float32Array | null>(null);
  // how coverage is measured: the phone's motion sensor, or (no sensor / computer) how much the camera view changes
  const [mode, setMode] = useState<"detect" | "sensor" | "motion">("detect");
  const desktop = useDesktop();
  const inApp = useInAppBrowser();
  const binsRef = useRef(bins);
  const scanRef = useRef(false);
  useEffect(() => { binsRef.current = bins; }, [bins]);
  useEffect(() => { scanRef.current = scanning; }, [scanning]);

  /** Look at the camera now; keep the frame as a scan photo when keep is true. */
  const look = useCallback((keep: boolean) => {
    const v = video.current;
    if (!v || !v.videoWidth) return { moved: 0, dark: false };
    canvas.current ??= document.createElement("canvas");
    // keep only the middle of the view, where the target circles are: the object (or the face) gets all the pixels,
    // and wide webcam frames stop filling the model with shoulders, walls and furniture
    const vw = v.videoWidth, vh = v.videoHeight, side = Math.round(Math.min(vw, vh) * 0.9);
    const c = canvas.current; c.width = c.height = Math.min(1600, side);
    c.getContext("2d")!.drawImage(v, (vw - side) / 2, (vh - side) / 2, side, side, 0, 0, c.width, c.height);
    thumbC.current ??= document.createElement("canvas");
    const a = analyse(c, thumbC.current, lastThumb.current);
    lastThumb.current = a.g; setLive(a.live);
    if (keep) c.toBlob((b) => { if (b) framesRef.current.push(b); }, "image/jpeg", 0.88);
    return { moved: a.moved, dark: a.live.light === "dark" };
  }, []);

  const mark = useCallback((bin: number, shot?: { dark: boolean }) => {
    if (binsRef.current[bin]) return;
    binsRef.current = binsRef.current.map((b, i) => b || i === bin);
    setBins(binsRef.current);
    const { dark } = shot ?? look(true);
    if (dark) setHint({ ar: "المكان معتم، زيد الإضاءة", en: "Too dark, add more light" });
  }, [look]);
  const markNext = useCallback((shot?: { dark: boolean }) => {
    const next = binsRef.current.findIndex((b) => !b);
    if (next !== -1) mark(next, shot);
  }, [mark]);

  // camera opens on "Start scan" (prefers the back camera, takes any); stops when leaving the page
  const stream = useRef<MediaStream | null>(null);
  const [camErr, setCamErr] = useState("");
  // all cameras on the device; laptops often also list an infrared (Windows Hello) or virtual camera that shows black
  const [cams, setCams] = useState<MediaDeviceInfo[]>([]);
  const [camId, setCamId] = useState("");
  const tried = useRef<Set<string>>(new Set());
  const isIR = (l: string) => /\b(ir|infrared)\b|hello/i.test(l);
  const attach = async (st: MediaStream) => {
    stream.current?.getTracks().forEach((tr) => tr.stop());
    stream.current = st;
    const v = video.current;
    if (!v) { setCam("on"); return; }
    v.muted = true; v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.setAttribute("autoplay", "");
    v.srcObject = st;
    setCam("on"); // show the video right away: some phones only start painting it once it is visible
    v.play().catch(() => {});
    if (!v.videoWidth) await new Promise((r) => { v.addEventListener("loadedmetadata", r, { once: true }); setTimeout(r, 2500); });
    v.play().catch(() => {});
  };
  // some in-app browsers never answer the camera request: give up after 15 s with a clear message
  const ask = (c: MediaTrackConstraints | true) => Promise.race([
    navigator.mediaDevices.getUserMedia({ video: c, audio: false }),
    new Promise<never>((_, rej) => setTimeout(() => rej(Object.assign(new Error("timeout"), { name: "TimeoutError" })), 15000)),
  ]);
  const pickCam = async (id: string) => {
    tried.current.add(id); setCamId(id); lastThumb.current = null; setLive(null);
    try { await attach(await ask({ deviceId: { exact: id }, width: { ideal: 1920 } })); }
    catch { try { await attach(await ask({ deviceId: { exact: id } })); } catch (e) { setCamErr((e as Error)?.name || ""); setCam("denied"); } }
  };
  const openCam = async () => {
    setCam("starting"); setCamErr("");
    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error("no api"), { name: "NoApi" });
      // phone: the back camera; computer: no facing hint (it can make some webcams pick the wrong one). Any camera if that fails.
      const first: MediaTrackConstraints = desktop ? { width: { ideal: 1920 } } : { facingMode: { ideal: "environment" }, width: { ideal: 1920 } };
      const st = await ask(first).catch((e) => (e?.name === "NotAllowedError" ? Promise.reject(e) : ask(true)));
      const list = (await navigator.mediaDevices.enumerateDevices().catch(() => [] as MediaDeviceInfo[])).filter((d) => d.kind === "videoinput" && d.deviceId);
      setCams(list);
      const track = st.getVideoTracks()[0];
      const id = track?.getSettings().deviceId || "";
      if (id) { tried.current.add(id); setCamId(id); }
      // got an infrared camera while a normal one exists: switch to the normal one
      const normal = list.find((d) => !isIR(d.label) && d.deviceId !== id);
      if (track && isIR(track.label) && normal) { st.getTracks().forEach((tr) => tr.stop()); await pickCam(normal.deviceId); }
      else await attach(st);
      return true;
    } catch (e) { setCamErr((e as Error)?.name || ""); setCam("denied"); return false; }
  };
  const nextCam = () => {
    if (cams.length < 2) return;
    const i = cams.findIndex((d) => d.deviceId === camId);
    pickCam(cams[(i + 1) % cams.length].deviceId);
  };
  // black picture for ~2 s and another camera not tried yet: try it by itself
  const blackRuns = useRef(0);
  useEffect(() => {
    if (!live) return;
    blackRuns.current = live.black ? blackRuns.current + 1 : 0;
    if (blackRuns.current === 3) {
      const other = cams.find((d) => !tried.current.has(d.deviceId));
      if (other) pickCam(other.deviceId);
    }
  }, [live]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => stream.current?.getTracks().forEach((tr) => tr.stop()), []);

  // motion sensor -> 360° coverage + "go slow" (only while scanning)
  useEffect(() => {
    const onOri = (e: DeviceOrientationEvent) => {
      if (e.alpha == null || !scanRef.current) return;
      if (!usingSensor.current) { usingSensor.current = true; setMode("sensor"); }
      const now = performance.now();
      const prev = lastAlpha.current;
      if (prev) {
        let da = Math.abs(e.alpha - prev.a); if (da > 180) da = 360 - da;
        if ((da / (now - prev.t)) * 1000 > 45) setHint({ ar: "على مهلك، امشِ أبطأ", en: "Go slow" });
      }
      lastAlpha.current = { a: e.alpha, t: now };
      mark(Math.floor(((e.alpha % 360) / 360) * BINS));
    };
    window.addEventListener("deviceorientation", onOri);
    return () => window.removeEventListener("deviceorientation", onOri);
  }, [mark]);

  // no sensor a moment after starting: coverage follows how much the view changes
  useEffect(() => {
    if (!scanning) return;
    const id = setTimeout(() => { if (!usingSensor.current) setMode("motion"); }, 2500);
    return () => clearTimeout(id);
  }, [scanning]);

  // live readings all the time; while scanning, keep frames and (without the sensor) fill on each clearly new view
  useEffect(() => {
    if (cam !== "on") return;
    const id = setInterval(() => {
      const keep = scanRef.current && framesRef.current.length < 120 && !binsRef.current.every(Boolean);
      const r = look(keep);
      if (keep && mode === "motion" && r.moved > 7) markNext(r);
    }, 700);
    return () => clearInterval(id);
  }, [cam, look, mode, markNext]);

  useEffect(() => { if (!hint) return; const id = setTimeout(() => setHint(null), 2200); return () => clearTimeout(id); }, [hint]);

  // the camera is asked alone (asking the iPhone motion sensor in the same tap can block the camera prompt);
  // the motion sensor is asked on the first "Take a photo" tap
  const motionAsked = useRef(false);
  const frameRef = useRef<HTMLDivElement>(null);
  // shown under the frame when the camera fails: the error and the browser, so a screenshot tells us the cause
  const [diag, setDiag] = useState("");
  useEffect(() => {
    const on = (e: ErrorEvent | PromiseRejectionEvent) => {
      const r = "reason" in e ? e.reason : e.error;
      setDiag(`${r?.name || "Error"}: ${(r?.message || ("message" in e ? e.message : "")).slice(0, 120)}`);
    };
    window.addEventListener("error", on); window.addEventListener("unhandledrejection", on);
    return () => { window.removeEventListener("error", on); window.removeEventListener("unhandledrejection", on); };
  }, []);
  const start = async () => {
    try {
      frameRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      if (cam !== "on" && !(await openCam())) return;
      setScanning(true); markNext(look(true));
    } catch (e) { setDiag(`${(e as Error)?.name}: ${(e as Error)?.message}`); }
  };
  const shoot = () => {
    if (!motionAsked.current) { motionAsked.current = true; askMotionPermission(); }
    markNext(look(true));
  };

  const covered = bins.filter(Boolean).length;
  const pct = Math.round((covered / BINS) * 100);
  const ready = pct >= 100;
  const canUpload = ready || covered >= MIN_SHOTS;
  const lightScore = live ? (live.light === "good" ? 1 : 0.4) : 0;
  const quality = live ? Math.round(100 * (0.45 * live.sharp + 0.25 * lightScore + 0.3 * Math.min(1, covered / (MIN_SHOTS * 2)))) : 0;

  const chip = (ok: boolean, label: string, value: string) => (
    <div className="flex items-start gap-1.5">
      <span className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full text-[10px] font-black text-black ${ok ? "bg-emerald-400" : "bg-amber-400"}`}>{ok ? "✓" : "!"}</span>
      <span className="leading-tight"><span className="block text-[11px] text-muted">{label}</span><b className={`text-xs ${ok ? "text-emerald-300" : "text-amber-200"}`}>{value}</b></span>
    </div>
  );

  return (
    <>
    <ScanStatus state={canUpload ? "ready" : "scanning"} shots={covered} idle={!scanning} />
    {inApp && (
      <div className="mb-4 flex items-start gap-3 rounded-2xl border border-amber-400/50 bg-amber-400/10 p-4 text-sm text-amber-100">
        <Icon name="camera" className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
        <span>{t("فاتح الصفحة من جوّا تطبيق، وهون الكاميرا غالباً ما بتشتغل. اكبس النقاط (⋮ أو …) فوق واختار \"افتح بالمتصفح\" أو \"Open in Chrome / Safari\".", "You opened this page inside an app, where the camera usually doesn't work. Tap the menu (⋮ or …) and choose \"Open in browser\" / \"Open in Chrome / Safari\".")}</span>
      </div>
    )}
    <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
      {/* live scan frame */}
      <div ref={frameRef} onClick={() => { if (!scanning && cam !== "starting") start(); }} role={scanning ? undefined : "button"} aria-label={scanning ? undefined : t("ابدأ المسح", "Start scan")} className={`relative mx-auto aspect-[3/4] w-full max-w-[520px] overflow-hidden rounded-[2rem] border border-orange-500/40 bg-black lg:max-w-none lg:aspect-[4/3] ${scanning ? "" : "cursor-pointer"}`}>
        <video ref={video} playsInline muted autoPlay className="absolute inset-0 h-full w-full object-cover" />
        {cam !== "on" && (
          <div className="absolute inset-0 grid place-items-center bg-gradient-to-b from-[#161a4a] to-[#0b0d27] p-6 text-center">
            <div>
              <Icon name="camera" className="mx-auto h-10 w-10 text-muted" />
              <p className="mt-2 font-bold">{cam === "off" ? t("حط الغرض قدامك واكبس \"ابدأ المسح\"", "Put the object in front of you and press \"Start scan\"") : cam === "starting" ? t("جاري فتح الكاميرا…", "Opening camera…") : t("الكاميرا غير متاحة هنا", "No camera available here")}</p>
              {cam === "denied" && <p className="mt-1 text-sm text-muted">{camErr === "NotAllowedError"
                ? t("الكاميرا مرفوضة لهالموقع. اكبس على القفل جنب العنوان فوق، اسمح بالكاميرا، وبعدين اكبس هون مرة تانية.", "Camera is blocked for this site. Tap the lock next to the address, allow the camera, then tap here again.")
                : camErr === "NotReadableError" || camErr === "AbortError"
                  ? t("الكاميرا مستعملة ببرنامج تاني. سكّره واكبس هون مرة تانية.", "The camera is busy in another app. Close it and tap here again.")
                  : camErr === "NotFoundError" || camErr === "OverconstrainedError"
                    ? t("ما لقينا كاميرا على هالجهاز. ارفع صور أو فيديو للغرض.", "No camera found on this device. Upload photos or a video instead.")
                    : camErr === "NoApi" || camErr === "TimeoutError"
                      ? t("هالمتصفح ما بيفتح الكاميرا. انسخ الرابط وافتحه بـ Chrome أو Safari (مش من جوّا واتساب أو انستغرام أو تطبيق تاني).", "This browser can't open the camera. Open the link in Chrome or Safari (not inside WhatsApp, Instagram or another app).")
                      : t("ما قدرنا نفتح الكاميرا. اكبس هون مرة تانية، أو ارفع صور أو فيديو للغرض.", "Couldn't open the camera. Tap here again, or upload photos or a video.")}</p>}
            </div>
          </div>
        )}
        {/* orange corners */}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full text-orange-500" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
          <path d="M4 14V4h10M86 4h10v10M96 86v10H86M14 96H4V86" />
        </svg>
        {/* target rings */}
        <svg viewBox="0 0 100 100" className="pointer-events-none absolute left-1/2 top-1/2 h-[62%] -translate-x-1/2 -translate-y-1/2 text-orange-400/80" fill="none" stroke="currentColor">
          <circle cx="50" cy="50" r="46" strokeWidth=".5" strokeDasharray="1.5 2.5" />
          <circle cx="50" cy="50" r="32" strokeWidth=".6" className={scanning ? "animate-pulse" : ""} />
          <circle cx="50" cy="50" r="18" strokeWidth=".5" strokeDasharray="1 2" />
          <path d="M50 0v12M50 88v12M0 50h12M88 50h12" strokeWidth=".6" />
          <path d="M30 30h-6v-6M70 30h6v-6M30 70h-6v6M70 70h6v6" strokeWidth=".7" />
        </svg>
        {cam === "on" && cams.length > 1 && (
          <button type="button" onClick={(e) => { e.stopPropagation(); nextCam(); }} className="absolute bottom-4 end-4 z-10 flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1.5 text-xs font-bold text-white hover:bg-black/90">
            <Icon name="refresh" className="h-3.5 w-3.5" />{t("بدّل الكاميرا", "Switch camera")} <span dir="ltr">{Math.max(1, cams.findIndex((d) => d.deviceId === camId) + 1)}/{cams.length}</span>
          </button>
        )}
        <span className="absolute top-4 start-4 flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-black tracking-wide text-white">
          <span className={`h-2 w-2 rounded-full ${scanning ? "animate-pulse bg-red-500" : "bg-white/40"}`} />LIVE SCAN
        </span>
        {cam === "on" && live?.black && (
          <div className="absolute inset-x-4 top-1/2 -translate-y-1/2 rounded-2xl bg-black/80 p-4 text-center">
            <Icon name="camera" className="mx-auto h-8 w-8 text-amber-300" />
            <p className="mt-2 font-black text-amber-200">{t("الكاميرا شغّالة بس الصورة سودا", "The camera is on but the picture is black")}</p>
            <p className="mt-1 text-sm text-white/80">{cams.length > 1 ? t("جرّب \"بدّل الكاميرا\" تحت. إذا كلهن سود: ", "Try \"Switch camera\" below. If all are black: ") : ""}{t("افتح غطا الكاميرا فوق الشاشة، أو اكبس زر الكاميرا بالكيبورد (أيقونة كاميرا عليها خط)، وتأكد إنها مش مستعملة ببرنامج تاني.", "Slide open the camera cover above the screen, or press the camera key on the keyboard (camera icon with a line), and make sure no other app uses it.")}</p>
          </div>
        )}
        {hint && !live?.black && (
          <div className="absolute inset-x-0 bottom-5 flex justify-center px-4">
            <span className="rounded-full bg-white px-5 py-2 text-base font-black text-space shadow-lg">{t(hint.ar, hint.en)}</span>
          </div>
        )}
      </div>

      {(cam === "denied" || diag) && (
        <p dir="ltr" className="-mt-3 break-all text-center font-mono text-[10px] text-muted lg:col-span-2">
          {camErr || "-"}{diag ? ` · ${diag}` : ""} · {typeof navigator !== "undefined" ? (navigator.userAgent.match(/(SamsungBrowser|Chrome|CriOS|Firefox|FxiOS|Version)\/[\d.]+/g) || []).join(" ") : ""}{typeof window !== "undefined" && !window.isSecureContext ? " · insecure" : ""}
        </p>
      )}
      {/* readings, tips, progress, buttons */}
      <div className="mx-auto w-full max-w-[520px] space-y-3 lg:max-w-none">
        <div className="rounded-2xl border border-line bg-card p-4">
          <div className="grid grid-cols-3 gap-2">
            {chip(live?.light === "good", t("الإضاءة", "Lighting"), !live ? "…" : live.light === "good" ? t("جيدة", "Good") : live.light === "dark" ? t("معتمة", "Too dark") : t("قوية زيادة", "Too bright"))}
            {chip(live?.dist === "ok", t("المسافة", "Distance"), !live ? "…" : live.dist === "ok" ? t("40-60 سم · ممتازة", "40-60 cm · Perfect") : live.dist === "far" ? t("قرّب شوي", "Move closer") : t("بعّد شوي", "Move back"))}
            {chip(quality >= 60, t("تقدير الجودة", "Quality estimate"), live ? `${quality >= 75 ? t("عالية", "High") : quality >= 50 ? t("متوسطة", "Medium") : t("منخفضة", "Low")} ${quality}%` : "…")}
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-l from-orange-500 to-amber-400 transition-all" style={{ width: `${quality}%` }} /></div>
        </div>
        <div className="rounded-2xl border border-line bg-card p-4">
          <b className="text-orange-400">{t("نصائح:", "Tips:")}</b>
          <ul className="mt-1 space-y-0.5 text-sm text-muted">
            <li>• {t("استعمل إضاءة قوية", "Use bright light")}</li>
            <li>• {t("خلّيك على بعد 40 إلى 60 سم", "Keep 40-60 cm away")}</li>
            <li>• {t("تحرّك ببطء حوالين الغرض", "Move slowly around the object")}</li>
            <li>• {t("لوجه أو شخص: خلّي حدا تاني يصوّر ويلف حواليك بالتلفون، والوجه والراس بنص الدواير", "For a face: have someone else walk round you with the phone, head inside the circles")}</li>
          </ul>
          <div className="mt-3 flex justify-between text-sm font-bold"><span>{t("تقدّم المسح", "Scan progress")}</span><span dir="ltr">{pct}%</span></div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-l from-orange-500 to-amber-400 transition-all" style={{ width: `${pct}%` }} /></div>
          <p className="mt-1 text-xs text-muted">{t(`${covered} صور ملتقطة · بتلزم ${MIN_SHOTS} على الأقل، وكل ما زادت بتطلع أدق`, `${covered} photos · at least ${MIN_SHOTS} needed, more gives more detail`)}</p>
        </div>
        {!scanning
          ? <button type="button" onClick={start} disabled={cam === "starting"} className="btn w-full bg-orange-500 text-lg font-black text-white hover:bg-orange-600 disabled:opacity-50"><Icon name="camera" />{cam === "starting" ? t("جاري فتح الكاميرا…", "Opening camera…") : t("ابدأ المسح", "Start scan")}</button>
          : <button type="button" onClick={shoot} disabled={ready} className="btn w-full bg-orange-500 text-lg font-black text-white hover:bg-orange-600 disabled:opacity-50"><Icon name="camera" />{t("التقط صورة", "Take a photo")}</button>}
        <button type="button" disabled={!canUpload} onClick={() => onUpload(framesRef.current)} className="btn btn-primary w-full text-lg disabled:opacity-40">
          {t("OK · ابنِ المجسم", "OK · Build the model")}
        </button>
        <p className="flex items-center justify-center gap-1.5 rounded-xl bg-white/5 py-2 text-xs text-muted"><Icon name="lock" className="h-3.5 w-3.5" />{t("مقفل · بتشوف المجسم بدون تنزيل الملف", "Locked · You see the model, no file download")}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="btn btn-ghost cursor-pointer text-sm">
            <Icon name="image" />{t("ارفع صور / فيديو", "Upload photos / video")}
            <input type="file" accept="image/*,video/*" multiple className="sr-only" onChange={(e) => { if (e.target.files?.length) onFiles(Array.from(e.target.files)); e.target.value = ""; }} />
          </label>
          <label className="btn btn-ghost cursor-pointer text-sm">
            <Icon name="upload" />{t("ارفع ملف 3D (STL / OBJ / 3MF)", "Upload a 3D file (STL / OBJ / 3MF)")}
            <input type="file" className="sr-only" onChange={(e) => { if (e.target.files?.length) onFiles(Array.from(e.target.files)); e.target.value = ""; }} />
          </label>
        </div>
        {desktop && <PhoneQR />}
      </div>
    </div>
    </>
  );
}

/** Opened inside WhatsApp, Instagram, Facebook, Snapchat, LINE or an Android web view, where the camera often fails. */
function useInAppBrowser() {
  return useSyncExternalStore(() => () => {}, () => /FBAN|FBAV|Instagram|WhatsApp|Snapchat|Line\/|MicroMessenger|; wv\)|GSA\//i.test(navigator.userAgent), () => false);
}

/** On a computer: a QR code that opens this same page on the phone, where the real 360° scan works. */
function PhoneQR() {
  const { t } = useLang();
  const [src, setSrc] = useState("");
  useEffect(() => {
    let live = true;
    import("qrcode").then((Q) => Q.toDataURL(window.location.href, { margin: 1, width: 240, color: { dark: "#0b0d27", light: "#ffffff" } })).then((u) => { if (live) setSrc(u); }).catch(() => {});
    return () => { live = false; };
  }, []);
  return (
    <div className="flex items-center gap-4 rounded-3xl border border-violet/50 bg-card p-4">
      {src ? <img src={src} alt="" className="h-28 w-28 shrink-0 rounded-xl bg-white p-1" /> : <span className="h-28 w-28 shrink-0 rounded-xl bg-white/10" />} {/* eslint-disable-line @next/next/no-img-element */}
      <div>
        <b className="block">{t("المسح 360° بيشتغل أحسن من التلفون", "The 360° scan works best on a phone")}</b>
        <p className="mt-1 text-sm text-muted">{t("وجّه كاميرا تلفونك (آيفون أو أندرويد) على الرمز، والصفحة بتفتح عندك مباشرة.", "Point your phone camera (iPhone or Android) at the code and this page opens on it.")}</p>
      </div>
    </div>
  );
}

/** One clear line telling the customer where the scan is: still scanning, done, building the model, model ready. */
function ScanStatus({ state, shots = 0, idle = false }: { state: "scanning" | "ready" | "building" | "done"; shots?: number; idle?: boolean }) {
  const { t } = useLang();
  const look = {
    scanning: { box: "border-amber-400/50 bg-amber-400/10 text-amber-100", dot: "bg-amber-400 animate-pulse",
      text: t(`المسح شغّال · التقطنا ${shots} من ${MIN_SHOTS} صور على الأقل`, `Scanning · ${shots} of at least ${MIN_SHOTS} photos`) },
    ready: { box: "border-emerald-400/50 bg-emerald-400/10 text-emerald-100", dot: "bg-emerald-400",
      text: t("المسح جاهز ✓ اكبس \"OK · ابنِ المجسم\" ليبدأ بناء المجسم (أو كمّل صوّر لدقة أعلى)", "Scan ready ✓ Press \"OK · Build model\" to build the model (or keep shooting for more detail)") },
    building: { box: "border-violet/60 bg-violet/15 text-white", dot: "bg-violet animate-pulse",
      text: t("اكتمل المسح ✓ الموقع عم يبني المجسم 3D هلأ… خلّي الصفحة مفتوحة", "Scan complete ✓ The site is building your 3D model now… keep this page open") },
    done: { box: "border-emerald-400/50 bg-emerald-400/10 text-emerald-100", dot: "bg-emerald-400",
      text: t("المجسم جاهز ✓", "Your model is ready ✓") },
  }[state];
  if (idle && state === "scanning") { look.text = t("جاهز للمسح · حط الغرض بنص الدواير واكبس \"ابدأ المسح\"", "Ready · put the object in the rings and press \"Start scan\""); look.dot = "bg-amber-400"; }
  const fill = state === "scanning" ? Math.min(100, (shots / MIN_SHOTS) * 100) : 100;
  return (
    <div role="status" aria-live="polite" className={`mb-4 overflow-hidden rounded-2xl border ${look.box}`}>
      <div className="flex items-center gap-3 px-4 py-3 font-bold">
        <span className={`h-3 w-3 shrink-0 rounded-full ${look.dot}`} />{look.text}
      </div>
      <div className="h-1.5 bg-white/10">
        <div className={`h-full grad transition-all ${state === "building" ? "animate-pulse" : ""}`} style={{ width: `${fill}%` }} />
      </div>
    </div>
  );
}

function Processing({ frames, onDone }: { frames: Blob[]; onDone: (r: PipelineResult) => void }) {
  const { t } = useLang();
  const [step, setStep] = useState(0);
  const [pct, setPct] = useState(0);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return; started.current = true;
    runPipeline(frames, (i, p) => { setStep(i); setPct(p); }).then(onDone);
  }, [frames, onDone]);
  return (
    <div className="mx-auto max-w-2xl rounded-3xl border border-line bg-card p-6 sm:p-8">
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-2xl grad"><Icon name="sparkle" className="h-6 w-6 text-white" /></span>
        <div>
          <h2 className="text-xl font-black">{t("تحسين + ضغط + تحويل لـ STL", "Improve + Compress + Convert to STL")}</h2>
          <p className="text-sm text-muted">{t("تلقائي بالكامل", "Fully automatic")}{!isScanPipelineOn() && ` · ${t("وضع تجريبي", "demo mode")}`}</p>
        </div>
      </div>
      <ol className="mt-6 space-y-3">
        {PIPELINE_STEPS.map((s, i) => (
          <li key={s.id} className={`flex items-center gap-3 rounded-2xl px-4 py-3 ${i === step ? "bg-violet/15" : "bg-white/5"}`}>
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-black ${i < step ? "bg-emerald-500 text-black" : i === step ? "grad" : "bg-white/10 text-muted"}`}>
              {i < step ? <Icon name="check" className="h-4 w-4" /> : i + 1}
            </span>
            <span className={`flex-1 font-semibold ${i > step ? "text-muted" : ""}`}>{t(s.ar, s.en)}</span>
            {i === step && <span className="text-sm font-bold text-cyan" dir="ltr">{pct}%</span>}
          </li>
        ))}
      </ol>
      {step >= 3 && (
        <div className="mt-5 grid grid-cols-2 gap-3 text-center" dir="ltr">
          <div className="rounded-2xl bg-white/5 p-3"><div className="text-xs text-muted">{t("الحجم", "Size")}</div><b>500 MB → 20 MB</b></div>
          <div className="rounded-2xl bg-white/5 p-3"><div className="text-xs text-muted">{t("المثلثات", "Triangles")}</div><b>2M → 200K</b></div>
        </div>
      )}
    </div>
  );
}

function Result({ result, onRescan }: { result: PipelineResult; onRescan: () => void }) {
  const { t, aed } = useLang();
  const SCAN_HOLE_FIX_PRICE = useCatalog().settings.services.scanFix;
  const { add } = useCart();
  const [geo, setGeo] = useState<THREE.BufferGeometry>(result.hi);
  const [holes, setHoles] = useState(result.holes);
  const [dialog, setDialog] = useState(result.holes > 0 && isScanPipelineOn());
  const [fixing, setFixing] = useState(false);
  const [view, setView] = useState<"solid" | "wire">("solid");
  const [added, setAdded] = useState(false);

  async function fix() {
    setFixing(true);
    add({ kind: "scan", key: "scan-fix", name: { ar: "إصلاح فتحات المسح", en: "Scan hole repair" }, price: SCAN_HOLE_FIX_PRICE, details: [{ ar: "سد الفتحات يدوياً قبل الطباعة", en: "Holes closed before printing" }] });
    setGeo(await fixHoles()); setHoles(0); setFixing(false); setDialog(false);
  }

  return (
    <div className="space-y-10">
      {!isScanPipelineOn() && (
        <div className="flex gap-3 rounded-3xl border border-amber-400/50 bg-amber-400/10 p-5 text-amber-100">
          <Icon name="warn" className="h-7 w-7 shrink-0 text-amber-300" />
          <div>
            <b className="text-lg">{t("وضع تجريبي: هذا مجسم عيّنة (مزهرية)، مو مجسم صورك", "Demo mode: this is a sample model (a vase), not your photos")}</b>
            <p className="mt-1 text-sm">{t("تحويل الصور لمجسم حقيقي بيشتغل لما نوصل سيرفر المسح. صورك وصلت، بس المعاينة هون للعرض فقط.", "Turning your photos into a real model starts once the scanning server is connected. Your photos arrived; this preview is for show only.")}</p>
          </div>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="overflow-hidden rounded-3xl border border-line bg-gradient-to-b from-[#161a4a] to-[#0b0d27]">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <b>{t("معاينة مجانية", "Free preview")}{!isScanPipelineOn() && <span className="ms-2 chip bg-amber-400/20 text-xs text-amber-200">{t("عيّنة", "Sample")}</span>}</b>
            <div className="flex gap-1 rounded-full bg-white/5 p-1 text-sm">
              {(["solid", "wire"] as const).map((v) => (
                <button key={v} onClick={() => setView(v)} className={`rounded-full px-3 py-1 font-bold ${view === v ? "bg-violet" : "text-muted"}`}>{v === "solid" ? t("مجسم", "Solid") : t("شبكة", "Mesh")}</button>
              ))}
            </div>
          </div>
          <ModelViewer geometry={geo} color="#a5b4fc" wireframe={view === "wire"} className="h-[360px]" />
        </div>
        <div className="space-y-4">
          <div className={`rounded-3xl border p-5 ${holes ? "border-amber-400/50 bg-amber-400/10" : "border-emerald-400/40 bg-emerald-400/10"}`}>
            <div className="flex items-center gap-2 font-black">
              <Icon name={holes ? "warn" : "shield"} className={`h-6 w-6 ${holes ? "text-amber-300" : "text-emerald-300"}`} />
              {holes ? t(`المسح فيه ${holes} فتحات`, `Your scan has ${holes} holes`) : t("المجسم مغلق وجاهز للطباعة", "Mesh is watertight and print-ready")}
            </div>
            {holes > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={fix} disabled={fixing} className="btn btn-primary">{fixing ? t("جاري الإصلاح…", "Fixing…") : t(`أصلحها بـ ${aed(SCAN_HOLE_FIX_PRICE)}`, `Fix for ${aed(SCAN_HOLE_FIX_PRICE)}`)}</button>
                <button onClick={onRescan} className="btn btn-ghost"><Icon name="refresh" />{t("أعد المسح مجاناً", "Rescan free")}</button>
              </div>
            )}
          </div>
          <div className="rounded-3xl border border-line bg-card p-5">
            <h3 className="font-black">{t("الملفات الناتجة", "Output files")}</h3>
            <div className="mt-3 space-y-2">
              <p className="flex items-center gap-2 rounded-xl bg-white/5 p-3 text-sm text-muted"><Icon name="lock" className="h-4 w-4" />{t("مقفل · بتشوف المجسم بدون تنزيل الملف. منطبعه إلك بالمحل.", "Locked · you see the model, no file download. We print it for you.")}</p>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 text-center text-sm" dir="ltr">
              <div className="rounded-xl bg-white/5 p-2">{result.before.mb} MB → <b>{result.after.mb} MB</b></div>
              <div className="rounded-xl bg-white/5 p-2">{(result.before.tris / 1e6).toFixed(0)}M → <b>{result.after.tris / 1000}K</b></div>
            </div>
          </div>
        </div>
      </div>

      <div>
        <h2 className="mb-4 text-2xl font-black">{t("اطبع المسح", "Print your scan")}</h2>
        <PrintQuote geometry={geo} fileName="scan.stl" onAdded={() => setAdded(true)} />
        {added && <p className="mt-3 font-bold text-emerald-300">{t("انضاف للسلة ✓", "Added to cart ✓")} <Link href="/cart" className="underline">{t("روح للسلة", "Go to cart")}</Link></p>}
      </div>

      {dialog && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" role="dialog" aria-modal>
          <div className="w-full max-w-md rounded-3xl border border-amber-400/40 bg-card p-6 text-center">
            <Icon name="warn" className="mx-auto h-10 w-10 text-amber-300" />
            <h3 className="mt-3 text-xl font-black">{t("المسح فيه فتحات", "Your scan has holes")}</h3>
            <p className="mt-1 text-muted">{t(`نصلحها بـ ${aed(SCAN_HOLE_FIX_PRICE)} ولا تعيد المسح مجاناً؟`, `Fix for ${aed(SCAN_HOLE_FIX_PRICE)} or rescan free?`)}</p>
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              <button onClick={fix} disabled={fixing} className="btn btn-primary">{fixing ? t("جاري الإصلاح…", "Fixing…") : t(`إصلاح ${aed(SCAN_HOLE_FIX_PRICE)}`, `Fix ${aed(SCAN_HOLE_FIX_PRICE)}`)}</button>
              <button onClick={onRescan} className="btn btn-ghost">{t("إعادة المسح مجاناً", "Rescan free")}</button>
            </div>
            <button onClick={() => setDialog(false)} className="mt-3 text-sm text-muted underline">{t("شوف المعاينة أولاً", "See the preview first")}</button>
          </div>
        </div>
      )}
    </div>
  );
}

function PhotosReady({ files, ai, onConvert, onDemo, onCamera, onBack, onFiles }:
  { files: File[]; ai: "checking" | "ready" | "off"; onConvert: () => void; onDemo: () => void; onCamera: () => void; onBack: () => void; onFiles: (f: File[]) => void }) {
  const { t } = useLang();
  const router = useRouter();
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const u = files.slice(0, 8).map((f) => URL.createObjectURL(f));
    setUrls(u); // eslint-disable-line react-hooks/set-state-in-effect
    return () => u.forEach((x) => URL.revokeObjectURL(x));
  }, [files]);
  const hasVideo = files.some((f) => /^video\//.test(f.type));
  const enough = hasVideo || files.length >= MIN_PHOTOS;
  return (
    <div className="mx-auto max-w-3xl rounded-3xl border border-line bg-card p-6 sm:p-8">
      <h2 className="text-xl font-black">{files.length === 1 ? t("صورتك وصلت", "Your photo is here") : t(`${files.length} ملفات وصلت`, `${files.length} files received`)}</h2>
      <div className="mt-4 flex gap-2 overflow-x-auto no-scrollbar">
        {urls.map((u, i) => files[i] && /^image\//.test(files[i].type)
          ? <img key={u} src={u} alt="" className="h-28 w-28 shrink-0 rounded-xl object-cover" /> // eslint-disable-line @next/next/no-img-element
          : <span key={u} className="grid h-28 w-28 shrink-0 place-items-center rounded-xl bg-white/5 p-2 text-center text-xs text-muted">{files[i]?.name}</span>)}
      </div>

      <button onClick={onConvert} disabled={ai !== "ready"} className="btn btn-primary mt-6 w-full text-lg disabled:opacity-50">
        <Icon name="sparkle" />{ai === "checking" ? t("لحظة…", "One moment…") : t("حوّل لمجسم 3D", "Turn into a 3D model")}
      </button>
      {ai === "ready" && <p className="mt-2 text-center text-sm text-muted">{t("بالذكاء الاصطناعي · بياخد 1 إلى 3 دقايق · المعاينة مجانية", "With AI · takes 1 to 3 minutes · free preview")}</p>}
      {ai === "off" && (
        <div className="mt-3 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-100">
          {t("التحويل بالذكاء الاصطناعي مش مفعّل على هذا الموقع بعد.", "AI conversion is not switched on for this site yet.")}
          {enough && <button onClick={onDemo} className="ms-2 font-bold underline">{t("شوف معاينة تجريبية", "See a demo preview")}</button>}
        </div>
      )}

      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        <button onClick={onCamera} className="btn btn-ghost"><Icon name="camera" />{t("امسح بالكاميرا 360°", "Scan 360° with the camera")}</button>
        <label className="btn btn-ghost cursor-pointer"><Icon name="image" />{t("أضف صور / فيديو", "Add photos / video")}
          <input type="file" accept="image/*,video/*" multiple className="sr-only" onChange={(e) => { if (e.target.files?.length) onFiles([...files, ...Array.from(e.target.files)]); e.target.value = ""; }} />
        </label>
        <button onClick={async () => { const img = files.find((f) => /^image\//.test(f.type)); if (img) await sendToLithophane(img); go("/ai-image-to-3d", router.push); }} className="btn btn-ghost"><Icon name="image" />{t("مصباح ليثوفين من الصورة", "Lithophane lamp from the photo")}</button>
        <a className="btn btn-ghost" target="_blank" rel="noreferrer" href={whatsappLink(t("مرحبا، عندي صورة وبدي تصمموا منها مجسم 3D", "Hi, I have a photo and want you to design a 3D model from it"))}><Icon name="whatsapp" />{t("نصمملك المجسم يدوياً", "We design it by hand")}</a>
      </div>
      <p className="mt-4 text-xs text-muted">{t("لأحسن نتيجة: الغرض بنص الصورة، خلفية بسيطة، إضاءة جيدة. إذا رفعت صور من كل الجهات منستعمل صورة من قدام وصورة من ورا.", "Best results: object centred, plain background, good light. With photos from all sides we use a front and a back view.")}</p>
      <button onClick={onBack} className="mt-3 text-sm text-muted underline">{t("رجوع", "Back")}</button>
    </div>
  );
}

function ModelResult({ model: base, onAnother }: { model: Model3D; onAnother: () => void }) {
  const { t } = useLang();
  const [added, setAdded] = useState(false);
  // two versions from two AI engines: the customer picks the one that looks more like them
  const [pick, setPick] = useState(0);
  const model = base.options?.[pick] ?? base;
  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-black">{model.ai ? t("مجسم المسح جاهز", "Your scanned model is ready") : t("ملفك جاهز للطباعة", "Your file is ready to print")}</h2>
        <div className="flex flex-wrap gap-2">
          {model.ai
            ? <button className="btn !min-h-10 bg-red-500/15 text-sm font-bold text-red-200 hover:bg-red-500/25" onClick={onAnother}><Icon name="refresh" className="h-4 w-4" />{t("إلغاء الشكل · امسح من جديد", "Cancel shape · Scan again")}</button>
            : <>
                <button className="btn btn-ghost !min-h-10 text-sm" onClick={onAnother}><Icon name="refresh" className="h-4 w-4" />{t("ملف آخر", "Another file")}</button>
                <button className="btn btn-ghost !min-h-10 text-sm text-red-300 hover:bg-red-500/15" onClick={onAnother}><Icon name="trash" className="h-4 w-4" />{t("احذف", "Delete")}</button>
              </>}
        </div>
      </div>
      {base.options && base.options.length > 1 && (
        <div className="mb-4 rounded-2xl border border-orange-500/40 bg-orange-500/10 p-4">
          <p className="font-black">{t("عملنالك نسختين. اختار الأشبه:", "We made two versions. Pick the closer one:")}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {base.options.map((_, i) => (
              <button key={i} type="button" onClick={() => setPick(i)} className={`btn !min-h-11 font-black ${pick === i ? "bg-orange-500 text-white" : "btn-ghost"}`}>
                {pick === i && <Icon name="check" className="h-4 w-4" />}{t(`النسخة ${i + 1}`, `Version ${i + 1}`)}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">{t("لفّ المجسم تحت وقارن، والطباعة بتكون للنسخة المختارة.", "Rotate the model below to compare; the chosen version is the one we print.")}</p>
        </div>
      )}
      {model.ai && (
        <div className="mb-4 flex gap-3 rounded-2xl border border-cyan/40 bg-cyan/10 p-4 text-sm">
          <Icon name="sparkle" className="h-5 w-5 shrink-0 text-cyan" />
          <span>{t("المجسم معمول بالذكاء الاصطناعي من صورتك. تأكد من الشكل قبل الطباعة. حطّينا الحجم 10 سم، وفيك تغيّره من خانة الحجم %.", "This model was made by AI from your photo. Check the shape before printing. We set it to 10 cm; change it with Scale %.")}</span>
        </div>
      )}
      <MeshReportCard report={model.report} onDownload={model.ai ? undefined : () => download(model.stl, model.name.replace(/\.[^.]+$/, "") + "-3dplanet.stl")} />
      <PrintQuote key={pick} geometry={model.geo} fileName={model.name} onAdded={() => setAdded(true)} side={<LithoSide photo={model.photo} />} />
      {added && <p className="mt-3 font-bold text-emerald-300">{t("انضاف للسلة ✓", "Added to cart ✓")} <Link href="/cart" className="underline">{t("روح للسلة", "Go to cart")}</Link></p>}
    </div>
  );
}

function AIProcessing({ frames, onDone, onFail }: { frames: Blob[]; onDone: (m: Model3D) => void; onFail: (msg: string) => void }) {
  const { t } = useLang();
  const [st, setSt] = useState<AIStatus>({ phase: "prepare" });
  const [secs, setSecs] = useState(0);
  const started = useRef(false);
  useEffect(() => {
    const iv = setInterval(() => setSecs((s) => s + 1), 1000);
    if (!started.current) {
      started.current = true;
      photosTo3D(frames, setSt)
        .then((rs) => {
          const ms: Model3D[] = rs.map((r) => ({ geo: toGeometry(r.mesh), name: "ai-scan.stl", stl: r.stl, report: r.report, ai: true }));
          onDone({ ...ms[0], options: ms.length > 1 ? ms : undefined });
        })
        .catch((e: Error) => onFail(e.message === "daily_limit"
          ? t("وصلت للحد اليومي للمعاينات المجانية. جرّب بكرة أو راسلنا على واتساب.", "You reached today's free preview limit. Try tomorrow or message us on WhatsApp.")
          : e.message === "video_unreadable"
          ? t("ما قدرنا نقرأ الفيديو على هالتلفون. صوّر 4 صور أو أكثر من كل الجهات بدل الفيديو.", "We couldn't read the video on this phone. Take 4 or more photos from all sides instead.")
          : t("ما قدرنا نعمل مجسم من الصورة. جرّب صورة أوضح: الغرض بالنص، خلفية بسيطة، إضاءة جيدة.", "We couldn't build a model from that photo. Try a clearer one: object centred, plain background, good light.") + ` (${e.message})`));
    }
    return () => clearInterval(iv);
  }, [frames, onDone, onFail, t]);
  const phases: [AIStatus["phase"][], string][] = [
    [["prepare", "upload"], t("تجهيز ورفع الصورة", "Preparing and uploading the photo")],
    [["queue", "build"], t("الذكاء الاصطناعي عم يبني المجسم 3D", "AI is building the 3D model")],
    [["download", "repair"], t("إصلاح الـ Mesh وضغطه لأقل من 20 ميغا", "Repairing the mesh, compressing below 20 MB")],
  ];
  const cur = phases.findIndex(([ps]) => ps.includes(st.phase));
  return (
    <div className="mx-auto max-w-2xl">
    <ScanStatus state="building" />
    <div className="rounded-3xl border border-line bg-card p-6 sm:p-8">
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-2xl grad"><Icon name="sparkle" className="h-6 w-6 text-white" /></span>
        <div>
          <h2 className="text-xl font-black">{t("تحويل الصورة إلى مجسم 3D", "Turning your photo into a 3D model")}</h2>
          <p className="text-sm text-muted">{t("بياخد عادةً 1 إلى 3 دقايق", "Usually takes 1 to 3 minutes")} · <span dir="ltr">{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</span></p>
        </div>
      </div>
      <ol className="mt-6 space-y-3">
        {phases.map(([, label], i) => (
          <li key={label} className={`flex items-center gap-3 rounded-2xl px-4 py-3 ${i === cur ? "bg-violet/15" : "bg-white/5"}`}>
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-black ${i < cur ? "bg-emerald-500 text-black" : i === cur ? "grad" : "bg-white/10 text-muted"}`}>
              {i < cur ? <Icon name="check" className="h-4 w-4" /> : i === cur ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : i + 1}
            </span>
            <span className={`flex-1 font-semibold ${i > cur ? "text-muted" : ""}`}>{label}</span>
            {i === cur && st.phase === "queue" && st.position != null && <span className="text-sm text-cyan">{t(`بالدور: ${st.position + 1}`, `Queue: ${st.position + 1}`)}</span>}
          </li>
        ))}
      </ol>
    </div>
    </div>
  );
}
