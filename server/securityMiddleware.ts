import type { NextFunction, Request, Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { verifyFirebaseIdToken, type VerifiedFirebaseToken } from "./firebaseVerify.ts";

export interface AuthenticatedRequest extends Request {
  authUser?: VerifiedFirebaseToken;
}

const PROBE_PATH_PATTERNS: RegExp[] = [
  /^\/\.env(?:\.|$)/i,
  /^\/\.git(?:\/|$)/i,
  /^\/\.svn(?:\/|$)/i,
  /^\/\.hg(?:\/|$)/i,
  /^\/\.htaccess$/i,
  /^\/\.htpasswd$/i,
  /^\/\.well-known\/security\.txt$/i,
  /^\/(?:package|package-lock|composer|tsconfig)\.json$/i,
  /^\/(?:bun\.lock|bun\.lockb|yarn\.lock|pnpm-lock\.yaml)$/i,
  /^\/(?:wp-admin|wp-login\.php|wp-content|wp-includes|xmlrpc\.php|phpmyadmin|admin\.php)(?:\/|$)/i,
  /\.(?:map|php|asp|aspx|jsp|cgi|sql|bak|swp|orig|log)$/i,
];

export function isSuspiciousStaticProbe(pathname: string): boolean {
  const clean = (pathname || "/").split("?")[0];
  return PROBE_PATH_PATTERNS.some((re) => re.test(clean));
}

function getHostnameFromReq(req: Request): string {
  const rawFwd = req.headers["x-forwarded-host"];
  const first = (Array.isArray(rawFwd) ? rawFwd[0] : rawFwd || req.headers.host || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  return first.split(":")[0].trim().replace(/\.+$/, "");
}

function isProductionMainHost(host: string): boolean {
  return host === "clintai.biz.id" || host === "www.clintai.biz.id";
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase();
  return proto === "https";
}

/**
 * Applies defensive HTTP security headers to HTML and app responses.
 * Preserves AI Studio preview iframe compatibility on non-production hosts while
 * applying strict frame-ancestors + X-Frame-Options on clintai.biz.id.
 */
export function applySecurityHeaders(req: Request, res: Response, next: NextFunction): void {
  const reqPath = req.path || "/";
  const isFirebaseAuthPath =
    reqPath === "/__/auth" ||
    reqPath.startsWith("/__/auth/") ||
    reqPath === "/__/firebase" ||
    reqPath.startsWith("/__/firebase/");

  if (isFirebaseAuthPath) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Opener-Policy", "unsafe-none");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    next();
    return;
  }

  const host = getHostnameFromReq(req);
  const prodMain = isProductionMainHost(host);

  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=(), microphone=(self)"
  );
  res.setHeader("Cross-Origin-Opener-Policy", "unsafe-none");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");

  if (isHttpsRequest(req) || prodMain) {
    res.setHeader(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains; preload"
    );
  }

  // Avoid blocking embedded project previews (/p/<slug>/ and /preview/<taskId>/) or API responses with page CSP
  const isApi = reqPath.startsWith("/api/") || reqPath === "/api";
  const isProjectPreview =
    reqPath.startsWith("/p/") ||
    reqPath === "/p" ||
    reqPath.startsWith("/preview/") ||
    reqPath === "/preview";

  if (isProjectPreview) {
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
  }

  if (!isApi && !isProjectPreview) {
    const frameAncestors = prodMain
      ? "'self'"
      : "'self' https://aistudio.google.com https://*.google.com https://*.run.app https://clintai.biz.id https://www.clintai.biz.id";

    if (prodMain) {
      res.setHeader("X-Frame-Options", "SAMEORIGIN");
    }

    const cspDirectives = [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://www.gstatic.com https://accounts.google.com https://www.googletagmanager.com https://cdnjs.cloudflare.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob: https:",
      "media-src 'self' data: blob: https:",
      "connect-src 'self' https: wss:",
      "frame-src 'self' blob: https://clint-92812.firebaseapp.com https://*.firebaseapp.com https://accounts.google.com https://clintai.biz.id https://*.codesandbox.io",
      `frame-ancestors ${frameAncestors}`,
      "upgrade-insecure-requests",
    ];

    if (prodMain) {
      res.setHeader("Content-Security-Policy", cspDirectives.join("; "));
    } else {
      // Omit upgrade-insecure-requests on local http dev
      res.setHeader(
        "Content-Security-Policy",
        cspDirectives.filter((d) => d !== "upgrade-insecure-requests").join("; ")
      );
    }
  }

  next();
}

