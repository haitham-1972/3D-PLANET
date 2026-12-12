export function Section({ id, title, sub, children, className = "" }: { id?: string; title: string; sub?: string; children: React.ReactNode; className?: string }) {
  return (
    <section id={id} className={`mx-auto max-w-7xl px-4 py-12 sm:py-16 ${className}`}>
      <div className="mb-8">
        <h2 className="text-[clamp(1.6rem,3.5vw,2.4rem)] font-black leading-tight text-balance">{title}</h2>
        {sub && <p className="mt-2 max-w-2xl text-muted">{sub}</p>}
      </div>
      {children}
    </section>
  );
}
export function PageHero({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-10 sm:pt-14">
      <h1 className="text-[clamp(2rem,5vw,3.2rem)] font-black leading-[1.1] text-balance">{title}</h1>
      {sub && <p className="mt-3 max-w-3xl text-lg text-muted">{sub}</p>}
      {children}
    </div>
  );
}
