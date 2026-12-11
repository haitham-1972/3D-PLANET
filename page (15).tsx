"use client";
import { useLang } from "@/lib/i18n";
import { PageHero, Section } from "@/components/Section";
import { Icon } from "@/components/Icon";

export default function AboutPage() {
  const { t } = useLang();
  const values = [
    ["shield", t("تصميمك ملكك 100%", "Your design is 100% yours"), t("ما منبيع ولا منعرض أي تصميم بدون إذن صاحبه.", "We never resell or show a design without the owner's permission.")],
    ["layers", t("جودة واحدة: الأعلى", "One quality: the highest"), t("كل طبعة بطبقات 0.12 مم. ما في خيارات أرخص على حساب الجودة.", "Every print at 0.12mm layers. No cheaper options that cost quality.")],
    ["refresh", t("إعادة طباعة مجانية", "Free reprint"), t("إذا الغلط منّا منعيد الطباعة مجاناً مرة وحدة.", "If the mistake is ours, we reprint once for free.")],
    ["pin", t("أبوظبي فقط", "Abu Dhabi only"), t("نخدم أبوظبي حالياً. العين ودبي قريباً.", "We serve Abu Dhabi today. Al Ain and Dubai coming soon.")],
  ];
  return (
    <>
      <PageHero title={t("ما بتشتري من عندنا - بتخترع عندنا", "You don't buy from us - you invent with us")}
        sub={t("3D PLANET استوديو طباعة ومسح ثلاثي الأبعاد في أبوظبي. جيب فكرتك، صورة، أو امسح غرض بتلفونك، ونحنا منحوّله لشي حقيقي بإيدك.", "3D PLANET is a 3D printing and scanning studio in Abu Dhabi. Bring an idea, a photo, or scan an object with your phone, and we turn it into something real in your hands.")} />
      <Section title={t("وعودنا", "Our promises")}>
        <div className="grid gap-4 sm:grid-cols-2">
          {values.map(([i, h, s]) => (
            <div key={h} className="rounded-3xl border border-line bg-card p-6">
              <span className="grid h-12 w-12 place-items-center rounded-2xl grad"><Icon name={i} className="h-6 w-6 text-white" /></span>
              <h3 className="mt-3 text-lg font-black">{h}</h3><p className="text-muted">{s}</p>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}
