"use client";

import { ComponentType, ReactNode } from "react";
import { cn } from "@/lib/utils";

type Icon = ComponentType<{ className?: string }>;

/** Page title with icon tile, description and right-aligned actions. */
export function PageTitle({ icon: I, title, description, actions }: { icon?: Icon; title: string; description?: string; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-4">
        {I && (
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/[0.06] text-white ring-1 ring-white/10">
            <I className="h-5 w-5" />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight text-white">{title}</h1>
          {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** Layered surface. */
export function Panel({ children, className, title, description, actions }: { children: ReactNode; className?: string; title?: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <section className={cn("rounded-2xl border border-white/[0.06] bg-card p-5 sm:p-6", className)}>
      {(title || actions) && (
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h2 className="text-base font-semibold tracking-tight text-white">{title}</h2>}
            {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** Soft inner tile, sits one step above a Panel. No border. */
export function Tile({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-xl bg-white/[0.045] p-4", className)}>{children}</div>;
}

type Tone = "neutral" | "success" | "warning" | "danger" | "info";
const TONES: Record<Tone, string> = {
  neutral: "bg-white/[0.08] text-slate-200",
  success: "bg-emerald-500/12 text-emerald-300",
  warning: "bg-amber-500/12 text-amber-300",
  danger: "bg-rose-500/12 text-rose-300",
  info: "bg-sky-500/12 text-sky-300",
};

/** Tonal chip with optional status dot. */
export function Chip({ tone = "neutral", dot, children, className }: { tone?: Tone; dot?: boolean; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium", TONES[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

/** Pill segmented control. */
export function Segmented<T extends string | number>({ options, value, onChange, className }: { options: { value: T; label: ReactNode; icon?: Icon }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div role="tablist" className={cn("inline-flex items-center gap-1 rounded-full bg-white/[0.06] p-1", className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors",
              active ? "bg-white text-neutral-900" : "text-muted-foreground hover:text-white"
            )}
          >
            {o.icon && <o.icon className="h-3.5 w-3.5" />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Underline tabs with icons (Board / List / Calendar style). */
export function UnderlineTabs<T extends string>({ tabs, value, onChange, className }: { tabs: { value: T; label: string; icon?: Icon }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div role="tablist" className={cn("flex items-center gap-6 border-b border-white/[0.07]", className)}>
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            className={cn(
              "relative -mb-px inline-flex items-center gap-2 pb-3 pt-1 text-sm font-medium transition-colors",
              active ? "text-white" : "text-muted-foreground hover:text-white"
            )}
          >
            {t.icon && <t.icon className="h-4 w-4" />}
            {t.label}
            <span className={cn("absolute inset-x-0 bottom-0 h-0.5 rounded-full", active ? "bg-white" : "bg-transparent")} />
          </button>
        );
      })}
    </div>
  );
}

/** Left rail container for list/detail pages. */
export function Rail({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <aside className={cn("rounded-2xl border border-white/[0.06] bg-card p-3", className)}>
      <div className="mb-2 flex items-center justify-between px-2 pt-1">
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        {action}
      </div>
      {children}
    </aside>
  );
}

export function RailGroup({ label, count, action, children }: { label: string; count?: number; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="mt-3 first:mt-0">
      <div className="mb-1 flex items-center gap-2 px-2">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</span>
        {count !== undefined && <span className="rounded-full bg-white/[0.08] px-1.5 text-[11px] text-slate-300">{count}</span>}
        <span className="ml-auto">{action}</span>
      </div>
      <ul className="space-y-1">{children}</ul>
    </div>
  );
}

export function RailItem({ active, status, title, meta, onClick, actions }: { active?: boolean; status?: Tone | "off"; title: string; meta?: string; onClick: () => void; actions?: ReactNode }) {
  const dot = status === "success" ? "bg-emerald-400" : status === "warning" ? "bg-amber-400" : status === "danger" ? "bg-rose-400" : status === "info" ? "bg-sky-400" : "bg-white/25";
  return (
    <li>
      <div
        onClick={onClick}
        className={cn(
          "group flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 transition-colors",
          active ? "bg-white/[0.1] text-white" : "text-slate-300 hover:bg-white/[0.05] hover:text-white"
        )}
      >
        {status && <span className={cn("h-2 w-2 shrink-0 rounded-full", dot)} />}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{title}</p>
          {meta && <p className="truncate text-xs text-muted-foreground">{meta}</p>}
        </div>
        {actions && <div className="flex shrink-0 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">{actions}</div>}
      </div>
    </li>
  );
}

/** Small square icon button used in rails and headers. */
export function IconBtn({ title, onClick, danger, children }: { title: string; onClick: (e: React.MouseEvent) => void; danger?: boolean; children: ReactNode }) {
  return (
    <button type="button" title={title} onClick={onClick} className={cn("rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-white/10", danger ? "hover:text-rose-400" : "hover:text-white")}>
      {children}
    </button>
  );
}

export function EmptyPanel({ icon: I, title, description, action }: { icon?: Icon; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex min-h-[18rem] flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.015] p-8 text-center">
      {I && (
        <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.06] text-slate-300">
          <I className="h-5 w-5" />
        </span>
      )}
      <h3 className="text-base font-semibold text-white">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Stat tile: icon chip + big value + label (like the reference dashboard cards). */
export function StatCard({ icon: I, value, label, hint }: { icon?: Icon; value: ReactNode; label: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-white/[0.06] bg-card p-5">
      <div className="flex items-center gap-3">
        {I && (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-slate-300">
            <I className="h-4 w-4" />
          </span>
        )}
        <span className="truncate text-2xl font-semibold tracking-tight text-white">{value}</span>
      </div>
      <p className="mt-4 text-sm font-semibold text-white">{label}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Toggle row: title + description on the left, switch on the right. */
export function SwitchRow({ title, description, checked, onChange }: { title: string; description?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-6 rounded-xl bg-white/[0.045] px-4 py-3.5">
      <div className="min-w-0">
        <p className="text-sm font-medium text-white">{title}</p>
        {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      </div>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </div>
  );
}

/* ───────────────────────── Board + Drawer ───────────────────────── */
import { useEffect, useState } from "react";
import { ChevronDownIcon, MoreHorizontalIcon, PlusIcon, XIcon } from "lucide-react";

/** Right-hand slide-over for editing a card. */
export function Drawer({ open, onClose, title, subtitle, badge, actions, children }: { open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; badge?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <div className={cn("fixed inset-0 z-40", open ? "" : "pointer-events-none")} aria-hidden={!open}>
      <div onClick={onClose} className={cn("absolute inset-0 bg-black/60 transition-opacity duration-200", open ? "opacity-100" : "opacity-0")} />
      <div
        role="dialog"
        className={cn(
          "absolute right-0 top-0 flex h-full w-[min(1240px,100vw)] flex-col border-l border-white/[0.07] bg-background transition-transform duration-300",
          open ? "translate-x-0" : "translate-x-full"
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.07] px-6 py-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="truncate text-xl font-semibold tracking-tight text-white">{title}</h2>
              {badge}
            </div>
            {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-2">
            {actions}
            <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-muted-foreground hover:bg-white/10 hover:text-white">
              <XIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6">{open && children}</div>
      </div>
    </div>
  );
}

export type BoardCardData = {
  id: string;
  title: string;
  preview?: string;
  status?: { tone: Tone | "off"; label: string };
  chips?: string[];
  footer?: ReactNode;
  menu?: { label: string; onClick: () => void; danger?: boolean }[];
};

/** Card with status, preview text, chips and a hover menu. */
export type DragProps = {
  draggable?: boolean;
  dragging?: boolean;
  over?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
  onDragEnd?: () => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
};

export function BoardCard({ card, onOpen, view = "board", drag }: { card: BoardCardData; onOpen: () => void; view?: "board" | "list"; drag?: DragProps }) {
  const dot = (t?: string) => (t === "success" ? "bg-emerald-400" : t === "warning" ? "bg-amber-400" : t === "danger" ? "bg-rose-400" : t === "info" ? "bg-sky-400" : "bg-white/25");
  return (
    <div
      onClick={onOpen}
      draggable={drag?.draggable}
      onDragStart={drag?.onDragStart}
      onDragEnd={drag?.onDragEnd}
      onDragOver={drag?.onDragOver}
      onDrop={drag?.onDrop}
      className={cn(
        "group relative cursor-pointer rounded-xl bg-white/[0.05] p-4 transition-colors hover:bg-white/[0.09]",
        view === "list" && "flex items-center gap-4",
        drag?.draggable && "active:cursor-grabbing",
        drag?.dragging && "opacity-40",
        drag?.over && "before:absolute before:-top-[7px] before:left-2 before:right-2 before:h-[3px] before:rounded-full before:bg-white"
      )}
    >
      <div className={cn("min-w-0", view === "list" && "flex-1")}>
        <div className="flex items-start justify-between gap-3">
          <p className="truncate text-sm font-semibold text-white">{card.title}</p>
          {card.status && view === "board" && (
            <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
              <span className={cn("h-2 w-2 rounded-full", dot(card.status.tone))} />
              {card.status.label}
            </span>
          )}
        </div>
        {card.preview && <p className={cn("mt-1.5 text-[13px] leading-snug text-muted-foreground", view === "board" ? "line-clamp-2" : "truncate")}>{card.preview}</p>}
        {view === "board" && card.chips && card.chips.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {card.chips.map((c) => (
              <span key={c} className="rounded-md bg-sky-500/12 px-2 py-0.5 text-[11px] font-medium text-sky-300">{c}</span>
            ))}
          </div>
        )}
        {view === "board" && card.footer && <div className="mt-3 text-xs text-muted-foreground">{card.footer}</div>}
      </div>
      {view === "list" && card.status && (
        <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
          <span className={cn("h-2 w-2 rounded-full", dot(card.status.tone))} />
          {card.status.label}
        </span>
      )}
      {card.menu && card.menu.length > 0 && (
        <div className="absolute right-2 top-2 hidden gap-0.5 rounded-lg bg-neutral-800 p-0.5 shadow-lg group-hover:flex" onClick={(e) => e.stopPropagation()}>
          {card.menu.map((m) => (
            <button key={m.label} type="button" title={m.label} onClick={m.onClick} className={cn("rounded-md px-2 py-1 text-[11px] font-medium text-slate-300 hover:bg-white/10", m.danger ? "hover:text-rose-400" : "hover:text-white")}>
              {m.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export type BoardColumnData = { id: string; title: string; cards: BoardCardData[]; onAdd?: () => void; addLabel?: string };

/** Kanban-style board: one column per category. */
export function Board({ columns, onOpen, view = "board", onAddColumn, addColumnLabel = "Add category", onReorder }: { columns: BoardColumnData[]; onOpen: (cardId: string) => void; view?: "board" | "list"; onAddColumn?: () => void; addColumnLabel?: string; onReorder?: (columnId: string, orderedIds: string[]) => void }) {
  const [drag, setDrag] = useState<{ col: string; id: string } | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  const dragFor = (col: BoardColumnData, id: string): DragProps | undefined =>
    onReorder
      ? {
          draggable: true,
          dragging: drag?.id === id,
          over: !!drag && drag.col === col.id && overId === id && drag.id !== id,
          onDragStart: (e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", id); setDrag({ col: col.id, id }); },
          onDragEnd: () => { setDrag(null); setOverId(null); },
          onDragOver: (e) => { if (drag && drag.col === col.id) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setOverId(id); } },
          onDrop: (e) => {
            e.preventDefault();
            if (drag && drag.col === col.id && drag.id !== id) {
              const ids = col.cards.map((c) => c.id).filter((x) => x !== drag.id);
              ids.splice(ids.indexOf(id), 0, drag.id);
              onReorder(col.id, ids);
            }
            setDrag(null); setOverId(null);
          },
        }
      : undefined;

  /** Dropping on empty space at the bottom of a column moves the card to the end. */
  const endDrop = (col: BoardColumnData) =>
    onReorder
      ? {
          onDragOver: (e: React.DragEvent) => { if (drag && drag.col === col.id) e.preventDefault(); },
          onDrop: (e: React.DragEvent) => {
            e.preventDefault();
            if (drag && drag.col === col.id) onReorder(col.id, [...col.cards.map((c) => c.id).filter((x) => x !== drag.id), drag.id]);
            setDrag(null); setOverId(null);
          },
        }
      : {};

  if (view === "list") {
    return (
      <div className="space-y-6">
        {columns.map((col) => (
          <section key={col.id}>
            <div className="mb-2 flex items-center gap-2 px-1">
              <h3 className="text-sm font-semibold text-white">{col.title}</h3>
              <span className="rounded-full bg-white/[0.08] px-2 text-xs text-slate-300">{col.cards.length}</span>
              {col.onAdd && (
                <button onClick={col.onAdd} className="ml-1 rounded-md p-1 text-muted-foreground hover:bg-white/10 hover:text-white"><PlusIcon className="h-4 w-4" /></button>
              )}
            </div>
            <div className="space-y-2" {...endDrop(col)}>
              {col.cards.map((c) => <BoardCard key={c.id} card={c} view="list" onOpen={() => onOpen(c.id)} drag={dragFor(col, c.id)} />)}
              {col.cards.length === 0 && <p className="px-1 text-sm text-muted-foreground">Nothing here yet.</p>}
            </div>
          </section>
        ))}
      </div>
    );
  }
  return (
    <div className="-mx-1 flex items-start gap-4 overflow-x-auto px-1 pb-4">
      {columns.map((col) => (
        <section key={col.id} className="w-[320px] shrink-0 rounded-2xl bg-card p-3">
          <div className="mb-3 flex items-center gap-2 px-2 pt-1">
            <h3 className="truncate text-sm font-semibold text-white">{col.title}</h3>
            <span className="rounded-full bg-white/[0.08] px-2 text-xs text-slate-300">{col.cards.length}</span>
            <MoreHorizontalIcon className="ml-auto h-4 w-4 text-muted-foreground" />
            {col.onAdd && (
              <button onClick={col.onAdd} title={col.addLabel || "Add"} className="rounded-md p-1 text-muted-foreground hover:bg-white/10 hover:text-white"><PlusIcon className="h-4 w-4" /></button>
            )}
          </div>
          <div className="max-h-[calc(100vh-18rem)] min-h-[3rem] space-y-2.5 overflow-y-auto pr-0.5" {...endDrop(col)}>
            {col.cards.map((c) => <BoardCard key={c.id} card={c} onOpen={() => onOpen(c.id)} drag={dragFor(col, c.id)} />)}
          </div>
          {col.onAdd && (
            <button onClick={col.onAdd} className="mt-3 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-muted-foreground transition-colors hover:bg-white/[0.05] hover:text-white">
              <PlusIcon className="h-4 w-4" /> {col.addLabel || "New"}
            </button>
          )}
        </section>
      ))}
      {onAddColumn && (
        <button onClick={onAddColumn} className="flex h-14 w-[320px] shrink-0 items-center justify-center gap-2 rounded-2xl border border-dashed border-white/10 text-sm text-muted-foreground transition-colors hover:border-white/25 hover:text-white">
          <PlusIcon className="h-4 w-4" /> {addColumnLabel}
        </button>
      )}
    </div>
  );
}

/** Board / List switch shown above boards. */
export function ViewSwitch({ value, onChange, children }: { value: "board" | "list"; onChange: (v: "board" | "list") => void; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <UnderlineTabs
        className="border-b-0"
        value={value}
        onChange={onChange}
        tabs={[
          { value: "board", label: "Board" },
          { value: "list", label: "List" },
        ]}
      />
      {children}
    </div>
  );
}

/** Collapsible soft section with icon, title and hint. */
export function CollapseSection({ icon: I, title, hint, defaultOpen = false, children }: { icon: ComponentType<{ className?: string }>; title: string; hint?: string; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="rounded-xl bg-white/[0.04]">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.07] text-slate-300">
          <I className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-white">{title}</span>
          {hint && <span className="block truncate text-xs text-muted-foreground">{hint}</span>}
        </span>
        <ChevronDownIcon className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="border-t border-white/[0.06] px-4 pb-5 pt-4">{children}</div>}
    </section>
  );
}

/* ───────────────────────── Control-centre blocks (moderation) ───────────────────────── */

/** Status header with a master switch and a divided stats row. */
export function StatusBanner({ icon: I, active, title, description, onToggle, statusLabels, children }: { icon: Icon; active: boolean; title: string; description: string; onToggle?: (v: boolean) => void; statusLabels?: [string, string]; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-white/[0.06] bg-card">
      <div className="flex flex-wrap items-center justify-between gap-5 p-5 sm:p-6">
        <div className="flex min-w-0 items-center gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/[0.07] text-white">
            <I className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <h2 className="text-xl font-semibold tracking-tight text-white">{title}</h2>
              <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <span className={cn("h-2 w-2 rounded-full", active ? "bg-emerald-400" : "bg-white/30")} />
                {active ? (statusLabels?.[0] ?? "Enabled") : (statusLabels?.[1] ?? "Disabled")}
              </span>
            </div>
            <p className="mt-0.5 max-w-3xl text-sm text-muted-foreground">{description}</p>
          </div>
        </div>
        {onToggle && <button
          type="button"
          role="switch"
          aria-checked={active}
          onClick={() => onToggle(!active)}
          className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", active ? "bg-white" : "bg-white/15")}
        >
          <span className={cn("absolute top-1 h-5 w-5 rounded-full shadow transition-all", active ? "left-6 bg-neutral-900" : "left-1 bg-white")} />
        </button>}
      </div>
      {children && (
        <div className="grid grid-cols-2 border-t border-white/[0.06] lg:grid-cols-4 [&>*:not(:first-child)]:border-l [&>*]:border-white/[0.06] [&>*:nth-child(3)]:border-l-0 lg:[&>*:nth-child(3)]:border-l">
          {children}
        </div>
      )}
    </div>
  );
}

/** Stat cell used inside the banner. */
export function Readout({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="px-5 py-4 sm:px-6">
      <p className="truncate text-xl font-semibold tracking-tight text-white">{value}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

/** Setting card: title + description on top, controls below. */
export function SettingCard({ icon: I, title, description, children, className, aside }: { icon?: Icon; title: string; description?: string; children: ReactNode; className?: string; aside?: ReactNode }) {
  return (
    <section className={cn("rounded-2xl border border-white/[0.06] bg-card p-5 sm:p-6", className)}>
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          {I && (
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-slate-300">
              <I className="h-4 w-4" />
            </span>
          )}
          <div className="min-w-0">
            <h3 className="text-base font-semibold tracking-tight text-white">{title}</h3>
            {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
          </div>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Choice tiles: pick one of a few options, each with icon + description. */
export function OptionTiles<T extends string>({ options, value, onChange, columns = 4 }: { options: { value: T; label: string; description?: string; icon?: Icon; tone?: Tone }[]; value: T; onChange: (v: T) => void; columns?: 2 | 3 | 4 }) {
  const ring: Record<Tone, string> = {
    neutral: "ring-white/40 bg-white/[0.10]",
    success: "ring-emerald-400/60 bg-emerald-500/10",
    warning: "ring-amber-400/60 bg-amber-500/10",
    danger: "ring-rose-400/60 bg-rose-500/10",
    info: "ring-sky-400/60 bg-sky-500/10",
  };
  const iconTone: Record<Tone, string> = { neutral: "text-white", success: "text-emerald-300", warning: "text-amber-300", danger: "text-rose-300", info: "text-sky-300" };
  const cols = columns === 2 ? "sm:grid-cols-2" : columns === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2 xl:grid-cols-4";
  return (
    <div className={cn("grid grid-cols-1 gap-3", cols)}>
      {options.map((o) => {
        const active = o.value === value;
        const tone = o.tone || "neutral";
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className={cn("rounded-2xl p-4 text-left transition-all", active ? cn("ring-2", ring[tone]) : "bg-white/[0.045] hover:bg-white/[0.08]")}
          >
            {o.icon && <o.icon className={cn("mb-3 h-5 w-5", active ? iconTone[tone] : "text-slate-400")} />}
            <p className="text-sm font-semibold text-white">{o.label}</p>
            {o.description && <p className="mt-1 text-xs leading-snug text-muted-foreground">{o.description}</p>}
          </button>
        );
      })}
    </div>
  );
}

/** Slider with a live value badge. */
export function RangeField({ label, hint, min, max, step = 1, value, onChange, unit }: { label: string; hint?: string; min: number; max: number; step?: number; value: number; onChange: (v: number) => void; unit?: string }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-foreground">{label}</p>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
        <span className="rounded-lg bg-white/[0.08] px-3 py-1 text-sm font-semibold text-white">{value}{unit ? ` ${unit}` : ""}</span>
      </div>
      <input
        type="range"
        className="range-modern"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ ["--pct" as any]: `${pct}%` }}
      />
      <div className="mt-1 flex justify-between text-[11px] text-muted-foreground"><span>{min}</span><span>{max}</span></div>
    </div>
  );
}

/** Floating save bar pinned to the bottom of the screen. */
export function SaveBar({ saving, lastSaved, onSave, label = "Save changes" }: { saving: boolean; lastSaved: Date | null; onSave: () => void; label?: string }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex justify-center px-4">
      <div className="pointer-events-auto flex items-center gap-4 rounded-full border border-white/10 bg-neutral-900/95 py-2 pl-5 pr-2 shadow-2xl">
        <span className="flex items-center gap-2 text-sm text-muted-foreground">
          <span className={cn("h-2 w-2 rounded-full", saving ? "animate-pulse bg-amber-400" : lastSaved ? "bg-emerald-400" : "bg-white/30")} />
          {saving ? "Saving..." : lastSaved ? "All changes saved" : "Changes save automatically"}
        </span>
        <button type="button" disabled={saving} onClick={onSave} className="rounded-full bg-white px-5 py-2 text-sm font-medium text-neutral-900 transition hover:bg-white/90 disabled:opacity-60">
          {label}
        </button>
      </div>
    </div>
  );
}
