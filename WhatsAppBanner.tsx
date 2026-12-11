"use client";
import { useLang } from "@/lib/i18n";
import { whatsappLink } from "@/lib/config";
import { Icon } from "./Icon";

export function WhatsAppBanner() {
  const { t } = useLang();
  return (
    <section className="mx-auto max-w-7xl px-4">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-l from-[#0d3b2a] via-[#0f2f44] to-[#2b1c5c] p-6 sm:p-10">
        <div className="absolute -top-16 -end-10 h-56 w-56 rounded-full bg-[#25d366]/25 blur-3xl" />
        <div className="relative flex flex-col items-start gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-2xl font-black sm:text-3xl">{t("تحتاج طباعة 3D مخصصة؟", "Need a custom 3D print?")}</h2>
            <p className="mt-1 text-white/80">{t("احكي معنا على واتساب وابعتلنا فكرتك أو صورتها", "Chat with us on WhatsApp and send us your idea or a photo")}</p>
          </div>
          <a href={whatsappLink(t("مرحبا، بدي طباعة 3D مخصصة", "Hi, I need a custom 3D print"))} target="_blank" rel="noreferrer"
            className="btn shrink-0 bg-[#25d366] text-lg text-[#062b14] shadow-[0_10px_40px_-10px_#25d366]">
            <Icon name="whatsapp" className="h-6 w-6" />{t("تواصل على واتساب", "Chat on WhatsApp")}
          </a>
        </div>
      </div>
    </section>
  );
}
