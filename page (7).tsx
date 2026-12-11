"use client";
import Link from "next/link";
import { useState } from "react";
import { useLang } from "@/lib/i18n";
import { useCart } from "@/lib/cart";
import { deliveryZones } from "@/lib/data";
import { deliveryFee, vatPortion } from "@/lib/pricing";
import { pay, type PayMethod } from "@/lib/payments";
import { newOrderId, saveOrder, type Order } from "@/lib/orders";
import { isPaymentsOn } from "@/lib/config";
import { PageHero } from "@/components/Section";
import { Icon } from "@/components/Icon";
import { Totals, useZone } from "@/components/Totals";
import { Invoice } from "@/components/Invoice";
import { useCatalog } from "@/lib/catalog";

export default function CheckoutPage() {
  const { t, p, aed } = useLang();
  const { items, subtotal, clear } = useCart();
  const [zone, setZone] = useZone();
  const [method, setMethod] = useState<PayMethod>("apple_pay");
  const [form, setForm] = useState({ name: "", phone: "", email: "", address: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<Order | null>(null);

  const { settings } = useCatalog();
  const fee = deliveryFee(zone, subtotal, settings.delivery);
  const total = subtotal + fee;
  const valid = zone && settings.delivery.zones[zone]?.available && form.name.trim() && /^[+\d\s]{9,}$/.test(form.phone) && form.address.trim() && items.length;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true); setErr("");
    const id = newOrderId();
    const res = await pay(id, total, method);
    if (!res.ok) { setErr(res.error); setBusy(false); return; }
    const order: Order = {
      id, createdAt: new Date().toISOString(), items, subtotal, delivery: fee, total, vat: vatPortion(total),
      zone: p(deliveryZones.find((z) => z.id === zone)!.name).replace(/ ?\((قريباً|Coming Soon)\)/, ""), payment: method, customer: form,
      status: "new", demo: res.demo,
    };
    try { await saveOrder(order); } catch (e2) { setErr(String(e2)); setBusy(false); return; }
    clear(); setDone(order); setBusy(false);
    window.scrollTo({ top: 0 });
  }

  if (done) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <div className="no-print rounded-3xl border border-emerald-400/40 bg-emerald-400/10 p-6 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-400 text-black"><Icon name="check" className="h-8 w-8" /></span>
          <h1 className="mt-3 text-2xl font-black">{t("تم الدفع، شكراً!", "Payment received, thank you!")}</h1>
          <p className="mt-1">{t("رقم الطلب", "Order number")}: <b dir="ltr" className="text-xl">{done.id}</b></p>
          {done.demo && <p className="mt-1 text-sm text-amber-200">{t("وضع تجريبي: ما تم سحب أي مبلغ.", "Demo mode: no money was charged.")}</p>}
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link href={`/track#${done.id}`} className="btn btn-primary"><Icon name="eye" />{t("تتبع الطلب", "Track order")}</Link>
            <button onClick={() => window.print()} className="btn btn-ghost"><Icon name="download" />{t("اطبع الفاتورة", "Print invoice")}</button>
          </div>
        </div>
        <Invoice order={done} />
      </div>
    );
  }

  const methods: [PayMethod, React.ReactNode][] = [
    ["apple_pay", <span key="a" className="flex items-center gap-1 font-black"><Icon name="apple" className="h-5 w-5" />Pay</span>],
    ["google_pay", <span key="g" className="flex items-center gap-1 font-black"><Icon name="google" className="h-5 w-5" />Pay</span>],
    ["card", <span key="c" className="flex items-center gap-1 font-black"><Icon name="card" className="h-5 w-5" />{t("بطاقة", "Card")}</span>],
  ];

  return (
    <>
      <PageHero title={t("الدفع", "Checkout")} sub={t("دفع كامل مقدماً. لا يوجد دفع عند الاستلام.", "Full payment upfront. No cash on delivery.")} />
      {items.length === 0 ? (
        <div className="mx-auto max-w-7xl px-4 py-8"><Link href="/products" className="btn btn-primary">{t("السلة فاضية: تسوّق", "Cart is empty: shop")}</Link></div>
      ) : (
        <form onSubmit={submit} className="mx-auto grid max-w-7xl gap-6 px-4 py-8 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-6">
            <div className="rounded-3xl border border-line bg-card p-5">
              <h2 className="mb-4 text-lg font-black">{t("بيانات التوصيل", "Delivery details")}</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t("الاسم", "Name")} value={form.name} onChange={(v) => setForm({ ...form, name: v })} autoComplete="name" />
                <Field label={t("رقم الجوال", "Mobile")} value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} type="tel" autoComplete="tel" placeholder="+971 5x xxx xxxx" />
                <Field label={t("الإيميل (للفاتورة)", "Email (for invoice)")} value={form.email} onChange={(v) => setForm({ ...form, email: v })} type="email" autoComplete="email" />
                <Field label={t("العنوان في أبوظبي", "Address in Abu Dhabi")} value={form.address} onChange={(v) => setForm({ ...form, address: v })} autoComplete="street-address" />
              </div>
            </div>
            <div className="rounded-3xl border border-line bg-card p-5">
              <h2 className="mb-4 text-lg font-black">{t("طريقة الدفع", "Payment method")}</h2>
              <div className="grid grid-cols-3 gap-2">
                {methods.map(([m, label]) => (
                  <button type="button" key={m} onClick={() => setMethod(m)} aria-pressed={method === m}
                    className={`grid min-h-14 place-items-center rounded-2xl border ${method === m ? "border-violet bg-violet/20 ring-2 ring-violet/50" : "border-line bg-white/5"}`}>{label}</button>
                ))}
              </div>
              <p className="mt-3 flex items-center gap-2 text-sm text-muted"><Icon name="lock" className="h-4 w-4" />{t("دفع آمن. لا يوجد دفع عند الاستلام.", "Secure payment. No cash on delivery.")}</p>
              {!isPaymentsOn() && <p className="mt-2 text-sm text-amber-200">{t("وضع تجريبي: بوابة الدفع غير مربوطة بعد، وما بيتم سحب أي مبلغ.", "Demo mode: the payment gateway isn't connected yet, nothing will be charged.")}</p>}
            </div>
          </div>
          <div className="h-fit space-y-4 rounded-3xl border border-violet/50 bg-card p-5 lg:sticky lg:top-28">
            <ul className="space-y-2 border-b border-line pb-4 text-sm">
              {items.map((i) => (
                <li key={i.key} className="flex justify-between gap-3">
                  <span>{i.qty} × {p(i.name)}{i.installation && i.installation.price > 0 && <span className="block text-muted">{p(i.installation.name)}</span>}</span>
                  <b className="whitespace-nowrap">{aed(i.price * i.qty)}</b>
                </li>
              ))}
            </ul>
            <Totals zone={zone} setZone={setZone} />
            <button disabled={!valid || busy} className="btn btn-primary w-full text-lg">
              <Icon name="lock" />{busy ? t("جاري الدفع…", "Processing…") : t(`ادفع ${aed(total)}`, `Pay ${aed(total)}`)}
            </button>
            {err && <p className="text-sm text-red-300">{err}</p>}
          </div>
        </form>
      )}
    </>
  );
}

function Field({ label, value, onChange, ...rest }: { label: string; value: string; onChange: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value">) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-bold">{label}</span>
      <input className="input" value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
    </label>
  );
}
