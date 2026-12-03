import { DASHBOARD_PERIODS, type DashboardPeriod } from "@/lib/dashboard";

/** Period chips for the dashboard charts. Horizontally scrollable on narrow screens. */
export function PeriodFilter({
  value,
  onChange,
}: {
  value: DashboardPeriod;
  onChange: (period: DashboardPeriod) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Período dos gráficos"
      className="flex gap-1 overflow-x-auto rounded-full border border-border bg-background/50 p-1"
    >
      {DASHBOARD_PERIODS.map((period) => (
        <button
          key={period}
          type="button"
          aria-pressed={value === period}
          onClick={() => onChange(period)}
          className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
            value === period
              ? "bg-primary/15 text-primary"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {period}m
        </button>
      ))}
    </div>
  );
}
