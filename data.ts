import type { Bi } from "./i18n";

// ---------- Filaments (1 kg spools, price incl. VAT) ----------
export type Filament = {
  id: string; name: string; price: number; density: number; // g/cm³
  desc: Bi; colors: { name: Bi; hex: string }[];
};
const C = (ar: string, en: string, hex: string) => ({ name: { ar, en }, hex });
export const filaments: Filament[] = [
  { id: "pla", name: "PLA", price: 85, density: 1.24,
    desc: { ar: "الأسهل للطباعة، ألوان زاهية، مثالي للديكور", en: "Easiest to print, vivid colours, ideal for decor" },
    colors: [C("أبيض", "White", "#f4f4f2"), C("أسود", "Black", "#1c1c1f"), C("أزرق", "Blue", "#1f5fd6"), C("أحمر", "Red", "#d42a2a"), C("برتقالي", "Orange", "#f0731d"), C("أخضر", "Green", "#1f9d55")] },
  { id: "petg", name: "PETG", price: 95, density: 1.27,
    desc: { ar: "قوي ومقاوم للماء والحرارة", en: "Strong, water and heat resistant" },
    colors: [C("شفاف", "Clear", "#cfe8f3"), C("أسود", "Black", "#202024"), C("أزرق", "Blue", "#2563eb"), C("أبيض", "White", "#efefea")] },
  { id: "abs", name: "ABS", price: 110, density: 1.04,
    desc: { ar: "تحمّل عالي للحرارة، لقطع السيارات", en: "High heat tolerance, great for car parts" },
    colors: [C("أسود", "Black", "#18181b"), C("رمادي", "Grey", "#7b7f86"), C("أبيض", "White", "#ececec")] },
  { id: "tpu", name: "TPU", price: 130, density: 1.21,
    desc: { ar: "مرن مثل المطاط", en: "Flexible, rubber-like" },
    colors: [C("أسود", "Black", "#1d1d20"), C("أحمر", "Red", "#c62828"), C("شفاف", "Clear", "#dbeaf0")] },
  { id: "cf", name: "Carbon Fiber", price: 180, density: 1.3,
    desc: { ar: "خفيف وصلب جداً بلمسة مطفية", en: "Light, very stiff, matte finish" },
    colors: [C("أسود كربون", "Carbon black", "#26272b")] },
  { id: "wood", name: "Wood", price: 120, density: 1.15,
    desc: { ar: "ملمس ورائحة الخشب الطبيعي", en: "Real wood look and feel" },
    colors: [C("خشب فاتح", "Light wood", "#c49a6c"), C("خشب غامق", "Dark wood", "#7a5233")] },
];

// ---------- Featured products ----------
export type Product = { id: string; name: Bi; price: number; art: string; category: string; desc: Bi; nameProduct?: boolean };
export const featured: Product[] = [
  { id: "moon-lamp", name: { ar: "مصباح القمر", en: "Moon Lamp" }, price: 220, art: "moon", category: "decor",
    desc: { ar: "قمر مطبوع بتفاصيل السطح الحقيقية مع إضاءة LED دافئة", en: "Printed moon with real surface detail and warm LED" } },
  { id: "planet-keychain", name: { ar: "ميدالية الكواكب", en: "Planetary Keychain" }, price: 45, art: "keychain", category: "decor", nameProduct: true,
    desc: { ar: "ميدالية كوكب مع اسمك بلونين", en: "Planet keychain with your name in two colours" } },
  { id: "geo-vase", name: { ar: "مزهرية هندسية", en: "Geometric Vase" }, price: 120, art: "vase", category: "decor",
    desc: { ar: "مزهرية بزوايا هندسية عصرية", en: "Modern faceted vase" } },
];

// ---------- Name products (Colour option) ----------
// Price per product: single colour / two colours (incl. VAT)
export const nameProducts = [
  { id: "keychain", name: { ar: "ميدالية باسمك", en: "Name keychain" }, art: "keychain", single: 45, two: 65 },
  { id: "gear-knob", name: { ar: "عصا قير باسمك", en: "Gear knob with name" }, art: "knob", single: 95, two: 120 },
  { id: "wall-art", name: { ar: "اسم ثلاثي الأبعاد للجدار", en: "3D name wall art" }, art: "wall", single: 150, two: 180 },
  { id: "name-lamp", name: { ar: "مصباح باسمك", en: "Lamp with your name" }, art: "lamp", single: 220, two: 260 },
];
export const baseColors = [
  C("برتقالي", "Orange", "#f97316"), C("أزرق", "Blue", "#2563eb"), C("أسود", "Black", "#111114"),
  C("أبيض", "White", "#f5f5f4"), C("أحمر", "Red", "#dc2626"), C("أخضر", "Green", "#16a34a"),
];
export const textColors = [C("أزرق", "Blue", "#3b82f6"), C("أبيض", "White", "#ffffff"), C("أسود", "Black", "#0b0b0d"), C("ذهبي", "Gold", "#d4a72c")];

