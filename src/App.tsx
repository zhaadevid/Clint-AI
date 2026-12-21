import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { AudioLines } from "lucide-react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBars,
  faCloudArrowUp,
  faGlobe,
  faFlask,
  faMagnifyingGlassChart,
} from "@fortawesome/free-solid-svg-icons";
import {
  ArtifactItem,
  AttachmentItem,
  BillingOrder,
  CallPace,
  CallTranscriptEntry,
  ChatMessage,
  ClarificationRequest,
  Conversation,
  FinalTaskReport,
  InstalledSkill,
  McpConfirmationRequest,
  McpPluginStatus,
  ModelOption,
  PluginId,
  SearchActivity,
  SubscriptionStatus,
  TaskExecutionData,
  TaskPlan,
  TaskStepStatus,
  ThinkingLevel,
  UserPreferences,
  VerificationResult,
  WorkspaceFileInfo,
  WorkspaceMode,
  WritingStyle,
} from "./types/chat";
import {
  DEFAULT_PREFERENCES,
  clearPendingJobs,
  isPlanModelId,
  loadConversations,
  loadPendingJobs,
  loadPreferences,
  removePendingJob,
  sanitizeAccountScope,
  saveConversations,
  savePreferences,
  upsertPendingJob,
} from "./utils/storage";
import { Sidebar } from "./components/Sidebar";
import { Composer } from "./components/Composer";
import type { PromptAppType } from "./components/PromptAgentTextarea";
import { MessageList } from "./components/MessageList";
import { ArtifactPanel } from "./components/ArtifactPanel";
import { SettingsModal } from "./components/SettingsModal";
import { LiveCallModal } from "./components/LiveCallModal";
import { TaskBottomOverlay } from "./components/TaskBottomOverlay";
import { LandingPage } from "./components/LandingPage";
import { AuthPage } from "./components/AuthPage";
import {
  BillingCheckoutPage,
  type BillingCheckoutStep,
} from "./components/BillingCheckoutPage";
import { AstroidIcon, UpgradePlanPage } from "./components/UpgradePlanPage";
import {
  BlogDetailPage,
  BlogIndexPage,
  PrivacyPolicyPage,
  TermsOfServicePage,
} from "./components/PublicInfoPages";
import { findBlogPostBySlug } from "./data/blogPosts";
import { AgentIdePanel } from "./components/ide/AgentIdePanel";
import { PluginMarketplaceModal } from "./components/PluginMarketplaceModal";
import { McpConfirmationModal } from "./components/McpConfirmationModal";
import {
  apiFetch,
  consumeRedirectAuthResult,
  signOutUser,
  subscribeAuthState,
  syncAuthenticatedProfile,
  type AuthUserSummary,
} from "./lib/firebaseAuth";
import {
  getGoogleWorkspaceToken,
  signInGoogleWorkspace,
  signOutGoogleWorkspace,
  subscribeGoogleWorkspaceAuth,
} from "./lib/googleWorkspaceAuth";
import { isTrustedOAuthOrigin } from "./lib/oauthOrigin";
import type { AgentWorkflowPhase } from "./machines/ideMachine";
import { createUnlockedAudioContext, playSoftChime } from "./utils/callAudio";
import { resolveProjectLiveUrl } from "./utils/domains";
import {
  ContextUsageState,
  MAX_CONTEXT_TOKENS,
  applyContextTokenDelta,
  applyExternalLimitLock,
  estimateTokensFromText,
  formatLimitWaitMessage,
  getLimitResetTimestamp,
  isContextLimitReached,
  loadContextUsage,
  resetContextUsageIfExpired,
  saveContextUsage,
} from "./utils/contextLimit";
import { classifyPromptIntent } from "./utils/intentClassifier";
import {
  detectNewDistinctProjectBuild,
  isMobileWorkspaceFilePath,
} from "./utils/projectReset";
import { isMobileWorkspaceProject } from "./components/TaskAgentCards";

function normalizePathname(raw: string): string {
  const clean = (raw || "/").split("?")[0].split("#")[0];
  if (clean.length > 1 && clean.endsWith("/")) {
    return clean.replace(/\/+$/, "");
  }
  return clean || "/";
}

const TEXT_EXTENSIONS = new Set([
  "txt", "md", "mdx", "json", "jsonl", "csv", "tsv", "ts", "tsx", "js", "jsx",
  "mjs", "cjs", "py", "go", "rs", "java", "kt", "swift", "c", "cpp", "h", "hpp",
  "cs", "php", "rb", "sh", "bash", "zsh", "sql", "graphql", "prisma", "toml",
  "ini", "env", "conf", "cfg", "log", "html", "htm", "css", "scss", "sass",
  "less", "vue", "svelte", "astro", "xml", "svg", "yaml", "yml", "dockerfile",
  "makefile", "gitignore", "lock",
]);

const DEFAULT_SUBSCRIPTION: SubscriptionStatus = {
  isPremium: false,
  planId: null,
  activatedAt: null,
  expiresAt: null,
  remainingMs: 0,
  maxContextTokens: MAX_CONTEXT_TOKENS,
  geminiLocked: true,
  paymentGatewayConfigured: false,
};

const INITIAL_MODELS: ModelOption[] = [
  {
    id: "qwen",
    label: "Qwen",
    provider: "xkiro",
    ownedBy: "qwen",
    vision: true,
    tools: true,
    reasoning: true,
    webSearch: true,
    featured: true,
    requiresKey: false,
    available: true,
    locked: false,
    description: "Qwen",
  },
  {
    id: "gemini",
    label: "Gemini",
    provider: "built-in",
    ownedBy: "google",
    vision: true,
    tools: true,
    reasoning: true,
    webSearch: true,
    featured: true,
    requiresKey: false,
    available: true,
    locked: true,
    description: "Gemini",
  },
  {
    id: "meta",
    label: "Meta",
    provider: "xkiro",
    ownedBy: "meta",
    vision: true,
    tools: true,
    reasoning: true,
    webSearch: true,
    featured: true,
    requiresKey: false,
    available: true,
    locked: false,
    description: "Meta",
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    provider: "orcarouter",
    ownedBy: "deepseek",
    vision: false,
    tools: true,
    reasoning: true,
    webSearch: true,
    featured: true,
    requiresKey: false,
    available: true,
    locked: true,
    description: "DeepSeek",
  },
  {
    id: "glm",
    label: "GLM",
    provider: "orcarouter",
    ownedBy: "glm",
    vision: false,
    tools: true,
    reasoning: true,
    webSearch: true,
    featured: true,
    requiresKey: false,
    available: true,
    locked: true,
    description: "GLM",
  },
];

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 4 && hour < 11) return "Selamat pagi";
  if (hour >= 11 && hour < 15) return "Selamat siang";
  if (hour >= 15 && hour < 18) return "Selamat sore";
  return "Selamat malam";
}

const GENERIC_TITLE_RE =
  /^(?:percakapan\s+baru|sesi\s+baru|new\s+chat|(?:(?:halo|hai|hello|hi|hey|helo|allo|p|pp|tes|test|testing|cek|ping|pagi|siang|sore|malam|selamat\s+(?:pagi|siang|sore|malam)|ok|oke|okei|siap|sip|ya|iya|permisi|assalamualaikum|bro|min|kak|clinai|clint|claude)[\s!.,?]*){1,3})$/i;

function isGenericGreetingOrPlaceholder(text: string): boolean {
  const clean = (text || "").replace(/\s+/g, " ").trim();
  if (!clean) return true;
  return GENERIC_TITLE_RE.test(clean);
}

function makeInitialTitle(text: string, attachmentName?: string): string {
  const clean = (text || "").replace(/\s+/g, " ").trim();
  if (clean && !isGenericGreetingOrPlaceholder(clean)) {
    if (clean.length <= 42) return clean;
    const sliced = clean.slice(0, 42);
    const lastSpace = sliced.lastIndexOf(" ");
    return (lastSpace >= 18 ? sliced.slice(0, lastSpace) : sliced).trim();
  }
  const att = (attachmentName || "").trim();
  if (att) return att.slice(0, 42);
  return "Percakapan Baru";
}

