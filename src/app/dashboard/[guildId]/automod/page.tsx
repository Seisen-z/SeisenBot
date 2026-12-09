"use client";

import { useCallback, useEffect, useState, use } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fetchApi } from "@/lib/api";
import { toDashboardErrorState, type DashboardErrorState } from "@/lib/dashboard-errors";
import { useToast } from "@/components/ui/toast";
import { ChannelSelect, RoleMultiSelect, ChannelMultiSelect } from "@/components/ui/discord-selects";
import { StatusBanner, Readout, SettingCard, OptionTiles, SaveBar, SwitchRow, UnderlineTabs } from "@/components/ui/kit";
import { DashboardErrorBanner } from "@/components/ui/dashboard-error-banner";
import { useDebouncedAutoSave } from "@/hooks/use-debounced-auto-save";
import { ShieldAlertIcon, PlusIcon, XIcon, FlaskConical, CheckCircle2, XCircle, LinkIcon, ImageIcon, GavelIcon, TrashIcon, TimerIcon, LogOutIcon, BanIcon, ShieldCheckIcon } from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────

interface AutoModConfig {
  enabled: boolean;
  action: "delete" | "timeout" | "kick" | "ban";
  timeout_minutes: number;
  log_channel_id: string;
  exempt_role_ids: string[];
  exempt_channel_ids: string[];
  scan_links: boolean;
  scan_images: boolean;
  blocked_domains: string[];
  whitelist_domains: string[];
  blocked_image_hashes: string[];
  dm_user_on_action: boolean;
  dm_message: string;
}

const DEFAULT_CONFIG: AutoModConfig = {
  enabled: false,
  action: "delete",
  timeout_minutes: 10,
  log_channel_id: "",
  exempt_role_ids: [],
  exempt_channel_ids: [],
  scan_links: true,
  scan_images: false,
  blocked_domains: [],
  whitelist_domains: [],
  blocked_image_hashes: [],
  dm_user_on_action: true,
  dm_message:
    "Your message was removed because it contained prohibited content (scam/phishing).",
};

function normalizeConfig(raw: any): AutoModConfig {
  const action = ["delete", "timeout", "kick", "ban"].includes(raw?.action)
    ? (raw.action as AutoModConfig["action"])
    : "delete";
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    action,
    timeout_minutes: Math.max(1, Number(raw?.timeout_minutes || 10)),
    log_channel_id: String(raw?.log_channel_id || ""),
    exempt_role_ids: Array.isArray(raw?.exempt_role_ids) ? raw.exempt_role_ids.map(String) : [],
    exempt_channel_ids: Array.isArray(raw?.exempt_channel_ids) ? raw.exempt_channel_ids.map(String) : [],
    blocked_domains: Array.isArray(raw?.blocked_domains) ? raw.blocked_domains.map(String) : [],
    whitelist_domains: Array.isArray(raw?.whitelist_domains) ? raw.whitelist_domains.map(String) : [],
    blocked_image_hashes: Array.isArray(raw?.blocked_image_hashes) ? raw.blocked_image_hashes.map(String) : [],
    dm_message: String(raw?.dm_message || DEFAULT_CONFIG.dm_message),
  };
}

// ── Tag input ─────────────────────────────────────────────────────────────────

