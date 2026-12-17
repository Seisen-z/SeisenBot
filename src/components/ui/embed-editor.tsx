"use client";

import { useState, useEffect, useRef } from "react";
import { useParams } from "next/navigation";
import { fetchApi } from "@/lib/api";
import { Button } from "./button";
import { Input } from "./input";
import { Textarea } from "./textarea";
import { FileJson, Sparkles, UploadIcon, Trash2Icon, PlusIcon, RotateCwIcon, CheckCircle2Icon, ChevronDownIcon, ImageIcon, MessageSquareIcon, TypeIcon, LinkIcon } from "lucide-react";
import { DiscordMessagePreview } from "./discord-message";
import { ImageUploader } from "./image-uploader";
import { CollapseSection as EditorSection } from "./kit";

export interface EmbedConfig {
  content?: string;
  title?: string;
  description?: string;
  color?: string | number;
  thumbnail_game_id?: string;
  thumbnail_url?: string;
  image_url?: string;
  images?: string[];
  footer?: string;
  buttons?: { label?: string; url?: string }[];
  [key: string]: any;
}

function GameIdThumbnail({
  gameId,
  coverUrl,
  onGameIdChange,
  onCoverChange,
  onGameNameChange,
}: {
  gameId: string;
  coverUrl: string;
  onGameIdChange: (id: string) => void;
  onCoverChange: (url: string) => void;
  onGameNameChange?: (name: string) => void;
}) {
  const [status, setStatus] = useState<"idle" | "fetching" | "ok" | "err">("idle");

  useEffect(() => {
    const id = gameId.trim();
    if (!id) { setStatus("idle"); onCoverChange(""); return; }
    setStatus("fetching");
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/roblox/thumbnail?universeId=${encodeURIComponent(id)}&type=cover`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          if (!controller.signal.aborted) { onCoverChange(""); setStatus("err"); }
          return;
        }
        const data = await res.json();
        if (controller.signal.aborted) return;
        const url = data?.imageUrl;
        if (url) {
          onCoverChange(url);
          if (data?.gameName) onGameNameChange?.(data.gameName);
          setStatus("ok");
        } else { onCoverChange(""); setStatus("err"); }
      } catch {
        if (!controller.signal.aborted) setStatus("err");
      }
    }, 600);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [gameId]);

  return (
    <div className="space-y-2">
      <div className="relative">
        <Input
          value={gameId}
          placeholder="Enter Universe ID (e.g. 6872265039)"
          onChange={(e) => { onGameIdChange(e.target.value); setStatus("idle"); }}
          className="pr-8"
        />
        {status === "fetching" && (
          <RotateCwIcon className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground animate-spin pointer-events-none" />
        )}
        {status === "ok" && (
          <CheckCircle2Icon className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-emerald-400 pointer-events-none" />
        )}
      </div>
      {status === "ok" && coverUrl && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2">
          <img src={coverUrl} alt="cover" className="h-8 w-14 rounded object-cover shrink-0" />
          <div className="min-w-0">
            <p className="text-[11px] text-emerald-300 font-semibold truncate">Resolved successfully</p>
            <p className="text-[10px] text-emerald-400/60 font-mono truncate">{coverUrl}</p>
          </div>
        </div>
      )}
      {status === "err" && (
        <p className="text-[11px] text-rose-400">Could not find a cover photo for that Game ID.</p>
      )}
    </div>
  );
}

export function AdvancedEmbedEditor({
  config,
  onChange,
  children,
  bottomChildren
}: {
  config: EmbedConfig;
  onChange: (key: string, val: any) => void;
  children?: React.ReactNode;
  bottomChildren?: React.ReactNode;
}) {
  const [tab, setTab] = useState<"visual" | "raw" | "preview">("visual");
  const [rawText, setRawText] = useState("");
  const [rawError, setRawError] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState("");
  const [coverPicture, setCoverPicture] = useState("");
  const guildId = String(useParams()?.guildId || "");

  // The exact header picture the bot posts (cover photo with the title written on it)
  useEffect(() => {
    const gameId = (config.thumbnail_game_id || "").trim();
    if (!coverUrl || !gameId || !guildId) { setCoverPicture(""); return; }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const result = await fetchApi("/trigger/render_announcement_cover", undefined, {
          method: "POST",
          body: JSON.stringify({ guild_id: guildId, payload: { game_id: gameId, title: config.title || "" } }),
        });
        if (!cancelled) setCoverPicture(result?.image_base64 ? `data:image/png;base64,${result.image_base64}` : "");
      } catch {
        if (!cancelled) setCoverPicture("");
      }
    }, 600);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [coverUrl, config.thumbnail_game_id, config.title, guildId]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const hasConfigKey = (key: string) => Object.prototype.hasOwnProperty.call(config, key);

  const normalizeDescription = (description: unknown) => {
    if (Array.isArray(description)) {
      return description.join("\n");
    }
    return typeof description === "string" ? description : "";
  };

  const applyParsedPayload = (parsed: any) => {
    let payload = parsed;

    if (
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed.embeds) &&
      (parsed.title !== undefined ||
        parsed.description !== undefined ||
        parsed.color !== undefined ||
        parsed.thumbnail !== undefined ||
        parsed.footer !== undefined)
    ) {
      payload = {
        content: parsed.content ?? "",
        embeds: [parsed],
        components: parsed.components ?? [],
      };
    }

    if (payload?.content !== undefined) {
      onChange("content", payload.content || "");
    }

    const em = Array.isArray(payload?.embeds) && payload.embeds.length > 0 ? payload.embeds[0] : null;

    if (em) {
      onChange("title", em.title || "");
      onChange("description", normalizeDescription(em.description));

      if (em.color !== undefined && em.color !== null) {
        onChange("color", em.color);
      }

      const thumbnailUrl = em.thumbnail?.url ?? em.thumbnail_url ?? "";
      onChange("thumbnail_url", thumbnailUrl);

      const imageUrl = em.image?.url ?? em.image_url ?? "";
      onChange("image_url", imageUrl);

      if (Array.isArray(em.images)) {
        onChange("images", em.images);
      }

      const footerText = typeof em.footer === "string" ? em.footer : em.footer?.text || "";
      onChange("footer", footerText);
    }

    if (Array.isArray(payload?.components)) {
      if (hasConfigKey("components")) {
        onChange("components", payload.components);
      }

      const componentList = payload.components.flatMap((row: any) =>
        Array.isArray(row?.components) ? row.components : []
      );

      const selectComponent = componentList.find((component: any) => component?.type === 3);
      if (selectComponent) {
        if (hasConfigKey("placeholder")) {
          onChange("placeholder", selectComponent.placeholder || "Choose options...");
        }

        if (hasConfigKey("min_values")) {
          onChange("min_values", Number(selectComponent.min_values ?? 1));
        }

        if (hasConfigKey("max_values")) {
          onChange("max_values", Number(selectComponent.max_values ?? 1));
        }

        if (hasConfigKey("options") && Array.isArray(selectComponent.options)) {
          const mappedOptions = selectComponent.options.map((option: any) => ({
            label: String(option.label || "Option"),
            value: String(option.value || ""),
            description: String(option.description || ""),
            emoji:
              typeof option.emoji === "string"
                ? option.emoji
                : option.emoji?.name || undefined,
          }));

          onChange("options", mappedOptions);
        }
      }

      const linkButtons = componentList.filter(
        (component: any) => component?.type === 2 && component?.style === 5 && component?.url
      );

      if (hasConfigKey("buttons") && linkButtons.length > 0) {
        onChange(
          "buttons",
          linkButtons.slice(0, 5).map((button: any) => ({
            label: String(button.label || "Button"),
            url: String(button.url || ""),
          }))
        );
      }
    }
  };

  const handleTemplateFileUpload = (event: any) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();

    reader.onload = () => {
      const fileText = typeof reader.result === "string" ? reader.result : "";
      handleRawChange(fileText);
    };

    reader.onerror = () => {
      setRawError("Failed to read the selected file.");
    };

    reader.readAsText(file);
    event.target.value = "";
  };

  useEffect(() => {
    if (tab === "raw") {
      let numericalColor = null;
      if (typeof config.color === "string" && config.color.startsWith("#")) {
        numericalColor = parseInt(config.color.replace("#", ""), 16);
      } else if (config.color) {
        numericalColor = parseInt(String(config.color)) || null;
      }

      const payload = {
        content: config.content || null,
        embeds: [{
          title: config.title || null,
          description: config.description || null,
          color: numericalColor,
          thumbnail: config.thumbnail_url ? { url: config.thumbnail_url } : null,
          image: config.image_url ? { url: config.image_url } : null,
          images: Array.isArray(config.images) && config.images.length > 0 ? config.images : undefined,
          footer: config.footer ? { text: config.footer } : null
        }],
        components: config.components || undefined,
      };

      if (!payload.components && hasConfigKey("options") && Array.isArray(config.options)) {
        payload.components = [
          {
            type: 1,
            components: [
              {
                type: 3,
                custom_id: "imported_select",
                placeholder: config.placeholder || "Choose options...",
                min_values: Number(config.min_values ?? 1),
                max_values: Number(config.max_values ?? 1),
                options: config.options.map((option: any) => ({
                  label: option.label,
                  value: option.value,
                  description: option.description,
                  emoji: option.emoji,
                  default: false,
                })),
              },
            ],
          },
        ];
      }

      setRawText(JSON.stringify(payload, null, 2));
      setRawError(null);
    }
  }, [
    tab,
    config.content,
    config.title,
    config.description,
    config.color,
    config.thumbnail_url,
    config.image_url,
    config.footer,
    config.components,
    config.placeholder,
    config.min_values,
    config.max_values,
    config.options,
  ]);

  const handleRawChange = (val: string) => {
    setRawText(val);

    if (!val.trim()) {
      setRawError(null);
      return;
    }

    try {
      const parsed = JSON.parse(val);
      setRawError(null);
      applyParsedPayload(parsed);
    } catch {
      setRawError("Invalid JSON format. Fix the syntax and it will auto-apply.");
    }
  };

  const colorHex =
    typeof config.color === "string" && config.color.startsWith("#")
      ? config.color
      : typeof config.color === "number"
      ? `#${config.color.toString(16).padStart(6, "0")}`
      : "#5865F2";
  const COLOR_PRESETS = ["#5865F2", "#57F287", "#FEE75C", "#EB459E", "#ED4245", "#FFFFFF", "#2B2D31"];

  const previewMessage = {
    content: config.content,
    embeds: [{
      // With a cover photo the title is written on the cover and there is no small icon
      title: coverUrl ? undefined : config.title,
      description: config.description,
      color: typeof config.color === "string" && config.color.startsWith("#")
        ? parseInt(config.color.replace("#", ""), 16)
        : parseInt(String(config.color)) || 5814783,
      header: coverUrl ? { url: coverPicture || coverUrl, text: coverPicture ? undefined : config.title } : undefined,
      thumbnail: !coverUrl && config.thumbnail_url ? { url: config.thumbnail_url } : undefined,
      image: config.image_url ? { url: config.image_url } : undefined,
      images: Array.isArray(config.images) && config.images.length > 0 ? config.images.map((url) => ({ url })) : undefined,
      footer: config.footer ? { text: config.footer } : undefined,
      fields: config.fields || [],
    }],
    components: Array.isArray(config.components) && config.components.length > 0
      ? config.components
      : Array.isArray(config.buttons) && config.buttons.length > 0
      ? [{
          type: 1,
          components: config.buttons
            .filter((b: any) => b?.url)
            .slice(0, 5)
            .map((b: any) => ({ type: 2, style: 5, label: b.label || "Button", url: b.url })),
        }]
      : [],
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(380px,460px)]">
      {/* ───── Editor column ───── */}
      <div className="min-w-0 space-y-4">
        <div className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] p-1">
          {([["visual", "Editor", Sparkles], ["raw", "JSON", FileJson]] as const).map(([id, label, I]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors ${tab === id ? "bg-white text-neutral-900" : "text-muted-foreground hover:text-white"}`}
            >
              <I className="h-3.5 w-3.5" /> {label}
            </button>
          ))}
        </div>

        {tab === "visual" && (
          <div className="space-y-3">
            {children && <div className="rounded-xl bg-white/[0.04] p-4">{children}</div>}

            <EditorSection icon={MessageSquareIcon} title="Message text" hint="Shown above the embed, e.g. role pings">
              <Input
                value={config.content || ""}
                onChange={(e) => onChange("content", e.target.value)}
                placeholder="Text printed above the embed..."
              />
            </EditorSection>

            <EditorSection icon={Sparkles} title="Embed" hint={config.title || "Title, description and colour"} defaultOpen>
              <div className="space-y-5">
                <div>
                  <label className="mb-2 block text-sm font-medium text-foreground">Title</label>
                  <Input value={config.title || ""} onChange={(e) => onChange("title", e.target.value)} placeholder="Embed title" />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-foreground">Description</label>
                  <Textarea
                    className="min-h-[9rem] font-mono text-[13px]"
                    value={config.description || ""}
                    onChange={(e) => onChange("description", e.target.value)}
                    placeholder="Supports markdown, emojis and URLs"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-foreground">Accent colour</label>
                  <div className="flex flex-wrap items-center gap-2">
                    {COLOR_PRESETS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        title={c}
                        onClick={() => onChange("color", c)}
                        style={{ backgroundColor: c }}
                        className={`h-8 w-8 rounded-full ring-offset-2 ring-offset-card transition ${colorHex.toLowerCase() === c.toLowerCase() ? "ring-2 ring-white" : "ring-1 ring-white/15 hover:ring-white/40"}`}
                      />
                    ))}
                    <input
                      type="color"
                      value={colorHex}
                      onChange={(e) => onChange("color", e.target.value)}
                      className="h-8 w-10 cursor-pointer rounded-lg border border-input bg-transparent p-0.5"
                      title="Custom colour"
                    />
                    <Input className="h-8 w-36" value={config.color || ""} placeholder="#5865F2" onChange={(e) => onChange("color", e.target.value)} />
                  </div>
                </div>
              </div>
            </EditorSection>

            <EditorSection icon={ImageIcon} title="Media" hint="Images, cover photo and gallery">
              <div className="space-y-5">
                <ImageUploader
                  bare
                  onApplyImage={(url) => onChange("image_url", url)}
                  onApplyThumbnail={(url) => onChange("thumbnail_url", url)}
                  onAddMultiImage={(url) => onChange("images", [...(config.images || []), url])}
                />
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-foreground">Banner image URL</label>
                    <Input value={config.image_url || ""} placeholder="https://..." onChange={(e) => onChange("image_url", e.target.value)} />
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-medium text-foreground">Cover photo <span className="font-normal text-muted-foreground">(Roblox game ID)</span></label>
                    <GameIdThumbnail
                      gameId={config.thumbnail_game_id || ""}
                      coverUrl={coverUrl}
                      onGameIdChange={(id) => onChange("thumbnail_game_id", id)}
                      onCoverChange={setCoverUrl}
                      onGameNameChange={(name) => onChange("thumbnail_game_name", name)}
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-foreground">Gallery images</label>
                  <div className="space-y-2">
                    {(config.images || []).map((url, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <Input
                          value={url}
                          placeholder="https://..."
                          onChange={(e) => {
                            const newImages = [...(config.images || [])];
                            newImages[idx] = e.target.value;
                            onChange("images", newImages);
                          }}
                          className="flex-1"
                        />
                        <Button type="button" variant="ghost" size="icon" className="text-rose-400 hover:text-rose-300" onClick={() => onChange("images", (config.images || []).filter((_, i) => i !== idx))}>
                          <Trash2Icon className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                    <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => onChange("images", [...(config.images || []), ""])}>
                      <PlusIcon className="h-3.5 w-3.5" /> Add gallery image
                    </Button>
                  </div>
                </div>
              </div>
            </EditorSection>

            <EditorSection icon={TypeIcon} title="Footer" hint={config.footer || "Small text at the bottom"}>
              <Input value={config.footer || ""} placeholder="Footer text" onChange={(e) => onChange("footer", e.target.value)} />
            </EditorSection>

            {bottomChildren && (
              <EditorSection icon={LinkIcon} title="Buttons & extras" hint="Link buttons and more" defaultOpen>
                {bottomChildren}
              </EditorSection>
            )}
          </div>
        )}

        {tab === "raw" && (
          <div className="space-y-4 rounded-xl bg-white/[0.04] p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-sm font-medium text-white">Raw JSON</h4>
                <p className="mt-0.5 text-xs text-muted-foreground">Paste a payload from Discohook, Sapphire or Carl-bot. Changes sync instantly.</p>
              </div>
              <input ref={fileInputRef} type="file" accept=".json,application/json,text/plain" className="hidden" onChange={handleTemplateFileUpload} />
              <Button type="button" size="sm" variant="outline" className="rounded-full" onClick={() => fileInputRef.current?.click()}>
                <UploadIcon className="h-3.5 w-3.5" /> Upload JSON
              </Button>
            </div>
            {rawError && <p className="text-xs font-medium text-rose-400">{rawError}</p>}
            <Textarea
              className="min-h-[420px] font-mono text-[13px] leading-relaxed"
              value={rawText}
              onChange={(e) => handleRawChange(e.target.value)}
              placeholder="{...}"
              spellCheck={false}
            />
          </div>
        )}
      </div>

      {/* ───── Live preview column ───── */}
      <aside className="min-w-0 xl:sticky xl:top-0 xl:self-start">
        <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-[#313338]">
          <div className="flex items-center gap-2 border-b border-black/20 bg-[#2b2d31] px-4 py-3 text-sm">
            <span className="font-bold text-slate-400">#</span>
            <span className="font-medium text-slate-200">preview-channel</span>
            <span className="ml-auto flex items-center gap-1.5 text-[11px] font-medium text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Live
            </span>
          </div>
          <div className="max-h-[calc(100vh-14rem)] overflow-y-auto p-4">
            <DiscordMessagePreview
              message={previewMessage}
              botUser={{ username: "Seisen Bot", avatar: "https://cdn.discordapp.com/embed/avatars/0.png" }}
            />
          </div>
        </div>
      </aside>
    </div>
  );
}
