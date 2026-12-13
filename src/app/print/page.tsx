"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { photosTo3D, useAIReady, sendToLithophane, type AIStatus } from "@/lib/scan3d";
import { go } from "@/components/PreviewNav";
import * as THREE from "three";
import { useLang } from "@/lib/i18n";
import { QUALITY, deliveryZones } from "@/lib/data";
import { useCatalog } from "@/lib/catalog";
import { whatsappLink } from "@/lib/config";
import { PageHero, Section } from "@/components/Section";
import { PrintQuote } from "@/components/PrintQuote";
import { Icon } from "@/components/Icon";
import { processUpload, toGeometry, PROCESS_STEPS, MAX_MB, type MeshReport } from "@/lib/meshtools";
import { MeshReportCard } from "@/components/MeshReportCard";
import { download } from "@/lib/scan";
import { LITHO_SHAPES, type LithoShape } from "@/components/LithoPreview3D";

const MAX_UPLOAD_MB = 500;

type Loaded =
  | { geo: THREE.BufferGeometry; name: string; stl: Blob; report: MeshReport; photo?: File }
  | { manual: "step" | "photo"; name: string; file?: File }
  | null;

export default function PrintPage() {
  const { t, p, aed } = useLang();
  const { settings } = useCatalog();
  const dz = settings.delivery;
  const [model, setModel] = useState<Loaded>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [added, setAdded] = useState(false);

  const [step, setStep] = useState(-1);
  const [uploadId, setUploadId] = useState(0);
  const current = useRef(0);

  async function onFile(f?: File) {
    if (!f) return;
    const id = ++current.current; setUploadId(id);
    setErr(""); setBusy(true); setAdded(false); setModel(null); setStep(0);
    if (f.size > MAX_UPLOAD_MB * 1048576) {
      setErr(t(`الملف أكبر من ${MAX_UPLOAD_MB} ميغا. ابعته على واتساب أو رابط تحميل.`, `File is over ${MAX_UPLOAD_MB} MB. Send it on WhatsApp or as a download link.`));
      setBusy(false); setStep(-1); return;
    }
    try {
      const r = await processUpload(f, setStep);
      if (id !== current.current) return; // a newer file was chosen meanwhile
      if (r.kind === "mesh") setModel({ geo: toGeometry(r.mesh), name: f.name, stl: r.stl, report: r.report });
      else setModel({ manual: r.kind, name: f.name, file: f });
    } catch (e) {
      console.error(e);
      setErr(t("ما قدرنا نقرأ الملف. جرّب STL أو 3MF أو OBJ.", "We couldn't read that file. Try STL, 3MF or OBJ."));
    }
    setBusy(false); setStep(-1);
  }

  return (
    <>
      <PageHero title={t("طباعة 3D", "3D Printing")} sub={t("ارفع ملفك، ومنحسب الوزن والوقت والسعر فوراً بنفس منطق Bambu Studio. دفع كامل مقدماً وتتبع مباشر للطباعة.", "Upload your file and we calculate weight, time and price instantly using Bambu Studio logic. Full payment upfront, then live print tracking.")}>
        <div className="mt-5 flex flex-wrap gap-2 text-sm">
          <span className="chip grad text-white"><Icon name="lock" className="h-3.5 w-3.5" />{t("جودة واحدة فقط", "One quality only")}: {p(QUALITY)}</span>
          <span className="chip bg-white/5">OBJ · 3MF · STEP · STL · {t("صورة", "Photo")}</span>
        </div>
      </PageHero>

      <div className="mx-auto max-w-7xl px-4 py-8">
        {!model || "manual" in model ? (
          <label onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); if (!busy) onFile(e.dataTransfer.files[0]); }}
            className={`flex cursor-pointer flex-col items-center rounded-3xl border-2 border-dashed p-10 text-center transition ${drag ? "border-cyan bg-cyan/10" : "border-line bg-card hover:border-violet"}`}>
            <span className="grid h-16 w-16 place-items-center rounded-2xl grad"><Icon name="upload" className="h-8 w-8 text-white" /></span>
            <span className="mt-4 text-xl font-black">{busy ? t("جاري التحليل…", "Analysing…") : t("اسحب ملفك هنا أو اضغط للاختيار", "Drop your file here or tap to choose")}</span>
            <span className="mt-1 text-muted">OBJ, 3MF, STEP, STL {t("أو صورة", "or a photo")} · {t("من التلفون أو الكمبيوتر", "from phone or computer")}</span>
            <span className="mt-1 text-xs text-muted">{t(`حتى ${MAX_UPLOAD_MB} ميغا · منصلح الـ Mesh ومنضغطه لأقل من ${MAX_MB} ميغا تلقائياً`, `Up to ${MAX_UPLOAD_MB} MB · we repair the mesh and compress it below ${MAX_MB} MB automatically`)}</span>
            {busy && (
              <ol className="mt-5 w-full max-w-sm space-y-1.5 text-start text-sm">
                {PROCESS_STEPS.map((s, i) => (
                  <li key={s.en} className={`flex items-center gap-2 ${i < step ? "text-emerald-300" : i === step ? "font-bold text-ink" : "text-muted/60"}`}>
                    {i < step ? <Icon name="check" className="h-4 w-4" /> : i === step ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-cyan border-t-transparent" /> : <span className="h-4 w-4 rounded-full border border-line" />}
                    {p(s)}
                  </li>
                ))}
              </ol>
            )}
            <input type="file" className="sr-only" disabled={busy} onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
        ) : (
          <>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-black">{t("السعر الفوري", "Instant price")}</h2>
              <label className="btn btn-ghost !min-h-10 cursor-pointer text-sm"><Icon name="upload" className="h-4 w-4" />{t("ارفع صورة أو ملف تاني", "Upload another photo or file")}
                <input type="file" className="sr-only" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
            </div>
            <MeshReportCard report={model.report} onDownload={() => download(model.stl, model.name.replace(/\.[^.]+$/, "") + "-3dplanet.stl")} />
            <PrintQuote geometry={model.geo} fileName={model.name} onAdded={() => setAdded(true)} side={<LithoSide key={uploadId} photo={model.photo} />} />
            {added && <p className="mt-3 font-bold text-emerald-300">{t("انضاف للسلة ✓", "Added to cart ✓")} <Link href="/cart" className="underline">{t("ادفع الآن", "Pay now")}</Link></p>}
          </>
        )}
        {err && <p className="mt-3 font-bold text-amber-300">{err}</p>}
        {model && "manual" in model && model.manual === "photo" && model.file && (
          <PhotoTo3D key={`${model.file.name}-${model.file.size}-${model.file.lastModified}-${uploadId}`} file={model.file} onModel={(m) => { if (uploadId === current.current) setModel({ ...m, photo: model.file }); }} />
        )}
        {model && "manual" in model && model.manual === "step" && (
          <div className="mt-4 rounded-3xl border border-line bg-card p-5">
            <b>{t("ملف STEP وصل", "STEP file received")}: <bdi>{model.name}</bdi></b>
            <p className="mt-1 text-muted">{t("ملفات STEP بتحتاج تحويل من مهندسنا. ابعتلنا الملف على واتساب ومنرجعلك بالسعر خلال ساعة.", "STEP files need conversion by our engineer. Send it on WhatsApp and we'll reply with the price within an hour.")}</p>
            <a className="btn btn-primary mt-3" target="_blank" rel="noreferrer" href={whatsappLink(t(`مرحبا، بدي سعر لطباعة ${model.name}`, `Hi, I'd like a price to print ${model.name}`))}><Icon name="whatsapp" />WhatsApp</a>
          </div>
        )}
      </div>

      <Section title={t("كيف بتشتغل", "How it works")}>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            ["upload", t("ارفع الملف", "Upload file")], ["scale", t("حساب تلقائي للوزن والوقت", "Auto weight + time")],
            ["card", t("السعر ودفع كامل مقدماً", "Price + full payment upfront")], ["printer", t("نطبع بجودة 0.12 مم", "We print at 0.12mm")],
            ["eye", t("تتبع مباشر من Bambu Cloud", "Live tracking from Bambu Cloud")],
          ].map(([i, s], n) => (
            <li key={s} className="rounded-2xl border border-line bg-card p-4"><Icon name={i} className="h-6 w-6 text-cyan" /><p className="mt-2 font-bold"><span className="text-muted">{n + 1}. </span>{s}</p></li>
          ))}
        </ol>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <Policy icon="refresh" title={t("إعادة طباعة مجانية", "Free reprint")} text={t("إذا الخطأ منّا، منعيد الطباعة مجاناً مرة وحدة. إذا الملف فيه خطأ، منحذرك قبل ما نطبع.", "If the error is ours, we reprint once for free. If your file has an error, we warn you before printing.")} />
          <Policy icon="shield" title={t("تصميمك ملكك 100%", "Your design is 100% yours")} text={t("ما منبيع ولا منعرض تصميمك أبداً بدون إذنك.", "We never resell or show your design without permission.")} />
          <Policy icon="truck" title={t("التوصيل", "Delivery")} text={deliveryZones.map((z) => `${p(z.name).replace(/ ?\((قريباً|Coming Soon)\)/, "")}${dz.zones[z.id].available ? `: ${aed(dz.zones[z.id].fee)}` : ` (${t("قريباً", "Coming Soon")})`}`).join(" · ") + " · " + t(`مجاني فوق ${dz.freeOver} درهم`, `Free over ${dz.freeOver} AED`)} />
        </div>
      </Section>
    </>
  );
}
/** A photo was uploaded: turn it into a 3D model with AI, or into a lithophane. */
function PhotoTo3D({ file, onModel }: { file: File; onModel: (m: { geo: THREE.BufferGeometry; name: string; stl: Blob; report: MeshReport }) => void }) {
  const { t } = useLang();
  const router = useRouter();
  const ai = useAIReady();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState<AIStatus["phase"] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u); }, [file]); // eslint-disable-line react-hooks/set-state-in-effect
  async function convert() {
    setErr(""); setBusy("prepare");
    try {
      const r = await photosTo3D([file], (s) => setBusy(s.phase));
      onModel({ geo: toGeometry(r.mesh), name: file.name.replace(/\.[^.]+$/, "") + "-3d.stl", stl: r.stl, report: r.report });
    } catch (e) {
      setErr((e as Error).message === "daily_limit"
        ? t("وصلت للحد اليومي للتحويلات المجانية. جرّب بكرة أو راسلنا على واتساب.", "You reached today's free conversions. Try tomorrow or message us on WhatsApp.")
        : t("ما قدرنا نحوّل الصورة. جرّب صورة أوضح: الغرض بالنص، خلفية بسيطة، إضاءة جيدة.", "We couldn't convert that photo. Try a clearer one: object centred, plain background, good light.") + ` (${(e as Error).message})`);
    }
    setBusy(null);
  }
  const phase = busy === "queue" || busy === "build" ? t("الذكاء الاصطناعي عم يبني المجسم… (1 إلى 3 دقايق)", "AI is building the model… (1 to 3 minutes)")
    : busy === "download" || busy === "repair" ? t("إصلاح الـ Mesh وضغطه…", "Repairing and compressing the mesh…")
    : t("رفع الصورة…", "Uploading the photo…");
  return (
    <div className="mt-4 rounded-3xl border border-violet/40 bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-4">
        {url && <img src={url} alt="" className="h-28 w-28 rounded-2xl object-cover" />} {/* eslint-disable-line @next/next/no-img-element */}
        <div className="min-w-0 flex-1">
          <b className="text-lg">{t("صورتك وصلت", "Your photo is here")}</b>
          <p className="text-sm text-muted">{t("شو بدك نعمل فيها؟", "What would you like to make from it?")}</p>
        </div>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <button onClick={convert} disabled={ai !== "ready" || !!busy} className="btn btn-primary text-lg disabled:opacity-50">
          {busy ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Icon name="sparkle" />}
          {busy ? t("جاري التحويل…", "Converting…") : t("حوّل لمجسم 3D", "Turn into a 3D model")}
        </button>
        <button onClick={async () => { await sendToLithophane(file); go("/ai-image-to-3d", router.push); }} disabled={!!busy} className="btn btn-ghost text-lg">
          <Icon name="image" />{t("اعمل منها ليثوفين مضيء", "Make a lit lithophane")}
        </button>
      </div>
      {busy && <p className="mt-3 text-sm font-bold text-cyan">{phase}</p>}
      {ai === "off" && <p className="mt-3 text-sm text-amber-200">{t("التحويل لمجسم 3D مش مفعّل على هذا الموقع بعد. الليثوفين شغّال.", "3D conversion is not switched on for this site yet. Lithophane works.")}</p>}
      {err && <p className="mt-3 text-sm font-bold text-amber-200">{err}</p>}
      <a className="mt-3 inline-block text-sm text-muted underline" target="_blank" rel="noreferrer" href={whatsappLink(t("مرحبا، عندي صورة وبدي تصمموا منها مجسم 3D", "Hi, I have a photo and want you to design a 3D model from it"))}>{t("أو نصمملك المجسم يدوياً على واتساب", "Or we design it by hand on WhatsApp")}</a>
    </div>
  );
}

