"use client";

import { use, useCallback, useEffect, useState } from "react";
import { StatusBanner, Readout, OptionTiles, RangeField, SaveBar, SwitchRow } from "@/components/ui/kit";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ChannelSelect, ChannelMultiSelect, RoleMultiSelect } from "@/components/ui/discord-selects";
import { useDebouncedAutoSave } from "@/hooks/use-debounced-auto-save";
import { ShieldBanIcon, LogOutIcon, BanIcon } from "lucide-react";

type TrapChannelConfig = {
  enabled: boolean;
  channel_ids: string[];
  action: "kick" | "ban";
  delete_message_hours: number;
  exempt_role_ids: string[];
  delete_trigger_message: boolean;
  reason: string;
  log_channel_id: string | null;
};

const DEFAULT_CONFIG: TrapChannelConfig = {
  enabled: true,
  channel_ids: [],
  action: "kick",
  delete_message_hours: 6,
  exempt_role_ids: [],
  delete_trigger_message: true,
  reason: "Posted in a restricted channel",
  log_channel_id: null,
};

export default function TrapChannelsPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = use(params);
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  const [config, setConfig] = useState<TrapChannelConfig>(DEFAULT_CONFIG);

  const loadConfig = async (silent = false) => {
    try {
      const cfg = await fetchApi(`/guilds/${guildId}/trap_channels`);
      setConfig({
        ...DEFAULT_CONFIG,
        ...cfg,
        channel_ids: Array.isArray(cfg?.channel_ids) ? cfg.channel_ids : [],
        exempt_role_ids: Array.isArray(cfg?.exempt_role_ids) ? cfg.exempt_role_ids : [],
      });
    } catch (err: any) {
      if (!silent) toast(`Failed to load trap channel settings: ${err?.message || "Unknown error"}`, "error");
    } finally {
      setLoading(false);
      setInitialLoadComplete(true);
    }
  };

  useEffect(() => {
    loadConfig(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guildId]);

  const persistConfig = useCallback(
    async (value: TrapChannelConfig) => {
      const next: TrapChannelConfig = {
        ...value,
        delete_message_hours: Math.max(0, Math.min(168, Number(value.delete_message_hours || 0))),
        reason: value.reason?.trim() || DEFAULT_CONFIG.reason,
      };
      await fetchApi(`/guilds/${guildId}/trap_channels`, undefined, {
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
    onError: (err: any) => toast(err?.message || "Auto-save failed for Trap Channel settings", "error"),
  });

  const saveConfig = async () => {
    setSaving(true);
    try {
      await persistConfig(config);
      toast("Trap channel settings saved.");
    } catch (err: any) {
      toast(`Failed to save settings: ${err?.message || "Unknown error"}`, "error");
    } finally {
      setSaving(false);
    }
  };

  const setCfg = (patch: Partial<TrapChannelConfig>) => setConfig((prev) => ({ ...prev, ...patch }));

  return (
    <div className="flex flex-col gap-6 pb-28">
      <StatusBanner
        icon={ShieldBanIcon}
        active={config.enabled}
        title="Trap Channels"
        description="Honeypot channels. Anyone who posts in one (except exempt roles and admins) is removed instantly and their recent messages are purged."
        onToggle={(v) => setCfg({ enabled: v })}
      >
        <Readout label="Trap channels" value={config.channel_ids.length} />
        <Readout label="Punishment" value={config.action === "ban" ? "Ban" : "Kick"} />
        <Readout label="Purge window" value={`${config.delete_message_hours}h`} />
        <Readout label="Exempt roles" value={config.exempt_role_ids.length} />
      </StatusBanner>

      <div className="relative space-y-6 pl-0 md:pl-12">
        <div className="absolute bottom-4 left-[19px] top-4 hidden w-px bg-white/10 md:block" />

        <TrapStep n={1} title="Pick the trap channels" description="Channels real members should never use. Don't trap a channel people actually post in.">
          <ChannelMultiSelect guildId={guildId} value={config.channel_ids} onChange={(ids) => setCfg({ channel_ids: ids })} types={[0, 2, 5, 13, 15]} placeholder="Select one or more channels to trap..." />
        </TrapStep>

        <TrapStep n={2} title="Choose the punishment" description="What happens to whoever falls into the trap.">
          <OptionTiles<"kick" | "ban">
            columns={2}
            value={config.action}
            onChange={(v) => setCfg({ action: v })}
            options={[
              { value: "kick", label: "Kick", description: "Remove them; they can rejoin", icon: LogOutIcon, tone: "warning" },
              { value: "ban", label: "Ban", description: "Permanent, with native message purge", icon: BanIcon, tone: "danger" },
            ]}
          />
          {config.action === "kick" && (
            <p className="mt-4 rounded-xl bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-200/90">
              Kick mode purges by searching every channel the bot can manage. It is best-effort and may miss messages on large servers or hit rate limits. Ban mode uses Discord's native purge, which is more reliable but shows as "Banned" in the audit log.
            </p>
          )}
        </TrapStep>

        <TrapStep n={3} title="Clean up" description="How much of their activity is removed.">
          <div className="grid gap-5 lg:grid-cols-2">
            <RangeField label="Purge their messages from the last" hint="0 keeps everything" min={0} max={168} value={config.delete_message_hours} unit="hours" onChange={(v) => setCfg({ delete_message_hours: v })} />
            <SwitchRow title="Delete the triggering message" description="Remove the message that tripped the trap" checked={config.delete_trigger_message} onChange={(v) => setCfg({ delete_trigger_message: v })} />
          </div>
        </TrapStep>

        <TrapStep n={4} title="Safety & logging" description="Server admins are always exempt automatically.">
          <div className="grid gap-5 lg:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-medium text-foreground">Exempt roles</label>
              <RoleMultiSelect guildId={guildId} value={config.exempt_role_ids} onChange={(ids) => setCfg({ exempt_role_ids: ids })} />
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-foreground">Log channel <span className="font-normal text-muted-foreground">(optional)</span></label>
              <ChannelSelect guildId={guildId} value={config.log_channel_id || ""} onChange={(val) => setCfg({ log_channel_id: val || null })} placeholder="No logging channel..." />
            </div>
            <div className="lg:col-span-2">
              <label className="mb-2 block text-sm font-medium text-foreground">Reason <span className="font-normal text-muted-foreground">(shown in the audit log)</span></label>
              <Textarea value={config.reason} onChange={(e) => setCfg({ reason: e.target.value })} rows={2} />
            </div>
          </div>
        </TrapStep>
      </div>

      <SaveBar saving={saving} lastSaved={lastSaved} onSave={saveConfig} />
    </div>
  );
}

function TrapStep({ n, title, description, children }: { n: number; title: string; description: string; children: React.ReactNode }) {
  return (
    <div className="relative">
      <span className="absolute -left-12 top-5 hidden h-10 w-10 items-center justify-center rounded-full bg-white text-sm font-bold text-neutral-900 ring-4 ring-background md:flex">{n}</span>
      <section className="rounded-2xl border border-white/[0.06] bg-card p-5 sm:p-6">
        <h3 className="text-base font-semibold tracking-tight text-white">{title}</h3>
        <p className="mb-5 mt-0.5 text-sm text-muted-foreground">{description}</p>
        {children}
      </section>
    </div>
  );
}
