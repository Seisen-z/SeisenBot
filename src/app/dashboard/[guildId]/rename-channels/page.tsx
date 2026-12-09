"use client";

import { use, useEffect, useState, useMemo } from "react";
import { PageTitle, StatCard } from "@/components/ui/kit";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDiscordChannels, Channel, GUILD_RESOURCE_REFRESH_EVENT } from "@/components/ui/discord-selects";
import {
  PenLineIcon,
  SearchIcon,
  RefreshCcwIcon,
  PlayIcon,
  CheckCircle2Icon,
  AlertTriangleIcon,
  XCircleIcon,
  XIcon,
  HashIcon,
  Volume2Icon,
  FolderIcon,
  MessageSquareIcon,
  Loader2Icon,
  ChevronDownIcon,
  ChevronRightIcon,
  LayersIcon,
  ListFilterIcon,
  RotateCwIcon,
  Edit2Icon,
  ChevronsUpDownIcon,
} from "lucide-react";

type RenameState = "unchanged" | "modified" | "pending" | "processing" | "success" | "rate-limited" | "error";

interface ChannelStatus {
  state: RenameState;
  errorMsg?: string;
}

export default function ChannelRenamerPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = use(params);
  const { toast } = useToast();
  
  // Channels hook
  const { channels, loading, errorMsg } = useDiscordChannels(guildId);
  
  // Local state
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState<string>("all");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"grouped" | "flat">("grouped");
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [editingCategoryIds, setEditingCategoryIds] = useState<Record<string, boolean>>({});
  
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [cooldown, setCooldown] = useState<number>(5);
  const [running, setRunning] = useState(false);
  const [currentIdx, setCurrentIdx] = useState<number>(-1);
  const [countdown, setCountdown] = useState<number>(0);
  const [statuses, setStatuses] = useState<Record<string, ChannelStatus>>({});

  // Helper to determine channel icons
  const getChannelIcon = (type: number) => {
    switch (type) {
      case 2: // Voice
      case 13: // Stage
        return <Volume2Icon className="h-4 w-4 text-sky-400 shrink-0" />;
      case 4: // Category
        return <FolderIcon className="h-4 w-4 shrink-0 text-slate-400" />;
      case 15: // Forum
        return <MessageSquareIcon className="h-4 w-4 text-emerald-400 shrink-0" />;
      case 0: // Text
      case 5: // Announcement
      default:
        return <HashIcon className="h-4 w-4 text-muted-foreground shrink-0" />;
    }
  };

  // Categories list
  const categoryList = useMemo(() => {
    if (!channels) return [];
    return channels
      .filter((c) => c.type === 4)
      .sort((a, b) => a.position - b.position);
  }, [channels]);

  // Filter channels
  const filteredChannels = useMemo(() => {
    if (!channels) return [];
    const query = search.trim().toLowerCase();

    return channels.filter((c) => {
      const chanName = (c.name || "").toLowerCase();
      const matchesSearch = !query || chanName.includes(query);
      
      let matchesType = true;
      if (filterType === "text") {
        matchesType = c.type === 0 || c.type === 5 || c.type === 15;
      } else if (filterType === "voice") {
        matchesType = c.type === 2 || c.type === 13;
      } else if (filterType === "category") {
        matchesType = c.type === 4;
      }
      
      let matchesCategory = true;
      if (selectedCategoryId !== "all") {
        if (selectedCategoryId === "uncategorized") {
          matchesCategory = !c.parent_id && c.type !== 4;
        } else {
          const catId = String(selectedCategoryId);
          const parentId = c.parent_id ? String(c.parent_id) : null;
          matchesCategory = parentId === catId || String(c.id) === catId;
        }
      }

      return matchesSearch && matchesType && matchesCategory;
    });
  }, [channels, search, filterType, selectedCategoryId]);

  // Group channels by Category for Grouped View
  const groupedChannels = useMemo(() => {
    if (!channels) return [];
    
    const catMap = new Map<string, Channel[]>();
    const uncategorized: Channel[] = [];
    const query = search.trim().toLowerCase();

    categoryList.forEach((cat) => catMap.set(String(cat.id), []));

    filteredChannels.forEach((chan) => {
      if (chan.type === 4) return; // Categories handled as group headers

      const parentId = chan.parent_id ? String(chan.parent_id) : null;

      if (parentId && catMap.has(parentId)) {
        catMap.get(parentId)!.push(chan);
      } else {
        uncategorized.push(chan);
      }
    });

    catMap.forEach((list) => list.sort((a, b) => a.position - b.position));
    uncategorized.sort((a, b) => a.position - b.position);

    const result: Array<{ category: Channel | null; channels: Channel[] }> = [];

    categoryList.forEach((cat) => {
      const catIdStr = String(cat.id);
      if (selectedCategoryId !== "all" && selectedCategoryId !== catIdStr) return;
      
      const items = catMap.get(catIdStr) || [];
      const catMatchesSearch = query ? (cat.name || "").toLowerCase().includes(query) : false;

      if (items.length > 0 || catMatchesSearch || (!query && filterType !== "text" && filterType !== "voice")) {
        result.push({ category: cat, channels: items });
      }
    });

    if (
      (selectedCategoryId === "all" || selectedCategoryId === "uncategorized") &&
      uncategorized.length > 0 &&
      filterType !== "category"
    ) {
      result.push({ category: null, channels: uncategorized });
    }

    return result;
  }, [channels, categoryList, filteredChannels, selectedCategoryId, filterType, search]);

  // Track modified count
  const modifiedChannels = useMemo(() => {
    return (channels || []).filter((c) => {
      const editedName = edits[String(c.id)];
      return editedName !== undefined && editedName !== c.name && editedName.trim() !== "";
    });
  }, [channels, edits]);

  // Handle name edits
  const handleEdit = (channelId: string | number, newName: string) => {
    if (running) return;
    const key = String(channelId);
    setEdits((prev) => ({
      ...prev,
      [key]: newName,
    }));
  };

  // Revert single channel edit
  const handleResetChannel = (channelId: string | number) => {
    if (running) return;
    const key = String(channelId);
    setEdits((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setStatuses((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  // Revert all edits
  const handleResetAll = () => {
    if (running) return;
    setEdits({});
    setStatuses({});
    toast("All modifications cleared.");
  };

  const toggleCategoryCollapse = (catId: string) => {
    setCollapsedCategories((prev) => ({
      ...prev,
      [catId]: !prev[catId],
    }));
  };

  const toggleAllCollapse = () => {
    const allCollapsed = categoryList.every((cat) => collapsedCategories[String(cat.id)]);
    const next: Record<string, boolean> = {};
    categoryList.forEach((cat) => {
      next[String(cat.id)] = !allCollapsed;
    });
    next["uncategorized"] = !allCollapsed;
    setCollapsedCategories(next);
  };

  const toggleCategoryRenameInput = (catId: string) => {
    setEditingCategoryIds((prev) => ({
      ...prev,
      [catId]: !prev[catId],
    }));
  };

  // Delay helper that also updates countdown state
  const waitWithCountdown = async (seconds: number, signal: AbortSignal) => {
    setCountdown(seconds);
    for (let i = seconds; i > 0; i--) {
      if (signal.aborted) return;
      setCountdown(i);
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    setCountdown(0);
  };

  // Sequential rename queue runner with automatic retries on rate limits / errors
  const handleRename = async () => {
    if (running) return;
    if (modifiedChannels.length === 0) {
      toast("No modified channels to rename.", "error");
      return;
    }

    setRunning(true);
    
    // Set all modified channels to pending status
    const initialStatuses: Record<string, ChannelStatus> = {};
    modifiedChannels.forEach((c) => {
      initialStatuses[String(c.id)] = { state: "pending" };
    });
    setStatuses(initialStatuses);

    const abortController = new AbortController();
    const maxRetriesPerChannel = 10;

    try {
      for (let i = 0; i < modifiedChannels.length; i++) {
        const channel = modifiedChannels[i];
        const chanIdStr = String(channel.id);
        setCurrentIdx(i);

        let success = false;
        let attempt = 0;

        while (!success && attempt < maxRetriesPerChannel) {
          attempt++;

          setStatuses((prev) => ({
            ...prev,
            [chanIdStr]: {
              state: "processing",
              errorMsg: attempt > 1 ? `Retrying attempt ${attempt}/${maxRetriesPerChannel}...` : undefined,
            },
          }));

          const newName = edits[chanIdStr];

          try {
            await fetchApi(`/guilds/${guildId}/channels/${chanIdStr}`, undefined, {
              method: "PATCH",
              body: JSON.stringify({ name: newName }),
            });

            success = true;

            setStatuses((prev) => ({
              ...prev,
              [chanIdStr]: { state: "success" },
            }));

            setEdits((prev) => {
              const next = { ...prev };
              delete next[chanIdStr];
              return next;
            });
          } catch (err: any) {
            const isRateLimit = err?.status === 429 || /rate limit/i.test(err?.message || "");
            
            let waitSeconds = cooldown;
            const match = err?.message?.match(/retry after ([\d.]+)s/i);
            if (match && match[1]) {
              const parsed = parseFloat(match[1]);
              if (!isNaN(parsed) && parsed > 0) {
                waitSeconds = Math.ceil(parsed);
              }
            }

            if (attempt < maxRetriesPerChannel) {
              setStatuses((prev) => ({
                ...prev,
                [chanIdStr]: {
                  state: "rate-limited",
                  errorMsg: `Rate limited / Retry in ${waitSeconds}s (Attempt ${attempt}/${maxRetriesPerChannel})`,
                },
              }));

              toast(
                `Rate limit on "${channel.name}". Retrying in ${waitSeconds}s (Attempt ${attempt}/${maxRetriesPerChannel})...`,
                "error"
              );

              await waitWithCountdown(waitSeconds, abortController.signal);
            } else {
              setStatuses((prev) => ({
                ...prev,
                [chanIdStr]: {
                  state: "error",
                  errorMsg: `Failed after ${maxRetriesPerChannel} attempts: ${err?.message || "Error"}`,
                },
              }));
              toast(`Stopped retrying "${channel.name}" after ${maxRetriesPerChannel} failed attempts.`, "error");
              break;
            }
          }
        }

        if (i < modifiedChannels.length - 1 && success) {
          await waitWithCountdown(cooldown, abortController.signal);
        }
      }
      
      window.dispatchEvent(new CustomEvent(GUILD_RESOURCE_REFRESH_EVENT));
      toast("Channel rename process finished.");
    } catch (e: any) {
      toast(`An unexpected error occurred: ${e.message}`, "error");
    } finally {
      setRunning(false);
      setCurrentIdx(-1);
      setCountdown(0);
    }
  };

  // Determine inline status badge
  const renderStatusBadge = (channel: Channel) => {
    const chanIdStr = String(channel.id);
    const isChanModified = edits[chanIdStr] !== undefined && edits[chanIdStr] !== channel.name;
    const status = statuses[chanIdStr];

    if (!isChanModified && !status) return null;

    let state: RenameState = "modified";
    let errorMsg = "";

    if (status) {
      state = status.state;
      errorMsg = status.errorMsg || "";
    }

    switch (state) {
      case "pending":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
            <span className="h-1.5 w-1.5 rounded-full bg-slate-400"></span>
            Pending
          </span>
        );
      case "processing":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-medium text-sky-300">
            <Loader2Icon className="h-3 w-3 animate-spin text-blue-400" />
            {errorMsg || "Renaming..."}
          </span>
        );
      case "success":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
            <CheckCircle2Icon className="h-3.5 w-3.5 text-emerald-400" />
            Saved
          </span>
        );
      case "rate-limited":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-300" title={errorMsg}>
            <RotateCwIcon className="h-3.5 w-3.5 animate-spin text-amber-400" />
            {errorMsg || "Rate Limited (Retrying)"}
          </span>
        );
      case "error":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-medium text-rose-300" title={errorMsg}>
            <XCircleIcon className="h-3.5 w-3.5 text-rose-400" />
            Failed
          </span>
        );
      case "modified":
      default:
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.12] px-2.5 py-0.5 text-[11px] font-medium text-white">
            <span className="h-1.5 w-1.5 rounded-full bg-white"></span>
            Modified
          </span>
        );
    }
  };

  // Render a single channel row
  const renderChannelRow = (channel: Channel, isSubItem = false) => {
    const chanIdStr = String(channel.id);
    const isChanModified = edits[chanIdStr] !== undefined && edits[chanIdStr] !== channel.name;
    const currentVal = edits[chanIdStr] ?? channel.name;

    return (
      <div
        key={chanIdStr}
        className={`flex shrink-0 flex-col items-start justify-between gap-3 rounded-xl p-3 transition sm:flex-row sm:items-center ${
          isChanModified ? "bg-white/[0.10] ring-1 ring-white/25" : "bg-white/[0.04] hover:bg-white/[0.07]"
        }`}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.07]">
            {getChannelIcon(channel.type)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="truncate text-sm font-semibold text-slate-100">
                {channel.name}
              </span>
              {renderStatusBadge(channel)}
            </div>
            {isChanModified && (
              <span className="text-[11px] text-muted-foreground truncate block">
                Original: {channel.name}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto shrink-0 justify-end">
          <Input
            value={currentVal}
            onChange={(e) => handleEdit(chanIdStr, e.target.value)}
            disabled={running}
            className="w-full sm:w-64 text-sm"
            placeholder="New channel name..."
          />

          {isChanModified && (
            <Button
              variant="ghost"
              size="sm"
              className="h-9 px-2.5 text-muted-foreground hover:text-white hover:bg-white/10 rounded-lg shrink-0"
              onClick={() => handleResetChannel(chanIdStr)}
              disabled={running}
              title="Revert changes"
            >
              <RefreshCcwIcon className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageTitle
        icon={PenLineIcon}
        title="Channel renamer"
        description="Batch rename channels. Renames run one at a time with a cooldown and retry on rate limits."
        actions={
          <>
            {modifiedChannels.length > 0 && !running && (
              <Button variant="outline" size="sm" className="rounded-full text-rose-300" onClick={handleResetAll}>
                <XIcon className="mr-1.5 h-3.5 w-3.5" /> Discard all ({modifiedChannels.length})
              </Button>
            )}
            <Button size="sm" className="rounded-full" onClick={handleRename} disabled={running || modifiedChannels.length === 0}>
              {running ? (<><Loader2Icon className="mr-1.5 h-4 w-4 animate-spin" /> Renaming ({currentIdx + 1}/{modifiedChannels.length})</>) : (<><PlayIcon className="mr-1.5 h-4 w-4" /> Apply renames ({modifiedChannels.length})</>)}
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Channels" value={loading ? "..." : channels.length} icon={HashIcon} />
        <StatCard label="Categories" value={categoryList.length} icon={FolderIcon} />
        <StatCard label="Modified" value={modifiedChannels.length} icon={PenLineIcon} />
        <StatCard label="Cooldown" value={`${cooldown}s`} icon={RotateCwIcon} />
      </div>

      {/* Progress queue banner */}
      {running && (
        <div className="flex w-full flex-col gap-3 rounded-2xl border border-white/[0.06] bg-card p-5">
          <div className="flex justify-between items-center text-sm">
            <span className="font-semibold text-white flex items-center gap-2">
              <Loader2Icon className="h-4 w-4 animate-spin" />
              Batch renaming in progress...
            </span>
            <span className="text-xs text-foreground/85 font-medium">
              Renamed {currentIdx} of {modifiedChannels.length} channels
            </span>
          </div>
          
          <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-white transition-all duration-500"
              style={{ width: `${(currentIdx / modifiedChannels.length) * 100}%` }}
            ></div>
          </div>

          {countdown > 0 && (
            <div className="text-xs text-amber-300 font-medium flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-400"></span>
              Waiting {countdown}s cooldown before retry / next rename...
            </div>
          )}
        </div>
      )}

      {/* Toolbar: Filters & Settings */}
      <div className="flex flex-col gap-4 rounded-2xl border border-white/[0.06] bg-card p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {/* Search Box */}
          <div className="relative">
            <SearchIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search channel or category..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="rounded-full pl-10"
              disabled={running}
            />
          </div>

          {/* Filter by Category Dropdown */}
          <div>
            <select
              value={selectedCategoryId}
              onChange={(e) => setSelectedCategoryId(e.target.value)}
              className="h-10 w-full rounded-full px-4 text-sm"
              disabled={running}
            >
              <option value="all">📁 All Categories ({categoryList.length})</option>
              <option value="uncategorized">Uncategorized</option>
              {categoryList.map((cat) => (
                <option key={String(cat.id)} value={String(cat.id)}>
                  📁 {cat.name}
                </option>
              ))}
            </select>
          </div>

          {/* Type Filter */}
          <div>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="h-10 w-full rounded-full px-4 text-sm"
              disabled={running}
            >
              <option value="all">All Channel Types</option>
              <option value="text">Text Channels</option>
              <option value="voice">Voice Channels</option>
              <option value="category">Categories Only</option>
            </select>
          </div>

          {/* Cooldown Settings */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-semibold text-muted-foreground shrink-0">Cooldown:</span>
            <Input
              type="number"
              min={1}
              max={60}
              value={cooldown}
              onChange={(e) => setCooldown(Math.max(1, parseInt(e.target.value) || 1))}
              disabled={running}
              className="w-full"
            />
            <span className="text-xs text-muted-foreground shrink-0">sec</span>
          </div>
        </div>

        {/* View Mode Toggle */}
        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex w-fit items-center gap-1 rounded-full bg-white/[0.06] p-1">
              <button
                type="button"
                onClick={() => setViewMode("grouped")}
                className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                  viewMode === "grouped"
                    ? "bg-white text-neutral-900"
                    : "text-muted-foreground hover:text-white"
                }`}
              >
                <LayersIcon className="h-3.5 w-3.5" />
                Grouped by Category
              </button>
              <button
                type="button"
                onClick={() => setViewMode("flat")}
                className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                  viewMode === "flat"
                    ? "bg-white text-neutral-900"
                    : "text-muted-foreground hover:text-white"
                }`}
              >
                <ListFilterIcon className="h-3.5 w-3.5" />
                Flat List
              </button>
            </div>

            {viewMode === "grouped" && (
              <Button
                variant="ghost"
                size="sm"
                onClick={toggleAllCollapse}
                className="h-8 rounded-full text-xs text-muted-foreground hover:bg-white/10 hover:text-white"
              >
                <ChevronsUpDownIcon className="mr-1.5 h-3.5 w-3.5" />
                Collapse / Expand All
              </Button>
            )}
          </div>

          <span className="text-xs text-muted-foreground">
            Showing {filteredChannels.length} channel(s)
          </span>
        </div>
      </div>

      {/* Channels List Container */}
      <div className="flex min-h-[300px] flex-col gap-4">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
            <Loader2Icon className="h-8 w-8 animate-spin mb-2" />
            <p className="text-sm">Loading channels from Discord...</p>
          </div>
        ) : errorMsg ? (
          <div className="flex flex-col items-center justify-center py-12 text-rose-400 bg-rose-500/5 rounded-xl border border-rose-500/10">
            <XCircleIcon className="h-8 w-8 mb-2" />
            <p className="text-sm">{errorMsg}</p>
          </div>
        ) : filteredChannels.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            <p className="text-sm">No channels match your filters.</p>
          </div>
        ) : viewMode === "flat" ? (
          /* Flat list view */
          <div className="flex flex-col gap-2">
            {filteredChannels.map((channel) => renderChannelRow(channel))}
          </div>
        ) : (
          /* Grouped by category view */
          groupedChannels.map((group) => {
            const cat = group.category;
            const catIdStr = cat ? String(cat.id) : "uncategorized";
            const catName = cat ? cat.name : "Uncategorized";
            const isCollapsed = Boolean(collapsedCategories[catIdStr]);
            const isEditingCategoryName = Boolean(editingCategoryIds[catIdStr]);

            return (
              <div
                key={catIdStr}
                className="flex shrink-0 flex-col overflow-hidden rounded-2xl border border-white/[0.06] bg-card"
              >
                {/* Category Header Bar */}
                <div className="flex flex-col items-start justify-between gap-3 border-b border-white/[0.06] px-4 py-3 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => toggleCategoryCollapse(catIdStr)}
                      className="text-muted-foreground hover:text-white transition p-1 rounded-lg hover:bg-white/10 shrink-0"
                      title={isCollapsed ? "Expand category" : "Collapse category"}
                    >
                      {isCollapsed ? (
                        <ChevronRightIcon className="h-4 w-4" />
                      ) : (
                        <ChevronDownIcon className="h-4 w-4" />
                      )}
                    </button>
                    
                    <FolderIcon className="h-4 w-4 shrink-0 text-slate-400" />
                    
                    <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap">
                      <span className="text-sm font-semibold text-white truncate">
                        {catName}
                      </span>
                      <span className="rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[11px] font-medium text-slate-300 shrink-0">
                        {group.channels.length} {group.channels.length === 1 ? "channel" : "channels"}
                      </span>
                      {cat && renderStatusBadge(cat)}
                    </div>
                  </div>

                  {/* Renaming Category itself */}
                  {cat && (
                    <div className="flex items-center gap-2 w-full sm:w-auto shrink-0 justify-end">
                      {isEditingCategoryName ? (
                        <>
                          <Input
                            value={edits[catIdStr] ?? cat.name}
                            onChange={(e) => handleEdit(catIdStr, e.target.value)}
                            disabled={running}
                            className="w-full sm:w-56 text-xs"
                            placeholder="Edit category name..."
                          />
                          {edits[catIdStr] !== undefined && edits[catIdStr] !== cat.name && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 px-2 text-muted-foreground hover:text-white hover:bg-white/10 rounded-lg"
                              onClick={() => handleResetChannel(catIdStr)}
                              disabled={running}
                              title="Revert category name"
                            >
                              <RefreshCcwIcon className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 px-2 text-muted-foreground hover:text-foreground/85"
                            onClick={() => toggleCategoryRenameInput(catIdStr)}
                            title="Done editing category name"
                          >
                            <XIcon className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 rounded-full px-3 text-xs text-muted-foreground hover:bg-white/10 hover:text-white"
                          onClick={() => toggleCategoryRenameInput(catIdStr)}
                          disabled={running}
                        >
                          <Edit2Icon className="mr-1.5 h-3 w-3" />
                          Rename Category
                        </Button>
                      )}
                    </div>
                  )}
                </div>

                {/* Category Children Channels */}
                {!isCollapsed && (
                  <div className="flex flex-col gap-2 p-3">
                    {group.channels.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic px-2 py-1">
                        No channels match filters in this category.
                      </p>
                    ) : (
                      group.channels.map((channel) => renderChannelRow(channel, true))
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
