import icon from "@/assets/trackfii-icon-256.png";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display text-lg font-semibold tracking-tight ${className}`}>
      <img src={icon} alt="" width={32} height={32} className="size-8 rounded-lg shadow-glow" />
      <span>
        Track<span className="text-primary">Fii</span>
      </span>
    </span>
  );
}
