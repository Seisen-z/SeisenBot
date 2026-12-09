"use client";

import { use, useEffect, useState } from "react";
import { PageTitle } from "@/components/ui/kit";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { ChannelMultiSelect, RoleSelect } from "@/components/ui/discord-selects";
import { KeyRoundIcon, RefreshCcwIcon, PlusIcon, TrashIcon } from "lucide-react";

// text, voice, category-less announcement, stage, forum
const CHANNEL_ACCESS_TYPES = [0, 2, 5, 13, 15];

type ChannelAccessMapping = {
  id: string;
  role_id: string;
  channel_ids: string[];
  view_channel: boolean;
  send_messages: boolean;
};

type ChannelAccessConfig = {
  enabled: boolean;
  mappings: ChannelAccessMapping[];
};

const DEFAULT_CONFIG: ChannelAccessConfig = {
  enabled: true,
  mappings: [],
};

function makeMappingId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export default function ChannelAccessPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = use(params);
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [config, setConfig] = useState<ChannelAccessConfig>(DEFAULT_CONFIG);

  const loadAll = async (silent = false) => {
    try {
      const cfg = await fetchApi(`/guilds/${guildId}/channel_access`);
      setConfig({
        ...DEFAULT_CONFIG,
        ...cfg,
        mappings: Array.isArray(cfg?.mappings)
          ? cfg.mappings.map((m: any) => ({ ...m, channel_ids: Array.isArray(m?.channel_ids) ? m.channel_ids : [] }))
          : [],
      });
    } catch (err: any) {
      if (!silent) toast(`Failed to load channel access settings: ${err?.message || "Unknown error"}`, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guildId]);

  const saveConfig = async () => {
    setSaving(true);
    try {
      const next: ChannelAccessConfig = {
        ...config,
        mappings: config.mappings.filter((m) => m.role_id && m.channel_ids.length > 0),
      };
      const result = await fetchApi(`/guilds/${guildId}/channel_access`, undefined, {
        method: "PUT",
        body: JSON.stringify(next),
      });
      setConfig(next);
      const applied = Number(result?.sync?.applied || 0);
      const failed = Number(result?.sync?.failed || 0);
      if (failed > 0) {
        toast(`Saved, but ${failed} channel(s) failed to sync (check the role/channels still exist).`, "error");
      } else {
        toast(`Saved and synced ${applied} channel(s) to Discord.`);
      }
    } catch (err: any) {
      toast(`Failed to save settings: ${err?.message || "Unknown error"}`, "error");
    } finally {
      setSaving(false);
    }
  };

  const syncNow = async () => {
    setSyncing(true);
    try {
      const result = await fetchApi(`/guilds/${guildId}/channel_access/sync`, undefined, { method: "POST" });
      const applied = Number(result?.applied || 0);
      const failed = Number(result?.failed || 0);
      toast(failed > 0 ? `Synced ${applied} channel(s), ${failed} failed.` : `Synced ${applied} channel(s).`);
    } catch (err: any) {
      toast(`Sync failed: ${err?.message || "Unknown error"}`, "error");
    } finally {
      setSyncing(false);
    }
  };

  const addMapping = () => {
    setConfig((prev) => ({
      ...prev,
      mappings: [
        ...prev.mappings,
        { id: makeMappingId(), role_id: "", channel_ids: [], view_channel: true, send_messages: true },
      ],
    }));
  };

  const updateMapping = (id: string, patch: Partial<ChannelAccessMapping>) => {
    setConfig((prev) => ({
      ...prev,
      mappings: prev.mappings.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));
  };

  const removeMapping = (id: string) => {
    setConfig((prev) => ({ ...prev, mappings: prev.mappings.filter((m) => m.id !== id) }));
  };

  const totalChannels = config.mappings.reduce((sum, m) => sum + m.channel_ids.length, 0);

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageTitle
        icon={KeyRoundIcon}
        title="Channel Access"
        description="Give a role access to specific channels. Discord enforces it natively, for current and future role holders."
        actions={
          <>
            <Button variant="outline" size="sm" className="rounded-full" onClick={() => loadAll(false)}>
              <RefreshCcwIcon className="h-3.5 w-3.5" /> Refresh
            </Button>
            <Button variant="outline" size="sm" className="rounded-full" onClick={syncNow} disabled={syncing}>
              {syncing ? "Syncing..." : "Sync now"}
            </Button>
            <Button size="sm" className="rounded-full" onClick={saveConfig} disabled={saving}>
              {saving ? "Saving..." : "Save & sync"}
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-3 divide-x divide-white/[0.06] rounded-2xl border border-white/[0.06] bg-card">
        {[
          { v: config.mappings.length, l: "Role mappings" },
          { v: totalChannels, l: "Channels covered" },
          { v: config.mappings.filter((m) => m.role_id && m.channel_ids.length).length, l: "Complete rules" },
        ].map((x) => (
          <div key={x.l} className="px-6 py-4">
            <p className="text-2xl font-semibold tracking-tight text-white">{x.v}</p>
            <p className="text-xs text-muted-foreground">{x.l}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-white/[0.06] bg-card">
        <div className="hidden grid-cols-[280px_minmax(0,1fr)_auto_40px] items-center gap-4 border-b border-white/[0.06] px-5 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground lg:grid">
          <span>Role</span>
          <span>Can access</span>
          <span>Permissions</span>
          <span />
        </div>

        {loading ? (
          <p className="p-6 text-sm text-muted-foreground">Loading...</p>
        ) : config.mappings.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.06] text-slate-300"><KeyRoundIcon className="h-5 w-5" /></span>
            <p className="text-base font-semibold text-white">No role mappings yet</p>
            <p className="max-w-sm text-sm text-muted-foreground">Add a rule to unlock channels for a role, e.g. the OG role → the OG lounge and OG voice channel.</p>
          </div>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {config.mappings.map((mapping) => (
              <li key={mapping.id} className="grid items-start gap-4 px-5 py-4 lg:grid-cols-[280px_minmax(0,1fr)_auto_40px]">
                <div>
                  <p className="mb-1.5 text-xs text-muted-foreground lg:hidden">Role</p>
                  <RoleSelect guildId={guildId} value={mapping.role_id} onChange={(id) => updateMapping(mapping.id, { role_id: id })} />
                </div>
                <div>
                  <p className="mb-1.5 text-xs text-muted-foreground lg:hidden">Can access</p>
                  <ChannelMultiSelect
                    guildId={guildId}
                    value={mapping.channel_ids}
                    onChange={(ids) => updateMapping(mapping.id, { channel_ids: ids })}
                    types={CHANNEL_ACCESS_TYPES}
                    placeholder="Select channels (text, voice, announcement, stage, forum)..."
                  />
                </div>
                <div className="flex items-center gap-2 lg:h-10">
                  {([["view_channel", "View"], ["send_messages", "Send"]] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => updateMapping(mapping.id, { [key]: !mapping[key] })}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors ${mapping[key] ? "bg-white text-neutral-900" : "bg-white/[0.07] text-muted-foreground hover:text-white"}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${mapping[key] ? "bg-emerald-600" : "bg-white/30"}`} />
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  title="Remove mapping"
                  onClick={() => removeMapping(mapping.id)}
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-rose-500/10 hover:text-rose-400"
                >
                  <TrashIcon className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <button onClick={addMapping} className="flex w-full items-center justify-center gap-2 rounded-b-2xl border-t border-white/[0.06] py-4 text-sm font-medium text-muted-foreground transition-colors hover:bg-white/[0.03] hover:text-white">
          <PlusIcon className="h-4 w-4" /> Add role mapping
        </button>
      </div>
    </div>
  );
}
