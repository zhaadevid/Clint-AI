import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  Check,
  Loader2,
  Plus,
  Search,
  Unplug,
} from "lucide-react";
import type { McpPluginStatus, PluginId } from "../types/chat";
import { PluginBrandIcon } from "./PluginIcons";

interface PluginMarketplaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  plugins: McpPluginStatus[];
  isLoading: boolean;
  actionPluginId: PluginId | null;
  errorMessage: string | null;
  onClearError: () => void;
  onConnectGoogleWorkspace: () => Promise<void>;
  onDisconnectGoogleWorkspace: () => Promise<void>;
  onConnectThirdPartyOAuth: (pluginId: PluginId) => Promise<void>;
  onDisconnectPlugin: (pluginId: PluginId) => Promise<void>;
  onInsertMention: (mention: string) => void;
}

export const PluginMarketplaceModal: React.FC<PluginMarketplaceModalProps> = ({
  isOpen,
  onClose,
  plugins,
  isLoading,
  actionPluginId,
  errorMessage,
  onClearError,
  onConnectGoogleWorkspace,
  onDisconnectGoogleWorkspace,
  onConnectThirdPartyOAuth,
  onDisconnectPlugin,
  onInsertMention,
}) => {
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [isOpen, onClose]);

  const filteredPlugins = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return plugins;
    return plugins.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.mention.toLowerCase().includes(q) ||
        p.searchAliases.some((alias) => alias.toLowerCase().includes(q))
    );
  }, [plugins, searchQuery]);

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[var(--claude-bg)] text-[var(--claude-text)] overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Plugin"
    >
      {/* Top Bar */}
      <header className="shrink-0 border-b border-[var(--claude-border)] bg-[var(--claude-surface)]">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Kembali"
              className="inline-flex size-10 sm:w-auto sm:px-3 items-center justify-center gap-2 rounded-xl border border-[var(--claude-border)] bg-[var(--claude-bg)] text-[13px] font-medium text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Kembali</span>
            </button>

            <div className="flex items-center gap-2.5 min-w-0">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="lucide lucide-blocks w-5 h-5 text-[var(--claude-accent)] shrink-0"
                aria-hidden="true"
              >
                <path d="M10 22V7a1 1 0 0 0-1-1H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5a1 1 0 0 0-1-1H2" />
                <rect x="14" y="2" width="8" height="8" rx="1" />
              </svg>
              <h1 className="text-[18px] font-semibold tracking-tight truncate">
                Plugin
              </h1>
            </div>
          </div>

          <div className="relative w-44 sm:w-64 shrink-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--claude-text-muted)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Plugin"
              aria-label="Search Plugin"
              className="w-full h-10 rounded-xl border border-[var(--claude-border)] bg-[var(--claude-bg)] pl-9 pr-3 text-[13.5px] text-[var(--claude-text)] placeholder:text-[var(--claude-text-muted)]/75 focus:outline-none focus:border-[var(--claude-accent)]"
            />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-h-0 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
        <div className="mx-auto w-full max-w-5xl space-y-4 pb-8">
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start justify-between gap-3 rounded-2xl border border-red-500/35 bg-red-500/8 px-4 py-3 text-[13px] text-red-700 dark:text-red-300"
            >
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={onClearError}
                className="shrink-0 text-[12px] font-medium underline hover:no-underline"
              >
                Tutup
              </button>
            </div>
          )}

          {isLoading && plugins.length === 0 ? (
            <div className="py-16 text-center text-[14px] text-[var(--claude-text-muted)]">
              Memuat daftar plugin...
            </div>
          ) : filteredPlugins.length === 0 ? (
            <div className="rounded-2xl border border-[var(--claude-border)] bg-[var(--claude-surface)] px-6 py-10 text-center">
              <p className="text-[14px] text-[var(--claude-text-muted)]">
                Plugin "{searchQuery}" tidak ditemukan.
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="mt-2.5 text-[13px] font-medium text-[var(--claude-accent)] hover:underline"
              >
                Tampilkan semua
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredPlugins.map((plugin) => {
                const isBusy =
                  actionPluginId === plugin.id ||
                  (plugin.authType === "google-workspace" &&
                    actionPluginId === "google-drive");

                return (
                  <article
                    key={plugin.id}
                    className="flex flex-col gap-3 rounded-2xl border border-[var(--claude-border)] bg-[var(--claude-surface)] px-4 py-3.5 transition-colors hover:border-[var(--claude-accent)]/40"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[var(--claude-border)] bg-[var(--claude-bg)]">
                          <PluginBrandIcon
                            pluginId={plugin.id}
                            className="w-5 h-5"
                          />
                        </div>
                        <div className="min-w-0">
                          <h2 className="text-[14.5px] font-semibold text-[var(--claude-text)] truncate">
                            {plugin.name}
                          </h2>
                          <div className="font-mono text-[12px] text-[var(--claude-text-muted)] truncate">
                            {plugin.connected && plugin.accountLabel ? (
                              plugin.accountLabel
                            ) : (
                              <span className="text-blue-600 dark:text-blue-400">
                                {plugin.mention}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {plugin.connected ? (
                          <>
                            <button
                              type="button"
                              onClick={() => onInsertMention(plugin.mention)}
                              title={`Gunakan ${plugin.mention}`}
                              aria-label={`Gunakan ${plugin.name}`}
                              className="inline-flex size-9 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 transition-colors"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                if (plugin.authType === "google-workspace") {
                                  void onDisconnectGoogleWorkspace();
                                } else {
                                  void onDisconnectPlugin(plugin.id);
                                }
                              }}
                              title={`Putuskan ${plugin.name}`}
                              aria-label={`Putuskan ${plugin.name}`}
                              className="inline-flex size-9 items-center justify-center rounded-xl border border-[var(--claude-border)] bg-[var(--claude-bg)] text-[var(--claude-text-muted)] hover:text-red-600 dark:hover:text-red-400 hover:border-red-500/40 transition-colors disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Unplug className="w-4 h-4" />
                              )}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              onClearError();
                              if (plugin.authType === "google-workspace") {
                                void onConnectGoogleWorkspace();
                              } else {
                                void onConnectThirdPartyOAuth(plugin.id);
                              }
                            }}
                            title={
                              plugin.authType === "google-workspace"
                                ? `Sign in with Google (${plugin.name})`
                                : `Hubungkan ${plugin.name} (OAuth)`
                            }
                            aria-label={
                              plugin.authType === "google-workspace"
                                ? `Sign in with Google (${plugin.name})`
                                : `Hubungkan ${plugin.name}`
                            }
                            className="inline-flex size-10 items-center justify-center rounded-xl border border-[var(--claude-border)] bg-[var(--claude-bg)] text-[var(--claude-text)] hover:bg-[var(--claude-accent)] hover:text-white hover:border-[var(--claude-accent)] transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
                          >
                            {isBusy ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Plus className="w-4 h-4" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>,
    document.body
  );
};

