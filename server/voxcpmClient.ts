import crypto from "crypto";

const DEFAULT_VOXCPM_URL = "https://openbmb-voxcpm-demo.hf.space";
const MAX_CLONE_BASE64_LEN = 4_500_000;
const MIN_CLONE_BYTES = 512;
const MAX_CLONE_BYTES = 3_400_000;
const MAX_AUDIO_DOWNLOAD_BYTES = 10_000_000;
const MAX_STORED_CLONES = 16;
const CLONE_TTL_MS = 30 * 60 * 1000;
const MAX_VOICE_ANCHORS = 24;
const ANCHOR_TTL_MS = 20 * 60 * 1000;
const MIN_ANCHOR_TEXT_CHARS = 28;
const COOLDOWN_MS = 45_000;

const SAFE_GRADIO_PATH_RE = /^\/[a-zA-Z0-9._/=-]{1,512}$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ALLOWED_AUDIO_MIMES = new Map<string, string>([
  ["audio/wav", "wav"],
  ["audio/x-wav", "wav"],
  ["audio/wave", "wav"],
  ["audio/mpeg", "mp3"],
  ["audio/mp3", "mp3"],
  ["audio/webm", "webm"],
  ["audio/ogg", "ogg"],
  ["audio/mp4", "m4a"],
  ["audio/x-m4a", "m4a"],
  ["audio/m4a", "m4a"],
  ["audio/flac", "flac"],
]);

interface StoredClone {
  id: string;
  ownerUid?: string;
  name: string;
  remotePath: string;
  mimeType: string;
  transcript: string;
  createdAt: number;
}

interface VoiceAnchor {
  remotePath: string;
  updatedAt: number;
}

export interface VoxCpmConfig {
  enabled: boolean;
  baseUrl: string;
  token: string;
  isDefault: boolean;
}

export interface VoxCpmSynthesisResult {
  buf: Buffer;
  mime: string;
  remotePath: string;
}

const cloneStore = new Map<string, StoredClone>();
const voiceAnchorCache = new Map<string, VoiceAnchor>();
const anchorInFlight = new Map<string, Promise<void>>();
let voxcpmCooldownUntil = 0;

function pruneStores() {
  const now = Date.now();
  for (const [id, entry] of cloneStore.entries()) {
    if (now - entry.createdAt > CLONE_TTL_MS) {
      cloneStore.delete(id);
    }
  }
  for (const [key, anchor] of voiceAnchorCache.entries()) {
    if (now - anchor.updatedAt > ANCHOR_TTL_MS) {
      voiceAnchorCache.delete(key);
    }
  }
}

export function getVoxCpmConfig(): VoxCpmConfig {
  const raw = process.env.VOXCPM_API_URL?.trim() || "";
  if (raw === "off" || raw === "disabled" || raw === "false") {
    return { enabled: false, baseUrl: "", token: "", isDefault: false };
  }

  const candidate = raw || DEFAULT_VOXCPM_URL;
  try {
    const parsed = new URL(candidate);
    const isLocalHttp =
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
    if (parsed.protocol !== "https:" && !isLocalHttp) {
      return { enabled: false, baseUrl: "", token: "", isDefault: false };
    }
    // Convert https://huggingface.co/spaces/<owner>/<space> page URLs to their runtime .hf.space host
    let normalizedUrl = `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
    if (
      parsed.hostname === "huggingface.co" ||
      parsed.hostname === "www.huggingface.co"
    ) {
      const spaceMatch = parsed.pathname.match(/^\/spaces\/([a-zA-Z0-9._-]+)\/([a-zA-Z0-9._-]+)/);
      if (spaceMatch) {
        const owner = spaceMatch[1].toLowerCase().replace(/[._]/g, "-");
        const space = spaceMatch[2].toLowerCase().replace(/[._]/g, "-");
        normalizedUrl = `https://${owner}-${space}.hf.space`;
      }
    }
    const baseUrl = normalizedUrl;
    const token =
      process.env.VOXCPM_API_KEY?.trim() || process.env.HF_TOKEN?.trim() || "";
    return {
      enabled: true,
      baseUrl,
      token,
      isDefault: !raw,
    };
  } catch {
    return { enabled: false, baseUrl: "", token: "", isDefault: false };
  }
}

export function isVoxCpmEnabled(): boolean {
  return getVoxCpmConfig().enabled;
}

