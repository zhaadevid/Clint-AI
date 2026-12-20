import crypto from "crypto";
import fs from "fs";
import path from "path";
import type express from "express";

export type PluginId =
  | "google-drive"
  | "google-calendar"
  | "gmail"
  | "google-docs"
  | "google-sheets"
  | "youtube"
  | "google-forms"
  | "google-meet"
  | "google-maps"
  | "supabase"
  | "vercel";

export interface StoredPluginToken {
  accessToken: string;
  refreshToken?: string;
  accountLabel?: string;
  workspaceName?: string;
  authMethod: "oauth" | "token";
  connectedAt: string;
  expiresAt?: number;
}

export interface PendingOAuthState {
  provider: PluginId;
  nonceHash: string;
  codeVerifier?: string;
  ownerUid?: string;
  createdAt: number;
  expiresAt: number;
}

export interface McpSessionData {
  ownerUid?: string;
  updatedAt: number;
  tokens: Partial<Record<PluginId, StoredPluginToken>>;
}

export const STATE_COOKIE_NAME = "oauth_state_nonce";
export const SESSION_COOKIE_NAME = "mcp_session";
const STATE_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_PENDING_STATES = 2000;
const MAX_SESSIONS = 4000;

declare global {
  var __clintOAuthPendingStates: Map<string, PendingOAuthState> | undefined;
  var __clintMcpSessions: Map<string, McpSessionData> | undefined;
}

const MCP_SESSIONS_FILE = path.resolve("data/mcp_sessions.enc.json");

function getMcpSessionCipherKey(): Buffer {
  const seed =
    (process.env.BILLING_ENCRYPTION_SECRET || "").trim() ||
    (process.env.AUDIT_HASH_SALT || "").trim() ||
    (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim() ||
    "clint-mcp-session-local-fallback";
  return crypto.createHash("sha256").update(`mcp-sess:${seed}`).digest();
}

function loadPersistedMcpSessions(): Map<string, McpSessionData> {
  const map = new Map<string, McpSessionData>();
  try {
    if (!fs.existsSync(MCP_SESSIONS_FILE)) return map;
    const raw = JSON.parse(fs.readFileSync(MCP_SESSIONS_FILE, "utf-8")) as {
      v?: number;
      iv?: string;
      tag?: string;
      data?: string;
    };
    if (raw.v !== 1 || !raw.iv || !raw.tag || !raw.data) return map;
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      getMcpSessionCipherKey(),
      Buffer.from(raw.iv, "hex")
    );
    decipher.setAuthTag(Buffer.from(raw.tag, "hex"));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(raw.data, "hex")),
      decipher.final(),
    ]).toString("utf-8");
    const parsed = JSON.parse(plaintext) as Record<string, McpSessionData>;
    const now = Date.now();
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v === "object" && now - (v.updatedAt || 0) <= SESSION_TTL_MS) {
        map.set(k, v);
      }
    }
  } catch {
    // ignore corrupted or rotated-key session file
  }
  return map;
}

