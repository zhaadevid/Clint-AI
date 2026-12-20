import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { apiFetch, getCurrentIdToken } from "../lib/firebaseAuth";
import {
  AudioLines,
  Check,
  ChevronDown,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Play,
  RotateCcw,
  SendHorizontal,
  Square,
  Trash2,
  Upload,
  Volume1,
  Volume2,
  X,
} from "lucide-react";
import type {
  CallClonedVoice,
  CallEngine,
  CallMood,
  CallPace,
  CallTranscriptEntry,
  CallVoiceEngine,
  CallVoiceProvider,
} from "../types/chat";
import SiriOrb from "./ui/siri-orb";
import {
  closeAudioContextAfter,
  createUnlockedAudioContext,
  downsampleTo16k,
  float32ToPcm16Base64,
  getAudioContextCtor,
  pcm16Base64ToAudioBuffer,
  playSoftChime,
  sampleAnalyserLevels,
  speakBrowserFallback,
} from "../utils/callAudio";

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
  onsoundstart?: (() => void) | null;
  onspeechstart?: (() => void) | null;
  onspeechend?: (() => void) | null;
  onsoundend?: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface PastChatSummary {
  id: string;
  title: string;
  updatedAt?: number;
  mode?: string;
  excerpt: string;
}

interface LiveCallModalProps {
  initialVoiceId: string;
  initialPace: CallPace;
  initialVoiceProvider?: CallVoiceProvider;
  initialVoiceEngine?: CallVoiceEngine;
  initialMood?: CallMood;
  initialCustomStyle?: string;
  initialCfgValue?: number;
  initialDenoise?: boolean;
  userName: string;
  customInstructions: string;
  memoryEnabled: boolean;
  memoryGroupId: string;
  conversationId?: string;
  conversationTitle?: string;
  initialHistory: Array<{ role: "user" | "assistant"; content: string }>;
  pastChats: PastChatSummary[];
  preUnlockedAudioCtx: AudioContext | null;
  onChangeVoice: (voiceId: string) => void;
  onChangePace: (pace: CallPace) => void;
  onChangeVoiceSettings?: (patch: {
    callVoiceProvider?: CallVoiceProvider;
    callVoiceEngine?: CallVoiceEngine;
    callMood?: CallMood;
    callCustomStyle?: string;
    callCfgValue?: number;
    callDenoise?: boolean;
  }) => void;
  onClose: (transcript: CallTranscriptEntry[]) => void;
}

type CallPhase = "connecting" | "listening" | "thinking" | "speaking" | "error";

const CALL_BAR_COUNT = 15;
const ORB_MAX_LEVEL = 16;
const ORB_SCALE_CLASSES = [
  "scale-100",
  "scale-[1.02]",
  "scale-[1.04]",
  "scale-[1.06]",
  "scale-[1.08]",
  "scale-[1.10]",
  "scale-[1.12]",
  "scale-[1.14]",
];

const PACE_OPTIONS: Array<{ id: CallPace; label: string }> = [
  { id: "relaxed", label: "Santai" },
  { id: "normal", label: "Normal" },
  { id: "brisk", label: "Cepat" },
];

const CFG_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 1.8, label: "Natural" },
  { value: 2.0, label: "Seimbang" },
  { value: 2.3, label: "Tegas" },
];

const MOOD_OPTIONS: Array<{ id: CallMood; label: string }> = [
  { id: "auto", label: "Auto" },
  { id: "natural", label: "Natural" },
  { id: "ceria", label: "Ceria" },
  { id: "ngambek", label: "Ngambek" },
  { id: "marah", label: "Marah" },
  { id: "lembut", label: "Lembut" },
];

const ENGINE_OPTIONS: Array<{ id: CallVoiceEngine; label: string }> = [
  { id: "auto", label: "Otomatis" },
  { id: "voxcpm", label: "Studio Alami" },
  { id: "indextts2", label: "Emosi Realistis" },
  { id: "chatterbox", label: "Ekspresif" },
  { id: "fast", label: "Cepat" },
];

interface VoxCpmVoicePreset {
  id: string;
  label: string;
  gender: "female" | "male";
  description: string;
  fallbackVoiceId: string;
  prompt: string;
  isAnime?: boolean;
}

const VOXCPM_VOICE_PRESETS: VoxCpmVoicePreset[] = [
  {
    id: "hangat-wanita",
    label: "Hangat & Ramah",
    gender: "female",
    description: "Lembut, natural, cocok untuk obrolan santai",
    fallbackVoiceId: "gadis",
    prompt:
      "A warm, friendly young Indonesian woman with a gentle, clear voice, smiling subtly, speaking naturally at a steady conversational pace with crisp pronunciation",
  },
  {
    id: "akrab-wanita",
    label: "Akrab & Santai",
    gender: "female",
    description: "Kasual dan dekat seperti teman sendiri",
    fallbackVoiceId: "gadis",
    prompt:
      "A relaxed, approachable young Indonesian woman in her mid-twenties, casual everyday voice like a close friend, smooth natural intonation and clear diction",
  },
  {
    id: "lembut-wanita",
    label: "Lembut & Empatik",
    gender: "female",
    description: "Halus, menenangkan, penuh perhatian",
    fallbackVoiceId: "nadia",
    prompt:
      "A soft-spoken, soothing young Indonesian woman with a warm airy voice, calm and caring tone, gentle pacing with clear articulation",
  },
  {
    id: "ceria-wanita",
    label: "Ceria & Lincah",
    gender: "female",
    description: "Cerah, bersemangat, ekspresif dan ramah",
    fallbackVoiceId: "salsa",
    prompt:
      "A bright, cheerful young Indonesian woman with lively natural energy, warm smiling tone, expressive everyday intonation and clear pronunciation",
  },
  {
    id: "ngambek-wanita",
    label: "Tara — Ekspresif & Bisa Ngambek",
    gender: "female",
    description: "Ekspresif realistis, bisa merajuk, cemberut, atau hangat",
    fallbackVoiceId: "ngambek-wanita",
    prompt:
      "An expressive young Indonesian woman with rich emotional range, playful pouting when sulking, sharp when annoyed, and warmly affectionate when happy",
  },
  {
    id: "tenang-wanita",
    label: "Tenang & Dewasa",
    gender: "female",
    description: "Stabil, lembut, meyakinkan dan rapi",
    fallbackVoiceId: "nadia",
    prompt:
      "A calm, composed adult Indonesian woman in her early thirties, smooth warm mid-low voice, steady reassuring pace and articulate pronunciation",
  },
  {
    id: "penyiar-wanita",
    label: "Penyiar & Elegan",
    gender: "female",
    description: "Jernih, mantap, seperti pembawa podcast",
    fallbackVoiceId: "gadis",
    prompt:
      "A poised, articulate adult Indonesian female podcast host, rich clear studio voice, refined engaging intonation and crisp natural cadence",
  },
  {
    id: "hangat-pria",
    label: "Hangat & Akrab",
    gender: "male",
    description: "Ramah, santai, mengalir seperti sahabat",
    fallbackVoiceId: "ardi",
    prompt:
      "A warm, friendly young Indonesian man in his late twenties, relaxed natural voice like a close friend, smooth tone and clear steady pronunciation",
  },
  {
    id: "tenang-pria",
    label: "Tenang & Jelas",
    gender: "male",
    description: "Stabil, jelas, nyaman untuk berdiskusi",
    fallbackVoiceId: "ardi",
    prompt:
      "A calm, reassuring adult Indonesian man with a balanced warm voice, steady composed pace, thoughtful tone and crisp clear diction",
  },
  {
    id: "dalam-pria",
    label: "Dalam & Santai",
    gender: "male",
    description: "Berat, kalem, ritme bicara tidak terburu-buru",
    fallbackVoiceId: "raka",
    prompt:
      "A deep, mellow adult Indonesian man in his thirties, relaxed resonant baritone voice, unhurried conversational rhythm and clear articulation",
  },
  {
    id: "ceria-pria",
    label: "Ceria & Antusias",
    gender: "male",
    description: "Lincah, positif, ringan dan akrab",
    fallbackVoiceId: "dimas",
    prompt:
      "An upbeat, enthusiastic young Indonesian man, bright friendly tone with warm natural energy, lively yet clear everyday speech",
  },
  {
    id: "lembut-pria",
    label: "Lembut & Kalem",
    gender: "male",
    description: "Pelan, sabar, menenangkan dan jernih",
    fallbackVoiceId: "raka",
    prompt:
      "A gentle, soft-spoken young Indonesian man with a smooth soothing voice, patient warm tone, unhurried natural pacing and clear speech",
  },
  {
    id: "penyiar-pria",
    label: "Penyiar & Karismatik",
    gender: "male",
    description: "Berwibawa, ekspresif, tajam seperti podcast",
    fallbackVoiceId: "ardi",
    prompt:
      "A confident, charismatic adult Indonesian male podcast host, rich smooth resonant voice, engaging expressive cadence and crisp studio clarity",
  },
  {
    id: "anime-tsundere",
    label: "Hana — Anime Tsundere",
    gender: "female",
    description: "Suara anime tsundere ekspresif dan suka ngambek manja",
    fallbackVoiceId: "anime-tsundere",
    prompt:
      "Cute expressive anime tsundere girl voice, spirited bright timbre, playful pouting sighs and lively fluctuating pitch",
    isAnime: true,
  },
  {
    id: "anime-genki",
    label: "Mika — Anime Genki",
    gender: "female",
    description: "Suara anime ceria, enerjik, dan penuh semangat",
    fallbackVoiceId: "anime-genki",
    prompt:
      "Bright bubbly energetic anime genki girl voice, sparkling cheerful enthusiasm and crisp playful inflection",
    isAnime: true,
  },
  {
    id: "anime-oneesan",
    label: "Rei — Anime Onee-san",
    gender: "female",
    description: "Suara anime lembut, dewasa, dan menenangkan",
    fallbackVoiceId: "anime-oneesan",
    prompt:
      "Warm soothing mature anime onee-san voice, velvety gentle teasing tone with calm reassuring cadence",
    isAnime: true,
  },
  {
    id: "anime-shonen",
    label: "Ren — Anime Shonen",
    gender: "male",
    description: "Suara anime pemuda bersemangat dan tegas",
    fallbackVoiceId: "anime-shonen",
    prompt:
      "Energetic passionate teenage anime shonen hero voice, bold spirited delivery with clear dynamic emphasis",
    isAnime: true,
  },
  {
    id: "anime-ikemen",
    label: "Haru — Anime Ikemen",
    gender: "male",
    description: "Suara anime kalem, dalam, dan karismatik",
    fallbackVoiceId: "anime-ikemen",
    prompt:
      "Cool composed charismatic anime ikemen male voice, smooth low-mid resonance and effortless charm",
    isAnime: true,
  },
];

const FEMALE_PRESETS = VOXCPM_VOICE_PRESETS.filter((p) => p.gender === "female" && !p.isAnime);
const MALE_PRESETS = VOXCPM_VOICE_PRESETS.filter((p) => p.gender === "male" && !p.isAnime);
const ANIME_PRESETS = VOXCPM_VOICE_PRESETS.filter((p) => Boolean(p.isAnime));
const DEFAULT_VOXCPM_PRESET = VOXCPM_VOICE_PRESETS[0];

const LEGACY_STYLE_TO_PRESET_ID: Record<string, string> = {
  "a warm, friendly young adult voice speaking naturally with gentle empathy and conversational warmth":
    "hangat-wanita",
  "a bright, cheerful, expressive young voice speaking with upbeat energy and a smiling tone":
    "ceria-wanita",
  "a soft, soothing, gentle voice speaking slowly and warmly like a caring close friend":
    "lembut-wanita",
  "a calm, steady, reassuring adult voice with clear articulation and composed pacing":
    "tenang-pria",
  "a crisp, confident, polished broadcast host voice with rich clarity and engaging intonation":
    "penyiar-pria",
  "a relaxed, casual, approachable everyday conversational voice with natural phrasing":
    "akrab-wanita",
};

function resolveInitialCustomStyle(raw?: string): string {
  const clean = (raw || "").replace(/[\r\n]+/g, " ").trim();
  if (!clean) return DEFAULT_VOXCPM_PRESET.prompt;
  const legacyId = LEGACY_STYLE_TO_PRESET_ID[clean.toLowerCase()];
  if (legacyId) {
    return (
      VOXCPM_VOICE_PRESETS.find((p) => p.id === legacyId)?.prompt ||
      DEFAULT_VOXCPM_PRESET.prompt
    );
  }
  return clean;
}

function findPresetByPrompt(prompt: string): VoxCpmVoicePreset | null {
  const normalized = prompt.replace(/[\r\n]+/g, " ").trim();
  if (!normalized) return null;
  return VOXCPM_VOICE_PRESETS.find((p) => p.prompt === normalized) || null;
}

function normalizeCfgOption(raw?: number): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return 2.0;
  let best = CFG_OPTIONS[1].value;
  let bestDist = Infinity;
  for (const opt of CFG_OPTIONS) {
    const dist = Math.abs(opt.value - raw);
    if (dist < bestDist) {
      bestDist = dist;
      best = opt.value;
    }
  }
  return best;
}

const MAX_CLONE_FILE_BYTES = 3.2 * 1024 * 1024;
const AUDIO_EXT_MIME: Record<string, string> = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  mp4: "audio/mp4",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  webm: "audio/webm",
  flac: "audio/flac",
  aac: "audio/aac",
};

function isMobileDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error("READ_FAILED"));
    reader.readAsDataURL(file);
  });
}

