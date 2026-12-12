"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useLang } from "@/lib/i18n";
import { useCatalog, CATEGORIES, CATEGORY_AR } from "@/lib/catalog";
import { PageHero, Section } from "@/components/Section";
import { ProductCard } from "@/components/ProductCard";

export default function ProductsPage() {
  const { t, lang } = useLang();
  const { products } = useCatalog();
  const visible = products.filter((p) => p.visible);
  const cats = CATEGORIES.filter((c) => visible.some((p) => p.category === c));
  const [cat, setCat] = useState<string>("all");
  // ?cat=Decor opens the page on that category (used by the home-page cards)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("cat");
    if (q && (CATEGORIES as readonly string[]).includes(q)) setCat(q);
  }, []);
  const list = cat === "all" ? visible : visible.filter((p) => p.category === cat);
  return (
    <>
      <PageHero title={t("المنتجات", "Products")} sub={t("مطبوعة بجودة عالية 0.12 مم في أبوظبي", "Printed at high 0.12mm quality in Abu Dhabi")} />
      <Section title={t("كل المنتجات", "All products")}>
        <div className="mb-6 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          {["all", ...cats].map((c) => (
            <button key={c} onClick={() => setCat(c)} className={`btn shrink-0 !min-h-10 text-sm ${cat === c ? "btn-primary" : "btn-ghost"}`}>
              {c === "all" ? t("الكل", "All") : lang === "ar" ? CATEGORY_AR[c as keyof typeof CATEGORY_AR] : c}
            </button>
          ))}
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{list.map((p) => <ProductCard key={p.id} prod={p} />)}</div>
      </Section>
      <Section title={t("المزيد", "More")}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Link href="/filaments" className="btn btn-ghost">{t("فلامنت", "Filaments")}</Link>
          <Link href="/printers" className="btn btn-ghost">{t("طابعات 3D", "3D Printers")}</Link>
          <Link href="/ai-image-to-3d" className="btn btn-ghost">{t("ليثوفين من صورتك", "Lithophane from your photo")}</Link>
        </div>
      </Section>
    </>
  );
}
