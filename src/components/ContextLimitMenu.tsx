import React, { useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";
import {
  ContextUsageState,
  MAX_CONTEXT_TOKENS,
  formatCompactTokens,
  formatCountdownMs,
  formatPercent,
  getRemainingResetMs,
  getTotalContextTokens,
} from "../utils/contextLimit";

const ICON_RADIUS = 10;
const ICON_VIEWBOX = 24;
const ICON_CENTER = 12;
const ICON_STROKE_WIDTH = 2;

interface ContextLimitMenuProps {
  usage: ContextUsageState;
  maxTokens?: number;
  liveDraftTokens?: number;
  liveStreamDelta?: {
    inputTokens?: number;
    outputTokens?: number;
    reasoningTokens?: number;
  };
  onResetCheck?: () => void;
}

export const ContextLimitMenu: React.FC<ContextLimitMenuProps> = ({
  usage,
  maxTokens = MAX_CONTEXT_TOKENS,
  liveDraftTokens = 0,
  liveStreamDelta,
  onResetCheck,
}) => {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const containerRef = useRef<HTMLDivElement>(null);

  const isVisible = open || hovered;
  const safeDraftTokens = Math.max(0, Math.round(liveDraftTokens || 0));
  const streamInput = Math.max(0, Math.round(liveStreamDelta?.inputTokens || 0));
  const streamOutput = Math.max(0, Math.round(liveStreamDelta?.outputTokens || 0));
  const streamReasoning = Math.max(0, Math.round(liveStreamDelta?.reasoningTokens || 0));

  const committedTotal = getTotalContextTokens(usage);
  const usedTokens = committedTotal + safeDraftTokens + streamInput + streamOutput + streamReasoning;
  const ratio = Math.min(1, Math.max(0, usedTokens / Math.max(1, maxTokens)));
  const percentText = formatPercent(usedTokens, maxTokens);
  const usedCompact = formatCompactTokens(usedTokens);
  const maxCompact = formatCompactTokens(maxTokens);
  const remainingMs = getRemainingResetMs(usage, now);
  const isLimited = committedTotal >= maxTokens && remainingMs > 0;
  const isWarning = !isLimited && ratio >= 0.8;

  const circumference = 2 * Math.PI * ICON_RADIUS;
  const dashOffset = circumference * (1 - ratio);

  const progressColorClass = isLimited
    ? "bg-red-500 dark:bg-red-400"
    : isWarning
      ? "bg-amber-500 dark:bg-amber-400"
      : "bg-[var(--claude-accent)]";

  const ringColorClass = isLimited
    ? "text-red-500 dark:text-red-400"
    : isWarning
      ? "text-amber-500 dark:text-amber-400"
      : "text-[var(--claude-accent)]";

  useEffect(() => {
    if (!isVisible && !isLimited) return;
    const interval = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (getRemainingResetMs(usage, current) <= 0) {
        onResetCheck?.();
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isVisible, isLimited, usage, onResetCheck]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  const inputTokens = (usage.inputTokens || 0) + safeDraftTokens + streamInput;
  const outputTokens = (usage.outputTokens || 0) + streamOutput;
  const reasoningTokens = (usage.reasoningTokens || 0) + streamReasoning;
  const cachedTokens = usage.cachedInputTokens || 0;

  return (
    <div
      ref={containerRef}
      className="relative shrink-0"
      onMouseEnter={() => {
        setNow(Date.now());
        setHovered(true);
      }}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        type="button"
        onClick={() => {
          setNow(Date.now());
          setOpen((v) => !v);
        }}
        aria-expanded={isVisible}
        aria-haspopup="dialog"
        aria-label={`Batas konteks ${percentText} (${usedCompact} dari ${maxCompact})`}
        className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-2.5 sm:px-3 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)] ${
          isLimited
            ? "border-red-500/45 bg-red-500/8 text-red-600 dark:text-red-400"
            : isWarning
              ? "border-amber-500/45 bg-amber-500/8 text-amber-700 dark:text-amber-400"
              : "border-[var(--claude-border)] bg-[var(--claude-bg)] text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:border-[var(--claude-accent)]"
        }`}
      >
        <span className="text-[12px] font-medium font-mono tabular-nums leading-none">
          {percentText}
        </span>
        <svg
          aria-hidden="true"
          height="18"
          viewBox={`0 0 ${ICON_VIEWBOX} ${ICON_VIEWBOX}`}
          width="18"
          className={ringColorClass}
        >
          <circle
            cx={ICON_CENTER}
            cy={ICON_CENTER}
            fill="none"
            opacity="0.22"
            r={ICON_RADIUS}
            stroke="currentColor"
            strokeWidth={ICON_STROKE_WIDTH}
          />
          <circle
            cx={ICON_CENTER}
            cy={ICON_CENTER}
            fill="none"
            opacity="0.92"
            r={ICON_RADIUS}
            stroke="currentColor"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            strokeWidth={ICON_STROKE_WIDTH}
            style={{
              transform: "rotate(-90deg)",
              transformOrigin: "center",
              transition: "stroke-dashoffset 220ms ease",
            }}
          />
        </svg>
      </button>

      {isVisible && (
        <div
          role="dialog"
          aria-label={`Detail penggunaan konteks ${maxCompact} token`}
          className="absolute left-0 sm:left-0 bottom-[calc(100%+8px)] z-50 w-[248px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-[var(--claude-border)] bg-[var(--claude-surface)] shadow-[0_12px_36px_rgba(0,0,0,0.14)] divide-y divide-[var(--claude-border)]"
        >
          {/* Header: Percentage + Used / 1M + Progress Bar */}
          <div className="w-full space-y-2 p-3">
            <div className="flex items-center justify-between gap-3 text-xs">
              <p
                className={`font-semibold tabular-nums ${
                  isLimited
                    ? "text-red-600 dark:text-red-400"
                    : "text-[var(--claude-text)]"
                }`}
              >
                {percentText}
              </p>
              <p className="font-mono text-[var(--claude-text-muted)] tabular-nums">
                {usedCompact} / {maxCompact}
              </p>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--claude-sidebar)] border border-[var(--claude-border)]/50">
              <div
                className={`h-full rounded-full transition-[width] duration-300 ${progressColorClass}`}
                style={{ width: `${Math.min(100, ratio * 100)}%` }}
              />
            </div>
          </div>

          {/* Body: Token Breakdown */}
          <div className="w-full space-y-1.5 p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--claude-text-muted)]">Input</span>
              <span className="font-mono text-[var(--claude-text)] tabular-nums">
                {inputTokens > 0 ? formatCompactTokens(inputTokens) : "0"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--claude-text-muted)]">Output</span>
              <span className="font-mono text-[var(--claude-text)] tabular-nums">
                {outputTokens > 0 ? formatCompactTokens(outputTokens) : "0"}
              </span>
            </div>
            {reasoningTokens > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--claude-text-muted)]">Reasoning</span>
                <span className="font-mono text-[var(--claude-text)] tabular-nums">
                  {formatCompactTokens(reasoningTokens)}
                </span>
              </div>
            )}
            {cachedTokens > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--claude-text-muted)]">Cache</span>
                <span className="font-mono text-[var(--claude-text)] tabular-nums">
                  {formatCompactTokens(cachedTokens)}
                </span>
              </div>
            )}
          </div>

          {/* Footer: 12-hour reset countdown (shown only when limit is reached) */}
          {isLimited && (
            <div className="flex w-full items-center justify-between gap-2 bg-[var(--claude-sidebar)] px-3 py-2.5 text-[11.5px]">
              <span className="inline-flex items-center gap-1.5 text-[var(--claude-text-muted)]">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>Batas {maxTokens >= 3_000_000 ? "3M" : maxCompact} tercapai</span>
              </span>
              <span className="font-mono font-medium tabular-nums text-red-600 dark:text-red-400">
                {formatCountdownMs(remainingMs)}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
