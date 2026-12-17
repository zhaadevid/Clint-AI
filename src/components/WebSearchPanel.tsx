import React, { useEffect, useMemo, useState } from "react";
import { ChevronDown, Globe, Search, ShieldCheck } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cn } from "../lib/utils";
import type { SearchActivity, SearchSource } from "../types/chat";

const WWW_PREFIX = /^www\./;
const TLD_SUFFIX = /\.[^.]+$/;
const PREVIEW_COUNT = 4;
const EASE_OUT = [0.22, 1, 0.36, 1] as const;

function isSafeHttpUrl(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(WWW_PREFIX, "");
  } catch {
    return url;
  }
}

export function shortDomainLabel(domain: string): string {
  const host = domain.replace(WWW_PREFIX, "");
  const short = host.replace(TLD_SUFFIX, "");
  return short || host;
}

export const SourceFavicon: React.FC<{ domain: string; className?: string }> = ({
  domain,
  className,
}) => {
  const [failed, setFailed] = useState(false);

  if (!domain || failed) {
    return (
      <span
        className={cn(
          "inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-[var(--claude-hover)] text-[var(--claude-text-muted)]",
          className
        )}
        aria-hidden="true"
      >
        <Globe className="size-2.5" strokeWidth={1.9} />
      </span>
    );
  }

  return (
    <img
      src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=32`}
      alt=""
      width={16}
      height={16}
      loading="lazy"
      onError={() => setFailed(true)}
      className={cn(
        "size-4 shrink-0 rounded-full bg-[var(--claude-surface)] object-cover ring-1 ring-[var(--claude-border)]/80",
        className
      )}
    />
  );
};

interface ResolvedSource extends SearchSource {
  domain: string;
}

const SourceRow: React.FC<{ source: ResolvedSource }> = ({ source }) => {
  const href = isSafeHttpUrl(source.url);
  const content = (
    <>
      <SourceFavicon domain={source.domain} />
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <span className="block min-w-0 truncate text-[13px] leading-5 font-normal text-[var(--claude-text-muted)] transition-colors group-hover/row:text-[var(--claude-text)]">
          {source.title || source.domain}
        </span>
        <span className="flex shrink-0 items-center gap-1 text-[12px] leading-5 text-[var(--claude-text-muted)]/75">
          <span className="max-w-32 truncate">{shortDomainLabel(source.domain)}</span>
          <ShieldCheck
            aria-hidden="true"
            className="size-3 text-emerald-600/80 dark:text-emerald-400/80"
            strokeWidth={2}
          />
        </span>
      </span>
    </>
  );

  if (!href) {
    return (
      <div className="flex items-center gap-2 rounded-sm py-0.5 text-sm">
        {content}
      </div>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="group/row flex items-center gap-2 rounded-md px-1 -mx-1 py-0.5 text-sm transition-colors hover:bg-[var(--claude-hover)]/60 focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
    >
      {content}
    </a>
  );
};

export interface WebSearchPanelProps {
  activities: SearchActivity[];
  isMessageStreaming: boolean;
  className?: string;
}

export const WebSearchPanel: React.FC<WebSearchPanelProps> = ({
  activities,
  isMessageStreaming,
  className,
}) => {
  const shouldReduceMotion = useReducedMotion() ?? false;

  const searchActivities = useMemo(
    () =>
      activities.filter(
        (a) => a.kind === "search" || a.kind === "scrape" || a.kind === "researcher"
      ),
    [activities]
  );

  const isRunning =
    isMessageStreaming && searchActivities.some((a) => a.status === "running");

  const [open, setOpen] = useState(isRunning);
  const [stepOpen, setStepOpen] = useState(true);
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [userControlled, setUserControlled] = useState(false);

  useEffect(() => {
    if (userControlled) return;
    if (isRunning) {
      setOpen(true);
      setStepOpen(true);
    } else {
      const timer = window.setTimeout(() => setOpen(false), 550);
      return () => window.clearTimeout(timer);
    }
  }, [isRunning, userControlled]);

  const { queries, sources, durationLabel, activeStatusText } = useMemo(() => {
    const querySet = new Set<string>();
    const sourceMap = new Map<string, ResolvedSource>();
    let totalDurationMs = 0;
    let latestLabel = "";

    for (const act of searchActivities) {
      if (act.status === "running" && act.label) {
        latestLabel = act.label;
      }
      if (typeof act.durationMs === "number" && act.durationMs > 0) {
        totalDurationMs += act.durationMs;
      }
      if (Array.isArray(act.queries)) {
        for (const q of act.queries) {
          const clean = String(q || "").trim();
          if (clean) querySet.add(clean);
        }
      } else if (act.kind === "search" && act.detail) {
        const clean = act.detail.trim();
        if (clean) querySet.add(clean);
      }

      if (Array.isArray(act.sources)) {
        for (const s of act.sources) {
          const valid = isSafeHttpUrl(s.url);
          if (!valid || sourceMap.has(valid)) continue;
          sourceMap.set(valid, {
            title: (s.title || extractDomain(valid)).trim(),
            url: valid,
            domain: extractDomain(valid),
          });
        }
      }
    }

    const durationStr =
      !isRunning && totalDurationMs > 0
        ? `${Math.max(0.1, totalDurationMs / 1000).toFixed(1)}s`
        : null;

    return {
      queries: Array.from(querySet),
      sources: Array.from(sourceMap.values()),
      durationLabel: durationStr,
      activeStatusText: latestLabel,
    };
  }, [searchActivities, isRunning]);

  if (searchActivities.length === 0) return null;

  const previewSources = sources.slice(0, PREVIEW_COUNT);
  const extraSources = sources.slice(PREVIEW_COUNT);
  const hiddenCount = extraSources.length;

  const headerLabel = isRunning
    ? activeStatusText || "Menelusuri web..."
    : sources.length > 0
      ? `Menelusuri ${sources.length} sumber`
      : "Penelusuran web selesai";

  const stepTitle =
    searchActivities.some((a) => a.kind === "researcher")
      ? "Riset web mendalam"
      : searchActivities.every((a) => a.kind === "scrape")
        ? "Membaca halaman web"
        : "Mencari di web";

  return (
    <div
      className={cn("w-full max-w-2xl mb-2", className)}
      data-slot="web-search-panel"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setUserControlled(true);
          setOpen((v) => !v);
        }}
        className="group/search inline-flex w-fit max-w-full cursor-pointer items-center gap-1.5 rounded-md py-1 text-left text-sm leading-5 font-medium text-[var(--claude-text)] transition-colors hover:text-[var(--claude-text)]/85 focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
      >
        {isRunning && !shouldReduceMotion ? (
          <span
            className="truncate bg-[length:200%_100%] bg-clip-text text-transparent"
            style={{
              animation: "ai-reasoning-shimmer 1.8s linear infinite",
              backgroundImage:
                "linear-gradient(90deg, var(--claude-text) 0%, var(--claude-text) 35%, color-mix(in oklab, var(--claude-text) 30%, transparent) 50%, var(--claude-text) 65%, var(--claude-text) 100%)",
            }}
          >
            {headerLabel}
          </span>
        ) : (
          <span className="truncate">
            {headerLabel}
            {durationLabel ? (
              <span className="ml-1.5 font-normal text-[var(--claude-text-muted)] tabular-nums">
                {durationLabel}
              </span>
            ) : null}
          </span>
        )}
        <ChevronDown
          aria-hidden="true"
          strokeWidth={1.8}
          className={cn(
            "size-3.5 shrink-0 text-[var(--claude-text-muted)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
            open ? "rotate-0" : "-rotate-90"
          )}
        />
      </button>

      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            initial={
              shouldReduceMotion
                ? { opacity: 0 }
                : { gridTemplateRows: "0fr", opacity: 0 }
            }
            animate={
              shouldReduceMotion
                ? { opacity: 1 }
                : { gridTemplateRows: "1fr", opacity: 1 }
            }
            exit={
              shouldReduceMotion
                ? { opacity: 0 }
                : { gridTemplateRows: "0fr", opacity: 0 }
            }
            transition={{
              gridTemplateRows: { duration: 0.28, ease: EASE_OUT },
              opacity: { duration: 0.18, ease: EASE_OUT },
            }}
            className="grid overflow-hidden"
          >
            <div className="min-h-0 overflow-hidden">
              <div className="flex gap-3.5 pt-1.5 pb-1 pl-1">
                <div
                  aria-hidden="true"
                  className="w-px shrink-0 bg-[var(--claude-border)]"
                />
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    aria-expanded={stepOpen}
                    onClick={() => setStepOpen((v) => !v)}
                    className="group/step inline-flex w-fit max-w-full cursor-pointer items-center gap-1.5 rounded-md py-0.5 text-left text-[13px] leading-5 font-normal text-[var(--claude-text-muted)] transition-colors hover:text-[var(--claude-text)] focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
                  >
                    <span className="flex size-5 shrink-0 items-center justify-center">
                      <Globe aria-hidden="true" className="size-3.5" strokeWidth={1.8} />
                    </span>
                    <span className="truncate">{stepTitle}</span>
                    <ChevronDown
                      aria-hidden="true"
                      strokeWidth={1.8}
                      className={cn(
                        "size-3.5 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
                        stepOpen ? "rotate-0" : "-rotate-90"
                      )}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {stepOpen ? (
                      <motion.div
                        initial={
                          shouldReduceMotion
                            ? { opacity: 0 }
                            : { gridTemplateRows: "0fr", opacity: 0 }
                        }
                        animate={
                          shouldReduceMotion
                            ? { opacity: 1 }
                            : { gridTemplateRows: "1fr", opacity: 1 }
                        }
                        exit={
                          shouldReduceMotion
                            ? { opacity: 0 }
                            : { gridTemplateRows: "0fr", opacity: 0 }
                        }
                        transition={{
                          gridTemplateRows: { duration: 0.25, ease: EASE_OUT },
                          opacity: { duration: 0.16, ease: EASE_OUT },
                        }}
                        className="grid overflow-hidden"
                      >
                        <div className="min-h-0 overflow-hidden">
                          <div className="flex flex-col gap-1.5 pl-6 pt-1.5">
                            {queries.length > 0 && (
                              <div role="list" className="flex flex-col gap-1">
                                {queries.map((query) => (
                                  <div
                                    key={query}
                                    role="listitem"
                                    className="flex items-start gap-2 text-[13px] leading-5 text-[var(--claude-text-muted)]"
                                  >
                                    <span className="flex h-5 shrink-0 items-center">
                                      <Search
                                        aria-hidden="true"
                                        className="size-3.5 text-[var(--claude-text-muted)]/80"
                                        strokeWidth={1.8}
                                      />
                                    </span>
                                    <span className="min-w-0 break-words">
                                      {query}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}

                            {sources.length > 0 ? (
                              <div>
                                <div role="list" className="flex flex-col gap-1">
                                  {previewSources.map((src) => (
                                    <div key={src.url} role="listitem">
                                      <SourceRow source={src} />
                                    </div>
                                  ))}
                                </div>

                                {hiddenCount > 0 && (
                                  <div className="mt-1">
                                    <AnimatePresence initial={false}>
                                      {extrasOpen ? (
                                        <motion.div
                                          initial={
                                            shouldReduceMotion
                                              ? { opacity: 0 }
                                              : { gridTemplateRows: "0fr", opacity: 0 }
                                          }
                                          animate={
                                            shouldReduceMotion
                                              ? { opacity: 1 }
                                              : { gridTemplateRows: "1fr", opacity: 1 }
                                          }
                                          exit={
                                            shouldReduceMotion
                                              ? { opacity: 0 }
                                              : { gridTemplateRows: "0fr", opacity: 0 }
                                          }
                                          transition={{
                                            gridTemplateRows: { duration: 0.25, ease: EASE_OUT },
                                            opacity: { duration: 0.16, ease: EASE_OUT },
                                          }}
                                          className="grid overflow-hidden"
                                        >
                                          <div
                                            role="list"
                                            className="min-h-0 flex flex-col gap-1 overflow-hidden pb-1"
                                          >
                                            {extraSources.map((src) => (
                                              <div key={src.url} role="listitem">
                                                <SourceRow source={src} />
                                              </div>
                                            ))}
                                          </div>
                                        </motion.div>
                                      ) : null}
                                    </AnimatePresence>

                                    <button
                                      type="button"
                                      onClick={() => setExtrasOpen((v) => !v)}
                                      className="mt-1 cursor-pointer text-[12.5px] leading-5 font-normal text-[var(--claude-text-muted)] transition-colors hover:text-[var(--claude-text)] focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
                                    >
                                      {extrasOpen
                                        ? "Tampilkan lebih sedikit"
                                        : `+${hiddenCount} lainnya`}
                                    </button>
                                  </div>
                                )}
                              </div>
                            ) : isRunning ? (
                              <p className="text-[12.5px] leading-5 text-[var(--claude-text-muted)]/80">
                                Mengumpulkan sumber terverifikasi...
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
};

export default WebSearchPanel;