function buildHeaders(token: string, extra?: Record<string, string>): Record<string, string> {
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

function isSafeGradioPath(value: unknown): value is string {
  if (typeof value !== "string") return false;
  if (!SAFE_GRADIO_PATH_RE.test(value)) return false;
  if (value.includes("..") || value.includes("\\")) return false;
  return true;
}

function inferAudioMime(remotePath: string, contentType: string | null): string {
  const cleanCt = (contentType || "").split(";")[0].trim().toLowerCase();
  if (cleanCt.startsWith("audio/")) {
    return cleanCt;
  }
  const lower = remotePath.toLowerCase();
  if (lower.endsWith(".wav")) return "audio/wav";
  if (lower.endsWith(".ogg")) return "audio/ogg";
  if (lower.endsWith(".m4a") || lower.endsWith(".mp4")) return "audio/mp4";
  if (lower.endsWith(".flac")) return "audio/flac";
  return "audio/mpeg";
}

function combineSignals(timeoutMs: number, external?: AbortSignal): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("VOXCPM_TIMEOUT")), timeoutMs);
  const onAbort = () => controller.abort(external?.reason);
  if (external) {
    if (external.aborted) {
      controller.abort(external.reason);
    } else {
      external.addEventListener("abort", onAbort, { once: true });
    }
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      if (external) external.removeEventListener("abort", onAbort);
    },
  };
}

function shouldTriggerCooldown(statusOrMsg: string | number): boolean {
  if (statusOrMsg === 429 || statusOrMsg === 503 || statusOrMsg === 504) return true;
  if (typeof statusOrMsg === "string") {
    return /quota|rate.?limit|exceeded|too many|sleep|paused|overload|queue is full|backend is busy|wait for your turn/i.test(
      statusOrMsg
    );
  }
  return false;
}

async function callGradioEndpoint(
  cfg: VoxCpmConfig,
  endpointName: string,
  data: unknown[],
  signal: AbortSignal
): Promise<unknown[]> {
  const postRes = await fetch(`${cfg.baseUrl}/gradio_api/call/${endpointName}`, {
    method: "POST",
    headers: buildHeaders(cfg.token, { "Content-Type": "application/json" }),
    body: JSON.stringify({ data }),
    signal,
    redirect: "manual",
  });

  if (!postRes.ok) {
    if (shouldTriggerCooldown(postRes.status)) {
      voxcpmCooldownUntil = Date.now() + COOLDOWN_MS;
    }
    throw new Error(`VOXCPM_POST_${postRes.status}`);
  }

  const postJson = (await postRes.json()) as { event_id?: unknown };
  const eventId = typeof postJson.event_id === "string" ? postJson.event_id.trim() : "";
  if (!eventId || !/^[a-zA-Z0-9_-]{4,120}$/.test(eventId)) {
    throw new Error("VOXCPM_INVALID_EVENT_ID");
  }

  const sseRes = await fetch(
    `${cfg.baseUrl}/gradio_api/call/${endpointName}/${encodeURIComponent(eventId)}`,
    {
      method: "GET",
      headers: buildHeaders(cfg.token, { Accept: "text/event-stream" }),
      signal,
      redirect: "manual",
    }
  );

  if (!sseRes.ok) {
    if (shouldTriggerCooldown(sseRes.status)) {
      voxcpmCooldownUntil = Date.now() + COOLDOWN_MS;
    }
    throw new Error(`VOXCPM_SSE_${sseRes.status}`);
  }

  let lastError = "";
  const parseBlock = (block: string): unknown[] | null => {
    const lines = block.split(/\r?\n/);
    let eventType = "";
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith("event:")) {
        eventType = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }
    const rawData = dataLines.join("\n").trim();
    if (eventType === "complete" && rawData) {
      const parsed = JSON.parse(rawData) as unknown;
      if (Array.isArray(parsed)) {
        return parsed;
      }
      throw new Error("VOXCPM_BAD_PAYLOAD");
    }
    if (eventType === "error") {
      lastError = rawData || "Upstream error";
      if (shouldTriggerCooldown(lastError)) {
        voxcpmCooldownUntil = Date.now() + COOLDOWN_MS;
      }
      throw new Error(`VOXCPM_REMOTE_ERROR:${lastError.slice(0, 120)}`);
    }
    return null;
  };

  if (sseRes.body) {
    const reader = sseRes.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (value) {
          buffer += decoder.decode(value, { stream: !done });
        }
        const parts = buffer.split(/\r?\n\r?\n/);
        buffer = done ? "" : parts.pop() || "";
        for (const block of parts) {
          if (!block.trim()) continue;
          const completed = parseBlock(block);
          if (completed) {
            reader.cancel().catch(() => undefined);
            return completed;
          }
        }
        if (done) break;
      }
    } finally {
      reader.releaseLock();
    }
  } else {
    const sseText = await sseRes.text();
    for (const block of sseText.split(/\r?\n\r?\n/)) {
      if (!block.trim()) continue;
      const completed = parseBlock(block);
      if (completed) return completed;
    }
  }

  throw new Error(lastError ? `VOXCPM_REMOTE_ERROR:${lastError.slice(0, 120)}` : "VOXCPM_NO_RESULT");
}

