import { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Separator } from "./separator";

/** Page heading, as in the AdminCN settings page. */
export function PageHeader({ title, description, status, actions }: { title: string; description?: string; status?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-4 flex flex-wrap items-start justify-between gap-4 md:mb-6">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {(status || actions) && (
        <div className="flex items-center gap-3">
          {status}
          {actions}
        </div>
      )}
    </header>
  );
}

export function Status({ tone = "muted", children }: { tone?: "ok" | "warn" | "muted"; children: ReactNode }) {
  return (
    <span className={cn("text-sm", tone === "ok" && "text-emerald-400", tone === "warn" && "text-amber-400", tone === "muted" && "text-muted-foreground")}>
      {children}
    </span>
  );
}

/** Settings section: heading + description on the left, the form on the right. */
export function Block({ title, hint, children, className, first }: { title: string; hint?: string; children: ReactNode; className?: string; first?: boolean }) {
  return (
    <>
      {!first && <Separator className="my-10" />}
      <section className={cn("grid grid-cols-1 gap-6 lg:gap-10 lg:grid-cols-3 2xl:grid-cols-4", className)}>
        <div className="flex flex-col space-y-1">
          <h3 className="text-base font-semibold">{title}</h3>
          {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
        </div>
        <div className="space-y-6 lg:col-span-2 2xl:col-span-3">{children}</div>
      </section>
    </>
  );
}

/** Stacked label + control, with optional helper text. */
export function Field({ label, help, children, className }: { label: string; help?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-start gap-2", className)}>
      <label className="text-sm font-medium leading-none">{label}</label>
      <div className="w-full">{children}</div>
      {help && <p className="text-sm text-muted-foreground">{help}</p>}
    </div>
  );
}

/** Settings on the left, preview on the right (wide screens). */
export function WithPreview({ children, preview, label = "Preview" }: { children: ReactNode; preview: ReactNode; label?: string }) {
  return (
    <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_26rem]">
      <div className="min-w-0">{children}</div>
      <aside className="xl:sticky xl:top-20 xl:self-start">
        <p className="mb-2 text-sm font-medium text-muted-foreground">{label}</p>
        <div className="rounded-xl border border-border bg-[#313338] p-4">{preview}</div>
      </aside>
    </div>
  );
}
