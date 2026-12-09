"use client";

import { useEffect, useState, use } from "react";
import { Button } from "@/components/ui/button";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { ChannelSelect, RoleMultiSelect } from "@/components/ui/discord-selects";
import { Input } from "@/components/ui/input";
import { AdvancedEmbedEditor } from "@/components/ui/embed-editor";
import { PageTitle, StatCard } from "@/components/ui/kit";
import { Key, SendIcon, ShieldCheckIcon, PlusIcon, Trash2Icon, LinkIcon, RefreshCwIcon, XIcon } from "lucide-react";

interface KeyPanelConfig {
  channel_id: string;
  message_id?: string;
  title: string;
  description: string;
  button_label: string;
  required_role_ids: string[];
  webhook_url?: string | null;
  webhook_secret?: string | null;
  webhook_hmac_header?: string | null;
  product_name?: string | null;
  embed_color?: string | null;
  embed_thumbnail?: string | null;
  embed_image?: string | null;
  embed_footer?: string | null;
}

export default function KeyPanelsPage({ params }: { params: Promise<{ guildId: string }> }) {
  const resolvedParams = use(params);
  const guildId = resolvedParams.guildId;
  const { toast } = useToast();

  const [panels, setPanels] = useState<Record<string, KeyPanelConfig>>({});
  const [activePanelKey, setActivePanelKey] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [posting, setPosting] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);

  const DEFAULT_PANEL: KeyPanelConfig = {
    channel_id: "",
    title: "🔑 Get Your License Key",
    description: "Click the button below to generate your private license key. Keep this key confidential and do not share it with anyone.",
    button_label: "Generate Key",
    required_role_ids: [],
    webhook_url: "",
    webhook_secret: "",
    webhook_hmac_header: "",
    product_name: "",
    embed_color: "#5865F2",
    embed_thumbnail: "",
    embed_image: "",
    embed_footer: ""
  };

  useEffect(() => {
    fetchApi(`/guilds/${guildId}/keypanels`)
      .then((data: Record<string, KeyPanelConfig>) => {
        setPanels(data || {});
        const keys = Object.keys(data || {});
        if (keys.length > 0) setActivePanelKey(keys[0]);
        setInitialLoadComplete(true);
      })
      .catch((err) => {
        console.error("Load error:", err);
        toast("Failed to load key panels config", "error");
        setInitialLoadComplete(true);
      });
  }, [guildId, toast]);

  const currentPanel = panels[activePanelKey] || { ...DEFAULT_PANEL };

  const updatePanel = (key: keyof KeyPanelConfig, val: any) => {
    setPanels((prev) => {
      const existing = prev[activePanelKey] || { ...DEFAULT_PANEL };
      return {
        ...prev,
        [activePanelKey]: { ...existing, [key]: val }
      };
    });
  };

  const handleSave = async () => {
    // Save configurations to API (only persists the JSON file; doesn't edit Discord message)
    setSaving(true);
    try {
      // Clean draft keys from being sent to backend if they aren't posted
      const cleanPanels: Record<string, KeyPanelConfig> = {};
      Object.entries(panels).forEach(([k, v]) => {
        if (!k.startsWith("draft_")) {
          cleanPanels[k] = v;
        }
      });

      await fetchApi(`/guilds/${guildId}/keypanels`, undefined, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cleanPanels),
      });
      setLastSaved(new Date());
      toast("Key Panels Configuration Saved!");
    } catch (e: any) {
      toast(e?.message || "Failed to save configuration.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handlePostPanel = async () => {
    if (!currentPanel.channel_id) {
      toast("Please select a target channel first.", "error");
      return;
    }
    if (!currentPanel.title.trim() || !currentPanel.description.trim()) {
      toast("Embed title and description are required.", "error");
      return;
    }

    setPosting(true);
    try {
      // Trigger posting of a new panel message on Discord
      const res = await fetchApi(`/trigger/keypanel_post`, undefined, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guild_id: guildId,
          payload: {
            channel_id: currentPanel.channel_id,
            title: currentPanel.title,
            description: currentPanel.description,
            button_label: currentPanel.button_label || "Generate Key",
            required_role_ids: currentPanel.required_role_ids,
            webhook_url: currentPanel.webhook_url !== undefined && currentPanel.webhook_url !== null ? currentPanel.webhook_url : null,
            webhook_secret: currentPanel.webhook_secret !== undefined && currentPanel.webhook_secret !== null ? currentPanel.webhook_secret : null,
            webhook_hmac_header: currentPanel.webhook_hmac_header !== undefined && currentPanel.webhook_hmac_header !== null ? currentPanel.webhook_hmac_header : null,
            product_name: currentPanel.product_name !== undefined && currentPanel.product_name !== null ? currentPanel.product_name : null,
            embed_color: currentPanel.embed_color !== undefined && currentPanel.embed_color !== null ? currentPanel.embed_color : null,
            embed_thumbnail: currentPanel.embed_thumbnail !== undefined && currentPanel.embed_thumbnail !== null ? currentPanel.embed_thumbnail : null,
            embed_image: currentPanel.embed_image !== undefined && currentPanel.embed_image !== null ? currentPanel.embed_image : null,
            embed_footer: currentPanel.embed_footer !== undefined && currentPanel.embed_footer !== null ? currentPanel.embed_footer : null,
          }
        })
      });

      if (res?.message_id) {
        const msgId = String(res.message_id);
        const postedPanel = {
          ...currentPanel,
          message_id: msgId
        };

        setPanels((prev) => {
          const updated = { ...prev };
          delete updated[activePanelKey]; // Delete the draft entry
          updated[msgId] = postedPanel; // Add the live entry
          return updated;
        });
        setActivePanelKey(msgId);
        toast("✅ Key Panel posted to channel successfully!");
      } else {
        throw new Error("No message ID returned from bot trigger.");
      }
    } catch (err: any) {
      toast(`Failed to post panel: ${err.message}`, "error");
    } finally {
      setPosting(false);
    }
  };

  const handleUpdatePanel = async () => {
    if (!currentPanel.message_id) return;
    if (!currentPanel.channel_id) {
      toast("Please configure a target channel.", "error");
      return;
    }

    setUpdating(true);
    try {
      // Trigger updating of the existing panel message on Discord
      await fetchApi(`/trigger/keypanel_update`, undefined, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guild_id: guildId,
          payload: {
            message_id: currentPanel.message_id,
            title: currentPanel.title,
            description: currentPanel.description,
            button_label: currentPanel.button_label || "Generate Key",
            required_role_ids: currentPanel.required_role_ids,
            webhook_url: currentPanel.webhook_url !== undefined && currentPanel.webhook_url !== null ? currentPanel.webhook_url : null,
            webhook_secret: currentPanel.webhook_secret !== undefined && currentPanel.webhook_secret !== null ? currentPanel.webhook_secret : null,
            webhook_hmac_header: currentPanel.webhook_hmac_header !== undefined && currentPanel.webhook_hmac_header !== null ? currentPanel.webhook_hmac_header : null,
            product_name: currentPanel.product_name !== undefined && currentPanel.product_name !== null ? currentPanel.product_name : null,
            embed_color: currentPanel.embed_color !== undefined && currentPanel.embed_color !== null ? currentPanel.embed_color : null,
            embed_thumbnail: currentPanel.embed_thumbnail !== undefined && currentPanel.embed_thumbnail !== null ? currentPanel.embed_thumbnail : null,
            embed_image: currentPanel.embed_image !== undefined && currentPanel.embed_image !== null ? currentPanel.embed_image : null,
            embed_footer: currentPanel.embed_footer !== undefined && currentPanel.embed_footer !== null ? currentPanel.embed_footer : null,
          }
        })
      });
      toast("✅ Discord panel message updated successfully!");
    } catch (err: any) {
      toast(`Failed to update panel: ${err.message}`, "error");
    } finally {
      setUpdating(false);
    }
  };

  const handleDeletePanel = async () => {
    if (!confirm("Are you sure you want to delete this key panel? This will delete the message from Discord and remove its config.")) return;

    if (activePanelKey.startsWith("draft_")) {
      // Draft deletion is client-side only
      setPanels((prev) => {
        const updated = { ...prev };
        delete updated[activePanelKey];
        return updated;
      });
      setActivePanelKey(Object.keys(panels)[0] || "");
      toast("Draft removed.");
      return;
    }

    try {
      await fetchApi(`/guilds/${guildId}/keypanels/${activePanelKey}`, undefined, {
        method: "DELETE"
      });
      setPanels((prev) => {
        const updated = { ...prev };
        delete updated[activePanelKey];
        return updated;
      });
      setActivePanelKey(Object.keys(panels)[0] || "");
      toast("🗑️ Key Panel deleted successfully.");
    } catch (err: any) {
      toast(`Failed to delete panel: ${err.message}`, "error");
    }
  };

  const addDraftPanel = () => {
    const draftId = `draft_${Date.now()}`;
    setPanels((prev) => ({
      ...prev,
      [draftId]: { ...DEFAULT_PANEL }
    }));
    setActivePanelKey(draftId);
  };

  const handleRolesChange = (newRoles: string[]) => {
    if (newRoles.length > 5) {
      toast("Maximum 5 required roles are allowed for key panels.", "error");
      return;
    }
    updatePanel("required_role_ids", newRoles);
  };

  const totalPanels = Object.keys(panels).filter(k => !k.startsWith("draft_")).length;
  const draftCount = Object.keys(panels).filter(k => k.startsWith("draft_")).length;

  const isDraftActive = activePanelKey.startsWith("draft_");

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageTitle
        icon={Key}
        title="Key panels"
        description="Button panels that hand out keys privately. Gate them by role and sign requests with an HMAC webhook."
        actions={
          <>
            <Button variant="outline" size="sm" className="rounded-full" onClick={handleSave} disabled={saving}>{saving ? "Saving..." : lastSaved ? "Saved" : "Save drafts"}</Button>
            {activePanelKey && (
              <Button size="sm" className="rounded-full" onClick={isDraftActive ? handlePostPanel : handleUpdatePanel} disabled={isDraftActive ? posting : updating}>
                <SendIcon className="mr-1.5 h-3.5 w-3.5" />
                {isDraftActive ? (posting ? "Posting..." : "Post to channel") : (updating ? "Updating..." : "Update live panel")}
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-3 gap-3">
        <StatCard label="Live panels" value={totalPanels} icon={Key} />
        <StatCard label="Drafts" value={draftCount} icon={PlusIcon} />
        <StatCard label="Required roles" value={(currentPanel.required_role_ids || []).length} icon={ShieldCheckIcon} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {Object.entries(panels).map(([key, panel]) => {
          const on = activePanelKey === key;
          const isDraft = key.startsWith("draft_");
          return (
            <span key={key} className={`group inline-flex items-center rounded-full pl-4 pr-1.5 text-sm transition ${on ? "bg-white text-neutral-900" : "bg-white/[0.07] text-slate-300 hover:bg-white/[0.12]"}`}>
              <button type="button" onClick={() => setActivePanelKey(key)} className="flex max-w-[220px] items-center gap-2 py-1.5 pr-2">
                <span className="truncate">{panel.title || "Untitled panel"}</span>
                {isDraft && <span className={`rounded-full px-1.5 text-[10px] ${on ? "bg-black/10" : "bg-amber-500/15 text-amber-300"}`}>Draft</span>}
              </button>
              <button
                type="button"
                title={isDraft ? "Remove draft" : "Delete panel"}
                onClick={(e) => { e.stopPropagation(); if (activePanelKey === key) handleDeletePanel(); else { setActivePanelKey(key); setTimeout(() => handleDeletePanel(), 50); } }}
                className="flex h-6 w-6 items-center justify-center rounded-full opacity-60 hover:opacity-100"
              ><XIcon className="h-3.5 w-3.5" /></button>
            </span>
          );
        })}
        <button type="button" onClick={addDraftPanel} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-dashed border-white/20 px-3 text-sm text-muted-foreground hover:text-white"><PlusIcon className="h-3.5 w-3.5" /> New panel</button>
      </div>

      {activePanelKey ? (
        <div>
          {!isDraftActive && (
            <p className="mb-4 flex items-center gap-2 text-xs text-emerald-300"><LinkIcon className="h-3.5 w-3.5" /> Live message <span className="font-mono">{currentPanel.message_id}</span></p>
          )}
                  <AdvancedEmbedEditor
                    config={{
                      title: currentPanel.title,
                      description: currentPanel.description,
                      color: currentPanel.embed_color !== undefined && currentPanel.embed_color !== null ? currentPanel.embed_color : "",
                      thumbnail_url: currentPanel.embed_thumbnail || "",
                      image_url: currentPanel.embed_image || "",
                      footer: currentPanel.embed_footer !== undefined && currentPanel.embed_footer !== null ? currentPanel.embed_footer : ""
                    }}
                    onChange={(k, val) => {
                      if (k === "title") updatePanel("title", val);
                      else if (k === "description") updatePanel("description", val);
                      else if (k === "color") updatePanel("embed_color", val);
                      else if (k === "thumbnail_url") updatePanel("embed_thumbnail", val);
                      else if (k === "image_url") updatePanel("embed_image", val);
                      else if (k === "footer") updatePanel("embed_footer", val);
                    }}
                  >
                    <div className="mb-4 grid grid-cols-1 gap-4 rounded-2xl border border-white/[0.06] bg-card p-5 sm:p-6 md:grid-cols-2">
                      <div>
                        <label className="mb-2 block text-sm font-medium text-foreground">Target Channel</label>
                        <ChannelSelect
                          guildId={guildId}
                          value={currentPanel.channel_id || ""}
                          onChange={(id) => updatePanel("channel_id", id)}
                          placeholder="Post key panel in..."
                        />
                      </div>

                      <div>
                        <label className="mb-2 block text-sm font-medium text-foreground">Button Label</label>
                        <Input
                          value={currentPanel.button_label || ""}
                          onChange={(e) => updatePanel("button_label", e.target.value)}
                          placeholder="Generate Key"
                        />
                      </div>
                    </div>

                    <div className="mb-4 rounded-2xl border border-white/[0.06] bg-card p-5 sm:p-6">
                      <label className="mb-2 block text-sm font-medium text-foreground">
                        Required Roles (Min 1, Max 5)
                      </label>
                      <RoleMultiSelect
                        guildId={guildId}
                        value={(currentPanel.required_role_ids || []).map(String)}
                        onChange={handleRolesChange}
                      />
                      <p className="text-[10px] text-muted-foreground mt-1">
                        Allows users with any of these roles to click the button. Limit: 5 roles max.
                      </p>
                    </div>

                    <div className="rounded-2xl border border-white/[0.06] bg-card p-5 sm:p-6">
                      <h3 className="mb-4 text-base font-semibold text-white">
                        Webhook & product overrides
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="mb-2 block text-[11px] font-semibold text-muted-foreground">Product Name Override</label>
                          <Input
                            value={currentPanel.product_name || ""}
                            onChange={(e) => updatePanel("product_name", e.target.value)}
                            placeholder="e.g. Premium Key"
                          />
                        </div>

                        <div>
                          <label className="mb-2 block text-[11px] font-semibold text-muted-foreground">Webhook URL Override</label>
                          <Input
                            value={currentPanel.webhook_url || ""}
                            onChange={(e) => updatePanel("webhook_url", e.target.value)}
                            placeholder="https://api.jnkie.com/..."
                            type="password"
                          />
                        </div>

                        <div>
                          <label className="mb-2 block text-[11px] font-semibold text-muted-foreground">HMAC Secret Override</label>
                          <Input
                            value={currentPanel.webhook_secret || ""}
                            onChange={(e) => updatePanel("webhook_secret", e.target.value)}
                            placeholder="Custom HMAC signature secret"
                            type="password"
                          />
                        </div>

                        <div>
                          <label className="mb-2 block text-[11px] font-semibold text-muted-foreground">HMAC Header Name Override</label>
                          <Input
                            value={currentPanel.webhook_hmac_header || ""}
                            onChange={(e) => updatePanel("webhook_hmac_header", e.target.value)}
                            placeholder="default: seisen"
                          />
                        </div>
                      </div>
                      <p className="text-[10px] text-muted-foreground mt-2">
                        💡 Leave overrides empty to fall back to the bot's default webhook configuration configured in `.env`.
                      </p>
                    </div>
                  </AdvancedEmbedEditor>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-white/10 py-24 text-center">
          <Key className="h-10 w-10 text-slate-500" />
          <div>
            <p className="text-lg font-semibold text-white">No panel selected</p>
            <p className="mx-auto max-w-xs text-sm text-muted-foreground">Pick a panel above or create a new draft.</p>
          </div>
          <Button className="rounded-full" onClick={addDraftPanel}><PlusIcon className="mr-2 h-4 w-4" /> New panel</Button>
        </div>
      )}
    </div>
  );

  // Helper alias to trigger submit
  function handlePostNow() {
    if (activePanelKey.startsWith("draft_")) {
      handlePostPanel();
    } else {
      handleUpdatePanel();
    }
  }
}
