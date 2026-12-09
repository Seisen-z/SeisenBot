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
import { PageTitle, Panel, Tile, Chip, Segmented, Board, Drawer, ViewSwitch, EmptyPanel } from "@/components/ui/kit";
import { useDebouncedAutoSave } from "@/hooks/use-debounced-auto-save";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  PlusIcon,
  Trash2Icon,
  FolderIcon,
  EditIcon,
  RotateCwIcon,
  ClockIcon,
  SendIcon,
  PauseIcon,
  PlayIcon,
  FileTextIcon,
  SparklesIcon,
  ImageIcon,
  CheckCircle2Icon,
  SaveIcon,
} from "lucide-react";
import { PromptModal } from "@/components/ui/prompt-modal";

const DEFAULT_CATEGORY = "General";

type AutoPostButton = { label: string; url: string };

type AutoPostConfig = {
  name: string;
  category: string;
  channel_id: string;
  enabled: boolean;
  interval_minutes: number;
  post_type: "embed" | "plain";
  title: string;
  description: string;
  content: string;
  thumbnail_url: string;
  image_url: string;
  images: string[];
  footer: string;
  ping_role_id: string;
  buttons: AutoPostButton[];
  last_posted_at?: string | null;
  last_message_id?: string | null;
  [key: string]: any;
};

const createEmptyPost = (name: string = "New Auto-Post", category: string = DEFAULT_CATEGORY): AutoPostConfig => ({
  name,
  category,
  channel_id: "",
  enabled: true,
  interval_minutes: 60,
  post_type: "embed",
  title: "",
  description: "",
  content: "",
  thumbnail_url: "",
  image_url: "",
  images: [],
  footer: "",
  ping_role_id: "",
  buttons: [],
  last_posted_at: null,
  last_message_id: null,
});

function normalizePost(key: string, input: any): AutoPostConfig {
  let source = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  if (source.content && typeof source.content === "object" && !Array.isArray(source.content)) {
    source = { ...source.content, name: source.name || source.content.name };
  }
  const parts = key.split("/");
  const keyCategory = parts.length > 1 ? parts[0] : DEFAULT_CATEGORY;
  const keyName = parts.length > 1 ? parts.slice(1).join("/") : key;

  return {
    ...createEmptyPost(keyName, keyCategory),
    ...source,
    name: typeof source.name === "string" && source.name.trim() ? source.name : keyName,
    category: typeof source.category === "string" && source.category.trim() ? source.category : keyCategory,
    channel_id: typeof source.channel_id === "string" ? source.channel_id : "",
    enabled: typeof source.enabled === "boolean" ? source.enabled : true,
    interval_minutes: typeof source.interval_minutes === "number" && source.interval_minutes > 0 ? source.interval_minutes : 60,
    post_type: source.post_type === "plain" ? "plain" : "embed",
    title: typeof source.title === "string" ? source.title : "",
    description: typeof source.description === "string" ? source.description : "",
    content: typeof source.content === "string" ? source.content : "",
    thumbnail_url: typeof source.thumbnail_url === "string" ? source.thumbnail_url : "",
    image_url: typeof source.image_url === "string" ? source.image_url : "",
    images: Array.isArray(source.images) ? source.images.filter((i: any) => typeof i === "string") : [],
    footer: typeof source.footer === "string" ? source.footer : "",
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
    last_posted_at: source.last_posted_at ? String(source.last_posted_at) : null,
    last_message_id: source.last_message_id ? String(source.last_message_id) : null,
  };
}

function parsePosts(posts: Record<string, AutoPostConfig>) {
  const map: Record<string, string[]> = {};
  for (const key of Object.keys(posts)) {
    const parts = key.split("/");
    const cat = parts.length > 1 ? parts[0] : DEFAULT_CATEGORY;
    if (!map[cat]) map[cat] = [];
    map[cat].push(key);
  }
  return map;
}

