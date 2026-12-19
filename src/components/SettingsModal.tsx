import React, { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch, type AuthUserSummary } from "../lib/firebaseAuth";
import {
  ArrowLeft,
  Brain,
  Check,
  Database,
  Download,
  FileText,
  LogOut,
  Moon,
  PhoneCall,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Trash2,
  User,
  X,
} from "lucide-react";
import {
  CallMood,
  CallPace,
  CallVoiceEngine,
  Conversation,
  MemorySummaryResponse,
  ReadingFont,
  UserPreferences,
  WritingStyle,
} from "../types/chat";

type SettingsPageId = "umum" | "personalisasi" | "suara" | "memori" | "data";

interface SettingsModalProps {
  preferences: UserPreferences;
  conversations: Conversation[];
  authUser?: AuthUserSummary | null;
  onSignOut?: () => void;
  onSave: (updated: UserPreferences) => void;
  onClearAllChats: () => void;
  onResetPreferences: () => void;
  onClose: () => void;
}

const NAV_ITEMS: Array<{
  id: SettingsPageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "umum", label: "Umum", icon: User },
  { id: "personalisasi", label: "Personalisasi", icon: SlidersHorizontal },
  { id: "suara", label: "Panggilan Suara", icon: PhoneCall },
  { id: "memori", label: "Memori AI", icon: Brain },
  { id: "data", label: "Riwayat & Data", icon: Database },
];

const WRITING_STYLES: Array<{ id: WritingStyle; label: string }> = [
  { id: "normal", label: "Normal" },
  { id: "concise", label: "Ringkas" },
  { id: "formal", label: "Formal" },
  { id: "explanatory", label: "Mendalam" },
];

const VOICE_CHAR_PRESETS: Array<{
  id: string;
  label: string;
  group: "Wanita" | "Pria" | "Anime";
  prompt: string;
}> = [
  {
    id: "gadis",
    label: "Gadis — Hangat",
    group: "Wanita",
    prompt:
      "A warm, friendly young Indonesian woman with a gentle, clear voice, smiling subtly, speaking naturally at a steady conversational pace with crisp pronunciation",
  },
  {
    id: "nadia",
    label: "Nadia — Lembut",
    group: "Wanita",
    prompt:
      "A soft-spoken, soothing young Indonesian woman with a warm airy voice, calm and caring tone, gentle pacing with clear articulation",
  },
  {
    id: "salsa",
    label: "Salsa — Ceria",
    group: "Wanita",
    prompt:
      "A bright, cheerful young Indonesian woman with lively natural energy, warm smiling tone, expressive everyday intonation and clear pronunciation",
  },
  {
    id: "ngambek-wanita",
    label: "Tara — Bisa Ngambek",
    group: "Wanita",
    prompt:
      "An expressive young Indonesian woman with rich emotional range, playful pouting when sulking, sharp when annoyed, and warmly affectionate when happy",
  },
  {
    id: "ardi",
    label: "Ardi — Tenang",
    group: "Pria",
    prompt:
      "A calm, reassuring adult Indonesian man with a balanced warm voice, steady composed pace, thoughtful tone and crisp clear diction",
  },
  {
    id: "raka",
    label: "Raka — Dalam",
    group: "Pria",
    prompt:
      "A deep, mellow adult Indonesian man in his thirties, relaxed resonant baritone voice, unhurried conversational rhythm and clear articulation",
  },
  {
    id: "dimas",
    label: "Dimas — Antusias",
    group: "Pria",
    prompt:
      "An upbeat, enthusiastic young Indonesian man, bright friendly tone with warm natural energy, lively yet clear everyday speech",
  },
  {
    id: "anime-tsundere",
    label: "Hana — Tsundere",
    group: "Anime",
    prompt:
      "Cute expressive anime tsundere girl voice, spirited bright timbre, playful pouting sighs and lively fluctuating pitch",
  },
  {
    id: "anime-genki",
    label: "Mika — Genki",
    group: "Anime",
    prompt:
      "Bright bubbly energetic anime genki girl voice, sparkling cheerful enthusiasm and crisp playful inflection",
  },
  {
    id: "anime-oneesan",
    label: "Rei — Onee-san",
    group: "Anime",
    prompt:
      "Warm soothing mature anime onee-san voice, velvety gentle teasing tone with calm reassuring cadence",
  },
  {
    id: "anime-shonen",
    label: "Ren — Shonen",
    group: "Anime",
    prompt:
      "Energetic passionate teenage anime shonen hero voice, bold spirited delivery with clear dynamic emphasis",
  },
  {
    id: "anime-ikemen",
    label: "Haru — Ikemen",
    group: "Anime",
    prompt:
      "Cool composed charismatic anime ikemen male voice, smooth low-mid resonance and effortless charm",
  },
];

