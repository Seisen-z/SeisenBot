"use client";

import { Suspense, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { LoadingCard } from '@/components/ui/centered-loading-overlay';
import { cn } from '@/lib/utils';
import Sidebar from './Sidebar';
import Header from './Header';

const PUBLIC_PATHS = ['/login', '/auth', '/'];
type AuthUser = {
  id?: string;
  username?: string;
  global_name?: string;
  avatar?: string | null;
};

export default function ClientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const guildIdMatch = pathname.match(/^\/dashboard\/(\d+)/);
  const guildId = guildIdMatch ? guildIdMatch[1] : null;
  const isPublicPath = PUBLIC_PATHS.some((p) => (p === '/' ? pathname === '/' : pathname.startsWith(p)));
  const [authChecked, setAuthChecked] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [hasGuildAccess, setHasGuildAccess] = useState<boolean | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  useEffect(() => {
    try { if (localStorage.getItem('seisenSidebarCollapsed') === '1') setSidebarCollapsed(true); } catch { /* ignore */ }
  }, []);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      try { localStorage.setItem('seisenSidebarCollapsed', prev ? '0' : '1'); } catch { /* ignore */ }
      return !prev;
    });
  };

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (isPublicPath) {
      setAuthChecked(true);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/auth/me', { cache: 'no-store', credentials: 'include' });

        if (!res.ok) {
          if (!cancelled) {
            if (res.status === 401) {
              setIsAuthenticated(false);
              setAuthUser(null);
              setAuthChecked(true);
              router.replace('/login');
            } else {
              // Transient 5xx/429 upstream error: don't kick already-signed-in users to /login.
              setAuthChecked(true);
            }
          }
          return;
        }

        const data = await res.json().catch(() => null);
        if (!cancelled) {
          const hasUser = Boolean(data?.id);
          setIsAuthenticated(hasUser);
          setAuthUser(hasUser ? data : null);
          setAuthChecked(true);

          if (!hasUser) {
            router.replace('/login');
          }
        }
      } catch {
        if (!cancelled) {
          // Network blip: avoid force-logging out if already authenticated.
          setAuthChecked(true);
          if (!isAuthenticated) {
            router.replace('/login');
          }
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isPublicPath, router]);

  useEffect(() => {
    if (!guildId || !isAuthenticated || isPublicPath) {
      setHasGuildAccess(null);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/bot/dashboard-guilds', { cache: 'no-store', credentials: 'include' });
        if (!res.ok) {
          if (!cancelled) setHasGuildAccess(null);
          return;
        }

        const data = (await res.json().catch(() => null)) as { guilds?: Array<{ id: string; owner?: boolean; permissions?: string; permissions_new?: string }> } | null;
        const guilds = data?.guilds;
        if (!Array.isArray(guilds) || cancelled) {
          return;
        }

        const target = guilds.find((guild) => String(guild.id) === String(guildId));
        if (!target) {
          setHasGuildAccess(false);
          return;
        }

        if (target.owner) {
          setHasGuildAccess(true);
          return;
        }

        const permissionValue = String(target.permissions ?? target.permissions_new ?? '0');
        let hasManageOrAdmin = false;
        try {
          const perms = BigInt(permissionValue);
          hasManageOrAdmin =
            (perms & BigInt(0x8)) === BigInt(0x8) || (perms & BigInt(0x20)) === BigInt(0x20);
        } catch {
          hasManageOrAdmin = false;
        }

        setHasGuildAccess(hasManageOrAdmin);
      } catch {
        if (!cancelled) setHasGuildAccess(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [guildId, isAuthenticated, isPublicPath]);

  if (!isPublicPath && !authChecked) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4 py-12">
        <LoadingCard title="Preparing your workspace" description="Checking your session and loading the dashboard." />
      </main>
    );
  }

  if (isPublicPath) {
    return <main className="min-h-screen w-full">{children}</main>;
  }

  const readOnlyMode = Boolean(guildId && hasGuildAccess === false);

  const content = (
    <>
      {readOnlyMode && (
        <div className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          Read-only: you need Administrator or Manage Server in this server to edit.{' '}
          <a href="/" className="underline">Back to servers</a>
        </div>
      )}
      <div
        className={cn(readOnlyMode && 'pointer-events-none select-text opacity-75')}
        inert={readOnlyMode ? true : undefined}
      >
        {children}
      </div>
    </>
  );

  const userName = authUser?.global_name || authUser?.username || 'Guest';
  const userAvatarUrl =
    authUser?.id && authUser?.avatar
      ? `https://cdn.discordapp.com/avatars/${authUser.id}/${authUser.avatar}.png?size=64`
      : null;

  if (!guildId) {
    return <div className="min-h-screen w-full">{content}</div>;
  }

  return (
    <div className="flex h-screen w-full overflow-hidden">
      <button
        aria-label="Close menu"
        type="button"
        onClick={() => setSidebarOpen(false)}
        className={cn('fixed inset-0 z-30 bg-black/60 transition-opacity lg:hidden', sidebarOpen ? 'opacity-100' : 'pointer-events-none opacity-0')}
      />
      <aside className={cn('fixed inset-y-0 left-0 z-40 transition-transform lg:static lg:z-auto lg:translate-x-0', sidebarOpen ? 'translate-x-0' : '-translate-x-full')}>
        <Suspense fallback={<div className="h-full w-64 border-r border-border bg-sidebar" />}>
          <Sidebar
            guildId={guildId}
            collapsed={sidebarCollapsed && !sidebarOpen}
            onNavigate={() => setSidebarOpen(false)}
            onClose={() => setSidebarOpen(false)}
          />
        </Suspense>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <Suspense fallback={<div className="h-[53px] border-b border-border bg-card" />}>
          <Header
            guildId={guildId}
            onToggleSidebar={toggleSidebarCollapsed}
            onOpenMobile={() => setSidebarOpen(true)}
            userName={userName}
            userAvatarUrl={userAvatarUrl}
          />
        </Suspense>
        <main className="min-w-0 flex-1 overflow-y-auto px-4 pb-16 pt-5 sm:px-6 lg:px-8">
          <div className="w-full min-w-0">{content}</div>
        </main>
      </div>
    </div>
  );
}
