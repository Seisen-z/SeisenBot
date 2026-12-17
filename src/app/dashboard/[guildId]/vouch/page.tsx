"use client";

import { useCallback, useEffect, useState, use } from "react";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { ChannelSelect } from "@/components/ui/discord-selects";
import { DiscordMessagePreview } from "@/components/ui/discord-message";
import { StatusBanner, Readout, SettingCard, SaveBar } from "@/components/ui/kit";
import { StarIcon, HashIcon, EyeIcon } from "lucide-react";
import { useDebouncedAutoSave } from "@/hooks/use-debounced-auto-save";

export default function VouchSystemPage({ params }: { params: Promise<{ guildId: string }> }) {
  const resolvedParams = use(params);
  const guildId = resolvedParams.guildId;
  const { toast } = useToast();
  const [config, setConfig] = useState<any>({ channel_id: null });
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);

  useEffect(() => {
    fetchApi(`/guilds/${guildId}/vouch`)
      .then((data) => {
        setConfig(data || { channel_id: null });
        setInitialLoadComplete(true);
      })
      .catch(() => toast("Failed to load vouch config", "error"));
  }, [guildId, toast]);

  const persistConfig = useCallback(async (nextConfig: any) => {
    await fetchApi(`/guilds/${guildId}/vouch`, undefined, {
      method: "PUT",
      body: JSON.stringify({ channel_id: nextConfig.channel_id || null }),
    });
    setLastSaved(new Date());
  }, [guildId]);

  useDebouncedAutoSave({
    value: config,
    enabled: initialLoadComplete,
    contextKey: guildId,
    delay: 1400,
    onSave: persistConfig,
    onError: (err: any) => toast(err?.message || "Auto-save failed for vouch settings", "error"),
  });

  const handleSave = async () => {
    setSaving(true);
    try {
      await persistConfig(config);
      toast("Vouch Config Saved!");
    } catch (e: any) {
        toast(e?.message || "Failed to save.", "error");
      } finally {
      setSaving(false);
    }
  };

  const hasChannel = Boolean(config.channel_id);

  return (
    <div className="space-y-6 pb-28">
      <StatusBanner
        icon={StarIcon}
        active={hasChannel}
        title="Vouches"
        description="Members post a vouch after a trade. They land in one channel so buyers can check your track record."
        statusLabels={["Live", "Pick a channel to turn on"]}
      >
        <Readout label="Channel" value={hasChannel ? "Selected" : "Not set"} />
        <Readout label="Format" value="Rating + comment" />
      </StatusBanner>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-5">
        <SettingCard className="lg:col-span-2" icon={HashIcon} title="Destination" description="Every submitted vouch is posted here.">
          <label className="mb-2 block text-sm font-medium text-white">Vouch channel</label>
          <ChannelSelect
            guildId={guildId}
            value={config.channel_id?.toString() || ""}
            onChange={(id) => setConfig({ channel_id: id })}
            placeholder="Select a channel"
          />
        </SettingCard>
        <SettingCard className="lg:col-span-3" icon={EyeIcon} title="Preview" description="How a vouch looks in Discord.">
          <DiscordMessagePreview
            botName="Seisen Bot"
            timestamp="Today at 1:15 PM"
            title="⭐⭐⭐⭐⭐ New Vouch!"
            description="**User:** <@123456789>\n**Comment:** Fast delivery and very polite!"
            color="#f1c40f"
            footerText="Vouch #402"
          />
        </SettingCard>
      </div>
      <SaveBar saving={saving} lastSaved={lastSaved} onSave={handleSave} />
    </div>
  );
}
