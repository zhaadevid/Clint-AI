import { Conversation, UserPreferences } from "../types/chat";

const CONVERSATIONS_KEY_PREFIX = "claude_workspace_conversations_v1";
const PREFERENCES_KEY_PREFIX = "claude_workspace_preferences_v1";
const PENDING_JOBS_KEY_PREFIX = "clint_pending_jobs_v1";

export function sanitizeAccountScope(accountUid?: string | null): string {
  const clean = typeof accountUid === "string" ? accountUid.trim() : "";
  if (!clean) return "guest";
  return `u_${clean.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 56)}`;
}

export function getDeterministicAccountMemoryGroupId(accountUid: string): string {
  const safe = accountUid.trim().replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 56);
  return `mem_u_${safe || "anon"}`;
}

function getScopedKey(prefix: string, accountUid?: string | null): string {
  return `${prefix}:${sanitizeAccountScope(accountUid)}`;
}

function createMemoryGroupId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return `mem_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
    }
  } catch {
    // Fallback below
  }
  return `mem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: "light",
  readingFont: "serif",
  customInstructions: "",
  userName: "Pengguna",
  defaultThinkingLevel: "minimal",
  defaultStyle: "normal",
  selectedModel: "qwen",
  memoryEnabled: true,
  memoryGroupId: "",
  callVoiceId: "gadis",
  callPace: "normal",
  callVoiceProvider: "voxcpm",
  callVoiceEngine: "auto",
  callMood: "auto",
  callCustomStyle: "",
  callCfgValue: 2.0,
  callDenoise: false,
};

export function isGeminiModelId(modelId: unknown): boolean {
  const lower = typeof modelId === "string" ? modelId.trim().toLowerCase() : "";
  return (
    lower === "gemini" ||
    lower.includes("gemini") ||
    lower.includes("helium") ||
    lower.includes("hydrogen")
  );
}

function normalizeSelectedModel(rawModel: unknown): string {
  const raw = typeof rawModel === "string" ? rawModel.trim() : "";
  const lower = raw.toLowerCase();
  if (
    lower === "gemini-helium" ||
    lower === "gemini-hydrogen" ||
    lower === "gemini-4-hydrogen" ||
    lower === "gemini-3.6-flash" ||
    lower === "gemini-3.5-flash" ||
    lower === "gemini-3.5-flash-lite" ||
    lower === "gemini"
  ) {
    return lower === "gemini-4-hydrogen" ? "gemini-hydrogen" : lower;
  }
  if (lower.includes("helium")) return "gemini-helium";
  if (lower.includes("hydrogen")) return "gemini-hydrogen";
  if (lower.includes("3.6")) return "gemini-3.6-flash";
  if (lower.includes("flash-lite")) return "gemini-3.5-flash-lite";
  if (lower.includes("flash")) return "gemini-3.5-flash";
  if (lower.includes("gemini")) return "gemini";
  if (lower.includes("meta") || lower.includes("muse") || lower.includes("llama")) {
    return "meta";
  }
  if (lower.includes("qwen")) {
    return "qwen";
  }
  return "qwen";
}

export function loadConversations(accountUid?: string | null): Conversation[] {
  try {
    const key = getScopedKey(CONVERSATIONS_KEY_PREFIX, accountUid);
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((conv: Conversation) => ({
      ...conv,
      mode: "task",
      messages: Array.isArray(conv.messages)
        ? conv.messages.map((m) => ({
            ...m,
            isStreaming: false,
          }))
        : [],
    }));
  } catch {
    return [];
  }
}

export function saveConversations(
  conversations: Conversation[],
  accountUid?: string | null
): void {
  const key = getScopedKey(CONVERSATIONS_KEY_PREFIX, accountUid);
  const sanitized = conversations.map((conv) => ({
    ...conv,
    messages: conv.messages.map((m) => ({
      ...m,
      isStreaming: false,
      attachments: m.attachments?.map((att) => ({
        ...att,
        previewUrl: undefined,
      })),
    })),
  }));

  try {
    localStorage.setItem(key, JSON.stringify(sanitized));
  } catch {
    try {
      const compact = sanitized.map((conv) => ({
        ...conv,
        messages: conv.messages.map((m) => ({
          ...m,
          attachments: m.attachments?.map((att) =>
            att.mimeType.startsWith("audio/") && att.data.length > 40000
              ? { ...att, data: "" }
              : att
          ),
          activities: m.activities?.map((act) => ({
            ...act,
            screenshot: undefined,
          })),
        })),
      }));
      localStorage.setItem(key, JSON.stringify(compact));
    } catch {
      // Tier-3 fallback: strip raw binary attachment payloads while keeping all text history
      try {
        const textOnly = sanitized.map((conv) => ({
          ...conv,
          messages: conv.messages.map((m) => ({
            ...m,
            attachments: m.attachments?.map((att) =>
              !att.isText && att.data.length > 0 ? { ...att, data: "" } : att
            ),
            activities: m.activities?.map((act) => ({
              ...act,
              screenshot: undefined,
            })),
          })),
        }));
        localStorage.setItem(key, JSON.stringify(textOnly));
      } catch {
        // Ignore storage quota errors gracefully
      }
    }
  }
}