function fileToBase64(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

async function looksLikeTextFile(file: File): Promise<boolean> {
  const slice = file.slice(0, 4096);
  const buf = new Uint8Array(await slice.arrayBuffer());
  if (buf.length === 0) return true;
  for (let i = 0; i < buf.length; i++) {
    if (buf[i] === 0) return false;
  }
  return true;
}

async function readAttachmentFile(file: File): Promise<AttachmentItem | null> {
  const lowerName = file.name.toLowerCase();
  const ext = lowerName.includes(".") ? lowerName.split(".").pop() || "" : lowerName;

  if (
    file.type.startsWith("image/") ||
    file.type === "application/pdf" ||
    file.type.startsWith("audio/") ||
    file.type.startsWith("video/")
  ) {
    const base64 = await fileToBase64(file);
    return {
      id: makeId(),
      name: file.name,
      mimeType: file.type,
      size: file.size,
      data: base64,
      isText: false,
    };
  }

  const isKnownText =
    file.type.startsWith("text/") ||
    file.type === "application/json" ||
    file.type === "application/javascript" ||
    file.type === "application/xml" ||
    TEXT_EXTENSIONS.has(ext);

  if (isKnownText || (await looksLikeTextFile(file))) {
    const text = await file.text();
    return {
      id: makeId(),
      name: file.name,
      mimeType: file.type || "text/plain",
      size: file.size,
      data: text.slice(0, 120000),
      isText: true,
    };
  }

  const base64 = await fileToBase64(file);
  return {
    id: makeId(),
    name: file.name,
    mimeType: file.type || "application/octet-stream",
    size: file.size,
    data: base64.slice(0, 40000),
    isText: false,
  };
}

const TASK_STARTER_PROMPTS = [
  {
    icon: faGlobe,
    label: "Bangun website multi-file",
    prompt:
      "Buatkan website portofolio studio arsitektur modern multi-file (index.html, styles.css, app.js) lengkap dengan galeri proyek interaktif, filter kategori, dan formulir kontak, lalu verifikasi hasilnya.",
  },
  {
    icon: faMagnifyingGlassChart,
    label: "Riset mendalam",
    prompt:
      "Lakukan riset mendalam mengenai tren arsitektur AI Agent otonom 2026 beserta perbandingan kerangka kerja utama dan susun laporan terstruktur dengan sitasi sumber.",
  },
  {
    icon: faFlask,
    label: "Kode & unit test",
    prompt:
      "Bangun modul TypeScript lengkap untuk rate limiter token-bucket dengan dukungan burst dan reset, tulis skrip pengujian otomatisnya, jalankan tes, dan verifikasi hasilnya.",
  },
];

const PAST_CHAT_STOPWORDS = new Set([
  "yang", "dan", "di", "ke", "dari", "ini", "itu", "untuk", "dengan", "pada",
  "adalah", "ada", "atau", "juga", "saya", "aku", "gue", "gw", "kamu", "anda",
  "kita", "kami", "ya", "tidak", "gak", "ga", "nggak", "apa", "apakah", "siapa",
  "kapan", "dimana", "kenapa", "bagaimana", "gimana", "bisa", "mau", "ingin",
  "sudah", "udah", "belum", "lagi", "kalau", "jika", "karena", "jadi", "tapi",
  "sama", "hanya", "cuma", "saja", "aja", "dong", "deh", "sih", "nih", "tolong",
  "coba", "halo", "hai", "hello", "hi", "oke", "ok", "tadi", "kemarin", "lalu",
  "sebelumnya", "chat", "obrolan", "percakapan", "ingat", "inget", "memori",
  "bahas", "bilang", "pernah", "tentang", "soal", "punya", "buat", "bikin",
  "the", "and", "for", "that", "this", "with", "from", "are", "was", "have",
  "not", "but", "what", "when", "where", "who", "why", "how", "can", "you",
  "your", "about", "just", "like", "know", "tell", "remember", "previous",
  "earlier", "last", "please", "did", "does",
]);

function formatHistoryMessageContent(m: ChatMessage): string {
  const base = (m.content || "").trim();
  if (m.role !== "assistant" || !m.taskData) return base;
  const extras: string[] = [];
  if (m.taskData.finalReport) {
    const r = m.taskData.finalReport;
    extras.push(
      `[Hasil Tugas: ${r.title}] ${r.summary}${
        r.deliverables?.length ? ` File: ${r.deliverables.join(", ")}.` : ""
      }`
    );
  } else if (m.taskData.plan?.title && !base) {
    extras.push(`[Rencana Tugas: ${m.taskData.plan.title}] ${m.taskData.plan.goal || ""}`);
  }
  if (m.taskData.clarification?.questions?.length && !base) {
    const qs = m.taskData.clarification.questions.map((q) => q.question).join("; ");
    extras.push(`[Klarifikasi diajukan: ${qs}]`);
  }
  return [base, ...extras].filter(Boolean).join("\n\n").trim();
}

function getValidPreviousInteractionId(
  priorHistory: ChatMessage[],
  selectedModel: string
): string | undefined {
  const meaningful = priorHistory.filter(
    (m) => !m.isError && (formatHistoryMessageContent(m).length > 0 || (m.attachments?.length ?? 0) > 0)
  );
  if (meaningful.length === 0) return undefined;
  const last = meaningful[meaningful.length - 1];
  if (
    last.role === "assistant" &&
    last.interactionId &&
    last.interactionModel === selectedModel &&
    last.content.trim().length > 0
  ) {
    return last.interactionId;
  }
  return undefined;
}

function buildPastChatsContext(
  allConversations: Conversation[],
  excludeConvId: string,
  queryText: string
): Array<{
  id: string;
  title: string;
  updatedAt: number;
  mode?: string;
  excerpt: string;
}> {
  const rawTokens = (queryText || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  const filtered = rawTokens.filter((t) => !PAST_CHAT_STOPWORDS.has(t));
  const tokens = Array.from(new Set(filtered.length > 0 ? filtered : rawTokens));

  const others = allConversations
    .filter(
      (c) =>
        c.id !== excludeConvId &&
        c.messages.some((m) => m.role === "user" && !m.isError && m.content.trim().length > 0)
    )
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

  if (others.length === 0) return [];

  const scoreText = (txt: string) => {
    if (tokens.length === 0) return 0;
    const lower = txt.toLowerCase();
    let hits = 0;
    for (const tok of tokens) {
      if (lower.includes(tok)) hits += tok.length >= 5 ? 1.25 : 1;
    }
    return hits / tokens.length;
  };

  const scored = others.map((conv, idx) => {
    const validMsgs = conv.messages
      .filter((m) => !m.isError)
      .map((m) => ({ role: m.role, text: formatHistoryMessageContent(m) }))
      .filter((m) => m.text.length > 0);
    const searchable = `${conv.title} ${validMsgs.map((m) => m.text).join(" ")}`;
    return {
      conv,
      validMsgs,
      match: scoreText(searchable),
      recencyIdx: idx,
    };
  });

  const explicitCrossChatRef =
    /\b(ingat|inget|kemarin|kemaren|sebelumnya|lalu|tadi\s+di\s+chat|chat\s+(lain|sebelumnya|kemarin|lama)|obrolan\s+(lain|sebelumnya)|percakapan\s+(lain|sebelumnya)|topik\s+lain|proyek\s+(tadi|kemarin|sebelumnya)|pernah\s+(saya|aku|ku|kita)\s+(bahas|bilang|tanya)|memori|preferensi\s+(saya|ku|aku))\b/i.test(
      queryText || ""
    );

  const picked: typeof scored = [];
  const seen = new Set<string>();
  const minMatch = explicitCrossChatRef ? 0.15 : 0.45;
  const maxMatched = explicitCrossChatRef ? 3 : 2;
  for (const item of [...scored].sort((a, b) => b.match - a.match || a.recencyIdx - b.recencyIdx)) {
    if (picked.length >= maxMatched) break;
    if (item.match >= minMatch) {
      picked.push(item);
      seen.add(item.conv.id);
    }
  }
  if (explicitCrossChatRef || !(queryText || "").trim()) {
    for (const item of scored) {
      if (picked.length >= 4) break;
      if (!seen.has(item.conv.id)) {
        picked.push(item);
        seen.add(item.conv.id);
      }
    }
  }

  let totalBudget = explicitCrossChatRef ? 2400 : 1200;
  const result: Array<{
    id: string;
    title: string;
    updatedAt: number;
    mode?: string;
    excerpt: string;
  }> = [];

  for (const { conv, validMsgs } of picked) {
    if (totalBudget < 140) break;
    const chosenIndices = new Set<number>();
    if (validMsgs.length > 0) chosenIndices.add(0);
    if (validMsgs.length > 1) chosenIndices.add(1);

    // Include best-matching mid-conversation exchange if query matches
    if (tokens.length > 0 && validMsgs.length > 4) {
      let bestIdx = -1;
      let bestScore = 0;
      for (let i = 2; i < validMsgs.length - 2; i++) {
        const s = scoreText(validMsgs[i].text);
        if (s > bestScore) {
          bestScore = s;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0 && bestScore > 0) {
        chosenIndices.add(bestIdx);
        if (bestIdx + 1 < validMsgs.length) chosenIndices.add(bestIdx + 1);
      }
    }

    if (validMsgs.length >= 2) chosenIndices.add(validMsgs.length - 2);
    if (validMsgs.length >= 1) chosenIndices.add(validMsgs.length - 1);

    const lines = Array.from(chosenIndices)
      .sort((a, b) => a - b)
      .map((i) => {
        const m = validMsgs[i];
        const label = m.role === "user" ? "Pengguna" : "Asisten";
        const snippet = m.text.replace(/\s+/g, " ").trim().slice(0, 220);
        return `${label}: ${snippet}`;
      });

    const excerpt = lines.join("\n").slice(0, Math.min(820, totalBudget));
    if (!excerpt) continue;
    totalBudget -= excerpt.length + 40;
    result.push({
      id: conv.id,
      title: (conv.title || "Percakapan sebelumnya").slice(0, 120),
      updatedAt: conv.updatedAt || conv.createdAt,
      mode: conv.mode,
      excerpt,
    });
  }

  return result;
}

export default function App() {
  const [preferences, setPreferences] = useState<UserPreferences>(() =>
    loadPreferences()
  );
  const [conversations, setConversations] = useState<Conversation[]>(() =>
    loadConversations()
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draftTaskId, setDraftTaskId] = useState<string>(() => makeId());
  const [draftMode, setDraftMode] = useState<WorkspaceMode>("task");
  const [draftAppType, setDraftAppType] = useState<PromptAppType>("Web App");
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1280 : true
  );
  const [isIdeOpen, setIsIdeOpen] = useState<boolean>(false);
  const [ideSyncSignal, setIdeSyncSignal] = useState<number>(0);
  const [ideResetSignal, setIdeResetSignal] = useState<number>(0);
  const [ideFileOpenRequest, setIdeFileOpenRequest] = useState<{
    path: string;
    seq: number;
  } | null>(null);
  const [idePreviewOpenRequest, setIdePreviewOpenRequest] = useState<{
    entryPath?: string;
    seq: number;
  } | null>(null);
  const [composerValue, setComposerValue] = useState("");
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [contextUsage, setContextUsage] = useState<ContextUsageState>(() =>
    loadContextUsage()
  );
  const contextUsageRef = useRef<ContextUsageState>(contextUsage);
  contextUsageRef.current = contextUsage;
  const [deepResearch, setDeepResearch] = useState(false);
  const [models, setModels] = useState<ModelOption[]>(INITIAL_MODELS);
  const [installedSkills, setInstalledSkills] = useState<InstalledSkill[]>([]);
  const [mcpPlugins, setMcpPlugins] = useState<McpPluginStatus[]>([]);
  const [isPluginModalOpen, setIsPluginModalOpen] = useState(false);
  const [isPluginsLoading, setIsPluginsLoading] = useState(false);
  const [pluginActionId, setPluginActionId] = useState<PluginId | null>(null);
  const [pluginModalError, setPluginModalError] = useState<string | null>(null);
  const [pendingMcpConfirmation, setPendingMcpConfirmation] = useState<{
    convId: string;
    confirmation: McpConfirmationRequest;
  } | null>(null);
  const [isConfirmingMcpAction, setIsConfirmingMcpAction] = useState(false);
  const oauthPopupRef = useRef<Window | null>(null);
  const [thinkingLevel] = useState<ThinkingLevel>("minimal");
  const style: WritingStyle = preferences.defaultStyle || "normal";
  const [streamingConvIds, setStreamingConvIds] = useState<
    Record<string, boolean>
  >({});
  const [activeArtifact, setActiveArtifact] = useState<ArtifactItem | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isCallOpen, setIsCallOpen] = useState(false);
  const [showLanding, setShowLanding] = useState<boolean>(() => {
    try {
      return typeof localStorage !== "undefined" && localStorage.getItem("clint_entered_workspace_v1") === "1"
        ? false
        : true;
    } catch {
      return true;
    }
  });
  const [authReady, setAuthReady] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [billingError, setBillingError] = useState<string | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionStatus>(
    DEFAULT_SUBSCRIPTION
  );
  const subscriptionRef = useRef<SubscriptionStatus>(subscription);
  subscriptionRef.current = subscription;
  const [billingView, setBillingView] = useState<{
    order: BillingOrder;
    step: BillingCheckoutStep;
  } | null>(null);
  const [showUpgradePage, setShowUpgradePage] = useState(false);
  const [liveStreamUsage, setLiveStreamUsage] = useState<{
    convId: string;
    inputTokens: number;
    outputTokens: number;
    reasoningTokens: number;
  } | null>(null);
  const [isStartingUpgrade, setIsStartingUpgrade] = useState(false);
  const pendingUpgradeAfterAuthRef = useRef(false);
  const isCreatingOrderRef = useRef(false);
  const [currentPath, setCurrentPath] = useState<string>(() =>
    typeof window !== "undefined" ? normalizePathname(window.location.pathname) : "/"
  );
  const [authUser, setAuthUser] = useState<AuthUserSummary | null>(null);
  const authUidRef = useRef<string | null>(null);
  authUidRef.current = authUser?.uid ?? null;
  const loadedAccountScopeRef = useRef<string>(sanitizeAccountScope(null));
  const [pendingLandingSend, setPendingLandingSend] = useState<{
    prompt: string;
    mode: WorkspaceMode;
    appType?: PromptAppType;
  } | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const callAudioCtxRef = useRef<AudioContext | null>(null);
  const activeStreamsRef = useRef<Map<string, AbortController>>(new Map());
  const activeJobIdsRef = useRef<Map<string, string>>(new Map());
  const reattachedJobKeysRef = useRef<Set<string>>(new Set());
  const userRenamedIdsRef = useRef<Set<string>>(new Set());
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const shouldAutoScrollRef = useRef(true);
  const keyboardTransitionUntilRef = useRef(0);
  const conversationsRef = useRef<Conversation[]>(conversations);
  conversationsRef.current = conversations;
  const preferencesRef = useRef<UserPreferences>(preferences);
  preferencesRef.current = preferences;

  const activeIdRef = useRef<string | null>(activeId);
  activeIdRef.current = activeId;
  const showAuthRef = useRef<boolean>(showAuth);
  showAuthRef.current = showAuth;

  const activeConversation =
    conversations.find((c) => c.id === activeId) || null;
  const hasIdeProject = useMemo(
    () =>
      Boolean(
        activeConversation?.messages.some(
          (m) => (m.taskData?.workspaceFiles?.length ?? 0) > 0
        )
      ),
    [activeConversation]
  );
  const activeMode: WorkspaceMode = "task";
  const activeAppType: PromptAppType = activeConversation?.appType ?? draftAppType;
  const isCurrentGenerating = Boolean(activeId && streamingConvIds[activeId]);
  const anyGenerating = Object.keys(streamingConvIds).length > 0;
  const maxContextTokens = subscription.maxContextTokens || MAX_CONTEXT_TOKENS;
  const isContextLimited = isContextLimitReached(
    contextUsage,
    Date.now(),
    maxContextTokens
  );

  const checkAndResetContextUsage = useCallback(() => {
    setContextUsage((prev) => {
      const next = resetContextUsageIfExpired(prev);
      if (next !== prev) {
        contextUsageRef.current = next;
        saveContextUsage(next, authUidRef.current);
      }
      return next;
    });
  }, []);

  const enforceContextLimitNotice = useCallback(
    (overrideResetAt?: number, userText?: string) => {
      const now = Date.now();
      const limitTokens =
        subscriptionRef.current.maxContextTokens || MAX_CONTEXT_TOKENS;
      let baseUsage = resetContextUsageIfExpired(contextUsageRef.current, now);
      if (typeof overrideResetAt === "number" && Number.isFinite(overrideResetAt)) {
        baseUsage = applyExternalLimitLock(baseUsage, overrideResetAt, now);
      } else if (isContextLimitReached(baseUsage, now, limitTokens)) {
        baseUsage = applyExternalLimitLock(
          baseUsage,
          getLimitResetTimestamp(baseUsage, now),
          now
        );
      }
      contextUsageRef.current = baseUsage;
      setContextUsage(baseUsage);
      saveContextUsage(baseUsage, authUidRef.current);

      const resetAt = getLimitResetTimestamp(baseUsage, now);
      const noticeText = formatLimitWaitMessage(Math.max(0, resetAt - now));
      const targetConvId = activeIdRef.current;

      if (!targetConvId) {
        const newConvId = draftTaskId || makeId();
        const noticeMsg: ChatMessage = {
          id: makeId(),
          role: "assistant",
          content: noticeText,
          createdAt: now,
          limitNotice: { resetAt },
        };
        const msgs: ChatMessage[] = [];
        if (userText && userText.trim()) {
          msgs.push({
            id: makeId(),
            role: "user",
            content: userText.trim(),
            createdAt: now - 1,
          });
        }
        msgs.push(noticeMsg);
        const newConv: Conversation = {
          id: newConvId,
          title: (userText || "Batas Pemakaian").trim().slice(0, 48),
          mode: "task",
          appType: draftAppType,
          messages: msgs,
          createdAt: now,
          updatedAt: now,
          thinkingLevel: preferencesRef.current.defaultThinkingLevel || "minimal",
          style: preferencesRef.current.defaultStyle || "normal",
        };
        setConversations((prev) => [newConv, ...prev]);
        setActiveId(newConvId);
        return;
      }

      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== targetConvId) return c;
          const last = c.messages[c.messages.length - 1];
          // Avoid stacking duplicate limit bubbles when user spams Send
          if (last && last.role === "assistant" && last.limitNotice) {
            return {
              ...c,
              updatedAt: now,
              messages: c.messages.map((m, idx) =>
                idx === c.messages.length - 1
                  ? {
                      ...m,
                      content: noticeText,
                      limitNotice: { resetAt },
                    }
                  : m
              ),
            };
          }
          const noticeMsg: ChatMessage = {
            id: makeId(),
            role: "assistant",
            content: noticeText,
            createdAt: now,
            limitNotice: { resetAt },
          };
          return {
            ...c,
            updatedAt: now,
            messages: [...c.messages, noticeMsg],
          };
        })
      );
    },
    [draftAppType, draftTaskId]
  );

  const recordTurnContextTokens = useCallback(
    (delta: {
      inputTokens?: number;
      outputTokens?: number;
      reasoningTokens?: number;
      cachedInputTokens?: number;
    }) => {
      const limitTokens =
        subscriptionRef.current.maxContextTokens || MAX_CONTEXT_TOKENS;
      const now = Date.now();
      const next = applyContextTokenDelta(
        contextUsageRef.current,
        delta,
        now,
        limitTokens
      );
      contextUsageRef.current = next;
      setContextUsage(next);
      saveContextUsage(next, authUidRef.current);
      if (isContextLimitReached(next, now, limitTokens)) {
        enforceContextLimitNotice(getLimitResetTimestamp(next));
      }
    },
    [enforceContextLimitNotice]
  );

  useEffect(() => {
    checkAndResetContextUsage();
    const timer = window.setInterval(checkAndResetContextUsage, 30_000);
    return () => window.clearInterval(timer);
  }, [checkAndResetContextUsage]);

  useEffect(() => {
    let active = true;
    const markWorkspaceEntered = () => {
      try {
        localStorage.setItem("clint_entered_workspace_v1", "1");
      } catch {
        // ignore storage restrictions
      }
    };

    void consumeRedirectAuthResult().then((redirectRes) => {
      if (!active) return;
      if (redirectRes.user) {
        markWorkspaceEntered();
        setAuthUser(redirectRes.user);
        setAuthReady(true);
        setAuthError(null);
        setShowAuth(false);
        setShowLanding(false);
        void syncAuthenticatedProfile().catch(() => undefined);
      } else if (redirectRes.error && redirectRes.hadPendingRedirect) {
        setAuthError(redirectRes.error);
        setShowAuth(true);
      }
    });

    const unsub = subscribeAuthState((user, ready) => {
      if (!active) return;
      setAuthUser(user);
      if (ready) setAuthReady(true);
      if (user) {
        markWorkspaceEntered();
        setAuthError(null);
        setShowLanding(false);
        setShowAuth(false);
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    const nextUid = authUser?.uid ?? null;
    const nextScope = sanitizeAccountScope(nextUid);
    if (loadedAccountScopeRef.current === nextScope) return;

    for (const ctrl of activeStreamsRef.current.values()) {
      ctrl.abort();
    }
    activeStreamsRef.current.clear();
    activeJobIdsRef.current.clear();
    reattachedJobKeysRef.current.clear();
    userRenamedIdsRef.current.clear();

    const nextPrefs = loadPreferences(nextUid, authUser?.displayName);
    const nextConvs = loadConversations(nextUid);
    const nextUsage = resetContextUsageIfExpired(
      loadContextUsage(Date.now(), nextUid)
    );

    loadedAccountScopeRef.current = nextScope;
    preferencesRef.current = nextPrefs;
    conversationsRef.current = nextConvs;
    contextUsageRef.current = nextUsage;

    setStreamingConvIds({});
    setActiveId(null);
    setDraftTaskId(makeId());
    setActiveArtifact(null);
    setIsIdeOpen(false);
    setIdeResetSignal((n) => n + 1);
    setComposerValue("");
    setAttachments([]);
    setPendingMcpConfirmation(null);
    setInstalledSkills([]);
    setMcpPlugins([]);
    setSubscription(DEFAULT_SUBSCRIPTION);
    subscriptionRef.current = DEFAULT_SUBSCRIPTION;
    setBillingView(null);
    setShowUpgradePage(false);
    setBillingError(null);
    setPreferences(nextPrefs);
    setConversations(nextConvs);
    setContextUsage(nextUsage);
  }, [authUser?.uid, authUser?.displayName]);

  const applySubscriptionSnapshot = useCallback(
    (nextSub: SubscriptionStatus) => {
      subscriptionRef.current = nextSub;
      setSubscription(nextSub);
      if (nextSub.geminiLocked && isPlanModelId(preferencesRef.current.selectedModel)) {
        setPreferences((prev) => ({ ...prev, selectedModel: "qwen" }));
      }
    },
    []
  );

  const refreshModelsAndSubscription = useCallback(async () => {
    try {
      const res = await apiFetch("/api/models");
      if (!res.ok) return;
      const data = (await res.json()) as {
        defaultModelId?: string;
        models?: ModelOption[];
        subscription?: SubscriptionStatus;
      };
      if (data.subscription) {
        applySubscriptionSnapshot(data.subscription);
      }
      if (data.models?.length) {
        setModels(data.models);
        setPreferences((prev) => {
          const lockedOut =
            data.subscription?.geminiLocked && isPlanModelId(prev.selectedModel);
          const exists = data.models!.some((m) => m.id === prev.selectedModel);
          if ((lockedOut || !exists) && data.defaultModelId) {
            return { ...prev, selectedModel: data.defaultModelId };
          }
          return prev;
        });
      }
    } catch {
      // Ignore network fetch errors on startup
    }
  }, [applySubscriptionSnapshot]);

  const handleStartUpgrade = useCallback(async () => {
    setBillingError(null);
    if (!authUidRef.current) {
      pendingUpgradeAfterAuthRef.current = true;
      setShowAuth(true);
      return;
    }
    if (isCreatingOrderRef.current) return;
    isCreatingOrderRef.current = true;
    setIsStartingUpgrade(true);
    try {
      const res = await apiFetch("/api/billing/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = (await res.json().catch(() => ({}))) as {
        order?: BillingOrder;
        error?: string;
      };
      if (res.status === 401) {
        pendingUpgradeAfterAuthRef.current = true;
        setShowAuth(true);
        return;
      }
      if (!res.ok || !data.order) {
        throw new Error(
          data.error || `Gagal membuat pesanan pembayaran (HTTP ${res.status}).`
        );
      }
      setShowUpgradePage(false);
      setBillingView({ order: data.order, step: "confirm" });
    } catch (err) {
      setBillingError(
        err instanceof Error
          ? err.message
          : "Gagal memulai pembayaran langganan."
      );
    } finally {
      isCreatingOrderRef.current = false;
      setIsStartingUpgrade(false);
    }
  }, []);

  useEffect(() => {
    void refreshModelsAndSubscription();
  }, [authUser?.uid, refreshModelsAndSubscription]);

  useEffect(() => {
    if (authUser && pendingUpgradeAfterAuthRef.current) {
      pendingUpgradeAfterAuthRef.current = false;
      void handleStartUpgrade();
    }
  }, [authUser, handleStartUpgrade]);

  // Auto re-lock Gemini and revert context limit to 1M the moment subscription expires
  useEffect(() => {
    if (!subscription.isPremium || !subscription.expiresAt) return;
    const msLeft = subscription.expiresAt - Date.now();
    if (msLeft <= 0) {
      applySubscriptionSnapshot(DEFAULT_SUBSCRIPTION);
      void refreshModelsAndSubscription();
      return;
    }
    const checkTimer = window.setInterval(() => {
      if (subscription.expiresAt && Date.now() >= subscription.expiresAt) {
        applySubscriptionSnapshot({
          ...subscription,
          isPremium: false,
          geminiLocked: true,
          maxContextTokens: MAX_CONTEXT_TOKENS,
          remainingMs: 0,
        });
        void refreshModelsAndSubscription();
      }
    }, Math.min(30_000, Math.max(1000, msLeft)));
    return () => window.clearInterval(checkTimer);
  }, [
    subscription,
    applySubscriptionSnapshot,
    refreshModelsAndSubscription,
  ]);

  useEffect(() => {
    if (!authUser?.uid) {
      setInstalledSkills([]);
      return;
    }
    let active = true;
    apiFetch("/api/skills")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { installed?: InstalledSkill[] } | null) => {
        if (active && Array.isArray(data?.installed)) {
          setInstalledSkills(data.installed);
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [authUser?.uid]);

  const refreshMcpPlugins = useCallback(
    async (explicitGoogleToken?: string | null) => {
      if (!authUser) {
        setIsPluginsLoading(false);
        return;
      }
      setIsPluginsLoading(true);
      try {
        const token =
          explicitGoogleToken !== undefined
            ? explicitGoogleToken
            : getGoogleWorkspaceToken();
        const headers: Record<string, string> = {};
        if (token) {
          headers["X-Google-Access-Token"] = token;
        }
        const res = await apiFetch("/api/mcp/plugins", { headers });
        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          if (res.status === 401) {
            setPluginModalError("Sesi login belum aktif atau kedaluwarsa. Muat ulang halaman atau masuk kembali.");
          } else {
            setPluginModalError(errData.error || `Gagal memuat daftar plugin (HTTP ${res.status}).`);
          }
          return;
        }
        const data = (await res.json()) as {
          plugins?: McpPluginStatus[];
        };
        if (Array.isArray(data.plugins)) {
          setMcpPlugins(data.plugins);
          setPluginModalError(null);
        }
      } catch (err) {
        setPluginModalError(
          err instanceof Error ? err.message : "Gagal terhubung ke server plugin."
        );
      } finally {
        setIsPluginsLoading(false);
      }
    },
    [authUser]
  );

  useEffect(() => {
    if (!authUser) return;
    void refreshMcpPlugins();
    const unsub = subscribeGoogleWorkspaceAuth(() => {
      void refreshMcpPlugins();
    });
    return () => unsub();
  }, [authUser, refreshMcpPlugins]);

  useEffect(() => {
    if (isPluginModalOpen && authUser) {
      void refreshMcpPlugins();
    }
  }, [isPluginModalOpen, authUser, refreshMcpPlugins]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const oauthConnected = params.get("oauth_connected");
    const oauthError = params.get("oauth_error");
    if (!oauthConnected && !oauthError) return;
    params.delete("oauth_connected");
    params.delete("oauth_error");
    params.delete("oauth_provider");
    const nextSearch = params.toString();
    const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
    window.history.replaceState({}, "", nextUrl);
    if (oauthError) {
      setPluginModalError(oauthError);
    }
    if (authUser) {
      void refreshMcpPlugins();
    }
  }, [authUser, refreshMcpPlugins]);

  const handleConnectGoogleWorkspace = useCallback(async () => {
    setPluginModalError(null);
    setPluginActionId("google-drive");
    try {
      const { accessToken } = await signInGoogleWorkspace();
      await refreshMcpPlugins(accessToken);
    } catch (err) {
      setPluginModalError(
        err instanceof Error
          ? err.message
          : "Gagal menghubungkan Google Workspace."
      );
    } finally {
      setPluginActionId(null);
    }
  }, [refreshMcpPlugins]);

  const handleDisconnectGoogleWorkspace = useCallback(async () => {
    setPluginModalError(null);
    setPluginActionId("google-drive");
    try {
      await signOutGoogleWorkspace();
      await refreshMcpPlugins(null);
    } finally {
      setPluginActionId(null);
    }
  }, [refreshMcpPlugins]);

  const handleConnectThirdPartyOAuth = useCallback(
    async (pluginId: PluginId) => {
      setPluginModalError(null);
      setPluginActionId(pluginId);
      try {
        const res = await apiFetch(
          `/api/mcp/oauth/url/${encodeURIComponent(pluginId)}`
        );
        const data = (await res.json().catch(() => ({}))) as {
          url?: string;
          error?: string;
        };
        if (!res.ok || !data.url) {
          throw new Error(
            data.error || `Gagal menyiapkan URL OAuth untuk ${pluginId}.`
          );
        }

        const popup = window.open(
          data.url,
          `clint_oauth_${pluginId}`,
          "width=560,height=700,resizable=yes,scrollbars=yes"
        );
        if (!popup) {
          throw new Error(
            "Popup diblokir browser. Izinkan jendela popup untuk menghubungkan akun."
          );
        }
        oauthPopupRef.current = popup;

        await new Promise<void>((resolve, reject) => {
          let settled = false;
          const cleanup = () => {
            window.removeEventListener("message", onMessage);
            window.clearInterval(pollTimer);
            oauthPopupRef.current = null;
          };
          const onMessage = (event: MessageEvent) => {
            if (!isTrustedOAuthOrigin(event.origin)) return;
            if (oauthPopupRef.current && event.source !== oauthPopupRef.current) {
              return;
            }
            const payload = event.data as
              | { type?: string; error?: string }
              | undefined;
            if (!payload || typeof payload.type !== "string") return;
            if (payload.type === "OAUTH_AUTH_SUCCESS") {
              settled = true;
              cleanup();
              resolve();
            } else if (payload.type === "OAUTH_AUTH_ERROR") {
              settled = true;
              cleanup();
              reject(
                new Error(
                  payload.error || "Otorisasi OAuth gagal atau dibatalkan."
                )
              );
            }
          };
          const pollTimer = window.setInterval(() => {
            if (popup.closed && !settled) {
              settled = true;
              cleanup();
              resolve();
            }
          }, 500);
          window.addEventListener("message", onMessage);
        });

        await refreshMcpPlugins();
      } catch (err) {
        setPluginModalError(
          err instanceof Error ? err.message : "Koneksi OAuth gagal."
        );
      } finally {
        setPluginActionId(null);
      }
    },
    [refreshMcpPlugins]
  );

  const handleConnectPluginToken = useCallback(
    async (pluginId: PluginId, accessToken: string): Promise<boolean> => {
      setPluginModalError(null);
      setPluginActionId(pluginId);
      try {
        const res = await apiFetch(
          `/api/mcp/plugins/${encodeURIComponent(pluginId)}/connect`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ accessToken }),
          }
        );
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          throw new Error(
            data.error || `Gagal menghubungkan ${pluginId}.`
          );
        }
        await refreshMcpPlugins();
        return true;
      } catch (err) {
        setPluginModalError(
          err instanceof Error
            ? err.message
            : `Gagal menghubungkan ${pluginId}.`
        );
        return false;
      } finally {
        setPluginActionId(null);
      }
    },
    [refreshMcpPlugins]
  );

  const handleDisconnectPlugin = useCallback(
    async (pluginId: PluginId) => {
      setPluginModalError(null);
      setPluginActionId(pluginId);
      try {
        await apiFetch(
          `/api/mcp/plugins/${encodeURIComponent(pluginId)}/disconnect`,
          { method: "POST" }
        );
        await refreshMcpPlugins();
      } finally {
        setPluginActionId(null);
      }
    },
    [refreshMcpPlugins]
  );

  const handleInsertPluginMention = useCallback((mention: string) => {
    setIsPluginModalOpen(false);
    setComposerValue((prev) => {
      const trimmed = prev.trimEnd();
      return trimmed ? `${trimmed} ${mention} ` : `${mention} `;
    });
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    const uid = authUser?.uid ?? null;
    if (loadedAccountScopeRef.current !== sanitizeAccountScope(uid)) return;
    savePreferences(preferences, uid);
  }, [preferences, authUser?.uid]);

  useEffect(() => {
    const uidSnapshot = authUser?.uid ?? null;
    const scopeSnapshot = sanitizeAccountScope(uidSnapshot);
    if (loadedAccountScopeRef.current !== scopeSnapshot) return;
    const timer = window.setTimeout(() => {
      if (loadedAccountScopeRef.current !== scopeSnapshot) return;
      saveConversations(conversations, uidSnapshot);
    }, anyGenerating ? 500 : 120);
    return () => window.clearTimeout(timer);
  }, [conversations, anyGenerating, authUser?.uid]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const root = document.documentElement;
    const vv = window.visualViewport;
    let baselineH = vv ? vv.height : window.innerHeight;
    let lastWidth = vv ? vv.width : window.innerWidth;
    let wasKeyboardOpen = false;
    let rafId = 0;

    const syncViewport = () => {
      const layoutH = window.innerHeight || document.documentElement.clientHeight || 0;
      const visibleH = vv ? vv.height : layoutH;
      const visibleW = vv ? vv.width : window.innerWidth;
      const offsetTop = vv ? Math.max(0, vv.offsetTop) : 0;

      if (Math.abs(visibleW - lastWidth) > 40) {
        baselineH = visibleH;
        lastWidth = visibleW;
      }

      const activeEl = document.activeElement;
      const isTextInputFocused =
        activeEl instanceof HTMLTextAreaElement ||
        (activeEl instanceof HTMLInputElement &&
          ![
            "button",
            "checkbox",
            "radio",
            "file",
            "submit",
            "reset",
            "range",
            "color",
          ].includes(activeEl.type)) ||
        (activeEl instanceof HTMLElement && activeEl.isContentEditable);

      if (visibleH > baselineH || (!isTextInputFocused && visibleH >= baselineH - 24)) {
        baselineH = visibleH;
      }

      const isCompactViewport =
        window.innerWidth < 768 ||
        window.matchMedia("(max-width: 1024px) and (pointer: coarse)").matches;
      const heightDiff = Math.max(0, layoutH - visibleH);
      const shrunkFromBaseline = Math.max(0, baselineH - visibleH);
      const keyboardOpen =
        isCompactViewport &&
        (heightDiff > 100 || (isTextInputFocused && shrunkFromBaseline > 100));

      root.style.setProperty("--app-vv-height", `${Math.round(visibleH)}px`);
      root.style.setProperty("--app-vv-top", `${Math.round(offsetTop)}px`);
      root.classList.toggle("keyboard-open", keyboardOpen);

      if (keyboardOpen && !wasKeyboardOpen) {
        const keepAtBottom = shouldAutoScrollRef.current;
        keyboardTransitionUntilRef.current = Date.now() + 280;
        if (window.scrollY !== 0 || window.scrollX !== 0) {
          window.scrollTo(0, 0);
        }
        window.requestAnimationFrame(() => {
          const scroller = scrollContainerRef.current;
          if (scroller && keepAtBottom) {
            scroller.scrollTop = scroller.scrollHeight;
            shouldAutoScrollRef.current = true;
          }
        });
      }
      wasKeyboardOpen = keyboardOpen;
    };

    const scheduleSync = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(syncViewport);
    };

    syncViewport();
    window.addEventListener("resize", scheduleSync);
    window.addEventListener("orientationchange", scheduleSync);
    document.addEventListener("focusin", scheduleSync);
    document.addEventListener("focusout", scheduleSync);
    if (vv) {
      vv.addEventListener("resize", scheduleSync);
      vv.addEventListener("scroll", scheduleSync);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", scheduleSync);
      window.removeEventListener("orientationchange", scheduleSync);
      document.removeEventListener("focusin", scheduleSync);
      document.removeEventListener("focusout", scheduleSync);
      if (vv) {
        vv.removeEventListener("resize", scheduleSync);
        vv.removeEventListener("scroll", scheduleSync);
      }
      root.classList.remove("keyboard-open");
      root.style.removeProperty("--app-vv-height");
      root.style.removeProperty("--app-vv-top");
    };
  }, []);

  useEffect(() => {
    shouldAutoScrollRef.current = true;
    const el = scrollContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [activeId]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (shouldAutoScrollRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [activeConversation?.messages]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const contentNode = el.firstElementChild;
    if (!contentNode) return;
    const observer = new ResizeObserver(() => {
      if (shouldAutoScrollRef.current) {
        el.scrollTop = el.scrollHeight;
      }
    });
    observer.observe(contentNode);
    return () => observer.disconnect();
  }, [activeId, activeConversation?.id]);

  const handleScroll = () => {
    if (Date.now() < keyboardTransitionUntilRef.current) return;
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    shouldAutoScrollRef.current = distanceFromBottom < 120;
  };

  const handleAddAttachments = useCallback(async (files: FileList | File[]) => {
    const list = Array.from(files);
    const parsed = await Promise.all(list.map(readAttachmentFile));
    const valid = parsed.filter((item): item is AttachmentItem => item !== null);
    if (valid.length > 0) {
      setAttachments((prev) => [...prev, ...valid].slice(0, 6));
    }
  }, []);

  const handleChangeMode = (_nextMode: WorkspaceMode) => {
    setDraftMode("task");
    if (activeId) {
      setConversations((prev) =>
        prev.map((c) => (c.id === activeId ? { ...c, mode: "task" } : c))
      );
    }
  };

  const handleChangeAppType = (nextAppType: PromptAppType) => {
    setDraftAppType(nextAppType);
    if (activeId) {
      setConversations((prev) =>
        prev.map((c) => (c.id === activeId ? { ...c, appType: nextAppType } : c))
      );
    }
  };

  const handleNewChat = () => {
    setActiveId(null);
    setDraftTaskId(makeId());
    setActiveArtifact(null);
    setIsIdeOpen(false);
    setComposerValue("");
    setAttachments([]);
  };

  const handleSelectConversation = (id: string) => {
    setActiveId(id);
    setActiveArtifact(null);
    setDraftMode("task");
    const target = conversationsRef.current.find((c) => c.id === id);
    const targetFiles = (() => {
      for (let i = (target?.messages.length || 0) - 1; i >= 0; i--) {
        const wf = target?.messages[i]?.taskData?.workspaceFiles;
        if (wf && wf.length > 0) return wf;
      }
      return [] as WorkspaceFileInfo[];
    })();
    const targetHasProject = targetFiles.length > 0;
    const isDesktop =
      typeof window !== "undefined" ? window.innerWidth >= 1024 : false;
    setIsIdeOpen(targetHasProject && isDesktop);
  };

  const cancelServerJobForConv = useCallback((convId: string) => {
    const uid = authUidRef.current;
    const knownJobId =
      activeJobIdsRef.current.get(convId) ||
      loadPendingJobs(uid).find((j) => j.convId === convId)?.jobId;
    activeJobIdsRef.current.delete(convId);
    removePendingJob(convId, undefined, uid);
    if (knownJobId) {
      apiFetch(`/api/jobs/${encodeURIComponent(knownJobId)}/cancel`, {
        method: "POST",
        keepalive: true,
      }).catch(() => undefined);
    }
  }, []);

  const handleDeleteConversation = (id: string) => {
    activeStreamsRef.current.get(id)?.abort();
    activeStreamsRef.current.delete(id);
    cancelServerJobForConv(id);
    userRenamedIdsRef.current.delete(id);
    setStreamingConvIds((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (preferencesRef.current.memoryGroupId) {
      apiFetch(`/api/memory/conversation/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { "X-Memory-Group": preferencesRef.current.memoryGroupId },
      }).catch(() => undefined);
    }
    if (activeId === id) {
      setActiveId(null);
      setActiveArtifact(null);
      setIsIdeOpen(false);
    }
  };

  const handleClearAllChats = () => {
    const uid = authUidRef.current;
    for (const [convId, ctrl] of activeStreamsRef.current.entries()) {
      ctrl.abort();
      cancelServerJobForConv(convId);
    }
    for (const pending of loadPendingJobs(uid)) {
      if (pending.jobId) {
        apiFetch(`/api/jobs/${encodeURIComponent(pending.jobId)}/cancel`, {
          method: "POST",
          keepalive: true,
        }).catch(() => undefined);
      }
    }
    activeStreamsRef.current.clear();
    activeJobIdsRef.current.clear();
    clearPendingJobs(uid);
    userRenamedIdsRef.current.clear();
    setStreamingConvIds({});
    setConversations([]);
    setActiveId(null);
    setActiveArtifact(null);
    setIsIdeOpen(false);
    saveConversations([], uid);
  };

  const handleResetPreferences = () => {
    setPreferences((prev) => ({
      ...DEFAULT_PREFERENCES,
      memoryGroupId: prev.memoryGroupId,
    }));
  };

  const handleRenameConversation = (id: string, title: string) => {
    const clean = title.replace(/\s+/g, " ").trim();
    if (!clean) return;
    userRenamedIdsRef.current.add(id);
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title: clean } : c))
    );
    if (preferencesRef.current.memoryGroupId) {
      apiFetch(`/api/memory/conversation/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-Memory-Group": preferencesRef.current.memoryGroupId,
        },
        body: JSON.stringify({ title: clean }),
      }).catch(() => undefined);
    }
  };

  const stripStaleProjectMeta = (msgs: ChatMessage[]): ChatMessage[] =>
    msgs.map((m) => {
      if (!m.taskData) return m;
      return {
        ...m,
        taskData: {
          ...m.taskData,
          workspaceFiles: undefined,
          previewEntryPath: undefined,
          projectSlug: undefined,
          projectUrl: undefined,
          previewPath: undefined,
          finalReport: m.taskData.finalReport
            ? {
                ...m.taskData.finalReport,
                projectSlug: undefined,
                projectUrl: undefined,
                previewPath: undefined,
              }
            : undefined,
        },
      };
    });

  const getLatestWorkspacePaths = (msgs: ChatMessage[] | undefined): string[] => {
    if (!msgs || msgs.length === 0) return [];
    for (let i = msgs.length - 1; i >= 0; i--) {
      const wf = msgs[i]?.taskData?.workspaceFiles;
      if (wf && wf.length > 0) return wf.map((f) => f.path);
    }
    return [];
  };

  const finalizeRunningActivities = (
    activities: SearchActivity[] | undefined,
    nextStatus: "done" | "error"
  ): SearchActivity[] | undefined => {
    if (!activities || activities.length === 0) return activities;
    if (!activities.some((a) => a.status === "running")) return activities;
    return activities.map((a) =>
      a.status === "running" ? { ...a, status: nextStatus } : a
    );
  };

  const consumeJobSseResponse = async (params: {
    response: Response;
    controller: AbortController;
    convId: string;
    taskId?: string;
    mode: WorkspaceMode;
    resolvedAppType: PromptAppType;
    assistantMsgId: string;
    effectiveModel: string;
    userText?: string;
    serializedHistory?: Array<{ role: string; content: string; attachments?: unknown[] }>;
    userAttachments?: AttachmentItem[];
    isReplay?: boolean;
  }): Promise<string> => {
    const {
      response,
      controller,
      convId,
      taskId,
      mode,
      resolvedAppType,
      assistantMsgId,
      effectiveModel,
      userText = "",
      serializedHistory = [],
      userAttachments = [],
      isReplay = false,
    } = params;

    let collectedAssistantText = "";
    let collectedThoughtText = "";
    let pendingText = "";
    let pendingThought = "";
    let flushTimer: number | null = null;
    let settledCleanly = false;

    const baseInputTokens =
      !isReplay && userText
        ? estimateTokensFromText(userText) +
          serializedHistory.reduce(
            (sum, msg) => sum + estimateTokensFromText(msg.content),
            0
          ) +
          userAttachments.reduce(
            (sum, att) =>
              sum + (att.isText && att.data ? estimateTokensFromText(att.data) : 256),
            0
          )
        : 0;

    if (!isReplay && baseInputTokens > 0) {
      setLiveStreamUsage({
        convId,
        inputTokens: baseInputTokens,
        outputTokens: 0,
        reasoningTokens: 0,
      });
    }

    const updateTaskData = (
      updater: (prev: TaskExecutionData) => TaskExecutionData,
      markVisible = true
    ) => {
      if (markVisible) {
        receivedAnyTextOrTaskUi = true;
      }
      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                updatedAt: Date.now(),
                messages: c.messages.map((m) => {
                  if (m.id !== assistantMsgId) return m;
                  const base: TaskExecutionData = m.taskData || {
                    taskId: taskId || convId,
                    phase: "analyzing",
                  };
                  return {
                    ...m,
                    taskData: updater(base),
                  };
                }),
              }
            : c
        )
      );
    };

    const flushBufferedDeltas = () => {
      if (flushTimer !== null) {
        window.clearTimeout(flushTimer);
        flushTimer = null;
      }
      if (!pendingText && !pendingThought) return;
      const textChunk = pendingText;
      const thoughtChunk = pendingThought;
      pendingText = "";
      pendingThought = "";
      if (textChunk) {
        collectedAssistantText += textChunk;
      }
      if (thoughtChunk) {
        collectedThoughtText += thoughtChunk;
      }
      if (!isReplay) {
        setLiveStreamUsage({
          convId,
          inputTokens: baseInputTokens,
          outputTokens: estimateTokensFromText(collectedAssistantText),
          reasoningTokens: estimateTokensFromText(collectedThoughtText),
        });
      }

      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                updatedAt: Date.now(),
                messages: c.messages.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        content: textChunk ? m.content + textChunk : m.content,
                        thought: thoughtChunk
                          ? (m.thought || "") + thoughtChunk
                          : m.thought,
                      }
                    : m
                ),
              }
            : c
        )
      );
    };

    let hasFlushedFirstDelta = false;
    const scheduleFlush = () => {
      if (!hasFlushedFirstDelta) {
        hasFlushedFirstDelta = true;
        flushBufferedDeltas();
        return;
      }
      if (flushTimer === null) {
        flushTimer = window.setTimeout(flushBufferedDeltas, 16);
      }
    };

    let receivedAnyTextOrTaskUi = false;
    let receivedDoneEvent = false;
    const existingAssistantMsg = conversationsRef.current
      .find((c) => c.id === convId)
      ?.messages.find((m) => m.id === assistantMsgId);
    let latestWorkspaceFileCount =
      existingAssistantMsg?.taskData?.workspaceFiles?.length ?? 0;

    try {
      if (!response.body) {
        throw new Error("Respons stream tidak tersedia.");
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          buffer += decoder.decode().replace(/\r\n/g, "\n");
        } else {
          buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
        }

        const events = buffer.split("\n\n");
        buffer = done ? "" : events.pop() || "";

        for (const evt of events) {
          const dataLines = evt
            .split("\n")
            .map((l) => l.trim())
            .filter((l) => l.startsWith("data:"))
            .map((l) => l.slice(5).trim())
            .filter(Boolean);

          for (const jsonStr of dataLines) {
            let payload: {
              type:
                | "job_started"
                | "meta"
                | "text"
                | "thought"
                | "activity"
                | "task_event"
                | "done"
                | "error";
              jobId?: string;
              interactionId?: string;
              text?: string;
              activity?: SearchActivity;
              event?: string;
              taskId?: string;
              plan?: TaskPlan;
              stepId?: string;
              status?: TaskStepStatus;
              note?: string;
              clarification?: ClarificationRequest;
              skill?: InstalledSkill;
              files?: WorkspaceFileInfo[];
              reset?: boolean;
              previewEntryPath?: string;
              projectSlug?: string;
              projectUrl?: string;
              previewPath?: string;
              verification?: VerificationResult;
              report?: FinalTaskReport;
              confirmation?: McpConfirmationRequest;
              pausedForUserInput?: boolean;
              error?: string;
            } | null = null;

            try {
              payload = JSON.parse(jsonStr);
            } catch {
              continue;
            }

            if (!payload) continue;

            if (payload.type === "job_started" && payload.jobId) {
              activeJobIdsRef.current.set(convId, payload.jobId);
              upsertPendingJob(
                {
                  jobId: payload.jobId,
                  convId,
                  assistantMsgId,
                  taskId: taskId || convId,
                  mode,
                  appType: resolvedAppType,
                  startedAt: Date.now(),
                },
                authUidRef.current
              );
            } else if (payload.type === "meta" && payload.interactionId) {
              setConversations((prev) =>
                prev.map((c) =>
                  c.id === convId
                    ? {
                        ...c,
                        messages: c.messages.map((m) =>
                          m.id === assistantMsgId
                            ? {
                                ...m,
                                interactionId: payload.interactionId,
                                interactionModel: effectiveModel,
                              }
                            : m
                        ),
                      }
                    : c
                )
              );
            } else if (payload.type === "activity" && payload.activity) {
              flushBufferedDeltas();
              const incoming = payload.activity;
              setConversations((prev) =>
                prev.map((c) =>
                  c.id === convId
                    ? {
                        ...c,
                        updatedAt: Date.now(),
                        messages: c.messages.map((m) => {
                          if (m.id !== assistantMsgId) return m;
                          const existing = m.activities || [];
                          const idx = existing.findIndex((a) => a.id === incoming.id);
                          const nextActivities =
                            idx >= 0
                              ? existing.map((a, i) => (i === idx ? incoming : a))
                              : [...existing, incoming];
                          return {
                            ...m,
                            activities: nextActivities,
                          };
                        }),
                      }
                    : c
                )
              );
            } else if (payload.type === "task_event") {
              flushBufferedDeltas();
              if (payload.event === "init" && payload.taskId) {
                const tid = payload.taskId;
                const pSlug = resolvedAppType === "Mobile App" ? undefined : payload.projectSlug;
                const pUrl = resolvedAppType === "Mobile App" ? undefined : payload.projectUrl;
                const pPath = resolvedAppType === "Mobile App" ? undefined : payload.previewPath;
                updateTaskData(
                  (prev) => ({
                    ...prev,
                    taskId: tid,
                    appType: resolvedAppType,
                    projectSlug: pSlug || prev.projectSlug,
                    projectUrl: pUrl || prev.projectUrl,
                    previewPath: pPath || prev.previewPath,
                  }),
                  false
                );
              } else if (payload.event === "clarification" && payload.clarification) {
                const clar = payload.clarification;
                updateTaskData((prev) => ({
                  ...prev,
                  phase: "clarifying",
                  clarification: clar,
                }));
              } else if (payload.event === "plan" && payload.plan) {
                const plan = payload.plan;
                updateTaskData((prev) => ({
                  ...prev,
                  phase: "planning",
                  plan,
                }));
              } else if (
                payload.event === "plan_step" &&
                payload.stepId &&
                payload.status
              ) {
                const stepId = payload.stepId;
                const stepStatus = payload.status;
                const stepNote = payload.note;
                updateTaskData((prev) => ({
                  ...prev,
                  phase: "executing",
                  plan: prev.plan
                    ? {
                        ...prev.plan,
                        steps: prev.plan.steps.map((s) =>
                          s.id === stepId
                            ? {
                                ...s,
                                status: stepStatus,
                                ...(stepNote ? { note: stepNote } : {}),
                              }
                            : s
                        ),
                      }
                    : prev.plan,
                }));
              } else if (payload.event === "skill_installed" && payload.skill) {
                const sk = payload.skill;
                setInstalledSkills((prev) => {
                  const filtered = prev.filter((x) => x.id !== sk.id);
                  return [sk, ...filtered];
                });
                updateTaskData((prev) => {
                  const existing = prev.installedSkills || [];
                  const filtered = existing.filter((x) => x.id !== sk.id);
                  return {
                    ...prev,
                    installedSkills: [...filtered, sk],
                  };
                });
              } else if (payload.event === "workspace_files" && payload.files) {
                const files = payload.files;
                if (payload.reset) {
                  latestWorkspaceFileCount = 0;
                  setActiveArtifact(null);
                  setIsIdeOpen(false);
                  setIdeResetSignal((n) => n + 1);
                  setConversations((prev) =>
                    prev.map((c) => {
                      if (c.id !== convId) return c;
                      const targetIndex = c.messages.findIndex(
                        (m) => m.id === assistantMsgId
                      );
                      const cutoff = targetIndex >= 0 ? targetIndex : c.messages.length;
                      return {
                        ...c,
                        messages: [
                          ...stripStaleProjectMeta(c.messages.slice(0, cutoff)),
                          ...c.messages.slice(cutoff),
                        ],
                      };
                    })
                  );
                }
                const hadNoFilesYet = latestWorkspaceFileCount === 0;
                latestWorkspaceFileCount = files.length;
                const hasPreviewEntry = "previewEntryPath" in payload;
                const previewEntryPath = payload.previewEntryPath;
                const isMobileFiles =
                  resolvedAppType === "Mobile App" ||
                  files.some((f) => isMobileWorkspaceFilePath(f.path));
                const pSlug = isMobileFiles ? undefined : payload.projectSlug;
                const pUrl = isMobileFiles ? undefined : payload.projectUrl;
                const pPath = isMobileFiles ? undefined : payload.previewPath;
                updateTaskData((prev) => ({
                  ...prev,
                  appType: isMobileFiles ? "Mobile App" : prev.appType ?? resolvedAppType,
                  workspaceFiles: files,
                  previewEntryPath: hasPreviewEntry
                    ? previewEntryPath || undefined
                    : prev.previewEntryPath,
                  projectSlug: isMobileFiles ? undefined : pSlug || prev.projectSlug,
                  projectUrl: isMobileFiles ? undefined : pUrl || prev.projectUrl,
                  previewPath: isMobileFiles ? undefined : pPath || prev.previewPath,
                }));
                if (isMobileFiles || payload.reset) {
                  setConversations((prev) =>
                    prev.map((c) =>
                      c.id === convId
                        ? {
                            ...c,
                            appType: isMobileFiles
                              ? "Mobile App"
                              : resolvedAppType,
                          }
                        : c
                    )
                  );
                }
                setIdeSyncSignal((n) => n + 1);
                if (isMobileFiles && files.length > 0) {
                  const targetTaskId = payload.taskId || taskId || convId;
                  setActiveArtifact((prev) =>
                    prev && prev.kind === "mobile" && prev.taskId === targetTaskId
                      ? { ...prev, workspaceFiles: files }
                      : prev
                  );
                }
                if (
                  hadNoFilesYet &&
                  files.length > 0 &&
                  activeIdRef.current === convId &&
                  typeof window !== "undefined" &&
                  window.innerWidth >= 1024
                ) {
                  setActiveArtifact(null);
                  setIsIdeOpen(true);
                }
              } else if (payload.event === "verification" && payload.verification) {
                const ver = payload.verification;
                updateTaskData((prev) => ({
                  ...prev,
                  phase: "verifying",
                  verification: ver,
                }));
              } else if (
                payload.event === "mcp_confirmation" &&
                payload.confirmation
              ) {
                setPendingMcpConfirmation({
                  convId,
                  confirmation: payload.confirmation,
                });
              } else if (payload.event === "final_report" && payload.report) {
                const report = payload.report;
                const hideUrl =
                  resolvedAppType === "Mobile App" ||
                  /\b(apk|flutter|android)\b/i.test(report.title || "");
                const cleanReport: FinalTaskReport = hideUrl
                  ? {
                      ...report,
                      projectSlug: undefined,
                      projectUrl: undefined,
                      previewPath: undefined,
                    }
                  : report;
                updateTaskData((prev) => ({
                  ...prev,
                  phase: "completed",
                  finalReport: cleanReport,
                  projectSlug: hideUrl ? undefined : cleanReport.projectSlug || prev.projectSlug,
                  projectUrl: hideUrl ? undefined : cleanReport.projectUrl || prev.projectUrl,
                  previewPath: hideUrl ? undefined : cleanReport.previewPath || prev.previewPath,
                }));
              }
            } else if (payload.type === "text" && payload.text) {
              receivedAnyTextOrTaskUi = true;
              pendingText += payload.text;
              scheduleFlush();
            } else if (payload.type === "thought" && payload.text) {
              pendingThought += payload.text;
              scheduleFlush();
            } else if (payload.type === "error") {
              flushBufferedDeltas();
              settledCleanly = true;
              throw new Error(payload.error || "Terjadi kesalahan pada AI.");
            } else if (payload.type === "done") {
              flushBufferedDeltas();
              receivedDoneEvent = true;
              settledCleanly = true;
              if (payload.pausedForUserInput) {
                receivedAnyTextOrTaskUi = true;
              }
            }
          }
        }

        if (done) {
          flushBufferedDeltas();
          break;
        }
      }

      flushBufferedDeltas();

      if (!receivedDoneEvent && !controller.signal.aborted) {
        throw new Error(
          mode === "task" && latestWorkspaceFileCount > 0
            ? "Koneksi ke server terputus sebelum tugas selesai. File yang sudah dibuat tetap tersimpan — klik Lanjutkan agar tidak mengulang dari awal."
            : "Koneksi ke server terputus sebelum respons selesai. Silakan coba lagi."
        );
      }

      const hadValidPriorContent = Boolean(
        !isReplay && existingAssistantMsg?.content && !existingAssistantMsg.isError
      );
      if (!receivedAnyTextOrTaskUi && !hadValidPriorContent && !isReplay) {
        throw new Error(
          "Tidak ada respons yang diterima dari server. Silakan coba lagi."
        );
      }
      settledCleanly = true;
    } catch (err) {
      if (flushTimer !== null) {
        window.clearTimeout(flushTimer);
        flushTimer = null;
      }
      const errTailText = pendingText;
      const errTailThought = pendingThought;
      pendingText = "";
      pendingThought = "";
      if (errTailText) collectedAssistantText += errTailText;

      if ((err as Error)?.name === "AbortError") {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === assistantMsgId
                      ? {
                          ...m,
                          content: errTailText ? m.content + errTailText : m.content,
                          thought: errTailThought
                            ? (m.thought || "") + errTailThought
                            : m.thought,
                          activities: finalizeRunningActivities(m.activities, "done"),
                          isStreaming: false,
                        }
                      : m
                  ),
                }
              : c
          )
        );
      } else {
        const typedErr = err as Error & { isRateLimit?: boolean; resetAt?: number };
        if (typedErr?.isRateLimit) {
          settledCleanly = true;
          const now = Date.now();
          const resetAt =
            typeof typedErr.resetAt === "number" && Number.isFinite(typedErr.resetAt)
              ? typedErr.resetAt
              : now + 60_000;
          const lockedUsage = applyExternalLimitLock(
            contextUsageRef.current,
            resetAt,
            now
          );
          contextUsageRef.current = lockedUsage;
          setContextUsage(lockedUsage);
          saveContextUsage(lockedUsage, authUidRef.current);
          const effectiveResetAt = getLimitResetTimestamp(lockedUsage, now);
          const limitText = formatLimitWaitMessage(
            Math.max(0, effectiveResetAt - now)
          );
          setConversations((prev) =>
            prev.map((c) =>
              c.id === convId
                ? {
                    ...c,
                    updatedAt: now,
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId
                        ? {
                            ...m,
                            content: limitText,
                            activities: finalizeRunningActivities(m.activities, "done"),
                            isError: false,
                            streamError: undefined,
                            isStreaming: false,
                            limitNotice: { resetAt: effectiveResetAt },
                          }
                        : m
                    ),
                  }
                : c
            )
          );
          return "";
        }
        const message =
          err instanceof Error ? err.message : "Terjadi kesalahan tak terduga.";
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  messages: c.messages.map((m) => {
                    if (m.id !== assistantMsgId) return m;
                    const combinedContent = errTailText
                      ? m.content + errTailText
                      : m.content;
                    const hasPartialContent = combinedContent.trim().length > 0;
                    const nextTaskData =
                      m.taskData &&
                      m.taskData.phase !== "completed" &&
                      m.taskData.phase !== "clarifying"
                        ? { ...m.taskData, phase: "error" as const }
                        : m.taskData;
                    return {
                      ...m,
                      content: hasPartialContent ? combinedContent : message,
                      thought: errTailThought
                        ? (m.thought || "") + errTailThought
                        : m.thought,
                      activities: finalizeRunningActivities(m.activities, "error"),
                      taskData: nextTaskData,
                      isError: !hasPartialContent,
                      streamError: hasPartialContent ? message : undefined,
                      isStreaming: false,
                    };
                  }),
                }
              : c
          )
        );
      }
    } finally {
      if (flushTimer !== null) {
        window.clearTimeout(flushTimer);
        flushTimer = null;
      }
      if (settledCleanly || controller.signal.aborted) {
        activeJobIdsRef.current.delete(convId);
        removePendingJob(convId, assistantMsgId, authUidRef.current);
      }
      if (pendingText || pendingThought) {
        const tailText = pendingText;
        const tailThought = pendingThought;
        pendingText = "";
        pendingThought = "";
        if (tailText) collectedAssistantText += tailText;
        if (tailThought) collectedThoughtText += tailThought;
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === assistantMsgId
                      ? {
                          ...m,
                          content: tailText ? m.content + tailText : m.content,
                          thought: tailThought
                            ? (m.thought || "") + tailThought
                            : m.thought,
                          activities: finalizeRunningActivities(m.activities, "done"),
                          isStreaming: false,
                          thinkingDurationMs: Math.max(100, Date.now() - m.createdAt),
                        }
                      : m
                  ),
                }
              : c
          )
        );
      } else {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === assistantMsgId
                      ? {
                          ...m,
                          activities: finalizeRunningActivities(m.activities, "done"),
                          isStreaming: false,
                          thinkingDurationMs: Math.max(100, Date.now() - m.createdAt),
                        }
                      : m
                  ),
                }
              : c
          )
        );
      }
      if (activeStreamsRef.current.get(convId) === controller) {
        activeStreamsRef.current.delete(convId);
        setStreamingConvIds((prev) => {
          if (!prev[convId]) return prev;
          const next = { ...prev };
          delete next[convId];
          return next;
        });
      }

      setLiveStreamUsage((prev) => (prev?.convId === convId ? null : prev));

      if (!isReplay && userText) {
        const estimatedInputTokens =
          baseInputTokens ||
          estimateTokensFromText(userText) +
          serializedHistory.reduce(
            (sum, msg) => sum + estimateTokensFromText(msg.content),
            0
          ) +
          userAttachments.reduce(
            (sum, att) =>
              sum + (att.isText && att.data ? estimateTokensFromText(att.data) : 256),
            0
          );
        const estimatedOutputTokens = estimateTokensFromText(collectedAssistantText);
        const estimatedReasoningTokens = estimateTokensFromText(collectedThoughtText);
        if (
          estimatedInputTokens > 0 ||
          estimatedOutputTokens > 0 ||
          estimatedReasoningTokens > 0
        ) {
          recordTurnContextTokens({
            inputTokens: estimatedInputTokens,
            outputTokens: estimatedOutputTokens,
            reasoningTokens: estimatedReasoningTokens,
          });
        }
      }
    }

    return collectedAssistantText;
  };

  const reattachBackgroundJob = useCallback(
    async (jobInfo: {
      jobId: string;
      convId: string;
      assistantMsgId: string;
      taskId?: string;
      mode: "chat" | "task";
      appType?: PromptAppType;
    }) => {
      const key = `${jobInfo.jobId}:${jobInfo.assistantMsgId}`;
      if (reattachedJobKeysRef.current.has(key)) return;
      if (activeStreamsRef.current.has(jobInfo.convId)) return;

      const convExists = conversationsRef.current.some(
        (c) =>
          c.id === jobInfo.convId &&
          c.messages.some((m) => m.id === jobInfo.assistantMsgId)
      );
      if (!convExists) {
        removePendingJob(jobInfo.convId, jobInfo.assistantMsgId, authUidRef.current);
        return;
      }

      reattachedJobKeysRef.current.add(key);
      const controller = new AbortController();
      activeStreamsRef.current.set(jobInfo.convId, controller);
      activeJobIdsRef.current.set(jobInfo.convId, jobInfo.jobId);
      setStreamingConvIds((prev) => ({ ...prev, [jobInfo.convId]: true }));

      // Reset the target assistant message cleanly before replaying coalesced events from seq=0
      setConversations((prev) =>
        prev.map((c) =>
          c.id === jobInfo.convId
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === jobInfo.assistantMsgId
                    ? {
                        ...m,
                        content: "",
                        thought: "",
                        activities: [],
                        isError: false,
                        streamError: undefined,
                        isStreaming: true,
                      }
                    : m
                ),
              }
            : c
        )
      );

      try {
        const res = await apiFetch(
          `/api/jobs/${encodeURIComponent(jobInfo.jobId)}/stream?after=0`,
          { signal: controller.signal }
        );
        if (!res.ok) {
          removePendingJob(jobInfo.convId, jobInfo.assistantMsgId, authUidRef.current);
          setConversations((prev) =>
            prev.map((c) =>
              c.id === jobInfo.convId
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === jobInfo.assistantMsgId
                        ? { ...m, isStreaming: false }
                        : m
                    ),
                  }
                : c
            )
          );
          if (activeStreamsRef.current.get(jobInfo.convId) === controller) {
            activeStreamsRef.current.delete(jobInfo.convId);
            setStreamingConvIds((prev) => {
              if (!prev[jobInfo.convId]) return prev;
              const next = { ...prev };
              delete next[jobInfo.convId];
              return next;
            });
          }
          return;
        }
        await consumeJobSseResponse({
          response: res,
          controller,
          convId: jobInfo.convId,
          taskId: jobInfo.taskId || jobInfo.convId,
          mode: jobInfo.mode,
          resolvedAppType: jobInfo.appType || "Web App",
          assistantMsgId: jobInfo.assistantMsgId,
          effectiveModel: preferencesRef.current.selectedModel,
          isReplay: true,
        });
      } catch {
        removePendingJob(jobInfo.convId, jobInfo.assistantMsgId, authUidRef.current);
        if (activeStreamsRef.current.get(jobInfo.convId) === controller) {
          activeStreamsRef.current.delete(jobInfo.convId);
          setStreamingConvIds((prev) => {
            if (!prev[jobInfo.convId]) return prev;
            const next = { ...prev };
            delete next[jobInfo.convId];
            return next;
          });
        }
      }
    },
    []
  );

  useEffect(() => {
    if (!authUser) return;
    const uidSnapshot = authUser.uid;
    const scopeSnapshot = sanitizeAccountScope(uidSnapshot);
    if (loadedAccountScopeRef.current !== scopeSnapshot) return;

    let active = true;
    const localPending = loadPendingJobs(uidSnapshot);
    const convIds = Array.from(
      new Set([
        ...localPending.map((j) => j.convId),
        ...conversationsRef.current.slice(0, 12).map((c) => c.id),
      ])
    ).filter(Boolean);

    if (convIds.length === 0) return;

    const queryParam = encodeURIComponent(convIds.join(","));
    apiFetch(`/api/jobs/active?conversationIds=${queryParam}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            jobs?: Array<{
              jobId: string;
              conversationId: string;
              taskId?: string;
              assistantMsgId: string;
              mode: "chat" | "task";
              status: "running" | "done" | "error";
              createdAt: number;
            }>;
          } | null
        ) => {
          if (!active || !data?.jobs) return;
          if (loadedAccountScopeRef.current !== scopeSnapshot) return;
          const localMap = new Map(
            localPending.map((p) => [`${p.convId}:${p.assistantMsgId}`, p])
          );
          const matchedServerJobs = data.jobs.filter((job) => {
            const hasLocalMsg = conversationsRef.current.some(
              (c) =>
                c.id === job.conversationId &&
                c.messages.some((m) => m.id === job.assistantMsgId)
            );
            if (!hasLocalMsg) return false;
            const isTrackedPending = localMap.has(
              `${job.conversationId}:${job.assistantMsgId}`
            );
            return job.status === "running" || isTrackedPending;
          });

          // Clean up stale local pending markers that no longer exist on the server
          const serverKeys = new Set(
            matchedServerJobs.map((j) => `${j.conversationId}:${j.assistantMsgId}`)
          );
          for (const p of localPending) {
            if (!serverKeys.has(`${p.convId}:${p.assistantMsgId}`)) {
              removePendingJob(p.convId, p.assistantMsgId, uidSnapshot);
            }
          }

          if (matchedServerJobs.length > 0) {
            const firstTarget = matchedServerJobs[0];
            if (currentPath === "/") {
              setActiveId((prev) => prev || firstTarget.conversationId);
              setShowLanding(false);
            }
            for (const job of matchedServerJobs) {
              const localMeta = localMap.get(
                `${job.conversationId}:${job.assistantMsgId}`
              );
              void reattachBackgroundJob({
                jobId: job.jobId,
                convId: job.conversationId,
                assistantMsgId: job.assistantMsgId,
                taskId: job.taskId || localMeta?.taskId,
                mode: job.mode || localMeta?.mode || "task",
                appType:
                  localMeta?.appType ||
                  conversationsRef.current.find((c) => c.id === job.conversationId)
                    ?.appType ||
                  "Web App",
              });
            }
          }
        }
      )
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [authUser, currentPath, reattachBackgroundJob]);

  const streamAssistantTurn = async ({
    convId,
    conversationTitle,
    mode,
    appType,
    taskId,
    phaseAction = "start",
    resetWorkspace = false,
    existingPlan,
    userText,
    userAttachments,
    priorHistory,
    previousInteractionId,
    assistantMsgId,
    turnThinking,
    turnStyle,
    turnModel,
  }: {
    convId: string;
    conversationTitle?: string;
    mode: WorkspaceMode;
    appType?: PromptAppType;
    taskId?: string;
    phaseAction?: "start" | "clarify_answer" | "followup";
    resetWorkspace?: boolean;
    existingPlan?: TaskPlan;
    userText: string;
    userAttachments: AttachmentItem[];
    priorHistory: ChatMessage[];
    previousInteractionId?: string;
    assistantMsgId: string;
    turnThinking: ThinkingLevel;
    turnStyle: WritingStyle;
    turnModel?: string;
  }) => {
    activeStreamsRef.current.get(convId)?.abort();
    const controller = new AbortController();
    activeStreamsRef.current.set(convId, controller);
    setStreamingConvIds((prev) => ({ ...prev, [convId]: true }));
    shouldAutoScrollRef.current = true;

    const currentPrefs = preferencesRef.current;
    const effectiveModel = turnModel || currentPrefs.selectedModel;
    const resolvedAppType: PromptAppType =
      appType ??
      conversationsRef.current.find((c) => c.id === convId)?.appType ??
      draftAppType;
    upsertPendingJob(
      {
        convId,
        assistantMsgId,
        taskId: taskId || convId,
        mode,
        appType: resolvedAppType,
        startedAt: Date.now(),
      },
      authUidRef.current
    );
    const memoryEnabled = currentPrefs.memoryEnabled !== false;
    const pastChats = memoryEnabled
      ? buildPastChatsContext(conversationsRef.current, convId, userText)
      : [];
    const serializedHistory = priorHistory
      .filter((m) => !m.isError)
      .map((m) => ({
        role: m.role,
        content: formatHistoryMessageContent(m),
        attachments: m.attachments
          ?.filter((a) => Boolean(a.data))
          .map((a) => ({
            name: a.name,
            mimeType: a.mimeType,
            data: a.data,
            isText: a.isText,
          })),
      }))
      .filter((m) => m.content.length > 0 || (m.attachments?.length ?? 0) > 0);

    const endpoint = mode === "task" ? "/api/task" : "/api/chat";

    try {
      const googleToken = getGoogleWorkspaceToken();
      const response = await apiFetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(googleToken ? { "X-Google-Access-Token": googleToken } : {}),
        },
        signal: controller.signal,
        body: JSON.stringify({
          ...(mode === "task"
            ? {
                taskId: taskId || convId,
                phaseAction,
                resetWorkspace: Boolean(resetWorkspace),
                existingPlan,
                appType: resolvedAppType,
              }
            : {}),
          conversationId: convId,
          conversationTitle,
          assistantMsgId,
          message: userText,
          attachments: userAttachments.map((a) => ({
            name: a.name,
            mimeType: a.mimeType,
            data: a.data,
            isText: a.isText,
          })),
          history: serializedHistory,
          previousInteractionId,
          memoryEnabled,
          memoryGroupId: currentPrefs.memoryGroupId,
          userName: currentPrefs.userName,
          pastChats,
          thinkingLevel: turnThinking,
          style: turnStyle,
          deepResearch,
          customInstructions: currentPrefs.customInstructions,
          model: effectiveModel,
        }),
      });

      if (!response.ok || !response.body) {
        const errData = (await response.json().catch(() => ({}))) as {
          error?: string;
          code?: string;
          resetAt?: number;
          retryAfterSec?: number;
        };
        if (response.status === 403 && errData.code === "PREMIUM_REQUIRED") {
          void refreshModelsAndSubscription();
          setPreferences((prev) => ({ ...prev, selectedModel: "qwen" }));
          throw new Error(
            errData.error ||
              "Model ini terkunci. Aktifkan paket Plan untuk menggunakan Gemini, DeepSeek & GLM."
          );
        }
        if (response.status === 429) {
          const fallbackResetAt =
            Date.now() +
            (typeof errData.retryAfterSec === "number" && errData.retryAfterSec > 0
              ? errData.retryAfterSec * 1000
              : 60_000);
          const resetAt =
            typeof errData.resetAt === "number" && Number.isFinite(errData.resetAt)
              ? errData.resetAt
              : fallbackResetAt;
          const limitErr = new Error(
            errData.error || formatLimitWaitMessage(Math.max(0, resetAt - Date.now()))
          ) as Error & { isRateLimit?: boolean; resetAt?: number };
          limitErr.isRateLimit = true;
          limitErr.resetAt = resetAt;
          throw limitErr;
        }
        const errMessage =
          errData.error || `Gagal menghubungi server (${response.status}).`;
        if (/rate\s*exceeded/i.test(errMessage)) {
          const resetAt = Date.now() + 60_000;
          const limitErr = new Error(errMessage) as Error & {
            isRateLimit?: boolean;
            resetAt?: number;
          };
          limitErr.isRateLimit = true;
          limitErr.resetAt = resetAt;
          throw limitErr;
        }
        throw new Error(errMessage);
      }

      return await consumeJobSseResponse({
        response,
        controller,
        convId,
        taskId: taskId || convId,
        mode,
        resolvedAppType,
        assistantMsgId,
        effectiveModel,
        userText,
        serializedHistory,
        userAttachments,
      });
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        removePendingJob(convId, assistantMsgId, authUidRef.current);
      }
      const typedErr = err as Error & { isRateLimit?: boolean; resetAt?: number };
      if (typedErr?.isRateLimit) {
        const now = Date.now();
        const resetAt =
          typeof typedErr.resetAt === "number" && Number.isFinite(typedErr.resetAt)
            ? typedErr.resetAt
            : now + 60_000;
        const lockedUsage = applyExternalLimitLock(
          contextUsageRef.current,
          resetAt,
          now
        );
        contextUsageRef.current = lockedUsage;
        setContextUsage(lockedUsage);
        saveContextUsage(lockedUsage, authUidRef.current);
        const effectiveResetAt = getLimitResetTimestamp(lockedUsage, now);
        const limitText = formatLimitWaitMessage(
          Math.max(0, effectiveResetAt - now)
        );
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  updatedAt: now,
                  messages: c.messages.map((m) =>
                    m.id === assistantMsgId
                      ? {
                          ...m,
                          content: limitText,
                          activities: finalizeRunningActivities(m.activities, "done"),
                          isError: false,
                          streamError: undefined,
                          isStreaming: false,
                          limitNotice: { resetAt: effectiveResetAt },
                        }
                      : m
                  ),
                }
              : c
          )
        );
      } else if ((err as Error)?.name === "AbortError") {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === assistantMsgId
                      ? {
                          ...m,
                          activities: finalizeRunningActivities(m.activities, "done"),
                          isStreaming: false,
                        }
                      : m
                  ),
                }
              : c
          )
        );
      } else {
        const message =
          err instanceof Error ? err.message : "Terjadi kesalahan tak terduga.";
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === assistantMsgId
                      ? {
                          ...m,
                          content: m.content.trim().length > 0 ? m.content : message,
                          activities: finalizeRunningActivities(m.activities, "error"),
                          isError: m.content.trim().length === 0,
                          streamError: m.content.trim().length > 0 ? message : undefined,
                          isStreaming: false,
                        }
                      : m
                  ),
                }
              : c
          )
        );
      }
      if (activeStreamsRef.current.get(convId) === controller) {
        activeStreamsRef.current.delete(convId);
        setStreamingConvIds((prev) => {
          if (!prev[convId]) return prev;
          const next = { ...prev };
          delete next[convId];
          return next;
        });
      }
      return "";
    }
  };

  const generateAutoTitle = async (
    convId: string,
    firstMessage: string,
    assistantReply?: string,
    recentMessages?: Array<{ role: "user" | "assistant"; content: string }>
  ) => {
    if (userRenamedIdsRef.current.has(convId)) return;
    try {
      const memoryGroupId = preferencesRef.current.memoryGroupId;
      const res = await apiFetch("/api/title", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(memoryGroupId ? { "X-Memory-Group": memoryGroupId } : {}),
        },
        body: JSON.stringify({
          message: firstMessage,
          assistantReply: assistantReply?.slice(0, 500),
          recentMessages,
          conversationId: convId,
          memoryGroupId,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { title?: string };
      const nextTitle = data.title?.trim();
      if (nextTitle && !userRenamedIdsRef.current.has(convId)) {
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, title: nextTitle } : c))
        );
      }
    } catch {
      // Fallback title already set
    }
  };

  const sendMessage = async (
    overrideText?: string,
    extraAttachments?: AttachmentItem[],
    explicitMode?: WorkspaceMode,
    explicitAppType?: PromptAppType
  ) => {
    const text = (overrideText ?? composerValue).trim();
    const currentAttachments =
      extraAttachments !== undefined
        ? [...attachments, ...extraAttachments]
        : overrideText
          ? []
          : attachments;

    if (
      (!text && currentAttachments.length === 0) ||
      (activeId && streamingConvIds[activeId])
    ) {
      return;
    }

    if (!authUser) {
      setShowAuth(true);
      return;
    }

    const limitTokens =
      subscriptionRef.current.maxContextTokens || MAX_CONTEXT_TOKENS;
    const latestUsage = resetContextUsageIfExpired(contextUsageRef.current);
    if (latestUsage !== contextUsageRef.current) {
      contextUsageRef.current = latestUsage;
      setContextUsage(latestUsage);
      saveContextUsage(latestUsage, authUidRef.current);
    }
    if (isContextLimitReached(latestUsage, Date.now(), limitTokens)) {
      setComposerValue("");
      enforceContextLimitNotice(getLimitResetTimestamp(latestUsage), text);
      return;
    }

    const isNewConv = !activeId;
    let targetConvId = activeId || draftTaskId;
    const existingConvForTurn = !isNewConv
      ? conversationsRef.current.find((c) => c.id === targetConvId)
      : undefined;
    const existingProjectPaths = getLatestWorkspacePaths(
      existingConvForTurn?.messages
    );
    const hasExistingProject = existingProjectPaths.length > 0;
    const turnAppType: PromptAppType =
      explicitAppType ?? existingConvForTurn?.appType ?? draftAppType;
    const shouldResetWorkspace =
      !isNewConv &&
      explicitMode !== "chat" &&
      detectNewDistinctProjectBuild({
        message: text,
        requestedAppType: turnAppType,
        existingFilePaths: existingProjectPaths,
      });
    const effectiveHasExistingProject =
      hasExistingProject && !shouldResetWorkspace;
    const effectiveMode: WorkspaceMode =
      explicitMode === "chat"
        ? "chat"
        : shouldResetWorkspace
          ? "task"
          : classifyPromptIntent(text, {
              hasExistingProject: effectiveHasExistingProject,
              phaseAction: isNewConv ? "start" : "followup",
            });

    if (shouldResetWorkspace) {
      setActiveArtifact(null);
      setIsIdeOpen(false);
      setIdeResetSignal((n) => n + 1);
    }

    const now = Date.now();
    const userMsg: ChatMessage = {
      id: makeId(),
      role: "user",
      content: text,
      attachments: currentAttachments.length > 0 ? currentAttachments : undefined,
      createdAt: now,
    };

    const assistantMsgId = makeId();
    const assistantPlaceholder: ChatMessage = {
      id: assistantMsgId,
      role: "assistant",
      content: "",
      thought: "",
      createdAt: now + 1,
      isStreaming: true,
      ...(effectiveMode === "task"
        ? {
            taskData: {
              taskId: targetConvId,
              phase: "analyzing" as const,
              appType: turnAppType,
            },
          }
        : {}),
    };

    let priorHistory: ChatMessage[] = [];
    let prevInteractionId: string | undefined;
    let isFirstTurn = false;
    let convTitle = makeInitialTitle(text, currentAttachments[0]?.name);
    const turnModel = preferencesRef.current.selectedModel;

    if (isNewConv) {
      isFirstTurn = true;
      const newConv: Conversation = {
        id: targetConvId,
        title: convTitle,
        mode: effectiveMode,
        appType: turnAppType,
        messages: [userMsg, assistantPlaceholder],
        createdAt: now,
        updatedAt: now,
        thinkingLevel,
        style,
      };
      setConversations((prev) => [newConv, ...prev]);
      setActiveId(targetConvId);
    } else {
      const existing = existingConvForTurn;
      priorHistory = existing?.messages || [];
      isFirstTurn = priorHistory.length === 0;
      if (!isFirstTurn && existing?.title) {
        convTitle = existing.title;
      }
      prevInteractionId = shouldResetWorkspace
        ? undefined
        : getValidPreviousInteractionId(priorHistory, turnModel);

      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                ...(isFirstTurn ? { title: convTitle } : {}),
                mode: effectiveMode,
                appType: turnAppType,
                updatedAt: now,
                thinkingLevel,
                style,
                messages: [
                  ...(shouldResetWorkspace
                    ? stripStaleProjectMeta(c.messages)
                    : c.messages),
                  userMsg,
                  assistantPlaceholder,
                ],
              }
            : c
        )
      );
    }

    if (!overrideText || extraAttachments !== undefined) {
      setComposerValue("");
      setAttachments([]);
    }

    const assistantReply = await streamAssistantTurn({
      convId: targetConvId,
      conversationTitle: convTitle,
      mode: effectiveMode,
      appType: turnAppType,
      taskId: targetConvId,
      phaseAction: !effectiveHasExistingProject ? "start" : "followup",
      resetWorkspace: shouldResetWorkspace,
      userText: text,
      userAttachments: currentAttachments,
      priorHistory,
      previousInteractionId: prevInteractionId,
      assistantMsgId,
      turnThinking: thinkingLevel,
      turnStyle: style,
      turnModel,
    });

    const hasSubstantiveText = text.length > 0 && !isGenericGreetingOrPlaceholder(text);
    const hasAttachments = currentAttachments.length > 0;
    const titleSeedMessage =
      text ||
      (hasAttachments
        ? `[Lampiran: ${currentAttachments.map((a) => a.name).join(", ")}]`
        : "");
    const shouldGenerateTitle =
      !userRenamedIdsRef.current.has(targetConvId) &&
      ((isFirstTurn && (hasSubstantiveText || hasAttachments)) ||
        (!isFirstTurn &&
          priorHistory.length <= 4 &&
          isGenericGreetingOrPlaceholder(convTitle) &&
          (hasSubstantiveText || hasAttachments)));

    if (shouldGenerateTitle && (titleSeedMessage || assistantReply.trim())) {
      const recentMessages = !isFirstTurn
        ? [
            ...priorHistory
              .filter((m) => !m.isError && m.content.trim().length > 0)
              .slice(-2)
              .map((m) => ({
                role: m.role,
                content: m.content.trim().slice(0, 260),
              })),
            ...(titleSeedMessage
              ? [{ role: "user" as const, content: titleSeedMessage.slice(0, 260) }]
              : []),
            ...(assistantReply.trim()
              ? [{ role: "assistant" as const, content: assistantReply.trim().slice(0, 260) }]
              : []),
          ]
        : undefined;
      generateAutoTitle(
        targetConvId,
        titleSeedMessage,
        assistantReply.trim() || undefined,
        recentMessages
      );
    }
  };

  const handleSubmitClarification = async (
    taskId: string,
    clarificationId: string,
    answers: Record<string, string>,
    skipped = false
  ) => {
    if (!activeConversation || streamingConvIds[activeConversation.id]) return;

    const targetMsg = activeConversation.messages.find(
      (m) => m.taskData?.clarification?.id === clarificationId
    );
    const questions = targetMsg?.taskData?.clarification?.questions || [];
    const formattedAnswers = skipped
      ? "Pengguna melewati klarifikasi dan meminta agen melanjutkan perencanaan dengan asumsi terbaik."
      : questions
          .map((q, i) => `- ${i + 1}. ${q.question}\n  Jawaban: ${answers[q.id] || "(tidak diisi)"}`)
          .join("\n");

    const now = Date.now();
    const userMsg: ChatMessage = {
      id: makeId(),
      role: "user",
      content: skipped ? "Lanjutkan dengan asumsi terbaik." : formattedAnswers,
      createdAt: now,
    };
    const newAssistantId = makeId();
    const assistantPlaceholder: ChatMessage = {
      id: newAssistantId,
      role: "assistant",
      content: "",
      thought: "",
      createdAt: now + 1,
      isStreaming: true,
      taskData: {
        taskId,
        phase: "planning",
      },
    };

    const updatedPrior = activeConversation.messages.map((m) =>
      m.taskData?.clarification?.id === clarificationId
        ? {
            ...m,
            taskData: {
              ...m.taskData,
              clarification: {
                ...m.taskData.clarification,
                status: (skipped ? "skipped" : "answered") as "skipped" | "answered",
                answers,
              },
            },
          }
        : m
    );

    const turnModel = preferencesRef.current.selectedModel;
    const prevInteractionId = getValidPreviousInteractionId(updatedPrior, turnModel);

    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversation.id
          ? {
              ...c,
              updatedAt: now,
              messages: [...updatedPrior, userMsg, assistantPlaceholder],
            }
          : c
      )
    );

    await streamAssistantTurn({
      convId: activeConversation.id,
      conversationTitle: activeConversation.title,
      mode: "task",
      taskId,
      phaseAction: "clarify_answer",
      userText: formattedAnswers,
      userAttachments: [],
      priorHistory: updatedPrior,
      previousInteractionId: prevInteractionId,
      assistantMsgId: newAssistantId,
      turnThinking: thinkingLevel,
      turnStyle: style,
      turnModel,
    });
  };

  const findKnownProjectMeta = useCallback(
    (taskId: string) => {
      for (const conv of conversations) {
        for (let i = conv.messages.length - 1; i >= 0; i--) {
          const td = conv.messages[i]?.taskData;
          if (!td || td.taskId !== taskId) continue;
          const projectSlug = td.finalReport?.projectSlug || td.projectSlug;
          const projectUrl = td.finalReport?.projectUrl || td.projectUrl;
          const previewPath = td.finalReport?.previewPath || td.previewPath;
          const workspaceFiles = td.workspaceFiles;
          const appType = td.appType || conv.appType;
          const title = td.finalReport?.title || td.plan?.title || conv.title;
          if (
            projectSlug ||
            projectUrl ||
            previewPath ||
            (workspaceFiles && workspaceFiles.length > 0)
          ) {
            return {
              projectSlug,
              projectUrl,
              previewPath,
              workspaceFiles,
              appType,
              title,
            };
          }
        }
      }
      return {};
    },
    [conversations]
  );

  const handleOpenWorkspaceFile = async (
    _taskId: string,
    file: WorkspaceFileInfo
  ) => {
    setActiveArtifact(null);
    setIsIdeOpen(true);
    setIdeFileOpenRequest({ path: file.path, seq: Date.now() });
  };

  const handleOpenWorkspacePreview = async (
    taskId: string,
    entryPath: string
  ) => {
    const meta = findKnownProjectMeta(taskId);
    const isMobile =
      entryPath === "__mobile__" ||
      isMobileWorkspaceProject({
        appType: meta.appType,
        files: meta.workspaceFiles,
        title: meta.title,
      });

    if (isMobile) {
      setIsIdeOpen(false);
      setActiveArtifact({
        id: `mobile-preview-${taskId}`,
        kind: "mobile",
        taskId,
        title: meta.title || "Pratinjau Aplikasi",
        language: "dart",
        code: "",
        workspaceFiles: meta.workspaceFiles || [],
      });
      return;
    }

    const isSmallScreen =
      typeof window !== "undefined" && window.innerWidth < 1024;
    if (isSmallScreen) {
      const cleanEntry = (entryPath || "index.html").replace(/^\/+/, "");
      const liveUrl =
        resolveProjectLiveUrl({
          projectSlug: meta.projectSlug,
          projectUrl: meta.projectUrl,
          previewPath: meta.previewPath,
          entryPath: cleanEntry,
        }) ||
        `/preview/${encodeURIComponent(taskId)}/${
          cleanEntry && cleanEntry.toLowerCase() !== "index.html" ? cleanEntry : ""
        }`;
      const artifactId = `preview-${taskId}-${cleanEntry}`;
      setIsIdeOpen(false);
      setActiveArtifact({
        id: artifactId,
        kind: "web",
        taskId,
        title: cleanEntry || "Pratinjau Proyek",
        language: "html",
        code: "",
        previewUrl: liveUrl,
      });
      try {
        const res = await apiFetch(
          `/api/workspace/${encodeURIComponent(taskId)}/files?path=${encodeURIComponent(cleanEntry)}`
        );
        if (res.ok) {
          const data = (await res.json()) as {
            content?: string;
            language?: string;
            previewUrl?: string;
            projectUrl?: string;
          };
          setActiveArtifact((prev) =>
            prev && prev.id === artifactId
              ? {
                  ...prev,
                  code: typeof data.content === "string" ? data.content : prev.code,
                  language: data.language || prev.language,
                  previewUrl: data.previewUrl || prev.previewUrl,
                }
              : prev
          );
        }
      } catch {
        // Preview URL still works cleanly without source fetch
      }
      return;
    }

    setActiveArtifact(null);
    setIsIdeOpen(true);
    setIdePreviewOpenRequest({ entryPath, seq: Date.now() });
  };

  const handleRegenerate = async (assistantMessageId: string) => {
    if (!activeConversation || streamingConvIds[activeConversation.id]) return;
    const limitTokens =
      subscriptionRef.current.maxContextTokens || MAX_CONTEXT_TOKENS;
    const latestUsage = resetContextUsageIfExpired(contextUsageRef.current);
    if (isContextLimitReached(latestUsage, Date.now(), limitTokens)) {
      enforceContextLimitNotice(getLimitResetTimestamp(latestUsage));
      return;
    }
    const idx = activeConversation.messages.findIndex(
      (m) => m.id === assistantMessageId
    );
    if (idx <= 0) return;

    const userMsg = activeConversation.messages[idx - 1];
    if (!userMsg || userMsg.role !== "user") return;

    const priorHistory = activeConversation.messages.slice(0, idx - 1);
    const turnModel = preferencesRef.current.selectedModel;
    const priorProjectPaths = getLatestWorkspacePaths(priorHistory);
    const hasPriorProject = priorProjectPaths.length > 0;
    const regenAppType: PromptAppType = activeConversation.appType ?? draftAppType;
    const shouldResetOnRegen = detectNewDistinctProjectBuild({
      message: userMsg.content,
      requestedAppType: regenAppType,
      existingFilePaths: priorProjectPaths,
    });
    const effectiveHasPrior = hasPriorProject && !shouldResetOnRegen;
    const prevInteractionId = shouldResetOnRegen
      ? undefined
      : getValidPreviousInteractionId(priorHistory, turnModel);

    if (shouldResetOnRegen) {
      setActiveArtifact(null);
      setIsIdeOpen(false);
      setIdeResetSignal((n) => n + 1);
    }

    const newAssistantId = makeId();
    const freshPlaceholder: ChatMessage = {
      id: newAssistantId,
      role: "assistant",
      content: "",
      thought: "",
      createdAt: Date.now(),
      isStreaming: true,
      ...(activeConversation.mode === "task" || shouldResetOnRegen
        ? {
            taskData: {
              taskId: activeConversation.id,
              phase: "analyzing" as const,
              appType: regenAppType,
            },
          }
        : {}),
    };

    const updatedMsgs = activeConversation.messages.slice(0, idx);
    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversation.id
          ? {
              ...c,
              updatedAt: Date.now(),
              messages: [
                ...(shouldResetOnRegen
                  ? stripStaleProjectMeta(updatedMsgs)
                  : updatedMsgs),
                freshPlaceholder,
              ],
            }
          : c
      )
    );

    const existingPlan = shouldResetOnRegen
      ? undefined
      : [...priorHistory].reverse().find((m) => m.taskData?.plan)?.taskData?.plan;

    const regenMode: WorkspaceMode = shouldResetOnRegen
      ? "task"
      : classifyPromptIntent(userMsg.content, {
          hasExistingProject: effectiveHasPrior,
          phaseAction: effectiveHasPrior ? "followup" : "start",
        });

    await streamAssistantTurn({
      convId: activeConversation.id,
      conversationTitle: activeConversation.title,
      mode: regenMode,
      appType: regenAppType,
      taskId: activeConversation.id,
      phaseAction: !effectiveHasPrior ? "start" : "followup",
      resetWorkspace: shouldResetOnRegen,
      existingPlan,
      userText: userMsg.content,
      userAttachments: userMsg.attachments || [],
      priorHistory,
      previousInteractionId: prevInteractionId,
      assistantMsgId: newAssistantId,
      turnThinking: thinkingLevel,
      turnStyle: style,
      turnModel,
    });
  };

  const handleContinueTask = async (assistantMessageId: string) => {
    if (!activeConversation || streamingConvIds[activeConversation.id]) return;
    const limitTokens =
      subscriptionRef.current.maxContextTokens || MAX_CONTEXT_TOKENS;
    const latestUsage = resetContextUsageIfExpired(contextUsageRef.current);
    if (isContextLimitReached(latestUsage, Date.now(), limitTokens)) {
      enforceContextLimitNotice(getLimitResetTimestamp(latestUsage));
      return;
    }
    const idx = activeConversation.messages.findIndex(
      (m) => m.id === assistantMessageId
    );
    if (idx < 0) return;
    const targetMsg = activeConversation.messages[idx];
    if (!targetMsg || !targetMsg.taskData) return;

    const priorHistory = activeConversation.messages.slice(0, idx);
    const existingPlan =
      targetMsg.taskData.plan ||
      [...priorHistory].reverse().find((m) => m.taskData?.plan)?.taskData?.plan;
    const savedFiles = targetMsg.taskData.workspaceFiles || [];
    const savedFilesNote =
      savedFiles.length > 0
        ? ` File yang sudah tersimpan di ruang kerja: ${savedFiles.map((f) => f.path).join(", ")}.`
        : "";
    const pendingSteps = (existingPlan?.steps || [])
      .filter((s) => s.status !== "completed" && s.status !== "skipped")
      .map((s) => s.title);
    const pendingStepsNote =
      pendingSteps.length > 0
        ? ` Langkah tersisa: ${pendingSteps.join("; ")}.`
        : "";
    const turnModel = preferencesRef.current.selectedModel;

    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversation.id
          ? {
              ...c,
              updatedAt: Date.now(),
              messages: c.messages.map((m) =>
                m.id === assistantMessageId
                  ? {
                      ...m,
                      isStreaming: true,
                      isError: false,
                      streamError: undefined,
                      content: m.isError
                        ? ""
                        : m.content && !m.content.endsWith("\n")
                          ? `${m.content}\n\n`
                          : m.content,
                      taskData: m.taskData
                        ? { ...m.taskData, phase: "executing" as const }
                        : m.taskData,
                    }
                  : m
              ),
            }
          : c
      )
    );

    await streamAssistantTurn({
      convId: activeConversation.id,
      conversationTitle: activeConversation.title,
      mode: "task",
      taskId: targetMsg.taskData.taskId || activeConversation.id,
      phaseAction: "followup",
      existingPlan,
      userText: `Lanjutkan pengerjaan tugas yang terhenti dari progres terakhir tanpa mengulang kalimat pembuka.${savedFilesNote}${pendingStepsNote} Segera tulis sisa file yang belum dibuat menggunakan workspaceWriteFile, lalu jalankan verifyWorkspace dan submitFinalReport.`,
      userAttachments: [],
      priorHistory,
      assistantMsgId: assistantMessageId,
      turnThinking: thinkingLevel,
      turnStyle: style,
      turnModel,
    });
  };

  const handleEditUserMessage = async (
    messageId: string,
    newContent: string
  ) => {
    if (!activeConversation || streamingConvIds[activeConversation.id]) return;
    const limitTokens =
      subscriptionRef.current.maxContextTokens || MAX_CONTEXT_TOKENS;
    const latestUsage = resetContextUsageIfExpired(contextUsageRef.current);
    if (isContextLimitReached(latestUsage, Date.now(), limitTokens)) {
      enforceContextLimitNotice(getLimitResetTimestamp(latestUsage));
      return;
    }
    const idx = activeConversation.messages.findIndex((m) => m.id === messageId);
    if (idx < 0) return;

    const oldUserMsg = activeConversation.messages[idx];
    const priorHistory = activeConversation.messages.slice(0, idx);
    const turnModel = preferencesRef.current.selectedModel;
    const priorPathsOnEdit = getLatestWorkspacePaths(priorHistory);
    const hasPriorProjectOnEdit = priorPathsOnEdit.length > 0;
    const editAppType: PromptAppType = activeConversation.appType ?? draftAppType;
    const shouldResetOnEdit = detectNewDistinctProjectBuild({
      message: newContent,
      requestedAppType: editAppType,
      existingFilePaths: priorPathsOnEdit,
    });
    const effectivePriorOnEdit = hasPriorProjectOnEdit && !shouldResetOnEdit;
    const prevInteractionId = shouldResetOnEdit
      ? undefined
      : getValidPreviousInteractionId(priorHistory, turnModel);

    if (shouldResetOnEdit) {
      setActiveArtifact(null);
      setIsIdeOpen(false);
      setIdeResetSignal((n) => n + 1);
    }

    const updatedUserMsg: ChatMessage = {
      ...oldUserMsg,
      content: newContent,
      createdAt: Date.now(),
    };
    const newAssistantId = makeId();
    const freshPlaceholder: ChatMessage = {
      id: newAssistantId,
      role: "assistant",
      content: "",
      thought: "",
      createdAt: Date.now() + 1,
      isStreaming: true,
      taskData: {
        taskId: activeConversation.id,
        phase: "analyzing" as const,
        appType: editAppType,
      },
    };

    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversation.id
          ? {
              ...c,
              updatedAt: Date.now(),
              messages: [
                ...(shouldResetOnEdit
                  ? stripStaleProjectMeta(priorHistory)
                  : priorHistory),
                updatedUserMsg,
                freshPlaceholder,
              ],
            }
          : c
      )
    );

    const editMode: WorkspaceMode = shouldResetOnEdit
      ? "task"
      : classifyPromptIntent(newContent, {
          hasExistingProject: effectivePriorOnEdit,
          phaseAction: effectivePriorOnEdit ? "followup" : "start",
        });

    await streamAssistantTurn({
      convId: activeConversation.id,
      conversationTitle: activeConversation.title,
      mode: editMode,
      appType: editAppType,
      taskId: activeConversation.id,
      phaseAction: !effectivePriorOnEdit ? "start" : "followup",
      resetWorkspace: shouldResetOnEdit,
      userText: newContent,
      userAttachments: oldUserMsg.attachments || [],
      priorHistory,
      previousInteractionId: prevInteractionId,
      assistantMsgId: newAssistantId,
      turnThinking: thinkingLevel,
      turnStyle: style,
      turnModel,
    });
  };

  const handleFeedback = (
    messageId: string,
    feedback: "up" | "down" | null
  ) => {
    if (!activeConversation) return;
    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversation.id
          ? {
              ...c,
              messages: c.messages.map((m) =>
                m.id === messageId ? { ...m, feedback } : m
              ),
            }
          : c
      )
    );
  };

  const handleStop = () => {
    if (!activeId) return;
    activeStreamsRef.current.get(activeId)?.abort();
    cancelServerJobForConv(activeId);
  };

  const handleOpenCall = () => {
    setIsSettingsOpen(false);
    const ctx = createUnlockedAudioContext();
    callAudioCtxRef.current = ctx;
    playSoftChime(ctx, "connect");
    setIsCallOpen(true);
  };

  const handleCallClose = useCallback(
    (entries: CallTranscriptEntry[]) => {
      setIsCallOpen(false);
      callAudioCtxRef.current = null;

      const cleaned = entries
        .map((e) => ({ ...e, text: e.text.trim() }))
        .filter((e) => e.text.length > 0);
      const firstUser = cleaned.find((e) => e.role === "user");
      if (!firstUser) return;

      const firstAssistant =
        cleaned.find(
          (e) => e.role === "assistant" && e.createdAt >= firstUser.createdAt
        ) || cleaned.find((e) => e.role === "assistant");
      const now = Date.now();
      const callMessages: ChatMessage[] = cleaned.map((e) => ({
        id: makeId(),
        role: e.role,
        content: e.text,
        createdAt: e.createdAt || now,
        isStreaming: false,
      }));
      const recentForTitle = cleaned.slice(-4).map((e) => ({
        role: e.role,
        content: e.text,
      }));
      const initialTitle = makeInitialTitle(firstUser.text);

      const existing = activeId
        ? conversationsRef.current.find((c) => c.id === activeId)
        : undefined;

      if (existing) {
        const wasEmpty = existing.messages.length === 0;
        setConversations((prev) =>
          prev.map((c) =>
            c.id === existing.id
              ? {
                  ...c,
                  ...(wasEmpty ? { title: initialTitle } : {}),
                  messages: [...c.messages, ...callMessages],
                  updatedAt: now,
                }
              : c
          )
        );
        if (wasEmpty) {
          void generateAutoTitle(
            existing.id,
            firstUser.text,
            firstAssistant?.text,
            recentForTitle
          );
        }
      } else {
        const newId = makeId();
        const newConv: Conversation = {
          id: newId,
          title: initialTitle,
          mode: "task",
          messages: callMessages,
          createdAt: now,
          updatedAt: now,
          thinkingLevel,
          style,
        };
        setConversations((prev) => [newConv, ...prev]);
        setActiveId(newId);
        setDraftMode("task");
        void generateAutoTitle(
          newId,
          firstUser.text,
          firstAssistant?.text,
          recentForTitle
        );
      }
    },
    [activeId, thinkingLevel, style]
  );

  const isEmptyState =
    !activeConversation || activeConversation.messages.length === 0;
  const starterPrompts = TASK_STARTER_PROMPTS;

  const pendingTaskOverlay = (() => {
    if (!activeConversation || isCurrentGenerating) return null;
    for (let i = activeConversation.messages.length - 1; i >= 0; i--) {
      const td = activeConversation.messages[i].taskData;
      if (!td) continue;
      if (td.clarification?.status === "waiting") {
        return {
          taskId: td.taskId,
          clarification: td.clarification,
        };
      }
    }
    return null;
  })();

  const handleEnterWorkspace = (options?: {
    mode?: WorkspaceMode;
    appType?: PromptAppType;
    initialPrompt?: string;
    selectedModel?: string;
    openCall?: boolean;
    openSettings?: boolean;
  }) => {
    const targetMode: WorkspaceMode = options?.initialPrompt?.trim()
      ? classifyPromptIntent(options.initialPrompt.trim(), {
          hasExistingProject: false,
          phaseAction: "start",
        })
      : options?.mode === "chat"
        ? "chat"
        : "task";
    setDraftMode(targetMode);
    if (options?.appType) {
      setDraftAppType(options.appType);
    }
    if (options?.selectedModel) {
      if (subscriptionRef.current.geminiLocked && isPlanModelId(options.selectedModel)) {
        void handleStartUpgrade();
        return;
      }
      setPreferences((prev) => ({
        ...prev,
        selectedModel: options.selectedModel!,
      }));
    }
    if (options?.initialPrompt?.trim()) {
      setActiveId(null);
      setActiveArtifact(null);
      setPendingLandingSend({
        prompt: options.initialPrompt.trim(),
        mode: targetMode,
        appType: options.appType ?? draftAppType,
      });
    }
    try {
      localStorage.setItem("clint_entered_workspace_v1", "1");
    } catch {
      // ignore storage restrictions
    }
    setShowLanding(false);
    if (options?.openSettings) {
      setIsSettingsOpen(true);
    }
    if (options?.openCall) {
      handleOpenCall();
    }
  };

  useEffect(() => {
    if (showLanding || !pendingLandingSend || activeId !== null) return;
    const { prompt, mode, appType } = pendingLandingSend;
    setPendingLandingSend(null);
    void sendMessage(prompt, undefined, mode, appType);
  }, [showLanding, pendingLandingSend, activeId]);

  const isDesktopViewport =
    typeof window !== "undefined" &&
    window.innerWidth >= 1024 &&
    window.matchMedia("(pointer: fine)").matches;

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(normalizePathname(window.location.pathname));
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const navigateTo = useCallback((path: string) => {
    const normalized = normalizePathname(path);
    if (typeof window !== "undefined" && normalizePathname(window.location.pathname) !== normalized) {
      window.history.pushState({}, "", normalized);
    }
    setCurrentPath(normalized);
    if (normalized === "/") {
      setShowAuth(false);
      if (!authUidRef.current) {
        setShowLanding(true);
      } else {
        setShowLanding(false);
      }
    }
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const defaultDescription =
      "Clint AI adalah asisten AI untuk riset web bersitasi, penulisan dan debugging kode multi-file, pembuatan aplikasi web & mobile dengan pratinjau langsung, serta panggilan suara live.";
    let nextTitle = "Clint AI";
    let nextDescription = defaultDescription;

    if (currentPath === "/terms-of-service") {
      nextTitle = "Terms of Service — Clint AI";
      nextDescription = "Ketentuan Layanan resmi untuk penggunaan platform dan ruang kerja Clint AI.";
    } else if (currentPath === "/privacy-policy") {
      nextTitle = "Privacy Policy — Clint AI";
      nextDescription = "Kebijakan Privasi, perlindungan data pengguna, dan keamanan autentikasi Clint AI.";
    } else if (currentPath === "/blog") {
      nextTitle = "Blog — Clint AI";
      nextDescription = "Catatan rilis, arsitektur sistem, pembaruan IDE agen, dan keamanan Clint AI.";
    } else if (currentPath.startsWith("/blog/")) {
      const slug = currentPath.replace(/^\/blog\//, "");
      const post = findBlogPostBySlug(slug);
      nextTitle = post ? `${post.title} — Clint AI` : "Blog — Clint AI";
      nextDescription = post ? post.summary : nextDescription;
    } else if (showUpgradePage) {
      nextTitle = "Tingkatkan — Clint AI";
    } else if (
      !showLanding &&
      !showAuth &&
      !billingView &&
      activeConversation &&
      activeConversation.messages.length > 0 &&
      activeConversation.title.trim()
    ) {
      nextTitle = `Clint AI - ${activeConversation.title.trim()}`;
    }

    document.title = nextTitle;
    const updateMeta = (selector: string, val: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute("content", val);
    };
    updateMeta('meta[name="description"]', nextDescription);
    updateMeta('meta[property="og:title"]', nextTitle);
    updateMeta('meta[property="og:description"]', nextDescription);
    updateMeta('meta[name="twitter:title"]', nextTitle);
    updateMeta('meta[name="twitter:description"]', nextDescription);
  }, [currentPath, showLanding, showAuth, billingView, showUpgradePage, activeConversation]);

  if (currentPath === "/terms-of-service") {
    return (
      <TermsOfServicePage
        theme={preferences.theme}
        activePath={currentPath}
        onNavigate={navigateTo}
      />
    );
  }

  if (currentPath === "/privacy-policy") {
    return (
      <PrivacyPolicyPage
        theme={preferences.theme}
        activePath={currentPath}
        onNavigate={navigateTo}
      />
    );
  }

  if (currentPath === "/blog") {
    return (
      <BlogIndexPage
        theme={preferences.theme}
        activePath={currentPath}
        onNavigate={navigateTo}
      />
    );
  }

  if (currentPath.startsWith("/blog/")) {
    const rawSlug = currentPath.slice("/blog/".length);
    let decodedSlug = rawSlug;
    try {
      decodedSlug = decodeURIComponent(rawSlug);
    } catch {
      decodedSlug = rawSlug;
    }
    return (
      <BlogDetailPage
        theme={preferences.theme}
        activePath={currentPath}
        onNavigate={navigateTo}
        slug={decodedSlug}
      />
    );
  }

  if (showAuth) {
    return (
      <AuthPage
        theme={preferences.theme}
        initialError={authError}
        onBack={() => {
          pendingUpgradeAfterAuthRef.current = false;
          setAuthError(null);
          setShowAuth(false);
        }}
        onAuthenticated={(user) => {
          try {
            localStorage.setItem("clint_entered_workspace_v1", "1");
          } catch {
            // ignore storage restrictions
          }
          setAuthError(null);
          setAuthUser(user);
          setAuthReady(true);
          setShowAuth(false);
          setShowLanding(false);
        }}
      />
    );
  }

  if (!authReady && currentPath === "/") {
    return (
      <div className="app-viewport-shell bg-[var(--claude-bg)]" />
    );
  }

  if (billingView) {
    return (
      <div className="app-viewport-shell bg-[var(--claude-bg)]">
        <BillingCheckoutPage
          order={billingView.order}
          step={billingView.step}
          theme={preferences.theme}
          onBack={() => {
            setBillingView(null);
            setShowUpgradePage(true);
          }}
          onStepChange={(nextStep) =>
            setBillingView((prev) => (prev ? { ...prev, step: nextStep } : prev))
          }
          onOrderUpdated={(nextOrder) =>
            setBillingView((prev) => (prev ? { ...prev, order: nextOrder } : prev))
          }
          onSubscriptionUpdated={(nextSub) => {
            applySubscriptionSnapshot(nextSub);
            void refreshModelsAndSubscription();
          }}
          onNewOrder={() => {
            setBillingView(null);
            void handleStartUpgrade();
          }}
          onEnterWorkspace={() => {
            setBillingView(null);
            setShowUpgradePage(false);
            setShowLanding(false);
            void refreshModelsAndSubscription();
          }}
        />
      </div>
    );
  }

  if (showUpgradePage) {
    return (
      <UpgradePlanPage
        theme={preferences.theme}
        geminiLocked={subscription.geminiLocked}
        subscriptionExpiresAt={subscription.expiresAt}
        isLoading={isStartingUpgrade}
        errorMessage={billingError}
        onClearError={() => setBillingError(null)}
        onBack={() => {
          setBillingError(null);
          setShowUpgradePage(false);
        }}
        onSubscribe={() => void handleStartUpgrade()}
      />
    );
  }

  const billingErrorBanner = billingError ? (
    <div
      role="alert"
      className="fixed bottom-4 right-4 z-[60] max-w-sm rounded-2xl border border-red-500/40 bg-[#FFFFFF] dark:bg-[#242320] px-4 py-3 text-[13px] text-red-700 dark:text-red-300 shadow-xl flex items-start justify-between gap-3"
    >
      <span className="leading-relaxed">{billingError}</span>
      <button
        type="button"
        onClick={() => setBillingError(null)}
        aria-label="Tutup pemberitahuan"
        className="shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-medium hover:bg-red-500/10 cursor-pointer"
      >
        Tutup
      </button>
    </div>
  ) : null;

  if (showLanding && !isSettingsOpen && !isCallOpen) {
    return (
      <div className="app-viewport-shell bg-[var(--claude-bg)]">
        {billingErrorBanner}
        <LandingPage
          savedConversationsCount={conversations.length}
          theme={preferences.theme}
          appType={activeAppType}
          onChangeAppType={handleChangeAppType}
          selectedModel={preferences.selectedModel}
          onSelectModel={(modelId) => {
            if (subscription.geminiLocked && isPlanModelId(modelId)) {
              void handleStartUpgrade();
              return;
            }
            setPreferences((prev) => ({ ...prev, selectedModel: modelId }));
          }}
          onToggleTheme={() =>
            setPreferences((prev) => ({
              ...prev,
              theme: prev.theme === "dark" ? "light" : "dark",
            }))
          }
          onOpenAuth={() => setShowAuth(true)}
          authUserEmail={authUser?.email ?? null}
          geminiLocked={subscription.geminiLocked}
          subscriptionExpiresAt={subscription.expiresAt}
          onSubscribe={() => void handleStartUpgrade()}
          onNavigate={navigateTo}
          onEnterWorkspace={handleEnterWorkspace}
        />
      </div>
    );
  }

  const ideTaskId = activeConversation?.id || draftTaskId;
  const latestIdePhase: AgentWorkflowPhase = (() => {
    if (!activeConversation) return "idle";
    for (let i = activeConversation.messages.length - 1; i >= 0; i--) {
      const p = activeConversation.messages[i]?.taskData?.phase;
      if (p) {
        if (p === "rejected") return "error";
        return p;
      }
    }
    return isCurrentGenerating ? "analyzing" : "idle";
  })();
  const idePreviewMeta = findKnownProjectMeta(ideTaskId);
  const idePreviewUrlHint =
    activeAppType === "Mobile App"
      ? undefined
      : resolveProjectLiveUrl({
          projectSlug: idePreviewMeta.projectSlug,
          projectUrl: idePreviewMeta.projectUrl,
          previewPath: idePreviewMeta.previewPath,
        });

  return (
    <div
      className="app-viewport-shell flex bg-[var(--claude-bg)] text-[var(--claude-text)]"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingOver(false);
        if (e.dataTransfer?.files?.length) {
          handleAddAttachments(e.dataTransfer.files);
        }
      }}
    >
      {billingErrorBanner}
      <Sidebar
        isOpen={isSidebarOpen}
        onCloseMobile={() => {
          if (window.innerWidth < 1024) setIsSidebarOpen(false);
        }}
        conversations={conversations}
        activeId={activeId}
        streamingConvIds={streamingConvIds}
        onSelectConversation={handleSelectConversation}
        onNewChat={handleNewChat}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onRenameConversation={handleRenameConversation}
        onDeleteConversation={handleDeleteConversation}
      />

      <div className="flex-1 flex min-w-0 max-w-full h-full relative overflow-hidden">
        <main
          className={`flex flex-col min-w-0 max-w-full min-h-0 h-full relative overflow-hidden ${
            isIdeOpen && hasIdeProject && !activeArtifact
              ? "flex-1 lg:flex-none lg:w-[44%] xl:w-[43%] shrink-0"
              : "flex-1"
          }`}
        >
          <header className="flex items-center justify-between gap-3 px-3 sm:px-4 py-2.5 sm:py-3 shrink-0 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setIsSidebarOpen((v) => !v)}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)] shrink-0"
                title={isSidebarOpen ? "Tutup bilah sisi" : "Buka bilah sisi"}
                aria-label={isSidebarOpen ? "Tutup bilah sisi" : "Buka bilah sisi"}
              >
                <FontAwesomeIcon icon={faBars} className="text-[15px]" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setBillingError(null);
                  setShowUpgradePage(true);
                }}
                className="inline-flex items-center justify-center gap-2 h-9 px-5 sm:px-6 rounded-full bg-[#C25A38] hover:bg-[#AE4D2D] text-white text-[13px] font-medium shadow-[0_2px_10px_rgba(194,90,56,0.25)] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
                title="Tingkatkan ke Clint AI Plan"
                aria-label="Tingkatkan"
              >
                <AstroidIcon className="w-3.5 h-3.5 shrink-0" />
                <span>Tingkatkan</span>
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {activeArtifact && (
                <button
                  type="button"
                  onClick={() => setActiveArtifact(null)}
                  className="lg:hidden px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--claude-surface)] border border-[var(--claude-border)] text-[var(--claude-text)] whitespace-nowrap shrink-0"
                >
                  Tutup Artefak
                </button>
              )}
              <button
                type="button"
                onClick={handleOpenCall}
                className="w-9 h-9 flex items-center justify-center rounded-full bg-[var(--claude-surface)] hover:bg-[var(--claude-hover)] border border-[var(--claude-border)] text-[var(--claude-accent)] shadow-[0_1px_3px_rgba(0,0,0,0.04)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
                title="Panggilan suara live"
                aria-label="Mulai panggilan suara live"
              >
                <AudioLines className="w-[18px] h-[18px]" strokeWidth={2.1} />
              </button>
            </div>
          </header>

          {isEmptyState ? (
            <div className="empty-state-wrap flex-1 min-h-0 w-full max-w-full flex flex-col items-center justify-center px-3.5 sm:px-6 overflow-y-auto overflow-x-hidden">
              <div className="empty-state-inner w-full max-w-[680px] min-w-0 flex flex-col items-center">
                <div className="empty-state-hero flex flex-col items-center mb-4 sm:mb-5 text-center max-w-full min-w-0">
                  <div className="flex items-center justify-center max-w-full min-w-0">
                    <h1 className="font-serif text-[24px] sm:text-[34px] font-normal tracking-tight text-[var(--claude-text)] leading-tight break-words min-w-0">
                      {getGreeting()}
                      {preferences.userName && preferences.userName !== "Pengguna"
                        ? `, ${preferences.userName}`
                        : ""}
                    </h1>
                  </div>
                </div>

                <Composer
                  mode={activeMode}
                  onChangeMode={handleChangeMode}
                  appType={activeAppType}
                  onChangeAppType={handleChangeAppType}
                  showModeTabs
                  installedSkills={installedSkills}
                  connectedPlugins={mcpPlugins}
                  onOpenPlugins={() => setIsPluginModalOpen(true)}
                  value={composerValue}
                  onChange={setComposerValue}
                  attachments={attachments}
                  onAddAttachments={handleAddAttachments}
                  onRemoveAttachment={(id) =>
                    setAttachments((prev) => prev.filter((a) => a.id !== id))
                  }
                  deepResearch={deepResearch}
                  onToggleDeepResearch={() => setDeepResearch((v) => !v)}
                  models={models}
                  selectedModel={preferences.selectedModel}
                  onSelectModel={(modelId) => {
                    if (subscription.geminiLocked && isPlanModelId(modelId)) {
                      void handleStartUpgrade();
                      return;
                    }
                    setPreferences((prev) => ({ ...prev, selectedModel: modelId }));
                  }}
                  geminiLocked={subscription.geminiLocked}
                  onRequireUpgrade={() => void handleStartUpgrade()}
                  onSend={(overrideText) =>
                    sendMessage(
                      overrideText,
                      overrideText !== undefined ? [] : undefined,
                      activeMode,
                      activeAppType
                    )
                  }
                  onStop={handleStop}
                  isGenerating={isCurrentGenerating}
                  autoFocus={isDesktopViewport}
                  contextUsage={contextUsage}
                  maxContextTokens={maxContextTokens}
                  liveStreamDelta={
                    liveStreamUsage && activeId && liveStreamUsage.convId === activeId
                      ? liveStreamUsage
                      : undefined
                  }
                  isContextLimited={isContextLimited}
                  onContextResetCheck={checkAndResetContextUsage}
                />

                <div className="empty-starter-prompts flex flex-wrap items-center justify-center gap-2 w-full max-w-full mt-4">
                  {starterPrompts.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() =>
                        sendMessage(item.prompt, undefined, activeMode, activeAppType)
                      }
                      className="inline-flex items-center gap-2 max-w-full px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-full bg-[var(--claude-surface)] hover:bg-[var(--claude-hover)] border border-[var(--claude-border)] text-[12.5px] sm:text-[13px] font-medium text-[var(--claude-text)]/90 hover:text-[var(--claude-text)] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
                    >
                      <FontAwesomeIcon
                        icon={item.icon}
                        className="text-[12px] text-[var(--claude-accent)]"
                      />
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <>
              <div
                ref={scrollContainerRef}
                onScroll={handleScroll}
                className="flex-1 min-h-0 min-w-0 w-full max-w-full overflow-y-auto overflow-x-hidden"
              >
                <MessageList
                  messages={activeConversation.messages}
                  readingFont={preferences.readingFont}
                  appType={activeAppType}
                  onRegenerate={handleRegenerate}
                  onContinueTask={handleContinueTask}
                  onEditUserMessage={handleEditUserMessage}
                  onFeedback={handleFeedback}
                  onOpenArtifact={setActiveArtifact}
                  onOpenWorkspaceFile={handleOpenWorkspaceFile}
                  onOpenWorkspacePreview={handleOpenWorkspacePreview}
                  isGenerating={isCurrentGenerating}
                />
              </div>

              <div className="composer-dock shrink-0 w-full max-w-full min-w-0 px-3.5 sm:px-6 pt-2 border-t border-transparent bg-gradient-to-t from-[var(--claude-bg)] via-[var(--claude-bg)] to-transparent">
                <div className="w-full max-w-[740px] min-w-0 mx-auto">
                  <Composer
                    mode={activeMode}
                    onChangeMode={handleChangeMode}
                    appType={activeAppType}
                    onChangeAppType={handleChangeAppType}
                    showModeTabs={false}
                    installedSkills={installedSkills}
                    connectedPlugins={mcpPlugins}
                    onOpenPlugins={() => setIsPluginModalOpen(true)}
                    value={composerValue}
                    onChange={setComposerValue}
                    attachments={attachments}
                    onAddAttachments={handleAddAttachments}
                    onRemoveAttachment={(id) =>
                      setAttachments((prev) => prev.filter((a) => a.id !== id))
                    }
                    deepResearch={deepResearch}
                    onToggleDeepResearch={() => setDeepResearch((v) => !v)}
                    models={models}
                    selectedModel={preferences.selectedModel}
                    onSelectModel={(modelId) => {
                      if (subscription.geminiLocked && isPlanModelId(modelId)) {
                        void handleStartUpgrade();
                        return;
                      }
                      setPreferences((prev) => ({ ...prev, selectedModel: modelId }));
                    }}
                    geminiLocked={subscription.geminiLocked}
                    onRequireUpgrade={() => void handleStartUpgrade()}
                    onSend={(overrideText) =>
                      sendMessage(
                        overrideText,
                        overrideText !== undefined ? [] : undefined,
                        activeMode,
                        activeAppType
                      )
                    }
                    onStop={handleStop}
                    isGenerating={isCurrentGenerating}
                    placeholder="Mode Kerja"
                    contextUsage={contextUsage}
                    maxContextTokens={maxContextTokens}
                    liveStreamDelta={
                      liveStreamUsage && activeId && liveStreamUsage.convId === activeId
                        ? liveStreamUsage
                        : undefined
                    }
                    isContextLimited={isContextLimited}
                    onContextResetCheck={checkAndResetContextUsage}
                  />
                  <p className="composer-disclaimer text-center text-[10.5px] sm:text-[11px] leading-snug text-[var(--claude-text-muted)] mt-2 px-1 w-full max-w-full break-words text-balance">
                    Clint AI dapat membuat kesalahan. Periksa kembali informasi dan hasil verifikasi penting.
                  </p>
                </div>
              </div>
            </>
          )}

          {pendingTaskOverlay && (
            <TaskBottomOverlay
              taskId={pendingTaskOverlay.taskId}
              clarification={pendingTaskOverlay.clarification}
              isGenerating={isCurrentGenerating}
              onSubmitClarification={handleSubmitClarification}
            />
          )}
        </main>

        {activeArtifact ? (
          <ArtifactPanel
            key={activeArtifact.id}
            artifact={activeArtifact}
            theme={preferences.theme}
            onClose={() => setActiveArtifact(null)}
          />
        ) : (
          isIdeOpen &&
          hasIdeProject && (
            <>
              <div
                className="lg:hidden absolute inset-0 z-30 bg-black/40 backdrop-blur-[1px]"
                onClick={() => setIsIdeOpen(false)}
                aria-hidden="true"
              />
              <div className="absolute inset-y-0 right-0 z-40 w-[92vw] sm:w-[82vw] max-w-[740px] flex min-w-0 h-full shadow-2xl lg:static lg:inset-auto lg:z-auto lg:w-auto lg:max-w-none lg:flex-1 lg:shadow-none">
                <AgentIdePanel
                  taskId={ideTaskId}
                  theme={preferences.theme}
                  selectedModel={preferences.selectedModel}
                  appType={activeAppType}
                  workflowPhase={latestIdePhase}
                  syncSignal={ideSyncSignal}
                  resetSignal={ideResetSignal}
                  previewUrlHint={idePreviewUrlHint || undefined}
                  requestedFileOpen={ideFileOpenRequest}
                  requestedPreviewOpen={idePreviewOpenRequest}
                />
              </div>
            </>
          )
        )}
      </div>

      {isDraggingOver && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--claude-bg)]/85 backdrop-blur-xs border-2 border-dashed border-[var(--claude-accent)] m-4 rounded-3xl pointer-events-none"
          aria-hidden="true"
        >
          <div className="flex flex-col items-center gap-2.5 text-[var(--claude-text)]">
            <FontAwesomeIcon
              icon={faCloudArrowUp}
              className="text-[30px] text-[var(--claude-accent)]"
            />
            <p className="font-serif text-xl">Lepaskan file untuk melampirkan</p>
            <p className="text-xs text-[var(--claude-text-muted)]">
              Mendukung gambar, video, audio, PDF, kode, dan berbagai file lainnya
            </p>
          </div>
        </div>
      )}

      {isSettingsOpen && (
        <SettingsModal
          preferences={preferences}
          conversations={conversations}
          authUser={authUser}
          onSave={setPreferences}
          onClearAllChats={handleClearAllChats}
          onResetPreferences={handleResetPreferences}
          onSignOut={async () => {
            try {
              localStorage.removeItem("clint_entered_workspace_v1");
            } catch {
              // ignore storage restrictions
            }
            await signOutUser();
            setIsSettingsOpen(false);
            setShowLanding(true);
          }}
          onClose={() => setIsSettingsOpen(false)}
        />
      )}

      {isCallOpen && (
        <LiveCallModal
          initialVoiceId={preferences.callVoiceId || "gadis"}
          initialPace={preferences.callPace || "normal"}
          initialVoiceProvider={preferences.callVoiceProvider || "voxcpm"}
          initialVoiceEngine={preferences.callVoiceEngine || "auto"}
          initialMood={preferences.callMood || "auto"}
          initialCustomStyle={preferences.callCustomStyle || ""}
          initialCfgValue={
            typeof preferences.callCfgValue === "number" ? preferences.callCfgValue : 2.0
          }
          initialDenoise={Boolean(preferences.callDenoise)}
          userName={preferences.userName || ""}
          customInstructions={preferences.customInstructions || ""}
          memoryEnabled={preferences.memoryEnabled !== false}
          memoryGroupId={preferences.memoryGroupId || ""}
          conversationId={activeConversation?.id}
          conversationTitle={activeConversation?.title}
          initialHistory={(activeConversation?.messages || [])
            .filter((m) => !m.isError && m.content.trim().length > 0)
            .slice(-10)
            .map((m) => ({
              role: m.role,
              content: m.content.trim().slice(0, 500),
            }))}
          pastChats={
            preferences.memoryEnabled !== false
              ? buildPastChatsContext(conversations, activeConversation?.id || "", "")
              : []
          }
          preUnlockedAudioCtx={callAudioCtxRef.current}
          onChangeVoice={(callVoiceId) =>
            setPreferences((prev) => ({ ...prev, callVoiceId }))
          }
          onChangePace={(callPace: CallPace) =>
            setPreferences((prev) => ({ ...prev, callPace }))
          }
          onChangeVoiceSettings={(patch) =>
            setPreferences((prev) => ({ ...prev, ...patch }))
          }
          onClose={handleCallClose}
        />
      )}

      <PluginMarketplaceModal
        isOpen={isPluginModalOpen}
        onClose={() => setIsPluginModalOpen(false)}
        plugins={mcpPlugins}
        isLoading={isPluginsLoading}
        actionPluginId={pluginActionId}
        errorMessage={pluginModalError}
        onClearError={() => setPluginModalError(null)}
        onConnectGoogleWorkspace={handleConnectGoogleWorkspace}
        onDisconnectGoogleWorkspace={handleDisconnectGoogleWorkspace}
        onConnectThirdPartyOAuth={handleConnectThirdPartyOAuth}
        onDisconnectPlugin={handleDisconnectPlugin}
        onInsertMention={handleInsertPluginMention}
      />

      <McpConfirmationModal
        confirmation={pendingMcpConfirmation?.confirmation || null}
        isSubmitting={isConfirmingMcpAction}
        onReject={() => {
          const pending = pendingMcpConfirmation;
          setPendingMcpConfirmation(null);
          if (pending) {
            setConversations((prev) =>
              prev.map((c) =>
                c.id === pending.convId
                  ? {
                      ...c,
                      updatedAt: Date.now(),
                      messages: [
                        ...c.messages,
                        {
                          id: `msg-${Date.now().toString(36)}`,
                          role: "assistant",
                          content: `Aksi **${pending.confirmation.title}** (${pending.confirmation.pluginName}) dibatalkan oleh pengguna.`,
                          createdAt: Date.now(),
                        },
                      ],
                    }
                  : c
              )
            );
          }
        }}
        onApprove={async () => {
          const pending = pendingMcpConfirmation;
          if (!pending || isConfirmingMcpAction) return;
          setIsConfirmingMcpAction(true);
          try {
            const googleToken = getGoogleWorkspaceToken();
            const res = await apiFetch("/api/mcp/execute-confirmed", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                ...(googleToken ? { "X-Google-Access-Token": googleToken } : {}),
              },
              body: JSON.stringify({
                pluginId: pending.confirmation.pluginId,
                toolName: pending.confirmation.toolName,
                args: pending.confirmation.args,
                confirmed: true,
              }),
            });
            const data = (await res.json().catch(() => ({}))) as {
              ok?: boolean;
              result?: unknown;
              error?: string;
            };
            const summaryText = res.ok && data.ok
              ? `Aksi **${pending.confirmation.title}** pada **${pending.confirmation.pluginName}** berhasil dijalankan.\n\n\`\`\`json\n${JSON.stringify(
                  data.result ?? {},
                  null,
                  2
                ).slice(0, 1500)}\n\`\`\``
              : `Gagal menjalankan **${pending.confirmation.title}**: ${
                  data.error || "Permintaan ditolak penyedia layanan."
                }`;
            setPendingMcpConfirmation(null);
            setConversations((prev) =>
              prev.map((c) =>
                c.id === pending.convId
                  ? {
                      ...c,
                      updatedAt: Date.now(),
                      messages: [
                        ...c.messages,
                        {
                          id: `msg-${Date.now().toString(36)}`,
                          role: "assistant",
                          content: summaryText,
                          createdAt: Date.now(),
                          isError: !(res.ok && data.ok),
                        },
                      ],
                    }
                  : c
              )
            );
          } finally {
            setIsConfirmingMcpAction(false);
          }
        }}
      />
    </div>
  );
}
