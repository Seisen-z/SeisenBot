"use client";

import { useCallback, useEffect, useState, use } from "react";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageTitle, Segmented } from "@/components/ui/kit";
import {
  ShieldAlertIcon,
  SearchIcon,
  RefreshCwIcon,
  Trash2Icon,
  ChevronDownIcon,
  ChevronUpIcon,
  ClockIcon,
  MegaphoneIcon,
  RotateCwIcon,
  ShieldCheckIcon,
  SettingsIcon,
  BotIcon,
  UserIcon,
} from "lucide-react";

type AuditLogEntry = {
  id: string;
  category: string;
  action: string;
  actor: string;
  details: string;
  metadata: Record<string, any>;
  timestamp: string;
};

const CATEGORIES = ["All", "Announcements", "Auto-Post", "Moderation", "Settings", "Bot System"];

export default function AuditLogsPage({ params }: { params: Promise<{ guildId: string }> }) {
  const resolvedParams = use(params);
  const guildId = resolvedParams.guildId;
  const { toast } = useToast();

  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      let url = `/guilds/${guildId}/audit_logs?`;
      if (selectedCategory !== "All") url += `category=${encodeURIComponent(selectedCategory)}&`;
      if (searchQuery.trim()) url += `q=${encodeURIComponent(searchQuery.trim())}`;

      const res = await fetchApi(url);
      if (Array.isArray(res)) {
        setLogs(res);
      } else {
        setLogs([]);
      }
    } catch (err: any) {
      toast("Failed to load audit logs", "error");
    } finally {
      setLoading(false);
    }
  }, [guildId, selectedCategory, searchQuery, toast]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const clearAuditLogs = async () => {
    const isConfirmed = window.confirm("Are you sure you want to clear all audit logs for this server?");
    if (!isConfirmed) return;

    try {
      await fetchApi(`/guilds/${guildId}/audit_logs`, undefined, { method: "DELETE" });
      setLogs([]);
      toast("Audit logs cleared successfully", "success");
    } catch {
      toast("Failed to clear audit logs", "error");
    }
  };

  const getCategoryBadge = (category: string) => {
    switch (category) {
      case "Announcements":
        return (
          <span className="flex items-center gap-1 text-[11px] font-semibold text-purple-400 bg-purple-500/10 border border-purple-500/20 px-2 py-0.5 rounded-md">
            <MegaphoneIcon className="w-3 h-3" /> Announcements
          </span>
        );
      case "Auto-Post":
        return (
          <span className="flex items-center gap-1 text-[11px] font-semibold text-blue-400 bg-blue-500/10 border border-blue-500/20 px-2 py-0.5 rounded-md">
            <RotateCwIcon className="w-3 h-3" /> Auto-Post
          </span>
        );
      case "Moderation":
        return (
          <span className="flex items-center gap-1 text-[11px] font-semibold text-rose-400 bg-rose-500/10 border border-rose-500/20 px-2 py-0.5 rounded-md">
            <ShieldCheckIcon className="w-3 h-3" /> Moderation
          </span>
        );
      case "Settings":
        return (
          <span className="flex items-center gap-1 text-[11px] font-semibold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-md">
            <SettingsIcon className="w-3 h-3" /> Settings
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-1 text-[11px] font-semibold text-foreground/85 bg-slate-500/10 border border-slate-500/20 px-2 py-0.5 rounded-md">
            <BotIcon className="w-3 h-3" /> {category}
          </span>
        );
    }
  };

  const catMeta: Record<string, { icon: any; tone: string }> = {
    Announcements: { icon: MegaphoneIcon, tone: "bg-violet-500/15 text-violet-300" },
    "Auto-Post": { icon: RotateCwIcon, tone: "bg-sky-500/15 text-sky-300" },
    Moderation: { icon: ShieldCheckIcon, tone: "bg-rose-500/15 text-rose-300" },
    Settings: { icon: SettingsIcon, tone: "bg-amber-500/15 text-amber-300" },
    "Bot System": { icon: BotIcon, tone: "bg-emerald-500/15 text-emerald-300" },
  };

  const dayLabel = (iso: string) => {
    const d = new Date(iso);
    const today = new Date();
    const yest = new Date(); yest.setDate(today.getDate() - 1);
    if (d.toDateString() === today.toDateString()) return "Today";
    if (d.toDateString() === yest.toDateString()) return "Yesterday";
    return d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  };
  const groups: { label: string; items: AuditLogEntry[] }[] = [];
  for (const log of logs) {
    const label = dayLabel(log.timestamp);
    const g = groups[groups.length - 1];
    if (g && g.label === label) g.items.push(log);
    else groups.push({ label, items: [log] });
  }

  return (
    <div className="space-y-6 pb-12">
      <PageTitle
        icon={ShieldAlertIcon}
        title="Audit Logs"
        description="Everything the bot and your team did: announcements, auto-posts, moderation and setting changes."
        actions={
          <>
            <Button size="sm" variant="outline" className="rounded-full" onClick={fetchLogs} disabled={loading}>
              <RefreshCwIcon className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
            </Button>
            {logs.length > 0 && (
              <Button size="sm" variant="ghost" className="rounded-full text-rose-400 hover:bg-rose-500/10 hover:text-rose-300" onClick={clearAuditLogs}>
                <Trash2Icon className="h-3.5 w-3.5" /> Clear logs
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={selectedCategory}
          onChange={setSelectedCategory}
          options={CATEGORIES.map((c) => ({ value: c, label: c }))}
          className="flex-wrap"
        />
        <div className="relative w-full sm:w-80">
          <SearchIcon className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
          <Input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search events..." className="rounded-full pl-10" />
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-white/[0.06] bg-card py-20 text-muted-foreground">
          <RefreshCwIcon className="h-6 w-6 animate-spin" />
          <p className="text-sm">Loading events...</p>
        </div>
      ) : logs.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/10 py-20 text-center">
          <ClockIcon className="h-8 w-8 text-slate-500" />
          <p className="text-base font-semibold text-white">No events yet</p>
          <p className="text-sm text-muted-foreground">Actions will show up here as they happen.</p>
        </div>
      ) : (
        <div className="space-y-8">
          {groups.map((group) => (
            <section key={group.label}>
              <div className="mb-3 flex items-center gap-3">
                <h3 className="text-sm font-semibold text-white">{group.label}</h3>
                <span className="text-xs text-muted-foreground">{group.items.length} event{group.items.length === 1 ? "" : "s"}</span>
                <span className="h-px flex-1 bg-white/[0.06]" />
              </div>
              <ol className="relative space-y-1 before:absolute before:bottom-3 before:left-[19px] before:top-3 before:w-px before:bg-white/[0.07]">
                {group.items.map((log) => {
                  const isExpanded = expandedLogId === log.id;
                  const hasMetadata = log.metadata && Object.keys(log.metadata).length > 0;
                  const meta = catMeta[log.category] || { icon: ClockIcon, tone: "bg-white/10 text-slate-300" };
                  const I = meta.icon;
                  return (
                    <li key={log.id} className="relative">
                      <div
                        onClick={() => hasMetadata && setExpandedLogId(isExpanded ? null : log.id)}
                        className={`flex items-start gap-4 rounded-xl p-2.5 transition-colors ${hasMetadata ? "cursor-pointer hover:bg-white/[0.04]" : ""} ${isExpanded ? "bg-white/[0.04]" : ""}`}
                      >
                        <span className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ring-4 ring-background ${meta.tone}`}>
                          <I className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1 pt-0.5">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span className="text-sm font-semibold text-white">{log.action}</span>
                            <span className="text-xs text-muted-foreground">{log.category}</span>
                          </div>
                          <p className="mt-0.5 text-sm text-slate-300">{log.details}</p>
                          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                            <UserIcon className="h-3 w-3" /> {log.actor}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2 pt-0.5">
                          <span className="text-xs tabular-nums text-muted-foreground">{new Date(log.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                          {hasMetadata && (isExpanded ? <ChevronUpIcon className="h-4 w-4 text-muted-foreground" /> : <ChevronDownIcon className="h-4 w-4 text-muted-foreground" />)}
                        </div>
                      </div>
                      {isExpanded && hasMetadata && (
                        <pre className="ml-[52px] mt-1 overflow-x-auto rounded-xl bg-black/40 p-4 font-mono text-xs leading-relaxed text-slate-300">
                          {JSON.stringify(log.metadata, null, 2)}
                        </pre>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
