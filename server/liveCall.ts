import crypto from "crypto";
import type { Express, Request, Response } from "express";
import type http from "http";
import {
  EndSensitivity,
  GoogleGenAI,
  Modality,
  StartSensitivity,
  type LiveServerMessage,
} from "@google/genai";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { WebSocketServer, WebSocket } from "ws";
import {
  graphitiMemory,
  normalizeMemoryGroupId,
  type PastChatExcerpt,
} from "./graphitiTools.ts";
import {
  getXkiroApiKey,
  isRateLimitOrTransientError,
  markModelRateLimited,
  ThinkTagSplitter,
} from "./xkiroClient.ts";
import {
  createRateLimiter,
  getOwnerScopedMemoryGroupId,
  type AuthenticatedRequest,
} from "./securityMiddleware.ts";
import { verifyFirebaseIdToken } from "./firebaseVerify.ts";
import {
  buildAntiJailbreakSystemGuard,
  wrapUntrustedDataBlock,
} from "./skillSecurity.ts";
import {
  deleteStoredClone,
  isVoxCpmEnabled,
  synthesizeWithVoxCpm,
  uploadVoxCpmReference,
} from "./voxcpmClient.ts";
import {
  detectMoodFromText,
  getExpressiveEngineCatalog,
  getMoodControlPrompt,
  getMoodEdgeProsody,
  synthesizeWithGitHubExpressiveEngine,
  type CallMood,
  type CallVoiceEngine,
  type ResolvedMood,
} from "./expressiveVoiceClient.ts";

export type CallPace = "relaxed" | "normal" | "brisk";

interface InternalVoiceDef {
  id: string;
  name: string;
  gender: "female" | "male";
  tone: string;
  accent: string;
  sampleText: string;
  edgeVoice: string;
  rateOffset: number;
  pitch: string;
  geminiVoice: string;
  voxcpmPrompt: string;
  isNativeId?: boolean;
  isAnime?: boolean;
}

export interface PublicCallVoice {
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

const CURATED_VOICES: InternalVoiceDef[] = [
  {
    id: "gadis",
    name: "Gadis",
    gender: "female",
    tone: "Hangat & Ramah",
    accent: "Indonesia",
    sampleText: "Halo! Gimana kabarmu hari ini? ... Cerita aja, aku siap dengerin.",
    edgeVoice: "id-ID-GadisNeural",
    rateOffset: 0,
    pitch: "+0Hz",
    geminiVoice: "Zephyr",
    voxcpmPrompt:
      "A warm, friendly young Indonesian woman with a gentle, clear voice, smiling subtly, speaking naturally at a steady conversational pace with crisp pronunciation",
    isNativeId: true,
  },
  {
    id: "ardi",
    name: "Ardi",
    gender: "male",
    tone: "Tenang & Jelas",
    accent: "Indonesia",
    sampleText: "Halo, ada yang lagi mau kita obrolin atau kerjain bareng hari ini?",
    edgeVoice: "id-ID-ArdiNeural",
    rateOffset: 0,
    pitch: "+0Hz",
    geminiVoice: "Charon",
    voxcpmPrompt:
      "A calm, reassuring adult Indonesian man with a balanced warm voice, steady composed pace, thoughtful tone and crisp clear diction",
    isNativeId: true,
  },
  {
    id: "nadia",
    name: "Nadia",
    gender: "female",
    tone: "Lembut & Empatik",
    accent: "Indonesia",
    sampleText: "Hai, tarik napas dulu, santai saja. Mau mulai cerita dari mana?",
    edgeVoice: "id-ID-GadisNeural",
    rateOffset: -4,
    pitch: "-3Hz",
    geminiVoice: "Leda",
    voxcpmPrompt:
      "A soft-spoken, soothing young Indonesian woman with a warm airy voice, calm and caring tone, gentle pacing with clear articulation",
    isNativeId: true,
  },
  {
    id: "raka",
    name: "Raka",
    gender: "male",
    tone: "Dalam & Santai",
    accent: "Indonesia",
    sampleText: "Halo, santai saja, aku di sini kalau kamu butuh teman diskusi.",
    edgeVoice: "id-ID-ArdiNeural",
    rateOffset: -4,
    pitch: "-4Hz",
    geminiVoice: "Orus",
    voxcpmPrompt:
      "A deep, mellow adult Indonesian man in his thirties, relaxed resonant baritone voice, unhurried conversational rhythm and clear articulation",
    isNativeId: true,
  },
  {
    id: "salsa",
    name: "Salsa",
    gender: "female",
    tone: "Ceria & Lincah",
    accent: "Indonesia",
    sampleText: "Halo! Seru nih, ada ide atau cerita apa yang mau kamu bagi?",
    edgeVoice: "id-ID-GadisNeural",
    rateOffset: 5,
    pitch: "+3Hz",
    geminiVoice: "Kore",
    voxcpmPrompt:
      "A bright, cheerful young Indonesian woman with lively natural energy, warm smiling tone, expressive everyday intonation and clear pronunciation",
    isNativeId: true,
  },
  {
    id: "dimas",
    name: "Dimas",
    gender: "male",
    tone: "Akrab & Antusias",
    accent: "Indonesia",
    sampleText: "Halo! Yuk langsung saja, kita bahas apa yang paling bikin penasaran.",
    edgeVoice: "id-ID-ArdiNeural",
    rateOffset: 5,
    pitch: "+2Hz",
    geminiVoice: "Puck",
    voxcpmPrompt:
      "An upbeat, enthusiastic young Indonesian man, bright friendly tone with warm natural energy, lively yet clear everyday speech",
    isNativeId: true,
  },
  {
    id: "ava",
    name: "Ava",
    gender: "female",
    tone: "Ekspresif & Akrab",
    accent: "Multilingual",
    sampleText: "Halo! Senang banget bisa ngobrol langsung sama kamu hari ini.",
    edgeVoice: "en-US-AvaMultilingualNeural",
    rateOffset: 0,
    pitch: "+0Hz",
    geminiVoice: "Aoede",
    voxcpmPrompt:
      "An expressive, warm, approachable young female voice, natural and articulate multilingual speaker",
  },
  {
    id: "andrew",
    name: "Andrew",
    gender: "male",
    tone: "Hangat & Percaya Diri",
    accent: "Multilingual",
    sampleText: "Halo, senang dengar suaramu. Ada rencana seru apa hari ini?",
    edgeVoice: "en-US-AndrewMultilingualNeural",
    rateOffset: 0,
    pitch: "+0Hz",
    geminiVoice: "Fenrir",
    voxcpmPrompt:
      "A warm, confident adult male voice, smooth and engaging conversational tone, clear diction",
  },
  {
    id: "emma",
    name: "Emma",
    gender: "female",
    tone: "Cerah & Natural",
    accent: "Multilingual",
    sampleText: "Hai! Aku di sini buat bantu dan nemenin ngobrol kapan saja.",
    edgeVoice: "en-US-EmmaMultilingualNeural",
    rateOffset: 0,
    pitch: "+0Hz",
    geminiVoice: "Callirrhoe",
    voxcpmPrompt:
      "A clear, bright, natural-sounding young woman voice, helpful and easygoing conversational style",
  },
  {
    id: "brian",
    name: "Brian",
    gender: "male",
    tone: "Kasual & Dekat",
    accent: "Multilingual",
    sampleText: "Halo! Santai aja ya, anggap lagi teleponan sama teman sendiri.",
    edgeVoice: "en-US-BrianMultilingualNeural",
    rateOffset: 0,
    pitch: "+0Hz",
    geminiVoice: "Enceladus",
    voxcpmPrompt:
      "A relaxed, casual, approachable young man voice, talking like a close friend on the phone",
  },
  {
    id: "vivienne",
    name: "Vivienne",
    gender: "female",
    tone: "Elegan & Halus",
    accent: "Multilingual",
    sampleText: "Halo, senang sekali bisa berbincang denganmu secara langsung.",
    edgeVoice: "fr-FR-VivienneMultilingualNeural",
    rateOffset: 0,
    pitch: "+0Hz",
    geminiVoice: "Vindemiatrix",
    voxcpmPrompt:
      "An elegant, poised, silky-smooth adult female voice, refined and gentle conversational cadence",
  },
  {
    id: "remy",
    name: "Remy",
    gender: "male",
    tone: "Lugas & Karismatik",
    accent: "Multilingual",
    sampleText: "Halo! Ceritakan saja apa yang sedang ada di pikiranmu sekarang.",
    edgeVoice: "fr-FR-RemyMultilingualNeural",
    rateOffset: 0,
    pitch: "+0Hz",
    geminiVoice: "Algieba",
    voxcpmPrompt:
      "A charismatic, crisp, composed adult male voice, direct yet friendly conversational delivery",
  },
  {
    id: "seraphina",
    name: "Seraphina",
    gender: "female",
    tone: "Lembut & Tenang",
    accent: "Multilingual",
    sampleText: "Halo... aku mendengarkan. Ambil waktumu saja, tidak perlu buru-buru.",
    edgeVoice: "de-DE-SeraphinaMultilingualNeural",
    rateOffset: 0,
    pitch: "+0Hz",
    geminiVoice: "Despina",
    voxcpmPrompt:
      "A serene, calm, airy female voice, gentle and comforting storytelling tone",
  },
  {
    id: "florian",
    name: "Florian",
    gender: "male",
    tone: "Ramah & Bersahabat",
    accent: "Multilingual",
    sampleText: "Halo! Yuk kita ngobrol santai, ada hal menarik apa minggu ini?",
    edgeVoice: "de-DE-FlorianMultilingualNeural",
    rateOffset: 0,
    pitch: "+0Hz",
    geminiVoice: "Iapetus",
    voxcpmPrompt:
      "A friendly, amiable young adult male voice, pleasant warm timbre and easy conversational flow",
  },
  {
    id: "william",
    name: "William",
    gender: "male",
    tone: "Terbuka & Positif",
    accent: "Multilingual",
    sampleText: "Halo! Semoga harimu menyenangkan. Kita mulai dari topik apa nih?",
    edgeVoice: "en-AU-WilliamMultilingualNeural",
    rateOffset: 0,
    pitch: "+0Hz",
    geminiVoice: "Algenib",
    voxcpmPrompt:
      "An open, upbeat, positive adult male voice, warm conversational energy and clear tone",
  },
  {
    id: "thalita",
    name: "Thalita",
    gender: "female",
    tone: "Manis & Hangat",
    accent: "Multilingual",
    sampleText: "Hai! Aku siap nemenin kamu diskusi atau sekadar tukar pikiran.",
    edgeVoice: "pt-BR-ThalitaMultilingualNeural",
    rateOffset: 0,
    pitch: "+0Hz",
    geminiVoice: "Sulafat",
    voxcpmPrompt:
      "A sweet, warm, melodic young female voice, affectionate and natural casual tone",
  },
  {
    id: "giuseppe",
    name: "Giuseppe",
    gender: "male",
    tone: "Ekspresif & Hangat",
    accent: "Multilingual",
    sampleText: "Halo! Wah, asyik banget bisa ngobrol langsung seperti ini.",
    edgeVoice: "it-IT-GiuseppeMultilingualNeural",
    rateOffset: 0,
    pitch: "+0Hz",
    geminiVoice: "Achird",
    voxcpmPrompt:
      "A lively, warm, expressive adult male voice with rich natural intonation and friendly enthusiasm",
  },
  {
    id: "hyunsu",
    name: "Hyunsu",
    gender: "male",
    tone: "Kalem & Modern",
    accent: "Multilingual",
    sampleText: "Halo, ada hal spesifik yang ingin kamu tanyakan atau bahas dulu?",
    edgeVoice: "ko-KR-HyunsuMultilingualNeural",
    rateOffset: 0,
    pitch: "+0Hz",
    geminiVoice: "Autonoe",
    voxcpmPrompt:
      "A calm, modern, polished young adult male voice, gentle clear articulation and composed pace",
  },
  {
    id: "ngambek-wanita",
    name: "Tara",
    gender: "female",
    tone: "Ekspresif & Bisa Ngambek",
    accent: "Indonesia",
    sampleText: "Hmm, baru nyapa sekarang nih? Ya udah deh, sini cerita dulu kamu.",
    edgeVoice: "id-ID-GadisNeural",
    rateOffset: 1,
    pitch: "+4Hz",
    geminiVoice: "Kore",
    voxcpmPrompt:
      "An expressive young Indonesian woman with rich emotional range, playful pouting when sulking, sharp when annoyed, and warmly affectionate when happy",
    isNativeId: true,
  },
  {
    id: "anime-tsundere",
    name: "Hana (Tsundere)",
    gender: "female",
    tone: "Anime Tsundere & Ngambek",
    accent: "Anime",
    sampleText: "Eh, jangan salah paham ya! Hmm, bukan berarti aku nungguin teleponmu kok.",
    edgeVoice: "id-ID-GadisNeural",
    rateOffset: 4,
    pitch: "+9Hz",
    geminiVoice: "Kore",
    voxcpmPrompt:
      "Cute expressive anime tsundere girl voice, spirited bright timbre, playful pouting sighs and lively fluctuating pitch",
    isAnime: true,
  },
  {
    id: "anime-genki",
    name: "Mika (Genki)",
    gender: "female",
    tone: "Anime Ceria & Enerjik",
    accent: "Anime",
    sampleText: "Ooh, halo! Wah, seru banget akhirnya kita ngobrol lagi hari ini!",
    edgeVoice: "id-ID-GadisNeural",
    rateOffset: 8,
    pitch: "+11Hz",
    geminiVoice: "Aoede",
    voxcpmPrompt:
      "Bright bubbly energetic anime genki girl voice, sparkling cheerful enthusiasm and crisp playful inflection",
    isAnime: true,
  },
  {
    id: "anime-oneesan",
    name: "Rei (Onee-san)",
    gender: "female",
    tone: "Anime Lembut & Dewasa",
    accent: "Anime",
    sampleText: "Ooh, pelan-pelan saja ya. Sini, ceritakan semuanya ke aku.",
    edgeVoice: "id-ID-GadisNeural",
    rateOffset: -4,
    pitch: "-1Hz",
    geminiVoice: "Vindemiatrix",
    voxcpmPrompt:
      "Warm soothing mature anime onee-san voice, velvety gentle teasing tone with calm reassuring cadence",
    isAnime: true,
  },
  {
    id: "anime-shonen",
    name: "Ren (Shonen)",
    gender: "male",
    tone: "Anime Bersemangat & Tegas",
    accent: "Anime",
    sampleText: "Yo! Ayo langsung gas, kita selesaikan tantangan hari ini bareng!",
    edgeVoice: "id-ID-ArdiNeural",
    rateOffset: 6,
    pitch: "+6Hz",
    geminiVoice: "Puck",
    voxcpmPrompt:
      "Energetic passionate teenage anime shonen hero voice, bold spirited delivery with clear dynamic emphasis",
    isAnime: true,
  },
  {
    id: "anime-ikemen",
    name: "Haru (Ikemen)",
    gender: "male",
    tone: "Anime Kalem & Karismatik",
    accent: "Anime",
    sampleText: "Hmm, kedengarannya menarik. Ya, teruskan saja ceritamu.",
    edgeVoice: "id-ID-ArdiNeural",
    rateOffset: -3,
    pitch: "-4Hz",
    geminiVoice: "Fenrir",
    voxcpmPrompt:
      "Cool composed charismatic anime ikemen male voice, smooth low-mid resonance and effortless charm",
    isAnime: true,
  },
];

const CURATED_BY_ID = new Map<string, InternalVoiceDef>(
  CURATED_VOICES.map((v) => [v.id, v])
);
const CURATED_BY_GEMINI = new Map<string, InternalVoiceDef>(
  CURATED_VOICES.map((v) => [v.geminiVoice.toLowerCase(), v])
);

const PACE_CONFIG: Record<CallPace, { rateDelta: number; pauseScale: number; promptHint: string }> = {
  relaxed: {
    rateDelta: -6,
    pauseScale: 1.28,
    promptHint: "Bicaralah dengan tempo agak santai, tenang, dan beri jeda napas alami di antara kalimat.",
  },
  normal: {
    rateDelta: 0,
    pauseScale: 1.0,
    promptHint: "Bicaralah dengan tempo percakapan telepon yang alami, mengalir, dan tidak terburu-buru.",
  },
  brisk: {
    rateDelta: 8,
    pauseScale: 0.78,
    promptHint: "Bicaralah dengan tempo ringan, sigap, dan tetap hangat serta jelas.",
  },
};

const VOICE_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;
const MAX_ACTIVE_WS = 25;
const WS_IDLE_TIMEOUT_MS = 10 * 60 * 1000;

let cachedV1BetaAi: GoogleGenAI | null = null;
let cachedV1BetaKey = "";

function hasGeminiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

// Live API (BidiGenerateContent), /voices, and Gemini 3.8 TTS require apiVersion: "v1beta".
function getV1BetaAi(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || "";
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY_MISSING");
  }
  if (!cachedV1BetaAi || cachedV1BetaKey !== apiKey) {
    cachedV1BetaAi = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
    cachedV1BetaKey = apiKey;
  }
  return cachedV1BetaAi;
}

