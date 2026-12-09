"use client";

import { useCallback, useEffect, useState, use } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { ChannelSelect, RoleSelect } from "@/components/ui/discord-selects";
import { PageTitle, StatCard, UnderlineTabs, SettingCard, OptionTiles, SaveBar } from "@/components/ui/kit";
import { useDebouncedAutoSave } from "@/hooks/use-debounced-auto-save";
import {
  Clock3Icon,
  GiftIcon,
  PlayIcon,
  PlusIcon,
  RefreshCcwIcon,
  TrophyIcon,
  Trash2Icon,
  UsersIcon,
  XIcon,
  ClockIcon,
  HashIcon,
  KeyIcon,
  EyeIcon,
} from "lucide-react";

type GiveawayKeyTier = "none" | "weekly" | "monthly" | "lifetime";

function normalizeKeyTier(value: unknown): GiveawayKeyTier {
  const tier = String(value || "none").trim().toLowerCase();
  if (tier === "weekly" || tier === "monthly" || tier === "lifetime") {
    return tier;
  }
  return "none";
}

function keyTierLabel(tier: GiveawayKeyTier): string {
  if (tier === "weekly") return "Weekly";
  if (tier === "monthly") return "Monthly";
  if (tier === "lifetime") return "Lifetime";
  return "None";
}

interface GiveawayDraft {
  name: string;
  reward_title: string;
  reward_description: string;
  channel_id: string;
  winner_count: number;
  duration_minutes: number;
  ping_role_id: string;
  key_log_channel_id: string;
  emoji: string;
  key_tier: GiveawayKeyTier;
}

interface GiveawayItem {
  guild_id?: string | null;
  channel_id?: string | null;
  message_id?: string | null;
  host_id?: string | null;
  reward_title: string;
  reward_description: string;
  winner_count: number;
  duration_minutes: number;
  ping_role_id?: string | null;
  key_log_channel_id?: string | null;
  emoji: string;
  created_at?: string | null;
  end_at?: string | null;
  ended: boolean;
  ended_at?: string | null;
  ended_by?: string | null;
  ended_reason?: string | null;
  entry_count: number;
  winners: string[];
  jump_url?: string | null;
  reroll_count?: number;
  last_rerolled_at?: string | null;
  last_rerolled_by?: string | null;
  last_reroll_winners?: string[];
  key_tier?: GiveawayKeyTier;
  key_delivery?: {
    tier?: GiveawayKeyTier;
    delivered_count?: number;
    failed_count?: number;
    failed_user_ids?: string[];
    last_delivery_at?: string | null;
  } | null;
  awarded_user_ids?: string[];
  is_active?: boolean;
  is_pending_end?: boolean;
}

interface GiveawayListResponse {
  active_count: number;
  total_count: number;
  items: GiveawayItem[];
}

const DEFAULT_DRAFT: GiveawayDraft = {
  name: "Giveaway 1",
  reward_title: "",
  reward_description: "",
  channel_id: "",
  winner_count: 1,
  duration_minutes: 60,
  ping_role_id: "",
  key_log_channel_id: "",
  emoji: "🎉",
  key_tier: "none",
};

function normalizeDraft(raw: any, fallbackName: string): GiveawayDraft {
  const winnerCount = Math.max(1, Math.min(25, Number(raw?.winner_count || 1)));
  const durationMinutes = Math.max(1, Math.min(10080, Number(raw?.duration_minutes || 60)));
  const emoji = String(raw?.emoji || "🎉").trim() || "🎉";
  const keyTier = normalizeKeyTier(raw?.key_tier);

  return {
    ...DEFAULT_DRAFT,
    ...raw,
    name: String(raw?.name || fallbackName || DEFAULT_DRAFT.name),
    reward_title: String(raw?.reward_title || ""),
    reward_description: String(raw?.reward_description || ""),
    channel_id: String(raw?.channel_id || ""),
    winner_count: winnerCount,
    duration_minutes: durationMinutes,
    ping_role_id: String(raw?.ping_role_id || ""),
    key_log_channel_id: String(raw?.key_log_channel_id || ""),
    emoji,
    key_tier: keyTier,
  };
}

