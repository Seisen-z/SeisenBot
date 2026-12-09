"use client";

import type { ComponentType } from "react";
import Announcements from "@/app/dashboard/[guildId]/announcements/page";
import AutoPost from "@/app/dashboard/[guildId]/auto-post/page";
import Autoreply from "@/app/dashboard/[guildId]/autoreply/page";
import Sticky from "@/app/dashboard/[guildId]/sticky/page";
import AiHelp from "@/app/dashboard/[guildId]/ai-help/page";
import Automod from "@/app/dashboard/[guildId]/automod/page";
import AntiSpam from "@/app/dashboard/[guildId]/anti-spam/page";
import PingProtection from "@/app/dashboard/[guildId]/ping-protection/page";
import TrapChannels from "@/app/dashboard/[guildId]/trap-channels/page";
import ChannelAccess from "@/app/dashboard/[guildId]/channel-access/page";
import AuditLogs from "@/app/dashboard/[guildId]/audit-logs/page";
import Leveling from "@/app/dashboard/[guildId]/leveling/page";
import ActivityRewards from "@/app/dashboard/[guildId]/activity-rewards/page";
import Giveaways from "@/app/dashboard/[guildId]/giveaways/page";
import Boost from "@/app/dashboard/[guildId]/boost/page";
import Vouch from "@/app/dashboard/[guildId]/vouch/page";
import Slots from "@/app/dashboard/[guildId]/slots/page";
import Polls from "@/app/dashboard/[guildId]/polls/page";
import FunCommands from "@/app/dashboard/[guildId]/fun-commands/page";
import Onboarding from "@/app/dashboard/[guildId]/onboarding/page";
import ReactionRoles from "@/app/dashboard/[guildId]/reaction-roles/page";
import MemberCounter from "@/app/dashboard/[guildId]/member-counter/page";
import RoleCounters from "@/app/dashboard/[guildId]/role-counters/page";
import Tickets from "@/app/dashboard/[guildId]/tickets/page";
import KeyPanels from "@/app/dashboard/[guildId]/key-panels/page";
import Applications from "@/app/dashboard/[guildId]/applications/page";
import Donations from "@/app/dashboard/[guildId]/donations/page";
import Trading from "@/app/dashboard/[guildId]/trading/page";
import RobloxStore from "@/app/dashboard/[guildId]/robloxstore/page";
import Social from "@/app/dashboard/[guildId]/social/page";
import Roblox from "@/app/dashboard/[guildId]/roblox/page";
import RenameChannels from "@/app/dashboard/[guildId]/rename-channels/page";
import MacroImport from "@/app/dashboard/[guildId]/macro-import/page";
import Commands from "@/app/dashboard/[guildId]/commands/page";

type P = ComponentType<{ params: Promise<{ guildId: string }> }>;

export const HUB_PAGES: Record<string, P> = {
  announcements: Announcements, "auto-post": AutoPost, autoreply: Autoreply, sticky: Sticky, "ai-help": AiHelp,
  automod: Automod, "anti-spam": AntiSpam, "ping-protection": PingProtection, "trap-channels": TrapChannels,
  "channel-access": ChannelAccess, "audit-logs": AuditLogs,
  leveling: Leveling, "activity-rewards": ActivityRewards, giveaways: Giveaways, boost: Boost, vouch: Vouch,
  polls: Polls, slots: Slots, "fun-commands": FunCommands,
  onboarding: Onboarding, "reaction-roles": ReactionRoles, "member-counter": MemberCounter, "role-counters": RoleCounters,
  tickets: Tickets, "key-panels": KeyPanels, applications: Applications, donations: Donations, trading: Trading,
  robloxstore: RobloxStore,
  social: Social, roblox: Roblox, "rename-channels": RenameChannels, "macro-import": MacroImport, commands: Commands,
};
