"use client";

import { useCallback, useEffect, useState, use } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fetchApi } from "@/lib/api";
import { toDashboardErrorState, type DashboardErrorState } from "@/lib/dashboard-errors";
import { useToast } from "@/components/ui/toast";
import { ChannelSelect, RoleMultiSelect, ChannelMultiSelect } from "@/components/ui/discord-selects";
import { StatusBanner, Readout, SettingCard, OptionTiles, RangeField, SaveBar, SwitchRow } from "@/components/ui/kit";
import { DashboardErrorBanner } from "@/components/ui/dashboard-error-banner";
import { useDebouncedAutoSave } from "@/hooks/use-debounced-auto-save";
import { ShieldAlertIcon, GaugeIcon, GavelIcon, AlertTriangleIcon, TimerIcon, LogOutIcon, BanIcon, BellIcon, ShieldCheckIcon } from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────

interface AntiSpamConfig {
  enabled: boolean;
  threshold: number;
  window_seconds: number;
  action: "warn" | "timeout" | "kick" | "ban";
  timeout_minutes: number;
  delete_messages: boolean;
  log_channel_id: string;
  exempt_role_ids: string[];
  exempt_channel_ids: string[];
  dm_user_on_action: boolean;
  dm_message: string;
}

const DEFAULT_CONFIG: AntiSpamConfig = {
  enabled: false,
  threshold: 5,
  window_seconds: 5,
  action: "timeout",
  timeout_minutes: 10,
  delete_messages: true,
  log_channel_id: "",
  exempt_role_ids: [],
  exempt_channel_ids: [],
  dm_user_on_action: true,
  dm_message: "You were actioned in this server for sending too many messages too quickly (spam).",
};

function normalizeConfig(raw: any): AntiSpamConfig {
  const action = ["warn", "timeout", "kick", "ban"].includes(raw?.action)
    ? (raw.action as AntiSpamConfig["action"])
    : "timeout";
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    action,
    threshold: Math.max(1, Math.min(20, Number(raw?.threshold || 5))),
    window_seconds: Math.max(1, Math.min(30, Number(raw?.window_seconds || 5))),
    timeout_minutes: Math.max(1, Number(raw?.timeout_minutes || 10)),
    log_channel_id: String(raw?.log_channel_id || ""),
    exempt_role_ids: Array.isArray(raw?.exempt_role_ids) ? raw.exempt_role_ids.map(String) : [],
    exempt_channel_ids: Array.isArray(raw?.exempt_channel_ids) ? raw.exempt_channel_ids.map(String) : [],
    dm_message: String(raw?.dm_message || DEFAULT_CONFIG.dm_message),
  };
}

