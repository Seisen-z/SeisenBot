"use client";

import { use, useCallback, useEffect, useState } from "react";
import { StatusBanner, Readout, SettingCard, SaveBar, SwitchRow } from "@/components/ui/kit";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ChannelSelect, ChannelMultiSelect, RoleSelect } from "@/components/ui/discord-selects";
import { useDebouncedAutoSave } from "@/hooks/use-debounced-auto-save";
import { TrendingUpIcon, RefreshCcwIcon, PlusIcon, TrashIcon, LayersIcon, BellIcon, TrophyIcon, TimerIcon } from "lucide-react";

type LevelingTier = {
  id: string;
  name: string;
  threshold: number;
  role_id: string;
};

type LevelingConfig = {
  enabled: boolean;
  excluded_channel_ids: string[];
  cooldown_seconds: number;
  announce_level_up: boolean;
  announce_channel_id: string | null;
  level_up_message: string;
  tiers: LevelingTier[];
};

type LeaderboardRow = {
  user_id: string;
  user_name?: string;
  message_count: number;
  current_tier?: string | null;
  last_message_at?: string | null;
};

const DEFAULT_CONFIG: LevelingConfig = {
  enabled: true,
  excluded_channel_ids: [],
  cooldown_seconds: 5,
  announce_level_up: true,
  announce_channel_id: null,
  level_up_message: "🎉 {mention} just reached **{tier_name}** ({messages} messages) and unlocked {role_mention}!",
  tiers: [],
};

