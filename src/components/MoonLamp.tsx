"use client";
/** Glowing moon-lamp sphere for the home hero: moon on a wooden base, ringed planet and stars. */
export function MoonLamp({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 240" className={className} role="img" aria-label="Moon lamp">
      <defs>
        <radialGradient id="ml-glow" cx="50%" cy="46%" r="50%">
          <stop offset="0%" stopColor="#fde68a" stopOpacity=".55" />
          <stop offset="60%" stopColor="#f59e0b" stopOpacity=".12" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="ml-moon" cx="40%" cy="36%" r="70%">
          <stop offset="0%" stopColor="#fffbeb" />
          <stop offset="45%" stopColor="#fde9b8" />
          <stop offset="80%" stopColor="#e9c27a" />
          <stop offset="100%" stopColor="#b8873f" />
        </radialGradient>
        <radialGradient id="ml-crater" cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#c9a061" stopOpacity=".55" />
          <stop offset="100%" stopColor="#f3d79c" stopOpacity=".2" />
        </radialGradient>
        <linearGradient id="ml-wood" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#b7793f" />
          <stop offset="100%" stopColor="#6b3f1d" />
        </linearGradient>
        <linearGradient id="ml-planet" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0%" stopColor="#f0abfc" />
          <stop offset="55%" stopColor="#8b5cf6" />
          <stop offset="100%" stopColor="#3730a3" />
        </linearGradient>
        <clipPath id="ml-clip"><circle cx="118" cy="110" r="74" /></clipPath>
      </defs>

      {/* stars */}
      {[[22, 30, 1.6], [60, 14, 1.2], [210, 70, 1.4], [30, 120, 1.1], [222, 150, 1.6], [16, 190, 1.3], [200, 214, 1.1], [90, 22, 0.9]].map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill="#fff" className="twinkle" style={{ animationDelay: `${i * 0.4}s` }} />
      ))}

      {/* glow */}
      <circle cx="118" cy="110" r="116" fill="url(#ml-glow)" />

      {/* moon */}
      <circle cx="118" cy="110" r="74" fill="url(#ml-moon)" />
      <g clipPath="url(#ml-clip)" fill="url(#ml-crater)">
        <circle cx="92" cy="84" r="16" />
        <circle cx="140" cy="70" r="9" />
        <circle cx="150" cy="118" r="20" />
        <circle cx="100" cy="134" r="11" />
        <circle cx="74" cy="112" r="6" />
        <circle cx="128" cy="152" r="7" />
        <circle cx="166" cy="88" r="5" />
        <ellipse cx="118" cy="110" rx="74" ry="74" fill="none" stroke="#a87534" strokeOpacity=".25" strokeWidth="10" />
      </g>
      {/* print layer lines */}
      <g clipPath="url(#ml-clip)" stroke="#8a5a22" strokeOpacity=".08" strokeWidth="1">
        {Array.from({ length: 30 }, (_, i) => <line key={i} x1="40" x2="200" y1={40 + i * 5} y2={40 + i * 5} />)}
      </g>

      {/* wooden base */}
      <ellipse cx="118" cy="200" rx="46" ry="8" fill="#000" opacity=".35" />
      <path d="M78 188 Q118 178 158 188 L152 200 Q118 208 84 200 Z" fill="url(#ml-wood)" />
      <ellipse cx="118" cy="187" rx="40" ry="6" fill="#c98a4b" />

      {/* ringed planet */}
      <g transform="translate(196 34)">
        <g transform="rotate(-18)">
          <path d="M-25 0 A25 6 0 0 1 25 0" fill="none" stroke="#c4b5fd" strokeOpacity=".7" strokeWidth="2.4" />
        </g>
        <circle r="14" fill="url(#ml-planet)" />
        <g transform="rotate(-18)">
          <path d="M-25 0 A25 6 0 0 0 25 0" fill="none" stroke="#ddd6fe" strokeWidth="2.6" />
        </g>
      </g>
    </svg>
  );
}
