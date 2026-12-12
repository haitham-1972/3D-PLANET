"use client";
import Link from "next/link";
import { useLang } from "@/lib/i18n";

/** The big glowing scanner icon. Tap -> opens the in-app phone scanner. */
export function ScannerButton({ size = "lg" }: { size?: "lg" | "md" | "hero" }) {
  const { t } = useLang();
  const box = size === "lg" ? "h-56 w-56 sm:h-64 sm:w-64" : size === "hero" ? "h-36 w-36 sm:h-56 sm:w-56 lg:h-64 lg:w-64" : "h-36 w-36";
  return (
    <Link href="/scan" className="group flex flex-col items-center gap-4 text-center" aria-label={t("امسح من تلفونك", "Scan From Your Phone")}>
      <span className={`relative grid ${box} place-items-center rounded-[2.5rem] grad glow transition group-hover:scale-105`}>
        <span className="absolute inset-3 rounded-[2rem] border-2 border-white/25" />
        {/* corner brackets */}
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full p-5 text-white" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round">
          <path d="M8 26V12a4 4 0 0 1 4-4h14M74 8h14a4 4 0 0 1 4 4v14M92 74v14a4 4 0 0 1-4 4H74M26 92H12a4 4 0 0 1-4-4V74" />
        </svg>
        {/* phone + cube */}
        <svg viewBox="0 0 100 100" className="relative h-1/2 w-1/2 text-white" fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round">
          <path d="M50 14l28 16v32L50 78 22 62V30z" fill="#ffffff22" />
          <path d="M22 30l28 16 28-16M50 46v32" />
        </svg>
        <span className="pointer-events-none absolute inset-x-6 top-1/2 h-1 rounded bg-cyan shadow-[0_0_18px_4px_#22d3ee] scanline" />
      </span>
      <span className={size === "hero" ? "text-base font-black sm:text-2xl" : "text-xl font-black sm:text-2xl"}>
        {t("امسح من تلفونك", "Scan From Your Phone")}
        <span className={size === "hero" ? "block text-xs font-semibold text-muted sm:text-base" : "block text-base font-semibold text-muted"}>{t("Scan From Your Phone", "امسح من تلفونك")}</span>
      </span>
    </Link>
  );
}
