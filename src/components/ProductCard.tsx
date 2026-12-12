"use client";
import Link from "next/link";
import { useState } from "react";
import { useLang } from "@/lib/i18n";
import { useCart } from "@/lib/cart";
import { type CatalogProduct, pname, pdesc, CATEGORY_AR } from "@/lib/catalog";
import { ProductArt } from "./Art";
import { Icon } from "./Icon";

export const CATEGORY_ART: Record<string, string> = { Keychain: "keychain", "Gear Knob": "knob", Lamp: "lamp", "Wall Art": "wall" };

export function ProductVisual({ prod, name, className = "" }: { prod: CatalogProduct; name?: string; className?: string }) {
  if (prod.images[0]) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={prod.images[0]} alt={prod.name} className={`h-full w-full object-cover ${className}`} />;
  }
  const art = prod.art ?? CATEGORY_ART[prod.category];
  if (art) return <ProductArt art={art} className={`h-4/5 w-4/5 ${className}`} name={name} />;
  return <Icon name="layers" className="h-16 w-16 text-violet" />;
}

export function ProductCard({ prod }: { prod: CatalogProduct }) {
  const { t, aed, lang } = useLang();
  const { add } = useCart();
  const [img, setImg] = useState(0);
  const two = prod.price_two != null;
  return (
    <div className="group flex flex-col overflow-hidden rounded-3xl border border-line bg-card transition hover:-translate-y-1 hover:border-violet/60">
      <div className="relative grid aspect-[4/3] place-items-center overflow-hidden bg-gradient-to-b from-[#1c2060] to-[#0e1030]">
        {prod.images.length > 1
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={prod.images[img]} alt={prod.name} className="h-full w-full object-cover" />
          : <ProductVisual prod={prod} name={t("سارة", "SARA")} className="transition group-hover:scale-105" />}
        <div className="absolute top-3 start-3 flex gap-1.5">
          {two && <span className="chip bg-gold text-black">{t("باسمك", "Your name")}</span>}
          {prod.stock === "on_order" && <span className="chip bg-amber-400/90 text-black">{t("حسب الطلب", "On Order")}</span>}
        </div>
        {prod.images.length > 1 && (
          <div className="absolute bottom-2 inset-x-0 flex justify-center gap-1.5">
            {prod.images.map((_, i) => <button key={i} onClick={() => setImg(i)} aria-label={`${i + 1}`} className={`h-2.5 w-2.5 rounded-full ${i === img ? "bg-white" : "bg-white/40"}`} />)}
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-5">
        <span className="text-xs font-bold text-muted">{lang === "ar" ? CATEGORY_AR[prod.category] : prod.category}</span>
        <h3 className="text-lg font-extrabold">{pname(prod, lang)}</h3>
        <p className="text-sm text-muted">{pdesc(prod, lang)}</p>
        <div className="mt-auto flex items-center justify-between gap-3 pt-4">
          <span className="text-xl font-black whitespace-nowrap">{two ? t("من ", "from ") : ""}{aed(prod.price_single)}</span>
          {two ? (
            <Link href={`/custom#${prod.id}`} className="btn btn-primary !min-h-10 text-sm"><Icon name="pen" className="h-4 w-4" />{t("صمّم", "Customize")}</Link>
          ) : (
            <button className="btn btn-primary !min-h-10 text-sm"
              onClick={() => add({ kind: "product", key: `prod-${prod.id}`, name: { ar: prod.name_ar || prod.name, en: prod.name || prod.name_ar }, price: prod.price_single,
                details: [prod.stock === "on_order" ? { ar: "حسب الطلب", en: "On order" } : { ar: "جودة عالية 0.12 مم", en: "High quality 0.12mm" }] })}>
              <Icon name="cart" className="h-4 w-4" />{t("أضف للسلة", "Add to cart")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
