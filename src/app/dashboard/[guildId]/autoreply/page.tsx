"use client";

import { useCallback, useEffect, useState, use } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fetchApi } from "@/lib/api";
import { toDashboardErrorState, type DashboardErrorState } from "@/lib/dashboard-errors";
import { useToast } from "@/components/ui/toast";
import { ChannelMultiSelect } from "@/components/ui/discord-selects";
import { AdvancedEmbedEditor } from "@/components/ui/embed-editor";
import { PageTitle, Panel, Tile, Chip, Board, Drawer, ViewSwitch, EmptyPanel } from "@/components/ui/kit";
import { DashboardErrorBanner } from "@/components/ui/dashboard-error-banner";
import { useDebouncedAutoSave } from "@/hooks/use-debounced-auto-save";
import {
  MessageSquareIcon,
  PlusIcon,
  Trash2Icon,
  FolderIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  EditIcon,
  RotateCwIcon,
  CheckCircle2Icon,
  SaveIcon,
} from "lucide-react";
import { PromptModal } from "@/components/ui/prompt-modal";

const DEFAULT_CATEGORY = "General";

function parseRules(rules: any[]) {
  const map: Record<string, number[]> = {};
  rules.forEach((rule, idx) => {
    const cat =
      rule && typeof rule.category === "string" && rule.category.trim()
        ? rule.category.trim()
        : DEFAULT_CATEGORY;
    if (!map[cat]) map[cat] = [];
    map[cat].push(idx);
  });
  return map;
}

