"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type * as THREE from "three";
import { useLang } from "@/lib/i18n";
import { PIPELINE_STEPS, runPipeline, fixHoles, stlBlob, download, type PipelineResult } from "@/lib/scan";
import { useCatalog } from "@/lib/catalog";
import { useCart } from "@/lib/cart";
import { isScanPipelineOn } from "@/lib/config";
import { PageHero } from "@/components/Section";
import { Icon } from "@/components/Icon";
import { ScanLivePreview } from "@/components/ScanLivePreview";
import { ModelViewer } from "@/components/ModelViewer";
import { PrintQuote } from "@/components/PrintQuote";
import Link from "next/link";

async function askMotionPermission() {
  const D = (typeof DeviceOrientationEvent !== "undefined" ? DeviceOrientationEvent : null) as unknown as { requestPermission?: () => Promise<string> } | null;
  if (D?.requestPermission) { try { await D.requestPermission(); } catch {} }
}

type Stage = "intro" | "capture" | "processing" | "result";
const BINS = 36; // 10° each

export default function ScanPage() {
  const { t } = useLang();
  const [stage, setStage] = useState<Stage>("intro");
  const [frames, setFrames] = useState<Blob[]>([]);
  const [result, setResult] = useState<PipelineResult | null>(null);

  return (
    <>
      <PageHero title={t("امسح من تلفونك", "Scan From Your Phone")}
        sub={t("افتح الكاميرا داخل الموقع، لف حول الغرض 360°، وشوف المجسم يتكوّن مباشرة. الباقي علينا وبشكل تلقائي.", "Open the camera right here, walk 360° around the object and watch the 3D mesh build live. The rest is automatic.")}>
        <Steps stage={stage} />
      </PageHero>
      <div className="mx-auto max-w-7xl px-4 py-8">
        {stage === "intro" && <Intro onStart={() => { askMotionPermission(); setStage("capture"); }} onFiles={(f) => { setFrames(f); setStage("processing"); }} />}
        {stage === "capture" && <Capture onCancel={() => setStage("intro")} onUpload={(f) => { setFrames(f); setStage("processing"); }} />}
        {stage === "processing" && <Processing frames={frames} onDone={(r) => { setResult(r); setStage("result"); }} />}
        {stage === "result" && result && <Result result={result} onRescan={() => { setResult(null); setFrames([]); setStage("capture"); }} />}
      </div>
    </>
  );
}

