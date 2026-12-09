import React, { useState, useRef, useEffect, useCallback } from "react";
import { UploadCloud, Loader2, Trash2, RefreshCw } from "lucide-react";
import { useParams } from "next/navigation";

export interface ImageUploaderProps {
  onApplyImage?: (url: string) => void;
  onApplyThumbnail?: (url: string) => void;
  onAddMultiImage?: (url: string) => void;
  /** No card or title: toolbar + grid only, for use inside another section. */
  bare?: boolean;
}

interface AssetItem {
  filename: string;
  url: string;
  size: number;
}

export function ImageUploader({ onApplyImage, onApplyThumbnail, onAddMultiImage, bare }: ImageUploaderProps) {
  const [uploading, setUploading] = useState(false);
  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const params = useParams();
  const guildId = params.guildId as string;

  const loadAssets = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/bot/guilds/${guildId}/assets`);
      if (res.ok) {
        const data = await res.json();
        setAssets(data.assets || []);
      }
    } catch {
      // silently ignore — the grid just stays empty
    } finally {
      setLoading(false);
    }
  }, [guildId]);

  useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  const uploadFiles = async (files: File[]) => {
    if (files.length === 0) return;
    setUploading(true);
    setError(null);

    try {
      for (const file of files) {
        const formData = new FormData();
        formData.append("file", file);

        const res = await fetch(`/api/bot/guilds/${guildId}/upload_assets`, {
          method: "POST",
          body: formData,
        });

        if (!res.ok) {
          const detail = await res.json().catch(() => ({}));
          throw new Error(detail?.detail || `Failed to upload ${file.name}`);
        }

        const data = await res.json();
        if (data.url) {
          setAssets((prev) => [{ filename: data.filename, url: data.url, size: 0 }, ...prev]);
        }
      }
    } catch (err: any) {
      setError(err.message || "Failed to upload files");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    await uploadFiles(Array.from(e.target.files));
  };

  useEffect(() => {
    const handleGlobalPaste = async (e: ClipboardEvent) => {
      if (!e.clipboardData?.items) return;
      const files: File[] = [];
      for (const item of Array.from(e.clipboardData.items)) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) files.push(file);
        }
      }
      if (files.length > 0) await uploadFiles(files);
    };
    window.addEventListener("paste", handleGlobalPaste);
    return () => window.removeEventListener("paste", handleGlobalPaste);
  }, [guildId]);

  const copyUrl = (url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedUrl(url);
    setTimeout(() => setCopiedUrl(null), 2000);
  };

  const removeAsset = (urlToRemove: string) => {
    setAssets((prev) => prev.filter((a) => a.url !== urlToRemove));
  };

  const actBtn = "w-full rounded-md bg-white/15 px-2 py-1.5 text-[11px] font-medium text-white backdrop-blur-none transition hover:bg-white hover:text-neutral-900";

  const toolbar = (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={loadAssets}
        title="Refresh assets"
        className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.07] text-muted-foreground transition hover:bg-white/15 hover:text-white"
      >
        <RefreshCw className="h-4 w-4" />
      </button>
      <button
        type="button"
        disabled={uploading}
        onClick={() => fileInputRef.current?.click()}
        className="flex h-9 items-center gap-2 rounded-full bg-white px-4 text-[13px] font-medium text-neutral-900 transition hover:bg-white/90 disabled:opacity-50"
      >
        {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
        Upload images
      </button>
      <input type="file" multiple accept="image/*" className="hidden" ref={fileInputRef} onChange={handleFileChange} />
    </div>
  );

  return (
    <div className={bare ? "flex flex-col gap-4" : "flex flex-col gap-4 rounded-xl bg-white/[0.04] p-4"}>
      {bare ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">Pick an uploaded image to reuse, or add new ones.</p>
          {toolbar}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-semibold text-white">Asset library</h4>
            <p className="mt-0.5 text-xs text-muted-foreground">Reuse a previous upload, or add new images.</p>
          </div>
          {toolbar}
        </div>
      )}

      {error && <p className="rounded-lg bg-rose-500/10 p-2 text-xs text-rose-300">{error}</p>}

      {loading ? (
        <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading assets...
        </div>
      ) : assets.length === 0 ? (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 py-10 text-sm text-muted-foreground transition hover:border-white/30 hover:text-white"
        >
          <UploadCloud className="h-6 w-6" />
          Drop or click to upload your first image
        </button>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {assets.map((asset, i) => (
            <div key={asset.url + i} className="group relative aspect-square overflow-hidden rounded-xl bg-black/40 ring-1 ring-white/10 transition hover:ring-white/30">
              <div className="h-full w-full bg-cover bg-center" style={{ backgroundImage: `url(${asset.url})` }} />
              <div className="absolute inset-0 flex flex-col justify-end gap-1.5 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-2 opacity-0 transition-opacity group-hover:opacity-100">
                <button type="button" title="Remove from view" onClick={() => removeAsset(asset.url)} className="absolute right-1.5 top-1.5 rounded-md bg-black/60 p-1.5 text-rose-300 transition hover:bg-rose-500/30">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => onApplyThumbnail?.(asset.url)} className={actBtn}>Use as thumbnail</button>
                <button type="button" onClick={() => onApplyImage?.(asset.url)} className={actBtn}>Use as banner</button>
                {onAddMultiImage && <button type="button" onClick={() => onAddMultiImage(asset.url)} className={actBtn}>Add to gallery</button>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
