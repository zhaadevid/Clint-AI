export type ThinkingLevel = "minimal" | "low" | "medium" | "high";

export type WritingStyle = "normal" | "concise" | "formal" | "explanatory";

export type ReadingFont = "serif" | "sans";

export interface ModelOption {
  id: string;
  label: string;
  provider: "built-in" | "xkiro";
  ownedBy: string;
  vision: boolean;
  tools: boolean;
  reasoning: boolean;
  webSearch: boolean;
  featured: boolean;
  requiresKey: boolean;
  available: boolean;
  description: string;
}

export interface AttachmentItem {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  data: string; // base64 for binary/images/pdf/audio/video, or raw text for text/code files
  isText: boolean;
  previewUrl?: string;
}

export interface SearchSource {
  title: string;
  url: string;
}

export interface SearchActivity {
  id: string;
  kind: "search" | "scrape" | "devtools" | "graphiti" | "researcher";
  label: string;
  status: "running" | "done";
  sources?: SearchSource[];
  screenshot?: string;
  detail?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  thought?: string;
  thinkingDurationMs?: number;
  activities?: SearchActivity[];
  attachments?: AttachmentItem[];
  interactionId?: string;
  createdAt: number;
  isStreaming?: boolean;
  isError?: boolean;
  feedback?: "up" | "down" | null;
}

export interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
  thinkingLevel: ThinkingLevel;
  style: WritingStyle;
}

export interface ArtifactItem {
  id: string;
  title: string;
  language: string;
  code: string;
}

export interface UserPreferences {
  theme: "light" | "dark";
  readingFont: ReadingFont;
  customInstructions: string;
  userName: string;
  defaultThinkingLevel: ThinkingLevel;
  defaultStyle: WritingStyle;
  selectedModel: string;
}