function Steps({ stage }: { stage: Stage }) {
  const { t } = useLang();
  const all: [Stage, string][] = [["intro", t("ابدأ", "Start")], ["capture", t("امسح 360°", "Scan 360°")], ["processing", t("معالجة تلقائية", "Auto processing")], ["result", t("معاينة وطباعة", "Preview & print")]];
  const idx = all.findIndex(([s]) => s === stage);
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

function Intro({ onStart, onFiles }: { onStart: () => void; onFiles: (f: Blob[]) => void }) {
  const { t } = useLang();
  const tips = [
    ["sparkle", t("إضاءة جيدة بدون ظلال قوية", "Good, even light, no harsh shadows")],
    ["refresh", t("لف حول الغرض ببطء دورة كاملة", "Walk slowly around the object, one full circle")],
    ["eye", t("خلي الغرض بنص الشاشة دايماً", "Keep the object centred on screen")],
    ["layers", t("دورة ثانية من فوق للتفاصيل", "Second lap from above for detail")],
  ];
  return (
    <div className="grid items-center gap-8 lg:grid-cols-2">
      <div className="relative grid aspect-square max-h-[460px] place-items-center overflow-hidden rounded-[2rem] border border-line bg-gradient-to-b from-[#161a4a] to-[#0b0d27]">
        <ScanLivePreview bins={Array(BINS).fill(true)} className="absolute inset-0" />
        <span className="chip absolute top-4 start-4 bg-emerald-500/15 text-emerald-300"><span className="h-2 w-2 rounded-full bg-emerald-400" />{t("يعمل", "Working")}</span>
      </div>
      <div>
        <ul className="space-y-3">
          {tips.map(([i, s]) => (
            <li key={s} className="flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 font-semibold">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/5 text-cyan"><Icon name={i} /></span>{s}
            </li>
          ))}
        </ul>
        <div className="mt-6 flex flex-wrap gap-3">
          <button onClick={onStart} className="btn btn-primary text-lg"><Icon name="camera" />{t("افتح الكاميرا وابدأ", "Open camera & start")}</button>
          <label className="btn btn-ghost cursor-pointer">
            <Icon name="upload" />{t("أو ارفع صور / فيديو", "Or upload photos / video")}
            <input type="file" accept="image/*,video/*" multiple className="sr-only" onChange={(e) => e.target.files?.length && onFiles(Array.from(e.target.files))} />
          </label>
        </div>
        <p className="mt-4 text-sm text-muted">{t("المعاينة مجانية. بتدفع بس إذا قررت تطبع.", "Preview is free. You only pay if you decide to print.")}</p>
      </div>
    </div>
  );
}

function Capture({ onCancel, onUpload }: { onCancel: () => void; onUpload: (f: Blob[]) => void }) {
  const { t } = useLang();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [cam, setCam] = useState<"starting" | "on" | "denied">("starting");
  const [bins, setBins] = useState<boolean[]>(() => Array(BINS).fill(false));
  const [hint, setHint] = useState<{ ar: string; en: string } | null>(null);
  const framesRef = useRef<Blob[]>([]);
  const [frameCount, setFrameCount] = useState(0);
  const lastAlpha = useRef<{ a: number; t: number } | null>(null);
  const usingSensor = useRef(false);
  const binsRef = useRef(bins); binsRef.current = bins;

  const grab = useCallback(() => {
    const v = video.current;
    if (!v || !v.videoWidth) return { dark: false };
    canvas.current ??= document.createElement("canvas");
    const c = canvas.current; c.width = 640; c.height = Math.round((640 * v.videoHeight) / v.videoWidth);
    const ctx = c.getContext("2d")!; ctx.drawImage(v, 0, 0, c.width, c.height);
    const d = ctx.getImageData(c.width / 2 - 40, c.height / 2 - 40, 80, 80).data;
    let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
    c.toBlob((b) => { if (b) { framesRef.current.push(b); setFrameCount(framesRef.current.length); } }, "image/jpeg", 0.85);
    return { dark: sum / (d.length / 4) / 3 < 45 };
  }, []);

  const mark = useCallback((bin: number) => {
    if (binsRef.current[bin]) return;
    setBins((b) => { const n = [...b]; n[bin] = true; return n; });
    const { dark } = grab();
    if (dark) setHint({ ar: "المكان معتم، زيد الإضاءة", en: "Too dark, add more light" });
  }, [grab]);

  // camera
  useEffect(() => {
    let stream: MediaStream | null = null;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 } }, audio: false });
        if (video.current) { video.current.srcObject = stream; await video.current.play().catch(() => {}); }
        setCam("on");
      } catch { setCam("denied"); }
    })();
    return () => stream?.getTracks().forEach((tr) => tr.stop());
  }, []);

  // motion sensor -> 360° coverage + "go slow"
  useEffect(() => {
    const onOri = (e: DeviceOrientationEvent) => {
      if (e.alpha == null) return;
      usingSensor.current = true;
      const now = performance.now();
      const prev = lastAlpha.current;
      if (prev) {
        let da = Math.abs(e.alpha - prev.a); if (da > 180) da = 360 - da;
        const speed = (da / (now - prev.t)) * 1000;
        if (speed > 45) setHint({ ar: "على مهلك، امشِ أبطأ", en: "Go slow" });
      }
      lastAlpha.current = { a: e.alpha, t: now };
      mark(Math.floor(((e.alpha % 360) / 360) * BINS));
    };
    window.addEventListener("deviceorientation", onOri);
    return () => window.removeEventListener("deviceorientation", onOri);
  }, [mark]);

  // no sensor (desktop / permission): simulate walking at a steady pace
  useEffect(() => {
    if (cam === "starting") return;
    let i = 0;
    const id = setInterval(() => {
      if (usingSensor.current) return;
      const next = binsRef.current.findIndex((b) => !b);
      if (next === -1) return clearInterval(id);
      mark(next); i++;
      const cycle = [
        null, null, { ar: "قرّب شوي", en: "Move closer" }, null, null, { ar: "على مهلك، امشِ أبطأ", en: "Go slow" },
        null, null, { ar: "بعّد شوي", en: "Move further" }, null, { ar: "ممتاز، كمّل", en: "Great, keep going" },
      ];
      const h = cycle[i % cycle.length]; if (h) setHint(h);
    }, 550);
    return () => clearInterval(id);
  }, [cam, mark]);

  useEffect(() => {
    if (cam !== "on") return;
    const id = setInterval(() => { if (framesRef.current.length < 120 && !binsRef.current.every(Boolean)) grab(); }, 700);
    return () => clearInterval(id);
  }, [cam, grab]);

  useEffect(() => { if (!hint) return; const id = setTimeout(() => setHint(null), 2200); return () => clearTimeout(id); }, [hint]);

  const pct = Math.round((bins.filter(Boolean).length / BINS) * 100);
  const ready = pct >= 100;


  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <div className="relative mx-auto aspect-[3/4] w-full max-w-[520px] overflow-hidden rounded-[2rem] border border-line bg-black lg:max-w-none lg:aspect-[4/3]">
        <video ref={video} playsInline muted className="absolute inset-0 h-full w-full object-cover" onClick={askMotionPermission} />
        {cam !== "on" && (
          <div className="absolute inset-0 grid place-items-center bg-gradient-to-b from-[#161a4a] to-[#0b0d27] p-6 text-center">
            <div>
              <Icon name="camera" className="mx-auto h-10 w-10 text-muted" />
              <p className="mt-2 font-bold">{cam === "starting" ? t("جاري فتح الكاميرا…", "Opening camera…") : t("الكاميرا غير متاحة هنا: منعرض مسح تجريبي", "Camera not available here: showing a demo scan")}</p>
              {cam === "denied" && <p className="mt-1 text-sm text-muted">{t("افتح الموقع من تلفونك واسمح بالكاميرا للمسح الحقيقي", "Open the site on your phone and allow the camera for a real scan")}</p>}
            </div>
          </div>
        )}
        {/* framing guide */}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full text-white/80" fill="none" stroke="currentColor" strokeWidth=".8">
          <path d="M20 30V22h8M72 22h8v8M80 70v8h-8M28 78h-8v-8" />
        </svg>
        <span className="pointer-events-none absolute inset-x-[20%] top-1/2 h-0.5 bg-cyan shadow-[0_0_14px_3px_#22d3ee] scanline" />
        {/* guidance */}
        <div className="absolute inset-x-0 top-4 flex justify-center px-4">
          <span className={`rounded-full px-5 py-2 text-lg font-black shadow-lg transition ${hint ? "bg-white text-space" : "bg-black/50 text-white"}`}>
            {hint ? t(hint.ar, hint.en) : ready ? t("اكتمل المسح ✓", "Scan complete ✓") : t("لف حول الغرض ببطء", "Walk slowly around the object")}
          </span>
        </div>
        {/* progress ring */}
        <div className="absolute bottom-4 start-4 grid h-24 w-24 place-items-center rounded-full bg-black/55 backdrop-blur">
          <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
            <circle cx="18" cy="18" r="15.5" fill="none" stroke="#ffffff22" strokeWidth="3" />
            <circle cx="18" cy="18" r="15.5" fill="none" stroke="url(#pg)" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${pct * 0.974} 100`} />
            <defs><linearGradient id="pg"><stop offset="0" stopColor="#22d3ee" /><stop offset="1" stopColor="#a855f7" /></linearGradient></defs>
          </svg>
          <span className="text-xl font-black" dir="ltr">{pct}%</span>
        </div>
        {ready && (
          <button onClick={() => onUpload(framesRef.current)} className="btn btn-primary absolute top-20 inset-x-6 text-lg shadow-2xl lg:hidden">
            <Icon name="upload" />{t("ارفع المسح", "Upload")}
          </button>
        )}
        {/* live mesh */}
        <div className="absolute bottom-4 end-4 h-36 w-28 overflow-hidden rounded-2xl border border-white/20 bg-black/55 backdrop-blur sm:h-44 sm:w-36">
          <ScanLivePreview bins={bins} className="absolute inset-0" />
          <span className="absolute inset-x-0 bottom-1 text-center text-[11px] font-bold">{t("معاينة 3D مباشرة", "Live 3D mesh")}</span>
        </div>
      </div>

      <div className="space-y-4">
        <div className="rounded-3xl border border-line bg-card p-5">
          <div className="mb-2 flex justify-between font-bold"><span>{t("تغطية 360°", "360° coverage")}</span><span dir="ltr">{pct}%</span></div>
          <div className="grid grid-cols-12 gap-1">
            {bins.map((b, i) => <span key={i} className={`h-3 rounded ${b ? "grad" : "bg-white/10"}`} />)}
          </div>
          <p className="mt-3 text-sm text-muted">{t(`تم التقاط ${frameCount} لقطة`, `${frameCount} frames captured`)}</p>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center text-sm font-bold">
          {[["على مهلك", "Go slow"], ["قرّب", "Move closer"], ["بعّد", "Move further"]].map(([a, e]) => (
            <span key={e} className={`rounded-2xl border px-2 py-3 ${hint?.en === e ? "border-cyan bg-cyan/15 text-cyan" : "border-line bg-white/5 text-muted"}`}>{t(a, e)}</span>
          ))}
        </div>
        <button disabled={!ready} onClick={() => onUpload(framesRef.current)} className="btn btn-primary w-full text-lg">
          <Icon name="upload" />{t("ارفع المسح", "Upload")}
        </button>
        <button onClick={onCancel} className="btn btn-ghost w-full">{t("إلغاء", "Cancel")}</button>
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
  const [dialog, setDialog] = useState(result.holes > 0);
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
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="overflow-hidden rounded-3xl border border-line bg-gradient-to-b from-[#161a4a] to-[#0b0d27]">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <b>{t("معاينة مجانية", "Free preview")}</b>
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
              <button className="btn btn-ghost w-full justify-between" onClick={() => download(stlBlob(geo), "3dplanet-scan-high.stl")}>
                <span className="flex items-center gap-2"><Icon name="download" />{t("STL عالي الدقة للطباعة", "High STL for printing")}</span><span className="text-sm text-muted" dir="ltr">200K tris</span>
              </button>
              <button className="btn btn-ghost w-full justify-between" onClick={() => download(stlBlob(result.light), "3dplanet-scan-preview.stl")}>
                <span className="flex items-center gap-2"><Icon name="download" />{t("ملف خفيف لمعاينة التلفون", "Light file for phone preview")}</span><span className="text-sm text-muted" dir="ltr">~6K tris</span>
              </button>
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