function makeTierId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export default function LevelingPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = use(params);
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  const [config, setConfig] = useState<LevelingConfig>(DEFAULT_CONFIG);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);

  const loadConfig = async (silent = false) => {
    try {
      const cfg = await fetchApi(`/guilds/${guildId}/leveling`);
      setConfig({
        ...DEFAULT_CONFIG,
        ...cfg,
        tiers: Array.isArray(cfg?.tiers) ? cfg.tiers : [],
        excluded_channel_ids: Array.isArray(cfg?.excluded_channel_ids) ? cfg.excluded_channel_ids : [],
      });
    } catch (err: any) {
      if (!silent) toast(`Failed to load leveling settings: ${err?.message || "Unknown error"}`, "error");
    } finally {
      setLoading(false);
      setInitialLoadComplete(true);
    }
  };

  const loadLeaderboard = async (silent = true) => {
    try {
      const lb = await fetchApi(`/guilds/${guildId}/leveling/leaderboard?limit=10`);
      setLeaderboard(Array.isArray(lb?.items) ? lb.items : []);
    } catch (err: any) {
      if (!silent) toast(`Failed to load leaderboard: ${err?.message || "Unknown error"}`, "error");
    }
  };

  // Config is loaded once on mount (and again after a save) — never on the
  // background interval, so it can't clobber tiers/settings you're mid-editing.
  useEffect(() => {
    loadConfig(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guildId]);

  // The leaderboard is safe to refresh in the background since it isn't editable.
  useEffect(() => {
    loadLeaderboard(true);
    const timer = window.setInterval(() => loadLeaderboard(true), 20000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guildId]);

  const persistConfig = useCallback(
    async (value: LevelingConfig) => {
      const next: LevelingConfig = {
        ...value,
        cooldown_seconds: Math.max(0, Number(value.cooldown_seconds || 0)),
        tiers: value.tiers
          .filter((t) => t.role_id)
          .map((t) => ({
            ...t,
            name: t.name?.trim() || `Level ${t.threshold}`,
            threshold: Math.max(1, Number(t.threshold || 1)),
          }))
          .sort((a, b) => a.threshold - b.threshold),
      };
      await fetchApi(`/guilds/${guildId}/leveling`, undefined, {
        method: "PUT",
        body: JSON.stringify(next),
      });
      setLastSaved(new Date());
    },
    [guildId]
  );

  useDebouncedAutoSave({
    value: config,
    enabled: initialLoadComplete,
    contextKey: guildId,
    delay: 1400,
    onSave: persistConfig,
    onError: (err: any) => toast(err?.message || "Auto-save failed for Leveling settings", "error"),
  });

  const saveConfig = async () => {
    setSaving(true);
    try {
      await persistConfig(config);
      toast("Leveling settings saved.");
      await loadLeaderboard(true);
    } catch (err: any) {
      toast(`Failed to save settings: ${err?.message || "Unknown error"}`, "error");
    } finally {
      setSaving(false);
    }
  };

  const addTier = () => {
    setConfig((prev) => ({
      ...prev,
      tiers: [
        ...prev.tiers,
        { id: makeTierId(), name: `Level ${prev.tiers.length + 1}`, threshold: 200, role_id: "" },
      ],
    }));
  };

  const updateTier = (id: string, patch: Partial<LevelingTier>) => {
    setConfig((prev) => ({
      ...prev,
      tiers: prev.tiers.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }));
  };

  const removeTier = (id: string) => {
    setConfig((prev) => ({ ...prev, tiers: prev.tiers.filter((t) => t.id !== id) }));
  };

  const maxMsgs = Math.max(1, ...leaderboard.map((r) => r.message_count));
  const sortedTiers = [...config.tiers].sort((x, y) => x.threshold - y.threshold);

  return (
    <div className="flex flex-col gap-6 pb-28">
      <StatusBanner
        icon={TrendingUpIcon}
        active={config.enabled}
        title="Leveling"
        description="Members climb message-based tiers as they chat. Each tier grants a role."
        onToggle={(v) => setConfig((prev) => ({ ...prev, enabled: v }))}
      >
        <Readout label="Tiers" value={config.tiers.length} />
        <Readout label="Cooldown" value={`${config.cooldown_seconds}s`} />
        <Readout label="Excluded channels" value={config.excluded_channel_ids.length} />
        <Readout label="Level-up posts" value={config.announce_level_up ? "On" : "Silent"} />
      </StatusBanner>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-7">
          <SettingCard
            icon={LayersIcon}
            title="Tier ladder"
            description="Reach the message count, earn the role. Lowest tier first."
            aside={<Button size="sm" variant="outline" className="rounded-full" onClick={addTier}><PlusIcon className="mr-1.5 h-3.5 w-3.5" />Add tier</Button>}
          >
            {sortedTiers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 py-10 text-center text-sm text-muted-foreground">
                No tiers yet. Add one, e.g. 200 messages to &quot;Active Member&quot;.
              </div>
            ) : (
              <ol className="relative space-y-3 before:absolute before:bottom-6 before:left-[19px] before:top-6 before:w-px before:bg-white/[0.08]">
                {sortedTiers.map((tier, i) => (
                  <li key={tier.id} className="relative flex gap-4">
                    <span className="relative z-10 mt-4 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-sm font-semibold text-white ring-4 ring-card">{i + 1}</span>
                    <div className="grid flex-1 gap-3 rounded-xl bg-white/[0.04] p-3 sm:grid-cols-[1fr_120px_1fr_auto] sm:items-end">
                      <label className="space-y-1"><span className="text-xs text-muted-foreground">Name</span>
                        <Input value={tier.name} onChange={(e) => updateTier(tier.id, { name: e.target.value })} /></label>
                      <label className="space-y-1"><span className="text-xs text-muted-foreground">Messages</span>
                        <Input type="number" min={1} value={tier.threshold} onChange={(e) => updateTier(tier.id, { threshold: Number(e.target.value || 1) })} /></label>
                      <label className="space-y-1"><span className="text-xs text-muted-foreground">Role granted</span>
                        <RoleSelect guildId={guildId} value={tier.role_id} onChange={(id) => updateTier(tier.id, { role_id: id })} /></label>
                      <button type="button" onClick={() => removeTier(tier.id)} className="flex h-10 w-10 items-center justify-center rounded-full text-rose-400 transition hover:bg-rose-500/10" aria-label="Remove tier">
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </SettingCard>

          <SettingCard icon={BellIcon} title="Level-up message" description="Variables: {mention} {tier_name} {messages} {role_mention}">
            <div className="space-y-4">
              <SwitchRow title="Announce level ups" description="Post a message when someone reaches a new tier" checked={config.announce_level_up} onChange={(v) => setConfig((prev) => ({ ...prev, announce_level_up: v }))} />
              {config.announce_level_up && (
                <>
                  <Textarea value={config.level_up_message} onChange={(e) => setConfig((prev) => ({ ...prev, level_up_message: e.target.value }))} rows={3} />
                  <div>
                    <label className="mb-2 block text-sm font-medium text-white">Channel <span className="font-normal text-muted-foreground">(blank = where they leveled up)</span></label>
                    <ChannelSelect guildId={guildId} value={config.announce_channel_id || ""} onChange={(val) => setConfig((prev) => ({ ...prev, announce_channel_id: val || null }))} placeholder="Same channel as message..." />
                  </div>
                </>
              )}
            </div>
          </SettingCard>
        </div>

        <div className="space-y-6 xl:col-span-5">
          <SettingCard
            icon={TrophyIcon}
            title="Top members"
            description="Live, refreshes every 20 seconds."
            aside={<button type="button" onClick={() => { loadConfig(false); loadLeaderboard(false); }} className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-white/10 hover:text-white" aria-label="Refresh"><RefreshCcwIcon className="h-4 w-4" /></button>}
          >
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading leaderboard...</p>
            ) : leaderboard.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No leveling stats yet.</p>
            ) : (
              <ul className="space-y-3">
                {leaderboard.map((row, index) => (
                  <li key={`${row.user_id}-${index}`}>
                    <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${index === 0 ? "bg-amber-400/20 text-amber-300" : "bg-white/[0.07] text-muted-foreground"}`}>{index + 1}</span>
                        <span className="truncate font-medium text-white">{row.user_name || row.user_id}</span>
                        {row.current_tier && <span className="shrink-0 rounded-full bg-white/[0.07] px-2 py-0.5 text-[11px] text-slate-300">{row.current_tier}</span>}
                      </span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">{row.message_count.toLocaleString()}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                      <div className="h-full rounded-full bg-white/60" style={{ width: `${(row.message_count / maxMsgs) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </SettingCard>

          <SettingCard icon={TimerIcon} title="Counting rules" description="What counts as a message.">
            <div className="space-y-4">
              <div>
                <label className="mb-2 block text-sm font-medium text-white">Cooldown (seconds)</label>
                <Input type="number" min={0} value={config.cooldown_seconds} onChange={(e) => setConfig((prev) => ({ ...prev, cooldown_seconds: Number(e.target.value || 0) }))} />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-white">Excluded channels</label>
                <ChannelMultiSelect guildId={guildId} value={config.excluded_channel_ids} onChange={(ids) => setConfig((prev) => ({ ...prev, excluded_channel_ids: ids }))} placeholder="Messages everywhere count" />
              </div>
            </div>
          </SettingCard>
        </div>
      </div>
      <SaveBar saving={saving} lastSaved={lastSaved} onSave={saveConfig} />
    </div>
  );
}
