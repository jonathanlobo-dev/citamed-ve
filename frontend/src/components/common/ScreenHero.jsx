/**
 * ScreenHero - CitaMed
 * Franja azul de arriba de cada pantalla del diseño REV1 (Nacho, 15/12/2026):
 * una línea pequeña en turquesa (eyebrow), un título grande en blanco y, debajo, lo que la pantalla necesite.
 */
export default function ScreenHero({ eyebrow, title, subtitle, right, children, className = '' }) {
  return (
    <section className={`bg-gradient-to-b from-[#0B2D4A] to-[#071C2E] text-white ${className}`}>
      <div className="max-w-3xl mx-auto px-5 pt-6 pb-6">
        {(eyebrow || right) && (
          <div className="flex items-center justify-between gap-3">
            {eyebrow && <p className="text-xs font-bold tracking-[0.18em] uppercase text-[#00BFA6] truncate">{eyebrow}</p>}
            {right}
          </div>
        )}
        {title && <h1 className="mt-2 text-3xl font-extrabold leading-tight">{title}</h1>}
        {subtitle && <p className="mt-2 text-white/80">{subtitle}</p>}
        {children}
      </div>
    </section>
  );
}
