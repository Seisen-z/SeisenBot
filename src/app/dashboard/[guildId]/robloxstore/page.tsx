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
import { Trash2Icon, PlusIcon, StoreIcon, HashIcon, EyeIcon } from "lucide-react";

interface StoreMonitor {
  name?: string;
  group_id: string;
  group_name?: string | null;
  channel_id: string;
  role_id: string;
  seen_count?: number;
  last_checked?: string | null;
}

interface LatestItem {
  id: string;
  name: string;
  description: string;
  price: number | null;
  type_label?: string;
  url: string;
  thumbnail_url?: string;
}

// Shown in the Preview tab until a Group ID resolves to a real item, so the
// embed always reads as a finished post rather than a half-empty shell. It is a
// clothing item on purpose: Roblox renders shirts and pants on an avatar
// mannequin, which is what the real post looks like.
const SAMPLE_ITEM_ID = "77859894379489";
const SAMPLE_ITEM: LatestItem = {
  id: SAMPLE_ITEM_ID,
  name: "Pet Games Shirt",
  description: "A shirt from the group store, shown on a Roblox avatar.",
  price: 45,
  type_label: "Shirt",
  url: `https://www.roblox.com/catalog/${SAMPLE_ITEM_ID}/`,
  // Roblox CDN links expire, so the live copy is refetched below; this is only
  // the fallback for when the bot API cannot be reached.
  thumbnail_url:
    "https://tr.rbxcdn.com/180DAY-352c5c7078246bfd690276a393654931/420/420/Shirt/Png/noFilter",
};

interface GroupInfo {
  name: string;
  description: string;
  member_count: number;
  thumbnail_url: string | null;
  latest_item: LatestItem | null;
}

interface StoreMonitorHealth {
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

export default function RobloxStoreMonitorsPage({ params }: { params: Promise<{ guildId: string }> }) {
  const resolvedParams = use(params);
  const guildId = resolvedParams.guildId;
  const { toast } = useToast();

  const [monitors, setMonitors] = useState<StoreMonitor[]>([]);
  const [activeIdx, setActiveIdx] = useState<number>(-1);
  const [groupInfos, setGroupInfos] = useState<Record<string, GroupInfo>>({});

  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [forcing, setForcing] = useState(false);
  const [loadingGroups, setLoadingGroups] = useState<Record<string, boolean>>({});
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [sampleItem, setSampleItem] = useState<LatestItem>(SAMPLE_ITEM);
  const [monitorHealth, setMonitorHealth] = useState<StoreMonitorHealth | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);

