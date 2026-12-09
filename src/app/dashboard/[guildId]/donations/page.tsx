"use client";

import { useEffect, useRef, useState, use } from "react";
import { Button } from "@/components/ui/button";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { ChannelSelect, RoleSelect } from "@/components/ui/discord-selects";
import { Input } from "@/components/ui/input";
import { AdvancedEmbedEditor } from "@/components/ui/embed-editor";
import { StatusBanner, Readout, SettingCard, SwitchRow, UnderlineTabs, SaveBar } from "@/components/ui/kit";
import { Heart, HeartIcon, MessageSquareIcon, SlidersHorizontalIcon, UsersIcon, SendIcon, HashIcon, CoinsIcon, BellIcon, CrownIcon } from "lucide-react";

interface DonationSettings {
  enabled: boolean;
  channel_id: string;
  message_id?: string;
  announce_channel_id: string;
  title: string;
  description: string;
  button_label: string;
  embed_color?: string | null;
  embed_thumbnail?: string | null;
  embed_image?: string | null;
  embed_footer?: string | null;
  min_amount: number;
  max_amount: number; // 0 = no maximum
  donor_role_id: string;
  role_min_total: number;
  announce: boolean;
  dm_thanks: boolean;
  bump_panel: boolean;
}

interface DonationStats {
  total_raised: string;
  donation_count: number;
  donor_count: number;
  recent: { user_id: string; amount: string; note: string; finished_at?: string }[];
}

interface DonationsResponse {
  settings: DonationSettings;
  stats: DonationStats;
  paypal: { configured: boolean; sandbox: boolean };
}

const LABEL = "mb-2 block text-sm font-medium text-foreground";