function makeEntryId(): string {
  return `call-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function mergeFinalUtterances(parts: string[]): string {
  let acc = "";
  for (const raw of parts) {
    const chunk = raw.replace(/\s+/g, " ").trim();
    if (!chunk) continue;
    if (!acc) {
      acc = chunk;
      continue;
    }
    const accLower = acc.toLowerCase();
    const chunkLower = chunk.toLowerCase();
    if (chunkLower === accLower || accLower.endsWith(chunkLower)) {
      continue;
    }
    if (chunkLower.startsWith(accLower)) {
      acc = chunk;
      continue;
    }
    acc = `${acc} ${chunk}`;
  }
  return acc;
}

interface QueuedSegment {
  text: string;
  pauseMs: number;
  audioPromise?: Promise<ArrayBuffer | null>;
}

export const LiveCallModal: React.FC<LiveCallModalProps> = ({
  initialVoiceId,
  initialPace,
  initialVoiceEngine,
  initialMood,
  initialCustomStyle,
  initialCfgValue,
  initialDenoise,
  userName,
  customInstructions,
  memoryEnabled,
  memoryGroupId,
  conversationId,
  conversationTitle,
  initialHistory,
  pastChats,
  preUnlockedAudioCtx,
  onChangeVoice,
  onChangePace,
  onChangeVoiceSettings,
  onClose,
}) => {
  const initialStyle = useMemo(
    () => resolveInitialCustomStyle(initialCustomStyle),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const initialMatchedPreset = useMemo(() => findPresetByPrompt(initialStyle), [initialStyle]);

  const [phase, setPhase] = useState<CallPhase>("connecting");
  const [engine, setEngine] = useState<CallEngine>("neural");
  const [voxcpmEnabled, setVoxcpmEnabled] = useState(true);
  const [selectedVoiceId, setSelectedVoiceId] = useState(
    initialMatchedPreset?.fallbackVoiceId || initialVoiceId || DEFAULT_VOXCPM_PRESET.fallbackVoiceId
  );
  const [pace, setPace] = useState<CallPace>(initialPace || "normal");
  const [voiceProvider, setVoiceProvider] = useState<CallVoiceProvider>("voxcpm");
  const [voiceEngine, setVoiceEngine] = useState<CallVoiceEngine>(initialVoiceEngine || "auto");
  const [callMood, setCallMood] = useState<CallMood>(initialMood || "auto");
  const [customStyle, setCustomStyle] = useState(initialStyle);
  const [customStyleDraft, setCustomStyleDraft] = useState(initialStyle);
  const [cfgValue, setCfgValue] = useState<number>(() => normalizeCfgOption(initialCfgValue));
  const [denoise, setDenoise] = useState<boolean>(Boolean(initialDenoise));
  const [clonedVoice, setClonedVoice] = useState<CallClonedVoice | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsTextInput, setNeedsTextInput] = useState(false);
  const [manualText, setManualText] = useState("");
  const [barLevels, setBarLevels] = useState<number[]>(() =>
    Array(CALL_BAR_COUNT).fill(1)
  );

  // Voice settings sheet state
  const [voiceSheetOpen, setVoiceSheetOpen] = useState(false);
  const [isPresetDropdownOpen, setIsPresetDropdownOpen] = useState(false);
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);
  const [isUploadingClone, setIsUploadingClone] = useState(false);
  const [cloneError, setCloneError] = useState<string | null>(null);
  const [customFeedback, setCustomFeedback] = useState<string | null>(null);

  // Refs for real-time callbacks (never stale)
  const mountedRef = useRef(true);
  const closedRef = useRef(false);
  const phaseRef = useRef<CallPhase>("connecting");
  const engineRef = useRef<CallEngine>("neural");
  const voiceIdRef = useRef(selectedVoiceId);
  const paceRef = useRef<CallPace>(pace);
  const voiceProviderRef = useRef<CallVoiceProvider>(voiceProvider);
  const voiceEngineRef = useRef<CallVoiceEngine>(voiceEngine);
  const moodRef = useRef<CallMood>(callMood);
  const customStyleRef = useRef<string>(customStyle);
  const cfgValueRef = useRef<number>(cfgValue);
  const denoiseRef = useRef<boolean>(denoise);
  const clonedVoiceRef = useRef<CallClonedVoice | null>(clonedVoice);
  const cloneFileInputRef = useRef<HTMLInputElement | null>(null);
  const customFeedbackTimerRef = useRef<number | null>(null);
  const mutedRef = useRef(false);
  const speakerOnRef = useRef(true);
  const voiceSheetOpenRef = useRef(false);
  const presetDropdownOpenRef = useRef(false);
  const transcriptRef = useRef<CallTranscriptEntry[]>([]);
  const sessionHistoryRef = useRef<Array<{ role: "user" | "assistant"; content: string }>>(
    initialHistory.slice(-10)
  );

  // Audio graph refs
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const inputAnalyserRef = useRef<AnalyserNode | null>(null);
  const inputFreqRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(preUnlockedAudioCtx);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const outputPresenceRef = useRef<BiquadFilterNode | null>(null);
  const outputAirRef = useRef<BiquadFilterNode | null>(null);
  const outputCompressorRef = useRef<DynamicsCompressorNode | null>(null);
  const outputGainRef = useRef<GainNode | null>(null);
  const outputFreqRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextPlayTimeRef = useRef(0);
  const rafRef = useRef(0);

  // Gemini Live WS refs + auto-reconnect state
  const wsRef = useRef<WebSocket | null>(null);
  const liveReadyRef = useRef(false);
  const liveUserBufRef = useRef("");
  const liveAiBufRef = useRef("");
  const liveTurnCompleteRef = useRef(true);
  const liveIdleTimerRef = useRef<number | null>(null);
  const wsHeartbeatRef = useRef<number | null>(null);
  const wsReconnectTimerRef = useRef<number | null>(null);
  const needsLiveReconnectRef = useRef(false);
  const reconnectAttemptsRef = useRef(0);
  const mutedStandbyRef = useRef(false);

  // Neural mode turn & speech recognition refs
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recRestartTimerRef = useRef<number | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const resumeListenTimerRef = useRef<number | null>(null);
  const speechFinalRef = useRef("");
  const speechInterimRef = useRef("");
  const speechLangRef = useRef("id-ID");
  const recStartTimeRef = useRef(0);
  const recHadSignalRef = useRef(false);
  const recWasNoSpeechRef = useRef(false);
  const recRapidEndCountRef = useRef(0);
  const recNetworkErrCountRef = useRef(0);
  const recStartFailCountRef = useRef(0);
  const recLastErrorRef = useRef<string | null>(null);
  const micBlockedRef = useRef(false);
  const speechPulseRef = useRef(0);
  const turnAbortRef = useRef<AbortController | null>(null);
  const turnSeqRef = useRef(0);
  const isSubmittingTurnRef = useRef(false);

  // Preview audio refs
  const previewAbortRef = useRef<AbortController | null>(null);
  const previewSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const previewActiveRef = useRef(false);

  const setPhaseSync = useCallback((next: CallPhase) => {
    phaseRef.current = next;
    if (mountedRef.current) setPhase(next);
  }, []);

  useEffect(() => {
    voiceIdRef.current = selectedVoiceId;
  }, [selectedVoiceId]);

  useEffect(() => {
    paceRef.current = pace;
  }, [pace]);

  useEffect(() => {
    voiceProviderRef.current = voiceProvider;
  }, [voiceProvider]);

  useEffect(() => {
    voiceEngineRef.current = voiceEngine;
  }, [voiceEngine]);

  useEffect(() => {
    moodRef.current = callMood;
  }, [callMood]);

  useEffect(() => {
    customStyleRef.current = customStyle;
  }, [customStyle]);

  useEffect(() => {
    cfgValueRef.current = cfgValue;
  }, [cfgValue]);

  useEffect(() => {
    denoiseRef.current = denoise;
  }, [denoise]);

  useEffect(() => {
    clonedVoiceRef.current = clonedVoice;
  }, [clonedVoice]);

  useEffect(() => {
    voiceSheetOpenRef.current = voiceSheetOpen;
  }, [voiceSheetOpen]);

  useEffect(() => {
    presetDropdownOpenRef.current = isPresetDropdownOpen;
  }, [isPresetDropdownOpen]);

  // Persist upgraded legacy voice prompts and normalized CFG once on mount
  useEffect(() => {
    const rawSaved = (initialCustomStyle || "").replace(/[\r\n]+/g, " ").trim();
    const patch: {
      callCustomStyle?: string;
      callCfgValue?: number;
      callVoiceProvider?: CallVoiceProvider;
    } = {};
    if (rawSaved !== initialStyle) {
      patch.callCustomStyle = initialStyle;
    }
    const normalizedCfg = normalizeCfgOption(initialCfgValue);
    if (typeof initialCfgValue === "number" && Math.abs(initialCfgValue - normalizedCfg) > 0.01) {
      patch.callCfgValue = normalizedCfg;
    }
    if (Object.keys(patch).length > 0) {
      patch.callVoiceProvider = "voxcpm";
      onChangeVoiceSettings?.(patch);
    }
    if (initialMatchedPreset && initialMatchedPreset.fallbackVoiceId !== initialVoiceId) {
      onChangeVoice(initialMatchedPreset.fallbackVoiceId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activePreset = useMemo(() => findPresetByPrompt(customStyle), [customStyle]);
  const draftPreset = useMemo(() => findPresetByPrompt(customStyleDraft), [customStyleDraft]);

  const applySpeakerProfile = useCallback((ctx: AudioContext, boosted: boolean) => {
    const now = ctx.currentTime;
    const presence = outputPresenceRef.current;
    const air = outputAirRef.current;
    const compressor = outputCompressorRef.current;
    const gain = outputGainRef.current;
    if (presence) {
      presence.gain.setTargetAtTime(boosted ? 2.2 : 0, now, 0.03);
    }
    if (air) {
      air.gain.setTargetAtTime(boosted ? 1.2 : 0, now, 0.03);
    }
    if (gain) {
      gain.gain.setTargetAtTime(boosted ? 1.32 : 0.88, now, 0.03);
    }
    if (compressor) {
      // Protective soft limiter sits AFTER gain so boosted speech stays clear without clipping
      compressor.threshold.setTargetAtTime(boosted ? -4 : -2, now, 0.03);
      compressor.ratio.setTargetAtTime(boosted ? 10 : 4, now, 0.03);
    }
  }, []);

  const ensureOutputGraph = useCallback(async (): Promise<AudioContext | null> => {
    let ctx = outputCtxRef.current;
    if (!ctx || ctx.state === "closed") {
      // Native device sample rate (typically 48kHz) preserves full VoxCPM 2 audio clarity
      ctx = createUnlockedAudioContext();
      outputCtxRef.current = ctx;
      outputAnalyserRef.current = null;
      outputPresenceRef.current = null;
      outputAirRef.current = null;
      outputCompressorRef.current = null;
      outputGainRef.current = null;
      outputFreqRef.current = null;
    }
    if (!ctx) return null;
    if (ctx.state === "suspended") {
      await ctx.resume().catch(() => undefined);
    }
    if (!outputAnalyserRef.current) {
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;

      // Clean vocal clarity chain: trim sub-rumble, lift natural presence & air, limit peaks safely
      const highpass = ctx.createBiquadFilter();
      highpass.type = "highpass";
      highpass.frequency.value = 75;

      const presence = ctx.createBiquadFilter();
      presence.type = "peaking";
      presence.frequency.value = 2900;
      presence.Q.value = 0.9;

      const air = ctx.createBiquadFilter();
      air.type = "highshelf";
      air.frequency.value = 8500;

      const gain = ctx.createGain();

      const compressor = ctx.createDynamicsCompressor();
      compressor.knee.value = 8;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.12;

      analyser.connect(highpass);
      highpass.connect(presence);
      presence.connect(air);
      air.connect(gain);
      gain.connect(compressor);
      compressor.connect(ctx.destination);

      outputAnalyserRef.current = analyser;
      outputPresenceRef.current = presence;
      outputAirRef.current = air;
      outputCompressorRef.current = compressor;
      outputGainRef.current = gain;
      outputFreqRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      applySpeakerProfile(ctx, speakerOnRef.current);
    }
    return ctx;
  }, [applySpeakerProfile]);

  const releaseMicHardware = useCallback(() => {
    inputAnalyserRef.current = null;
    inputFreqRef.current = null;
    if (inputCtxRef.current && inputCtxRef.current.state !== "closed") {
      inputCtxRef.current.close().catch(() => undefined);
    }
    inputCtxRef.current = null;
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
  }, []);

  const stopAiPlayback = useCallback(() => {
    if (liveIdleTimerRef.current !== null) {
      window.clearTimeout(liveIdleTimerRef.current);
      liveIdleTimerRef.current = null;
    }
    for (const src of activeSourcesRef.current) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // Ignore already stopped source
      }
    }
    activeSourcesRef.current.clear();
    nextPlayTimeRef.current = 0;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }, []);

  const stopPreview = useCallback(() => {
    previewActiveRef.current = false;
    if (previewAbortRef.current) {
      previewAbortRef.current.abort();
      previewAbortRef.current = null;
    }
    if (previewSourceRef.current) {
      try {
        previewSourceRef.current.onended = null;
        previewSourceRef.current.stop();
        previewSourceRef.current.disconnect();
      } catch {
        // Ignore
      }
      previewSourceRef.current = null;
    }
    if (mountedRef.current) {
      setPreviewingVoiceId(null);
      setPreviewLoadingId(null);
    }
  }, []);

  const stopRecognition = useCallback(() => {
    if (recRestartTimerRef.current !== null) {
      window.clearTimeout(recRestartTimerRef.current);
      recRestartTimerRef.current = null;
    }
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (resumeListenTimerRef.current !== null) {
      window.clearTimeout(resumeListenTimerRef.current);
      resumeListenTimerRef.current = null;
    }
    const rec = recognitionRef.current;
    if (rec) {
      recognitionRef.current = null;
      rec.onsoundstart = null;
      rec.onspeechstart = null;
      rec.onspeechend = null;
      rec.onsoundend = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // Ignore abort errors
      }
    }
    speechFinalRef.current = "";
    speechInterimRef.current = "";
    speechPulseRef.current = 0;
  }, []);

  const fetchTtsAudio = useCallback(
    async (text: string, signal: AbortSignal, overrideVoiceId?: string): Promise<ArrayBuffer | null> => {
      try {
        const provider = voiceEngineRef.current === "fast" ? "fast" : voiceProviderRef.current;
        const activeEngine = voiceEngineRef.current;
        const useVoxCpmExtras = provider === "voxcpm";
        const activeClone = useVoxCpmExtras ? clonedVoiceRef.current : null;
        const activeCustom = useVoxCpmExtras && !activeClone ? customStyleRef.current : "";

        const res = await apiFetch("/api/call/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text,
            voiceId: overrideVoiceId || voiceIdRef.current,
            pace: paceRef.current,
            mood: moodRef.current,
            engine: activeEngine,
            provider,
            customStyle: activeCustom || undefined,
            cloneId: activeClone?.cloneId || undefined,
            promptText: activeClone?.transcript || undefined,
            usePromptText: Boolean(activeClone?.usePromptText),
            cfgValue: cfgValueRef.current,
            denoise: Boolean(activeClone && denoiseRef.current),
            anchor: true,
          }),
          signal,
        });
        if (res.status === 410 && activeClone && clonedVoiceRef.current?.cloneId === activeClone.cloneId) {
          clonedVoiceRef.current = null;
          if (mountedRef.current) setClonedVoice(null);
          return null;
        }
        if (!res.ok) return null;
        const buf = await res.arrayBuffer();
        return buf.byteLength > 256 ? buf : null;
      } catch {
        return null;
      }
    },
    []
  );

  // Forward ref so startRecognition and submitNeuralTurn can call each other safely
  const startListeningNeuralRef = useRef<() => void>(() => undefined);

  const scheduleResumeListening = useCallback((delayMs = 190) => {
    if (resumeListenTimerRef.current !== null) {
      window.clearTimeout(resumeListenTimerRef.current);
    }
    resumeListenTimerRef.current = window.setTimeout(() => {
      resumeListenTimerRef.current = null;
      if (closedRef.current || engineRef.current !== "neural") return;
      if (isSubmittingTurnRef.current) return;
      setPhaseSync("listening");
      if (!mutedRef.current && !previewActiveRef.current && !micBlockedRef.current) {
        startListeningNeuralRef.current();
      }
    }, delayMs);
  }, [setPhaseSync]);

  const playQueuedSegments = useCallback(
    async (
      queue: QueuedSegment[],
      isStreamDone: () => boolean,
      pumpNextTts: (upToIndex: number) => void,
      myTurnSeq: number,
      signal: AbortSignal
    ) => {
      const ctx = await ensureOutputGraph();
      const analyser = outputAnalyserRef.current;
      let cursor = 0;
      let lastEndTime = ctx ? ctx.currentTime : 0;
      let startedSpeaking = false;

      while (!signal.aborted && !closedRef.current && turnSeqRef.current === myTurnSeq) {
        if (cursor >= queue.length) {
          if (isStreamDone()) break;
          await new Promise((r) => window.setTimeout(r, 25));
          continue;
        }

        const itemIdx = cursor++;
        pumpNextTts(itemIdx);
        const item = queue[itemIdx];
        const audioBufRaw = item.audioPromise ? await item.audioPromise : null;
        if (signal.aborted || closedRef.current || turnSeqRef.current !== myTurnSeq) {
          return;
        }

        // Start fetching the next segment only AFTER the current one finished so VoxCPM 2
        // runs 1 request at a time and always reuses the anchored voice timbre.
        pumpNextTts(itemIdx + 1);

        const jitter = Math.round((Math.random() - 0.5) * 60);
        const pauseSec = Math.max(0.08, (item.pauseMs + jitter) / 1000);

        if (audioBufRaw && ctx && analyser) {
          try {
            if (ctx.state === "suspended") {
              await ctx.resume().catch(() => undefined);
            }
            const decoded = await ctx.decodeAudioData(audioBufRaw.slice(0));
            if (signal.aborted || closedRef.current || turnSeqRef.current !== myTurnSeq) {
              return;
            }

            if (!startedSpeaking) {
              startedSpeaking = true;
              setPhaseSync("speaking");
            }

            const now = ctx.currentTime;
            const startAt = Math.max(now + 0.02, nextPlayTimeRef.current || now + 0.02);
            const source = ctx.createBufferSource();
            source.buffer = decoded;
            source.connect(analyser);
            activeSourcesRef.current.add(source);
            source.onended = () => {
              activeSourcesRef.current.delete(source);
            };
            source.start(startAt);

            lastEndTime = startAt + decoded.duration;
            nextPlayTimeRef.current = lastEndTime + pauseSec;
            continue;
          } catch {
            // Fall through to browser speech synthesis if decode fails
          }
        }

        // Graceful fallback if TTS synthesis returned empty/failed
        if (!startedSpeaking) {
          startedSpeaking = true;
          setPhaseSync("speaking");
        }
        const matched = findPresetByPrompt(customStyleRef.current);
        const currentGender: "female" | "male" =
          matched?.gender ||
          (["ardi", "raka", "dimas"].includes(voiceIdRef.current) ? "male" : "female");
        await speakBrowserFallback(item.text, currentGender, paceRef.current, signal);
        if (signal.aborted || closedRef.current || turnSeqRef.current !== myTurnSeq) {
          return;
        }
        await new Promise((r) => window.setTimeout(r, Math.round(pauseSec * 1000)));
        if (ctx) {
          lastEndTime = ctx.currentTime;
          nextPlayTimeRef.current = ctx.currentTime;
        }
      }

      if (signal.aborted || closedRef.current || turnSeqRef.current !== myTurnSeq) return;

      // Wait until the last scheduled audio source finishes playing
      if (ctx && lastEndTime > ctx.currentTime) {
        const waitMs = Math.ceil((lastEndTime - ctx.currentTime) * 1000) + 60;
        await new Promise<void>((resolve) => {
          const t = window.setTimeout(resolve, waitMs);
          signal.addEventListener(
            "abort",
            () => {
              window.clearTimeout(t);
              resolve();
            },
            { once: true }
          );
        });
      }
    },
    [ensureOutputGraph, setPhaseSync]
  );

  const submitNeuralTurn = useCallback(
    async (rawUtterance: string) => {
      const text = rawUtterance.trim();
      if (!text || closedRef.current) return;

      stopRecognition();
      stopPreview();
      if (turnAbortRef.current) {
        turnAbortRef.current.abort();
      }
      stopAiPlayback();

      const mySeq = ++turnSeqRef.current;
      const controller = new AbortController();
      turnAbortRef.current = controller;
      isSubmittingTurnRef.current = true;
      setPhaseSync("thinking");
      setErrorMsg(null);

      const historySnapshot = sessionHistoryRef.current.slice(-14);
      transcriptRef.current.push({
        id: makeEntryId(),
        role: "user",
        text,
        createdAt: Date.now(),
      });

      const queue: QueuedSegment[] = [];
      let streamDone = false;
      let fullReply = "";
      let nextFetchIndex = 0;
      let ttsInFlight = false;
      let allowedFetchIndex = 0;

      const pumpNextTts = (upToIndex?: number) => {
        if (typeof upToIndex === "number" && upToIndex > allowedFetchIndex) {
          allowedFetchIndex = upToIndex;
        }
        if (ttsInFlight || controller.signal.aborted || closedRef.current || turnSeqRef.current !== mySeq) {
          return;
        }
        if (nextFetchIndex >= queue.length || nextFetchIndex > allowedFetchIndex) {
          return;
        }
        const idx = nextFetchIndex++;
        const seg = queue[idx];
        if (!seg || seg.audioPromise) return;
        ttsInFlight = true;
        seg.audioPromise = fetchTtsAudio(seg.text, controller.signal).finally(() => {
          ttsInFlight = false;
          pumpNextTts();
        });
      };

      const playbackPromise = playQueuedSegments(
        queue,
        () => streamDone,
        pumpNextTts,
        mySeq,
        controller.signal
      );

      try {
        const res = await apiFetch("/api/call/turn", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(memoryGroupId ? { "X-Memory-Group": memoryGroupId } : {}),
          },
          body: JSON.stringify({
            text,
            history: historySnapshot,
            userName,
            customInstructions,
            memoryEnabled,
            memoryGroupId,
            conversationId,
            conversationTitle,
            pastChats,
            voiceId: voiceIdRef.current,
            pace: paceRef.current,
            mood: moodRef.current,
            engine: voiceEngineRef.current,
            customStyle: customStyleRef.current,
            provider: voiceEngineRef.current === "fast" ? "fast" : voiceProviderRef.current,
          }),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          throw new Error("Gagal menghubungi AI.");
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let sseBuf = "";

        while (!controller.signal.aborted && turnSeqRef.current === mySeq) {
          const { done, value } = await reader.read();
          if (done) break;
          sseBuf += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
          const lines = sseBuf.split("\n");
          sseBuf = lines.pop() || "";

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith("data:")) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr) continue;
            try {
              const evt = JSON.parse(jsonStr) as {
                type?: string;
                text?: string;
                pauseMs?: number;
                fullText?: string;
                error?: string;
              };
              if (evt.error) {
                throw new Error(evt.error);
              }
              if (evt.type === "segment" && evt.text) {
                const segText = evt.text;
                const pauseMs = typeof evt.pauseMs === "number" ? evt.pauseMs : 280;
                fullReply = fullReply ? `${fullReply} ${segText}` : segText;
                queue.push({ text: segText, pauseMs });
                pumpNextTts();
              } else if (evt.type === "done" && evt.fullText) {
                fullReply = evt.fullText;
              }
            } catch (parseErr) {
              if (parseErr instanceof Error && parseErr.message !== "Unexpected end of JSON input") {
                if (jsonStr.includes('"error"')) throw parseErr;
              }
            }
          }
        }
      } catch (err) {
        if (!controller.signal.aborted && turnSeqRef.current === mySeq && mountedRef.current) {
          const msg = err instanceof Error ? err.message : "Gangguan koneksi suara.";
          setErrorMsg(msg);
        }
      } finally {
        streamDone = true;
      }

      await playbackPromise;

      if (!controller.signal.aborted && turnSeqRef.current === mySeq) {
        if (fullReply.trim()) {
          sessionHistoryRef.current = [
            ...historySnapshot.slice(-12),
            { role: "user", content: text },
            { role: "assistant", content: fullReply.trim() },
          ];
          transcriptRef.current.push({
            id: makeEntryId(),
            role: "assistant",
            text: fullReply.trim(),
            createdAt: Date.now(),
          });
        } else {
          sessionHistoryRef.current = [
            ...historySnapshot.slice(-13),
            { role: "user", content: text },
          ];
        }
        isSubmittingTurnRef.current = false;
        nextPlayTimeRef.current = 0;
        scheduleResumeListening(200);
      }
    },
    [
      conversationId,
      conversationTitle,
      customInstructions,
      fetchTtsAudio,
      memoryEnabled,
      memoryGroupId,
      pastChats,
      playQueuedSegments,
      scheduleResumeListening,
      setPhaseSync,
      stopAiPlayback,
      stopPreview,
      stopRecognition,
      userName,
    ]
  );

  const startListeningNeural = useCallback(() => {
    if (
      closedRef.current ||
      engineRef.current !== "neural" ||
      mutedRef.current ||
      previewActiveRef.current ||
      isSubmittingTurnRef.current
    ) {
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setNeedsTextInput(true);
      setErrorMsg("Browser ini belum mendukung deteksi suara langsung. Ketik pesan di bawah.");
      return;
    }

    if (recognitionRef.current) return;

    const mobile = isMobileDevice();
    const rec = new Ctor();
    rec.lang = speechLangRef.current;
    // Android Chrome stalls or duplicates results when continuous = true;
    // single-utterance mode looping cleanly on `onend` is far more reliable.
    rec.continuous = !mobile;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    speechFinalRef.current = "";
    speechInterimRef.current = "";
    recHadSignalRef.current = false;
    recWasNoSpeechRef.current = false;
    recStartTimeRef.current = typeof performance !== "undefined" ? performance.now() : Date.now();

    const armSilenceCommit = (hasFinal: boolean) => {
      if (silenceTimerRef.current !== null) {
        window.clearTimeout(silenceTimerRef.current);
      }
      const baseMs = hasFinal
        ? paceRef.current === "relaxed"
          ? 1250
          : paceRef.current === "brisk"
            ? 800
            : 980
        : 1550;
      silenceTimerRef.current = window.setTimeout(() => {
        silenceTimerRef.current = null;
        const combined = mergeFinalUtterances([
          speechFinalRef.current,
          speechInterimRef.current,
        ]);
        if (combined.length > 0 && phaseRef.current === "listening" && !mutedRef.current) {
          submitNeuralTurn(combined);
        }
      }, baseMs);
    };

    rec.onsoundstart = () => {
      recHadSignalRef.current = true;
      speechPulseRef.current = Math.max(speechPulseRef.current, 0.72);
    };

    rec.onspeechstart = () => {
      recHadSignalRef.current = true;
      recRapidEndCountRef.current = 0;
      speechPulseRef.current = 1;
    };

    rec.onspeechend = () => {
      speechPulseRef.current = Math.min(speechPulseRef.current, 0.35);
    };

    rec.onsoundend = () => {
      speechPulseRef.current = 0;
    };

    rec.onresult = (event: SpeechRecognitionEventLike) => {
      if (closedRef.current || phaseRef.current !== "listening" || mutedRef.current) return;
      recHadSignalRef.current = true;
      recRapidEndCountRef.current = 0;
      recNetworkErrCountRef.current = 0;
      recStartFailCountRef.current = 0;
      recLastErrorRef.current = null;
      speechPulseRef.current = 1;

      const finalParts: string[] = [];
      let interimChunk = "";
      let addedFinal = false;

      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        const txt = res?.[0]?.transcript || "";
        if (!txt.trim()) continue;
        if (res.isFinal) {
          finalParts.push(txt);
          if (i >= event.resultIndex) addedFinal = true;
        } else {
          interimChunk = interimChunk ? `${interimChunk} ${txt.trim()}` : txt.trim();
        }
      }

      speechFinalRef.current = mergeFinalUtterances(finalParts);
      speechInterimRef.current = interimChunk.trim();
      const liveText = mergeFinalUtterances([
        speechFinalRef.current,
        speechInterimRef.current,
      ]);
      if (liveText) {
        if (mountedRef.current) setErrorMsg(null);
        armSilenceCommit(addedFinal || speechInterimRef.current.length === 0);
      }
    };

    rec.onerror = (ev) => {
      if (recognitionRef.current !== rec) return;
      const code = ev.error || "";
      if (code === "no-speech") {
        recWasNoSpeechRef.current = true;
        return;
      }
      if (code === "not-allowed" || code === "service-not-allowed") {
        micBlockedRef.current = true;
        setErrorMsg(
          "Izin mikrofon ditolak atau diblokir oleh Chrome. Izinkan mikrofon di setelan situs, atau buka di tab baru."
        );
        setNeedsTextInput(true);
        setPhaseSync("error");
        stopRecognition();
        return;
      }
      if ((code === "audio-capture" || code === "aborted") && micStreamRef.current) {
        // Release held getUserMedia stream so Chrome's recognizer owns the mic exclusively
        releaseMicHardware();
        stopRecognition();
        recRestartTimerRef.current = window.setTimeout(() => {
          recRestartTimerRef.current = null;
          startListeningNeuralRef.current();
        }, 200);
        return;
      }
      if (code === "language-not-supported" && speechLangRef.current !== "en-US") {
        speechLangRef.current = "en-US";
        stopRecognition();
        recRestartTimerRef.current = window.setTimeout(() => {
          recRestartTimerRef.current = null;
          startListeningNeuralRef.current();
        }, 150);
        return;
      }
      if (code === "network") {
        recNetworkErrCountRef.current += 1;
        recLastErrorRef.current =
          "Chrome gagal terhubung ke layanan pengenalan suara. Periksa internet atau ketik di bawah.";
        if (recNetworkErrCountRef.current >= 3 && mountedRef.current) {
          setErrorMsg(recLastErrorRef.current);
          setNeedsTextInput(true);
        }
      } else if (code === "audio-capture") {
        recLastErrorRef.current =
          "Mikrofon tidak terdeteksi atau sedang dipakai aplikasi lain.";
      }
    };

    rec.onend = () => {
      if (recognitionRef.current !== rec) return;
      recognitionRef.current = null;
      speechPulseRef.current = 0;

      const pending = mergeFinalUtterances([
        speechFinalRef.current,
        speechInterimRef.current,
      ]);
      if (pending && phaseRef.current === "listening" && !mutedRef.current) {
        if (silenceTimerRef.current !== null) {
          window.clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }
        submitNeuralTurn(pending);
        return;
      }

      if (
        closedRef.current ||
        engineRef.current !== "neural" ||
        phaseRef.current !== "listening" ||
        mutedRef.current ||
        previewActiveRef.current ||
        isSubmittingTurnRef.current
      ) {
        return;
      }

      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      const livedMs = now - recStartTimeRef.current;
      if (!recHadSignalRef.current && !recWasNoSpeechRef.current && livedMs < 1100) {
        recRapidEndCountRef.current += 1;
      } else {
        recRapidEndCountRef.current = 0;
      }

      if (recRapidEndCountRef.current >= 5) {
        if (mountedRef.current) {
          setErrorMsg(
            recLastErrorRef.current ||
              "Chrome gagal mendeteksi suara di tab ini. Pastikan izin mikrofon & aplikasi Google aktif, atau buka di tab baru."
          );
          setNeedsTextInput(true);
        }
        return;
      }

      recRestartTimerRef.current = window.setTimeout(() => {
        recRestartTimerRef.current = null;
        startListeningNeuralRef.current();
      }, mobile ? 220 : 300);
    };

    recognitionRef.current = rec;
    try {
      rec.start();
      recStartFailCountRef.current = 0;
    } catch {
      recognitionRef.current = null;
      recStartFailCountRef.current += 1;
      if (recStartFailCountRef.current <= 4 && !closedRef.current && !mutedRef.current) {
        recRestartTimerRef.current = window.setTimeout(() => {
          recRestartTimerRef.current = null;
          startListeningNeuralRef.current();
        }, 400 * recStartFailCountRef.current);
      } else if (mountedRef.current) {
        setErrorMsg("Chrome gagal memulai mikrofon suara. Ketuk lingkaran untuk coba lagi.");
        setNeedsTextInput(true);
      }
    }
  }, [releaseMicHardware, setPhaseSync, stopRecognition, submitNeuralTurn]);

  useEffect(() => {
    startListeningNeuralRef.current = startListeningNeural;
  }, [startListeningNeural]);

  const flushLiveTranscripts = useCallback(() => {
    const u = liveUserBufRef.current.replace(/\s+/g, " ").trim();
    const a = liveAiBufRef.current.replace(/\s+/g, " ").trim();
    liveUserBufRef.current = "";
    liveAiBufRef.current = "";
    if (u) {
      transcriptRef.current.push({
        id: makeEntryId(),
        role: "user",
        text: u,
        createdAt: Date.now(),
      });
      sessionHistoryRef.current = [
        ...sessionHistoryRef.current.slice(-13),
        { role: "user", content: u },
      ];
    }
    if (a) {
      transcriptRef.current.push({
        id: makeEntryId(),
        role: "assistant",
        text: a,
        createdAt: Date.now(),
      });
      sessionHistoryRef.current = [
        ...sessionHistoryRef.current.slice(-13),
        { role: "assistant", content: a },
      ];
    }
  }, []);

  const closeWebSocket = useCallback(() => {
    if (wsHeartbeatRef.current !== null) {
      window.clearInterval(wsHeartbeatRef.current);
      wsHeartbeatRef.current = null;
    }
    if (wsReconnectTimerRef.current !== null) {
      window.clearTimeout(wsReconnectTimerRef.current);
      wsReconnectTimerRef.current = null;
    }
    const ws = wsRef.current;
    wsRef.current = null;
    liveReadyRef.current = false;
    if (ws) {
      ws.onopen = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "stop" }));
        }
        ws.close();
      } catch {
        // Ignore close errors
      }
    }
  }, []);

  const disconnectInputProcessor = useCallback(() => {
    if (processorRef.current) {
      try {
        processorRef.current.onaudioprocess = null;
        processorRef.current.disconnect();
      } catch {
        // Ignore
      }
      processorRef.current = null;
    }
  }, []);

  const connectNeuralMode = useCallback(
    async (playEnterChime: boolean) => {
      closeWebSocket();
      disconnectInputProcessor();
      engineRef.current = "neural";
      if (mountedRef.current) {
        setEngine("neural");
        setErrorMsg(null);
      }
      const ctx = await ensureOutputGraph();
      if (playEnterChime) {
        playSoftChime(ctx, "connect");
      }
      if (!getSpeechRecognitionCtor()) {
        setNeedsTextInput(true);
      }
      setPhaseSync("listening");
      if (!mutedRef.current) {
        // Brief pause after connect chime so it never overlaps recognition startup
        scheduleResumeListening(260);
      }
    },
    [
      closeWebSocket,
      disconnectInputProcessor,
      ensureOutputGraph,
      scheduleResumeListening,
      setPhaseSync,
    ]
  );

  const connectGeminiLive = useCallback(
    async (stream: MediaStream, isReconnect: boolean) => {
      closeWebSocket();
      disconnectInputProcessor();
      stopRecognition();
      stopAiPlayback();
      liveReadyRef.current = false;
      liveTurnCompleteRef.current = true;
      needsLiveReconnectRef.current = false;
      mutedStandbyRef.current = false;
      engineRef.current = "gemini-live";
      if (mountedRef.current) {
        setEngine("gemini-live");
        setPhaseSync(isReconnect ? "listening" : "connecting");
        setErrorMsg(null);
      }

      const outCtx = await ensureOutputGraph();
      const Ctor = getAudioContextCtor();
      if (!outCtx || !Ctor) {
        await connectNeuralMode(false);
        return;
      }

      const inCtx = inputCtxRef.current;
      if (inCtx && inCtx.state === "suspended") {
        await inCtx.resume().catch(() => undefined);
      }

      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live-call`);
      wsRef.current = ws;

      const startTimeout = window.setTimeout(() => {
        if (!liveReadyRef.current && wsRef.current === ws && !closedRef.current) {
          connectNeuralMode(false);
        }
      }, 9000);

      ws.onopen = async () => {
        if (closedRef.current || wsRef.current !== ws) return;
        const authToken = await getCurrentIdToken().catch(() => null);
        if (closedRef.current || wsRef.current !== ws || ws.readyState !== WebSocket.OPEN) {
          return;
        }
        ws.send(
          JSON.stringify({
            type: "start",
            authToken,
            voiceId: voiceIdRef.current,
            pace: paceRef.current,
            mood: moodRef.current,
            muted: mutedRef.current,
            userName,
            customInstructions,
            memoryEnabled,
            memoryGroupId,
            conversationId,
            conversationTitle,
            history: sessionHistoryRef.current.slice(-10),
            pastChats,
          })
        );
        if (wsHeartbeatRef.current !== null) {
          window.clearInterval(wsHeartbeatRef.current);
        }
        wsHeartbeatRef.current = window.setInterval(() => {
          if (wsRef.current === ws && ws.readyState === WebSocket.OPEN) {
            try {
              ws.send(JSON.stringify({ type: "ping" }));
            } catch {
              // Ignore ping errors
            }
          }
        }, 20000);
      };

      ws.onmessage = async (event) => {
        if (closedRef.current || wsRef.current !== ws) return;
        let msg: {
          type?: string;
          data?: string;
          text?: string;
          error?: string;
        };
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }

        if (msg.type === "pong") {
          return;
        }

        if (msg.type === "muted_standby" || msg.type === "reconnect_needed") {
          window.clearTimeout(startTimeout);
          if (wsHeartbeatRef.current !== null) {
            window.clearInterval(wsHeartbeatRef.current);
            wsHeartbeatRef.current = null;
          }
          if (mutedRef.current) {
            needsLiveReconnectRef.current = true;
            mutedStandbyRef.current = true;
            liveReadyRef.current = true;
            setErrorMsg(null);
            setPhaseSync("listening");
            return;
          }
          if (micStreamRef.current && reconnectAttemptsRef.current < 4) {
            reconnectAttemptsRef.current += 1;
            wsReconnectTimerRef.current = window.setTimeout(() => {
              wsReconnectTimerRef.current = null;
              if (!closedRef.current && micStreamRef.current && !mutedRef.current) {
                connectGeminiLive(micStreamRef.current, true);
              }
            }, 650);
          } else {
            await connectNeuralMode(false);
          }
          return;
        }

        if (msg.type === "fallback") {
          window.clearTimeout(startTimeout);
          await connectNeuralMode(false);
          return;
        }

        if (msg.type === "ready") {
          window.clearTimeout(startTimeout);
          liveReadyRef.current = true;
          reconnectAttemptsRef.current = 0;
          needsLiveReconnectRef.current = false;
          mutedStandbyRef.current = false;
          setErrorMsg(null);
          setPhaseSync("listening");

          // Wire 16kHz PCM mic streaming with zero-gain sink (no speaker echo)
          const activeInCtx = inputCtxRef.current;
          if (activeInCtx && activeInCtx.state !== "closed") {
            const source = activeInCtx.createMediaStreamSource(stream);
            const processor = activeInCtx.createScriptProcessor(4096, 1, 1);
            const silentGain = activeInCtx.createGain();
            silentGain.gain.value = 0;
            processor.onaudioprocess = (ev) => {
              if (
                closedRef.current ||
                wsRef.current !== ws ||
                ws.readyState !== WebSocket.OPEN ||
                !liveReadyRef.current ||
                mutedRef.current ||
                previewActiveRef.current
              ) {
                return;
              }
              const raw = ev.inputBuffer.getChannelData(0);
              const pcm16k = downsampleTo16k(raw, activeInCtx.sampleRate);
              ws.send(
                JSON.stringify({
                  type: "audio",
                  data: float32ToPcm16Base64(pcm16k),
                })
              );
            };
            source.connect(processor);
            processor.connect(silentGain);
            silentGain.connect(activeInCtx.destination);
            processorRef.current = processor;
          }
          return;
        }

        if (msg.type === "interrupted") {
          stopAiPlayback();
          flushLiveTranscripts();
          liveTurnCompleteRef.current = true;
          setPhaseSync("listening");
          return;
        }

        if (msg.type === "input_transcript" && msg.text) {
          if (liveAiBufRef.current) {
            flushLiveTranscripts();
          }
          liveUserBufRef.current += msg.text;
          return;
        }

        if (msg.type === "output_transcript" && msg.text) {
          liveTurnCompleteRef.current = false;
          liveAiBufRef.current += msg.text;
          return;
        }

        if (msg.type === "audio" && msg.data) {
          liveTurnCompleteRef.current = false;
          const ctx = await ensureOutputGraph();
          const analyser = outputAnalyserRef.current;
          if (!ctx || !analyser || closedRef.current) return;
          const buffer = pcm16Base64ToAudioBuffer(ctx, msg.data, 24000);
          const now = ctx.currentTime;
          const startAt = Math.max(now + 0.015, nextPlayTimeRef.current || now + 0.015);
          const src = ctx.createBufferSource();
          src.buffer = buffer;
          src.connect(analyser);
          activeSourcesRef.current.add(src);
          src.onended = () => {
            activeSourcesRef.current.delete(src);
            if (
              activeSourcesRef.current.size === 0 &&
              liveTurnCompleteRef.current &&
              !closedRef.current &&
              engineRef.current === "gemini-live"
            ) {
              setPhaseSync("listening");
            }
          };
          src.start(startAt);
          nextPlayTimeRef.current = startAt + buffer.duration;
          if (phaseRef.current !== "speaking") {
            setPhaseSync("speaking");
          }
          return;
        }

        if (msg.type === "turn_complete") {
          liveTurnCompleteRef.current = true;
          flushLiveTranscripts();
          const ctx = outputCtxRef.current;
          const remainingMs =
            ctx && nextPlayTimeRef.current > ctx.currentTime
              ? Math.ceil((nextPlayTimeRef.current - ctx.currentTime) * 1000) + 120
              : 120;
          if (liveIdleTimerRef.current !== null) {
            window.clearTimeout(liveIdleTimerRef.current);
          }
          liveIdleTimerRef.current = window.setTimeout(() => {
            liveIdleTimerRef.current = null;
            if (
              !closedRef.current &&
              liveTurnCompleteRef.current &&
              engineRef.current === "gemini-live"
            ) {
              setPhaseSync("listening");
            }
          }, remainingMs);
          return;
        }

        if (msg.type === "error" && msg.error) {
          if (!liveReadyRef.current) {
            window.clearTimeout(startTimeout);
            await connectNeuralMode(false);
          } else if (mutedRef.current) {
            needsLiveReconnectRef.current = true;
            mutedStandbyRef.current = true;
          } else if (mountedRef.current) {
            setErrorMsg(msg.error);
          }
        }
      };

      ws.onerror = () => {
        if (!liveReadyRef.current && wsRef.current === ws && !closedRef.current) {
          window.clearTimeout(startTimeout);
          connectNeuralMode(false);
        }
      };

      ws.onclose = () => {
        window.clearTimeout(startTimeout);
        if (wsHeartbeatRef.current !== null) {
          window.clearInterval(wsHeartbeatRef.current);
          wsHeartbeatRef.current = null;
        }
        if (wsRef.current !== ws || closedRef.current) return;
        wsRef.current = null;
        if (!liveReadyRef.current) {
          connectNeuralMode(false);
          return;
        }
        flushLiveTranscripts();
        // If muted for a long duration, remain silently in standby and auto-reconnect on unmute
        if (mutedRef.current) {
          needsLiveReconnectRef.current = true;
          mutedStandbyRef.current = true;
          setErrorMsg(null);
          setPhaseSync("listening");
          return;
        }
        if (micStreamRef.current && reconnectAttemptsRef.current < 4) {
          reconnectAttemptsRef.current += 1;
          setErrorMsg(null);
          setPhaseSync("connecting");
          wsReconnectTimerRef.current = window.setTimeout(() => {
            wsReconnectTimerRef.current = null;
            if (!closedRef.current && micStreamRef.current && !mutedRef.current) {
              connectGeminiLive(micStreamRef.current, true);
            }
          }, 700);
          return;
        }
        connectNeuralMode(false);
      };
    },
    [
      closeWebSocket,
      connectNeuralMode,
      conversationId,
      conversationTitle,
      customInstructions,
      disconnectInputProcessor,
      ensureOutputGraph,
      flushLiveTranscripts,
      memoryEnabled,
      memoryGroupId,
      pastChats,
      setPhaseSync,
      stopAiPlayback,
      stopRecognition,
      userName,
    ]
  );

  const initCall = useCallback(async (playEnterChime = false) => {
    setErrorMsg(null);
    recRapidEndCountRef.current = 0;
    recNetworkErrCountRef.current = 0;
    recStartFailCountRef.current = 0;
    recLastErrorRef.current = null;
    micBlockedRef.current = false;
    setPhaseSync("connecting");

    let fetchedEngine: CallEngine = "neural";
    try {
      const cfgRes = await apiFetch("/api/call/config");
      if (cfgRes.ok) {
        const cfg = (await cfgRes.json()) as {
          engine?: CallEngine;
          available?: boolean;
          voxcpmEnabled?: boolean;
        };
        if (cfg.available === false) {
          setErrorMsg("Layanan panggilan suara belum aktif.");
          setPhaseSync("error");
          return;
        }
        if (cfg.voxcpmEnabled === false) {
          setVoxcpmEnabled(false);
          setVoiceProvider("fast");
          voiceProviderRef.current = "fast";
        } else {
          setVoxcpmEnabled(true);
          setVoiceProvider("voxcpm");
          voiceProviderRef.current = "voxcpm";
        }
        fetchedEngine = cfg.engine === "gemini-live" ? "gemini-live" : "neural";
      }
    } catch {
      // Keep defaults and continue
    }

    if (closedRef.current) return;

    // On mobile browsers in neural mode, holding a getUserMedia stream blocks
    // SpeechRecognition from capturing audio (Android Chrome exclusive mic lock).
    const skipMicStream =
      fetchedEngine !== "gemini-live" &&
      isMobileDevice() &&
      Boolean(getSpeechRecognitionCtor());

    let stream = micStreamRef.current;
    if (!skipMicStream && (!stream || stream.getTracks().every((t) => t.readyState === "ended"))) {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setErrorMsg("Browser ini belum mendukung akses mikrofon.");
        setPhaseSync("error");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (closedRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        micStreamRef.current = stream;
      } catch {
        setErrorMsg("Izin mikrofon diperlukan untuk memulai panggilan suara.");
        setPhaseSync("error");
        return;
      }
    }

    // Set up input analyser for reactive mic orb motion when a stream is held
    const Ctor = getAudioContextCtor();
    if (stream && Ctor && (!inputCtxRef.current || inputCtxRef.current.state === "closed")) {
      try {
        const inCtx = new Ctor({ sampleRate: 16000 });
        inputCtxRef.current = inCtx;
        const src = inCtx.createMediaStreamSource(stream);
        const analyser = inCtx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.76;
        src.connect(analyser);
        inputAnalyserRef.current = analyser;
        inputFreqRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      } catch {
        try {
          const inCtx = new Ctor();
          inputCtxRef.current = inCtx;
          const src = inCtx.createMediaStreamSource(stream);
          const analyser = inCtx.createAnalyser();
          analyser.fftSize = 128;
          analyser.smoothingTimeConstant = 0.76;
          src.connect(analyser);
          inputAnalyserRef.current = analyser;
          inputFreqRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
        } catch {
          // Proceed without visualiser analyser
        }
      }
    }

    if (fetchedEngine === "gemini-live" && stream) {
      if (playEnterChime) {
        const ctx = await ensureOutputGraph();
        playSoftChime(ctx, "connect");
      }
      await connectGeminiLive(stream, false);
    } else {
      await connectNeuralMode(playEnterChime);
    }
  }, [connectGeminiLive, connectNeuralMode, ensureOutputGraph, setPhaseSync]);

  // Boot call & 60fps wave bar animation loop
  useEffect(() => {
    mountedRef.current = true;
    closedRef.current = false;
    initCall();

    const tick = () => {
      if (closedRef.current) return;
      const maxLevel = ORB_MAX_LEVEL;
      const p = phaseRef.current;

      if (p === "error" || (p === "listening" && mutedRef.current)) {
        setBarLevels(Array(CALL_BAR_COUNT).fill(0));
      } else if (p === "speaking" || previewActiveRef.current) {
        setBarLevels(
          sampleAnalyserLevels(
            outputAnalyserRef.current,
            outputFreqRef.current,
            CALL_BAR_COUNT,
            maxLevel,
            { boost: 1.85, idleAmp: 0.22, speed: 0.0075 }
          )
        );
      } else if (p === "thinking") {
        setBarLevels(
          sampleAnalyserLevels(null, null, CALL_BAR_COUNT, maxLevel, {
            idleAmp: 0.36,
            speed: 0.0085,
          })
        );
      } else if (p === "connecting") {
        setBarLevels(
          sampleAnalyserLevels(null, null, CALL_BAR_COUNT, maxLevel, {
            idleAmp: 0.2,
            speed: 0.005,
          })
        );
      } else {
        if (speechPulseRef.current > 0.01) {
          speechPulseRef.current *= 0.92;
        } else {
          speechPulseRef.current = 0;
        }
        setBarLevels(
          sampleAnalyserLevels(
            inputAnalyserRef.current,
            inputFreqRef.current,
            CALL_BAR_COUNT,
            maxLevel,
            {
              boost: 1.65,
              idleAmp: 0.14 + speechPulseRef.current * 0.56,
              speed: 0.0038 + speechPulseRef.current * 0.005,
            }
          )
        );
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      mountedRef.current = false;
      closedRef.current = true;
      window.cancelAnimationFrame(rafRef.current);
      if (turnAbortRef.current) {
        turnAbortRef.current.abort();
        turnAbortRef.current = null;
      }
      stopPreview();
      stopRecognition();
      stopAiPlayback();
      closeWebSocket();
      disconnectInputProcessor();
      if (inputCtxRef.current && inputCtxRef.current.state !== "closed") {
        inputCtxRef.current.close().catch(() => undefined);
      }
      if (outputCtxRef.current && outputCtxRef.current.state !== "closed") {
        outputCtxRef.current.close().catch(() => undefined);
      }
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
      }
      if (customFeedbackTimerRef.current !== null) {
        window.clearTimeout(customFeedbackTimerRef.current);
        customFeedbackTimerRef.current = null;
      }
      const pendingCloneId = clonedVoiceRef.current?.cloneId;
      if (pendingCloneId) {
        clonedVoiceRef.current = null;
        apiFetch(`/api/call/clone/${encodeURIComponent(pendingCloneId)}`, {
          method: "DELETE",
          keepalive: true,
        }).catch(() => undefined);
      }
    };
  }, []);

  const handleHangUp = useCallback(() => {
    if (closedRef.current) return;
    flushLiveTranscripts();
    const saved = [...transcriptRef.current];
    closedRef.current = true;
    if (turnAbortRef.current) turnAbortRef.current.abort();
    stopPreview();
    stopRecognition();
    stopAiPlayback();
    closeWebSocket();

    // Detach outputCtx before unmount so the exit chime rings out completely before closing
    let exitCtx = outputCtxRef.current;
    outputCtxRef.current = null;
    if (!exitCtx || exitCtx.state === "closed") {
      exitCtx = createUnlockedAudioContext();
    }
    playSoftChime(exitCtx, "end");
    closeAudioContextAfter(exitCtx, 850);

    onClose(saved);
  }, [closeWebSocket, flushLiveTranscripts, onClose, stopAiPlayback, stopPreview, stopRecognition]);

  const handleToggleSpeaker = async () => {
    const next = !isSpeakerOn;
    speakerOnRef.current = next;
    setIsSpeakerOn(next);
    const ctx = await ensureOutputGraph();
    if (ctx && ctx.state !== "closed") {
      applySpeakerProfile(ctx, next);
    }
  };

  const handleToggleMute = () => {
    const next = !isMuted;
    mutedRef.current = next;
    setIsMuted(next);
    setErrorMsg(null);
    if (micStreamRef.current) {
      micStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !next;
      });
    }
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      try {
        wsRef.current.send(JSON.stringify({ type: "mute", muted: next }));
      } catch {
        // Ignore transient WS send error
      }
    }
    if (!next) {
      mutedStandbyRef.current = false;
      if (engineRef.current === "gemini-live") {
        if (
          needsLiveReconnectRef.current ||
          !wsRef.current ||
          wsRef.current.readyState !== WebSocket.OPEN
        ) {
          reconnectAttemptsRef.current = 0;
          if (micStreamRef.current && !closedRef.current) {
            void connectGeminiLive(micStreamRef.current, true);
          } else {
            void initCall(false);
          }
        }
      } else if (phaseRef.current === "listening") {
        recRapidEndCountRef.current = 0;
        recNetworkErrCountRef.current = 0;
        recStartFailCountRef.current = 0;
        micBlockedRef.current = false;
        startListeningNeural();
      }
    } else if (engineRef.current === "neural") {
      stopRecognition();
    }
  };

  const handleInterruptOrb = async () => {
    await ensureOutputGraph();
    if (phase === "error") {
      initCall(true);
      return;
    }
    if (phase === "speaking" || phase === "thinking") {
      if (engineRef.current === "neural") {
        turnSeqRef.current += 1;
        if (turnAbortRef.current) {
          turnAbortRef.current.abort();
          turnAbortRef.current = null;
        }
        isSubmittingTurnRef.current = false;
        stopAiPlayback();
        setPhaseSync("listening");
        if (!mutedRef.current) {
          startListeningNeural();
        }
      } else {
        stopAiPlayback();
        flushLiveTranscripts();
        setPhaseSync("listening");
      }
      return;
    }
    // Tapping the orb while listening re-kicks Chrome speech recognition inside a user gesture
    if (
      phase === "listening" &&
      !mutedRef.current &&
      engineRef.current === "neural" &&
      !recognitionRef.current
    ) {
      recRapidEndCountRef.current = 0;
      recNetworkErrCountRef.current = 0;
      recStartFailCountRef.current = 0;
      micBlockedRef.current = false;
      setErrorMsg(null);
      startListeningNeural();
    }
  };

  const showTemporaryFeedback = useCallback((msg: string) => {
    setCustomFeedback(msg);
    if (customFeedbackTimerRef.current !== null) {
      window.clearTimeout(customFeedbackTimerRef.current);
    }
    customFeedbackTimerRef.current = window.setTimeout(() => {
      customFeedbackTimerRef.current = null;
      if (mountedRef.current) setCustomFeedback(null);
    }, 2400);
  }, []);

  const closeVoiceSheet = useCallback(() => {
    stopPreview();
    setIsPresetDropdownOpen(false);
    setVoiceSheetOpen(false);
    if (
      engineRef.current === "neural" &&
      phaseRef.current === "listening" &&
      !mutedRef.current
    ) {
      scheduleResumeListening(150);
    }
  }, [scheduleResumeListening, stopPreview]);

  const releaseStoredClone = useCallback((cloneId: string | undefined) => {
    if (!cloneId) return;
    apiFetch(`/api/call/clone/${encodeURIComponent(cloneId)}`, {
      method: "DELETE",
    }).catch(() => undefined);
  }, []);

  const handleSelectPreset = async (preset: VoxCpmVoicePreset) => {
    stopPreview();
    setIsPresetDropdownOpen(false);
    setCustomStyleDraft(preset.prompt);
    setCloneError(null);

    const voiceChanged = preset.fallbackVoiceId !== voiceIdRef.current;
    setSelectedVoiceId(preset.fallbackVoiceId);
    voiceIdRef.current = preset.fallbackVoiceId;
    onChangeVoice(preset.fallbackVoiceId);

    // Apply immediately when no cloned reference audio is active; if a clone is active,
    // wait for "Terapkan" so browsing presets never discards the uploaded clone accidentally.
    if (!clonedVoiceRef.current) {
      setCustomStyle(preset.prompt);
      customStyleRef.current = preset.prompt;
      onChangeVoiceSettings?.({
        callCustomStyle: preset.prompt,
        callVoiceProvider: "voxcpm",
      });
      showTemporaryFeedback(`Suara "${preset.label}" aktif.`);
    }

    if (voiceChanged && engineRef.current === "gemini-live" && micStreamRef.current && !closedRef.current) {
      flushLiveTranscripts();
      await connectGeminiLive(micStreamRef.current, true);
    }
  };

  const handleSelectPace = async (nextPace: CallPace) => {
    const changed = nextPace !== paceRef.current;
    setPace(nextPace);
    paceRef.current = nextPace;
    onChangePace(nextPace);

    if (changed && engineRef.current === "gemini-live" && micStreamRef.current && !closedRef.current) {
      flushLiveTranscripts();
      await connectGeminiLive(micStreamRef.current, true);
    }
  };

  const handleChangeCfg = (next: number) => {
    setCfgValue(next);
    cfgValueRef.current = next;
    onChangeVoiceSettings?.({ callCfgValue: next });
  };

  const handleChangeMood = async (nextMood: CallMood) => {
    const changed = nextMood !== moodRef.current;
    setCallMood(nextMood);
    moodRef.current = nextMood;
    onChangeVoiceSettings?.({ callMood: nextMood });
    const label = MOOD_OPTIONS.find((m) => m.id === nextMood)?.label || nextMood;
    showTemporaryFeedback(`Suasana "${label}" aktif.`);
    if (changed && engineRef.current === "gemini-live" && micStreamRef.current && !closedRef.current && !mutedRef.current) {
      flushLiveTranscripts();
      await connectGeminiLive(micStreamRef.current, true);
    }
  };

  const handleChangeVoiceEngine = (nextEngine: CallVoiceEngine) => {
    setVoiceEngine(nextEngine);
    voiceEngineRef.current = nextEngine;
    onChangeVoiceSettings?.({ callVoiceEngine: nextEngine });
    const label = ENGINE_OPTIONS.find((e) => e.id === nextEngine)?.label || nextEngine;
    showTemporaryFeedback(`Mesin suara "${label}" dipilih.`);
  };

  const handleToggleDenoise = () => {
    const next = !denoise;
    setDenoise(next);
    denoiseRef.current = next;
    onChangeVoiceSettings?.({ callDenoise: next });
  };

  const playTtsPreview = async (
    previewKey: string,
    payload: Record<string, unknown>,
    onFailure?: (status: number) => void
  ) => {
    if (previewingVoiceId === previewKey || previewLoadingId === previewKey) {
      stopPreview();
      if (
        engineRef.current === "neural" &&
        phaseRef.current === "listening" &&
        !mutedRef.current
      ) {
        scheduleResumeListening(150);
      }
      return;
    }

    stopPreview();
    stopRecognition();
    previewActiveRef.current = true;
    setPreviewLoadingId(previewKey);

    const controller = new AbortController();
    previewAbortRef.current = controller;

    try {
      const ctx = await ensureOutputGraph();
      const analyser = outputAnalyserRef.current;
      const res = await apiFetch("/api/call/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!res.ok || controller.signal.aborted) {
        const status = res.status;
        stopPreview();
        if (!controller.signal.aborted && onFailure) onFailure(status);
        return;
      }
      const actualProvider = res.headers.get("X-Call-TTS-Provider");
      if (payload.provider === "voxcpm" && actualProvider && actualProvider !== "voxcpm") {
        showTemporaryFeedback("Server suara utama sedang sibuk, memutar suara cadangan sementara.");
      }
      const raw = await res.arrayBuffer();
      if (!ctx || !analyser || controller.signal.aborted || closedRef.current) {
        stopPreview();
        return;
      }
      const decoded = await ctx.decodeAudioData(raw.slice(0));
      if (controller.signal.aborted || closedRef.current) {
        stopPreview();
        return;
      }
      const src = ctx.createBufferSource();
      src.buffer = decoded;
      src.connect(analyser);
      previewSourceRef.current = src;
      setPreviewLoadingId(null);
      setPreviewingVoiceId(previewKey);
      src.onended = () => {
        if (previewSourceRef.current === src) {
          previewSourceRef.current = null;
          previewActiveRef.current = false;
          if (mountedRef.current) setPreviewingVoiceId(null);
          if (
            engineRef.current === "neural" &&
            phaseRef.current === "listening" &&
            !mutedRef.current &&
            !closedRef.current
          ) {
            scheduleResumeListening(200);
          }
        }
      };
      src.start();
    } catch {
      stopPreview();
      if (!controller.signal.aborted && onFailure) onFailure(0);
    }
  };

  const handlePreviewCustomStyle = async () => {
    const clean = customStyleDraft.replace(/[\r\n]+/g, " ").trim().slice(0, 320);
    if (!clean) return;
    setCloneError(null);
    const matched = findPresetByPrompt(clean);
    await playTtsPreview(
      "__custom__",
      {
        voiceId: matched?.fallbackVoiceId || voiceIdRef.current,
        pace: paceRef.current,
        mood: moodRef.current,
        engine: voiceEngineRef.current,
        preview: true,
        provider: voiceEngineRef.current === "fast" ? "fast" : "voxcpm",
        customStyle: clean,
        cfgValue: cfgValueRef.current,
        denoise: false,
      },
      () => {
        showTemporaryFeedback("Gagal memutar contoh gaya suara. Coba lagi sebentar.");
      }
    );
  };

  const handleApplyCustomStyle = () => {
    const clean = customStyleDraft.replace(/[\r\n]+/g, " ").trim().slice(0, 320);
    if (!clean || !voxcpmEnabled) return;
    if (clonedVoiceRef.current) {
      releaseStoredClone(clonedVoiceRef.current.cloneId);
      setClonedVoice(null);
      clonedVoiceRef.current = null;
    }
    const matched = findPresetByPrompt(clean);
    if (matched) {
      setSelectedVoiceId(matched.fallbackVoiceId);
      voiceIdRef.current = matched.fallbackVoiceId;
      onChangeVoice(matched.fallbackVoiceId);
    }
    setCustomStyleDraft(clean);
    setCustomStyle(clean);
    customStyleRef.current = clean;
    setVoiceProvider("voxcpm");
    voiceProviderRef.current = "voxcpm";
    setIsPresetDropdownOpen(false);
    setCloneError(null);
    onChangeVoiceSettings?.({
      callCustomStyle: clean,
      callVoiceProvider: "voxcpm",
    });
    showTemporaryFeedback(
      matched ? `Suara "${matched.label}" aktif.` : "Desain suara kustom aktif untuk panggilan."
    );
  };

  const handleClearCustomStyle = () => {
    stopPreview();
    setIsPresetDropdownOpen(false);
    setCustomStyleDraft(DEFAULT_VOXCPM_PRESET.prompt);
    setCustomStyle(DEFAULT_VOXCPM_PRESET.prompt);
    customStyleRef.current = DEFAULT_VOXCPM_PRESET.prompt;
    setSelectedVoiceId(DEFAULT_VOXCPM_PRESET.fallbackVoiceId);
    voiceIdRef.current = DEFAULT_VOXCPM_PRESET.fallbackVoiceId;
    onChangeVoice(DEFAULT_VOXCPM_PRESET.fallbackVoiceId);
    onChangeVoiceSettings?.({
      callCustomStyle: DEFAULT_VOXCPM_PRESET.prompt,
      callVoiceProvider: "voxcpm",
    });
    showTemporaryFeedback(`Dikembalikan ke "${DEFAULT_VOXCPM_PRESET.label}".`);
  };

  const handleUploadCloneFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !voxcpmEnabled) return;

    setCloneError(null);
    if (file.size < 512 || file.size > MAX_CLONE_FILE_BYTES) {
      setCloneError("Ukuran audio harus antara 1 KB dan 3 MB (sekitar 5–15 detik).");
      return;
    }

    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    const inferredMime = file.type && file.type.startsWith("audio/") ? file.type : AUDIO_EXT_MIME[ext] || "";
    if (!inferredMime) {
      setCloneError("Format audio tidak didukung. Gunakan MP3, WAV, M4A, OGG, atau WEBM.");
      return;
    }

    setIsUploadingClone(true);
    try {
      const audioBase64 = await readFileAsBase64(file);
      const res = await apiFetch("/api/call/clone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioBase64,
          mimeType: inferredMime,
          fileName: file.name,
          runAsr: true,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        cloneId?: string;
        name?: string;
        transcript?: string;
        error?: string;
      };
      if (!mountedRef.current || closedRef.current) return;
      if (!res.ok || !data.cloneId) {
        setCloneError(data.error || "Gagal memproses audio contoh. Coba lagi.");
        return;
      }

      if (clonedVoiceRef.current?.cloneId) {
        releaseStoredClone(clonedVoiceRef.current.cloneId);
      }
      const transcript = typeof data.transcript === "string" ? data.transcript.trim() : "";
      const saved: CallClonedVoice = {
        cloneId: data.cloneId,
        name: (data.name || "Suara Kloning").trim(),
        transcript,
        // Keep transcript-guided mode opt-in so inaccurate auto-ASR never distorts Indonesian clones
        usePromptText: false,
      };
      setClonedVoice(saved);
      clonedVoiceRef.current = saved;
      setVoiceProvider("voxcpm");
      voiceProviderRef.current = "voxcpm";
      onChangeVoiceSettings?.({ callVoiceProvider: "voxcpm" });
      showTemporaryFeedback("Suara kloning siap dipakai.");
    } catch {
      if (mountedRef.current) {
        setCloneError("Gagal membaca atau mengunggah file audio.");
      }
    } finally {
      if (mountedRef.current) setIsUploadingClone(false);
    }
  };

  const handlePreviewClone = async () => {
    const active = clonedVoiceRef.current;
    if (!active || !voxcpmEnabled) return;
    setCloneError(null);
    await playTtsPreview(
      "__clone__",
      {
        voiceId: voiceIdRef.current,
        pace: paceRef.current,
        mood: moodRef.current,
        engine: voiceEngineRef.current,
        preview: true,
        provider: "voxcpm",
        cloneId: active.cloneId,
        promptText: active.transcript,
        usePromptText: active.usePromptText,
        cfgValue: cfgValueRef.current,
        denoise: denoiseRef.current,
      },
      (status) => {
        if (status === 410) {
          setClonedVoice(null);
          clonedVoiceRef.current = null;
          setCloneError("Sesi suara kloning sudah berakhir. Silakan unggah ulang audio contoh.");
        } else {
          setCloneError("Gagal memutar contoh suara kloning. Coba lagi sebentar.");
        }
      }
    );
  };

  const handleRemoveClone = () => {
    stopPreview();
    if (clonedVoiceRef.current?.cloneId) {
      releaseStoredClone(clonedVoiceRef.current.cloneId);
    }
    setClonedVoice(null);
    clonedVoiceRef.current = null;
    setCloneError(null);
    showTemporaryFeedback("Suara kloning dihapus.");
  };

  // Close dropdown or picker on Escape (keep active call safe from accidental Escape hangup)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (presetDropdownOpenRef.current) {
          e.preventDefault();
          setIsPresetDropdownOpen(false);
        } else if (voiceSheetOpenRef.current) {
          e.preventDefault();
          closeVoiceSheet();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeVoiceSheet]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = manualText.trim();
    if (!text) return;
    setManualText("");
    if (engineRef.current === "gemini-live" && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "text", text }));
    } else {
      submitNeuralTurn(text);
    }
  };

  const srStatusLabel =
    phase === "connecting"
      ? "Menghubungkan panggilan"
      : phase === "error"
        ? "Panggilan tidak terhubung"
        : phase === "thinking"
          ? "AI sedang berpikir"
          : phase === "speaking"
            ? "AI sedang berbicara"
            : isMuted
              ? "Mikrofon dimatikan"
              : "Mendengarkan";

  const isOrbPaused = phase === "error";
  const isOrbSpeaking = phase === "speaking" || Boolean(previewingVoiceId);
  const avgLevel =
    barLevels.reduce((acc, n) => acc + n, 0) / Math.max(1, barLevels.length);
  const orbEnergy = Math.min(1, Math.max(0, avgLevel / ORB_MAX_LEVEL));
  const orbScaleClass =
    ORB_SCALE_CLASSES[
      Math.min(
        ORB_SCALE_CLASSES.length - 1,
        Math.round(orbEnergy * (ORB_SCALE_CLASSES.length - 1))
      )
    ] ?? "scale-100";
  const orbDuration = isOrbPaused
    ? 20
    : isOrbSpeaking
      ? orbEnergy > 0.55
        ? 5.5
        : 7.5
      : phase === "thinking"
        ? 9
        : phase === "connecting"
          ? 24
          : isMuted
            ? 28
            : orbEnergy > 0.28
              ? 11
              : 20;

  const activeDisplayName = clonedVoice
    ? clonedVoice.name
    : activePreset
      ? activePreset.label
      : "Suara Kustom";
  const trimmedDraftStyle = customStyleDraft.replace(/[\r\n]+/g, " ").trim();
  const hasUnsavedStyleDraft =
    Boolean(trimmedDraftStyle) && (trimmedDraftStyle !== customStyle || Boolean(clonedVoice));
  const isCustomPreviewing = previewingVoiceId === "__custom__";
  const isCustomPreviewLoading = previewLoadingId === "__custom__";
  const isClonePreviewing = previewingVoiceId === "__clone__";
  const isClonePreviewLoading = previewLoadingId === "__clone__";

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="animate-call-overlay fixed left-0 right-0 top-[var(--app-vv-top,0px)] h-[var(--app-vv-height,100dvh)] w-full overflow-hidden z-[60] flex flex-col bg-[var(--claude-bg)] text-[var(--claude-text)] bg-[radial-gradient(circle_at_50%_42%,rgba(192,152,245,0.16),rgba(130,210,235,0.06)_36%,transparent_64%)]"
      role="dialog"
      aria-modal="true"
      aria-label="Panggilan suara live"
    >
      {/* Top Bar — voice selector only */}
      <header className="w-full max-w-[680px] mx-auto flex items-center justify-start px-4 sm:px-6 pt-[calc(0.85rem+env(safe-area-inset-top))] pb-2 shrink-0">
        <button
          type="button"
          onClick={() => setVoiceSheetOpen(true)}
          className="min-w-0 max-w-[240px] inline-flex items-center gap-2 h-10 pl-3 pr-3.5 rounded-full bg-[var(--claude-surface)] hover:bg-[var(--claude-hover)] border border-[var(--claude-border)] text-[13px] sm:text-[13.5px] font-medium text-[var(--claude-text)] shadow-[0_1px_4px_rgba(0,0,0,0.04)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
          aria-label="Ganti suara AI"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="w-4 h-4 text-[var(--claude-accent)] shrink-0"
          >
            <path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384" />
            <path d="M14.396 4.171h7.171" />
            <path d="M17.343 8.17h4.224" />
          </svg>
          <span className="truncate">{activeDisplayName}</span>
          <ChevronDown className="w-3.5 h-3.5 text-[var(--claude-text-muted)] shrink-0" />
        </button>
      </header>

      <span className="sr-only" aria-live="polite">
        {srStatusLabel}
      </span>

      {/* Center Living Voice Orb */}
      <div className="flex-1 min-h-0 w-full max-w-[540px] mx-auto flex flex-col items-center justify-center px-5 py-2 overflow-hidden">
        <div className="relative flex items-center justify-center">
          {/* Ambient Halo Rings */}
          {isOrbSpeaking && (
            <>
              <span
                aria-hidden="true"
                className="call-halo-ripple pointer-events-none absolute w-52 h-52 sm:w-64 sm:h-64 rounded-full border border-[oklch(75%_0.15_350_/_0.42)]"
              />
              <span
                aria-hidden="true"
                className="call-halo-ripple-delay pointer-events-none absolute w-52 h-52 sm:w-64 sm:h-64 rounded-full border border-[oklch(80%_0.12_200_/_0.36)]"
              />
            </>
          )}
          {!isOrbPaused && (
            <span
              aria-hidden="true"
              className={`call-halo-slow pointer-events-none absolute w-64 h-64 sm:w-76 sm:h-76 rounded-full blur-2xl transition-opacity duration-500 bg-[radial-gradient(circle,oklch(78%_0.14_280_/_0.32),oklch(80%_0.12_200_/_0.18)_48%,transparent_72%)] ${
                isOrbSpeaking
                  ? "opacity-95"
                  : phase === "thinking"
                    ? "opacity-70"
                    : "opacity-45"
              }`}
            />
          )}

          {/* Interactive Siri Orb */}
          <button
            type="button"
            onClick={handleInterruptOrb}
            className={`relative rounded-full flex items-center justify-center bg-transparent p-0 border-0 transition-[transform,opacity,filter] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-6 focus-visible:outline-[var(--claude-accent)] ${
              isOrbPaused
                ? "scale-95 opacity-60 grayscale-[45%] cursor-pointer"
                : phase === "speaking"
                  ? `${orbScaleClass} cursor-pointer active:scale-[0.96]`
                  : phase === "listening" && isMuted
                    ? "scale-95 opacity-75 saturate-75 cursor-default"
                    : `${orbScaleClass} cursor-pointer`
            }`}
            aria-label={
              phase === "speaking"
                ? "Ketuk untuk menyela dan berbicara"
                : phase === "error"
                  ? "Ketuk untuk mencoba menghubungkan lagi"
                  : "Visualisasi suara live"
            }
          >
            <SiriOrb
              animationDuration={orbDuration}
              paused={isOrbPaused}
              className="siri-orb-call drop-shadow-2xl"
            />
          </button>
        </div>

        {/* Error notice shown only when something actually blocks the call */}
        {errorMsg && (
          <div className="mt-7 w-full max-w-[400px] flex flex-col items-center gap-3 px-2 text-center" aria-live="assertive">
            <p className="text-[13px] text-red-600 dark:text-red-400 leading-relaxed">
              {errorMsg}
            </p>
            <button
              type="button"
              onClick={() => {
                if (phase === "error") {
                  initCall(true);
                } else {
                  recRapidEndCountRef.current = 0;
                  recNetworkErrCountRef.current = 0;
                  recStartFailCountRef.current = 0;
                  micBlockedRef.current = false;
                  setErrorMsg(null);
                  setNeedsTextInput(false);
                  if (!mutedRef.current && engineRef.current === "neural") {
                    stopRecognition();
                    startListeningNeural();
                  }
                }
              }}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-full bg-[var(--claude-surface)] hover:bg-[var(--claude-hover)] border border-[var(--claude-border)] text-[13px] font-medium text-[var(--claude-text)] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Coba lagi</span>
            </button>
          </div>
        )}

        {/* Fallback text prompt only if Chrome/browser cannot capture speech */}
        {needsTextInput && engine === "neural" && (
          <form
            onSubmit={handleManualSubmit}
            className="mt-5 w-full max-w-[420px] flex items-center gap-2 rounded-full bg-[var(--claude-surface)] border border-[var(--claude-border)] pl-4 pr-1.5 py-1.5 shadow-xs"
          >
            <input
              type="text"
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              aria-label="Ketik pesan untuk dijawab suara"
              className="flex-1 min-w-0 bg-transparent text-[16px] sm:text-[14px] text-[var(--claude-text)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!manualText.trim() || phase === "thinking"}
              className="w-9 h-9 rounded-full bg-[var(--claude-accent)] hover:bg-[var(--claude-accent-hover)] text-white flex items-center justify-center shrink-0 disabled:opacity-45"
              aria-label="Kirim pesan"
            >
              <SendHorizontal className="w-4 h-4" />
            </button>
          </form>
        )}
      </div>

      {/* Bottom Call Controls — equal-width columns so button centers & labels share exact axes */}
      <footer className="w-full max-w-[440px] mx-auto px-6 pt-2 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shrink-0 flex items-end justify-center gap-7 sm:gap-10">
        <div className="w-[72px] flex flex-col items-center gap-2">
          <div className="h-16 flex items-center justify-center">
            <button
              type="button"
              onClick={handleToggleSpeaker}
              className={`w-14 h-14 rounded-full flex items-center justify-center border shadow-xs transition-colors focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)] ${
                isSpeakerOn
                  ? "bg-[var(--claude-text)] border-[var(--claude-text)] text-[var(--claude-bg)]"
                  : "bg-[var(--claude-surface)] hover:bg-[var(--claude-hover)] border-[var(--claude-border)] text-[var(--claude-text)]"
              }`}
              title={isSpeakerOn ? "Matikan mode speaker lantang" : "Aktifkan speaker agar suara lebih jelas"}
              aria-label={isSpeakerOn ? "Matikan speaker" : "Aktifkan speaker"}
              aria-pressed={isSpeakerOn}
            >
              {isSpeakerOn ? <Volume2 className="w-5 h-5" /> : <Volume1 className="w-5 h-5" />}
            </button>
          </div>
          <span className="text-[11.5px] leading-none text-[var(--claude-text-muted)] whitespace-nowrap">
            Speaker
          </span>
        </div>

        <div className="w-[72px] flex flex-col items-center gap-2">
          <div className="h-16 flex items-center justify-center">
            <button
              type="button"
              onClick={handleHangUp}
              className="w-16 h-16 rounded-full flex items-center justify-center bg-[#DC4C3E] hover:bg-[#C63D30] active:scale-95 text-white shadow-[0_8px_24px_rgba(220,76,62,0.34)] transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DC4C3E]"
              title="Akhiri panggilan"
              aria-label="Akhiri panggilan"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
          </div>
          <span className="text-[11.5px] leading-none text-[var(--claude-text-muted)] whitespace-nowrap">
            Akhiri
          </span>
        </div>

        <div className="w-[72px] flex flex-col items-center gap-2">
          <div className="h-16 flex items-center justify-center">
            <button
              type="button"
              onClick={handleToggleMute}
              disabled={phase === "error"}
              className={`w-14 h-14 rounded-full flex items-center justify-center border shadow-xs transition-colors disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)] ${
                isMuted
                  ? "bg-[var(--claude-text)] border-[var(--claude-text)] text-[var(--claude-bg)]"
                  : "bg-[var(--claude-surface)] hover:bg-[var(--claude-hover)] border-[var(--claude-border)] text-[var(--claude-text)]"
              }`}
              title={isMuted ? "Aktifkan mikrofon" : "Matikan mikrofon"}
              aria-label={isMuted ? "Aktifkan mikrofon" : "Matikan mikrofon"}
              aria-pressed={isMuted}
            >
              {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>
          </div>
          <span className="text-[11.5px] leading-none text-[var(--claude-text-muted)] whitespace-nowrap">
            {isMuted ? "Dibisukan" : "Mikrofon"}
          </span>
        </div>
      </footer>

      {/* VoxCPM 2 Voice Settings Slide-Up Sheet */}
      {voiceSheetOpen && (
        <div
          className="fixed left-0 right-0 top-[var(--app-vv-top,0px)] h-[var(--app-vv-height,100dvh)] z-20 flex items-end sm:items-center justify-center bg-black/35 dark:bg-black/55 backdrop-blur-[2px] p-0 sm:p-4"
          onClick={closeVoiceSheet}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-slide-up w-full sm:max-w-[540px] max-h-[86dvh] sm:max-h-[min(84dvh,680px)] rounded-t-[28px] sm:rounded-[28px] bg-[var(--claude-surface)] border-t sm:border border-[var(--claude-border)] shadow-[0_-12px_48px_rgba(0,0,0,0.2)] dark:shadow-[0_-12px_52px_rgba(0,0,0,0.55)] flex flex-col overflow-hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Pengaturan suara AI"
          >
            {/* Mobile Drag Handle */}
            <div
              aria-hidden="true"
              className="w-10 h-1 rounded-full bg-[var(--claude-border)] mx-auto mt-2.5 sm:hidden shrink-0"
            />

            {/* Sheet Header */}
            <div className="px-4 sm:px-5 pt-3.5 sm:pt-4 pb-3 border-b border-[var(--claude-border)]/70 shrink-0">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-serif text-[19px] font-normal text-[var(--claude-text)] leading-snug truncate">
                  Suara Panggilan
                </h3>
                <button
                  type="button"
                  onClick={closeVoiceSheet}
                  className="w-9 h-9 rounded-full shrink-0 flex items-center justify-center bg-[var(--claude-sidebar)] hover:bg-[var(--claude-hover)] text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
                  aria-label="Tutup pengaturan suara"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Expressive Voice Controls */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
              {/* Mood & GitHub Engine */}
              <section className="rounded-2xl border border-[var(--claude-border)] bg-[var(--claude-bg)]/55 p-3.5 space-y-3">
                <div className="space-y-1.5">
                  <span className="text-[12px] font-medium text-[var(--claude-text)]">
                    Suasana Emosi
                  </span>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 p-1 rounded-xl bg-[var(--claude-sidebar)] border border-[var(--claude-border)]">
                    {MOOD_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleChangeMood(opt.id)}
                        className={`py-1.5 px-1 rounded-lg text-[11px] font-medium text-center transition-colors ${
                          callMood === opt.id
                            ? "bg-[var(--claude-surface)] text-[var(--claude-text)] shadow-xs"
                            : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[12px] font-medium text-[var(--claude-text)]">
                    Mode Suara
                  </span>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1 p-1 rounded-xl bg-[var(--claude-sidebar)] border border-[var(--claude-border)]">
                    {ENGINE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleChangeVoiceEngine(opt.id)}
                        className={`py-1.5 px-1 rounded-lg text-[11px] font-medium text-center transition-colors ${
                          voiceEngine === opt.id
                            ? "bg-[var(--claude-surface)] text-[var(--claude-text)] shadow-xs"
                            : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <span className="text-[12px] font-medium text-[var(--claude-text)]">
                      Ekspresivitas
                    </span>
                    <div className="grid grid-cols-3 p-0.5 rounded-full bg-[var(--claude-sidebar)] border border-[var(--claude-border)]">
                      {CFG_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={!voxcpmEnabled}
                          onClick={() => handleChangeCfg(opt.value)}
                          className={`py-1 rounded-full text-[11.5px] font-medium text-center transition-colors disabled:opacity-45 ${
                            Math.abs(cfgValue - opt.value) < 0.05
                              ? "bg-[var(--claude-surface)] text-[var(--claude-text)] shadow-xs"
                              : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[12px] font-medium text-[var(--claude-text)]">
                      Tempo Bicara
                    </span>
                    <div className="grid grid-cols-3 p-0.5 rounded-full bg-[var(--claude-sidebar)] border border-[var(--claude-border)]">
                      {PACE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSelectPace(opt.id)}
                          className={`py-1 rounded-full text-[11.5px] font-medium text-center transition-colors ${
                            pace === opt.id
                              ? "bg-[var(--claude-surface)] text-[var(--claude-text)] shadow-xs"
                              : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={denoise}
                  disabled={!voxcpmEnabled}
                  onClick={handleToggleDenoise}
                  className="w-full flex items-center justify-between gap-3 py-2 px-3 rounded-xl border border-[var(--claude-border)] bg-[var(--claude-surface)] hover:bg-[var(--claude-hover)] transition-colors disabled:opacity-45 text-left"
                >
                  <div className="min-w-0">
                    <span className="block text-[12px] font-medium text-[var(--claude-text)]">
                      Jernihkan Audio
                    </span>
                    <span className="block text-[10.5px] text-[var(--claude-text-muted)]">
                      Kurangi noise pada rekaman kloning
                    </span>
                  </div>
                  <span
                    className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                      denoise ? "bg-[var(--claude-accent)] justify-end" : "bg-[var(--claude-border)] justify-start"
                    }`}
                  >
                    <span className="w-3.5 h-3.5 rounded-full bg-white shadow-xs" />
                  </span>
                </button>
              </section>

              {/* Voice Design (Overlay Character Selector) */}
              <section className="rounded-2xl border border-[var(--claude-border)] bg-[var(--claude-bg)]/55 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-medium text-[var(--claude-text)]">
                    Desain Suara
                  </span>
                  {voxcpmEnabled && customStyle && !clonedVoice && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--claude-accent)]">
                      <Check className="w-3 h-3" />
                      Aktif
                    </span>
                  )}
                </div>

                {/* Karakter Suara Trigger (opens detached overlay) */}
                <div className="space-y-1">
                  <span className="block text-[11.5px] font-medium text-[var(--claude-text-muted)]">
                    Karakter Suara
                  </span>
                  <button
                    type="button"
                    disabled={!voxcpmEnabled}
                    aria-haspopup="listbox"
                    aria-expanded={isPresetDropdownOpen}
                    onClick={() => setIsPresetDropdownOpen((prev) => !prev)}
                    className={`w-full h-11 px-3 rounded-xl border bg-[var(--claude-surface)] hover:bg-[var(--claude-hover)]/60 flex items-center justify-between gap-2 text-left transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)] ${
                      isPresetDropdownOpen
                        ? "border-[var(--claude-accent)]"
                        : "border-[var(--claude-border)]"
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="text-[13px] font-medium text-[var(--claude-text)] truncate">
                        {draftPreset ? draftPreset.label : "Kustom"}
                      </span>
                      {draftPreset && (
                        <span className="text-[11px] text-[var(--claude-text-muted)] shrink-0">
                          · {draftPreset.isAnime ? "Anime" : draftPreset.gender === "female" ? "Wanita" : "Pria"}
                        </span>
                      )}
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-[var(--claude-text-muted)] shrink-0 transition-transform duration-150 ${
                        isPresetDropdownOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={!voxcpmEnabled || !trimmedDraftStyle}
                    onClick={handleApplyCustomStyle}
                    className={`h-9 px-4 rounded-full text-[12.5px] font-medium transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                      hasUnsavedStyleDraft
                        ? "bg-[var(--claude-accent)] hover:bg-[var(--claude-accent-hover)] text-white"
                        : "bg-[var(--claude-accent)]/90 hover:bg-[var(--claude-accent)] text-white"
                    }`}
                  >
                    Terapkan
                  </button>
                  <button
                    type="button"
                    disabled={!trimmedDraftStyle}
                    onClick={handlePreviewCustomStyle}
                    className="h-9 px-3.5 rounded-full inline-flex items-center gap-1.5 border border-[var(--claude-border)] bg-[var(--claude-surface)] hover:bg-[var(--claude-hover)] text-[12.5px] font-medium text-[var(--claude-text)] transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    {isCustomPreviewLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--claude-accent)]" />
                    ) : isCustomPreviewing ? (
                      <Square className="w-3 h-3 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>{isCustomPreviewing ? "Hentikan" : "Dengar"}</span>
                  </button>
                  {(customStyle !== DEFAULT_VOXCPM_PRESET.prompt ||
                    trimmedDraftStyle !== DEFAULT_VOXCPM_PRESET.prompt) && (
                    <button
                      type="button"
                      onClick={handleClearCustomStyle}
                      className="h-9 px-3 rounded-full text-[12px] font-medium text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors ml-auto"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </section>

                {/* Zero-Shot Voice Cloning */}
                <section className="rounded-2xl border border-[var(--claude-border)] bg-[var(--claude-bg)]/55 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-[13px] font-medium text-[var(--claude-text)]">
                        Kloning Suara
                      </h4>
                      <p className="text-[11px] text-[var(--claude-text-muted)]">
                        Unggah rekaman jernih 5–15 detik (MP3, WAV, M4A, maks. 3 MB).
                      </p>
                    </div>
                    {voiceProvider === "voxcpm" && clonedVoice && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--claude-accent)] shrink-0">
                        <Check className="w-3 h-3" />
                        Aktif
                      </span>
                    )}
                  </div>

                  <input
                    ref={cloneFileInputRef}
                    type="file"
                    accept="audio/*"
                    onChange={handleUploadCloneFile}
                    className="hidden"
                  />

                  {!clonedVoice ? (
                    <button
                      type="button"
                      disabled={!voxcpmEnabled || isUploadingClone}
                      onClick={() => cloneFileInputRef.current?.click()}
                      className="w-full py-3.5 px-4 rounded-xl border border-dashed border-[var(--claude-border)] bg-[var(--claude-surface)] hover:bg-[var(--claude-hover)]/70 flex items-center justify-center gap-2 text-[13px] font-medium text-[var(--claude-text)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isUploadingClone ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-[var(--claude-accent)]" />
                          <span>Mengunggah & mengenali audio...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-4 h-4 text-[var(--claude-accent)]" />
                          <span>Pilih File Audio Referensi</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <div className="rounded-xl border border-[var(--claude-accent)]/40 bg-[var(--claude-surface)] p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-[var(--claude-accent)]/12 text-[var(--claude-accent)] flex items-center justify-center shrink-0">
                            <AudioLines className="w-4 h-4" />
                          </div>
                          <span className="text-[13px] font-medium text-[var(--claude-text)] truncate">
                            {clonedVoice.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={handlePreviewClone}
                            className={`w-8 h-8 rounded-full flex items-center justify-center border transition-colors ${
                              isClonePreviewing
                                ? "bg-[var(--claude-accent)] border-[var(--claude-accent)] text-white"
                                : "bg-[var(--claude-bg)] hover:bg-[var(--claude-hover)] border-[var(--claude-border)] text-[var(--claude-text)]"
                            }`}
                            aria-label={isClonePreviewing ? "Hentikan contoh kloning" : "Dengar contoh kloning"}
                          >
                            {isClonePreviewLoading ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--claude-accent)]" />
                            ) : isClonePreviewing ? (
                              <Square className="w-3 h-3 fill-current" />
                            ) : (
                              <Play className="w-3.5 h-3.5 ml-0.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={handleRemoveClone}
                            className="w-8 h-8 rounded-full flex items-center justify-center border border-[var(--claude-border)] bg-[var(--claude-bg)] hover:bg-red-500/10 hover:border-red-500/35 text-[var(--claude-text-muted)] hover:text-red-600 dark:hover:text-red-400 transition-colors"
                            aria-label="Hapus suara kloning"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="inline-flex items-center gap-2 text-[12px] text-[var(--claude-text-muted)] cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={clonedVoice.usePromptText}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setClonedVoice((prev) =>
                                prev ? { ...prev, usePromptText: checked } : prev
                              );
                            }}
                            className="rounded border-[var(--claude-border)] accent-[var(--claude-accent)]"
                          />
                          <span>Gunakan teks transkrip agar lebih mirip</span>
                        </label>
                        {clonedVoice.usePromptText && (
                          <input
                            type="text"
                            maxLength={400}
                            value={clonedVoice.transcript}
                            onChange={(e) => {
                              const val = e.target.value;
                              setClonedVoice((prev) =>
                                prev ? { ...prev, transcript: val } : prev
                              );
                            }}
                            aria-label="Tulis ucapan di dalam rekaman referensi"
                            className="w-full h-9 px-3 rounded-lg bg-[var(--claude-bg)] border border-[var(--claude-border)] text-[16px] sm:text-[12.5px] text-[var(--claude-text)] focus:outline-none focus:border-[var(--claude-accent)]/60"
                          />
                        )}
                      </div>
                    </div>
                  )}

                  {cloneError && (
                    <p className="text-[12px] text-red-600 dark:text-red-400 leading-snug">
                      {cloneError}
                    </p>
                  )}
                </section>

              {customFeedback && (
                <p
                  className="text-[12px] text-center font-medium text-[var(--claude-accent)]"
                  aria-live="polite"
                >
                  {customFeedback}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Detached Voice Character Overlay Dropdown */}
      {voiceSheetOpen && isPresetDropdownOpen && (
        <div
          className="fixed left-0 right-0 top-[var(--app-vv-top,0px)] h-[var(--app-vv-height,100dvh)] z-40 flex items-end sm:items-center justify-center bg-black/40 dark:bg-black/60 backdrop-blur-[2px] p-3 sm:p-4"
          onClick={() => setIsPresetDropdownOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-step-in w-full max-w-[380px] max-h-[68dvh] rounded-[24px] bg-[var(--claude-surface)] border border-[var(--claude-border)] shadow-2xl flex flex-col overflow-hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Pilih karakter suara"
          >
            <div className="px-4 py-3 border-b border-[var(--claude-border)]/70 flex items-center justify-between gap-2 shrink-0">
              <h4 className="font-serif text-[17px] font-normal text-[var(--claude-text)] leading-snug">
                Pilih Karakter Suara
              </h4>
              <button
                type="button"
                onClick={() => setIsPresetDropdownOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--claude-sidebar)] hover:bg-[var(--claude-hover)] text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
                aria-label="Tutup daftar karakter suara"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div
              role="listbox"
              aria-label="Daftar karakter suara"
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain py-1.5"
            >
              {(
                [
                  { title: "Wanita", items: FEMALE_PRESETS },
                  { title: "Pria", items: MALE_PRESETS },
                  { title: "Anime", items: ANIME_PRESETS },
                ] as const
              ).map((group, groupIdx) => (
                <div key={group.title}>
                  <div
                    className={`px-4 pt-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--claude-text-muted)]/85 ${
                      groupIdx > 0 ? "border-t border-[var(--claude-border)]/60 mt-1" : ""
                    }`}
                  >
                    {group.title}
                  </div>
                  {group.items.map((preset) => {
                    const selected = draftPreset?.id === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => handleSelectPreset(preset)}
                        className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                          selected
                            ? "bg-[var(--claude-accent)]/10 text-[var(--claude-accent)]"
                            : "hover:bg-[var(--claude-hover)]/75 text-[var(--claude-text)]"
                        }`}
                      >
                        <span className="text-[13.5px] font-medium leading-snug truncate">
                          {preset.label}
                        </span>
                        {selected && (
                          <Check className="w-4 h-4 text-[var(--claude-accent)] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
