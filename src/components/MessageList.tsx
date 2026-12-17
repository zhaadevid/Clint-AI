import React, { useState, useEffect } from "react";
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
  faDiagramProject,
  faBookOpen,
  faMicrophone,
  faVideo,
  faPuzzlePiece,
  faFileCode,
  faScrewdriverWrench,
  faShieldHalved,
  faListCheck,
  faPlay,
} from "@fortawesome/free-solid-svg-icons";
import {
  ArtifactItem,
  ChatMessage,
  ReadingFont,
  SearchActivity,
  WorkspaceFileInfo,
} from "../types/chat";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { TaskAgentCards } from "./TaskAgentCards";

interface MessageListProps {
  messages: ChatMessage[];
  readingFont: ReadingFont;
  onRegenerate: (assistantMessageId: string) => void;
  onContinueTask?: (assistantMessageId: string) => void;
  onEditUserMessage: (messageId: string, newContent: string) => void;
  onFeedback: (messageId: string, feedback: "up" | "down" | null) => void;
  onOpenArtifact: (artifact: ArtifactItem) => void;
  onOpenWorkspaceFile?: (taskId: string, file: WorkspaceFileInfo) => void;
  onOpenWorkspacePreview?: (taskId: string, entryPath: string) => void;
  isGenerating: boolean;
}

