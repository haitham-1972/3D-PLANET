export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-black tracking-tight ${className}`} dir="ltr">
      <svg viewBox="0 0 40 40" className="h-9 w-9" aria-hidden>
        <defs>
          <linearGradient id="lg-p" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#60a5fa" /><stop offset=".55" stopColor="#6366f1" /><stop offset="1" stopColor="#c026d3" />
          </linearGradient>
        </defs>
        <circle cx="20" cy="20" r="11" fill="url(#lg-p)" />
        <path d="M11 17h18M10 21h20M12 25h16" stroke="#ffffff55" strokeWidth="1.2" />
        <ellipse cx="20" cy="20" rx="18" ry="6" fill="none" stroke="#a5b4fc" strokeWidth="2" transform="rotate(-20 20 20)" />
        <circle cx="35" cy="14" r="2" fill="#f0abfc" />
      </svg>
      <span className="text-lg leading-none">
        <span className="grad-text">3D</span> PLANET
      </span>
    </span>
  );
}