export default function AutoReplyPage({ params }: { params: Promise<{ guildId: string }> }) {
  const resolvedParams = use(params);
  const guildId = resolvedParams.guildId;
  const { toast } = useToast();

  const [rules, setRules] = useState<any[]>([]);
  const [view, setView] = useState<"board" | "list">("board");
  const [activeIdx, setActiveIdx] = useState<number>(-1);
  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>({});
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  const [loadError, setLoadError] = useState<DashboardErrorState | null>(null);

  const [promptState, setPromptState] = useState<{
    open: boolean;
    title: string;
    label?: string;
    defaultValue?: string;
    actionType: "new_rule" | "new_cat" | "rename_rule" | "delete_rule";
    targetIdx?: number;
    targetCat?: string;
  }>({
    open: false,
    title: "",
    actionType: "new_rule",
  });

  const loadRules = useCallback(() => {
    setLoadError(null);
    setInitialLoadComplete(false);
    fetchApi(`/guilds/${guildId}/autoreply`)
      .then((data) => {
        let r = data || [];
        r = r.map((rule: any) => {
          if (rule.targets && Array.isArray(rule.targets)) {
            rule.targets = rule.targets.map((t: any) =>
              typeof t === "object" ? String(t.id) : String(t)
            );
          }
          if (!rule.category || typeof rule.category !== "string") {
            rule.category = DEFAULT_CATEGORY;
          }
          return rule;
        });
        setRules(r);
        // no auto-open: user picks a card
      })
      .catch((err: any) => {
        setLoadError(toDashboardErrorState(err, "Failed to load Auto Replies."));
        toast(err?.message || "Failed to load Auto Replies", "error");
      })
      .finally(() => setInitialLoadComplete(true));
  }, [guildId, toast]);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  const persistRules = useCallback(
    async (nextRules: any[]) => {
      await fetchApi(`/guilds/${guildId}/autoreply`, undefined, {
        method: "PUT",
        body: JSON.stringify(nextRules),
      });
    },
    [guildId]
  );

  const { isSaving, lastSaved, triggerSaveNow } = useDebouncedAutoSave({
    value: rules,
    enabled: initialLoadComplete,
    contextKey: guildId,
    delay: 600,
    onSave: persistRules,
    onError: (err: any) => toast(err?.message || "Auto-save failed for auto replies", "error"),
  });

  const updateRule = (field: string, value: any) => {
    if (activeIdx < 0 || activeIdx >= rules.length) return;
    const newRules = [...rules];
    newRules[activeIdx] = { ...newRules[activeIdx], [field]: value };
    setRules(newRules);
  };

  const updateButton = (btnIdx: number, field: string, value: string) => {
    if (activeIdx < 0 || activeIdx >= rules.length) return;
    const newRules = [...rules];
    newRules[activeIdx] = { ...newRules[activeIdx] };
    newRules[activeIdx].buttons = [...(newRules[activeIdx].buttons || [])];

    if (!newRules[activeIdx].buttons[btnIdx]) {
      newRules[activeIdx].buttons[btnIdx] = { label: "", url: "" };
    } else {
      newRules[activeIdx].buttons[btnIdx] = { ...newRules[activeIdx].buttons[btnIdx] };
    }

    newRules[activeIdx].buttons[btnIdx][field] = value;
    setRules(newRules);
  };

  const removeButton = (btnIdx: number) => {
    if (activeIdx < 0 || activeIdx >= rules.length) return;
    const newRules = [...rules];
    newRules[activeIdx] = { ...newRules[activeIdx] };
    newRules[activeIdx].buttons = [...(newRules[activeIdx].buttons || [])];
    newRules[activeIdx].buttons.splice(btnIdx, 1);
    setRules(newRules);
  };

  const handlePromptConfirm = async (inputVal: string) => {
    const trimmed = inputVal.trim();
    if (!trimmed) return;

    if (promptState.actionType === "new_rule") {
      const cat = promptState.targetCat || DEFAULT_CATEGORY;
      const newRule = {
        name: trimmed,
        category: cat,
        keywords: [],
        targets: [],
        buttons: [],
        reply_message: "",
      };
      const nextRules = [...rules, newRule];
      setRules(nextRules);
      setActiveIdx(nextRules.length - 1);
      await persistRules(nextRules);
      toast(`Created rule "${trimmed}"`, "success");
    } else if (promptState.actionType === "new_cat") {
      const newRule = {
        name: "New Auto Reply Rule",
        category: trimmed,
        keywords: [],
        targets: [],
        buttons: [],
        reply_message: "",
      };
      const nextRules = [...rules, newRule];
      setRules(nextRules);
      setActiveIdx(nextRules.length - 1);
      await persistRules(nextRules);
      toast(`Created category "${trimmed}"`, "success");
    } else if (promptState.actionType === "rename_rule" && promptState.targetIdx !== undefined) {
      const idx = promptState.targetIdx;
      const nextRules = [...rules];
      nextRules[idx] = { ...nextRules[idx], name: trimmed };
      setRules(nextRules);
      await persistRules(nextRules);
      toast(`Renamed to "${trimmed}"`, "success");
    } else if (promptState.actionType === "delete_rule" && promptState.targetIdx !== undefined) {
      const idx = promptState.targetIdx;
      const nextRules = rules.filter((_, i) => i !== idx);
      setRules(nextRules);
      setActiveIdx(-1);
      await persistRules(nextRules);
      toast("Rule deleted", "success");
    }
    setPromptState((prev) => ({ ...prev, open: false }));
  };

  const categories = parseRules(rules);
  const activeRule = activeIdx >= 0 && activeIdx < rules.length ? rules[activeIdx] : null;

  const promptNewRule = (cat: string) =>
    setPromptState({ open: true, title: cat === DEFAULT_CATEGORY ? "Create Auto Reply Rule" : `Add Rule to ${cat}`, label: "Rule Name", targetCat: cat, actionType: "new_rule" });

  const boardColumns = Object.entries(categories).map(([categoryName, ruleIndices]) => ({
    id: categoryName,
    title: categoryName,
    onAdd: () => promptNewRule(categoryName),
    addLabel: "New rule",
    cards: ruleIndices.map((idx) => {
      const rule = rules[idx];
      const displayName = rule.name || (rule.keywords && rule.keywords.length > 0 ? rule.keywords.join(", ") : `Rule #${idx + 1}`);
      return {
        id: String(idx),
        title: displayName,
        preview: (rule.reply_message || rule.embed_title || rule.embed_description || "").trim() || "No reply set",
        status: rule.keywords?.length ? { tone: "success" as const, label: "Active" } : { tone: "warning" as const, label: "Needs keywords" },
        chips: (rule.keywords || []).slice(0, 4),
        footer: rule.delete_after ? `Deletes after ${rule.delete_after}s` : undefined,
        menu: [
          { label: "Rename", onClick: () => setPromptState({ open: true, title: "Rename Rule", label: "New Name", defaultValue: displayName, targetIdx: idx, actionType: "rename_rule" }) },
          { label: "Delete", danger: true, onClick: () => setPromptState({ open: true, title: "Delete Rule", label: `Type "${displayName}" to confirm deletion:`, defaultValue: displayName, targetIdx: idx, actionType: "delete_rule" }) },
        ],
      };
    }),
  }));

  return (
    <div className="space-y-6 pb-12">
      <PageTitle
        icon={MessageSquareIcon}
        title="Auto Reply"
        description="Keyword rules that answer automatically, with filters and rich reply templates."
        actions={
          <Button size="sm" className="rounded-full" onClick={() => promptNewRule(DEFAULT_CATEGORY)}>
            <PlusIcon className="h-3.5 w-3.5" /> New rule
          </Button>
        }
      />

      {loadError && (
        <DashboardErrorBanner
          message={loadError.message}
          onRetry={loadRules}
          actionLabel={loadError.needsRelogin ? "Login" : undefined}
          actionHref={loadError.needsRelogin ? "/login" : undefined}
        />
      )}

      <ViewSwitch value={view} onChange={setView}>
        <span className="text-xs text-muted-foreground">{rules.length} rules · {rules.filter((r: any) => r.keywords?.length).length} active</span>
      </ViewSwitch>

      {rules.length === 0 ? (
        <EmptyPanel icon={MessageSquareIcon} title="No rules yet" description="Create a keyword rule and the bot will answer for you." action={<Button size="sm" className="rounded-full" onClick={() => promptNewRule(DEFAULT_CATEGORY)}><PlusIcon className="h-3.5 w-3.5" /> New rule</Button>} />
      ) : (
        <Board
          columns={boardColumns}
          view={view}
          onOpen={(id) => setActiveIdx(Number(id))}
          onAddColumn={() => setPromptState({ open: true, title: "Create Category", label: "Category Name", actionType: "new_cat" })}
        />
      )}

      <Drawer
        open={!!activeRule}
        onClose={() => setActiveIdx(-1)}
        title={activeRule?.name || "Rule configuration"}
        badge={activeRule && (<>
          <Chip>{activeRule.category || DEFAULT_CATEGORY}</Chip>
          {activeRule.keywords?.length ? <Chip tone="success" dot>Active</Chip> : <Chip tone="warning" dot>Needs keywords</Chip>}
        </>)}
        subtitle="Triggers, channel filters, delete delay and reply template."
        actions={activeRule && (
                  <div className="flex items-center gap-2">
                    <span className="mr-1 text-xs text-muted-foreground">{isSaving ? "Saving..." : lastSaved ? "Auto-saved" : "Ready"}</span>
                    <Button
                      size="sm"
                      className="rounded-full"
                      disabled={isSaving}
                      onClick={async () => {
                        try {
                          await triggerSaveNow();
                          toast("Saved rules successfully!", "success");
                        } catch (err: any) {
                          toast(`Save failed: ${err.message || err}`, "error");
                        }
                      }}
                    >
                      {isSaving ? <RotateCwIcon className="h-3.5 w-3.5 animate-spin" /> : <SaveIcon className="h-3.5 w-3.5" />}
                      {isSaving ? "Saving..." : "Save"}
                    </Button>
                  </div>
        )}
      >
        {activeRule && (
          <div className="space-y-6">
            <Panel>
                <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-foreground">Rule name</label>
                    <Input value={activeRule.name || ""} onChange={(e) => updateRule("name", e.target.value)} placeholder="e.g. Welcome message" />
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-medium text-foreground">Keywords <span className="font-normal text-muted-foreground">(comma separated)</span></label>
                    <Input
                      value={activeRule.keywords?.join(", ")}
                      onChange={(e) => updateRule("keywords", e.target.value.split(",").map((k) => k.trim()).filter(Boolean))}
                      placeholder="help, support, ticket"
                    />
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-medium text-foreground">Target channels</label>
                    <ChannelMultiSelect
                      guildId={guildId}
                      value={activeRule.targets || []}
                      onChange={(ids) => updateRule("targets", ids)}
                      placeholder="Any channel (leave blank)"
                      includeCategories
                      types={[0, 4, 5]}
                    />
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-medium text-foreground">Auto-delete delay <span className="font-normal text-muted-foreground">(seconds)</span></label>
                    <Input type="number" value={activeRule.delete_after || ""} onChange={(e) => updateRule("delete_after", parseInt(e.target.value) || null)} placeholder="Leave blank to keep" />
                  </div>
                </div>
            </Panel>

              <Panel title="Reply" description="What the bot sends when a keyword matches.">
                <AdvancedEmbedEditor
                  config={{
                    content: activeRule.reply_message,
                    title: activeRule.embed_title,
                    description: activeRule.embed_description,
                    color: activeRule.embed_color,
                    thumbnail_url: activeRule.embed_thumbnail,
                    footer: activeRule.embed_footer,
                    buttons: activeRule.buttons,
                  }}
                  onChange={(k, val) => {
                    if (k === "content") updateRule("reply_message", val);
                    else if (k === "thumbnail_url") updateRule("embed_thumbnail", val);
                    else updateRule(`embed_${k}`, val);
                  }}
                  bottomChildren={
                    <Tile className="mt-4 space-y-3">
                      <div>
                        <h4 className="text-sm font-medium text-white">URL buttons <span className="font-normal text-muted-foreground">(max 5)</span></h4>
                        <p className="text-xs text-muted-foreground">Clickable links shown below the reply.</p>
                      </div>
                      {(activeRule.buttons || []).map((btn: any, btnIdx: number) => (
                        <div key={btnIdx} className="flex items-center gap-2">
                          <Input placeholder="Button label" value={btn.label || ""} onChange={(e) => updateButton(btnIdx, "label", e.target.value)} />
                          <Input placeholder="https://..." value={btn.url || ""} onChange={(e) => updateButton(btnIdx, "url", e.target.value)} />
                          <Button size="icon" variant="ghost" className="text-rose-400 hover:text-rose-300" onClick={() => removeButton(btnIdx)}>
                            <Trash2Icon className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                      {(activeRule.buttons?.length || 0) < 5 && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-fit rounded-full"
                          onClick={() => {
                            const newRules = [...rules];
                            newRules[activeIdx] = { ...newRules[activeIdx] };
                            newRules[activeIdx].buttons = [...(newRules[activeIdx].buttons || [])];
                            newRules[activeIdx].buttons.push({ label: "New Button", url: "https://" });
                            setRules(newRules);
                          }}
                        >
                          <PlusIcon className="h-3.5 w-3.5" /> Add link button
                        </Button>
                      )}
                    </Tile>
                  }
                />
              </Panel>

              <div className="flex justify-end">
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
                  onClick={() =>
                    setPromptState({ open: true, title: "Delete Auto Reply Rule", label: `Type "${activeRule.name || "this rule"}" to confirm deletion:`, defaultValue: activeRule.name || "", targetIdx: activeIdx, actionType: "delete_rule" })
                  }
                >
                  <Trash2Icon className="h-3.5 w-3.5" /> Delete rule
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