const TriDotLoader: React.FC<{ active: boolean }> = ({ active }) => {
  return (
    <span
      className={`tri-loader ${active ? "tri-loader-active" : "tri-loader-static"}`}
      aria-hidden="true"
    >
      <span className="tri-loader-orbit">
        <span className="tri-dot tri-dot-1" />
        <span className="tri-dot tri-dot-2" />
        <span className="tri-dot tri-dot-3" />
      </span>
    </span>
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
    case "skill":
      return faPuzzlePiece;
    case "file":
      return faFileCode;
    case "plugin":
      return faScrewdriverWrench;
    case "verify":
      return faShieldHalved;
    case "plan":
      return faListCheck;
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
  return (
    <MarkdownRenderer
      content={content}
      readingFont={readingFont}
      onOpenArtifact={onOpenArtifact}
      variant={variant}
      isStreaming={isStreaming}
    />
  );
};

interface ThinkingBubbleProps {
  thought?: string;
  activities?: SearchActivity[];
  isTaskMode?: boolean;
  createdAt: number;
  thinkingDurationMs?: number;
  isMessageStreaming: boolean;
  isOpen: boolean;
  onToggle: () => void;
  readingFont: ReadingFont;
  onOpenArtifact: (artifact: ArtifactItem) => void;
}

function cleanThoughtNoise(raw: string): string {
  return raw
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\b(createTaskPlan|askClarification|requestApproval|updatePlanStep|workspaceWriteFile|workspaceReadFile|verifyWorkspace|runTestScript|submitFinalReport|installSkill|executeSkill|devtoolsOpenPage|devtoolsInspect|devtoolsInteract|graphitiAddEpisode|graphitiSearch|gptResearcher|webSearch|scrapeApp)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractConciseThoughtSteps(thoughtText?: string): string[] {
  if (!thoughtText || !thoughtText.trim()) return [];
  const rawChunks = thoughtText
    .split(/(?<=[.!?])\s+|\n+/)
    .map((line) => line.replace(/^[-*#>\d.)\s]+/, "").trim())
    .filter((line) => line.length >= 10);

  const steps: string[] = [];
  for (const chunk of rawChunks) {
    const cleaned = cleanThoughtNoise(chunk);
    if (!cleaned || cleaned.length < 10) continue;
    // Skip pure internal meta/self-correction sentences
    if (
      /^(let me re-read|actually,? let me|the phase is|i should not write|step \d+:|since the phase is)/i.test(
        cleaned
      )
    ) {
      continue;
    }
    let concise = cleaned.replace(/[.!?]+$/, "").trim();
    if (concise.length > 88) {
      concise = concise.slice(0, 85).replace(/\s+\S*$/, "") + "...";
    }
    if (!concise) continue;
    const prev = steps[steps.length - 1];
    if (prev && prev.toLowerCase() === concise.toLowerCase()) continue;
    steps.push(concise);
  }
  return steps.slice(-10);
}

const ThinkingBubble: React.FC<ThinkingBubbleProps> = ({
  thought,
  activities = [],
  isTaskMode = false,
  createdAt,
  thinkingDurationMs,
  isMessageStreaming,
  isOpen,
  onToggle,
  readingFont,
  onOpenArtifact,
}) => {
  const [expandedActivities, setExpandedActivities] = useState<
    Record<string, boolean>
  >({});

  // Hide legacy or redundant plan planner rows
  const visibleActivities = activities.filter((a) => a.kind !== "plan");

  const runningAct = [...visibleActivities]
    .reverse()
    .find((a) => a.status === "running");

  const isActivelyWorking = isMessageStreaming;

  const [liveMs, setLiveMs] = useState<number>(() => {
    if (!isActivelyWorking && typeof thinkingDurationMs === "number") {
      return thinkingDurationMs;
    }
    return Math.max(100, Date.now() - createdAt);
  });

  useEffect(() => {
    if (!isActivelyWorking) {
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
  }, [createdAt, thinkingDurationMs, isActivelyWorking]);

  const elapsedSec = (Math.max(100, liveMs) / 1000).toFixed(1);
  const hasThoughtText = Boolean(thought && thought.trim().length > 0);
  const hasActivities = visibleActivities.length > 0;
  const conciseSteps = isTaskMode ? extractConciseThoughtSteps(thought) : [];
  const totalSources = visibleActivities.reduce(
    (sum, a) => sum + (a.sources?.length || 0),
    0
  );

  const liveSearchNote = runningAct?.label
    ? runningAct.label
    : null;

  const hasDetails = hasThoughtText || hasActivities;
  const canShowHeader = hasDetails || isActivelyWorking;
  const isBodyVisible = isOpen && hasDetails;
  const hasRealTimelineItems = conciseSteps.length > 0 || visibleActivities.length > 0;

  if (!canShowHeader) return null;

  return (
    <div className="mb-2.5">
      {/* Transparent Top Header */}
      <button
        type="button"
        onClick={() => {
          if (hasDetails) onToggle();
        }}
        disabled={!hasDetails}
        className={`w-full flex items-center justify-between gap-3 px-0.5 py-1.5 bg-transparent text-left group/think transition-opacity ${
          hasDetails ? "hover:opacity-85 cursor-pointer" : "cursor-default"
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <TriDotLoader active={isActivelyWorking} />
          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--claude-text-muted)] group-hover/think:text-[var(--claude-text)] transition-colors tabular-nums min-w-0">
            <span className={`shrink-0 ${isActivelyWorking ? "thinking-shimmer" : ""}`}>
              Thinking
            </span>
            <span className="shrink-0 tabular-nums">{elapsedSec}s</span>
            {liveSearchNote && !isBodyVisible && (
              <span className="font-normal text-[var(--claude-text-muted)]/85 truncate">
                {"· "}
                {liveSearchNote}
              </span>
            )}
          </span>
        </span>

        <span className="flex items-center gap-2 text-[11px] text-[var(--claude-text-muted)] shrink-0 tabular-nums">
          {totalSources > 0 && <span>{totalSources} sumber</span>}
          {hasDetails && (
            <FontAwesomeIcon
              icon={isOpen ? faChevronDown : faChevronRight}
              className="text-[10px]"
            />
          )}
        </span>
      </button>

      {/* Live Vertical Timeline (Task Mode) or Smooth Reasoning Body */}
      {isBodyVisible && (
        isTaskMode ? (
          hasRealTimelineItems ? (
            <div className="mt-1 ml-[5.5px] pl-3.5 border-l-2 border-[var(--claude-border)] space-y-2 py-0.5">
              {conciseSteps.map((step, idx) => {
                const isLatestThought =
                  isActivelyWorking &&
                  visibleActivities.length === 0 &&
                  idx === conciseSteps.length - 1;
                return (
                  <p
                    key={`step-${idx}`}
                    className={`animate-step-in text-[12.5px] leading-snug ${
                      isLatestThought
                        ? "text-[var(--claude-text)] font-medium"
                        : "text-[var(--claude-text-muted)]"
                    }`}
                  >
                    {step}
                  </p>
                );
              })}

            {visibleActivities.map((act, idx) => {
              const isRunning = act.status === "running";
              const isLastActive =
                isRunning ||
                (isActivelyWorking && idx === visibleActivities.length - 1);
              const hasScreenshot =
                typeof act.screenshot === "string" &&
                act.screenshot.startsWith("data:image/");
              const hasSources = Boolean(act.sources && act.sources.length > 0);
              const isActSourcesOpen = expandedActivities[act.id] ?? false;
              const icon = getActivityIcon(act.kind);

              return (
                <div key={act.id} className="animate-step-in space-y-1">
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
                    className="w-full flex items-center justify-between gap-2 text-left text-[12.5px] leading-snug"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <FontAwesomeIcon
                        icon={icon}
                        className={`text-[11px] shrink-0 ${
                          act.status === "error"
                            ? "text-red-600 dark:text-red-400"
                            : isLastActive
                              ? "text-[var(--claude-text)]"
                              : "text-[var(--claude-text-muted)]"
                        } ${isRunning ? "animate-pulse" : ""}`}
                      />
                      <span
                        className={`truncate ${
                          isLastActive
                            ? "font-medium text-[var(--claude-text)]"
                            : "text-[var(--claude-text-muted)]"
                        }`}
                      >
                        {act.label}
                      </span>
                    </span>

                    <span className="flex items-center gap-1.5 text-[11px] text-[var(--claude-text-muted)] shrink-0 tabular-nums">
                      {hasSources && (
                        <>
                          <span>{act.sources?.length} sumber</span>
                          <FontAwesomeIcon
                            icon={isActSourcesOpen ? faChevronDown : faChevronRight}
                            className="text-[9.5px]"
                          />
                        </>
                      )}
                    </span>
                  </button>

                  {hasScreenshot && (
                    <div className="pt-1">
                      <img
                        src={act.screenshot}
                        alt={act.label}
                        className="max-h-52 w-auto rounded-lg border border-[var(--claude-border)] object-contain bg-white"
                      />
                    </div>
                  )}

                  {isActSourcesOpen && hasSources && act.sources && (
                    <div className="pt-1 space-y-1">
                      {act.sources.map((src, i) =>
                        isSafeHttpUrl(src.url) ? (
                          <a
                            key={`${act.id}-src-${i}`}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-[var(--claude-hover)] transition-colors group"
                          >
                            <span className="text-[11.5px] text-[var(--claude-text)] truncate">
                              {src.title}
                            </span>
                            <span className="flex items-center gap-1 text-[10.5px] text-[var(--claude-text-muted)] shrink-0">
                              <span>{getHostname(src.url)}</span>
                              <FontAwesomeIcon
                                icon={faArrowUpRightFromSquare}
                                className="text-[9px] opacity-60 group-hover:opacity-100"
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
          ) : null
        ) : (
          <div className="mt-1.5 rounded-2xl bg-[var(--claude-sidebar)]/65 border border-[var(--claude-border)]/75 px-3.5 py-2.5 space-y-2 max-h-60 overflow-y-auto">
            {hasThoughtText ? (
              <SmoothStreamingContent
                content={thought || ""}
                isStreaming={isActivelyWorking}
                readingFont={readingFont}
                onOpenArtifact={onOpenArtifact}
                variant="thinking"
              />
            ) : (
              isActivelyWorking &&
              !hasActivities && (
                <p className="text-[12.5px] text-[var(--claude-text-muted)] leading-relaxed">
                  Menganalisis konteks dan menyusun penalaran...
                </p>
              )
            )}

            {hasActivities && (
              <div
                className={`space-y-1.5 ${
                  hasThoughtText ? "pt-2 border-t border-[var(--claude-border)]/60" : ""
                }`}
              >
                {visibleActivities.map((act) => {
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
                            className={`text-[11px] shrink-0 ${
                              act.status === "error"
                                ? "text-red-600 dark:text-red-400"
                                : "text-[var(--claude-accent)]"
                            } ${isRunning ? "animate-pulse" : ""}`}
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
        )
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
  onContinueTask?: (id: string) => void;
  onFeedback: (id: string, feedback: "up" | "down" | null) => void;
  onOpenArtifact: (artifact: ArtifactItem) => void;
  onOpenWorkspaceFile?: (taskId: string, file: WorkspaceFileInfo) => void;
  onOpenWorkspacePreview?: (taskId: string, entryPath: string) => void;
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
    onContinueTask,
    onFeedback,
    onOpenArtifact,
    onOpenWorkspaceFile,
    onOpenWorkspacePreview,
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
                className="w-full resize-none bg-transparent text-[16px] sm:text-[15px] leading-relaxed text-[var(--claude-text)] focus:outline-none"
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
              isTaskMode={Boolean(msg.taskData)}
              createdAt={msg.createdAt}
              thinkingDurationMs={msg.thinkingDurationMs}
              isMessageStreaming={Boolean(msg.isStreaming)}
              isOpen={isThoughtOpen}
              onToggle={() => onToggleThought(msg.id)}
              readingFont={readingFont}
              onOpenArtifact={onOpenArtifact}
            />
          )}

          {msg.taskData && onOpenWorkspaceFile && onOpenWorkspacePreview && (
            <TaskAgentCards
              taskData={msg.taskData}
              onOpenWorkspaceFile={onOpenWorkspaceFile}
              onOpenWorkspacePreview={onOpenWorkspacePreview}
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
                  <div className="flex flex-wrap items-center gap-2">
                    {msg.taskData &&
                      onContinueTask &&
                      (msg.taskData.workspaceFiles?.length ?? 0) > 0 && (
                        <button
                          type="button"
                          onClick={() => onContinueTask(msg.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--claude-accent)] text-white hover:opacity-90 transition-opacity"
                        >
                          <FontAwesomeIcon icon={faPlay} className="text-[10px]" />
                          <span>Lanjutkan</span>
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => onRegenerate(msg.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#30302E] border border-red-200 dark:border-red-800/60 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                    >
                      <FontAwesomeIcon icon={faRotateRight} className="text-[11px]" />
                      <span>
                        {(msg.taskData?.workspaceFiles?.length ?? 0) > 0
                          ? "Ulangi"
                          : "Coba lagi"}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : msg.content ? (
            <>
              <SmoothStreamingContent
                content={msg.content}
                isStreaming={Boolean(msg.isStreaming)}
                readingFont={readingFont}
                onOpenArtifact={onOpenArtifact}
              />
              {!msg.isStreaming && msg.streamError && (
                <div className="mt-3 p-3.5 rounded-xl bg-red-50/80 dark:bg-red-950/25 border border-red-200 dark:border-red-900/50 text-red-800 dark:text-red-300 text-sm flex items-start gap-3">
                  <FontAwesomeIcon
                    icon={faCircleExclamation}
                    className="text-[15px] mt-0.5 shrink-0"
                  />
                  <div className="flex-1 space-y-2 min-w-0">
                    <p className="break-words">{msg.streamError}</p>
                    {!isGenerating && (
                      <div className="flex flex-wrap items-center gap-2">
                        {msg.taskData &&
                          onContinueTask &&
                          (msg.taskData.workspaceFiles?.length ?? 0) > 0 && (
                            <button
                              type="button"
                              onClick={() => onContinueTask(msg.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--claude-accent)] text-white hover:opacity-90 transition-opacity"
                            >
                              <FontAwesomeIcon icon={faPlay} className="text-[10px]" />
                              <span>Lanjutkan</span>
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => onRegenerate(msg.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#30302E] border border-red-200 dark:border-red-800/60 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                        >
                          <FontAwesomeIcon icon={faRotateRight} className="text-[11px]" />
                          <span>
                            {(msg.taskData?.workspaceFiles?.length ?? 0) > 0
                              ? "Ulangi"
                              : "Coba lagi"}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : null}

          {!msg.isStreaming && !msg.isError && !msg.streamError && msg.content && (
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
  onContinueTask,
  onEditUserMessage,
  onFeedback,
  onOpenArtifact,
  onOpenWorkspaceFile,
  onOpenWorkspacePreview,
  isGenerating,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [expandedThoughts, setExpandedThoughts] = useState<
    Record<string, { open: boolean; wasActive: boolean }>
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

  const toggleThought = (id: string, currentOpen: boolean, activeNow: boolean) => {
    setExpandedThoughts((prev) => ({
      ...prev,
      [id]: { open: !currentOpen, wasActive: activeNow },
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
        const runningAct = (msg.activities || []).some(
          (a) => a.kind !== "plan" && a.status === "running"
        );
        const taskPausedOrReported = Boolean(
          msg.taskData?.clarification?.status === "waiting" ||
            msg.taskData?.finalReport
        );
        const isTaskInProgress =
          Boolean(msg.taskData) &&
          Boolean(msg.isStreaming) &&
          !taskPausedOrReported;
        const isActivelyThinking =
          Boolean(msg.isStreaming) &&
          (runningAct || !Boolean(msg.content) || isTaskInProgress);
        const override = expandedThoughts[msg.id];

        // Auto-collapse once thinking finishes unless the user manually toggled AFTER it stopped
        const resolvedOpen =
          override && override.wasActive === isActivelyThinking
            ? override.open
            : isActivelyThinking;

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
            isThoughtOpen={resolvedOpen}
            onCopy={copyText}
            onStartEdit={startEdit}
            onEditDraftChange={setEditDraft}
            onCancelEdit={() => setEditingId(null)}
            onSubmitEdit={submitEdit}
            onToggleThought={(id) =>
              toggleThought(id, resolvedOpen, isActivelyThinking)
            }
            onRegenerate={onRegenerate}
            onContinueTask={onContinueTask}
            onFeedback={onFeedback}
            onOpenArtifact={onOpenArtifact}
            onOpenWorkspaceFile={onOpenWorkspaceFile}
            onOpenWorkspacePreview={onOpenWorkspacePreview}
          />
        );
      })}
    </div>
  );
};
