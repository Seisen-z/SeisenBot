"use client";

import Link from "next/link";
import { use } from "react";
import { ArrowUpRightIcon, ChevronRightIcon, LayersIcon, PuzzleIcon, ShieldCheckIcon } from "lucide-react";
import { FEATURES, HUBS } from "@/lib/features";

export default function DashboardOverviewPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = use(params);

  const stats = [
    { icon: PuzzleIcon, value: FEATURES.length, label: "Modules available", note: "Every tool for your server" },
    { icon: LayersIcon, value: HUBS.length, label: "Control hubs", note: "Grouped by what you want to do" },
    { icon: ShieldCheckIcon, value: FEATURES.filter((f) => f.category === "protect").length, label: "Protection tools", note: "Moderation and spam control" },
  ];

  return (
    <div className="w-full">
      <div className="mb-6">
        <h1 className="text-xl font-semibold tracking-tight">Overview</h1>
        <p className="mt-1 text-muted-foreground">Everything for your server, grouped by what you are trying to do.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-white/5 text-muted-foreground">
                <s.icon className="h-4 w-4" />
              </span>
              <span className="text-3xl font-semibold tracking-tight">{s.value}</span>
            </div>
            <p className="mt-4 text-sm font-semibold">{s.label}</p>
            <p className="mt-1 text-xs text-muted-foreground">{s.note}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {HUBS.map((hub) => (
          <section key={hub.id} className="flex flex-col rounded-xl border border-border bg-card p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-white/[0.06] text-foreground/85">
                  <hub.icon className="h-4 w-4" />
                </span>
                <h2 className="truncate text-base font-semibold">{hub.label}</h2>
              </div>
              <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">{hub.tabs.length}</span>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">{hub.description}</p>
            <ul className="mt-4 flex-1 divide-y divide-border border-t border-border">
              {hub.tabs.map((slug) => {
                const f = FEATURES.find((x) => x.slug === slug);
                if (!f) return null;
                return (
                  <li key={slug}>
                    <Link
                      href={`/dashboard/${guildId}/hub/${hub.id}?tab=${slug}`}
                      className="group -mx-2 flex items-center gap-3 rounded-md px-2 py-2.5 text-sm text-foreground/85 transition-colors hover:bg-white/5 hover:text-white"
                    >
                      <f.icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="flex-1 truncate">{f.name}</span>
                      <ArrowUpRightIcon className="h-3.5 w-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                    </Link>
                  </li>
                );
              })}
            </ul>
            <Link
              href={`/dashboard/${guildId}/hub/${hub.id}`}
              className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-white"
            >
              Open {hub.label} <ChevronRightIcon className="h-4 w-4" />
            </Link>
          </section>
        ))}
      </div>
    </div>
  );
}
