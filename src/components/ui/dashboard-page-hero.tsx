import { LucideIcon } from "lucide-react";
import { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface HeroStat {
  label: string;
  value: string | number;
}

interface DashboardPageHeroProps {
  title: string;
  subtitle: string;
  icon?: LucideIcon;
  stats?: HeroStat[];
  actions?: ReactNode;
  className?: string;
}

export function DashboardPageHero({ title, subtitle, icon: Icon, stats = [], actions, className }: DashboardPageHeroProps) {
  return (
    <section className={cn("pb-2", className)}>
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          {Icon && (
            <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-white/[0.06] text-foreground/85">
              <Icon className="h-5 w-5" />
            </span>
          )}
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-white">{title}</h1>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>

      {stats.length > 0 && (
        <div className={cn("mt-6 grid gap-4 sm:grid-cols-2", stats.length >= 4 ? "xl:grid-cols-4" : stats.length === 3 ? "lg:grid-cols-3" : "")}>
          {stats.map((st) => (
            <div key={st.label} className="rounded-xl border border-border bg-card p-5 shadow-xs">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-white/[0.06] text-slate-300">
                  {Icon ? <Icon className="h-4 w-4" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                </span>
                <span className="truncate text-2xl font-semibold tracking-tight text-white">{st.value}</span>
              </div>
              <p className="mt-4 text-sm font-semibold text-white">{st.label}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
