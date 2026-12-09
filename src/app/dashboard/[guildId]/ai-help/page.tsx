"use client";

import { useCallback, useEffect, useState, use } from "react";
import { Button } from "@/components/ui/button";
import { fetchApi } from "@/lib/api";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { Input } from "@/components/ui/input";
import { ChannelSelect } from "@/components/ui/discord-selects";
import { PageTitle, Panel, Chip, StatCard, SwitchRow } from "@/components/ui/kit";
import { useDebouncedAutoSave } from "@/hooks/use-debounced-auto-save";
import { Trash2Icon, PlusIcon, CheckIcon, SparklesIcon } from "lucide-react";

interface AIModel {
  id: string;
  name: string;
  recommended: boolean;
}

export default function AIHelpPage({ params }: { params: Promise<{ guildId: string }> }) {
  const resolvedParams = use(params);
  const guildId = String(resolvedParams.guildId);
  const { toast } = useToast();
  const [config, setConfig] = useState<any>(null);
  const [availableModels, setAvailableModels] = useState<AIModel[]>([]);
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  const [newChannelId, setNewChannelId] = useState("");
  const [newChannelObj, setNewChannelObj] = useState<any>(null);

  useEffect(() => {
    // Load AI config
    fetchApi("/ai_help")
      .then((data) => {
        setConfig(data || {});
      })
      .catch((err) => toast("Failed to load AI Help Config", "error"))
      .finally(() => setInitialLoadComplete(true));
    
    // Load available models
    fetchApi("/ai_help/models")
      .then((data) => {
        setAvailableModels(data?.models || []);
      })
      .catch(() => {
        toast("Could not load model list (check OpenRouter API key on the bot API).", "error");
      });
  }, [toast]);

  const persistConfig = useCallback(async (nextConfig: any) => {
    await fetchApi("/ai_help", undefined, {
      method: "PUT",
      body: JSON.stringify(nextConfig),
    });
    setLastSaved(new Date());
  }, []);

  useDebouncedAutoSave({
    value: config,
    enabled: initialLoadComplete && config !== null,
    contextKey: guildId,
    delay: 1400,
    onSave: persistConfig,
    onError: (err: any) => toast(err?.message || "Auto-save failed for AI Help settings", "error"),
  });

  const handleSave = async () => {
    setSaving(true);
    try {
      await persistConfig(config);
      toast("AI Help Config Saved!");
    } catch (e: any) {
        toast(e?.message || "Failed to save AI configuration.", "error");
      } finally {
      setSaving(false);
    }
  };

  if (!config) return <div className="text-white">Loading...</div>;

  const guildConfig = config.guilds?.[guildId] || { enabled: false, targets: [], system_instructions: "" };

  const updateGuildConfig = (key: string, val: any) => {
    const newConfig = { ...config };
    if (!newConfig.guilds) newConfig.guilds = {};
    if (!newConfig.guilds[guildId]) newConfig.guilds[guildId] = { ...guildConfig };
    newConfig.guilds[guildId][key] = val;
    setConfig(newConfig);
  };

  const addTargetChannel = () => {
    if (!newChannelObj) return;
    const currentTargets = [...(guildConfig.targets || [])];
    if (currentTargets.some((t: any) => String(t.id) === String(newChannelObj.id))) {
      toast("Channel already added.", "error");
      return;
    }
    
    currentTargets.push({
      id: newChannelObj.id,
      name: newChannelObj.name,
      is_category: newChannelObj.type === 4
    });
    
    updateGuildConfig("targets", currentTargets);
    setNewChannelId("");
    setNewChannelObj(null);
  };

  const removeTargetChannel = (targetId: string) => {
    const currentTargets = [...(guildConfig.targets || [])];
    const newTargets = currentTargets.filter(t => String(t.id) !== String(targetId));
    updateGuildConfig("targets", newTargets);
  };

  const toggleModel = (modelId: string) => {
    setConfig((prev: any) => {
      const g0 = (prev.guilds || {})[guildId] || { enabled: false, targets: [], system_instructions: "" };
      const currentModels = g0.models || [];
      const isSelected = currentModels.includes(modelId);
      const nextModels = isSelected
        ? currentModels.filter((m: string) => m !== modelId)
        : [...currentModels, modelId];
      const g = { ...g0, models: nextModels };
      const out: Record<string, unknown> = { ...prev, guilds: { ...(prev.guilds || {}), [guildId]: g } };
      if (!isSelected && modelId) {
        const roots = Array.isArray(prev.available_models) ? [...prev.available_models] : [];
        if (!roots.includes(modelId)) roots.push(modelId);
        out.available_models = roots;
      }
      return out as typeof prev;
    });
  };

  const isModelSelected = (modelId: string) => {
    const currentModels = guildConfig.models || [];
    return currentModels.includes(modelId);
  };

  const monitoredTargetCount = (guildConfig.targets || []).length;
  const selectedModelCount = (guildConfig.models || []).length;
  const globalModelCount = availableModels.length;

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageTitle
        icon={SparklesIcon}
        title="AI Help"
        description="An AI assistant that answers questions in your support channels."
        actions={
          <>
            {lastSaved && !saving && <span className="text-xs text-muted-foreground">Saved</span>}
            <Button size="sm" className="rounded-full" onClick={handleSave} disabled={saving}>
              {saving ? "Saving..." : "Save"}
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={SparklesIcon} value={guildConfig.enabled ? "On" : "Off"} label="This server" hint="AI replies in monitored channels" />
        <StatCard icon={PlusIcon} value={monitoredTargetCount} label="Monitored channels" />
        <StatCard icon={CheckIcon} value={selectedModelCount} label="Selected models" hint="Used in order as fallbacks" />
        <StatCard icon={SparklesIcon} value={globalModelCount} label="Available models" />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Global" description="Applies to every server using the bot.">
          <div className="space-y-4">
            <SwitchRow title="Global AI switch" description="Master switch to disable AI bot-wide." checked={!!config.global_enabled} onChange={(v) => setConfig({ ...config, global_enabled: v })} />
            <div>
              <label className="mb-2 block text-sm font-medium text-foreground">Default model</label>
              <Input placeholder="e.g. qwen/qwen3.6-plus-preview:free" value={config.default_model || ""} onChange={(e) => setConfig({ ...config, default_model: e.target.value })} />
              <p className="mt-2 text-xs text-muted-foreground">Primary model used globally. Leave blank to use bot defaults.</p>
            </div>
          </div>
        </Panel>

        <Panel title="This server" description="Turn the assistant on and choose where it replies.">
          <div className="space-y-4">
            <SwitchRow title="Enable on this server" checked={!!guildConfig.enabled} onChange={(v) => updateGuildConfig("enabled", v)} />
            <div>
              <h4 className="mb-1 text-sm font-medium text-white">Monitored channels</h4>
              <p className="mb-3 text-xs text-muted-foreground">The AI replies to messages in these channels or categories.</p>
              <div className="mb-3 space-y-2">
                {(guildConfig.targets || []).map((t: any, idx: number) => (
                  <div key={idx} className="flex items-center justify-between rounded-xl bg-white/[0.045] px-3 py-2">
                    <span className="flex items-center gap-2 text-sm text-white">
                      <Chip>{t.is_category ? "Category" : "Text"}</Chip>
                      {t.name}
                    </span>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-rose-400 hover:text-rose-300" onClick={() => removeTargetChannel(t.id)}>
                      <Trash2Icon className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                {(guildConfig.targets?.length || 0) === 0 && <p className="text-sm text-muted-foreground">No channels monitored.</p>}
              </div>
              <div className="flex gap-2">
                <div className="flex-1">
                  <ChannelSelect guildId={guildId} value={newChannelId} onChange={setNewChannelId} onChannelSelect={setNewChannelObj} placeholder="Select channel or category..." includeCategories={true} types={[0, 4, 15]} />
                </div>
                <Button size="sm" className="h-10 rounded-full px-4" onClick={addTargetChannel} disabled={!newChannelObj}>
                  <PlusIcon className="h-4 w-4" /> Add
                </Button>
              </div>
            </div>
          </div>
        </Panel>
      </div>

      <Panel title="Models" description="Select several to use as fallbacks. The bot tries them in order until one succeeds.">
        {availableModels.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {availableModels.map((model) => {
              const selected = isModelSelected(model.id);
              return (
                <button
                  key={model.id}
                  type="button"
                  onClick={() => toggleModel(model.id)}
                  className={`flex items-center justify-between gap-3 rounded-xl p-4 text-left transition-colors ${selected ? "bg-white/[0.12] ring-1 ring-white/30" : "bg-white/[0.045] hover:bg-white/[0.08]"}`}
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-white">
                      {model.name}
                      {model.recommended && <Chip tone="warning">Recommended</Chip>}
                    </p>
                    <p className="mt-1 truncate font-mono text-xs text-muted-foreground">{model.id}</p>
                  </div>
                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${selected ? "bg-white text-neutral-900" : "bg-white/10 text-transparent"}`}>
                    <CheckIcon className="h-3 w-3" />
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Loading models...</p>
        )}
      </Panel>

      <Panel title="Knowledge base" description="System instructions: rules, executor lists, pricing and game statuses the AI should draw from.">
        <Textarea
          className="min-h-[24rem] w-full resize-y font-mono text-[13px] leading-relaxed"
          value={guildConfig.system_instructions || config.system_instructions || ""}
          onChange={(e) => {
            const v = e.target.value;
            setConfig((prev: any) => ({
              ...prev,
              system_instructions: v,
              guilds: {
                ...(prev.guilds || {}),
                [guildId]: {
                  ...((prev.guilds || {})[guildId] || { enabled: false, targets: [], system_instructions: "" }),
                  system_instructions: v,
                },
              },
            }));
          }}
        />
      </Panel>
    </div>
  );
}
