"use client";
import { useLang } from "@/lib/i18n";
import { config, whatsappLink } from "@/lib/config";
import { deliveryZones } from "@/lib/data";
import { useCatalog } from "@/lib/catalog";
import { PageHero, Section } from "@/components/Section";
import { Icon } from "@/components/Icon";

export default function ContactPage() {
  const { t, p, aed } = useLang();
  const { settings } = useCatalog();
  const dz = settings.delivery;
  return (
    <>
      <PageHero title={t("تواصل معنا", "Contact us")} sub={t("أسرع طريقة: واتساب. منرد خلال ساعة بأوقات العمل.", "Fastest is WhatsApp. We reply within an hour during working hours.")} />
      <Section title={t("القنوات", "Channels")}>
        <div className="grid gap-4 md:grid-cols-3">
          <a href={whatsappLink(t("مرحبا 3D PLANET", "Hi 3D PLANET"))} target="_blank" rel="noreferrer" className="rounded-3xl border border-[#25d366]/50 bg-[#25d366]/10 p-6">
            <Icon name="whatsapp" className="h-8 w-8 text-[#25d366]" /><h3 className="mt-2 text-lg font-black">WhatsApp</h3><p className="text-muted" dir="ltr">+{config.whatsapp}</p>
          </a>
          <div className="rounded-3xl border border-line bg-card p-6">
            <Icon name="card" className="h-8 w-8 text-violet" /><h3 className="mt-2 text-lg font-black">{t("الإيميل", "Email")}</h3><p className="text-muted" dir="ltr">{config.email}</p>
          </div>
          <div className="rounded-3xl border border-line bg-card p-6">
            <Icon name="pin" className="h-8 w-8 text-cyan" /><h3 className="mt-2 text-lg font-black">{t("الموقع", "Location")}</h3><p className="text-muted">{t("أبوظبي، الإمارات. نخدم أبوظبي فقط.", "Abu Dhabi, UAE. Abu Dhabi only.")}</p>
          </div>
        </div>
      </Section>
      <Section title={t("أسعار التوصيل", "Delivery fees")} sub={t(`مجاني للطلبات فوق ${dz.freeOver} درهم`, `Free on orders over ${dz.freeOver} AED`)}>
        <div className="overflow-hidden rounded-3xl border border-line">
          {deliveryZones.map((z0) => { const z = { ...z0, ...dz.zones[z0.id] }; return (
            <div key={z.id} className="flex items-center justify-between border-b border-line bg-card px-5 py-4 last:border-0">
              <span className="font-bold">{p(z.name).replace(/ ?\((قريباً|Coming Soon)\)/, "")}</span>
              <span className={z.available ? "font-black" : "chip bg-white/10 text-muted"}>{z.available ? aed(z.fee) : t("قريباً", "Coming Soon")}</span>
            </div>
          ); })}
        </div>
      </Section>
    </>
  );
}
