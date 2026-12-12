"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";

export type Lang = "ar" | "en";
export type Bi = { ar: string; en: string };

type Ctx = {
  lang: Lang;
  dir: "rtl" | "ltr";
  toggle: () => void;
  /** t("نص عربي", "English text") */
  t: (ar: string, en: string) => string;
  /** pick from a {ar,en} object */
  p: (b: Bi) => string;
  /** format AED price */
  aed: (n: number) => string;
};

const LangCtx = createContext<Ctx | null>(null);

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<Lang>("ar");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("3dp-lang");
      if (saved === "en" || saved === "ar") setLang(saved);
    } catch {}
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  const toggle = useCallback(() => setLang((l) => {
    const next = l === "ar" ? "en" : "ar";
    try { localStorage.setItem("3dp-lang", next); } catch {}
    return next;
  }), []);
  const t = useCallback((ar: string, en: string) => (lang === "ar" ? ar : en), [lang]);
  const p = useCallback((b: Bi) => b[lang], [lang]);
  const aed = useCallback(
    (n: number) => {
      const v = Number.isInteger(n) ? n.toLocaleString("en-US") : n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      return lang === "ar" ? `${v} درهم` : `${v} AED`;
    },
    [lang],
  );

  return (
    <LangCtx.Provider value={{ lang, dir: lang === "ar" ? "rtl" : "ltr", toggle, t, p, aed }}>
      {children}
    </LangCtx.Provider>
  );
}

export function useLang() {
  const c = useContext(LangCtx);
  if (!c) throw new Error("useLang outside LangProvider");
  return c;
}
