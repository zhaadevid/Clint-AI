import React, { useState, useMemo } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faMagnifyingGlass,
  faMessage,
  faPen,
  faTrashCan,
  faCheck,
  faXmark,
  faGear,
  faPenToSquare,
  faLayerGroup,
} from "@fortawesome/free-solid-svg-icons";
import { Conversation } from "../types/chat";
import { ClaudeLogo } from "./ClaudeLogo";

interface SidebarProps {
  isOpen: boolean;
  onCloseMobile: () => void;
  conversations: Conversation[];
  activeId: string | null;
  streamingConvIds?: Record<string, boolean>;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onOpenSettings: () => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
}

function getGroupLabel(timestamp: number): string {
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const oneDay = 24 * 60 * 60 * 1000;

  if (timestamp >= startOfToday) return "Hari ini";
  if (timestamp >= startOfToday - oneDay) return "Kemarin";
  if (timestamp >= startOfToday - 7 * oneDay) return "7 hari terakhir";
  return "Lebih lama";
}

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  onCloseMobile,
  conversations,
  activeId,
  streamingConvIds = {},
  onSelectConversation,
  onNewChat,
  onOpenSettings,
  onRenameConversation,
  onDeleteConversation,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
    if (!q) return sorted;
    return sorted.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [conversations, searchQuery]);

  const grouped = useMemo(() => {
    const order = ["Hari ini", "Kemarin", "7 hari terakhir", "Lebih lama"];
    const map = new Map<string, Conversation[]>();
    for (const label of order) map.set(label, []);
    for (const conv of filteredConversations) {
      const label = getGroupLabel(conv.updatedAt);
      map.get(label)?.push(conv);
    }
    return order
      .map((label) => ({ label, items: map.get(label) || [] }))
      .filter((g) => g.items.length > 0);
  }, [filteredConversations]);

  const startEditing = (e: React.MouseEvent, conv: Conversation) => {
    e.stopPropagation();
    setEditingId(conv.id);
    setEditingTitle(conv.title);
  };

  const commitEditing = (id: string) => {
    const trimmed = editingTitle.trim();
    if (trimmed) {
      onRenameConversation(id, trimmed);
    }
    setEditingId(null);
  };

  return (
    <>
      <div
        className={`fixed inset-0 z-30 bg-black/30 backdrop-blur-[1px] lg:hidden transition-opacity duration-300 ${
          isOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
        onClick={onCloseMobile}
        aria-hidden="true"
      />

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 shrink-0 overflow-hidden bg-[var(--claude-sidebar)] transition-[width,transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isOpen
            ? "w-[86vw] max-w-[360px] lg:w-[310px] translate-x-0 opacity-100 border-r border-[var(--claude-border)]"
            : "w-0 -translate-x-3 opacity-0 border-r-0 pointer-events-none"
        }`}
        aria-label="Navigasi percakapan"
        aria-hidden={!isOpen}
      >
        <div className="flex flex-col h-full w-[86vw] max-w-[360px] lg:w-[310px]">
          {/* Sidebar Header */}
          <div className="flex items-center justify-between px-3.5 pt-4 pb-2.5">
            <button
              type="button"
              onClick={() => {
                onNewChat();
                onCloseMobile();
              }}
              className="flex items-center gap-2.5 px-1.5 py-1 rounded-lg hover:bg-[var(--claude-hover)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
            >
              <ClaudeLogo className="w-5 h-5" />
              <span className="font-serif text-[18px] font-semibold tracking-tight text-[var(--claude-text)]">
                Clint AI
              </span>
            </button>
          </div>

          {/* Search Conversations */}
          {conversations.length > 0 && (
            <div className="px-3 pb-2">
              <div className="relative flex items-center">
                <FontAwesomeIcon
                  icon={faMagnifyingGlass}
                  className="text-[12px] text-[var(--claude-text-muted)] absolute left-3 pointer-events-none"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari riwayat..."
                  aria-label="Cari riwayat percakapan"
                  className="w-full pl-8 pr-7 py-1.5 text-[13px] rounded-lg bg-transparent border border-transparent focus:border-[var(--claude-border)] focus:bg-[var(--claude-surface)] text-[var(--claude-text)] placeholder:text-[var(--claude-text-muted)]/80 focus:outline-none transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2 p-0.5 text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
                    aria-label="Bersihkan pencarian"
                  >
                    <FontAwesomeIcon icon={faXmark} className="text-[12px]" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Conversation List */}
          <div className="flex-1 overflow-y-auto px-2 py-1 pb-4 space-y-4">
            {grouped.length === 0 ? (
              <div className="px-3 py-8 text-center">
                <FontAwesomeIcon
                  icon={faMessage}
                  className="text-[18px] mb-2 text-[var(--claude-text-muted)] opacity-50"
                />
                <p className="text-xs text-[var(--claude-text-muted)] leading-relaxed">
                  {searchQuery
                    ? "Tidak ada riwayat yang cocok."
                    : "Riwayat obrolan dan tugas otonom Anda akan tersimpan rapi di sini."}
                </p>
              </div>
            ) : (
              grouped.map((group) => (
                <div key={group.label} className="space-y-0.5">
                  <div className="px-2.5 py-1 text-[11.5px] font-medium text-[var(--claude-text-muted)]">
                    {group.label}
                  </div>
                  {group.items.map((conv) => {
                    const isActive = conv.id === activeId;
                    const isEditing = editingId === conv.id;
                    const isTask = conv.mode === "task";

                    return (
                      <div
                        key={conv.id}
                        className={`group relative flex items-center rounded-lg transition-colors ${
                          isActive
                            ? "bg-[var(--claude-hover)] text-[var(--claude-text)] font-medium"
                            : "text-[var(--claude-text)]/85 hover:bg-[var(--claude-hover)]/70"
                        }`}
                      >
                        {isEditing ? (
                          <div className="flex items-center gap-1 w-full px-2 py-1">
                            <input
                              type="text"
                              value={editingTitle}
                              onChange={(e) => setEditingTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") commitEditing(conv.id);
                                if (e.key === "Escape") setEditingId(null);
                              }}
                              autoFocus
                              className="flex-1 min-w-0 px-1.5 py-0.5 text-[13px] rounded bg-[var(--claude-surface)] border border-[var(--claude-border)] text-[var(--claude-text)] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => commitEditing(conv.id)}
                              className="p-1 text-emerald-600 dark:text-emerald-400 hover:bg-[var(--claude-surface)] rounded"
                              aria-label="Simpan judul"
                            >
                              <FontAwesomeIcon icon={faCheck} className="text-[12px]" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="p-1 text-[var(--claude-text-muted)] hover:bg-[var(--claude-surface)] rounded"
                              aria-label="Batal ubah judul"
                            >
                              <FontAwesomeIcon icon={faXmark} className="text-[12px]" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectConversation(conv.id);
                                onCloseMobile();
                              }}
                              className="flex-1 min-w-0 flex items-center gap-2 text-left px-2.5 py-2 text-[13px] focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)] rounded-lg"
                              title={conv.title}
                            >
                              {streamingConvIds[conv.id] ? (
                                <span
                                  className="w-1.5 h-1.5 rounded-full bg-[var(--claude-accent)] animate-pulse shrink-0"
                                  aria-label="Sedang memproses"
                                />
                              ) : isTask ? (
                                <FontAwesomeIcon
                                  icon={faLayerGroup}
                                  className="text-[11px] text-[var(--claude-accent)] shrink-0"
                                  title="Tugas Otonom"
                                />
                              ) : null}
                              <span className="truncate">{conv.title}</span>
                            </button>

                            <div className="flex items-center gap-0.5 pr-1.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={(e) => startEditing(e, conv)}
                                className="p-1.5 rounded text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-surface)] transition-colors"
                                title="Ubah judul"
                                aria-label={`Ubah judul ${conv.title}`}
                              >
                                <FontAwesomeIcon icon={faPen} className="text-[11px]" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteConversation(conv.id);
                                }}
                                className="p-1.5 rounded text-[var(--claude-text-muted)] hover:text-red-600 dark:hover:text-red-400 hover:bg-[var(--claude-surface)] transition-colors"
                                title="Hapus percakapan"
                                aria-label={`Hapus ${conv.title}`}
                              >
                                <FontAwesomeIcon icon={faTrashCan} className="text-[11px]" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          {/* Sidebar Bottom Footer: Settings on left (matching pill circle), New Chat taller in bottom-right */}
          <div className="mt-auto px-3 py-3 border-t border-[var(--claude-border)] flex items-center justify-between gap-2 bg-[var(--claude-sidebar)]">
            <button
              type="button"
              onClick={onOpenSettings}
              className="w-11 h-11 flex items-center justify-center rounded-full bg-[var(--claude-surface)] hover:bg-[var(--claude-hover)] border border-[var(--claude-border)] text-[var(--claude-text)] shadow-xs transition-colors focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)] shrink-0"
              title="Pengaturan"
              aria-label="Pengaturan"
            >
              <FontAwesomeIcon icon={faGear} className="text-[15px]" />
            </button>

            <button
              type="button"
              onClick={() => {
                onNewChat();
                onCloseMobile();
              }}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] h-[46px] px-5 py-2.5 rounded-full bg-[var(--claude-surface)] hover:bg-[var(--claude-hover)] border border-[var(--claude-border)] text-[13.5px] font-medium text-[var(--claude-text)] shadow-xs transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
              title="Mulai sesi baru"
              aria-label="New Chat"
            >
              <FontAwesomeIcon
                icon={faPenToSquare}
                className="text-[13.5px] text-[var(--claude-accent)] shrink-0"
              />
              <span>New Chat</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