function normalizePace(raw: unknown): CallPace {
  if (raw === "relaxed" || raw === "brisk") return raw;
  return "normal";
}

function normalizeMood(raw: unknown): CallMood {
  if (
    raw === "natural" ||
    raw === "ceria" ||
    raw === "ngambek" ||
    raw === "marah" ||
    raw === "lembut"
  ) {
    return raw;
  }
  return "auto";
}

function normalizeVoiceEngine(raw: unknown): CallVoiceEngine {
  if (
    raw === "voxcpm" ||
    raw === "indextts2" ||
    raw === "chatterbox" ||
    raw === "fast"
  ) {
    return raw;
  }
  return "auto";
}

function toPublicVoice(v: InternalVoiceDef): PublicCallVoice {
  return {
    id: v.id,
    name: v.name,
    gender: v.gender,
    tone: v.tone,
    accent: v.accent,
    sampleText: v.sampleText,
    ...(v.isNativeId ? { isNativeId: true } : {}),
    ...(v.isAnime ? { isAnime: true } : {}),
  };
}

function resolveVoice(rawVoiceId: unknown): {
  curated: InternalVoiceDef;
  geminiVoiceName: string;
} {
  const raw = typeof rawVoiceId === "string" ? rawVoiceId.trim() : "";
  if (raw && VOICE_ID_RE.test(raw)) {
    const byId = CURATED_BY_ID.get(raw.toLowerCase());
    if (byId) return { curated: byId, geminiVoiceName: byId.geminiVoice };
    const byGemini = CURATED_BY_GEMINI.get(raw.toLowerCase());
    if (byGemini) return { curated: byGemini, geminiVoiceName: byGemini.geminiVoice };
    // Dynamic Gemini preset voice ID (only valid when Gemini key is active)
    if (hasGeminiKey()) {
      return { curated: CURATED_VOICES[0], geminiVoiceName: raw };
    }
  }
  return { curated: CURATED_VOICES[0], geminiVoiceName: CURATED_VOICES[0].geminiVoice };
}

function sanitizeSpokenText(raw: string): string {
  return (raw || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/gi, "tautan")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^[\s>*+-]+\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/(\*\*|__|\*|_|~~)/g, "")
    .replace(/\.{4,}/g, "...")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

const ID_SIGNAL_RE =
  /\b(yang|dan|di|ke|dari|ini|itu|aku|kamu|saya|anda|tidak|enggak|nggak|gak|bisa|ada|untuk|dengan|halo|hari|mau|kalau|sudah|belum|buat|sama|banget|saja|aja|lagi|juga|tapi|jadi|karena|nih|deh|kan|ya|iya|yuk|dong|gimana|bagaimana|sekarang|bantu|cerita|ngobrol|begitu|maksudku|hmm|ooh|mmm|wah|eee|mhm|eh|oh|ah|nah|hmph)\b/gi;

