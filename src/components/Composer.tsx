import React, { useRef, useState, useEffect, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import { apiFetch } from "../lib/firebaseAuth";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { ArrowRight, Check, ChevronDown, ChevronUp, Plug } from "lucide-react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowUp,
  faStop,
  faPlus,
  faFileArrowUp,
  faGlobe,
  faCheck,
  faXmark,
  faFileLines,
  faMicrophone,
  faSpinner,
  faVideo,
} from "@fortawesome/free-solid-svg-icons";
import {
  AttachmentItem,
  InstalledSkill,
  McpPluginStatus,
  ModelOption,
  WorkspaceMode,
} from "../types/chat";
import { PluginBrandIcon } from "./PluginIcons";
import {
  AnimatedText,
  GEMINI_VARIANT_OPTIONS,
  getAgentByModelId,
  getSelectedModelDisplayLabel,
  PROMPT_AGENTS,
  PromptAppType,
} from "./PromptAgentTextarea";
import { ContextLimitMenu } from "./ContextLimitMenu";
import {
  ContextUsageState,
  MAX_CONTEXT_TOKENS,
  formatLimitWaitMessage,
  getRemainingResetMs,
} from "../utils/contextLimit";

interface ComposerProps {
  mode: WorkspaceMode;
  onChangeMode: (mode: WorkspaceMode) => void;
  appType?: PromptAppType;
  onChangeAppType?: (appType: PromptAppType) => void;
  showModeTabs?: boolean;
  installedSkills?: InstalledSkill[];
  connectedPlugins?: McpPluginStatus[];
  onOpenPlugins?: () => void;
  value: string;
  onChange: (value: string) => void;
  attachments: AttachmentItem[];
  onAddAttachments: (files: FileList | File[]) => void;
  onRemoveAttachment: (id: string) => void;
  deepResearch: boolean;
  onToggleDeepResearch: () => void;
  models?: ModelOption[];
  selectedModel: string;
  onSelectModel: (modelId: string) => void;
  onSend: (overrideText?: string) => void;
  onStop: () => void;
  isGenerating: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  contextUsage?: ContextUsageState;
  isContextLimited?: boolean;
  onContextResetCheck?: () => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  onspeechstart?: (() => void) | null;
  onspeechend?: (() => void) | null;
  onsoundstart?: (() => void) | null;
  onsoundend?: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const WAVE_BAR_COUNT = 26;
const BAR_HEIGHT_CLASSES = [
  "h-1",
  "h-1.5",
  "h-2",
  "h-2.5",
  "h-3",
  "h-3.5",
  "h-4",
  "h-5",
  "h-6",
  "h-7",
  "h-8",
  "h-9",
];

type VoiceStopAction = "cancel" | "insert" | "send";

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function isMobileBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

function appendTranscript(base: string, addition: string): string {
  const cleanAdd = addition.replace(/\s+/g, " ").trim();
  if (!cleanAdd) return base.trim();
  const cleanBase = base.replace(/\s+/g, " ").trim();
  return cleanBase ? `${cleanBase} ${cleanAdd}` : cleanAdd;
}

function mergeFinalUtterances(parts: string[]): string {
  const merged: string[] = [];
  for (const raw of parts) {
    const clean = raw.replace(/\s+/g, " ").trim();
    if (!clean) continue;
    const prev = merged[merged.length - 1];
    if (!prev) {
      merged.push(clean);
      continue;
    }
    const prevLower = prev.toLowerCase();
    const cleanLower = clean.toLowerCase();
    if (cleanLower === prevLower) {
      continue;
    }
    if (cleanLower.startsWith(`${prevLower} `)) {
      merged[merged.length - 1] = clean;
      continue;
    }
    merged.push(clean);
  }
  return merged.join(" ");
}

function findActiveAtMention(
  text: string,
  caretPos: number
): { start: number; end: number; query: string } | null {
  const safeCaret = Math.max(0, Math.min(caretPos, text.length));
  const before = text.slice(0, safeCaret);
  const match = before.match(/(^|\s)@([^\s@]*)$/);
  if (!match) return null;
  const query = match[2] || "";
  const atIndex = safeCaret - query.length - 1;
  return {
    start: atIndex,
    end: safeCaret,
    query,
  };
}

export const Composer: React.FC<ComposerProps> = ({
  mode,
  onChangeMode,
  appType: controlledAppType,
  onChangeAppType,
  showModeTabs = true,
  connectedPlugins = [],
  onOpenPlugins,
  value,
  onChange,
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  deepResearch,
  onToggleDeepResearch,
  selectedModel,
  onSelectModel,
  onSend,
  onStop,
  isGenerating,
  placeholder,
  autoFocus = false,
  contextUsage,
  isContextLimited = false,
  onContextResetCheck,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [agentMenuOpen, setAgentMenuOpen] = useState(false);
  const [mentionMatch, setMentionMatch] = useState<{
    start: number;
    end: number;
    query: string;
  } | null>(null);
  const [mentionHighlightIdx, setMentionHighlightIdx] = useState(0);
  const [internalAppType, setInternalAppType] = useState<PromptAppType>("Web App");
  const appType = controlledAppType ?? internalAppType;
  const [isListening, setIsListening] = useState(false);
  const [isPreparingAudio, setIsPreparingAudio] = useState(false);
  const [interimVoiceText, setInterimVoiceText] = useState("");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [barLevels, setBarLevels] = useState<number[]>(() =>
    Array(WAVE_BAR_COUNT).fill(0)
  );

  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const onSendRef = useRef(onSend);
  const attachmentsCountRef = useRef(attachments.length);
  const isMountedRef = useRef(true);
  const voiceSessionRef = useRef(0);
  const committedBeforeRestartRef = useRef("");
  const finalSpeechRef = useRef("");
  const interimRef = useRef("");
  const listeningRef = useRef(false);
  const stoppingRef = useRef(false);
  const speechActiveRef = useRef(false);
  const speechPulseRef = useRef(0);
  const speechErrorRef = useRef<string | null>(null);
  const serverTranscribeDisabledRef = useRef(false);
  const rapidRestartCountRef = useRef(0);
  const lastStartTimeRef = useRef(0);
  const restartTimerRef = useRef<number | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const freqDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const rafIdRef = useRef<number>(0);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const transcribeAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onSendRef.current = onSend;
  }, [onSend]);

  useEffect(() => {
    attachmentsCountRef.current = attachments.length;
  }, [attachments.length]);

