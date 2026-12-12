"use client";
import { isBambuOn } from "./config";

export type PrintStatus = {
  state: "queued" | "heating" | "printing" | "finished" | "failed";
  progress: number; layer: number; totalLayers: number; remainingMin: number; printer: string;
};

/**
 * Live: GET /api/bambu/status?order=… (server talks to Bambu Cloud / printer MQTT
 * with the shop's account token, never exposed to the browser).
 * Demo: progress derived from the order time so the page feels alive.
 */
export async function getPrintStatus(orderId: string, createdAt: string): Promise<PrintStatus> {
  if (isBambuOn()) {
    const r = await fetch(`/api/bambu/status?order=${encodeURIComponent(orderId)}`);
    return r.json();
  }
  const mins = (Date.now() - new Date(createdAt).getTime()) / 60000;
  const total = 180, totalLayers = 917;
  if (mins < 2) return { state: "queued", progress: 0, layer: 0, totalLayers, remainingMin: total, printer: "P1S-01" };
  if (mins < 4) return { state: "heating", progress: 1, layer: 0, totalLayers, remainingMin: total, printer: "P1S-01" };
  const pct = Math.min(100, Math.round(((mins - 4) / total) * 100));
  return { state: pct >= 100 ? "finished" : "printing", progress: pct, layer: Math.round((pct / 100) * totalLayers), totalLayers, remainingMin: Math.max(0, Math.round(total - (mins - 4))), printer: "P1S-01" };
}