/** Side column next to the model: lithophane options and shapes. */
function LithoSide({ photo }: { photo?: File }) {
  const { t, p, aed } = useLang();
  const { settings } = useCatalog();
  const router = useRouter();
  const [shape, setShape] = useState<LithoShape>("lamp");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!photo) return; const u = URL.createObjectURL(photo); setUrl(u); return () => URL.revokeObjectURL(u); }, [photo]); // eslint-disable-line react-hooks/set-state-in-effect
  async function open() {
    setBusy(true);
    if (photo) await sendToLithophane(photo);
    go(`/ai-image-to-3d?shape=${shape}`, router.push);
  }
  return (
    <div className="rounded-3xl border border-violet/40 bg-card p-5">
      <div className="flex items-center gap-3">
        {url ? <img src={url} alt="" className="h-16 w-16 rounded-2xl object-cover" /> /* eslint-disable-line @next/next/no-img-element */
          : <span className="grid h-16 w-16 place-items-center rounded-2xl grad"><Icon name="image" className="h-7 w-7 text-white" /></span>}
        <div className="min-w-0">
          <h3 className="text-lg font-black">{t("ليثوفين مضيء", "Lit lithophane")}</h3>
          <p className="text-sm text-muted">{photo ? t("نفس صورتك، بتبين لما يضوي عليها النور", "Your same photo, revealed when light shines through") : t("ارفع صورة بالخطوة الجاية", "Upload a photo in the next step")}</p>
        </div>
      </div>
      <label className="mb-2 mt-5 block font-bold">{t("اختار الشكل", "Choose a shape")}</label>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
        {LITHO_SHAPES.map((s) => (
          <button key={s.id} onClick={() => setShape(s.id)}
            className={`min-h-12 rounded-xl border px-1 py-2 text-sm font-bold ${shape === s.id ? "border-violet bg-violet/20" : "border-line bg-white/5 text-muted"}`}>{p(s)}</button>
        ))}
      </div>
      <ul className="mt-4 space-y-1 text-sm text-muted">
        <li>• {shape === "lamp" ? t("مكعب 4 جوانب × 80 مم، كل جانب صورة", "Cube, 4 sides × 80 mm, a photo on each side") : t("صورة وحدة على الشكل", "One photo on the shape")}</li>
        <li>• {t("معاينة مضاءة قبل الدفع", "Lit preview before you pay")}</li>
        <li>• {t("جودة 0.12 مم", "0.12 mm quality")}</li>
      </ul>
      <div className="mt-4 flex items-end justify-between border-t border-line pt-4">
        <div>
          <div className="text-sm text-muted">{t("السعر شامل الضريبة", "Price incl. VAT")}</div>
          <div className="text-2xl font-black">{aed(settings.services.lithophane)}</div>
        </div>
        <button onClick={open} disabled={busy} className="btn btn-primary">
          {busy ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Icon name="image" />}
          {t("صمّم الليثوفين", "Design the lithophane")}
        </button>
      </div>
    </div>
  );
}

function Policy({ icon, title, text }: { icon: string; title: string; text: string }) {
  return (
    <div className="rounded-3xl border border-line bg-card p-5">
      <Icon name={icon} className="h-6 w-6 text-violet" />
      <h3 className="mt-2 font-black">{title}</h3><p className="mt-1 text-sm text-muted">{text}</p>
    </div>
  );
}
