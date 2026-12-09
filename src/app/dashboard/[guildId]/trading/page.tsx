"use client";

import { useEffect, useRef, useState, use } from "react";
import { Button } from "@/components/ui/button";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { ChannelMultiSelect, RoleMultiSelect } from "@/components/ui/discord-selects";
import { Input } from "@/components/ui/input";
import { StatusBanner, Readout, SettingCard, SaveBar } from "@/components/ui/kit";
import { Handshake, HashIcon, ShieldCheckIcon } from "lucide-react";

interface TradingSettings {
  enabled: boolean;
  channel_ids: string[];
  stats_channel_ids: string[];
  staff_role_ids: string[];
  emoji: string;
}

interface LeaderRow {
  user_id: string;
  name: string;
  up: number;
  down: number;
  trades: number;
}

interface TradingStats {
  total_trades: number;
  open_trades: number;
  total_vouches: number;
  top_vouches: LeaderRow[];
  top_trades: LeaderRow[];
}

const LABEL = "mb-2 block text-sm font-medium text-foreground";
const CARD = "rounded-2xl border border-white/[0.06] bg-card p-5 sm:p-6";

function Leaderboard({ title, rows, field, unit }: { title: string; rows: LeaderRow[]; field: "up" | "trades"; unit: string }) {
  const medals = ["🥇", "🥈", "🥉"];
  return (
    <div className={CARD}>
      <h3 className="mb-4 text-base font-semibold text-white">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing yet.</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {rows.map((r, i) => (
            <li key={r.user_id} className="flex items-center justify-between text-sm">
              <span className="text-white">
                <span className="mr-2 inline-block w-6 text-muted-foreground">{medals[i] ?? `#${i + 1}`}</span>
                {r.name || r.user_id}
              </span>
              <span className="font-semibold text-white">
                {r[field]} <span className="font-normal text-muted-foreground">{unit}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export default function TradingPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = use(params);
  const { toast } = useToast();

  const [settings, setSettings] = useState<TradingSettings | null>(null);
  const [stats, setStats] = useState<TradingStats | null>(null);
  const [saving, setSaving] = useState(false);
  const [autoState, setAutoState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const lastSavedRef = useRef("");

  useEffect(() => {
    fetchApi(`/guilds/${guildId}/trading`)
      .then((data: { settings: TradingSettings; stats: TradingStats }) => {
        lastSavedRef.current = JSON.stringify(data.settings);
        setSettings(data.settings);
        setStats(data.stats);
      })
      .catch(() => toast("Failed to load trading settings", "error"));
  }, [guildId, toast]);

  const save = (value: TradingSettings) =>
    fetchApi(`/guilds/${guildId}/trading`, undefined, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(value),
    });

  // Auto-save 800ms after the last edit; an empty emoji is skipped (manual save explains why).
  useEffect(() => {
    if (!settings) return;
    const snapshot = JSON.stringify(settings);
    if (snapshot === lastSavedRef.current || !settings.emoji.trim()) return;

    const timer = setTimeout(async () => {
      setAutoState("saving");
      try {
        await save(settings);
        lastSavedRef.current = snapshot;
        setAutoState("saved");
      } catch {
        setAutoState("error");
      }
    }, 800);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings, guildId]);

  if (!settings) {
    return <div className="glass-card rounded-xl p-6 text-muted-foreground">Loading...</div>;
  }

  const update = <K extends keyof TradingSettings>(key: K, val: TradingSettings[K]) =>
    setSettings((prev) => (prev ? { ...prev, [key]: val } : prev));

  const handleSave = async () => {
    if (!settings.emoji.trim()) {
      toast("Trade emoji cannot be empty.", "error");
      return;
    }
    setSaving(true);
    try {
      await save(settings);
      lastSavedRef.current = JSON.stringify(settings);
      setAutoState("saved");
      toast("Trading settings saved!");
    } catch (e: any) {
      toast(e?.message || "Failed to save settings.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 pb-28">
      <StatusBanner
        icon={Handshake}
        active={settings.enabled}
        title="Trading"
        description="Members post a trade, someone reacts, and the bot opens a private thread for the two traders. Afterwards they vouch each other."
        onToggle={(v) => update("enabled", v)}
      >
        <Readout label="Completed trades" value={stats?.total_trades ?? 0} />
        <Readout label="Open trades" value={stats?.open_trades ?? 0} />
        <Readout label="Total vouches" value={stats?.total_vouches ?? 0} />
        <Readout label="Auto-save" value={autoState === "saving" ? "Saving..." : autoState === "error" ? "Failed" : "On"} />
      </StatusBanner>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-7">
          <SettingCard icon={HashIcon} title="Channels" description="Where trades are posted and where stats commands work.">
            <div className="space-y-5">
              <div>
                <label className={LABEL}>Trading channels</label>
                <ChannelMultiSelect guildId={guildId} value={settings.channel_ids} onChange={(ids) => update("channel_ids", ids)} placeholder="Channels where members post trades..." />
                <p className="mt-2 text-xs text-muted-foreground">The bot adds the trade emoji to every message posted here.</p>
              </div>
              <div>
                <label className={LABEL}>Stats channels</label>
                <ChannelMultiSelect guildId={guildId} value={settings.stats_channel_ids} onChange={(ids) => update("stats_channel_ids", ids)} placeholder="Anywhere" />
                <p className="mt-2 text-xs text-muted-foreground">/trading stats and /trading top only work here. Leave empty to allow anywhere.</p>
              </div>
            </div>
          </SettingCard>

          <SettingCard icon={ShieldCheckIcon} title="Threads & staff" description="Who joins every trade thread.">
            <div className="space-y-5">
              <div>
                <label className={LABEL}>Staff roles</label>
                <RoleMultiSelect guildId={guildId} value={settings.staff_role_ids} onChange={(ids) => update("staff_role_ids", ids)} />
                <p className="mt-2 text-xs text-muted-foreground">Roles must be mentionable, or the bot needs Mention Everyone.</p>
              </div>
              <div className="max-w-[200px]">
                <label className={LABEL}>Trade emoji</label>
                <Input value={settings.emoji} onChange={(e) => update("emoji", e.target.value)} placeholder="🤝" className="text-center text-xl" />
              </div>
            </div>
          </SettingCard>
        </div>

        <div className="space-y-6 xl:col-span-5">
          <Leaderboard title="Top vouches" rows={stats?.top_vouches ?? []} field="up" unit="vouches" />
          <Leaderboard title="Top successful trades" rows={stats?.top_trades ?? []} field="trades" unit="trades" />
        </div>
      </div>
      <SaveBar saving={saving} lastSaved={null} onSave={handleSave} />
    </div>
  );
}