async function downloadGradioAudio(
  cfg: VoxCpmConfig,
  remotePath: string,
  signal: AbortSignal
): Promise<{ buf: Buffer; mime: string }> {
  const fileUrl = `${cfg.baseUrl}/gradio_api/file=${encodeURI(remotePath)}`;
  const res = await fetch(fileUrl, {
    method: "GET",
    headers: buildHeaders(cfg.token),
    signal,
    redirect: "manual",
  });

  let finalRes = res;
  if (res.status >= 300 && res.status < 400) {
    const location = res.headers.get("location");
    if (!location) throw new Error("VOXCPM_BAD_REDIRECT");
    const target = new URL(location, cfg.baseUrl);
    const allowedOrigin = new URL(cfg.baseUrl).origin;
    if (target.origin !== allowedOrigin) {
      throw new Error("VOXCPM_CROSS_ORIGIN_REDIRECT");
    }
    finalRes = await fetch(target.toString(), {
      method: "GET",
      headers: buildHeaders(cfg.token),
      signal,
      redirect: "error",
    });
  }

  if (!finalRes.ok) {
    throw new Error(`VOXCPM_FILE_${finalRes.status}`);
  }

  const contentLen = Number(finalRes.headers.get("content-length") || "0");
  if (contentLen > MAX_AUDIO_DOWNLOAD_BYTES) {
    throw new Error("VOXCPM_FILE_TOO_LARGE");
  }

  const arrBuf = await finalRes.arrayBuffer();
  if (arrBuf.byteLength < 256 || arrBuf.byteLength > MAX_AUDIO_DOWNLOAD_BYTES) {
    throw new Error("VOXCPM_FILE_INVALID_SIZE");
  }

  return {
    buf: Buffer.from(arrBuf),
    mime: inferAudioMime(remotePath, finalRes.headers.get("content-type")),
  };
}