// ── Section wrapper ───────────────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-[#15171c] p-6 space-y-4">
      <h2 className="text-base font-semibold text-white">{title}</h2>
      {children}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function AntiSpamPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = use(params);
  const { toast } = useToast();

  const [config, setConfig] = useState<AntiSpamConfig>(DEFAULT_CONFIG);
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [lastLoadedAt, setLastLoadedAt] = useState<Date | null>(null);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  const [loadError, setLoadError] = useState<DashboardErrorState | null>(null);

  const loadConfig = useCallback(() => {
    setLoadError(null);
    setInitialLoadComplete(false);
    fetchApi(`/guilds/${guildId}/anti-spam`)
      .then((data) => {
        setConfig(normalizeConfig(data || {}));
        setLastLoadedAt(new Date());
      })
      .catch((err: any) => {
        setLoadError(toDashboardErrorState(err, "Failed to load Anti-Spam settings."));
        toast(err?.message || "Failed to load Anti-Spam settings", "error");
      })
      .finally(() => setInitialLoadComplete(true));
  }, [guildId, toast]);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const persistConfig = useCallback(
    async (next: AntiSpamConfig) => {
      await fetchApi(`/guilds/${guildId}/anti-spam`, undefined, {
        method: "PUT",
        body: JSON.stringify({
          ...next,
          log_channel_id: next.log_channel_id || null,
          timeout_minutes: Math.max(1, next.timeout_minutes),
          threshold: Math.max(1, next.threshold),
          window_seconds: Math.max(1, next.window_seconds),
        }),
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
    onError: (err: any) => toast(err?.message || "Auto-save failed for Anti-Spam settings", "error"),
  });

  const handleSave = async () => {
    setSaving(true);
    try {
      await persistConfig(config);
      toast("Anti-Spam settings saved!");
    } catch (err: any) {
      toast(err?.message || "Failed to save Anti-Spam settings.", "error");
    } finally {
      setSaving(false);
    }
  };

  const update = (key: keyof AntiSpamConfig, value: any) =>
    setConfig((prev) => ({ ...prev, [key]: value }));

  return (
    <div className="flex flex-col gap-6 pb-28">
      <StatusBanner
        icon={ShieldAlertIcon}
        active={config.enabled}
        title="Anti-Spam"
        description="Rate-limits members who send too many messages in a short window, then warns, times out, kicks or bans them."
        onToggle={(v) => update("enabled", v)}
      >
        <Readout label="Trigger" value={`${config.threshold} msgs / ${config.window_seconds}s`} />
        <Readout label="Action" value={config.action.charAt(0).toUpperCase() + config.action.slice(1) + (config.action === "timeout" ? ` · ${config.timeout_minutes}m` : "")} />
        <Readout label="Exempt roles" value={config.exempt_role_ids.length} />
        <Readout label="Exempt channels" value={config.exempt_channel_ids.length} />
      </StatusBanner>

      {loadError && (
        <DashboardErrorBanner
          message={loadError.message}
          onRetry={loadConfig}
          actionLabel={loadError.needsRelogin ? "Login" : undefined}
          actionHref={loadError.needsRelogin ? "/login" : undefined}
        />
      )}

      <div className="grid gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-7">
          <SettingCard icon={GaugeIcon} title="Detection" description="How fast is too fast? Tune this to your server's normal chat pace.">
            <div className="grid gap-8 md:grid-cols-2">
              <RangeField label="Messages" hint="Sent by one member" min={1} max={20} value={config.threshold} onChange={(v) => update("threshold", v)} />
              <RangeField label="Window" hint="Within this time" min={1} max={30} value={config.window_seconds} unit="sec" onChange={(v) => update("window_seconds", v)} />
            </div>
            <p className="mt-6 rounded-xl bg-white/[0.045] px-4 py-3 text-sm text-muted-foreground">
              Triggers when someone sends <span className="font-semibold text-white">{config.threshold}</span> messages within{" "}
              <span className="font-semibold text-white">{config.window_seconds}</span> second{config.window_seconds !== 1 ? "s" : ""}.
            </p>
          </SettingCard>

          <SettingCard icon={GavelIcon} title="Punishment" description="What happens when someone trips the detector.">
            <OptionTiles<AntiSpamConfig["action"]>
              value={config.action}
              onChange={(v) => update("action", v)}
              options={[
                { value: "warn", label: "Warn", description: "DM only, no punishment", icon: AlertTriangleIcon, tone: "info" },
                { value: "timeout", label: "Timeout", description: "Mute for a set time", icon: TimerIcon, tone: "warning" },
                { value: "kick", label: "Kick", description: "Remove from the server", icon: LogOutIcon, tone: "danger" },
                { value: "ban", label: "Ban", description: "Permanently remove", icon: BanIcon, tone: "danger" },
              ]}
            />
            {config.action === "timeout" && (
              <div className="mt-6 max-w-xs">
                <RangeField label="Timeout length" min={1} max={1440} step={1} value={Math.min(config.timeout_minutes, 1440)} unit="min" onChange={(v) => update("timeout_minutes", v)} />
              </div>
            )}
          </SettingCard>
        </div>

        <div className="space-y-6 xl:col-span-5">
          <SettingCard icon={BellIcon} title="Response" description="Clean-up, notices and logs.">
            <div className="space-y-3">
              <SwitchRow title="Delete spam messages" description="Remove the flooding messages" checked={config.delete_messages} onChange={(v) => update("delete_messages", v)} />
              <SwitchRow title="DM the member" description="Tell them why they were actioned" checked={config.dm_user_on_action} onChange={(v) => update("dm_user_on_action", v)} />
              {config.dm_user_on_action && (
                <Textarea value={config.dm_message} onChange={(e) => update("dm_message", e.target.value)} rows={3} placeholder="Message sent to the member..." />
              )}
              <div className="pt-2">
                <label className="mb-2 block text-sm font-medium text-foreground">Log channel <span className="font-normal text-muted-foreground">(optional)</span></label>
                <ChannelSelect guildId={guildId} value={config.log_channel_id} onChange={(id) => update("log_channel_id", id)} placeholder="Where actions are logged..." />
              </div>
            </div>
          </SettingCard>

          <SettingCard icon={ShieldCheckIcon} title="Exemptions" description="These members and channels are never flagged.">
            <div className="space-y-4">
              <div>
                <label className="mb-2 block text-sm font-medium text-foreground">Roles</label>
                <RoleMultiSelect guildId={guildId} value={config.exempt_role_ids} onChange={(ids) => update("exempt_role_ids", ids)} />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-foreground">Channels</label>
                <ChannelMultiSelect guildId={guildId} value={config.exempt_channel_ids} onChange={(ids) => update("exempt_channel_ids", ids)} />
              </div>
            </div>
          </SettingCard>
        </div>
      </div>

      <SaveBar saving={saving} lastSaved={lastSaved} onSave={handleSave} />
    </div>
  );
}
