"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLang } from "@/lib/i18n";
import { useCatalog, lithoPrice } from "@/lib/catalog";
import { sendToLithophane } from "@/lib/scan3d";
import { go } from "@/components/PreviewNav";
import { Icon } from "@/components/Icon";
import { LITHO_SHAPES, type LithoShape } from "@/components/LithoPreview3D";

/** Side column next to the model: lithophane options and shapes. */
export function LithoSide({ photo }: { photo?: Blob }) {
  const { t, p, aed } = useLang();
  const { settings } = useCatalog();
  const router = useRouter();
  const [shape, setShape] = useState<LithoShape>("lamp");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!photo) return; const u = URL.createObjectURL(photo); setUrl(u); return () => URL.revokeObjectURL(u); }, [photo]); // eslint-disable-line react-hooks/set-state-in-effect
  async function open() {
    setBusy(true);
    if (photo) await sendToLithophane(photo);
    go(`/ai-image-to-3d?shape=${shape}`, router.push);
  }
  return (
    <div className="rounded-3xl border border-violet/40 bg-card p-5">
      <div className="flex items-center gap-3">
        {url ? <img src={url} alt="" className="h-16 w-16 rounded-2xl object-cover" /> /* eslint-disable-line @next/next/no-img-element */
          : <span className="grid h-16 w-16 place-items-center rounded-2xl grad"><Icon name="image" className="h-7 w-7 text-white" /></span>}
        <div className="min-w-0">
          <h3 className="text-lg font-black">{t("ليثوفين مضيء", "Lit lithophane")}</h3>
          <p className="text-sm text-muted">{photo ? t("نفس صورتك، بتبين لما يضوي عليها النور", "Your same photo, revealed when light shines through") : t("ارفع صورة بالخطوة الجاية", "Upload a photo in the next step")}</p>
        </div>
      </div>
      <label className="mb-2 mt-5 block font-bold">{t("اختار الشكل", "Choose a shape")}</label>
      <div className="grid grid-cols-4 gap-2">
        {LITHO_SHAPES.map((s) => (
          <button key={s.id} onClick={() => setShape(s.id)}
            className={`overflow-hidden rounded-xl border text-center text-xs font-bold ${shape === s.id ? "border-violet ring-2 ring-violet" : "border-line text-muted"}`}>
            <img src={`/litho/${s.id}.webp`} alt="" loading="lazy" className="aspect-square w-full object-cover" /> {/* eslint-disable-line @next/next/no-img-element */}
            <span className="block py-1">{p(s)}</span>
          </button>
        ))}
      </div>
      <ul className="mt-4 space-y-1 text-sm text-muted">
        <li>• {shape === "lamp" ? t("4 جوانب، كل جانب صورة", "4 sides, a photo on each side") : t("صورة وحدة على الشكل", "One photo on the shape")}</li>
        <li>• {t("4 قياسات من 10 لـ 20 سم", "4 sizes from 10 to 20 cm")}</li>
        <li>• {t("معاينة مضاءة قبل الدفع", "Lit preview before you pay")}</li>
        <li>• {t("جودة 0.12 مم", "0.12 mm quality")}</li>
      </ul>
      <div className="mt-4 flex items-end justify-between border-t border-line pt-4">
        <div>
          <div className="text-sm text-muted">{t("السعر شامل الضريبة", "Price incl. VAT")}</div>
          <div className="text-2xl font-black"><span className="text-base text-muted">{t("من", "from")} </span>{aed(lithoPrice(settings, "s"))}</div>
        </div>
        <button onClick={open} disabled={busy} className="btn btn-primary">
          {busy ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Icon name="image" />}
          {t("صمّم الليثوفين", "Design the lithophane")}
        </button>
      </div>
    </div>
  );
}
