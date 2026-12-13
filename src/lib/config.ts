// Central place for every external integration. Each one is OFF until its
// keys are set in .env.local (see .env.example). When OFF the site runs in
// demo mode: orders are stored in the browser and payments are simulated.
export const config = {
  siteName: "3D PLANET",
  city: "Abu Dhabi",
  whatsapp: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "971500000000", // placeholder
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "hello@3dplanet.ae", // placeholder
  supabase: {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL || "",
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
  },
  payments: {
    // "stripe" | "checkout" | "telr" | "network" — any UAE gateway that supports
    // Apple Pay + Google Pay + cards. Server keys stay server-side (no NEXT_PUBLIC).
    provider: process.env.NEXT_PUBLIC_PAYMENT_PROVIDER || "",
    publishableKey: process.env.NEXT_PUBLIC_PAYMENT_PUBLISHABLE_KEY || "",
  },
  bambu: {
    // Live tracking is read server-side from Bambu Cloud (see src/app/api/bambu).
    enabled: process.env.NEXT_PUBLIC_BAMBU_ENABLED === "1",
  },
  scanPipeline: {
    // Backend that turns the phone capture into a repaired, compressed STL.
    endpoint: process.env.NEXT_PUBLIC_SCAN_PIPELINE_URL || "",
  },
};

export const isSupabaseOn = () => !!(config.supabase.url && config.supabase.anonKey);
export const isPaymentsOn = () => !!(config.payments.provider && config.payments.publishableKey);
export const isBambuOn = () => config.bambu.enabled;
export const isScanPipelineOn = () => !!config.scanPipeline.endpoint;
/** Photo -> 3D through /api/scan3d (fal.ai). Needs FAL_KEY on the server. */
export const isImageTo3DOn = () => process.env.NEXT_PUBLIC_IMAGE_TO_3D === "1";

export const whatsappLink = (text: string) =>
  `https://wa.me/${config.whatsapp}?text=${encodeURIComponent(text)}`;