export async function uploadVoxCpmReference(params: {
  audioBase64: string;
  mimeType: string;
  fileName?: string;
  runAsr?: boolean;
  ownerUid?: string;
}): Promise<{ cloneId: string; name: string; transcript: string }> {
  pruneStores();
  const cfg = getVoxCpmConfig();
  if (!cfg.enabled) {
    throw new Error("VOXCPM_DISABLED");
  }

  if (
    typeof params.audioBase64 !== "string" ||
    params.audioBase64.length < 64 ||
    params.audioBase64.length > MAX_CLONE_BASE64_LEN
  ) {
    throw new Error("INVALID_AUDIO_SIZE");
  }

  const cleanMime = (params.mimeType || "").split(";")[0].trim().toLowerCase();
  const ext = ALLOWED_AUDIO_MIMES.get(cleanMime);
  if (!ext) {
    throw new Error("UNSUPPORTED_AUDIO_TYPE");
  }

  const normalizedB64 = params.audioBase64.replace(/\s+/g, "");
  const audioBuf = Buffer.from(normalizedB64, "base64");
  if (audioBuf.byteLength < MIN_CLONE_BYTES || audioBuf.byteLength > MAX_CLONE_BYTES) {
    throw new Error("INVALID_AUDIO_SIZE");
  }

  const rawBaseName = (params.fileName || "Suara Kloning").split(/[/\\]/).pop() || "Suara Kloning";
  const safeLabel = rawBaseName
    .replace(/\.[^.]+$/, "")
    .replace(/[^\p{L}\p{N}\s_-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 36) || "Suara Kloning";

  const { signal, cleanup } = combineSignals(25_000);
  try {
    const form = new FormData();
    const uploadBytes = new Uint8Array(audioBuf);
    form.append("files", new Blob([uploadBytes], { type: cleanMime }), `reference.${ext}`);

    const uploadRes = await fetch(`${cfg.baseUrl}/gradio_api/upload`, {
      method: "POST",
      headers: buildHeaders(cfg.token),
      body: form,
      signal,
      redirect: "manual",
    });

    if (!uploadRes.ok) {
      if (shouldTriggerCooldown(uploadRes.status)) {
        voxcpmCooldownUntil = Date.now() + COOLDOWN_MS;
      }
      throw new Error(`VOXCPM_UPLOAD_${uploadRes.status}`);
    }

    const uploaded = (await uploadRes.json()) as unknown;
    const remotePath = Array.isArray(uploaded) ? uploaded[0] : null;
    if (!isSafeGradioPath(remotePath)) {
      throw new Error("VOXCPM_UPLOAD_BAD_PATH");
    }

    let transcript = "";
    if (params.runAsr !== false) {
      const asrTimeout = combineSignals(10_000, signal);
      try {
        const asrOut = await callGradioEndpoint(
          cfg,
          "_run_asr_if_needed",
          [true, { path: remotePath, meta: { _type: "gradio.FileData" } }],
          asrTimeout.signal
        );
        const asrFirst = asrOut[0];
        const rawTranscript =
          typeof asrFirst === "string"
            ? asrFirst
            : asrFirst &&
                typeof asrFirst === "object" &&
                typeof (asrFirst as { value?: unknown }).value === "string"
              ? (asrFirst as { value: string }).value
              : "";
        if (rawTranscript) {
          transcript = rawTranscript.replace(/\s+/g, " ").trim().slice(0, 400);
        }
      } catch {
        // ASR is optional; user can still type or skip prompt text
      } finally {
        asrTimeout.cleanup();
      }
    }

    if (cloneStore.size >= MAX_STORED_CLONES) {
      const oldest = cloneStore.keys().next().value;
      if (oldest) cloneStore.delete(oldest);
    }

    const cloneId = crypto.randomUUID();
    const cleanOwnerUid = (params.ownerUid || "").trim() || undefined;
    cloneStore.set(cloneId, {
      id: cloneId,
      ownerUid: cleanOwnerUid,
      name: safeLabel,
      remotePath,
      mimeType: cleanMime,
      transcript,
      createdAt: Date.now(),
    });

    return { cloneId, name: safeLabel, transcript };
  } finally {
    cleanup();
  }
}

export function getStoredClone(cloneId: string, ownerUid?: string): StoredClone | null {
  pruneStores();
  if (!UUID_RE.test(cloneId)) return null;
  const entry = cloneStore.get(cloneId) || null;
  if (!entry) return null;
  const cleanUid = (ownerUid || "").trim();
  if (entry.ownerUid && entry.ownerUid !== cleanUid) {
    return null;
  }
  return entry;
}

export function deleteStoredClone(cloneId: string, ownerUid?: string): boolean {
  if (!UUID_RE.test(cloneId)) return false;
  const entry = cloneStore.get(cloneId);
  if (!entry) return false;
  const cleanUid = (ownerUid || "").trim();
  if (entry.ownerUid && entry.ownerUid !== cleanUid) {
    return false;
  }
  return cloneStore.delete(cloneId);
}

function setVoiceAnchor(anchorKey: string, remotePath: string) {
  if (voiceAnchorCache.size >= MAX_VOICE_ANCHORS && !voiceAnchorCache.has(anchorKey)) {
    const oldest = voiceAnchorCache.keys().next().value;
    if (oldest) voiceAnchorCache.delete(oldest);
  }
  voiceAnchorCache.set(anchorKey, { remotePath, updatedAt: Date.now() });
}

function sanitizeControlInstruction(raw: string): string {
  // Upstream wraps control_instruction as `(${control})${text}` — strip parentheses so tags stay balanced
  return (raw || "")
    .replace(/[()[\]{}]/g, " ")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 360);
}

async function waitForInFlightAnchor(anchorKey: string, signal?: AbortSignal): Promise<void> {
  const pending = anchorInFlight.get(anchorKey);
  if (!pending) return;
  if (!signal) {
    await pending.catch(() => undefined);
    return;
  }
  if (signal.aborted) {
    throw signal.reason || new Error("VOXCPM_ABORTED");
  }
  await new Promise<void>((resolve, reject) => {
    const onAbort = () => reject(signal.reason || new Error("VOXCPM_ABORTED"));
    signal.addEventListener("abort", onAbort, { once: true });
    pending
      .catch(() => undefined)
      .finally(() => {
        signal.removeEventListener("abort", onAbort);
        resolve();
      });
  });
}

