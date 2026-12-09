"use client";

import { use, useEffect, useState } from "react";
import { PageTitle, SettingCard, StatCard, SwitchRow } from "@/components/ui/kit";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChannelSelect, RoleMultiSelect } from "@/components/ui/discord-selects";
import { UsersIcon, PlusIcon, Trash2Icon, RefreshCcwIcon, SendIcon, RefreshCwIcon } from "lucide-react";

type RolePanel = {
  id: string;
  channel_id: string;
  message_id: string | null;
  title: string;
  role_ids: string[];
  enabled: boolean;
  last_updated: string | null;
};

type Draft = {
  channel_id: string;
  title: string;
  role_ids: string[];
};

const EMPTY_DRAFT: Draft = {
  channel_id: "",
  title: "Role Members",
  role_ids: [],
};

function formatDate(value?: string | null) {
  if (!value) return "Never";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "Never" : d.toLocaleString();
}

export default function RoleCountersPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = use(params);
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [panels, setPanels] = useState<RolePanel[]>([]);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<Record<string, boolean>>({});

  const load = async (silent = false) => {
    try {
      const data = await fetchApi(`/guilds/${guildId}/role_counters`);
      setPanels(Array.isArray(data?.panels) ? data.panels : []);
    } catch (err: any) {
      if (!silent) toast(`Failed to load panels: ${err?.message || "Unknown error"}`, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(true);
    const timer = window.setInterval(() => load(true), 15000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guildId]);

  const createPanel = async () => {
    if (!draft.channel_id) { toast("Select a channel.", "error"); return; }
    if (draft.role_ids.length === 0) { toast("Select at least one role.", "error"); return; }
    setCreating(true);
    try {
      await fetchApi(`/guilds/${guildId}/role_counters`, undefined, {
        method: "POST",
        body: JSON.stringify(draft),
      });
      toast("Panel created. Click Post to send it to Discord.");
      setDraft(EMPTY_DRAFT);
      await load(true);
    } catch (err: any) {
      toast(`Failed to create panel: ${err?.message || "Unknown error"}`, "error");
    } finally {
      setCreating(false);
    }
  };

  const postPanel = async (panel: RolePanel) => {
    setBusy((p) => ({ ...p, [`post_${panel.id}`]: true }));
    try {
      await fetchApi(`/guilds/${guildId}/role_counters/${panel.id}/post`, undefined, { method: "POST" });
      toast("Panel posted to Discord.");
      await load(true);
    } catch (err: any) {
      toast(`Failed to post panel: ${err?.message || "Unknown error"}`, "error");
    } finally {
      setBusy((p) => ({ ...p, [`post_${panel.id}`]: false }));
    }
  };

  const syncPanel = async (panel: RolePanel) => {
    setBusy((p) => ({ ...p, [`sync_${panel.id}`]: true }));
    try {
      const res = await fetchApi(`/guilds/${guildId}/role_counters/${panel.id}/sync`, undefined, { method: "POST" });
      toast(res?.message || "Synced.");
      await load(true);
    } catch (err: any) {
      toast(`Sync failed: ${err?.message || "Unknown error"}`, "error");
    } finally {
      setBusy((p) => ({ ...p, [`sync_${panel.id}`]: false }));
    }
  };

  const updatePanelRoles = async (panel: RolePanel, role_ids: string[]) => {
    setBusy((p) => ({ ...p, [`roles_${panel.id}`]: true }));
    try {
      await fetchApi(`/guilds/${guildId}/role_counters/${panel.id}`, undefined, {
        method: "PUT",
        body: JSON.stringify({ ...panel, role_ids }),
      });
      await load(true);
    } catch (err: any) {
      toast(`Failed to update roles: ${err?.message || "Unknown error"}`, "error");
    } finally {
      setBusy((p) => ({ ...p, [`roles_${panel.id}`]: false }));
    }
  };

  const updatePanelTitle = async (panel: RolePanel, title: string) => {
    try {
      await fetchApi(`/guilds/${guildId}/role_counters/${panel.id}`, undefined, {
        method: "PUT",
        body: JSON.stringify({ ...panel, title }),
      });
      await load(true);
    } catch {
      // silent
    }
  };

  const toggleEnabled = async (panel: RolePanel) => {
    setBusy((p) => ({ ...p, [panel.id]: true }));
    try {
      await fetchApi(`/guilds/${guildId}/role_counters/${panel.id}`, undefined, {
        method: "PUT",
        body: JSON.stringify({ ...panel, enabled: !panel.enabled }),
      });
      await load(true);
    } catch (err: any) {
      toast(`Failed to toggle: ${err?.message || "Unknown error"}`, "error");
    } finally {
      setBusy((p) => ({ ...p, [panel.id]: false }));
    }
  };

  const deletePanel = async (panel: RolePanel) => {
    setBusy((p) => ({ ...p, [`del_${panel.id}`]: true }));
    try {
      await fetchApi(`/guilds/${guildId}/role_counters/${panel.id}`, undefined, { method: "DELETE" });
      toast("Panel deleted.");
      await load(true);
    } catch (err: any) {
      toast(`Failed to delete panel: ${err?.message || "Unknown error"}`, "error");
    } finally {
      setBusy((p) => ({ ...p, [`del_${panel.id}`]: false }));
    }
  };

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageTitle
        icon={UsersIcon}
        title="Role counters"
        description="Post an embed that shows how many members hold each role. It updates itself when roles change."
        actions={<Button variant="outline" size="sm" className="rounded-full" onClick={() => load(false)}><RefreshCcwIcon className="mr-1.5 h-3.5 w-3.5" />Refresh</Button>}
      />

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <div className="xl:sticky xl:top-20 xl:col-span-4">
          <SettingCard icon={PlusIcon} title="New panel" description="Create it, then post it to Discord.">
            <div className="space-y-4">
              <div>
                <label className="mb-2 block text-sm font-medium text-white">Channel</label>
                <ChannelSelect guildId={guildId} value={draft.channel_id} onChange={(val) => setDraft((p) => ({ ...p, channel_id: val }))} types={[0, 5]} placeholder="Select a channel..." />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-white">Title</label>
                <Input value={draft.title} maxLength={100} onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))} placeholder="Role Members" />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-white">Roles to track</label>
                <RoleMultiSelect guildId={guildId} value={draft.role_ids} onChange={(ids) => setDraft((p) => ({ ...p, role_ids: ids }))} />
              </div>
              <Button className="w-full rounded-full" onClick={createPanel} disabled={creating || !draft.channel_id || draft.role_ids.length === 0}>
                <PlusIcon className="mr-2 h-4 w-4" />{creating ? "Creating..." : "Create panel"}
              </Button>
            </div>
          </SettingCard>
        </div>

        <div className="space-y-4 xl:col-span-8">
          <div className="grid grid-cols-2 gap-3">
            <StatCard label="Panels" value={panels.length} icon={UsersIcon} />
            <StatCard label="Live" value={panels.filter((p) => p.enabled && p.message_id).length} icon={SendIcon} />
          </div>

          {loading ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Loading...</p>
          ) : panels.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/10 py-16 text-center text-sm text-muted-foreground">No panels yet. Create one on the left.</div>
          ) : (
            panels.map((panel) => (
              <section key={panel.id} className="rounded-2xl border border-white/[0.06] bg-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Input className="h-9 w-56 font-semibold" defaultValue={panel.title} maxLength={100} onBlur={(e) => { if (e.target.value !== panel.title) updatePanelTitle(panel, e.target.value); }} />
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${panel.message_id ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>{panel.message_id ? "Posted" : "Not posted"}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" className="rounded-full" disabled={busy[`post_${panel.id}`]} onClick={() => postPanel(panel)}>
                      <SendIcon className="mr-1.5 h-3.5 w-3.5" />{busy[`post_${panel.id}`] ? "Posting..." : panel.message_id ? "Re-post" : "Post"}
                    </Button>
                    <Button variant="outline" size="sm" className="rounded-full" disabled={busy[`sync_${panel.id}`] || !panel.message_id} onClick={() => syncPanel(panel)}>
                      <RefreshCwIcon className="mr-1.5 h-3.5 w-3.5" />{busy[`sync_${panel.id}`] ? "Syncing..." : "Sync"}
                    </Button>
                    <button type="button" disabled={busy[`del_${panel.id}`]} onClick={() => deletePanel(panel)} className="flex h-8 w-8 items-center justify-center rounded-full text-rose-400 transition hover:bg-rose-500/10" aria-label="Delete panel"><Trash2Icon className="h-4 w-4" /></button>
                  </div>
                </div>
                <div className="mt-4"><SwitchRow title="Auto-update" description={`Channel ${panel.channel_id} · updated ${formatDate(panel.last_updated)}`} checked={panel.enabled} onChange={() => toggleEnabled(panel)} /></div>
                <div className="mt-4">
                  <span className="mb-2 block text-sm font-medium text-white">Tracked roles</span>
                  <RoleMultiSelect guildId={guildId} value={panel.role_ids} onChange={(ids) => updatePanelRoles(panel, ids)} />
                </div>
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
