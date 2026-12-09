"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";


/** Shared loading card: logo mark, title, description and an indeterminate bar. */
export function LoadingCard({ title, description }: { title: string; description: string }) {
  return (
    <div className="page-enter flex w-full max-w-sm flex-col items-center rounded-3xl border border-white/[0.07] bg-card px-8 py-10 text-center">
      <div className="relative flex h-16 w-16 items-center justify-center">
        <span className="absolute inset-0 animate-spin rounded-full border-2 border-white/10 border-t-white" />
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-base font-bold text-neutral-900">S</span>
      </div>
      <h2 className="mt-6 text-xl font-semibold tracking-tight text-white">{title}</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>
      <div className="mt-6 h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
        <div className="h-full w-1/3 animate-[loading-slide_1.4s_ease-in-out_infinite] rounded-full bg-white/70" />
      </div>
    </div>
  );
}

interface CenteredLoadingOverlayProps {
  title: string;
  description: string;
  zIndex?: number;
}

export function CenteredLoadingOverlay({
  title,
  description,
  zIndex = 50,
}: CenteredLoadingOverlayProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const overlay = useMemo(
    () => (
      <div
        style={{
          position: "fixed",
          inset: 0,
          zIndex,
          display: "grid",
          placeItems: "center",
          padding: "1rem",
          background: "var(--background)",
        }}
      >
        <LoadingCard title={title} description={description} />
      </div>
    ),
    [description, title, zIndex]
  );

  if (!mounted || typeof document === "undefined") {
    return overlay;
  }

  return createPortal(overlay, document.body);
}
