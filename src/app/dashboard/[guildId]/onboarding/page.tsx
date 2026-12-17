"use client";

import { useCallback, useEffect, useMemo, useState, use } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fetchApi } from "@/lib/api";
import { toDashboardErrorState, type DashboardErrorState } from "@/lib/dashboard-errors";
import { useToast } from "@/components/ui/toast";
import { ChannelSelect, RoleMultiSelect, RoleSelect } from "@/components/ui/discord-selects";
import { StatusBanner, Readout, SettingCard, SwitchRow, OptionTiles, UnderlineTabs, SaveBar } from "@/components/ui/kit";
import { DashboardErrorBanner } from "@/components/ui/dashboard-error-banner";
import { useDebouncedAutoSave } from "@/hooks/use-debounced-auto-save";
import {
  WelcomeConfigBuilder,
  type LegacyWelcomeMessage,
  type WelcomeDynamicImage,
  type WelcomeMessageGroup,
  type WelcomeMessageTemplate,
  normalizeWelcomeDynamicImages,
  normalizeWelcomeGroups,
  normalizeWelcomeMessages,
} from "@/components/ui/welcome-config-builder";
import { UserCheckIcon, MessageSquareIcon, TagIcon, ShieldCheckIcon, GavelIcon, LogOutIcon, BanIcon, FlaskConicalIcon } from "lucide-react";

interface OnboardingConfig {
  enabled: boolean;
  verified_role_id: string;
  auto_role_ids: string[];

  welcome_enabled: boolean;
  welcome_channel_id: string;
  welcome_content: string;
  welcome_embed_title: string;
  welcome_embed_description: string;
  welcome_embed_color: string;
  welcome_embed_thumbnail: string;
  welcome_embed_image: string;
  welcome_embed_footer: string;
  welcome_message_groups: WelcomeMessageGroup[];
  welcome_messages: WelcomeMessageTemplate[];
  welcome_dynamic_images: WelcomeDynamicImage[];
  send_welcome_on_join: boolean;

  join_guard_enabled: boolean;
  min_account_age_days: number;
  block_default_avatar: boolean;
  join_guard_action: "kick" | "ban";
  join_guard_log_channel_id: string;
}

const DEFAULT_CONFIG: OnboardingConfig = {
  enabled: false,
  verified_role_id: "",
  auto_role_ids: [],

  welcome_enabled: true,
  welcome_channel_id: "",
  welcome_content: "",
  welcome_embed_title: "Welcome ${userglobalnickname}!",
  welcome_embed_description: "to ${guildname}\n\nYou are member #${guildmembercount}.",
  welcome_embed_color: "#A3A7B0",
  welcome_embed_thumbnail: "",
  welcome_embed_image: "",
  welcome_embed_footer: "Enjoy your stay",
  welcome_message_groups: [
    {
      id: "group-main",
      name: "Group 1",
      channel_id: "",
      enabled: true,
    },
  ],
  welcome_messages: [
    {
      id: "message-main",
      name: "Message 1",
      group_id: "group-main",
      weight: 1,
      enabled: true,
      message_mode: "normal",
      content: "",
      embed_title: "Welcome ${userglobalnickname}!",
      embed_description: "to ${guildname}\n\nYou are member #${guildmembercount}.",
      embed_color: "#A3A7B0",
      embed_thumbnail: "",
      embed_image: "",
      embed_footer: "Enjoy your stay",
      dynamic_image_id: "",
    },
  ],
  welcome_dynamic_images: [],
  send_welcome_on_join: true,

  join_guard_enabled: false,
  min_account_age_days: 0,
  block_default_avatar: false,
  join_guard_action: "kick",
  join_guard_log_channel_id: "",
};

function getStr(val: any, fallback: string) {
  return val !== undefined && val !== null ? String(val) : fallback;
}