/**
 * Forces non-cacheable API responses so sensitive data is never stored by browsers/proxies.
 */
export function applyApiNoCacheHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  next();
}

export function extractBearerTokenFromRequest(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.trim()) {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (match && match[1].trim()) return match[1].trim();
  }
  const custom = req.headers["x-firebase-auth"];
  if (typeof custom === "string" && custom.trim()) {
    return custom.trim();
  }
  return null;
}

/**
 * Express middleware that requires a valid RS256 Firebase ID Token on protected API routes.
 */
export async function requireApiAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerTokenFromRequest(req);
  if (!token) {
    res.status(401).json({
      error: "Autentikasi diperlukan. Silakan masuk terlebih dahulu.",
      code: "AUTH_REQUIRED",
    });
    return;
  }

  try {
    const verified = await verifyFirebaseIdToken(token);
    req.authUser = verified;
    next();
  } catch (err) {
    res.status(401).json({
      error: err instanceof Error ? err.message : "Sesi tidak valid atau telah berakhir.",
      code: "AUTH_INVALID",
    });
  }
}

/**
 * Optional auth helper: attaches req.authUser if a valid Firebase token is present,
 * otherwise proceeds without failing.
 */
export async function attachOptionalApiAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerTokenFromRequest(req);
  if (!token) {
    next();
    return;
  }
  try {
    req.authUser = await verifyFirebaseIdToken(token);
  } catch {
    // Ignore invalid optional token
  }
  next();
}

// -----------------------------------------------------------------------------
// Sliding-window in-memory rate limiter (per authenticated UID or client IP)
// -----------------------------------------------------------------------------
interface RateBucket {
  hits: number[];
}

const allBuckets: Map<string, RateBucket> = new Map();
let cleanupTimerStarted = false;

function ensureRateLimitCleanup(): void {
  if (cleanupTimerStarted) return;
  cleanupTimerStarted = true;
  const timer = setInterval(() => {
    const cutoff = Date.now() - 15 * 60 * 1000;
    for (const [key, bucket] of allBuckets.entries()) {
      bucket.hits = bucket.hits.filter((ts) => ts > cutoff);
      if (bucket.hits.length === 0) {
        allBuckets.delete(key);
      }
    }
  }, 5 * 60 * 1000);
  if (typeof timer.unref === "function") timer.unref();
}

export function createRateLimiter(options: {
  name: string;
  windowMs: number;
  max: number;
  message?: string;
}) {
  ensureRateLimitCleanup();
  const { name, windowMs, max, message } = options;

  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const identity = req.authUser?.uid
      ? `u:${req.authUser.uid}`
      : `ip:${String(req.ip || req.socket.remoteAddress || "unknown").slice(0, 64)}`;
    const bucketKey = `${name}:${identity}`;
    const now = Date.now();
    const cutoff = now - windowMs;

    let bucket = allBuckets.get(bucketKey);
    if (!bucket) {
      bucket = { hits: [] };
      allBuckets.set(bucketKey, bucket);
    }

    bucket.hits = bucket.hits.filter((ts) => ts > cutoff);
    if (bucket.hits.length >= max) {
      const oldest = bucket.hits[0] || now;
      const resetAt = oldest + windowMs;
      const retryAfterSec = Math.max(1, Math.ceil((resetAt - now) / 1000));
      const totalMinutes = Math.ceil(Math.max(0, resetAt - now) / 60_000);
      const hours = Math.floor(totalMinutes / 60);
      const minutes = totalMinutes % 60;
      res.setHeader("Retry-After", String(retryAfterSec));
      res.status(429).json({
        error:
          message ||
          `Anda sudah mencapai batas limit tunggu ( ${hours} jam ${minutes} menit) tunggu sampai selesai untuk melanjutkan`,
        code: "RATE_LIMIT_LOCKED",
        resetAt,
        retryAfterSec,
      });
      return;
    }

    bucket.hits.push(now);
    res.setHeader("X-RateLimit-Limit", String(max));
    res.setHeader("X-RateLimit-Remaining", String(Math.max(0, max - bucket.hits.length)));
    next();
  };
}

