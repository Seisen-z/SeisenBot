"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";

type P = ComponentType<{ params: Promise<{ guildId: string }> }>;

export const HUB_PAGES: Record<string, P> = {
  announcements: dynamic(() => import("@/app/dashboard/[guildId]/announcements/page")),
  "auto-post": dynamic(() => import("@/app/dashboard/[guildId]/auto-post/page")),
  autoreply: dynamic(() => import("@/app/dashboard/[guildId]/autoreply/page")),
  sticky: dynamic(() => import("@/app/dashboard/[guildId]/sticky/page")),
  "ai-help": dynamic(() => import("@/app/dashboard/[guildId]/ai-help/page")),
  automod: dynamic(() => import("@/app/dashboard/[guildId]/automod/page")),
  "anti-spam": dynamic(() => import("@/app/dashboard/[guildId]/anti-spam/page")),
  "ping-protection": dynamic(() => import("@/app/dashboard/[guildId]/ping-protection/page")),
  "trap-channels": dynamic(() => import("@/app/dashboard/[guildId]/trap-channels/page")),
  "channel-access": dynamic(() => import("@/app/dashboard/[guildId]/channel-access/page")),
  "audit-logs": dynamic(() => import("@/app/dashboard/[guildId]/audit-logs/page")),
  leveling: dynamic(() => import("@/app/dashboard/[guildId]/leveling/page")),
  "activity-rewards": dynamic(() => import("@/app/dashboard/[guildId]/activity-rewards/page")),
  giveaways: dynamic(() => import("@/app/dashboard/[guildId]/giveaways/page")),
  boost: dynamic(() => import("@/app/dashboard/[guildId]/boost/page")),
  vouch: dynamic(() => import("@/app/dashboard/[guildId]/vouch/page")),
  polls: dynamic(() => import("@/app/dashboard/[guildId]/polls/page")),
  slots: dynamic(() => import("@/app/dashboard/[guildId]/slots/page")),
  "fun-commands": dynamic(() => import("@/app/dashboard/[guildId]/fun-commands/page")),
  onboarding: dynamic(() => import("@/app/dashboard/[guildId]/onboarding/page")),
  "reaction-roles": dynamic(() => import("@/app/dashboard/[guildId]/reaction-roles/page")),
  "member-counter": dynamic(() => import("@/app/dashboard/[guildId]/member-counter/page")),
  "role-counters": dynamic(() => import("@/app/dashboard/[guildId]/role-counters/page")),
  tickets: dynamic(() => import("@/app/dashboard/[guildId]/tickets/page")),
  "key-panels": dynamic(() => import("@/app/dashboard/[guildId]/key-panels/page")),
  applications: dynamic(() => import("@/app/dashboard/[guildId]/applications/page")),
  donations: dynamic(() => import("@/app/dashboard/[guildId]/donations/page")),
  trading: dynamic(() => import("@/app/dashboard/[guildId]/trading/page")),
  robloxstore: dynamic(() => import("@/app/dashboard/[guildId]/robloxstore/page")),
  social: dynamic(() => import("@/app/dashboard/[guildId]/social/page")),
  roblox: dynamic(() => import("@/app/dashboard/[guildId]/roblox/page")),
  "rename-channels": dynamic(() => import("@/app/dashboard/[guildId]/rename-channels/page")),
  "macro-import": dynamic(() => import("@/app/dashboard/[guildId]/macro-import/page")),
  commands: dynamic(() => import("@/app/dashboard/[guildId]/commands/page")),
};
