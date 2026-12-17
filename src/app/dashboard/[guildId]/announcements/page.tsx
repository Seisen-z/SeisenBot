"use client";

import { useCallback, useEffect, useState, use } from "react";
import { Button } from "@/components/ui/button";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { ChannelSelect, RoleSelect } from "@/components/ui/discord-selects";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ImageUploader } from "@/components/ui/image-uploader";
import { AdvancedEmbedEditor } from "@/components/ui/embed-editor";
import { PageTitle, Panel, Tile, Chip, Segmented, UnderlineTabs, Board, Drawer, ViewSwitch, EmptyPanel, SwitchRow, CollapseSection } from "@/components/ui/kit";
import { useDebouncedAutoSave } from "@/hooks/use-debounced-auto-save";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  PlusIcon,
  LinkIcon,
  GlobeIcon,
  Trash2Icon,
  FolderIcon,
  EditIcon,
  CopyIcon,
  RotateCwIcon,
  SendIcon,
  FileTextIcon,
  SparklesIcon,
  ImageIcon,
  SmileIcon,
  MegaphoneIcon,
  CheckCircle2Icon,
  SaveIcon,
} from "lucide-react";
import { PromptModal } from "@/components/ui/prompt-modal";

const DEFAULT_CATEGORY = "General";
const PRESET_EMOJIS = ["🎉", "👍", "❤️", "🔥", "✅", "⭐", "🚀", "💡", "📌", "📢", "💬", "🎁", "🏆", "👏", "💯", "🙌", "❓", "❌"];

type AnnouncementButton = { label: string; url: string };

const WEBSITE_TAGS = ["Update", "New Script", "Patch", "Maintenance", "Announcement"] as const;
const WEBSITE_TAG_COLORS: Record<string, string> = {
  "Update":       "border-amber-500/60 bg-amber-500/20 text-amber-300",
  "New Script":   "border-emerald-500/60 bg-emerald-500/20 text-emerald-300",
  "Patch":        "border-yellow-500/60 bg-yellow-500/20 text-yellow-300",
  "Maintenance":  "border-violet-500/60 bg-violet-500/20 text-violet-300",
  "Announcement": "border-blue-500/60 bg-blue-500/20 text-blue-300",
};

type AnnouncementDraft = {
  name: string;
  category: string;
  post_type: "embed" | "plain";
  title: string;
  description: string;
  content: string;
  thumbnail_game_id: string;
  thumbnail_game_name: string;
  thumbnail_url: string;
  image_url: string;
  images: string[];
  footer: string;
  channel_id: string;
  ping_role_id: string;
  buttons: AnnouncementButton[];
  auto_reactions: string[];
  post_to_website: boolean;
  website_tag: string;
  last_posted_at?: string | null;
  last_message_id?: string | null;
  sort_order?: number;
  [key: string]: any;
};

const createEmptyDraft = (name: string = "New Announcement", category: string = DEFAULT_CATEGORY): AnnouncementDraft => ({
  name,
  category,
  post_type: "embed",
  title: "",
  description: "",
  content: "",
  thumbnail_game_id: "",
  thumbnail_game_name: "",
  thumbnail_url: "",
  image_url: "",
  images: [],
  footer: "",
  channel_id: "",
  ping_role_id: "",
  buttons: [],
  auto_reactions: [],
  post_to_website: false,
  website_tag: "Announcement",
  last_posted_at: null,
  last_message_id: null,
});

