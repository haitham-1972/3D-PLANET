"use client";
import { useId } from "react";

/** Filament spool drawn in the filament's actual colour. Replace with real photos in /public/filaments when ready. */
export function SpoolArt({ hex, label, className = "" }: { hex: string; label?: string; className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label={label}>
      <defs>
        <radialGradient id={`s${id}`} cx=".35" cy=".3" r=".9">
          <stop offset="0" stopColor="#fff" stopOpacity=".5" /><stop offset=".35" stopColor={hex} /><stop offset="1" stopColor="#000" stopOpacity=".55" />
        </radialGradient>
        <pattern id={`w${id}`} width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 2h4" stroke="#000" strokeOpacity=".12" /></pattern>
      </defs>
      <ellipse cx="60" cy="108" rx="40" ry="6" fill="#000" opacity=".35" />
      <circle cx="60" cy="58" r="48" fill="#2b2f45" />
      <circle cx="60" cy="58" r="44" fill={hex} />
      <circle cx="60" cy="58" r="44" fill={`url(#s${id})`} />
      <circle cx="60" cy="58" r="44" fill={`url(#w${id})`} />
      <circle cx="60" cy="58" r="17" fill="#1b1e2e" stroke="#3a3f5e" strokeWidth="3" />
      <circle cx="60" cy="58" r="8" fill="#0b0c14" />
      <path d="M22 40a44 44 0 0 1 24-22" stroke="#fff" strokeOpacity=".45" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function ProductArt({ art, className = "", name = "AHMED", base = "#2563eb", text = "#ffffff" }:
  { art: string; className?: string; name?: string; base?: string; text?: string }) {
  const id = useId().replace(/:/g, "");
  const label = (name || " ").slice(0, 12);
  const common = (
    <defs>
      <radialGradient id={`g${id}`} cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset="1" stopColor="#000" stopOpacity=".35" /></radialGradient>
      <radialGradient id={`h${id}`} cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#ffd98a" stopOpacity=".9" /><stop offset="1" stopColor="#ffd98a" stopOpacity="0" /></radialGradient>
    </defs>
  );
  switch (art) {
    case "moon":
      return (
        <svg viewBox="0 0 200 200" className={className} role="img" aria-label="Moon lamp">{common}
          <circle cx="100" cy="88" r="90" fill={`url(#h${id})`} />
          <circle cx="100" cy="88" r="62" fill="#f3e3c3" />
          {[[78, 70, 12], [118, 60, 8], [110, 104, 15], [80, 112, 7], [132, 88, 6], [92, 90, 5]].map(([x, y, r], i) => (
            <circle key={i} cx={x} cy={y} r={r} fill="#d9c39b" stroke="#c7ad7f" />
          ))}
          <circle cx="100" cy="88" r="62" fill={`url(#g${id})`} opacity=".5" />
          <path d="M84 150h32l6 22H78z" fill="#3a2a1e" /><rect x="70" y="170" width="60" height="8" rx="3" fill="#2b1f16" />
        </svg>
      );
    case "vase":
      return (
        <svg viewBox="0 0 200 200" className={className} role="img" aria-label="Geometric vase">
          <path d="M70 30h60l-8 30 22 40-22 70H78L56 100l22-40z" fill="#7c83f7" />
          <path d="M100 30h30l-8 30 22 40-22 70h-22z" fill="#5059d8" />
          <path d="M78 60h44M56 100h88M78 170h44" stroke="#c7cbff" strokeOpacity=".6" />
          <path d="M100 30v140M78 60l22 40 22-40M78 170l22-70 22 70" stroke="#ffffff55" fill="none" />
          <path d="M98 30c-4-14 8-22 16-20" stroke="#34d399" strokeWidth="3" fill="none" /><circle cx="116" cy="10" r="6" fill="#f472b6" />
        </svg>
      );
    case "keychain":
      return (
        <svg viewBox="0 0 200 200" className={className} role="img" aria-label="Keychain">{common}
          <circle cx="100" cy="30" r="14" fill="none" stroke="#c0c4d6" strokeWidth="5" />
          <circle cx="100" cy="100" r="54" fill={base} />
          <ellipse cx="100" cy="100" rx="88" ry="22" fill="none" stroke={base} strokeWidth="9" transform="rotate(-14 100 100)" />
          <circle cx="100" cy="100" r="54" fill={`url(#g${id})`} />
          <rect x="94" y="40" width="12" height="10" rx="3" fill={base} />
          <text x="100" y="108" textAnchor="middle" fontSize={label.length > 7 ? 16 : 22} fontWeight="900" fill={text} fontFamily="var(--font-cairo),sans-serif">{label}</text>
        </svg>
      );
    case "knob":
      return (
        <svg viewBox="0 0 200 200" className={className} role="img" aria-label="Gear knob">{common}
          <rect x="88" y="120" width="24" height="70" rx="6" fill="#3b3f52" />
          <ellipse cx="100" cy="90" rx="62" ry="58" fill={base} />
          <ellipse cx="100" cy="90" rx="62" ry="58" fill={`url(#g${id})`} />
          <text x="100" y="98" textAnchor="middle" fontSize={label.length > 7 ? 16 : 22} fontWeight="900" fill={text} fontFamily="var(--font-cairo),sans-serif">{label}</text>
          <text x="100" y="62" textAnchor="middle" fontSize="12" fontWeight="800" fill={text} opacity=".8">1 · 3 · 5</text>
        </svg>
      );
    case "lamp":
      return (
        <svg viewBox="0 0 200 200" className={className} role="img" aria-label="Name lamp">{common}
          <circle cx="100" cy="90" r="80" fill={`url(#h${id})`} />
          <rect x="38" y="40" width="124" height="104" rx="14" fill={base} opacity=".92" />
          <rect x="46" y="48" width="108" height="88" rx="10" fill="#fff6d6" opacity=".35" />
          <text x="100" y="102" textAnchor="middle" fontSize={label.length > 7 ? 18 : 26} fontWeight="900" fill={text} fontFamily="var(--font-cairo),sans-serif">{label}</text>
          <rect x="30" y="144" width="140" height="22" rx="6" fill="#23263a" />
        </svg>
      );
    case "wall":
      return (
        <svg viewBox="0 0 200 200" className={className} role="img" aria-label="Wall art">
          <rect x="10" y="40" width="180" height="120" rx="10" fill={base} />
          <rect x="10" y="40" width="180" height="120" rx="10" fill="#000" opacity=".15" />
          <text x="102" y="112" textAnchor="middle" fontSize={label.length > 7 ? 26 : 38} fontWeight="900" fill="#0006" fontFamily="var(--font-cairo),sans-serif">{label}</text>
          <text x="100" y="108" textAnchor="middle" fontSize={label.length > 7 ? 26 : 38} fontWeight="900" fill={text} fontFamily="var(--font-cairo),sans-serif">{label}</text>
        </svg>
      );
    default:
      return null;
  }
}

export function PrinterArt({ id: model, className = "" }: { id: string; className?: string }) {
  const enclosed = model !== "a1";
  const dark = model === "x1c";
  return (
    <svg viewBox="0 0 220 200" className={className} role="img" aria-label={`Bambu Lab ${model}`}>
      <ellipse cx="110" cy="188" rx="86" ry="8" fill="#000" opacity=".35" />
      {enclosed ? (
        <>
          <rect x="30" y="20" width="160" height="164" rx="12" fill={dark ? "#1b1c22" : "#2a2c35"} />
          <rect x="42" y="34" width="136" height="118" rx="6" fill="#7dd3fc" opacity=".14" stroke="#64748b" />
          <rect x="60" y="54" width="100" height="6" rx="2" fill="#94a3b8" />
          <rect x="98" y="58" width="22" height="22" rx="3" fill={dark ? "#a3e635" : "#4ade80"} opacity=".85" />
          <rect x="62" y="132" width="96" height="8" rx="2" fill="#475569" />
          <path d="M92 132c4-24 30-24 36 0" fill="#8b5cf6" />
          <rect x="42" y="160" width="40" height="14" rx="3" fill="#0f172a" /><circle cx="168" cy="167" r="5" fill="#22c55e" />
          {dark && <text x="150" y="30" fontSize="9" fill="#a3a3a3" fontWeight="700">X1C</text>}
        </>
      ) : (
        <>
          <rect x="28" y="160" width="164" height="22" rx="6" fill="#e5e7eb" />
          <rect x="40" y="24" width="12" height="140" rx="3" fill="#d1d5db" />
          <rect x="40" y="24" width="140" height="12" rx="3" fill="#d1d5db" />
          <rect x="96" y="36" width="26" height="30" rx="4" fill="#4ade80" />
          <rect x="62" y="148" width="110" height="8" rx="2" fill="#9ca3af" />
          <path d="M96 148c4-26 30-26 36 0" fill="#3b82f6" />
          <circle cx="174" cy="58" r="14" fill="none" stroke="#f97316" strokeWidth="6" />
        </>
      )}
    </svg>
  );
}