const MOOD_OPTIONS: Array<{ id: CallMood; label: string }> = [
  { id: "auto", label: "Auto" },
  { id: "natural", label: "Natural" },
  { id: "ceria", label: "Ceria" },
  { id: "ngambek", label: "Ngambek" },
  { id: "marah", label: "Marah" },
  { id: "lembut", label: "Lembut" },
];

const PACE_OPTIONS: Array<{ id: CallPace; label: string }> = [
  { id: "relaxed", label: "Santai" },
  { id: "normal", label: "Normal" },
  { id: "brisk", label: "Cepat" },
];

const ENGINE_OPTIONS: Array<{ id: CallVoiceEngine; label: string }> = [
  { id: "auto", label: "Otomatis" },
  { id: "voxcpm", label: "Studio Alami" },
  { id: "indextts2", label: "Emosi Realistis" },
  { id: "chatterbox", label: "Ekspresif" },
  { id: "fast", label: "Cepat" },
];

const CFG_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 1.8, label: "Natural" },
  { value: 2.0, label: "Seimbang" },
  { value: 2.3, label: "Tegas" },
];

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  preferences,
  conversations,
  authUser,
  onSignOut,
  onSave,
  onClearAllChats,
  onResetPreferences,
  onClose,
}) => {
  const [activePage, setActivePage] = useState<SettingsPageId>("umum");

  const [userName, setUserName] = useState(preferences.userName);
  const [readingFont, setReadingFont] = useState<ReadingFont>(preferences.readingFont);
  const [theme, setTheme] = useState<"light" | "dark">(preferences.theme);
  const [defaultStyle, setDefaultStyle] = useState<WritingStyle>(
    preferences.defaultStyle || "normal"
  );
  const [customInstructions, setCustomInstructions] = useState(
    preferences.customInstructions
  );
  const [memoryEnabled, setMemoryEnabled] = useState(preferences.memoryEnabled !== false);
  const [callVoiceId, setCallVoiceId] = useState(preferences.callVoiceId || "gadis");
  const [callCustomStyle, setCallCustomStyle] = useState(preferences.callCustomStyle || "");
  const [callMood, setCallMood] = useState<CallMood>(preferences.callMood || "auto");
  const [callPace, setCallPace] = useState<CallPace>(preferences.callPace || "normal");
  const [callVoiceEngine, setCallVoiceEngine] = useState<CallVoiceEngine>(
    preferences.callVoiceEngine || "auto"
  );
  const [callCfgValue, setCallCfgValue] = useState<number>(
    typeof preferences.callCfgValue === "number" ? preferences.callCfgValue : 2.0
  );

  const [memorySummary, setMemorySummary] = useState<MemorySummaryResponse | null>(null);
  const [isLoadingMemory, setIsLoadingMemory] = useState(false);
  const [confirmClearMemory, setConfirmClearMemory] = useState(false);
  const [isClearingMemory, setIsClearingMemory] = useState(false);

  const [confirmClearChats, setConfirmClearChats] = useState(false);
  const [chatsClearedNotice, setChatsClearedNotice] = useState(false);
  const [confirmResetPrefs, setConfirmResetPrefs] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const totalMessages = useMemo(
    () => conversations.reduce((sum, c) => sum + (c.messages?.length || 0), 0),
    [conversations]
  );

  useEffect(() => {
    setUserName(preferences.userName);
    setReadingFont(preferences.readingFont);
    setTheme(preferences.theme);
    setDefaultStyle(preferences.defaultStyle || "normal");
    setCustomInstructions(preferences.customInstructions);
    setMemoryEnabled(preferences.memoryEnabled !== false);
    setCallVoiceId(preferences.callVoiceId || "gadis");
    setCallCustomStyle(preferences.callCustomStyle || "");
    setCallMood(preferences.callMood || "auto");
    setCallPace(preferences.callPace || "normal");
    setCallVoiceEngine(preferences.callVoiceEngine || "auto");
    setCallCfgValue(typeof preferences.callCfgValue === "number" ? preferences.callCfgValue : 2.0);
    setMemorySummary(null);
  }, [preferences]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const fetchMemory = useCallback(async () => {
    if (!preferences.memoryGroupId) return;
    setIsLoadingMemory(true);
    try {
      const res = await apiFetch("/api/memory", {
        headers: { "X-Memory-Group": preferences.memoryGroupId },
      });
      if (res.ok) {
        const data = (await res.json()) as MemorySummaryResponse;
        setMemorySummary(data);
      }
    } catch {
      // Ignore fetch errors quietly
    } finally {
      setIsLoadingMemory(false);
    }
  }, [preferences.memoryGroupId]);

  useEffect(() => {
    if (activePage === "memori" && !memorySummary) {
      void fetchMemory();
    }
  }, [activePage, fetchMemory, memorySummary]);

  const handleDeleteFact = async (factId: string) => {
    try {
      const res = await apiFetch(`/api/memory/fact/${encodeURIComponent(factId)}`, {
        method: "DELETE",
        headers: { "X-Memory-Group": preferences.memoryGroupId },
      });
      if (res.ok) {
        setMemorySummary((prev) =>
          prev
            ? {
                ...prev,
                stats: {
                  ...prev.stats,
                  facts: Math.max(0, prev.stats.facts - 1),
                },
                facts: prev.facts.filter((f) => f.id !== factId),
              }
            : prev
        );
      }
    } catch {
      // Ignore
    }
  };

  const handleDeleteEpisode = async (episodeId: string) => {
    try {
      const res = await apiFetch(
        `/api/memory/episode/${encodeURIComponent(episodeId)}`,
        {
          method: "DELETE",
          headers: { "X-Memory-Group": preferences.memoryGroupId },
        }
      );
      if (res.ok) {
        await fetchMemory();
      }
    } catch {
      // Ignore
    }
  };

  const handleClearAllMemory = async () => {
    if (!confirmClearMemory) {
      setConfirmClearMemory(true);
      return;
    }
    setIsClearingMemory(true);
    try {
      const res = await apiFetch("/api/memory", {
        method: "DELETE",
        headers: { "X-Memory-Group": preferences.memoryGroupId },
      });
      if (res.ok) {
        setMemorySummary({ stats: { facts: 0, episodes: 0 }, facts: [], episodes: [] });
        setConfirmClearMemory(false);
      }
    } catch {
      // Ignore
    } finally {
      setIsClearingMemory(false);
    }
  };

  const handleExportJson = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      `clint-ai-chats-${dateStamp}.json`,
      JSON.stringify(conversations, null, 2),
      "application/json;charset=utf-8"
    );
  };

  const handleExportMarkdown = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    const md = conversations
      .map((conv) => {
        const header = `# ${conv.title || "Percakapan"}\n`;
        const body = (conv.messages || [])
          .map((m) => `## ${m.role === "user" ? "Pengguna" : "Clint AI"}\n\n${m.content || ""}\n`)
          .join("\n");
        return `${header}\n${body}`;
      })
      .join("\n---\n\n");
    triggerDownload(
      `clint-ai-chats-${dateStamp}.md`,
      md || "# Riwayat Chat Kosong\n",
      "text/markdown;charset=utf-8"
    );
  };

  const handleClearChats = () => {
    if (!confirmClearChats) {
      setConfirmClearChats(true);
      return;
    }
    onClearAllChats();
    setConfirmClearChats(false);
    setChatsClearedNotice(true);
    window.setTimeout(() => setChatsClearedNotice(false), 2200);
  };

  const handleResetSettings = () => {
    if (!confirmResetPrefs) {
      setConfirmResetPrefs(true);
      return;
    }
    onResetPreferences();
    setUserName("Pengguna");
    setReadingFont("serif");
    setTheme("light");
    setDefaultStyle("normal");
    setCustomInstructions("");
    setMemoryEnabled(true);
    setCallVoiceId("gadis");
    setCallCustomStyle("");
    setCallMood("auto");
    setCallPace("normal");
    setCallVoiceEngine("auto");
    setCallCfgValue(2.0);
    setConfirmResetPrefs(false);
  };

  const handleSave = (e?: React.FormEvent) => {
    e?.preventDefault();
    onSave({
      ...preferences,
      userName: userName.trim() || "Pengguna",
      readingFont,
      theme,
      defaultStyle,
      customInstructions,
      memoryEnabled,
      callVoiceId,
      callCustomStyle,
      callMood,
      callPace,
      callVoiceEngine,
      callCfgValue,
    });
    setSavedNotice(true);
    window.setTimeout(() => {
      setSavedNotice(false);
      onClose();
    }, 180);
  };

  const factsCount = memorySummary?.stats.facts ?? 0;
  const episodesCount = memorySummary?.stats.episodes ?? 0;
  const totalMemory = factsCount + episodesCount;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[var(--claude-bg)] text-[var(--claude-text)]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-fullscreen-title"
    >
      {/* Top Bar */}
      <header className="shrink-0 h-14 border-b border-[var(--claude-border)] bg-[var(--claude-surface)]/80 backdrop-blur-sm">
        <div className="max-w-5xl h-full mx-auto px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors"
              aria-label="Kembali"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h1
              id="settings-fullscreen-title"
              className="text-base font-semibold tracking-tight truncate"
            >
              Pengaturan
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-lg text-xs font-medium text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={() => handleSave()}
              className="h-8 px-3.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium text-white bg-[var(--claude-accent)] hover:bg-[var(--claude-accent-hover)] transition-colors"
            >
              {savedNotice && <Check className="w-3.5 h-3.5" />}
              <span>{savedNotice ? "Tersimpan" : "Simpan"}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Container */}
      <div className="flex-1 min-h-0 max-w-5xl w-full mx-auto flex flex-col md:flex-row">
        {/* Desktop Sidebar */}
        <aside className="hidden md:flex md:w-60 shrink-0 flex-col gap-1 p-4 border-r border-[var(--claude-border)]">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium transition-colors text-left ${
                  active
                    ? "bg-[var(--claude-surface)] text-[var(--claude-text)] border border-[var(--claude-border)] shadow-2xs"
                    : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)]"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Mobile Horizontal Tabs */}
        <nav
          aria-label="Halaman pengaturan"
          className="flex md:hidden items-center gap-1.5 px-4 py-2.5 border-b border-[var(--claude-border)] overflow-x-auto shrink-0"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? "bg-[var(--claude-surface)] text-[var(--claude-text)] border border-[var(--claude-border)]"
                    : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Page Content */}
        <main className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 md:p-8">
          <div className="max-w-2xl space-y-6">
            {activePage === "umum" && (
              <section className="space-y-5">
                <h2 className="text-sm font-semibold text-[var(--claude-text)]">
                  Umum
                </h2>

                {authUser && (
                  <div className="rounded-xl border border-[var(--claude-border)] bg-[var(--claude-surface)] p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="block text-[11px] font-medium text-[var(--claude-text-muted)]">
                        Akun Aktif
                      </span>
                      <div className="text-sm font-medium text-[var(--claude-text)] truncate">
                        {authUser.email || authUser.displayName || authUser.uid}
                      </div>
                    </div>
                    {onSignOut && (
                      <button
                        type="button"
                        onClick={onSignOut}
                        className="h-8 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400 border border-red-500/30 hover:bg-red-500/10 transition-colors shrink-0"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Keluar</span>
                      </button>
                    )}
                  </div>
                )}

                <div className="rounded-xl border border-[var(--claude-border)] bg-[var(--claude-surface)] p-4 space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="pref-name"
                      className="block text-xs font-medium text-[var(--claude-text-muted)]"
                    >
                      Nama Panggilan
                    </label>
                    <input
                      id="pref-name"
                      type="text"
                      value={userName}
                      onChange={(e) => setUserName(e.target.value)}
                      placeholder="Pengguna"
                      className="w-full h-10 px-3 rounded-lg bg-[var(--claude-bg)] border border-[var(--claude-border)] text-sm text-[var(--claude-text)] focus:outline-none focus:border-[var(--claude-accent)]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <span className="block text-xs font-medium text-[var(--claude-text-muted)]">
                        Tema
                      </span>
                      <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[var(--claude-bg)] border border-[var(--claude-border)]">
                        <button
                          type="button"
                          onClick={() => setTheme("light")}
                          className={`h-8 rounded-md inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors ${
                            theme === "light"
                              ? "bg-[var(--claude-surface)] text-[var(--claude-text)] shadow-xs"
                              : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
                          }`}
                        >
                          <Sun className="w-3.5 h-3.5" />
                          <span>Terang</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setTheme("dark")}
                          className={`h-8 rounded-md inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors ${
                            theme === "dark"
                              ? "bg-[var(--claude-surface)] text-[var(--claude-text)] shadow-xs"
                              : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
                          }`}
                        >
                          <Moon className="w-3.5 h-3.5" />
                          <span>Gelap</span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="block text-xs font-medium text-[var(--claude-text-muted)]">
                        Tipografi
                      </span>
                      <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[var(--claude-bg)] border border-[var(--claude-border)]">
                        <button
                          type="button"
                          onClick={() => setReadingFont("serif")}
                          className={`h-8 rounded-md text-xs font-serif font-medium transition-colors ${
                            readingFont === "serif"
                              ? "bg-[var(--claude-surface)] text-[var(--claude-text)] shadow-xs"
                              : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
                          }`}
                        >
                          Serif
                        </button>
                        <button
                          type="button"
                          onClick={() => setReadingFont("sans")}
                          className={`h-8 rounded-md text-xs font-sans font-medium transition-colors ${
                            readingFont === "sans"
                              ? "bg-[var(--claude-surface)] text-[var(--claude-text)] shadow-xs"
                              : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
                          }`}
                        >
                          Sans
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-[var(--claude-text-muted)]">
                      Gaya Jawaban
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-lg bg-[var(--claude-bg)] border border-[var(--claude-border)]">
                      {WRITING_STYLES.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setDefaultStyle(opt.id)}
                          className={`h-8 rounded-md text-xs font-medium transition-colors ${
                            defaultStyle === opt.id
                              ? "bg-[var(--claude-surface)] text-[var(--claude-text)] shadow-xs"
                              : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {activePage === "personalisasi" && (
              <section className="space-y-5">
                <h2 className="text-sm font-semibold text-[var(--claude-text)]">
                  Personalisasi
                </h2>

                <div className="rounded-xl border border-[var(--claude-border)] bg-[var(--claude-surface)] p-4 space-y-2">
                  <label
                    htmlFor="pref-instructions"
                    className="block text-xs font-medium text-[var(--claude-text-muted)]"
                  >
                    Instruksi Khusus
                  </label>
                  <textarea
                    id="pref-instructions"
                    rows={8}
                    value={customInstructions}
                    onChange={(e) => setCustomInstructions(e.target.value)}
                    placeholder="Contoh: Gunakan bahasa Indonesia santai dan jawab langsung pada inti kode."
                    className="w-full resize-y p-3 rounded-lg bg-[var(--claude-bg)] border border-[var(--claude-border)] text-sm leading-relaxed text-[var(--claude-text)] focus:outline-none focus:border-[var(--claude-accent)]"
                  />
                </div>
              </section>
            )}

            {activePage === "suara" && (
              <section className="space-y-5">
                <h2 className="text-sm font-semibold text-[var(--claude-text)]">
                  Panggilan Suara
                </h2>

                <div className="rounded-xl border border-[var(--claude-border)] bg-[var(--claude-surface)] p-4 space-y-4">
                  <div className="space-y-2">
                    <span className="block text-xs font-medium text-[var(--claude-text-muted)]">
                      Karakter Suara
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {VOICE_CHAR_PRESETS.map((preset) => {
                        const selected = callVoiceId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setCallVoiceId(preset.id);
                              setCallCustomStyle(preset.prompt);
                            }}
                            className={`h-9 px-3 rounded-lg border flex items-center justify-between gap-2 text-xs font-medium transition-colors text-left ${
                              selected
                                ? "border-[var(--claude-accent)] bg-[var(--claude-accent)]/10 text-[var(--claude-text)]"
                                : "border-[var(--claude-border)] bg-[var(--claude-bg)] text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
                            }`}
                          >
                            <span className="truncate">{preset.label}</span>
                            <span className="text-[10px] opacity-70 shrink-0">{preset.group}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-[var(--claude-text-muted)]">
                      Suasana Emosi
                    </span>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 p-1 rounded-lg bg-[var(--claude-bg)] border border-[var(--claude-border)]">
                      {MOOD_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setCallMood(opt.id)}
                          className={`h-8 rounded-md text-xs font-medium transition-colors ${
                            callMood === opt.id
                              ? "bg-[var(--claude-surface)] text-[var(--claude-text)] shadow-xs"
                              : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-[var(--claude-text-muted)]">
                      Mode Suara
                    </span>
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-1 p-1 rounded-lg bg-[var(--claude-bg)] border border-[var(--claude-border)]">
                      {ENGINE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setCallVoiceEngine(opt.id)}
                          className={`h-8 rounded-md text-xs font-medium transition-colors ${
                            callVoiceEngine === opt.id
                              ? "bg-[var(--claude-surface)] text-[var(--claude-text)] shadow-xs"
                              : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <span className="block text-xs font-medium text-[var(--claude-text-muted)]">
                        Tempo Bicara
                      </span>
                      <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[var(--claude-bg)] border border-[var(--claude-border)]">
                        {PACE_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setCallPace(opt.id)}
                            className={`h-8 rounded-md text-xs font-medium transition-colors ${
                              callPace === opt.id
                                ? "bg-[var(--claude-surface)] text-[var(--claude-text)] shadow-xs"
                                : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="block text-xs font-medium text-[var(--claude-text-muted)]">
                        Ekspresivitas
                      </span>
                      <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[var(--claude-bg)] border border-[var(--claude-border)]">
                        {CFG_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setCallCfgValue(opt.value)}
                            className={`h-8 rounded-md text-xs font-medium transition-colors ${
                              Math.abs(callCfgValue - opt.value) < 0.05
                                ? "bg-[var(--claude-surface)] text-[var(--claude-text)] shadow-xs"
                                : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {activePage === "memori" && (
              <section className="space-y-5">
                <h2 className="text-sm font-semibold text-[var(--claude-text)]">
                  Memori AI
                </h2>

                <div className="rounded-xl border border-[var(--claude-border)] bg-[var(--claude-surface)] p-4 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <label
                      htmlFor="pref-memory-toggle"
                      className="text-sm font-medium text-[var(--claude-text)]"
                    >
                      Ingat percakapan
                    </label>
                    <button
                      id="pref-memory-toggle"
                      type="button"
                      role="switch"
                      aria-checked={memoryEnabled}
                      onClick={() => setMemoryEnabled((v) => !v)}
                      className={`relative shrink-0 w-10 h-6 rounded-full transition-colors ${
                        memoryEnabled
                          ? "bg-[var(--claude-accent)]"
                          : "bg-[var(--claude-border)]"
                      }`}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                          memoryEnabled ? "translate-x-5" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg border border-[var(--claude-border)] bg-[var(--claude-bg)] px-3.5 py-2.5">
                      <span className="block text-[11px] text-[var(--claude-text-muted)]">
                        Fakta
                      </span>
                      <span className="text-lg font-semibold tabular-nums text-[var(--claude-text)]">
                        {isLoadingMemory ? "-" : factsCount}
                      </span>
                    </div>
                    <div className="rounded-lg border border-[var(--claude-border)] bg-[var(--claude-bg)] px-3.5 py-2.5">
                      <span className="block text-[11px] text-[var(--claude-text-muted)]">
                        Ringkasan
                      </span>
                      <span className="text-lg font-semibold tabular-nums text-[var(--claude-text)]">
                        {isLoadingMemory ? "-" : episodesCount}
                      </span>
                    </div>
                  </div>

                  {totalMemory > 0 && memorySummary && (
                    <div className="space-y-3 pt-2 border-t border-[var(--claude-border)]">
                      {memorySummary.facts.length > 0 && (
                        <div className="space-y-1">
                          <span className="block text-xs font-medium text-[var(--claude-text-muted)]">
                            Fakta Tersimpan
                          </span>
                          <div className="max-h-48 overflow-y-auto divide-y divide-[var(--claude-border)]/60">
                            {memorySummary.facts.map((item) => (
                              <div
                                key={item.id}
                                className="flex items-center justify-between gap-2 py-2 text-xs"
                              >
                                <span className="leading-snug">{item.fact}</span>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteFact(item.id)}
                                  className="shrink-0 p-1 text-[var(--claude-text-muted)] hover:text-red-600 dark:hover:text-red-400 transition-colors"
                                  aria-label="Hapus fakta"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {memorySummary.episodes.length > 0 && (
                        <div className="space-y-1">
                          <span className="block text-xs font-medium text-[var(--claude-text-muted)]">
                            Ringkasan Sesi
                          </span>
                          <div className="max-h-48 overflow-y-auto divide-y divide-[var(--claude-border)]/60">
                            {memorySummary.episodes.map((ep) => (
                              <div
                                key={ep.id}
                                className="flex items-center justify-between gap-2 py-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <div className="font-medium truncate">{ep.name}</div>
                                  <div className="text-[11px] text-[var(--claude-text-muted)] truncate">
                                    {ep.preview}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteEpisode(ep.id)}
                                  className="shrink-0 p-1 text-[var(--claude-text-muted)] hover:text-red-600 dark:hover:text-red-400 transition-colors"
                                  aria-label="Hapus ringkasan"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--claude-border)]">
                        {confirmClearMemory && (
                          <button
                            type="button"
                            onClick={() => setConfirmClearMemory(false)}
                            className="h-8 px-2.5 rounded-lg text-xs text-[var(--claude-text-muted)] hover:bg-[var(--claude-hover)]"
                          >
                            Batal
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isClearingMemory}
                          onClick={handleClearAllMemory}
                          className="h-8 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400 border border-red-500/30 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>
                            {isClearingMemory
                              ? "Menghapus..."
                              : confirmClearMemory
                                ? "Konfirmasi Hapus"
                                : "Hapus Semua Memori"}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )}

            {activePage === "data" && (
              <section className="space-y-5">
                <h2 className="text-sm font-semibold text-[var(--claude-text)]">
                  Riwayat & Data
                </h2>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[var(--claude-border)] bg-[var(--claude-surface)] px-4 py-3">
                    <span className="block text-xs text-[var(--claude-text-muted)]">
                      Percakapan
                    </span>
                    <span className="text-xl font-semibold tabular-nums">
                      {conversations.length}
                    </span>
                  </div>
                  <div className="rounded-xl border border-[var(--claude-border)] bg-[var(--claude-surface)] px-4 py-3">
                    <span className="block text-xs text-[var(--claude-text-muted)]">
                      Total Pesan
                    </span>
                    <span className="text-xl font-semibold tabular-nums">
                      {totalMessages}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--claude-border)] bg-[var(--claude-surface)] divide-y divide-[var(--claude-border)]">
                  <div className="flex items-center justify-between gap-3 p-4">
                    <span className="text-sm font-medium">Export Chat (JSON)</span>
                    <button
                      type="button"
                      disabled={conversations.length === 0}
                      onClick={handleExportJson}
                      className="h-8 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium border border-[var(--claude-border)] bg-[var(--claude-bg)] hover:bg-[var(--claude-hover)] transition-colors disabled:opacity-45"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Unduh JSON</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3 p-4">
                    <span className="text-sm font-medium">Export Chat (Markdown)</span>
                    <button
                      type="button"
                      disabled={conversations.length === 0}
                      onClick={handleExportMarkdown}
                      className="h-8 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium border border-[var(--claude-border)] bg-[var(--claude-bg)] hover:bg-[var(--claude-hover)] transition-colors disabled:opacity-45"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Unduh MD</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3 p-4">
                    <span className="text-sm font-medium">Hapus History Chat</span>
                    <div className="flex items-center gap-2">
                      {chatsClearedNotice && (
                        <span className="text-xs text-[var(--claude-accent)]">Terhapus</span>
                      )}
                      {confirmClearChats && (
                        <button
                          type="button"
                          onClick={() => setConfirmClearChats(false)}
                          className="h-8 px-2.5 rounded-lg inline-flex items-center gap-1 text-xs text-[var(--claude-text-muted)] hover:bg-[var(--claude-hover)]"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Batal</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={conversations.length === 0 && !confirmClearChats}
                        onClick={handleClearChats}
                        className="h-8 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400 border border-red-500/30 hover:bg-red-500/10 transition-colors disabled:opacity-45"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>
                          {confirmClearChats ? "Konfirmasi Hapus" : "Hapus History"}
                        </span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 p-4">
                    <span className="text-sm font-medium">Reset Pengaturan</span>
                    <div className="flex items-center gap-2">
                      {confirmResetPrefs && (
                        <button
                          type="button"
                          onClick={() => setConfirmResetPrefs(false)}
                          className="h-8 px-2.5 rounded-lg text-xs text-[var(--claude-text-muted)] hover:bg-[var(--claude-hover)]"
                        >
                          Batal
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleResetSettings}
                        className="h-8 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium border border-[var(--claude-border)] bg-[var(--claude-bg)] hover:bg-[var(--claude-hover)] transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>
                          {confirmResetPrefs ? "Konfirmasi Reset" : "Reset Default"}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};
