"use client";

import { use, useCallback, useEffect, useState } from "react";
import { StatusBanner, Readout, SettingCard, SaveBar, RangeField, StatCard, SwitchRow } from "@/components/ui/kit";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { ChannelSelect, ChannelMultiSelect, RoleMultiSelect } from "@/components/ui/discord-selects";
import { useDebouncedAutoSave } from "@/hooks/use-debounced-auto-save";
import { DicesIcon, HashIcon, ShieldCheckIcon, SlidersHorizontalIcon, MegaphoneIcon, TrophyIcon, UsersIcon, KeyRoundIcon, RotateCwIcon } from "lucide-react";

type SlotsConfig = {
  enabled: boolean;
  daily_rolls: number;
  messages_per_roll: number;
  jackpot_chance: number;
  key_chance: number;
  pity: number;
  key_days: number;
  jackpot_days: number;
  max_keys_per_week: number;
  bonus_rolls_on_cap: number;
  log_channel_id: string | null;
  allowed_channel_ids: string[];
  allowed_role_ids: string[];
};

type SlotsStats = {
  players: number;
  total_spins: number;
  keys_won: number;
  pending: number;
  top: { user_id: string; keys_won: number; total_spins: number; pity: number; pending_prize: number }[];
};

const dayLabel = (d: number) => (d === 7 ? "1 week" : d % 7 === 0 && d > 7 ? `${d / 7} weeks` : `${d} days`);

const DEFAULTS: SlotsConfig = {
  enabled: true, daily_rolls: 1, messages_per_roll: 100, jackpot_chance: 0.002, key_chance: 0.03,
  pity: 400, key_days: 2, jackpot_days: 7, max_keys_per_week: 1, bonus_rolls_on_cap: 5, log_channel_id: null,
  allowed_channel_ids: [], allowed_role_ids: [],
};

