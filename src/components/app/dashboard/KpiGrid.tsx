import type { ReactNode } from "react";

export interface KpiItem {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "gain" | "loss" | "neutral";
  icon: ReactNode;
}

/** The five headline indicators of the summary page. */
export function KpiGrid({ items }: { items: KpiItem[] }) {
  return (
    <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
      {items.map((item, index) => (
        <article
          key={item.label}
          className={`surface flex min-w-0 flex-col p-4 ${index === items.length - 1 ? "col-span-2 sm:col-span-1" : ""}`}
        >
          <div className="flex items-center gap-2 text-muted-foreground">
            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
              {item.icon}
            </span>
            <p className="text-[11px] font-medium uppercase leading-tight tracking-wider">
              {item.label}
            </p>
          </div>
          <p
            className={`num mt-3 text-lg font-semibold leading-tight md:text-xl ${
              item.tone === "gain" ? "text-gain" : item.tone === "loss" ? "text-loss" : ""
            }`}
          >
            {item.value}
          </p>
          {item.hint && (
            <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{item.hint}</p>
          )}
        </article>
      ))}
    </section>
  );
}
