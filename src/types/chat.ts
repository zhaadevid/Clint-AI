export type ThinkingLevel = "minimal" | "low" | "medium" | "high";

export type WritingStyle = "normal" | "concise" | "formal" | "explanatory";

export type ReadingFont = "serif" | "sans";

export type WorkspaceMode = "chat" | "task";

export type PromptAppType = "Web App" | "Mobile App";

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
  locked?: boolean;
  description: string;
}

export interface SubscriptionStatus {
  isPremium: boolean;
  planId: string | null;
  activatedAt: number | null;
  expiresAt: number | null;
  remainingMs: number;
  maxContextTokens: number;
  geminiLocked: boolean;
  paymentGatewayConfigured: boolean;
}

export type BillingOrderStatus = "pending" | "success" | "expired" | "failed";

export interface BillingOrder {
  orderId: string;
  paymentMethod: "Qris";
  nominal: number;
  adminFee: number;
  totalAmount: number;
  status: BillingOrderStatus;
  providerTransactionId?: string;
  qrUrl?: string;
  qrisImage?: string;
  paymentUrl?: string;
  createdAt: number;
  paidAt?: number;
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
  kind:
    | "search"
    | "scrape"
    | "devtools"
    | "graphiti"
    | "researcher"
    | "skill"
    | "file"
    | "plugin"
    | "verify"
    | "plan";
  label: string;
  status: "running" | "done" | "error";
  queries?: string[];
  sources?: SearchSource[];
  screenshot?: string;
  detail?: string;
  toolName?: string;
  durationMs?: number;
}

export type TaskStepStatus =
  | "pending"
  | "in_progress"
  | "completed"
  | "failed"
  | "skipped";

export interface TaskPlanStep {
  id: string;
  title: string;
  description?: string;
  toolOrSkill?: string;
  status: TaskStepStatus;
  note?: string;
}

export interface TaskPlan {
  id: string;
  title: string;
  goal: string;
  estimatedComplexity?: "ringan" | "menengah" | "kompleks";
  steps: TaskPlanStep[];
  createdAt: number;
}

export interface ClarificationQuestion {
  id: string;
  question: string;
  options?: string[];
  allowCustom?: boolean;
}

export interface ClarificationRequest {
  id: string;
  title: string;
  context?: string;
  questions: ClarificationQuestion[];
  status: "waiting" | "answered" | "skipped";
  answers?: Record<string, string>;
}

export interface InstalledSkill {
  id: string;
  name: string;
  description: string;
  category: string;
  instructions?: string;
  installedAt: string;
  source: "catalog" | "self-authored" | "remote" | "user";
  sourceUrl?: string;
}

export interface WorkspaceFileInfo {
  path: string;
  size: number;
  language: string;
  updatedAt: string;
}

export interface VerificationCheck {
  name: string;
  passed: boolean;
  detail: string;
}

export interface VerificationResult {
  passed: boolean;
  summary: string;
  checks: VerificationCheck[];
  checkedAt: number;
}

export interface FinalTaskReport {
  title: string;
  summary: string;
  deliverables: string[];
  toolsUsed: string[];
  skillsUsed: string[];
  verificationPassed: boolean;
  verificationSummary: string;
  projectSlug?: string;
  projectUrl?: string;
  previewPath?: string;
  nextSteps?: string[];
}

export interface TaskExecutionData {
  taskId: string;
  phase:
    | "analyzing"
    | "clarifying"
    | "planning"
    | "executing"
    | "verifying"
    | "completed"
    | "rejected"
    | "error";
  plan?: TaskPlan;
  clarification?: ClarificationRequest;
  installedSkills?: InstalledSkill[];
  workspaceFiles?: WorkspaceFileInfo[];
  previewEntryPath?: string;
  projectSlug?: string;
  projectUrl?: string;
  previewPath?: string;
  appType?: PromptAppType;
  verification?: VerificationResult;
  finalReport?: FinalTaskReport;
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
  interactionModel?: string;
  createdAt: number;
  isStreaming?: boolean;
  isError?: boolean;
  streamError?: string;
  limitNotice?: {
    resetAt: number;
  };
  feedback?: "up" | "down" | null;
  taskData?: TaskExecutionData;
}

