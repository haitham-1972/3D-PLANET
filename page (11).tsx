"use client";
import Link from "next/link";
import { useState } from "react";
import { useLang } from "@/lib/i18n";
import { printers, installations, printerOffer, type InstallId, type Printer } from "@/lib/data";
import { useCart } from "@/lib/cart";
import { PageHero, Section } from "@/components/Section";
import { PrinterArt } from "@/components/Art";
import { Icon } from "@/components/Icon";
import { useCatalog } from "@/lib/catalog";

export default function PrintersPage() {
  const { t, p } = useLang();
  const { settings } = useCatalog();
  const days = settings.delivery_days;
  const steps = [
    ["cart", t("اطلب", "Order")], ["card", t("ادفع كامل المبلغ", "Pay in full")],
    ["truck", t("منطلبها من Bambu Lab", "We order it")], ["gift", t(`التوصيل خلال ${days} أيام`, `Delivery ${days} days`)],
  ];
  return (
    <>
      <PageHero title={t("طابعات للبيع - حسب الطلب", "Printers For Sale - On Demand")}
        sub={t(`بدون مخزون وبدون عربون. بتدفع المبلغ كامل، منطلب الطابعة إلك، وبتوصلك خلال ${days} أيام مع عرض خاص.`, `No stock, no deposit. Pay in full, we order your printer, and it arrives in ${days} days with a special offer.`)} />

      <div className="mx-auto max-w-7xl px-4 pt-8">
        <ol className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {steps.map(([i, s], n) => (
            <li key={s} className="flex items-center gap-3 rounded-2xl border border-line bg-card p-4 font-bold">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl grad"><Icon name={i} className="h-5 w-5 text-white" /></span>
              <span><span className="text-muted">{n + 1}. </span>{s}</span>
            </li>
          ))}
        </ol>
        <div className="mt-3 flex items-center gap-3 rounded-2xl border border-emerald-400/40 bg-emerald-400/10 p-4 font-semibold text-emerald-100">
          <Icon name="shield" className="h-6 w-6 shrink-0 text-emerald-300" />
          {t("إذا ما وصلت الطابعة خلال 14 يوم: استرداد كامل 100%.", "If not delivered within 14 days: full 100% refund.")}
        </div>
      </div>

      <Section title={t("اختار طابعتك", "Choose your printer")}>
        <div className="grid gap-6 lg:grid-cols-3">
          {printers.map((pr) => <PrinterCard key={pr.id} pr={pr} />)}
        </div>
      </Section>

      <Section title={t("مع كل طابعة", "With every printer")}>
        <div className="grid gap-4 sm:grid-cols-3">
          {printerOffer.map((o, i) => (
            <div key={i} className="flex items-center gap-4 rounded-3xl border border-gold/40 bg-gradient-to-br from-[#3a2a0b55] to-card p-5">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gold text-black"><Icon name={["spool", "layers", "bulb"][i]} /></span>
              <b className="text-lg">{p(o)}</b>
            </div>
          ))}
        </div>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            ["card", t("فاتورة ضريبية", "Tax invoice"), t("فاتورة شاملة ضريبة 5% فور الدفع", "VAT invoice issued at payment")],
            ["layers", t("رقم طلب", "Order number"), t("رقم طلب خاص فيك لكل المتابعة", "Your own order number for follow-up")],
            ["truck", t("تتبع", "Tracking"), t("تابع حالة الطلب من الطلب لحد التوصيل", "Track from order to delivery")],
          ].map(([i, h, s]) => (
            <div key={h} className="rounded-3xl border border-line bg-card p-5">
              <Icon name={i} className="h-6 w-6 text-cyan" />
              <h3 className="mt-2 font-black">{h}</h3><p className="text-sm text-muted">{s}</p>
            </div>
          ))}
        </div>
        <Link href="/track" className="btn btn-ghost mt-6">{t("تتبع طلبك", "Track your order")}</Link>
      </Section>
    </>
  );
}

