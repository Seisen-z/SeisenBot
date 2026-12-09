"use client";

import { useCallback, useEffect, useState, use } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { fetchApi } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { PageTitle, SettingCard, SaveBar } from "@/components/ui/kit";
import { useDebouncedAutoSave } from "@/hooks/use-debounced-auto-save";
import { 
  SmileIcon,
  SparklesIcon,
  MessageCircleIcon,
  LightbulbIcon,
  QuoteIcon,
  BrainIcon,
  FlameIcon,
  HeartIcon,
  PlusIcon,
  XIcon
} from "lucide-react";

interface FunConfig {
  eight_ball: string[];
  roasts: string[];
  compliments: string[];
  jokes: string[];
  fun_facts: string[];
  riddles: string[];
  quotes: string[];
  hello_greetings: string[];
}

const commandCategories = [
  {
    key: "eight_ball" as keyof FunConfig,
    label: "🎱 8Ball Responses",
    icon: SparklesIcon,
    description: "Custom responses for the /8ball command",
    placeholder: "Enter one response per line...\n\nExample:\n🎱 Absolutely yes!\n🎱 Maybe later...\n🎱 Don't count on it"
  },
  {
    key: "roasts" as keyof FunConfig,
    label: "🔥 Roasts",
    icon: FlameIcon,
    description: "Fun roast messages for the /roast command",
    placeholder: "Enter one roast per line...\n\nExample:\nYou're like a cloud... when you disappear, it's a beautiful day! ☁️\nI'd roast you, but my mom told me not to burn trash 🗑️"
  },
  {
    key: "compliments" as keyof FunConfig,
    label: "❤️ Compliments",
    icon: HeartIcon,
    description: "Sweet compliment messages for the /compliment command",
    placeholder: "Enter one compliment per line...\n\nExample:\nYou're absolutely amazing! ✨\nYour smile could light up the whole world! 😊"
  },
  {
    key: "jokes" as keyof FunConfig,
    label: "😄 Jokes",
    icon: SmileIcon,
    description: "Funny jokes for the /joke command",
    placeholder: "Enter one joke per line...\n\nExample:\nWhy don't scientists trust atoms? Because they make up everything! 🔬\nWhat do you call a bear with no teeth? A gummy bear! 🐻"
  },
  {
    key: "fun_facts" as keyof FunConfig,
    label: "💡 Fun Facts",
    icon: LightbulbIcon,
    description: "Interesting facts for the /funfact command",
    placeholder: "Enter one fun fact per line...\n\nExample:\nHoney never spoils! 🍯\nOctopuses have three hearts! 🐙"
  },
  {
    key: "riddles" as keyof FunConfig,
    label: "🧩 Riddles",
    icon: BrainIcon,
    description: "Brain teasers and riddles for the /riddle command",
    placeholder: "Enter one riddle per line...\n\nExample:\nWhat has keys but no locks? A keyboard! ⌨️\nWhat gets wetter the more it dries? A towel! 🧺"
  },
  {
    key: "quotes" as keyof FunConfig,
    label: "💬 Quotes",
    icon: QuoteIcon,
    description: "Inspirational quotes for the /quote command",
    placeholder: "Enter one quote per line...\n\nExample:\nThe only way to do great work is to love what you do. - Steve Jobs\nBelieve you can and you're halfway there. - Theodore Roosevelt"
  },
  {
    key: "hello_greetings" as keyof FunConfig,
    label: "👋 Hello Greetings",
    icon: MessageCircleIcon,
    description: "Greetings for the /hello command",
    placeholder: "Enter one greeting per line...\n\nExample:\nHello there! 👋\nHey! What's up? 🌟\nGreetings, friend! ✨"
  }
];

