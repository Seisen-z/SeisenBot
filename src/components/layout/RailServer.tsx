"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChevronsUpDownIcon } from "lucide-react";

type G = { id: string; name: string; icon: string | null };

export default function RailServer({ guildId, collapsed = false }: { guildId: string; collapsed?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const [guilds, setGuilds] = useState<G[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/bot/dashboard-guilds", { cache: "no-store", credentials: "include" });
        if (!res.ok) return;
        const data = await res.json();
        const all: Array<any> = Array.isArray(data?.guilds) ? data.guilds : [];
        const manage = (g: any) => {
          if (g.owner) return true;
          try {
            const p = BigInt(g.permissions ?? g.permissions_new ?? "0");
            return (p & BigInt(0x8)) === BigInt(0x8) || (p & BigInt(0x20)) === BigInt(0x20);
          } catch {
            return false;
          }
        };
        const bot = Array.isArray(data?.bot_guild_ids) && !data.rate_limited ? new Set(data.bot_guild_ids.map(String)) : null;
        const list = all
          .filter((g) => manage(g) && (!bot || bot.has(String(g.id))))
          .map((g) => ({ id: String(g.id), name: String(g.name || "Server"), icon: g.icon ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png` : null }));
        if (!cancelled) setGuilds(list);
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const current = guilds.find((g) => g.id === guildId);
  const prefix = `/dashboard/${guildId}`;
  const switchTo = (id: string) => {
    setOpen(false);
    router.push(`/dashboard/${id}${pathname.startsWith(prefix) ? pathname.slice(prefix.length) : ""}`);
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title={current?.name ?? "Switch server"}
        className={`flex w-full items-center gap-2.5 rounded-lg border border-border bg-white/[0.03] p-2 text-left hover:bg-white/5 ${collapsed ? "justify-center" : ""}`}
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded bg-secondary text-xs font-bold text-white">
          {current?.icon ? <img src={current.icon} alt="" className="h-full w-full object-cover" /> : (current?.name ?? "S").charAt(0).toUpperCase()}
        </span>
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-white">{current?.name ?? "Select server"}</span>
              <span className="block text-xs text-muted-foreground">Switch server</span>
            </span>
            <ChevronsUpDownIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
          </>
        )}
      </button>
      {open && (
        <div className={`absolute z-50 mt-1 w-64 overflow-hidden rounded-md border border-border bg-card shadow-lg ${collapsed ? "left-full top-0 ml-2 mt-0" : "left-0 top-full"}`}>
          <div className="max-h-80 overflow-y-auto p-1">
            {guilds.map((g) => (
              <button
                key={g.id}
                onClick={() => switchTo(g.id)}
                className={`flex w-full items-center gap-3 rounded px-2 py-1.5 text-left text-sm ${g.id === guildId ? "bg-white/10 text-white" : "text-slate-300 hover:bg-white/[0.06]"}`}
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded bg-secondary text-xs font-bold text-white">
                  {g.icon ? <img src={g.icon} alt="" className="h-full w-full object-cover" /> : g.name.charAt(0).toUpperCase()}
                </span>
                <span className="truncate">{g.name}</span>
              </button>
            ))}
            {guilds.length === 0 && <p className="px-2 py-2 text-xs text-muted-foreground">No servers found.</p>}
          </div>
          <button onClick={() => { setOpen(false); router.push("/"); }} className="w-full border-t border-border px-3 py-2 text-left text-xs text-muted-foreground hover:text-white">
            All servers
          </button>
        </div>
      )}
    </div>
  );
}
