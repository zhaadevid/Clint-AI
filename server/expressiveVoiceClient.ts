import crypto from "crypto";

export type CallMood =
  | "auto"
  | "natural"
  | "ceria"
  | "ngambek"
  | "marah"
  | "lembut";

export type ResolvedMood = Exclude<CallMood, "auto">;

export type CallVoiceEngine =
  | "auto"
  | "voxcpm"
  | "indextts2"
  | "chatterbox"
  | "fast";

export interface ExpressiveEngineInfo {
  id: CallVoiceEngine;
  name: string;
  repo: string;
  available: boolean;
}

const DEFAULT_INDEXTTS_SPACE = "https://indexteam-indextts-2-demo.hf.space";
const DEFAULT_CHATTERBOX_SPACE = "https://resembleai-chatterbox.hf.space";

const MAX_GRADIO_AUDIO_BYTES = 10 * 1024 * 1024;

function isLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === "localhost" || lower === "127.0.0.1" || lower === "::1";
}

function normalizeUrl(raw: string | undefined, fallback = ""): string {
  const trimmed = (raw || "").trim() || fallback;
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    const isAllowed =
      parsed.protocol === "https:" ||
      (parsed.protocol === "http:" && isLoopbackHost(parsed.hostname));
    if (!isAllowed) {
      return fallback ? normalizeUrl(fallback) : "";
    }
    let clean = `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
    if (parsed.hostname === "huggingface.co" || parsed.hostname === "www.huggingface.co") {
      const m = parsed.pathname.match(/^\/spaces\/([a-zA-Z0-9._-]+)\/([a-zA-Z0-9._-]+)/);
      if (m) {
        const owner = m[1].toLowerCase().replace(/[._]/g, "-");
        const space = m[2].toLowerCase().replace(/[._]/g, "-");
        clean = `https://${owner}-${space}.hf.space`;
      }
    }
    return clean;
  } catch {
    return fallback ? normalizeUrl(fallback) : "";
  }
}

export function getExpressiveEngineCatalog(): ExpressiveEngineInfo[] {
  return [
    {
      id: "voxcpm",
      name: "VoxCPM 2",
      repo: "OpenBMB/VoxCPM",
      available: Boolean(
        process.env.VOXCPM_API_URL?.trim() || process.env.VOXCPM_API_KEY?.trim()
      ),
    },
    {
      id: "indextts2",
      name: "IndexTTS-2",
      repo: "index-tts/index-tts",
      available: true,
    },
    {
      id: "chatterbox",
      name: "Chatterbox",
      repo: "resemble-ai/chatterbox",
      available: true,
    },
    {
      id: "fast",
      name: "Neural Expressive",
      repo: "msedge-tts / gemini-tts",
      available: true,
    },
  ];
}

export function detectMoodFromText(text: string, requestedMood: CallMood): ResolvedMood {
  if (requestedMood !== "auto") return requestedMood;
  const lower = (text || "").toLowerCase();

  if (
    /\b(marah|kesal banget|sebel banget|nyebelin|keterlaluan|hentikan|berhenti|enggak mau tahu|jangan gitu|awas ya)\b/.test(
      lower
    )
  ) {
    return "marah";
  }

  if (
    /\b(hmph|hmm\.\.\.|ngambek|cuek|terserah|bodo amat|jahat|tega|lupa ya|suka-suka kamu|ya udah deh|serah kamu)\b/.test(
      lower
    )
  ) {
    return "ngambek";
  }

  if (
    /\b(wah|yeay|hore|seru|asyik|keren|mantap|hebat|seneng|senang|lucu|haha|hehe|semangat)\b/.test(
      lower
    )
  ) {
    return "ceria";
  }

  if (
    /\b(maaf|sabar|pelan|tenang|capek|lelah|sedih|semangat ya|jangan sedih|aku dengerin|santai aja|tidak apa-apa)\b/.test(
      lower
    )
  ) {
    return "lembut";
  }

  return "natural";
}

export function getMoodControlPrompt(mood: ResolvedMood, isAnime: boolean): string {
  const animeTag = isAnime ? "expressive anime character voice acting, " : "";
  switch (mood) {
    case "ngambek":
      return `${animeTag}slightly pouting, sulky, playful irritated tone with subtle sighs and expressive emotional inflection`;
    case "marah":
      return `${animeTag}frustrated, sharp, intense angry tone with firm crisp emphasis and heightened emotional energy`;
    case "ceria":
      return `${animeTag}bright, cheerful, upbeat joyful tone with warm smiling energy and lively intonation`;
    case "lembut":
      return `${animeTag}soft-spoken, tender, soothing affectionate tone with gentle airy breath and calm phrasing`;
    case "natural":
    default:
      return `${animeTag}natural, realistic human conversational tone with subtle pauses and lifelike emotion`;
  }
}

