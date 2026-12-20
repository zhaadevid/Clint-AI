import React, { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { formatLimitWaitMessage } from "../utils/contextLimit";
import { renderTextWithBlueMentions } from "../utils/mentionHighlight";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCopy,
  faCheck,
  faRotateRight,
  faPen,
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
import type { PromptAppType } from "./PromptAgentTextarea";
import AIReasoning from "./AIReasoning";
import { WebSearchPanel } from "./WebSearchPanel";
import { StreamingResponse } from "./StreamingResponse";

interface MessageListProps {
  messages: ChatMessage[];
  readingFont: ReadingFont;
  appType?: PromptAppType;
  onRegenerate: (assistantMessageId: string) => void;
  onContinueTask?: (assistantMessageId: string) => void;
  onEditUserMessage: (messageId: string, newContent: string) => void;
  onFeedback: (messageId: string, feedback: "up" | "down" | null) => void;
  onOpenArtifact: (artifact: ArtifactItem) => void;
  onOpenWorkspaceFile?: (taskId: string, file: WorkspaceFileInfo) => void;
  onOpenWorkspacePreview?: (taskId: string, entryPath: string) => void;
  isGenerating: boolean;
}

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
  taskPhase?: string;
  hasContent?: boolean;
  createdAt: number;
  thinkingDurationMs?: number;
  isMessageStreaming: boolean;
  isOpen: boolean;
  onToggle: () => void;
  readingFont: ReadingFont;
  onOpenArtifact: (artifact: ArtifactItem) => void;
}

function deriveLiveActivityLabel(params: {
  activities: SearchActivity[];
  hasThought: boolean;
  hasContent: boolean;
  taskPhase?: string;
}): string {
  const { activities, hasContent, taskPhase } = params;
  const active =
    [...activities].reverse().find((a) => a.status === "running") ||
    (!hasContent ? activities[activities.length - 1] : undefined);

  if (active) {
    const lbl = (active.label || "").toLowerCase();
    switch (active.kind) {
      case "file":
        if (/hapus|delete|remove/.test(lbl)) return "Delete File";
        if (/baca|read|daftar|list/.test(lbl)) return "Read File";
        return "Create File";
      case "plan":
        return "Planning";
      case "search":
        return "Searching Web";
      case "scrape":
        return "Reading Page";
      case "researcher":
        return "Deep Research";
      case "plugin":
        if (/instal|paket|package|npm/.test(lbl)) return "Installing Packages";
        if (/perintah|command|run/.test(lbl)) return "Running Command";
        return "Analyzing Code";
      case "verify":
        if (/test|uji/.test(lbl)) return "Running Tests";
        return "Verifying Build";
      case "devtools":
        if (/emulator|android|apk|mobile/.test(lbl)) return "Running Emulator";
        return "Inspecting Page";
      case "skill":
        return "Applying Skill";
      case "graphiti":
        return "Recalling Memory";
    }
  }

  if (taskPhase === "planning") return "Planning";
  if (taskPhase === "verifying") return "Verifying Build";
  if (hasContent) return "Writing Response";
  return "Thinking";
}

function cleanThoughtNoise(raw: string): string {
  return raw
    .replace(/<\/?think>/gi, "")
    .replace(/<\/?thought>/gi, "")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/```[a-zA-Z0-9_-]*\s*/g, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/~~(.*?)~~/g, "$1")
    .replace(/(?:^|\s)#{1,6}\s*/g, " ")
    .replace(/[*`~]+/g, "")
    .replace(
      /\b(createTaskPlan|askClarification|requestApproval|updatePlanStep|workspaceWriteFile|workspaceEditFile|workspaceReadFile|verifyWorkspace|runTestScript|submitFinalReport|installSkill|executeSkill|installWorkspacePackages|runWorkspaceCommand|inspectWebViewport|antiSlopAudit|devtoolsOpenPage|devtoolsInspect|devtoolsInteract|graphitiAddEpisode|graphitiSearch|gptResearcher|webSearch|scrapeApp|anti[- ]?slop|antislop|chrome\s*devtools(\s*mcp)?|devtools\s*mcp|droid\s*lab\s*mcp|graphiti|firecrawl)\b/gi,
      ""
    )
    .replace(/\s+/g, " ")
    .trim();
}

