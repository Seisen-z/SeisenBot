"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ChevronRightIcon, LayoutDashboardIcon, XIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { FEATURES, HUBS } from "@/lib/features";
import RailServer from "./RailServer";

export default function Sidebar({
  guildId,
  collapsed = false,
  onNavigate,
  onClose,
}: {
  guildId: string;
  collapsed?: boolean;
  onNavigate?: () => void;
  onClose?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const search = useSearchParams();
  const base = `/dashboard/${guildId}`;

  const activeHub = pathname.startsWith(`${base}/hub/`) ? pathname.split("/")[4] : null;
  const activeTab = search.get("tab");
  const [openHubs, setOpenHubs] = useState<Record<string, boolean>>({});
  const isOpen = (id: string) => (id in openHubs ? openHubs[id] : id === activeHub);

  const row = "flex h-9 w-full items-center gap-2.5 overflow-hidden rounded-md px-2.5 text-left text-[13px] font-medium transition-colors";

  return (
    <div className={cn("flex h-full flex-col border-r border-border bg-sidebar", collapsed ? "w-14" : "w-[250px]")}>
      <div className="flex h-[53px] items-center justify-between gap-2 px-3">
        <Link href={base} onClick={onNavigate} className={cn("flex items-center gap-2.5 rounded-md p-1.5", collapsed && "mx-auto")}>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/90 text-sm font-bold text-black">S</span>
          {!collapsed && (
            <span className="flex flex-col items-start leading-tight">
              <span className="text-[17px] font-semibold">Seisen</span>
              <span className="text-xs text-muted-foreground">Server Dashboard</span>
            </span>
          )}
        </Link>
        {onClose && (
          <button onClick={onClose} aria-label="Close menu" className="rounded p-1 text-muted-foreground hover:text-white lg:hidden">
            <XIcon className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="px-3 pb-1">
        <RailServer guildId={guildId} collapsed={collapsed} />
      </div>

      <nav className="min-h-0 flex-1 space-y-6 overflow-y-auto px-3 pb-4 pt-3">
        <div>
          {!collapsed && <p className="px-2.5 pb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Dashboard &amp; Layouts</p>}
          <Link
            href={base}
            onClick={onNavigate}
            title="Overview"
            className={cn(row, collapsed && "justify-center", pathname === base ? "bg-white/10 font-medium text-white" : "text-slate-300 hover:bg-white/5 hover:text-white")}
          >
            <LayoutDashboardIcon className="h-4 w-4 shrink-0" />
            {!collapsed && "Overview"}
          </Link>
        </div>

        <div>
          {!collapsed && <p className="px-2.5 pb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Manage</p>}
          <ul className="space-y-1">
            {HUBS.map((hub) => {
              const open = isOpen(hub.id) && !collapsed;
              const hubActive = activeHub === hub.id;
              return (
                <li key={hub.id}>
                  <button
                    type="button"
                    title={hub.label}
                    onClick={() => {
                      if (collapsed || hubActive) {
                        setOpenHubs((p) => ({ ...p, [hub.id]: !isOpen(hub.id) }));
                      } else {
                        setOpenHubs((p) => ({ ...p, [hub.id]: true }));
                        router.push(`${base}/hub/${hub.id}?tab=${hub.tabs[0]}`);
                        onNavigate?.();
                      }
                    }}
                    className={cn(row, collapsed && "justify-center", hubActive ? "bg-white/[0.07] font-medium text-white" : "text-slate-300 hover:bg-white/5 hover:text-white")}
                  >
                    <hub.icon className="h-4 w-4 shrink-0 text-slate-300" />
                    {!collapsed && (
                      <>
                        <span className="flex-1 truncate">{hub.label}</span>
                        <span className="rounded-md bg-white/[0.08] px-1.5 py-0.5 text-[11px] font-medium text-slate-300">{hub.tabs.length}</span>
                        <ChevronRightIcon className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")} />
                      </>
                    )}
                  </button>
                  {open && (
                    <ul className="mx-4 mt-1 space-y-0.5 border-l border-white/10 py-0.5 pl-2.5">
                      {hub.tabs.map((slug) => {
                        const f = FEATURES.find((x) => x.slug === slug);
                        if (!f) return null;
                        const active = hubActive && (activeTab ? activeTab === slug : slug === hub.tabs[0]);
                        return (
                          <li key={slug}>
                            <Link
                              href={`${base}/hub/${hub.id}?tab=${slug}`}
                              onClick={onNavigate}
                              className={cn("flex h-8 items-center rounded-md px-2 text-[13px] transition-colors", active ? "bg-white/10 font-medium text-white" : "text-muted-foreground hover:bg-white/5 hover:text-white")}
                            >
                              <span className="truncate">{f.name}</span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </nav>
    </div>
  );
}
