/** The Diviso mark: a "D" whose bowl is split into three slices (one payment, divided). */
export function Logo({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={className} role="img" aria-label="Diviso">
      <rect width="64" height="64" rx="16" fill="#641532" />
      <path
        fill="#FFF8F3"
        transform="translate(3 0)"
        d="M16 12 H25 V52 H16 Z M25.00 12.00 A20 20 0 0 1 41.68 20.96 L33.34 26.48 A10 10 0 0 0 25.00 22.00 Z M42.90 23.08 A20 20 0 0 1 42.90 40.92 L33.95 36.46 A10 10 0 0 0 33.95 27.54 Z M41.68 43.04 A20 20 0 0 1 25.00 52.00 L25.00 42.00 A10 10 0 0 0 33.34 37.52 Z"
      />
    </svg>
  );
}

export function Wordmark({ light }: { light?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <Logo size={34} />
      <span className={`font-display text-2xl font-extrabold tracking-[-0.04em] ${light ? "text-white" : "text-wine-700"}`}>Diviso</span>
    </span>
  );
}
