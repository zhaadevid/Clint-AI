import React, { useState, useEffect, useRef, useCallback } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBars,
  faCode,
  faPenNib,
  faCompass,
  faWandMagicSparkles,
  faCloudArrowUp,
  faGlobe,
  faFlask,
  faMagnifyingGlassChart,
  faScrewdriverWrench,
} from "@fortawesome/free-solid-svg-icons";
import {
  ApprovalRequest,
  ArtifactItem,
  AttachmentItem,
  ChatMessage,
  ClarificationRequest,
  Conversation,
  FinalTaskReport,
  InstalledSkill,
  ModelOption,
  SearchActivity,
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
  loadConversations,
  saveConversations,
  loadPreferences,
  savePreferences,
} from "./utils/storage";
import { Sidebar } from "./components/Sidebar";
import { Composer } from "./components/Composer";
import { MessageList } from "./components/MessageList";
import { ArtifactPanel } from "./components/ArtifactPanel";
import { SettingsModal } from "./components/SettingsModal";
import { TaskBottomOverlay } from "./components/TaskBottomOverlay";
import { ClaudeLogo } from "./components/ClaudeLogo";

const TEXT_EXTENSIONS = new Set([
  "txt", "md", "mdx", "json", "jsonl", "csv", "tsv", "ts", "tsx", "js", "jsx",
  "mjs", "cjs", "py", "go", "rs", "java", "kt", "swift", "c", "cpp", "h", "hpp",
  "cs", "php", "rb", "sh", "bash", "zsh", "sql", "graphql", "prisma", "toml",
  "ini", "env", "conf", "cfg", "log", "html", "htm", "css", "scss", "sass",
  "less", "vue", "svelte", "astro", "xml", "svg", "yaml", "yml", "dockerfile",
  "makefile", "gitignore", "lock",
]);