function TagInput({
  label,
  hint,
  values,
  onChange,
  placeholder,
}: {
  label: string;
  hint?: string;
  values: string[];
  onChange: (v: string[]) => void;
  placeholder: string;
}) {
  const [draft, setDraft] = useState("");

  const add = () => {
    const v = draft.trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0];
    if (!v || values.includes(v)) { setDraft(""); return; }
    onChange([...values, v]);
    setDraft("");
  };

  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-muted-foreground">{label}</label>
      {hint && <p className="mb-2 text-xs text-muted-foreground/70">{hint}</p>}
      <div className="flex gap-2 mb-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
          placeholder={placeholder}
        />
        <Button onClick={add} className="shrink-0 gap-1">
          <PlusIcon className="h-3.5 w-3.5" /> Add
        </Button>
      </div>
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {values.map((v) => (
            <span
              key={v}
              className="flex items-center gap-1 rounded-md border border-border bg-white/5 px-2.5 py-0.5 text-xs text-foreground"
            >
              {v}
              <button
                onClick={() => onChange(values.filter((x) => x !== v))}
                className="ml-0.5 text-muted-foreground hover:text-red-400 transition-colors"
              >
                <XIcon className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ── HashInput (same idea but no domain stripping) ─────────────────────────────

function HashInput({ values, onChange }: { values: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState("");

  const add = () => {
    const v = draft.trim().toLowerCase();
    if (v.length < 8 || values.includes(v)) { setDraft(""); return; }
    onChange([...values, v]);
    setDraft("");
  };

  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-muted-foreground">Blocked Image Hashes (SHA-256)</label>
      <p className="mb-2 text-xs text-muted-foreground/70">
        Paste the SHA-256 fingerprint of a known scam image. The bot will delete any upload matching it exactly.
      </p>
      <div className="flex gap-2 mb-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
          placeholder="e.g. a3f2c1... (64-char hex)"
          className="font-mono text-xs"
        />
        <Button onClick={add} className="shrink-0 gap-1">
          <PlusIcon className="h-3.5 w-3.5" /> Add
        </Button>
      </div>
      {values.length > 0 && (
        <div className="space-y-1">
          {values.map((v) => (
            <div key={v} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-white/5 px-3 py-1.5 font-mono text-xs text-foreground">
              <span className="truncate">{v}</span>
              <button onClick={() => onChange(values.filter((x) => x !== v))} className="text-muted-foreground hover:text-red-400 shrink-0">
                <XIcon className="h-3 w-3" />
              </button>
            </div>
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

export default function AutoModPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = use(params);
  const { toast } = useToast();

  const [config, setConfig] = useState<AutoModConfig>(DEFAULT_CONFIG);
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [lastLoadedAt, setLastLoadedAt] = useState<Date | null>(null);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  const [loadError, setLoadError] = useState<DashboardErrorState | null>(null);

  // Test config state
  const [testText, setTestText] = useState("");
  const [testResult, setTestResult] = useState<null | { triggered: boolean; reason: string; action?: string; url?: string }>(null);
  const [testing, setTesting] = useState(false);
  const [tab, setTab] = useState<"links" | "images" | "response">("links");

  const loadConfig = useCallback(() => {
    setLoadError(null);
    setInitialLoadComplete(false);
    fetchApi(`/guilds/${guildId}/automod`)
      .then((data) => {
        setConfig(normalizeConfig(data || {}));
        setLastLoadedAt(new Date());
      })
      .catch((err: any) => {
        setLoadError(toDashboardErrorState(err, "Failed to load Auto-Mod settings."));
        toast(err?.message || "Failed to load Auto-Mod settings", "error");
      })
      .finally(() => setInitialLoadComplete(true));
  }, [guildId, toast]);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const persistConfig = useCallback(
    async (next: AutoModConfig) => {
      await fetchApi(`/guilds/${guildId}/automod`, undefined, {
        method: "PUT",
        body: JSON.stringify({
          ...next,
          log_channel_id: next.log_channel_id || null,
          timeout_minutes: Math.max(1, next.timeout_minutes),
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
    onError: (err: any) => toast(err?.message || "Auto-save failed for Auto-Mod settings", "error"),
  });

  const handleSave = async () => {
    setSaving(true);
    try {
      await persistConfig(config);
      toast("Auto-Mod settings saved!");
    } catch (err: any) {
        toast(err?.message || "Failed to save Auto-Mod settings.", "error");
      } finally {
      setSaving(false);
    }
  };

  const update = (key: keyof AutoModConfig, value: any) =>
    setConfig((prev) => ({ ...prev, [key]: value }));

  const handleTest = async () => {
    if (!testText.trim()) return;
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetchApi("/trigger/automod_test", undefined, {
        method: "POST",
        body: JSON.stringify({ guild_id: guildId, payload: { text: testText } }),
      });
      setTestResult(res?.result ?? null);
    } catch (err: any) {
        toast(err?.message || "Test request failed.", "error");
      } finally {
      setTesting(false);
    }
  };

  const actionLabel: Record<string, string> = {
    delete: "🗑️ Delete Message",
    timeout: `⏱️ Timeout (${config.timeout_minutes} min)`,
    kick: "👢 Kick User",
    ban: "🔨 Ban User",
  };

  return (
    <div className="flex flex-col gap-6 pb-28">
      {loadError && (
        <DashboardErrorBanner
          message={loadError.message}
          onRetry={loadConfig}
          actionLabel={loadError.needsRelogin ? "Login" : undefined}
          actionHref={loadError.needsRelogin ? "/login" : undefined}
        />
      )}

      <StatusBanner
        icon={ShieldAlertIcon}
        active={config.enabled}
        title="Auto Moderation"
        description="Catch scam links and known bad images before anyone clicks them."
        onToggle={(v) => update("enabled", v)}
      >
        <Readout label="Action" value={config.action.charAt(0).toUpperCase() + config.action.slice(1) + (config.action === "timeout" ? ` · ${config.timeout_minutes}m` : "")} />
        <Readout label="Blocked domains" value={config.blocked_domains.length} />
        <Readout label="Allowed domains" value={config.whitelist_domains.length} />
        <Readout label="Blocked images" value={config.blocked_image_hashes.length} />
      </StatusBanner>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-8">
          <UnderlineTabs
            value={tab}
            onChange={setTab}
            tabs={[
              { value: "links", label: "Links", icon: LinkIcon },
              { value: "images", label: "Images", icon: ImageIcon },
              { value: "response", label: "Response & exemptions", icon: GavelIcon },
            ]}
          />

          {tab === "links" && (
            <>
              <SettingCard icon={LinkIcon} title="Link scanning" description="Inspect every URL posted in chat.">
                <div className="space-y-4">
                  <SwitchRow title="Scan links" description="Check messages for scam and phishing URLs" checked={config.scan_links} onChange={(v) => update("scan_links", v)} />
                  {config.scan_links && (
                    <div className="rounded-xl bg-white/[0.04] p-4 text-sm">
                      <p className="mb-2 font-medium text-white">Always blocked (built in)</p>
                      <ul className="space-y-1 text-xs text-muted-foreground">
                        <li>Discord Nitro gift scams (discord.gift, dlscord.*, discrord.*…)</li>
                        <li>&quot;Free Nitro&quot; / &quot;Nitro Giveaway&quot; text in any URL</li>
                        <li>Steam Community free-offer phishing pages</li>
                      </ul>
                    </div>
                  )}
                </div>
              </SettingCard>
              {config.scan_links && (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <SettingCard icon={BanIcon} title="Blocked domains" description="Always removed.">
                    <TagInput label="" values={config.blocked_domains} onChange={(v) => update("blocked_domains", v)} placeholder="evil-site.com" />
                  </SettingCard>
                  <SettingCard icon={ShieldCheckIcon} title="Allowed domains" description="Never flagged, even on a pattern match.">
                    <TagInput label="" values={config.whitelist_domains} onChange={(v) => update("whitelist_domains", v)} placeholder="yoursite.com" />
                  </SettingCard>
                </div>
              )}
            </>
          )}

          {tab === "images" && (
            <SettingCard icon={ImageIcon} title="Image scanning" description="The bot fingerprints every upload (SHA-256) and removes exact matches to your blocklist.">
              <div className="space-y-4">
                <SwitchRow title="Scan images" description="Compare uploads against the blocked hash list" checked={config.scan_images} onChange={(v) => update("scan_images", v)} />
                {config.scan_images && <HashInput values={config.blocked_image_hashes} onChange={(v) => update("blocked_image_hashes", v)} />}
              </div>
            </SettingCard>
          )}

          {tab === "response" && (
            <>
              <SettingCard icon={GavelIcon} title="Action" description="What happens to the message and its author.">
                <OptionTiles<AutoModConfig["action"]>
                  value={config.action}
                  onChange={(v) => update("action", v)}
                  options={[
                    { value: "delete", label: "Delete", description: "Remove the message", icon: TrashIcon },
                    { value: "timeout", label: "Timeout", description: "Delete and mute", icon: TimerIcon, tone: "warning" },
                    { value: "kick", label: "Kick", description: "Delete and remove", icon: LogOutIcon, tone: "danger" },
                    { value: "ban", label: "Ban", description: "Delete and ban", icon: BanIcon, tone: "danger" },
                  ]}
                />
                {config.action === "timeout" && (
                  <div className="mt-4 max-w-xs">
                    <label className="mb-2 block text-sm font-medium text-white">Timeout length (minutes)</label>
                    <Input id="automod-timeout-minutes" type="number" min={1} max={40320} value={config.timeout_minutes} onChange={(e) => update("timeout_minutes", Math.max(1, Number(e.target.value || 10)))} />
                  </div>
                )}
              </SettingCard>
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <SettingCard icon={ShieldAlertIcon} title="Notifications" description="Tell the member and your staff.">
                  <div className="space-y-4">
                    <SwitchRow title="DM the member" description="Explain why the message was removed" checked={config.dm_user_on_action} onChange={(v) => update("dm_user_on_action", v)} />
                    {config.dm_user_on_action && (
                      <Textarea id="automod-dm-message" value={config.dm_message} onChange={(e) => update("dm_message", e.target.value)} rows={3} placeholder="Message sent to the user…" />
                    )}
                    <div>
                      <label className="mb-2 block text-sm font-medium text-white">Log channel <span className="font-normal text-muted-foreground">(optional)</span></label>
                      <ChannelSelect guildId={guildId} value={config.log_channel_id} onChange={(id) => update("log_channel_id", id)} placeholder="Select a channel…" />
                    </div>
                  </div>
                </SettingCard>
                <SettingCard icon={ShieldCheckIcon} title="Exemptions" description="Never scanned.">
                  <div className="space-y-4">
                    <div>
                      <label className="mb-2 block text-sm font-medium text-white">Roles</label>
                      <RoleMultiSelect guildId={guildId} value={config.exempt_role_ids} onChange={(ids) => update("exempt_role_ids", ids)} />
                    </div>
                    <div>
                      <label className="mb-2 block text-sm font-medium text-white">Channels</label>
                      <ChannelMultiSelect guildId={guildId} value={config.exempt_channel_ids} onChange={(ids) => update("exempt_channel_ids", ids)} />
                    </div>
                  </div>
                </SettingCard>
              </div>
            </>
          )}
        </div>

        <div className="xl:sticky xl:top-20 xl:col-span-4">
          <SettingCard icon={FlaskConical} title="Test lab" description="Paste a message to see what the bot would do. Nothing is actually actioned.">
            <div className="space-y-3">
              <Textarea
                id="automod-test-input"
                value={testText}
                onChange={(e) => setTestText(e.target.value)}
                rows={4}
                placeholder="hey claim your free nitro at discord.gift/abc123"
              />
              <Button onClick={handleTest} disabled={testing || !testText.trim()} className="w-full rounded-full">
                <FlaskConical className="mr-1.5 h-4 w-4" />
                {testing ? "Testing…" : "Run test"}
              </Button>
              {testResult && (
                <div className={`flex items-start gap-3 rounded-xl p-4 text-sm ${testResult.triggered ? "bg-rose-500/10 text-rose-300" : "bg-emerald-500/10 text-emerald-300"}`}>
                  {testResult.triggered ? <XCircle className="mt-0.5 h-5 w-5 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />}
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-semibold">{testResult.triggered ? "Would trigger" : "No threat detected"}</p>
                    <p className="opacity-80">{testResult.reason}</p>
                    {testResult.triggered && testResult.action && <p className="opacity-70">Action: {actionLabel[testResult.action] ?? testResult.action}</p>}
                    {testResult.url && <p className="break-all font-mono text-xs opacity-60">{testResult.url}</p>}
                  </div>
                </div>
              )}
            </div>
          </SettingCard>
        </div>
      </div>

      <SaveBar saving={saving} lastSaved={lastSaved} onSave={handleSave} />
    </div>
  );
}
