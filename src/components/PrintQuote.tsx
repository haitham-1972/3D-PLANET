"use client";
import { useMemo, useState, type ReactNode } from "react";
import type * as THREE from "three";
import { useLang } from "@/lib/i18n";
import { filaments, QUALITY } from "@/lib/data";
import { estimate, fmtHours, meshStats } from "@/lib/slicer";
import { useCart } from "@/lib/cart";
import { Icon } from "./Icon";
import { ModelViewer } from "./ModelViewer";
import { useCatalog } from "@/lib/catalog";

/** Live weight / time / price for a mesh. Quality is fixed: High 0.12mm. */
/** With `side`, the print options sit under the viewer and `side` gets its own column. */
export function PrintQuote({ geometry, fileName, onAdded, side }: { geometry: THREE.BufferGeometry; fileName: string; onAdded?: () => void; side?: ReactNode }) {
  const { t, p, aed, lang } = useLang();
  const { add } = useCart();
  const { settings } = useCatalog();
  const [mat, setMat] = useState(filaments[0].id);
  const [col, setCol] = useState(0);
  const [qty, setQty] = useState(1);
  const [scale, setScale] = useState(100);
  const f = filaments.find((x) => x.id === mat)!;
  const color = f.colors[Math.min(col, f.colors.length - 1)];

  const stats = useMemo(() => meshStats(geometry), [geometry]);
  const k = scale / 100;
  const scaled = { ...stats, volume: stats.volume * k ** 3, area: stats.area * k ** 2, size: stats.size.clone().multiplyScalar(k) };
  const est = estimate(scaled, f.density, settings.filaments[f.id]?.price ?? f.price, settings.rates);
  const tooBig = scaled.size.x > 256 || scaled.size.y > 256 || scaled.size.z > 256;

  const viewer = (
      <div className="overflow-hidden rounded-3xl border border-line bg-gradient-to-b from-[#161a4a] to-[#0b0d27]">
        <ModelViewer geometry={geometry} color={color.hex} className="h-[340px] sm:h-[420px]" />
        <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-line px-5 py-3 text-sm text-muted">
          <span dir="ltr">{fileName}</span>
          <span dir="ltr">{scaled.size.x.toFixed(0)} × {scaled.size.y.toFixed(0)} × {scaled.size.z.toFixed(0)} mm</span>
          <span>{stats.triangles.toLocaleString("en-US")} {t("مثلث", "triangles")}</span>
        </div>
      </div>
  );
  const options = (
      <div className={side ? "space-y-5 rounded-3xl border border-line bg-card p-5" : "space-y-5"}>
        {stats.openEdges > 0 && (
          <div className="flex gap-3 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-amber-100">
            <Icon name="warn" className="h-6 w-6 shrink-0 text-amber-300" />
            <div>
              <b>{t("تنبيه: الملف فيه أخطاء", "Warning: your file has errors")}</b>
              <p className="text-sm">{t(`وجدنا ${stats.openEdges} حافة مفتوحة (فتحات). منصلحها تلقائياً قبل الطباعة، ومنتواصل معك قبل ما نبدأ.`, `We found ${stats.openEdges} open edges (holes). We auto-repair before printing and will contact you before we start.`)}</p>
            </div>
          </div>
        )}
        <div>
          <label className="mb-2 block font-bold">{t("المادة", "Material")}</label>
          <div className="grid grid-cols-3 gap-2">
            {filaments.map((x) => (
              <button key={x.id} onClick={() => { setMat(x.id); setCol(0); }} disabled={settings.filaments[x.id]?.available === false}
                className={`rounded-xl border px-2 py-2.5 text-sm font-bold disabled:opacity-40 ${mat === x.id ? "border-violet bg-violet/20" : "border-line bg-white/5"}`}>{x.name}</button>
            ))}
          </div>
        </div>
        <div>
          <label className="mb-2 block font-bold">{t("اللون", "Colour")}: <span className="text-muted">{p(color.name)}</span></label>
          <div className="flex flex-wrap gap-2">
            {f.colors.map((c, i) => (
              <button key={c.hex} onClick={() => setCol(i)} aria-label={p(c.name)} title={p(c.name)}
                className={`h-10 w-10 rounded-full border-2 ${i === col ? "border-white ring-2 ring-violet" : "border-white/20"}`} style={{ background: c.hex }} />
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-2 block font-bold">{t("الحجم", "Scale")} %</label>
            <input type="number" min={10} max={400} value={scale} onChange={(e) => setScale(Math.max(10, Math.min(400, +e.target.value || 100)))} className="input" />
          </div>
          <div>
            <label className="mb-2 block font-bold">{t("الكمية", "Quantity")}</label>
            <input type="number" min={1} max={50} value={qty} onChange={(e) => setQty(Math.max(1, +e.target.value || 1))} className="input" />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-line bg-white/5 px-4 py-3">
          <span className="font-bold">{t("الجودة", "Quality")}</span>
          <span className="chip grad text-white"><Icon name="lock" className="h-3.5 w-3.5" />{p(QUALITY)}</span>
        </div>

        <div className="rounded-3xl border border-violet/50 bg-card p-5">
          <div className="grid grid-cols-3 gap-3 text-center">
            <Stat icon="scale" label={t("الوزن", "Weight")} value={`${est.grams} g`} />
            <Stat icon="clock" label={t("الوقت", "Time")} value={fmtHours(est.hours, lang)} />
            <Stat icon="layers" label={t("الطبقات", "Layers")} value={est.layers.toLocaleString("en-US")} />
          </div>
          <div className="mt-4 flex items-end justify-between border-t border-line pt-4">
            <div>
              <div className="text-sm text-muted">{t("السعر شامل الضريبة", "Price incl. VAT")}</div>
              <div className="text-3xl font-black">{aed(est.price * qty)}</div>
            </div>
            <button disabled={tooBig} className="btn btn-primary"
              onClick={() => {
                add({ kind: "print", name: { ar: `طباعة 3D: ${fileName}`, en: `3D print: ${fileName}` }, price: est.price, qty,
                  details: [
                    { ar: `${f.name} · ${color.name.ar} · ${est.grams} غ · ${fmtHours(est.hours, "ar")}`, en: `${f.name} · ${color.name.en} · ${est.grams} g · ${fmtHours(est.hours, "en")}` },
                    { ar: `الجودة: ${QUALITY.ar}${scale !== 100 ? ` · الحجم ${scale}%` : ""}`, en: `Quality: ${QUALITY.en}${scale !== 100 ? ` · scale ${scale}%` : ""}` },
                  ] });
                onAdded?.();
              }}>
              <Icon name="cart" />{t("أضف للسلة", "Add to cart")}
            </button>
          </div>
          {tooBig && <p className="mt-2 text-sm text-amber-300">{t("القطعة أكبر من 256 مم: صغّر الحجم أو تواصل معنا لتقسيمها.", "Part is larger than 256 mm: scale it down or contact us to split it.")}</p>}
        </div>
      </div>
  );
  if (side) return (
    <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
      <div className="space-y-5">{viewer}{options}</div>
      <aside className="lg:sticky lg:top-24 lg:self-start">{side}</aside>
    </div>
  );
  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
      {viewer}
      {options}
    </div>
  );
}
function Stat({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/5 p-3">
      <Icon name={icon} className="mx-auto h-5 w-5 text-cyan" />
      <div className="mt-1 text-xs text-muted">{label}</div>
      <div className="font-black whitespace-nowrap" dir="ltr">{value}</div>
    </div>
  );
}
