import type { ComponentType } from "react";
import { MessageSquareIcon, ShieldIcon, TrendingUpIcon, UsersRoundIcon, LifeBuoyIcon, PlugIcon } from "lucide-react";
import {
  History, ShieldAlert, ShieldBanIcon, AtSign, Lock, KeyRoundIcon,
  MessageSquareReply, Bot, Megaphone, RotateCw, Pin, PenLine, FileJson2Icon,
  TrendingUp, Zap, Gift, Rocket, ShieldCheck, Smile, Bell, Gamepad2, Store,
  UserCheck, UserPlus, Users, Tags, Ticket, Key, Heart, Handshake,
  ClipboardListIcon, BarChart3, Settings2, Dices,
} from "lucide-react";

export type Feature = {
  slug: string;
  name: string;
  description: string;
  category: string;
  icon: ComponentType<{ className?: string }>;
};

export const CATEGORIES: { id: string; label: string; blurb: string }[] = [
  { id: "post", label: "Post & reply", blurb: "Messages the bot sends for you" },
  { id: "protect", label: "Keep it safe", blurb: "Moderation and spam control" },
  { id: "grow", label: "Grow & reward", blurb: "Engage and reward members" },
  { id: "welcome", label: "Members & roles", blurb: "Onboarding, roles and counters" },
  { id: "support", label: "Support & tools", blurb: "Tickets, keys, forms and more" },
];

export const FEATURES: Feature[] = [
  { slug: "announcements", name: "Announcements", description: "Write and publish announcements", category: "post", icon: Megaphone },
  { slug: "auto-post", name: "Auto-Post", description: "Send messages on a schedule", category: "post", icon: RotateCw },
  { slug: "autoreply", name: "Auto Reply", description: "Reply to keywords automatically", category: "post", icon: MessageSquareReply },
  { slug: "ai-help", name: "AI Help", description: "AI support assistant for questions", category: "post", icon: Bot },
  { slug: "sticky", name: "Sticky Messages", description: "Keep a message at the bottom of a channel", category: "post", icon: Pin },
  { slug: "rename-channels", name: "Channel Renamer", description: "Rename channels on a rule or schedule", category: "post", icon: PenLine },
  { slug: "macro-import", name: "Macro Import", description: "Bulk-import setups from JSON", category: "post", icon: FileJson2Icon },

  { slug: "automod", name: "Auto Moderation", description: "Filters and automatic actions", category: "protect", icon: ShieldAlert },
  { slug: "anti-spam", name: "Anti-Spam", description: "Stop floods, repeats and raids", category: "protect", icon: ShieldBanIcon },
  { slug: "ping-protection", name: "Ping Protection", description: "Block unwanted pings", category: "protect", icon: AtSign },
  { slug: "trap-channels", name: "Trap Channels", description: "Catch bots and scammers", category: "protect", icon: Lock },
  { slug: "channel-access", name: "Channel Access", description: "Control who sees which channels", category: "protect", icon: KeyRoundIcon },
  { slug: "audit-logs", name: "Audit Logs", description: "See what changed and who did it", category: "protect", icon: History },

  { slug: "leveling", name: "Leveling", description: "XP, levels and rewards", category: "grow", icon: TrendingUp },
  { slug: "activity-rewards", name: "Activity Rewards", description: "Free premium keys at message milestones", category: "grow", icon: Zap },
  { slug: "giveaways", name: "Giveaways", description: "Run giveaways with winners", category: "grow", icon: Gift },
  { slug: "boost", name: "Boost Rewards", description: "Thank server boosters", category: "grow", icon: Rocket },
  { slug: "vouch", name: "Vouch System", description: "Member vouches and reputation", category: "grow", icon: ShieldCheck },
  { slug: "slots", name: "777 Key Machine", description: "Slot game where members win key days", category: "grow", icon: Dices },
  { slug: "fun-commands", name: "Fun Commands", description: "Games and fun slash commands", category: "grow", icon: Smile },
  { slug: "social", name: "Social Notifications", description: "Post when creators go live or upload", category: "grow", icon: Bell },
  { slug: "roblox", name: "Roblox Monitor", description: "Track Roblox games", category: "grow", icon: Gamepad2 },
  { slug: "robloxstore", name: "Roblox Store", description: "Sell and deliver Roblox items", category: "grow", icon: Store },

  { slug: "onboarding", name: "Onboarding", description: "Welcome and verify new members", category: "welcome", icon: UserCheck },
  { slug: "reaction-roles", name: "Reaction Roles", description: "Let members pick their roles", category: "welcome", icon: UserPlus },
  { slug: "member-counter", name: "Member Counter", description: "Live member count channel", category: "welcome", icon: Users },
  { slug: "role-counters", name: "Role Counters", description: "Live counts per role", category: "welcome", icon: Tags },

  { slug: "tickets", name: "Tickets", description: "Support ticket panels", category: "support", icon: Ticket },
  { slug: "key-panels", name: "Key Panels", description: "Key system panels", category: "support", icon: Key },
  { slug: "donations", name: "Donations", description: "Donation tracking", category: "support", icon: Heart },
  { slug: "trading", name: "Trading", description: "Trading channels and rules", category: "support", icon: Handshake },
  { slug: "applications", name: "Applications", description: "Staff and member forms", category: "support", icon: ClipboardListIcon },
  { slug: "polls", name: "Polls", description: "Create polls", category: "support", icon: BarChart3 },
  { slug: "commands", name: "Command Access", description: "Who can use which commands", category: "support", icon: Settings2 },
];

