import React, { useCallback, useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChevronDown,
  faTrashCan,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import {
  MemorySummaryResponse,
  ReadingFont,
  UserPreferences,
} from "../types/chat";

interface SettingsModalProps {
  preferences: UserPreferences;
  onSave: (updated: UserPreferences) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  preferences,
  onSave,
  onClose,
}) => {
  const [userName, setUserName] = useState(preferences.userName);
  const [readingFont, setReadingFont] = useState<ReadingFont>(
    preferences.readingFont
  );
  const [theme, setTheme] = useState<"light" | "dark">(preferences.theme);
  const [customInstructions, setCustomInstructions] = useState(
    preferences.customInstructions
  );
  const [memoryEnabled, setMemoryEnabled] = useState(
    preferences.memoryEnabled !== false
  );

  const [memorySummary, setMemorySummary] =
    useState<MemorySummaryResponse | null>(null);
  const [isLoadingMemory, setIsLoadingMemory] = useState(false);
  const [isMemoryExpanded, setIsMemoryExpanded] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [isClearingAll, setIsClearingAll] = useState(false);

  const fetchMemory = useCallback(async () => {
    if (!preferences.memoryGroupId) return;
    setIsLoadingMemory(true);
    try {
      const res = await fetch("/api/memory", {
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
    fetchMemory();
  }, [fetchMemory]);

  const handleDeleteFact = async (factId: string) => {
    try {
      const res = await fetch(`/api/memory/fact/${encodeURIComponent(factId)}`, {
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
      const res = await fetch(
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
    if (!confirmClearAll) {
      setConfirmClearAll(true);
      return;
    }
    setIsClearingAll(true);
    try {
      const res = await fetch("/api/memory", {
        method: "DELETE",
        headers: { "X-Memory-Group": preferences.memoryGroupId },
      });
      if (res.ok) {
        setMemorySummary({ stats: { facts: 0, episodes: 0 }, facts: [], episodes: [] });
        setConfirmClearAll(false);
        setIsMemoryExpanded(false);
      }
    } catch {
      // Ignore
    } finally {
      setIsClearingAll(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...preferences,
      userName: userName.trim() || "Pengguna",
      readingFont,
      theme,
      customInstructions,
      memoryEnabled,
    });
    onClose();
  };

  const totalSaved =
    (memorySummary?.stats.facts ?? 0) + (memorySummary?.stats.episodes ?? 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
    >
      <div
        className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl bg-[var(--claude-surface)] border border-[var(--claude-border)] shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-[var(--claude-border)]">
          <h2
            id="settings-title"
            className="text-base font-semibold text-[var(--claude-text)]"
          >
            Preferensi & Instruksi Khusus
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors"
            aria-label="Tutup pengaturan"
          >
            <FontAwesomeIcon icon={faXmark} className="text-[14px]" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-5 space-y-5"
        >
          <div className="space-y-1.5">
            <label
              htmlFor="pref-name"
              className="block text-[13px] font-medium text-[var(--claude-text)]"
            >
              Nama panggilan Anda
            </label>
            <input
              id="pref-name"
              type="text"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              placeholder="Mis. Azha"
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--claude-bg)] border border-[var(--claude-border)] text-sm text-[var(--claude-text)] placeholder:text-[var(--claude-text-muted)]/75 focus:outline-none focus:border-[var(--claude-accent)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <span className="block text-[13px] font-medium text-[var(--claude-text)]">
                Tema tampilan
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--claude-sidebar)] border border-[var(--claude-border)]">
                <button
                  type="button"
                  onClick={() => setTheme("light")}
                  className={`py-1.5 text-xs font-medium rounded-lg transition-colors ${
                    theme === "light"
                      ? "bg-[var(--claude-surface)] text-[var(--claude-text)] shadow-xs"
                      : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
                  }`}
                >
                  Terang
                </button>
                <button
                  type="button"
                  onClick={() => setTheme("dark")}
                  className={`py-1.5 text-xs font-medium rounded-lg transition-colors ${
                    theme === "dark"
                      ? "bg-[var(--claude-surface)] text-[var(--claude-text)] shadow-xs"
                      : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
                  }`}
                >
                  Gelap
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[13px] font-medium text-[var(--claude-text)]">
                Tipografi jawaban
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--claude-sidebar)] border border-[var(--claude-border)]">
                <button
                  type="button"
                  onClick={() => setReadingFont("serif")}
                  className={`py-1.5 text-xs font-serif font-medium rounded-lg transition-colors ${
                    readingFont === "serif"
                      ? "bg-[var(--claude-surface)] text-[var(--claude-text)] shadow-xs"
                      : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
                  }`}
                >
                  Serif Klasik
                </button>
                <button
                  type="button"
                  onClick={() => setReadingFont("sans")}
                  className={`py-1.5 text-xs font-sans font-medium rounded-lg transition-colors ${
                    readingFont === "sans"
                      ? "bg-[var(--claude-surface)] text-[var(--claude-text)] shadow-xs"
                      : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
                  }`}
                >
                  Sans Modern
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[var(--claude-bg)] border border-[var(--claude-border)] p-3.5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <label
                  htmlFor="pref-memory-toggle"
                  className="block text-[13px] font-medium text-[var(--claude-text)]"
                >
                  Ingat chat sebelumnya
                </label>
                <p className="text-xs text-[var(--claude-text-muted)] leading-relaxed">
                  Asisten mengingat konteks, preferensi, dan ringkasan dari percakapan sebelumnya bahkan saat membuka chat baru.
                </p>
              </div>
              <button
                id="pref-memory-toggle"
                type="button"
                role="switch"
                aria-checked={memoryEnabled}
                onClick={() => setMemoryEnabled((v) => !v)}
                className={`relative shrink-0 mt-0.5 w-10 h-6 rounded-full transition-colors ${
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

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--claude-border)]">
              <button
                type="button"
                onClick={() => {
                  setIsMemoryExpanded((v) => !v);
                  setConfirmClearAll(false);
                }}
                className="flex items-center gap-1.5 text-xs text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] transition-colors"
              >
                <span>
                  {isLoadingMemory
                    ? "Memuat memori..."
                    : totalSaved > 0
                      ? `${memorySummary?.stats.facts ?? 0} fakta · ${memorySummary?.stats.episodes ?? 0} ringkasan tersimpan`
                      : "Belum ada catatan memori tersimpan"}
                </span>
                {totalSaved > 0 && (
                  <FontAwesomeIcon
                    icon={faChevronDown}
                    className={`text-[10px] transition-transform ${
                      isMemoryExpanded ? "rotate-180" : ""
                    }`}
                  />
                )}
              </button>

              {totalSaved > 0 && (
                <div className="flex items-center gap-2 shrink-0">
                  {confirmClearAll && (
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      className="text-xs text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
                    >
                      Batal
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isClearingAll}
                    onClick={handleClearAllMemory}
                    className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline disabled:opacity-50"
                  >
                    {isClearingAll
                      ? "Menghapus..."
                      : confirmClearAll
                        ? "Konfirmasi hapus"
                        : "Hapus semua"}
                  </button>
                </div>
              )}
            </div>

            {isMemoryExpanded && totalSaved > 0 && memorySummary && (
              <div className="max-h-44 overflow-y-auto space-y-2.5 pt-1 pr-1">
                {memorySummary.facts.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium text-[var(--claude-text-muted)]">
                      Fakta & preferensi
                    </p>
                    {memorySummary.facts.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-start justify-between gap-2 py-1 text-xs text-[var(--claude-text)] border-b border-[var(--claude-border)]/60 last:border-b-0"
                      >
                        <span className="leading-snug">{item.fact}</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteFact(item.id)}
                          className="shrink-0 p-1 text-[var(--claude-text-muted)] hover:text-red-600 dark:hover:text-red-400 transition-colors"
                          aria-label="Hapus fakta"
                        >
                          <FontAwesomeIcon icon={faTrashCan} className="text-[11px]" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {memorySummary.episodes.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium text-[var(--claude-text-muted)]">
                      Ringkasan percakapan
                    </p>
                    {memorySummary.episodes.map((ep) => (
                      <div
                        key={ep.id}
                        className="flex items-start justify-between gap-2 py-1 text-xs border-b border-[var(--claude-border)]/60 last:border-b-0"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-[var(--claude-text)] truncate">
                            {ep.name}
                          </p>
                          <p className="text-[11px] text-[var(--claude-text-muted)] line-clamp-1">
                            {ep.preview}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteEpisode(ep.id)}
                          className="shrink-0 p-1 text-[var(--claude-text-muted)] hover:text-red-600 dark:hover:text-red-400 transition-colors"
                          aria-label="Hapus ringkasan percakapan"
                        >
                          <FontAwesomeIcon icon={faTrashCan} className="text-[11px]" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="pref-instructions"
              className="block text-[13px] font-medium text-[var(--claude-text)]"
            >
              Instruksi khusus untuk asisten
            </label>
            <textarea
              id="pref-instructions"
              rows={4}
              value={customInstructions}
              onChange={(e) => setCustomInstructions(e.target.value)}
              placeholder="Contoh: Selalu jawab dengan contoh kode TypeScript yang bersih, gunakan bahasa Indonesia santai namun profesional."
              className="w-full resize-none px-3.5 py-2.5 rounded-xl bg-[var(--claude-bg)] border border-[var(--claude-border)] text-sm leading-relaxed text-[var(--claude-text)] placeholder:text-[var(--claude-text-muted)]/75 focus:outline-none focus:border-[var(--claude-accent)]"
            />
            <p className="text-xs text-[var(--claude-text-muted)]">
              Instruksi ini otomatis diterapkan pada setiap percakapan baru maupun lanjutan.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-[var(--claude-text-muted)] hover:bg-[var(--claude-hover)] transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-xs font-medium text-white bg-[var(--claude-accent)] hover:bg-[var(--claude-accent-hover)] transition-colors"
            >
              Simpan preferensi
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
