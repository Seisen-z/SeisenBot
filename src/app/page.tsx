import Link from "next/link";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createHash } from "crypto";
import {
  AlertCircleIcon,
  ExternalLinkIcon,
  LogOutIcon,
} from "lucide-react";

export const dynamic = "force-dynamic";

// Keep short-lived response data during navigation and render bursts.
const HOME_CACHE_TTL_MS = 20_000;
const HOME_CACHE_MAX_ENTRIES = 200;
const _profileCache = new Map<
  string,
  {
    user: any;
    guilds: any[];
    botGuildIds: string[];
    botGuildLookupAvailable: boolean;
    expiresAt: number;
  }
>();

function setProfileCache(
  key: string,
  entry: {
    user: any;
    guilds: any[];
    botGuildIds: string[];
    botGuildLookupAvailable: boolean;
    expiresAt: number;
  },
) {
  const now = Date.now();
  for (const [k, v] of _profileCache.entries()) {
    if (v.expiresAt <= now) _profileCache.delete(k);
  }
  while (_profileCache.size >= HOME_CACHE_MAX_ENTRIES) {
    const oldestKey = _profileCache.keys().next().value;
    if (!oldestKey) break;
    _profileCache.delete(oldestKey);
  }
  _profileCache.set(key, entry);
}

