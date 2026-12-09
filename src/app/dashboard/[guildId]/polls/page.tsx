"use client";

import { useCallback, useEffect, useState, use } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { ChannelSelect } from "@/components/ui/discord-selects";
import { PageTitle, StatCard, UnderlineTabs, SettingCard, RangeField, SwitchRow, SaveBar } from "@/components/ui/kit";
import { useDebouncedAutoSave } from "@/hooks/use-debounced-auto-save";
import { BarChart3Icon, Clock3Icon, PlayIcon, PlusIcon, RefreshCcwIcon, Trash2Icon, VoteIcon, SendIcon, XIcon, ListIcon, SettingsIcon, EyeIcon } from "lucide-react";

interface PollDraft {
  name: string;
  question: string;
  channel_id: string;
  duration_hours: number;
  multiple: boolean;
  options: string[];
}

interface PollItem {
  guild_id?: string | null;
  channel_id?: string | null;
  message_id?: string | null;
  created_by?: string | null;
  question: string;
  options: string[];
  duration_hours: number;
  multiple: boolean;
  created_at?: string | null;
  end_at?: string | null;
  ended: boolean;
  ended_at?: string | null;
  ended_by?: string | null;
  ended_reason?: string | null;
  jump_url?: string | null;
  is_active?: boolean;
  is_pending_end?: boolean;
}

interface PollStatusResponse {
  active_count: number;
  total_count: number;
  items: PollItem[];
}

const DEFAULT_DRAFT: PollDraft = {
  name: "New Poll",
  question: "",
  channel_id: "",
  duration_hours: 24,
  multiple: false,
  options: ["Option 1", "Option 2"],
};

function normalizeDraft(raw: any): PollDraft {
  const options = Array.isArray(raw?.options)
    ? raw.options.map((opt: unknown) => String(opt || "")).filter((opt: string) => opt.trim().length > 0)
    : [];

  return {
    ...DEFAULT_DRAFT,
    ...raw,
    name: String(raw?.name || DEFAULT_DRAFT.name),
    question: String(raw?.question || ""),
    channel_id: String(raw?.channel_id || ""),
    duration_hours: Math.max(1, Math.min(168, Number(raw?.duration_hours || 24))),
    multiple: Boolean(raw?.multiple),
    options: options.length >= 2 ? options.slice(0, 10) : [...DEFAULT_DRAFT.options],
  };
}

function formatAbsoluteTime(value?: string | null): string {
  if (!value) return "Unknown";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Unknown";
  return parsed.toLocaleString();
}

function formatRemaining(value?: string | null): string {
  if (!value) return "Unknown";
  const end = new Date(value).getTime();
  if (!Number.isFinite(end)) return "Unknown";

  const diff = end - Date.now();
  if (diff <= 0) return "Ended";

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);

  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function pollStatusLabel(item: PollItem): "Active" | "Pending End" | "Ended" {
  if (item.ended) return "Ended";
  if (item.is_pending_end) return "Pending End";
  return "Active";
}