function normalizeConfig(raw: any): OnboardingConfig {
  const normalizedWelcomeChannel = String(raw?.welcome_channel_id || "");
  const legacyWelcome: LegacyWelcomeMessage = {
    content: String(raw?.welcome_content || ""),
    embed_title: getStr(raw?.welcome_embed_title, DEFAULT_CONFIG.welcome_embed_title),
    embed_description: getStr(raw?.welcome_embed_description, DEFAULT_CONFIG.welcome_embed_description),
    embed_color: getStr(raw?.welcome_embed_color, DEFAULT_CONFIG.welcome_embed_color),
    embed_thumbnail: String(raw?.welcome_embed_thumbnail || ""),
    embed_image: String(raw?.welcome_embed_image || ""),
    embed_footer: getStr(raw?.welcome_embed_footer, DEFAULT_CONFIG.welcome_embed_footer),
  };

  const normalizedWelcomeGroups = normalizeWelcomeGroups(raw?.welcome_message_groups, normalizedWelcomeChannel);
  const normalizedWelcomeMessages = normalizeWelcomeMessages(raw?.welcome_messages, normalizedWelcomeGroups, legacyWelcome);
  const normalizedDynamicImages = normalizeWelcomeDynamicImages(raw?.welcome_dynamic_images);

  return {
    ...DEFAULT_CONFIG,
    ...raw,
    verified_role_id: String(raw?.verified_role_id || ""),
    auto_role_ids: Array.isArray(raw?.auto_role_ids) ? raw.auto_role_ids.map(String) : [],

    welcome_channel_id: normalizedWelcomeChannel,
    welcome_content: legacyWelcome.content,
    welcome_embed_title: legacyWelcome.embed_title,
    welcome_embed_description: legacyWelcome.embed_description,
    welcome_embed_color: legacyWelcome.embed_color,
    welcome_embed_thumbnail: legacyWelcome.embed_thumbnail,
    welcome_embed_image: legacyWelcome.embed_image,
    welcome_embed_footer: legacyWelcome.embed_footer,
    welcome_message_groups: normalizedWelcomeGroups,
    welcome_messages: normalizedWelcomeMessages,
    welcome_dynamic_images: normalizedDynamicImages,

    min_account_age_days: Math.max(0, Number(raw?.min_account_age_days || 0)),
    join_guard_action: raw?.join_guard_action === "ban" ? "ban" : "kick",
    join_guard_log_channel_id: String(raw?.join_guard_log_channel_id || ""),
  };
}

