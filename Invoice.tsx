"use client";
import { useLang } from "@/lib/i18n";
import type { Order } from "@/lib/orders";
import { Logo } from "./Logo";

export function Invoice({ order }: { order: Order }) {
  const { t, p, aed } = useLang();
  const pm = { apple_pay: "Apple Pay", google_pay: "Google Pay", card: t("بطاقة", "Card") }[order.payment];
  return (
    <div className="mt-6 rounded-3xl bg-white p-6 text-slate-900 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="text-slate-900 [&_.grad-text]:text-indigo-600"><Logo /><p className="mt-1 text-sm text-slate-500">{t("أبوظبي، الإمارات", "Abu Dhabi, UAE")}</p></div>
        <div className="text-end">
          <h2 className="text-xl font-black">{t("فاتورة ضريبية", "Tax Invoice")}</h2>
          <p className="text-sm" dir="ltr">{order.id}</p>
          <p className="text-sm text-slate-500" dir="ltr">{new Date(order.createdAt).toLocaleString("en-GB")}</p>
        </div>
      </div>
      <div className="mt-5 text-sm">
        <b>{order.customer.name}</b> · <span dir="ltr">{order.customer.phone}</span><br />{order.customer.address} · {order.zone}
      </div>
      <table className="mt-5 w-full text-sm">
        <thead><tr className="border-b border-slate-300 text-start"><th className="py-2 text-start">{t("البند", "Item")}</th><th>{t("الكمية", "Qty")}</th><th className="text-end">{t("المبلغ", "Amount")}</th></tr></thead>
        <tbody>
          {order.items.map((i) => (
            <tr key={i.key} className="border-b border-slate-200 align-top">
              <td className="py-2">{p(i.name)}{i.installation && <div className="text-slate-500">{t("التركيب", "Installation")}: {p(i.installation.name)} ({aed(i.installation.price)})</div>}</td>
              <td className="text-center">{i.qty}</td><td className="text-end whitespace-nowrap">{aed(i.price * i.qty)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="ms-auto mt-4 max-w-xs space-y-1 text-sm">
        <div className="flex justify-between"><dt>{t("المجموع الفرعي", "Subtotal")}</dt><dd>{aed(order.subtotal)}</dd></div>
        <div className="flex justify-between"><dt>{t("التوصيل", "Delivery")}</dt><dd>{order.delivery ? aed(order.delivery) : t("مجاني", "Free")}</dd></div>
        <div className="flex justify-between border-t border-slate-300 pt-1 text-base font-black"><dt>{t("الإجمالي", "Total")}</dt><dd>{aed(order.total)}</dd></div>
        <div className="flex justify-between text-slate-500"><dt>{t("منها ضريبة 5%", "Incl. VAT 5%")}</dt><dd>{aed(order.vat)}</dd></div>
        <div className="flex justify-between text-slate-500"><dt>{t("مدفوع عبر", "Paid by")}</dt><dd>{pm}</dd></div>
      </dl>
      <p className="mt-5 text-xs text-slate-500">{t("TRN: يُضاف رقم التسجيل الضريبي هنا", "TRN: add your VAT registration number here")}</p>
    </div>
  );
}