export function getMoodEdgeProsody(
  mood: ResolvedMood,
  isAnime: boolean
): { rateDelta: number; pitchDeltaHz: number } {
  const animePitch = isAnime ? 6 : 0;
  const animeRate = isAnime ? 4 : 0;

  switch (mood) {
    case "ngambek":
      return { rateDelta: -3 + animeRate, pitchDeltaHz: 4 + animePitch };
    case "marah":
      return { rateDelta: 7 + animeRate, pitchDeltaHz: -2 + animePitch };
    case "ceria":
      return { rateDelta: 6 + animeRate, pitchDeltaHz: 5 + animePitch };
    case "lembut":
      return { rateDelta: -5 + animeRate, pitchDeltaHz: -2 + animePitch };
    case "natural":
    default:
      return { rateDelta: animeRate, pitchDeltaHz: animePitch };
  }
}

function getGradioAuthHeaders(): Record<string, string> {
  const token = (process.env.HF_TOKEN || "").trim();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function callGradioSseAudio(params: {
  baseUrl: string;
  endpointCandidates: string[];
  data: unknown[];
  timeoutMs: number;
  signal?: AbortSignal;
}): Promise<{ buf: Buffer; mime: string }> {
  const headers = getGradioAuthHeaders();
  let lastError = "Gradio endpoint unavailable";

  for (const endpoint of params.endpointCandidates) {
    const cleanEp = endpoint.replace(/^\/+/, "");
    const postUrl = `${params.baseUrl}/gradio_api/call/${cleanEp}`;
    const timeoutSignal = AbortSignal.timeout(params.timeoutMs);
    const combinedSignal = params.signal
      ? AbortSignal.any([params.signal, timeoutSignal])
      : timeoutSignal;

    try {
      const initResp = await fetch(postUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({ data: params.data }),
        signal: combinedSignal,
      });

      if (!initResp.ok) {
        lastError = `HTTP ${initResp.status}`;
        continue;
      }

      const initJson = (await initResp.json()) as { event_id?: string };
      const eventId = initJson.event_id;
      if (!eventId) {
        lastError = "Missing event_id";
        continue;
      }

      const streamResp = await fetch(`${postUrl}/${encodeURIComponent(eventId)}`, {
        method: "GET",
        headers: headers.Authorization ? { Authorization: headers.Authorization } : undefined,
        signal: combinedSignal,
      });

      if (!streamResp.ok || !streamResp.body) {
        lastError = `Stream HTTP ${streamResp.status}`;
        continue;
      }

      const rawSse = await streamResp.text();
      const lines = rawSse.split(/\r?\n/);
      let eventType = "";
      let audioUrl = "";

      for (const line of lines) {
        if (line.startsWith("event:")) {
          eventType = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          const payloadStr = line.slice(5).trim();
          if (eventType === "complete") {
            try {
              const parsed = JSON.parse(payloadStr) as Array<
                string | { url?: string; path?: string }
              >;
              const first = parsed[0];
              if (typeof first === "string") {
                audioUrl = first;
              } else if (first && typeof first === "object") {
                audioUrl =
                  first.url ||
                  (first.path
                    ? `${params.baseUrl}/gradio_api/file=${encodeURIComponent(first.path)}`
                    : "");
              }
            } catch {
              // Ignore non-JSON complete frame
            }
          }
        }
      }

      if (!audioUrl) {
        lastError = "No audio URL in SSE response";
        continue;
      }

      const resolvedAudioUrl = /^https?:\/\//i.test(audioUrl)
        ? audioUrl
        : `${params.baseUrl}${audioUrl.startsWith("/") ? "" : "/"}${audioUrl}`;

      let parsedAudio: URL;
      let parsedBase: URL;
      try {
        parsedAudio = new URL(resolvedAudioUrl);
        parsedBase = new URL(params.baseUrl);
      } catch {
        lastError = "Invalid audio URL";
        continue;
      }

      if (
        parsedAudio.protocol !== "https:" &&
        !(parsedAudio.protocol === "http:" && isLoopbackHost(parsedAudio.hostname))
      ) {
        lastError = "Unsupported audio protocol";
        continue;
      }

      const sendAuth =
        Boolean(headers.Authorization) && parsedAudio.origin === parsedBase.origin;

      const audioResp = await fetch(parsedAudio.toString(), {
        headers: sendAuth ? { Authorization: headers.Authorization } : undefined,
        redirect: "error",
        signal: combinedSignal,
      });

      if (!audioResp.ok) {
        lastError = `Audio fetch HTTP ${audioResp.status}`;
        continue;
      }

      const contentLength = Number(audioResp.headers.get("content-length") || "0");
      if (Number.isFinite(contentLength) && contentLength > MAX_GRADIO_AUDIO_BYTES) {
        lastError = "Audio payload exceeds size limit";
        continue;
      }

      const arrBuf = await audioResp.arrayBuffer();
      if (arrBuf.byteLength > MAX_GRADIO_AUDIO_BYTES) {
        lastError = "Audio payload exceeds size limit";
        continue;
      }
      const buf = Buffer.from(arrBuf);
      if (buf.length < 256) {
        lastError = "Empty audio buffer";
        continue;
      }

      const mime = audioResp.headers.get("content-type") || "audio/wav";
      return { buf, mime };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (params.signal?.aborted) break;
    }
  }

  throw new Error(lastError);
}

