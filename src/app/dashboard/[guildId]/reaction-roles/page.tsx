"use client";

import { useEffect, useState, use } from "react";
import { Button } from "@/components/ui/button";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { ChannelSelect, RoleSelect } from "@/components/ui/discord-selects";
import { Input } from "@/components/ui/input";
import { AdvancedEmbedEditor } from "@/components/ui/embed-editor";
import { PageTitle } from "@/components/ui/kit";
import { ChevronDownIcon, ChevronRightIcon, PlusIcon, Trash2Icon, FolderIcon, ListIcon, Sparkles, RefreshCwIcon, LinkIcon, XIcon, DownloadIcon, SendIcon, PencilIcon } from "lucide-react";
import { PromptModal } from "@/components/ui/prompt-modal";

// Draft key format: "Category/DraftName" — uncategorized uses "General/DraftName"
const DEFAULT_CATEGORY = "General";

interface SelectOption {
  label: string;
  value: string; // role id
  description: string;
  emoji?: string;
}

interface SelectMenuDraft {
  title: string;
  description: string;
  content?: string;
  color?: string | number;
  thumbnail_url?: string;
  footer?: string;
  channel_id?: string;
  placeholder: string;
  min_values: number;
  max_values: number;
  options: SelectOption[];
  message_id?: string; // Linked Discord message ID (for live updates)
}

function parseDrafts(drafts: Record<string, any>) {
  const map: Record<string, string[]> = {};
  for (const key of Object.keys(drafts)) {
    const parts = key.split("/");
    const cat = parts.length > 1 ? parts[0] : DEFAULT_CATEGORY;
    if (!map[cat]) map[cat] = [];
    map[cat].push(key);
  }
  return map;
}

