/** Line icons for the three home-page category cards. */
export function CategoryIcon({ name, className = "" }: { name: "art" | "scan" | "custom"; className?: string }) {
  const common = { viewBox: "0 0 64 64", fill: "none", stroke: "currentColor", strokeWidth: 3, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, className, "aria-hidden": true };
  if (name === "art")
    return (
      <svg {...common}>
        {/* palette */}
        <path d="M32 7C17 7 6 18 6 31c0 12 10 22 22 22 4 0 6-2 6-5 0-2-1-3-1-5 0-3 2-5 5-5h6c8 0 14-6 14-13C58 15 46 7 32 7z" fill="#ffffff1f" />
        <circle cx="19" cy="27" r="3.5" fill="currentColor" stroke="none" />
        <circle cx="27" cy="17" r="3.5" fill="currentColor" stroke="none" />
        <circle cx="39" cy="16" r="3.5" fill="currentColor" stroke="none" />
        <circle cx="48" cy="25" r="3.5" fill="currentColor" stroke="none" />
        {/* brush */}
        <path d="M58 36L40 54" strokeWidth="4" />
        <path d="M40 54c-2 2-5 3-8 3 0-3 1-6 3-8l3 3" fill="currentColor" />
      </svg>
    );
  if (name === "scan")
    return (
      <svg {...common}>
        <path d="M8 20V12a4 4 0 0 1 4-4h8M44 8h8a4 4 0 0 1 4 4v8M56 44v8a4 4 0 0 1-4 4h-8M20 56h-8a4 4 0 0 1-4-4v-8" />
        <path d="M32 17l13 7.5v15L32 47l-13-7.5v-15z" fill="#ffffff1f" />
        <path d="M19 24.5L32 32l13-7.5M32 32v15" />
        <path d="M6 32h52" strokeWidth="2" strokeDasharray="3 4" opacity=".8" />
      </svg>
    );
  return (
    <svg {...common}>
      {/* open box */}
      <path d="M8 22l22-10 22 10-22 10z" fill="#ffffff1f" />
      <path d="M8 22v22l22 10V32M52 22v10" />
      <path d="M30 32v22" />
      {/* pencil */}
      <path d="M58 30L40 48l-6 2 2-6 18-18z" fill="#ffffff26" />
      <path d="M51 33l4 4" />
    </svg>
  );
}
