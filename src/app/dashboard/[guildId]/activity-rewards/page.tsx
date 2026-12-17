"use client";

import { use, useEffect, useState } from "react";
import { StatusBanner, Readout, SettingCard, SaveBar, UnderlineTabs } from "@/components/ui/kit";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChannelSelect } from "@/components/ui/discord-selects";
import { GiftIcon, RefreshCcwIcon, HistoryIcon, SlidersHorizontalIcon, DicesIcon, TrophyIcon, TargetIcon } from "lucide-react";

type ActivityRewardsConfig = {
  enabled: boolean;
  small_every: number;
  small_days: number;
  big_every: number;
  big_days: number;
  key_pool: "activity_pool" | "giveaway";
  logging_channel_id?: string | null;
};

type ActivityRewardsStatus = {
  tracked_users: number;
  eligible_users: number;
  last_draw_at?: string | null;
  next_draw_at?: string | null;
  recent?: Array<{
    at?: string;
    status?: string;
    winner_user_id?: string;
    tier?: string;
    min_required?: number;
    eligible_count?: number;
    error?: string;
  }>;
  claim_status_counts?: Record<string, number>;
};

type LeaderboardRow = {
  user_id: string;
  user_name?: string;
  message_count: number;
  unique_days: number;
  total_rewards: number;
  last_message_at?: string | null;
  last_reward_at?: string | null;
  next_milestone?: number;
};

const DEFAULT_CONFIG: ActivityRewardsConfig = {
  enabled: true,
  small_every: 400,
  small_days: 3,
  big_every: 600,
  big_days: 7,
  key_pool: "activity_pool",
  logging_channel_id: null,
};

function formatDate(value?: string | null): string {
  if (!value) return "N/A";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "N/A";
  return parsed.toLocaleString();
}

