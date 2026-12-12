"use client";
import Link from "next/link";
import { useLang } from "@/lib/i18n";
import { config, whatsappLink } from "@/lib/config";
import { Logo } from "./Logo";
import { Icon } from "./Icon";

export function Footer() {
  const { t } = useLang();
  const cols = [
    { h: t("تسوّق", "Shop"), l: [["/filaments", t("فلامنت", "Filaments")], ["/printers", t("طابعات للبيع", "Printers For Sale")], ["/products", t("المنتجات", "Products")], ["/custom", t("منتجات باسمك", "Name products")]] },
    { h: t("الخدمات", "Services"), l: [["/print", t("طباعة 3D", "3D Print")], ["/scan", t("مسح 3D من التلفون", "3D Scan from phone")], ["/ai-image-to-3d", t("صورة إلى 3D", "AI Image to 3D")], ["/services", t("تصميم وليزر", "Design & Laser")]] },
    { h: t("الشركة", "Company"), l: [["/about", t("من نحن", "About")], ["/contact", t("تواصل", "Contact")], ["/track", t("تتبع الطلب", "Track order")], ["/admin", t("الإدارة", "Admin")]] },
  ];
  return (
    <footer className="mt-20 border-t border-line/70 bg-space-2/60">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Logo />
          <p className="mt-3 text-xl font-extrabold">{t("انت بتخترع - ونحنا بنطبع", "You Invent It - We Print It")}</p>
          <p className="mt-1 text-muted">{t("ما بتشتري من عندنا - بتخترع عندنا", "You don't just buy from us - you invent with us")}</p>
          <a href={whatsappLink(t("مرحبا 3D PLANET", "Hi 3D PLANET"))} target="_blank" rel="noreferrer" className="btn mt-4 bg-[#25d366] text-[#062b14]">
            <Icon name="whatsapp" />WhatsApp
          </a>
        </div>
        {cols.map((c) => (
          <div key={c.h}>
            <h3 className="mb-3 font-extrabold">{c.h}</h3>
            <ul className="space-y-2 text-muted">
              {c.l.map(([href, label]) => <li key={href}><Link className="hover:text-white" href={href}>{label}</Link></li>)}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line/60 px-4 py-5 text-center text-sm text-muted">
        <p>{t("أبوظبي، الإمارات · التوصيل داخل أبوظبي فقط · الدفع: Apple Pay / Google Pay / بطاقة · لا يوجد دفع عند الاستلام", "Abu Dhabi, UAE · Abu Dhabi delivery only · Pay with Apple Pay / Google Pay / Card · No cash on delivery")}</p>
        <p className="mt-1">© 2026 {config.siteName}</p>
      </div>
    </footer>
  );
}
