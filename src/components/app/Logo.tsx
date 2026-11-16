export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display text-lg font-semibold tracking-tight ${className}`}>
      <span className="grid size-8 place-items-center rounded-lg bg-gradient-primary text-primary-foreground shadow-glow">
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M3 15c2.5-2 4.5-2 7 0s4.5 2 7 0 3-1.5 4-1.5" />
          <path d="M6 11V6l4-2 4 2v5" />
        </svg>
      </span>
      Maré<span className="text-primary">FII</span>
    </span>
  );
}
