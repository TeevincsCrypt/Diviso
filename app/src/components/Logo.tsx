/** The official Diviso logo: the "D" (traced from the brand artwork, docs/brand/), drawn in a 512-unit box. */
const D_PATH = "M11 503 V9 H306 C320.5 11 326 12 341.5 15 L428 79 C474 113 501 158 500 216 V304.5 C502 344 480 388 450 415 L338 488 C324 497 308 501 292 503 H56.5 C42 499 38.5 500.5 42.5 487.5 L116 413 C137 402 142 398 166 397 H298 C345 396 386 355 387.5 309.5 V204.5 C382 159.5 350 125.5 309 121 H43.5 L108 167 V402.5Z";

/** The Diviso mark: the wine "D" on its pale pink tile, as in docs/brand/diviso-mark.svg. */
export function Logo({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={className} role="img" aria-label="Diviso">
      <rect width="64" height="64" rx="16" fill="#F4E8EC" />
      <path fill="#641532" transform="translate(13 13) scale(0.0742)" d={D_PATH} />
    </svg>
  );
}

export function Wordmark({ light }: { light?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <Logo size={38} />
      <span className={`font-display text-2xl font-extrabold tracking-[-0.04em] ${light ? "text-white" : "text-wine-700"}`}>Diviso</span>
    </span>
  );
}
