/** The official Diviso logo: the "D" (traced from the brand artwork, docs/brand/), drawn in a 512-unit box. */
const D_PATH = "M11 503 V9 H306 C320.5 11 326 12 341.5 15 L428 79 C474 113 501 158 500 216 V304.5 C502 344 480 388 450 415 L338 488 C324 497 308 501 292 503 H56.5 C42 499 38.5 500.5 42.5 487.5 L116 413 C137 402 142 398 166 397 H298 C345 396 386 355 387.5 309.5 V204.5 C382 159.5 350 125.5 309 121 H43.5 L108 167 V402.5Z";

/** The Diviso mark: the bare "D". Wine on light backgrounds; `light` for wine/dark backgrounds.
 *  (The tiled version in app/public/diviso-mark.svg is only for app icons and the favicon.) */
export function Logo({ size = 32, light, className }: { size?: number; light?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} className={className} role="img" aria-label="Diviso">
      <path fill={light ? "#F4E8EC" : "#641532"} d={D_PATH} />
    </svg>
  );
}

/** Logo lockup: mark, name, and a one-line description underneath. */
export function Wordmark({ light, tagline = "tUSD8 payouts on Aevum" }: { light?: boolean; tagline?: string | false }) {
  return (
    <span className="flex items-center gap-3">
      <Logo size={32} light={light} />
      <span className="flex flex-col leading-none">
        <span className={`font-display text-[1.4rem] font-bold tracking-[-0.03em] ${light ? "text-white" : "text-ink"}`}>Diviso</span>
        {tagline && <span className={`mt-1 hidden text-[0.8rem] font-medium whitespace-nowrap min-[385px]:block ${light ? "text-wine-200" : "text-stone-400"}`}>{tagline}</span>}
      </span>
    </span>
  );
}