function persistMcpSessions(map: Map<string, McpSessionData>): void {
  try {
    fs.mkdirSync(path.dirname(MCP_SESSIONS_FILE), { recursive: true });
    const obj: Record<string, McpSessionData> = {};
    for (const [k, v] of map.entries()) {
      obj[k] = v;
    }
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv(
      "aes-256-gcm",
      getMcpSessionCipherKey(),
      iv
    );
    const enc = Buffer.concat([
      cipher.update(JSON.stringify(obj), "utf-8"),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    fs.writeFileSync(
      MCP_SESSIONS_FILE,
      JSON.stringify({
        v: 1,
        iv: iv.toString("hex"),
        tag: tag.toString("hex"),
        data: enc.toString("hex"),
      }),
      "utf-8"
    );
  } catch {
    // non-fatal if filesystem is read-only
  }
}

const pendingStates: Map<string, PendingOAuthState> =
  globalThis.__clintOAuthPendingStates ||
  (globalThis.__clintOAuthPendingStates = new Map());

const mcpSessions: Map<string, McpSessionData> =
  globalThis.__clintMcpSessions ||
  (globalThis.__clintMcpSessions = loadPersistedMcpSessions());

export function getAppUrl(): string {
  const raw =
    process.env["APP_URL"]?.trim() ||
    process.env["PUBLIC_APP_URL"]?.trim() ||
    "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

export function getOAuthRedirectUri(): string {
  const explicit = process.env["OAUTH_REDIRECT_URI"]?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  return "https://clintai.biz.id/auth/callback";
}

export function hashNonce(nonce: string): string {
  return crypto.createHash("sha256").update(nonce).digest("hex");
}

export function generateRandomToken(byteLength = 32): string {
  return crypto.randomBytes(byteLength).toString("hex");
}

export function createPkcePair(): {
  codeVerifier: string;
  codeChallenge: string;
} {
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto
    .createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");
  return { codeVerifier, codeChallenge };
}

function isRequestHttps(req?: express.Request): boolean {
  if (req) {
    const xfProto = String(req.headers["x-forwarded-proto"] || "")
      .split(",")[0]
      .trim()
      .toLowerCase();
    if (xfProto === "https") return true;
    if (req.secure) return true;
    const host = String(req.headers["x-forwarded-host"] || req.headers.host || "")
      .split(",")[0]
      .trim()
      .toLowerCase();
    if (host.startsWith("localhost") || host.startsWith("127.0.0.1")) {
      return false;
    }
    if (xfProto === "http") return false;
  }
  const appUrl = getAppUrl();
  if (appUrl.startsWith("https://")) return true;
  return process.env.NODE_ENV === "production";
}

export function getStateCookieOptions(req?: express.Request): express.CookieOptions {
  const isHttps = isRequestHttps(req);
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? "none" : "lax",
    path: "/auth/callback",
    maxAge: STATE_TTL_MS,
  };
}

export function getSessionCookieOptions(req?: express.Request): express.CookieOptions {
  const isHttps = isRequestHttps(req);
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? "none" : "lax",
    path: "/",
    maxAge: SESSION_TTL_MS,
  };
}

function extractHostValue(raw: string | string[] | undefined): string {
  const first = (Array.isArray(raw) ? raw[0] : raw || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  return first;
}

function stripPortFromHost(hostValue: string): string {
  if (!hostValue) return "";
  if (hostValue.startsWith("[")) {
    const end = hostValue.indexOf("]");
    return end > 0 ? hostValue.slice(0, end + 1) : hostValue;
  }
  return hostValue.split(":")[0].trim().replace(/\.+$/, "");
}

function getPreviewHostNameForOrigin(): string {
  const raw = (
    process.env["PROJECT_PREVIEW_URL"] ||
    process.env["PROJECT_PREVIEW_HOST"] ||
    ""
  ).trim();
  if (!raw) return "";
  try {
    return new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)
      .hostname.toLowerCase()
      .replace(/\.+$/, "");
  } catch {
    return "";
  }
}

export function isAllowedRequestOrigin(req: express.Request): boolean {
  const previewHost = getPreviewHostNameForOrigin();
  const originHeader = req.headers.origin;
  if (!originHeader || typeof originHeader !== "string") {
    // Allow direct same-origin programmatic fetches only when Sec-Fetch-Site is same-origin
    const fetchSite = String(req.headers["sec-fetch-site"] || "").toLowerCase();
    return fetchSite === "same-origin";
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(originHeader);
  } catch {
    return false;
  }

  const parsedOrigin = parsedUrl.origin;
  const originHost = parsedUrl.host.toLowerCase();
  const originHostname = parsedUrl.hostname.toLowerCase().replace(/\.+$/, "");

  if (previewHost && (originHostname === previewHost || originHostname.endsWith(`.${previewHost}`))) {
    return false;
  }

  const forwardedHost = extractHostValue(req.headers["x-forwarded-host"]);
  const directHost = extractHostValue(req.headers.host);
  const forwardedHostname = stripPortFromHost(forwardedHost);
  const directHostname = stripPortFromHost(directHost);

  if (
    (forwardedHost && originHost === forwardedHost) ||
    (directHost && originHost === directHost) ||
    (forwardedHostname && originHostname === forwardedHostname) ||
    (directHostname && originHostname === directHostname)
  ) {
    return true;
  }

  const allowedOrigins = new Set<string>([
    "https://clintai.biz.id",
    "https://www.clintai.biz.id",
  ]);
  try {
    allowedOrigins.add(new URL(getAppUrl()).origin);
  } catch {
    // ignore malformed env
  }
  if (process.env["APP_URL"]?.trim()) {
    try {
      allowedOrigins.add(new URL(process.env["APP_URL"].trim()).origin);
    } catch {
      // ignore
    }
  }
  if (process.env["PUBLIC_APP_URL"]?.trim()) {
    try {
      allowedOrigins.add(new URL(process.env["PUBLIC_APP_URL"].trim()).origin);
    } catch {
      // ignore
    }
  }
  if (process.env.NODE_ENV !== "production") {
    allowedOrigins.add("http://localhost:3000");
    allowedOrigins.add("http://127.0.0.1:3000");
  }

  return allowedOrigins.has(parsedOrigin);
}

function sweepExpiredStates(now = Date.now()) {
  for (const [key, value] of pendingStates.entries()) {
    if (value.expiresAt <= now) {
      pendingStates.delete(key);
    }
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldest = pendingStates.keys().next().value;
    if (!oldest) break;
    pendingStates.delete(oldest);
  }
}

export function createOAuthState(
  provider: PluginId,
  usePkce = false,
  ownerUid?: string
): {
  state: string;
  nonce: string;
  codeChallenge?: string;
} {
  sweepExpiredStates();
  const state = generateRandomToken(32);
  const nonce = generateRandomToken(32);
  const pkce = usePkce ? createPkcePair() : null;
  const now = Date.now();
  const cleanOwnerUid = (ownerUid || "").trim() || undefined;

  pendingStates.set(state, {
    provider,
    nonceHash: hashNonce(nonce),
    codeVerifier: pkce?.codeVerifier,
    ownerUid: cleanOwnerUid,
    createdAt: now,
    expiresAt: now + STATE_TTL_MS,
  });

  return {
    state,
    nonce,
    codeChallenge: pkce?.codeChallenge,
  };
}

export function consumeOAuthState(
  state: string | undefined,
  nonceCookie: string | undefined
): PendingOAuthState | null {
  if (!state || !nonceCookie) return null;
  const entry = pendingStates.get(state);
  pendingStates.delete(state);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) return null;

  const expectedHash = hashNonce(nonceCookie);
  const bufA = Buffer.from(entry.nonceHash, "utf8");
  const bufB = Buffer.from(expectedHash, "utf8");
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return null;
  }
  return entry;
}