// -----------------------------------------------------------------------------
// Server-side resource ownership map (prevents cross-user IDOR on taskId)
// -----------------------------------------------------------------------------
const OWNER_STORE_PATH = path.resolve(process.cwd(), "data", "resource_owners.json");

interface OwnerStore {
  workspace: Record<string, string>;
}

let ownerStoreCache: OwnerStore | null = null;

function loadOwnerStore(): OwnerStore {
  if (ownerStoreCache) return ownerStoreCache;
  try {
    if (fs.existsSync(OWNER_STORE_PATH)) {
      const raw = fs.readFileSync(OWNER_STORE_PATH, "utf-8");
      const parsed = JSON.parse(raw) as Partial<OwnerStore>;
      ownerStoreCache = {
        workspace:
          parsed.workspace && typeof parsed.workspace === "object"
            ? { ...parsed.workspace }
            : {},
      };
      return ownerStoreCache;
    }
  } catch {
    // Fall back to empty store
  }
  ownerStoreCache = { workspace: {} };
  return ownerStoreCache;
}

function saveOwnerStore(store: OwnerStore): void {
  try {
    const dir = path.dirname(OWNER_STORE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(OWNER_STORE_PATH, JSON.stringify(store, null, 2), "utf-8");
  } catch {
    // Ignore disk write error in read-only env; memory cache still guards requests
  }
}

/**
 * Claims ownership of a workspace taskId on first authenticated access,
 * or verifies that the caller matches the recorded owner.
 */
export function verifyOrClaimWorkspaceOwner(
  taskId: string,
  userUid: string
): { allowed: boolean; ownerUid: string } {
  const cleanTaskId = (taskId || "").trim();
  const cleanUid = (userUid || "").trim();
  if (!cleanTaskId || !cleanUid) {
    return { allowed: false, ownerUid: "" };
  }
  const store = loadOwnerStore();
  const existing = store.workspace[cleanTaskId];
  if (!existing) {
    store.workspace[cleanTaskId] = cleanUid;
    saveOwnerStore(store);
    return { allowed: true, ownerUid: cleanUid };
  }
  return { allowed: existing === cleanUid, ownerUid: existing };
}

/**
 * Derives an authenticated, non-guessable memory group ID bound strictly to the user UID.
 */
export function getOwnerScopedMemoryGroupId(userUid: string): string {
  const safeUid = userUid.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
  return `mem_u_${safeUid}`;
}

// -----------------------------------------------------------------------------
// Server-side persistent per-UID usage limit lock (prevents spam/storage bypass)
// -----------------------------------------------------------------------------
const SERVER_MAX_CONTEXT_TOKENS = 1_000_000;
const SERVER_RESET_INTERVAL_MS = 12 * 60 * 60 * 1000;
const USAGE_LIMITS_PATH = path.resolve(process.cwd(), "data", "usage_limits.json");

interface ServerUsageRecord {
  windowStart: number;
  totalTokens: number;
  lockedUntil?: number;
}

type ServerUsageStore = Record<string, ServerUsageRecord>;
let usageStoreCache: ServerUsageStore | null = null;

function loadUsageStore(): ServerUsageStore {
  if (usageStoreCache) return usageStoreCache;
  try {
    if (fs.existsSync(USAGE_LIMITS_PATH)) {
      const raw = fs.readFileSync(USAGE_LIMITS_PATH, "utf-8");
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        usageStoreCache = { ...(parsed as ServerUsageStore) };
        return usageStoreCache;
      }
    }
  } catch {
    // Fall back to empty store
  }
  usageStoreCache = {};
  return usageStoreCache;
}