function normalizeDraft(key: string, input: any): AnnouncementDraft {
  let source = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  if (source.content && typeof source.content === "object" && !Array.isArray(source.content)) {
    source = { ...source.content, name: source.name || source.content.name };
  }
  const parts = key.split("/");
  const keyCategory = parts.length > 1 ? parts[0] : DEFAULT_CATEGORY;
  const keyName = parts.length > 1 ? parts.slice(1).join("/") : key;

  let auto_reactions: string[] = [];
  if (Array.isArray(source.auto_reactions)) {
    auto_reactions = source.auto_reactions.filter((r: any) => typeof r === "string" && r.trim());
  } else if (typeof source.auto_reactions === "string" && source.auto_reactions.trim()) {
    auto_reactions = source.auto_reactions.split(",").map((r: string) => r.trim()).filter(Boolean);
  }

  return {
    ...createEmptyDraft(keyName, keyCategory),
    ...source,
    name: typeof source.name === "string" && source.name.trim() ? source.name : keyName,
    category: typeof source.category === "string" && source.category.trim() ? source.category : keyCategory,
    post_type: source.post_type === "plain" ? "plain" : "embed",
    title: typeof source.title === "string" ? source.title : "",
    description: typeof source.description === "string" ? source.description : "",
    content: typeof source.content === "string" ? source.content : "",
    thumbnail_game_id: typeof source.thumbnail_game_id === "string" ? source.thumbnail_game_id : "",
    thumbnail_game_name: typeof source.thumbnail_game_name === "string" ? source.thumbnail_game_name : "",
    thumbnail_url: typeof source.thumbnail_url === "string" ? source.thumbnail_url : "",
    image_url: typeof source.image_url === "string" ? source.image_url : "",
    images: Array.isArray(source.images) ? source.images.filter((i: any) => typeof i === "string") : [],
    footer: typeof source.footer === "string" ? source.footer : "",
    channel_id: typeof source.channel_id === "string" ? source.channel_id : "",
    ping_role_id: typeof source.ping_role_id === "string" ? source.ping_role_id : "",
    buttons: Array.isArray(source.buttons)
      ? source.buttons
          .filter((b: any) => b && typeof b === "object")
          .map((b: any) => ({
            label: typeof b.label === "string" ? b.label : "",
            url: typeof b.url === "string" ? b.url : "",
          }))
          .slice(0, 5)
      : [],
    auto_reactions,
    post_to_website: typeof source.post_to_website === "boolean" ? source.post_to_website : false,
    website_tag: typeof source.website_tag === "string" && source.website_tag.trim() ? source.website_tag : "Announcement",
    last_posted_at: source.last_posted_at ? String(source.last_posted_at) : null,
    last_message_id: source.last_message_id ? String(source.last_message_id) : null,
  };
}

function parseDrafts(drafts: Record<string, AnnouncementDraft>) {
  const map: Record<string, string[]> = {};
  for (const key of Object.keys(drafts)) {
    const parts = key.split("/");
    const cat = parts.length > 1 ? parts[0] : DEFAULT_CATEGORY;
    if (!map[cat]) map[cat] = [];
    map[cat].push(key);
  }
  // Manual order (drag and drop, or "just published goes first"): lower sort_order comes first.
  // Drafts without an order keep their saved position after the ordered ones.
  for (const cat of Object.keys(map)) {
    const keys = map[cat];
    const pos = new Map(keys.map((k, i) => [k, i] as const));
    keys.sort((a, b) => {
      const oa = typeof drafts[a].sort_order === "number" ? drafts[a].sort_order : Number.POSITIVE_INFINITY;
      const ob = typeof drafts[b].sort_order === "number" ? drafts[b].sort_order : Number.POSITIVE_INFINITY;
      if (oa !== ob) return oa < ob ? -1 : 1;
      return pos.get(a)! - pos.get(b)!;
    });
  }
  return map;
}