// ---------- "You Invent It" ----------
export const decorIdeas: Bi[] = [
  { ar: "مصباح باسمك", en: "Lamp with your name" },
  { ar: "مزهرية كوكب زحل", en: "Planet Vase Saturn" },
  { ar: "لوحة جدارية باسمك 3D", en: "Wall Art 3D name" },
  { ar: "حامل جوال على شكل كوكب", en: "Planet Phone Holder" },
  { ar: "حامل مفاتيح وساعة", en: "Key & Watch Holder" },
];
export const carIdeas: Bi[] = [
  { ar: "حامل طبلون مخصص", en: "Custom Dashboard Mount" },
  { ar: "عصا قير باسمك", en: "Gear Knob with name" },
  { ar: "فتحة مكيف مخصصة", en: "Air Vent custom" },
  { ar: "حامل أكواب", en: "Cup Holder" },
  { ar: "ميدالية سيارة", en: "Car Keychain" },
  { ar: "غطاء وسط الجنط", en: "Wheel Center Cap" },
];

// ---------- Printers (on demand) ----------
export type Printer = { id: string; name: string; price: number; specs: Bi[]; tier: Bi };
export const printers: Printer[] = [
  { id: "a1", name: "Bambu Lab A1", price: 1850, tier: { ar: "الأفضل للبداية", en: "Best to start" },
    specs: [{ ar: "حجم طباعة 256×256×256 مم", en: "256×256×256 mm build" }, { ar: "معايرة تلقائية كاملة", en: "Full auto calibration" }, { ar: "يدعم AMS lite متعدد الألوان", en: "AMS lite multi-colour ready" }] },
  { id: "p1s", name: "Bambu Lab P1S", price: 3200, tier: { ar: "الأكثر طلباً", en: "Most popular" },
    specs: [{ ar: "هيكل مغلق لـ ABS وASA", en: "Enclosed for ABS / ASA" }, { ar: "سرعة حتى 500 مم/ث", en: "Up to 500 mm/s" }, { ar: "يدعم AMS 16 لون", en: "AMS up to 16 colours" }] },
  { id: "x1c", name: "Bambu Lab X1 Carbon", price: 5500, tier: { ar: "احترافي", en: "Professional" },
    specs: [{ ar: "ليدار وذكاء اصطناعي لكشف الأخطاء", en: "Lidar + AI failure detection" }, { ar: "فوهة فولاذ مقسّى لألياف الكربون", en: "Hardened nozzle for carbon fibre" }, { ar: "شاشة لمس 5 إنش", en: "5\" touchscreen" }] },
];
export const installations = [
  { id: "none", name: { ar: "بدون تركيب", en: "No Installation" }, price: 0 },
  { id: "company", name: { ar: "تركيب في الشركة", en: "Installation at Company" }, price: 100 },
  { id: "home", name: { ar: "تركيب في المنزل", en: "Installation at Home" }, price: 200 },
] as const;
export type InstallId = (typeof installations)[number]["id"];
export const printerOffer: Bi[] = [
  { ar: "2 فلامنت مجاناً: PLA + PETG", en: "2 Filaments FREE: PLA + PETG" },
  { ar: "5 ملفات STL مجاناً", en: "5 STL files FREE" },
  { ar: "ورشة عمل ساعة مجاناً", en: "1 Hour Workshop FREE" },
];

// ---------- Delivery ----------
export const FREE_DELIVERY_OVER = 300;
export const deliveryZones = [
  { id: "auh", name: { ar: "مدينة أبوظبي", en: "Abu Dhabi City" }, fee: 25, available: true },
  { id: "outer", name: { ar: "بني ياس / الشهامة / مصفح", en: "Baniyas / Shahama / Mussafah" }, fee: 40, available: true },
  { id: "alain", name: { ar: "العين (قريباً)", en: "Al Ain (Coming Soon)" }, fee: 0, available: false },
  { id: "dubai", name: { ar: "دبي (قريباً)", en: "Dubai (Coming Soon)" }, fee: 0, available: false },
] as const;
export type ZoneId = (typeof deliveryZones)[number]["id"];

// ---------- Fixed print quality ----------
export const QUALITY = { ar: "عالية - 0.12 مم", en: "High - 0.12mm" };
export const LITHOPHANE_PRICE = 110;
export const SCAN_HOLE_FIX_PRICE = 30;
