import type { VerifiedFirebaseToken } from "./firebaseVerify.ts";
import { hashPassword, hashWithServerSalt, verifyPassword } from "./passwordCrypto.ts";

function getSupabaseConfig(): { url: string; serviceRoleKey: string } | null {
  const url = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceRoleKey) return null;
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url) && !/^https?:\/\//i.test(url)) {
    return null;
  }
  return { url, serviceRoleKey };
}

export function isSupabaseConfigured(): boolean {
  return Boolean(getSupabaseConfig());
}

export async function supabaseRequest<T>(
  restPath: string,
  options: {
    method?: "GET" | "POST" | "PATCH" | "DELETE";
    body?: unknown;
    prefer?: string;
  } = {}
): Promise<T> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    throw new Error("Supabase belum dikonfigurasi pada server.");
  }

  const headers: Record<string, string> = {
    apikey: cfg.serviceRoleKey,
    Authorization: `Bearer ${cfg.serviceRoleKey}`,
    Accept: "application/json",
  };
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (options.prefer) {
    headers.Prefer = options.prefer;
  }

  const res = await fetch(`${cfg.url}/rest/v1/${restPath}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `Supabase request failed (${res.status}): ${errText.slice(0, 200)}`
    );
  }

  if (res.status === 204) {
    return undefined as T;
  }
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export interface SupabaseProfileRow {
  id: string;
  email: string;
  display_name: string;
  avatar_url: string | null;
  role: "user" | "admin";
  provider_id: string;
  email_verified: boolean;
  last_login_at: string;
}

export async function upsertUserProfile(
  user: VerifiedFirebaseToken
): Promise<SupabaseProfileRow | null> {
  if (!isSupabaseConfigured()) return null;
  if (!user.email) return null;

  const payload = {
    id: user.uid,
    email: user.email,
    display_name: user.displayName,
    avatar_url: user.avatarUrl,
    provider_id: user.providerId,
    email_verified: user.emailVerified,
    last_login_at: new Date().toISOString(),
  };

  const rows = await supabaseRequest<SupabaseProfileRow[]>(
    "profiles?on_conflict=id",
    {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=representation",
      body: payload,
    }
  );
  return rows?.[0] ?? null;
}

export async function getUserProfile(
  uid: string
): Promise<SupabaseProfileRow | null> {
  if (!isSupabaseConfigured()) return null;
  const rows = await supabaseRequest<SupabaseProfileRow[]>(
    `profiles?id=eq.${encodeURIComponent(uid)}&select=id,email,display_name,avatar_url,role,provider_id,email_verified,last_login_at&limit=1`
  );
  return rows?.[0] ?? null;
}

/**
 * Stores a salted scrypt password hash in `public.user_credentials` (never plaintext).
 */
export async function upsertUserCredentialHash(params: {
  userId: string;
  email: string;
  password: string;
}): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const hashed = await hashPassword(params.password);
  await supabaseRequest("user_credentials?on_conflict=user_id", {
    method: "POST",
    prefer: "resolution=merge-duplicates,return=minimal",
    body: {
      user_id: params.userId,
      email: params.email.trim().toLowerCase(),
      password_hash: hashed.encoded,
      password_salt: hashed.saltHex,
      hash_algorithm: hashed.algorithm,
      failed_attempts: 0,
      locked_until: null,
      password_updated_at: new Date().toISOString(),
    },
  });
  return true;
}

/**
 * Constant-time verification of a password against the salted scrypt hash in Supabase,
 * with progressive lockout after 5 failed attempts.
 */
export async function verifyUserCredentialPassword(params: {
  email: string;
  password: string;
}): Promise<{ ok: boolean; userId?: string; locked?: boolean }> {
  if (!isSupabaseConfigured()) return { ok: false };
  const cleanEmail = params.email.trim().toLowerCase();
  const rows = await supabaseRequest<
    Array<{
      user_id: string;
      password_hash: string;
      password_salt: string;
      failed_attempts: number;
      locked_until: string | null;
    }>
  >(
    `user_credentials?email=eq.${encodeURIComponent(cleanEmail)}&select=user_id,password_hash,password_salt,failed_attempts,locked_until&limit=1`
  );
  const record = rows?.[0];
  if (!record) return { ok: false };

  if (record.locked_until && new Date(record.locked_until).getTime() > Date.now()) {
    return { ok: false, locked: true };
  }

  const matched = await verifyPassword(params.password, record.password_hash);
  if (!matched) {
    const nextAttempts = (record.failed_attempts || 0) + 1;
    const lockedUntil =
      nextAttempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;
    await supabaseRequest(
      `user_credentials?user_id=eq.${encodeURIComponent(record.user_id)}`,
      {
        method: "PATCH",
        prefer: "return=minimal",
        body: { failed_attempts: nextAttempts, locked_until: lockedUntil },
      }
    ).catch(() => undefined);
    return { ok: false, locked: Boolean(lockedUntil) };
  }

  if (record.failed_attempts > 0 || record.locked_until) {
    await supabaseRequest(
      `user_credentials?user_id=eq.${encodeURIComponent(record.user_id)}`,
      {
        method: "PATCH",
        prefer: "return=minimal",
        body: { failed_attempts: 0, locked_until: null },
      }
    ).catch(() => undefined);
  }
  return { ok: true, userId: record.user_id };
}

export function hashIpForAudit(rawIp: string | undefined): string | null {
  if (!rawIp) return null;
  return hashWithServerSalt(rawIp).slice(0, 32);
}

export async function recordSecurityAuditLog(params: {
  userId?: string | null;
  eventType: string;
  ip?: string;
  details?: Record<string, unknown>;
}): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    await supabaseRequest("security_audit_logs", {
      method: "POST",
      prefer: "return=minimal",
      body: {
        user_id: params.userId || null,
        event_type: params.eventType.slice(0, 80),
        ip_hash: hashIpForAudit(params.ip),
        details: params.details || {},
      },
    });
  } catch {
    // Audit log failure must not break auth flow
  }
}
