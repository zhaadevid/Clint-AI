import React, { useRef, useState, useEffect, useCallback, useMemo } from "react";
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
  onSend: () => void;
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
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

const WAVE_BAR_COUNT = 24;
const BAR_HEIGHT_CLASSES = [
  "h-[3px]",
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
];

function makeVoiceId(): string {
  return `voice-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function appendTranscript(base: string, addition: string): string {
  const cleanAdd = addition.trim();
  if (!cleanAdd) return base;
  const cleanBase = base.trimEnd();
  return cleanBase ? `${cleanBase} ${cleanAdd}` : cleanAdd;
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
  const finalSpeechRef = useRef("");
  const interimRef = useRef("");
  const listeningRef = useRef(false);
  const sendOnStopRef = useRef(false);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafIdRef = useRef<number>(0);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextHeight = Math.min(Math.max(el.scrollHeight, 26), 210);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > 210 ? "auto" : "hidden";
  }, [value, interimVoiceText]);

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

  const currentModelObj = useMemo(
    () => models.find((m) => m.id === selectedModel) || models[0],
    [models, selectedModel]
  );

  const cleanupAudioVisuals = useCallback(() => {
    if (rafIdRef.current) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = 0;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    setBarLevels(Array(WAVE_BAR_COUNT).fill(0));
  }, []);

  const stopVoice = useCallback(
    (shouldSendForAnalysis: boolean) => {
      listeningRef.current = false;
      sendOnStopRef.current = shouldSendForAnalysis;
      setIsListening(false);

      if (recognitionRef.current) {
        const rec = recognitionRef.current;
        recognitionRef.current = null;
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        try {
          rec.stop();
        } catch {
          // Ignore stop errors
        }
      }

      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        if (shouldSendForAnalysis) {
          setIsPreparingAudio(true);
        }
        try {
          recorder.stop();
        } catch {
          setIsPreparingAudio(false);
          cleanupAudioVisuals();
        }
      } else {
        cleanupAudioVisuals();
        const transcript = appendTranscript(
          finalSpeechRef.current,
          interimRef.current
        ).trim();
        finalSpeechRef.current = "";
        interimRef.current = "";
        setInterimVoiceText("");
        if (shouldSendForAnalysis && transcript) {
          onChangeRef.current(appendTranscript(valueRef.current, transcript));
          window.requestAnimationFrame(() => {
            textareaRef.current?.focus();
          });
        }
      }
    },
    [cleanupAudioVisuals]
  );

  useEffect(() => {
    return () => {
      stopVoice(false);
    };
  }, [stopVoice]);

  const startVoice = async () => {
    setVoiceError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setVoiceError("Mikrofon tidak tersedia di browser ini.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      micStreamRef.current = stream;
      listeningRef.current = true;
      sendOnStopRef.current = false;
      finalSpeechRef.current = "";
      interimRef.current = "";
      setInterimVoiceText("");
      setIsListening(true);

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);

      const freqData = new Uint8Array(analyser.frequencyBinCount);
      const center = (WAVE_BAR_COUNT - 1) / 2;

      const updateWaveBars = () => {
        if (!listeningRef.current) return;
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
          const combined =
            Math.max(binEnergy * 0.75 + avgVolume * 0.65, 0) * envelope;
          const levelIdx = Math.min(
            BAR_HEIGHT_CLASSES.length - 1,
            Math.max(
              0,
              Math.round(combined * (BAR_HEIGHT_CLASSES.length - 1) * 1.45)
            )
          );
          return levelIdx;
        });

        setBarLevels(nextLevels);
        rafIdRef.current = window.requestAnimationFrame(updateWaveBars);
      };
      rafIdRef.current = window.requestAnimationFrame(updateWaveBars);

      if (typeof MediaRecorder !== "undefined") {
        audioChunksRef.current = [];
        const preferredMime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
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

        recorder.onstop = async () => {
          const shouldSend = sendOnStopRef.current;
          const rawMime = (recorder.mimeType || "audio/webm").split(";")[0];
          const blob = new Blob(audioChunksRef.current, { type: rawMime });
          audioChunksRef.current = [];
          mediaRecorderRef.current = null;
          cleanupAudioVisuals();

          const transcript = appendTranscript(
            finalSpeechRef.current,
            interimRef.current
          ).trim();
          finalSpeechRef.current = "";
          interimRef.current = "";
          setInterimVoiceText("");

          if (!shouldSend) {
            setIsPreparingAudio(false);
            return;
          }

          if (blob.size < 300) {
            if (transcript) {
              onChangeRef.current(appendTranscript(valueRef.current, transcript));
              window.requestAnimationFrame(() => {
                textareaRef.current?.focus();
              });
            }
            setIsPreparingAudio(false);
            return;
          }

          try {
            const base64 = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => {
                const raw = String(reader.result || "");
                const idx = raw.indexOf(",");
                resolve(idx >= 0 ? raw.slice(idx + 1) : raw);
              };
              reader.onerror = () => reject(reader.error);
              reader.readAsDataURL(blob);
            });

            const cleanMime = rawMime.startsWith("audio/") ? rawMime : "audio/webm";
            let analyzedText = "";
            try {
              const res = await fetch("/api/transcribe", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  audioBase64: base64,
                  mimeType: cleanMime,
                }),
              });
              if (res.ok) {
                const data = (await res.json()) as { text?: string };
                analyzedText = (data.text || "").trim();
              }
            } catch {
              // Fallback to browser speech transcript below if network call fails
            }

            const finalText = analyzedText || transcript;
            if (finalText) {
              onChangeRef.current(appendTranscript(valueRef.current, finalText));
              window.requestAnimationFrame(() => {
                textareaRef.current?.focus();
              });
            } else {
              setVoiceError("Tidak ada ucapan yang terdeteksi.");
            }
          } catch {
            if (transcript) {
              onChangeRef.current(appendTranscript(valueRef.current, transcript));
            } else {
              setVoiceError("Gagal menganalisis rekaman suara.");
            }
          } finally {
            setIsPreparingAudio(false);
          }
        };

        mediaRecorderRef.current = recorder;
        recorder.start(250);
      }

      const SpeechRecCtor =
        (
          window as unknown as {
            SpeechRecognition?: new () => SpeechRecognitionLike;
            webkitSpeechRecognition?: new () => SpeechRecognitionLike;
          }
        ).SpeechRecognition ||
        (
          window as unknown as {
            webkitSpeechRecognition?: new () => SpeechRecognitionLike;
          }
        ).webkitSpeechRecognition;

      if (SpeechRecCtor) {
        const recognition = new SpeechRecCtor();
        recognition.lang = "id-ID";
        recognition.continuous = true;
        recognition.interimResults = true;

        recognition.onresult = (event: SpeechRecognitionEventLike) => {
          let interimChunk = "";
          let finalChunk = "";

          for (let i = event.resultIndex; i < event.results.length; i++) {
            const resItem = event.results[i];
            const transcript = resItem?.[0]?.transcript || "";
            if (resItem?.isFinal) {
              finalChunk += ` ${transcript}`;
            } else {
              interimChunk += transcript;
            }
          }

          if (finalChunk.trim()) {
            finalSpeechRef.current = appendTranscript(
              finalSpeechRef.current,
              finalChunk
            );
          }

          interimRef.current = interimChunk.trim();
          const displayLive = appendTranscript(
            finalSpeechRef.current,
            interimRef.current
          );
          setInterimVoiceText(displayLive);
        };

        recognition.onerror = (ev) => {
          if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
            setVoiceError("Izin mikrofon ditolak oleh browser.");
            stopVoice(false);
          }
        };

        recognition.onend = () => {
          if (listeningRef.current && recognitionRef.current === recognition) {
            try {
              recognition.start();
            } catch {
              // Keep MediaRecorder running even if SpeechRecognition stops
            }
          }
        };

        recognitionRef.current = recognition;
        try {
          recognition.start();
        } catch {
          // Audio recording still works without Web Speech API
        }
      }
    } catch {
      setVoiceError("Tidak dapat mengakses mikrofon.");
      stopVoice(false);
    }
  };

  const toggleVoice = () => {
    if (isListening) {
      stopVoice(true);
    } else {
      startVoice();
    }
  };

  const canSend =
    !isGenerating &&
    !isPreparingAudio &&
    (value.trim().length > 0 || attachments.length > 0);

  const handleSendClick = () => {
    if (isListening) {
      stopVoice(true);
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
    ? interimVoiceText ||
      "Mendengarkan suara Anda... (tekan mikrofon lagi untuk selesai)"
    : isPreparingAudio
      ? "Menganalisis suara..."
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
    <div ref={menuContainerRef} className="relative w-full">
      {/* Centered Rounded Sliding-Pill Mode Tabs (shown before chat starts) */}
      {showModeTabs && (
        <div className="flex justify-center mb-3.5">
          <div
            role="tablist"
            aria-label="Pilih mode obrolan atau tugas"
            className="relative grid grid-cols-2 p-1 rounded-full bg-[var(--claude-sidebar)] border border-[var(--claude-border)] shadow-[0_1px_4px_rgba(0,0,0,0.04)]"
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
              className={`relative z-10 inline-flex items-center justify-center gap-2 px-5 py-2 rounded-full text-[13px] font-medium transition-colors duration-200 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)] ${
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
              className={`relative z-10 inline-flex items-center justify-center gap-2 px-5 py-2 rounded-full text-[13px] font-medium transition-colors duration-200 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)] ${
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

      <div className="relative w-full rounded-[22px] bg-[var(--claude-surface)] border border-[var(--claude-border)] focus-within:border-[#C7C2B6] dark:focus-within:border-[#595750] shadow-[0_2px_14px_rgba(0,0,0,0.04)] dark:shadow-[0_4px_20px_rgba(0,0,0,0.28)] transition-colors">
        {/* Attachment Previews */}
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2 px-4 pt-3.5 pb-1">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="relative group flex items-center gap-2 rounded-xl border border-[var(--claude-border)] bg-[var(--claude-sidebar)] p-1.5 pr-7 max-w-[220px]"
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
      <div className="px-4 pt-3.5 pb-2">
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder={activePlaceholder}
          autoFocus={autoFocus}
          aria-label="Kolom pesan"
          className="block w-full min-h-[26px] max-h-[210px] resize-none overflow-y-hidden bg-transparent text-[15px] leading-[1.6] text-[var(--claude-text)] placeholder:text-[var(--claude-text-muted)]/75 placeholder:font-normal focus:outline-none m-0 p-0"
        />
      </div>

      {/* Bottom Toolbar */}
      <div className="relative flex items-center justify-between gap-2 px-3 pb-3 pt-0.5">
        <div className="flex items-center gap-1.5 min-w-0">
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
            className="h-7 px-1.5 flex items-center gap-1 rounded-md bg-transparent text-[12px] font-medium text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] transition-colors whitespace-nowrap max-w-[165px] sm:max-w-[230px] focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
            title="Pilih model AI"
            aria-label="Pilih model AI"
            aria-expanded={modelMenuOpen}
            aria-haspopup="listbox"
          >
            <span className="truncate">
              {currentModelObj?.label || "Clint 3.8 Max"}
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
            className="absolute bottom-full left-2.5 w-60 sm:w-64 max-w-[calc(100%-1.25rem)] mb-1.5 rounded-xl bg-[var(--claude-surface)] border border-[var(--claude-border)] shadow-xl z-40 overflow-hidden flex flex-col max-h-[min(34vh,210px)]"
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
                ? "Selesai bicara — kirim suara untuk dianalisis AI"
                : isPreparingAudio
                  ? "Mengirim suara..."
                  : "Rekam suara untuk dianalisis AI"
            }
            aria-label={isListening ? "Selesai & analisis suara" : "Mulai rekam suara"}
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

      {/* Live Voice Wave Bars & Internal Analysis Status */}
      {isListening ? (
        <div
          className="px-4 py-2.5 border-t border-[var(--claude-border)]/60 flex flex-col items-center gap-1.5"
          aria-live="polite"
        >
          {value.trim().length > 0 && interimVoiceText && (
            <p className="w-full text-center text-xs text-[var(--claude-text-muted)] italic truncate">
              {interimVoiceText}
            </p>
          )}
          <div
            className="h-7 flex items-center justify-center gap-[3px]"
            aria-label="Gelombang audio mikrofon"
          >
            {barLevels.map((level, idx) => (
              <span
                key={idx}
                className={`w-[3px] rounded-full bg-[var(--claude-accent)] transition-[height] duration-75 ${
                  BAR_HEIGHT_CLASSES[level] ?? "h-[3px]"
                }`}
              />
            ))}
          </div>
        </div>
      ) : (
        isPreparingAudio &&
        value.trim().length > 0 && (
          <div
            className="px-4 py-2 border-t border-[var(--claude-border)]/60 text-center text-xs text-[var(--claude-text-muted)]"
            aria-live="polite"
          >
            Menganalisis suara...
          </div>
        )
      )}

      {voiceError && (
        <div className="px-4 pb-2.5 text-[11.5px] text-red-600 dark:text-red-400">
          {voiceError}
        </div>
      )}
      </div>
    </div>
  );
};
