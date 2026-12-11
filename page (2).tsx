"use client";
import { useState } from "react";
import { useLang } from "@/lib/i18n";
import { filaments, type Filament } from "@/lib/data";
import { useCart } from "@/lib/cart";
import { PageHero, Section } from "@/components/Section";
import { SpoolArt } from "@/components/Art";
import { Icon } from "@/components/Icon";
import { useCatalog } from "@/lib/catalog";

export default function FilamentsPage() {
  const { t } = useLang();
  return (
    <>
      <PageHero title={t("متجر الفلامنت", "Filament Shop")} sub={t("بكرات 1 كغ. الصور بالألوان الحقيقية. إرجاع خلال 24 ساعة إذا كانت مغلقة.", "1 kg spools. Photos show the actual colour. Return within 24h if unopened.")}>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="chip bg-emerald-500/15 text-emerald-300"><Icon name="refresh" className="h-4 w-4" />{t("إرجاع 24 ساعة (غير مفتوحة)", "24h return if unopened")}</span>
          <span className="chip bg-white/5"><Icon name="eye" className="h-4 w-4" />{t("لون حقيقي", "Actual colour")}</span>
        </div>
      </PageHero>
      <Section title={t("اختار المادة واللون", "Pick material and colour")}>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filaments.map((f) => <FilCard key={f.id} f={f} />)}
        </div>
      </Section>
    </>
  );
}

function FilCard({ f }: { f: Filament }) {
  const { t, p, aed } = useLang();
  const { add } = useCart();
  const { settings } = useCatalog();
  const price = settings.filaments[f.id]?.price ?? f.price;
  const available = settings.filaments[f.id]?.available !== false;
  const [c, setC] = useState(0);
  const [ok, setOk] = useState(false);
  const col = f.colors[c];
  return (
    <div className="flex flex-col rounded-3xl border border-line bg-card p-5">
      <div className="grid h-48 place-items-center rounded-2xl bg-gradient-to-b from-[#1c2060] to-[#0e1030]">
        <SpoolArt hex={col.hex} label={`${f.name} ${p(col.name)}`} className="h-40 w-40" />
      </div>
      <div className="mt-4 flex items-baseline justify-between">
        <h3 className="text-xl font-black">{f.name}</h3>
        <span className="text-xl font-black text-cyan">{aed(price)}</span>
      </div>
      <p className="text-sm text-muted">{p(f.desc)}</p>
      <div className="mt-3 text-sm font-bold">{t("اللون", "Colour")}: <span className="text-muted">{p(col.name)}</span></div>
      <div className="mt-2 flex flex-wrap gap-2">
        {f.colors.map((x, i) => (
          <button key={x.hex} onClick={() => setC(i)} aria-label={p(x.name)} title={p(x.name)}
            className={`h-10 w-10 rounded-full border-2 ${i === c ? "border-white ring-2 ring-violet" : "border-white/20"}`} style={{ background: x.hex }} />
        ))}
      </div>
      <button className="btn btn-primary mt-5" disabled={!available}
        onClick={() => { add({ kind: "filament", key: `fil-${f.id}-${col.hex}`, name: { ar: `فلامنت ${f.name}`, en: `${f.name} filament` }, price, details: [{ ar: `اللون: ${col.name.ar} · 1 كغ`, en: `Colour: ${col.name.en} · 1 kg` }] }); setOk(true); }}>
        <Icon name="cart" />{!available ? t("نفذت الكمية", "Out of Stock") : ok ? t("انضاف ✓ أضف ثاني", "Added ✓ Add another") : t("أضف للسلة", "Add to cart")}
      </button>
    </div>
  );
}
