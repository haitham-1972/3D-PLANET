"use client";
import { useEffect, useRef, useState } from "react";
import { useLang } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";
import { isSupabaseOn } from "@/lib/config";
import { filaments, printers, installations, deliveryZones } from "@/lib/data";
import { useCatalog, CATEGORIES, CATEGORY_AR, DEFAULT_SETTINGS, lithoPrice, type CatalogProduct, type Category, type Settings } from "@/lib/catalog";
import { LITHO_SIZES } from "@/lib/lithophane";
import { allOrders, updateOrderStatus, ORDER_STATUSES, type Order, type OrderStatus } from "@/lib/orders";
import { ProductVisual } from "@/components/ProductCard";
import { Icon } from "@/components/Icon";

/* ---------------- login ---------------- */
// Demo: one shared password (change NEXT_PUBLIC_ADMIN_PASSWORD). Live: Supabase Auth email + password.
const DEMO_PASSWORD = process.env.NEXT_PUBLIC_ADMIN_PASSWORD || "1234";
const SESSION = "3dp-admin";

export default function AdminPage() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  useEffect(() => {
    const sb = supabase();
    if (sb) { sb.auth.getSession().then(({ data }) => setAuthed(!!data.session)); return; }
    try { setAuthed(sessionStorage.getItem(SESSION) === "1"); } catch { setAuthed(false); }
  }, []);
  if (authed === null) return <div className="min-h-[60vh]" />;
  if (!authed) return <Login onOk={() => setAuthed(true)} />;
  return <Dashboard onLogout={async () => { await supabase()?.auth.signOut(); try { sessionStorage.removeItem(SESSION); } catch {} setAuthed(false); }} />;
}

function Login({ onOk }: { onOk: () => void }) {
  const { t } = useLang();
  const live = isSupabaseOn();
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    if (live) {
      const { error } = await supabase()!.auth.signInWithPassword({ email, password: pw });
      if (error) return setErr(t("الإيميل أو كلمة المرور غلط", "Wrong email or password"));
      return onOk();
    }
    if (pw !== DEMO_PASSWORD) return setErr(t("كلمة المرور غلط", "Wrong password"));
    try { sessionStorage.setItem(SESSION, "1"); } catch {}
    onOk();
  }
  return (
    <div className="mx-auto max-w-sm px-4 py-20">
      <span className="grid h-14 w-14 place-items-center rounded-2xl grad"><Icon name="lock" className="h-7 w-7 text-white" /></span>
      <h1 className="mt-4 text-3xl font-black">{t("دخول الإدارة", "Admin login")}</h1>
      <form onSubmit={submit} className="mt-6 space-y-3">
        {live && <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@3dplanet.ae" dir="ltr" autoComplete="username" />}
        <input className="input" type="password" required value={pw} onChange={(e) => setPw(e.target.value)} placeholder={t("كلمة المرور", "Password")} dir="ltr" autoComplete="current-password" autoFocus />
        <button className="btn btn-primary w-full">{t("دخول", "Log in")}</button>
        {err && <p className="text-red-300">{err}</p>}
      </form>
    </div>
  );
}

/* ---------------- dashboard ---------------- */
type Tab = "products" | "filaments" | "printers" | "rates" | "delivery" | "orders";