function sweepExpiredSessions(now = Date.now()) {
  for (const [key, session] of mcpSessions.entries()) {
    if (now - session.updatedAt > SESSION_TTL_MS) {
      mcpSessions.delete(key);
    }
  }
  while (mcpSessions.size >= MAX_SESSIONS) {
    const oldest = mcpSessions.keys().next().value;
    if (!oldest) break;
    mcpSessions.delete(oldest);
  }
}

export function readMcpSessionId(req: express.Request): string | undefined {
  const cookies = (req as express.Request & { cookies?: Record<string, unknown> })
    .cookies;
  const raw = cookies?.[SESSION_COOKIE_NAME];
  if (typeof raw === "string" && raw.trim()) return raw.trim();
  const cookieHeader = req.headers?.cookie;
  if (typeof cookieHeader === "string" && cookieHeader) {
    for (const part of cookieHeader.split(";")) {
      const idx = part.indexOf("=");
      if (idx <= 0) continue;
      const k = part.slice(0, idx).trim();
      if (k === SESSION_COOKIE_NAME) {
        const val = decodeURIComponent(part.slice(idx + 1).trim());
        if (val) return val;
      }
    }
  }
  return undefined;
}

function buildScopedSessionKey(sid: string, ownerUid?: string): string {
  const cleanUid = (ownerUid || "").trim();
  return cleanUid ? `${sid}::${cleanUid}` : sid;
}