export function loadPreferences(
  accountUid?: string | null,
  defaultDisplayName?: string | null
): UserPreferences {
  const cleanUid = typeof accountUid === "string" && accountUid.trim() ? accountUid.trim() : null;
  const key = getScopedKey(PREFERENCES_KEY_PREFIX, cleanUid);
  const guestRaw = !cleanUid ? localStorage.getItem(PREFERENCES_KEY_PREFIX) : null;
  try {
    const raw = localStorage.getItem(key) || guestRaw;
    const parsed = raw ? (JSON.parse(raw) as Partial<UserPreferences>) : {};
    const merged: UserPreferences = { ...DEFAULT_PREFERENCES, ...parsed };
    merged.callVoiceProvider = "voxcpm";
    merged.selectedModel = normalizeSelectedModel(merged.selectedModel);
    if (typeof merged.memoryEnabled !== "boolean") {
      merged.memoryEnabled = true;
    }
    if (cleanUid) {
      merged.memoryGroupId = getDeterministicAccountMemoryGroupId(cleanUid);
      if (
        defaultDisplayName &&
        defaultDisplayName.trim() &&
        (!merged.userName || merged.userName === "Pengguna")
      ) {
        merged.userName = defaultDisplayName.trim().slice(0, 60);
      }
    } else if (
      typeof merged.memoryGroupId !== "string" ||
      !/^[a-zA-Z0-9_-]{4,64}$/.test(merged.memoryGroupId)
    ) {
      merged.memoryGroupId = createMemoryGroupId();
    }
    savePreferences(merged, cleanUid);
    return merged;
  } catch {
    const fallback: UserPreferences = {
      ...DEFAULT_PREFERENCES,
      userName:
        cleanUid && defaultDisplayName && defaultDisplayName.trim()
          ? defaultDisplayName.trim().slice(0, 60)
          : DEFAULT_PREFERENCES.userName,
      memoryGroupId: cleanUid
        ? getDeterministicAccountMemoryGroupId(cleanUid)
        : createMemoryGroupId(),
    };
    savePreferences(fallback, cleanUid);
    return fallback;
  }
}

export function savePreferences(
  prefs: UserPreferences,
  accountUid?: string | null
): void {
  try {
    const key = getScopedKey(PREFERENCES_KEY_PREFIX, accountUid);
    localStorage.setItem(key, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

const PENDING_JOB_TTL_MS = 24 * 60 * 60 * 1000;

export interface PendingBackgroundJob {
  jobId?: string;
  convId: string;
  assistantMsgId: string;
  taskId?: string;
  mode: "chat" | "task";
  appType?: "Web App" | "Mobile App";
  startedAt: number;
}

export function loadPendingJobs(accountUid?: string | null): PendingBackgroundJob[] {
  try {
    const key = getScopedKey(PENDING_JOBS_KEY_PREFIX, accountUid);
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cutoff = Date.now() - PENDING_JOB_TTL_MS;
    const valid = parsed.filter(
      (item): item is PendingBackgroundJob =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof item.convId === "string" &&
        item.convId.trim().length > 0 &&
        typeof item.assistantMsgId === "string" &&
        item.assistantMsgId.trim().length > 0 &&
        typeof item.startedAt === "number" &&
        item.startedAt >= cutoff
    );
    if (valid.length !== parsed.length) {
      localStorage.setItem(key, JSON.stringify(valid));
    }
    return valid;
  } catch {
    return [];
  }
}

export function upsertPendingJob(
  job: PendingBackgroundJob,
  accountUid?: string | null
): void {
  try {
    const key = getScopedKey(PENDING_JOBS_KEY_PREFIX, accountUid);
    const existing = loadPendingJobs(accountUid).filter(
      (item) =>
        !(item.convId === job.convId && item.assistantMsgId === job.assistantMsgId)
    );
    existing.push(job);
    localStorage.setItem(key, JSON.stringify(existing.slice(-20)));
  } catch {
    // Ignore storage errors
  }
}

export function removePendingJob(
  convId: string,
  assistantMsgId?: string,
  accountUid?: string | null
): void {
  try {
    const key = getScopedKey(PENDING_JOBS_KEY_PREFIX, accountUid);
    const existing = loadPendingJobs(accountUid);
    const next = assistantMsgId
      ? existing.filter(
          (item) =>
            !(item.convId === convId && item.assistantMsgId === assistantMsgId)
        )
      : existing.filter((item) => item.convId !== convId);
    if (next.length === 0) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(next));
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearPendingJobs(accountUid?: string | null): void {
  try {
    const key = getScopedKey(PENDING_JOBS_KEY_PREFIX, accountUid);
    localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