function saveUsageStore(store: ServerUsageStore): void {
  try {
    const dir = path.dirname(USAGE_LIMITS_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(USAGE_LIMITS_PATH, JSON.stringify(store, null, 2), "utf-8");
  } catch {
    // Ignore disk write error in read-only env; memory cache still guards requests
  }
}

export function formatServerLimitWaitMessage(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalMinutes = Math.ceil(safeMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `Anda sudah mencapai batas limit tunggu ( ${hours} jam ${minutes} menit) tunggu sampai selesai untuk melanjutkan`;
}

export function checkServerUsageLimit(
  userUid: string,
  maxContextTokens = SERVER_MAX_CONTEXT_TOKENS,
  now = Date.now()
): { allowed: true } | { allowed: false; resetAt: number; retryAfterSec: number; message: string } {
  const cleanUid = (userUid || "").trim();
  if (!cleanUid) return { allowed: true };
  const effectiveMax =
    Number.isFinite(maxContextTokens) && maxContextTokens > 0
      ? Math.round(maxContextTokens)
      : SERVER_MAX_CONTEXT_TOKENS;
  const store = loadUsageStore();
  const rec = store[cleanUid];
  if (!rec) return { allowed: true };

  // Strict lock: never unlock or reset early while lockedUntil is in the future
  if (typeof rec.lockedUntil === "number" && Number.isFinite(rec.lockedUntil) && now < rec.lockedUntil) {
    // If user upgraded to 3M while still under 3M, unlock only if totalTokens < effectiveMax
    if (rec.totalTokens < effectiveMax) {
      delete rec.lockedUntil;
      store[cleanUid] = rec;
      saveUsageStore(store);
      return { allowed: true };
    }
    const remainingMs = rec.lockedUntil - now;
    return {
      allowed: false,
      resetAt: rec.lockedUntil,
      retryAfterSec: Math.max(1, Math.ceil(remainingMs / 1000)),
      message: formatServerLimitWaitMessage(remainingMs),
    };
  }

  if (now - rec.windowStart >= SERVER_RESET_INTERVAL_MS) {
    delete store[cleanUid];
    saveUsageStore(store);
    return { allowed: true };
  }

  if (rec.totalTokens >= effectiveMax) {
    const resetAt = rec.windowStart + SERVER_RESET_INTERVAL_MS;
    rec.lockedUntil = resetAt;
    store[cleanUid] = rec;
    saveUsageStore(store);
    const remainingMs = Math.max(0, resetAt - now);
    return {
      allowed: false,
      resetAt,
      retryAfterSec: Math.max(1, Math.ceil(remainingMs / 1000)),
      message: formatServerLimitWaitMessage(remainingMs),
    };
  }

  return { allowed: true };
}

export function recordServerTokenUsage(
  userUid: string,
  tokens: number,
  maxContextTokens = SERVER_MAX_CONTEXT_TOKENS,
  now = Date.now()
): void {
  const cleanUid = (userUid || "").trim();
  const safeTokens = Number.isFinite(tokens) && tokens > 0 ? Math.round(tokens) : 0;
  if (!cleanUid || safeTokens <= 0) return;
  const effectiveMax =
    Number.isFinite(maxContextTokens) && maxContextTokens > 0
      ? Math.round(maxContextTokens)
      : SERVER_MAX_CONTEXT_TOKENS;

  const store = loadUsageStore();
  let rec = store[cleanUid];
  if (rec && typeof rec.lockedUntil === "number" && now < rec.lockedUntil && rec.totalTokens >= effectiveMax) {
    // Already locked — preserve existing lock untouched
    return;
  }
  if (!rec || now - rec.windowStart >= SERVER_RESET_INTERVAL_MS) {
    rec = { windowStart: now, totalTokens: 0 };
  }
  rec.totalTokens += safeTokens;
  if (rec.totalTokens >= effectiveMax) {
    rec.lockedUntil = rec.windowStart + SERVER_RESET_INTERVAL_MS;
  } else {
    delete rec.lockedUntil;
  }
  store[cleanUid] = rec;
  saveUsageStore(store);
}