export default function OnboardingPage({ params }: { params: Promise<{ guildId: string }> }) {
  const resolvedParams = use(params);
  const guildId = resolvedParams.guildId;
  const { toast } = useToast();

  const [config, setConfig] = useState<OnboardingConfig>(DEFAULT_CONFIG);
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [lastLoadedAt, setLastLoadedAt] = useState<Date | null>(null);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  const [loadError, setLoadError] = useState<DashboardErrorState | null>(null);
  const [lastPersistedConfig, setLastPersistedConfig] = useState<OnboardingConfig>(DEFAULT_CONFIG);
  const [saveSummary, setSaveSummary] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const validateBeforeSave = useCallback((nextConfig: OnboardingConfig): string | null => {
    const urlFields = [
      nextConfig.welcome_embed_thumbnail,
      nextConfig.welcome_embed_image,
      ...(nextConfig.welcome_messages || []).flatMap((m) => [m.embed_thumbnail, m.embed_image]),
    ];
    const badUrl = urlFields.find((value) => {
      const text = String(value || "").trim();
      return text.length > 0 && !/^https?:\/\//i.test(text);
    });
    if (badUrl) {
      return "Embed image/thumbnail URLs must start with http:// or https://";
    }

    const colorFields = [
      nextConfig.welcome_embed_color,
      ...(nextConfig.welcome_messages || []).map((m) => m.embed_color),
    ];
    const badColor = colorFields.find((value) => {
      const text = String(value || "").trim();
      if (!text) return false;
      if (/^\d+$/.test(text)) return false;
      return !/^#[0-9a-fA-F]{6}$/.test(text);
    });
    if (badColor) {
      return "Embed colors must be #RRGGBB or a decimal color value.";
    }

    return null;
  }, []);

  const loadConfig = useCallback(() => {
    setLoadError(null);
    setInitialLoadComplete(false);
    fetchApi(`/guilds/${guildId}/onboarding`)
      .then((data) => {
        const normalized = normalizeConfig(data || {});
        setConfig(normalized);
        setLastPersistedConfig(normalized);
        setLastLoadedAt(new Date());
        setSaveSummary(null);
        setInitialLoadComplete(true);
      })
      .catch((err: any) => {
        setLoadError(toDashboardErrorState(err, "Failed to load onboarding settings."));
        toast(err?.message || "Failed to load onboarding settings", "error");
      });
  }, [guildId, toast]);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const persistConfig = useCallback(async (nextConfig: OnboardingConfig) => {
    const validationError = validateBeforeSave(nextConfig);
    if (validationError) {
      throw new Error(validationError);
    }
    const sanitizedWelcomeGroups = (nextConfig.welcome_message_groups || []).map((group) => ({
      id: String(group.id || ""),
      name: String(group.name || "Group"),
      channel_id: String(group.channel_id || ""),
      enabled: Boolean(group.enabled),
    }));

    const sanitizedWelcomeMessages = (nextConfig.welcome_messages || []).map((message) => ({
      id: String(message.id || ""),
      name: String(message.name || "Message"),
      group_id: String(message.group_id || sanitizedWelcomeGroups[0]?.id || "group-main"),
      weight: Math.max(1, Number(message.weight || 1)),
      enabled: Boolean(message.enabled),
      message_mode: message.message_mode === "normal" ? "normal" : "embed",
      content: String(message.content || ""),
      embed_title: String(message.embed_title || ""),
      embed_description: String(message.embed_description || ""),
      embed_color: message.embed_color !== undefined && message.embed_color !== null ? String(message.embed_color) : "#A3A7B0",
      embed_thumbnail: String(message.embed_thumbnail || ""),
      embed_image: String(message.embed_image || ""),
      embed_footer: String(message.embed_footer || ""),
      dynamic_image_id: String(message.dynamic_image_id || ""),
    }));

    const sanitizedDynamicImages = (nextConfig.welcome_dynamic_images || []).map((image) => ({
      id: String(image.id || ""),
      name: String(image.name || "Dynamic Image"),
      width: Math.max(128, Number(image.width || 500)),
      height: Math.max(128, Number(image.height || 350)),
      background_color: String(image.background_color || "#121317"),
      layers: (image.layers || []).map((layer) => ({
        id: String(layer.id || ""),
        name: String(layer.name || "Layer"),
        type: layer.type === "avatar" || layer.type === "block" || layer.type === "logo" ? layer.type : "text",
        enabled: Boolean(layer.enabled),
        z_position: layer.z_position === "back" ? "back" : "front",
        text: String(layer.text || ""),
        image_url: String(layer.image_url || ""),
        color: String(layer.color || "#FFFFFF"),
        font_weight: layer.font_weight === "bold" ? "bold" : "normal",
        font_style: layer.font_style === "italic" ? "italic" : "normal",
        text_align:
          layer.text_align === "center" || layer.text_align === "right"
            ? layer.text_align
            : "left",
        text_vertical_align:
          layer.text_vertical_align === "middle" || layer.text_vertical_align === "bottom"
            ? layer.text_vertical_align
            : "top",
        x: Number(layer.x || 0),
        y: Number(layer.y || 0),
        width: Math.max(1, Number(layer.width || 120)),
        height: Math.max(1, Number(layer.height || 60)),
        font_size: Math.max(8, Number(layer.font_size || 20)),
        opacity: Math.min(100, Math.max(0, Number(layer.opacity ?? 100))),
        radius: Math.max(0, Number(layer.radius || 0)),
        ...(layer.border_width !== undefined ? { border_width: Math.max(0, Number(layer.border_width)) } : {}),
        ...(layer.border_color !== undefined ? { border_color: String(layer.border_color) } : {}),
        ...(layer.background_color !== undefined ? { background_color: String(layer.background_color) } : {}),
        ...(layer.background_opacity !== undefined ? { background_opacity: Math.min(100, Math.max(0, Number(layer.background_opacity))) } : {}),
        ...(layer.border_opacity !== undefined ? { border_opacity: Math.min(100, Math.max(0, Number(layer.border_opacity))) } : {}),
      })),
    }));

    const firstMessage = sanitizedWelcomeMessages[0] || null;

    await fetchApi(`/guilds/${guildId}/onboarding`, undefined, {
      method: "PUT",
      body: JSON.stringify({
        ...nextConfig,
        auto_role_ids: (nextConfig.auto_role_ids || []).map(String),
        verified_role_id: nextConfig.verified_role_id || null,
        welcome_channel_id: nextConfig.welcome_channel_id || null,
        welcome_content: firstMessage?.content !== undefined && firstMessage?.content !== null ? firstMessage.content : (nextConfig.welcome_content || ""),
        welcome_embed_title: firstMessage?.embed_title !== undefined && firstMessage?.embed_title !== null ? firstMessage.embed_title : (nextConfig.welcome_embed_title || ""),
        welcome_embed_description: firstMessage?.embed_description !== undefined && firstMessage?.embed_description !== null ? firstMessage.embed_description : (nextConfig.welcome_embed_description || ""),
        welcome_embed_color: firstMessage?.embed_color !== undefined && firstMessage?.embed_color !== null ? firstMessage.embed_color : (nextConfig.welcome_embed_color !== undefined && nextConfig.welcome_embed_color !== null ? nextConfig.welcome_embed_color : "#A3A7B0"),
        welcome_embed_thumbnail: (firstMessage?.embed_thumbnail !== undefined && firstMessage?.embed_thumbnail !== null ? firstMessage.embed_thumbnail : (nextConfig.welcome_embed_thumbnail || "")) || null,
        welcome_embed_image: (firstMessage?.embed_image !== undefined && firstMessage?.embed_image !== null ? firstMessage.embed_image : (nextConfig.welcome_embed_image || "")) || null,
        welcome_embed_footer: firstMessage?.embed_footer !== undefined && firstMessage?.embed_footer !== null ? firstMessage.embed_footer : (nextConfig.welcome_embed_footer !== undefined && nextConfig.welcome_embed_footer !== null ? nextConfig.welcome_embed_footer : ""),
        welcome_message_groups: sanitizedWelcomeGroups,
        welcome_messages: sanitizedWelcomeMessages,
        welcome_dynamic_images: sanitizedDynamicImages,
        join_guard_log_channel_id: nextConfig.join_guard_log_channel_id || null,
      }),
    });
    setLastSaved(new Date());
    setLastPersistedConfig(nextConfig);
    setSaveSummary({ type: "success", text: "Settings saved successfully." });
  }, [guildId]);

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(config) !== JSON.stringify(lastPersistedConfig),
    [config, lastPersistedConfig]
  );

  useDebouncedAutoSave({
    value: config,
    enabled: initialLoadComplete,
    contextKey: guildId,
    delay: 1400,
    onSave: persistConfig,
    onError: () => {
      setSaveSummary({ type: "error", text: "Auto-save failed. Please retry." });
      toast("Auto-save failed for onboarding settings", "error");
    },
  });

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!hasUnsavedChanges) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [hasUnsavedChanges]);

  const handleSave = async () => {
    const validationError = validateBeforeSave(config);
    if (validationError) {
      setSaveSummary({ type: "error", text: validationError });
      toast(validationError, "error");
      return;
    }
    setSaving(true);
    try {
      await persistConfig(config);
      toast("Onboarding settings saved!");
    } catch (err: any) {
        setSaveSummary({ type: "error", text: err?.message || "Failed to save onboarding settings." });
        toast(err?.message || "Failed to save onboarding settings.", "error");
      } finally {
      setSaving(false);
    }
  };

  const updateConfig = (key: keyof OnboardingConfig, value: any) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  const [tab, setTab] = useState<"roles" | "welcome" | "guard">("welcome");

  return (
    <div className="flex flex-col gap-6 pb-28">
      {loadError && (
        <DashboardErrorBanner message={loadError.message} onRetry={loadConfig} actionLabel={loadError.needsRelogin ? "Login" : undefined} actionHref={loadError.needsRelogin ? "/login" : undefined} />
      )}

      <StatusBanner
        icon={UserCheckIcon}
        active={config.enabled}
        title="Onboarding"
        description="Welcome new members, give them roles, and screen out throwaway accounts."
        onToggle={(v) => updateConfig("enabled", v)}
      >
        <Readout label="Auto roles" value={config.auto_role_ids.length + (config.verified_role_id ? 1 : 0)} />
        <Readout label="Welcome" value={config.welcome_enabled ? "On" : "Off"} />
        <Readout label="Join guard" value={config.join_guard_enabled ? "Armed" : "Off"} />
        <Readout label="Unsaved" value={hasUnsavedChanges ? "Yes" : "No"} />
      </StatusBanner>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <UnderlineTabs
          className="min-w-[280px] flex-1"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "welcome", label: "Welcome messages", icon: MessageSquareIcon },
            { value: "roles", label: "Roles", icon: TagIcon },
            { value: "guard", label: "Join guard", icon: ShieldCheckIcon },
          ]}
        />
        {hasUnsavedChanges && (
          <Button variant="outline" size="sm" className="mb-2 rounded-full" onClick={() => { setConfig(lastPersistedConfig); setSaveSummary({ type: "success", text: "Reverted to last saved settings." }); }}>
            Reset to last saved
          </Button>
        )}
      </div>
      {saveSummary && saveSummary.type === "error" && <p className="text-sm text-rose-300">{saveSummary.text}</p>}

      {tab === "roles" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <SettingCard icon={TagIcon} title="Member role" description="Given to everyone as they join.">
            <RoleSelect guildId={guildId} value={config.verified_role_id} onChange={(id) => updateConfig("verified_role_id", id)} placeholder="Role granted on join" />
          </SettingCard>
          <SettingCard icon={TagIcon} title="Auto roles" description="Extra roles added automatically.">
            <RoleMultiSelect guildId={guildId} value={config.auto_role_ids} onChange={(ids) => updateConfig("auto_role_ids", ids)} />
          </SettingCard>
        </div>
      )}

      {tab === "welcome" && (
      <WelcomeConfigBuilder
        guildId={guildId}
        welcomeEnabled={config.welcome_enabled}
        welcomeChannelId={config.welcome_channel_id}
        sendWelcomeOnJoin={config.send_welcome_on_join}
        groups={config.welcome_message_groups}
        messages={config.welcome_messages}
        dynamicImages={config.welcome_dynamic_images}
        onWelcomeEnabledChange={(value) => {
          setConfig((prev) => ({
            ...prev,
            welcome_enabled: value,
            send_welcome_on_join: value ? true : prev.send_welcome_on_join,
          }));
        }}
        onWelcomeChannelChange={(value) => updateConfig("welcome_channel_id", value)}
        onSendOnJoinChange={(value) => updateConfig("send_welcome_on_join", value)}
        onGroupsChange={(value) => updateConfig("welcome_message_groups", value)}
        onMessagesChange={(value) => updateConfig("welcome_messages", value)}
        onDynamicImagesChange={(value) => updateConfig("welcome_dynamic_images", value)}
      />
      )}

      {tab === "guard" && (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
          <div className="space-y-6 xl:col-span-7">
            <SettingCard icon={ShieldCheckIcon} title="Join guard" description="Blocks very new accounts and default avatars. VPN/IP checks aren't available through Discord's bot API.">
              <div className="space-y-3">
                <SwitchRow title="Enable join guard" description="Check every new member against the rules below" checked={config.join_guard_enabled} onChange={(v) => updateConfig("join_guard_enabled", v)} />
                <SwitchRow title="Block default avatars" description="Reject accounts without a custom avatar" checked={config.block_default_avatar} onChange={(v) => updateConfig("block_default_avatar", v)} />
              </div>
            </SettingCard>
            <SettingCard icon={GavelIcon} title="What happens" description="Applied when a member fails the checks.">
              <div className="space-y-5">
                <OptionTiles<"kick" | "ban">
                  columns={2}
                  value={config.join_guard_action}
                  onChange={(v) => updateConfig("join_guard_action", v)}
                  options={[
                    { value: "kick", label: "Kick", description: "They can rejoin later", icon: LogOutIcon, tone: "warning" },
                    { value: "ban", label: "Ban", description: "Permanent removal", icon: BanIcon, tone: "danger" },
                  ]}
                />
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-white">Minimum account age (days)</label>
                    <Input type="number" min={0} value={config.min_account_age_days} onChange={(e) => updateConfig("min_account_age_days", Math.max(0, Number(e.target.value || 0)))} />
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-medium text-white">Log channel <span className="font-normal text-muted-foreground">(optional)</span></label>
                    <ChannelSelect guildId={guildId} value={config.join_guard_log_channel_id} onChange={(id) => updateConfig("join_guard_log_channel_id", id)} placeholder="Select log channel..." />
                  </div>
                </div>
              </div>
            </SettingCard>
          </div>
          <div className="xl:col-span-5">
            <SettingCard icon={FlaskConicalIcon} title="Test it" description="Sends you the DM and log embed an offender would get. You won't be kicked or banned.">
              <Button
            variant="outline" className="rounded-full"
            onClick={async () => {
              try {
                const meRes = await fetch("/api/auth/me");
                if (!meRes.ok) throw new Error("Failed to load your user ID");
                const me = await meRes.json();
                
                const triggerRes = await fetchApi(`/bot/trigger/test_join_guard`, undefined, {
                  method: "POST",
                  body: JSON.stringify({
                    guild_id: guildId,
                    payload: { user_id: me.id },
                  }),
                });
                toast(triggerRes.message || "Test DM and Log sent!", "success");
              } catch (e: any) {
                toast(`Test failed: ${e.message}`, "error");
              }
            }}
          >
            Test Join Guard DM & Log Format
          </Button>
            </SettingCard>
          </div>
        </div>
      )}

      <SaveBar saving={saving} lastSaved={lastSaved} onSave={handleSave} />
    </div>
  );
}
