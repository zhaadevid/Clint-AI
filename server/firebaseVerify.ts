import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const FIREBASE_JWKS_URL =
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

export interface VerifiedFirebaseToken {
  uid: string;
  email: string | null;
  displayName: string;
  avatarUrl: string | null;
  emailVerified: boolean;
  providerId: string;
}

interface JwkKey {
  kid: string;
  kty: string;
  alg?: string;
  n: string;
  e: string;
}

let cachedProjectId: string | null = null;
let cachedKeys: Map<string, JwkKey> = new Map();
let cachedKeysExpiresAt = 0;

function getFirebaseProjectId(): string {
  if (cachedProjectId) return cachedProjectId;
  const fromEnv = (process.env.FIREBASE_PROJECT_ID || "").trim();
  if (fromEnv) {
    cachedProjectId = fromEnv;
    return cachedProjectId;
  }
  try {
    const cfgPath = path.resolve(process.cwd(), "firebase-applet-config.json");
    const raw = fs.readFileSync(cfgPath, "utf-8");
    const parsed = JSON.parse(raw) as { projectId?: string };
    if (parsed.projectId && typeof parsed.projectId === "string") {
      cachedProjectId = parsed.projectId.trim();
      return cachedProjectId;
    }
  } catch {
    // ignore missing config
  }
  return "";
}

async function fetchGoogleJwks(forceRefresh = false): Promise<Map<string, JwkKey>> {
  const now = Date.now();
  if (!forceRefresh && cachedKeys.size > 0 && now < cachedKeysExpiresAt) {
    return cachedKeys;
  }
  const res = await fetch(FIREBASE_JWKS_URL, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error("Gagal mengambil sertifikat publik Firebase.");
  }
  const cacheControl = res.headers.get("cache-control") || "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlSec = maxAgeMatch ? Math.min(3600, Math.max(300, Number(maxAgeMatch[1]))) : 900;
  const body = (await res.json()) as { keys?: JwkKey[] };
  const map = new Map<string, JwkKey>();
  for (const key of body.keys || []) {
    if (key && key.kid && key.kty === "RSA" && key.n && key.e) {
      map.set(key.kid, key);
    }
  }
  cachedKeys = map;
  cachedKeysExpiresAt = now + ttlSec * 1000;
  return map;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const padded = segment.replace(/-/g, "+").replace(/_/g, "/");
  const json = Buffer.from(padded, "base64").toString("utf-8");
  return JSON.parse(json) as T;
}

function decodeBase64UrlBuffer(segment: string): Buffer {
  const padded = segment.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(padded, "base64");
}

export async function verifyFirebaseIdToken(
  idToken: string
): Promise<VerifiedFirebaseToken> {
  const projectId = getFirebaseProjectId();
  if (!projectId) {
    throw new Error("Firebase Project ID belum dikonfigurasi.");
  }

  const trimmed = idToken.trim();
  const parts = trimmed.split(".");
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new Error("Format token autentikasi tidak valid.");
  }

  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(parts[0]);
  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Algoritma atau ID kunci token tidak valid.");
  }

  let keys = await fetchGoogleJwks(false);
  let jwk = keys.get(header.kid);
  if (!jwk) {
    keys = await fetchGoogleJwks(true);
    jwk = keys.get(header.kid);
  }
  if (!jwk) {
    throw new Error("Kunci tanda tangan token tidak ditemukan.");
  }

  const publicKey = crypto.createPublicKey({
    key: {
      kty: "RSA",
      n: jwk.n,
      e: jwk.e,
    },
    format: "jwk",
  });

  const signedContent = Buffer.from(`${parts[0]}.${parts[1]}`, "utf-8");
  const signature = decodeBase64UrlBuffer(parts[2]);
  const validSignature = crypto.verify(
    "RSA-SHA256",
    signedContent,
    publicKey,
    signature
  );
  if (!validSignature) {
    throw new Error("Tanda tangan token Firebase tidak valid.");
  }

  const payload = decodeBase64UrlJson<{
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
    firebase?: { sign_in_provider?: string };
  }>(parts[1]);

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;

  if (payload.iss !== expectedIssuer) {
    throw new Error("Penerbit token tidak sesuai.");
  }
  if (payload.aud !== projectId) {
    throw new Error("Audiens token tidak sesuai.");
  }
  if (!payload.sub || typeof payload.sub !== "string" || payload.sub.length > 128) {
    throw new Error("Identitas pengguna pada token tidak valid.");
  }
  if (typeof payload.exp !== "number" || payload.exp <= nowSec - 30) {
    throw new Error("Sesi masuk telah kedaluwarsa. Silakan masuk kembali.");
  }
  if (typeof payload.iat !== "number" || payload.iat > nowSec + 60) {
    throw new Error("Waktu penerbitan token tidak valid.");
  }

  const avatarUrl =
    typeof payload.picture === "string" &&
    /^https:\/\//i.test(payload.picture)
      ? payload.picture.slice(0, 2048)
      : null;

  return {
    uid: payload.sub,
    email: typeof payload.email === "string" ? payload.email.slice(0, 254) : null,
    displayName: typeof payload.name === "string" ? payload.name.slice(0, 120) : "",
    avatarUrl,
    emailVerified: payload.email_verified === true,
    providerId:
      typeof payload.firebase?.sign_in_provider === "string"
        ? payload.firebase.sign_in_provider.slice(0, 64)
        : "firebase",
  };
}