const INITIAL_MODELS: ModelOption[] = [
  {
    id: "gemini-3.5-flash-lite",
    label: "Clint Core",
    provider: "built-in",
    ownedBy: "core",
    vision: true,
    tools: true,
    reasoning: true,
    webSearch: true,
    featured: true,
    requiresKey: false,
    available: true,
    description: "Multimodal penuh (gambar, PDF, audio, video) dan respons cepat",
  },
  {
    id: "gemini-4-hydrogen",
    label: "Clint 4 Hydrogen",
    provider: "built-in",
    ownedBy: "core",
    vision: true,
    tools: true,
    reasoning: true,
    webSearch: true,
    featured: true,
    requiresKey: false,
    available: true,
    description: "Penalaran mendalam, coding kompleks, dan orkestrasi agen otonom",
  },
  {
    id: "qwen/qwen3.8-max:free",
    label: "Clint 3.8 Max",
    provider: "xkiro",
    ownedBy: "qwen",
    vision: true,
    tools: true,
    reasoning: true,
    webSearch: true,
    featured: true,
    requiresKey: false,
    available: true,
    description: "Penalaran kompleks, visi, dan analisis mendalam",
  },
  {
    id: "qwen/qwen3.7-max:free",
    label: "Clint 3.7 Soul",
    provider: "xkiro",
    ownedBy: "qwen",
    vision: true,
    tools: true,
    reasoning: true,
    webSearch: true,
    featured: true,
    requiresKey: false,
    available: true,
    description: "Penulisan reflektif, logika kuat, dan sintesis terstruktur",
  },
  {
    id: "qwen/qwen3.7-plus:free",
    label: "Clint 3.7 Chart",
    provider: "xkiro",
    ownedBy: "qwen",
    vision: true,
    tools: true,
    reasoning: true,
    webSearch: true,
    featured: true,
    requiresKey: false,
    available: true,
    description: "Analisis data, diagram, dokumen visual, dan tabel",
  },
  {
    id: "qwen/qwen3.7-flash:free",
    label: "Clint 3.6 Flash",
    provider: "xkiro",
    ownedBy: "qwen",
    vision: true,
    tools: true,
    reasoning: true,
    webSearch: true,
    featured: true,
    requiresKey: false,
    available: true,
    description: "Respons cepat dengan dukungan multimodal dan tool",
  },
  {
    id: "qwen/qwen3-coder-plus:free",
    label: "Clint 3 Coder",
    provider: "xkiro",
    ownedBy: "qwen",
    vision: true,
    tools: true,
    reasoning: true,
    webSearch: true,
    featured: true,
    requiresKey: false,
    available: true,
    description: "Spesialis pemrograman penuh, arsitektur, dan debugging",
  },
  {
    id: "meta/muse-ember-1.1:free",
    label: "Clint 1.1 Omni",
    provider: "xkiro",
    ownedBy: "meta",
    vision: true,
    tools: true,
    reasoning: true,
    webSearch: true,
    featured: true,
    requiresKey: false,
    available: true,
    description: "Model serbaguna konteks panjang dan reasoning aktif",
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

const CHAT_STARTER_PROMPTS = [
  {
    icon: faCode,
    label: "Buat kode",
    prompt:
      "Buatkan contoh komponen React untuk sistem pencarian real-time dengan debounce dan penyorotan kata kunci.",
  },
  {
    icon: faPenNib,
    label: "Rapikan tulisan",
    prompt:
      "Bantu saya menulis ulang email tindak lanjut klien yang sopan, ringkas, dan persuasif dalam Bahasa Indonesia.",
  },
  {
    icon: faCompass,
    label: "Brainstorming ide",
    prompt:
      "Bantu saya brainstorming 5 konsep fitur unggulan untuk aplikasi manajemen keuangan pribadi modern.",
  },
  {
    icon: faWandMagicSparkles,
    label: "Jelaskan konsep",
    prompt:
      "Jelaskan cara kerja Server-Sent Events (SSE) dibanding WebSocket dengan analogi sederhana dan tabel perbandingan.",
  },
];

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
  {
    icon: faScrewdriverWrench,
    label: "Audit & debug situs",
    prompt:
      "Buka dan audit struktur halaman, log konsol, performa, serta aksesibilitas dari https://example.com lalu susun laporan temuan dan rekomendasi perbaikannya.",
  },
];

export default function App() {
  const [preferences, setPreferences] = useState<UserPreferences>(() =>
    loadPreferences()
  );
  const [conversations, setConversations] = useState<Conversation[]>(() =>
    loadConversations()
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draftMode, setDraftMode] = useState<WorkspaceMode>("chat");
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true
  );
  const [composerValue, setComposerValue] = useState("");
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [deepResearch, setDeepResearch] = useState(false);
  const [models, setModels] = useState<ModelOption[]>(INITIAL_MODELS);
  const [installedSkills, setInstalledSkills] = useState<InstalledSkill[]>([]);
  const [thinkingLevel] = useState<ThinkingLevel>("high");
  const [style] = useState<WritingStyle>(preferences.defaultStyle);
  const [streamingConvIds, setStreamingConvIds] = useState<
    Record<string, boolean>
  >({});
  const [activeArtifact, setActiveArtifact] = useState<ArtifactItem | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const activeStreamsRef = useRef<Map<string, AbortController>>(new Map());
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const shouldAutoScrollRef = useRef(true);

  const activeConversation =
    conversations.find((c) => c.id === activeId) || null;
  const activeMode: WorkspaceMode = activeConversation?.mode || draftMode;
  const isCurrentGenerating = Boolean(activeId && streamingConvIds[activeId]);
  const anyGenerating = Object.keys(streamingConvIds).length > 0;

  useEffect(() => {
    let active = true;
    fetch("/api/models")
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            defaultModelId?: string;
            models?: ModelOption[];
          } | null
        ) => {
          if (!active || !data?.models?.length) return;
          setModels(data.models);
          setPreferences((prev) => {
            const exists = data.models!.some((m) => m.id === prev.selectedModel);
            if (!exists && data.defaultModelId) {
              return { ...prev, selectedModel: data.defaultModelId };
            }
            return prev;
          });
        }
      )
      .catch(() => undefined);

    fetch("/api/skills")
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
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    savePreferences(preferences);
  }, [preferences]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveConversations(conversations);
    }, anyGenerating ? 500 : 120);
    return () => window.clearTimeout(timer);
  }, [conversations, anyGenerating]);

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

  const handleChangeMode = (nextMode: WorkspaceMode) => {
    setDraftMode(nextMode);
    if (activeId) {
      setConversations((prev) =>
        prev.map((c) => (c.id === activeId ? { ...c, mode: nextMode } : c))
      );
    }
  };

  const handleNewChat = () => {
    setActiveId(null);
    setActiveArtifact(null);
    setComposerValue("");
    setAttachments([]);
  };

  const handleSelectConversation = (id: string) => {
    setActiveId(id);
    setActiveArtifact(null);
    const found = conversations.find((c) => c.id === id);
    if (found?.mode) {
      setDraftMode(found.mode);
    }
  };

  const handleDeleteConversation = (id: string) => {
    activeStreamsRef.current.get(id)?.abort();
    activeStreamsRef.current.delete(id);
    setStreamingConvIds((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeId === id) {
      setActiveId(null);
      setActiveArtifact(null);
    }
  };

  const handleRenameConversation = (id: string, title: string) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title } : c))
    );
  };

  const streamAssistantTurn = async ({
    convId,
    mode,
    taskId,
    phaseAction = "start",
    existingPlan,
    userText,
    userAttachments,
    priorHistory,
    previousInteractionId,
    assistantMsgId,
    turnThinking,
    turnStyle,
  }: {
    convId: string;
    mode: WorkspaceMode;
    taskId?: string;
    phaseAction?:
      | "start"
      | "clarify_answer"
      | "approve"
      | "revise"
      | "reject"
      | "followup";
    existingPlan?: TaskPlan;
    userText: string;
    userAttachments: AttachmentItem[];
    priorHistory: ChatMessage[];
    previousInteractionId?: string;
    assistantMsgId: string;
    turnThinking: ThinkingLevel;
    turnStyle: WritingStyle;
  }) => {
    activeStreamsRef.current.get(convId)?.abort();
    const controller = new AbortController();
    activeStreamsRef.current.set(convId, controller);
    setStreamingConvIds((prev) => ({ ...prev, [convId]: true }));
    shouldAutoScrollRef.current = true;

    const endpoint = mode === "task" ? "/api/task" : "/api/chat";

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          ...(mode === "task"
            ? { taskId: taskId || convId, phaseAction, existingPlan }
            : {}),
          message: userText,
          attachments: userAttachments.map((a) => ({
            name: a.name,
            mimeType: a.mimeType,
            data: a.data,
            isText: a.isText,
          })),
          history: priorHistory.map((m) => ({
            role: m.role,
            content: m.content,
            attachments: m.attachments?.map((a) => ({
              name: a.name,
              mimeType: a.mimeType,
              data: a.data,
              isText: a.isText,
            })),
          })),
          previousInteractionId,
          thinkingLevel: turnThinking,
          style: turnStyle,
          deepResearch,
          customInstructions: preferences.customInstructions,
          model: preferences.selectedModel,
        }),
      });

      if (!response.ok || !response.body) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(
          errData.error || `Gagal menghubungi server (${response.status}).`
        );
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let receivedAnyTextOrTaskUi = false;
      let pendingText = "";
      let pendingThought = "";
      let flushTimer: number | null = null;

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
                          thinkingDurationMs:
                            textChunk && typeof m.thinkingDurationMs !== "number"
                              ? Math.max(100, Date.now() - m.createdAt)
                              : m.thinkingDurationMs,
                        }
                      : m
                  ),
                }
              : c
          )
        );
      };

      const scheduleFlush = () => {
        if (flushTimer === null) {
          flushTimer = window.setTimeout(flushBufferedDeltas, 16);
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          flushBufferedDeltas();
          break;
        }

        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
        const events = buffer.split("\n\n");
        buffer = events.pop() || "";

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
                | "meta"
                | "text"
                | "thought"
                | "activity"
                | "task_event"
                | "done"
                | "error";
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
              approval?: ApprovalRequest;
              skill?: InstalledSkill;
              files?: WorkspaceFileInfo[];
              previewEntryPath?: string;
              projectSlug?: string;
              projectUrl?: string;
              previewPath?: string;
              verification?: VerificationResult;
              report?: FinalTaskReport;
              pausedForUserInput?: boolean;
              error?: string;
            } | null = null;

            try {
              payload = JSON.parse(jsonStr);
            } catch {
              continue;
            }

            if (!payload) continue;

            if (payload.type === "meta" && payload.interactionId) {
              setConversations((prev) =>
                prev.map((c) =>
                  c.id === convId
                    ? {
                        ...c,
                        messages: c.messages.map((m) =>
                          m.id === assistantMsgId
                            ? { ...m, interactionId: payload.interactionId }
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
                            thinkingDurationMs:
                              incoming.status === "done"
                                ? Math.max(100, Date.now() - m.createdAt)
                                : m.thinkingDurationMs,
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
                const pSlug = payload.projectSlug;
                const pUrl = payload.projectUrl;
                const pPath = payload.previewPath;
                updateTaskData(
                  (prev) => ({
                    ...prev,
                    taskId: tid,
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
              } else if (payload.event === "approval" && payload.approval) {
                const approval = payload.approval;
                updateTaskData((prev) => ({
                  ...prev,
                  phase: "awaiting_approval",
                  approval,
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
                const previewEntryPath = payload.previewEntryPath;
                const pSlug = payload.projectSlug;
                const pUrl = payload.projectUrl;
                const pPath = payload.previewPath;
                updateTaskData((prev) => ({
                  ...prev,
                  workspaceFiles: files,
                  previewEntryPath: previewEntryPath || prev.previewEntryPath,
                  projectSlug: pSlug || prev.projectSlug,
                  projectUrl: pUrl || prev.projectUrl,
                  previewPath: pPath || prev.previewPath,
                }));
              } else if (payload.event === "verification" && payload.verification) {
                const ver = payload.verification;
                updateTaskData((prev) => ({
                  ...prev,
                  phase: "verifying",
                  verification: ver,
                }));
              } else if (payload.event === "final_report" && payload.report) {
                const report = payload.report;
                updateTaskData((prev) => ({
                  ...prev,
                  phase: "completed",
                  finalReport: report,
                  projectSlug: report.projectSlug || prev.projectSlug,
                  projectUrl: report.projectUrl || prev.projectUrl,
                  previewPath: report.previewPath || prev.previewPath,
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
              throw new Error(payload.error || "Terjadi kesalahan pada AI.");
            } else if (payload.type === "done") {
              flushBufferedDeltas();
              if (payload.pausedForUserInput) {
                receivedAnyTextOrTaskUi = true;
              }
            }
          }
        }
      }

      flushBufferedDeltas();

      if (!receivedAnyTextOrTaskUi) {
        throw new Error(
          "Tidak ada respons yang diterima dari server. Silakan coba lagi."
        );
      }
    } catch (err) {
      if ((err as Error)?.name === "AbortError") {
        // User stopped streaming cleanly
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
                          content: m.content || message,
                          isError: !m.content,
                          isStreaming: false,
                        }
                      : m
                  ),
                }
              : c
          )
        );
      }
    } finally {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        isStreaming: false,
                        thinkingDurationMs:
                          typeof m.thinkingDurationMs === "number"
                            ? m.thinkingDurationMs
                            : Math.max(100, Date.now() - m.createdAt),
                      }
                    : m
                ),
              }
            : c
        )
      );
      if (activeStreamsRef.current.get(convId) === controller) {
        activeStreamsRef.current.delete(convId);
        setStreamingConvIds((prev) => {
          if (!prev[convId]) return prev;
          const next = { ...prev };
          delete next[convId];
          return next;
        });
      }
    }
  };

  const generateAutoTitle = async (convId: string, firstMessage: string) => {
    try {
      const res = await fetch("/api/title", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: firstMessage }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { title?: string };
      if (data.title) {
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, title: data.title! } : c))
        );
      }
    } catch {
      // Fallback title already set
    }
  };

  const sendMessage = async (
    overrideText?: string,
    extraAttachments?: AttachmentItem[],
    explicitMode?: WorkspaceMode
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

    const effectiveMode = explicitMode || activeMode;
    const now = Date.now();
    const userMsg: ChatMessage = {
      id: makeId(),
      role: "user",
      content: text,
      attachments: currentAttachments.length > 0 ? currentAttachments : undefined,
      createdAt: now,
    };

    const isNewConv = !activeId;
    let targetConvId = activeId || makeId();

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
            },
          }
        : {}),
    };

    let priorHistory: ChatMessage[] = [];
    let prevInteractionId: string | undefined;
    let isFirstTurn = false;

    if (isNewConv) {
      isFirstTurn = true;
      const initialTitle =
        text.slice(0, 42) || currentAttachments[0]?.name || "Sesi Baru";
      const newConv: Conversation = {
        id: targetConvId,
        title: initialTitle,
        mode: effectiveMode,
        messages: [userMsg, assistantPlaceholder],
        createdAt: now,
        updatedAt: now,
        thinkingLevel,
        style,
      };
      setConversations((prev) => [newConv, ...prev]);
      setActiveId(targetConvId);
    } else {
      const existing = conversations.find((c) => c.id === targetConvId);
      priorHistory = existing?.messages || [];
      isFirstTurn = priorHistory.length === 0;
      const lastAssistant = [...priorHistory]
        .reverse()
        .find((m) => m.role === "assistant" && m.interactionId && !m.isError);
      prevInteractionId = lastAssistant?.interactionId;

      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                mode: effectiveMode,
                updatedAt: now,
                thinkingLevel,
                style,
                messages: [...c.messages, userMsg, assistantPlaceholder],
              }
            : c
        )
      );
    }

    if (!overrideText || extraAttachments !== undefined) {
      setComposerValue("");
      setAttachments([]);
    }

    await streamAssistantTurn({
      convId: targetConvId,
      mode: effectiveMode,
      taskId: targetConvId,
      phaseAction: isFirstTurn ? "start" : "followup",
      userText: text,
      userAttachments: currentAttachments,
      priorHistory,
      previousInteractionId: prevInteractionId,
      assistantMsgId,
      turnThinking: thinkingLevel,
      turnStyle: style,
    });

    if (isFirstTurn && text) {
      generateAutoTitle(targetConvId, text);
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

    const lastAssistant = [...updatedPrior]
      .reverse()
      .find((m) => m.role === "assistant" && m.interactionId && !m.isError);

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
      mode: "task",
      taskId,
      phaseAction: "clarify_answer",
      userText: formattedAnswers,
      userAttachments: [],
      priorHistory: updatedPrior,
      previousInteractionId: lastAssistant?.interactionId,
      assistantMsgId: newAssistantId,
      turnThinking: thinkingLevel,
      turnStyle: style,
    });
  };

  const handleRespondApproval = async (
    taskId: string,
    approvalId: string,
    decision: "approved" | "revised" | "rejected",
    note?: string
  ) => {
    if (!activeConversation || streamingConvIds[activeConversation.id]) return;

    const targetMsg = activeConversation.messages.find(
      (m) => m.taskData?.approval?.id === approvalId
    );
    const existingPlan = targetMsg?.taskData?.plan;

    const updatedMessages = activeConversation.messages.map((m) =>
      m.taskData?.approval?.id === approvalId
        ? {
            ...m,
            taskData: {
              ...m.taskData,
              phase:
                decision === "rejected"
                  ? ("rejected" as const)
                  : m.taskData.phase,
              approval: {
                ...m.taskData.approval,
                status: decision,
                userNote: note,
              },
            },
          }
        : m
    );

    if (decision === "rejected") {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversation.id
            ? { ...c, updatedAt: Date.now(), messages: updatedMessages }
            : c
        )
      );
      return;
    }

    const userPrompt =
      decision === "approved"
        ? "Saya menyetujui rencana di atas. Silakan instal skill yang dibutuhkan, jalankan seluruh langkah secara mandiri, verifikasi hasil, dan susun laporan akhir."
        : `Mohon revisi rencana dengan catatan berikut sebelum eksekusi: ${note || ""}`;

    const now = Date.now();
    const userMsg: ChatMessage = {
      id: makeId(),
      role: "user",
      content:
        decision === "approved"
          ? "Setuju, silakan jalankan rencana ini."
          : `Revisi rencana: ${note || ""}`,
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
        phase: decision === "approved" ? "executing" : "planning",
        ...(existingPlan ? { plan: existingPlan } : {}),
      },
    };

    const lastAssistant = [...updatedMessages]
      .reverse()
      .find((m) => m.role === "assistant" && m.interactionId && !m.isError);

    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversation.id
          ? {
              ...c,
              updatedAt: now,
              messages: [...updatedMessages, userMsg, assistantPlaceholder],
            }
          : c
      )
    );

    await streamAssistantTurn({
      convId: activeConversation.id,
      mode: "task",
      taskId,
      phaseAction: decision === "approved" ? "approve" : "revise",
      existingPlan,
      userText: userPrompt,
      userAttachments: [],
      priorHistory: updatedMessages,
      previousInteractionId: lastAssistant?.interactionId,
      assistantMsgId: newAssistantId,
      turnThinking: thinkingLevel,
      turnStyle: style,
    });
  };

  const handleOpenWorkspaceFile = async (
    taskId: string,
    file: WorkspaceFileInfo
  ) => {
    try {
      const res = await fetch(
        `/api/workspace/${encodeURIComponent(taskId)}/files?path=${encodeURIComponent(file.path)}`
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        path: string;
        content: string;
        language: string;
      };
      setActiveArtifact({
        id: `${taskId}-${data.path}`,
        title: data.path,
        language: data.language,
        code: data.content,
        previewUrl:
          data.language === "html"
            ? `/preview/${encodeURIComponent(taskId)}/${data.path}`
            : undefined,
      });
    } catch {
      // Ignore fetch failure
    }
  };

  const handleOpenWorkspacePreview = async (
    taskId: string,
    entryPath: string
  ) => {
    let code = "";
    try {
      const res = await fetch(
        `/api/workspace/${encodeURIComponent(taskId)}/files?path=${encodeURIComponent(entryPath)}`
      );
      if (res.ok) {
        const data = (await res.json()) as { content?: string };
        code = data.content || "";
      }
    } catch {
      // Ignore
    }
    setActiveArtifact({
      id: `${taskId}-preview-${entryPath}`,
      title: entryPath,
      language: "html",
      code,
      previewUrl: `/preview/${encodeURIComponent(taskId)}/${entryPath}`,
    });
  };

  const handleRegenerate = async (assistantMessageId: string) => {
    if (!activeConversation || streamingConvIds[activeConversation.id]) return;
    const idx = activeConversation.messages.findIndex(
      (m) => m.id === assistantMessageId
    );
    if (idx <= 0) return;

    const userMsg = activeConversation.messages[idx - 1];
    if (!userMsg || userMsg.role !== "user") return;

    const priorHistory = activeConversation.messages.slice(0, idx - 1);
    const prevAssistant = [...priorHistory]
      .reverse()
      .find((m) => m.role === "assistant" && m.interactionId && !m.isError);

    const newAssistantId = makeId();
    const freshPlaceholder: ChatMessage = {
      id: newAssistantId,
      role: "assistant",
      content: "",
      thought: "",
      createdAt: Date.now(),
      isStreaming: true,
    };

    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversation.id
          ? {
              ...c,
              updatedAt: Date.now(),
              messages: [
                ...activeConversation.messages.slice(0, idx),
                freshPlaceholder,
              ],
            }
          : c
      )
    );

    const existingPlan = [...priorHistory]
      .reverse()
      .find((m) => m.taskData?.plan)?.taskData?.plan;

    await streamAssistantTurn({
      convId: activeConversation.id,
      mode: activeConversation.mode || "chat",
      taskId: activeConversation.id,
      phaseAction: idx <= 1 ? "start" : "followup",
      existingPlan,
      userText: userMsg.content,
      userAttachments: userMsg.attachments || [],
      priorHistory,
      previousInteractionId: prevAssistant?.interactionId,
      assistantMsgId: newAssistantId,
      turnThinking: thinkingLevel,
      turnStyle: style,
    });
  };

  const handleEditUserMessage = async (
    messageId: string,
    newContent: string
  ) => {
    if (!activeConversation || streamingConvIds[activeConversation.id]) return;
    const idx = activeConversation.messages.findIndex((m) => m.id === messageId);
    if (idx < 0) return;

    const oldUserMsg = activeConversation.messages[idx];
    const priorHistory = activeConversation.messages.slice(0, idx);
    const prevAssistant = [...priorHistory]
      .reverse()
      .find((m) => m.role === "assistant" && m.interactionId && !m.isError);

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
    };

    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversation.id
          ? {
              ...c,
              updatedAt: Date.now(),
              messages: [...priorHistory, updatedUserMsg, freshPlaceholder],
            }
          : c
      )
    );

    await streamAssistantTurn({
      convId: activeConversation.id,
      mode: activeConversation.mode || "chat",
      taskId: activeConversation.id,
      phaseAction: idx === 0 ? "start" : "followup",
      userText: newContent,
      userAttachments: oldUserMsg.attachments || [],
      priorHistory,
      previousInteractionId: prevAssistant?.interactionId,
      assistantMsgId: newAssistantId,
      turnThinking: thinkingLevel,
      turnStyle: style,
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
  };

  const isEmptyState =
    !activeConversation || activeConversation.messages.length === 0;
  const starterPrompts =
    activeMode === "task" ? TASK_STARTER_PROMPTS : CHAT_STARTER_PROMPTS;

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
      if (td.approval?.status === "pending") {
        return {
          taskId: td.taskId,
          approval: td.approval,
        };
      }
    }
    return null;
  })();

  return (
    <div
      className="flex h-screen w-full overflow-hidden bg-[var(--claude-bg)] text-[var(--claude-text)]"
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

      <div className="flex-1 flex min-w-0 h-full relative">
        <main className="flex-1 flex flex-col min-w-0 h-full relative overflow-x-hidden">
          <header className="flex items-center justify-between gap-4 px-4 py-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setIsSidebarOpen((v) => !v)}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
                title={isSidebarOpen ? "Tutup bilah sisi" : "Buka bilah sisi"}
                aria-label={isSidebarOpen ? "Tutup bilah sisi" : "Buka bilah sisi"}
              >
                <FontAwesomeIcon icon={faBars} className="text-[15px]" />
              </button>
            </div>

            {activeArtifact && (
              <button
                type="button"
                onClick={() => setActiveArtifact(null)}
                className="lg:hidden px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--claude-surface)] border border-[var(--claude-border)] text-[var(--claude-text)] whitespace-nowrap shrink-0"
              >
                Tutup Artefak
              </button>
            )}
          </header>

          {isEmptyState ? (
            <div className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 pb-14 overflow-y-auto">
              <div className="w-full max-w-[680px] flex flex-col items-center">
                <div className="flex flex-col items-center mb-5 text-center">
                  <div className="flex items-center gap-3.5">
                    <ClaudeLogo className="w-9 h-9 shrink-0" />
                    <h1 className="font-serif text-[28px] sm:text-[34px] font-normal tracking-tight text-[var(--claude-text)] leading-tight">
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
                  showModeTabs
                  installedSkills={installedSkills}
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
                  onSelectModel={(modelId) =>
                    setPreferences((prev) => ({ ...prev, selectedModel: modelId }))
                  }
                  onSend={() => sendMessage()}
                  onStop={handleStop}
                  isGenerating={isCurrentGenerating}
                  autoFocus
                />

                <div className="flex flex-wrap items-center justify-center gap-2 w-full mt-4">
                  {starterPrompts.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => sendMessage(item.prompt, undefined, activeMode)}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[var(--claude-surface)] hover:bg-[var(--claude-hover)] border border-[var(--claude-border)] text-[13px] font-medium text-[var(--claude-text)]/90 hover:text-[var(--claude-text)] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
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
                className="flex-1 overflow-y-auto overflow-x-hidden"
              >
                <MessageList
                  messages={activeConversation.messages}
                  readingFont={preferences.readingFont}
                  onRegenerate={handleRegenerate}
                  onEditUserMessage={handleEditUserMessage}
                  onFeedback={handleFeedback}
                  onOpenArtifact={setActiveArtifact}
                  onSubmitClarification={handleSubmitClarification}
                  onRespondApproval={handleRespondApproval}
                  onOpenWorkspaceFile={handleOpenWorkspaceFile}
                  onOpenWorkspacePreview={handleOpenWorkspacePreview}
                  isGenerating={isCurrentGenerating}
                />
              </div>

              <div className="shrink-0 px-4 sm:px-6 pb-3.5 pt-2 border-t border-transparent bg-gradient-to-t from-[var(--claude-bg)] via-[var(--claude-bg)] to-transparent">
                <div className="w-full max-w-[740px] mx-auto">
                  <Composer
                    mode={activeMode}
                    onChangeMode={handleChangeMode}
                    showModeTabs={false}
                    installedSkills={installedSkills}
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
                    onSelectModel={(modelId) =>
                      setPreferences((prev) => ({ ...prev, selectedModel: modelId }))
                    }
                    onSend={() => sendMessage()}
                    onStop={handleStop}
                    isGenerating={isCurrentGenerating}
                    placeholder={
                      activeMode === "task" ? "Mode Tugas" : "Mode Obrolan"
                    }
                  />
                  <p className="text-center text-[11px] text-[var(--claude-text-muted)] mt-2">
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
              approval={pendingTaskOverlay.approval}
              isGenerating={isCurrentGenerating}
              onSubmitClarification={handleSubmitClarification}
              onRespondApproval={handleRespondApproval}
            />
          )}
        </main>

        {activeArtifact && (
          <ArtifactPanel
            key={activeArtifact.id}
            artifact={activeArtifact}
            onClose={() => setActiveArtifact(null)}
          />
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
          onSave={setPreferences}
          onClose={() => setIsSettingsOpen(false)}
        />
      )}
    </div>
  );
}
