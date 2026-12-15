"use client";
/**
 * Live catalog: products + editable prices/settings. The whole site reads from here,
 * so a change in /admin shows on the website immediately (no rebuild).
 *  - Live mode (Supabase keys set): tables `products` + `site_settings`, realtime updates.
 *  - Demo mode: saved in this browser (localStorage), synced across open tabs.
 */
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { supabase } from "./supabase";
import { filaments, printers, installations, deliveryZones, FREE_DELIVERY_OVER, LITHOPHANE_PRICE, SCAN_HOLE_FIX_PRICE, type InstallId, type ZoneId } from "./data";
import { RATES } from "./slicer";

export const CATEGORIES = ["Filament", "Keychain", "Lamp", "Gear Knob", "Wall Art", "Printer", "Decor", "Car Mods"] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_AR: Record<Category, string> = {
  Filament: "فلامنت", Keychain: "ميدالية", Lamp: "مصباح", "Gear Knob": "عصا قير", "Wall Art": "لوحة جدارية", Printer: "طابعة", Decor: "ديكور", "Car Mods": "تعديلات سيارات",
};

export type CatalogProduct = {
  id: string;
  name: string; name_ar: string;
  category: Category;
  description: string; description_ar: string;
  price_single: number;
  price_two: number | null;     // set = product offers the Two Colors option
  images: string[];             // up to 5; image_url = images[0]
  stock: "in_stock" | "on_order";
  visible: boolean;
  featured: boolean;
  art?: string;                 // built-in drawing used when there is no photo
};

export type Settings = {
  filaments: Record<string, { price: number; available: boolean }>;
  printers: Record<string, { price: number }>;
  delivery_days: string;
  install: Record<InstallId, number>;
  rates: { perHour: number; setup: number; minimum: number; markup: number };
  delivery: { zones: Record<ZoneId, { fee: number; available: boolean }>; freeOver: number };
  services: { lithophane: number; scanFix: number; lithoSizes?: Record<"s" | "m" | "l" | "xl", number> };
};

const P = (p: Partial<CatalogProduct> & Pick<CatalogProduct, "id" | "name" | "name_ar" | "category" | "price_single">): CatalogProduct =>
  ({ description: "", description_ar: "", price_two: null, images: [], stock: "in_stock", visible: true, featured: false, ...p });

export const DEFAULT_PRODUCTS: CatalogProduct[] = [
  P({ id: "moon-lamp", name: "Moon Lamp", name_ar: "مصباح القمر", category: "Lamp", price_single: 220, featured: true, art: "moon",
    description: "Printed moon with real surface detail and warm LED", description_ar: "قمر مطبوع بتفاصيل السطح الحقيقية مع إضاءة LED دافئة" }),
  P({ id: "planet-keychain", name: "Planetary Keychain", name_ar: "ميدالية الكواكب", category: "Keychain", price_single: 45, price_two: 65, featured: true, art: "keychain",
    description: "Planet keychain with your name", description_ar: "ميدالية كوكب مع اسمك" }),
  P({ id: "geo-vase", name: "Geometric Vase", name_ar: "مزهرية هندسية", category: "Decor", price_single: 120, featured: true, art: "vase",
    description: "Modern faceted vase", description_ar: "مزهرية بزوايا هندسية عصرية" }),
  P({ id: "gear-knob", name: "Gear knob with name", name_ar: "عصا قير باسمك", category: "Gear Knob", price_single: 95, price_two: 120, art: "knob" }),
  P({ id: "wall-art", name: "3D name wall art", name_ar: "اسم ثلاثي الأبعاد للجدار", category: "Wall Art", price_single: 150, price_two: 180, art: "wall" }),
  P({ id: "name-lamp", name: "Lamp with your name", name_ar: "مصباح باسمك", category: "Lamp", price_single: 220, price_two: 260, art: "lamp" }),
];

export const DEFAULT_SETTINGS: Settings = {
  filaments: Object.fromEntries(filaments.map((f) => [f.id, { price: f.price, available: true }])),
  printers: Object.fromEntries(printers.map((p) => [p.id, { price: p.price }])),
  delivery_days: "7-10",
  install: Object.fromEntries(installations.map((i) => [i.id, i.price])) as Settings["install"],
  rates: { perHour: RATES.machinePerHour, setup: RATES.setup, minimum: RATES.minimum, markup: RATES.materialMarkup },
  delivery: { zones: Object.fromEntries(deliveryZones.map((z) => [z.id, { fee: z.fee || 50, available: z.available }])) as Settings["delivery"]["zones"], freeOver: FREE_DELIVERY_OVER },
  services: { lithophane: LITHOPHANE_PRICE, scanFix: SCAN_HOLE_FIX_PRICE, lithoSizes: { s: LITHOPHANE_PRICE, m: 140, l: 170, xl: 250 } },
};

const LS_P = "3dp-products-v1", LS_S = "3dp-settings-v1", EVT = "3dp-catalog";
const readLS = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } };

type Ctx = {
  products: CatalogProduct[];
  settings: Settings;
  live: boolean;
  saveProduct: (p: CatalogProduct) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  saveSettings: (s: Settings) => Promise<void>;
  uploadImage: (f: File) => Promise<string>;
  resetDemo: () => void;
};
const CatalogCtx = createContext<Ctx | null>(null);

