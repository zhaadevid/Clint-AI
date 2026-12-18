import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  RotateCcw,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cn } from "../lib/utils";
import type { SearchSource } from "../types/chat";
import { extractDomain, shortDomainLabel, SourceFavicon } from "./WebSearchPanel";

export type StreamingResponseStatus = "streaming" | "complete" | "error";
export type StreamingResponseFeedback = "up" | "down" | null;

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const SPRING_PRESS = {
  type: "spring" as const,
  stiffness: 500,
  damping: 32,
};
const SPRING_SWAP = {
  type: "spring" as const,
  stiffness: 420,
  damping: 28,
};

export interface StreamingResponseProps {
  children: React.ReactNode;
  status?: StreamingResponseStatus;
  copyText?: string;
  onCopy?: () => void | Promise<void>;
  onRetry?: () => void;
  sources?: SearchSource[];
  feedback?: StreamingResponseFeedback;
  onFeedbackChange?: (feedback: StreamingResponseFeedback) => void;
  announce?: boolean;
  showActions?: boolean;
  alwaysShowActions?: boolean;
  className?: string;
  contentClassName?: string;
  actionsClassName?: string;
}

function ResponseAction({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  const reduce = useReducedMotion() ?? false;

  return (
    <motion.button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      onClick={onClick}
      whileTap={reduce ? undefined : { scale: 0.9 }}
      transition={SPRING_PRESS}
      className={cn(
        "grid size-7 cursor-pointer place-items-center rounded-md text-[var(--claude-text-muted)] outline-none transition-colors hover:bg-[var(--claude-hover)] hover:text-[var(--claude-text)] focus-visible:ring-2 focus-visible:ring-[var(--claude-accent)]",
        active && "bg-[var(--claude-hover)] text-[var(--claude-accent)]"
      )}
    >
      {children}
    </motion.button>
  );
}

const CitationStack: React.FC<{ domains: string[] }> = ({ domains }) => {
  const unique = domains.slice(0, 3);
  if (unique.length === 0) return null;

  return (
    <span className="flex items-center -space-x-1.5" aria-hidden="true">
      {unique.map((domain) => (
        <SourceFavicon
          key={domain}
          domain={domain}
          className="size-4 ring-2 ring-[var(--claude-bg)]"
        />
      ))}
    </span>
  );
};

export const StreamingResponse: React.FC<StreamingResponseProps> = ({
  children,
  status = "streaming",
  copyText,
  onCopy,
  onRetry,
  sources = [],
  feedback,
  onFeedbackChange,
  announce = true,
  showActions = true,
  alwaysShowActions = true,
  className,
  contentClassName,
  actionsClassName,
}) => {
  const reduce = useReducedMotion() ?? false;
  const baseId = useId();
  const [copied, setCopied] = useState(false);
  const [internalFeedback, setInternalFeedback] =
    useState<StreamingResponseFeedback>(null);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const copyTimer = useRef<number | undefined>(undefined);

  const currentFeedback = feedback !== undefined ? feedback : internalFeedback;
  const streaming = status === "streaming";
  const complete = status === "complete";
  const canCopy = Boolean(copyText || onCopy);

  const uniqueSources = useMemo(() => {
    const map = new Map<string, { title: string; url: string; domain: string }>();
    for (const s of sources) {
      if (!s.url) continue;
      try {
        const parsed = new URL(s.url);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") continue;
        if (!map.has(parsed.href)) {
          const domain = extractDomain(parsed.href);
          map.set(parsed.href, {
            title: (s.title || domain).trim(),
            url: parsed.href,
            domain,
          });
        }
      } catch {
        continue;
      }
    }
    return Array.from(map.values());
  }, [sources]);

  const stackDomains = useMemo(
    () => Array.from(new Set(uniqueSources.map((s) => s.domain))),
    [uniqueSources]
  );

  const hasSources = uniqueSources.length > 0;
  const shouldShowActions =
    showActions && !streaming && (canCopy || Boolean(onRetry) || complete || hasSources);
  const sourcesContentId = `${baseId}-sources`;

  useEffect(() => {
    return () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
    };
  }, []);

  const handleCopy = useCallback(async () => {
    let copiedOk = false;
    try {
      if (onCopy) {
        await onCopy();
        copiedOk = true;
      } else if (copyText) {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(copyText);
          copiedOk = true;
        }
      }
    } catch {
      // Fallback below when iframe blocks async Clipboard API
    }

    if (!copiedOk && copyText && typeof document !== "undefined") {
      try {
        const el = document.createElement("textarea");
        el.value = copyText;
        el.setAttribute("readonly", "");
        el.style.position = "fixed";
        el.style.opacity = "0";
        document.body.appendChild(el);
        el.select();
        copiedOk = document.execCommand("copy");
        document.body.removeChild(el);
      } catch {
        copiedOk = false;
      }
    }

    if (copiedOk) {
      setCopied(true);
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 1600);
    }
  }, [copyText, onCopy]);

  const handleFeedback = (next: Exclude<StreamingResponseFeedback, null>) => {
    const value = currentFeedback === next ? null : next;
    if (feedback === undefined) setInternalFeedback(value);
    onFeedbackChange?.(value);
  };

  return (
    <div
      data-state={status}
      aria-busy={streaming}
      className={cn("w-full", className)}
    >
      <div
        aria-live={announce ? "polite" : "off"}
        className={cn(
          "text-sm leading-6 text-[var(--claude-text)]/90 [&_a]:font-medium [&_a]:underline [&_a]:underline-offset-4 [&_code]:rounded [&_code]:bg-[var(--claude-surface)] [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.9em] [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5 [&_p+p]:mt-3 [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:border [&_pre]:border-[var(--claude-border)] [&_pre]:bg-[var(--claude-surface)]/75 [&_pre]:p-3 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5",
          contentClassName
        )}
      >
        {children}
      </div>

      <AnimatePresence initial={false}>
        {shouldShowActions ? (
          <motion.div
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0.12 : 0.22, ease: EASE_OUT }}
            className={cn(
              "mt-3 transition-opacity",
              !alwaysShowActions &&
                !sourcesOpen &&
                "opacity-0 group-hover:opacity-100 focus-within:opacity-100"
            )}
          >
            <div className={cn("flex flex-wrap items-center gap-0.5", actionsClassName)}>
              {canCopy ? (
                <ResponseAction
                  label={copied ? "Tersalin" : "Salin jawaban"}
                  onClick={handleCopy}
                >
                  {copied ? (
                    <Check
                      className="size-3.5 text-emerald-600 dark:text-emerald-400"
                      strokeWidth={2}
                    />
                  ) : (
                    <Copy className="size-3.5" strokeWidth={1.85} />
                  )}
                </ResponseAction>
              ) : null}

              {onRetry ? (
                <ResponseAction label="Buat ulang jawaban" onClick={onRetry}>
                  <RotateCcw className="size-3.5" strokeWidth={1.85} />
                </ResponseAction>
              ) : null}

              {complete ? (
                <>
                  <div
                    className="mx-1 h-3.5 w-px bg-[var(--claude-border)]"
                    aria-hidden="true"
                  />
                  <ResponseAction
                    label="Jawaban membantu"
                    active={currentFeedback === "up"}
                    onClick={() => handleFeedback("up")}
                  >
                    <ThumbsUp className="size-3.5" strokeWidth={1.85} />
                  </ResponseAction>
                  <ResponseAction
                    label="Kurang tepat"
                    active={currentFeedback === "down"}
                    onClick={() => handleFeedback("down")}
                  >
                    <ThumbsDown className="size-3.5" strokeWidth={1.85} />
                  </ResponseAction>
                </>
              ) : null}

              {hasSources ? (
                <button
                  type="button"
                  aria-expanded={sourcesOpen}
                  aria-controls={sourcesContentId}
                  onClick={() => setSourcesOpen((v) => !v)}
                  className="group/cit ml-1 inline-flex min-h-7 cursor-pointer items-center gap-2 rounded-md px-2 text-xs text-[var(--claude-text-muted)] outline-none transition-colors hover:bg-[var(--claude-hover)] hover:text-[var(--claude-text)] focus-visible:ring-2 focus-visible:ring-[var(--claude-accent)]"
                >
                  <CitationStack domains={stackDomains} />
                  <span className="tabular-nums">
                    {uniqueSources.length} sumber
                  </span>
                  <motion.span
                    aria-hidden="true"
                    animate={{ rotate: sourcesOpen ? 180 : 0 }}
                    transition={reduce ? { duration: 0 } : SPRING_SWAP}
                    className="text-[var(--claude-text-muted)]/70 group-hover/cit:text-[var(--claude-text)]"
                  >
                    <ChevronDown className="size-3" strokeWidth={2} />
                  </motion.span>
                </button>
              ) : null}
            </div>

            <AnimatePresence initial={false}>
              {hasSources && sourcesOpen ? (
                <motion.div
                  id={sourcesContentId}
                  initial={
                    reduce
                      ? { opacity: 0 }
                      : { gridTemplateRows: "0fr", opacity: 0 }
                  }
                  animate={{ gridTemplateRows: "1fr", opacity: 1 }}
                  exit={
                    reduce
                      ? { opacity: 0 }
                      : { gridTemplateRows: "0fr", opacity: 0 }
                  }
                  transition={{
                    gridTemplateRows: { duration: 0.24, ease: EASE_OUT },
                    opacity: { duration: 0.16, ease: EASE_OUT },
                  }}
                  className="grid overflow-hidden"
                >
                  <div className="min-h-0 overflow-hidden">
                    <div
                      role="list"
                      className="mt-2 grid gap-1.5 rounded-xl border border-[var(--claude-border)]/70 bg-[var(--claude-surface)]/75 p-2 sm:grid-cols-2"
                    >
                      {uniqueSources.map((src) => (
                        <a
                          key={src.url}
                          role="listitem"
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group/src flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-[var(--claude-hover)] focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <SourceFavicon domain={src.domain} />
                            <span className="min-w-0">
                              <span className="block truncate text-xs font-medium text-[var(--claude-text)]">
                                {src.title}
                              </span>
                              <span className="block truncate text-[11px] text-[var(--claude-text-muted)]">
                                {shortDomainLabel(src.domain)}
                              </span>
                            </span>
                          </span>
                          <ExternalLink
                            aria-hidden="true"
                            className="size-3 shrink-0 text-[var(--claude-text-muted)] opacity-60 transition-opacity group-hover/src:opacity-100"
                            strokeWidth={1.8}
                          />
                        </a>
                      ))}
                    </div>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
};

export default StreamingResponse;
