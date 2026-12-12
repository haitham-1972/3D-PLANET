"use client";
import type { CartItem } from "./cart";
import { supabase } from "./supabase";

export type OrderStatus = "new" | "printing" | "ready" | "delivered";
export const ORDER_STATUSES: { id: OrderStatus; ar: string; en: string }[] = [
  { id: "new", ar: "جديد", en: "New" }, { id: "printing", ar: "قيد الطباعة", en: "Printing" },
  { id: "ready", ar: "جاهز", en: "Ready" }, { id: "delivered", ar: "تم التوصيل", en: "Delivered" },
];
/** older saved orders used other names */
export const normStatus = (s: string): OrderStatus => (["new", "printing", "ready", "delivered"].includes(s) ? (s as OrderStatus) : s === "shipped" ? "ready" : "new");
export type Order = {
  id: string;            // e.g. 3DP-241211-4821
  createdAt: string;
  items: CartItem[];
  subtotal: number;
  delivery: number;
  total: number;
  vat: number;
  zone: string;
  payment: "apple_pay" | "google_pay" | "card";
  customer: { name: string; phone: string; email: string; address: string };
  status: OrderStatus;
  demo: boolean;
};

const LOCAL = "3dp-orders-v1";

export function newOrderId() {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return `3DP-${ymd}-${Math.floor(1000 + Math.random() * 9000)}`;
}

export async function saveOrder(o: Order) {
  const sb = supabase();
  if (sb) {
    const { error } = await sb.from("orders").insert({
      id: o.id, items: o.items, subtotal: o.subtotal, delivery: o.delivery, total: o.total, vat: o.vat,
      zone: o.zone, payment_method: o.payment, customer: o.customer, status: o.status,
    });
    if (error) throw error;
    return;
  }
  const all = localOrders();
  all.unshift(o);
  try { localStorage.setItem(LOCAL, JSON.stringify(all.slice(0, 50))); } catch {}
}

export function localOrders(): Order[] {
  try { return JSON.parse(localStorage.getItem(LOCAL) || "[]"); } catch { return []; }
}

export async function updateOrderStatus(id: string, status: OrderStatus) {
  const sb = supabase();
  if (sb) { const { error } = await sb.from("orders").update({ status }).eq("id", id); if (error) throw error; return; }
  const all = localOrders().map((o) => (o.id === id ? { ...o, status } : o));
  try { localStorage.setItem(LOCAL, JSON.stringify(all)); } catch {}
}

export async function allOrders(): Promise<Order[]> {
  const sb = supabase();
  if (sb) { const { data } = await sb.from("orders").select("*").order("created_at", { ascending: false }).limit(200); return ((data as Order[]) ?? []).map((o) => ({ ...o, status: normStatus(o.status) })); }
  return localOrders().map((o) => ({ ...o, status: normStatus(o.status) }));
}

export async function findOrder(id: string): Promise<Order | null> {
  const sb = supabase();
  if (sb) {
    const { data } = await sb.from("orders").select("*").eq("id", id).maybeSingle();
    return (data as Order) ?? null;
  }
  return localOrders().find((o) => o.id.toUpperCase() === id.trim().toUpperCase()) ?? null;
}
