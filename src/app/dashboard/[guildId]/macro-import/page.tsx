"use client";

import { use, useCallback, useEffect, useState } from "react";
import { StatusBanner, Readout, SettingCard, SaveBar } from "@/components/ui/kit";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { ChannelMultiSelect } from "@/components/ui/discord-selects";
import { useDebouncedAutoSave } from "@/hooks/use-debounced-auto-save";
import { FileJson2Icon, GlobeIcon, LockIcon } from "lucide-react";

type MacroImportConfig = {
  enabled: boolean;
  channel_ids: string[];
  private_channel_ids: string[];
};

const DEFAULT_CONFIG: MacroImportConfig = {
  enabled: true,
  channel_ids: [],
  private_channel_ids: [],
};

export default function MacroImportPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = use(params);
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  const [config, setConfig] = useState<MacroImportConfig>(DEFAULT_CONFIG);

  const loadConfig = async (silent = false) => {
    try {
      const cfg = await fetchApi(`/guilds/${guildId}/macro_import`);
      setConfig({
        ...DEFAULT_CONFIG,
        ...cfg,
        channel_ids: Array.isArray(cfg?.channel_ids) ? cfg.channel_ids : [],
        private_channel_ids: Array.isArray(cfg?.private_channel_ids) ? cfg.private_channel_ids : [],
      });
    } catch (err: any) {
      if (!silent) toast(`Failed to load macro import settings: ${err?.message || "Unknown error"}`, "error");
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
    async (value: MacroImportConfig) => {
      await fetchApi(`/guilds/${guildId}/macro_import`, undefined, {
        method: "PUT",
        body: JSON.stringify(value),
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
    onError: (err: any) => toast(err?.message || "Auto-save failed for Macro Import settings", "error"),
  });

  const saveConfig = async () => {
    setSaving(true);
    try {
      await persistConfig(config);
      toast("Macro import settings saved.");
    } catch (err: any) {
      toast(`Failed to save settings: ${err?.message || "Unknown error"}`, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 pb-28">
      <StatusBanner
        icon={FileJson2Icon}
        active={config.enabled}
        title="Macro import"
        description="When a member uploads a recognised macro .json, the bot replies with the required units and an import link."
        onToggle={(v) => setConfig((prev) => ({ ...prev, enabled: v }))}
      >
        <Readout label="Public channels" value={config.channel_ids.length} />
        <Readout label="Private (/import)" value={config.private_channel_ids.length} />
      </StatusBanner>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <SettingCard icon={GlobeIcon} title="Public channels" description="Everyone sees the full reply, including the import URL. Only valid macro files get a reply; anything else is deleted.">
          <ChannelMultiSelect
            guildId={guildId}
            value={config.channel_ids}
            onChange={(ids) => setConfig((prev) => ({ ...prev, channel_ids: ids, private_channel_ids: prev.private_channel_ids.filter((id) => !ids.includes(id)) }))}
            types={[0, 5, 15]}
            placeholder="Select channels or forums to watch..."
          />
        </SettingCard>
        <SettingCard icon={LockIcon} title="Private channels" description="Direct posts are deleted. Members run /import and attach the file; the reply is ephemeral.">
          <ChannelMultiSelect
            guildId={guildId}
            value={config.private_channel_ids}
            onChange={(ids) => setConfig((prev) => ({ ...prev, private_channel_ids: ids, channel_ids: prev.channel_ids.filter((id) => !ids.includes(id)) }))}
            types={[0, 5, 15]}
            placeholder="Select channels where /import is required..."
          />
        </SettingCard>
      </div>
      <p className="text-xs text-muted-foreground">A channel can be public or private, not both.</p>
      <SaveBar saving={saving} lastSaved={lastSaved} onSave={saveConfig} />
    </div>
  );
}
