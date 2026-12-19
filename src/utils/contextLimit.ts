export const MAX_CONTEXT_TOKENS = 1_000_000;
export const CONTEXT_RESET_INTERVAL_MS = 12 * 60 * 60 * 1000;
const CONTEXT_USAGE_STORAGE_KEY = "clint_context_usage_v1";

export interface ContextUsageState {
  windowStart: number;
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  cachedInputTokens: number;
}

export interface ContextTokenDelta {
  inputTokens?: number;
  outputTokens?: number;
  reasoningTokens?: number;
  cachedInputTokens?: number;
}

export function createEmptyContextUsage(now = Date.now()): ContextUsageState {
  return {
    windowStart: now,
    inputTokens: 0,
    outputTokens: 0,
    reasoningTokens: 0,
    cachedInputTokens: 0,
  };
}

export function getTotalContextTokens(usage: ContextUsageState): number {
  return Math.max(
    0,
    Math.round(
      (usage.inputTokens || 0) +
        (usage.outputTokens || 0) +
        (usage.reasoningTokens || 0)
    )
  );
}

export function getRemainingResetMs(
  usage: ContextUsageState,
  now = Date.now()
): number {
  const elapsed = Math.max(0, now - usage.windowStart);
  return Math.max(0, CONTEXT_RESET_INTERVAL_MS - elapsed);
}

export function isContextLimitReached(
  usage: ContextUsageState,
  now = Date.now()
): boolean {
  if (now - usage.windowStart >= CONTEXT_RESET_INTERVAL_MS) {
    return false;
  }
  return getTotalContextTokens(usage) >= MAX_CONTEXT_TOKENS;
}

export function resetContextUsageIfExpired(
  usage: ContextUsageState,
  now = Date.now()
): ContextUsageState {
  if (
    !Number.isFinite(usage.windowStart) ||
    usage.windowStart <= 0 ||
    now - usage.windowStart >= CONTEXT_RESET_INTERVAL_MS
  ) {
    return createEmptyContextUsage(now);
  }
  return usage;
}

function sanitizeNumber(raw: unknown): number {
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0) return 0;
  return Math.round(raw);
}

export function loadContextUsage(now = Date.now()): ContextUsageState {
  try {
    const raw = localStorage.getItem(CONTEXT_USAGE_STORAGE_KEY);
    if (!raw) return createEmptyContextUsage(now);
    const parsed = JSON.parse(raw) as Partial<ContextUsageState>;
    const candidate: ContextUsageState = {
      windowStart:
        typeof parsed.windowStart === "number" &&
        Number.isFinite(parsed.windowStart) &&
        parsed.windowStart > 0
          ? parsed.windowStart
          : now,
      inputTokens: sanitizeNumber(parsed.inputTokens),
      outputTokens: sanitizeNumber(parsed.outputTokens),
      reasoningTokens: sanitizeNumber(parsed.reasoningTokens),
      cachedInputTokens: sanitizeNumber(parsed.cachedInputTokens),
    };
    const normalized = resetContextUsageIfExpired(candidate, now);
    if (normalized !== candidate) {
      saveContextUsage(normalized);
    }
    return normalized;
  } catch {
    return createEmptyContextUsage(now);
  }
}

export function saveContextUsage(usage: ContextUsageState): void {
  try {
    localStorage.setItem(CONTEXT_USAGE_STORAGE_KEY, JSON.stringify(usage));
  } catch {
    // Ignore storage quota / private browsing errors
  }
}

export function applyContextTokenDelta(
  current: ContextUsageState,
  delta: ContextTokenDelta,
  now = Date.now()
): ContextUsageState {
  const base = resetContextUsageIfExpired(current, now);
  return {
    windowStart: base.windowStart,
    inputTokens: base.inputTokens + sanitizeNumber(delta.inputTokens),
    outputTokens: base.outputTokens + sanitizeNumber(delta.outputTokens),
    reasoningTokens:
      base.reasoningTokens + sanitizeNumber(delta.reasoningTokens),
    cachedInputTokens:
      base.cachedInputTokens + sanitizeNumber(delta.cachedInputTokens),
  };
}

export function estimateTokensFromText(text: string): number {
  const clean = text.trim();
  if (!clean) return 0;
  return Math.max(1, Math.ceil(clean.length / 4));
}

export function formatCompactTokens(tokens: number): string {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: tokens >= 100_000 ? 1 : 1,
  }).format(Math.max(0, tokens));
}

export function formatPercent(usedTokens: number, maxTokens = MAX_CONTEXT_TOKENS): string {
  const ratio = Math.min(1, Math.max(0, usedTokens / Math.max(1, maxTokens)));
  return new Intl.NumberFormat("en-US", {
    style: "percent",
    maximumFractionDigits: ratio > 0 && ratio < 0.01 ? 2 : 1,
  }).format(ratio);
}

export function formatCountdownMs(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalSeconds = Math.ceil(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}j ${minutes}m`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds}d`;
  }
  return `${seconds}d`;
}
