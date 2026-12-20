import crypto from "crypto";
import type express from "express";

export type PluginId =
  | "google-drive"
  | "google-calendar"
  | "gmail"
  | "supabase"
  | "vercel"
  | "canva"
  | "figma";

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

const pendingStates: Map<string, PendingOAuthState> =
  globalThis.__clintOAuthPendingStates ||
  (globalThis.__clintOAuthPendingStates = new Map());

const mcpSessions: Map<string, McpSessionData> =
  globalThis.__clintMcpSessions || (globalThis.__clintMcpSessions = new Map());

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

function getCookieDomainSecurity(): boolean {
  const appUrl = getAppUrl();
  if (appUrl.startsWith("https://")) return true;
  return process.env.NODE_ENV === "production";
}

export function getStateCookieOptions(): express.CookieOptions {
  const isHttps = getCookieDomainSecurity();
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? "none" : "lax",
    path: "/auth/callback",
    maxAge: STATE_TTL_MS,
  };
}

export function getSessionCookieOptions(): express.CookieOptions {
  const isHttps = getCookieDomainSecurity();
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
  return typeof raw === "string" && raw.trim() ? raw.trim() : undefined;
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
  res.cookie(SESSION_COOKIE_NAME, sid, getSessionCookieOptions());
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
  res.cookie(SESSION_COOKIE_NAME, sid, getSessionCookieOptions());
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
  const safeTitle = success
    ? "Autentikasi Berhasil"
    : "Autentikasi Gagal";
  const safeBody = success
    ? "Koneksi akun berhasil terhubung. Jendela ini akan tertutup otomatis."
    : escapeHtml(
        errorMessage || "Otorisasi dibatalkan atau gagal diproses."
      );
  const payload = JSON.stringify({
    type: success ? "OAUTH_AUTH_SUCCESS" : "OAUTH_AUTH_ERROR",
    provider: provider || "",
    ...(errorMessage ? { error: errorMessage } : {}),
  });

  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>${safeTitle} — Clint AI</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; font-family: system-ui, -apple-system, sans-serif; background: #faf9f5; color: #1f1e1c; }
  @media (prefers-color-scheme: dark) { body { background: #1f1e1c; color: #eceae4; } .card { background: #2a2926; border-color: #3e3e3a; } p { color: #a7a49c; } }
  .card { max-width: 420px; width: 100%; background: #ffffff; border: 1px solid #e4e1d8; border-radius: 20px; padding: 28px 24px; text-align: center; box-shadow: 0 8px 30px rgba(0,0,0,0.06); }
  h1 { margin: 0 0 10px; font-size: 19px; font-weight: 600; }
  p { margin: 0 0 18px; font-size: 13.5px; line-height: 1.6; color: #6e6b63; }
  button { padding: 9px 18px; border: 0; border-radius: 999px; background: #d97757; color: #ffffff; font-size: 13px; font-weight: 500; cursor: pointer; }
</style>
</head>
<body>
  <main class="card">
    <h1>${safeTitle}</h1>
    <p>${safeBody}</p>
    <button type="button" onclick="window.close()">Tutup Jendela</button>
  </main>
  <script>
    (function() {
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(${payload}, window.location.origin);
        }
      } catch (e) {}
      setTimeout(function() { window.close(); }, ${success ? 700 : 2500});
    })();
  </script>
</body>
</html>`;
}
