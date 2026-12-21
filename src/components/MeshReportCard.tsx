"use client";
import { useLang } from "@/lib/i18n";
import { MAX_MB, type MeshReport } from "@/lib/meshtools";
import { Icon } from "./Icon";

export function MeshReportCard({ report: r, onDownload }: { report: MeshReport; onDownload?: () => void }) {
  const { t } = useLang();
  const n = (x: number) => x.toLocaleString("en-US");
  const mb = (x: number) => (x < 1 ? `${Math.max(1, Math.round(x * 1024))} KB` : `${x < 10 ? x.toFixed(1) : Math.round(x)} MB`);
  return (
    <div className="mb-5 rounded-3xl border border-emerald-400/30 bg-emerald-400/5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <b className="flex items-center gap-2 text-emerald-300"><Icon name="check" className="h-5 w-5" />{t("الملف جاهز: صلّحنا الـ Mesh وضغطناه", "File ready: mesh repaired and compressed")}</b>
        {onDownload ? <button onClick={onDownload} className="btn btn-ghost !min-h-10 text-sm"><Icon name="download" className="h-4 w-4" />{t("نزّل STL المعالج", "Download processed STL")} <bdi dir="ltr">({mb(r.outMB)})</bdi></button>
          : <span className="flex items-center gap-1.5 rounded-xl bg-white/5 px-3 py-2 text-xs text-muted"><Icon name="lock" className="h-3.5 w-3.5" />{t("مقفل · بتشوف المجسم بدون تنزيل الملف", "Locked · view only, no file download")}</span>}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Mini label={t("الحجم", "Size")} value={<span dir="ltr">{mb(r.fileMB)} → {mb(r.outMB)}</span>} />
        <Mini label={t("المثلثات", "Triangles")} value={<span dir="ltr">{n(r.trisIn)} → {n(r.trisOut)}</span>} />
        <Mini label={t("مثلثات تالفة انشالت", "Bad triangles removed")} value={n(r.removed)} />
        <Mini label={t("فتحات انسدّت", "Holes closed")} value={`${n(r.holesFilled)} / ${n(r.holesFound)}`} />
      </div>
      {!r.compressed && <p className="mt-3 text-xs text-muted">{t(`الملف أصلاً أقل من ${MAX_MB} ميغا، ما احتاج ضغط.`, `Already under ${MAX_MB} MB, no compression needed.`)}</p>}
    </div>
  );
}
function Mini({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="rounded-2xl bg-white/5 p-3"><div className="text-xs text-muted">{label}</div><div className="font-black">{value}</div></div>;
}
