"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronRightIcon, LogOutIcon, MenuIcon, PanelLeftIcon, RefreshCcwIcon, SearchIcon } from "lucide-react";
import { FEATURES, HUBS, featureFromPath } from "@/lib/features";
import { GUILD_RESOURCE_REFRESH_EVENT } from "@/components/ui/discord-selects";
import CommandPalette from "./CommandPalette";

export default function Header({
  guildId,
  onToggleSidebar,
  onOpenMobile,
  userName,
  userAvatarUrl,
}: {
  guildId: string;
  onToggleSidebar: () => void;
  onOpenMobile: () => void;
  userName: string;
  userAvatarUrl: string | null;
}) {
  const pathname = usePathname();
  const search = useSearchParams();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    const onDown = (e: MouseEvent) => menuRef.current && !menuRef.current.contains(e.target as Node) && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, []);

  // Breadcrumb: Dashboard / Section / Page
  const crumbs: string[] = ["Dashboard"];
  const base = `/dashboard/${guildId}`;
  if (pathname.startsWith(`${base}/hub/`)) {
    const hub = HUBS.find((h) => h.id === pathname.split("/")[4]);
    if (hub) {
      crumbs.push(hub.label);
      const tab = search.get("tab");
      const slug = tab && hub.tabs.includes(tab) ? tab : hub.tabs[0];
      crumbs.push(FEATURES.find((f) => f.slug === slug)?.name ?? "");
    }
  } else {
    const f = featureFromPath(pathname);
    if (f) crumbs.push(f.name);
  }

  const iconBtn = "inline-flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-white/5 hover:text-white";

  return (
    <header className="sticky top-0 z-20 border-b border-border bg-background">
      <div className="flex h-[53px] items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button onClick={onOpenMobile} aria-label="Open menu" className={`${iconBtn} lg:hidden`}>
            <MenuIcon className="h-5 w-5" />
          </button>
          <button onClick={onToggleSidebar} aria-label="Toggle sidebar" className={`${iconBtn} hidden lg:inline-flex`}>
            <PanelLeftIcon className="h-5 w-5" />
          </button>
          <span className="hidden h-4 w-px bg-white/15 sm:block" />
          <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-sm sm:flex">
            {crumbs.filter(Boolean).map((c, i, arr) => (
              <span key={i} className="flex items-center gap-1.5">
                {i === 0 ? (
                  <Link href={base} className="text-muted-foreground hover:text-white">{c}</Link>
                ) : (
                  <span className={i === arr.length - 1 ? "font-medium text-white" : "text-muted-foreground"}>{c}</span>
                )}
                {i < arr.length - 1 && <ChevronRightIcon className="h-3.5 w-3.5 text-muted-foreground" />}
              </span>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setPaletteOpen(true)}
            className="mr-1 hidden h-9 items-center gap-2 rounded-md border border-input px-3 text-sm text-muted-foreground hover:bg-white/5 hover:text-white md:flex"
          >
            <SearchIcon className="h-4 w-4" />
            <span className="pr-6">Search</span>
            <kbd className="rounded border border-border px-1.5 text-[10px]">Ctrl K</kbd>
          </button>
          <button onClick={() => setPaletteOpen(true)} aria-label="Search" className={`${iconBtn} md:hidden`}>
            <SearchIcon className="h-4 w-4" />
          </button>
          <button
            onClick={() => {
              window.dispatchEvent(new Event(GUILD_RESOURCE_REFRESH_EVENT));
              setRefreshing(true);
              setTimeout(() => setRefreshing(false), 900);
            }}
            title="Refresh channels and roles from Discord"
            aria-label="Refresh channels and roles"
            className={iconBtn}
          >
            <RefreshCcwIcon className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          </button>

          <div ref={menuRef} className="relative ml-1">
            <button onClick={() => setMenuOpen((o) => !o)} aria-label="Account" className="relative h-8 w-8 rounded-full bg-secondary">
              {userAvatarUrl ? <img src={userAvatarUrl} alt="" className="h-full w-full rounded-full object-cover" /> : (
                <span className="flex h-full w-full items-center justify-center text-xs font-bold text-white">{userName.charAt(0).toUpperCase()}</span>
              )}
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-background bg-emerald-500" />
            </button>
            {menuOpen && (
              <div className="absolute right-0 top-full z-50 mt-2 w-56 overflow-hidden rounded-md border border-border bg-card shadow-lg">
                <div className="flex items-center gap-3 border-b border-border p-3">
                  <span className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-secondary">
                    {userAvatarUrl && <img src={userAvatarUrl} alt="" className="h-full w-full object-cover" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-white">{userName}</span>
                    <span className="block text-xs text-muted-foreground">Signed in with Discord</span>
                  </span>
                </div>
                <Link href="/" className="block px-3 py-2 text-sm text-slate-300 hover:bg-white/5" onClick={() => setMenuOpen(false)}>All servers</Link>
                <a href="/api/auth/discord/logout" className="flex items-center gap-2 border-t border-border px-3 py-2 text-sm text-slate-300 hover:bg-white/5">
                  <LogOutIcon className="h-4 w-4" /> Log out
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
      <CommandPalette guildId={guildId} open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </header>
  );
}
