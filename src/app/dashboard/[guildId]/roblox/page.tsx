"use client";

import { useCallback, useEffect, useState, use } from "react";
import { Button } from "@/components/ui/button";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { ChannelSelect, RoleSelect } from "@/components/ui/discord-selects";
import { DiscordMessagePreview } from "@/components/ui/discord-message";
import { useDebouncedAutoSave } from "@/hooks/use-debounced-auto-save";
import { Input } from "@/components/ui/input";
import { StatusBanner, Readout, SettingCard, SaveBar } from "@/components/ui/kit";
import { Trash2Icon, PlusIcon, GamepadIcon, HashIcon, EyeIcon } from "lucide-react";

interface RobloxMonitor {
  name?: string;
  universe_id: string;
  channel_id: string;
  role_id: string;
  last_updated: string | null;
}

interface GameInfo {
  name: string;
  playing: number;
  visits: number;
  thumbnail_url: string;
}

interface RobloxMonitorHealth {
  monitor_count: number;
  loop_healthy: boolean;
  is_stale: boolean;
  age_seconds: number | null;
  loop_started_at: string | null;
  last_poll_started: string | null;
  last_poll_finished: string | null;
  last_poll_seconds: number | null;
  last_notifications: number;
  last_error: string | null;
}

export default function RobloxMonitorsPage({ params }: { params: Promise<{ guildId: string }> }) {
  const resolvedParams = use(params);
  const guildId = resolvedParams.guildId;
  const { toast } = useToast();
  
  const [monitors, setMonitors] = useState<RobloxMonitor[]>([]);
  const [activeIdx, setActiveIdx] = useState<number>(-1);
  const [gameInfos, setGameInfos] = useState<Record<string, GameInfo>>({});
  
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [forcing, setForcing] = useState(false);
  const [loadingGames, setLoadingGames] = useState<Record<string, boolean>>({});
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [monitorHealth, setMonitorHealth] = useState<RobloxMonitorHealth | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);

  useEffect(() => {
    let mounted = true;

    const loadMonitorHealth = async (silent = false) => {
      try {
        const health = await fetchApi(`/guilds/${guildId}/roblox/health`);
        if (mounted) setMonitorHealth(health as RobloxMonitorHealth);
      } catch {
        if (!silent && mounted) {
          toast("Failed to load Roblox monitor status", "error");
        }
      } finally {
        if (mounted) setHealthLoading(false);
      }
    };

    fetchApi(`/guilds/${guildId}/roblox`)
      .then((data: RobloxMonitor[]) => {
        const mods = data || [];
        setMonitors(mods);
        if (mods.length > 0) setActiveIdx(0);
        
        // Fetch info for all existing monitors
        mods.forEach(m => {
          if (m.universe_id) fetchGameInfo(m.universe_id);
        });
      })
      .catch(() => toast("Failed to load Roblox monitors", "error"))
      .finally(() => {
        if (mounted) setInitialLoadComplete(true);
      });

    loadMonitorHealth(true);
    const healthTimer = window.setInterval(() => {
      loadMonitorHealth(true);
    }, 30000);

    return () => {
      mounted = false;
      window.clearInterval(healthTimer);
    };
  }, [guildId, toast]);

  const persistMonitors = useCallback(async (nextMonitors: RobloxMonitor[]) => {
    await fetchApi(`/guilds/${guildId}/roblox`, undefined, {
      method: "PUT",
      body: JSON.stringify(
        nextMonitors.map(m => ({
          name: m.name || null,
          universe_id: m.universe_id ? String(m.universe_id) : null,
          channel_id: m.channel_id ? String(m.channel_id) : null,
          role_id: m.role_id ? String(m.role_id) : null,
          last_updated: m.last_updated || null
        }))
      ),
    });
    setLastSaved(new Date());
  }, [guildId]);

  useDebouncedAutoSave({
    value: monitors,
    enabled: initialLoadComplete,
    contextKey: guildId,
    delay: 1500,
    onSave: persistMonitors,
    onError: (err: any) => toast(err?.message || "Auto-save failed for Roblox monitors", "error"),
  });

  const fetchGameInfo = async (uid: string) => {
    if (!uid || gameInfos[uid] || loadingGames[uid]) return;
    
    setLoadingGames(prev => ({ ...prev, [uid]: true }));
    try {
      const data = await fetchApi(`/roblox/${uid}`);
      setGameInfos(prev => ({ ...prev, [uid]: data }));
    } catch (err) {
      // Silently fail, just means we can't find it or API limit
    } finally {
      setLoadingGames(prev => ({ ...prev, [uid]: false }));
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await persistMonitors(monitors);
      toast("Roblox Monitors Saved Successfully!");
    } catch (e: any) {
        toast(e?.message || "Failed to save.", "error");
      } finally {
      setSaving(false);
    }
  };

  const handleForceCheck = async () => {
    const monitor = monitors[activeIdx];
    if (!monitor || !monitor.universe_id || !monitor.channel_id) {
       toast("Monitor must have a Universe ID and Channel selected.", "error");
       return;
    }
    setForcing(true);
    try {
      await fetchApi('/trigger/roblox', undefined, {
        method: "POST",
        body: JSON.stringify({ 
          guild_id: guildId, 
          payload: { 
            universe_id: monitor.universe_id, 
            channel_id: monitor.channel_id,
            role_id: monitor.role_id || null,
          } 
        })
      });

      try {
        const health = await fetchApi(`/guilds/${guildId}/roblox/health`);
        setMonitorHealth(health as RobloxMonitorHealth);
      } catch {
        // Ignore health refresh errors after force check.
      }

      toast("Requested force check successfully!");
    } catch (err: any) {
      toast(`Error forcing check: ${err.message}`, "error");
    } finally {
      setForcing(false);
    }
  };

  const updateMonitor = (key: keyof RobloxMonitor, val: string) => {
    const newM = [...monitors];
    newM[activeIdx] = { ...newM[activeIdx], [key]: val };
    setMonitors(newM);
  };

  const activeMonitor = monitors[activeIdx];
  const activeGameInfo = activeMonitor?.universe_id ? gameInfos[activeMonitor.universe_id] : null;

  const formatDateTime = (value: string | null | undefined) => {
    if (!value) return "Never";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return "Unknown";
    return parsed.toLocaleString();
  };

  const formatAge = (seconds: number | null | undefined) => {
    if (seconds === null || seconds === undefined) return "N/A";
    if (seconds < 60) return `${seconds}s ago`;
    const mins = Math.floor(seconds / 60);
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    return `${hours}h ${mins % 60}m ago`;
  };

  const statusLabel = healthLoading
    ? "Checking"
    : monitorHealth?.loop_healthy
      ? "Healthy"
      : monitorHealth?.last_error
        ? "Error"
        : "Stale";

  const statusDotClass = healthLoading
    ? "bg-slate-400"
    : monitorHealth?.loop_healthy
      ? "bg-emerald-400"
      : monitorHealth?.last_error
        ? "bg-rose-400"
        : "bg-amber-400";

  const addMon = () => {
    setMonitors([...monitors, { name: "", universe_id: "", channel_id: "", role_id: "", last_updated: null }]);
    setActiveIdx(monitors.length);
  };

  return (
    <div className="flex flex-col gap-6 pb-28">
      <StatusBanner
        icon={GamepadIcon}
        active={!!monitorHealth?.loop_healthy}
        title="Roblox game monitors"
        description="Checks every 5 minutes and pings your role when a game updates."
        statusLabels={[statusLabel, statusLabel]}
      >
        <Readout label="Monitors" value={monitorHealth?.monitor_count ?? monitors.length} />
        <Readout label="Last poll" value={<span className="text-base">{formatDateTime(monitorHealth?.last_poll_finished)}</span>} />
        <Readout label="Poll age" value={formatAge(monitorHealth?.age_seconds)} />
        <Readout label="Notifications" value={monitorHealth?.last_notifications ?? 0} />
      </StatusBanner>
      {monitorHealth?.last_error && <p className="-mt-3 text-xs text-rose-300">Last loop error: {monitorHealth.last_error}</p>}

      <div className="flex flex-wrap items-center gap-2">
        {monitors.map((m, idx) => {
          const info = m.universe_id ? gameInfos[m.universe_id] : null;
          const displayName = m.name || info?.name || (m.universe_id ? `Universe ${m.universe_id}` : "Empty monitor");
          const on = activeIdx === idx;
          return (
            <button key={idx} type="button" onClick={() => setActiveIdx(idx)} className={`inline-flex items-center gap-2 rounded-full py-1.5 pl-2 pr-4 text-sm transition ${on ? "bg-white text-neutral-900" : "bg-white/[0.07] text-slate-300 hover:bg-white/[0.12]"}`}>
              {info?.thumbnail_url ? <img src={info.thumbnail_url} alt="" className="h-6 w-6 rounded-full object-cover" /> : <span className="flex h-6 w-6 items-center justify-center rounded-full bg-black/10"><GamepadIcon className="h-3.5 w-3.5" /></span>}
              <span className="max-w-[180px] truncate">{displayName}</span>
            </button>
          );
        })}
        <button type="button" onClick={addMon} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-dashed border-white/20 px-4 text-sm text-muted-foreground hover:text-white"><PlusIcon className="h-3.5 w-3.5" /> Add monitor</button>
      </div>

      {activeMonitor ? (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
          <div className="space-y-6 xl:col-span-7">
            <SettingCard icon={GamepadIcon} title="Game" description="The experience to watch.">
              <div className="space-y-4">
                <div>
                  <label className="mb-2 block text-sm font-medium text-white">Nickname <span className="font-normal text-muted-foreground">(optional)</span></label>
                  <Input value={activeMonitor.name || ""} onChange={(e) => updateMonitor("name", e.target.value)} placeholder="e.g. My Favorite Game" />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-white">Universe ID</label>
                  <Input value={activeMonitor.universe_id || ""} onChange={(e) => updateMonitor("universe_id", e.target.value.replace(/[^0-9]/g, ""))} onBlur={() => { if (activeMonitor.universe_id) fetchGameInfo(activeMonitor.universe_id); }} placeholder="e.g. 5098664031" />
                  <p className="mt-1.5 text-xs text-muted-foreground">Find it on the creator dashboard. Click away to load the game.</p>
                </div>
                {activeGameInfo && (
                  <div className="flex items-center gap-3 rounded-xl bg-white/[0.045] p-3">
                    {activeGameInfo.thumbnail_url && <img src={activeGameInfo.thumbnail_url} alt="" className="h-11 w-11 rounded-lg object-cover" />}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">{activeGameInfo.name}</p>
                      <p className="text-xs text-muted-foreground">{activeGameInfo.playing.toLocaleString()} playing · {activeGameInfo.visits.toLocaleString()} visits</p>
                    </div>
                  </div>
                )}
              </div>
            </SettingCard>

            <SettingCard icon={HashIcon} title="Notifications" description="Where updates are announced.">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-white">Channel</label>
                  <ChannelSelect guildId={guildId} value={activeMonitor.channel_id || ""} onChange={(id) => updateMonitor("channel_id", id)} placeholder="Post updates in..." />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-white">Ping role</label>
                  <RoleSelect guildId={guildId} value={activeMonitor.role_id || ""} onChange={(id) => updateMonitor("role_id", id)} placeholder="No role ping..." />
                </div>
              </div>
            </SettingCard>

            <button type="button" onClick={() => { const newM = monitors.filter((_, i) => i !== activeIdx); setMonitors(newM); setActiveIdx(newM.length > 0 ? 0 : -1); }} className="inline-flex items-center gap-2 text-sm text-rose-400 hover:text-rose-300">
              <Trash2Icon className="h-4 w-4" /> Delete this monitor
            </button>
          </div>

          <div className="xl:sticky xl:top-20 xl:col-span-5">
            <SettingCard
              icon={EyeIcon}
              title="Preview"
              description="The update message."
              aside={<Button size="sm" className="rounded-full" onClick={handleForceCheck} disabled={forcing || !activeMonitor.universe_id || !activeMonitor.channel_id}>{forcing ? "Checking..." : "Force check"}</Button>}
            >
              <div className="rounded-xl bg-[#313338] p-4">
                <DiscordMessagePreview
                  botName="Seisen Bot"
                  timestamp="Today at 12:48 PM"
                  content={activeMonitor.role_id ? `<@&${activeMonitor.role_id}>` : undefined}
                  title={activeGameInfo ? `🔔 ${activeGameInfo.name} — Game Updated!` : "🔔 Game Updated!"}
                  url={activeMonitor.universe_id ? `https://roblox.com/games/${activeMonitor.universe_id}` : undefined}
                  description={`🕹️ **Game**\n${activeGameInfo?.name || "Target Game"}\n\n📊 **Playing**\n${(activeGameInfo?.playing || 0).toLocaleString()}\n\n👍 **Visits**\n${(activeGameInfo?.visits || 0).toLocaleString()}`}
                  thumbnailUrl={activeGameInfo?.thumbnail_url}
                  color="#f47fff"
                  footerText="Roblox Game Monitor"
                  authorIcon="https://cdn.discordapp.com/avatars/1317544078518554655/49605d3c2eb11ef0dcdebcaf17cfebf3.png"
                />
              </div>
            </SettingCard>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-white/10 py-24 text-center">
          <GamepadIcon className="h-10 w-10 text-slate-500" />
          <p className="text-sm text-muted-foreground">Add a monitor to start watching a game.</p>
          <Button className="rounded-full" onClick={addMon}><PlusIcon className="mr-2 h-4 w-4" /> New monitor</Button>
        </div>
      )}

      <SaveBar saving={saving} lastSaved={lastSaved} onSave={handleSave} />
    </div>
  );
}
