"use client";

import { use, useCallback, useEffect, useState } from "react";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { PageTitle, StatCard, StatusBanner, Readout, SettingCard, Segmented, UnderlineTabs } from "@/components/ui/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChannelSelect, RoleMultiSelect } from "@/components/ui/discord-selects";
import {
  ClipboardListIcon, CheckIcon, XIcon, ClockIcon,
  ChevronDownIcon, ChevronUpIcon, SettingsIcon, ListIcon,
  Trash2Icon, SendIcon, Hash, ShieldIcon,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

type PanelConfig = {
  channel_id: string;
  log_channel_id: string;
  interview_category_id: string;
  interviewer_role_ids: string[];
  message_id?: string;
  title: string;
  description: string;
  accept_roles: { staff: string; tester: string; helper: string };
};

type Application = {
  id: string;
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string;
  position: "helper" | "staff" | "tester";
  answers: Record<string, string>;
  submitted_at: string;
  status: "pending" | "accepted" | "rejected";
  reviewed_by: string | null;
  reviewed_at: string | null;
};

// ─── Metadata ─────────────────────────────────────────────────────────────────

const POSITION_META = {
  helper: { label: "Helper", emoji: "🤝", color: "text-[#5865F2] bg-[#5865F2]/10 border-[#5865F2]/30" },
  staff:  { label: "Staff",  emoji: "🛡️", color: "text-[#ED4245] bg-[#ED4245]/10 border-[#ED4245]/30" },
  tester: { label: "Tester", emoji: "🧪", color: "text-[#57F287] bg-[#57F287]/10 border-[#57F287]/30" },
};

const STATUS_META = {
  pending:  { label: "Pending",  icon: ClockIcon,  color: "text-[#FEE75C] bg-[#FEE75C]/10 border-[#FEE75C]/30" },
  accepted: { label: "Accepted", icon: CheckIcon,  color: "text-[#57F287] bg-[#57F287]/10 border-[#57F287]/30" },
  rejected: { label: "Rejected", icon: XIcon,      color: "text-[#ED4245] bg-[#ED4245]/10 border-[#ED4245]/30" },
};

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// ─── Application Card ─────────────────────────────────────────────────────────

function ApplicationCard({
  app,
  guildId,
  onUpdateStatus,
}: {
  app: Application;
  guildId: string;
  onUpdateStatus: (id: string, status: string) => Promise<void>;
}) {
  const { toast } = useToast();
  const [updating, setUpdating] = useState(false);
  const [showChannelForm, setShowChannelForm] = useState(false);
  const [channelName, setChannelName] = useState(`interview-${app.username.split("#")[0].toLowerCase().replace(/[^a-z0-9]/g, "-")}`);
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const pos = POSITION_META[app.position];
  const stat = STATUS_META[app.status];
  const StatIcon = stat.icon;

  const handle = async (status: string) => {
    setUpdating(true);
    await onUpdateStatus(app.id, status);
    setUpdating(false);
  };

  const handleCreateChannel = async () => {
    if (!channelName.trim()) return toast("Enter a channel name.", "error");
    setCreating(true);
    try {
      const res = await fetchApi(`/trigger/apppanel_create_channel`, undefined, {
        method: "POST",
        body: JSON.stringify({
          guild_id: guildId,
          payload: { user_id: app.user_id, channel_name: channelName.trim(), role_ids: roleIds },
        }),
      });
      const roles = res?.assigned_roles?.length ? ` and assigned: ${res.assigned_roles.join(", ")}` : "";
      toast(`✅ Created #${res?.channel_name}${roles}`);
      setShowChannelForm(false);
    } catch (e: any) {
      toast(e?.message || "Failed to create channel.", "error");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="rounded-2xl border border-white/[0.06] bg-card">
      <div className="flex flex-wrap items-center gap-4 border-b border-white/[0.06] p-5">
        <img src={app.avatar_url} alt={app.display_name} className="h-12 w-12 shrink-0 rounded-full ring-1 ring-white/10" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-semibold text-white">{app.display_name}</p>
          <p className="text-xs text-muted-foreground">@{app.username} · submitted {timeAgo(app.submitted_at)} · #{app.id}</p>
        </div>
        <span className="rounded-full bg-white/[0.07] px-3 py-1 text-xs font-medium text-slate-200">{pos.emoji} {pos.label}</span>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${app.status === "pending" ? "bg-amber-500/15 text-amber-300" : app.status === "accepted" ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"}`}>
          <StatIcon className="h-3.5 w-3.5" />{stat.label}
        </span>
      </div>

      <div className="space-y-4 p-5">
        {Object.entries(app.answers).map(([q, a]) => (
          <div key={q}>
            <p className="mb-1.5 text-xs font-medium text-muted-foreground">{q}</p>
            <p className="whitespace-pre-wrap rounded-xl bg-white/[0.045] px-4 py-3 text-sm text-white">{a || "—"}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.06] p-5">
        {app.status === "pending" ? (
          <>
            <Button onClick={() => handle("accepted")} disabled={updating} className="rounded-full"><CheckIcon className="mr-1.5 h-4 w-4" /> Accept</Button>
            <Button variant="outline" onClick={() => handle("rejected")} disabled={updating} className="rounded-full text-rose-300"><XIcon className="mr-1.5 h-4 w-4" /> Reject</Button>
          </>
        ) : app.reviewed_at ? (
          <p className="text-xs text-muted-foreground">Reviewed {timeAgo(app.reviewed_at)}</p>
        ) : null}
        {app.status !== "rejected" && !showChannelForm && (
          <Button variant="outline" onClick={() => setShowChannelForm(true)} className="ml-auto rounded-full"><Hash className="mr-1.5 h-4 w-4" /> Interview channel</Button>
        )}
      </div>

      {app.status !== "rejected" && showChannelForm && (
        <div className="space-y-3 border-t border-white/[0.06] p-5">
          <p className="text-sm font-semibold text-white">Create interview channel</p>
          <div>
            <label className="mb-1.5 block text-xs text-muted-foreground">Channel name</label>
            <Input value={channelName} onChange={(e) => setChannelName(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} placeholder="interview-username" />
          </div>
          <div>
            <label className="mb-1.5 block text-xs text-muted-foreground">Roles to assign (optional)</label>
            <RoleMultiSelect guildId={guildId} value={roleIds} onChange={setRoleIds} />
          </div>
          <div className="flex gap-2">
            <Button onClick={handleCreateChannel} disabled={creating || !channelName.trim()} className="rounded-full">{creating ? "Creating…" : "Create channel"}</Button>
            <Button variant="ghost" onClick={() => setShowChannelForm(false)} className="rounded-full">Cancel</Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Save Roles Button ────────────────────────────────────────────────────────

function SaveRolesButton({ guildId, acceptRoles }: { guildId: string; acceptRoles: PanelConfig["accept_roles"] }) {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await fetchApi(`/guilds/${guildId}/apppanel`, undefined, {
        method: "PUT",
        body: JSON.stringify({ accept_roles: acceptRoles }),
      });
      toast("✅ Accept roles saved!");
    } catch (e: any) {
      toast(e?.message || "Failed to save roles.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Button onClick={handleSave} disabled={saving} size="sm" variant="outline" className="rounded-full">
      {saving ? "Saving…" : "Save roles"}
    </Button>
  );
}

// ─── Setup Tab ────────────────────────────────────────────────────────────────

function SetupTab({ guildId }: { guildId: string }) {
  const { toast } = useToast();
  const [config, setConfig] = useState<PanelConfig>({
    channel_id: "",
    log_channel_id: "",
    interview_category_id: "",
    interviewer_role_ids: [],
    title: "📋 Staff Applications",
    description: "Click a button below to apply for a staff position in this server.",
    accept_roles: { staff: "", tester: "", helper: "" },
  });
  const [loaded, setLoaded] = useState(false);
  const [posting, setPosting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    fetchApi(`/guilds/${guildId}/apppanel`)
      .then((data) => {
        if (data && (data.channel_id || data.message_id)) {
          const ar = data.accept_roles || {};
          setConfig({
            channel_id: String(data.channel_id || ""),
            log_channel_id: String(data.log_channel_id || ""),
            interview_category_id: String(data.interview_category_id || ""),
            interviewer_role_ids: Array.isArray(data.interviewer_role_ids) ? data.interviewer_role_ids.map(String) : [],
            message_id: data.message_id ? String(data.message_id) : undefined,
            title: data.title || "📋 Staff Applications",
            description: data.description || "Click a button below to apply for a staff position in this server.",
            accept_roles: {
              staff: String(ar.staff || ""),
              tester: String(ar.tester || ""),
              helper: String(ar.helper || ""),
            },
          });
        }
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, [guildId]);

  const set = (k: keyof PanelConfig, v: string) => setConfig((p) => ({ ...p, [k]: v }));

  const handlePost = async () => {
    if (!config.channel_id) return toast("Select a panel channel first.", "error");
    if (!config.log_channel_id) return toast("Select a log channel first.", "error");
    setPosting(true);
    try {
      const isLiveUpdate = !!config.message_id;
      const action = isLiveUpdate ? "apppanel_update" : "apppanel_post";
      // Persist accept_roles immediately (independent of panel post/update)
      await fetchApi(`/guilds/${guildId}/apppanel`, undefined, {
        method: "PUT",
        body: JSON.stringify({
          accept_roles: config.accept_roles,
          interview_category_id: config.interview_category_id,
          interviewer_role_ids: config.interviewer_role_ids,
        }),
      }).catch(() => {});

      const res = await fetchApi(`/trigger/${action}`, undefined, {
        method: "POST",
        body: JSON.stringify({
          guild_id: guildId,
          payload: {
            channel_id: config.channel_id,
            log_channel_id: config.log_channel_id,
            message_id: config.message_id,
            title: config.title,
            description: config.description,
            interview_category_id: config.interview_category_id,
            interviewer_role_ids: config.interviewer_role_ids,
          },
        }),
      });
      if (res?.message_id) {
        setConfig((p) => ({ ...p, message_id: String(res.message_id) }));
        toast(isLiveUpdate ? "✅ Panel updated!" : "✅ Application panel posted!");
      } else {
        throw new Error(res?.message || "No message_id returned.");
      }
    } catch (e: any) {
      toast(e?.message || "Failed to post panel.", "error");
    } finally {
      setPosting(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("Delete the application panel from Discord? This cannot be undone.")) return;
    setDeleting(true);
    try {
      await fetchApi(`/trigger/apppanel_delete`, undefined, {
        method: "POST",
        body: JSON.stringify({
          guild_id: guildId,
          payload: {
            message_id: config.message_id,
            channel_id: config.channel_id,
          },
        }),
      });
      setConfig((p) => ({ ...p, message_id: undefined }));
      toast("🗑️ Panel deleted.");
    } catch (e: any) {
      toast(e?.message || "Failed to delete panel.", "error");
    } finally {
      setDeleting(false);
    }
  };

  if (!loaded) {
    return <div className="py-16 text-center text-[#6b7280] text-sm">Loading config…</div>;
  }

  const isLive = !!config.message_id;

  return (
    <div className="flex flex-col gap-6">
      <StatusBanner
        icon={ClipboardListIcon}
        active={isLive}
        title="Application panel"
        description="Members click a button to apply. Each submission is logged and can be reviewed here."
        statusLabels={["Live", "Not posted"]}
      >
        <Readout label="Panel channel" value={config.channel_id ? "Set" : "Missing"} />
        <Readout label="Log channel" value={config.log_channel_id ? "Set" : "Missing"} />
        <Readout label="Interviewers" value={config.interviewer_role_ids.length} />
        <Readout label="Auto roles" value={Object.values(config.accept_roles).filter(Boolean).length} />
      </StatusBanner>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-7">
          <SettingCard icon={Hash} title="Channels" description="Where the panel and logs go.">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-medium text-white">Panel channel *</label>
                <ChannelSelect guildId={guildId} value={config.channel_id} onChange={(v) => set("channel_id", v)} placeholder="Where to post the apply buttons…" />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-white">Log channel *</label>
                <ChannelSelect guildId={guildId} value={config.log_channel_id} onChange={(v) => set("log_channel_id", v)} placeholder="Where to send submissions…" />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-white">Interview category</label>
                <ChannelSelect guildId={guildId} value={config.interview_category_id} onChange={(v) => set("interview_category_id", v)} placeholder="Category for interview channels…" types={[4]} includeCategories={true} />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-white">Interviewer roles</label>
                <RoleMultiSelect guildId={guildId} value={config.interviewer_role_ids} onChange={(ids) => setConfig((p) => ({ ...p, interviewer_role_ids: ids }))} />
              </div>
            </div>
          </SettingCard>

          <SettingCard icon={ShieldIcon} title="Roles on accept" description="Given automatically when you accept that position." aside={<SaveRolesButton guildId={guildId} acceptRoles={config.accept_roles} />}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {([
                { key: "staff", label: "🛡️ Staff" },
                { key: "tester", label: "🧪 Tester" },
                { key: "helper", label: "🤝 Helper" },
              ] as const).map(({ key, label }) => (
                <div key={key}>
                  <label className="mb-2 block text-sm font-medium text-white">{label}</label>
                  <RoleMultiSelect guildId={guildId} value={config.accept_roles[key] ? [config.accept_roles[key]] : []} onChange={(ids) => setConfig((p) => ({ ...p, accept_roles: { ...p.accept_roles, [key]: ids[0] || "" } }))} />
                </div>
              ))}
            </div>
          </SettingCard>
        </div>

        <div className="space-y-6 xl:sticky xl:top-20 xl:col-span-5">
          <SettingCard icon={SendIcon} title="Panel message" description="Title and text above the buttons.">
            <div className="space-y-4">
              <Input value={config.title} onChange={(e) => set("title", e.target.value)} placeholder="📋 Staff Applications" />
              <textarea value={config.description} onChange={(e) => set("description", e.target.value)} placeholder="Click a button below to apply…" className="min-h-[120px] w-full resize-y rounded-xl px-3 py-2 text-sm" />
              <div className="rounded-xl bg-[#313338] p-4">
                <div className="border-l-4 border-white/40 pl-3">
                  <p className="text-sm font-semibold text-white">{config.title || "📋 Staff Applications"}</p>
                  <p className="mt-1 whitespace-pre-wrap text-xs text-[#dbdee1]">{config.description || "Click a button below to apply…"}</p>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {["🛡️ Apply as Staff", "🧪 Apply as Tester", "🤝 Apply as Helper"].map((l) => (
                    <span key={l} className="rounded bg-[#4e5058] px-3 py-1.5 text-xs font-medium text-white">{l}</span>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {isLive ? (
                  <>
                    <Button onClick={handlePost} disabled={posting} className="rounded-full"><SendIcon className="mr-1.5 h-4 w-4" />{posting ? "Updating…" : "Update panel"}</Button>
                    <Button variant="outline" onClick={handleDelete} disabled={deleting} className="rounded-full text-rose-300"><Trash2Icon className="mr-1.5 h-4 w-4" />{deleting ? "Deleting…" : "Delete panel"}</Button>
                  </>
                ) : (
                  <Button onClick={handlePost} disabled={posting || !config.channel_id || !config.log_channel_id} className="rounded-full"><SendIcon className="mr-1.5 h-4 w-4" />{posting ? "Posting…" : "Post panel to Discord"}</Button>
                )}
              </div>
            </div>
          </SettingCard>
        </div>
      </div>
    </div>
  );
}

// ─── Applications Tab ─────────────────────────────────────────────────────────

function ApplicationsTab({ guildId }: { guildId: string }) {
  const { toast } = useToast();
  const [apps, setApps] = useState<Application[]>([]);
  const [counts, setCounts] = useState({ pending: 0, accepted: 0, rejected: 0 });
  const [loading, setLoading] = useState(true);
  const [posFilter, setPosFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchApi(`/guilds/${guildId}/applications`);
      setApps(data?.applications || []);
      setCounts(data?.counts || { pending: 0, accepted: 0, rejected: 0 });
    } catch {
      toast("Failed to load applications", "error");
    } finally {
      setLoading(false);
    }
  }, [guildId, toast]);

  useEffect(() => { load(); }, [load]);

  const handleUpdateStatus = useCallback(async (appId: string, status: string) => {
    await fetchApi(`/guilds/${guildId}/applications/${appId}`, undefined, {
      method: "PUT",
      body: JSON.stringify({ status }),
    });
    setApps((prev) => prev.map((a) => a.id === appId ? { ...a, status: status as any, reviewed_at: new Date().toISOString() } : a));
    setCounts((prev) => {
      const next = { ...prev };
      next.pending = Math.max(0, next.pending - 1);
      if (status === "accepted") next.accepted++;
      else if (status === "rejected") next.rejected++;
      return next;
    });
    toast(`Application ${status}!`);
  }, [guildId, toast]);

  const POS_TABS = ["all", "helper", "staff", "tester"];
  const STATUS_TABS = ["all", "pending", "accepted", "rejected"];

  const filtered = apps.filter((a) => {
    if (posFilter !== "all" && a.position !== posFilter) return false;
    if (statusFilter !== "all" && a.status !== statusFilter) return false;
    return true;
  });

  const [selectedId, setSelectedId] = useState<string>("");
  const selected = filtered.find((a) => a.id === selectedId) || filtered[0];

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Total" value={apps.length} icon={ListIcon} />
        <StatCard label="Pending" value={counts.pending} icon={ClockIcon} />
        <StatCard label="Accepted" value={counts.accepted} icon={CheckIcon} />
        <StatCard label="Rejected" value={counts.rejected} icon={XIcon} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Segmented value={statusFilter} onChange={setStatusFilter} options={STATUS_TABS.map((t) => ({ value: t, label: t.charAt(0).toUpperCase() + t.slice(1) }))} />
        <Segmented value={posFilter} onChange={setPosFilter} options={POS_TABS.map((t) => ({ value: t, label: t === "all" ? "All roles" : t.charAt(0).toUpperCase() + t.slice(1) }))} />
        <Button variant="outline" size="sm" className="ml-auto rounded-full" onClick={load}>Refresh</Button>
      </div>

      {loading ? (
        <div className="py-16 text-center text-sm text-muted-foreground">Loading applications…</div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 py-16 text-center text-sm text-muted-foreground">
          {apps.length === 0 ? "No applications yet. Post a panel in the Panel tab." : "No applications match these filters."}
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
          <ul className="space-y-1.5 xl:col-span-4">
            {filtered.map((app) => {
              const on = selected?.id === app.id;
              const st = STATUS_META[app.status];
              return (
                <li key={app.id}>
                  <button type="button" onClick={() => setSelectedId(app.id)} className={`flex w-full items-center gap-3 rounded-xl p-3 text-left transition ${on ? "bg-white/[0.10]" : "bg-card hover:bg-white/[0.05]"}`}>
                    <img src={app.avatar_url} alt="" className="h-9 w-9 shrink-0 rounded-full" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-white">{app.display_name}</p>
                      <p className="text-xs text-muted-foreground">{POSITION_META[app.position].label} · {timeAgo(app.submitted_at)}</p>
                    </div>
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${app.status === "pending" ? "bg-amber-400" : app.status === "accepted" ? "bg-emerald-400" : "bg-rose-400"}`} title={st.label} />
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="xl:col-span-8">
            {selected && <ApplicationCard key={selected.id} app={selected} guildId={guildId} onUpdateStatus={handleUpdateStatus} />}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

type Tab = "setup" | "applications";

export default function ApplicationsPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = use(params);
  const [tab, setTab] = useState<Tab>("applications");

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageTitle icon={ClipboardListIcon} title="Staff applications" description="Review submissions and manage the application panel." />
      <UnderlineTabs value={tab} onChange={setTab} tabs={[{ value: "applications", label: "Review", icon: ListIcon }, { value: "setup", label: "Panel", icon: SettingsIcon }]} />
      {tab === "setup" ? <SetupTab guildId={guildId} /> : <ApplicationsTab guildId={guildId} />}
    </div>
  );
}