export default function AutoPostPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = use(params);
  const { toast } = useToast();

  const [posts, setPosts] = useState<Record<string, AutoPostConfig>>({});
  const [view, setView] = useState<"board" | "list">("board");
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>({});
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [postingNow, setPostingNow] = useState(false);

  const [promptState, setPromptState] = useState<{
    open: boolean;
    title: string;
    label?: string;
    defaultValue?: string;
    actionType: "new_post" | "new_cat" | "rename_post" | "delete_post";
    targetKey?: string;
    targetCat?: string;
  }>({
    open: false,
    title: "",
    actionType: "new_post",
  });

  // Load Auto-Posts
  // Load Auto-Posts
  const loadPosts = useCallback(async (signal?: AbortSignal) => {
    try {
      const raw = await fetchApi(`/guilds/${guildId}/auto_posts`, undefined, { signal });
      if (signal?.aborted) return;
      const data = raw || {};
      setPosts(data);
      setInitialLoaded(true);
      const keys = Object.keys(data);
      if (keys.length > 0) {
        setActiveKey((prev) => (prev && data[prev] ? prev : null));
      }
    } catch (err) {
      if (signal?.aborted) return;
      toast("Failed to load auto-posts", "error");
    }
  }, [guildId, toast]);

  useEffect(() => {
    setInitialLoaded(false);
    setPosts({});
    const controller = new AbortController();
    loadPosts(controller.signal);
    return () => controller.abort();
  }, [loadPosts]);

  // Auto-Save callback
  const savePosts = useCallback(
    async (dataToSave: Record<string, AutoPostConfig>) => {
      try {
        await fetchApi(`/guilds/${guildId}/auto_posts`, undefined, {
          method: "PUT",
          body: JSON.stringify(dataToSave),
        });
      } catch (err) {
        toast("Error auto-saving auto-post configuration", "error");
        throw err;
      }
    },
    [guildId, toast]
  );

  const { isSaving, lastSaved, triggerSaveNow } = useDebouncedAutoSave({
    value: posts,
    enabled: initialLoaded,
    contextKey: guildId,
    delay: 600,
    onSave: savePosts,
    onError: () => toast("Auto-save failed", "error"),
  });

  const updateActivePostField = (field: string, val: any) => {
    if (!activeKey) return;
    setPosts((prev) => {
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

  // Immediate Post Now
  const handlePostNow = async () => {
    if (!activeKey) return;
    const post = posts[activeKey];
    if (!post || !post.channel_id) {
      toast("Please select a target channel before posting.", "error");
      return;
    }
    setPostingNow(true);
    try {
      const result = await fetchApi(
        `/guilds/${guildId}/auto_posts/${encodeURIComponent(activeKey)}/post_now`,
        undefined,
        {
          method: "POST",
          body: JSON.stringify(post),
        }
      );
      toast("Message posted successfully!", "success");
      if (result.message_id || result.last_posted_at) {
        setPosts((prev) => ({
          ...prev,
          [activeKey]: {
            ...prev[activeKey],
            last_message_id: result.message_id || prev[activeKey].last_message_id,
            last_posted_at: result.last_posted_at || new Date().toISOString(),
          },
        }));
      }
    } catch (err: any) {
      toast(`Error posting message: ${err.message}`, "error");
    } finally {
      setPostingNow(false);
    }
  };

  // Modal actions
  const handlePromptConfirm = async (inputVal: string) => {
    const trimmed = inputVal.trim();
    if (!trimmed) return;

    if (promptState.actionType === "new_post") {
      const cat = promptState.targetCat || DEFAULT_CATEGORY;
      const key = `${cat}/${trimmed}`;
      if (posts[key]) {
        toast("A post with this name already exists in this category.", "error");
        return;
      }
      const newPost = createEmptyPost(trimmed, cat);
      const nextPosts = { ...posts, [key]: newPost };
      setPosts(nextPosts);
      setActiveKey(key);
      try { await savePosts(nextPosts); } catch { return; }
      toast(`Created auto-post "${trimmed}"`, "success");
    } else if (promptState.actionType === "new_cat") {
      const key = `${trimmed}/New Auto-Post`;
      if (posts[key]) {
        toast("Category already exists.", "error");
        return;
      }
      const newPost = createEmptyPost("New Auto-Post", trimmed);
      const nextPosts = { ...posts, [key]: newPost };
      setPosts(nextPosts);
      setActiveKey(key);
      try { await savePosts(nextPosts); } catch { return; }
      toast(`Created category "${trimmed}"`, "success");
    } else if (promptState.actionType === "rename_post" && promptState.targetKey) {
      const oldKey = promptState.targetKey;
      const cat = oldKey.split("/")[0] || DEFAULT_CATEGORY;
      const newKey = `${cat}/${trimmed}`;

      if (posts[newKey] && newKey !== oldKey) {
        toast("A post with this name already exists.", "error");
        return;
      }

      try {
        await fetchApi(`/guilds/${guildId}/auto_posts/${encodeURIComponent(oldKey)}/rename`, undefined, {
          method: "POST",
          body: JSON.stringify({ new_name: newKey }),
        });
        const nextPosts = { ...posts };
        const row = nextPosts[oldKey];
        delete nextPosts[oldKey];
        row.name = trimmed;
        nextPosts[newKey] = row;
        setPosts(nextPosts);
        if (activeKey === oldKey) setActiveKey(newKey);
        toast(`Renamed to "${trimmed}"`, "success");
      } catch (err) {
        toast("Error renaming auto-post", "error");
      }
    } else if (promptState.actionType === "delete_post" && promptState.targetKey) {
      const keyToDelete = promptState.targetKey;
      try {
        await fetchApi(`/guilds/${guildId}/auto_posts/${encodeURIComponent(keyToDelete)}`, undefined, {
          method: "DELETE",
        });
        const nextPosts = { ...posts };
        delete nextPosts[keyToDelete];
        setPosts(nextPosts);
        const keys = Object.keys(nextPosts);
        if (activeKey === keyToDelete) {
          setActiveKey(null);
        }
        toast("Auto-post deleted", "success");
      } catch (err) {
        toast("Error deleting auto-post", "error");
      }
    }
    setPromptState((prev) => ({ ...prev, open: false }));
  };

  const categories = parsePosts(posts);
  const activePost = activeKey ? posts[activeKey] : null;

  const formatInterval = (minutes: number) => {
    if (minutes === 60) return "1 Hour";
    if (minutes === 600) return "10 Hours";
    if (minutes === 1440) return "24 Hours";
    if (minutes % 60 === 0) return `${minutes / 60} Hours`;
    return `${minutes} Minutes`;
  };

  const boardColumns = Object.entries(categories).map(([categoryName, postKeys]) => ({
    id: categoryName,
    title: categoryName,
    onAdd: () => promptNewPost(categoryName),
    addLabel: "New auto-post",
    cards: postKeys.map((key) => {
      const post = posts[key];
      const name = key.split("/")[1] || key;
      return {
        id: key,
        title: name,
        preview: (post?.title || post?.content || post?.description || "").trim() || "Empty message",
        status: !post?.channel_id ? { tone: "danger" as const, label: "Needs channel" } : post?.enabled ? { tone: "success" as const, label: "Active" } : { tone: "warning" as const, label: "Paused" },
        chips: [`Every ${formatInterval(post?.interval_minutes || 60)}`, post?.post_type === "plain" ? "Plain text" : "Embed"],
        footer: post?.last_posted_at ? `Last posted ${new Date(post.last_posted_at).toLocaleString()}` : "Never posted",
        menu: [
          { label: "Rename", onClick: () => setPromptState({ open: true, title: "Rename Post", label: "New Name", defaultValue: name, targetKey: key, actionType: "rename_post" }) },
          { label: "Delete", danger: true, onClick: () => setPromptState({ open: true, title: "Delete Post", label: `Type "${name}" to confirm deletion:`, defaultValue: name, targetKey: key, actionType: "delete_post" }) },
        ],
      };
    }),
  }));

  const promptNewPost = (cat: string) =>
    setPromptState({ open: true, title: cat === DEFAULT_CATEGORY ? "Create Auto-Post" : `Add Post to ${cat}`, label: "Post Title", targetCat: cat, actionType: "new_post" });

  const status = activePost
    ? !activePost.channel_id
      ? { tone: "danger" as const, text: "Needs channel" }
      : !activePost.enabled
      ? { tone: "warning" as const, text: "Paused" }
      : { tone: "success" as const, text: "Active" }
    : null;

  return (
    <div className="space-y-6 pb-12">
      <PageTitle
        icon={RotateCwIcon}
        title="Auto-Post"
        description="Scheduled messages that repost on an interval and remove the previous one."
        actions={
          <Button size="sm" className="rounded-full" onClick={() => promptNewPost(DEFAULT_CATEGORY)}>
            <PlusIcon className="h-3.5 w-3.5" /> New auto-post
          </Button>
        }
      />

      <ViewSwitch value={view} onChange={setView}>
        <span className="text-xs text-muted-foreground">{Object.values(posts).length} schedules · {Object.values(posts).filter((p) => p.enabled && p.channel_id).length} active</span>
      </ViewSwitch>

      {initialLoaded === false ? null : Object.keys(categories).length === 0 ? (
        <EmptyPanel icon={RotateCwIcon} title="No auto-posts yet" description="Create your first schedule." action={<Button size="sm" className="rounded-full" onClick={() => promptNewPost(DEFAULT_CATEGORY)}><PlusIcon className="h-3.5 w-3.5" /> New auto-post</Button>} />
      ) : (
        <Board
          columns={boardColumns}
          view={view}
          onOpen={(id) => setActiveKey(id)}
          onAddColumn={() => setPromptState({ open: true, title: "Create Category", label: "Category Name", actionType: "new_cat" })}
        />
      )}

      <Drawer
        open={!!activePost}
        onClose={() => setActiveKey(null)}
        title={activePost?.name || ""}
        badge={activePost && (<>
          <Chip>{activePost.category}</Chip>
          {status && <Chip tone={status.tone} dot>{status.text}</Chip>}
        </>)}
        subtitle={activePost && (<>Last posted {activePost.last_posted_at ? <span className="text-slate-200">{new Date(activePost.last_posted_at).toLocaleString()}</span> : "never"}{activePost.last_message_id && <> · <span className="font-mono text-xs">{activePost.last_message_id}</span></>}</>)}
        actions={activePost && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mr-1 text-xs text-muted-foreground">
                      {isSaving ? "Saving..." : lastSaved ? "Auto-saved" : "Ready"}
                    </span>
                    <Button
                      size="sm"
                      className="rounded-full"
                      disabled={isSaving}
                      onClick={async () => {
                        try {
                          await triggerSaveNow();
                          toast("Saved changes successfully!", "success");
                        } catch (err: any) {
                          toast(`Save failed: ${err.message || err}`, "error");
                        }
                      }}
                    >
                      {isSaving ? <RotateCwIcon className="h-3.5 w-3.5 animate-spin" /> : <SaveIcon className="h-3.5 w-3.5" />}
                      {isSaving ? "Saving..." : "Save"}
                    </Button>
                    <Button
                      size="sm"
                      variant={activePost.enabled ? "warning" : "success"}
                      className="rounded-full"
                      onClick={() => updateActivePostField("enabled", !activePost.enabled)}
                    >
                      {activePost.enabled ? <><PauseIcon className="h-3.5 w-3.5" /> Pause</> : <><PlayIcon className="h-3.5 w-3.5" /> Enable</>}
                    </Button>
                    <Button size="sm" variant="secondary" className="rounded-full" disabled={postingNow || !activePost.channel_id} onClick={handlePostNow}>
                      {postingNow ? <RotateCwIcon className="h-3.5 w-3.5 animate-spin" /> : <SendIcon className="h-3.5 w-3.5" />}
                      {postingNow ? "Posting..." : "Post now"}
                    </Button>
                  </div>

        )}
      >
        {activePost && (
          <div className="space-y-6">
            <Panel>
                <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-foreground">Target channel <span className="text-rose-400">*</span></label>
                    <ChannelSelect guildId={guildId} value={activePost.channel_id} onChange={(val) => updateActivePostField("channel_id", val)} />
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-medium text-foreground">Mention role <span className="font-normal text-muted-foreground">(optional)</span></label>
                    <RoleSelect guildId={guildId} value={activePost.ping_role_id} onChange={(val) => updateActivePostField("ping_role_id", val)} />
                  </div>
                </div>

                <Tile className="mt-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-2 text-sm font-medium text-white"><ClockIcon className="h-4 w-4 text-muted-foreground" /> Repost interval</p>
                    <Chip>Every {formatInterval(activePost.interval_minutes)}</Chip>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <Segmented
                      value={activePost.interval_minutes}
                      onChange={(v) => updateActivePostField("interval_minutes", v)}
                      options={[
                        { value: 60, label: "1 hour" },
                        { value: 600, label: "10 hours" },
                        { value: 1440, label: "24 hours" },
                      ]}
                    />
                    <span className="text-sm text-muted-foreground">or custom</span>
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min={1}
                        className="h-9 w-28"
                        value={activePost.interval_minutes || 60}
                        onChange={(e) => updateActivePostField("interval_minutes", Math.max(1, parseInt(e.target.value) || 60))}
                      />
                      <span className="text-sm text-muted-foreground">minutes</span>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">The bot deletes the previous post and sends a fresh message. Minimum 1 minute.</p>
                </Tile>
            </Panel>

              <Panel
                title="Message"
                description="Send plain text or a rich Discord embed."
                actions={
                  <Segmented
                    value={activePost.post_type}
                    onChange={(v) => updateActivePostField("post_type", v)}
                    options={[
                      { value: "plain", label: "Plain text", icon: FileTextIcon },
                      { value: "embed", label: "Rich embed", icon: SparklesIcon },
                    ]}
                  />
                }
              >
                {activePost.post_type === "plain" ? (
                  <div className="space-y-5">
                    <div>
                      <label className="mb-2 block text-sm font-medium text-foreground">Message body <span className="text-rose-400">*</span></label>
                      <Textarea
                        rows={12}
                        placeholder="Type your message... (supports multiline formatting, custom emojis, URLs and role mentions)"
                        className="min-h-[240px] resize-y font-mono text-[13px]"
                        value={activePost.content || ""}
                        onChange={(e) => updateActivePostField("content", e.target.value)}
                      />
                      <p className="mt-2 text-xs text-muted-foreground">Sent directly, without an embed box around it.</p>
                    </div>

                    <ImageUploader
                      onApplyImage={(url) => updateActivePostField("image_url", url)}
                      onAddMultiImage={(url) => updateActivePostField("images", [...(activePost.images || []), url])}
                    />

                    {(activePost.image_url || (activePost.images && activePost.images.length > 0)) && (
                      <Tile className="space-y-2">
                        <p className="flex items-center gap-2 text-sm font-medium text-white"><ImageIcon className="h-4 w-4 text-muted-foreground" /> Attached images</p>
                        {activePost.image_url && (
                          <div className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.04] px-3 py-2 text-xs">
                            <span className="truncate font-mono text-muted-foreground">Main: {activePost.image_url}</span>
                            <Button size="sm" variant="ghost" className="h-7 text-rose-400 hover:text-rose-300" onClick={() => updateActivePostField("image_url", "")}>Remove</Button>
                          </div>
                        )}
                        {(activePost.images || []).map((imgUrl, idx) => (
                          <div key={idx} className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.04] px-3 py-2 text-xs">
                            <span className="truncate font-mono text-muted-foreground">#{idx + 1}: {imgUrl}</span>
                            <Button size="sm" variant="ghost" className="h-7 text-rose-400 hover:text-rose-300"
                              onClick={() => {
                                const nextImgs = [...(activePost.images || [])];
                                nextImgs.splice(idx, 1);
                                updateActivePostField("images", nextImgs);
                              }}>
                              Remove
                            </Button>
                          </div>
                        ))}
                      </Tile>
                    )}
                  </div>
                ) : (
                  <AdvancedEmbedEditor
                    config={{
                      content: activePost.content,
                      title: activePost.title,
                      description: activePost.description,
                      color: activePost.color ?? "#3b82f6",
                      thumbnail_url: activePost.thumbnail_url,
                      image_url: activePost.image_url,
                      images: activePost.images,
                      footer: activePost.footer,
                    }}
                    onChange={(k, val) => updateActivePostField(k, val)}
                    bottomChildren={
                      <div className="space-y-5 pt-4">
                        <div className="flex flex-col gap-3">
                          <label className="text-sm font-medium text-foreground">Link buttons <span className="font-normal text-muted-foreground">(up to 5)</span></label>
                          {(activePost.buttons || []).map((btn, idx) => (
                            <div key={idx} className="flex items-center gap-2">
                              <Input
                                placeholder="Button label"
                                value={btn.label || ""}
                                onChange={(e) => {
                                  const nextButtons = [...(activePost.buttons || [])];
                                  nextButtons[idx] = { ...nextButtons[idx], label: e.target.value };
                                  updateActivePostField("buttons", nextButtons);
                                }}
                                className="flex-1"
                              />
                              <Input
                                placeholder="https://..."
                                value={btn.url || ""}
                                onChange={(e) => {
                                  const nextButtons = [...(activePost.buttons || [])];
                                  nextButtons[idx] = { ...nextButtons[idx], url: e.target.value };
                                  updateActivePostField("buttons", nextButtons);
                                }}
                                className="flex-[2]"
                              />
                              <Button size="icon" variant="ghost" className="text-rose-400 hover:text-rose-300" onClick={() => updateActivePostField("buttons", (activePost.buttons || []).filter((_, i) => i !== idx))}>
                                <Trash2Icon className="h-4 w-4" />
                              </Button>
                            </div>
                          ))}
                          {(activePost.buttons || []).length < 5 && (
                            <Button variant="outline" size="sm" className="w-fit rounded-full" onClick={() => updateActivePostField("buttons", [...(activePost.buttons || []), { label: "Learn More", url: "https://" }])}>
                              <PlusIcon className="h-3.5 w-3.5" /> Add link button
                            </Button>
                          )}
                        </div>
                      </div>
                    }
                  />
                )}
              </Panel>

              <div className="flex justify-end">
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
                  onClick={() =>
                    setPromptState({ open: true, title: "Delete Auto-Post", label: `Type "${activePost.name}" to confirm deletion:`, defaultValue: activePost.name, targetKey: activeKey || undefined, actionType: "delete_post" })
                  }
                >
                  <Trash2Icon className="h-3.5 w-3.5" /> Delete auto-post
                </Button>
              </div>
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
