"use client";
import { createContext, useContext, useEffect, useState } from "react";
import type { Bi } from "./i18n";

export type CartItem = {
  key: string;            // unique line key
  kind: "product" | "filament" | "print" | "printer" | "lithophane" | "scan" | "name";
  name: Bi;
  price: number;          // unit price incl. VAT (incl. installation for printers)
  qty: number;
  details?: Bi[];         // shown under the name
  installation?: { name: Bi; price: number };
};

type Ctx = {
  items: CartItem[];
  count: number;
  subtotal: number;
  add: (item: Omit<CartItem, "key" | "qty"> & { qty?: number; key?: string }) => void;
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  clear: () => void;
  lastAdded: number;
};

const CartCtx = createContext<Ctx | null>(null);
const KEY = "3dp-cart-v1";

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [lastAdded, setLastAdded] = useState(0);

  useEffect(() => {
    try { const raw = localStorage.getItem(KEY); if (raw) setItems(JSON.parse(raw)); } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch {}
  }, [items, loaded]);

  const add: Ctx["add"] = (item) => {
    const key = item.key ?? `${item.kind}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setItems((prev) => {
      const same = prev.find((i) => i.key === key);
      if (same) return prev.map((i) => (i.key === key ? { ...i, qty: i.qty + (item.qty ?? 1) } : i));
      return [...prev, { ...item, key, qty: item.qty ?? 1 }];
    });
    setLastAdded(Date.now());
  };
  const setQty = (key: string, qty: number) =>
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, qty: Math.max(1, qty) } : i)));
  const remove = (key: string) => setItems((prev) => prev.filter((i) => i.key !== key));
  const clear = () => setItems([]);

  const count = items.reduce((s, i) => s + i.qty, 0);
  const subtotal = items.reduce((s, i) => s + i.qty * i.price, 0);

  return (
    <CartCtx.Provider value={{ items, count, subtotal, add, setQty, remove, clear, lastAdded }}>
      {children}
    </CartCtx.Provider>
  );
}

export function useCart() {
  const c = useContext(CartCtx);
  if (!c) throw new Error("useCart outside CartProvider");
  return c;
}
