import { forwardRef, type HTMLAttributes } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cn } from "../lib/utils";

// The glyph is one path morphing circle -> infinity -> circle -> infinity ->
// circle. All 3 shapes share the same commands (a move, 4 curves, a close),
// so the morph interpolates point for point. circleA and circleB trace the
// same circle in opposite directions: each pass through the infinity sign
// keeps flowing the same way instead of unwinding.
const circleA =
  "M 12 8 C 14.21 8 16 9.79 16 12 C 16 14.21 14.21 16 12 16 C 9.79 16 8 14.21 8 12 C 8 9.79 9.79 8 12 8 Z";

const infinity =
  "M 12 12 C 14 8.5 19 8.5 19 12 C 19 15.5 14 15.5 12 12 C 10 8.5 5 8.5 5 12 C 5 15.5 10 15.5 12 12 Z";

const circleB =
  "M 12 16 C 14.21 16 16 14.21 16 12 C 16 9.79 14.21 8 12 8 C 9.79 8 8 9.79 8 12 C 8 14.21 9.79 16 12 16 Z";

export type ThinkingIndicatorSize = "default" | "compact";

export interface ThinkingIndicatorProps extends HTMLAttributes<HTMLDivElement> {
  /** Live label reflecting the AI's actual active step (e.g. "Thinking", "Create File", "Planning"). */
  label?: string;
  /** Show the morphing circle <-> infinity glyph before the label. Set to `false`
   *  for a text-only indicator (e.g. inline before a streamed reply). */
  showIcon?: boolean;
  /** Step on the size ladder. */
  size?: ThinkingIndicatorSize;
}

export const ThinkingIndicator = forwardRef<HTMLDivElement, ThinkingIndicatorProps>(
  ({ className, label = "Thinking", showIcon = true, size = "default", ...props }, ref) => {
    const compactStep = size === "compact";
    const reduceMotion = useReducedMotion() ?? false;
    const displayLabel = label.trim() || "Thinking";

    return (
      <div
        ref={ref}
        role="status"
        className={cn(
          "inline-flex items-center gap-2 max-w-full",
          compactStep ? "px-0 py-0" : "px-3 py-2",
          className
        )}
        {...props}
      >
        <span className="sr-only">{displayLabel}…</span>
        {showIcon && (
          <motion.svg
            aria-hidden="true"
            width={compactStep ? 18 : 20}
            height={compactStep ? 18 : 20}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="shrink-0 text-[var(--claude-text-muted)]"
          >
            {reduceMotion ? (
              <path d={infinity} />
            ) : (
              <motion.path
                d={circleA}
                initial={{ d: circleA }}
                animate={{
                  d: [circleA, infinity, circleB, infinity, circleA],
                }}
                transition={{
                  d: {
                    duration: 6,
                    ease: "easeInOut",
                    repeat: Infinity,
                    times: [0, 0.25, 0.5, 0.75, 1.0],
                  },
                }}
              />
            )}
          </motion.svg>
        )}

        <span
          aria-hidden="true"
          className={cn(
            "relative inline-flex items-center overflow-y-hidden py-[3px] pr-1 font-normal leading-[1.45]",
            compactStep ? "text-[13px]" : "text-sm"
          )}
        >
          {reduceMotion ? (
            <span className="shimmer-text whitespace-nowrap leading-[1.45]">
              {displayLabel}
            </span>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={displayLabel}
                className="inline-block shimmer-text whitespace-nowrap leading-[1.45]"
                initial={{ y: "55%", opacity: 0 }}
                animate={{
                  y: 0,
                  opacity: 1,
                  transition: { duration: 0.2, ease: [0.4, 0, 0.2, 1] },
                }}
                exit={{
                  y: "-55%",
                  opacity: 0,
                  transition: { duration: 0.14, ease: [0.4, 0, 0.2, 1] },
                }}
              >
                {displayLabel}
              </motion.span>
            </AnimatePresence>
          )}
        </span>
      </div>
    );
  }
);

ThinkingIndicator.displayName = "ThinkingIndicator";

export default ThinkingIndicator;
