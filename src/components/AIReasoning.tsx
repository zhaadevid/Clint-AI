import { cn } from "../lib/utils";
import { ChevronRight } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type ReactNode, useEffect, useRef, useState } from "react";

const SPRING_DEFAULT = {
  bounce: 0.1,
  duration: 0.25,
  type: "spring" as const,
};
const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const AUTO_COLLAPSE_DELAY_MS = 600;
const MS_PER_SECOND = 1000;
const SHIMMER_SECONDS = 1.8;

export interface AIReasoningProps {
  children: ReactNode;
  className?: string;
  collapseWhenDone?: boolean;
  defaultOpen?: boolean;
  duration?: number;
  isStreaming?: boolean;
  statusNote?: string | null;
  sourceCount?: number;
}

const AIReasoning = ({
  children,
  className,
  collapseWhenDone = true,
  defaultOpen,
  duration,
  isStreaming = false,
  statusNote,
  sourceCount = 0,
}: AIReasoningProps) => {
  const shouldReduceMotion = useReducedMotion();
  const [isOpen, setIsOpen] = useState(defaultOpen ?? isStreaming);
  const [isUserControlled, setIsUserControlled] = useState(false);

  const startedAtRef = useRef<number | null>(null);
  const [measuredSeconds, setMeasuredSeconds] = useState<number | null>(null);

  useEffect(() => {
    if (isStreaming) {
      if (startedAtRef.current === null) {
        startedAtRef.current = Date.now();
      }
      setMeasuredSeconds(null);
      if (!isUserControlled) {
        setIsOpen(true);
      }
      return;
    }
    if (startedAtRef.current !== null) {
      setMeasuredSeconds((Date.now() - startedAtRef.current) / MS_PER_SECOND);
      startedAtRef.current = null;
    }
  }, [isStreaming, isUserControlled]);

  useEffect(() => {
    if (isStreaming || !collapseWhenDone || isUserControlled) {
      return;
    }
    const timeout = setTimeout(() => setIsOpen(false), AUTO_COLLAPSE_DELAY_MS);
    return () => clearTimeout(timeout);
  }, [collapseWhenDone, isStreaming, isUserControlled]);

  const seconds = duration ?? measuredSeconds;
  const summary = (() => {
    if (isStreaming) {
      return "Thinking";
    }
    if (seconds !== null) {
      return `Thought for ${seconds.toFixed(1)}s`;
    }
    return "Reasoning";
  })();

  return (
    <div className={cn("w-full mb-2", className)}>
      <button
        aria-expanded={isOpen}
        className="group flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg py-1 text-left text-[var(--claude-text-muted)] text-sm transition-colors hover:text-[var(--claude-text)]"
        onClick={() => {
          setIsUserControlled(true);
          setIsOpen((current) => !current);
        }}
        type="button"
      >
        <span className="flex items-center gap-1.5 min-w-0">
          <motion.span
            animate={{ rotate: isOpen ? 90 : 0 }}
            className="flex size-4 shrink-0 items-center justify-center"
            transition={shouldReduceMotion ? { duration: 0 } : SPRING_DEFAULT}
          >
            <ChevronRight aria-hidden="true" size={14} />
          </motion.span>

          {isStreaming && !shouldReduceMotion ? (
            <span
              className="bg-[length:200%_100%] bg-clip-text text-transparent shrink-0"
              style={{
                animation: `ai-reasoning-shimmer ${SHIMMER_SECONDS}s linear infinite`,
                backgroundImage:
                  "linear-gradient(90deg, currentColor 0%, currentColor 35%, color-mix(in oklab, currentColor 25%, transparent) 50%, currentColor 65%, currentColor 100%)",
              }}
            >
              {summary}
            </span>
          ) : (
            <span className="shrink-0 tabular-nums">{summary}</span>
          )}

          {statusNote && !isOpen && (
            <span className="truncate text-xs text-[var(--claude-text-muted)]/80">
              · {statusNote}
            </span>
          )}
        </span>

        {sourceCount > 0 && (
          <span className="shrink-0 text-[11px] text-[var(--claude-text-muted)] tabular-nums">
            {sourceCount} sumber
          </span>
        )}
      </button>

      <AnimatePresence initial={false}>
        {isOpen ? (
          <motion.div
            animate={{ gridTemplateRows: "1fr", opacity: 1 }}
            className="grid overflow-hidden"
            exit={
              shouldReduceMotion
                ? { opacity: 0, transition: { duration: 0 } }
                : { gridTemplateRows: "0fr", opacity: 0 }
            }
            initial={
              shouldReduceMotion
                ? { gridTemplateRows: "1fr", opacity: 1 }
                : { gridTemplateRows: "0fr", opacity: 0 }
            }
            transition={
              shouldReduceMotion
                ? { duration: 0 }
                : {
                    gridTemplateRows: { duration: 0.25, ease: EASE_OUT },
                    opacity: { duration: 0.18, ease: EASE_OUT },
                  }
            }
          >
            <div className="min-h-0 overflow-hidden">
              <div className="mt-1 ml-[7px] border-[var(--claude-border)] border-l pl-4 text-[var(--claude-text-muted)] text-sm leading-relaxed space-y-2">
                {children}
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
};

export default AIReasoning;