  const fetchGroupInfo = useCallback(async (gid: string) => {
    if (!gid) return;
    setLoadingGroups(prev => {
      if (prev[gid]) return prev;
      return { ...prev, [gid]: true };
    });
    try {
      const data = await fetchApi(`/robloxgroup/${gid}`);
      setGroupInfos(prev => ({ ...prev, [gid]: data as GroupInfo }));
    } catch {
      // Silently fail: invalid group id, or Roblox rate limit.
    } finally {
      setLoadingGroups(prev => ({ ...prev, [gid]: false }));
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    const loadMonitorHealth = async (silent = false) => {
      try {
        const health = await fetchApi(`/guilds/${guildId}/robloxstore/health`);
        if (mounted) setMonitorHealth(health as StoreMonitorHealth);
      } catch {
        if (!silent && mounted) {
          toast("Failed to load store monitor status", "error");
        }
      } finally {
        if (mounted) setHealthLoading(false);
      }
    };

    fetchApi(`/guilds/${guildId}/robloxstore`)
      .then((data: StoreMonitor[]) => {
        const mods = data || [];
        if (!mounted) return;
        setMonitors(mods);
        if (mods.length > 0) setActiveIdx(0);
        mods.forEach(m => {
          if (m.group_id) fetchGroupInfo(m.group_id);
        });
      })
      .catch(() => toast("Failed to load store monitors", "error"))
      .finally(() => {
        if (mounted) setInitialLoadComplete(true);
      });

    // Refresh the sample item so its thumbnail URL is current; the hardcoded
    // fallback stays in place if the bot API is unreachable.
    fetchApi(`/robloxitem/${SAMPLE_ITEM_ID}`)
      .then((item: LatestItem) => {
        if (mounted && item?.thumbnail_url) setSampleItem(item);
      })
      .catch(() => {});

    loadMonitorHealth(true);
    const healthTimer = window.setInterval(() => {
      loadMonitorHealth(true);
    }, 30000);

    return () => {
      mounted = false;
      window.clearInterval(healthTimer);
    };
  }, [guildId, toast, fetchGroupInfo]);

  const persistMonitors = useCallback(async (nextMonitors: StoreMonitor[]) => {
    await fetchApi(`/guilds/${guildId}/robloxstore`, undefined, {
      method: "PUT",
      // seen_ids is deliberately omitted: the API keeps the bot's existing
      // baseline so saving here never replays the whole store.
      body: JSON.stringify(
        nextMonitors.map(m => ({
          name: m.name || null,
          group_id: m.group_id ? String(m.group_id) : null,
          group_name: m.group_name || null,
          channel_id: m.channel_id ? String(m.channel_id) : null,
          role_id: m.role_id ? String(m.role_id) : null,
          last_checked: m.last_checked || null,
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
    onError: (err: any) => toast(err?.message || "Auto-save failed for store monitors", "error"),
  });

  const handleSave = async () => {
    setSaving(true);
    try {
      await persistMonitors(monitors);
      toast("Store Monitors Saved Successfully!");
    } catch (e: any) {
      toast(e?.message || "Failed to save.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleForceCheck = async () => {
    const monitor = monitors[activeIdx];
    if (!monitor || !monitor.group_id || !monitor.channel_id) {
      toast("Monitor must have a Group ID and Channel selected.", "error");
      return;
    }
    setForcing(true);
    try {
      await fetchApi('/trigger/robloxstore', undefined, {
        method: "POST",
        body: JSON.stringify({
          guild_id: guildId,
          payload: {
            group_id: monitor.group_id,
            group_name: monitor.group_name || groupInfos[monitor.group_id]?.name || null,
            channel_id: monitor.channel_id,
            role_id: monitor.role_id || null,
          }
        })
      });

      try {
        const health = await fetchApi(`/guilds/${guildId}/robloxstore/health`);
        setMonitorHealth(health as StoreMonitorHealth);
      } catch {
        // Ignore health refresh errors after force check.
      }

      toast("Posted the newest store item as a test!");
    } catch (err: any) {
      toast(`Error forcing check: ${err.message}`, "error");
    } finally {
      setForcing(false);
    }
  };

  const updateMonitor = (key: keyof StoreMonitor, val: string) => {
    const newM = [...monitors];
    newM[activeIdx] = { ...newM[activeIdx], [key]: val };
    setMonitors(newM);
  };

  const addMonitor = () => {
    setMonitors(prev => {
      setActiveIdx(prev.length);
      return [...prev, { name: "", group_id: "", group_name: "", channel_id: "", role_id: "", last_checked: null }];
    });
  };

  const activeMonitor = monitors[activeIdx];
  const activeGroupInfo = activeMonitor?.group_id ? groupInfos[activeMonitor.group_id] : null;
  const liveItem = activeGroupInfo?.latest_item || null;
  const previewItem = liveItem || sampleItem;
  const previewIsSample = liveItem === null;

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

  const formatPrice = (price: number | null | undefined) => {
    if (price === null || price === undefined) return "Not for Robux";
    return price === 0 ? "Free" : `R$ ${price.toLocaleString()}`;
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

  return (
    <div className="flex flex-col gap-6 pb-28">
      <StatusBanner
        icon={StoreIcon}
        active={statusDotClass.includes("emerald") || statusDotClass.includes("green")}
        title="Roblox store monitors"
        description="Checks each group's store every 5 minutes and posts every new item."
        statusLabels={[statusLabel, statusLabel]}
      >
        <Readout label="Monitors" value={monitorHealth?.monitor_count ?? monitors.length} />
        <Readout label="Last poll" value={<span className="text-base">{formatDateTime(monitorHealth?.last_poll_finished)}</span>} />
        <Readout label="Poll age" value={formatAge(monitorHealth?.age_seconds)} />
        <Readout label="Posted last loop" value={monitorHealth?.last_notifications ?? 0} />
      </StatusBanner>
      {monitorHealth?.last_error && <p className="-mt-3 text-xs text-rose-300">Last loop error: {monitorHealth.last_error}</p>}

      <div className="flex flex-wrap items-center gap-2">
        {monitors.map((m, idx) => {
          const info = m.group_id ? groupInfos[m.group_id] : null;
          const displayName = m.name || info?.name || m.group_name || (m.group_id ? `Group ${m.group_id}` : "Empty monitor");
          const on = activeIdx === idx;
          return (
            <button key={idx} type="button" onClick={() => setActiveIdx(idx)} className={`inline-flex items-center gap-2 rounded-full py-1.5 pl-2 pr-4 text-sm transition ${on ? "bg-white text-neutral-900" : "bg-white/[0.07] text-slate-300 hover:bg-white/[0.12]"}`}>
              {info?.thumbnail_url ? <img src={info.thumbnail_url} alt="" className="h-6 w-6 rounded-full object-cover" /> : <span className="flex h-6 w-6 items-center justify-center rounded-full bg-black/10"><StoreIcon className="h-3.5 w-3.5" /></span>}
              <span className="max-w-[180px] truncate">{displayName}</span>
            </button>
          );
        })}
        <button type="button" onClick={addMonitor} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-dashed border-white/20 px-4 text-sm text-muted-foreground hover:text-white"><PlusIcon className="h-3.5 w-3.5" /> Add monitor</button>
      </div>

      {activeMonitor ? (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
          <div className="space-y-6 xl:col-span-7">
            <SettingCard icon={StoreIcon} title="Group" description="The Roblox group whose store is watched.">
              <div className="space-y-4">
                <div>
                  <label className="mb-2 block text-sm font-medium text-white">Nickname <span className="font-normal text-muted-foreground">(optional)</span></label>
                  <Input value={activeMonitor.name || ""} onChange={(e) => updateMonitor("name", e.target.value)} placeholder="e.g. Main Group Store" />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-white">Group ID</label>
                  <Input value={activeMonitor.group_id || ""} onChange={(e) => updateMonitor("group_id", e.target.value.replace(/[^0-9]/g, ""))} onBlur={() => { if (activeMonitor.group_id) fetchGroupInfo(activeMonitor.group_id); }} placeholder="e.g. 3959677" />
                  <p className="mt-1.5 text-xs text-muted-foreground">The number in the group URL: roblox.com/groups/<span className="text-white">3959677</span>/name. Click away to load it.</p>
                </div>
                {activeGroupInfo && (
                  <div className="flex items-center gap-3 rounded-xl bg-white/[0.045] p-3">
                    {activeGroupInfo.thumbnail_url && <img src={activeGroupInfo.thumbnail_url} alt="" className="h-11 w-11 rounded-lg object-cover" />}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">{activeGroupInfo.name}</p>
                      <p className="text-xs text-muted-foreground">{activeGroupInfo.member_count.toLocaleString()} members{liveItem ? ` · newest: ${liveItem.name}` : " · no store items found"}</p>
                    </div>
                  </div>
                )}
              </div>
            </SettingCard>

            <SettingCard icon={HashIcon} title="Notifications" description="Where new items are announced.">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-white">Channel</label>
                  <ChannelSelect guildId={guildId} value={activeMonitor.channel_id || ""} onChange={(id) => updateMonitor("channel_id", id)} placeholder="Post new items in..." />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-white">Ping role</label>
                  <RoleSelect guildId={guildId} value={activeMonitor.role_id || ""} onChange={(id) => updateMonitor("role_id", id)} placeholder="No role ping..." />
                </div>
              </div>
              <p className="mt-4 text-xs text-muted-foreground">Tracked items: {activeMonitor.seen_count ?? 0} · Last checked: {formatDateTime(activeMonitor.last_checked)}. Items already in the store when the monitor was created are never announced.</p>
            </SettingCard>

            <button type="button" onClick={() => { const newM = monitors.filter((_, i) => i !== activeIdx); setMonitors(newM); setActiveIdx(newM.length > 0 ? 0 : -1); }} className="inline-flex items-center gap-2 text-sm text-rose-400 hover:text-rose-300">
              <Trash2Icon className="h-4 w-4" /> Delete this monitor
            </button>
          </div>

          <div className="xl:sticky xl:top-20 xl:col-span-5">
            <SettingCard
              icon={EyeIcon}
              title="Preview"
              description={previewIsSample ? "Sample item. Enter a Group ID to use its newest item." : "This group's newest existing item."}
              aside={<Button size="sm" className="rounded-full" onClick={handleForceCheck} disabled={forcing || !activeMonitor.group_id || !activeMonitor.channel_id}>{forcing ? "Posting..." : "Post newest item"}</Button>}
            >
              <div className="rounded-xl bg-[#313338] p-4">
                <DiscordMessagePreview
                          botUser={{
                            username: "Seisen Bot",
                            // The component's default avatar path (/bot-avatar.png)
                            // is not in public/, so point at the real bot avatar.
                            avatar:
                              "https://cdn.discordapp.com/avatars/1317544078518554655/49605d3c2eb11ef0dcdebcaf17cfebf3.png",
                          }}
                          message={{
                            content: activeMonitor.role_id ? `<@&${activeMonitor.role_id}>` : null,
                            embeds: [
                              {
                                author: { name: `New item in ${activeGroupInfo?.name || "your group"}'s store` },
                                title: `🛒 ${previewItem.name}`,
                                description: previewItem.description || "*No description provided.*",
                                color: 0x00A2FF,
                                fields: [
                                  { name: "💰 Price", value: formatPrice(previewItem.price), inline: true },
                                  { name: "🏷️ Type", value: previewItem.type_label || "Item", inline: true },
                                  { name: "🆔 Item ID", value: previewItem.id, inline: true },
                                  { name: "📅 Uploaded", value: "a few seconds ago", inline: true },
                                  {
                                    name: "🔗 Link",
                                    value: `[View on Roblox](${previewItem.url})`,
                                    inline: false,
                                  },
                                ],
                                image: previewItem.thumbnail_url ? { url: previewItem.thumbnail_url } : undefined,
                                footer: { text: "Roblox Group Store Monitor" },
                              },
                            ],
                          }}
                        />
              </div>
            </SettingCard>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-white/10 py-24 text-center">
          <StoreIcon className="h-10 w-10 text-slate-500" />
          <p className="text-sm text-muted-foreground">Add a monitor to start watching a group store.</p>
          <Button className="rounded-full" onClick={addMonitor}><PlusIcon className="mr-2 h-4 w-4" /> New monitor</Button>
        </div>
      )}

      <SaveBar saving={saving} lastSaved={lastSaved} onSave={handleSave} />
    </div>
  );
}
