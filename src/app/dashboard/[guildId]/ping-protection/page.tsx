"use client";

import { useCallback, useEffect, useState, use } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fetchApi } from "@/lib/api";
import { toDashboardErrorState, type DashboardErrorState } from "@/lib/dashboard-errors";
import { useToast } from "@/components/ui/toast";
import { RoleMultiSelect, ChannelMultiSelect, ChannelSelect } from "@/components/ui/discord-selects";
import { StatusBanner, Readout, SettingCard, SaveBar, SwitchRow } from "@/components/ui/kit";
import { DashboardErrorBanner } from "@/components/ui/dashboard-error-banner";
import { useDebouncedAutoSave } from "@/hooks/use-debounced-auto-save";
import { AtSignIcon, PlusIcon, XIcon, UserRoundCheckIcon, BellIcon, ShieldCheckIcon } from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────

interface PingProtectionConfig {
  enabled: boolean;
  protected_user_ids: string[];
  protect_admins: boolean;
  protected_role_ids: string[];
  exempt_role_ids: string[];
  exempt_channel_ids: string[];
  delete_message: boolean;
  log_channel_id: string;
  dm_user_on_warn: boolean;
  warn_message: string;
}

const DEFAULT_CONFIG: PingProtectionConfig = {
  enabled: false,
  protected_user_ids: [],
  protect_admins: true,
  protected_role_ids: [],
  exempt_role_ids: [],
  exempt_channel_ids: [],
  delete_message: false,
  log_channel_id: "",
  dm_user_on_warn: true,
  warn_message: "⚠️ Please avoid unnecessarily pinging staff/admins. This is a warning.",
};

function normalizeConfig(raw: any): PingProtectionConfig {
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    protected_user_ids: Array.isArray(raw?.protected_user_ids) ? raw.protected_user_ids.map(String) : [],
    protected_role_ids: Array.isArray(raw?.protected_role_ids) ? raw.protected_role_ids.map(String) : [],
    exempt_role_ids: Array.isArray(raw?.exempt_role_ids) ? raw.exempt_role_ids.map(String) : [],
    exempt_channel_ids: Array.isArray(raw?.exempt_channel_ids) ? raw.exempt_channel_ids.map(String) : [],
    log_channel_id: String(raw?.log_channel_id || ""),
    warn_message: String(raw?.warn_message || DEFAULT_CONFIG.warn_message),
  };
}

// ── User ID tag input ─────────────────────────────────────────────────────────

