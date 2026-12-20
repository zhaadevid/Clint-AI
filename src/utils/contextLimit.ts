import { sanitizeAccountScope } from "./storage";

export const MAX_CONTEXT_TOKENS = 1_000_000;
export const PREMIUM_MAX_CONTEXT_TOKENS = 3_000_000;
export const CONTEXT_RESET_INTERVAL_MS = 12 * 60 * 60 * 1000;
const CONTEXT_USAGE_STORAGE_KEY_PREFIX = "clint_context_usage_v1";

function getContextUsageKey(accountUid?: string | null): string {
  return `${CONTEXT_USAGE_STORAGE_KEY_PREFIX}:${sanitizeAccountScope(accountUid)}`;
}

export interface ContextUsageState {
  windowStart: number;
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  cachedInputTokens: number;
  lockedUntil?: number;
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

export function getLimitResetTimestamp(
  usage: ContextUsageState,
  now = Date.now()
): number {
  if (
    typeof usage.lockedUntil === "number" &&
    Number.isFinite(usage.lockedUntil) &&
    usage.lockedUntil > now
  ) {
    return usage.lockedUntil;
  }
  const baseStart =
    Number.isFinite(usage.windowStart) && usage.windowStart > 0
      ? usage.windowStart
      : now;
  return baseStart + CONTEXT_RESET_INTERVAL_MS;
}

export function getRemainingResetMs(
  usage: ContextUsageState,
  now = Date.now()
): number {
  if (
    typeof usage.lockedUntil === "number" &&
    Number.isFinite(usage.lockedUntil) &&
    usage.lockedUntil > now
  ) {
    return Math.max(0, usage.lockedUntil - now);
  }
  const elapsed = Math.max(0, now - usage.windowStart);
  return Math.max(0, CONTEXT_RESET_INTERVAL_MS - elapsed);
}

export function isContextLimitReached(
  usage: ContextUsageState,
  now = Date.now(),
  maxTokens = MAX_CONTEXT_TOKENS
): boolean {
  if (
    typeof usage.lockedUntil === "number" &&
    Number.isFinite(usage.lockedUntil) &&
    now < usage.lockedUntil
  ) {
    return true;
  }
  if (now - usage.windowStart >= CONTEXT_RESET_INTERVAL_MS) {
    return false;
  }
  return getTotalContextTokens(usage) >= maxTokens;
}

export function resetContextUsageIfExpired(
  usage: ContextUsageState,
  now = Date.now()
): ContextUsageState {
  // Never unlock or clear state while an explicit limit lock is still active
  if (
    typeof usage.lockedUntil === "number" &&
    Number.isFinite(usage.lockedUntil) &&
    now < usage.lockedUntil
  ) {
    return usage;
  }
  if (
    !Number.isFinite(usage.windowStart) ||
    usage.windowStart <= 0 ||
    now - usage.windowStart >= CONTEXT_RESET_INTERVAL_MS
  ) {
    return createEmptyContextUsage(now);
  }
  if (usage.lockedUntil !== undefined && now >= usage.lockedUntil) {
    return createEmptyContextUsage(now);
  }
  return usage;
}

function sanitizeNumber(raw: unknown): number {
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0) return 0;
  return Math.round(raw);
}

export function loadContextUsage(
  now = Date.now(),
  accountUid?: string | null
): ContextUsageState {
  try {
    const raw = localStorage.getItem(getContextUsageKey(accountUid));
    if (!raw) return createEmptyContextUsage(now);
    const parsed = JSON.parse(raw) as Partial<ContextUsageState>;
    const lockedUntil =
      typeof parsed.lockedUntil === "number" &&
      Number.isFinite(parsed.lockedUntil) &&
      parsed.lockedUntil > 0
        ? parsed.lockedUntil
        : undefined;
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
      ...(lockedUntil !== undefined ? { lockedUntil } : {}),
    };
    const normalized = resetContextUsageIfExpired(candidate, now);
    if (normalized !== candidate) {
      saveContextUsage(normalized, accountUid);
    }
    return normalized;
  } catch {
    return createEmptyContextUsage(now);
  }
}

export function saveContextUsage(
  usage: ContextUsageState,
  accountUid?: string | null
): void {
  try {
    localStorage.setItem(getContextUsageKey(accountUid), JSON.stringify(usage));
  } catch {
    // Ignore storage quota / private browsing errors
  }
}

export function applyExternalLimitLock(
  current: ContextUsageState,
  resetAt: number,
  now = Date.now()
): ContextUsageState {
  const safeResetAt =
    Number.isFinite(resetAt) && resetAt > now ? Math.round(resetAt) : now + 60_000;
  const existingLock =
    typeof current.lockedUntil === "number" && Number.isFinite(current.lockedUntil)
      ? current.lockedUntil
      : 0;
  // Never shorten an active lock when spamming retries
  const lockedUntil = Math.max(existingLock, safeResetAt);
  return {
    ...current,
    lockedUntil,
  };
}

export function applyContextTokenDelta(
  current: ContextUsageState,
  delta: ContextTokenDelta,
  now = Date.now(),
  maxTokens = MAX_CONTEXT_TOKENS
): ContextUsageState {
  if (isContextLimitReached(current, now, maxTokens)) {
    const lockedUntil = getLimitResetTimestamp(current, now);
    return current.lockedUntil === lockedUntil ? current : { ...current, lockedUntil };
  }
  const base = resetContextUsageIfExpired(current, now);
  const next: ContextUsageState = {
    windowStart: base.windowStart,
    inputTokens: base.inputTokens + sanitizeNumber(delta.inputTokens),
    outputTokens: base.outputTokens + sanitizeNumber(delta.outputTokens),
    reasoningTokens:
      base.reasoningTokens + sanitizeNumber(delta.reasoningTokens),
    cachedInputTokens:
      base.cachedInputTokens + sanitizeNumber(delta.cachedInputTokens),
  };
  if (getTotalContextTokens(next) >= maxTokens) {
    next.lockedUntil = base.windowStart + CONTEXT_RESET_INTERVAL_MS;
  }
  return next;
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

export function formatLimitWaitMessage(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalMinutes = Math.ceil(safeMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `Anda sudah mencapai batas limit tunggu ( ${hours} jam ${minutes} menit) tunggu sampai selesai untuk melanjutkan`;
}
