"use client";
import { LangProvider } from "@/lib/i18n";
import { CartProvider } from "@/lib/cart";
import { PreviewNav } from "./PreviewNav";
import { CatalogProvider } from "@/lib/catalog";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <LangProvider>
      <CatalogProvider><CartProvider><PreviewNav />{children}</CartProvider></CatalogProvider>
    </LangProvider>
  );
}