function extractConciseThoughtSteps(thoughtText?: string): string[] {
  if (!thoughtText || !thoughtText.trim()) return [];
  const rawChunks = thoughtText
    .replace(/<\/?think>/gi, "")
    .replace(/<\/?thought>/gi, "")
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
  taskPhase,
  hasContent = false,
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

  // Hide legacy plan rows and search/scrape/researcher rows (rendered cleanly via WebSearchPanel)
  const visibleActivities = activities.filter(
    (a) =>
      a.kind !== "plan" &&
      a.kind !== "search" &&
      a.kind !== "scrape" &&
      a.kind !== "researcher"
  );

  const runningAct = [...visibleActivities]
    .reverse()
    .find((a) => a.status === "running");

  const hasWebSearchActivity = activities.some(
    (a) => a.kind === "search" || a.kind === "scrape" || a.kind === "researcher"
  );
  const isActivelyWorking = isMessageStreaming;

  const hasThoughtText = Boolean(thought && thought.trim().length > 0);
  const hasActivities = visibleActivities.length > 0;
  const conciseSteps = isTaskMode ? extractConciseThoughtSteps(thought) : [];
  const totalSources = visibleActivities.reduce(
    (sum, a) => sum + (a.sources?.length || 0),
    0
  );

  const liveSearchNote = runningAct?.label ? runningAct.label : null;
  const hasDetails = hasThoughtText || hasActivities;
  const canShowHeader = hasDetails || (isActivelyWorking && !hasWebSearchActivity);
  const hasRealTimelineItems = conciseSteps.length > 0 || visibleActivities.length > 0;

  if (!canShowHeader) return null;

  const durationSeconds =
    typeof thinkingDurationMs === "number"
      ? Math.max(0.1, thinkingDurationMs / 1000)
      : undefined;

  const liveActivityLabel = deriveLiveActivityLabel({
    activities,
    hasThought: hasThoughtText,
    hasContent,
    taskPhase,
  });

  return (
    <AIReasoning
      open={isOpen}
      onOpenChange={() => onToggle()}
      isStreaming={isActivelyWorking}
      activeLabel={liveActivityLabel}
      duration={durationSeconds}
      statusNote={liveSearchNote}
      sourceCount={totalSources}
    >
      {isTaskMode ? (
        hasRealTimelineItems ? (
          <div className="space-y-2 py-0.5">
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
          ) : (
            isActivelyWorking && (
              <p className="text-[12.5px] text-[var(--claude-text-muted)] leading-relaxed">
                Menganalisis konteks dan menyusun rencana...
              </p>
            )
          )
        ) : (
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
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
        )}
    </AIReasoning>
  );
};

