"use client";
import { useEffect, useState } from "react";
import { useLang } from "@/lib/i18n";
import { useCart } from "@/lib/cart";
import { deliveryZones, type ZoneId } from "@/lib/data";
import { useCatalog } from "@/lib/catalog";
import { deliveryFee, vatPortion } from "@/lib/pricing";
import { Icon } from "./Icon";

export function useZone() {
  const [zone, setZone] = useState<ZoneId | "">("");
  useEffect(() => { try { const z = localStorage.getItem("3dp-zone"); if (z) setZone(z as ZoneId); } catch {} }, []);
  const set = (z: ZoneId | "") => { setZone(z); try { localStorage.setItem("3dp-zone", z); } catch {} };
  return [zone, set] as const;
}

export function Totals({ zone, setZone }: { zone: ZoneId | ""; setZone: (z: ZoneId) => void }) {
  const { t, p, aed } = useLang();
  const { subtotal, items } = useCart();
  const { settings } = useCatalog();
  const dz = settings.delivery;
  const fee = deliveryFee(zone, subtotal, dz);
  const total = subtotal + fee;
  const install = items.filter((i) => i.installation).reduce((s, i) => s + (i.installation!.price * i.qty), 0);
  const toFree = dz.freeOver - subtotal;
  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="mb-2 font-bold">{t("منطقة التوصيل", "Delivery area")}</legend>
        <div className="space-y-2">
          {deliveryZones.map((z0) => { const z = { ...z0, ...dz.zones[z0.id] }; return (
            <label key={z.id} className={`flex min-h-11 items-center gap-3 rounded-xl border px-3 py-2 ${!z.available ? "cursor-not-allowed opacity-50" : "cursor-pointer"} ${zone === z.id ? "border-violet bg-violet/15" : "border-line bg-white/5"}`}>
              <input type="radio" name="zone" disabled={!z.available} checked={zone === z.id} onChange={() => setZone(z.id)} className="h-4 w-4 accent-violet-500" />
              <span className="flex-1 font-semibold">{p(z.name).replace(/ ?\((قريباً|Coming Soon)\)/, "")}</span>
              <span className="font-bold whitespace-nowrap">{z.available ? (subtotal >= dz.freeOver ? t("مجاني", "Free") : aed(z.fee)) : t("قريباً", "Soon")}</span>
            </label>
          ); })}
        </div>
        {toFree > 0 && <p className="mt-2 text-sm text-cyan">{t(`أضف ${aed(toFree)} وخذ توصيل مجاني`, `Add ${aed(toFree)} more for free delivery`)}</p>}
      </fieldset>
      <dl className="space-y-2 border-t border-line pt-4">
        <Row k={t("المجموع الفرعي", "Subtotal")} v={aed(subtotal)} />
        {install > 0 && <Row k={t("منها التركيب", "of which installation")} v={aed(install)} muted />}
        <Row k={t("التوصيل", "Delivery")} v={!zone ? "—" : fee === 0 ? t("مجاني", "Free") : aed(fee)} />
        <div className="flex items-end justify-between border-t border-line pt-3">
          <dt className="font-bold">{t("الإجمالي", "Total")}</dt><dd className="text-3xl font-black">{aed(total)}</dd>
        </div>
        <Row k={t("شامل ضريبة القيمة المضافة 5%", "Includes VAT 5%")} v={aed(vatPortion(total))} muted />
      </dl>
    </div>
  );
}
function Row({ k, v, muted }: { k: string; v: string; muted?: boolean }) {
  return <div className={`flex justify-between ${muted ? "text-sm text-muted" : ""}`}><dt>{k}</dt><dd className="font-bold whitespace-nowrap">{v}</dd></div>;
}

export function PayBadges() {
  const { t } = useLang();
  return (
    <div className="mt-4 text-center text-xs text-muted">
      <div className="flex justify-center gap-2 text-white">
        <span className="chip bg-black"><Icon name="apple" className="h-3.5 w-3.5" />Pay</span>
        <span className="chip bg-white text-black"><Icon name="google" className="h-3.5 w-3.5" />Pay</span>
        <span className="chip bg-white/10"><Icon name="card" className="h-3.5 w-3.5" />{t("بطاقة", "Card")}</span>
      </div>
      <p className="mt-2">{t("دفع كامل مقدماً · لا يوجد دفع عند الاستلام", "100% upfront · No cash on delivery")}</p>
    </div>
  );
}
