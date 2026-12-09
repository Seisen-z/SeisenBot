"use client";

import { use, useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChannelSelect } from "@/components/ui/discord-selects";
import { fetchApi } from "@/lib/api";
import { toDashboardErrorState, type DashboardErrorState } from "@/lib/dashboard-errors";
import { useToast } from "@/components/ui/toast";
import { StatusBanner, Readout, SettingCard, OptionTiles, SwitchRow, SaveBar } from "@/components/ui/kit";
import { DashboardErrorBanner } from "@/components/ui/dashboard-error-banner";
import { useDebouncedAutoSave } from "@/hooks/use-debounced-auto-save";
import { RefreshCcwIcon, UsersIcon, LinkIcon, TypeIcon, EyeIcon, HashIcon, Volume2Icon } from "lucide-react";

type CounterChannelType = "voice" | "text";

interface MemberCounterConfig {
  enabled: boolean;
  channel_id: string;
  channel_type: CounterChannelType;
  category_id: string;
  prefix: string;
  include_bots: boolean;
  last_count: number;
  last_updated: string | null;
  created_at: string | null;
  created_by: string | null;
}

const DEFAULT_CONFIG: MemberCounterConfig = {
  enabled: false,
  channel_id: "",
  channel_type: "voice",
  category_id: "",
  prefix: "Members: ",
  include_bots: false,
  last_count: 0,
  last_updated: null,
  created_at: null,
  created_by: null,
};

function normalizeCounterConfig(raw: any): MemberCounterConfig {
  const channelType: CounterChannelType = String(raw?.channel_type || "voice").toLowerCase() === "text" ? "text" : "voice";
  const prefix = String(raw?.prefix || "Members: ").slice(0, 90);

  return {
    ...DEFAULT_CONFIG,
    ...raw,
    enabled: Boolean(raw?.enabled),
    channel_id: String(raw?.channel_id || ""),
    channel_type: channelType,
    category_id: String(raw?.category_id || ""),
    prefix: prefix || "Members: ",
    include_bots: Boolean(raw?.include_bots),
    last_count: Math.max(0, Number(raw?.last_count || 0)),
    last_updated: raw?.last_updated ? String(raw.last_updated) : null,
    created_at: raw?.created_at ? String(raw.created_at) : null,
    created_by: raw?.created_by ? String(raw.created_by) : null,
  };
}

function formatTimestamp(value?: string | null): string {
  if (!value) return "Never";
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return "Never";
  return dt.toLocaleString();
}