export default function FunCommandsPage({ params }: { params: Promise<{ guildId: string }> }) {
  const resolvedParams = use(params);
  const guildId = resolvedParams.guildId;
  const { toast } = useToast();
  const [config, setConfig] = useState<FunConfig>({
    eight_ball: [],
    roasts: [],
    compliments: [],
    jokes: [],
    fun_facts: [],
    riddles: [],
    quotes: [],
    hello_greetings: []
  });
  const [activeCategory, setActiveCategory] = useState<keyof FunConfig>("eight_ball");
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);

  useEffect(() => {
    fetchApi(`/guilds/${guildId}/fun-commands`)
      .then((data) => {
        setConfig(data || {
          eight_ball: [],
          roasts: [],
          compliments: [],
          jokes: [],
          fun_facts: [],
          riddles: [],
          quotes: [],
          hello_greetings: []
        });
      })
      .catch((err) => toast("Failed to load Fun Commands", "error"))
      .finally(() => setInitialLoadComplete(true));
  }, [guildId, toast]);

  const persistConfig = useCallback(async (nextConfig: FunConfig) => {
    await fetchApi(`/guilds/${guildId}/fun-commands`, undefined, {
      method: "PUT",
      body: JSON.stringify(nextConfig),
    });
    setLastSaved(new Date());
  }, [guildId]);

  useDebouncedAutoSave({
    value: config,
    enabled: initialLoadComplete,
    contextKey: guildId,
    delay: 1400,
    onSave: persistConfig,
    onError: (err: any) => toast(err?.message || "Auto-save failed for fun commands", "error"),
  });

  const handleSave = async () => {
    setSaving(true);
    try {
      await persistConfig(config);
      toast("Saved Fun Commands Successfully!");
    } catch (e: any) {
        toast(e?.message || "Failed to save fun commands.", "error");
      } finally {
      setSaving(false);
    }
  };

  const [draft, setDraft] = useState("");

  const addItems = (text: string) => {
    const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return;
    setConfig((prev) => ({ ...prev, [activeCategory]: [...(prev[activeCategory] || []), ...lines.filter((l) => !(prev[activeCategory] || []).includes(l))] }));
    setDraft("");
  };
  const removeItem = (idx: number) =>
    setConfig((prev) => ({ ...prev, [activeCategory]: (prev[activeCategory] || []).filter((_, i) => i !== idx) }));

  const activeData = config[activeCategory] || [];
  const activeInfo = commandCategories.find((c) => c.key === activeCategory);
  const total = commandCategories.reduce((n, c) => n + (config[c.key]?.length || 0), 0);
  const slash: Record<string, string> = { eight_ball: "/8ball", roasts: "/roast", compliments: "/compliment", jokes: "/joke", fun_facts: "/funfact", riddles: "/riddle", quotes: "/quote", hello_greetings: "/hello" };

  return (
    <div className="space-y-6 pb-28">
      <PageTitle icon={SparklesIcon} title="Fun commands" description={`Custom replies for your server's fun commands. ${total} responses across ${commandCategories.length} commands.`} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {commandCategories.map((c) => {
          const I = c.icon;
          const isActive = c.key === activeCategory;
          const count = config[c.key]?.length || 0;
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => { setActiveCategory(c.key); setDraft(""); }}
              className={`rounded-2xl border p-4 text-left transition ${isActive ? "border-white/30 bg-white/[0.09]" : "border-white/[0.06] bg-card hover:bg-white/[0.05]"}`}
            >
              <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.07] text-slate-200"><I className="h-4 w-4" /></span>
              <p className="font-mono text-sm font-semibold text-white">{slash[c.key]}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{count} {count === 1 ? "response" : "responses"}</p>
            </button>
          );
        })}
      </div>

      {activeInfo && (
        <SettingCard icon={activeInfo.icon} title={activeInfo.label.replace(/^\S+\s/, "")} description={activeInfo.description}>
          <div className="flex gap-2">
            <Textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); addItems(draft); } }}
              rows={2}
              placeholder="Type a response and press Enter. Paste several lines to add them all at once."
              className="min-h-0 flex-1"
            />
            <Button onClick={() => addItems(draft)} disabled={!draft.trim()} className="h-auto shrink-0 rounded-xl px-5">
              <PlusIcon className="mr-1.5 h-4 w-4" /> Add
            </Button>
          </div>

          {activeData.length === 0 ? (
            <p className="mt-6 rounded-xl border border-dashed border-white/10 py-10 text-center text-sm text-muted-foreground">
              Nothing here yet, so the bot uses its built-in replies.
            </p>
          ) : (
            <ul className="mt-5 grid grid-cols-1 gap-2 lg:grid-cols-2">
              {activeData.map((item, i) => (
                <li key={`${i}-${item}`} className="group flex items-start justify-between gap-3 rounded-xl bg-white/[0.045] px-4 py-3 text-sm text-slate-200">
                  <span className="min-w-0 break-words">{item}</span>
                  <button type="button" onClick={() => removeItem(i)} className="mt-0.5 shrink-0 text-muted-foreground opacity-60 transition hover:text-rose-400 group-hover:opacity-100" aria-label="Remove">
                    <XIcon className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </SettingCard>
      )}
      <SaveBar saving={saving} lastSaved={lastSaved} onSave={handleSave} />
    </div>
  );
}
