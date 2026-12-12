"use client";
import Link from "next/link";
import { useLang } from "@/lib/i18n";
import { decorIdeas, carIdeas } from "@/lib/data";
import { useCatalog } from "@/lib/catalog";
import { ScannerButton } from "@/components/ScannerButton";
import { MoonLamp } from "@/components/MoonLamp";
import { CategoryIcon } from "@/components/CategoryIcon";
import { ServicesMenu } from "@/components/ServicesMenu";
import { ProductCard } from "@/components/ProductCard";
import { WhatsAppBanner } from "@/components/WhatsAppBanner";
import { Section } from "@/components/Section";
import { Icon } from "@/components/Icon";
import { ProductArt } from "@/components/Art";

export default function Home() {
  const { t, p } = useLang();
  const { products } = useCatalog();
  const featured = products.filter((x) => x.visible && x.featured);

  const categories = [
    { href: "/products?cat=Decor", icon: "art" as const, label: t("قطع فنية", "Art Pieces"), sub: t("منحوتات وتحف فنية للتجميع", "Sculptures and art collectibles") },
    { href: "/scan", icon: "scan" as const, label: t("مسح 3D", "3D Scanning"), sub: t("مسح ثلاثي الأبعاد بدقة عالية", "High precision 3D scanning") },
    { href: "/custom", icon: "custom" as const, label: t("طلب خاص", "Custom Order"), sub: t("مجسمات وطباعة حسب طلبك", "Tailored 3D models and prints") },
  ];

  return (
    <>
      {/* ---------- HERO ---------- */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute start-1/2 top-24 -z-0 h-[560px] w-[560px] -translate-x-1/2 rtl:translate-x-1/2 rounded-full border border-violet/20" />
        <div className="pointer-events-none absolute start-1/2 top-48 h-[320px] w-[320px] -translate-x-1/2 rtl:translate-x-1/2 orbit">
          <span className="absolute -top-2 start-1/2 h-4 w-4 rounded-full bg-cyan shadow-[0_0_20px_#22d3ee]" />
        </div>
        <div className="relative mx-auto flex max-w-7xl flex-col items-center px-4 pb-14 pt-8 text-center sm:pt-12">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="chip border border-line bg-white/5 text-sm"><Icon name="pin" className="h-4 w-4 text-cyan" />{t("أبوظبي فقط", "Abu Dhabi Only")}</span>
            <span className="chip grad text-sm text-white"><Icon name="sparkle" className="h-4 w-4" />{t("جديد: مسح 3D من تلفونك", "NEW: 3D Scanning from your phone")}</span>
          </div>
          <h1 className="mt-5 text-[clamp(2.2rem,6.5vw,4.4rem)] font-black leading-[1.08] text-balance">
            <span className="grad-text">{t("انت بتخترع", "You Invent It")}</span> - {t("ونحنا بنطبع", "We Print It")}
          </h1>
          <p className="mt-3 text-lg text-muted sm:text-xl">{t("ما بتشتري من عندنا - بتخترع عندنا", "You don't just buy from us - you invent with us")}</p>

          {/* scanner on the left, moon lamp on the right (same sides in Arabic and English) */}
          <div dir="ltr" className="mt-8 grid w-full max-w-4xl grid-cols-2 items-center gap-3 sm:gap-8">
            <div className="flex justify-center"><ScannerButton size="hero" /></div>
            <Link href="/products?cat=Lamp" className="group flex flex-col items-center gap-2" aria-label={t("مصباح القمر", "Moon lamp")}>
              <MoonLamp className="moonglow h-44 w-44 transition group-hover:scale-105 sm:h-72 sm:w-72 lg:h-80 lg:w-80" />
              <span className="text-sm font-bold text-muted sm:text-base">{t("مصباح القمر المطبوع", "3D printed moon lamp")}</span>
            </Link>
          </div>

          <p className="mt-6 max-w-xl text-muted">{t("لف حول أي غرض بكاميرا تلفونك، وشوف المجسم يتكوّن قدامك، ونحنا بنطبعه بجودة 0.12 مم.", "Walk around any object with your phone camera, watch the 3D model build live, and we print it at 0.12mm quality.")}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/scan" className="btn btn-primary text-lg"><Icon name="camera" />{t("امسح من تلفونك", "Scan From Your Phone")}</Link>
            <Link href="/print" className="btn btn-ghost text-lg"><Icon name="upload" />{t("ارفع ملف للطباعة", "Upload a file to print")}</Link>
          </div>
        </div>
      </section>

      {/* ---------- SHOP BY CATEGORY ---------- */}
      <Section title={t("تسوّق حسب الفئة", "Shop by Category")}>
        <div className="grid grid-cols-3 gap-2.5 sm:gap-5">
          {categories.map((c) => (
            <Link key={c.href} href={c.href} className="group relative flex flex-col items-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-b from-[#fb923c] to-[#ea580c] px-2 py-4 text-center text-white shadow-[0_10px_30px_-10px_#ea580c] transition hover:-translate-y-1 sm:gap-3 sm:rounded-3xl sm:p-7">
              <span className="pointer-events-none absolute -top-10 end-[-2.5rem] h-28 w-28 rounded-full bg-white/10" />
              <CategoryIcon name={c.icon} className="h-12 w-12 transition group-hover:scale-110 sm:h-20 sm:w-20" />
              <span className="text-sm font-black leading-tight sm:text-xl">{c.label}</span>
              <span className="text-[11px] font-semibold leading-snug text-white/85 sm:text-sm">{c.sub}</span>
            </Link>
          ))}
        </div>
      </Section>

      {/* ---------- SERVICES MENU ---------- */}
      <Section id="services" title={t("خدماتنا", "Our Services")} sub={t("اختار الخدمة وشوف التفاصيل والأسعار", "Pick a service to see details and prices")}>
        <ServicesMenu />
      </Section>

      {/* ---------- FEATURED ---------- */}
      <Section title={t("منتجات مميزة", "Featured Products")}>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {featured.map((f) => <ProductCard key={f.id} prod={f} />)}
        </div>
      </Section>

      {/* ---------- YOU INVENT IT ---------- */}
      <Section title={t("انت بتخترع", "You Invent It")} sub={t("اختار فكرة أو جيب فكرتك، ونحنا منصممها ومنطبعها باسمك وبألوانك", "Pick an idea or bring your own; we design it and print it with your name and colours")}>
        <div className="grid gap-5 lg:grid-cols-2">
          <IdeaCard
            icon="bulb" color="from-[#2a1f6b] to-[#121540]" title={t("ديكور", "Decor")}
            items={decorIdeas.map(p)} art={<ProductArt art="lamp" className="h-36 w-36" name={t("ليلى", "LAYLA")} base="#7c3aed" text="#fde68a" />}
            cta={t("عندي فكرة", "I Have An Idea")} href="/custom#idea" />
          <IdeaCard
            icon="car" color="from-[#0f2d5c] to-[#121540]" title={t("تعديلات السيارات", "Car Mods")}
            items={carIdeas.map(p)} art={<ProductArt art="knob" className="h-36 w-36" name={t("خالد", "KHALID")} base="#111114" text="#d4a72c" />}
            cta={t("صمّم قطعة سيارتك", "Design Your Car Part")} href="/custom#car" />
        </div>
      </Section>

      <WhatsAppBanner />
    </>
  );
}

function IdeaCard({ icon, color, title, items, art, cta, href }: { icon: string; color: string; title: string; items: string[]; art: React.ReactNode; cta: string; href: string }) {
  return (
    <div className={`relative overflow-hidden rounded-3xl border border-line bg-gradient-to-br ${color} p-6 sm:p-8`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <span className="grid h-12 w-12 place-items-center rounded-2xl grad"><Icon name={icon} className="h-6 w-6 text-white" /></span>
          <h3 className="mt-4 text-2xl font-black">{title}</h3>
        </div>
        <div className="shrink-0 drop-shadow-[0_10px_30px_#8b5cf655]">{art}</div>
      </div>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {items.map((i) => (
          <li key={i} className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2 font-semibold"><Icon name="check" className="h-4 w-4 shrink-0 text-cyan" />{i}</li>
        ))}
      </ul>
      <Link href={href} className="btn btn-primary mt-6">{cta}</Link>
    </div>
  );
}