function tokenCacheKey(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function resolveServerApiBase(): string {
  let raw = process.env.BOT_API_URL || process.env.API_PROXY_TARGET || process.env.NEXT_PUBLIC_API_URL || "https://seisenbot.wisp.uno";
  raw = raw.trim().replace(/\/+$/, "");
  if (raw.startsWith("http://") && !raw.includes("localhost") && !raw.includes("127.0.0.1")) {
    raw = raw.replace(/^http:\/\//i, "https://");
  }
  return raw.endsWith("/api") ? raw : `${raw}/api`;
}

const SERVER_API_BASE = resolveServerApiBase();

const DISCORD_CLIENT_ID = process.env.DISCORD_CLIENT_ID;

/** Moderation-oriented bot invite (no Administrator / 8): Manage Server, roles, channels, kick, ban, moderate, messages, nicknames, core messaging permissions. */
const MOD_BOT_PERMISSIONS = "1099914670390";

function decodeCookieToken(value: string | undefined) {
  if (!value) return undefined;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function getInviteUrl(guildId: string) {
  if (!DISCORD_CLIENT_ID) return null;

  const params = new URLSearchParams({
    client_id: DISCORD_CLIENT_ID,
    permissions: MOD_BOT_PERMISSIONS,
    scope: "bot applications.commands",
    guild_id: guildId,
    disable_guild_select: "true",
  });

  return `https://discord.com/oauth2/authorize?${params.toString()}`;
}

export default async function HomePage() {
  const cookieStore = await cookies();
  const token = decodeCookieToken(cookieStore.get("session_token")?.value);

  if (!token) redirect("/login");

  const cacheKey = tokenCacheKey(token);
  const now = Date.now();

  let user: any = null;
  let guilds: any[] = [];
  let botGuildIds: Set<string> = new Set();
  let botGuildLookupAvailable = false;
  let requiresReauth = false;

  const cachedProfile = _profileCache.get(cacheKey);
  if (cachedProfile && cachedProfile.expiresAt > now) {
    user = cachedProfile.user;
    guilds = cachedProfile.guilds;
    botGuildIds = new Set(cachedProfile.botGuildIds);
    botGuildLookupAvailable = cachedProfile.botGuildLookupAvailable;
  } else {
    try {
      const [resUser, resDashboardGuilds] = await Promise.all([
        fetch("https://discord.com/api/users/@me", {
          headers: {
            Authorization: `Bearer ${token}`,
            "User-Agent": "SeisenHubDashboard/1.0",
          },
        }),
        fetch(`${SERVER_API_BASE.replace(/\/api$/, '')}/api/bot/dashboard-guilds`, {
          headers: {
            Authorization: `Bearer ${token}`,
            "User-Agent": "SeisenHubDashboard/1.0",
          },
          cache: "no-store",
        }),
      ]);

      // ONLY require re-auth if Discord itself says the access token is invalid (401).
      // Never boot the user to /login?error=auth_failed if Discord accepted the user token!
      if (resUser.status === 401) {
        requiresReauth = true;
      }

      if (resUser.ok) user = await resUser.json();
      const dashboardGuildData = resDashboardGuilds.ok ? await resDashboardGuilds.json() : null;
      if (Array.isArray(dashboardGuildData?.guilds)) guilds = dashboardGuildData.guilds;
      if (Array.isArray(dashboardGuildData?.bot_guild_ids)) {
        botGuildIds = new Set(dashboardGuildData.bot_guild_ids);
        botGuildLookupAvailable = true;
      }

      // Fallback: If bot API call failed/empty but user token is valid, fetch user's guilds directly from Discord API
      if (guilds.length === 0 && resUser.ok) {
        try {
          const resDirectGuilds = await fetch("https://discord.com/api/users/@me/guilds", {
            headers: {
              Authorization: `Bearer ${token}`,
              "User-Agent": "SeisenHubDashboard/1.0",
            },
          });
          if (resDirectGuilds.ok) {
            const rawGuilds = await resDirectGuilds.json();
            if (Array.isArray(rawGuilds)) guilds = rawGuilds;
          }
        } catch {
          /* ignore */
        }
      }

      if (resUser.ok && guilds.length > 0) {
        setProfileCache(cacheKey, {
          user,
          guilds,
          botGuildIds: Array.from(botGuildIds),
          botGuildLookupAvailable,
          expiresAt: now + HOME_CACHE_TTL_MS,
        });
      } else if (!requiresReauth && cachedProfile) {
        user = cachedProfile.user;
        guilds = cachedProfile.guilds;
        botGuildIds = new Set(cachedProfile.botGuildIds);
        botGuildLookupAvailable = cachedProfile.botGuildLookupAvailable;
      }
    } catch {
      if (cachedProfile) {
        user = cachedProfile.user;
        guilds = cachedProfile.guilds;
        botGuildIds = new Set(cachedProfile.botGuildIds);
        botGuildLookupAvailable = cachedProfile.botGuildLookupAvailable;
      }
    }
  }

  if (requiresReauth) {
    redirect("/login?error=auth_failed");
  }

  const adminGuilds = guilds.filter((g: any) => {
    if (g.owner) return true;

    const permissionValue = g.permissions ?? g.permissions_new ?? "0";
    try {
      const perms = BigInt(permissionValue);
      return (
        (perms & BigInt(0x8)) === BigInt(0x8) ||
        (perms & BigInt(0x20)) === BigInt(0x20)
      );
    } catch {
      return false;
    }
  });

  const sortedGuilds = [...adminGuilds].sort(
    (a, b) => (botGuildIds.has(b.id) ? 1 : 0) - (botGuildIds.has(a.id) ? 1 : 0)
  );

  const avatarUrl = user?.avatar
    ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png`
    : null;

  const displayName = user?.global_name || user?.username || "Unknown";
  const connectedGuildCount = botGuildLookupAvailable
    ? sortedGuilds.filter((g) => botGuildIds.has(g.id)).length
    : 0;

  const Avatar = ({ guild, dim }: { guild: any; dim?: boolean }) => {
    const iconUrl = guild.icon ? `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png` : null;
    return (
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white/10 text-sm font-bold text-white ${dim ? "grayscale opacity-60" : ""}`}>
        {iconUrl ? <img src={iconUrl} alt="" className="h-full w-full object-cover" /> : guild.name.charAt(0).toUpperCase()}
      </span>
    );
  };

  return (
    <div className="min-h-screen w-full px-6 py-8 sm:px-10 lg:px-12">
      <header className="flex items-center justify-between">
        <span className="text-base font-bold tracking-tight text-white">Seisen</span>
        <div className="flex items-center gap-4 text-sm text-slate-400">
          <span className="flex items-center gap-2">
            {avatarUrl ? (
              <img src={avatarUrl} alt="" className="h-6 w-6 rounded-full" />
            ) : (
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-xs font-bold text-white">{displayName.charAt(0).toUpperCase()}</span>
            )}
            {displayName}
          </span>
          <a href="/api/auth/discord/logout" className="flex items-center gap-1.5 hover:text-white">
            <LogOutIcon className="h-4 w-4" /> Log out
          </a>
        </div>
      </header>

      <div className="mt-12">
        <h1 className="text-5xl font-bold leading-[1.02] tracking-tight text-white">Choose a server</h1>
        <p className="mt-3 text-slate-400">
          {botGuildLookupAvailable ? `The bot is in ${connectedGuildCount} of your ${sortedGuilds.length} servers.` : "Servers you can manage."}
        </p>
      </div>

      {sortedGuilds.length === 0 ? (
        <p className="mt-10 max-w-md border-l-2 border-blue-500 pl-4 text-sm text-slate-400">
          No servers found. You need Administrator or Manage Server on a server to use the dashboard.
        </p>
      ) : (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {sortedGuilds.map((guild: any) => {
            const botHere = !botGuildLookupAvailable || botGuildIds.has(guild.id);
            const inviteUrl = getInviteUrl(guild.id);
            return (
              <li key={guild.id}>
                {botHere ? (
                  <Link href={`/dashboard/${guild.id}`} className="group flex items-center gap-4 rounded-xl border border-border bg-card p-4 transition-colors hover:border-white/25 hover:bg-white/[0.04]">
                    <Avatar guild={guild} />
                    <span className="flex-1 truncate font-medium text-white group-hover:text-blue-400">{guild.name}</span>
                    <span className="pr-2 text-sm text-slate-500 group-hover:text-white">Open</span>
                  </Link>
                ) : (
                  <div className="flex items-center gap-4 rounded-xl border border-border bg-card p-4">
                    <Avatar guild={guild} dim />
                    <span className="flex-1 truncate text-slate-400">{guild.name}</span>
                    {inviteUrl ? (
                      <a href={inviteUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1 pr-2 text-sm text-blue-400 hover:underline">
                        Add the bot <ExternalLinkIcon className="h-3 w-3" />
                      </a>
                    ) : (
                      <span className="pr-2 text-sm text-slate-600">Bot not added</span>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
