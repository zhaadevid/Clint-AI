import React, { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faXmark } from "@fortawesome/free-solid-svg-icons";
import { ReadingFont, UserPreferences } from "../types/chat";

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...preferences,
      userName: userName.trim() || "Pengguna",
      readingFont,
      theme,
      customInstructions,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[var(--claude-surface)] border border-[var(--claude-border)] shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--claude-border)]">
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

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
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