export interface Conversation {
  id: string;
  title: string;
  mode?: WorkspaceMode;
  appType?: PromptAppType;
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
  kind?: "code" | "web" | "mobile";
  taskId?: string;
  workspaceFiles?: WorkspaceFileInfo[];
  previewUrl?: string;
  siblingFiles?: Array<{
    name?: string;
    language: string;
    code: string;
  }>;
}

export type CallPace = "relaxed" | "normal" | "brisk";

export type CallEngine = "gemini-live" | "neural";

export type CallVoiceProvider = "voxcpm" | "fast";

export type CallMood =
  | "auto"
  | "natural"
  | "ceria"
  | "ngambek"
  | "marah"
  | "lembut";

export type CallVoiceEngine =
  | "auto"
  | "voxcpm"
  | "indextts2"
  | "chatterbox"
  | "fast";

export interface CallClonedVoice {
  cloneId: string;
  name: string;
  transcript: string;
  usePromptText: boolean;
}

export interface CallVoiceOption {
  id: string;
  name: string;
  gender: "female" | "male";
  tone: string;
  accent: string;
  sampleText: string;
  isNativeId?: boolean;
  isDynamic?: boolean;
  isAnime?: boolean;
}

export interface CallTranscriptEntry {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: number;
}

export interface UserPreferences {
  theme: "light" | "dark";
  readingFont: ReadingFont;
  customInstructions: string;
  userName: string;
  defaultThinkingLevel: ThinkingLevel;
  defaultStyle: WritingStyle;
  selectedModel: string;
  memoryEnabled: boolean;
  memoryGroupId: string;
  callVoiceId?: string;
  callPace?: CallPace;
  callVoiceProvider?: CallVoiceProvider;
  callVoiceEngine?: CallVoiceEngine;
  callMood?: CallMood;
  callCustomStyle?: string;
  callCfgValue?: number;
  callDenoise?: boolean;
}

export interface MemoryFactItem {
  id: string;
  fact: string;
  source: string;
  relation: string;
  target: string;
  validAt: string;
}

export interface MemoryEpisodeItem {
  id: string;
  name: string;
  preview: string;
  kind: "explicit" | "conversation";
  conversationId?: string;
  updatedAt: string;
}

export interface MemorySummaryResponse {
  stats: {
    facts: number;
    episodes: number;
  };
  facts: MemoryFactItem[];
  episodes: MemoryEpisodeItem[];
}

export type PluginId =
  | "google-drive"
  | "google-calendar"
  | "gmail"
  | "google-docs"
  | "google-sheets"
  | "youtube"
  | "google-forms"
  | "google-meet"
  | "google-maps"
  | "supabase"
  | "vercel";

export type PluginCategory = "@Productify" | "@Developer Tools";

export interface McpToolDescriptor {
  name: string;
  title: string;
  description: string;
  readOnly: boolean;
}

export interface McpPluginStatus {
  id: PluginId;
  name: string;
  mention: string;
  searchAliases: string[];
  category: PluginCategory;
  description: string;
  authType: "google-workspace" | "oauth3p";
  tokenHint: string;
  tokenDocsUrl: string;
  tools: McpToolDescriptor[];
  oauthConfigured: boolean;
  connected: boolean;
  accountLabel?: string;
  workspaceName?: string;
  authMethod?: "oauth" | "token";
  connectedAt?: string;
}

export interface McpConfirmationRequest {
  id: string;
  pluginId: PluginId;
  pluginName: string;
  toolName: string;
  title: string;
  description: string;
  args: Record<string, unknown>;
}

