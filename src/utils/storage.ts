import { Conversation, UserPreferences } from "../types/chat";

const CONVERSATIONS_KEY = "claude_workspace_conversations_v1";
const PREFERENCES_KEY = "claude_workspace_preferences_v1";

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
  selectedModel: "gemini",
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

export function loadConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(CONVERSATIONS_KEY);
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

export function saveConversations(conversations: Conversation[]): void {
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
    localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(sanitized));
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
      localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(compact));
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
        localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(textOnly));
      } catch {
        // Ignore storage quota errors gracefully
      }
    }
  }
}

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFERENCES_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<UserPreferences>) : {};
    const merged: UserPreferences = { ...DEFAULT_PREFERENCES, ...parsed };
    merged.callVoiceProvider = "voxcpm";
    const lowerModel = String(merged.selectedModel || "").toLowerCase();
    if (lowerModel.includes("meta") || lowerModel.includes("muse") || lowerModel.includes("llama")) {
      merged.selectedModel = "meta";
    } else if (lowerModel.includes("qwen")) {
      merged.selectedModel = "qwen";
    } else {
      merged.selectedModel = "gemini";
    }
    if (typeof merged.memoryEnabled !== "boolean") {
      merged.memoryEnabled = true;
    }
    if (
      typeof merged.memoryGroupId !== "string" ||
      !/^[a-zA-Z0-9_-]{4,64}$/.test(merged.memoryGroupId)
    ) {
      merged.memoryGroupId = createMemoryGroupId();
      savePreferences(merged);
    }
    return merged;
  } catch {
    const fallback: UserPreferences = {
      ...DEFAULT_PREFERENCES,
      memoryGroupId: createMemoryGroupId(),
    };
    savePreferences(fallback);
    return fallback;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}
