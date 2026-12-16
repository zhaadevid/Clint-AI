import React, { useState, useEffect, useRef } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCopy,
  faCheck,
  faRotateRight,
  faPen,
  faThumbsUp,
  faThumbsDown,
  faChevronDown,
  faChevronRight,
  faFileLines,
  faCircleExclamation,
  faMagnifyingGlass,
  faGlobe,
  faArrowUpRightFromSquare,
  faBrain,
  faDiagramProject,
  faBookOpen,
  faMicrophone,
  faVideo,
} from "@fortawesome/free-solid-svg-icons";
import {
  ArtifactItem,
  ChatMessage,
  ReadingFont,
  SearchActivity,
} from "../types/chat";
import { MarkdownRenderer } from "./MarkdownRenderer";

interface MessageListProps {
  messages: ChatMessage[];
  readingFont: ReadingFont;
  onRegenerate: (assistantMessageId: string) => void;
  onEditUserMessage: (messageId: string, newContent: string) => void;
  onFeedback: (messageId: string, feedback: "up" | "down" | null) => void;
  onOpenArtifact: (artifact: ArtifactItem) => void;
  isGenerating: boolean;
}

const BouncingDots: React.FC = () => {
  return (
    <div
      className="inline-flex items-center gap-1.5 py-2 px-0.5"
      role="status"
      aria-label="Sedang mengetik"
    >
      <span className="w-2 h-2 rounded-full bg-[var(--claude-accent)] claude-dot claude-dot-1" />
      <span className="w-2 h-2 rounded-full bg-[var(--claude-accent)] claude-dot claude-dot-2" />
      <span className="w-2 h-2 rounded-full bg-[var(--claude-accent)] claude-dot claude-dot-3" />
    </div>
  );
};

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function getActivityIcon(kind: SearchActivity["kind"]) {
  switch (kind) {
    case "devtools":
      return faGlobe;
    case "scrape":
      return faGlobe;
    case "graphiti":
      return faDiagramProject;
    case "researcher":
      return faBookOpen;
    case "search":
    default:
      return faMagnifyingGlass;
  }
}

interface SmoothStreamingContentProps {
  content: string;
  isStreaming: boolean;
  readingFont: ReadingFont;
  onOpenArtifact: (artifact: ArtifactItem) => void;
  variant?: "default" | "thinking";
}