const LimitNoticeBubble: React.FC<{ resetAt: number }> = ({ resetAt }) => {
  const [now, setNow] = useState(() => Date.now());
  const [showComingSoon, setShowComingSoon] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [resetAt]);

  const remainingMs = Math.max(0, resetAt - now);
  const waitText = formatLimitWaitMessage(remainingMs);

  return (
    <div className="rounded-2xl border border-[var(--claude-border)] bg-[var(--claude-surface)] p-4 text-[var(--claude-text)] shadow-sm">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--claude-accent)]/12 text-[var(--claude-accent)]">
          <Clock className="size-4" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <p className="text-[14px] leading-relaxed font-normal text-[var(--claude-text)]">
            {waitText}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowComingSoon(true)}
              className="inline-flex min-h-[36px] cursor-pointer items-center justify-center rounded-lg bg-[var(--claude-accent)] px-4 py-1.5 text-[13px] font-medium text-white transition-colors hover:bg-[var(--claude-accent-hover)] focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
            >
              Upgrade Plan
            </button>
            {showComingSoon && (
              <span
                role="status"
                className="inline-flex min-h-[32px] items-center rounded-lg border border-[var(--claude-border)] bg-[var(--claude-bg)] px-3 py-1 text-[12px] font-medium text-[var(--claude-text-muted)]"
              >
                Coming Soon
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

interface MessageRowProps {
  msg: ChatMessage;
  isLast: boolean;
  readingFont: ReadingFont;
  appType?: PromptAppType;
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
    appType,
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
                  <div className="whitespace-pre-wrap break-words">
                    {renderTextWithBlueMentions(msg.content, { medium: true })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      );
    }

    const webSearchActivities = (msg.activities || []).filter(
      (a) => a.kind === "search" || a.kind === "scrape" || a.kind === "researcher"
    );
    const allTurnSources = (msg.activities || []).flatMap((a) => a.sources || []);
    const isThinkingPhase =
      Boolean(msg.isStreaming) &&
      (!msg.content ||
        (msg.activities || []).some(
          (a) => a.kind !== "plan" && a.status === "running"
        ) ||
        (Boolean(msg.taskData) &&
          !msg.taskData?.finalReport &&
          msg.taskData?.clarification?.status !== "waiting"));

    return (
      <div className="group w-full">
        <div className="w-full min-w-0">
          {!msg.isError && (
            <ThinkingBubble
              thought={msg.thought}
              activities={msg.activities}
              isTaskMode={Boolean(msg.taskData)}
              taskPhase={msg.taskData?.phase}
              hasContent={Boolean(msg.content)}
              createdAt={msg.createdAt}
              thinkingDurationMs={msg.thinkingDurationMs}
              isMessageStreaming={isThinkingPhase}
              isOpen={isThoughtOpen}
              onToggle={() => onToggleThought(msg.id)}
              readingFont={readingFont}
              onOpenArtifact={onOpenArtifact}
            />
          )}

          {!msg.isError && webSearchActivities.length > 0 && (
            <WebSearchPanel
              activities={webSearchActivities}
              isMessageStreaming={Boolean(msg.isStreaming)}
            />
          )}

          {msg.taskData && onOpenWorkspaceFile && onOpenWorkspacePreview && (
            <TaskAgentCards
              taskData={msg.taskData}
              appType={msg.taskData.appType ?? appType}
              onOpenWorkspaceFile={onOpenWorkspaceFile}
              onOpenWorkspacePreview={onOpenWorkspacePreview}
            />
          )}

          {msg.limitNotice ? (
            <LimitNoticeBubble resetAt={msg.limitNotice.resetAt} />
          ) : msg.isError ? (
            <div className="p-4 rounded-xl bg-red-50/80 dark:bg-red-950/25 border border-red-200 dark:border-red-900/50 text-red-800 dark:text-red-300 text-sm flex items-start gap-3">
              <FontAwesomeIcon
                icon={faCircleExclamation}
                className="text-[15px] mt-0.5 shrink-0"
              />
              <div className="flex-1 space-y-2">
                <p>{msg.content}</p>
                {!isGenerating && (
                  <div className="flex flex-wrap items-center gap-2">
                    {msg.taskData && onContinueTask && (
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
            <StreamingResponse
              status={
                msg.streamError
                  ? "error"
                  : msg.isStreaming
                    ? "streaming"
                    : "complete"
              }
              copyText={msg.content}
              onRetry={!isGenerating ? () => onRegenerate(msg.id) : undefined}
              sources={allTurnSources}
              feedback={msg.feedback ?? null}
              onFeedbackChange={(next) => onFeedback(msg.id, next)}
              showActions={!msg.streamError}
              alwaysShowActions={isLast}
            >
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
                        {msg.taskData && onContinueTask && (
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
            </StreamingResponse>
          ) : null}

          {!isGenerating &&
            !msg.isStreaming &&
            !msg.isError &&
            !msg.streamError &&
            isLast &&
            msg.taskData &&
            onContinueTask &&
            !msg.taskData.finalReport &&
            msg.taskData.phase !== "completed" &&
            msg.taskData.clarification?.status !== "waiting" && (
              <div className="mt-3 p-3.5 rounded-xl bg-[var(--claude-surface)] border border-[var(--claude-border)] flex flex-wrap items-center justify-between gap-3 text-sm">
                <span className="text-xs text-[var(--claude-text-muted)]">
                  Proses tugas terhenti sebelum laporan akhir selesai.
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onContinueTask(msg.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--claude-accent)] text-white hover:opacity-90 transition-opacity"
                  >
                    <FontAwesomeIcon icon={faPlay} className="text-[10px]" />
                    <span>Lanjutkan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRegenerate(msg.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--claude-border)] text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors"
                  >
                    <FontAwesomeIcon icon={faRotateRight} className="text-[11px]" />
                    <span>Ulangi</span>
                  </button>
                </div>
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
  appType,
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
      [id]: !(prev[id] ?? false),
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
        const resolvedOpen = expandedThoughts[msg.id] ?? false;

        return (
          <MessageRow
            key={msg.id}
            msg={msg}
            isLast={idx === messages.length - 1}
            readingFont={readingFont}
            appType={appType}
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
            onToggleThought={(id) => toggleThought(id)}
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