export default function PollsPage({ params }: { params: Promise<{ guildId: string }> }) {
  const resolvedParams = use(params);
  const guildId = resolvedParams.guildId;
  const { toast } = useToast();

  const [drafts, setDrafts] = useState<Record<string, PollDraft>>({});
  const [activeDraftKey, setActiveDraftKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [posting, setPosting] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  const [polls, setPolls] = useState<PollItem[]>([]);
  const [activePollCount, setActivePollCount] = useState(0);
  const [busyAction, setBusyAction] = useState("");
  const [currentUserId, setCurrentUserId] = useState("");

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        return await res.json();
      })
      .then((data) => {
        if (data?.id) setCurrentUserId(String(data.id));
      })
      .catch(() => {
        // Dashboard poll triggers still work without explicit user id.
      });
  }, []);

  useEffect(() => {
    fetchApi(`/guilds/${guildId}/polls`)
      .then((data) => {
        const source = data && typeof data === "object" ? data : {};
        const normalized: Record<string, PollDraft> = {};

        for (const [key, value] of Object.entries(source)) {
          normalized[key] = normalizeDraft(value);
        }

        if (Object.keys(normalized).length === 0) {
          normalized["Poll 1"] = { ...DEFAULT_DRAFT, name: "Poll 1" };
        }

        setDrafts(normalized);
        setActiveDraftKey(Object.keys(normalized)[0] || "");
      })
      .catch(() => toast("Failed to load poll drafts", "error"))
      .finally(() => setInitialLoadComplete(true));
  }, [guildId, toast]);

  const persistDrafts = useCallback(async (nextDrafts: Record<string, PollDraft>) => {
    await fetchApi(`/guilds/${guildId}/polls`, undefined, {
      method: "PUT",
      body: JSON.stringify(nextDrafts),
    });
    setLastSaved(new Date());
  }, [guildId]);

  const loadPollStatus = useCallback(async (silent = false) => {
    try {
      const data = (await fetchApi(`/guilds/${guildId}/polls/status`)) as PollStatusResponse;
      const list = Array.isArray(data?.items) ? data.items : [];
      setPolls(list);
      setActivePollCount(Number(data?.active_count || 0));
    } catch {
      if (!silent) {
        toast("Failed to load poll status", "error");
      }
    }
  }, [guildId, toast]);

  useEffect(() => {
    loadPollStatus(true);
    const timer = window.setInterval(() => {
      loadPollStatus(true);
    }, 20000);

    return () => window.clearInterval(timer);
  }, [loadPollStatus]);

  useDebouncedAutoSave({
    value: drafts,
    enabled: initialLoadComplete,
    contextKey: guildId,
    delay: 1500,
    onSave: persistDrafts,
    onError: (err: any) => toast(err?.message || "Auto-save failed for poll drafts", "error"),
  });

  const handleSave = async () => {
    setSaving(true);
    try {
      await persistDrafts(drafts);
      toast("Poll drafts saved!");
    } catch (err: any) {
        toast(err?.message || "Failed to save poll drafts.", "error");
      } finally {
      setSaving(false);
    }
  };

  const activeDraft = drafts[activeDraftKey];
  const cleanedOptions = (activeDraft?.options || []).map((opt) => opt.trim()).filter(Boolean).slice(0, 10);
  const canPost = Boolean(activeDraft?.channel_id && activeDraft?.question.trim().length >= 5 && cleanedOptions.length >= 2);
  const endedPollCount = polls.filter((item) => item.ended).length;
  const activePolls = polls.filter((item) => !item.ended);

  const updateDraft = (patch: Partial<PollDraft>) => {
    if (!activeDraftKey) return;
    setDrafts((prev) => ({
      ...prev,
      [activeDraftKey]: {
        ...prev[activeDraftKey],
        ...patch,
      },
    }));
  };

  const addDraft = () => {
    const nextIndex = Object.keys(drafts).length + 1;
    let key = `Poll ${nextIndex}`;
    while (drafts[key]) {
      key = `Poll ${Math.floor(Math.random() * 10000)}`;
    }

    setDrafts((prev) => ({
      ...prev,
      [key]: {
        ...DEFAULT_DRAFT,
        name: key,
      },
    }));
    setActiveDraftKey(key);
  };

  const removeDraft = (key: string) => {
    const updated = { ...drafts };
    delete updated[key];

    if (Object.keys(updated).length === 0) {
      updated["Poll 1"] = { ...DEFAULT_DRAFT, name: "Poll 1" };
    }

    setDrafts(updated);
    setActiveDraftKey(Object.keys(updated)[0] || "");
  };

  const addOption = () => {
    if (!activeDraft) return;
    if ((activeDraft.options || []).length >= 10) {
      toast("Poll supports up to 10 options.", "error");
      return;
    }
    updateDraft({ options: [...(activeDraft.options || []), `Option ${(activeDraft.options || []).length + 1}`] });
  };

  const updateOption = (index: number, value: string) => {
    if (!activeDraft) return;
    const options = [...(activeDraft.options || [])];
    options[index] = value;
    updateDraft({ options });
  };

  const removeOption = (index: number) => {
    if (!activeDraft) return;
    const options = (activeDraft.options || []).filter((_, idx) => idx !== index);
    if (options.length < 2) {
      toast("A poll needs at least 2 options.", "error");
      return;
    }
    updateDraft({ options });
  };

  const postPoll = async () => {
    if (!activeDraft) return;

    const question = activeDraft.question.trim();
    const options = (activeDraft.options || []).map((opt) => opt.trim()).filter(Boolean).slice(0, 10);
    if (!activeDraft.channel_id) {
      toast("Select a target channel first.", "error");
      return;
    }
    if (question.length < 5) {
      toast("Question must be at least 5 characters.", "error");
      return;
    }
    if (options.length < 2) {
      toast("Add at least 2 valid options.", "error");
      return;
    }

    setPosting(true);
    try {
      await fetchApi("/trigger/create_poll", undefined, {
        method: "POST",
        body: JSON.stringify({
          guild_id: guildId,
          payload: {
            channel_id: activeDraft.channel_id,
            question,
            options,
            duration_hours: activeDraft.duration_hours || 24,
            multiple: Boolean(activeDraft.multiple),
            created_by_user_id: currentUserId || undefined,
          },
        }),
      });
      toast("Poll posted! Members will see live results right after voting.");
      await loadPollStatus(true);
    } catch (err: any) {
      toast(`Failed to post poll: ${err.message}`, "error");
    } finally {
      setPosting(false);
    }
  };

  const endPollNow = async (messageId?: string | null, channelId?: string | null) => {
    if (!messageId) return;

    const actionKey = `end:${messageId}`;
    setBusyAction(actionKey);
    try {
      await fetchApi("/trigger/end_poll", undefined, {
        method: "POST",
        body: JSON.stringify({
          guild_id: guildId,
          payload: {
            message_id: messageId,
            channel_id: channelId || undefined,
            ended_by_user_id: currentUserId || undefined,
          },
        }),
      });
      toast("Poll ended successfully.");
      await loadPollStatus(true);
    } catch (err: any) {
      toast(`Failed to end poll: ${err.message}`, "error");
    } finally {
      setBusyAction("");
    }
  };

  const [tab, setTab] = useState<"compose" | "live">("compose");

  return (
    <div className="flex flex-col gap-6 pb-28">
      <PageTitle
        icon={BarChart3Icon}
        title="Polls"
        description="Discord-native polls with live vote updates and results hidden until members vote."
        actions={
          <Button className="rounded-full" onClick={postPoll} disabled={posting || !canPost}>
            <SendIcon className="mr-1.5 h-4 w-4" /> {posting ? "Posting..." : "Post poll"}
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Drafts" value={Object.keys(drafts).length} icon={PlusIcon} />
        <StatCard label="Active polls" value={activePollCount} icon={VoteIcon} />
        <StatCard label="Ended" value={endedPollCount} icon={Clock3Icon} />
        <StatCard label="Draft ready" value={canPost ? "Yes" : "No"} icon={SendIcon} />
      </div>

      <UnderlineTabs
        value={tab}
        onChange={setTab}
        tabs={[{ value: "compose", label: "Composer", icon: PlusIcon }, { value: "live", label: `Live polls (${activePolls.length})`, icon: VoteIcon }]}
      />

      {tab === "compose" && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {Object.keys(drafts).map((key) => {
              const on = activeDraftKey === key;
              return (
                <span key={key} className={`group inline-flex items-center rounded-full pl-4 pr-1.5 text-sm transition ${on ? "bg-white text-neutral-900" : "bg-white/[0.07] text-slate-300 hover:bg-white/[0.12]"}`}>
                  <button type="button" onClick={() => setActiveDraftKey(key)} className="max-w-[180px] truncate py-1.5 pr-2">{drafts[key].name || key}</button>
                  <button type="button" onClick={() => removeDraft(key)} aria-label="Delete draft" className={`flex h-6 w-6 items-center justify-center rounded-full opacity-60 hover:opacity-100 ${on ? "hover:bg-black/10" : "hover:bg-white/10"}`}>
                    <XIcon className="h-3.5 w-3.5" />
                  </button>
                </span>
              );
            })}
            <button type="button" onClick={addDraft} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-dashed border-white/20 px-3 text-sm text-muted-foreground hover:text-white">
              <PlusIcon className="h-3.5 w-3.5" /> New draft
            </button>
          </div>

          {!activeDraft ? (
            <div className="py-16 text-center text-sm text-muted-foreground">Select a draft.</div>
          ) : (
            <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
              <div className="space-y-6 xl:col-span-7">
                <SettingCard icon={VoteIcon} title="Question" description="Keep it short and answerable.">
                  <div className="space-y-4">
                    <Input value={activeDraft.name} onChange={(e) => updateDraft({ name: e.target.value })} placeholder="Draft name, e.g. Weekly Balance Poll" />
                    <Textarea value={activeDraft.question} onChange={(e) => updateDraft({ question: e.target.value })} placeholder="What should we focus less on in next week's updates?" className="min-h-[96px]" />
                  </div>
                </SettingCard>

                <SettingCard
                  icon={ListIcon}
                  title="Answers"
                  description={`${cleanedOptions.length} of 10`}
                  aside={<Button variant="outline" size="sm" className="rounded-full" onClick={addOption} disabled={(activeDraft.options || []).length >= 10}><PlusIcon className="mr-1 h-3.5 w-3.5" /> Add</Button>}
                >
                  <div className="space-y-2">
                    {(activeDraft.options || []).map((option, index) => (
                      <div key={index} className="flex items-center gap-2">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.07] text-xs font-semibold text-slate-300">{index + 1}</span>
                        <Input value={option} onChange={(e) => updateOption(index, e.target.value)} placeholder={`Option ${index + 1}`} />
                        <button type="button" onClick={() => removeOption(index)} disabled={(activeDraft.options || []).length <= 2} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-rose-400 transition hover:bg-rose-500/10 disabled:opacity-30">
                          <Trash2Icon className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </SettingCard>
              </div>

              <div className="space-y-6 xl:sticky xl:top-20 xl:col-span-5">
                <SettingCard icon={SettingsIcon} title="Delivery" description="Where and for how long.">
                  <div className="space-y-4">
                    <div>
                      <label className="mb-2 block text-sm font-medium text-white">Channel</label>
                      <ChannelSelect guildId={guildId} value={activeDraft.channel_id || ""} onChange={(id) => updateDraft({ channel_id: id })} placeholder="Select channel..." />
                    </div>
                    <RangeField label="Duration" value={activeDraft.duration_hours || 24} min={1} max={168} onChange={(v) => updateDraft({ duration_hours: v })} unit="h" />
                    <SwitchRow title="Multiple answers" description="Members can pick more than one" checked={Boolean(activeDraft.multiple)} onChange={(v) => updateDraft({ multiple: v })} />
                  </div>
                </SettingCard>

                <SettingCard icon={EyeIcon} title="Preview" description="As it appears in Discord.">
                  <div className="rounded-xl bg-[#313338] p-4">
                    <p className="text-sm font-semibold leading-relaxed text-[#f2f3f5]">{activeDraft.question?.trim() || "Your poll question will appear here..."}</p>
                    <div className="mt-3 space-y-2">
                      {(cleanedOptions.length ? cleanedOptions : ["Add options to preview."]).map((option, idx) => (
                        <div key={idx} className="flex items-center gap-3 rounded-lg bg-[#404249] px-3 py-2 text-sm text-[#f2f3f5]">
                          <span className={`h-4 w-4 shrink-0 border-2 border-[#80848e] ${activeDraft.multiple ? "rounded" : "rounded-full"}`} />
                          {option}
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 flex items-center justify-between text-xs text-[#b5bac1]">
                      <span>{activeDraft.multiple ? "Select one or more answers" : "Select one answer"}</span>
                      <span className="flex items-center gap-1.5"><Clock3Icon className="h-3.5 w-3.5" /> {activeDraft.duration_hours || 24}h</span>
                    </div>
                  </div>
                </SettingCard>
              </div>
            </div>
          )}
        </>
      )}

      {tab === "live" && (
        <SettingCard
          icon={VoteIcon}
          title="Live polls"
          description="Active polls, refreshed every 20 seconds."
          aside={<Button variant="outline" size="sm" className="rounded-full" onClick={() => loadPollStatus(false)}><RefreshCcwIcon className="mr-1.5 h-3.5 w-3.5" /> Refresh</Button>}
        >
          {activePolls.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 py-12 text-center text-sm text-muted-foreground">
              No active polls right now. Post one from the composer.
            </div>
          ) : (
            <ul className="space-y-3">
              {activePolls.map((item) => {
                const label = pollStatusLabel(item);
                const messageId = item.message_id || "";
                const channelId = item.channel_id || undefined;
                const optionCount = Array.isArray(item.options) ? item.options.length : 0;
                return (
                  <li key={messageId || `${item.question}-${item.end_at}`} className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-white/[0.045] p-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-white">{item.question || "Untitled Poll"}</p>
                        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${label === "Active" ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>{label}</span>
                      </div>
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        {optionCount} options · {item.multiple ? "multiple answers" : "single answer"} · ends in {formatRemaining(item.end_at)} ({formatAbsoluteTime(item.end_at)})
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {item.jump_url && <a href={item.jump_url} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center rounded-full bg-white/[0.07] px-4 text-xs font-medium text-white transition hover:bg-white/[0.12]">Open</a>}
                      <Button variant="outline" size="sm" className="rounded-full" disabled={busyAction === `end:${messageId}` || !messageId} onClick={() => endPollNow(messageId, channelId)}>
                        <PlayIcon className="mr-1.5 h-3.5 w-3.5" /> {busyAction === `end:${messageId}` ? "Ending..." : "End now"}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </SettingCard>
      )}

      <SaveBar saving={saving} lastSaved={lastSaved} onSave={handleSave} label="Save drafts" />
    </div>
  );
}
