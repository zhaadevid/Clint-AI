import { Conversation, UserPreferences } from "../types/chat";

const CONVERSATIONS_KEY = "claude_workspace_conversations_v1";
const PREFERENCES_KEY = "claude_workspace_preferences_v1";

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: "light",
  readingFont: "serif",
  customInstructions: "",
  userName: "Pengguna",
  defaultThinkingLevel: "high",
  defaultStyle: "normal",
  selectedModel: "gemini-3.5-flash-lite",
};

export function loadConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(CONVERSATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((conv: Conversation) => ({
      ...conv,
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
      // Ignore storage quota errors gracefully
    }
  }
}

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFERENCES_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    return { ...DEFAULT_PREFERENCES, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}
