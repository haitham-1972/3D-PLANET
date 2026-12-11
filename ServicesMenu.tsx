"use client";
import Link from "next/link";
import { useState } from "react";
import { useLang } from "@/lib/i18n";
import { filaments, printers, QUALITY } from "@/lib/data";
import { useCart } from "@/lib/cart";
import { whatsappLink } from "@/lib/config";
import { Icon } from "./Icon";
import { SpoolArt } from "./Art";
import { useCatalog } from "@/lib/catalog";

export function ServicesMenu() {
  const { t, p, aed } = useLang();
  const { add } = useCart();
  const { settings } = useCatalog();
  const fp = (id: string, d: number) => settings.filaments[id]?.price ?? d;
  const fa = (id: string) => settings.filaments[id]?.available !== false;
  const [open, setOpen] = useState<number | null>(0); // first one expanded

  const items = [
    {
      icon: "spool", title: t("فلامنت", "Filament"), sub: t("6 أنواع · بكرة 1 كغ", "6 types · 1 kg spools"),
      body: (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {filaments.map((f) => (
            <div key={f.id} className="rounded-2xl border border-line bg-space/60 p-3 text-center">
              <SpoolArt hex={f.colors[0].hex} label={f.name} className="mx-auto h-24 w-24" />
              <div className="mt-2 font-extrabold">{f.name}</div>
              <div className="text-lg font-black text-cyan whitespace-nowrap">{aed(fp(f.id, f.price))}</div>
              <button className="btn btn-ghost mt-2 !min-h-9 w-full !px-2 text-sm" disabled={!fa(f.id)}
                onClick={() => add({ kind: "filament", key: `fil-${f.id}-${f.colors[0].hex}`, name: { ar: `فلامنت ${f.name}`, en: `${f.name} filament` }, price: fp(f.id, f.price), details: [{ ar: `اللون: ${f.colors[0].name.ar} · 1 كغ`, en: `Colour: ${f.colors[0].name.en} · 1 kg` }] })}>
                {fa(f.id) ? <><Icon name="cart" className="h-4 w-4" />{t("أضف", "Add")}</> : t("نفذت الكمية", "Out of stock")}
              </button>
            </div>
          ))}
          <Link href="/filaments" className="col-span-full text-center font-bold text-violet hover:underline">{t("كل الألوان ←", "All colours →")}</Link>
        </div>
      ),
    },
    {
      icon: "printer", title: t("طباعة 3D", "3D Print"), sub: t("ارفع ملفك واحصل على السعر فوراً", "Upload your file, get the price instantly"),
      body: (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <ul className="space-y-1.5 text-muted">
            <li>• {t("OBJ, 3MF, STEP, STL أو صورة", "OBJ, 3MF, STEP, STL or a photo")}</li>
            <li>• {t("حساب تلقائي للوزن والوقت والسعر", "Auto weight, time and price")}</li>
            <li>• {t("الجودة دائماً", "Quality always")}: <b className="text-white">{p(QUALITY)}</b></li>
            <li>• {t("تتبع مباشر للطباعة", "Live print tracking")}</li>
          </ul>
          <Link href="/print" className="btn btn-primary"><Icon name="upload" />{t("ارفع ملفك", "Upload your file")}</Link>
        </div>
      ),
    },
    {
      icon: "scan", title: t("مسح 3D", "3D Scanning"), badge: true, sub: t("امسح أي غرض بتلفونك", "Scan any object with your phone"),
      body: (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted">{t("لف حول الغرض 360°، ونحنا بنحوله لملف STL جاهز للطباعة: تنظيف، سد الفتحات، تنعيم وضغط تلقائي.", "Walk 360° around the object and we turn it into a print-ready STL: cleaned, holes closed, smoothed and compressed automatically.")}</p>
          <Link href="/scan" className="btn btn-primary shrink-0"><Icon name="scan" />{t("ابدأ المسح", "Start scanning")}</Link>
        </div>
      ),
    },
    {
      icon: "pen", title: t("تصميم 3D", "3D Design"), sub: t("من فكرة أو رسمة إلى ملف جاهز", "From an idea or sketch to a ready file"),
      body: (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted">{t("ابعتلنا رسمة، صورة أو قياسات، ومصممينا بيعملوا الموديل. التصميم ملكك 100%.", "Send a sketch, photo or measurements and our designers model it. The design is 100% yours.")}</p>
          <Link href="/custom" className="btn btn-primary shrink-0"><Icon name="bulb" />{t("عندي فكرة", "I Have An Idea")}</Link>
        </div>
      ),
    },
    {
      icon: "laser", title: t("ليزر", "Laser"), sub: t("قص وحفر بالليزر", "Laser cutting & engraving"),
      body: (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted">{t("خشب، أكريليك وجلد: لوحات، هدايا ولافتات باسمك.", "Wood, acrylic and leather: signs, gifts and name plates.")}</p>
          <a href={whatsappLink(t("مرحبا، بدي خدمة ليزر", "Hi, I need laser cutting"))} target="_blank" rel="noreferrer" className="btn btn-ghost shrink-0"><Icon name="whatsapp" />{t("اطلب عرض سعر", "Get a quote")}</a>
        </div>
      ),
    },
    {
      icon: "truck", title: t("طابعات للبيع", "Printers For Sale"), sub: t(`Bambu Lab حسب الطلب · توصيل ${settings.delivery_days} أيام`, `Bambu Lab on order · ${settings.delivery_days} day delivery`),
      body: (
        <div className="grid gap-3 sm:grid-cols-3">
          {printers.map((pr) => (
            <Link key={pr.id} href={`/printers#${pr.id}`} className="rounded-2xl border border-line bg-space/60 p-4 hover:border-violet">
              <div className="font-extrabold">{pr.name}</div>
              <div className="text-lg font-black text-cyan">{aed(settings.printers[pr.id]?.price ?? pr.price)}</div>
            </Link>
          ))}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      {items.map((it, i) => {
        const isOpen = open === i;
        return (
          <div key={i} className={`overflow-hidden rounded-3xl border transition ${isOpen ? "border-violet/60 bg-card" : "border-line bg-card/60"}`}>
            <button className="flex w-full items-center gap-4 p-4 text-start sm:p-5" onClick={() => setOpen(isOpen ? null : i)} aria-expanded={isOpen}>
              <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${isOpen ? "grad text-white" : "bg-white/5 text-violet"}`}><Icon name={it.icon} className="h-6 w-6" /></span>
              <span className="flex-1">
                <span className="flex flex-wrap items-center gap-2 text-lg font-extrabold">
                  <span className="text-muted">{i + 1}.</span>{it.title}
                  {it.badge && <>
                    <span className="chip bg-emerald-500/15 text-emerald-300"><span className="h-2 w-2 rounded-full bg-emerald-400" />{t("يعمل", "Working")}</span>
                    <span className="chip bg-fuchsia text-white">{t("جديد", "NEW")}</span>
                  </>}
                </span>
                <span className="block text-sm text-muted">{it.sub}</span>
              </span>
              <Icon name="chev" className={`h-5 w-5 shrink-0 transition ${isOpen ? "rotate-180" : ""}`} />
            </button>
            {isOpen && <div className="border-t border-line/70 p-4 sm:p-5">{it.body}</div>}
          </div>
        );
      })}
    </div>
  );
}