// Emotion vectors for IndexTTS-2: [happy, angry, sad, afraid, disgusted, melancholic, surprised, calm]
function getIndexTtsEmotionVector(mood: ResolvedMood): number[] {
  switch (mood) {
    case "ceria":
      return [0.85, 0, 0, 0, 0, 0, 0.25, 0.15];
    case "marah":
      return [0, 0.9, 0, 0, 0.2, 0, 0.15, 0];
    case "ngambek":
      return [0, 0.38, 0.42, 0, 0.25, 0.3, 0, 0];
    case "lembut":
      return [0.15, 0, 0.1, 0, 0, 0.2, 0, 0.85];
    case "natural":
    default:
      return [0.2, 0, 0, 0, 0, 0, 0.05, 0.65];
  }
}

async function synthesizeWithCosyVoice(params: {
  baseUrl: string;
  text: string;
  mood: ResolvedMood;
  isAnime: boolean;
  signal?: AbortSignal;
}): Promise<{ buf: Buffer; mime: string; engineUsed: string }> {
  const instruct = getMoodControlPrompt(params.mood, params.isAnime);
  try {
    return {
      ...(await callGradioSseAudio({
        baseUrl: params.baseUrl,
        endpointCandidates: ["generate_audio", "predict"],
        data: [params.text, "Natural Instruct", instruct, 1.0],
        timeoutMs: 9500,
        signal: params.signal,
      })),
      engineUsed: "cosyvoice",
    };
  } catch {
    // Fallback to OpenAI-compatible or CosyVoice FastAPI endpoint if self-hosted
    const timeoutSignal = AbortSignal.timeout(9500);
    const combinedSignal = params.signal
      ? AbortSignal.any([params.signal, timeoutSignal])
      : timeoutSignal;
    const resp = await fetch(`${params.baseUrl}/inference_instruct`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tts_text: params.text,
        instruct_text: instruct,
      }),
      signal: combinedSignal,
    });
    if (!resp.ok) throw new Error(`CosyVoice HTTP ${resp.status}`);
    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.length < 256) throw new Error("Empty CosyVoice audio");
    return {
      buf,
      mime: resp.headers.get("content-type") || "audio/wav",
      engineUsed: "cosyvoice",
    };
  }
}

