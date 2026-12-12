"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useLang } from "@/lib/i18n";
import { useCart } from "@/lib/cart";
import { Logo } from "./Logo";
import { Icon } from "./Icon";

export function Header() {
  const { t, toggle, lang } = useLang();
  const { count, lastAdded } = useCart();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [bump, setBump] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!lastAdded) return;
    setBump(true); const id = setTimeout(() => setBump(false), 600); return () => clearTimeout(id);
  }, [lastAdded]);

  const nav = [
    { href: "/", label: t("الرئيسية", "Home") },
    { href: "/products", label: t("المنتجات", "Products") },
    { href: "/services", label: t("الخدمات", "Services") },
    { href: "/custom", label: t("حسب الطلب", "Custom") },
    { href: "/about", label: t("من نحن", "About") },
    { href: "/contact", label: t("تواصل", "Contact") },
  ];
  const active = (h: string) => (h === "/" ? path === "/" : path.startsWith(h));

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-space/80 backdrop-blur-xl">
      <div className="grad py-1 text-center text-xs font-bold text-white">
        <span className="inline-flex items-center gap-1.5"><Icon name="pin" className="h-3.5 w-3.5" />{t("التوصيل داخل أبوظبي فقط", "Abu Dhabi Only")} · {t("كل الأسعار شاملة ضريبة 5%", "All prices include 5% VAT")}</span>
      </div>
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2.5">
        <Link href="/" aria-label="3D PLANET" className="shrink-0"><Logo /></Link>
        <nav className="ms-4 hidden items-center gap-1 lg:flex">
          {nav.map((n) => (
            <Link key={n.href} href={n.href}
              className={`rounded-full px-3.5 py-2 text-sm font-semibold transition ${active(n.href) ? "bg-white/10 text-white" : "text-muted hover:text-white"}`}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ms-auto flex items-center gap-2">
          <button onClick={toggle} className="btn btn-ghost !min-h-10 !px-3 text-sm" aria-label="Language">
            <Icon name="globe" className="h-4 w-4" />{lang === "ar" ? "EN" : "عربي"}
          </button>
          <Link href="/cart" className={`btn btn-primary relative !min-h-10 !px-3.5 text-sm ${bump ? "scale-110" : ""}`}>
            <Icon name="cart" className="h-5 w-5" />
            <span className="hidden sm:inline">{t("السلة", "Cart")}</span>
            {count > 0 && <span className="absolute -top-1.5 -end-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-fuchsia px-1 text-[11px] font-black">{count}</span>}
          </Link>
          <button className="btn btn-ghost !min-h-10 !px-3 lg:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-expanded={open}>
            <Icon name={open ? "x" : "menu"} className="h-5 w-5" />
          </button>
        </div>
      </div>
      {open && (
        <nav className="border-t border-line/70 px-4 pb-4 lg:hidden">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className={`block rounded-xl px-3 py-3 font-semibold ${active(n.href) ? "bg-white/10" : "text-muted"}`}>{n.label}</Link>
          ))}
          <Link href="/scan" className="btn btn-primary mt-2 w-full"><Icon name="scan" className="h-5 w-5" />{t("امسح من تلفونك", "Scan From Your Phone")}</Link>
        </nav>
      )}
    </header>
  );
}