export async function synthesizeWithVoxCpm(params: {
  text: string;
  controlInstruction: string;
  anchorControlInstruction?: string;
  cloneId?: string;
  ownerUid?: string;
  promptText?: string;
  usePromptText?: boolean;
  cfgValue?: number;
  denoise?: boolean;
  anchorKey?: string;
  timeoutMs?: number;
  force?: boolean;
  signal?: AbortSignal;
}): Promise<VoxCpmSynthesisResult> {
  pruneStores();
  const cfg = getVoxCpmConfig();
  if (!cfg.enabled) {
    throw new Error("VOXCPM_DISABLED");
  }
  if (!params.force && Date.now() < voxcpmCooldownUntil) {
    throw new Error("VOXCPM_COOLDOWN");
  }

  const cfgValue =
    typeof params.cfgValue === "number" && Number.isFinite(params.cfgValue)
      ? Math.min(3.0, Math.max(1.0, Math.round(params.cfgValue * 10) / 10))
      : 2.0;

  let refPath: string | null = null;
  let usedAnchorKey = "";
  let usePromptText = false;
  let promptText = "";
  let resolveAnchorLock: () => void = () => undefined;
  let lockedAnchorKey = "";

  if (params.cloneId) {
    const stored = getStoredClone(params.cloneId, params.ownerUid);
    if (!stored) {
      throw new Error("CLONE_EXPIRED");
    }
    refPath = stored.remotePath;
    promptText = (params.promptText ?? stored.transcript ?? "").trim().slice(0, 400);
    usePromptText = Boolean(params.usePromptText && promptText.length > 0);
  } else if (params.anchorKey) {
    while (!voiceAnchorCache.has(params.anchorKey) && anchorInFlight.has(params.anchorKey)) {
      await waitForInFlightAnchor(params.anchorKey, params.signal);
    }
    const anchor = voiceAnchorCache.get(params.anchorKey);
    if (anchor) {
      refPath = anchor.remotePath;
      usedAnchorKey = params.anchorKey;
    } else if (params.text.trim().length >= MIN_ANCHOR_TEXT_CHARS) {
      lockedAnchorKey = params.anchorKey;
      const lockPromise = new Promise<void>((resolve) => {
        resolveAnchorLock = resolve;
      });
      anchorInFlight.set(lockedAnchorKey, lockPromise);
    }
  }

  const fullControl = sanitizeControlInstruction(params.controlInstruction);
  const anchorControl = sanitizeControlInstruction(params.anchorControlInstruction || "");

  const runOnce = async (referenceRemotePath: string | null): Promise<VoxCpmSynthesisResult> => {
    const defaultTimeout = cfg.isDefault ? 14_000 : 24_000;
    const { signal, cleanup } = combineSignals(params.timeoutMs ?? defaultTimeout, params.signal);
    try {
      const refPayload = referenceRemotePath
        ? { path: referenceRemotePath, meta: { _type: "gradio.FileData" } }
        : null;
      // When reusing a cached voice anchor or a user clone, keep control_instruction focused on
      // delivery/pace so Controllable Cloning preserves timbre instead of fighting a full identity prompt.
      const effectiveControl = usePromptText
        ? ""
        : referenceRemotePath
          ? anchorControl
          : fullControl;
      // ZipEnhancer denoising targets user-uploaded noisy recordings; skip on clean generated anchors
      // to avoid unnecessary resampling and vocal softening.
      const shouldDenoise = Boolean(params.cloneId && referenceRemotePath && params.denoise);

      const result = await callGradioEndpoint(
        cfg,
        "generate",
        [
          params.text,
          effectiveControl,
          refPayload,
          usePromptText,
          usePromptText ? promptText : "",
          cfgValue,
          false,
          shouldDenoise,
        ],
        signal
      );

      const first = result[0] as { path?: unknown } | null | undefined;
      const remotePath = first?.path;
      if (!isSafeGradioPath(remotePath)) {
        throw new Error("VOXCPM_EMPTY_AUDIO");
      }

      const { buf, mime } = await downloadGradioAudio(cfg, remotePath, signal);
      voxcpmCooldownUntil = 0;

      if (
        !params.cloneId &&
        params.anchorKey &&
        !referenceRemotePath &&
        params.text.trim().length >= MIN_ANCHOR_TEXT_CHARS
      ) {
        setVoiceAnchor(params.anchorKey, remotePath);
      }
      return { buf, mime, remotePath };
    } catch (err) {
      if (
        cfg.isDefault &&
        !params.force &&
        !params.signal?.aborted &&
        signal.aborted
      ) {
        voxcpmCooldownUntil = Date.now() + 30_000;
      }
      throw err;
    } finally {
      cleanup();
    }
  };

  try {
    return await runOnce(refPath);
  } catch (err) {
    // If a cached temporary voice anchor expired upstream, drop it and synthesize fresh once
    if (usedAnchorKey && !params.signal?.aborted) {
      voiceAnchorCache.delete(usedAnchorKey);
      return await runOnce(null);
    }
    throw err;
  } finally {
    if (lockedAnchorKey) {
      anchorInFlight.delete(lockedAnchorKey);
      resolveAnchorLock();
    }
  }
}
