"use client";

import { cn } from "@/lib/utils";

export type TabItem = { value: string; label: string };

/** Segmented tab bar (AdminCN style). Controlled. */
export function TabsBar({ tabs, value, onChange, className }: { tabs: TabItem[]; value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <div className={cn("overflow-x-auto", className)}>
      <div role="tablist" className="inline-flex w-full min-w-max gap-1 rounded-xl border border-border bg-card p-1">
        {tabs.map((t) => {
          const active = t.value === value;
          return (
            <button
              key={t.value}
              role="tab"
              aria-selected={active}
              onClick={() => onChange(t.value)}
              className={cn(
                "flex-1 shrink-0 rounded-lg border px-4 py-1.5 text-sm font-medium transition-colors",
                active ? "border-white/15 bg-white/10 text-white" : "border-transparent text-muted-foreground hover:text-white"
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