export function getSessionTokens(
  req: express.Request,
  ownerUid?: string
): Partial<Record<PluginId, StoredPluginToken>> {
  const sid = readMcpSessionId(req);
  if (!sid) return {};
  const scopedKey = buildScopedSessionKey(sid, ownerUid);
  const session = mcpSessions.get(scopedKey);
  if (!session) return {};
  const cleanUid = (ownerUid || "").trim();
  if (cleanUid && session.ownerUid && session.ownerUid !== cleanUid) {
    return {};
  }
  session.updatedAt = Date.now();
  return session.tokens;
}

export function saveSessionPluginToken(
  req: express.Request,
  res: express.Response,
  pluginId: PluginId,
  tokenData: StoredPluginToken,
  ownerUid?: string
): string {
  sweepExpiredSessions();
  let sid = readMcpSessionId(req);
  const cleanUid = (ownerUid || "").trim() || undefined;
  if (!sid) {
    sid = generateRandomToken(32);
  }
  const scopedKey = buildScopedSessionKey(sid, cleanUid);
  if (!mcpSessions.has(scopedKey)) {
    mcpSessions.set(scopedKey, {
      ownerUid: cleanUid,
      updatedAt: Date.now(),
      tokens: {},
    });
  }
  const session = mcpSessions.get(scopedKey)!;
  session.ownerUid = cleanUid;
  session.updatedAt = Date.now();
  session.tokens[pluginId] = tokenData;
  persistMcpSessions(mcpSessions);
  res.cookie(SESSION_COOKIE_NAME, sid, getSessionCookieOptions(req));
  return sid;
}

export function removeSessionPluginToken(
  req: express.Request,
  res: express.Response,
  pluginId: PluginId,
  ownerUid?: string
) {
  const sid = readMcpSessionId(req);
  if (!sid) return;
  const scopedKey = buildScopedSessionKey(sid, ownerUid);
  const session = mcpSessions.get(scopedKey);
  if (!session) return;
  delete session.tokens[pluginId];
  session.updatedAt = Date.now();
  persistMcpSessions(mcpSessions);
  res.cookie(SESSION_COOKIE_NAME, sid, getSessionCookieOptions(req));
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderOAuthCallbackHtml(
  success: boolean,
  provider?: string,
  errorMessage?: string
): string {
  const safeProvider = (provider || "").trim();
  const redirectPath = success
    ? `/?oauth_connected=${encodeURIComponent(safeProvider)}`
    : `/?oauth_provider=${encodeURIComponent(safeProvider)}&oauth_error=${encodeURIComponent(
        errorMessage || "Otorisasi dibatalkan atau gagal diproses."
      )}`;
  const safeTitle = success
    ? "Menghubungkan ke Clint AI..."
    : "Mengembalikan ke Clint AI...";
  const payload = JSON.stringify({
    type: success ? "OAUTH_AUTH_SUCCESS" : "OAUTH_AUTH_ERROR",
    provider: safeProvider,
    ...(errorMessage ? { error: errorMessage } : {}),
  }).replace(/</g, "\\u003c");
  const safeRedirectLiteral = JSON.stringify(redirectPath).replace(/</g, "\\u003c");

  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<meta http-equiv="refresh" content="0;url=${escapeHtml(redirectPath)}" />
<title>${safeTitle}</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; font-family: system-ui, -apple-system, sans-serif; background: #faf9f5; color: #6e6b63; font-size: 13.5px; }
  @media (prefers-color-scheme: dark) { body { background: #1f1e1c; color: #a7a49c; } }
</style>
</head>
<body>
  <script>
    (function() {
      var hasOpener = false;
      try {
        if (window.opener && !window.opener.closed) {
          hasOpener = true;
          window.opener.postMessage(${payload}, window.location.origin);
          window.close();
        }
      } catch (e) {}
      if (!hasOpener) {
        window.location.replace(${safeRedirectLiteral});
      } else {
        setTimeout(function() {
          if (!window.closed) {
            window.location.replace(${safeRedirectLiteral});
          }
        }, 400);
      }
    })();
  </script>
  <span>${safeTitle}</span>
</body>
</html>`;
}
