"use client";
import { useEffect, useState } from "react";
import { useLang } from "@/lib/i18n";
import { findOrder, normStatus, type Order } from "@/lib/orders";
import { getPrintStatus, type PrintStatus } from "@/lib/bambu";
import { isBambuOn } from "@/lib/config";
import { PageHero } from "@/components/Section";
import { Icon } from "@/components/Icon";

export default function TrackPage() {
  const { t, p } = useLang();
  const [q, setQ] = useState("");
  const [order, setOrder] = useState<Order | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [ps, setPs] = useState<PrintStatus | null>(null);

  async function lookup(id: string) {
    const o = await findOrder(id);
    setOrder(o); setNotFound(!o);
    if (o) history.replaceState(null, "", `#${o.id}`);
  }
  useEffect(() => { const h = location.hash.slice(1); if (h) { setQ(h); lookup(h); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const hasPrint = order?.items.some((i) => ["print", "name", "lithophane", "product", "scan"].includes(i.kind));
  const isPrinter = order?.items.some((i) => i.kind === "printer");
  useEffect(() => {
    if (!order || !hasPrint) return;
    let alive = true;
    const tick = async () => { const s = await getPrintStatus(order.id, order.createdAt); if (alive) setPs(s); };
    tick(); const id = setInterval(tick, 10000);
    return () => { alive = false; clearInterval(id); };
  }, [order, hasPrint]);

  const steps = isPrinter
    ? [t("تم الدفع", "Paid"), t("طلبناها من Bambu Lab", "Ordered from Bambu Lab"), t("بالطريق", "In transit"), t("تم التوصيل", "Delivered")]
    : [t("تم الدفع", "Paid"), t("بالطابور", "Queued"), t("عم تنطبع", "Printing"), t("جاهز / بالطريق", "Ready / out for delivery"), t("تم التوصيل", "Delivered")];
  const st = order ? normStatus(order.status) : "new";
  const fromAdmin = isPrinter ? ({ new: 1, printing: 1, ready: 2, delivered: 4 } as const)[st] : ({ new: 1, printing: 2, ready: 3, delivered: 5 } as const)[st];
  const fromPrinter = !isPrinter && ps ? ({ queued: 1, heating: 2, printing: 2, finished: 3, failed: 2 } as const)[ps.state] : 0;
  const cur = Math.max(fromAdmin, fromPrinter);

  return (
    <>
      <PageHero title={t("تتبع الطلب", "Track your order")} sub={t("حالة مباشرة من طابعاتنا عبر Bambu Cloud", "Live status from our printers via Bambu Cloud")} />
      <div className="mx-auto max-w-3xl px-4 py-8">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); lookup(q); }}>
          <input className="input" dir="ltr" value={q} onChange={(e) => setQ(e.target.value)} placeholder="3DP-261211-1234" />
          <button className="btn btn-primary shrink-0">{t("تتبع", "Track")}</button>
        </form>
        {notFound && <p className="mt-3 text-amber-200">{t("ما لقينا هالرقم. تأكد منه أو راسلنا على واتساب.", "We couldn't find that number. Check it or message us on WhatsApp.")}</p>}
        {order && (
          <div className="mt-6 space-y-5">
            <div className="rounded-3xl border border-line bg-card p-5">
              <div className="flex justify-between"><b dir="ltr">{order.id}</b><span className="text-muted">{order.items.map((i) => p(i.name)).join(" · ").slice(0, 60)}</span></div>
              <ol className="mt-5 space-y-3">
                {steps.map((s, i) => (
                  <li key={s} className="flex items-center gap-3">
                    <span className={`grid h-8 w-8 place-items-center rounded-full ${i < cur ? "bg-emerald-400 text-black" : i === cur ? "grad" : "bg-white/10 text-muted"}`}>{i < cur ? <Icon name="check" className="h-4 w-4" /> : i + 1}</span>
                    <span className={i > cur ? "text-muted" : "font-bold"}>{s}</span>
                  </li>
                ))}
              </ol>
              {isPrinter && <p className="mt-4 text-sm text-muted">{t("التوصيل خلال 7-10 أيام. إذا ما وصلت خلال 14 يوم: استرداد كامل 100%.", "Delivery in 7-10 days. Not delivered in 14 days: 100% refund.")}</p>}
            </div>
            {ps && (
              <div className="rounded-3xl border border-violet/50 bg-card p-5">
                <div className="flex items-center justify-between">
                  <b className="flex items-center gap-2"><span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />{t("مباشر من الطابعة", "Live from the printer")} <span className="text-muted" dir="ltr">{ps.printer}</span></b>
                  {!isBambuOn() && <span className="chip bg-white/10 text-xs">{t("تجريبي", "demo")}</span>}
                </div>
                <div className="mt-4 h-4 overflow-hidden rounded-full bg-white/10"><div className="h-full grad transition-all" style={{ width: `${ps.progress}%` }} /></div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
                  <div className="rounded-xl bg-white/5 p-2"><div className="text-muted">{t("التقدم", "Progress")}</div><b dir="ltr">{ps.progress}%</b></div>
                  <div className="rounded-xl bg-white/5 p-2"><div className="text-muted">{t("الطبقة", "Layer")}</div><b dir="ltr">{ps.layer}/{ps.totalLayers}</b></div>
                  <div className="rounded-xl bg-white/5 p-2"><div className="text-muted">{t("المتبقي", "Remaining")}</div><b dir="ltr">{Math.floor(ps.remainingMin / 60)}h {ps.remainingMin % 60}m</b></div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
