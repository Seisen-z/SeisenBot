"use client";

import { useCallback, useEffect, useState, use } from "react";
import { Input } from "@/components/ui/input";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { ChannelSelect, RoleMultiSelect } from "@/components/ui/discord-selects";
import { DiscordMessagePreview } from "@/components/ui/discord-message";
import { StatusBanner, Readout, SettingCard, SaveBar } from "@/components/ui/kit";
import { RocketIcon, GiftIcon, HashIcon, BellIcon, EyeIcon } from "lucide-react";
import { useDebouncedAutoSave } from "@/hooks/use-debounced-auto-save";

export default function BoostRewardsPage({ params }: { params: Promise<{ guildId: string }> }) {
  const resolvedParams = use(params);
  const guildId = resolvedParams.guildId;
  const { toast } = useToast();
  const [config, setConfig] = useState<any>({ roles: [], days_per_boost: 15 });
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setInitialLoadComplete(false);
    setLastSaved(null);
    fetchApi(`/guilds/${guildId}/boost`)
      .then((data) => {
        if (cancelled) return;
        setConfig({ roles: [], days_per_boost: 15, ...data });
        setInitialLoadComplete(true);
      })
      .catch(() => { if (!cancelled) toast("Failed to load boost config", "error"); });
    return () => { cancelled = true; };
  }, [guildId, toast]);

  const daysPerBoost = config.days_per_boost;
  const durationValid = Number.isInteger(daysPerBoost) && daysPerBoost >= 1 && daysPerBoost <= 365;

  const persistConfig = useCallback(async (nextConfig: any) => {
    if (!Number.isInteger(nextConfig.days_per_boost) || nextConfig.days_per_boost < 1 || nextConfig.days_per_boost > 365) {
      throw new Error("Days per boost must be a whole number from 1 to 365.");
    }
    await fetchApi(`/guilds/${guildId}/boost`, undefined, {
      method: "PUT",
      body: JSON.stringify({
        ...nextConfig,
        roles: (nextConfig.roles || []).map(String),
        channel_id: nextConfig.channel_id || null,
        category_id: nextConfig.category_id || null,
      }),
    });
    setLastSaved(new Date());
  }, [guildId]);

  useDebouncedAutoSave({
    value: config,
    enabled: initialLoadComplete && durationValid,
    contextKey: guildId,
    delay: 1400,
    onSave: persistConfig,
    onError: (err: any) => toast(err?.message || "Auto-save failed for boost config", "error"),
  });

  const handleSave = async () => {
    setSaving(true);
    try {
      await persistConfig(config);
      toast("Boost Config Saved!");
    } catch (e: any) {
        toast(e?.message || "Failed to save.", "error");
      } finally {
      setSaving(false);
    }
  };

  const updateConfig = (key: string, val: any) => {
    setConfig((prev: any) => ({ ...prev, [key]: val }));
  };
  const hasLogChannel = Boolean(config.channel_id);
  const hasCategory = Boolean(config.category_id);
  const ready = hasLogChannel && hasCategory && durationValid;

  return (
    <div className="space-y-6 pb-28">
      <StatusBanner
        icon={RocketIcon}
        active={ready}
        title="Boost rewards"
        description="Thank boosters with premium days. They open a ticket to claim."
        statusLabels={["Ready", !durationValid ? "Days must be 1 to 365" : "Set a log channel and claim category"]}
      >
        <Readout label="Per boost" value={durationValid ? `${daysPerBoost} days` : "-"} />
        <Readout label="Log channel" value={hasLogChannel ? "Set" : "Missing"} />
        <Readout label="Claim category" value={hasCategory ? "Set" : "Missing"} />
        <Readout label="Ping roles" value={(config.roles || []).length} />
      </StatusBanner>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-7">
          <SettingCard icon={GiftIcon} title="Reward" description="How many premium days one boost is worth.">
            <div className="flex flex-wrap items-center gap-6">
              <Input
                id="boost-reward-days"
                type="number"
                min={1}
                max={365}
                step={1}
                className="h-14 w-32 rounded-2xl text-center text-2xl font-semibold"
                value={daysPerBoost}
                disabled={!initialLoadComplete}
                aria-invalid={!durationValid}
                onChange={(event) => updateConfig("days_per_boost", event.target.value === "" ? "" : Number(event.target.value))}
              />
              <span className="text-sm text-muted-foreground">days per boost</span>
              {durationValid && (
                <div className="flex gap-2">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="rounded-xl bg-white/[0.05] px-4 py-2 text-center">
                      <p className="text-lg font-semibold text-white">{daysPerBoost * n}</p>
                      <p className="text-xs text-muted-foreground">{n} boost{n > 1 ? "s" : ""}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
              Applies to new boosts only. Existing rewards keep their saved length. The bot needs its provider API key to set and extend key durations.
            </p>
          </SettingCard>

          <SettingCard icon={HashIcon} title="Where it happens" description="Announcements and claim tickets.">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-medium text-white">Log channel</label>
                <ChannelSelect guildId={guildId} value={config.channel_id?.toString() || ""} onChange={(id) => updateConfig("channel_id", id)} placeholder="Select a channel" />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-white">Claim ticket category</label>
                <ChannelSelect guildId={guildId} value={config.category_id?.toString() || ""} onChange={(id) => updateConfig("category_id", id)} types={[4]} includeCategories placeholder="Select a category" />
              </div>
            </div>
          </SettingCard>

          <SettingCard icon={BellIcon} title="Who gets pinged" description="Mentioned in each boost announcement.">
            <RoleMultiSelect guildId={guildId} value={(config.roles || []).map(String)} onChange={(ids) => updateConfig("roles", ids)} />
          </SettingCard>
        </div>

        <div className="xl:sticky xl:top-20 xl:col-span-5">
          <SettingCard icon={EyeIcon} title="Preview" description="The boost announcement.">
            <DiscordMessagePreview
              botName="Seisen Bot"
              timestamp="Today at 10:24 AM"
              content={(config.roles || []).map((id: string) => `<@&${id}>`).join(" ")}
              title="🌟 New Server Booster! 🌟"
              description={`Thank you **Seisen88** for boosting the server!\n${durationValid ? `${daysPerBoost} premium days per boost.` : "Set reward days to preview the reward."}\nPlease open a ticket to claim your boost rewards!`}
              color="#f47fff"
              thumbnailUrl="https://cdn.discordapp.com/emojis/862241680658792468.png"
              footerText="Server Boost #14"
              buttons={[{ label: "Claim Rewards" }]}
            />
          </SettingCard>
        </div>
      </div>
      <SaveBar saving={saving} lastSaved={lastSaved} onSave={handleSave} />
    </div>
  );
}