export default function MemberCounterPage({ params }: { params: Promise<{ guildId: string }> }) {
  const resolvedParams = use(params);
  const guildId = resolvedParams.guildId;
  const { toast } = useToast();

  const [config, setConfig] = useState<MemberCounterConfig>(DEFAULT_CONFIG);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [lastLoadedAt, setLastLoadedAt] = useState<Date | null>(null);
  const [currentUserId, setCurrentUserId] = useState("");
  const [loadError, setLoadError] = useState<DashboardErrorState | null>(null);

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
        // Ignore auth fetch errors for this page.
      });
  }, []);

  const loadConfig = useCallback(() => {
    setLoadError(null);
    setInitialLoadComplete(false);
    fetchApi(`/guilds/${guildId}/member_counter`)
      .then((data) => {
        setConfig(normalizeCounterConfig(data));
        setLastLoadedAt(new Date());
      })
      .catch((err: any) => {
        setLoadError(toDashboardErrorState(err, "Failed to load member counter config."));
        toast(err?.message || "Failed to load member counter config", "error");
      })
      .finally(() => setInitialLoadComplete(true));
  }, [guildId, toast]);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const persistConfig = useCallback(async (nextConfig: MemberCounterConfig) => {
    await fetchApi(`/guilds/${guildId}/member_counter`, undefined, {
      method: "PUT",
      body: JSON.stringify({
        enabled: Boolean(nextConfig.enabled),
        channel_id: nextConfig.channel_id || null,
        channel_type: nextConfig.channel_type === "text" ? "text" : "voice",
        category_id: nextConfig.category_id || null,
        prefix: String(nextConfig.prefix || "Members: ").slice(0, 90),
        include_bots: Boolean(nextConfig.include_bots),
        last_count: Math.max(0, Number(nextConfig.last_count || 0)),
        last_updated: nextConfig.last_updated || null,
        created_at: nextConfig.created_at || null,
        created_by: nextConfig.created_by || null,
      }),
    });
    setLastSaved(new Date());
  }, [guildId]);

  useDebouncedAutoSave({
    value: config,
    enabled: initialLoadComplete,
    contextKey: guildId,
    delay: 1400,
    onSave: persistConfig,
    onError: (err: any) => toast(err?.message || "Auto-save failed for member counter", "error"),
  });

  const updateConfig = (patch: Partial<MemberCounterConfig>) => {
    setConfig((prev) => normalizeCounterConfig({ ...prev, ...patch }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await persistConfig(config);
      toast("Member counter config saved!");
    } catch (err: any) {
        toast(err?.message || "Failed to save member counter config", "error");
      } finally {
      setSaving(false);
    }
  };

  const createCounterChannel = async () => {
    setCreating(true);
    try {
      const response = await fetchApi("/trigger/create_member_counter_channel", undefined, {
        method: "POST",
        body: JSON.stringify({
          guild_id: guildId,
          payload: {
            channel_type: config.channel_type,
            prefix: config.prefix,
            include_bots: config.include_bots,
            category_id: config.category_id || null,
            created_by_user_id: currentUserId || undefined,
          },
        }),
      });

      if (response?.config) {
        setConfig(normalizeCounterConfig(response.config));
      } else {
        const latest = await fetchApi(`/guilds/${guildId}/member_counter`);
        setConfig(normalizeCounterConfig(latest));
      }

      toast("Member counter channel created!");
    } catch (err: any) {
      toast(`Failed to create counter channel: ${err.message}`, "error");
    } finally {
      setCreating(false);
    }
  };

  const syncCounterNow = async () => {
    setSyncing(true);
    try {
      const response = await fetchApi("/trigger/sync_member_counter", undefined, {
        method: "POST",
        body: JSON.stringify({ guild_id: guildId, payload: {} }),
      });

      if (response?.config) {
        setConfig(normalizeCounterConfig(response.config));
      } else {
        const latest = await fetchApi(`/guilds/${guildId}/member_counter`);
        setConfig(normalizeCounterConfig(latest));
      }

      toast("Member counter synced.");
    } catch (err: any) {
      toast(`Failed to sync counter: ${err.message}`, "error");
    } finally {
      setSyncing(false);
    }
  };

  const previewName = `${config.prefix || "Members: "}${Math.max(0, Number(config.last_count || 0))}`.slice(0, 100);

  const count = Math.max(0, Number(config.last_count || 0));

  return (
    <div className="flex flex-col gap-6 pb-28">
      {loadError && (
        <DashboardErrorBanner message={loadError.message} onRetry={loadConfig} actionLabel={loadError.needsRelogin ? "Login" : undefined} actionHref={loadError.needsRelogin ? "/login" : undefined} />
      )}

      <StatusBanner
        icon={UsersIcon}
        active={config.enabled}
        title="Member counter"
        description="A channel whose name always shows your live member count."
        onToggle={(v) => updateConfig({ enabled: v })}
      >
        <Readout label="Members" value={count.toLocaleString()} />
        <Readout label="Channel" value={config.channel_id ? "Linked" : "Not linked"} />
        <Readout label="Type" value={config.channel_type === "text" ? "Text" : "Voice"} />
        <Readout label="Last update" value={<span className="text-base">{formatTimestamp(config.last_updated)}</span>} />
      </StatusBanner>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-7">
          <SettingCard icon={LinkIcon} title="Counter channel" description="Link a channel you already have, or let the bot create one.">
            <div className="space-y-5">
              <div>
                <label className="mb-2 block text-sm font-medium text-white">Existing channel</label>
                <ChannelSelect guildId={guildId} value={config.channel_id || ""} onChange={(id) => updateConfig({ channel_id: id, enabled: true })} types={[0, 2]} placeholder="Select a text or voice channel..." />
              </div>
              <div className="rounded-xl bg-white/[0.04] p-4">
                <p className="mb-3 text-sm font-medium text-white">Or create a new one</p>
                <OptionTiles<CounterChannelType>
                  columns={2}
                  value={config.channel_type}
                  onChange={(v) => updateConfig({ channel_type: v })}
                  options={[
                    { value: "voice", label: "Voice", description: "Shows above chat, can't be typed in", icon: Volume2Icon },
                    { value: "text", label: "Text", description: "A regular channel", icon: HashIcon },
                  ]}
                />
                <div className="mt-4 grid grid-cols-1 items-end gap-3 md:grid-cols-[1fr_auto]">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-white">Category <span className="font-normal text-muted-foreground">(optional)</span></label>
                    <ChannelSelect guildId={guildId} value={config.category_id || ""} onChange={(id) => updateConfig({ category_id: id })} types={[4]} includeCategories placeholder="No category" />
                  </div>
                  <Button className="rounded-full" onClick={createCounterChannel} disabled={creating}>{creating ? "Creating..." : "Create channel"}</Button>
                </div>
              </div>
            </div>
          </SettingCard>

          <SettingCard icon={TypeIcon} title="Name & rules" description="How the channel name is built.">
            <div className="space-y-4">
              <div>
                <label className="mb-2 block text-sm font-medium text-white">Name prefix</label>
                <Input value={config.prefix} onChange={(e) => updateConfig({ prefix: e.target.value.slice(0, 90) })} placeholder="Members: " />
              </div>
              <SwitchRow title="Include bots" description="Count bot accounts too" checked={config.include_bots} onChange={(v) => updateConfig({ include_bots: v })} />
            </div>
          </SettingCard>
        </div>

        <div className="xl:sticky xl:top-20 xl:col-span-5">
          <SettingCard
            icon={EyeIcon}
            title="Live preview"
            description="How it looks in your channel list."
            aside={<Button variant="outline" size="sm" className="rounded-full" onClick={syncCounterNow} disabled={syncing || !config.channel_id}><RefreshCcwIcon className="mr-1.5 h-3.5 w-3.5" />{syncing ? "Syncing..." : "Sync now"}</Button>}
          >
            <div className="rounded-xl bg-[#2b2d31] p-4">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#949ba4]">Info</p>
              <div className="flex items-center gap-2 rounded-md bg-[#404249] px-2.5 py-1.5 text-[#f2f3f5]">
                {config.channel_type === "text" ? <HashIcon className="h-4 w-4 text-[#b5bac1]" /> : <Volume2Icon className="h-4 w-4 text-[#b5bac1]" />}
                <span className="truncate text-[15px] font-medium">{previewName}</span>
              </div>
            </div>
          </SettingCard>
        </div>
      </div>
      <SaveBar saving={saving} lastSaved={lastSaved} onSave={handleSave} />
    </div>
  );
}
