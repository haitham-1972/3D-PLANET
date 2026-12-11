"use client";
import { useLang } from "@/lib/i18n";
import { PageHero, Section } from "@/components/Section";
import { ServicesMenu } from "@/components/ServicesMenu";
import { WhatsAppBanner } from "@/components/WhatsAppBanner";

export default function ServicesPage() {
  const { t } = useLang();
  return (
    <>
      <PageHero title={t("الخدمات", "Services")} sub={t("فلامنت، طباعة 3D، مسح 3D، تصميم، ليزر وطابعات للبيع", "Filament, 3D print, 3D scanning, design, laser and printers for sale")} />
      <Section id="laser" title={t("كل خدماتنا", "Everything we do")}><ServicesMenu /></Section>
      <WhatsAppBanner />
    </>
  );
}
