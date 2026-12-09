"use client";

import { useCallback, useEffect, useState, use } from "react";
import { Button } from "@/components/ui/button";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { ChannelSelect } from "@/components/ui/discord-selects";
import { AdvancedEmbedEditor } from "@/components/ui/embed-editor";
import { PageTitle, Panel, Chip, Board, Drawer, EmptyPanel } from "@/components/ui/kit";
import { useDebouncedAutoSave } from "@/hooks/use-debounced-auto-save";
import { MessageSquareIcon, PlusIcon, Trash2Icon, SendIcon, StickyNoteIcon } from "lucide-react";
import { Input } from "@/components/ui/input";

type Stickies = Record<string, { name?: string; title?: string; content: string; color?: number }>;

export default function StickyMessagesPage({ params }: { params: Promise<{ guildId: string }> }) {
  const resolvedParams = use(params);
  const guildId = resolvedParams.guildId;
  const { toast } = useToast();
  const [stickies, setStickies] = useState<Stickies>({});
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [sending, setSending] = useState<string | null>(null);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [newChannelId, setNewChannelId] = useState("");

  useEffect(() => {
    fetchApi(`/guilds/${guildId}/sticky`)
      .then((data) => {
        const d = data || {};
        setStickies(d);
        const keys = Object.keys(d);
        // no auto-open
      })
      .catch(() => toast("Failed to load Sticky Messages", "error"))
      .finally(() => setInitialLoadComplete(true));
  }, [guildId, toast]);

  const persistStickies = useCallback(async (nextStickies: Stickies) => {
    await fetchApi(`/guilds/${guildId}/sticky`, undefined, {
      method: "PUT",
      body: JSON.stringify(nextStickies),
    });
    setLastSaved(new Date());
  }, [guildId]);

  useDebouncedAutoSave({
    value: stickies,
    enabled: initialLoadComplete,
    contextKey: guildId,
    delay: 1400,
    onSave: persistStickies,
    onError: (err: any) => toast(err?.message || "Auto-save failed for sticky messages", "error"),
  });

  const handleSave = async () => {
    setSaving(true);
    try {
      await persistStickies(stickies);
      toast("Sticky Messages Config Saved!");
    } catch (e: any) {
        toast(e?.message || "Failed to save.", "error");
      } finally {
      setSaving(false);
    }
  };

  const handleSendSticky = async (channelId: string) => {
    if (!stickies[channelId]) return;
    setSending(channelId);
    try {
      await fetchApi('/trigger/sticky', undefined, {
        method: "POST",
        body: JSON.stringify({
          guild_id: guildId,
          payload: { channel_id: channelId, ...stickies[channelId] }
        })
      });
      toast("Sticky message triggered!");
    } catch (err: any) {
      toast(`Error posting: ${err.message}`, "error");
    } finally {
      setSending(null);
    }
  };

  const addSticky = () => {
    if (!newChannelId) { toast("Select a channel first.", "error"); return; }
    if (stickies[newChannelId]) { toast("A sticky already exists for that channel.", "error"); return; }
    
    setStickies({ ...stickies, [newChannelId]: { name: "New Sticky", title: "", content: "Write your sticky message here...", color: 5793266 } });
    setActiveChannelId(newChannelId);
    setNewChannelId("");
  };

  const updateActiveSticky = (key: string, value: any) => {
    if (!activeChannelId) return;
    setStickies(prev => ({
      ...prev,
      [activeChannelId]: { ...prev[activeChannelId], [key]: value }
    }));
  };

  const activeData = activeChannelId ? stickies[activeChannelId] : null;
  const stickyCount = Object.keys(stickies).length;

  const boardColumns = [
    {
      id: "all",
      title: "Sticky channels",
      cards: Object.entries(stickies).map(([channelId, data]) => ({
        id: channelId,
        title: data.name || `Sticky in ${channelId}`,
        preview: (data.title ? data.title + " — " : "") + (data.content || "No message yet"),
        status: data.content ? { tone: "success" as const, label: "Ready" } : { tone: "warning" as const, label: "Empty" },
        chips: [`#${channelId.slice(-6)}`],
        menu: [
          { label: "Send now", onClick: () => handleSendSticky(channelId) },
          {
            label: "Delete",
            danger: true,
            onClick: () => {
              const newS = { ...stickies };
              delete newS[channelId];
              setStickies(newS);
              if (activeChannelId === channelId) setActiveChannelId(null);
            },
          },
        ],
      })),
    },
  ];

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageTitle
        icon={StickyNoteIcon}
        title="Sticky Messages"
        description="Pin a message to the bottom of a channel. It re-posts itself as people chat."
        actions={
          <>
            <span className="text-xs text-muted-foreground">
              {saving ? "Saving..." : lastSaved ? "Saved" : `${stickyCount} sticky channel${stickyCount === 1 ? "" : "s"}`}
            </span>
            <Button size="sm" className="rounded-full" onClick={handleSave} disabled={saving}>
              {saving ? "Saving..." : "Save"}
            </Button>
          </>
        }
      />

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[16rem] flex-1">
            <label className="mb-2 block text-sm font-medium text-foreground">Pin a message in a channel</label>
            <ChannelSelect guildId={guildId} value={newChannelId} onChange={setNewChannelId} placeholder="Select channel..." />
          </div>
          <Button className="h-10 rounded-full px-5" onClick={addSticky}>
            <PlusIcon className="h-4 w-4" /> Add sticky
          </Button>
        </div>
      </Panel>

      {stickyCount === 0 ? (
        <EmptyPanel icon={StickyNoteIcon} title="No stickies yet" description="Pick a channel above to pin your first message." />
      ) : (
        <Board columns={boardColumns} view="list" onOpen={(id) => setActiveChannelId(id)} />
      )}

      <Drawer
        open={!!(activeData && activeChannelId)}
        onClose={() => setActiveChannelId(null)}
        title={activeData?.name || "Sticky configuration"}
        badge={activeData && <Chip tone={activeData.content ? "success" : "warning"} dot>{activeData.content ? "Ready" : "Empty"}</Chip>}
        subtitle={<span className="font-mono text-xs">Channel ID {activeChannelId}</span>}
        actions={activeData && activeChannelId && (
                  <Button size="sm" variant="secondary" className="rounded-full" onClick={() => handleSendSticky(activeChannelId)} disabled={sending === activeChannelId}>
                    <SendIcon className="h-3.5 w-3.5" />
                    {sending === activeChannelId ? "Sending..." : "Send / force update"}
                  </Button>
        )}
      >
        {activeData && activeChannelId && (
          <div className="space-y-6">
            <Panel>
                <div className="mt-6 max-w-xl">
                  <label className="mb-2 block text-sm font-medium text-foreground">Name</label>
                  <Input value={activeData.name || ""} onChange={(e) => updateActiveSticky("name", e.target.value)} placeholder="e.g. Server rules sticky" />
                </div>
            </Panel>

              <Panel title="Message" description="What gets pinned to the bottom of the channel.">
                <AdvancedEmbedEditor
                  config={{
                    content: activeData.content,
                    title: activeData.title,
                    description: activeData.content,
                    color: activeData.color,
                  }}
                  onChange={(k: string, val: any) => {
                    if (k === "description" || k === "content") updateActiveSticky("content", val);
                    else if (k === "title") updateActiveSticky("title", val);
                    else if (k === "color") updateActiveSticky("color", val);
                  }}
                />
              </Panel>

              <div className="flex justify-end">
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
                  onClick={() => {
                    const newS = { ...stickies };
                    delete newS[activeChannelId];
                    setStickies(newS);
                    const remaining = Object.keys(newS);
                    setActiveChannelId(null);
                  }}
                >
                  <Trash2Icon className="h-3.5 w-3.5" /> Delete sticky
                </Button>
              </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
