import React, { useRef, useState, useEffect, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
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
  faChevronUp,
  faVideo,
  faComments,
  faLayerGroup,
} from "@fortawesome/free-solid-svg-icons";
import {
  AttachmentItem,
  InstalledSkill,
  ModelOption,
  WorkspaceMode,
} from "../types/chat";

interface ComposerProps {
  mode: WorkspaceMode;
  onChangeMode: (mode: WorkspaceMode) => void;
  showModeTabs?: boolean;
  installedSkills?: InstalledSkill[];
  value: string;
  onChange: (value: string) => void;
  attachments: AttachmentItem[];
  onAddAttachments: (files: FileList | File[]) => void;
  onRemoveAttachment: (id: string) => void;
  deepResearch: boolean;
  onToggleDeepResearch: () => void;
  models: ModelOption[];
  selectedModel: string;
  onSelectModel: (modelId: string) => void;
  onSend: (overrideText?: string) => void;
  onStop: () => void;
  isGenerating: boolean;
  placeholder?: string;
  autoFocus?: boolean;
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

export const Composer: React.FC<ComposerProps> = ({
  mode,
  onChangeMode,
  showModeTabs = true,
  value,
  onChange,
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  deepResearch,
  onToggleDeepResearch,
  models,
  selectedModel,
  onSelectModel,
  onSend,
  onStop,
  isGenerating,
  placeholder,
  autoFocus = false,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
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

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
        setModelMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    if (!voiceError) return;
    const id = window.setTimeout(() => {
      setVoiceError(null);
    }, 6000);
    return () => window.clearTimeout(id);
  }, [voiceError]);

  const currentModelObj = useMemo(
    () => models.find((m) => m.id === selectedModel) || models[0],
    [models, selectedModel]
  );