function UserIdInput({ values, onChange }: { values: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");

  const add = () => {
    const v = draft.trim();
    if (!v) return;
    if (!/^\d{15,22}$/.test(v)) {
      setError("Enter a valid Discord user ID (numbers only).");
      return;
    }
    if (values.includes(v)) {
      setDraft("");
      setError("");
      return;
    }
    onChange([...values, v]);
    setDraft("");
    setError("");
  };

  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-foreground">Protected members <span className="font-normal text-muted-foreground">(by user ID)</span></label>
      <p className="mb-3 text-xs text-muted-foreground">Turn on Developer Mode in Discord, right-click a member and choose "Copy User ID".</p>
      <div className="flex gap-2">
        <Input
          value={draft}
          onChange={(e) => { setDraft(e.target.value); setError(""); }}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
          placeholder="123456789012345678"
          className="font-mono"
        />
        <Button onClick={add} className="h-10 shrink-0 rounded-full px-5">
          <PlusIcon className="h-4 w-4" /> Add
        </Button>
      </div>
      {error && <p className="mt-2 text-xs text-rose-400">{error}</p>}
      {values.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {values.map((v) => (
            <span key={v} className="inline-flex items-center gap-2 rounded-full bg-white/[0.08] py-1 pl-3 pr-1.5 font-mono text-xs text-slate-200">
              {v}
              <button onClick={() => onChange(values.filter((x) => x !== v))} className="flex h-5 w-5 items-center justify-center rounded-full text-muted-foreground hover:bg-white/15 hover:text-white">
                <XIcon className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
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

export default function PingProtectionPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = use(params);
  const { toast } = useToast();

  const [config, setConfig] = useState<PingProtectionConfig>(DEFAULT_CONFIG);
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [lastLoadedAt, setLastLoadedAt] = useState<Date | null>(null);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  const [loadError, setLoadError] = useState<DashboardErrorState | null>(null);

  const loadConfig = useCallback(() => {
    setLoadError(null);
    setInitialLoadComplete(false);
    fetchApi(`/guilds/${guildId}/ping-protection`)
      .then((data) => {
        setConfig(normalizeConfig(data || {}));
        setLastLoadedAt(new Date());
      })
      .catch((err: any) => {
        setLoadError(toDashboardErrorState(err, "Failed to load Ping Protection settings."));
        toast(err?.message || "Failed to load Ping Protection settings", "error");
      })
      .finally(() => setInitialLoadComplete(true));
  }, [guildId, toast]);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const persistConfig = useCallback(
    async (next: PingProtectionConfig) => {
      await fetchApi(`/guilds/${guildId}/ping-protection`, undefined, {
        method: "PUT",
        body: JSON.stringify({
          ...next,
          log_channel_id: next.log_channel_id || null,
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
    onError: (err: any) => toast(err?.message || "Auto-save failed for Ping Protection settings", "error"),
  });

  const handleSave = async () => {
    setSaving(true);
    try {
      await persistConfig(config);
      toast("Ping Protection settings saved!");
    } catch (err: any) {
      toast(err?.message || "Failed to save Ping Protection settings.", "error");
    } finally {
      setSaving(false);
    }
  };

  const update = (key: keyof PingProtectionConfig, value: any) =>
    setConfig((prev) => ({ ...prev, [key]: value }));

  return (
    <div className="flex flex-col gap-6 pb-28">
      <StatusBanner
        icon={AtSignIcon}
        active={config.enabled}
        title="Ping Protection"
        description="Warns members who @mention server admins or other protected people, so staff aren't spammed."
        onToggle={(v) => update("enabled", v)}
      >
        <Readout label="Admins protected" value={config.protect_admins ? "Yes" : "No"} />
        <Readout label="Protected members" value={config.protected_user_ids.length} />
        <Readout label="Protected roles" value={config.protected_role_ids.length} />
        <Readout label="Exemptions" value={config.exempt_role_ids.length + config.exempt_channel_ids.length} />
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
        <SettingCard className="xl:col-span-5" icon={UserRoundCheckIcon} title="Who is protected" description="Pinging any of these triggers a warning.">
          <div className="space-y-5">
            <SwitchRow title="All server administrators" description="Anyone with the Administrator permission" checked={config.protect_admins} onChange={(v) => update("protect_admins", v)} />
            <div>
              <label className="mb-2 block text-sm font-medium text-foreground">Protected roles <span className="font-normal text-muted-foreground">(e.g. Staff)</span></label>
              <RoleMultiSelect guildId={guildId} value={config.protected_role_ids} onChange={(ids) => update("protected_role_ids", ids)} />
            </div>
            <UserIdInput values={config.protected_user_ids} onChange={(v) => update("protected_user_ids", v)} />
          </div>
        </SettingCard>

        <div className="space-y-6 xl:col-span-7">
          <SettingCard icon={BellIcon} title="When someone pings them" description="What the bot does in response.">
            <div className="grid gap-3 md:grid-cols-2">
              <SwitchRow title="Delete the message" description="Remove the ping" checked={config.delete_message} onChange={(v) => update("delete_message", v)} />
              <SwitchRow title="DM a warning" description="Tell the member why" checked={config.dm_user_on_warn} onChange={(v) => update("dm_user_on_warn", v)} />
            </div>
            {config.dm_user_on_warn && (
              <div className="mt-4">
                <label className="mb-2 block text-sm font-medium text-foreground">Warning message</label>
                <Textarea value={config.warn_message} onChange={(e) => update("warn_message", e.target.value)} rows={3} placeholder="Message DM'd to the member..." />
              </div>
            )}
            <div className="mt-4">
              <label className="mb-2 block text-sm font-medium text-foreground">Log channel <span className="font-normal text-muted-foreground">(optional)</span></label>
              <ChannelSelect guildId={guildId} value={config.log_channel_id} onChange={(id) => update("log_channel_id", id)} placeholder="Where warnings are logged..." />
            </div>
          </SettingCard>

          <SettingCard icon={ShieldCheckIcon} title="Exemptions" description="These can ping protected people freely, e.g. moderators.">
            <div className="grid gap-5 md:grid-cols-2">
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