export default function SlotsPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = use(params);
  const { toast } = useToast();
  const [config, setConfig] = useState<SlotsConfig>(DEFAULTS);
  const [stats, setStats] = useState<SlotsStats | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);

  const loadStats = useCallback(() => {
    fetchApi(`/guilds/${guildId}/slots/stats`).then(setStats).catch(() => {});
  }, [guildId]);

  useEffect(() => {
    fetchApi(`/guilds/${guildId}/slots`)
      .then((d) => {
        setConfig({ ...DEFAULTS, ...(d || {}) });
        setLoaded(true);
      })
      .catch(() => toast("Failed to load key machine settings", "error"));
    loadStats();
  }, [guildId, toast, loadStats]);

  const persist = useCallback(async (next: SlotsConfig) => {
    await fetchApi(`/guilds/${guildId}/slots`, undefined, { method: "PUT", body: JSON.stringify(next) });
    setLastSaved(new Date());
  }, [guildId]);

  useDebouncedAutoSave({
    value: config, enabled: loaded, contextKey: guildId, delay: 1400, onSave: persist,
    onError: (e: any) => toast(e?.message || "Auto-save failed", "error"),
  });

  const save = async () => {
    setSaving(true);
    try { await persist(config); toast("Key machine saved!"); }
    catch (e: any) { toast(e?.message || "Failed to save.", "error"); }
    finally { setSaving(false); }
  };

  const set = (patch: Partial<SlotsConfig>) => setConfig((c) => ({ ...c, ...patch }));
  const pct = (config.jackpot_chance * 100).toFixed(2);
  const where = config.allowed_channel_ids.length ? `${config.allowed_channel_ids.length} channel${config.allowed_channel_ids.length > 1 ? "s" : ""}` : "Any channel";
  const who = config.allowed_role_ids.length ? `${config.allowed_role_ids.length} role${config.allowed_role_ids.length > 1 ? "s" : ""}` : "Everyone";

  return (
    <div className="space-y-6 pb-28">
      <StatusBanner
        icon={DicesIcon}
        active={config.enabled}
        title="777 Key Machine"
        description={`Members open their own /slots panel and spin. 777 wins ${dayLabel(config.jackpot_days)} and 🔑🔑🔑 wins ${dayLabel(config.key_days)} of premium. Winners extend one of their keys or take a new one.`}
        onToggle={(v) => set({ enabled: v })}
      >
        <Readout label={`777 · ${dayLabel(config.jackpot_days)}`} value={`${pct}%`} />
        <Readout label={`Key · ${dayLabel(config.key_days)}`} value={`${(config.key_chance * 100).toFixed(1)}%`} />
        <Readout label="Where" value={where} />
        <Readout label="Who" value={who} />
      </StatusBanner>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <SettingCard icon={HashIcon} title="Allowed channels" description="Members can only open the machine in these channels. Leave empty to allow everywhere.">
          <ChannelMultiSelect guildId={guildId} value={config.allowed_channel_ids} onChange={(ids) => set({ allowed_channel_ids: ids })} placeholder="Any channel" />
        </SettingCard>
        <SettingCard icon={ShieldCheckIcon} title="Allowed roles" description="Only members with one of these roles can play. Leave empty to allow everyone.">
          <RoleMultiSelect guildId={guildId} value={config.allowed_role_ids} onChange={(ids) => set({ allowed_role_ids: ids })} />
        </SettingCard>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <SettingCard icon={RotateCwIcon} title="Rolls" description="Rolls are earned, so the machine can't be spammed.">
          <div className="space-y-6">
            <RangeField label="Free rolls per day" min={0} max={10} value={config.daily_rolls} onChange={(v) => set({ daily_rolls: v })} />
            <RangeField label="Messages per extra roll" hint="0 turns message rolls off" min={0} max={1000} step={10} value={config.messages_per_roll} onChange={(v) => set({ messages_per_roll: v })} />
          </div>
        </SettingCard>
        <SettingCard icon={SlidersHorizontalIcon} title="Prizes & odds" description="Two prizes. Both are premium keys: the winner extends one of theirs or takes a new one.">
          <div className="space-y-6">
            <div className="space-y-5 rounded-xl bg-white/[0.04] p-4">
              <p className="text-sm font-semibold text-white">7️⃣7️⃣7️⃣ Jackpot</p>
              <RangeField label="Chance" min={0.1} max={5} step={0.1} unit="%" value={Number((config.jackpot_chance * 100).toFixed(1))} onChange={(v) => set({ jackpot_chance: v / 100 })} />
              <RangeField label="Prize" min={1} max={60} value={config.jackpot_days} onChange={(v) => set({ jackpot_days: v })} unit="days" />
              <RangeField label="Guaranteed after" hint="Spins without a jackpot before the next is guaranteed (0 = off)" min={0} max={1000} step={10} value={config.pity} onChange={(v) => set({ pity: v })} unit="spins" />
              <RangeField label="Max jackpots per member per week" hint="0 = unlimited. Extra wins give bonus rolls instead." min={0} max={10} value={config.max_keys_per_week} onChange={(v) => set({ max_keys_per_week: v })} />
            </div>
            <div className="space-y-5 rounded-xl bg-white/[0.04] p-4">
              <p className="text-sm font-semibold text-white">🔑🔑🔑 Key</p>
              <RangeField label="Chance" min={0.1} max={20} step={0.1} unit="%" value={Number((config.key_chance * 100).toFixed(1))} onChange={(v) => set({ key_chance: v / 100 })} />
              <RangeField label="Prize" min={1} max={30} value={config.key_days} onChange={(v) => set({ key_days: v })} unit="days" />
            </div>
          </div>
        </SettingCard>
      </div>

      <SettingCard icon={MegaphoneIcon} title="Winner announcements" description="Post a message when someone hits 777.">
        <ChannelSelect guildId={guildId} value={config.log_channel_id || ""} onChange={(id) => set({ log_channel_id: id || null })} placeholder="No announcements" />
      </SettingCard>

      <SettingCard icon={TrophyIcon} title="Players" description="Who is playing and winning.">
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard icon={UsersIcon} value={stats?.players ?? "–"} label="Players" />
          <StatCard icon={DicesIcon} value={stats?.total_spins ?? "–"} label="Total spins" />
          <StatCard icon={KeyRoundIcon} value={stats?.keys_won ?? "–"} label="Prizes claimed" />
          <StatCard icon={TrophyIcon} value={stats?.pending ?? "–"} label="Waiting to claim" />
        </div>
        {stats && stats.top.length > 0 ? (
          <ul className="divide-y divide-white/[0.06] rounded-xl bg-white/[0.03]">
            {stats.top.map((p, i) => (
              <li key={p.user_id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                <span className="text-white">#{i + 1} <span className="font-mono text-muted-foreground">{p.user_id}</span></span>
                <span className="text-muted-foreground">{p.total_spins} spins · pity {p.pity} · <span className="font-semibold text-white">{p.keys_won} won</span></span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No spins yet.</p>
        )}
      </SettingCard>

      <SaveBar saving={saving} lastSaved={lastSaved} onSave={save} />
    </div>
  );
}
