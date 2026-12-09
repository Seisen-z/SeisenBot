"use client";

import { useCallback, useEffect, useMemo, useState, use } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { ChannelSelect, RoleSelect } from "@/components/ui/discord-selects";
import { StatusBanner, Readout, SettingCard, OptionTiles, SaveBar } from "@/components/ui/kit";
import { useDebouncedAutoSave } from "@/hooks/use-debounced-auto-save";
import { BellRingIcon, PlusIcon, RssIcon, Trash2Icon, PlayIcon, MusicIcon, HashIcon, FlaskConicalIcon } from "lucide-react";

type SocialPlatform = "youtube" | "tiktok" | "rss";

interface SocialMonitor {
  name?: string | null;
  platform: SocialPlatform;
  source: string;
  channel_id?: string | null;
  role_id?: string | null;
  enabled: boolean;
  last_entry_id?: string | null;
  last_checked_at?: string | null;
  last_posted_at?: string | null;
  last_error?: string | null;
}

interface SocialHealth {
  guild_monitor_count: number;
  enabled_monitor_count: number;
  loop_healthy: boolean;
  is_stale: boolean;
  age_seconds: number | null;
  loop_started_at: string | null;
  last_poll_started: string | null;
  last_poll_finished: string | null;
  last_poll_seconds: number | null;
  last_notifications: number;
  last_error: string | null;
}

interface SocialTestResult {
  status: string;
  checked_at: string;
  resolved_source_url: string;
  latest_entry?: {
    id?: string | null;
    title?: string | null;
    author?: string | null;
    link?: string | null;
    thumbnail?: string | null;
    published_at?: string | null;
  };
}

const DEFAULT_MONITOR: SocialMonitor = {
  name: "",
  platform: "youtube",
  source: "",
  channel_id: "",
  role_id: "",
  enabled: true,
  last_entry_id: null,
  last_checked_at: null,
  last_posted_at: null,
  last_error: null,
};

function normalizeMonitor(raw: any): SocialMonitor {
  const platformRaw = String(raw?.platform || "rss").toLowerCase();
  const platform: SocialPlatform =
    platformRaw === "youtube" || platformRaw === "tiktok" ? platformRaw : "rss";

  return {
    ...DEFAULT_MONITOR,
    ...raw,
    platform,
    source: String(raw?.source || ""),
    name: raw?.name ? String(raw.name) : "",
    channel_id: raw?.channel_id ? String(raw.channel_id) : "",
    role_id: raw?.role_id ? String(raw.role_id) : "",
    enabled: Boolean(raw?.enabled ?? true),
    last_entry_id: raw?.last_entry_id ? String(raw.last_entry_id) : null,
    last_checked_at: raw?.last_checked_at ? String(raw.last_checked_at) : null,
    last_posted_at: raw?.last_posted_at ? String(raw.last_posted_at) : null,
    last_error: raw?.last_error ? String(raw.last_error) : null,
  };
}