export default function DonationsPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = use(params);
  const { toast } = useToast();

  const [settings, setSettings] = useState<DonationSettings | null>(null);
  const [stats, setStats] = useState<DonationStats | null>(null);
  const [paypal, setPaypal] = useState<DonationsResponse["paypal"] | null>(null);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [autoState, setAutoState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const lastSavedRef = useRef("");

  // message_id is set by publishing, not by editing, so it never counts as an unsaved change.
  const comparable = (s: DonationSettings) => JSON.stringify({ ...s, message_id: undefined });

  useEffect(() => {
    fetchApi(`/guilds/${guildId}/donations`)
      .then((data: DonationsResponse) => {
        lastSavedRef.current = comparable(data.settings);
        setSettings(data.settings);
        setStats(data.stats);
        setPaypal(data.paypal);
      })
      .catch(() => toast("Failed to load donation settings", "error"));
  }, [guildId, toast]);

  // Auto-save: persist 800ms after the last edit. Invalid limits are skipped (manual save explains why).
  useEffect(() => {
    if (!settings) return;
    const snapshot = comparable(settings);
    if (snapshot === lastSavedRef.current) return;
    if (settings.min_amount < 1 || (settings.max_amount > 0 && settings.max_amount < settings.min_amount)) return;

    const timer = setTimeout(async () => {
      setAutoState("saving");
      try {
        await fetchApi(`/guilds/${guildId}/donations`, undefined, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(settings),
        });
        lastSavedRef.current = snapshot;
        setAutoState("saved");
      } catch {
        setAutoState("error");
      }
    }, 800);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings, guildId]);

  if (!settings) {
    return <div className="glass-card rounded-xl p-6 text-muted-foreground">Loading...</div>;
  }

  const update = <K extends keyof DonationSettings>(key: K, val: DonationSettings[K]) =>
    setSettings((prev) => (prev ? { ...prev, [key]: val } : prev));

  const toNumber = (raw: string) => {
    const n = parseFloat(raw.replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  };

  const handleSave = async (): Promise<boolean> => {
    if (settings.min_amount < 1) {
      toast("Minimum amount cannot be below 1 EUR.", "error");
      return false;
    }
    if (settings.max_amount > 0 && settings.max_amount < settings.min_amount) {
      toast("Maximum must be empty (no limit) or at least the minimum.", "error");
      return false;
    }
    setSaving(true);
    try {
      await fetchApi(`/guilds/${guildId}/donations`, undefined, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      lastSavedRef.current = comparable(settings);
      setAutoState("saved");
      toast("Donation settings saved!");
      return true;
    } catch (e: any) {
      toast(e?.message || "Failed to save settings.", "error");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!settings.channel_id) {
      toast("Select a panel channel first.", "error");
      return;
    }
    if (!(await handleSave())) return;
    setPublishing(true);
    try {
      const res = await fetchApi(`/trigger/donation_publish`, undefined, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guild_id: guildId, payload: {} }),
      });
      if (res?.message_id) update("message_id", String(res.message_id));
      toast(res?.message || "Panel published.");
    } catch (e: any) {
      toast(`Failed to publish panel: ${e.message}`, "error");
    } finally {
      setPublishing(false);
    }
  };

  const live = !!settings.message_id;

  const [tab, setTab] = useState<"panel" | "rules" | "donors">("panel");
  const paypalLabel = !paypal?.configured ? "Not configured" : paypal.sandbox ? "Sandbox" : "Live";

  return (
    <div className="flex flex-col gap-6 pb-28">
      <StatusBanner
        icon={Heart}
        active={settings.enabled}
        title="Donations"
        description="A PayPal donation panel. Members give any amount between your limits and can earn a donor role."
        onToggle={(v) => update("enabled", v)}
      >
        <Readout label="Total raised" value={`€${stats?.total_raised ?? "0.00"}`} />
        <Readout label="Donations / donors" value={`${stats?.donation_count ?? 0} / ${stats?.donor_count ?? 0}`} />
        <Readout label="PayPal" value={paypalLabel} />
        <Readout label="Panel" value={live ? "Live" : "Not posted"} />
      </StatusBanner>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <UnderlineTabs
          className="min-w-[280px] flex-1"
          value={tab}
          onChange={setTab}
          tabs={[{ value: "panel", label: "Panel", icon: MessageSquareIcon }, { value: "rules", label: "Amounts & behaviour", icon: SlidersHorizontalIcon }, { value: "donors", label: "Donors", icon: UsersIcon }]}
        />
        <div className="flex items-center gap-3 pb-2">
          {autoState !== "idle" && <span className={`text-xs ${autoState === "error" ? "text-rose-400" : "text-muted-foreground"}`}>{autoState === "saving" ? "Saving..." : autoState === "saved" ? "All changes saved" : "Auto-save failed"}</span>}
          <Button size="sm" className="rounded-full" onClick={handlePublish} disabled={publishing}>
            <SendIcon className="mr-1.5 h-3.5 w-3.5" /> {publishing ? "Publishing..." : live ? "Update live panel" : "Post panel"}
          </Button>
        </div>
      </div>

      {tab === "panel" && (
        <>
          <SettingCard icon={HashIcon} title="Where" description="Panel placement and button text.">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label className={LABEL}>Panel channel</label>
                <ChannelSelect guildId={guildId} value={settings.channel_id || ""} onChange={(id) => update("channel_id", id)} placeholder="Post donation panel in..." />
              </div>
              <div>
                <label className={LABEL}>Thank-you channel</label>
                <ChannelSelect guildId={guildId} value={settings.announce_channel_id || ""} onChange={(id) => update("announce_channel_id", id)} placeholder="Defaults to panel channel" />
              </div>
              <div>
                <label className={LABEL}>Button label</label>
                <Input value={settings.button_label || ""} onChange={(e) => update("button_label", e.target.value)} placeholder="Donate" />
              </div>
            </div>
          </SettingCard>
          <AdvancedEmbedEditor
            config={{
              title: settings.title,
              description: settings.description,
              color: settings.embed_color ?? "",
              thumbnail_url: settings.embed_thumbnail || "",
              image_url: settings.embed_image || "",
              footer: settings.embed_footer ?? "",
            }}
            onChange={(k, val) => {
              if (k === "title") update("title", val);
              else if (k === "description") update("description", val);
              else if (k === "color") update("embed_color", val);
              else if (k === "thumbnail_url") update("embed_thumbnail", val);
              else if (k === "image_url") update("embed_image", val);
              else if (k === "footer") update("embed_footer", val);
            }}
          />
        </>
      )}

      {tab === "rules" && (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
          <SettingCard icon={CoinsIcon} title="Amount limits (EUR)" description="Donors see these in the amount pop-up. Changes apply as soon as they auto-save.">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className={LABEL}>Minimum (at least 1)</label>
                <Input type="number" min={1} step="0.5" value={settings.min_amount} onChange={(e) => update("min_amount", toNumber(e.target.value))} />
              </div>
              <div>
                <label className={LABEL}>Maximum (0 = none)</label>
                <Input type="number" min={0} step="1" value={settings.max_amount || ""} placeholder="No maximum" onChange={(e) => update("max_amount", toNumber(e.target.value))} />
              </div>
            </div>
          </SettingCard>
          <SettingCard icon={BellIcon} title="Behaviour" description="What happens after someone donates.">
            <div className="space-y-3">
              <SwitchRow title="Announce donations" description="Post in the thank-you channel" checked={settings.announce} onChange={(v) => update("announce", v)} />
              <SwitchRow title="DM a thank-you" description="Send the donor a private message" checked={settings.dm_thanks} onChange={(v) => update("dm_thanks", v)} />
              <SwitchRow title="Keep panel at the bottom" description="Re-post it under each thank-you" checked={settings.bump_panel} onChange={(v) => update("bump_panel", v)} />
            </div>
          </SettingCard>
        </div>
      )}

      {tab === "donors" && (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
          <SettingCard icon={CrownIcon} title="Donor role" description="The bot's role must sit above this role in the role list.">
            <div className="space-y-4">
              <div>
                <label className={LABEL}>Role given to donors</label>
                <RoleSelect guildId={guildId} value={settings.donor_role_id || ""} onChange={(id) => update("donor_role_id", id)} placeholder="No role" />
              </div>
              <div>
                <label className={LABEL}>Total donated needed (EUR, 0 = any)</label>
                <Input type="number" min={0} step="1" value={settings.role_min_total || ""} placeholder="0" onChange={(e) => update("role_min_total", toNumber(e.target.value))} />
              </div>
            </div>
          </SettingCard>
          <SettingCard icon={HeartIcon} title="Recent donations">
            {stats && stats.recent.length > 0 ? (
              <ul className="space-y-2">
                {stats.recent.map((d, i) => (
                  <li key={i} className="flex items-center justify-between rounded-xl bg-white/[0.045] px-4 py-3 text-sm">
                    <span className="font-mono text-muted-foreground">{d.user_id}</span>
                    <span className="font-semibold text-white">€{d.amount}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-8 text-center text-sm text-muted-foreground">No donations yet.</p>
            )}
          </SettingCard>
        </div>
      )}

      <SaveBar saving={saving} lastSaved={null} onSave={handleSave} />
    </div>
  );
}