export default function SelectMenuRolesPage({ params }: { params: Promise<{ guildId: string }> }) {
  const resolvedParams = use(params);
  const guildId = resolvedParams.guildId;
  const { toast } = useToast();

  const [drafts, setDrafts] = useState<Record<string, SelectMenuDraft>>({});
  const [activeDraftKey, setActiveDraftKey] = useState<string>("");
  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [posting, setPosting] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);

  const [promptOpen, setPromptOpen] = useState(false);
  const [promptConfig, setPromptConfig] = useState<{ title: string; label: string; action: 'category' | 'draft' | 'rename'; cat?: string; oldKey?: string }>({
    title: "", label: "", action: "category"
  });

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importLink, setImportLink] = useState("");
  const [importError, setImportError] = useState("");

  const [newOptionLabel, setNewOptionLabel] = useState("");
  const [newOptionDescription, setNewOptionDescription] = useState("");
  const [newOptionEmoji, setNewOptionEmoji] = useState("");
  const [newRoleId, setNewRoleId] = useState("");

  // Auto-save drafts after changes (with debounce)
  useEffect(() => {
    if (!initialLoadComplete) return; 
    if (Object.keys(drafts).length === 0) return;
    
    const timeoutId = setTimeout(() => {
      setSaving(true);
      fetchApi(`/guilds/${guildId}/select_menu_roles`, undefined, {
        method: "PUT",
        body: JSON.stringify(drafts),
      })
        .then(() => {
          setLastSaved(new Date());
        })
        .catch((err) => {
          console.error("Auto-save failed:", err);
          toast("Auto-save failed", "error");
        })
        .finally(() => {
          setSaving(false);
        });
    }, 2000);

    return () => clearTimeout(timeoutId);
  }, [drafts, guildId, toast, initialLoadComplete]);

  const DEFAULT_DRAFT: SelectMenuDraft = {
    title: "📣 Self-Assignable Roles",
    description: "Welcome! Use the dropdown menu below to pick your favorite roles and stay up to date with the server!",
    placeholder: "Choose roles...",
    min_values: 1,
    max_values: 5,
    options: [],
    color: "#5865F2",
    thumbnail_url: "https://upload.wikimedia.org/wikipedia/commons/thumb/c/c3/Discord_logo_purple.svg/1200px-Discord_logo_purple.svg.png",
    footer: "Seisen Role Management"
  };

  useEffect(() => {
    fetchApi(`/guilds/${guildId}/select_menu_roles`)
      .then((data) => {
        const d = data || {};
        setDrafts(d);
        const keys = Object.keys(d);
        if (keys.length > 0) setActiveDraftKey(keys[0]);
        setInitialLoadComplete(true);
      })
      .catch((err) => {
        console.error("Load error:", err);
        toast("Failed to load select menu roles", "error");
        setInitialLoadComplete(true);
      });
  }, [guildId, toast]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await fetchApi(`/guilds/${guildId}/select_menu_roles`, undefined, {
        method: "PUT",
        body: JSON.stringify(drafts),
      });
      setLastSaved(new Date());
      toast("Drafts Saved Successfully!");
    } catch (e: any) {
        toast(e?.message || "Failed to save.", "error");
      } finally {
      setSaving(false);
    }
  };

  const currentDraft = drafts[activeDraftKey] || { ...DEFAULT_DRAFT };

  const updateDraft = (key: string, val: any) => {
    setDrafts(prev => {
      const existingDraft = prev[activeDraftKey] || { ...DEFAULT_DRAFT };
      return {
        ...prev,
        [activeDraftKey]: { ...existingDraft, [key]: val }
      };
    });
  };

  const _buildDiscordPayload = (draft: SelectMenuDraft) => ({
    content: draft.content || null,
    embeds: [{
      title: draft.title,
      description: draft.description ? draft.description.split('\n') : [],
      color: typeof draft.color === 'string' && draft.color.startsWith('#') 
        ? parseInt(draft.color.replace('#', ''), 16) 
        : parseInt(String(draft.color || "5814783")),
      fields: null
    }],
    components: [{
      type: 1,
      components: [{
        type: 3,
        custom_id: "role_select",
        placeholder: draft.placeholder,
        min_values: Math.min(draft.min_values, draft.options.length) || 1,
        max_values: Math.min(draft.max_values, draft.options.length) || 1,
        options: draft.options.map(opt => ({
          label: opt.label,
          value: opt.value,
          description: opt.description,
          default: false
        }))
      }]
    }]
  });

  const _validateOptions = (draft: SelectMenuDraft): string | null => {
    if (!draft.channel_id) return "Select a target channel first.";
    if (draft.options.length === 0) return "Add at least one role option.";
    for (const option of draft.options) {
      if (!option.label || option.label.length < 1 || option.label.length > 100)
        return "All option labels must be between 1-100 characters.";
      if (option.description && option.description.length > 100)
        return "All option descriptions must be 100 characters or less.";
    }
    return null;
  };

  const handlePostNow = async () => {
    const err = _validateOptions(currentDraft);
    if (err) { toast(err, "error"); return; }

    setPosting(true);
    try {
      const res = await fetchApi('/trigger/create_select_menu_role', undefined, {
        method: "POST",
        body: JSON.stringify({
          guild_id: guildId,
          payload: {
            channel_id: currentDraft.channel_id,
            message_data: _buildDiscordPayload(currentDraft)
          }
        })
      });
      if (res?.message_id) {
        updateDraft("message_id", String(res.message_id));
      }
      toast("Select Menu Sent Successfully!");
    } catch (err: any) {
      toast(`Error posting: ${err.message}`, "error");
    } finally {
      setPosting(false);
    }
  };

  const handleUpdateDiscord = async () => {
    if (!currentDraft.message_id) return;
    const err = _validateOptions(currentDraft);
    if (err) { toast(err, "error"); return; }

    setUpdating(true);
    try {
      await fetchApi('/trigger/update_select_menu_role', undefined, {
        method: "POST",
        body: JSON.stringify({
          guild_id: guildId,
          payload: {
            message_id: currentDraft.message_id,
            channel_id: currentDraft.channel_id,
            message_data: _buildDiscordPayload(currentDraft)
          }
        })
      });
      toast("Discord message updated successfully! ✅");
    } catch (err: any) {
      toast(`Update failed: ${err.message}`, "error");
    } finally {
      setUpdating(false);
    }
  };

  const handleImportFromDiscord = async () => {
    const raw = importLink.trim();
    if (!raw) { setImportError("Please paste a Discord message link."); return; }
    setImportError("");
    setImporting(true);
    try {
      const data = await fetchApi(
        `/guilds/${guildId}/select_menu_roles/import?message_link=${encodeURIComponent(raw)}`
      );
      const newDraftName = `Imported ${data.message_id?.slice(-6) ?? "Draft"}`;
      const category = "Imported";
      const key = `${category}/${newDraftName}`;
      const newDraft: SelectMenuDraft = {
        title: data.title || "Imported Menu",
        description: data.description || "",
        content: data.content || "",
        color: data.color || "#5865F2",
        thumbnail_url: data.thumbnail_url || "",
        footer: data.footer || "",
        channel_id: data.channel_id || "",
        placeholder: data.placeholder || "Choose roles...",
        min_values: data.min_values ?? 1,
        max_values: data.max_values ?? 1,
        options: (data.options || []).map((o: any) => ({
          label: o.label || "",
          value: o.value || "",
          description: o.description || "",
          emoji: o.emoji || undefined,
        })),
        message_id: data.message_id,
      };
      setDrafts(prev => ({ ...prev, [key]: newDraft }));
      setActiveDraftKey(key);
      setImportModalOpen(false);
      setImportLink("");
      toast(`Imported "${newDraftName}" from Discord!`);
    } catch (err: any) {
      setImportError(err?.message || "Import failed. Check the message link and try again.");
    } finally {
      setImporting(false);
    }
  };

  const addCategory = () => {
    setPromptConfig({ title: "New Category", label: "Category Name", action: "category" });
    setPromptOpen(true);
  };

  const addDraftToCategory = (cat: string) => {
    setPromptConfig({ title: "New Draft", label: "Draft Name", action: "draft", cat });
    setPromptOpen(true);
  };

  const handlePromptConfirm = (value: string) => {
    if (promptConfig.action === "category") {
      const key = `${value}/${value} Draft 1`;
      if (!drafts[key]) {
        setDrafts(prev => ({ ...prev, [key]: { ...DEFAULT_DRAFT } }));
        setActiveDraftKey(key);
      }
    } else if (promptConfig.action === "draft" && promptConfig.cat) {
      const key = `${promptConfig.cat}/${value}`;
      if (drafts[key]) {
        toast("A draft with that name already exists.", "error");
      } else {
        setDrafts(prev => ({ ...prev, [key]: { ...DEFAULT_DRAFT } }));
        setActiveDraftKey(key);
      }
    } else if (promptConfig.action === "rename" && promptConfig.oldKey) {
      const oldKey = promptConfig.oldKey;
      const cat = oldKey.split("/")[0];
      const newKey = `${cat}/${value}`;
      if (drafts[newKey]) {
        toast("A draft with that name already exists.", "error");
      } else {
        const oldSafe = encodeURIComponent(oldKey);
        fetchApi(`/guilds/${guildId}/select_menu_roles/${oldSafe}/rename`, undefined, {
          method: "POST",
          body: JSON.stringify({ new_name: newKey })
        })
        .then(() => {
          const updated = { ...drafts };
          updated[newKey] = updated[oldKey];
          delete updated[oldKey];
          setDrafts(updated);
          setActiveDraftKey(newKey);
          toast("Draft renamed!");
        })
        .catch((err: any) => {
          toast("Rename failed: " + err.message, "error");
        });
      }
    }
    setPromptOpen(false);
  };

  const deleteDraft = (key: string) => {
    if (!confirm("Are you sure you want to delete this draft?")) return;
    
    const keySafe = encodeURIComponent(key);
    fetchApi(`/guilds/${guildId}/select_menu_roles/${keySafe}`, undefined, {
      method: "DELETE"
    })
    .then(() => {
      const updated = { ...drafts };
      delete updated[key];
      setDrafts(updated);
      setActiveDraftKey(Object.keys(updated)[0] || "");
      toast("Draft deleted.");
    })
    .catch((err: any) => {
      toast("Delete failed " + err.message, "error");
    });
  };

  const toggleCategory = (cat: string) => {
    setCollapsedCats(prev => ({ ...prev, [cat]: !prev[cat] }));
  };

  const categorized = parseDrafts(drafts);

  const draftLabel = (key: string) => {
    const parts = key.split("/");
    return parts.length > 1 ? parts.slice(1).join("/") : key;
  };

  const renameDraft = (key: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setPromptConfig({ 
        title: "Rename Draft", 
        label: "New Draft Name", 
        action: "rename", 
        oldKey: key 
    });
    setPromptOpen(true);
  };

  const addOption = () => {
    if (!newOptionLabel.trim() || !newRoleId) {
      toast("Please enter a label and select a role", "error");
      return;
    }
    const label = newOptionLabel.trim();
    const description = newOptionDescription.trim() || `Get the ${newOptionLabel} role`;
    
    if (label.length < 1 || label.length > 100) {
      toast("Option label must be between 1-100 characters", "error");
      return;
    }
    if (description.length > 100) {
      toast("Option description must be 100 characters or less", "error");
      return;
    }

    const newOption: SelectOption = {
      label: label,
      value: newRoleId,
      description: description,
      emoji: newOptionEmoji.trim() || undefined,
    };

    updateDraft("options", [...currentDraft.options, newOption]);
    setNewOptionLabel("");
    setNewOptionDescription("");
    setNewOptionEmoji("");
    setNewRoleId("");
  };

  const removeOption = (index: number) => {
    updateDraft("options", currentDraft.options.filter((_, i) => i !== index));
  };

  const totalDrafts = Object.keys(drafts).length;
  const totalCategories = Object.keys(categorized).length;
  const optionCount = currentDraft.options?.length || 0;
  const isPostReady = Boolean(currentDraft.channel_id) && optionCount > 0;

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageTitle
        icon={Sparkles}
        title="Select menu roles"
        description="Dropdown role menus. Members pick a role from the menu and the bot assigns it."
        actions={
          <>
            <Button variant="outline" size="sm" className="rounded-full" onClick={() => { setImportLink(""); setImportError(""); setImportModalOpen(true); }}>
              <DownloadIcon className="mr-1.5 h-3.5 w-3.5" /> Import
            </Button>
            <Button variant="outline" size="sm" className="rounded-full" onClick={handleSave} disabled={saving}>{saving ? "Saving..." : lastSaved ? "Saved" : "Save"}</Button>
            <Button size="sm" className="rounded-full" onClick={handlePostNow} disabled={posting || !isPostReady}>
              <SendIcon className="mr-1.5 h-3.5 w-3.5" /> {posting ? "Posting..." : "Send to channel"}
            </Button>
          </>
        }
      />

      <div className="rounded-2xl border border-white/[0.06] bg-card p-4">
        <div className="space-y-3">
          {Object.entries(categorized).map(([cat, keys]) => (
            <div key={cat} className="flex flex-wrap items-center gap-2">
              <span className="mr-1 inline-flex min-w-[110px] items-center gap-2 text-sm font-semibold text-white"><FolderIcon className="h-4 w-4 text-slate-400" />{cat}</span>
              {keys.map((key) => {
                const on = activeDraftKey === key;
                return (
                  <span key={key} className={`group inline-flex items-center rounded-full pl-4 pr-1 text-sm transition ${on ? "bg-white text-neutral-900" : "bg-white/[0.07] text-slate-300 hover:bg-white/[0.12]"}`}>
                    <button type="button" onClick={() => setActiveDraftKey(key)} className="max-w-[200px] truncate py-1.5 pr-1.5">{draftLabel(key)}</button>
                    <button type="button" onClick={(e) => renameDraft(key, e)} title="Rename" className="flex h-6 w-6 items-center justify-center rounded-full opacity-0 hover:bg-black/10 group-hover:opacity-70"><PencilIcon className="h-3 w-3" /></button>
                    <button type="button" onClick={() => deleteDraft(key)} title="Delete" className="flex h-6 w-6 items-center justify-center rounded-full opacity-60 hover:opacity-100"><XIcon className="h-3.5 w-3.5" /></button>
                  </span>
                );
              })}
              <button type="button" onClick={() => addDraftToCategory(cat)} className="inline-flex h-8 items-center gap-1 rounded-full border border-dashed border-white/20 px-3 text-xs text-muted-foreground hover:text-white"><PlusIcon className="h-3 w-3" /> Menu</button>
            </div>
          ))}
          <button type="button" onClick={addCategory} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/[0.07] px-3 text-xs text-slate-300 hover:bg-white/[0.12]"><PlusIcon className="h-3 w-3" /> New category</button>
        </div>
      </div>

      {activeDraftKey ? (
        <div>
          <div className="mb-4 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <span className="font-semibold text-white">{draftLabel(activeDraftKey)}</span>
            <span>·</span><span>{optionCount}/25 roles</span>
            <span>·</span><span>{isPostReady ? "Ready to post" : "Pick a channel and add a role"}</span>
          </div>
                    <AdvancedEmbedEditor
                    config={currentDraft}
                    onChange={updateDraft}
                    bottomChildren={
                        <div className="mt-8 rounded-2xl border border-white/[0.06] bg-card p-5 sm:p-6">
                            <h3 className="mb-4 text-sm font-bold text-muted-foreground flex items-center gap-2">
                                <ListIcon className="w-4 h-4" /> Dropdown Configuration
                            </h3>
                            
                            <div className="grid grid-cols-3 gap-4 mb-6">
                                <div>
                                <label className="mb-2 block text-sm font-medium text-foreground">Menu Placeholder</label>
                                <Input
                                    value={currentDraft.placeholder}
                                    onChange={(e) => updateDraft("placeholder", e.target.value)}
                                    placeholder="Select roles..."
                                />
                                </div>
                                <div>
                                <label className="mb-2 block text-sm font-medium text-foreground">Min Selection</label>
                                <Input
                                    type="number"
                                    min="0"
                                    max="25"
                                    value={currentDraft.min_values}
                                    onChange={(e) => updateDraft("min_values", parseInt(e.target.value) || 1)}
                                />
                                </div>
                                <div>
                                <label className="mb-2 block text-sm font-medium text-foreground">Max Selection</label>
                                <Input
                                    type="number"
                                    min="1"
                                    max="25"
                                    value={currentDraft.max_values}
                                    onChange={(e) => updateDraft("max_values", parseInt(e.target.value) || 1)}
                                />
                                </div>
                            </div>

                            <div className="space-y-4">
                                <div className="flex items-center justify-between">
                                    <label className="text-sm font-medium text-foreground">Role Options ({currentDraft.options.length}/25)</label>
                                </div>

                                <div className="grid grid-cols-1 gap-2 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                                {currentDraft.options.map((option, index) => (
                                    <div key={index} className="rounded-xl bg-white/[0.045] p-3 flex items-center gap-3 group/opt relative">
                                        <div className="grid grid-cols-12 gap-3 flex-1">
                                            <div className="col-span-3">
                                                <label className="text-[10px] text-muted-foreground mb-1 block">Label</label>
                                                <Input 
                                                    value={option.label}
                                                    onChange={(e) => {
                                                        const newOpts = [...currentDraft.options];
                                                        newOpts[index].label = e.target.value;
                                                        updateDraft("options", newOpts);
                                                    }}
                                                    className="h-8 text-[13px]"
                                                />
                                            </div>
                                            <div className="col-span-6">
                                                <label className="text-[10px] text-muted-foreground mb-1 block">Description</label>
                                                <Input 
                                                    value={option.description}
                                                    onChange={(e) => {
                                                        const newOpts = [...currentDraft.options];
                                                        newOpts[index].description = e.target.value;
                                                        updateDraft("options", newOpts);
                                                    }}
                                                    className="h-8 text-[13px]"
                                                />
                                            </div>
                                            <div className="col-span-1">
                                                <label className="text-[10px] text-muted-foreground mb-1 block text-center">Emoji</label>
                                                <Input 
                                                    value={option.emoji || ""}
                                                    onChange={(e) => {
                                                        const newOpts = [...currentDraft.options];
                                                        newOpts[index].emoji = e.target.value;
                                                        updateDraft("options", newOpts);
                                                    }}
                                                    className="h-8 text-center px-1"
                                                />
                                            </div>
                                            <div className="col-span-2">
                                                <label className="text-[10px] text-muted-foreground mb-1 block">Role ID</label>
                                                <div className="h-8 flex items-center rounded bg-[#0f1115] px-2 text-[11px] text-muted-foreground truncate">
                                                    {option.value}
                                                </div>
                                            </div>
                                        </div>
                                        <button 
                                            onClick={() => removeOption(index)} 
                                            className="text-red-400 hover:text-red-300 p-1 rounded hover:bg-red-500/10 transition"
                                        >
                                            <Trash2Icon className="w-4 h-4" />
                                        </button>
                                    </div>
                                ))}
                                </div>

                                {currentDraft.options.length < 25 && (
                                    <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.03] p-4">
                                        <h4 className="text-xs font-semibold text-white mb-3 flex items-center gap-1.5">
                                            <PlusIcon className="w-3 h-3" /> Add Role Option
                                        </h4>
                                        <div className="grid grid-cols-12 gap-3 mb-3">
                                            <div className="col-span-3">
                                                <Input value={newOptionLabel} onChange={(e) => setNewOptionLabel(e.target.value)} placeholder="Option Label" className="h-9" />
                                            </div>
                                            <div className="col-span-5">
                                                <Input value={newOptionDescription} onChange={(e) => setNewOptionDescription(e.target.value)} placeholder="Short Description..." className="h-9" />
                                            </div>
                                            <div className="col-span-1">
                                                <Input value={newOptionEmoji} onChange={(e) => setNewOptionEmoji(e.target.value)} placeholder="Emoji" title="Emoji (optional)" className="h-9 text-center px-1" />
                                            </div>
                                            <div className="col-span-3">
                                                <RoleSelect guildId={guildId} value={newRoleId} onChange={setNewRoleId} placeholder="Select role..." className="h-9" />
                                            </div>
                                        </div>
                                        <Button onClick={addOption} size="sm" variant="outline" className="w-full rounded-full">
                                            Add Role to Dropdown
                                        </Button>
                                    </div>
                                )}
                            </div>
                        </div>
                    }
                    >
                    <div className="grid grid-cols-1 gap-4 rounded-2xl border border-white/[0.06] bg-card p-5 sm:p-6 mb-4">
                        <div>
                        <label className="mb-2 block text-sm font-medium text-foreground">Target Channel</label>
                        <ChannelSelect
                            guildId={guildId}
                            value={currentDraft.channel_id || ""}
                            onChange={(id) => updateDraft("channel_id", id)}
                            placeholder="Where should this menu go?"
                        />
                        </div>
                        {currentDraft.message_id && (
                          <div>
                            <label className="mb-2 block text-sm font-medium text-foreground">Linked Discord Message</label>
                            <div className="flex items-center gap-2 rounded-lg border border-green-500/20 bg-green-500/5 px-3 py-2">
                              <LinkIcon className="w-3.5 h-3.5 text-green-400 shrink-0" />
                              <span className="text-xs text-green-400 font-mono flex-1 truncate">ID: {currentDraft.message_id}</span>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={handleUpdateDiscord}
                                disabled={updating}
                                className="border-green-500/30 hover:bg-green-500/10 text-green-400 text-[11px] h-7 px-2 shrink-0"
                              >
                                <RefreshCwIcon className={`w-3 h-3 mr-1 ${updating ? 'animate-spin' : ''}`} />
                                {updating ? "Updating..." : "Update"}
                              </Button>
                              <button
                                onClick={() => updateDraft("message_id", undefined)}
                                className="text-muted-foreground hover:text-red-400 transition shrink-0"
                                title="Unlink message"
                              >
                                <XIcon className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                    </div>
                    </AdvancedEmbedEditor>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-white/10 py-24 text-center">
          <Sparkles className="h-10 w-10 text-slate-500" />
          <div>
            <p className="text-lg font-semibold text-white">No menu selected</p>
            <p className="mx-auto max-w-xs text-sm text-muted-foreground">Create a category to start your first role menu.</p>
          </div>
          <Button className="rounded-full" onClick={addCategory}><PlusIcon className="mr-2 h-4 w-4" /> New category</Button>
        </div>
      )}

      <PromptModal
        open={promptOpen}
        title={promptConfig.title}
        label={promptConfig.label}
        onConfirm={handlePromptConfirm}
        onCancel={() => setPromptOpen(false)}
      />

      {importModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="w-full max-w-lg mx-4 rounded-xl border border-border bg-[#15171c] p-6">
            <div className="flex items-center gap-3 mb-5">
              <div className="p-2 rounded-lg bg-yellow-500/10">
                <DownloadIcon className="w-5 h-5 text-yellow-400" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-white">Import from Discord</h2>
                <p className="text-xs text-muted-foreground">Paste a Discord message link to load an existing select menu</p>
              </div>
              <button onClick={() => setImportModalOpen(false)} className="ml-auto text-muted-foreground hover:text-white">
                <XIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="mb-3">
              <label className="mb-2 block text-sm font-medium text-foreground">Discord Message Link</label>
              <Input
                value={importLink}
                onChange={(e) => { setImportLink(e.target.value); setImportError(""); }}
                placeholder="https://discord.com/channels/1234/5678/9012"
                className="font-mono text-sm"
                onKeyDown={(e) => e.key === 'Enter' && handleImportFromDiscord()}
                autoFocus
              />
              <p className="text-[10px] text-muted-foreground mt-1.5">
                Right-click a message in Discord → <span className="text-discord-blurple font-medium">Copy Message Link</span> and paste it here.
              </p>
            </div>

            {importError && (
              <div className="mb-3 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                ⚠️ {importError}
              </div>
            )}

            <div className="flex gap-3 justify-end mt-4">
              <Button variant="outline" onClick={() => setImportModalOpen(false)}>Cancel</Button>
              <Button
                variant="discord"
                onClick={handleImportFromDiscord}
                disabled={importing || !importLink.trim()}
              >
                {importing ? "Importing..." : "Import Message"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