function mergeSettings(s: Partial<Settings> | null): Settings {
  const d = DEFAULT_SETTINGS;
  if (!s) return d;
  return {
    filaments: { ...d.filaments, ...(s.filaments ?? {}) }, printers: { ...d.printers, ...(s.printers ?? {}) },
    delivery_days: s.delivery_days ?? d.delivery_days, install: { ...d.install, ...(s.install ?? {}) }, rates: { ...d.rates, ...(s.rates ?? {}) },
    delivery: { zones: { ...d.delivery.zones, ...(s.delivery?.zones ?? {}) }, freeOver: s.delivery?.freeOver ?? d.delivery.freeOver },
    services: { ...d.services, ...(s.services ?? {}), lithoSizes: { ...d.services.lithoSizes!, ...(s.services?.lithoSizes ?? {}) } },
  };
}

export function CatalogProvider({ children }: { children: React.ReactNode }) {
  const [products, setProducts] = useState<CatalogProduct[]>(DEFAULT_PRODUCTS);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const sb = supabase();

  const load = useCallback(async () => {
    if (sb) {
      const [{ data: pr }, { data: st }] = await Promise.all([
        sb.from("products").select("*").order("sort", { ascending: true }),
        sb.from("site_settings").select("value").eq("key", "site").maybeSingle(),
      ]);
      if (pr) setProducts(pr as CatalogProduct[]);
      setSettings(mergeSettings((st?.value as Settings) ?? null));
      return;
    }
    setProducts(readLS(LS_P, DEFAULT_PRODUCTS));
    setSettings(mergeSettings(readLS<Partial<Settings> | null>(LS_S, null)));
  }, [sb]);

  useEffect(() => {
    load();
    if (sb) {
      const ch = sb.channel("catalog")
        .on("postgres_changes", { event: "*", schema: "public", table: "products" }, load)
        .on("postgres_changes", { event: "*", schema: "public", table: "site_settings" }, load)
        .subscribe();
      return () => { sb.removeChannel(ch); };
    }
    const onStorage = (e: StorageEvent) => { if (e.key === LS_P || e.key === LS_S) load(); };
    window.addEventListener("storage", onStorage);
    window.addEventListener(EVT, load);
    return () => { window.removeEventListener("storage", onStorage); window.removeEventListener(EVT, load); };
  }, [load, sb]);

  const persistLocal = (k: string, v: unknown) => {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch { throw new Error("Browser storage is full: use smaller photos or connect Supabase."); }
    window.dispatchEvent(new Event(EVT));
  };

  const saveProduct = async (p: CatalogProduct) => {
    if (sb) {
      const { error } = await sb.from("products").upsert({ ...p, image_url: p.images[0] ?? null });
      if (error) throw error;
      return load();
    }
    const list = readLS(LS_P, DEFAULT_PRODUCTS);
    const i = list.findIndex((x) => x.id === p.id);
    const next = i >= 0 ? list.map((x) => (x.id === p.id ? p : x)) : [...list, p];
    persistLocal(LS_P, next);
  };
  const deleteProduct = async (id: string) => {
    if (sb) { const { error } = await sb.from("products").delete().eq("id", id); if (error) throw error; return load(); }
    persistLocal(LS_P, readLS(LS_P, DEFAULT_PRODUCTS).filter((x) => x.id !== id));
  };
  const saveSettings = async (s: Settings) => {
    if (sb) { const { error } = await sb.from("site_settings").upsert({ key: "site", value: s }); if (error) throw error; return load(); }
    persistLocal(LS_S, s);
  };
  const uploadImage = async (f: File) => {
    if (sb) {
      const path = `${Date.now()}-${f.name.replace(/[^\w.-]/g, "_")}`;
      const { error } = await sb.storage.from("product-images").upload(path, f, { contentType: f.type });
      if (error) throw error;
      return sb.storage.from("product-images").getPublicUrl(path).data.publicUrl;
    }
    return shrink(f); // demo: small JPEG data URL stored in the browser
  };
  const resetDemo = () => { try { localStorage.removeItem(LS_P); localStorage.removeItem(LS_S); } catch {} window.dispatchEvent(new Event(EVT)); };

  return (
    <CatalogCtx.Provider value={{ products, settings, live: !!sb, saveProduct, deleteProduct, saveSettings, uploadImage, resetDemo }}>
      {children}
    </CatalogCtx.Provider>
  );
}

export function useCatalog() {
  const c = useContext(CatalogCtx);
  if (!c) throw new Error("useCatalog outside CatalogProvider");
  return c;
}

async function shrink(f: File, max = 700): Promise<string> {
  const url = URL.createObjectURL(f);
  const img = new Image(); img.src = url; await img.decode();
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  return c.toDataURL("image/jpeg", 0.78);
}

export const pname = (p: CatalogProduct, lang: "ar" | "en") => (lang === "ar" ? p.name_ar || p.name : p.name || p.name_ar);
export const pdesc = (p: CatalogProduct, lang: "ar" | "en") => (lang === "ar" ? p.description_ar || p.description : p.description || p.description_ar);

/** Lithophane price for a size (from the admin settings). */
export const lithoPrice = (st: Settings, size: "s" | "m" | "l" | "xl") => st.services.lithoSizes?.[size] ?? st.services.lithophane;
