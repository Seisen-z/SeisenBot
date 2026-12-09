"use client";

import { Suspense, use, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { HUBS } from "@/lib/features";
import { HUB_PAGES } from "@/components/layout/hub-pages";

function Hub({ guildId, group }: { guildId: string; group: string }) {
  const search = useSearchParams();
  const hub = HUBS.find((h) => h.id === group);
  const asked = search.get("tab");
  const active = hub && asked && hub.tabs.includes(asked) ? asked : hub?.tabs[0];
  // Stable promise: the feature pages call use(params).
  const params = useMemo(() => Promise.resolve({ guildId }), [guildId]);

  if (!hub || !active) return <p className="text-muted-foreground">That section does not exist.</p>;
  const Page = HUB_PAGES[active];

  return (
    <div key={active}>
      <Page params={params} />
    </div>
  );
}

export default function HubPage({ params }: { params: Promise<{ guildId: string; group: string }> }) {
  const { guildId, group } = use(params);
  return (
    <Suspense fallback={<p className="text-muted-foreground">Loading...</p>}>
      <Hub guildId={guildId} group={group} />
    </Suspense>
  );
}