function milestoneDays(n: number, c: ActivityRewardsConfig): number | null {
  if (c.big_every > 0 && n % c.big_every === 0) return c.big_days;
  if (c.small_every > 0 && n % c.small_every === 0) return c.small_days;
  return null;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.floor(a));
  let y = Math.abs(Math.floor(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return Math.max(1, x);
}

function milestoneTrack(c: ActivityRewardsConfig, count = 8): { at: number; days: number; big: boolean }[] {
  const out: { at: number; days: number; big: boolean }[] = [];
  const smallEvery = Math.max(1, c.small_every || 1);
  const step = c.big_every > 0 ? gcd(smallEvery, c.big_every) : smallEvery;
  for (let n = step; out.length < count && n < 1_000_000; n += step) {
    const d = milestoneDays(n, c);
    if (d) out.push({ at: n, days: d, big: c.big_every > 0 && n % c.big_every === 0 });
  }
  return out;
}

function previousMilestone(n: number, c: ActivityRewardsConfig): number {
  for (let m = n - 1; m > 0 && n - m < 100000; m--) if (milestoneDays(m, c)) return m;
  return 0;
}

export default function ActivityRewardsPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = use(params);
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [testingLogging, setTestingLogging] = useState(false);
  const [config, setConfig] = useState<ActivityRewardsConfig>(DEFAULT_CONFIG);
  const [status, setStatus] = useState<ActivityRewardsStatus>({
    tracked_users: 0,
    eligible_users: 0,
    recent: [],
  });
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [actionBusy, setActionBusy] = useState("");

  const loadStatusAndLeaderboard = async (silent = false) => {
    try {
      const [st, lb] = await Promise.all([
        fetchApi(`/guilds/${guildId}/activity_rewards/status`),
        fetchApi(`/guilds/${guildId}/activity_rewards/leaderboard?limit=10`),
      ]);
      setStatus({
        tracked_users: Number(st?.tracked_users || 0),
        eligible_users: Number(st?.eligible_users || 0),
        last_draw_at: st?.last_draw_at || null,
        next_draw_at: st?.next_draw_at || null,
        recent: Array.isArray(st?.recent) ? st.recent : [],
        claim_status_counts: st?.claim_status_counts && typeof st.claim_status_counts === "object" ? st.claim_status_counts : {},
      });
      setLeaderboard(Array.isArray(lb?.items) ? lb.items : []);
    } catch (err: any) {
      if (!silent) toast(`Failed to load activity rewards status: ${err?.message || "Unknown error"}`, "error");
    }
  };

  const loadAll = async (silent = false) => {
    try {
      const [cfg, st, lb] = await Promise.all([
        fetchApi(`/guilds/${guildId}/activity_rewards`),
        fetchApi(`/guilds/${guildId}/activity_rewards/status`),
        fetchApi(`/guilds/${guildId}/activity_rewards/leaderboard?limit=10`),
      ]);
      setConfig({
        ...DEFAULT_CONFIG,
        ...cfg,
      });
      setStatus({
        tracked_users: Number(st?.tracked_users || 0),
        eligible_users: Number(st?.eligible_users || 0),
        last_draw_at: st?.last_draw_at || null,
        next_draw_at: st?.next_draw_at || null,
        recent: Array.isArray(st?.recent) ? st.recent : [],
        claim_status_counts: st?.claim_status_counts && typeof st.claim_status_counts === "object" ? st.claim_status_counts : {},
      });
      setLeaderboard(Array.isArray(lb?.items) ? lb.items : []);
    } catch (err: any) {
      if (!silent) toast(`Failed to load activity rewards: ${err?.message || "Unknown error"}`, "error");
    } finally {
      setLoading(false);
    }
  };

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
        // ignore
      });
  }, []);

  useEffect(() => {
    loadAll(true);
    const timer = window.setInterval(() => loadStatusAndLeaderboard(true), 20000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guildId]);

  const saveConfig = async () => {
    setSaving(true);
    try {
      const next = {
        ...config,
        small_every: Math.max(1, Number(config.small_every || 400)),
        small_days: Math.max(1, Number(config.small_days || 3)),
        big_every: Math.max(0, Number(config.big_every || 0)),
        big_days: Math.max(1, Number(config.big_days || 7)),
      };
      await fetchApi(`/guilds/${guildId}/activity_rewards`, undefined, {
        method: "PUT",
        body: JSON.stringify(next),
      });
      setConfig(next);
      setLastSaved(new Date());
      toast("Activity rewards settings saved.");
      await loadAll(true);
    } catch (err: any) {
      toast(`Failed to save settings: ${err?.message || "Unknown error"}`, "error");
    } finally {
      setSaving(false);
    }
  };

  const testLogging = async () => {
    setTestingLogging(true);
    try {
      await fetchApi(`/guilds/${guildId}/activity_rewards/test_logging`, undefined, { method: "POST" });
      toast("Test log sent to the configured channel.");
    } catch (err: any) {
      toast(`Failed to send test log: ${err?.message || "Unknown error"}`, "error");
    } finally {
      setTestingLogging(false);
    }
  };

  const runManualReroll = async () => {
    setActionBusy("reroll");
    try {
      await fetchApi("/trigger/activity_reward_reroll", undefined, {
        method: "POST",
        body: JSON.stringify({
          guild_id: guildId,
          payload: {
            actor_user_id: currentUserId || undefined,
          },
        }),
      });
      toast("Missed rewards retried.");
      await loadAll(true);
    } catch (err: any) {
      toast(`Retry failed: ${err?.message || "Unknown error"}`, "error");
    } finally {
      setActionBusy("");
    }
  };

  const runManualRevoke = async (userId: string) => {
    setActionBusy(`revoke:${userId}`);
    try {
      await fetchApi("/trigger/activity_reward_revoke", undefined, {
        method: "POST",
        body: JSON.stringify({
          guild_id: guildId,
          payload: {
            target_user_id: userId,
            actor_user_id: currentUserId || undefined,
          },
        }),
      });
      toast(`Revoked open reward channels for ${userId}.`);
      await loadAll(true);
    } catch (err: any) {
      toast(`Revoke failed: ${err?.message || "Unknown error"}`, "error");
    } finally {
      setActionBusy("");
    }
  };

  const [tab, setTab] = useState<"activity" | "rules">("activity");
  const counts = status.claim_status_counts || {};

  return (
    <div className="flex flex-col gap-6 pb-28">
      <StatusBanner
        icon={GiftIcon}
        active={config.enabled}
        title="Activity rewards"
        description={`Every ${config.small_every} messages earns ${config.small_days} days of premium${config.big_every > 0 ? `, every ${config.big_every} earns ${config.big_days} days` : ""}. Keys are delivered automatically.`}
        onToggle={(v) => setConfig((prev) => ({ ...prev, enabled: v }))}
      >
        <Readout label={`Every ${config.small_every} msgs`} value={`${config.small_days} days`} />
        <Readout label={config.big_every > 0 ? `Every ${config.big_every} msgs` : "Big tier"} value={config.big_every > 0 ? `${config.big_days} days` : "Off"} />
        <Readout label="Members rewarded" value={status.eligible_users} />
        <Readout label="Claims pending" value={Number(counts.pending || 0)} />
      </StatusBanner>

      <SettingCard icon={GiftIcon} title="Reward track" description="What members earn as their message count climbs. Edit the numbers in the Milestones tab.">
        <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
          {milestoneTrack(config).map((m) => (
            <li key={m.at} className={`rounded-xl p-4 text-center ${m.big ? "bg-amber-400/10 ring-1 ring-amber-400/40" : "bg-white/[0.05]"}`}>
              <p className="text-xl font-semibold tabular-nums text-white">{m.at.toLocaleString()}</p>
              <p className="text-[11px] text-muted-foreground">messages</p>
              <p className={`mt-2 rounded-full px-2 py-0.5 text-xs font-medium ${m.big ? "bg-amber-400/20 text-amber-200" : "bg-white/[0.08] text-slate-200"}`}>{m.days} days</p>
            </li>
          ))}
        </ol>
      </SettingCard>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <UnderlineTabs
          className="min-w-[260px] flex-1"
          value={tab}
          onChange={setTab}
          tabs={[{ value: "activity", label: "Activity", icon: HistoryIcon }, { value: "rules", label: "Milestones", icon: SlidersHorizontalIcon }]}
        />
        <div className="flex flex-wrap gap-2 pb-2">
          <Button variant="outline" size="sm" className="rounded-full" onClick={() => loadAll(false)}><RefreshCcwIcon className="mr-1.5 h-3.5 w-3.5" />Refresh</Button>
          <Button variant="outline" size="sm" className="rounded-full" onClick={testLogging} disabled={testingLogging || !config.logging_channel_id}>{testingLogging ? "Testing..." : "Test logging"}</Button>
          <Button variant="outline" size="sm" className="rounded-full" onClick={runManualReroll} disabled={actionBusy === "reroll"}><DicesIcon className="mr-1.5 h-3.5 w-3.5" />{actionBusy === "reroll" ? "Retrying..." : "Retry missed"}</Button>
        </div>
      </div>

      {tab === "activity" && (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
          <SettingCard icon={HistoryIcon} title="Recent rewards" description={`Claimed ${Number(counts.claimed || 0)} · Closed ${Number(counts.closed || 0)} · Voided ${Number(counts.voided || 0)}`}>
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading status...</p>
            ) : (status.recent || []).length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No rewards delivered yet.</p>
            ) : (
              <ul className="space-y-2">
                {(status.recent || []).slice().reverse().map((item, index) => (
                  <li key={`${item.at || "unknown"}-${index}`} className="rounded-xl bg-white/[0.045] px-4 py-3 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-medium capitalize text-white">{String(item.status || "unknown")}</span>
                      <span className="text-xs text-muted-foreground">{formatDate(item.at)}</span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {[item.winner_user_id && `winner ${item.winner_user_id}`, item.tier && `tier ${item.tier}`, typeof item.min_required === "number" && `threshold ${item.min_required}`, typeof item.eligible_count === "number" && `${item.eligible_count} eligible`].filter(Boolean).join(" · ") || "No details"}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </SettingCard>

          <SettingCard icon={TrophyIcon} title="Top chatters" description="Revoke closes a member's open reward channels.">
            {leaderboard.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No leaderboard data yet.</p>
            ) : (
              <ul className="space-y-2">
                {leaderboard.map((row, index) => (
                  <li key={`${row.user_id}-${index}`} className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.045] px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${index === 0 ? "bg-amber-400/20 text-amber-300" : "bg-white/[0.07] text-muted-foreground"}`}>{index + 1}</span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">{row.user_name || row.user_id}</p>
                        <p className="text-xs text-muted-foreground">{row.message_count} msgs · {row.total_rewards} earned</p>
                        {row.next_milestone ? (() => {
                          const prev = previousMilestone(row.next_milestone, config);
                          const pct = Math.max(0, Math.min(100, ((row.message_count - prev) / Math.max(1, row.next_milestone - prev)) * 100));
                          return (
                            <div className="mt-1.5 flex items-center gap-2">
                              <div className="h-1.5 w-32 overflow-hidden rounded-full bg-white/[0.08]"><div className="h-full rounded-full bg-white/70" style={{ width: `${pct}%` }} /></div>
                              <span className="text-[11px] text-muted-foreground">{row.next_milestone - row.message_count} to {milestoneDays(row.next_milestone, config)}d key</span>
                            </div>
                          );
                        })() : null}
                      </div>
                    </div>
                    <Button variant="outline" size="sm" className="shrink-0 rounded-full" disabled={actionBusy === `revoke:${row.user_id}`} onClick={() => runManualRevoke(row.user_id)}>
                      {actionBusy === `revoke:${row.user_id}` ? "Revoking..." : "Revoke"}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </SettingCard>
        </div>
      )}

      {tab === "rules" && (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
          <SettingCard icon={GiftIcon} title="Small reward" description="Paid every time a member reaches this many messages.">
            <div className="space-y-4">
                <label className="block space-y-1.5"><span className="text-sm font-medium text-white">Every (messages)</span>
                  <Input type="number" min={1} value={config.small_every} onChange={(e) => setConfig((prev) => ({ ...prev, small_every: Number(e.target.value || 1) }))} />
                  <span className="block text-xs text-muted-foreground">e.g. 400 pays at 400, 800, 1200…</span></label>
                <label className="block space-y-1.5"><span className="text-sm font-medium text-white">Premium days</span>
                  <Input type="number" min={1} value={config.small_days} onChange={(e) => setConfig((prev) => ({ ...prev, small_days: Number(e.target.value || 1) }))} />
                  <span className="block text-xs text-muted-foreground">Length of the key they receive</span></label>
            </div>
          </SettingCard>
          <SettingCard icon={TrophyIcon} title="Big reward" description="Replaces the small reward when both land on the same message count. Set to 0 to turn off.">
            <div className="space-y-4">
                <label className="block space-y-1.5"><span className="text-sm font-medium text-white">Every (messages)</span>
                  <Input type="number" min={0} value={config.big_every} onChange={(e) => setConfig((prev) => ({ ...prev, big_every: Number(e.target.value || 0) }))} />
                  <span className="block text-xs text-muted-foreground">e.g. 600 pays at 600, 1200, 1800…</span></label>
                <label className="block space-y-1.5"><span className="text-sm font-medium text-white">Premium days</span>
                  <Input type="number" min={1} value={config.big_days} onChange={(e) => setConfig((prev) => ({ ...prev, big_days: Number(e.target.value || 1) }))} />
                  <span className="block text-xs text-muted-foreground">Length of the key they receive</span></label>
            </div>
          </SettingCard>
          <SettingCard icon={TargetIcon} title="Delivery" description="Keys arrive in a private channel the member can claim from.">
            <div className="space-y-4">
              <div className="rounded-xl bg-white/[0.045] p-4 text-sm text-slate-200">
                <p className="font-medium text-white">Preview</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {config.small_every} msgs → {config.small_days} days<br />
                  {config.big_every > 0 ? `${config.big_every} msgs → ${config.big_days} days (instead of ${config.small_days})` : "No big tier"}<br />
                  Messages under 8 characters, repeats and spam bursts don&apos;t count.
                </p>
              </div>
              <div><span className="mb-1.5 block text-sm font-medium text-white">Logging channel</span>
                <ChannelSelect guildId={guildId} value={config.logging_channel_id || ""} onChange={(val) => setConfig((prev) => ({ ...prev, logging_channel_id: val }))} /></div>
            </div>
          </SettingCard>
        </div>
      )}

      <SaveBar saving={saving} lastSaved={lastSaved} onSave={saveConfig} />
    </div>
  );
}
