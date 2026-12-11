"use client";
import { useEffect, useState } from "react";
import { useLang } from "@/lib/i18n";
import { baseColors, textColors, QUALITY } from "@/lib/data";
import { useCatalog, pname } from "@/lib/catalog";
import { CATEGORY_ART } from "./ProductCard";
import { useCart } from "@/lib/cart";
import { ProductArt } from "./Art";
import { Icon } from "./Icon";

/** Colour option for ALL name products. Two Colors is ON by default (45 -> 65 AED). */
export function NameConfigurator() {
  const { t, p, aed, lang } = useLang();
  const { add } = useCart();
  const { products } = useCatalog();
  const nameProducts = products.filter((x) => x.visible && x.price_two != null);
  const [prod, setProd] = useState("planet-keychain");
  useEffect(() => { const h = location.hash.slice(1); if (h) setProd(h); }, []);
  const [name, setName] = useState("");
  const [two, setTwo] = useState(true);
  const [c1, setC1] = useState(1);
  const [c2, setC2] = useState(1);
  const [added, setAdded] = useState(false);
  const item = nameProducts.find((x) => x.id === prod) ?? nameProducts[0];
  if (!item) return null;
  const single = item.price_single, double = item.price_two ?? item.price_single;
  const price = two ? double : single;
  const art = item.art ?? CATEGORY_ART[item.category];
  const base = baseColors[c1];
  const text = two ? textColors[c2] : base;
  const shown = name.trim() || t("اسمك", "NAME");

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="relative grid min-h-[320px] place-items-center overflow-hidden rounded-3xl border border-line bg-gradient-to-b from-[#1c2060] to-[#0b0d27] p-6">
        {art
          ? <ProductArt art={art} name={shown} base={base.hex} text={two ? text.hex : shade(base.hex)} className="h-72 w-72 drop-shadow-[0_20px_40px_#0008] transition-all" />
          : (
            <div className="relative h-72 w-72 overflow-hidden rounded-2xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {item.images[0] && <img src={item.images[0]} alt="" className="h-full w-full object-cover" />}
              <span className="absolute inset-x-0 bottom-6 mx-auto w-fit rounded-xl px-4 py-1 text-3xl font-black" style={{ background: base.hex, color: two ? text.hex : shade(base.hex) }}>{shown}</span>
            </div>
          )}
        <span className="chip absolute top-4 start-4 bg-black/40">{t("معاينة مباشرة", "Live preview")}</span>
      </div>
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {nameProducts.map((n) => (
            <button key={n.id} onClick={() => setProd(n.id)} className={`min-h-12 rounded-xl border px-2 text-sm font-bold ${item.id === n.id ? "border-violet bg-violet/20" : "border-line bg-white/5 text-muted"}`}>{pname(n, lang)}</button>
          ))}
        </div>
        <label className="block">
          <span className="mb-1 block font-bold">{t("الاسم", "Name")}</span>
          <input className="input" maxLength={12} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("اكتب الاسم (حتى 12 حرف)", "Type the name (up to 12 letters)")} />
        </label>

        <fieldset>
          <legend className="mb-2 font-bold">{t("نمط الألوان", "Color Style")}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            <button onClick={() => setTwo(false)} className={`rounded-2xl border p-3 text-start ${!two ? "border-violet bg-violet/15" : "border-line bg-white/5"}`}>
              <b>{t("لون واحد", "Single Color")}</b> · {aed(single)}
              <span className="block text-xs text-muted">{t("القاعدة والنص بنفس اللون", "Base and text same color")}</span>
            </button>
            <button onClick={() => setTwo(true)} className={`rounded-2xl border p-3 text-start ${two ? "border-violet bg-violet/15" : "border-line bg-white/5"}`}>
              <b>{t("لونين", "Two Colors")}</b> <span className="chip bg-gold text-black">Premium</span> · {aed(double)}
              <span className="block text-xs text-muted">+{aed(double - single)}</span>
            </button>
          </div>
        </fieldset>

        <Swatches label={t("اللون 1 - القاعدة", "Color 1 - Base")} list={baseColors} value={c1} onChange={setC1} />
        {two && <Swatches label={t("اللون 2 - النص", "Color 2 - Text")} list={textColors} value={c2} onChange={setC2} />}
        {two && <p className="flex gap-2 text-sm text-amber-200"><Icon name="clock" className="h-4 w-4 shrink-0" />{t("اللونين بياخدوا وقت أكثر وتبديل فلامنت.", "Two Colors takes more time + filament change.")}</p>}

        <div className="flex items-end justify-between rounded-3xl border border-violet/50 bg-card p-5">
          <div>
            <div className="text-sm text-muted">{t("شامل الضريبة", "Incl. VAT")} · {p(QUALITY)}</div>
            <div className="text-3xl font-black transition-all">{aed(price)}</div>
          </div>
          <button disabled={!name.trim()} className="btn btn-primary"
            onClick={() => {
              add({ kind: "name", name: { ar: `${pname(item, "ar")}: ${name}`, en: `${pname(item, "en")}: ${name}` }, price,
                details: [two
                  ? { ar: `لونين · القاعدة ${base.name.ar} · النص ${text.name.ar}`, en: `Two colors · Base ${base.name.en} · Text ${text.name.en}` }
                  : { ar: `لون واحد · ${base.name.ar}`, en: `Single color · ${base.name.en}` }] });
              setAdded(true);
            }}>
            <Icon name="cart" />{t("أضف للسلة", "Add to cart")}
          </button>
        </div>
        {added && <p className="font-bold text-emerald-300">{t("انضاف للسلة ✓", "Added to cart ✓")}</p>}
      </div>
    </div>
  );
}

function Swatches({ label, list, value, onChange }: { label: string; list: { name: { ar: string; en: string }; hex: string }[]; value: number; onChange: (i: number) => void }) {
  const { p } = useLang();
  return (
    <div>
      <div className="mb-2 font-bold">{label}: <span className="text-muted">{p(list[value].name)}</span></div>
      <div className="flex flex-wrap gap-2">
        {list.map((c, i) => (
          <button key={c.hex} onClick={() => onChange(i)} title={p(c.name)} aria-label={p(c.name)}
            className={`h-11 w-11 rounded-full border-2 transition ${i === value ? "scale-110 border-white ring-2 ring-violet" : "border-white/20"}`} style={{ background: c.hex }} />
        ))}
      </div>
    </div>
  );
}
// single colour: text is the same filament, shown slightly darker so the relief reads
function shade(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.round(v * 0.72));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, "0")).join("")}`;
}