  const hasBuiltInGemini = useMemo(
    () => models.some((m) => m.provider === "built-in" && m.available),
    [models]
  );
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
            const res = await fetch("/api/transcribe", {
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

  const canSend =
    !isGenerating &&
    !isPreparingAudio &&
    (value.trim().length > 0 || attachments.length > 0);

  const handleSendClick = () => {
    if (isListening) {
      void stopVoice("send");
      return;
    }
    onSend();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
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

  const resolvedPlaceholder =
    placeholder || (mode === "task" ? "Mode Tugas" : "Mode Obrolan");

  const activePlaceholder = isListening
    ? "Mendengarkan suara..."
    : isPreparingAudio
      ? "Memproses suara..."
      : resolvedPlaceholder;

  const renderModelOptionButton = (m: ModelOption) => {
    const isSelected = m.id === selectedModel;
    return (
      <button
        key={m.id}
        type="button"
        role="option"
        aria-selected={isSelected}
        onClick={() => {
          onSelectModel(m.id);
          setModelMenuOpen(false);
        }}
        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left transition-colors ${
          isSelected
            ? "bg-[var(--claude-hover)]"
            : "hover:bg-[var(--claude-hover)]/70"
        }`}
      >
        <div className="min-w-0 flex-1">
          <div
            className={`text-[12.5px] font-medium truncate ${
              isSelected ? "text-[var(--claude-accent)]" : "text-[var(--claude-text)]"
            }`}
          >
            {m.label}
          </div>
          <p className="text-[10.5px] text-[var(--claude-text-muted)] truncate leading-tight mt-0.5">
            {m.description}
          </p>
        </div>

        {isSelected && (
          <FontAwesomeIcon
            icon={faCheck}
            className="text-[11px] text-[var(--claude-accent)] shrink-0"
          />
        )}
      </button>
    );
  };

  return (
    <div ref={menuContainerRef} className="relative w-full min-w-0 max-w-full">
      {/* Centered Rounded Sliding-Pill Mode Tabs (shown before chat starts) */}
      {showModeTabs && (
        <div className="flex justify-center mb-3 sm:mb-3.5 max-w-full">
          <div
            role="tablist"
            aria-label="Pilih mode obrolan atau tugas"
            className="relative grid grid-cols-2 max-w-full p-1 rounded-full bg-[var(--claude-sidebar)] border border-[var(--claude-border)] shadow-[0_1px_4px_rgba(0,0,0,0.04)]"
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-[var(--claude-surface)] border border-[var(--claude-border)]/80 shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                mode === "task" ? "translate-x-full" : "translate-x-0"
              }`}
            />

            <button
              type="button"
              role="tab"
              aria-selected={mode === "chat"}
              disabled={isGenerating}
              onClick={() => onChangeMode("chat")}
              className={`relative z-10 inline-flex items-center justify-center gap-1.5 sm:gap-2 px-4 sm:px-5 py-1.5 sm:py-2 rounded-full text-[13px] font-medium transition-colors duration-200 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)] ${
                mode === "chat"
                  ? "text-[var(--claude-text)]"
                  : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
              } disabled:opacity-60`}
            >
              <FontAwesomeIcon
                icon={faComments}
                className={`text-[12px] transition-colors duration-200 ${
                  mode === "chat"
                    ? "text-[var(--claude-accent)]"
                    : "text-[var(--claude-text-muted)]"
                }`}
              />
              <span>Obrolan</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === "task"}
              disabled={isGenerating}
              onClick={() => onChangeMode("task")}
              className={`relative z-10 inline-flex items-center justify-center gap-1.5 sm:gap-2 px-4 sm:px-5 py-1.5 sm:py-2 rounded-full text-[13px] font-medium transition-colors duration-200 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)] ${
                mode === "task"
                  ? "text-[var(--claude-text)]"
                  : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
              } disabled:opacity-60`}
            >
              <FontAwesomeIcon
                icon={faLayerGroup}
                className={`text-[12px] transition-colors duration-200 ${
                  mode === "task"
                    ? "text-[var(--claude-accent)]"
                    : "text-[var(--claude-text-muted)]"
                }`}
              />
              <span>Tugas</span>
            </button>
          </div>
        </div>
      )}

      <div className="composer-card relative w-full min-w-0 max-w-full rounded-[22px] bg-[var(--claude-surface)] border border-[var(--claude-border)] focus-within:border-[#C7C2B6] dark:focus-within:border-[#595750] shadow-[0_2px_14px_rgba(0,0,0,0.04)] dark:shadow-[0_4px_20px_rgba(0,0,0,0.28)]">
        {/* Attachment Previews */}
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2 px-3.5 sm:px-4 pt-3 sm:pt-3.5 pb-1 min-w-0">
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

      {/* Textarea */}
      <div className="px-3.5 sm:px-4 pt-3 sm:pt-3.5 pb-1.5 sm:pb-2 min-w-0">
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(e) => {
            if (voiceError) setVoiceError(null);
            onChange(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder={activePlaceholder}
          autoFocus={autoFocus}
          aria-label="Kolom pesan"
          className="block w-full min-w-0 max-w-full min-h-[26px] max-h-[210px] resize-none overflow-y-hidden bg-transparent text-[16px] sm:text-[15px] leading-[1.55] sm:leading-[1.6] text-[var(--claude-text)] placeholder:text-[var(--claude-text-muted)]/75 placeholder:font-normal focus:outline-none m-0 p-0"
        />
      </div>

      {/* Bottom Toolbar */}
      <div className="relative flex items-center justify-between gap-1.5 sm:gap-2 px-2.5 sm:px-3 pb-2.5 sm:pb-3 pt-0.5 min-w-0">
        <div className="flex flex-1 items-center gap-1 sm:gap-1.5 min-w-0">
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

          {/* + Plus Button & Upward Dropdown */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setModelMenuOpen(false);
                setMenuOpen((prev) => !prev);
              }}
              className={`w-8 h-8 flex items-center justify-center rounded-full border transition-all focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)] ${
                menuOpen
                  ? "bg-[var(--claude-hover)] border-[var(--claude-border)] text-[var(--claude-text)]"
                  : "bg-transparent border-[var(--claude-border)]/70 text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)]"
              }`}
              title="Tambah lampiran atau mode riset"
              aria-label="Tambah lampiran atau mode riset"
              aria-expanded={menuOpen}
            >
              <FontAwesomeIcon
                icon={faPlus}
                className={`text-[13.5px] transition-transform duration-200 ${
                  menuOpen ? "rotate-45" : "rotate-0"
                }`}
              />
            </button>

            {menuOpen && (
              <div
                className="absolute bottom-full left-0 mb-2 w-52 rounded-2xl bg-[var(--claude-surface)] border border-[var(--claude-border)] shadow-lg p-1.5 z-30"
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
              </div>
            )}
          </div>

          {/* Deep Research: Logo only */}
          {deepResearch && (
            <button
              type="button"
              onClick={onToggleDeepResearch}
              className="w-8 h-8 flex items-center justify-center rounded-full bg-[var(--claude-accent)]/12 border border-[var(--claude-accent)]/35 text-[var(--claude-accent)] hover:bg-[var(--claude-accent)]/20 transition-colors shrink-0"
              title="Deep Research aktif (klik untuk matikan)"
              aria-label="Matikan Deep Research"
            >
              <FontAwesomeIcon icon={faGlobe} className="text-[13.5px]" />
            </button>
          )}

          {/* Upward Model Selection Trigger (compact & transparent) */}
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setModelMenuOpen((prev) => !prev);
            }}
            className="h-7 px-1 sm:px-1.5 flex items-center gap-1 rounded-md bg-transparent text-[12px] font-medium text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] transition-colors whitespace-nowrap min-w-0 max-w-full sm:max-w-[230px] overflow-hidden focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
            title="Pilih model AI"
            aria-label="Pilih model AI"
            aria-expanded={modelMenuOpen}
            aria-haspopup="listbox"
          >
            <span className="truncate">
              {currentModelObj?.label || "ClinAI 3.8 Max"}
            </span>
            <FontAwesomeIcon
              icon={faChevronUp}
              className={`text-[9.5px] shrink-0 transition-transform duration-200 ${
                modelMenuOpen ? "rotate-180" : "rotate-0"
              }`}
            />
          </button>
        </div>