  const resizeTextarea = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    const vh = window.visualViewport?.height || window.innerHeight || 800;
    const maxH = vh < 460 ? 96 : vh < 620 ? 132 : 210;
    el.style.height = "auto";
    const nextHeight = Math.min(Math.max(el.scrollHeight, 26), maxH);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > maxH ? "auto" : "hidden";
  }, []);

  useEffect(() => {
    resizeTextarea();
  }, [value, resizeTextarea]);

  useEffect(() => {
    const vv = window.visualViewport;
    window.addEventListener("resize", resizeTextarea);
    vv?.addEventListener("resize", resizeTextarea);
    return () => {
      window.removeEventListener("resize", resizeTextarea);
      vv?.removeEventListener("resize", resizeTextarea);
    };
  }, [resizeTextarea]);

  // Keep controlled or internal appType intact across mode/message transitions

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
        setAgentMenuOpen(false);
        setMentionMatch(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setAgentMenuOpen(false);
        setMentionMatch(null);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, []);

  useEffect(() => {
    if (!voiceError) return;
    const id = window.setTimeout(() => {
      setVoiceError(null);
    }, 6000);
    return () => window.clearTimeout(id);
  }, [voiceError]);

  const hasBuiltInGemini = true;
  const hasBuiltInGeminiRef = useRef(hasBuiltInGemini);
  useEffect(() => {
    hasBuiltInGeminiRef.current = hasBuiltInGemini;
  }, [hasBuiltInGemini]);

  const releaseMicHardware = useCallback(() => {
    analyserRef.current = null;
    freqDataRef.current = null;
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
  }, []);

  const cleanupAudioVisuals = useCallback(() => {
    if (rafIdRef.current) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = 0;
    }
    speechActiveRef.current = false;
    speechPulseRef.current = 0;
    releaseMicHardware();
    if (isMountedRef.current) {
      setBarLevels(Array(WAVE_BAR_COUNT).fill(0));
    }
  }, [releaseMicHardware]);

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const getCollectedTranscript = useCallback(
    () => appendTranscript(finalSpeechRef.current, interimRef.current).trim(),
    []
  );

  const resetTranscriptBuffers = useCallback(() => {
    committedBeforeRestartRef.current = "";
    finalSpeechRef.current = "";
    interimRef.current = "";
    if (isMountedRef.current) {
      setInterimVoiceText("");
    }
  }, []);

  const detachRecognition = useCallback((rec: SpeechRecognitionLike) => {
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    rec.onspeechstart = null;
    rec.onspeechend = null;
    rec.onsoundstart = null;
    rec.onsoundend = null;
  }, []);

  const finalizeVoiceTranscript = useCallback(
    (
      transcriptText: string,
      action: Exclude<VoiceStopAction, "cancel">,
      fallbackError?: string | null
    ) => {
      if (!isMountedRef.current) return;
      const cleanTranscript = transcriptText.trim();
      const emptyMessage =
        fallbackError ||
        "Tidak ada ucapan yang terdeteksi. Coba bicara lebih jelas sebelum mengirim.";
      if (action === "send") {
        const combined = appendTranscript(valueRef.current, cleanTranscript).trim();
        if (combined || attachmentsCountRef.current > 0) {
          onSendRef.current(combined);
        } else {
          setVoiceError(emptyMessage);
        }
        return;
      }
      if (cleanTranscript) {
        onChangeRef.current(appendTranscript(valueRef.current, cleanTranscript));
        window.requestAnimationFrame(() => {
          textareaRef.current?.focus();
        });
      } else {
        setVoiceError(emptyMessage);
      }
    },
    []
  );

  const startWaveLoop = useCallback(() => {
    if (rafIdRef.current) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = 0;
    }
    const center = (WAVE_BAR_COUNT - 1) / 2;

    const tick = () => {
      if (!listeningRef.current) return;
      const analyser = analyserRef.current;
      const freqData = freqDataRef.current;
      const now = performance.now();

      if (analyser && freqData) {
        analyser.getByteFrequencyData(freqData);
        let sum = 0;
        const voiceBins = Math.min(freqData.length, 16);
        for (let i = 0; i < voiceBins; i++) {
          sum += freqData[i];
        }
        const avgVolume = sum / (voiceBins * 255);

        const nextLevels = Array.from({ length: WAVE_BAR_COUNT }, (_, idx) => {
          const distFromCenter = Math.abs(idx - center) / center;
          const binIdx = Math.min(
            freqData.length - 1,
            Math.floor(distFromCenter * (voiceBins - 1))
          );
          const binEnergy = freqData[binIdx] / 255;
          const envelope = 1 - distFromCenter * 0.45;
          const idleBreath =
            avgVolume < 0.015
              ? (Math.sin(now * 0.0055 + idx * 0.5) * 0.5 + 0.5) * 0.1
              : 0;
          const combined =
            Math.max(binEnergy * 0.78 + avgVolume * 0.65, idleBreath) * envelope;
          return Math.min(
            BAR_HEIGHT_CLASSES.length - 1,
            Math.max(
              0,
              Math.round(combined * (BAR_HEIGHT_CLASSES.length - 1) * 1.45)
            )
          );
        });
        setBarLevels(nextLevels);
      } else {
        speechPulseRef.current = Math.max(0, speechPulseRef.current * 0.92);
        const activity = speechActiveRef.current
          ? Math.max(0.55, speechPulseRef.current)
          : speechPulseRef.current;

        const nextLevels = Array.from({ length: WAVE_BAR_COUNT }, (_, idx) => {
          const distFromCenter = Math.abs(idx - center) / center;
          const envelope = 1 - distFromCenter * 0.5;
          const waveA = Math.sin(now * 0.011 + idx * 0.65) * 0.5 + 0.5;
          const waveB = Math.sin(now * 0.017 - idx * 0.9) * 0.5 + 0.5;
          const idle = (Math.sin(now * 0.0045 + idx * 0.48) * 0.5 + 0.5) * 0.12;
          const energy =
            activity > 0.06
              ? (0.2 + (waveA * 0.6 + waveB * 0.4) * 0.78) * activity
              : idle;
          return Math.min(
            BAR_HEIGHT_CLASSES.length - 1,
            Math.max(
              0,
              Math.round(energy * envelope * (BAR_HEIGHT_CLASSES.length - 1))
            )
          );
        });
        setBarLevels(nextLevels);
      }

      rafIdRef.current = window.requestAnimationFrame(tick);
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  }, []);

  const stopVoice = useCallback(
    async (action: VoiceStopAction) => {
      if (action !== "cancel" && (!listeningRef.current || stoppingRef.current)) {
        return;
      }

      const activeSessionId = voiceSessionRef.current;
      listeningRef.current = false;
      clearRestartTimer();

      if (action === "cancel") {
        voiceSessionRef.current += 1;
        stoppingRef.current = false;
        if (transcribeAbortRef.current) {
          transcribeAbortRef.current.abort();
          transcribeAbortRef.current = null;
        }
        const rec = recognitionRef.current;
        recognitionRef.current = null;
        if (rec) {
          detachRecognition(rec);
          try {
            rec.abort();
          } catch {
            // Ignore abort errors
          }
        }
        const recorder = mediaRecorderRef.current;
        mediaRecorderRef.current = null;
        if (recorder && recorder.state !== "inactive") {
          recorder.ondataavailable = null;
          recorder.onstop = null;
          try {
            recorder.stop();
          } catch {
            // Ignore stop errors
          }
        }
        audioChunksRef.current = [];
        cleanupAudioVisuals();
        resetTranscriptBuffers();
        speechErrorRef.current = null;
        if (isMountedRef.current) {
          setIsListening(false);
          setIsPreparingAudio(false);
        }
        return;
      }

      stoppingRef.current = true;
      setIsListening(false);
      setIsPreparingAudio(true);

      const rec = recognitionRef.current;
      recognitionRef.current = null;

      const waitForRecognition = rec
        ? new Promise<void>((resolve) => {
            let settled = false;
            const finish = () => {
              if (settled) return;
              settled = true;
              window.clearTimeout(timerId);
              const combined = getCollectedTranscript();
              if (combined) {
                committedBeforeRestartRef.current = combined;
                finalSpeechRef.current = combined;
                interimRef.current = "";
              }
              detachRecognition(rec);
              resolve();
            };

            const existingOnResult = rec.onresult;
            rec.onresult = (ev) => {
              existingOnResult?.(ev);
            };
            rec.onerror = () => finish();
            rec.onend = () => finish();

            const waitMs = getCollectedTranscript() ? 450 : 1200;
            const timerId = window.setTimeout(finish, waitMs);

            try {
              rec.stop();
            } catch {
              finish();
            }
          })
        : Promise.resolve();

      const recorder = mediaRecorderRef.current;
      mediaRecorderRef.current = null;

      const waitForRecorder =
        recorder && recorder.state !== "inactive"
          ? new Promise<{ blob: Blob; mime: string } | null>((resolve) => {
              const rawMime = (recorder.mimeType || "audio/webm").split(";")[0];
              let settled = false;
              const finish = (result: { blob: Blob; mime: string } | null) => {
                if (settled) return;
                settled = true;
                window.clearTimeout(timerId);
                recorder.ondataavailable = null;
                recorder.onstop = null;
                audioChunksRef.current = [];
                resolve(result);
              };
              const timerId = window.setTimeout(() => finish(null), 1500);
              recorder.onstop = () => {
                const blob = new Blob(audioChunksRef.current, { type: rawMime });
                finish({ blob, mime: rawMime });
              };
              try {
                recorder.stop();
              } catch {
                finish(null);
              }
            })
          : Promise.resolve(null);

      const [, recorded] = await Promise.all([waitForRecognition, waitForRecorder]);

      if (!isMountedRef.current || voiceSessionRef.current !== activeSessionId) {
        return;
      }

      cleanupAudioVisuals();
      const speechTranscript = getCollectedTranscript();
      const recordedError = speechErrorRef.current;
      speechErrorRef.current = null;
      resetTranscriptBuffers();

      let analyzedText = "";
      let transcribeError: string | null = null;
      const shouldTranscribeServer =
        Boolean(recorded && recorded.blob.size >= 300) &&
        hasBuiltInGeminiRef.current &&
        !serverTranscribeDisabledRef.current;

      if (shouldTranscribeServer && recorded) {
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              const raw = String(reader.result || "");
              const idx = raw.indexOf(",");
              resolve(idx >= 0 ? raw.slice(idx + 1) : raw);
            };
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(recorded.blob);
          });

          if (!isMountedRef.current || voiceSessionRef.current !== activeSessionId) {
            return;
          }

          const controller = new AbortController();
          transcribeAbortRef.current = controller;
          const timeoutId = window.setTimeout(() => controller.abort(), 12000);
          try {
            const cleanMime = recorded.mime.startsWith("audio/")
              ? recorded.mime
              : "audio/webm";
            const res = await apiFetch("/api/transcribe", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                audioBase64: base64,
                mimeType: cleanMime,
              }),
              signal: controller.signal,
            });
            if (res.ok) {
              const data = (await res.json()) as { text?: string };
              analyzedText = (data.text || "").trim();
            } else {
              const errData = (await res.json().catch(() => null)) as {
                error?: string;
              } | null;
              const errMsg = errData?.error || "";
              if (
                (res.status === 400 || res.status === 503) &&
                /gemini|kunci api/i.test(errMsg)
              ) {
                serverTranscribeDisabledRef.current = true;
                transcribeError =
                  "Layanan transkripsi server belum aktif. Coba rekam sekali lagi.";
              }
            }
          } finally {
            window.clearTimeout(timeoutId);
            if (transcribeAbortRef.current === controller) {
              transcribeAbortRef.current = null;
            }
          }
        } catch {
          // Fall back to browser speech transcript below
        }
      }

      if (!isMountedRef.current || voiceSessionRef.current !== activeSessionId) {
        return;
      }

      stoppingRef.current = false;
      setIsPreparingAudio(false);
      finalizeVoiceTranscript(
        analyzedText || speechTranscript,
        action,
        transcribeError || recordedError
      );
    },
    [
      cleanupAudioVisuals,
      clearRestartTimer,
      detachRecognition,
      finalizeVoiceTranscript,
      getCollectedTranscript,
      resetTranscriptBuffers,
    ]
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      void stopVoice("cancel");
    };
  }, [stopVoice]);

  useEffect(() => {
    if (!isListening) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        void stopVoice("cancel");
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [isListening, stopVoice]);

  const startVoice = async () => {
    if (listeningRef.current || stoppingRef.current || isPreparingAudio) return;
    setVoiceError(null);
    speechErrorRef.current = null;

    const SpeechRecCtor = getSpeechRecognitionCtor();
    const canServerTranscribe =
      hasBuiltInGemini && !serverTranscribeDisabledRef.current;
    const isMobile = isMobileBrowser();
    const hasGetUserMedia =
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia);

    if (!SpeechRecCtor && !canServerTranscribe) {
      setVoiceError(
        "Browser ini belum mendukung pengenalan suara langsung. Gunakan Chrome atau Edge."
      );
      return;
    }

    if (!SpeechRecCtor && !hasGetUserMedia) {
      setVoiceError("Mikrofon tidak tersedia di browser ini.");
      return;
    }

    // Avoid opening MediaRecorder + SpeechRecognition together on mobile browsers
    // because getUserMedia takes an exclusive microphone lock and starves SpeechRecognition.
    const useMediaRecorder =
      canServerTranscribe &&
      hasGetUserMedia &&
      typeof MediaRecorder !== "undefined";
    const useSpeechRecognition =
      Boolean(SpeechRecCtor) && !(isMobile && useMediaRecorder);
    const shouldOpenMicStream =
      hasGetUserMedia && (useMediaRecorder || !isMobile);

    const sessionId = ++voiceSessionRef.current;
    listeningRef.current = true;
    stoppingRef.current = false;
    rapidRestartCountRef.current = 0;
    resetTranscriptBuffers();
    setIsListening(true);
    textareaRef.current?.blur();
    startWaveLoop();

    if (useSpeechRecognition && SpeechRecCtor) {
      const startRecognitionInstance = (lang: string, allowMicReleaseRetry: boolean) => {
        if (!listeningRef.current || voiceSessionRef.current !== sessionId) return;
        const recognition = new SpeechRecCtor();
        recognition.lang = lang;
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;
        lastStartTimeRef.current = performance.now();

        recognition.onsoundstart = () => {
          speechActiveRef.current = true;
          speechPulseRef.current = Math.max(speechPulseRef.current, 0.75);
        };
        recognition.onspeechstart = () => {
          speechActiveRef.current = true;
          speechPulseRef.current = 1;
        };
        recognition.onspeechend = () => {
          speechActiveRef.current = false;
        };
        recognition.onsoundend = () => {
          speechActiveRef.current = false;
        };

        recognition.onresult = (event: SpeechRecognitionEventLike) => {
          if (voiceSessionRef.current !== sessionId) return;
          rapidRestartCountRef.current = 0;
          speechErrorRef.current = null;
          speechPulseRef.current = 1;
          speechActiveRef.current = true;

          const finalParts: string[] = [];
          let interimChunk = "";

          for (let i = 0; i < event.results.length; i++) {
            const resItem = event.results[i];
            const transcript = resItem?.[0]?.transcript || "";
            if (!transcript.trim()) continue;
            if (resItem.isFinal) {
              finalParts.push(transcript);
            } else {
              interimChunk = appendTranscript(interimChunk, transcript);
            }
          }

          const instanceFinal = mergeFinalUtterances(finalParts);
          finalSpeechRef.current = appendTranscript(
            committedBeforeRestartRef.current,
            instanceFinal
          );
          interimRef.current = interimChunk;

          const displayLive = appendTranscript(
            finalSpeechRef.current,
            interimRef.current
          );
          if (isMountedRef.current) {
            setInterimVoiceText(displayLive);
          }
        };

        recognition.onerror = (ev) => {
          if (voiceSessionRef.current !== sessionId) return;
          const code = ev.error || "";
          if (code === "not-allowed" || code === "service-not-allowed") {
            speechErrorRef.current = "Izin mikrofon ditolak oleh browser.";
            setVoiceError("Izin mikrofon ditolak oleh browser.");
            void stopVoice("cancel");
            return;
          }
          if (
            (code === "audio-capture" || code === "aborted") &&
            allowMicReleaseRetry &&
            !useMediaRecorder &&
            micStreamRef.current
          ) {
            releaseMicHardware();
            detachRecognition(recognition);
            if (recognitionRef.current === recognition) {
              recognitionRef.current = null;
            }
            clearRestartTimer();
            restartTimerRef.current = window.setTimeout(() => {
              restartTimerRef.current = null;
              startRecognitionInstance(lang, false);
            }, 140);
            return;
          }
          if (code === "language-not-supported" && lang !== "en-US") {
            detachRecognition(recognition);
            if (recognitionRef.current === recognition) {
              recognitionRef.current = null;
            }
            clearRestartTimer();
            restartTimerRef.current = window.setTimeout(() => {
              restartTimerRef.current = null;
              startRecognitionInstance("en-US", allowMicReleaseRetry);
            }, 120);
            return;
          }
          if (code === "network") {
            speechErrorRef.current =
              "Pengenalan suara membutuhkan koneksi internet.";
          } else if (code === "audio-capture") {
            speechErrorRef.current =
              "Mikrofon tidak dapat menangkap suara. Pastikan tidak dipakai aplikasi lain.";
          }
        };

        recognition.onend = () => {
          if (recognitionRef.current === recognition) {
            recognitionRef.current = null;
          }
          speechActiveRef.current = false;
          const flushed = appendTranscript(
            finalSpeechRef.current,
            interimRef.current
          ).trim();
          if (flushed) {
            committedBeforeRestartRef.current = flushed;
            finalSpeechRef.current = flushed;
            interimRef.current = "";
          }

          if (!listeningRef.current || voiceSessionRef.current !== sessionId) {
            return;
          }

          const livedMs = performance.now() - lastStartTimeRef.current;
          if (livedMs < 1500) {
            rapidRestartCountRef.current += 1;
          } else {
            rapidRestartCountRef.current = 0;
          }

          if (rapidRestartCountRef.current >= 4) {
            if (!useMediaRecorder) {
              setVoiceError(
                speechErrorRef.current ||
                  "Pengenalan suara berhenti. Periksa izin mikrofon lalu coba lagi."
              );
              void stopVoice("cancel");
            }
            return;
          }

          clearRestartTimer();
          restartTimerRef.current = window.setTimeout(() => {
            restartTimerRef.current = null;
            startRecognitionInstance(lang, allowMicReleaseRetry);
          }, 120);
        };

        recognitionRef.current = recognition;
        try {
          recognition.start();
        } catch {
          recognitionRef.current = null;
          if (!useMediaRecorder) {
            setVoiceError("Gagal memulai pengenalan suara.");
            void stopVoice("cancel");
          }
        }
      };

      // Start synchronously inside the click gesture for mobile/Safari compatibility
      startRecognitionInstance("id-ID", true);
    }

    if (shouldOpenMicStream) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });

        if (!listeningRef.current || voiceSessionRef.current !== sessionId) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        micStreamRef.current = stream;

        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext })
              .webkitAudioContext;
          const audioCtx = new AudioCtx();
          audioCtxRef.current = audioCtx;
          if (audioCtx.state === "suspended") {
            await audioCtx.resume().catch(() => undefined);
          }
          if (!listeningRef.current || voiceSessionRef.current !== sessionId) {
            releaseMicHardware();
            return;
          }
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 64;
          analyser.smoothingTimeConstant = 0.72;
          source.connect(analyser);
          analyserRef.current = analyser;
          freqDataRef.current = new Uint8Array(
            new ArrayBuffer(analyser.frequencyBinCount)
          );
        } catch {
          // Keep synthetic wave bar animation if AudioContext cannot start
        }

        if (useMediaRecorder) {
          audioChunksRef.current = [];
          const preferredMime = MediaRecorder.isTypeSupported(
            "audio/webm;codecs=opus"
          )
            ? "audio/webm;codecs=opus"
            : MediaRecorder.isTypeSupported("audio/webm")
              ? "audio/webm"
              : MediaRecorder.isTypeSupported("audio/mp4")
                ? "audio/mp4"
                : "";
          const recorder = preferredMime
            ? new MediaRecorder(stream, { mimeType: preferredMime })
            : new MediaRecorder(stream);

          recorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) {
              audioChunksRef.current.push(ev.data);
            }
          };

          mediaRecorderRef.current = recorder;
          recorder.start(250);
        }
      } catch {
        if (useMediaRecorder || !useSpeechRecognition) {
          setVoiceError("Tidak dapat mengakses mikrofon.");
          void stopVoice("cancel");
        }
        // When only used for desktop visualizer alongside SpeechRecognition, keep listening with synthetic waves
      }
    }
  };

  const toggleVoice = () => {
    if (isListening) {
      void stopVoice("insert");
    } else {
      void startVoice();
    }
  };

  const activeAgent = useMemo(
    () => getAgentByModelId(selectedModel),
    [selectedModel]
  );

  const cycleComposerAppType = () => {
    if (isGenerating) return;
    const order: PromptAppType[] = ["Web App", "Mobile App"];
    const next = order[(order.indexOf(appType) + 1) % order.length];
    if (onChangeAppType) {
      onChangeAppType(next);
    } else {
      setInternalAppType(next);
    }
    if (mode !== "task") {
      onChangeMode("task");
    }
  };

  const canSend =
    !isGenerating &&
    !isPreparingAudio &&
    (value.trim().length > 0 || attachments.length > 0);

  const buildEffectiveOverride = (rawText?: string): string | undefined => {
    if (appType !== "Mobile App") return rawText;
    const base = (rawText !== undefined ? rawText : value).trim();
    if (!base) return rawText;
    if (/\b(flutter|android|mobile|apk|dart|kotlin|java|buat\s+aplikasi)\b/i.test(base)) {
      return rawText;
    }
    return `${base} — Buat Aplikasi`;
  };

  const handleSendClick = () => {
    if (isContextLimited) {
      onSend(buildEffectiveOverride());
      return;
    }
    if (isListening) {
      void stopVoice("send");
      return;
    }
    onSend(buildEffectiveOverride());
  };

  const filteredMentionPlugins = useMemo(() => {
    if (!mentionMatch) return [];
    const q = mentionMatch.query.trim().toLowerCase();
    return connectedPlugins.filter((plugin) => {
      if (!plugin.connected) return false;
      if (!q) return true;
      return (
        plugin.name.toLowerCase().includes(q) ||
        plugin.mention.toLowerCase().includes(q) ||
        plugin.category.toLowerCase().includes(q) ||
        plugin.searchAliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [mentionMatch, connectedPlugins]);

  useEffect(() => {
    setMentionHighlightIdx(0);
  }, [mentionMatch?.query, filteredMentionPlugins.length]);

  const syncAtMentionFromInput = useCallback(
    (nextValue: string, caret: number | null) => {
      const detected = findActiveAtMention(
        nextValue,
        caret === null ? nextValue.length : caret
      );
      setMentionMatch(detected);
    },
    []
  );

  const insertPluginMention = useCallback(
    (plugin: McpPluginStatus) => {
      if (!mentionMatch) return;
      const before = value.slice(0, mentionMatch.start);
      const after = value.slice(mentionMatch.end);
      const inserted = `${plugin.mention} `;
      const nextText = `${before}${inserted}${after}`;
      const nextCaret = before.length + inserted.length;
      onChange(nextText);
      setMentionMatch(null);
      window.requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (el) {
          el.focus();
          el.setSelectionRange(nextCaret, nextCaret);
        }
      });
    },
    [mentionMatch, value, onChange]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionMatch) {
      if (e.key === "Escape") {
        e.preventDefault();
        setMentionMatch(null);
        return;
      }
      if (filteredMentionPlugins.length > 0) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setMentionHighlightIdx(
            (idx) => (idx + 1) % filteredMentionPlugins.length
          );
          return;
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          setMentionHighlightIdx(
            (idx) =>
              (idx - 1 + filteredMentionPlugins.length) %
              filteredMentionPlugins.length
          );
          return;
        }
        if (e.key === "Tab" || (e.key === "Enter" && !e.shiftKey)) {
          e.preventDefault();
          const chosen =
            filteredMentionPlugins[mentionHighlightIdx] ||
            filteredMentionPlugins[0];
          if (chosen) {
            insertPluginMention(chosen);
          }
          return;
        }
      }
    }

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (canSend || isListening) {
        handleSendClick();
      }
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const files = e.clipboardData?.files;
    if (files && files.length > 0) {
      e.preventDefault();
      onAddAttachments(files);
    }
  };

  const hasConnectedPlugins = connectedPlugins.some((p) => p.connected);
  const resolvedPlaceholder =
    placeholder ||
    (hasConnectedPlugins
      ? "Ketik @ untuk panggil plugin MCP, atau mulai proyek baru..."
      : appType === "Mobile App"
        ? "Buat Aplikasi mobile (Flutter, Kotlin, atau Java)..."
        : "Mulai proyek baru atau ketik @ untuk plugin...");

  const activePlaceholder = isListening
    ? "Mendengarkan suara..."
    : isPreparingAudio
      ? "Memproses suara..."
      : resolvedPlaceholder;

  const normalizedSelectedModel = (selectedModel || "gemini").trim().toLowerCase();

  return (
    <div ref={menuContainerRef} className="relative w-full min-w-0 max-w-full">
      <LayoutGroup>
        <AnimatePresence>
          {agentMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
              role="listbox"
              aria-label="Pilih model AI"
              className="absolute bottom-full left-0 mb-2.5 z-40 w-[min(320px,calc(100vw-2rem))] origin-bottom-left rounded-2xl border border-[var(--claude-border)] bg-[var(--claude-surface)]/98 p-1.5 backdrop-blur-xl shadow-xl"
            >
              <div className="px-2.5 py-1.5 text-[11px] font-medium text-[var(--claude-text-muted)]">
                Pilih Model AI
              </div>

              <div className="space-y-0.5">
                {PROMPT_AGENTS.map((agent) => {
                  const isSelected = activeAgent.id === agent.id;
                  return (
                    <div key={agent.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          onSelectModel(agent.modelId);
                          setAgentMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-[var(--claude-hover)] text-[var(--claude-text)]"
                            : "text-[var(--claude-text-muted)] hover:bg-[var(--claude-hover)]/70 hover:text-[var(--claude-text)]"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {agent.icon}
                          <div className="min-w-0">
                            <div className="text-[13px] font-medium leading-tight text-[var(--claude-text)]">
                              {agent.name}
                            </div>
                            <div className="text-[11px] text-[var(--claude-text-muted)] truncate">
                              {agent.description}
                            </div>
                          </div>
                        </div>
                        {isSelected && (
                          <Check className="size-3.5 shrink-0 text-[var(--claude-accent)]" />
                        )}
                      </button>

                      {agent.id === "gemini" && (
                        <div className="mt-0.5 mb-1 ml-3 pl-2.5 border-l border-[var(--claude-border)] space-y-0.5">
                          {GEMINI_VARIANT_OPTIONS.map((variant) => {
                            const isVariantActive =
                              normalizedSelectedModel === variant.id;
                            return (
                              <button
                                key={variant.id}
                                type="button"
                                role="option"
                                aria-selected={isVariantActive}
                                onClick={() => {
                                  onSelectModel(variant.id);
                                  setAgentMenuOpen(false);
                                }}
                                className={`w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors cursor-pointer ${
                                  isVariantActive
                                    ? "bg-[var(--claude-accent)]/12 text-[var(--claude-accent)]"
                                    : "text-[var(--claude-text-muted)] hover:bg-[var(--claude-hover)]/60 hover:text-[var(--claude-text)]"
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="text-[12px] font-medium leading-tight truncate">
                                    {variant.label}
                                  </div>
                                  <div className="text-[10.5px] opacity-80 truncate">
                                    {variant.description}
                                  </div>
                                </div>
                                {isVariantActive && (
                                  <Check className="size-3 shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {mentionMatch && (
            <motion.div
              initial={{ opacity: 0, y: 8, filter: "blur(6px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: 10, filter: "blur(6px)" }}
              transition={{ duration: 0.14 }}
              role="listbox"
              aria-label="Plugin MCP terpasang"
              className="absolute bottom-full left-0 mb-2.5 z-40 w-full max-w-sm rounded-2xl border border-[var(--claude-border)] bg-[var(--claude-surface)] shadow-xl overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-[var(--claude-border)]/70 px-3.5 py-2 bg-[var(--claude-sidebar)]/60">
                <span className="text-[11.5px] font-semibold text-[var(--claude-text-muted)]">
                  Plugin MCP Terpasang
                </span>
                {onOpenPlugins && (
                  <button
                    type="button"
                    onClick={() => {
                      setMentionMatch(null);
                      onOpenPlugins();
                    }}
                    className="text-[11.5px] font-medium text-[var(--claude-accent)] hover:underline"
                  >
                    Kelola Plugin
                  </button>
                )}
              </div>

              {filteredMentionPlugins.length > 0 ? (
                <div className="max-h-60 overflow-y-auto p-1.5 space-y-0.5">
                  {filteredMentionPlugins.map((plugin, idx) => {
                    const active = idx === mentionHighlightIdx;
                    return (
                      <button
                        key={plugin.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          insertPluginMention(plugin);
                        }}
                        className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left transition-colors ${
                          active
                            ? "bg-[var(--claude-hover)] text-[var(--claude-text)]"
                            : "hover:bg-[var(--claude-hover)]/70 text-[var(--claude-text)]"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PluginBrandIcon
                            pluginId={plugin.id}
                            className="w-4 h-4 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-[13px] font-medium truncate">
                              {plugin.name}
                            </div>
                            <div className="font-mono text-[11.5px] text-[var(--claude-text-muted)] truncate">
                              {plugin.mention}
                              {plugin.accountLabel ? ` · ${plugin.accountLabel}` : ""}
                            </div>
                          </div>
                        </div>
                        <span className="text-[11px] font-mono text-[var(--claude-text-muted)] shrink-0">
                          {plugin.category}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="px-4 py-3.5 text-[12.5px] text-[var(--claude-text-muted)] flex items-center justify-between gap-3">
                  <span>
                    {hasConnectedPlugins
                      ? `Tidak ada plugin terhubung yang cocok dengan "@${mentionMatch.query}".`
                      : "Belum ada plugin MCP yang terpasang."}
                  </span>
                  {onOpenPlugins && (
                    <button
                      type="button"
                      onClick={() => {
                        setMentionMatch(null);
                        onOpenPlugins();
                      }}
                      className="shrink-0 rounded-lg bg-[var(--claude-accent)] px-2.5 py-1.5 text-[12px] font-medium text-white hover:bg-[var(--claude-accent-hover)] transition-colors"
                    >
                      Pasang Plugin
                    </button>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <motion.div
          layout
          className="composer-card relative w-full min-w-0 max-w-full rounded-[28px] sm:rounded-[34px] bg-[var(--claude-surface)] border border-[var(--claude-border)] focus-within:border-[var(--claude-accent)]/55 shadow-[0_12px_36px_rgba(31,30,28,0.08)] dark:shadow-[0_18px_44px_rgba(0,0,0,0.36)] p-3.5 sm:p-4 transition-colors"
        >
          {/* Attachment Previews */}
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 pb-3 min-w-0">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="relative group flex items-center gap-2 rounded-xl border border-[var(--claude-border)] bg-[var(--claude-sidebar)] p-1.5 pr-7 max-w-full sm:max-w-[220px] min-w-0"
                >
                  {att.mimeType.startsWith("image/") ? (
                    <img
                      src={`data:${att.mimeType};base64,${att.data}`}
                      alt={att.name}
                      className="w-10 h-10 rounded-lg object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-lg bg-[var(--claude-surface)] border border-[var(--claude-border)] flex items-center justify-center shrink-0">
                      <FontAwesomeIcon
                        icon={
                          att.mimeType.startsWith("audio/")
                            ? faMicrophone
                            : att.mimeType.startsWith("video/")
                              ? faVideo
                              : faFileLines
                        }
                        className="text-[13.5px] text-[var(--claude-accent)]"
                      />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[var(--claude-text)] truncate">
                      {att.name}
                    </div>
                    <div className="text-[11px] text-[var(--claude-text-muted)] tabular-nums">
                      {att.size < 1024
                        ? `${att.size} B`
                        : `${(att.size / 1024).toFixed(1)} KB`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveAttachment(att.id)}
                    className="absolute top-1.5 right-1.5 p-0.5 rounded-md text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors"
                    aria-label={`Hapus lampiran ${att.name}`}
                  >
                    <FontAwesomeIcon icon={faXmark} className="text-[11px]" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Top Row: Floating Agent Switcher Icon + Auto-resizing Textarea */}
          <div className="flex items-start gap-3 min-w-0">
            <motion.button
              type="button"
              layoutId={`composer-agent-${activeAgent.id}`}
              onClick={() => {
                setMenuOpen(false);
                setAgentMenuOpen((prev) => !prev);
              }}
              aria-expanded={agentMenuOpen}
              aria-label={`Model AI aktif: ${getSelectedModelDisplayLabel(selectedModel)}. Klik untuk mengganti`}
              title={`Model AI: ${getSelectedModelDisplayLabel(selectedModel)}`}
              className="mt-0.5 flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--claude-border)] bg-[var(--claude-bg)] transition-colors hover:border-[var(--claude-accent)] focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
            >
              {activeAgent.icon}
            </motion.button>

            <div className="flex-1 min-w-0 pt-1">
              <textarea
                ref={textareaRef}
                rows={showModeTabs ? 2 : 1}
                value={value}
                onChange={(e) => {
                  if (voiceError) setVoiceError(null);
                  const nextVal = e.target.value;
                  onChange(nextVal);
                  syncAtMentionFromInput(nextVal, e.target.selectionStart);
                }}
                onClick={(e) => {
                  syncAtMentionFromInput(
                    e.currentTarget.value,
                    e.currentTarget.selectionStart
                  );
                }}
                onKeyDown={handleKeyDown}
                onPaste={handlePaste}
                placeholder={activePlaceholder}
                autoFocus={autoFocus}
                aria-label="Kolom pesan"
                className="block w-full min-w-0 max-w-full min-h-[28px] max-h-[210px] resize-none overflow-y-hidden bg-transparent text-[16px] sm:text-[17px] leading-[1.55] text-[var(--claude-text)] placeholder:text-[var(--claude-text-muted)]/75 placeholder:font-normal focus:outline-none m-0 p-0"
              />
            </div>
          </div>

          {/* Bottom Toolbar */}
          <div className="relative mt-4 flex items-center justify-between gap-2 min-w-0">
            <div className="flex flex-1 items-center gap-1.5 sm:gap-2 min-w-0">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    onAddAttachments(e.target.files);
                    e.target.value = "";
                  }
                }}
              />

              {/* + Plus Button & Upward Dropdown (Attach & Deep Research) - Leftmost */}
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setAgentMenuOpen(false);
                    setMenuOpen((prev) => !prev);
                  }}
                  className={`size-9 flex items-center justify-center rounded-full border transition-all focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)] ${
                    menuOpen
                      ? "bg-[var(--claude-hover)] border-[var(--claude-border)] text-[var(--claude-text)]"
                      : "bg-[var(--claude-bg)] border-[var(--claude-border)] text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:border-[var(--claude-accent)]/60"
                  }`}
                  title="Tambah lampiran atau mode riset"
                  aria-label="Tambah lampiran atau mode riset"
                  aria-expanded={menuOpen}
                >
                  <FontAwesomeIcon
                    icon={faPlus}
                    className={`text-[13px] transition-transform duration-200 ${
                      menuOpen ? "rotate-45" : "rotate-0"
                    }`}
                  />
                </button>

                {menuOpen && (
                  <div
                    className="absolute bottom-full left-0 mb-2 w-52 rounded-2xl bg-[var(--claude-surface)] border border-[var(--claude-border)] shadow-lg p-1.5 z-40"
                    role="menu"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        fileInputRef.current?.click();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors text-left"
                    >
                      <FontAwesomeIcon
                        icon={faFileArrowUp}
                        className="text-[13px] text-[var(--claude-text-muted)] w-4"
                      />
                      <span>File</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onToggleDeepResearch();
                        setMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[13px] font-medium transition-colors text-left ${
                        deepResearch
                          ? "bg-[var(--claude-hover)] text-[var(--claude-accent)]"
                          : "text-[var(--claude-text)] hover:bg-[var(--claude-hover)]"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <FontAwesomeIcon
                          icon={faGlobe}
                          className={`text-[13px] w-4 ${
                            deepResearch
                              ? "text-[var(--claude-accent)]"
                              : "text-[var(--claude-text-muted)]"
                          }`}
                        />
                        <span>Deep Research</span>
                      </span>
                      {deepResearch && (
                        <FontAwesomeIcon
                          icon={faCheck}
                          className="text-[11px] text-[var(--claude-accent)]"
                        />
                      )}
                    </button>

                    {onOpenPlugins && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onOpenPlugins();
                        }}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[13px] font-medium text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors text-left"
                      >
                        <span className="flex items-center gap-2.5">
                          <Plug className="w-4 h-4 text-[var(--claude-text-muted)] shrink-0" />
                          <span>Plugin</span>
                        </span>
                        {connectedPlugins.filter((p) => p.connected).length > 0 && (
                          <span className="text-[11.5px] font-mono text-[var(--claude-accent)] tabular-nums">
                            {connectedPlugins.filter((p) => p.connected).length} aktif
                          </span>
                        )}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Animated AppType Pill Switcher (Web App / Mobile App) */}
              <motion.button
                type="button"
                onClick={cycleComposerAppType}
                disabled={isGenerating}
                aria-label={`Jenis proyek: ${appType}. Klik untuk mengganti`}
                className="inline-flex h-9 cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-full border border-[var(--claude-border)] bg-[var(--claude-bg)] px-3.5 transition-all hover:border-[var(--claude-accent)] active:scale-95 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)] shrink-0"
              >
                <div className="relative flex h-5 items-center overflow-hidden">
                  <AnimatedText
                    text={appType}
                    className="text-[13px] sm:text-[13.5px] font-medium leading-none whitespace-nowrap text-[var(--claude-text)]"
                  />
                </div>
                <motion.div
                  layout
                  transition={{
                    type: "spring",
                    stiffness: 260,
                    damping: 26,
                  }}
                  className="flex flex-col -space-y-1 text-[var(--claude-text-muted)]"
                >
                  <ChevronUp size={12} strokeWidth={2.75} aria-hidden="true" />
                  <ChevronDown size={12} strokeWidth={2.75} aria-hidden="true" />
                </motion.div>
              </motion.button>

              {contextUsage && (
                <ContextLimitMenu
                  usage={contextUsage}
                  maxTokens={MAX_CONTEXT_TOKENS}
                  onResetCheck={onContextResetCheck}
                />
              )}

              {/* Deep Research Active Badge */}
              {deepResearch && (
                <button
                  type="button"
                  onClick={onToggleDeepResearch}
                  className="size-9 flex items-center justify-center rounded-full bg-[var(--claude-accent)]/12 border border-[var(--claude-accent)]/35 text-[var(--claude-accent)] hover:bg-[var(--claude-accent)]/20 transition-colors shrink-0"
                  title="Deep Research aktif (klik untuk matikan)"
                  aria-label="Matikan Deep Research"
                >
                  <FontAwesomeIcon icon={faGlobe} className="text-[13px]" />
                </button>
              )}
            </div>

            {/* Right Controls: Voice + Circular Send / Stop */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={toggleVoice}
                disabled={isGenerating || isPreparingAudio}
                className={`size-9 rounded-full flex items-center justify-center transition-all shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)] ${
                  isListening
                    ? "bg-[var(--claude-accent)] text-white shadow-xs ring-2 ring-[var(--claude-accent)]/30"
                    : isPreparingAudio
                      ? "bg-[var(--claude-hover)] text-[var(--claude-accent)]"
                      : "bg-[var(--claude-bg)] border border-[var(--claude-border)] text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:border-[var(--claude-accent)]/60"
                }`}
                title={
                  isListening
                    ? "Selesai bicara dan masukkan ke kolom teks"
                    : isPreparingAudio
                      ? "Memproses suara..."
                      : "Rekam pesan suara"
                }
                aria-label={isListening ? "Selesai rekam suara" : "Mulai rekam suara"}
                aria-pressed={isListening}
              >
                <FontAwesomeIcon
                  icon={
                    isPreparingAudio
                      ? faSpinner
                      : isListening
                        ? faStop
                        : faMicrophone
                  }
                  className={`text-[13px] ${isPreparingAudio ? "animate-spin" : ""}`}
                />
              </button>

              {isGenerating ? (
                <button
                  type="button"
                  onClick={onStop}
                  className="size-10 rounded-full bg-[var(--claude-text)] text-[var(--claude-bg)] flex items-center justify-center hover:opacity-85 transition-opacity shrink-0"
                  title="Hentikan respons"
                  aria-label="Hentikan respons"
                >
                  <FontAwesomeIcon icon={faStop} className="text-[12px]" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSendClick}
                  disabled={!canSend && !isListening}
                  className={`size-10 rounded-full flex items-center justify-center transition-all shrink-0 ${
                    canSend || isListening
                      ? "bg-[var(--claude-accent)] hover:bg-[var(--claude-accent-hover)] text-white shadow-sm hover:scale-105 active:scale-95"
                      : "bg-[var(--claude-bubble)] text-[var(--claude-text-muted)] opacity-60 cursor-not-allowed"
                  }`}
                  title="Kirim pesan"
                  aria-label="Kirim pesan"
                >
                  <ArrowRight size={18} strokeWidth={2.4} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </motion.div>
      </LayoutGroup>

      {isContextLimited && contextUsage && (
        <div className="mt-2 px-2 text-center text-[11.5px] text-red-600 dark:text-red-400 break-words">
          {formatLimitWaitMessage(getRemainingResetMs(contextUsage))}
        </div>
      )}

      {voiceError && (
        <div className="mt-2 px-2 text-center text-[11.5px] text-red-600 dark:text-red-400 break-words">
          {voiceError}
        </div>
      )}

      {(isListening || isPreparingAudio) &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed left-0 right-0 top-[var(--app-vv-top,0px)] h-[var(--app-vv-height,100dvh)] z-50 flex items-end touch-none bg-gradient-to-t from-black/14 via-black/4 to-transparent dark:from-black/38 dark:via-black/12 dark:to-transparent"
            onClick={() => {
              if (!isPreparingAudio) {
                void stopVoice("cancel");
              }
            }}
            role="dialog"
            aria-modal="true"
            aria-label="Perekam suara"
          >
            <div className="animate-sheet-slide-up w-full flex flex-col">
              {/* Soft top fade seamlessly blending chat content into the voice card */}
              <div
                aria-hidden="true"
                className="voice-card-top-fade pointer-events-none w-full h-12 sm:h-16 -mb-px"
              />

              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full bg-[var(--claude-surface)] pt-1.5 pb-[calc(1rem+env(safe-area-inset-bottom))]"
              >
                <div className="w-full max-w-[740px] mx-auto px-4 sm:px-6 flex flex-col gap-3">
                  <div
                    className="min-h-[22px] max-h-[72px] overflow-y-auto flex items-center justify-center px-2"
                    aria-live="polite"
                  >
                    {isPreparingAudio ? (
                      <p className="text-[13.5px] text-[var(--claude-text-muted)] text-center truncate">
                        Memproses suara...
                      </p>
                    ) : interimVoiceText ? (
                      <p className="text-[14.5px] leading-snug text-[var(--claude-text)] text-center line-clamp-3 break-words">
                        {interimVoiceText}
                      </p>
                    ) : (
                      <p className="text-[13.5px] text-[var(--claude-text-muted)] text-center">
                        Mendengarkan...
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => void stopVoice("cancel")}
                      disabled={isPreparingAudio}
                      className="w-11 h-11 rounded-full shrink-0 flex items-center justify-center bg-[var(--claude-sidebar)] hover:bg-[var(--claude-hover)] border border-[var(--claude-border)] text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
                      title="Batalkan rekaman"
                      aria-label="Batalkan rekaman"
                    >
                      <FontAwesomeIcon icon={faXmark} className="text-[15px]" />
                    </button>

                    {isPreparingAudio ? (
                      <div className="flex-1 min-w-0 h-10 flex items-center justify-center gap-2 text-[13px] text-[var(--claude-text-muted)]">
                        <FontAwesomeIcon
                          icon={faSpinner}
                          className="text-[15px] text-[var(--claude-accent)] animate-spin"
                        />
                        <span>Mengubah ke teks...</span>
                      </div>
                    ) : (
                      <div
                        className="flex-1 min-w-0 h-10 flex items-center justify-center gap-[3px] sm:gap-1 overflow-hidden"
                        aria-label="Gelombang audio mikrofon"
                      >
                        {barLevels.map((level, idx) => (
                          <span
                            key={idx}
                            className={`w-[3px] rounded-full bg-[var(--claude-accent)] transition-[height] duration-75 shrink-0 ${
                              BAR_HEIGHT_CLASSES[level] ?? "h-1"
                            }`}
                          />
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => void stopVoice("send")}
                      disabled={isPreparingAudio}
                      className="w-11 h-11 rounded-full shrink-0 flex items-center justify-center bg-[var(--claude-accent)] hover:bg-[var(--claude-accent-hover)] text-white shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
                      title="Kirim pesan suara"
                      aria-label="Kirim pesan suara"
                    >
                      <FontAwesomeIcon icon={faArrowUp} className="text-[15px]" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