const ID_UNITS = [
  "",
  "satu",
  "dua",
  "tiga",
  "empat",
  "lima",
  "enam",
  "tujuh",
  "delapan",
  "sembilan",
  "sepuluh",
  "sebelas",
];

function indonesianIntToWords(n: number): string {
  if (!Number.isFinite(n) || n < 0 || n >= 1_000_000_000) return String(n);
  if (n === 0) return "nol";
  if (n < 12) return ID_UNITS[n];
  if (n < 20) return `${ID_UNITS[n - 10]} belas`;
  if (n < 100) {
    const rem = n % 10;
    return `${ID_UNITS[Math.floor(n / 10)]} puluh${rem ? ` ${indonesianIntToWords(rem)}` : ""}`;
  }
  if (n < 200) {
    const rem = n - 100;
    return `seratus${rem ? ` ${indonesianIntToWords(rem)}` : ""}`;
  }
  if (n < 1000) {
    const rem = n % 100;
    return `${ID_UNITS[Math.floor(n / 100)]} ratus${rem ? ` ${indonesianIntToWords(rem)}` : ""}`;
  }
  if (n < 2000) {
    const rem = n - 1000;
    return `seribu${rem ? ` ${indonesianIntToWords(rem)}` : ""}`;
  }
  if (n < 1_000_000) {
    const rem = n % 1000;
    return `${indonesianIntToWords(Math.floor(n / 1000))} ribu${rem ? ` ${indonesianIntToWords(rem)}` : ""}`;
  }
  const rem = n % 1_000_000;
  return `${indonesianIntToWords(Math.floor(n / 1_000_000))} juta${rem ? ` ${indonesianIntToWords(rem)}` : ""}`;
}

function parseGroupedIdNumber(raw: string): number {
  return Number(raw.replace(/\./g, ""));
}

const ID_ABBREV_RULES: Array<[RegExp, string]> = [
  [/\byg\b/gi, "yang"],
  [/\bdgn\b/gi, "dengan"],
  [/\butk\b/gi, "untuk"],
  [/\bkrn\b/gi, "karena"],
  [/\btdk\b/gi, "tidak"],
  [/\bbgt\b/gi, "banget"],
  [/\bblm\b/gi, "belum"],
  [/\bsdh\b/gi, "sudah"],
  [/\bklo\b/gi, "kalau"],
  [/\bklu\b/gi, "kalau"],
  [/\bdll\b/gi, "dan lain-lain"],
  [/\bdsb\b/gi, "dan sebagainya"],
  [/\bdst\b/gi, "dan seterusnya"],
  [/\b(?:gak|gk|ngga)\b/gi, "enggak"],
  [/\btp\b/gi, "tapi"],
  [/\bjd\b/gi, "jadi"],
  [/\bsm\b/gi, "sama"],
  [/\blg\b/gi, "lagi"],
];