function PrinterCard({ pr }: { pr: Printer }) {
  const { t, p, aed } = useLang();
  const { add } = useCart();
  const { settings } = useCatalog();
  const days = settings.delivery_days;
  const price = settings.printers[pr.id]?.price ?? pr.price;
  const ip = (id: InstallId) => settings.install[id] ?? 0;
  const [inst, setInst] = useState<InstallId>("none");
  const [added, setAdded] = useState(false);
  const i = installations.find((x) => x.id === inst)!;
  const total = price + ip(inst);
  const popular = pr.id === "p1s";

  return (
    <div id={pr.id} className={`flex scroll-mt-28 flex-col overflow-hidden rounded-3xl border bg-card ${popular ? "border-violet shadow-[0_20px_60px_-20px_#7c3aed]" : "border-line"}`}>
      <div className="relative grid h-56 place-items-center bg-gradient-to-b from-[#1c2060] to-[#0e1030]">
        <PrinterArt id={pr.id} className="h-44" />
        <span className={`chip absolute top-3 start-3 ${popular ? "grad text-white" : "bg-white/10"}`}>{p(pr.tier)}</span>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-xl font-black"><bdi>{pr.name}</bdi></h3>
        <div className="mt-1 text-3xl font-black">{aed(price)}</div>
        <span className="chip mt-2 w-fit bg-amber-400/15 text-amber-200"><Icon name="clock" className="h-3.5 w-3.5" />{t(`حسب الطلب - توصيل ${days} أيام - مع عرض خاص`, `On Order - Delivery ${days} days - With Special Offer`)}</span>
        <ul className="mt-4 space-y-1.5 text-sm">
          {pr.specs.map((s, n) => <li key={n} className="flex gap-2"><Icon name="check" className="h-4 w-4 shrink-0 text-cyan" />{p(s)}</li>)}
          {printerOffer.map((o, n) => <li key={`o${n}`} className="flex gap-2 text-gold"><Icon name="gift" className="h-4 w-4 shrink-0" />{p(o)}</li>)}
        </ul>

        <fieldset className="mt-5">
          <legend className="mb-2 font-bold">{t("التركيب", "Installation")}</legend>
          <div className="space-y-2">
            {installations.map((x) => (
              <label key={x.id} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 ${inst === x.id ? "border-violet bg-violet/15" : "border-line bg-white/5"}`}>
                <input type="radio" name={`inst-${pr.id}`} value={x.id} checked={inst === x.id} onChange={() => setInst(x.id)} className="h-4 w-4 accent-violet-500" />
                <span className="flex-1 font-semibold">{p(x.name)}</span>
                <span className="font-bold whitespace-nowrap">{ip(x.id) ? aed(ip(x.id)) : t("مجاناً", "FREE")}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mt-auto pt-5">
          <div className="flex items-end justify-between border-t border-line pt-4">
            <span className="text-muted">{t("الإجمالي شامل الضريبة", "Total incl. VAT")}</span>
            <span className="text-2xl font-black">{aed(total)}</span>
          </div>
          <button className="btn btn-primary mt-3 w-full text-lg"
            onClick={() => {
              add({ kind: "printer", key: `printer-${pr.id}-${inst}`, name: { ar: pr.name, en: pr.name }, price: total,
                installation: { name: i.name, price: ip(inst) },
                details: [{ ar: `حسب الطلب · توصيل ${days} أيام · استرداد كامل إذا تأخر 14 يوم`, en: `On order · ${days} days · full refund after 14 days` }, { ar: "العرض: PLA + PETG + 5 ملفات STL + ورشة ساعة مجاناً", en: "Offer: PLA + PETG + 5 STL files + 1h workshop FREE" }] });
              setAdded(true);
            }}>
            <Icon name="cart" />{t("اطلب وادفع كامل المبلغ", "Order & pay in full")}
          </button>
          {added && <Link href="/cart" className="mt-2 block text-center font-bold text-emerald-300 underline">{t("انضافت للسلة ✓ روح للدفع", "Added ✓ Go to checkout")}</Link>}
          <p className="mt-2 text-center text-xs text-muted">{t("لا يوجد عربون · لا يوجد دفع عند الاستلام", "No deposit · No cash on delivery")}</p>
        </div>
      </div>
    </div>
  );
}