function Dashboard({ onLogout }: { onLogout: () => void }) {
  const { t } = useLang();
  const { live, resetDemo } = useCatalog();
  const [tab, setTab] = useState<Tab>("products");
  const tabs: [Tab, string, string][] = [
    ["products", t("المنتجات", "Products"), "layers"], ["filaments", t("الفلامنت", "Filaments"), "spool"],
    ["printers", t("الطابعات", "Printers"), "printer"], ["rates", t("أسعار الطباعة", "Print rates"), "scale"], ["delivery", t("التوصيل والخدمات", "Delivery & services"), "truck"], ["orders", t("الطلبات", "Orders"), "cart"],
  ];
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-black">{t("لوحة الإدارة", "Admin")}</h1>
        <div className="flex flex-wrap items-center gap-2">
          {!live && <span className="chip bg-amber-400/15 text-amber-200">{t("وضع تجريبي: التعديلات محفوظة بهالمتصفح فقط", "Demo mode: changes are saved in this browser only")}</span>}
          {!live && <button className="btn btn-ghost !min-h-9 text-sm" onClick={resetDemo}>{t("رجّع الافتراضي", "Reset to defaults")}</button>}
          <button className="btn btn-ghost !min-h-9 text-sm" onClick={onLogout}>{t("خروج", "Log out")}</button>
        </div>
      </div>
      <div className="mt-6 flex gap-2 overflow-x-auto pb-2 no-scrollbar">
        {tabs.map(([id, label, icon]) => (
          <button key={id} onClick={() => setTab(id)} className={`btn shrink-0 !min-h-11 ${tab === id ? "btn-primary" : "btn-ghost"}`}><Icon name={icon} className="h-4 w-4" />{label}</button>
        ))}
      </div>
      <div className="mt-5">
        {tab === "products" && <ProductsTab />}
        {tab === "filaments" && <SettingsTab kind="filaments" />}
        {tab === "printers" && <SettingsTab kind="printers" />}
        {tab === "rates" && <SettingsTab kind="rates" />}
        {tab === "delivery" && <SettingsTab kind="delivery" />}
        {tab === "orders" && <OrdersTab />}
      </div>
    </div>
  );
}

