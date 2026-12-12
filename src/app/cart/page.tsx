"use client";
import Link from "next/link";
import { useLang } from "@/lib/i18n";
import { useCart } from "@/lib/cart";
import { PageHero } from "@/components/Section";
import { Icon } from "@/components/Icon";
import { Totals, useZone, PayBadges } from "@/components/Totals";

export default function CartPage() {
  const { t, p, aed } = useLang();
  const { items, setQty, remove } = useCart();
  const [zone, setZone] = useZone();
  return (
    <>
      <PageHero title={t("السلة", "Cart")} />
      <div className="mx-auto max-w-7xl px-4 py-8">
        {items.length === 0 ? (
          <div className="rounded-3xl border border-line bg-card p-10 text-center">
            <Icon name="cart" className="mx-auto h-10 w-10 text-muted" />
            <p className="mt-3 text-lg font-bold">{t("السلة فاضية", "Your cart is empty")}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Link href="/print" className="btn btn-primary">{t("ارفع ملف للطباعة", "Upload a file to print")}</Link>
              <Link href="/products" className="btn btn-ghost">{t("تسوّق المنتجات", "Shop products")}</Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
            <ul className="space-y-3">
              {items.map((i) => (
                <li key={i.key} className="flex flex-wrap gap-4 rounded-3xl border border-line bg-card p-4 sm:flex-nowrap">
                  <div className="min-w-0 flex-1">
                    <b className="block">{p(i.name)}</b>
                    {i.details?.map((d, n) => <span key={n} className="block text-sm text-muted">{p(d)}</span>)}
                    {i.installation && <span className="mt-1 inline-block chip bg-violet/20">{t("التركيب", "Installation")}: {p(i.installation.name)} · {i.installation.price ? aed(i.installation.price) : t("مجاناً", "FREE")}</span>}
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center rounded-full border border-line">
                      <button className="h-10 w-10 text-lg" onClick={() => setQty(i.key, i.qty - 1)} aria-label="-">−</button>
                      <span className="w-6 text-center font-bold">{i.qty}</span>
                      <button className="h-10 w-10 text-lg" onClick={() => setQty(i.key, i.qty + 1)} aria-label="+">+</button>
                    </div>
                    <b className="w-24 text-end whitespace-nowrap">{aed(i.price * i.qty)}</b>
                    <button onClick={() => remove(i.key)} className="grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-white/10" aria-label={t("حذف", "Remove")}><Icon name="trash" className="h-5 w-5" /></button>
                  </div>
                </li>
              ))}
            </ul>
            <div className="h-fit rounded-3xl border border-violet/50 bg-card p-5 lg:sticky lg:top-28">
              <Totals zone={zone} setZone={setZone} />
              <Link href="/checkout" aria-disabled={!zone} className={`btn btn-primary mt-5 w-full text-lg ${!zone ? "pointer-events-none opacity-45" : ""}`}><Icon name="lock" />{t("إتمام الدفع", "Checkout")}</Link>
              {!zone && <p className="mt-2 text-center text-sm text-muted">{t("اختار منطقة التوصيل أولاً", "Choose a delivery area first")}</p>}
              <PayBadges />
            </div>
          </div>
        )}
      </div>
    </>
  );
}