export default function SocialNotificationsPage({ params }: { params: Promise<{ guildId: string }> }) {
  const resolvedParams = use(params);
  const guildId = resolvedParams.guildId;
  const { toast } = useToast();

  const [monitors, setMonitors] = useState<SocialMonitor[]>([]);
  const [activeIdx, setActiveIdx] = useState<number>(-1);
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  const [testingSource, setTestingSource] = useState(false);
  const [postingTest, setPostingTest] = useState(false);
  const [lastTestResult, setLastTestResult] = useState<SocialTestResult | null>(null);

  const [health, setHealth] = useState<SocialHealth | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);

  const loadHealth = useCallback(async (silent = false) => {
    try {
      const data = await fetchApi(`/guilds/${guildId}/social/health`);
      setHealth(data as SocialHealth);
    } catch {
      if (!silent) toast("Failed to load social monitor status", "error");
    } finally {
      setHealthLoading(false);
    }
  }, [guildId, toast]);

  useEffect(() => {
    let mounted = true;

    fetchApi(`/guilds/${guildId}/social`)
      .then((data) => {
        const list = Array.isArray(data) ? data.map(normalizeMonitor) : [];
        if (!mounted) return;
        setMonitors(list);
        if (list.length > 0) setActiveIdx(0);
      })
      .catch(() => {
        if (mounted) toast("Failed to load social monitors", "error");
      })
      .finally(() => {
        if (mounted) setInitialLoadComplete(true);
      });

    loadHealth(true);
    const timer = window.setInterval(() => {
      loadHealth(true);
    }, 30000);

    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [guildId, loadHealth, toast]);

  useEffect(() => {
    setLastTestResult(null);
  }, [activeIdx]);

  const persistMonitors = useCallback(async (nextMonitors: SocialMonitor[]) => {
    await fetchApi(`/guilds/${guildId}/social`, undefined, {
      method: "PUT",
      body: JSON.stringify(
        nextMonitors.map((monitor) => ({
          name: monitor.name || null,
          platform: monitor.platform,
          source: monitor.source || "",
          channel_id: monitor.channel_id || null,
          role_id: monitor.role_id || null,
          enabled: Boolean(monitor.enabled),
          last_entry_id: monitor.last_entry_id || null,
          last_checked_at: monitor.last_checked_at || null,
          last_posted_at: monitor.last_posted_at || null,
          last_error: monitor.last_error || null,
        }))
      ),
    });

    setLastSaved(new Date());
  }, [guildId]);

  useDebouncedAutoSave({
    value: monitors,
    enabled: initialLoadComplete,
    contextKey: guildId,
    delay: 1500,
    onSave: persistMonitors,
    onError: (err: any) => toast(err?.message || "Auto-save failed for social monitors", "error"),
  });

  const handleSave = async () => {
    setSaving(true);
    try {
      await persistMonitors(monitors);
      toast("Social monitors saved!");
    } catch (err: any) {
        toast(err?.message || "Failed to save social monitors.", "error");
      } finally {
      setSaving(false);
    }
  };

  const toDisplayError = (error: unknown) => {
    if (error instanceof Error && error.message) {
      return error.message.replace(/^API Error\s+\d+:\s*/i, "").trim() || "Unknown error.";
    }
    return "Unknown error.";
  };

  const handleTestSource = async () => {
    if (!activeMonitor || activeIdx < 0) {
      toast("Select a source to test first.", "error");
      return;
    }

    setTestingSource(true);
    setLastTestResult(null);

    try {
      const result = (await fetchApi(`/guilds/${guildId}/social/test`, undefined, {
        method: "POST",
        body: JSON.stringify({
          name: activeMonitor.name || null,
          platform: activeMonitor.platform,
          source: activeMonitor.source || "",
          channel_id: activeMonitor.channel_id || null,
          role_id: activeMonitor.role_id || null,
          enabled: Boolean(activeMonitor.enabled),
        }),
      })) as SocialTestResult;

      const nowIso = new Date().toISOString();
      setLastTestResult(result);
      setMonitors((prev) => {
        if (activeIdx < 0 || activeIdx >= prev.length) return prev;
        const next = [...prev];
        next[activeIdx] = {
          ...next[activeIdx],
          last_entry_id: result.latest_entry?.id || next[activeIdx].last_entry_id || null,
          last_checked_at: result.checked_at || nowIso,
          last_error: null,
        };
        return next;
      });

      toast("Social feed test passed.");
    } catch (error) {
      const message = toDisplayError(error);
      setMonitors((prev) => {
        if (activeIdx < 0 || activeIdx >= prev.length) return prev;
        const next = [...prev];
        next[activeIdx] = {
          ...next[activeIdx],
          last_checked_at: new Date().toISOString(),
          last_error: message,
        };
        return next;
      });
      toast(`Social feed test failed: ${message}`, "error");
    } finally {
      setTestingSource(false);
    }
  };

  const handleTestPostToChannel = async () => {
    if (!activeMonitor || activeIdx < 0) {
      toast("Select a source to test first.", "error");
      return;
    }

    if (!(activeMonitor.channel_id || "").trim()) {
      toast("Select a Post Channel before sending a test post.", "error");
      return;
    }

    setPostingTest(true);

    try {
      const result = await fetchApi("/trigger/social_test_post", undefined, {
        method: "POST",
        body: JSON.stringify({
          guild_id: guildId,
          payload: {
            name: activeMonitor.name || null,
            platform: activeMonitor.platform,
            source: activeMonitor.source || "",
            channel_id: activeMonitor.channel_id || null,
            role_id: activeMonitor.role_id || null,
            enabled: Boolean(activeMonitor.enabled),
          },
        }),
      }) as {
        status?: string;
        message?: string;
        resolved_source_url?: string;
        latest_entry_id?: string;
      };

      const nowIso = new Date().toISOString();
      setMonitors((prev) => {
        if (activeIdx < 0 || activeIdx >= prev.length) return prev;
        const next = [...prev];
        next[activeIdx] = {
          ...next[activeIdx],
          last_entry_id: result?.latest_entry_id || next[activeIdx].last_entry_id || null,
          last_checked_at: nowIso,
          last_posted_at: nowIso,
          last_error: null,
        };
        return next;
      });

      toast(result?.message || "Social test post sent.");
    } catch (error) {
      const message = toDisplayError(error);
      setMonitors((prev) => {
        if (activeIdx < 0 || activeIdx >= prev.length) return prev;
        const next = [...prev];
        next[activeIdx] = {
          ...next[activeIdx],
          last_checked_at: new Date().toISOString(),
          last_error: message,
        };
        return next;
      });
      toast(`Test post failed: ${message}`, "error");
    } finally {
      setPostingTest(false);
    }
  };

  const addMonitor = () => {
    setMonitors((prev) => [...prev, { ...DEFAULT_MONITOR }]);
    setActiveIdx(monitors.length);
  };

  const removeMonitor = (index: number) => {
    const updated = monitors.filter((_, idx) => idx !== index);
    setMonitors(updated);
    if (updated.length === 0) {
      setActiveIdx(-1);
    } else if (index === activeIdx) {
      // Removed the active monitor — clamp to last item
      setActiveIdx(Math.min(activeIdx, updated.length - 1));
    } else if (index < activeIdx) {
      // Removed a monitor above the active one — shift index down to stay on same item
      setActiveIdx(activeIdx - 1);
    }
  };

  const updateMonitor = <K extends keyof SocialMonitor>(key: K, value: SocialMonitor[K]) => {
    if (activeIdx < 0) return;
    setMonitors((prev) => {
      const next = [...prev];
      next[activeIdx] = { ...next[activeIdx], [key]: value };
      return next;
    });
  };

  const activeMonitor = activeIdx >= 0 ? monitors[activeIdx] : null;
  const enabledCount = monitors.filter((m) => m.enabled).length;

  const statusLabel = useMemo(() => {
    if (healthLoading) return "Checking";
    if (health?.loop_healthy) return "Healthy";
    if (health?.last_error) return "Error";
    return "Stale";
  }, [health, healthLoading]);

  const statusDotClass = useMemo(() => {
    if (healthLoading) return "bg-slate-400";
    if (health?.loop_healthy) return "bg-emerald-400";
    if (health?.last_error) return "bg-rose-400";
    return "bg-amber-400";
  }, [health, healthLoading]);

  const sourcePlaceholder =
    activeMonitor?.platform === "youtube"
      ? "YouTube channel URL, @handle, or UC... channel id"
      : activeMonitor?.platform === "tiktok"
        ? "TikTok @username or URL (RSSHub, etc.)"
        : "RSS/Atom URL";

  const hasResolvableInput = useMemo(() => {
    if (!activeMonitor) return false;
    const sourceValue = activeMonitor.source.trim();
    return Boolean(sourceValue);
  }, [activeMonitor]);

  const formatDate = (value: string | null | undefined) => {
    if (!value) return "Never";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return "Unknown";
    return parsed.toLocaleString();
  };

  const formatAge = (seconds: number | null | undefined) => {
    if (seconds === null || seconds === undefined) return "N/A";
    if (seconds < 60) return `${seconds}s ago`;
    const mins = Math.floor(seconds / 60);
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    return `${hours}h ${mins % 60}m ago`;
  };

  const platformMeta: Record<SocialPlatform, string> = { youtube: "YouTube", tiktok: "TikTok", rss: "RSS / Atom" };

  return (
    <div className="flex flex-col gap-6 pb-28">
      <StatusBanner
        icon={BellRingIcon}
        active={!!health?.loop_healthy}
        title="Social notifications"
        description="Watch YouTube, TikTok or RSS feeds and post new uploads into a channel."
        statusLabels={[statusLabel, statusLabel]}
      >
        <Readout label="Sources" value={`${enabledCount} / ${monitors.length} on`} />
        <Readout label="Last poll" value={formatAge(health?.age_seconds)} />
        <Readout label="Poll took" value={`${health?.last_poll_seconds ?? "N/A"}s`} />
        <Readout label="Posted last loop" value={health?.last_notifications ?? 0} />
      </StatusBanner>
      {health?.last_error && <p className="-mt-3 text-xs text-rose-300">Last loop error: {health.last_error}</p>}

      <div className="flex flex-wrap items-center gap-2">
        {monitors.map((monitor, idx) => {
          const label = monitor.name || monitor.source || `${platformMeta[monitor.platform]} source`;
          const on = idx === activeIdx;
          return (
            <button key={`${monitor.platform}-${idx}`} type="button" onClick={() => setActiveIdx(idx)} className={`inline-flex items-center gap-2 rounded-full py-1.5 pl-3 pr-4 text-sm transition ${on ? "bg-white text-neutral-900" : "bg-white/[0.07] text-slate-300 hover:bg-white/[0.12]"}`}>
              <span className={`h-2 w-2 rounded-full ${monitor.enabled ? "bg-emerald-500" : "bg-slate-500"}`} />
              <span className="max-w-[200px] truncate">{label}</span>
              <span className={`text-[11px] ${on ? "text-neutral-600" : "text-muted-foreground"}`}>{platformMeta[monitor.platform]}</span>
            </button>
          );
        })}
        <button type="button" onClick={addMonitor} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-dashed border-white/20 px-4 text-sm text-muted-foreground hover:text-white"><PlusIcon className="h-3.5 w-3.5" /> Add source</button>
      </div>

      {activeMonitor ? (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
          <div className="space-y-6 xl:col-span-7">
            <SettingCard icon={RssIcon} title="Source" description="What to watch." aside={<Switch checked={activeMonitor.enabled} onChange={(v) => updateMonitor("enabled", v)} />}>
              <div className="space-y-4">
                <OptionTiles<SocialPlatform>
                  columns={3}
                  value={activeMonitor.platform}
                  onChange={(v) => updateMonitor("platform", v)}
                  options={[
                    { value: "youtube", label: "YouTube", icon: PlayIcon, tone: "danger" },
                    { value: "tiktok", label: "TikTok", icon: MusicIcon },
                    { value: "rss", label: "RSS / Atom", icon: RssIcon, tone: "warning" },
                  ]}
                />
                <div>
                  <label className="mb-2 block text-sm font-medium text-white">Display name</label>
                  <Input value={activeMonitor.name || ""} onChange={(e) => updateMonitor("name", e.target.value)} placeholder="e.g. SeisenHub YouTube" />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-white">Source</label>
                  <Input value={activeMonitor.source} onChange={(e) => updateMonitor("source", e.target.value)} placeholder={sourcePlaceholder} />
                </div>
              </div>
            </SettingCard>

            <SettingCard icon={HashIcon} title="Delivery" description="Where new posts appear.">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-white">Channel</label>
                  <ChannelSelect guildId={guildId} value={activeMonitor.channel_id || ""} onChange={(id) => updateMonitor("channel_id", id)} placeholder="Select channel..." />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-white">Ping role <span className="font-normal text-muted-foreground">(optional)</span></label>
                  <RoleSelect guildId={guildId} value={activeMonitor.role_id || ""} onChange={(id) => updateMonitor("role_id", id)} placeholder="No ping role" />
                </div>
              </div>
            </SettingCard>

            <button type="button" onClick={() => removeMonitor(activeIdx)} className="inline-flex items-center gap-2 text-sm text-rose-400 hover:text-rose-300">
              <Trash2Icon className="h-4 w-4" /> Remove this source
            </button>
          </div>

          <div className="space-y-6 xl:sticky xl:top-20 xl:col-span-5">
            <SettingCard icon={FlaskConicalIcon} title="Test & status" description="Check the feed before going live.">
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" className="rounded-full" onClick={handleTestSource} disabled={testingSource || !hasResolvableInput}>{testingSource ? "Testing..." : "Test source"}</Button>
                <Button variant="outline" size="sm" className="rounded-full" onClick={handleTestPostToChannel} disabled={postingTest || !(activeMonitor.channel_id || "").trim() || !hasResolvableInput}>{postingTest ? "Posting..." : "Post a test"}</Button>
              </div>
              <dl className="mt-5 space-y-2.5 text-sm">
                {[
                  ["Resolved source", lastTestResult?.resolved_source_url || "Run a test to see"],
                  ["Last entry ID", activeMonitor.last_entry_id || "None"],
                  ["Last checked", formatDate(activeMonitor.last_checked_at)],
                  ["Last posted", formatDate(activeMonitor.last_posted_at)],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4"><dt className="shrink-0 text-muted-foreground">{k}</dt><dd className="min-w-0 break-all text-right text-white">{v}</dd></div>
                ))}
                <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Last error</dt><dd className={`text-right ${activeMonitor.last_error ? "text-rose-300" : "text-white"}`}>{activeMonitor.last_error || "None"}</dd></div>
              </dl>
              {lastTestResult && (
                <div className="mt-5 rounded-xl bg-white/[0.045] p-4 text-sm">
                  <p className="text-xs text-muted-foreground">Latest entry · tested {formatDate(lastTestResult.checked_at)}</p>
                  <p className="mt-1 font-medium text-white">{lastTestResult.latest_entry?.title || "Unknown"}</p>
                  {lastTestResult.latest_entry?.link && <a href={lastTestResult.latest_entry.link} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs text-white underline">Open latest post</a>}
                </div>
              )}
            </SettingCard>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-white/10 py-24 text-center">
          <RssIcon className="h-10 w-10 text-slate-500" />
          <p className="text-sm text-muted-foreground">Add a source to start posting new uploads.</p>
          <Button className="rounded-full" onClick={addMonitor}><PlusIcon className="mr-2 h-4 w-4" /> New source</Button>
        </div>
      )}

      <SaveBar saving={saving} lastSaved={lastSaved} onSave={handleSave} />
    </div>
  );
}

function Switch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label="Enabled" />;
}