/* ---------------- products ---------------- */
function ProductsTab() {
  const { t, aed, lang } = useLang();
  const { products, saveProduct, deleteProduct } = useCatalog();
  const [editing, setEditing] = useState<CatalogProduct | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const blank = (): CatalogProduct => ({ id: `p-${Date.now().toString(36)}`, name: "", name_ar: "", category: "Decor", description: "", description_ar: "", price_single: 0, price_two: null, images: [], stock: "in_stock", visible: true, featured: false });
  const act = async (f: () => Promise<void>) => { setErr(""); try { await f(); } catch (e) { setErr(String((e as Error).message ?? e)); } };

  if (editing) return <ProductForm initial={editing} onCancel={() => setEditing(null)} onSaved={() => setEditing(null)} />;
  return (
    <div className="space-y-4">
      <button className="btn btn-primary text-lg" onClick={() => setEditing(blank())}><Icon name="sparkle" />{t("+ أضف منتج جديد", "+ Add New Product")}</button>
      {err && <p className="text-red-300">{err}</p>}
      <div className="space-y-2">
        {products.map((p) => (
          <div key={p.id} className={`flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card p-3 ${p.visible ? "" : "opacity-55"}`}>
            <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#14174a]"><ProductVisual prod={p} name="A" /></div>
            <div className="min-w-0 flex-1">
              <b className="block truncate">{lang === "ar" ? p.name_ar || p.name : p.name || p.name_ar}</b>
              <span className="text-sm text-muted">{lang === "ar" ? CATEGORY_AR[p.category] : p.category} · {p.stock === "in_stock" ? t("متوفر", "In Stock") : t("حسب الطلب", "On Order")}{p.featured ? ` · ★ ${t("مميز", "Featured")}` : ""}</span>
            </div>
            <div className="text-end text-sm">
              <div><span className="text-muted">{t("لون واحد", "Single")}: </span><b>{aed(p.price_single)}</b></div>
              {p.price_two != null && <div><span className="text-muted">{t("لونين", "Two")}: </span><b>{aed(p.price_two)}</b></div>}
            </div>
            <div className="flex gap-1.5">
              <button className="btn btn-ghost !min-h-10 !px-3 text-sm" onClick={() => act(() => saveProduct({ ...p, visible: !p.visible }))}>
                <Icon name="eye" className="h-4 w-4" />{p.visible ? t("إخفاء", "Hide") : t("إظهار", "Show")}
              </button>
              <button className="btn btn-ghost !min-h-10 !px-3 text-sm" onClick={() => setEditing(p)}><Icon name="pen" className="h-4 w-4" />{t("تعديل", "Edit")}</button>
              {confirmDel === p.id ? (
                <>
                  <button className="btn !min-h-10 !px-3 bg-red-500 text-sm text-white" onClick={() => act(() => deleteProduct(p.id)).then(() => setConfirmDel(null))}>{t("أكيد احذف", "Yes, delete")}</button>
                  <button className="btn btn-ghost !min-h-10 !px-3 text-sm" onClick={() => setConfirmDel(null)}>{t("لا", "No")}</button>
                </>
              ) : (
                <button className="btn btn-ghost !min-h-10 !px-3 text-sm text-red-300" onClick={() => setConfirmDel(p.id)}><Icon name="trash" className="h-4 w-4" />{t("حذف", "Delete")}</button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ProductForm({ initial, onCancel, onSaved }: { initial: CatalogProduct; onCancel: () => void; onSaved: () => void }) {
  const { t, lang } = useLang();
  const { saveProduct, uploadImage } = useCatalog();
  const [p, setP] = useState<CatalogProduct>(initial);
  const [twoOn, setTwoOn] = useState(initial.price_two != null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const set = <K extends keyof CatalogProduct>(k: K, v: CatalogProduct[K]) => setP((x) => ({ ...x, [k]: v }));

  async function addFiles(files: FileList | File[]) {
    const list = Array.from(files).filter((f) => /image\/(jpeg|png)/.test(f.type)).slice(0, 5 - p.images.length);
    if (!list.length) return;
    setBusy(true); setErr("");
    try { const urls = await Promise.all(list.map(uploadImage)); setP((x) => ({ ...x, images: [...x.images, ...urls].slice(0, 5) })); }
    catch (e) { setErr(String((e as Error).message ?? e)); }
    setBusy(false);
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!p.name.trim() && !p.name_ar.trim()) return setErr(t("اكتب اسم المنتج", "Enter a product name"));
    if (!(p.price_single > 0)) return setErr(t("اكتب السعر", "Enter a price"));
    if (twoOn && !((p.price_two ?? 0) > 0)) return setErr(t("اكتب سعر اللونين", "Enter the two-colour price"));
    setBusy(true); setErr("");
    try { await saveProduct({ ...p, price_two: twoOn ? p.price_two : null }); onSaved(); }
    catch (e2) { setErr(String((e2 as Error).message ?? e2)); setBusy(false); }
  }

  return (
    <form onSubmit={save} className="grid gap-6 rounded-3xl border border-violet/50 bg-card p-5 sm:p-7 lg:grid-cols-[1fr_1.2fr]">
      <div>
        <h2 className="mb-3 text-xl font-black">{initial.name || initial.name_ar ? t("تعديل المنتج", "Edit product") : t("منتج جديد", "New product")}</h2>
        <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files); }}
          onClick={() => p.images.length < 5 && input.current?.click()}
          className={`grid min-h-40 cursor-pointer place-items-center rounded-2xl border-2 border-dashed p-5 text-center ${drag ? "border-cyan bg-cyan/10" : "border-line bg-white/5 hover:border-violet"}`}>
          <div>
            <Icon name="image" className="mx-auto h-9 w-9 text-violet" />
            <p className="mt-1 font-bold">{busy ? t("جاري الرفع…", "Uploading…") : t("اسحب الصور هنا أو اضغط", "Drag & drop photos or tap")}</p>
            <p className="text-sm text-muted">JPG, PNG · {t("حتى 5 صور", "up to 5 photos")} ({p.images.length}/5)</p>
          </div>
          <input ref={input} type="file" accept="image/jpeg,image/png" multiple className="sr-only" onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }} />
        </div>
        {p.images.length > 0 && (
          <div className="mt-3 grid grid-cols-5 gap-2">
            {p.images.map((src, i) => (
              <div key={i} className="relative aspect-square overflow-hidden rounded-xl border border-line">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" className="h-full w-full object-cover" />
                {i === 0 && <span className="absolute bottom-0 inset-x-0 bg-violet/90 text-center text-[10px] font-bold">{t("الرئيسية", "Main")}</span>}
                <button type="button" aria-label={t("حذف", "Remove")} onClick={() => set("images", p.images.filter((_, k) => k !== i))} className="absolute top-1 end-1 grid h-6 w-6 place-items-center rounded-full bg-black/70"><Icon name="x" className="h-3.5 w-3.5" /></button>
                {i > 0 && <button type="button" aria-label={t("اجعلها الرئيسية", "Make main")} onClick={() => set("images", [src, ...p.images.filter((_, k) => k !== i)])} className="absolute top-1 start-1 grid h-6 w-6 place-items-center rounded-full bg-black/70 text-xs">★</button>}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <L label={t("اسم المنتج (عربي)", "Product name (Arabic)")}><input className="input" dir="rtl" value={p.name_ar} onChange={(e) => set("name_ar", e.target.value)} /></L>
          <L label={t("اسم المنتج (إنجليزي)", "Product name (English)")}><input className="input" dir="ltr" value={p.name} onChange={(e) => set("name", e.target.value)} /></L>
        </div>
        <L label={t("الفئة", "Category")}>
          <select className="input" value={p.category} onChange={(e) => set("category", e.target.value as Category)}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{lang === "ar" ? `${CATEGORY_AR[c]} · ${c}` : c}</option>)}
          </select>
        </L>
        <div className="grid gap-3 sm:grid-cols-2">
          <L label={t("الوصف (عربي)", "Description (Arabic)")}><textarea className="input min-h-20" dir="rtl" value={p.description_ar} onChange={(e) => set("description_ar", e.target.value)} /></L>
          <L label={t("الوصف (إنجليزي)", "Description (English)")}><textarea className="input min-h-20" dir="ltr" value={p.description} onChange={(e) => set("description", e.target.value)} /></L>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <L label={t("السعر - لون واحد (درهم)", "Price Single Color (AED)")}><input className="input" type="number" min={0} step="1" inputMode="decimal" value={p.price_single || ""} onChange={(e) => set("price_single", +e.target.value)} /></L>
          <L label={<span className="flex items-center justify-between gap-2">{t("السعر - لونين (درهم)", "Price Two Colors (AED)")}<Toggle on={twoOn} onChange={setTwoOn} /></span>}>
            <input className="input disabled:opacity-40" type="number" min={0} step="1" inputMode="decimal" disabled={!twoOn} value={twoOn ? p.price_two ?? "" : ""} placeholder={twoOn ? "" : t("ما في خيار لونين", "No two-colour option")} onChange={(e) => set("price_two", +e.target.value)} />
          </L>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <L label={t("المخزون", "Stock")}>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-white/5 p-1">
              {([["in_stock", t("متوفر", "In Stock")], ["on_order", t("حسب الطلب", "On Order")]] as const).map(([v, l]) => (
                <button type="button" key={v} onClick={() => set("stock", v)} className={`min-h-10 rounded-lg text-sm font-bold ${p.stock === v ? "bg-violet" : "text-muted"}`}>{l}</button>
              ))}
            </div>
          </L>
          <L label={t("إظهار / إخفاء", "Show / Hide")}><div className="flex min-h-11 items-center gap-2"><Toggle on={p.visible} onChange={(v) => set("visible", v)} /><span className="text-sm">{p.visible ? t("ظاهر بالموقع", "Shown on site") : t("مخفي", "Hidden")}</span></div></L>
          <L label={t("منتج مميز بالرئيسية", "Featured on Home")}><div className="flex min-h-11 items-center gap-2"><Toggle on={p.featured} onChange={(v) => set("featured", v)} /></div></L>
        </div>
        {err && <p className="text-red-300">{err}</p>}
        <div className="flex gap-2">
          <button disabled={busy} className="btn btn-primary flex-1 text-lg"><Icon name="check" />{t("احفظ", "Save")}</button>
          <button type="button" onClick={onCancel} className="btn btn-ghost">{t("إلغاء", "Cancel")}</button>
        </div>
      </div>
    </form>
  );
}

/* ---------------- filaments / printers / rates ---------------- */
function SettingsTab({ kind }: { kind: "filaments" | "printers" | "rates" | "delivery" }) {
  const { t, p, aed } = useLang();
  const { settings, saveSettings } = useCatalog();
  const [s, setS] = useState<Settings>(settings);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => setS(settings), [settings]);
  const dirty = JSON.stringify(s) !== JSON.stringify(settings);
  async function save() {
    setErr("");
    try { await saveSettings(s); setSaved(true); setTimeout(() => setSaved(false), 2500); } catch (e) { setErr(String((e as Error).message ?? e)); }
  }
  const num = (v: string) => Math.max(0, +v || 0);

  return (
    <div className="space-y-4">
      {kind === "filaments" && (
        <div className="space-y-2">
          {filaments.map((f) => {
            const v = s.filaments[f.id];
            return (
              <div key={f.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-card p-4">
                <span className="h-10 w-10 rounded-full border border-white/20" style={{ background: f.colors[0].hex }} />
                <b className="w-32 text-lg">{f.name}</b>
                <label className="flex items-center gap-2"><span className="text-sm text-muted">{t("السعر", "Price")}</span>
                  <input className="input !w-28" type="number" min={0} value={v.price} onChange={(e) => setS({ ...s, filaments: { ...s.filaments, [f.id]: { ...v, price: num(e.target.value) } } })} /> <span className="text-sm">AED</span></label>
                <div className="ms-auto grid grid-cols-2 gap-1 rounded-xl bg-white/5 p-1">
                  {([[true, t("متوفر", "Available")], [false, t("نفذت الكمية", "Out of Stock")]] as const).map(([a, l]) => (
                    <button key={String(a)} onClick={() => setS({ ...s, filaments: { ...s.filaments, [f.id]: { ...v, available: a } } })}
                      className={`min-h-10 rounded-lg px-3 text-sm font-bold ${v.available === a ? (a ? "bg-emerald-500 text-black" : "bg-red-500 text-white") : "text-muted"}`}>{l}</button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {kind === "printers" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2 rounded-3xl border border-line bg-card p-5">
            <h3 className="font-black">{t("أسعار الطابعات", "Printer prices")}</h3>
            {printers.map((pr) => (
              <label key={pr.id} className="flex items-center justify-between gap-3"><span className="font-bold">{pr.name}</span>
                <span className="flex items-center gap-2"><input className="input !w-32" type="number" min={0} value={s.printers[pr.id].price} onChange={(e) => setS({ ...s, printers: { ...s.printers, [pr.id]: { price: num(e.target.value) } } })} />AED</span></label>
            ))}
            <label className="flex items-center justify-between gap-3 border-t border-line pt-3"><span className="font-bold">{t("مدة التوصيل (أيام)", "Delivery time (days)")}</span>
              <input className="input !w-32" dir="ltr" value={s.delivery_days} onChange={(e) => setS({ ...s, delivery_days: e.target.value })} placeholder="7-10" /></label>
          </div>
          <div className="space-y-2 rounded-3xl border border-line bg-card p-5">
            <h3 className="font-black">{t("أسعار التركيب", "Installation prices")}</h3>
            {installations.map((i) => (
              <label key={i.id} className="flex items-center justify-between gap-3"><span className="font-bold">{t(i.name.ar, i.name.en)}</span>
                <span className="flex items-center gap-2"><input className="input !w-32" type="number" min={0} value={s.install[i.id]} onChange={(e) => setS({ ...s, install: { ...s.install, [i.id]: num(e.target.value) } })} />AED</span></label>
            ))}
          </div>
        </div>
      )}

      {kind === "rates" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3 rounded-3xl border border-line bg-card p-5">
            <h3 className="font-black">{t("أسعار طباعة 3D (جودة 0.12 مم)", "3D print rates (0.12mm quality)")}</h3>
            {([["perHour", t("السعر لكل ساعة طباعة", "Price per printer hour"), "AED"], ["setup", t("رسوم التجهيز لكل طلب", "Setup fee per job"), "AED"], ["minimum", t("الحد الأدنى للطلب", "Minimum per job"), "AED"], ["markup", t("مضاعف سعر المادة (× سعر الغرام)", "Material markup (× cost per gram)"), "×"]] as const).map(([k, l, u]) => (
              <label key={k} className="flex items-center justify-between gap-3"><span className="font-bold">{l}</span>
                <span className="flex items-center gap-2"><input className="input !w-28" type="number" min={0} step={k === "markup" ? "0.1" : "0.5"} value={s.rates[k]} onChange={(e) => setS({ ...s, rates: { ...s.rates, [k]: num(e.target.value) } })} /><span className="w-8">{u}</span></span></label>
            ))}
          </div>
          <div className="rounded-3xl border border-line bg-card p-5 text-sm">
            <h3 className="font-black">{t("مثال", "Example")}</h3>
            <p className="mt-1 text-muted">{t("قطعة PLA وزنها 100 غ وبتاخد 4 ساعات:", "A 100 g PLA part that takes 4 hours:")}</p>
            {(() => {
              const mat = 100 * (s.filaments.pla.price / 1000) * s.rates.markup;
              const price = Math.max(s.rates.minimum, Math.ceil(s.rates.setup + mat + 4 * s.rates.perHour));
              return <p className="mt-2 text-2xl font-black">{aed(price)}</p>;
            })()}
            <p className="mt-1 text-muted">{t("التجهيز + المادة + 4 × سعر الساعة، ومش أقل من الحد الأدنى.", "Setup + material + 4 × hourly rate, never below the minimum.")}</p>
          </div>
        </div>
      )}

      {kind === "delivery" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3 rounded-3xl border border-line bg-card p-5">
            <h3 className="font-black">{t("أسعار التوصيل", "Delivery fees")}</h3>
            {deliveryZones.map((z) => {
              const v = s.delivery.zones[z.id];
              return (
                <div key={z.id} className="flex flex-wrap items-center justify-between gap-3">
                  <span className="font-bold">{p(z.name).replace(/ ?\((قريباً|Coming Soon)\)/, "")}</span>
                  <span className="flex items-center gap-2">
                    <input className="input !w-24" type="number" min={0} value={v.fee} onChange={(e) => setS({ ...s, delivery: { ...s.delivery, zones: { ...s.delivery.zones, [z.id]: { ...v, fee: num(e.target.value) } } } })} />AED
                    <span className="grid grid-cols-2 gap-1 rounded-xl bg-white/5 p-1">
                      {([[true, t("مفعّل", "On")], [false, t("قريباً", "Soon")]] as const).map(([a, l]) => (
                        <button key={String(a)} onClick={() => setS({ ...s, delivery: { ...s.delivery, zones: { ...s.delivery.zones, [z.id]: { ...v, available: a } } } })}
                          className={`min-h-9 rounded-lg px-3 text-sm font-bold ${v.available === a ? (a ? "bg-emerald-500 text-black" : "bg-white/20") : "text-muted"}`}>{l}</button>
                      ))}
                    </span>
                  </span>
                </div>
              );
            })}
            <label className="flex items-center justify-between gap-3 border-t border-line pt-3"><span className="font-bold">{t("توصيل مجاني للطلبات فوق", "Free delivery on orders over")}</span>
              <span className="flex items-center gap-2"><input className="input !w-24" type="number" min={0} value={s.delivery.freeOver} onChange={(e) => setS({ ...s, delivery: { ...s.delivery, freeOver: num(e.target.value) } })} />AED</span></label>
          </div>
          <div className="space-y-3 rounded-3xl border border-line bg-card p-5">
            <h3 className="font-black">{t("أسعار الخدمات", "Service prices")}</h3>
            <b className="block">{t("ليثوفين حسب الحجم", "Lithophane by size")}</b>
            {LITHO_SIZES.map((z) => (
              <label key={z.id} className="flex items-center justify-between gap-3"><span className="font-bold">{t(`${z.ar} · ${z.cm} سم`, `${z.en} · ${z.cm} cm`)}</span>
                <span className="flex items-center gap-2"><input className="input !w-24" type="number" min={0} value={lithoPrice(s, z.id)}
                  onChange={(e) => { const sizes = { ...DEFAULT_SETTINGS.services.lithoSizes!, ...s.services.lithoSizes, [z.id]: num(e.target.value) }; setS({ ...s, services: { ...s.services, lithoSizes: sizes, lithophane: sizes.s } }); }} />AED</span></label>
            ))}
            <label className="flex items-center justify-between gap-3"><span className="font-bold">{t("إصلاح فتحات المسح", "Scan hole fix")}</span>
              <span className="flex items-center gap-2"><input className="input !w-24" type="number" min={0} value={s.services.scanFix} onChange={(e) => setS({ ...s, services: { ...s.services, scanFix: num(e.target.value) } })} />AED</span></label>
            <p className="text-sm text-muted">{t("منتجات الديكور وتعديلات السيارات: أضفها من تبويب المنتجات بالسعر اللي بدك ياه.", "Decor and car mod items: add them in the Products tab with any price you want.")}</p>
          </div>
        </div>
      )}

      <div className="sticky bottom-3 flex items-center gap-3">
        <button disabled={!dirty} onClick={save} className="btn btn-primary text-lg"><Icon name="check" />{t("احفظ التغييرات", "Save changes")}</button>
        {saved && <span className="font-bold text-emerald-300">{t("انحفظ ✓ الموقع تحدّث", "Saved ✓ the website is updated")}</span>}
        {dirty && <button onClick={() => setS(settings)} className="btn btn-ghost">{t("تراجع", "Undo")}</button>}
        {err && <span className="text-red-300">{err}</span>}
      </div>
    </div>
  );
}

/* ---------------- orders ---------------- */
function OrdersTab() {
  const { t, p, aed, lang } = useLang();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<OrderStatus | "all">("all");
  useEffect(() => { allOrders().then(setOrders); }, []);
  if (!orders) return null;
  const list = filter === "all" ? orders : orders.filter((o) => o.status === filter);
  const color: Record<OrderStatus, string> = { new: "bg-cyan/20 text-cyan", printing: "bg-violet/25 text-violet-200", ready: "bg-amber-400/20 text-amber-200", delivered: "bg-emerald-500/20 text-emerald-300" };

  async function change(id: string, s: OrderStatus) {
    await updateOrderStatus(id, s);
    setOrders((os) => os!.map((o) => (o.id === id ? { ...o, status: s } : o)));
  }
  return (
    <div className="space-y-3">
      <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        {(["all", ...ORDER_STATUSES.map((s) => s.id)] as const).map((s) => (
          <button key={s} onClick={() => setFilter(s)} className={`btn shrink-0 !min-h-9 text-sm ${filter === s ? "btn-primary" : "btn-ghost"}`}>
            {s === "all" ? t("الكل", "All") : t(ORDER_STATUSES.find((x) => x.id === s)!.ar, ORDER_STATUSES.find((x) => x.id === s)!.en)} ({s === "all" ? orders.length : orders.filter((o) => o.status === s).length})
          </button>
        ))}
      </div>
      {list.length === 0 && <p className="rounded-2xl border border-line bg-card p-6 text-muted">{t("ما في طلبات. الطلبات بتظهر هون بعد الدفع.", "No orders yet. Orders appear here after checkout.")}</p>}
      {list.map((o) => (
        <div key={o.id} className="rounded-2xl border border-line bg-card">
          <div className="flex flex-wrap items-center gap-3 p-4">
            <button onClick={() => setOpen(open === o.id ? null : o.id)} className="min-w-0 flex-1 text-start">
              <b dir="ltr">{o.id}</b> <span className="text-muted">· {o.customer.name} · <span dir="ltr">{o.customer.phone}</span></span>
              <span className="block text-sm text-muted">{new Date(o.createdAt).toLocaleString(lang === "ar" ? "ar-AE" : "en-GB")} · {o.items.reduce((s, i) => s + i.qty, 0)} {t("قطعة", "items")}</span>
            </button>
            <b className="whitespace-nowrap">{aed(o.total)}</b>
            <span className={`chip ${color[o.status]}`}>{t(ORDER_STATUSES.find((x) => x.id === o.status)!.ar, ORDER_STATUSES.find((x) => x.id === o.status)!.en)}</span>
            <div className="flex gap-1 rounded-xl bg-white/5 p-1">
              {ORDER_STATUSES.map((s) => (
                <button key={s.id} onClick={() => change(o.id, s.id)} className={`min-h-9 rounded-lg px-2.5 text-xs font-bold ${o.status === s.id ? "bg-violet text-white" : "text-muted hover:text-white"}`}>{t(s.ar, s.en)}</button>
              ))}
            </div>
          </div>
          {open === o.id && (
            <div className="border-t border-line p-4 text-sm">
              <p className="mb-2 text-muted">{o.customer.address} · {o.zone} · {o.payment.replace("_", " ")}{o.demo ? ` · ${t("تجريبي", "demo")}` : ""}</p>
              <ul className="space-y-1">
                {o.items.map((i) => <li key={i.key} className="flex justify-between gap-3"><span>{i.qty} × {p(i.name)}{i.details?.map((d, k) => <span key={k} className="block text-muted">{p(d)}</span>)}{i.installation && <span className="block text-muted">{p(i.installation.name)}</span>}</span><b className="whitespace-nowrap">{aed(i.price * i.qty)}</b></li>)}
              </ul>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function L({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return <label className="block"><span className="mb-1 block text-sm font-bold">{label}</span>{children}</label>;
}
function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={(e) => { e.preventDefault(); onChange(!on); }} className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "grad" : "bg-white/20"}`}>
      <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${on ? "start-6" : "start-1"}`} />
    </button>
  );
}