async function synthesizeWithFishSpeech(params: {
  baseUrl: string;
  text: string;
  mood: ResolvedMood;
  signal?: AbortSignal;
}): Promise<{ buf: Buffer; mime: string; engineUsed: string }> {
  const emotionPrefix =
    params.mood === "marah"
      ? "(angry) "
      : params.mood === "ngambek"
        ? "(sad) "
        : params.mood === "ceria"
          ? "(happy) "
          : params.mood === "lembut"
            ? "(calm) "
            : "";
  const decoratedText = `${emotionPrefix}${params.text}`;

  try {
    // Fish Speech OpenAudio REST endpoint (/v1/tts)
    const timeoutSignal = AbortSignal.timeout(9500);
    const combinedSignal = params.signal
      ? AbortSignal.any([params.signal, timeoutSignal])
      : timeoutSignal;
    const resp = await fetch(`${params.baseUrl}/v1/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: decoratedText,
        format: "wav",
        normalize: true,
      }),
      signal: combinedSignal,
    });
    if (resp.ok) {
      const buf = Buffer.from(await resp.arrayBuffer());
      if (buf.length >= 256) {
        return {
          buf,
          mime: resp.headers.get("content-type") || "audio/wav",
          engineUsed: "fishspeech",
        };
      }
    }
  } catch {
    // Fall through to Gradio endpoint if /v1/tts is unavailable
  }

  const audio = await callGradioSseAudio({
    baseUrl: params.baseUrl,
    endpointCandidates: ["inference_wrapper", "predict"],
    data: [decoratedText, "", null, "", 200, 0.7, 1.2, 0.7],
    timeoutMs: 9500,
    signal: params.signal,
  });
  return { ...audio, engineUsed: "fishspeech" };
}

export async function synthesizeWithGitHubExpressiveEngine(params: {
  engine: "auto" | "indextts2" | "chatterbox";
  text: string;
  mood: ResolvedMood;
  isAnime: boolean;
  signal?: AbortSignal;
}): Promise<{ buf: Buffer; mime: string; engineUsed: string }> {
  const cosyUrl = normalizeUrl(process.env.COSYVOICE_API_URL);
  const fishUrl = normalizeUrl(process.env.FISH_SPEECH_API_URL);

  if (params.engine === "auto") {
    if (fishUrl) {
      try {
        return await synthesizeWithFishSpeech({
          baseUrl: fishUrl,
          text: params.text,
          mood: params.mood,
          signal: params.signal,
        });
      } catch {
        // Fall through to next configured expressive server
      }
    }
    if (cosyUrl) {
      try {
        return await synthesizeWithCosyVoice({
          baseUrl: cosyUrl,
          text: params.text,
          mood: params.mood,
          isAnime: params.isAnime,
          signal: params.signal,
        });
      } catch {
        // Fall through
      }
    }
  }

  if (params.engine === "chatterbox") {
    const baseUrl = normalizeUrl(process.env.CHATTERBOX_API_URL, DEFAULT_CHATTERBOX_SPACE);
    const exaggeration =
      params.mood === "marah"
        ? 0.85
        : params.mood === "ngambek" || params.mood === "ceria" || params.isAnime
          ? 0.72
          : params.mood === "lembut"
            ? 0.35
            : 0.52;
    const cfgWeight = params.mood === "marah" ? 0.65 : 0.48;
    const hashSeed =
      parseInt(
        crypto.createHash("sha256").update(params.text).digest("hex").slice(0, 6),
        16
      ) % 10000;

    const audio = await callGradioSseAudio({
      baseUrl,
      endpointCandidates: ["generate_tts_audio", "predict"],
      data: [params.text, null, exaggeration, 0.8, hashSeed, cfgWeight],
      timeoutMs: 9500,
      signal: params.signal,
    });
    return { ...audio, engineUsed: "chatterbox" };
  }

  // IndexTTS-2 (index-tts/index-tts) or configured Fish Speech / CosyVoice fallback
  if (params.engine === "indextts2" && !process.env.INDEXTTS_API_URL?.trim()) {
    if (fishUrl) {
      try {
        return await synthesizeWithFishSpeech({
          baseUrl: fishUrl,
          text: params.text,
          mood: params.mood,
          signal: params.signal,
        });
      } catch {
        // Fall through to IndexTTS-2
      }
    }
    if (cosyUrl) {
      try {
        return await synthesizeWithCosyVoice({
          baseUrl: cosyUrl,
          text: params.text,
          mood: params.mood,
          isAnime: params.isAnime,
          signal: params.signal,
        });
      } catch {
        // Fall through to IndexTTS-2
      }
    }
  }

  const baseUrl = normalizeUrl(process.env.INDEXTTS_API_URL, DEFAULT_INDEXTTS_SPACE);
  const vec = getIndexTtsEmotionVector(params.mood);
  const emoText = getMoodControlPrompt(params.mood, params.isAnime);

  const audio = await callGradioSseAudio({
    baseUrl,
    endpointCandidates: ["gen_single", "predict"],
    data: [
      "Use emotion control method",
      null,
      params.text,
      null,
      0.7,
      ...vec,
      emoText,
      false,
      120,
      true,
      0.8,
      30,
      0.8,
      0.0,
      3,
      10.0,
      1500,
    ],
    timeoutMs: 9500,
    signal: params.signal,
  });
  return { ...audio, engineUsed: "indextts2" };
}
