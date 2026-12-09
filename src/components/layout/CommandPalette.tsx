"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SearchIcon } from "lucide-react";
import { FEATURES, HUBS, featureHref } from "@/lib/features";

export default function CommandPalette({
  guildId,
  open,
  onClose,
}: {
  guildId: string;
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const q = query.trim().toLowerCase();
  const groups = useMemo(
    () =>
      HUBS.map((h) => ({
        id: h.id,
        label: h.label,
        items: h.tabs
          .map((slug) => FEATURES.find((f) => f.slug === slug)!)
          .filter((f) => f && (!q || f.name.toLowerCase().includes(q) || f.description.toLowerCase().includes(q))),
      })).filter((g) => g.items.length),
    [q]
  );

  const go = (slug: string) => {
    onClose();
    router.push(featureHref(guildId, slug));
  };

  if (!open) return null;
  const first = groups[0]?.items[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-[12vh] sm:justify-center"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-xl overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-center gap-3 border-b border-white/10 px-4">
          <SearchIcon className="h-4 w-4 text-slate-500" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && first && go(first.slug)}
            placeholder="What do you want to set up?"
            className="h-12 w-full bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />
          <kbd className="rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-slate-500">Esc</kbd>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {groups.length === 0 && <p className="px-3 py-6 text-sm text-slate-500">Nothing matches “{query}”.</p>}
          {groups.map((g) => (
            <div key={g.id} className="mb-2">
              <p className="px-3 py-1.5 text-xs font-medium text-slate-500">{g.label}</p>
              {g.items.map((f) => (
                <button
                  key={f.slug}
                  onClick={() => go(f.slug)}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-white/[0.06]"
                >
                  <f.icon className="h-4 w-4 shrink-0 text-slate-400" />
                  <span className="text-sm text-white">{f.name}</span>
                  <span className="truncate text-xs text-slate-500">{f.description}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
