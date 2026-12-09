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
    let cancelled = false;
    (async () => {
      console.log(`[DevTools Auth] Checking session at ${pathname} (isPublic: ${isPublicPath})`);
      try {
        const res = await fetch('/api/auth/me', { cache: 'no-store', credentials: 'include' });
        console.log(`[DevTools Auth] GET /api/auth/me response status: ${res.status}`);
        
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          console.error(`[DevTools Auth ERROR] /api/auth/me failed with status ${res.status}:`, errData);
          if (!cancelled) {
            setIsAuthenticated(false);
            setAuthUser(null);
            setAuthChecked(true);
            if (!isPublicPath) {
              console.warn(`[DevTools Auth Redirect] Protected route (${pathname}) unauthenticated. Redirecting to /login`);
              router.replace('/login');
            }
          }
          return;
        }

        const data = await res.json().catch(() => null);
        console.log('[DevTools Auth Success] Current User:', data);

        if (!cancelled) {
          const hasUser = Boolean(data?.id);
          setIsAuthenticated(hasUser);
          setAuthUser(hasUser ? data : null);
          setAuthChecked(true);

          if (!hasUser && !isPublicPath) {
            console.warn(`[DevTools Auth Redirect] Missing user ID on protected route (${pathname}). Redirecting to /login`);
            router.replace('/login');
          }
        }
      } catch (err) {
        console.error('[DevTools Auth EXCEPTION] Failed to verify session:', err);
        if (!cancelled) {
          setIsAuthenticated(false);
          setAuthUser(null);
          setAuthChecked(true);
          if (!isPublicPath) {
            router.replace('/login');
          }
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isPublicPath, pathname, router]);

  useEffect(() => {
    if (!guildId || !isAuthenticated || isPublicPath) {
      setHasGuildAccess(null);
      return;
    }

    let cancelled = false;
    (async () => {
      console.log(`[DevTools Guild Access] Checking permission for Guild ID: ${guildId}`);
      try {
        const res = await fetch('/api/bot/dashboard-guilds', { cache: 'no-store', credentials: 'include' });
        console.log(`[DevTools Guild Access] GET /api/bot/dashboard-guilds status: ${res.status}`);

        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          console.error(`[DevTools Guild Access ERROR] /api/bot/dashboard-guilds failed (${res.status}):`, errText);
          if (!cancelled) setHasGuildAccess(null);
          return;
        }

        const data = (await res.json().catch(() => null)) as { guilds?: Array<{ id: string; owner?: boolean; permissions?: string; permissions_new?: string }> } | null;
        const guilds = data?.guilds;
        if (!Array.isArray(guilds) || cancelled) {
          console.error('[DevTools Guild Access ERROR] Invalid guilds response structure:', data);
          return;
        }

        const target = guilds.find((guild) => String(guild.id) === String(guildId));
        if (!target) {
          console.warn(`[DevTools Guild Access Denied] Guild ${guildId} not found in manageable guilds list.`);
          setHasGuildAccess(false);
          return;
        }

        if (target.owner) {
          console.log(`[DevTools Guild Access Granted] User is Owner of guild ${guildId}`);
          setHasGuildAccess(true);
          return;
        }

        const permissionValue = String(target.permissions ?? target.permissions_new ?? '0');
        const perms = BigInt(permissionValue);
        const hasManageOrAdmin =
          (perms & BigInt(0x8)) === BigInt(0x8) || (perms & BigInt(0x20)) === BigInt(0x20);

        console.log(`[DevTools Guild Access Result] Guild ${guildId} Admin/Manage access: ${hasManageOrAdmin}`);
        setHasGuildAccess(hasManageOrAdmin);
      } catch (err) {
        console.error('[DevTools Guild Access EXCEPTION] Failed to verify guild access:', err);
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
      <div className={cn(readOnlyMode && 'pointer-events-none select-text opacity-75')}>{children}</div>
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
