"use client";

import { useCallback, useEffect, useState, use } from "react";
import { Button } from "@/components/ui/button";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { ChannelSelect, RoleMultiSelect } from "@/components/ui/discord-selects";
import { AdvancedEmbedEditor } from "@/components/ui/embed-editor";
import { StatusBanner, Readout, SaveBar } from "@/components/ui/kit";
import { useDebouncedAutoSave } from "@/hooks/use-debounced-auto-save";
import { TicketIcon, SendIcon } from "lucide-react";

export default function TicketsPage({ params }: { params: Promise<{ guildId: string }> }) {
  const resolvedParams = use(params);
  const guildId = resolvedParams.guildId;
  const { toast } = useToast();
  
  const [config, setConfig] = useState<any>({ support_role_ids: [] });
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [posting, setPosting] = useState(false);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);

  useEffect(() => {
    fetchApi(`/guilds/${guildId}/tickets`)
      .then((data) => setConfig(data || { support_role_ids: [] }))
      .catch(() => toast("Failed to load Tickets config", "error"))
      .finally(() => setInitialLoadComplete(true));
  }, [guildId, toast]);

  const persistConfig = useCallback(async (nextConfig: any) => {
    await fetchApi(`/guilds/${guildId}/tickets`, undefined, {
      method: "PUT",
      body: JSON.stringify({
        ...nextConfig,
        support_role_ids: (nextConfig.support_role_ids || []).map(String),
        panel_channel_id: nextConfig.panel_channel_id || null,
        panel_message_id: nextConfig.panel_message_id || null,
        ticket_category_id: nextConfig.ticket_category_id || null,
        embed_title: nextConfig.embed_title !== undefined && nextConfig.embed_title !== null ? nextConfig.embed_title : "",
        embed_description: nextConfig.embed_description !== undefined && nextConfig.embed_description !== null ? nextConfig.embed_description : "",
        embed_color: nextConfig.embed_color !== undefined && nextConfig.embed_color !== null ? nextConfig.embed_color : null,
        embed_thumbnail: nextConfig.embed_thumbnail !== undefined && nextConfig.embed_thumbnail !== null ? nextConfig.embed_thumbnail : null,
        embed_footer: nextConfig.embed_footer !== undefined && nextConfig.embed_footer !== null ? nextConfig.embed_footer : null,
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
    onError: (err: any) => toast(err?.message || "Auto-save failed for tickets", "error"),
  });

  const handleSave = async () => {
    setSaving(true);
    try {
      await persistConfig(config);
      toast("Tickets Config Saved!");
    } catch (e: any) {
        toast(e?.message || "Failed to save.", "error");
      } finally {
      setSaving(false);
    }
  };

  const handleRepostPanel = async () => {
    if (!config.panel_channel_id) {
      toast("Please configure and save a Panel Channel first.", "error");
      return;
    }
    setPosting(true);
    try {
      // Auto-save config first so the bot reads the latest embed settings
      await fetchApi(`/guilds/${guildId}/tickets`, undefined, {
        method: "PUT",
        body: JSON.stringify({
          ...config,
          support_role_ids: (config.support_role_ids || []).map(String),
          panel_channel_id: config.panel_channel_id || null,
          ticket_category_id: config.ticket_category_id || null,
          embed_title: config.embed_title !== undefined && config.embed_title !== null ? config.embed_title : "",
          embed_description: config.embed_description !== undefined && config.embed_description !== null ? config.embed_description : "",
          embed_color: config.embed_color !== undefined && config.embed_color !== null ? config.embed_color : null,
          embed_thumbnail: config.embed_thumbnail !== undefined && config.embed_thumbnail !== null ? config.embed_thumbnail : null,
          embed_footer: config.embed_footer !== undefined && config.embed_footer !== null ? config.embed_footer : null,
        }),
      });

      // Now trigger the panel post, passing embed config directly so bot uses it
      await fetchApi('/trigger/ticket', undefined, {
        method: "POST",
        body: JSON.stringify({
          guild_id: guildId,
          payload: {
            channel_id: config.panel_channel_id,
            embed_title: config.embed_title !== undefined && config.embed_title !== null ? config.embed_title : null,
            embed_description: config.embed_description !== undefined && config.embed_description !== null ? config.embed_description : null,
            embed_color: config.embed_color !== undefined && config.embed_color !== null ? config.embed_color : null,
            embed_footer: config.embed_footer !== undefined && config.embed_footer !== null ? config.embed_footer : null,
            embed_thumbnail: config.embed_thumbnail !== undefined && config.embed_thumbnail !== null ? config.embed_thumbnail : null,
          }
        })
      });
      toast("✅ Ticket Panel posted successfully!");
    } catch (err: any) {
      toast(`Error: ${err.message}`, "error");
    } finally {
      setPosting(false);
    }
  };


  const updateConfig = (key: string, val: any) => setConfig({ ...config, [key]: val });
  const openTicketCount = Object.keys(config.open_tickets || {}).length;
  const hasPanelChannel = Boolean(config.panel_channel_id);
  const hasCategory = Boolean(config.ticket_category_id);
  const supportRoleCount = (config.support_role_ids || []).length;

  const ready = hasPanelChannel && hasCategory && supportRoleCount > 0;

  return (
    <div className="flex flex-col gap-6 pb-28">
      <StatusBanner
        icon={TicketIcon}
        active={ready}
        title="Tickets"
        description="A support panel members click to open a private channel with your team."
        statusLabels={["Ready", "Setup incomplete"]}
      >
        <Readout label="Panel channel" value={hasPanelChannel ? "Set" : "Missing"} />
        <Readout label="Ticket category" value={hasCategory ? "Set" : "Missing"} />
        <Readout label="Support roles" value={supportRoleCount} />
        <Readout label="Open tickets" value={openTicketCount} />
      </StatusBanner>

      <div className="flex justify-end">
        <Button className="rounded-full" onClick={handleRepostPanel} disabled={posting}>
          <SendIcon className="mr-1.5 h-4 w-4" /> {posting ? "Posting..." : "Re-post panel"}
        </Button>
      </div>

      <AdvancedEmbedEditor
        config={{
          title: config.embed_title,
          description: config.embed_description,
          color: config.embed_color,
          thumbnail_url: config.embed_thumbnail,
          footer: config.embed_footer
        }}
        onChange={(k, val) => {
          if (k === 'thumbnail_url') updateConfig('embed_thumbnail', val);
          else updateConfig(`embed_${k}`, val);
        }}
      >
        <div className="mb-4 flex flex-col gap-4 rounded-2xl border border-white/[0.06] bg-card p-5 sm:p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="mb-2 block text-sm font-medium text-foreground">Panel Channel</label>
              <ChannelSelect
                guildId={guildId}
                value={config.panel_channel_id?.toString() || ""}
                onChange={(id) => updateConfig("panel_channel_id", id)}
                placeholder="Post panel in..."
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-foreground">Ticket Category</label>
              <ChannelSelect
                guildId={guildId}
                value={config.ticket_category_id?.toString() || ""}
                onChange={(id) => updateConfig("ticket_category_id", id)}
                types={[4]}
                placeholder="Category for new tickets..."
                includeCategories
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-foreground">Support Roles</label>
            <RoleMultiSelect
              guildId={guildId}
              value={(config.support_role_ids || []).map(String)}
              onChange={(ids) => updateConfig("support_role_ids", ids)}
            />
          </div>
        </div>
      </AdvancedEmbedEditor>


      <SaveBar saving={saving} lastSaved={lastSaved} onSave={handleSave} />
    </div>
  );
}
