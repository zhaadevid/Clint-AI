import React, { useState, useEffect, useRef, useCallback } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBars,
  faCode,
  faPenNib,
  faCompass,
  faWandMagicSparkles,
  faCloudArrowUp,
  faPenToSquare,
} from "@fortawesome/free-solid-svg-icons";
import {
  ArtifactItem,
  AttachmentItem,
  ChatMessage,
  Conversation,
  ModelOption,
  SearchActivity,
  ThinkingLevel,
  UserPreferences,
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
    description: "Multimodal penuh (gambar, PDF, audio, video) dan penalaran cepat",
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

  // Fallback for arbitrary binary files so AI receives file metadata & readable excerpt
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

const STARTER_PILLS = [
  {
    icon: faCode,
    label: "Buat kode",
    prompt:
      "Buatkan halaman landing page portofolio arsitek minimalis dalam satu file HTML lengkap dengan CSS modern agar bisa langsung dipratinjau.",
  },
  {
    icon: faPenNib,
    label: "Rapikan tulisan",
    prompt:
      "Bantu saya menulis ulang email tindak lanjut klien yang sopan, ringkas, dan persuasif dalam Bahasa Indonesia.",
  },
  {
    icon: faCompass,
    label: "Rancang strategi",
    prompt:
      "Bantu saya menyusun rencana proyek aplikasi manajemen keuangan pribadi dari nol secara bertahap dan terstruktur.",
  },
  {
    icon: faWandMagicSparkles,
    label: "Jelaskan konsep",
    prompt:
      "Jelaskan cara kerja Server-Sent Events (SSE) dibanding WebSocket dengan analogi sederhana dan tabel perbandingan.",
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
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true
  );
  const [composerValue, setComposerValue] = useState("");
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [deepResearch, setDeepResearch] = useState(false);
  const [models, setModels] = useState<ModelOption[]>(INITIAL_MODELS);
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

  const handleNewChat = () => {
    // Keep any existing chat stream running smoothly in the background
    setActiveId(null);
    setActiveArtifact(null);
    setComposerValue("");
    setAttachments([]);
  };

  const handleSelectConversation = (id: string) => {
    // Keep any existing chat stream running smoothly in the background
    setActiveId(id);
    setActiveArtifact(null);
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
    userText,
    userAttachments,
    priorHistory,
    previousInteractionId,
    assistantMsgId,
    turnThinking,
    turnStyle,
  }: {
    convId: string;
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

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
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
      let receivedAnyText = false;
      let pendingText = "";
      let pendingThought = "";
      let flushTimer: number | null = null;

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
              type: "meta" | "text" | "thought" | "activity" | "done" | "error";
              interactionId?: string;
              text?: string;
              activity?: SearchActivity;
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
            } else if (payload.type === "text" && payload.text) {
              receivedAnyText = true;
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
            }
          }
        }
      }

      flushBufferedDeltas();

      if (!receivedAnyText) {
        throw new Error(
          "Tidak ada respons teks yang diterima dari server. Silakan coba lagi."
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
    extraAttachments?: AttachmentItem[]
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
    };

    let targetConvId = activeId;
    let priorHistory: ChatMessage[] = [];
    let prevInteractionId: string | undefined;
    let isFirstTurn = false;

    if (!targetConvId) {
      isFirstTurn = true;
      targetConvId = makeId();
      const initialTitle =
        text.slice(0, 42) || currentAttachments[0]?.name || "Analisis Suara";
      const newConv: Conversation = {
        id: targetConvId,
        title: initialTitle,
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

    await streamAssistantTurn({
      convId: activeConversation.id,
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
                <div className="flex items-center gap-3.5 mb-7 text-center">
                  <ClaudeLogo className="w-9 h-9 shrink-0" />
                  <h1 className="font-serif text-[28px] sm:text-[34px] font-normal tracking-tight text-[var(--claude-text)] leading-tight">
                    {getGreeting()}
                    {preferences.userName && preferences.userName !== "Pengguna"
                      ? `, ${preferences.userName}`
                      : ""}
                  </h1>
                </div>

                <Composer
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
                  placeholder="Tanya apa saja kepada Claude..."
                  autoFocus
                />

                {/* Neat Interactive Starter Pills */}
                <div className="flex flex-wrap items-center justify-center gap-2 w-full mt-4">
                  {STARTER_PILLS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => sendMessage(item.prompt)}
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
                  isGenerating={isCurrentGenerating}
                />
              </div>

              <div className="shrink-0 px-4 sm:px-6 pb-3.5 pt-4 border-t border-transparent bg-gradient-to-t from-[var(--claude-bg)] via-[var(--claude-bg)] to-transparent">
                <div className="w-full max-w-[740px] mx-auto">
                  <Composer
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
                    placeholder="Balas percakapan..."
                  />
                  <p className="text-center text-[11px] text-[var(--claude-text-muted)] mt-2">
                    Claude dapat membuat kesalahan. Periksa kembali informasi penting.
                  </p>
                </div>
              </div>
            </>
          )}

          {/* Floating Bottom-Right New Chat Button (compact width, taller height, rounded) */}
          <button
            type="button"
            onClick={handleNewChat}
            className={`fixed z-30 right-4 sm:right-6 ${
              isEmptyState ? "bottom-5" : "bottom-[136px] min-[1180px]:bottom-6"
            } ${
              activeArtifact
                ? "hidden lg:inline-flex lg:right-[calc(46%+1.5rem)] xl:right-[calc(48%+1.5rem)]"
                : "inline-flex"
            } h-12 px-3.5 items-center gap-2 rounded-full bg-[var(--claude-surface)] hover:bg-[var(--claude-hover)] border border-[var(--claude-border)] text-[13px] font-medium text-[var(--claude-text)] shadow-[0_4px_18px_rgba(0,0,0,0.1)] dark:shadow-[0_4px_20px_rgba(0,0,0,0.38)] transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]`}
            title="Percakapan baru"
            aria-label="New Chat"
          >
            <FontAwesomeIcon
              icon={faPenToSquare}
              className="text-[13px] text-[var(--claude-accent)] shrink-0"
            />
            <span>New Chat</span>
          </button>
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