        {/* Upward Model Selection Popover anchored just above the bottom toolbar */}
        {modelMenuOpen && (
          <div
            className="absolute bottom-full left-2.5 w-60 sm:w-64 max-w-[calc(100%-1.25rem)] mb-1.5 rounded-xl bg-[var(--claude-surface)] border border-[var(--claude-border)] shadow-xl z-40 overflow-hidden flex flex-col max-h-[min(34dvh,210px)]"
            role="listbox"
            aria-label="Daftar model AI"
          >
            <div className="overflow-y-auto p-1 space-y-0.5">
              {models.map(renderModelOptionButton)}
            </div>
          </div>
        )}

        {/* Right Controls: Voice + Circular Send / Stop */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleVoice}
            disabled={isGenerating || isPreparingAudio}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-all shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)] ${
              isListening
                ? "bg-[var(--claude-accent)] text-white shadow-xs ring-2 ring-[var(--claude-accent)]/30"
                : isPreparingAudio
                  ? "bg-[var(--claude-hover)] text-[var(--claude-accent)]"
                  : "bg-transparent border border-[var(--claude-border)]/70 text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)]"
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
              className={`text-[12.5px] ${isPreparingAudio ? "animate-spin" : ""}`}
            />
          </button>

          {isGenerating ? (
            <button
              type="button"
              onClick={onStop}
              className="w-8 h-8 rounded-full bg-[var(--claude-text)] text-[var(--claude-bg)] flex items-center justify-center hover:opacity-85 transition-opacity shrink-0"
              title="Hentikan respons"
              aria-label="Hentikan respons"
            >
              <FontAwesomeIcon icon={faStop} className="text-[11px]" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSendClick}
              disabled={!canSend && !isListening}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-all shrink-0 ${
                canSend || isListening
                  ? "bg-[var(--claude-accent)] hover:bg-[var(--claude-accent-hover)] text-white shadow-xs"
                  : "bg-[var(--claude-bubble)] text-[var(--claude-text-muted)] opacity-60 cursor-not-allowed"
              }`}
              title="Kirim pesan"
              aria-label="Kirim pesan"
            >
              <FontAwesomeIcon icon={faArrowUp} className="text-[13px]" />
            </button>
          )}
        </div>
      </div>

      </div>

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