function formatAbsoluteTime(value?: string | null): string {
  if (!value) return "Unknown";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Unknown";
  return parsed.toLocaleString();
}

function formatRemaining(value?: string | null): string {
  if (!value) return "Unknown";
  const end = new Date(value).getTime();
  if (!Number.isFinite(end)) return "Unknown";

  const diff = end - Date.now();
  if (diff <= 0) return "Ended";

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);

  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function statusLabel(item: GiveawayItem): "Active" | "Pending End" | "Ended" {
  if (item.ended) return "Ended";
  if (item.is_pending_end) return "Pending End";
  return "Active";
}

export default function GiveawaysPage({ params }: { params: Promise<{ guildId: string }> }) {
  const resolvedParams = use(params);
  const guildId = resolvedParams.guildId;
  const { toast } = useToast();
  const [drafts, setDrafts] = useState<Record<string, GiveawayDraft>>({});
  const [activeDraftKey, setActiveDraftKey] = useState<string>("");
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);

  const [saving, setSaving] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);

  const [giveaways, setGiveaways] = useState<GiveawayItem[]>([]);
  const [activeCount, setActiveCount] = useState(0);
  const [busyAction, setBusyAction] = useState("");
  const [rerollCounts, setRerollCounts] = useState<Record<string, number>>({});
  const [currentUserId, setCurrentUserId] = useState("");

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        return await res.json();
      })
      .then((data) => {
        if (data?.id) setCurrentUserId(String(data.id));
      })
      .catch(() => {
        // No-op; dashboard triggers can still run without explicit user id.
      });
  }, []);

  useEffect(() => {
    fetchApi(`/guilds/${guildId}/giveaway_drafts`)
      .then((data) => {
        const source = data && typeof data === "object" ? data : {};
        const normalized: Record<string, GiveawayDraft> = {};

        for (const [key, value] of Object.entries(source)) {
          normalized[key] = normalizeDraft(value, key);
        }

        if (Object.keys(normalized).length === 0) {
          normalized[DEFAULT_DRAFT.name] = { ...DEFAULT_DRAFT };
        }

        setDrafts(normalized);
        setActiveDraftKey(Object.keys(normalized)[0] || DEFAULT_DRAFT.name);
      })
      .catch(() => toast("Failed to load giveaway drafts", "error"))
      .finally(() => setInitialLoadComplete(true));
  }, [guildId, toast]);

  const persistDrafts = useCallback(async (nextDrafts: Record<string, GiveawayDraft>) => {
    await fetchApi(`/guilds/${guildId}/giveaway_drafts`, undefined, {
      method: "PUT",
      body: JSON.stringify(nextDrafts),
    });
    setLastSaved(new Date());
  }, [guildId]);

  useDebouncedAutoSave({
    value: drafts,
    enabled: initialLoadComplete,
    contextKey: guildId,
    delay: 1500,
    onSave: persistDrafts,
    onError: (err: any) => toast(err?.message || "Auto-save failed for giveaway drafts", "error"),
  });

  const loadGiveaways = useCallback(async (silent = false) => {
    try {
      const data = (await fetchApi(`/guilds/${guildId}/giveaways`)) as GiveawayListResponse;
      const list = Array.isArray(data?.items) ? data.items : [];
      setGiveaways(list);
      setActiveCount(Number(data?.active_count || 0));
    } catch {
      if (!silent) {
        toast("Failed to load giveaway status", "error");
      }
    }
  }, [guildId, toast]);

  useEffect(() => {
    loadGiveaways(true);
    const timer = window.setInterval(() => {
      loadGiveaways(true);
    }, 20000);

    return () => window.clearInterval(timer);
  }, [loadGiveaways]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await persistDrafts(drafts);
      toast("Giveaway drafts saved!");
    } catch (err: any) {
        toast(err?.message || "Failed to save giveaway drafts", "error");
      } finally {
      setSaving(false);
    }
  };

  const addDraft = () => {
    const nextIndex = Object.keys(drafts).length + 1;
    let key = `Giveaway ${nextIndex}`;
    while (drafts[key]) {
      key = `Giveaway ${Math.floor(Math.random() * 10000)}`;
    }

    setDrafts((prev) => ({
      ...prev,
      [key]: {
        ...DEFAULT_DRAFT,
        name: key,
      },
    }));
    setActiveDraftKey(key);
  };

  const removeDraft = (key: string) => {
    const updated = { ...drafts };
    delete updated[key];

    if (Object.keys(updated).length === 0) {
      updated[DEFAULT_DRAFT.name] = { ...DEFAULT_DRAFT };
    }

    setDrafts(updated);
    setActiveDraftKey(Object.keys(updated)[0] || DEFAULT_DRAFT.name);
  };

  const updateDraft = (patch: Partial<GiveawayDraft>) => {
    if (!activeDraftKey) return;
    setDrafts((prev) => ({
      ...prev,
      [activeDraftKey]: {
        ...prev[activeDraftKey],
        ...patch,
      },
    }));
  };

  const activeDraft = drafts[activeDraftKey];
  const endedCount = giveaways.filter((item) => item.ended).length;
  const activeGiveaways = giveaways.filter((item) => !item.ended);
  const endedGiveaways = giveaways.filter((item) => item.ended);
  const readyToLaunch = Boolean(
    activeDraft?.channel_id &&
      activeDraft?.reward_title.trim().length >= 2 &&
      activeDraft?.winner_count >= 1 &&
      activeDraft?.duration_minutes >= 1
  );

  const launchGiveaway = async () => {
    if (!activeDraft) return;

    if (!activeDraft.channel_id) {
      toast("Select a giveaway channel first", "error");
      return;
    }

    if (activeDraft.reward_title.trim().length < 2) {
      toast("Reward title must be at least 2 characters", "error");
      return;
    }

    setLaunching(true);
    const hostUserId = currentUserId || undefined;
    try {
      await fetchApi("/trigger/create_giveaway", undefined, {
        method: "POST",
        body: JSON.stringify({
          guild_id: guildId,
          payload: {
            channel_id: activeDraft.channel_id,
            reward_title: activeDraft.reward_title.trim(),
            reward_description: activeDraft.reward_description.trim(),
            winner_count: Math.max(1, Math.min(25, Number(activeDraft.winner_count || 1))),
            duration_minutes: Math.max(1, Math.min(10080, Number(activeDraft.duration_minutes || 60))),
            ping_role_id: activeDraft.ping_role_id || null,
            key_log_channel_id: activeDraft.key_log_channel_id || null,
            host_user_id: hostUserId,
            emoji: activeDraft.emoji || "🎉",
            key_tier: normalizeKeyTier(activeDraft.key_tier),
          },
        }),
      });

      toast("Giveaway started! Members can join by reacting with the giveaway emoji.");
      await loadGiveaways(true);
    } catch (err: any) {
      toast(`Failed to start giveaway: ${err.message}`, "error");
    } finally {
      setLaunching(false);
    }
  };

  const endGiveawayNow = async (messageId?: string | null) => {
    if (!messageId) return;

    const actionKey = `end:${messageId}`;
    setBusyAction(actionKey);
    try {
      await fetchApi("/trigger/end_giveaway", undefined, {
        method: "POST",
        body: JSON.stringify({
          guild_id: guildId,
          payload: {
            message_id: messageId,
            ended_by_user_id: currentUserId || undefined,
          },
        }),
      });
      toast("Giveaway ended and winners were announced.");
      await loadGiveaways(true);
    } catch (err: any) {
      toast(`Failed to end giveaway: ${err.message}`, "error");
    } finally {
      setBusyAction("");
    }
  };

  const rerollGiveawayNow = async (messageId?: string | null, rerollWinnerCount?: number) => {
    if (!messageId) return;

    const actionKey = `reroll:${messageId}`;
    setBusyAction(actionKey);
    try {
      await fetchApi("/trigger/reroll_giveaway", undefined, {
        method: "POST",
        body: JSON.stringify({
          guild_id: guildId,
          payload: {
            message_id: messageId,
            rerolled_by_user_id: currentUserId || undefined,
            reroll_winner_count: rerollWinnerCount || undefined,
          },
        }),
      });
      toast("Reroll complete. New winner(s) were announced.");
      await loadGiveaways(true);
    } catch (err: any) {
      toast(`Failed to reroll giveaway: ${err.message}`, "error");
    } finally {
      setBusyAction("");
    }
  };

  const deleteGiveawayNow = async (messageId?: string | null) => {
    if (!messageId) return;

    const actionKey = `delete:${messageId}`;
    setBusyAction(actionKey);
    try {
      await fetchApi("/trigger/delete_giveaway", undefined, {
        method: "POST",
        body: JSON.stringify({
          guild_id: guildId,
          payload: {
            message_id: messageId,
            deleted_by_user_id: currentUserId || undefined,
          },
        }),
      });
      toast("Ended giveaway deleted.");
      await loadGiveaways(true);
    } catch (err: any) {
      toast(`Failed to delete giveaway: ${err.message}`, "error");
    } finally {
      setBusyAction("");
    }
  };

  const [tab, setTab] = useState<"compose" | "live" | "ended">("compose");
  const durLabel = (m: number) => (m >= 1440 && m % 1440 === 0 ? `${m / 1440}d` : m >= 60 ? `${(m / 60).toFixed(1).replace(/\.0$/, "")}h` : `${m}m`);
  const presets = [{ l: "1h", m: 60 }, { l: "6h", m: 360 }, { l: "24h", m: 1440 }, { l: "3d", m: 4320 }, { l: "7d", m: 10080 }];
  const linkBtn = "inline-flex h-9 items-center rounded-full bg-white/[0.07] px-4 text-xs font-medium text-white transition hover:bg-white/[0.12]";

  return (
    <div className="flex flex-col gap-6 pb-28">
      <PageTitle
        icon={GiftIcon}
        title="Giveaways"
        description="Reaction-based giveaways with automatic winners. End or reroll any time."
        actions={
          <Button className="rounded-full" onClick={launchGiveaway} disabled={launching || !readyToLaunch}>
            <PlayIcon className="mr-1.5 h-4 w-4" /> {launching ? "Launching..." : "Start giveaway"}
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Drafts" value={Object.keys(drafts).length} icon={GiftIcon} />
        <StatCard label="Active" value={activeCount} icon={UsersIcon} />
        <StatCard label="Ended" value={endedCount} icon={TrophyIcon} />
        <StatCard label="Draft ready" value={readyToLaunch ? "Yes" : "No"} icon={PlayIcon} />
      </div>

      <UnderlineTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "compose", label: "Composer", icon: GiftIcon },
          { value: "live", label: `Live (${activeGiveaways.length})`, icon: UsersIcon },
          { value: "ended", label: `Ended (${endedGiveaways.length})`, icon: TrophyIcon },
        ]}
      />

      {tab === "compose" && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {Object.keys(drafts).map((key) => {
              const on = activeDraftKey === key;
              return (
                <span key={key} className={`inline-flex items-center rounded-full pl-4 pr-1.5 text-sm transition ${on ? "bg-white text-neutral-900" : "bg-white/[0.07] text-slate-300 hover:bg-white/[0.12]"}`}>
                  <button type="button" onClick={() => setActiveDraftKey(key)} className="max-w-[180px] truncate py-1.5 pr-2">{drafts[key].name || key}</button>
                  <button type="button" onClick={() => removeDraft(key)} aria-label="Delete draft" className={`flex h-6 w-6 items-center justify-center rounded-full opacity-60 hover:opacity-100 ${on ? "hover:bg-black/10" : "hover:bg-white/10"}`}>
                    <XIcon className="h-3.5 w-3.5" />
                  </button>
                </span>
              );
            })}
            <button type="button" onClick={addDraft} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-dashed border-white/20 px-3 text-sm text-muted-foreground hover:text-white">
              <PlusIcon className="h-3.5 w-3.5" /> New draft
            </button>
          </div>

          {!activeDraft ? (
            <div className="py-16 text-center text-sm text-muted-foreground">Select a draft.</div>
          ) : (
            <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
              <div className="space-y-6 xl:col-span-7">
                <SettingCard icon={GiftIcon} title="Prize" description="What members are winning.">
                  <div className="space-y-4">
                    <Input value={activeDraft.name} onChange={(e) => updateDraft({ name: e.target.value })} placeholder="Draft name, e.g. Weekend Nitro Drop" />
                    <Input value={activeDraft.reward_title} onChange={(e) => updateDraft({ reward_title: e.target.value })} placeholder="Reward title, e.g. 1x Nitro Basic" />
                    <Textarea value={activeDraft.reward_description} onChange={(e) => updateDraft({ reward_description: e.target.value })} placeholder="React with 🎉 to enter. Winners will be picked automatically at the end time." className="min-h-[96px]" />
                  </div>
                </SettingCard>

                <SettingCard icon={ClockIcon} title="Timing & winners" description="How long it runs and how many people win.">
                  <div className="space-y-5">
                    <div>
                      <label className="mb-2 block text-sm font-medium text-white">Duration</label>
                      <div className="flex flex-wrap items-center gap-2">
                        {presets.map((p) => (
                          <button key={p.l} type="button" onClick={() => updateDraft({ duration_minutes: p.m })} className={`rounded-full px-4 py-1.5 text-sm transition ${activeDraft.duration_minutes === p.m ? "bg-white text-neutral-900" : "bg-white/[0.07] text-slate-300 hover:bg-white/[0.12]"}`}>{p.l}</button>
                        ))}
                        <div className="flex items-center gap-2 pl-2">
                          <Input
                            type="number" min={0.1} max={168} step="any" className="h-9 w-24"
                            value={Number((activeDraft.duration_minutes / 60).toFixed(2))}
                            onChange={(e) => { const hours = parseFloat(e.target.value) || 1; updateDraft({ duration_minutes: Math.max(1, Math.min(10080, Math.round(hours * 60))) }); }}
                          />
                          <span className="text-sm text-muted-foreground">hours</span>
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-2 block text-sm font-medium text-white">Winners</label>
                        <Input type="number" min={1} max={25} value={activeDraft.winner_count} onChange={(e) => updateDraft({ winner_count: Math.max(1, Math.min(25, Number(e.target.value) || 1)) })} />
                      </div>
                      <div>
                        <label className="mb-2 block text-sm font-medium text-white">Join emoji</label>
                        <Input value={activeDraft.emoji || "🎉"} onChange={(e) => updateDraft({ emoji: e.target.value || "🎉" })} placeholder="🎉" />
                      </div>
                    </div>
                  </div>
                </SettingCard>
              </div>

              <div className="space-y-6 xl:sticky xl:top-20 xl:col-span-5">
                <SettingCard icon={HashIcon} title="Delivery" description="Where it posts and who gets pinged.">
                  <div className="space-y-4">
                    <div>
                      <label className="mb-2 block text-sm font-medium text-white">Channel</label>
                      <ChannelSelect guildId={guildId} value={activeDraft.channel_id || ""} onChange={(id) => updateDraft({ channel_id: id })} placeholder="Select channel..." />
                    </div>
                    <div>
                      <label className="mb-2 block text-sm font-medium text-white">Ping role <span className="font-normal text-muted-foreground">(optional)</span></label>
                      <RoleSelect guildId={guildId} value={activeDraft.ping_role_id || ""} onChange={(id) => updateDraft({ ping_role_id: id })} placeholder="No ping role" />
                    </div>
                  </div>
                </SettingCard>

                <SettingCard icon={KeyIcon} title="Key reward" description="Auto-deliver a license key to winners.">
                  <div className="space-y-4">
                    <OptionTiles<GiveawayKeyTier>
                      columns={2}
                      value={normalizeKeyTier(activeDraft.key_tier)}
                      onChange={(v) => updateDraft({ key_tier: v })}
                      options={[
                        { value: "none", label: "None" },
                        { value: "weekly", label: "Weekly" },
                        { value: "monthly", label: "Monthly" },
                        { value: "lifetime", label: "Lifetime" },
                      ]}
                    />
                    {normalizeKeyTier(activeDraft.key_tier) !== "none" && (
                      <div>
                        <label className="mb-2 block text-sm font-medium text-white">Key log channel <span className="font-normal text-muted-foreground">(optional)</span></label>
                        <ChannelSelect guildId={guildId} value={activeDraft.key_log_channel_id || ""} onChange={(id) => updateDraft({ key_log_channel_id: id })} placeholder="No key log channel" />
                      </div>
                    )}
                  </div>
                </SettingCard>

                <SettingCard icon={EyeIcon} title="Preview" description="As it appears in Discord.">
                  <div className="rounded-xl bg-[#313338] p-4">
                    <p className="text-[11px] text-[#b5bac1]">{activeDraft.emoji || "🎉"} GIVEAWAY</p>
                    <p className="mt-2 text-sm font-semibold leading-relaxed text-[#f2f3f5]">{activeDraft.reward_title?.trim() || "Reward title appears here"}</p>
                    <p className="mt-2 text-sm text-[#dbdee1]">{activeDraft.reward_description?.trim() || "Reward description appears here."}</p>
                    <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg bg-[#404249] px-3 py-2"><p className="text-[10px] text-[#c8ccd2]">Winners</p><p className="mt-0.5 font-semibold text-[#f2f3f5]">{activeDraft.winner_count}</p></div>
                      <div className="rounded-lg bg-[#404249] px-3 py-2"><p className="text-[10px] text-[#c8ccd2]">Duration</p><p className="mt-0.5 font-semibold text-[#f2f3f5]">{durLabel(activeDraft.duration_minutes)}</p></div>
                    </div>
                    <p className="mt-4 flex items-center gap-1.5 text-xs text-[#b5bac1]"><UsersIcon className="h-3.5 w-3.5" /> Join with {activeDraft.emoji || "🎉"}</p>
                  </div>
                </SettingCard>
              </div>
            </div>
          )}
        </>
      )}

      {tab === "live" && (
        <SettingCard
          icon={UsersIcon}
          title="Live giveaways"
          description="Active giveaways, refreshed every 20 seconds."
          aside={<Button variant="outline" size="sm" className="rounded-full" onClick={() => loadGiveaways(false)}><RefreshCcwIcon className="mr-1.5 h-3.5 w-3.5" /> Refresh</Button>}
        >
          {activeGiveaways.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 py-12 text-center text-sm text-muted-foreground">No active giveaways. Start one from the composer.</div>
          ) : (
            <ul className="space-y-3">
              {activeGiveaways.map((item) => {
                const label = statusLabel(item);
                const entries = Math.max(0, Number(item.entry_count || 0));
                const messageId = item.message_id || "";
                const itemKeyTier = normalizeKeyTier(item.key_tier);
                return (
                  <li key={messageId || `${item.reward_title}-${item.end_at}`} className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-white/[0.045] p-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-white">{item.reward_title || "Untitled Giveaway"}</p>
                        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${label === "Active" ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>{label}</span>
                        {itemKeyTier !== "none" && <span className="rounded-full bg-white/[0.07] px-2.5 py-0.5 text-[11px] text-slate-300">{keyTierLabel(itemKeyTier)} key</span>}
                      </div>
                      {item.reward_description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{item.reward_description}</p>}
                      <p className="mt-1.5 text-xs text-muted-foreground">{item.winner_count} winner{item.winner_count === 1 ? "" : "s"} · {entries} entries · ends in {formatRemaining(item.end_at)} ({formatAbsoluteTime(item.end_at)})</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {item.jump_url && <a href={item.jump_url} target="_blank" rel="noreferrer" className={linkBtn}>Open</a>}
                      <Button variant="outline" size="sm" className="rounded-full" disabled={busyAction === `end:${messageId}`} onClick={() => endGiveawayNow(messageId)}>
                        <PlayIcon className="mr-1.5 h-3.5 w-3.5" /> {busyAction === `end:${messageId}` ? "Ending..." : "End now"}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </SettingCard>
      )}

      {tab === "ended" && (
        <SettingCard icon={TrophyIcon} title="Ended giveaways" description="Reroll winners or delete completed entries.">
          {endedGiveaways.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 py-12 text-center text-sm text-muted-foreground">Nothing has ended yet.</div>
          ) : (
            <ul className="space-y-3">
              {endedGiveaways.map((item) => {
                const entries = Math.max(0, Number(item.entry_count || 0));
                const winners = Array.isArray(item.winners) ? item.winners : [];
                const rerollWinners = Array.isArray(item.last_reroll_winners) ? item.last_reroll_winners : [];
                const messageId = item.message_id || "";
                const itemKeyTier = normalizeKeyTier(item.key_tier);
                const keyDelivery = item.key_delivery && typeof item.key_delivery === "object" ? item.key_delivery : null;
                const deliveredCount = Math.max(0, Number(keyDelivery?.delivered_count || 0));
                const failedCount = Math.max(0, Number(keyDelivery?.failed_count || 0));
                const maxRerollWinners = Math.max(1, Math.min(25, Number(item.winner_count || 1)));
                const selectedRerollCount = Math.max(1, Math.min(maxRerollWinners, Number(rerollCounts[messageId] || maxRerollWinners)));
                return (
                  <li key={`ended-${messageId || `${item.reward_title}-${item.ended_at}`}`} className="rounded-xl bg-white/[0.045] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{item.reward_title || "Untitled Giveaway"}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{item.winner_count} winner{item.winner_count === 1 ? "" : "s"} · {entries} entries · ended {formatAbsoluteTime(item.ended_at || item.end_at)}{itemKeyTier !== "none" ? ` · ${keyTierLabel(itemKeyTier)} key` : ""}</p>
                        {winners.length > 0 && <p className="mt-2 text-xs text-emerald-300">Winners: {winners.map((id) => `<@${id}>`).join(", ")}</p>}
                        {rerollWinners.length > 0 && <p className="mt-1 text-xs text-sky-300">Last reroll: {rerollWinners.map((id) => `<@${id}>`).join(", ")}</p>}
                        {itemKeyTier !== "none" && <p className="mt-1 text-xs text-amber-300">Keys: {deliveredCount} sent{failedCount > 0 ? ` · ${failedCount} failed` : ""}</p>}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {item.jump_url && <a href={item.jump_url} target="_blank" rel="noreferrer" className={linkBtn}>Open</a>}
                        <select
                          value={selectedRerollCount}
                          onChange={(e) => { if (!messageId) return; const next = Math.max(1, Math.min(maxRerollWinners, Number(e.target.value) || maxRerollWinners)); setRerollCounts((prev) => ({ ...prev, [messageId]: next })); }}
                          className="h-9 rounded-full px-4 text-xs"
                        >
                          {Array.from({ length: maxRerollWinners }, (_, idx) => idx + 1).map((count) => (<option key={`${messageId}-rc-${count}`} value={count}>Reroll {count}</option>))}
                        </select>
                        <Button variant="outline" size="sm" className="rounded-full" disabled={busyAction === `reroll:${messageId}`} onClick={() => rerollGiveawayNow(messageId, selectedRerollCount)}>
                          <RefreshCcwIcon className="mr-1.5 h-3.5 w-3.5" /> {busyAction === `reroll:${messageId}` ? "Rerolling..." : "Reroll"}
                        </Button>
                        <button type="button" disabled={busyAction === `delete:${messageId}`} onClick={() => deleteGiveawayNow(messageId)} className="flex h-9 w-9 items-center justify-center rounded-full text-rose-400 transition hover:bg-rose-500/10 disabled:opacity-40" aria-label="Delete">
                          <Trash2Icon className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </SettingCard>
      )}

      <SaveBar saving={saving} lastSaved={lastSaved} onSave={handleSave} label="Save drafts" />
    </div>
  );
}