export function featureFromPath(pathname: string): Feature | undefined {
  const m = pathname.match(/^\/dashboard\/\d+\/([^/]+)/);
  return m ? FEATURES.find((f) => f.slug === m[1]) : undefined;
}

/* ── Hubs: related features grouped on ONE page, one tab each ────────────── */
export type Hub = {
  id: string;
  label: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
  tabs: string[]; // feature slugs, in tab order
};

export const HUBS: Hub[] = [
  { id: "messaging", label: "Messaging", description: "Announcements, scheduled posts, auto replies and AI help.", icon: MessageSquareIcon,
    tabs: ["announcements", "auto-post", "autoreply", "sticky", "ai-help"] },
  { id: "moderation", label: "Moderation", description: "Filters, spam control, protection and the audit log.", icon: ShieldIcon,
    tabs: ["automod", "anti-spam", "ping-protection", "trap-channels", "channel-access", "audit-logs"] },
  { id: "community", label: "Community", description: "Levels, rewards, giveaways, boosts, vouches and polls.", icon: TrendingUpIcon,
    tabs: ["leveling", "activity-rewards", "giveaways", "boost", "vouch", "polls", "slots", "fun-commands"] },
  { id: "members", label: "Members", description: "Onboarding, reaction roles and live counters.", icon: UsersRoundIcon,
    tabs: ["onboarding", "reaction-roles", "member-counter", "role-counters"] },
  { id: "support", label: "Support & store", description: "Tickets, key panels, applications, donations and trading.", icon: LifeBuoyIcon,
    tabs: ["tickets", "key-panels", "applications", "donations", "trading", "robloxstore"] },
  { id: "integrations", label: "Integrations", description: "Social alerts, Roblox, channel renaming, imports and command access.", icon: PlugIcon,
    tabs: ["social", "roblox", "rename-channels", "macro-import", "commands"] },
];

export function hubOf(slug: string): Hub | undefined {
  return HUBS.find((h) => h.tabs.includes(slug));
}

/** Where a feature lives now: a tab on its hub page. */
export function featureHref(guildId: string, slug: string): string {
  const hub = hubOf(slug);
  return hub ? `/dashboard/${guildId}/hub/${hub.id}?tab=${slug}` : `/dashboard/${guildId}/${slug}`;
}