export default function AnnouncementsPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = use(params);
  const { toast } = useToast();

  const [drafts, setDrafts] = useState<Record<string, AnnouncementDraft>>({});
  const [view, setView] = useState<"board" | "list">("board");
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>({});
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [posting, setPosting] = useState(false);

  const [promptState, setPromptState] = useState<{
    open: boolean;
    title: string;
    label?: string;
    defaultValue?: string;
    actionType: "new_draft" | "new_cat" | "rename_draft" | "delete_draft" | "duplicate_draft";
    targetKey?: string;
    targetCat?: string;
  }>({
    open: false,
    title: "",
    actionType: "new_draft",
  });

  // Load Announcements
  const loadDrafts = useCallback(async (signal?: AbortSignal) => {
    try {
      const raw = await fetchApi(`/guilds/${guildId}/announcements`, undefined, { signal });
      if (signal?.aborted) return;
      const rawMap = raw && typeof raw === "object" ? raw : {};
      const data: Record<string, AnnouncementDraft> = {};
      for (const [k, v] of Object.entries(rawMap)) {
        data[k] = normalizeDraft(k, v);
      }
      setDrafts(data);
      setInitialLoaded(true);
      const keys = Object.keys(data);
      if (keys.length > 0) {
        setActiveKey((prev) => (prev && data[prev] ? prev : null));
      }
    } catch (err) {
      if (signal?.aborted) return;
      toast("Failed to load announcement drafts", "error");
    }
  }, [guildId, toast]);

  useEffect(() => {
    setInitialLoaded(false);
    setDrafts({});
    const controller = new AbortController();
    loadDrafts(controller.signal);
    return () => controller.abort();
  }, [loadDrafts]);

  // Auto-Save callback
  const saveDrafts = useCallback(
    async (dataToSave: Record<string, AnnouncementDraft>) => {
      try {
        await fetchApi(`/guilds/${guildId}/announcements`, undefined, {
          method: "PUT",
          body: JSON.stringify(dataToSave),
        });
      } catch (err) {
        toast("Error auto-saving announcement configuration", "error");
        throw err;
      }
    },
    [guildId, toast]
  );

  const { isSaving, lastSaved, triggerSaveNow } = useDebouncedAutoSave({
    value: drafts,
    enabled: initialLoaded,
    contextKey: guildId,
    delay: 600,
    onSave: saveDrafts,
    onError: () => toast("Auto-save failed", "error"),
  });

  const updateActiveDraftField = (field: string, val: any) => {
    if (!activeKey) return;
    setDrafts((prev) => {
      const current = prev[activeKey] || {};
      return {
        ...prev,
        [activeKey]: {
          ...current,
          [field]: val,
        },
      };
    });
  };

  // Publish Announcement Now
  const handlePublishNow = async () => {
    if (!activeKey) return;
    const draft = drafts[activeKey];
    if (!draft || !draft.channel_id) {
      toast("Please select a target channel before publishing.", "error");
      return;
    }
    setPosting(true);
    try {
      const announcementPayload = {
        ...draft,
        name: activeKey,
        ping_role_id: draft.ping_role_id || null,
        auto_reactions: draft.auto_reactions || [],
      };

      const result = await fetchApi("/trigger/announcement", undefined, {
        method: "POST",
        body: JSON.stringify({
          guild_id: guildId,
          payload: announcementPayload,
        }),
      });
      toast("Announcement published successfully!", "success");
      if (result?.message_id || result?.last_posted_at) {
        setDrafts((prev) => {
          // Published announcements jump to the top of their column.
          const cat = activeKey.includes("/") ? activeKey.split("/")[0] : DEFAULT_CATEGORY;
          const orders = Object.entries(prev)
            .filter(([k]) => (k.includes("/") ? k.split("/")[0] : DEFAULT_CATEGORY) === cat)
            .map(([, d]) => (typeof d.sort_order === "number" ? d.sort_order : 0));
          const top = (orders.length ? Math.min(...orders) : 0) - 1;
          return {
            ...prev,
            [activeKey]: {
              ...prev[activeKey],
              last_message_id: result.message_id || prev[activeKey].last_message_id,
              last_posted_at: result.last_posted_at || new Date().toISOString(),
              sort_order: top,
            },
          };
        });
      }
    } catch (err: any) {
      toast(`Error publishing announcement: ${err.message}`, "error");
    } finally {
      setPosting(false);
    }
  };

  // Modal actions
  const handlePromptConfirm = async (inputVal: string) => {
    const trimmed = inputVal.trim();
    if (!trimmed) return;

    if (promptState.actionType === "new_draft") {
      const cat = promptState.targetCat || DEFAULT_CATEGORY;
      const key = `${cat}/${trimmed}`;
      if (drafts[key]) {
        toast("A draft with this name already exists in this category.", "error");
        return;
      }
      const newDraft = createEmptyDraft(trimmed, cat);
      const nextDrafts = { ...drafts, [key]: newDraft };
      setDrafts(nextDrafts);
      setActiveKey(key);
      try { await saveDrafts(nextDrafts); } catch { return; }
      toast(`Created draft "${trimmed}"`, "success");
    } else if (promptState.actionType === "new_cat") {
      const key = `${trimmed}/Welcome Announcement`;
      if (drafts[key]) {
        toast("Category already exists.", "error");
        return;
      }
      const newDraft = createEmptyDraft("Welcome Announcement", trimmed);
      const nextDrafts = { ...drafts, [key]: newDraft };
      setDrafts(nextDrafts);
      setActiveKey(key);
      try { await saveDrafts(nextDrafts); } catch { return; }
      toast(`Created category "${trimmed}"`, "success");
    } else if (promptState.actionType === "duplicate_draft" && promptState.targetKey) {
      const source = drafts[promptState.targetKey];
      if (!source) return;
      const cat = promptState.targetKey.split("/")[0] || DEFAULT_CATEGORY;
      const newKey = `${cat}/${trimmed}`;
      if (drafts[newKey]) {
        toast("A draft with this name already exists in this category.", "error");
        return;
      }
      const copy: AnnouncementDraft = {
        ...JSON.parse(JSON.stringify(source)),
        name: trimmed,
        category: cat,
        last_posted_at: null,
        last_message_id: null,
      };
      const nextDrafts = { ...drafts, [newKey]: copy };
      setDrafts(nextDrafts);
      setActiveKey(newKey);
      try { await saveDrafts(nextDrafts); } catch { return; }
      toast(`Duplicated as "${trimmed}"`, "success");
    } else if (promptState.actionType === "rename_draft" && promptState.targetKey) {
      const oldKey = promptState.targetKey;
      const cat = oldKey.split("/")[0] || DEFAULT_CATEGORY;
      const newKey = `${cat}/${trimmed}`;

      if (drafts[newKey] && newKey !== oldKey) {
        toast("A draft with this name already exists.", "error");
        return;
      }

      try {
        await fetchApi(`/guilds/${guildId}/announcements/${encodeURIComponent(oldKey)}/rename`, undefined, {
          method: "POST",
          body: JSON.stringify({ new_name: newKey }),
        });
        const nextDrafts = { ...drafts };
        const row = { ...nextDrafts[oldKey], name: trimmed };
        delete nextDrafts[oldKey];
        nextDrafts[newKey] = row;
        setDrafts(nextDrafts);
        if (activeKey === oldKey) setActiveKey(newKey);
        toast(`Renamed to "${trimmed}"`, "success");
      } catch (err) {
        toast("Error renaming draft", "error");
      }
    } else if (promptState.actionType === "delete_draft" && promptState.targetKey) {
      const keyToDelete = promptState.targetKey;
      const expectedName = drafts[keyToDelete]?.name || keyToDelete.split("/").slice(1).join("/") || keyToDelete;
      if (trimmed !== expectedName) {
        toast(`Type "${expectedName}" exactly to confirm deletion.`, "error");
        return;
      }
      try {
        await fetchApi(`/guilds/${guildId}/announcements/${encodeURIComponent(keyToDelete)}`, undefined, {
          method: "DELETE",
        });
        const nextDrafts = { ...drafts };
        delete nextDrafts[keyToDelete];
        setDrafts(nextDrafts);
        const keys = Object.keys(nextDrafts);
        if (activeKey === keyToDelete) {
          setActiveKey(null);
        }
        toast("Announcement draft deleted", "success");
      } catch (err) {
        toast("Error deleting draft", "error");
      }
    }
    setPromptState((prev) => ({ ...prev, open: false }));
  };

  const openDuplicate = (key: string) => {
    const base = key.split("/").slice(1).join("/") || key;
    const cat = key.split("/")[0] || DEFAULT_CATEGORY;
    let candidate = `${base} (Copy)`;
    let n = 2;
    while (drafts[`${cat}/${candidate}`]) candidate = `${base} (Copy ${n++})`;
    setPromptState({
      open: true,
      title: "Duplicate Announcement",
      label: "Name for the copy",
      defaultValue: candidate,
      targetKey: key,
      actionType: "duplicate_draft",
    });
  };

  const categories = parseDrafts(drafts);
  const activeDraft = activeKey ? drafts[activeKey] : null;
  const [tab, setTab] = useState<"message" | "delivery" | "extras">("message");

  const statusOf = (d: AnnouncementDraft) =>
    !d.channel_id ? { text: "Needs a channel", cls: "text-rose-400" }
    : d.last_posted_at ? { text: "Published", cls: "text-emerald-400" }
    : { text: "Draft", cls: "text-muted-foreground" };

  const openNew = (cat: string = DEFAULT_CATEGORY) =>
    setPromptState({ open: true, title: "New announcement", label: "Name", targetCat: cat, actionType: "new_draft" });

  const ImageList = () =>
    activeDraft && (activeDraft.image_url || (activeDraft.images && activeDraft.images.length > 0)) ? (
      <div className="space-y-2 rounded-lg border border-border p-3">
        <p className="flex items-center gap-1.5 text-xs font-medium text-foreground/85"><ImageIcon className="h-3.5 w-3.5" /> Attached images</p>
        {activeDraft.image_url && (
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="truncate font-mono">Main: {activeDraft.image_url}</span>
            <button className="text-rose-400 hover:underline" onClick={() => updateActiveDraftField("image_url", "")}>Remove</button>
          </div>
        )}
        {(activeDraft.images || []).map((imgUrl, idx) => (
          <div key={idx} className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="truncate font-mono">#{idx + 1}: {imgUrl}</span>
            <button
              className="text-rose-400 hover:underline"
              onClick={() => updateActiveDraftField("images", (activeDraft.images || []).filter((_, i) => i !== idx))}
            >
              Remove
            </button>
          </div>
        ))}
      </div>
    ) : null;

  const reorderColumn = (_columnId: string, orderedKeys: string[]) => {
    setDrafts((prev) => {
      const next = { ...prev };
      orderedKeys.forEach((k, i) => { if (next[k]) next[k] = { ...next[k], sort_order: i }; });
      return next;
    });
  };

  const boardColumns = Object.entries(categories).map(([categoryName, draftKeys]) => ({
    id: categoryName,
    title: categoryName,
    onAdd: () => openNew(categoryName),
    addLabel: "New announcement",
    cards: draftKeys.map((key) => {
      const d = drafts[key];
      const name = key.split("/").slice(1).join("/") || key;
      return {
        id: key,
        title: name,
        preview: (d.title || d.content || d.description || "").trim() || "Empty",
        status: !d.channel_id ? { tone: "danger" as const, label: "Needs channel" } : d.last_posted_at ? { tone: "success" as const, label: "Published" } : { tone: "off" as const, label: "Draft" },
        chips: [d.post_type === "plain" ? "Plain text" : "Embed", ...(d.post_to_website ? ["Website"] : [])],
        footer: d.last_posted_at ? `Published ${new Date(d.last_posted_at).toLocaleDateString()}` : "Not published yet",
        menu: [
          { label: "Duplicate", onClick: () => openDuplicate(key) },
          { label: "Rename", onClick: () => setPromptState({ open: true, title: "Rename", label: "New name", defaultValue: name, targetKey: key, actionType: "rename_draft" }) },
          { label: "Delete", danger: true, onClick: () => setPromptState({ open: true, title: "Delete announcement", label: `Type "${name}" to confirm:`, defaultValue: "", targetKey: key, actionType: "delete_draft" }) },
        ],
      };
    }),
  }));

  return (
    <div className="space-y-6 pb-12">
      <PageTitle
        icon={MegaphoneIcon}
        title="Announcements"
        description="Write once, publish whenever. Duplicate any announcement to reuse it."
        actions={
          <Button size="sm" className="rounded-full" onClick={() => openNew()}>
            <PlusIcon className="h-3.5 w-3.5" /> New announcement
          </Button>
        }
      />

      <ViewSwitch value={view} onChange={setView}>
        <span className="text-xs text-muted-foreground">{Object.keys(drafts).length} announcements · {Object.values(drafts).filter((d) => d.last_posted_at).length} published</span>
      </ViewSwitch>

      {!initialLoaded ? (
        <p className="text-sm text-muted-foreground">Loading...</p>
      ) : Object.keys(categories).length === 0 ? (
        <EmptyPanel icon={MegaphoneIcon} title="No announcements yet" description="Write one and publish it to a channel." action={<Button size="sm" className="rounded-full" onClick={() => openNew()}><PlusIcon className="h-3.5 w-3.5" /> New announcement</Button>} />
      ) : (
        <Board
          columns={boardColumns}
          view={view}
          onReorder={reorderColumn}
          onOpen={(id) => { setActiveKey(id); setTab("message"); }}
          onAddColumn={() => setPromptState({ open: true, title: "New category", label: "Category name", actionType: "new_cat" })}
        />
      )}

      <Drawer
        open={!!activeDraft}
        onClose={() => setActiveKey(null)}
        title={activeDraft?.name || ""}
        badge={activeDraft && (!activeDraft.channel_id ? <Chip tone="danger" dot>Needs a channel</Chip> : activeDraft.last_posted_at ? <Chip tone="success" dot>Published</Chip> : <Chip dot>Draft</Chip>)}
        subtitle={activeDraft && (<>Last published {activeDraft.last_posted_at ? <span className="text-slate-200">{new Date(activeDraft.last_posted_at).toLocaleString()}</span> : "never"}</>)}
        actions={activeDraft && activeKey && (
                  <div className="flex items-center gap-2">
                    <span className="mr-1 text-xs text-muted-foreground">{isSaving ? "Saving..." : lastSaved ? "Saved" : ""}</span>
                    <Button variant="outline" size="sm" className="rounded-full" onClick={() => openDuplicate(activeKey)}>
                      <CopyIcon className="h-3.5 w-3.5" /> Duplicate
                    </Button>
                    <Button size="sm" className="rounded-full" disabled={posting || !activeDraft.channel_id} onClick={handlePublishNow}
                      title={!activeDraft.channel_id ? "Choose a channel in the Delivery tab first" : undefined}>
                      {posting ? <RotateCwIcon className="h-3.5 w-3.5 animate-spin" /> : <SendIcon className="h-3.5 w-3.5" />}
                      {posting ? "Publishing..." : "Publish"}
                    </Button>
                  </div>
        )}
      >
        {activeDraft && activeKey && (
          <div className="space-y-6">

              {(
                <Panel
                  title="Message"
                  description="Send a rich embed card or plain text."
                  actions={
                    <Segmented
                      value={activeDraft.post_type}
                      onChange={(v) => updateActiveDraftField("post_type", v)}
                      options={[
                        { value: "embed", label: "Embed card", icon: SparklesIcon },
                        { value: "plain", label: "Plain text", icon: FileTextIcon },
                      ]}
                    />
                  }
                >
                  {activeDraft.post_type === "plain" ? (
                    <div className="space-y-5">
                      <Textarea
                        rows={14}
                        placeholder="Type your announcement..."
                        className="min-h-[260px] resize-y font-mono text-[13px]"
                        value={activeDraft.content || ""}
                        onChange={(e) => updateActiveDraftField("content", e.target.value)}
                      />
                      <ImageUploader
                        onApplyImage={(url) => updateActiveDraftField("image_url", url)}
                        onAddMultiImage={(url) => updateActiveDraftField("images", [...(activeDraft.images || []), url])}
                      />
                      <ImageList />
                    </div>
                  ) : (
                    <AdvancedEmbedEditor
                      config={{
                        content: activeDraft.content,
                        title: activeDraft.title,
                        description: activeDraft.description,
                        color: activeDraft.color ?? "#f47fff",
                        thumbnail_game_id: activeDraft.thumbnail_game_id,
                        thumbnail_game_name: activeDraft.thumbnail_game_name,
                        thumbnail_url: activeDraft.thumbnail_url,
                        image_url: activeDraft.image_url,
                        images: activeDraft.images,
                        footer: activeDraft.footer,
                      }}
                      onChange={(k, val) => updateActiveDraftField(k, val)}
                    />
                  )}
                </Panel>
              )}

              {(
                <CollapseSection icon={SendIcon} title="Delivery" hint={activeDraft.channel_id ? "Channel selected" : "Choose a channel to publish"} defaultOpen>
                  <div className="grid gap-5 md:grid-cols-2">
                    <div>
                      <label className="mb-2 block text-sm font-medium text-foreground">Channel <span className="text-rose-400">*</span></label>
                      <ChannelSelect guildId={guildId} value={activeDraft.channel_id} onChange={(val) => updateActiveDraftField("channel_id", val)} />
                    </div>
                    <div>
                      <label className="mb-2 block text-sm font-medium text-foreground">Ping a role <span className="font-normal text-muted-foreground">(optional)</span></label>
                      <RoleSelect guildId={guildId} value={activeDraft.ping_role_id} onChange={(val) => updateActiveDraftField("ping_role_id", val)} />
                    </div>
                  </div>
                  <Tile className="mt-5 text-sm text-muted-foreground">
                    Last published: <span className="text-slate-200">{activeDraft.last_posted_at ? new Date(activeDraft.last_posted_at).toLocaleString() : "never"}</span>
                    {activeDraft.last_message_id && <> · message <span className="font-mono text-xs">{activeDraft.last_message_id}</span></>}
                  </Tile>
                </CollapseSection>
              )}

              {(
                <div className="space-y-3">
                  <CollapseSection icon={LinkIcon} title="Link buttons" hint={`${(activeDraft.buttons || []).length} of 5, embed only`}>
                    <div className="space-y-3">
                      {(activeDraft.buttons || []).map((btn, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <Input placeholder="Label" value={btn.label || ""} className="flex-1"
                            onChange={(e) => { const n = [...(activeDraft.buttons || [])]; n[idx] = { ...n[idx], label: e.target.value }; updateActiveDraftField("buttons", n); }} />
                          <Input placeholder="https://..." value={btn.url || ""} className="flex-[2]"
                            onChange={(e) => { const n = [...(activeDraft.buttons || [])]; n[idx] = { ...n[idx], url: e.target.value }; updateActiveDraftField("buttons", n); }} />
                          <Button size="icon" variant="ghost" className="text-rose-400 hover:text-rose-300"
                            onClick={() => updateActiveDraftField("buttons", (activeDraft.buttons || []).filter((_, i) => i !== idx))}>
                            <Trash2Icon className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                      {(activeDraft.buttons || []).length < 5 && (
                        <Button variant="outline" size="sm" className="rounded-full"
                          onClick={() => updateActiveDraftField("buttons", [...(activeDraft.buttons || []), { label: "Learn more", url: "https://" }])}>
                          <PlusIcon className="h-3.5 w-3.5" /> Add button
                        </Button>
                      )}
                    </div>
                  </CollapseSection>

                  <CollapseSection icon={SmileIcon} title="Auto-reactions" hint={activeDraft.auto_reactions.length > 0 ? `Reacting with ${activeDraft.auto_reactions.join(" ")}` : "Emojis the bot adds to the post"}>
                    <div className="flex flex-wrap gap-2">
                      {PRESET_EMOJIS.map((emoji) => {
                        const on = (activeDraft.auto_reactions || []).includes(emoji);
                        return (
                          <button key={emoji} type="button"
                            className={`flex h-10 w-10 items-center justify-center rounded-xl text-lg transition-colors ${on ? "bg-white/[0.16] ring-1 ring-white/40" : "bg-white/[0.045] hover:bg-white/[0.09]"}`}
                            onClick={() => {
                              const cur = activeDraft.auto_reactions || [];
                              updateActiveDraftField("auto_reactions", on ? cur.filter((e) => e !== emoji) : [...cur, emoji]);
                            }}>
                            {emoji}
                          </button>
                        );
                      })}
                    </div>
                    <Input className="mt-4 max-w-xs" placeholder="Custom emoji, then Enter"
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && e.currentTarget.value.trim()) {
                          e.preventDefault();
                          const custom = e.currentTarget.value.trim();
                          const cur = activeDraft.auto_reactions || [];
                          if (!cur.includes(custom)) updateActiveDraftField("auto_reactions", [...cur, custom]);
                          e.currentTarget.value = "";
                        }
                      }} />
                  </CollapseSection>

                  <CollapseSection icon={GlobeIcon} title="Website" hint={activeDraft.post_to_website ? `Posting as ${activeDraft.website_tag}` : "Off"}>
                    <SwitchRow
                      title="Also post to the Seisen website"
                      description="Shows up as an update on seisen.vercel.app/updates"
                      checked={!!activeDraft.post_to_website}
                      onChange={(v) => updateActiveDraftField("post_to_website", v)}
                    />
                    {activeDraft.post_to_website && (
                      <div className="mt-4">
                        <Segmented
                          value={activeDraft.website_tag}
                          onChange={(v) => updateActiveDraftField("website_tag", v)}
                          options={WEBSITE_TAGS.map((tag) => ({ value: tag, label: tag }))}
                          className="flex-wrap"
                        />
                      </div>
                    )}
                  </CollapseSection>

                  <div className="flex justify-end">
                    <Button variant="ghost" size="sm" className="text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
                      onClick={() => setPromptState({ open: true, title: "Delete announcement", label: `Type "${activeDraft.name}" to confirm:`, defaultValue: "", targetKey: activeKey, actionType: "delete_draft" })}>
                      <Trash2Icon className="h-3.5 w-3.5" /> Delete this announcement
                    </Button>
                  </div>
                </div>
              )}
          </div>
        )}
      </Drawer>

      <PromptModal
        open={promptState.open}
        title={promptState.title}
        label={promptState.label}
        defaultValue={promptState.defaultValue || ""}
        onConfirm={handlePromptConfirm}
        onCancel={() => setPromptState((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
