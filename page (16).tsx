"use client";
import Link from "next/link";
import { useState } from "react";
import * as THREE from "three";
import { useLang } from "@/lib/i18n";
import { QUALITY, deliveryZones } from "@/lib/data";
import { useCatalog } from "@/lib/catalog";
import { whatsappLink } from "@/lib/config";
import { PageHero, Section } from "@/components/Section";
import { PrintQuote } from "@/components/PrintQuote";
import { Icon } from "@/components/Icon";

type Loaded = { geo: THREE.BufferGeometry; name: string } | { manual: "step" | "photo"; name: string } | null;

async function parseModel(file: File): Promise<Loaded> {
  const ext = file.name.split(".").pop()!.toLowerCase();
  const buf = await file.arrayBuffer();
  if (ext === "stl") {
    const { STLLoader } = await import("three/examples/jsm/loaders/STLLoader.js");
    return { geo: new STLLoader().parse(buf), name: file.name };
  }
  if (ext === "obj") {
    const { OBJLoader } = await import("three/examples/jsm/loaders/OBJLoader.js");
    return { geo: mergeObject(new OBJLoader().parse(new TextDecoder().decode(buf)), false), name: file.name };
  }
  if (ext === "3mf") {
    const { ThreeMFLoader } = await import("three/examples/jsm/loaders/3MFLoader.js");
    return { geo: mergeObject(new ThreeMFLoader().parse(buf), true), name: file.name };
  }
  if (ext === "step" || ext === "stp") return { manual: "step", name: file.name };
  if (/^image\//.test(file.type)) return { manual: "photo", name: file.name };
  throw new Error("unsupported");
}

/** Bakes all meshes into one non-indexed, Z-up geometry in mm. */
function mergeObject(obj: THREE.Object3D, zUp: boolean) {
  obj.updateMatrixWorld(true);
  const parts: number[] = [];
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld);
    parts.push(...(g.getAttribute("position").array as Float32Array));
  });
  const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(parts, 3));
  if (!zUp) g.rotateX(Math.PI / 2); // OBJ is usually Y-up
  return g;
}

export default function PrintPage() {
  const { t, p, aed } = useLang();
  const { settings } = useCatalog();
  const dz = settings.delivery;
  const [model, setModel] = useState<Loaded>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [added, setAdded] = useState(false);

  async function onFile(f?: File) {
    if (!f) return;
    setErr(""); setBusy(true); setAdded(false);
    try { setModel(await parseModel(f)); }
    catch { setErr(t("ما قدرنا نقرأ الملف. جرّب STL أو 3MF أو OBJ.", "We couldn't read that file. Try STL, 3MF or OBJ.")); }
    setBusy(false);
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
            onDrop={(e) => { e.preventDefault(); setDrag(false); onFile(e.dataTransfer.files[0]); }}
            className={`flex cursor-pointer flex-col items-center rounded-3xl border-2 border-dashed p-10 text-center transition ${drag ? "border-cyan bg-cyan/10" : "border-line bg-card hover:border-violet"}`}>
            <span className="grid h-16 w-16 place-items-center rounded-2xl grad"><Icon name="upload" className="h-8 w-8 text-white" /></span>
            <span className="mt-4 text-xl font-black">{busy ? t("جاري التحليل…", "Analysing…") : t("اسحب ملفك هنا أو اضغط للاختيار", "Drop your file here or tap to choose")}</span>
            <span className="mt-1 text-muted">OBJ, 3MF, STEP, STL {t("أو صورة", "or a photo")}</span>
            <input type="file" className="sr-only" accept=".stl,.obj,.3mf,.step,.stp,image/*" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
        ) : (
          <>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-black">{t("السعر الفوري", "Instant price")}</h2>
              <button className="btn btn-ghost !min-h-10 text-sm" onClick={() => setModel(null)}><Icon name="refresh" className="h-4 w-4" />{t("ملف آخر", "Another file")}</button>
            </div>
            <PrintQuote geometry={model.geo} fileName={model.name} onAdded={() => setAdded(true)} />
            {added && <p className="mt-3 font-bold text-emerald-300">{t("انضاف للسلة ✓", "Added to cart ✓")} <Link href="/cart" className="underline">{t("ادفع الآن", "Pay now")}</Link></p>}
          </>
        )}
        {err && <p className="mt-3 font-bold text-amber-300">{err}</p>}
        {model && "manual" in model && (
          <div className="mt-4 rounded-3xl border border-line bg-card p-5">
            <b>{model.manual === "step" ? t("ملف STEP وصل", "STEP file received") : t("صورة وصلت", "Photo received")}: <bdi>{model.name}</bdi></b>
            <p className="mt-1 text-muted">{model.manual === "step"
              ? t("ملفات STEP بتحتاج تحويل من مهندسنا. ابعتلنا الملف على واتساب ومنرجعلك بالسعر خلال ساعة.", "STEP files need conversion by our engineer. Send it on WhatsApp and we'll reply with the price within an hour.")
              : t("من الصورة منصمملك الموديل (خدمة تصميم 3D)، أو جرّب تحويل الصورة لليثوفين مباشرة.", "We can model it from your photo (3D design service), or turn the photo into a lithophane right now.")}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a className="btn btn-primary" target="_blank" rel="noreferrer" href={whatsappLink(t(`مرحبا، بدي سعر لطباعة ${model.name}`, `Hi, I'd like a price to print ${model.name}`))}><Icon name="whatsapp" />WhatsApp</a>
              {model.manual === "photo" && <Link href="/ai-image-to-3d" className="btn btn-ghost"><Icon name="image" />{t("صورة إلى 3D", "AI Image to 3D")}</Link>}
            </div>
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
function Policy({ icon, title, text }: { icon: string; title: string; text: string }) {
  return (
    <div className="rounded-3xl border border-line bg-card p-5">
      <Icon name={icon} className="h-6 w-6 text-violet" />
      <h3 className="mt-2 font-black">{title}</h3><p className="mt-1 text-sm text-muted">{text}</p>
    </div>
  );
}