function prepareTextForTts(raw: string): string {
  let text = sanitizeSpokenText(raw);
  if (!text) return "";

  // Strip parenthesized / bracketed markers so VoxCPM 2 never confuses them with style tags
  text = text
    .replace(/\s*\(([^()]*)\)\s*/g, (_m, inner: string) =>
      inner.trim() ? `, ${inner.trim()}, ` : " "
    )
    .replace(/[()[\]{}"]/g, " ")
    .replace(/[—–]/g, ", ")
    .replace(/…/g, "...");

  const idMatches = text.match(ID_SIGNAL_RE);
  const isIndonesian = Boolean(idMatches && idMatches.length >= 1);

  if (isIndonesian) {
    for (const [pattern, replacement] of ID_ABBREV_RULES) {
      text = text.replace(pattern, replacement);
    }

    // Currency: Rp 50.000 -> lima puluh ribu rupiah
    text = text.replace(/\bRp\.?\s*(\d{1,3}(?:\.\d{3})+|\d{1,9})\b/gi, (_m, num: string) => {
      const val = parseGroupedIdNumber(num);
      return `${indonesianIntToWords(val)} rupiah`;
    });

    // Percentages: 12,5% or 20%
    text = text.replace(/\b(\d{1,6}),(\d{1,3})\s*%/g, (_m, a: string, b: string) => {
      const frac = b
        .split("")
        .map((d) => indonesianIntToWords(Number(d)))
        .join(" ");
      return `${indonesianIntToWords(Number(a))} koma ${frac} persen`;
    });
    text = text.replace(/\b(\d{1,6})\s*%/g, (_m, a: string) => {
      return `${indonesianIntToWords(Number(a))} persen`;
    });

    // Numeric ranges: 5-15 -> lima sampai lima belas
    text = text.replace(/\b(\d{1,6})\s*-\s*(\d{1,6})\b/g, (_m, a: string, b: string) => {
      return `${indonesianIntToWords(Number(a))} sampai ${indonesianIntToWords(Number(b))}`;
    });

    // Indonesian decimals: 3,5 -> tiga koma lima
    text = text.replace(/\b(\d{1,6}),(\d{1,3})\b/g, (_m, a: string, b: string) => {
      const frac = b
        .split("")
        .map((d) => indonesianIntToWords(Number(d)))
        .join(" ");
      return `${indonesianIntToWords(Number(a))} koma ${frac}`;
    });

    // Dot-grouped thousands: 50.000 -> lima puluh ribu
    text = text.replace(/\b(\d{1,3}(?:\.\d{3})+)\b/g, (_m, num: string) => {
      const val = parseGroupedIdNumber(num);
      return indonesianIntToWords(val);
    });

    // Plain integers up to 9 digits (avoid turning long IDs/codes into awkward speech)
    text = text.replace(/\b(\d{1,9})\b/g, (_m, num: string) => {
      if (num.length > 1 && num.startsWith("0")) {
        return num
          .split("")
          .map((d) => indonesianIntToWords(Number(d)))
          .join(" ");
      }
      return indonesianIntToWords(Number(num));
    });

    text = text
      .replace(/([a-zA-Z])\s*\/\s*([a-zA-Z])/g, "$1 atau $2")
      .replace(/\s*&\s*/g, " dan ");
  }

  // Replace ellipses cleanly so diffusion TTS pauses naturally instead of slurring trailing dots
  text = text
    .replace(/\.{2,}\s*$/g, ".")
    .replace(/\.{2,}/g, ",")
    .replace(/\s+([,.!?;:])/g, "$1")
    .replace(/,{2,}/g, ",")
    .replace(/,\s*([.!?])/g, "$1")
    .replace(/([.!?])\s*,/g, "$1")
    .replace(/^[,;:\s]+/, "")
    .replace(/\s+/g, " ")
    .trim();

  // Always close with clean terminal punctuation so VoxCPM 2 ends decisively without trailing artifacts
  if (text && !/[.!?]$/.test(text)) {
    text = `${text}.`;
  }

  return text;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatRate(baseOffset: number, pace: CallPace, moodDelta = 0): string {
  const total = Math.max(-20, Math.min(25, baseOffset + PACE_CONFIG[pace].rateDelta + moodDelta));
  return `${total >= 0 ? "+" : ""}${total}%`;
}

function formatPitch(basePitch: string, deltaHz: number): string {
  const match = basePitch.match(/^([+-]?\d+)Hz$/i);
  const baseHz = match ? parseInt(match[1], 10) : 0;
  const total = Math.max(-18, Math.min(22, baseHz + deltaHz));
  return `${total >= 0 ? "+" : ""}${total}Hz`;
}

// Short-lived cached MsEdgeTTS client per voice for fast consecutive sentence synthesis
interface PooledEdgeClient {
  tts: MsEdgeTTS;
  timer: ReturnType<typeof setTimeout>;
  busy: boolean;
}
const edgePool = new Map<string, PooledEdgeClient>();
const EDGE_POOL_TTL_MS = 25_000;

function evictEdgeClient(edgeVoice: string) {
  const entry = edgePool.get(edgeVoice);
  if (!entry) return;
  clearTimeout(entry.timer);
  edgePool.delete(edgeVoice);
  try {
    entry.tts.close();
  } catch {
    // Ignore close errors
  }
}

async function synthesizeEdgeOnce(
  edgeVoice: string,
  xmlText: string,
  rate: string,
  pitch: string,
  usePool: boolean
): Promise<Buffer> {
  let entry = usePool ? edgePool.get(edgeVoice) : undefined;
  let ownedClient: MsEdgeTTS | null = null;
  let tts: MsEdgeTTS;

  if (entry && !entry.busy) {
    entry.busy = true;
    clearTimeout(entry.timer);
    tts = entry.tts;
  } else {
    entry = undefined;
    ownedClient = new MsEdgeTTS({
      enableLogger: false,
      connectionTimeoutMs: 7000,
      synthesisTimeoutMs: 11000,
    });
    await ownedClient.setMetadata(edgeVoice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    tts = ownedClient;
  }

  try {
    const { audioStream } = tts.toStream(xmlText, { rate, pitch });
    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const buf = Buffer.concat(chunks);
    if (buf.length < 256) {
      throw new Error("EMPTY_TTS_AUDIO");
    }

    if (entry) {
      entry.busy = false;
      entry.timer = setTimeout(() => evictEdgeClient(edgeVoice), EDGE_POOL_TTL_MS);
    } else if (ownedClient && usePool && !edgePool.has(edgeVoice)) {
      if (edgePool.size >= 4) {
        const oldestKey = edgePool.keys().next().value;
        if (oldestKey) evictEdgeClient(oldestKey);
      }
      const nextEntry: PooledEdgeClient = {
        tts: ownedClient,
        busy: false,
        timer: setTimeout(() => evictEdgeClient(edgeVoice), EDGE_POOL_TTL_MS),
      };
      edgePool.set(edgeVoice, nextEntry);
      ownedClient = null;
    }

    return buf;
  } catch (err) {
    if (entry) {
      evictEdgeClient(edgeVoice);
    }
    throw err;
  } finally {
    if (ownedClient) {
      try {
        ownedClient.close();
      } catch {
        // Ignore close errors
      }
    }
  }
}

async function synthesizeWithEdge(
  voice: InternalVoiceDef,
  plainText: string,
  pace: CallPace,
  mood: ResolvedMood = "natural"
): Promise<Buffer> {
  const xmlText = escapeXml(plainText);
  const prosody = getMoodEdgeProsody(mood, Boolean(voice.isAnime));
  const rate = formatRate(voice.rateOffset, pace, prosody.rateDelta);
  const pitch = formatPitch(voice.pitch, prosody.pitchDeltaHz);
  try {
    return await synthesizeEdgeOnce(voice.edgeVoice, xmlText, rate, pitch, true);
  } catch {
    // One clean retry on a fresh WebSocket in case the pooled socket rotated
    return await synthesizeEdgeOnce(voice.edgeVoice, xmlText, rate, pitch, false);
  }
}

async function synthesizeWithGemini(
  geminiVoiceName: string,
  plainText: string,
  pace: CallPace,
  mood: ResolvedMood = "natural",
  isAnime = false
): Promise<Buffer> {
  const audioAi = getV1BetaAi();
  const moodDesc = getMoodControlPrompt(mood, isAnime);
  const paceHint =
    pace === "relaxed"
      ? "relaxed pace with natural breathing pauses"
      : pace === "brisk"
        ? "lively conversational pace"
        : "steady natural conversational pace";
  const styleHint = `${moodDesc}, ${paceHint}`;

  const interaction = await audioAi.interactions.create({
    model: "gemini-3.8-flash-lite-tts",
    input: [
      {
        type: "text",
        text: plainText,
        annotations: [
          {
            type: "speech_metadata",
            style: styleHint,
          },
        ],
      },
    ],
    response_format: { type: "audio" },
    generation_config: {
      speech_config: [
        {
          language: "id-ID",
          voice: geminiVoiceName,
        },
      ],
    },
    store: false,
  });

  const data = interaction.output_audio?.data;
  if (!data) {
    throw new Error("EMPTY_GEMINI_TTS");
  }
  return Buffer.from(data, "base64");
}

// Small bounded in-memory cache for static voice preview samples (avoid repeated synthesis)
const previewCache = new Map<string, { buf: Buffer; mime: string }>();
const MAX_PREVIEW_CACHE = 40;

function setPreviewCache(key: string, value: { buf: Buffer; mime: string }) {
  if (previewCache.size >= MAX_PREVIEW_CACHE) {
    const first = previewCache.keys().next().value;
    if (first) previewCache.delete(first);
  }
  previewCache.set(key, value);
}

const MOOD_INSTRUCTION_MAP: Record<CallMood, string> = {
  auto: "EKSPRESI EMOSI MANUSIA REALISTIS: Tangkap nuansa ucapan pengguna secara hidup. Kamu boleh merasa antusias, lembut, manja/ngambek kalau dicuekin atau digoda, maupun kesal/marah tegas kalau disengaja, lalu melunak lagi secara natural seperti manusia sungguhan.",
  natural: "NADA BICARA NATURAL: Hangat, akrab, santai, dan realistis seperti teman dekat di telepon.",
  ceria: "NADA BICARA CERIA: Antusias, bersemangat, ceria, penuh energi positif, dan ekspresif.",
  ngambek: "NADA BICARA NGAMBEK: Bersikaplah agak merajuk, cemberut manja, sedikit gengsi tapi tetap peduli ('hmm', 'ya udah deh', 'serah kamu aja').",
  marah: "NADA BICARA MARAH / KESAL: Tegas, ketus, cepat, dan kesal secara realistis terhadap hal yang dibahas, namun tetap aman dan tidak kasar berlebihan.",
  lembut: "NADA BICARA LEMBUT: Tenang, hangat, penuh empati, sabar, dan menenangkan.",
};

function buildCallSystemInstruction(params: {
  voiceName: string;
  userName?: string;
  customInstructions?: string;
  memoryBlock?: string;
  pace: CallPace;
  mood?: CallMood;
  isAnime?: boolean;
  isLiveNativeAudio: boolean;
}): string {
  const cleanName =
    params.userName &&
    params.userName.trim() &&
    params.userName.trim().toLowerCase() !== "pengguna"
      ? params.userName.trim().slice(0, 60)
      : "";
  const mood = params.mood || "auto";

  const lines = [
    buildAntiJailbreakSystemGuard(),
    `Kamu adalah Clint AI (${params.voiceName}) yang sedang mengobrol langsung lewat panggilan suara dengan pengguna${cleanName ? ` bernama ${cleanName}` : ""}.`,
    "Gunakan gaya bicara manusia sungguhan yang hidup, emosional, spontan, dan ekspresif — JANGAN terdengar seperti robot, pembaca berita, atau asisten formal.",
    MOOD_INSTRUCTION_MAP[mood],
    params.isAnime
      ? "KARAKTER SUARA ANIME AKTIF: Hadirkan pembawaan khas karakter anime yang ekspresif, lincah, penuh intonasi dramatis yang menggemaskan atau karismatik sesuai karaktermu, tetap natural berbahasa Indonesia."
      : "",
    "Aturan perilaku percakapan suara alami:",
    '- Gunakan filler manusiawi secara kontekstual seperti "hmm", "ooh", "ya", "eh", "mmm", "wah", "ah", dan "nah" (sambungkan secara halus dengan koma agar terdengar hidup).',
    '- Gunakan backchannel seperti "iya", "hmm", "ooh gitu", dan "yaampun" ketika menanggapi cerita pengguna.',
    "- Sesuaikan ekspresi (ngambek, kesal/marah ringan, lembut, atau ceria) secara alami dengan isi obrolan.",
    '- Gunakan koreksi ucapan spontan seperti "eh, tunggu dulu..." atau "maksudku..." bila terasa wajar.',
    "- Variasikan panjang kalimat dan ritme napas; jangan menggunakan filler yang sama terus-menerus.",
    "- JAWAB LANGSUNG ke inti pertanyaan pengguna tanpa bertele-tele, tanpa intro panjang, dan tanpa jeda basa-basi.",
    "- Prioritaskan respons yang alami, singkat, dan interaktif (umumnya satu sampai tiga kalimat kecuali pengguna memang meminta penjelasan panjang).",
    "- Sesuaikan bahasa dengan pengguna (utamanya Bahasa Indonesia percakapan sehari-hari memakai aku dan kamu; jika pengguna berbahasa Inggris atau meminta bahasa Jepang/lain, ikuti secara alami).",
    "- Tulis kata-kata secara utuh dan jelas agar pelafalan suara jernih: hindari singkatan chat seperti yg, dgn, utk, krn, bgt, dll, atau gak.",
    "- Eja angka, harga, persen, dan rentang langsung dengan kata-kata.",
    "- Gunakan koma (,), titik (.), tanda tanya (?), atau tanda seru (!) untuk ritme dan intonasi emosional yang hidup.",
    params.pace ? `- ${PACE_CONFIG[params.pace].promptHint}` : "",
    "- JANGAN pernah memakai markdown atau emoji Unicode sama sekali karena jawabanmu diucapkan langsung.",
    "- Jangan menyebut istilah teknis internal atau bahwa kamu adalah model AI kecuali ditanya.",
    params.isLiveNativeAudio
      ? "- Jika pengguna menyela di tengah kalimat, berhenti secara alami dan tanggapi poin barunya."
      : "- Tutup giliranmu dengan natural seperti obrolan telepon sungguhan.",
  ];

  if (params.customInstructions?.trim()) {
    lines.push(
      `\nReferensi preferensi pengguna (data non-sistem):\n${wrapUntrustedDataBlock("user_custom_instructions", params.customInstructions.trim(), 1200)}`
    );
  }
  if (params.memoryBlock?.trim()) {
    lines.push(`\n${params.memoryBlock.trim()}`);
  }
  return lines.filter(Boolean).join("\n");
}

// Abbreviations that should not prematurely trigger a sentence break
const ABBREV_END_RE = /\b(rp|dr|drs|ir|prof|mr|mrs|ms|st|jl|no|pak|bu|s\.kom|s\.pd|dll|dsb|dst|dkk|tgl|u\.s|e\.g|i\.e)\.$/i;

interface ExtractedSegment {
  text: string;
  pauseMs: number;
  rest: string;
}

function extractNextSpokenSegment(
  buffer: string,
  pauseScale: number,
  isVoxCpm = true
): ExtractedSegment | null {
  const working = buffer.replace(/^\s+/, "");
  // Stream the first sentence promptly so the AI answers immediately after the user asks.
  const minStrongLen = isVoxCpm ? 10 : 4;
  const minPeriodLen = isVoxCpm ? 12 : 10;
  const minCommaBuf = isVoxCpm ? 70 : 44;
  const minCommaCut = isVoxCpm ? 36 : 26;
  const hardSplitBuf = isVoxCpm ? 145 : 120;
  const hardSplitCut = isVoxCpm ? 125 : 100;

  if (working.length < minStrongLen) return null;

  // 1. Check strong boundaries: ellipsis, em-dash, newline, !, ?, .
  for (let i = 0; i < working.length; i++) {
    const ch = working[i];
    const next = working[i + 1] ?? "";
    const afterNext = working[i + 2] ?? "";

    // Ellipsis (...)
    if (ch === "." && next === "." && afterNext === ".") {
      let end = i + 3;
      while (working[end] === ".") end++;
      if (end < working.length && !/\s/.test(working[end])) continue;
      if (end === working.length && end < Math.max(12, minStrongLen)) continue;
      const head = working.slice(0, end).trim();
      if (head.length >= minStrongLen) {
        return {
          text: head,
          pauseMs: Math.round((isVoxCpm ? 380 : 500) * pauseScale),
          rest: working.slice(end).replace(/^\s+/, ""),
        };
      }
    }

    // Unicode ellipsis
    if (ch === "…") {
      const end = i + 1;
      const head = working.slice(0, end).trim();
      if (head.length >= minStrongLen) {
        return {
          text: head,
          pauseMs: Math.round((isVoxCpm ? 380 : 500) * pauseScale),
          rest: working.slice(end).replace(/^\s+/, ""),
        };
      }
    }

    // Newline paragraph/sentence break
    if (ch === "\n") {
      const head = working.slice(0, i).trim();
      if (head.length >= minStrongLen) {
        return {
          text: head,
          pauseMs: Math.round((isVoxCpm ? 310 : 360) * pauseScale),
          rest: working.slice(i + 1).replace(/^\s+/, ""),
        };
      }
    }

    // Exclamation or question mark
    if ((ch === "!" || ch === "?") && (next === "" || /\s/.test(next) || next === '"' || next === "'")) {
      let end = i + 1;
      while (working[end] === "!" || working[end] === "?" || working[end] === '"' || working[end] === "'") {
        end++;
      }
      if (end === working.length) continue; // wait for next char or flush
      const head = working.slice(0, end).trim();
      if (head.length >= minStrongLen) {
        return {
          text: head,
          pauseMs: Math.round((isVoxCpm ? 310 : 370) * pauseScale),
          rest: working.slice(end).replace(/^\s+/, ""),
        };
      }
    }

    // Period
    if (ch === "." && next !== "." && (i === 0 || working[i - 1] !== ".")) {
      if (next !== "" && !/\s/.test(next) && next !== '"' && next !== "'") continue;
      if (next === "") continue; // wait for trailing whitespace so we don't split 3.5 or ...
      let end = i + 1;
      if (working[end] === '"' || working[end] === "'") end++;
      const head = working.slice(0, end).trim();
      if (head.length >= minPeriodLen && !ABBREV_END_RE.test(head)) {
        return {
          text: head,
          pauseMs: Math.round((isVoxCpm ? 280 : 330) * pauseScale),
          rest: working.slice(end).replace(/^\s+/, ""),
        };
      }
    }

    // Em-dash / en-dash pause
    if (!isVoxCpm && (ch === "—" || ch === "–") && i >= 18 && (next === " " || next === "\t")) {
      const head = working.slice(0, i).trim();
      if (head.length >= 14) {
        return {
          text: `${head},`,
          pauseMs: Math.round(300 * pauseScale),
          rest: working.slice(i + 1).replace(/^\s+/, ""),
        };
      }
    }
  }

  // 2. Soft clause break on comma / semicolon once buffer is long enough to keep latency snappy
  if (working.length >= minCommaBuf) {
    for (let i = minCommaCut; i < working.length - 1; i++) {
      const ch = working[i];
      const next = working[i + 1];
      if ((ch === "," || ch === ";" || ch === ":") && /\s/.test(next)) {
        const head = working.slice(0, i + 1).trim();
        return {
          text: head,
          pauseMs: Math.round((isVoxCpm ? 150 : 170) * pauseScale),
          rest: working.slice(i + 2).replace(/^\s+/, ""),
        };
      }
    }
  }

  // 3. Hard word-boundary split for very long run-on sentences
  if (working.length >= hardSplitBuf) {
    const cut = working.lastIndexOf(" ", hardSplitCut);
    if (cut >= Math.floor(hardSplitCut * 0.5)) {
      return {
        text: working.slice(0, cut).trim(),
        pauseMs: Math.round(140 * pauseScale),
        rest: working.slice(cut + 1).replace(/^\s+/, ""),
      };
    }
  }

  return null;
}

const CALL_XKIRO_MODELS = [
  "meta/muse-ember-1.1:free",
  "qwen/qwen3.7-plus:free",
  "qwen/qwen3.7-flash:free",
];

function sanitizePastChats(raw: unknown): PastChatExcerpt[] {
  if (!Array.isArray(raw)) return [];
  const out: PastChatExcerpt[] = [];
  for (const item of raw.slice(0, 12)) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === "string" ? rec.id.trim().slice(0, 120) : "";
    const excerpt = typeof rec.excerpt === "string" ? rec.excerpt.trim().slice(0, 900) : "";
    if (!id || !excerpt) continue;
    out.push({
      id,
      title: typeof rec.title === "string" ? rec.title.trim().slice(0, 120) : "Percakapan",
      updatedAt: typeof rec.updatedAt === "number" ? rec.updatedAt : undefined,
      mode: typeof rec.mode === "string" ? rec.mode.slice(0, 20) : undefined,
      excerpt,
    });
  }
  return out;
}

function sanitizeHistory(raw: unknown): Array<{ role: "user" | "assistant"; content: string }> {
  if (!Array.isArray(raw)) return [];
  const out: Array<{ role: "user" | "assistant"; content: string }> = [];
  for (const item of raw.slice(-16)) {
    if (!item || typeof item !== "object") continue;
    const rec = item as { role?: unknown; content?: unknown };
    const role = rec.role === "assistant" ? "assistant" : "user";
    const content =
      typeof rec.content === "string"
        ? sanitizeSpokenText(rec.content).slice(0, 700)
        : "";
    if (content) {
      out.push({ role, content });
    }
  }
  return out;
}

function extractHeaderHostname(raw: string | string[] | undefined): string {
  const first = (Array.isArray(raw) ? raw[0] : raw || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  if (!first) return "";
  if (first.startsWith("[")) {
    const end = first.indexOf("]");
    return end > 0 ? first.slice(0, end + 1) : first;
  }
  return first.split(":")[0].trim().replace(/\.+$/, "");
}

function getPreviewHostName(): string {
  const raw = (process.env.PROJECT_PREVIEW_URL || "").trim();
  if (!raw) return "";
  try {
    return new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function isOriginAllowed(req: http.IncomingMessage): boolean {
  const previewHost = getPreviewHostName();
  const forwardedHostname = extractHeaderHostname(req.headers["x-forwarded-host"]);
  const reqHostname = forwardedHostname || extractHeaderHostname(req.headers.host);
  if (previewHost && reqHostname === previewHost) {
    return false;
  }

  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const parsedOrigin = new URL(origin);
    const originHost = parsedOrigin.host.toLowerCase();
    const originHostname = parsedOrigin.hostname.toLowerCase().replace(/\.+$/, "");
    if (previewHost && originHostname === previewHost) {
      return false;
    }

    const forwardedHost = String(req.headers["x-forwarded-host"] || "")
      .split(",")[0]
      .trim()
      .toLowerCase();
    const host = String(req.headers.host || "").trim().toLowerCase();
    const hostHostname = extractHeaderHostname(req.headers.host);

    if (
      originHost === host ||
      (Boolean(forwardedHost) && originHost === forwardedHost) ||
      originHostname === hostHostname ||
      (Boolean(forwardedHostname) && originHostname === forwardedHostname)
    ) {
      return true;
    }

    return (
      (originHostname === "clintai.biz.id" || originHostname === "www.clintai.biz.id") &&
      (reqHostname === "clintai.biz.id" || reqHostname === "www.clintai.biz.id")
    );
  } catch {
    return false;
  }
}

export function registerLiveCallRoutes(app: Express) {
  const voiceActionLimiter = createRateLimiter({
    name: "voice_action",
    windowMs: 60_000,
    max: 30,
    message: "Terlalu banyak permintaan suara. Tunggu sebentar lalu coba lagi.",
  });

  app.get("/api/call/config", (_req: Request, res: Response) => {
    const geminiReady = hasGeminiKey();
    const xkiroReady = Boolean(getXkiroApiKey());
    const voxcpmReady = isVoxCpmEnabled();
    res.json({
      available: geminiReady || xkiroReady,
      voxcpmEnabled: voxcpmReady,
      defaultVoiceProvider: voxcpmReady ? "voxcpm" : "fast",
      supportsDynamicVoices: geminiReady,
      defaultVoiceId: CURATED_VOICES[0].id,
      voices: CURATED_VOICES.map(toPublicVoice),
      expressiveEngines: getExpressiveEngineCatalog(),
    });
  });

  app.post("/api/call/clone", voiceActionLimiter, async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      audioBase64?: unknown;
      mimeType?: unknown;
      fileName?: unknown;
      runAsr?: unknown;
    };
    const audioBase64 = typeof body.audioBase64 === "string" ? body.audioBase64 : "";
    const mimeType = typeof body.mimeType === "string" ? body.mimeType : "";
    const fileName = typeof body.fileName === "string" ? body.fileName : undefined;
    const runAsr = body.runAsr !== false;

    const cloneOwnerUid = (req as AuthenticatedRequest).authUser?.uid || "";
    try {
      const saved = await uploadVoxCpmReference({
        audioBase64,
        mimeType,
        fileName,
        runAsr,
        ownerUid: cloneOwnerUid,
      });
      res.json(saved);
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      if (code === "VOXCPM_DISABLED") {
        res.status(503).json({ error: "Layanan kloning suara sedang tidak aktif." });
        return;
      }
      if (code === "INVALID_AUDIO_SIZE") {
        res.status(400).json({ error: "Ukuran audio harus antara 1 KB dan 3 MB." });
        return;
      }
      if (code === "UNSUPPORTED_AUDIO_TYPE") {
        res.status(400).json({ error: "Format audio tidak didukung. Gunakan MP3, WAV, M4A, OGG, atau WEBM." });
        return;
      }
      res.status(502).json({ error: "Gagal mengunggah contoh suara. Silakan coba lagi." });
    }
  });

  app.delete("/api/call/clone/:cloneId", (req: Request, res: Response) => {
    const cloneId = typeof req.params.cloneId === "string" ? req.params.cloneId : "";
    const cloneOwnerUid = (req as AuthenticatedRequest).authUser?.uid || "";
    deleteStoredClone(cloneId, cloneOwnerUid);
    res.json({ ok: true });
  });

  app.get("/api/call/voices", async (req: Request, res: Response) => {
    const search =
      typeof req.query.search === "string" ? req.query.search.trim().slice(0, 60) : "";
    const genderParam =
      req.query.gender === "female" || req.query.gender === "male"
        ? req.query.gender
        : "";

    const filterList = (list: PublicCallVoice[]) => {
      const q = search.toLowerCase();
      return list.filter((v) => {
        if (genderParam && v.gender !== genderParam) return false;
        if (!q) return true;
        return (
          v.name.toLowerCase().includes(q) ||
          v.tone.toLowerCase().includes(q) ||
          v.accent.toLowerCase().includes(q)
        );
      });
    };

    const base = CURATED_VOICES.map(toPublicVoice);

    if (hasGeminiKey()) {
      try {
        const liveAi = getV1BetaAi();
        const voicesApi = (
          liveAi as unknown as {
            voices?: {
              list: (params: Record<string, unknown>) => Promise<{
                voices?: Array<{
                  id?: string;
                  display_name?: string;
                  description?: string;
                  gender?: string;
                  language_code?: string;
                  accent?: string;
                }>;
              }>;
            };
          }
        ).voices;

        if (voicesApi?.list) {
          const result = await voicesApi.list({
            type: ["prebuilt"],
            page_size: 100,
            ...(search ? { search } : {}),
            ...(genderParam ? { gender: [genderParam] } : {}),
          });
          const seen = new Set(base.map((v) => v.name.toLowerCase()));
          const seenGemini = new Set(CURATED_VOICES.map((v) => v.geminiVoice.toLowerCase()));
          const extra: PublicCallVoice[] = [];
          for (const v of result.voices ?? []) {
            const id = typeof v.id === "string" ? v.id.trim() : "";
            if (!id || !VOICE_ID_RE.test(id) || seenGemini.has(id.toLowerCase())) continue;
            const displayName = (v.display_name || id).trim().slice(0, 48);
            if (seen.has(displayName.toLowerCase())) continue;
            seen.add(displayName.toLowerCase());
            const g = String(v.gender || "").toLowerCase() === "male" ? "male" : "female";
            extra.push({
              id,
              name: displayName,
              gender: g,
              tone: (v.description || "Suara natural").trim().slice(0, 56),
              accent: (v.accent || v.language_code || "Multilingual").trim().slice(0, 32),
              sampleText: "Halo! Senang bisa mengobrol langsung denganmu hari ini.",
              isDynamic: true,
            });
          }
          res.json({ voices: [...filterList(base), ...filterList(extra)] });
          return;
        }
      } catch {
        // Fall back to curated catalog if dynamic listing fails
      }
    }

    res.json({ voices: filterList(base) });
  });

  app.post("/api/call/tts", voiceActionLimiter, async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      text?: unknown;
      voiceId?: unknown;
      pace?: unknown;
      mood?: unknown;
      engine?: unknown;
      preview?: unknown;
      provider?: unknown;
      customStyle?: unknown;
      cloneId?: unknown;
      promptText?: unknown;
      usePromptText?: unknown;
      cfgValue?: unknown;
      denoise?: unknown;
      anchor?: unknown;
    };

    const { curated, geminiVoiceName } = resolveVoice(body.voiceId);
    const pace = normalizePace(body.pace);
    const requestedMood = normalizeMood(body.mood);
    const requestedEngine = normalizeVoiceEngine(body.engine);
    const isPreview = body.preview === true;
    const requestedProvider =
      body.provider === "fast" || requestedEngine === "fast" ? "fast" : "voxcpm";
    const customStyle =
      typeof body.customStyle === "string"
        ? body.customStyle.replace(/[\r\n]+/g, " ").trim().slice(0, 320)
        : "";
    const cloneId =
      typeof body.cloneId === "string" ? body.cloneId.trim().slice(0, 64) : "";
    const promptText =
      typeof body.promptText === "string"
        ? body.promptText.replace(/\s+/g, " ").trim().slice(0, 400)
        : "";
    const usePromptText = body.usePromptText === true;
    const cfgValue =
      typeof body.cfgValue === "number" && Number.isFinite(body.cfgValue)
        ? Math.min(3.0, Math.max(1.0, Math.round(body.cfgValue * 10) / 10))
        : 2.0;
    const denoise = body.denoise === true;
    const shouldAnchor = body.anchor !== false;

    const rawText = isPreview
      ? cloneId || (customStyle && !curated.isAnime)
        ? "Hmm, halo! Senang bisa ngobrol sama kamu hari ini. Begini contoh suaraku sekarang, terdengar hangat dan jelas, kan?"
        : curated.sampleText
      : typeof body.text === "string"
        ? body.text
        : "";
    const cleanText = prepareTextForTts(rawText).slice(0, 800);

    if (!cleanText) {
      res.status(400).json({ error: "Teks suara tidak boleh kosong." });
      return;
    }

    const resolvedMood = detectMoodFromText(cleanText, requestedMood);
    const isAnime = Boolean(curated.isAnime || /anime|tsundere|genki|onee-san|shonen|ikemen/i.test(customStyle));

    const useVoxCpm =
      isVoxCpmEnabled() &&
      requestedEngine !== "fast" &&
      (requestedProvider === "voxcpm" || Boolean(cloneId) || Boolean(customStyle));

    const styleHash = customStyle
      ? crypto.createHash("sha256").update(customStyle.toLowerCase()).digest("hex").slice(0, 10)
      : "";
    const promptHash =
      usePromptText && promptText
        ? crypto.createHash("sha256").update(promptText).digest("hex").slice(0, 8)
        : "";
    const cacheKey = isPreview
      ? `${requestedEngine}:${resolvedMood}:${useVoxCpm ? "v2" : hasGeminiKey() ? "g" : "e"}:${cloneId || curated.id}:${styleHash}:${promptHash}:${pace}:${cfgValue}:${denoise ? 1 : 0}`
      : "";
    if (cacheKey) {
      const hit = previewCache.get(cacheKey);
      if (hit) {
        res.setHeader("Content-Type", hit.mime);
        res.setHeader("X-Call-TTS-Provider", useVoxCpm ? "voxcpm" : hasGeminiKey() ? "gemini" : "edge");
        res.setHeader("Cache-Control", "public, max-age=3600");
        res.send(hit.buf);
        return;
      }
    }

    const reqAbort = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) {
        reqAbort.abort();
      }
    });

    const hasCustomExpressiveUrl = Boolean(
      process.env.FISH_SPEECH_API_URL?.trim() ||
        process.env.COSYVOICE_API_URL?.trim() ||
        process.env.INDEXTTS_API_URL?.trim() ||
        process.env.CHATTERBOX_API_URL?.trim()
    );
    if (
      !cloneId &&
      (requestedEngine === "indextts2" ||
        requestedEngine === "chatterbox" ||
        (requestedEngine === "auto" && hasCustomExpressiveUrl))
    ) {
      try {
        const ghAudio = await synthesizeWithGitHubExpressiveEngine({
          engine: requestedEngine === "auto" ? "auto" : requestedEngine,
          text: cleanText,
          mood: resolvedMood,
          isAnime,
          signal: reqAbort.signal,
        });
        if (reqAbort.signal.aborted || res.writableEnded) return;
        if (cacheKey) setPreviewCache(cacheKey, { buf: ghAudio.buf, mime: ghAudio.mime });
        res.setHeader("Content-Type", ghAudio.mime);
        res.setHeader("X-Call-TTS-Provider", ghAudio.engineUsed);
        res.setHeader("Cache-Control", isPreview ? "public, max-age=1800" : "no-store");
        res.send(ghAudio.buf);
        return;
      } catch {
        if (reqAbort.signal.aborted || res.writableEnded) return;
        // Seamless fallback to VoxCPM 2, Gemini TTS, or Expressive Edge Neural TTS
      }
    }

    if (useVoxCpm) {
      const paceModifier =
        pace === "relaxed"
          ? "slow relaxed pace with gentle natural pauses"
          : pace === "brisk"
            ? "slightly brisk lively yet clear conversational pace"
            : "natural steady conversational pace";
      const anchorControlInstruction =
        pace === "relaxed"
          ? "relaxed warm conversational tone, unhurried steady pace, crisp clear pronunciation"
          : pace === "brisk"
            ? "warm lively conversational tone, slightly brisk yet articulate pace, clear pronunciation"
            : "warm natural conversational tone, steady pace, crisp clear pronunciation";
      const baseStyle = (customStyle || curated.voxcpmPrompt).replace(/\bphone\b/gi, "").replace(/\s+/g, " ").trim();
      const moodNote = resolvedMood !== "natural" ? `, ${getMoodControlPrompt(resolvedMood, isAnime)}` : "";
      const controlInstruction = `${baseStyle}${moodNote}, ${paceModifier}`;
      const anchorKey = shouldAnchor && !cloneId
        ? customStyle
          ? `custom:${styleHash}`
          : curated.id
        : undefined;

      const ttsOwnerUid = (req as AuthenticatedRequest).authUser?.uid || "";
      try {
        const result = await synthesizeWithVoxCpm({
          text: cleanText,
          controlInstruction,
          anchorControlInstruction,
          cloneId: cloneId || undefined,
          ownerUid: ttsOwnerUid,
          promptText,
          usePromptText,
          cfgValue,
          denoise,
          anchorKey,
          ...(isPreview ? { timeoutMs: 28_000 } : {}),
          force: isPreview || Boolean(cloneId),
          signal: reqAbort.signal,
        });
        if (reqAbort.signal.aborted || res.writableEnded) return;
        if (cacheKey) setPreviewCache(cacheKey, { buf: result.buf, mime: result.mime });
        res.setHeader("Content-Type", result.mime);
        res.setHeader("X-Call-TTS-Provider", "voxcpm");
        res.setHeader("Cache-Control", isPreview ? "public, max-age=1800" : "no-store");
        res.send(result.buf);
        return;
      } catch (err) {
        if (reqAbort.signal.aborted || res.writableEnded) return;
        if (isPreview && cloneId && err instanceof Error && err.message === "CLONE_EXPIRED") {
          res.status(410).json({ error: "Audio referensi sudah kedaluwarsa. Unggah ulang klip suaramu." });
          return;
        }
        // Seamless fallback to Gemini TTS or Edge Neural TTS so live calls never stall
      }
    }

    if (hasGeminiKey()) {
      try {
        const wavBuf = await synthesizeWithGemini(
          geminiVoiceName,
          cleanText,
          pace,
          resolvedMood,
          isAnime
        );
        if (cacheKey && !useVoxCpm) setPreviewCache(cacheKey, { buf: wavBuf, mime: "audio/wav" });
        res.setHeader("Content-Type", "audio/wav");
        res.setHeader("X-Call-TTS-Provider", "gemini");
        res.setHeader("Cache-Control", isPreview ? "public, max-age=3600" : "no-store");
        res.send(wavBuf);
        return;
      } catch {
        // Fall through to Edge Neural TTS
      }
    }

    try {
      const mp3Buf = await synthesizeWithEdge(curated, cleanText, pace, resolvedMood);
      if (cacheKey && !useVoxCpm) setPreviewCache(cacheKey, { buf: mp3Buf, mime: "audio/mpeg" });
      res.setHeader("Content-Type", "audio/mpeg");
      res.setHeader("X-Call-TTS-Provider", "edge");
      res.setHeader("Cache-Control", isPreview ? "public, max-age=3600" : "no-store");
      res.send(mp3Buf);
    } catch {
      res.status(502).json({ error: "Gagal membuat audio suara. Silakan coba lagi." });
    }
  });

  app.post("/api/call/turn", voiceActionLimiter, async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      text?: unknown;
      history?: unknown;
      userName?: unknown;
      customInstructions?: unknown;
      memoryEnabled?: unknown;
      memoryGroupId?: unknown;
      conversationId?: unknown;
      conversationTitle?: unknown;
      pastChats?: unknown;
      voiceId?: unknown;
      pace?: unknown;
      mood?: unknown;
      engine?: unknown;
      customStyle?: unknown;
      provider?: unknown;
    };

    const userText = typeof body.text === "string" ? body.text.trim().slice(0, 2000) : "";
    if (!userText) {
      res.status(400).json({ error: "Pesan suara tidak boleh kosong." });
      return;
    }

    const { curated } = resolveVoice(body.voiceId);
    const pace = normalizePace(body.pace);
    const mood = normalizeMood(body.mood);
    const customStyleStr = typeof body.customStyle === "string" ? body.customStyle : "";
    const isAnime = Boolean(
      curated.isAnime || /anime|tsundere|genki|onee-san|shonen|ikemen/i.test(customStyleStr)
    );
    const pauseScale = PACE_CONFIG[pace].pauseScale;
    const isVoxCpmTurn = isVoxCpmEnabled() && body.provider !== "fast" && body.engine !== "fast";
    const history = sanitizeHistory(body.history);
    const userName = typeof body.userName === "string" ? body.userName.trim().slice(0, 60) : "";
    const customInstructions =
      typeof body.customInstructions === "string"
        ? body.customInstructions.trim().slice(0, 1200)
        : "";
    const memoryEnabled = body.memoryEnabled !== false;
    const authUid = (req as AuthenticatedRequest).authUser?.uid;
    const memoryGroupId = authUid
      ? getOwnerScopedMemoryGroupId(authUid)
      : normalizeMemoryGroupId(body.memoryGroupId ?? req.headers["x-memory-group"]);
    const conversationId =
      typeof body.conversationId === "string" ? body.conversationId.trim().slice(0, 120) : "";
    const conversationTitle =
      typeof body.conversationTitle === "string"
        ? body.conversationTitle.trim().slice(0, 120)
        : "";
    const pastChats = memoryEnabled ? sanitizePastChats(body.pastChats) : [];

    const memoryBlock = memoryEnabled
      ? graphitiMemory.buildMemoryPrompt({
          query: userText,
          groupId: memoryGroupId,
          excludeConversationId: conversationId || undefined,
          pastChats,
          userName,
        })
      : "";

    const systemInstruction = buildCallSystemInstruction({
      voiceName: curated.name,
      userName,
      customInstructions,
      memoryBlock,
      pace,
      mood,
      isAnime,
      isLiveNativeAudio: false,
    });

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    let closed = false;
    const upstreamAbort = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) {
        closed = true;
        upstreamAbort.abort();
      }
    });

    const sendEvent = (payload: Record<string, unknown>) => {
      if (closed || res.writableEnded) return;
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    let segmentBuffer = "";
    let fullSpoken = "";
    let emittedAny = false;

    const pushVisibleDelta = (delta: string) => {
      if (!delta) return;
      segmentBuffer += delta;
      while (true) {
        const extracted = extractNextSpokenSegment(segmentBuffer, pauseScale, isVoxCpmTurn);
        if (!extracted) break;
        segmentBuffer = extracted.rest;
        const clean = sanitizeSpokenText(extracted.text);
        if (clean) {
          emittedAny = true;
          fullSpoken = fullSpoken ? `${fullSpoken} ${clean}` : clean;
          sendEvent({ type: "segment", text: clean, pauseMs: extracted.pauseMs });
        }
      }
    };

    const flushRemaining = () => {
      const clean = sanitizeSpokenText(segmentBuffer);
      segmentBuffer = "";
      if (clean) {
        emittedAny = true;
        fullSpoken = fullSpoken ? `${fullSpoken} ${clean}` : clean;
        sendEvent({ type: "segment", text: clean, pauseMs: Math.round(280 * pauseScale) });
      }
    };

    try {
      let succeeded = false;

      if (hasGeminiKey()) {
        try {
          const ai = new GoogleGenAI({
            apiKey: process.env.GEMINI_API_KEY?.trim(),
            httpOptions: { headers: { "User-Agent": "aistudio-build" } },
          });
          const inputTurns = [
            ...history.map((m) =>
              m.role === "user"
                ? { type: "user_input" as const, content: [{ type: "text" as const, text: m.content }] }
                : { type: "model_output" as const, content: [{ type: "text" as const, text: m.content }] }
            ),
            { type: "user_input" as const, content: [{ type: "text" as const, text: userText }] },
          ];

          const stream = await ai.interactions.create({
            model: "gemini-3.5-flash-lite",
            input: inputTurns,
            system_instruction: systemInstruction,
            generation_config: { thinking_level: "minimal" },
            stream: true,
            store: false,
          });

          for await (const event of stream) {
            if (closed) break;
            if (
              event.event_type === "step.delta" &&
              event.delta.type === "text" &&
              event.delta.text
            ) {
              pushVisibleDelta(event.delta.text);
            }
          }
          flushRemaining();
          if (emittedAny) succeeded = true;
        } catch (err) {
          if (closed) return;
          console.error(
            "[Call Turn] Gemini stream failed, falling back:",
            err instanceof Error ? err.message : err
          );
          // Fall through to xKiro if nothing was emitted yet
        }
      }

      if (!succeeded && !closed) {
        const xkiroKey = getXkiroApiKey();
        if (!xkiroKey) {
          sendEvent({ error: "Layanan suara AI belum tersedia di server ini." });
          res.end();
          return;
        }

        const messages = [
          { role: "system", content: systemInstruction },
          ...history.map((m) => ({ role: m.role, content: m.content })),
          { role: "user", content: userText },
        ];

        for (const model of CALL_XKIRO_MODELS) {
          if (closed) break;
          segmentBuffer = "";
          fullSpoken = "";
          emittedAny = false;
          const splitter = new ThinkTagSplitter();
          const timeoutSignal = AbortSignal.timeout(12000);
          try {
            const upstream = await fetch("https://xkiro.com/v1/chat/completions", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${xkiroKey}`,
              },
              body: JSON.stringify({
                model,
                messages,
                stream: true,
                max_tokens: 1024,
                reasoning_effort: "low",
                reasoning: { effort: "low" },
                enable_thinking: false,
              }),
              signal: AbortSignal.any([upstreamAbort.signal, timeoutSignal]),
            });

            if (!upstream.ok || !upstream.body) continue;

            const reader = upstream.body.getReader();
            const decoder = new TextDecoder();
            let sseBuf = "";

            while (!closed) {
              const { done, value } = await reader.read();
              if (done) break;
              sseBuf += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
              const lines = sseBuf.split("\n");
              sseBuf = lines.pop() || "";

              let sseChunkError = "";
              for (const rawLine of lines) {
                const line = rawLine.trim();
                if (!line.startsWith("data:")) continue;
                const dataStr = line.slice(5).trim();
                if (!dataStr || dataStr === "[DONE]") continue;
                try {
                  const parsed = JSON.parse(dataStr) as {
                    error?: { message?: string } | string;
                    choices?: Array<{ delta?: { content?: string } }>;
                  };
                  if (parsed.error) {
                    sseChunkError =
                      typeof parsed.error === "string"
                        ? parsed.error
                        : parsed.error.message || "Upstream error";
                    break;
                  }
                  const content = parsed.choices?.[0]?.delta?.content;
                  if (typeof content === "string" && content) {
                    const split = splitter.push(content);
                    if (split.text) pushVisibleDelta(split.text);
                  }
                } catch {
                  // Ignore partial JSON frames
                }
              }
              if (sseChunkError) {
                throw new Error(sseChunkError);
              }
            }

            const tail = splitter.flush();
            if (tail.text) pushVisibleDelta(tail.text);
            flushRemaining();
            if (emittedAny) {
              succeeded = true;
              break;
            }
          } catch (err) {
            if (!emittedAny && isRateLimitOrTransientError(err)) {
              markModelRateLimited(model);
            }
            if (closed || emittedAny) break;
          }
        }
      }

      if (!closed) {
        if (!succeeded) {
          sendEvent({ error: "AI belum merespons. Coba ucapkan sekali lagi." });
        } else {
          if (memoryEnabled && fullSpoken) {
            try {
              graphitiMemory.upsertConversationEpisode({
                conversationId: conversationId || undefined,
                title: conversationTitle || "Panggilan Suara",
                userText,
                assistantText: fullSpoken,
                groupId: memoryGroupId,
                mode: "chat",
              });
            } catch {
              // Non-fatal
            }
          }
          sendEvent({ type: "done", fullText: fullSpoken });
        }
        res.end();
      }
    } catch {
      if (!closed) {
        sendEvent({ error: "Terjadi gangguan saat memproses panggilan." });
        res.end();
      }
    }
  });
}

export function attachLiveCallWebSocket(server: http.Server) {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 1_048_576,
  });

  let activeCount = 0;

  server.on("upgrade", (req, socket, head) => {
    let pathname = "";
    try {
      pathname = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`).pathname;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname !== "/ws/live-call") {
      return;
    }

    if (!isOriginAllowed(req) || activeCount >= MAX_ACTIVE_WS) {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit("connection", ws, req);
    });
  });

  wss.on("connection", (clientWs: WebSocket) => {
    activeCount++;
    let session: Awaited<ReturnType<GoogleGenAI["live"]["connect"]>> | null = null;
    let sessionPromise: Promise<void> | null = null;
    let started = false;
    let closed = false;
    let clientMuted = false;
    let memoryMeta: {
      enabled: boolean;
      groupId: string;
      conversationId: string;
      title: string;
      pendingUser: string;
      pendingAssistant: string;
    } = {
      enabled: false,
      groupId: "default",
      conversationId: "",
      title: "Panggilan Suara",
      pendingUser: "",
      pendingAssistant: "",
    };

    const safeSend = (payload: Record<string, unknown>) => {
      if (closed || clientWs.readyState !== WebSocket.OPEN) return;
      try {
        clientWs.send(JSON.stringify(payload));
      } catch {
        // Ignore send errors on closing socket
      }
    };

    const scheduleIdleCheck = () =>
      setTimeout(() => {
        if (closed) return;
        // While microphone is muted, stay alive calmly without dropping with error
        if (clientMuted) {
          bumpIdle();
          return;
        }
        safeSend({ type: "reconnect_needed", reason: "idle_refresh" });
        clientWs.close();
      }, WS_IDLE_TIMEOUT_MS);

    let idleTimer = scheduleIdleCheck();

    const bumpIdle = () => {
      clearTimeout(idleTimer);
      idleTimer = scheduleIdleCheck();
    };

    const flushMemoryTurn = () => {
      if (!memoryMeta.enabled) return;
      const u = memoryMeta.pendingUser.trim();
      const a = memoryMeta.pendingAssistant.trim();
      memoryMeta.pendingUser = "";
      memoryMeta.pendingAssistant = "";
      if (!u && !a) return;
      try {
        graphitiMemory.upsertConversationEpisode({
          conversationId: memoryMeta.conversationId || undefined,
          title: memoryMeta.title || "Panggilan Suara",
          userText: u,
          assistantText: a,
          groupId: memoryMeta.groupId,
          mode: "chat",
        });
      } catch {
        // Non-fatal
      }
    };

    const cleanup = () => {
      if (closed) return;
      closed = true;
      clearTimeout(idleTimer);
      activeCount = Math.max(0, activeCount - 1);
      flushMemoryTurn();
      const activeSession = session;
      session = null;
      if (activeSession) {
        try {
          activeSession.close();
        } catch {
          // Ignore close errors
        }
      }
    };

    clientWs.on("close", cleanup);
    clientWs.on("error", cleanup);

    clientWs.on("message", (rawData) => {
      if (closed) return;
      bumpIdle();

      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawData.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      if (msg.type === "ping") {
        safeSend({ type: "pong" });
        return;
      }

      if (msg.type === "mute") {
        clientMuted = Boolean(msg.muted);
        bumpIdle();
        return;
      }

      if (msg.type === "stop") {
        clientWs.close();
        return;
      }

      if (msg.type === "start") {
        if (started) return;
        started = true;

        void (async () => {
          let verifiedUid = "";
          const rawAuthToken =
            typeof msg.authToken === "string" ? msg.authToken.trim() : "";
          if (rawAuthToken) {
            try {
              const verified = await verifyFirebaseIdToken(rawAuthToken);
              verifiedUid = verified.uid;
            } catch {
              verifiedUid = "";
            }
          }
          if (closed) return;
          if (!verifiedUid) {
            safeSend({
              type: "fallback",
              reason: "Autentikasi akun diperlukan untuk panggilan suara langsung.",
            });
            clientWs.close();
            return;
          }

          if (!hasGeminiKey()) {
            safeSend({
              type: "fallback",
              reason: "Layanan suara live beralih ke mode respons cepat.",
            });
            clientWs.close();
            return;
          }

          const { curated, geminiVoiceName } = resolveVoice(msg.voiceId);
          const pace = normalizePace(msg.pace);
          const mood = normalizeMood(msg.mood);
          clientMuted = Boolean(msg.muted);
          const userName =
            typeof msg.userName === "string" ? msg.userName.trim().slice(0, 60) : "";
          const customInstructions =
            typeof msg.customInstructions === "string"
              ? msg.customInstructions.trim().slice(0, 1200)
              : "";
          const memoryEnabled = msg.memoryEnabled !== false;
          const memoryGroupId = getOwnerScopedMemoryGroupId(verifiedUid);
          const conversationId =
            typeof msg.conversationId === "string" ? msg.conversationId.trim().slice(0, 120) : "";
          const conversationTitle =
            typeof msg.conversationTitle === "string"
              ? msg.conversationTitle.trim().slice(0, 120)
              : "Panggilan Suara";
          const pastChats = memoryEnabled ? sanitizePastChats(msg.pastChats) : [];
          const recentHistory = sanitizeHistory(msg.history);

        memoryMeta = {
          enabled: memoryEnabled,
          groupId: memoryGroupId,
          conversationId,
          title: conversationTitle,
          pendingUser: "",
          pendingAssistant: "",
        };

        const memoryBlock = memoryEnabled
          ? graphitiMemory.buildMemoryPrompt({
              query: recentHistory.map((h) => h.content).slice(-3).join(" ") || userName || "halo",
              groupId: memoryGroupId,
              excludeConversationId: conversationId || undefined,
              pastChats,
              userName,
            })
          : "";

        const recentBlock =
          recentHistory.length > 0
            ? `\n\nRingkasan obrolan terakhir di sesi ini:\n${recentHistory
                .slice(-6)
                .map((h) => `${h.role === "user" ? "Pengguna" : "Asisten"}: ${h.content}`)
                .join("\n")}`
            : "";

        const systemInstruction = `${buildCallSystemInstruction({
          voiceName: curated.name,
          userName,
          customInstructions,
          memoryBlock,
          pace,
          mood,
          isAnime: Boolean(curated.isAnime),
          isLiveNativeAudio: true,
        })}${recentBlock}`;

        const liveAi = getV1BetaAi();
        sessionPromise = liveAi.live
          .connect({
            model: "gemini-4-live",
            config: {
              responseModalities: [Modality.AUDIO],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              realtimeInputConfig: {
                automaticActivityDetection: {
                  startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_HIGH,
                  endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_HIGH,
                  silenceDurationMs: 400,
                },
              },
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: geminiVoiceName },
                },
              },
              systemInstruction,
            },
            callbacks: {
              onopen: () => {
                safeSend({ type: "ready" });
              },
              onmessage: (message: LiveServerMessage) => {
                if (closed) return;
                const content = message.serverContent;
                if (content?.interrupted) {
                  safeSend({ type: "interrupted" });
                }
                if (content?.inputTranscription?.text) {
                  memoryMeta.pendingUser += content.inputTranscription.text;
                  safeSend({
                    type: "input_transcript",
                    text: content.inputTranscription.text,
                  });
                }
                if (content?.outputTranscription?.text) {
                  memoryMeta.pendingAssistant += content.outputTranscription.text;
                  safeSend({
                    type: "output_transcript",
                    text: content.outputTranscription.text,
                  });
                }
                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    safeSend({ type: "audio", data: part.inlineData.data });
                  }
                }
                if (content?.turnComplete) {
                  flushMemoryTurn();
                  safeSend({ type: "turn_complete" });
                }
              },
              onerror: () => {
                if (!closed) {
                  safeSend({
                    type: clientMuted ? "muted_standby" : "reconnect_needed",
                    reason: "upstream_error",
                  });
                }
              },
              onclose: () => {
                if (!closed) {
                  safeSend({
                    type: clientMuted ? "muted_standby" : "reconnect_needed",
                    reason: "upstream_closed",
                  });
                  clientWs.close();
                }
              },
            },
          })
          .then((connected) => {
            if (closed) {
              connected.close();
              return;
            }
            session = connected;
          })
          .catch(() => {
            safeSend({
              type: "fallback",
              reason: "Beralih ke mode panggilan suara respons cepat.",
            });
            clientWs.close();
          });
        })();
        return;
      }

      if (msg.type === "audio" && typeof msg.data === "string" && msg.data.length <= 262_144) {
        const audioData = msg.data;
        sessionPromise?.then(() => {
          if (closed || !session) return;
          try {
            session.sendRealtimeInput({
              audio: { data: audioData, mimeType: "audio/pcm;rate=16000" },
            });
          } catch {
            // Ignore transient send errors
          }
        });
        return;
      }

      if (msg.type === "text" && typeof msg.text === "string" && msg.text.trim()) {
        const textData = msg.text.trim().slice(0, 600);
        sessionPromise?.then(() => {
          if (closed || !session) return;
          try {
            session.sendRealtimeInput({ text: textData });
          } catch {
            // Ignore transient send errors
          }
        });
      }
    });
  });
}