const SmoothStreamingContent: React.FC<SmoothStreamingContentProps> = ({
  content,
  isStreaming,
  readingFont,
  onOpenArtifact,
  variant = "default",
}) => {
  const startedStreamingRef = useRef(isStreaming);
  const [revealedLength, setRevealedLength] = useState(() =>
    isStreaming ? Math.max(0, content.length - 60) : content.length
  );

  useEffect(() => {
    if (isStreaming) {
      startedStreamingRef.current = true;
    }
  }, [isStreaming]);

  useEffect(() => {
    if (!startedStreamingRef.current) {
      setRevealedLength(content.length);
      return;
    }

    if (revealedLength >= content.length) {
      if (revealedLength > content.length) {
        setRevealedLength(content.length);
      }
      return;
    }

    const frameId = window.requestAnimationFrame(() => {
      setRevealedLength((prev) => {
        const remaining = content.length - prev;
        if (remaining <= 0) return prev;
        const step = isStreaming
          ? remaining <= 12
            ? Math.min(remaining, 4)
            : Math.max(8, Math.ceil(remaining * 0.45))
          : Math.max(24, Math.ceil(remaining * 0.6));
        return Math.min(content.length, prev + step);
      });
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [content, revealedLength, isStreaming]);

  const visibleText = content.slice(0, revealedLength);
  const stillAnimating = isStreaming || revealedLength < content.length;

  return (
    <MarkdownRenderer
      content={visibleText}
      readingFont={readingFont}
      onOpenArtifact={onOpenArtifact}
      variant={variant}
      isStreaming={stillAnimating}
    />
  );
};

interface ThinkingBubbleProps {
  thought?: string;
  activities?: SearchActivity[];
  createdAt: number;
  thinkingDurationMs?: number;
  isMessageStreaming: boolean;
  hasContent: boolean;
  isOpen: boolean;
  onToggle: () => void;
  readingFont: ReadingFont;
  onOpenArtifact: (artifact: ArtifactItem) => void;
}

const ThinkingBubble: React.FC<ThinkingBubbleProps> = ({
  thought,
  activities = [],
  createdAt,
  thinkingDurationMs,
  isMessageStreaming,
  hasContent,
  isOpen,
  onToggle,
  readingFont,
  onOpenArtifact,
}) => {
  const [expandedActivities, setExpandedActivities] = useState<
    Record<string, boolean>
  >({});

  const runningAct = [...activities]
    .reverse()
    .find((a) => a.status === "running");

  const isActivelyThinking =
    isMessageStreaming && (Boolean(runningAct) || !hasContent);

  const [liveMs, setLiveMs] = useState<number>(() => {
    if (typeof thinkingDurationMs === "number") return thinkingDurationMs;
    return Math.max(100, Date.now() - createdAt);
  });

  useEffect(() => {
    if (typeof thinkingDurationMs === "number" && !runningAct) {
      setLiveMs(thinkingDurationMs);
      return;
    }
    if (!isActivelyThinking) {
      if (typeof thinkingDurationMs === "number") {
        setLiveMs(thinkingDurationMs);
      }
      return;
    }

    const tick = () => {
      setLiveMs(Math.max(100, Date.now() - createdAt));
    };
    tick();
    const interval = window.setInterval(tick, 100);
    return () => window.clearInterval(interval);
  }, [createdAt, thinkingDurationMs, isActivelyThinking, runningAct]);

  const elapsedSec = (Math.max(100, liveMs) / 1000).toFixed(1);
  const hasThoughtText = Boolean(thought && thought.trim().length > 0);
  const hasActivities = activities.length > 0;
  const totalSources = activities.reduce(
    (sum, a) => sum + (a.sources?.length || 0),
    0
  );

  const liveSearchNote = runningAct?.label
    ? runningAct.label
    : null;

  const headerIcon = runningAct ? getActivityIcon(runningAct.kind) : faBrain;
  const canExpand = hasThoughtText || hasActivities || isActivelyThinking;
  const isBodyVisible = isOpen && canExpand;

  return (
    <div className="mb-2.5">
      {/* Transparent Top Header */}
      <button
        type="button"
        onClick={() => {
          if (canExpand) onToggle();
        }}
        disabled={!canExpand}
        className={`w-full flex items-center justify-between gap-3 px-0.5 py-1.5 bg-transparent text-left group/think transition-opacity ${
          canExpand ? "hover:opacity-85 cursor-pointer" : "cursor-default"
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <FontAwesomeIcon
            icon={headerIcon}
            className={`text-[12px] shrink-0 text-[var(--claude-accent)] ${
              isActivelyThinking ? "animate-pulse" : ""
            }`}
          />
          <span className="text-[12.5px] font-medium text-[var(--claude-text-muted)] group-hover/think:text-[var(--claude-text)] transition-colors tabular-nums truncate">
            Thinking {elapsedSec}s
            {liveSearchNote && (
              <span className="font-normal text-[var(--claude-text-muted)]/85">
                {" · "}
                {liveSearchNote}
              </span>
            )}
          </span>
        </span>

        <span className="flex items-center gap-2 text-[11px] text-[var(--claude-text-muted)] shrink-0 tabular-nums">
          {totalSources > 0 && <span>{totalSources} sumber</span>}
          {canExpand && (
            <FontAwesomeIcon
              icon={isOpen ? faChevronDown : faChevronRight}
              className="text-[10px]"
            />
          )}
        </span>
      </button>

      {/* Neat Reasoning & Activity Body */}
      {isBodyVisible && (
        <div className="mt-1.5 rounded-2xl bg-[var(--claude-sidebar)]/65 border border-[var(--claude-border)]/75 px-3.5 py-3 space-y-2.5">
          {hasThoughtText ? (
            <SmoothStreamingContent
              content={thought || ""}
              isStreaming={isActivelyThinking}
              readingFont={readingFont}
              onOpenArtifact={onOpenArtifact}
              variant="thinking"
            />
          ) : (
            isActivelyThinking &&
            !hasActivities && (
              <p className="text-[12.5px] text-[var(--claude-text-muted)] leading-relaxed">
                Menganalisis konteks dan menyusun penalaran...
              </p>
            )
          )}

          {hasActivities && (
            <div
              className={`space-y-1.5 ${
                hasThoughtText ? "pt-2.5 border-t border-[var(--claude-border)]/60" : ""
              }`}
            >
              {activities.map((act) => {
                const isRunning = act.status === "running";
                const hasScreenshot =
                  typeof act.screenshot === "string" &&
                  act.screenshot.startsWith("data:image/");
                const hasSources = Boolean(act.sources && act.sources.length > 0);
                const isActSourcesOpen = expandedActivities[act.id] ?? false;
                const icon = getActivityIcon(act.kind);

                const rightLabel = isRunning
                  ? "Memproses..."
                  : hasSources
                    ? `${act.sources?.length || 0} sumber`
                    : act.detail || "Selesai";

                return (
                  <div
                    key={act.id}
                    className="rounded-xl bg-[var(--claude-surface)]/85 border border-[var(--claude-border)]/75 px-3 py-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (hasSources) {
                          setExpandedActivities((prev) => ({
                            ...prev,
                            [act.id]: !isActSourcesOpen,
                          }));
                        }
                      }}
                      className="w-full flex items-center justify-between gap-2 text-left"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <FontAwesomeIcon
                          icon={icon}
                          className={`text-[11px] shrink-0 text-[var(--claude-accent)] ${
                            isRunning ? "animate-pulse" : ""
                          }`}
                        />
                        <span className="text-[var(--claude-text)] font-medium truncate">
                          {act.label}
                        </span>
                      </span>

                      <span className="flex items-center gap-1.5 text-[11px] text-[var(--claude-text-muted)] shrink-0 tabular-nums">
                        <span className="max-w-[150px] truncate">{rightLabel}</span>
                        {hasSources && (
                          <FontAwesomeIcon
                            icon={isActSourcesOpen ? faChevronDown : faChevronRight}
                            className="text-[9.5px]"
                          />
                        )}
                      </span>
                    </button>

                    {(act.kind === "search" || act.kind === "researcher") &&
                      act.detail &&
                      act.detail !== act.label && (
                        <div className="mt-1 pl-[19px] text-[11px] text-[var(--claude-text-muted)] truncate">
                          {act.detail}
                        </div>
                      )}

                    {hasScreenshot && (
                      <div className="mt-2 pt-2 border-t border-[var(--claude-border)]/70">
                        <img
                          src={act.screenshot}
                          alt={act.label}
                          className="max-h-60 w-auto rounded-lg border border-[var(--claude-border)] object-contain bg-white"
                        />
                      </div>
                    )}

                    {isActSourcesOpen && hasSources && act.sources && (
                      <div className="mt-2 pt-2 border-t border-[var(--claude-border)]/70 space-y-1">
                        {act.sources.map((src, i) =>
                          isSafeHttpUrl(src.url) ? (
                            <a
                              key={`${act.id}-src-${i}`}
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-[var(--claude-hover)] transition-colors group"
                            >
                              <span className="text-[12px] text-[var(--claude-text)] truncate">
                                {src.title}
                              </span>
                              <span className="flex items-center gap-1 text-[11px] text-[var(--claude-text-muted)] shrink-0">
                                <span>{getHostname(src.url)}</span>
                                <FontAwesomeIcon
                                  icon={faArrowUpRightFromSquare}
                                  className="text-[9.5px] opacity-60 group-hover:opacity-100"
                                />
                              </span>
                            </a>
                          ) : null
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface MessageRowProps {
  msg: ChatMessage;
  isLast: boolean;
  readingFont: ReadingFont;
  isGenerating: boolean;
  copiedId: string | null;
  isEditing: boolean;
  editDraft: string;
  isThoughtOpen: boolean;
  onCopy: (id: string, text: string) => void;
  onStartEdit: (msg: ChatMessage) => void;
  onEditDraftChange: (val: string) => void;
  onCancelEdit: () => void;
  onSubmitEdit: (id: string) => void;
  onToggleThought: (id: string) => void;
  onRegenerate: (id: string) => void;
  onFeedback: (id: string, feedback: "up" | "down" | null) => void;
  onOpenArtifact: (artifact: ArtifactItem) => void;
}

const MessageRow: React.FC<MessageRowProps> = React.memo(
  ({
    msg,
    isLast,
    readingFont,
    isGenerating,
    copiedId,
    isEditing,
    editDraft,
    isThoughtOpen,
    onCopy,
    onStartEdit,
    onEditDraftChange,
    onCancelEdit,
    onSubmitEdit,
    onToggleThought,
    onRegenerate,
    onFeedback,
    onOpenArtifact,
  }) => {
    if (msg.role === "user") {
      return (
        <div className="group flex flex-col items-end">
          {isEditing ? (
            <div className="w-full max-w-[90%] rounded-2xl bg-[var(--claude-surface)] border border-[var(--claude-border)] p-3.5 shadow-sm space-y-3">
              <textarea
                value={editDraft}
                onChange={(e) => onEditDraftChange(e.target.value)}
                rows={3}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    onSubmitEdit(msg.id);
                  }
                  if (e.key === "Escape") onCancelEdit();
                }}
                className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-[var(--claude-text)] focus:outline-none"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onCancelEdit}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--claude-text-muted)] hover:bg-[var(--claude-hover)] transition-colors"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => onSubmitEdit(msg.id)}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-white bg-[var(--claude-accent)] hover:bg-[var(--claude-accent-hover)] transition-colors"
                >
                  Kirim ulang
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-end gap-1.5 w-full">
              <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                <button
                  type="button"
                  onClick={() => onCopy(msg.id, msg.content)}
                  className="p-1.5 rounded-lg text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors"
                  title="Salin pesan"
                  aria-label="Salin pesan"
                >
                  <FontAwesomeIcon
                    icon={copiedId === msg.id ? faCheck : faCopy}
                    className={`text-[12px] ${
                      copiedId === msg.id
                        ? "text-emerald-600 dark:text-emerald-400"
                        : ""
                    }`}
                  />
                </button>
                {!isGenerating && (
                  <button
                    type="button"
                    onClick={() => onStartEdit(msg)}
                    className="p-1.5 rounded-lg text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors"
                    title="Edit pesan"
                    aria-label="Edit pesan"
                  >
                    <FontAwesomeIcon icon={faPen} className="text-[11.5px]" />
                  </button>
                )}
              </div>

              <div className="max-w-[85%] sm:max-w-[78%] rounded-2xl bg-[var(--claude-bubble)] px-4 py-2.5 text-[15px] leading-[1.6] text-[var(--claude-text)]">
                {msg.attachments && msg.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-2">
                    {msg.attachments.map((att) =>
                      att.mimeType.startsWith("image/") ? (
                        <img
                          key={att.id}
                          src={`data:${att.mimeType};base64,${att.data}`}
                          alt={att.name}
                          className="max-h-48 max-w-[240px] rounded-xl object-cover border border-[var(--claude-border)]"
                        />
                      ) : att.mimeType.startsWith("audio/") ? (
                        <div
                          key={att.id}
                          className="flex flex-col gap-1.5 px-3 py-2 rounded-xl bg-[var(--claude-surface)] border border-[var(--claude-border)] w-full max-w-[280px]"
                        >
                          <div className="flex items-center gap-2 text-xs font-medium text-[var(--claude-text)]">
                            <FontAwesomeIcon
                              icon={faMicrophone}
                              className="text-[11.5px] text-[var(--claude-accent)] shrink-0"
                            />
                            <span className="truncate">{att.name}</span>
                          </div>
                          {att.data && (
                            <audio
                              controls
                              preload="metadata"
                              src={`data:${att.mimeType};base64,${att.data}`}
                              className="w-full h-8"
                            />
                          )}
                        </div>
                      ) : (
                        <div
                          key={att.id}
                          className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--claude-surface)] border border-[var(--claude-border)] text-xs text-[var(--claude-text)]"
                        >
                          <FontAwesomeIcon
                            icon={
                              att.mimeType.startsWith("video/")
                                ? faVideo
                                : faFileLines
                            }
                            className="text-[12px] text-[var(--claude-accent)] shrink-0"
                          />
                          <span className="truncate max-w-[180px]">{att.name}</span>
                        </div>
                      )
                    )}
                  </div>
                )}

                {msg.content && (
                  <div className="whitespace-pre-wrap break-words">{msg.content}</div>
                )}
              </div>
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="group w-full">
        <div className="w-full min-w-0">
          {!msg.isError && (
            <ThinkingBubble
              thought={msg.thought}
              activities={msg.activities}
              createdAt={msg.createdAt}
              thinkingDurationMs={msg.thinkingDurationMs}
              isMessageStreaming={Boolean(msg.isStreaming)}
              hasContent={Boolean(msg.content)}
              isOpen={isThoughtOpen}
              onToggle={() => onToggleThought(msg.id)}
              readingFont={readingFont}
              onOpenArtifact={onOpenArtifact}
            />
          )}

          {msg.isError ? (
            <div className="p-4 rounded-xl bg-red-50/80 dark:bg-red-950/25 border border-red-200 dark:border-red-900/50 text-red-800 dark:text-red-300 text-sm flex items-start gap-3">
              <FontAwesomeIcon
                icon={faCircleExclamation}
                className="text-[15px] mt-0.5 shrink-0"
              />
              <div className="flex-1 space-y-2">
                <p>{msg.content}</p>
                {!isGenerating && (
                  <button
                    type="button"
                    onClick={() => onRegenerate(msg.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#30302E] border border-red-200 dark:border-red-800/60 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                  >
                    <FontAwesomeIcon icon={faRotateRight} className="text-[11px]" />
                    <span>Coba lagi</span>
                  </button>
                )}
              </div>
            </div>
          ) : msg.isStreaming && !msg.content ? (
            <BouncingDots />
          ) : (
            <SmoothStreamingContent
              content={msg.content}
              isStreaming={Boolean(msg.isStreaming)}
              readingFont={readingFont}
              onOpenArtifact={onOpenArtifact}
            />
          )}

          {!msg.isStreaming && !msg.isError && msg.content && (
            <div
              className={`flex items-center gap-1 mt-2 transition-opacity ${
                isLast
                  ? "opacity-100"
                  : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"
              }`}
            >
              <button
                type="button"
                onClick={() => onCopy(msg.id, msg.content)}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors"
                title="Salin jawaban"
                aria-label="Salin jawaban"
              >
                <FontAwesomeIcon
                  icon={copiedId === msg.id ? faCheck : faCopy}
                  className={`text-[12px] ${
                    copiedId === msg.id
                      ? "text-emerald-600 dark:text-emerald-400"
                      : ""
                  }`}
                />
                <span>{copiedId === msg.id ? "Tersalin" : "Salin"}</span>
              </button>

              {!isGenerating && (
                <button
                  type="button"
                  onClick={() => onRegenerate(msg.id)}
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors"
                  title="Buat ulang jawaban"
                  aria-label="Buat ulang jawaban"
                >
                  <FontAwesomeIcon icon={faRotateRight} className="text-[11.5px]" />
                  <span>Ulangi</span>
                </button>
              )}

              <div
                className="h-3.5 w-px bg-[var(--claude-border)] mx-1"
                aria-hidden="true"
              />

              <button
                type="button"
                onClick={() =>
                  onFeedback(msg.id, msg.feedback === "up" ? null : "up")
                }
                className={`p-1.5 rounded-lg transition-colors ${
                  msg.feedback === "up"
                    ? "text-[var(--claude-accent)] bg-[var(--claude-hover)]"
                    : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)]"
                }`}
                title="Jawaban membantu"
                aria-label="Jawaban membantu"
              >
                <FontAwesomeIcon icon={faThumbsUp} className="text-[12.5px]" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onFeedback(msg.id, msg.feedback === "down" ? null : "down")
                }
                className={`p-1.5 rounded-lg transition-colors ${
                  msg.feedback === "down"
                    ? "text-[var(--claude-accent)] bg-[var(--claude-hover)]"
                    : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)]"
                }`}
                title="Kurang tepat"
                aria-label="Kurang tepat"
              >
                <FontAwesomeIcon icon={faThumbsDown} className="text-[12.5px]" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }
);

export const MessageList: React.FC<MessageListProps> = ({
  messages,
  readingFont,
  onRegenerate,
  onEditUserMessage,
  onFeedback,
  onOpenArtifact,
  isGenerating,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [expandedThoughts, setExpandedThoughts] = useState<
    Record<string, boolean>
  >({});

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const toggleThought = (id: string) => {
    setExpandedThoughts((prev) => ({
      ...prev,
      [id]: !(prev[id] ?? true),
    }));
  };

  const startEdit = (msg: ChatMessage) => {
    setEditingId(msg.id);
    setEditDraft(msg.content);
  };

  const submitEdit = (msgId: string) => {
    const trimmed = editDraft.trim();
    if (!trimmed) return;
    setEditingId(null);
    onEditUserMessage(msgId, trimmed);
  };

  return (
    <div className="w-full max-w-[740px] min-w-0 mx-auto px-4 sm:px-6 pt-4 pb-12 space-y-3.5 overflow-x-hidden">
      {messages.map((msg, idx) => {
        const hasThoughtOrActivity = Boolean(
          (msg.thought && msg.thought.trim().length > 0) ||
            (msg.activities && msg.activities.length > 0) ||
            msg.isStreaming
        );
        const defaultOpen = hasThoughtOrActivity;
        return (
          <MessageRow
            key={msg.id}
            msg={msg}
            isLast={idx === messages.length - 1}
            readingFont={readingFont}
            isGenerating={isGenerating}
            copiedId={copiedId}
            isEditing={editingId === msg.id}
            editDraft={editDraft}
            isThoughtOpen={expandedThoughts[msg.id] ?? defaultOpen}
            onCopy={copyText}
            onStartEdit={startEdit}
            onEditDraftChange={setEditDraft}
            onCancelEdit={() => setEditingId(null)}
            onSubmitEdit={submitEdit}
            onToggleThought={toggleThought}
            onRegenerate={onRegenerate}
            onFeedback={onFeedback}
            onOpenArtifact={onOpenArtifact}
          />
        );
      })}
    </div>
  );
};
