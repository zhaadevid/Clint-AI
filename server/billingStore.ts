import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  isSupabaseConfigured,
  recordSecurityAuditLog,
  supabaseRequest,
} from "./supabaseClient.ts";

export const PLAN_ID = "clint_pro_monthly" as const;
export const PLAN_NAME = "Plan";
export const PLAN_NOMINAL_IDR = 50_000;
export const PLAN_ADMIN_FEE_IDR = 1_500;
export const PLAN_TOTAL_IDR = PLAN_NOMINAL_IDR + PLAN_ADMIN_FEE_IDR; // 51.500
export const PLAN_DURATION_MS = 30 * 24 * 60 * 60 * 1000; // 1 bulan (30 hari)
export const FREE_CONTEXT_TOKENS = 1_000_000;
export const PREMIUM_CONTEXT_TOKENS = 3_000_000;

const BUATQRIS_API_URL = "https://app.buatqris.site/api";
const STORE_PATH = path.resolve(process.cwd(), "data", "subscriptions.json");

export type BillingOrderStatus = "pending" | "success" | "expired" | "failed";

export interface BillingOrderRecord {
  orderId: string;
  ownerUid: string;
  ownerEmail: string | null;
  planId: typeof PLAN_ID;
  paymentMethod: "Qris";
  nominal: number;
  adminFee: number;
  totalAmount: number;
  status: BillingOrderStatus;
  provider: "buatqris";
  providerTransactionId?: string;
  qrUrl?: string;
  qrisImage?: string;
  paymentUrl?: string;
  createdAt: number;
  paidAt?: number;
  updatedAt: number;
}

export interface SubscriptionRecord {
  uid: string;
  planId: typeof PLAN_ID;
  activatedAt: number;
  expiresAt: number;
  lastOrderId: string;
  updatedAt: number;
}

interface BillingStoreData {
  subscriptions: Record<string, SubscriptionRecord>;
  orders: Record<string, BillingOrderRecord>;
}

export interface PublicSubscriptionStatus {
  isPremium: boolean;
  planId: typeof PLAN_ID | null;
  activatedAt: number | null;
  expiresAt: number | null;
  remainingMs: number;
  maxContextTokens: number;
  geminiLocked: boolean;
  paymentGatewayConfigured: boolean;
}

export interface PublicBillingOrder {
  orderId: string;
  paymentMethod: "Qris";
  nominal: number;
  adminFee: number;
  totalAmount: number;
  status: BillingOrderStatus;
  providerTransactionId?: string;
  qrUrl?: string;
  qrisImage?: string;
  paymentUrl?: string;
  createdAt: number;
  paidAt?: number;
}

interface SupabaseBillingOrderRow {
  order_id: string;
  user_id: string;
  user_uid_sha256: string;
  email_sha256: string | null;
  plan_id: typeof PLAN_ID;
  payment_method: "Qris";
  nominal: number;
  admin_fee: number;
  total_amount: number;
  status: BillingOrderStatus;
  provider: "buatqris";
  provider_tx_sha256: string | null;
  provider_tx_enc: string | null;
  qr_url_enc: string | null;
  qris_image_enc: string | null;
  payment_url_enc: string | null;
  payload_sha256: string;
  integrity_sha256: string;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

interface SupabaseUserSubscriptionRow {
  user_id: string;
  user_uid_sha256: string;
  plan_id: typeof PLAN_ID;
  status: "active" | "expired";
  last_order_id: string;
  max_context_tokens: number;
  activated_at: string;
  expires_at: string;
  integrity_sha256: string;
  created_at: string;
  updated_at: string;
}

let storeCache: BillingStoreData | null = null;
let ephemeralBillingSecret: string | null = null;

function getBillingSecretSeed(): string {
  const configured =
    (process.env.BILLING_ENCRYPTION_SECRET || "").trim() ||
    (process.env.AUDIT_HASH_SALT || "").trim() ||
    (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim() ||
    (process.env.BUATQRIS_SECRET_TOKEN || "").trim();
  if (configured) return configured;
  if (!ephemeralBillingSecret) {
    ephemeralBillingSecret = crypto.randomBytes(32).toString("hex");
  }
  return ephemeralBillingSecret;
}

function getBillingAesKey(): Buffer {
  return crypto
    .createHash("sha256")
    .update(`clint-billing-aes256:${getBillingSecretSeed()}`)
    .digest();
}

function getBillingHmacKey(): Buffer {
  return crypto
    .createHash("sha256")
    .update(`clint-billing-hmac256:${getBillingSecretSeed()}`)
    .digest();
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf-8").digest("hex");
}

function hmacSha256Hex(value: string): string {
  return crypto
    .createHmac("sha256", getBillingHmacKey())
    .update(value, "utf-8")
    .digest("hex");
}

function safeHexEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b || a.length !== b.length) return false;
  const bufA = Buffer.from(a, "utf-8");
  const bufB = Buffer.from(b, "utf-8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function encryptSha256Gcm(plaintext: string | undefined | null): string | null {
  if (!plaintext) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getBillingAesKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf-8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `sha256v1:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

function decryptSha256Gcm(encoded: string | undefined | null): string | undefined {
  if (!encoded || !encoded.startsWith("sha256v1:")) return undefined;
  const parts = encoded.split(":");
  if (parts.length !== 4) return undefined;
  try {
    const iv = Buffer.from(parts[1], "hex");
    const tag = Buffer.from(parts[2], "hex");
    const ciphertext = Buffer.from(parts[3], "hex");
    const decipher = crypto.createDecipheriv("aes-256-gcm", getBillingAesKey(), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString("utf-8");
  } catch {
    return undefined;
  }
}

function computeOrderPayloadSha256(order: BillingOrderRecord): string {
  const canonical = JSON.stringify({
    orderId: order.orderId,
    ownerUidSha256: sha256Hex(order.ownerUid),
    planId: order.planId,
    nominal: order.nominal,
    adminFee: order.adminFee,
    totalAmount: order.totalAmount,
    status: order.status,
    provider: order.provider,
    providerTxSha256: order.providerTransactionId
      ? hmacSha256Hex(`tx:${order.providerTransactionId}`)
      : null,
    createdAtMs: Math.floor(order.createdAt),
    paidAtMs: order.paidAt ? Math.floor(order.paidAt) : null,
  });
  return sha256Hex(canonical);
}

function computeOrderIntegritySha256(params: {
  orderId: string;
  userId: string;
  planId: string;
  nominal: number;
  adminFee: number;
  totalAmount: number;
  status: string;
  providerTxSha256: string | null;
  createdAtMs: number;
  paidAtMs: number | null;
}): string {
  return hmacSha256Hex(
    [
      "order-v1",
      params.orderId,
      params.userId,
      params.planId,
      params.nominal,
      params.adminFee,
      params.totalAmount,
      params.status,
      params.providerTxSha256 || "",
      Math.floor(params.createdAtMs),
      params.paidAtMs ? Math.floor(params.paidAtMs) : 0,
    ].join("|")
  );
}

function computeSubscriptionIntegritySha256(params: {
  userId: string;
  planId: string;
  status: "active" | "expired";
  lastOrderId: string;
  maxContextTokens: number;
  activatedAtMs: number;
  expiresAtMs: number;
}): string {
  return hmacSha256Hex(
    [
      "sub-v1",
      params.userId,
      params.planId,
      params.status,
      params.lastOrderId,
      params.maxContextTokens,
      Math.floor(params.activatedAtMs),
      Math.floor(params.expiresAtMs),
    ].join("|")
  );
}

function loadStore(): BillingStoreData {
  if (storeCache) return storeCache;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf-8");
      const parsed = JSON.parse(raw) as Partial<BillingStoreData>;
      storeCache = {
        subscriptions:
          parsed.subscriptions && typeof parsed.subscriptions === "object"
            ? { ...parsed.subscriptions }
            : {},
        orders:
          parsed.orders && typeof parsed.orders === "object"
            ? { ...parsed.orders }
            : {},
      };
      return storeCache;
    }
  } catch {
    // Fall back to empty store
  }
  storeCache = { subscriptions: {}, orders: {} };
  return storeCache;
}

function saveStore(store: BillingStoreData): void {
  try {
    const dir = path.dirname(STORE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${STORE_PATH}.tmp-${process.pid}`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), "utf-8");
    fs.renameSync(tmpPath, STORE_PATH);
  } catch {
    // Keep memory cache active if disk is read-only
  }
}

async function syncOrderToSupabase(order: BillingOrderRecord): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const providerTxSha = order.providerTransactionId
    ? hmacSha256Hex(`tx:${order.providerTransactionId}`)
    : null;
  const payloadSha = computeOrderPayloadSha256(order);
  const integritySha = computeOrderIntegritySha256({
    orderId: order.orderId,
    userId: order.ownerUid,
    planId: order.planId,
    nominal: order.nominal,
    adminFee: order.adminFee,
    totalAmount: order.totalAmount,
    status: order.status,
    providerTxSha256: providerTxSha,
    createdAtMs: order.createdAt,
    paidAtMs: order.paidAt ?? null,
  });

  await supabaseRequest("billing_orders?on_conflict=order_id", {
    method: "POST",
    prefer: "resolution=merge-duplicates,return=minimal",
    body: {
      order_id: order.orderId,
      user_id: order.ownerUid,
      user_uid_sha256: sha256Hex(order.ownerUid),
      email_sha256: order.ownerEmail
        ? sha256Hex(order.ownerEmail.trim().toLowerCase())
        : null,
      plan_id: order.planId,
      payment_method: order.paymentMethod,
      nominal: order.nominal,
      admin_fee: order.adminFee,
      total_amount: order.totalAmount,
      status: order.status,
      provider: order.provider,
      provider_tx_sha256: providerTxSha,
      provider_tx_enc: encryptSha256Gcm(order.providerTransactionId),
      qr_url_enc: encryptSha256Gcm(order.qrUrl),
      qris_image_enc: encryptSha256Gcm(order.qrisImage),
      payment_url_enc: encryptSha256Gcm(order.paymentUrl),
      payload_sha256: payloadSha,
      integrity_sha256: integritySha,
      paid_at: order.paidAt ? new Date(order.paidAt).toISOString() : null,
      created_at: new Date(order.createdAt).toISOString(),
    },
  });
}

function hydrateOrderFromSupabaseRow(row: SupabaseBillingOrderRow): BillingOrderRecord | null {
  const createdAtMs = Date.parse(row.created_at);
  const updatedAtMs = Date.parse(row.updated_at);
  const paidAtMs = row.paid_at ? Date.parse(row.paid_at) : null;
  if (!Number.isFinite(createdAtMs)) return null;

  if (!safeHexEqual(row.user_uid_sha256, sha256Hex(row.user_id))) {
    return null;
  }

  const expectedIntegrity = computeOrderIntegritySha256({
    orderId: row.order_id,
    userId: row.user_id,
    planId: row.plan_id,
    nominal: row.nominal,
    adminFee: row.admin_fee,
    totalAmount: row.total_amount,
    status: row.status,
    providerTxSha256: row.provider_tx_sha256,
    createdAtMs,
    paidAtMs,
  });

  if (!safeHexEqual(row.integrity_sha256, expectedIntegrity)) {
    return null;
  }

  const providerTransactionId = decryptSha256Gcm(row.provider_tx_enc);
  const qrUrl = decryptSha256Gcm(row.qr_url_enc);
  const qrisImage = decryptSha256Gcm(row.qris_image_enc);
  const paymentUrl = decryptSha256Gcm(row.payment_url_enc);

  return {
    orderId: row.order_id,
    ownerUid: row.user_id,
    ownerEmail: null,
    planId: row.plan_id,
    paymentMethod: row.payment_method,
    nominal: row.nominal,
    adminFee: row.admin_fee,
    totalAmount: row.total_amount,
    status: row.status,
    provider: row.provider,
    providerTransactionId,
    qrUrl,
    qrisImage,
    paymentUrl,
    createdAt: createdAtMs,
    paidAt: paidAtMs ?? undefined,
    updatedAt: Number.isFinite(updatedAtMs) ? updatedAtMs : createdAtMs,
  };
}

async function fetchOrderFromSupabase(orderId: string): Promise<BillingOrderRecord | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const rows = await supabaseRequest<SupabaseBillingOrderRow[]>(
      `billing_orders?order_id=eq.${encodeURIComponent(orderId)}&limit=1`
    );
    const row = rows?.[0];
    if (!row) return null;
    const hydrated = hydrateOrderFromSupabaseRow(row);
    if (!hydrated) {
      await recordSecurityAuditLog({
        userId: row.user_id,
        eventType: "billing_order_integrity_mismatch",
        details: { orderId: row.order_id },
      });
      return null;
    }
    const store = loadStore();
    store.orders[hydrated.orderId] = hydrated;
    saveStore(store);
    return hydrated;
  } catch {
    return null;
  }
}

async function fetchOrderByProviderTxFromSupabase(
  txId: string
): Promise<BillingOrderRecord | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const txHash = hmacSha256Hex(`tx:${txId}`);
    const rows = await supabaseRequest<SupabaseBillingOrderRow[]>(
      `billing_orders?provider_tx_sha256=eq.${encodeURIComponent(txHash)}&limit=1`
    );
    const row = rows?.[0];
    if (!row) return null;
    const hydrated = hydrateOrderFromSupabaseRow(row);
    if (!hydrated) return null;
    const store = loadStore();
    store.orders[hydrated.orderId] = hydrated;
    saveStore(store);
    return hydrated;
  } catch {
    return null;
  }
}

async function syncUserContextMaxTokensInSupabase(
  uid: string,
  maxTokens: number
): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    await supabaseRequest(`user_context_usage?user_id=eq.${encodeURIComponent(uid)}`, {
      method: "PATCH",
      prefer: "return=minimal",
      body: { max_tokens: maxTokens },
    });
  } catch {
    // User may not have a user_context_usage row yet; ignore safely
  }
}

async function syncSubscriptionToSupabase(
  sub: SubscriptionRecord,
  status: "active" | "expired"
): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const maxContextTokens =
    status === "active" ? PREMIUM_CONTEXT_TOKENS : FREE_CONTEXT_TOKENS;
  const integritySha = computeSubscriptionIntegritySha256({
    userId: sub.uid,
    planId: sub.planId,
    status,
    lastOrderId: sub.lastOrderId,
    maxContextTokens,
    activatedAtMs: sub.activatedAt,
    expiresAtMs: sub.expiresAt,
  });

  await supabaseRequest("user_subscriptions?on_conflict=user_id", {
    method: "POST",
    prefer: "resolution=merge-duplicates,return=minimal",
    body: {
      user_id: sub.uid,
      user_uid_sha256: sha256Hex(sub.uid),
      plan_id: sub.planId,
      status,
      last_order_id: sub.lastOrderId,
      max_context_tokens: maxContextTokens,
      activated_at: new Date(sub.activatedAt).toISOString(),
      expires_at: new Date(sub.expiresAt).toISOString(),
      integrity_sha256: integritySha,
    },
  });

  await syncUserContextMaxTokensInSupabase(sub.uid, maxContextTokens);
}

function getBuatQrisCredentials(): {
  accountId: string;
  secretToken: string;
  qrisMethod: string;
  testMode: boolean;
} | null {
  const accountId = (process.env.BUATQRIS_ACCOUNT_ID || "").trim();
  const secretToken = (process.env.BUATQRIS_SECRET_TOKEN || "").trim();
  if (!accountId || !secretToken) return null;
  const qrisMethod = (process.env.BUATQRIS_QRIS_METHOD || "qris_two").trim() || "qris_two";
  const testMode = (process.env.BUATQRIS_TEST_MODE || "").trim() === "1";
  return { accountId, secretToken, qrisMethod, testMode };
}

export function isBuatQrisConfigured(): boolean {
  return Boolean(getBuatQrisCredentials());
}

function generateRandomTenDigits(): string {
  let out = "";
  for (let i = 0; i < 10; i++) {
    out += String(crypto.randomInt(0, 10));
  }
  return out;
}

function toPublicOrder(order: BillingOrderRecord): PublicBillingOrder {
  return {
    orderId: order.orderId,
    paymentMethod: order.paymentMethod,
    nominal: order.nominal,
    adminFee: order.adminFee,
    totalAmount: order.totalAmount,
    status: order.status,
    providerTransactionId: order.providerTransactionId,
    qrUrl: order.qrUrl,
    qrisImage: order.qrisImage,
    paymentUrl: order.paymentUrl,
    createdAt: order.createdAt,
    paidAt: order.paidAt,
  };
}

export async function getUserSubscriptionStatus(
  uid: string | undefined | null,
  now = Date.now()
): Promise<PublicSubscriptionStatus> {
  const cleanUid = (uid || "").trim();
  const gatewayReady = isBuatQrisConfigured();
  const freeResponse = (
    activatedAt: number | null = null,
    expiresAt: number | null = null
  ): PublicSubscriptionStatus => ({
    isPremium: false,
    planId: null,
    activatedAt,
    expiresAt,
    remainingMs: 0,
    maxContextTokens: FREE_CONTEXT_TOKENS,
    geminiLocked: true,
    paymentGatewayConfigured: gatewayReady,
  });

  if (!cleanUid) {
    return freeResponse();
  }

  const store = loadStore();

  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseRequest<SupabaseUserSubscriptionRow[]>(
        `user_subscriptions?user_id=eq.${encodeURIComponent(cleanUid)}&limit=1`
      );
      const row = rows?.[0];
      if (!row) {
        if (store.subscriptions[cleanUid]) {
          delete store.subscriptions[cleanUid];
          saveStore(store);
        }
        return freeResponse();
      }

      const activatedAtMs = Date.parse(row.activated_at);
      const expiresAtMs = Date.parse(row.expires_at);
      const uidHashOk = safeHexEqual(row.user_uid_sha256, sha256Hex(cleanUid));
      const expectedIntegrity = computeSubscriptionIntegritySha256({
        userId: row.user_id,
        planId: row.plan_id,
        status: row.status,
        lastOrderId: row.last_order_id,
        maxContextTokens: row.max_context_tokens,
        activatedAtMs,
        expiresAtMs,
      });
      const integrityOk = safeHexEqual(row.integrity_sha256, expectedIntegrity);

      if (!uidHashOk || !integrityOk) {
        await recordSecurityAuditLog({
          userId: cleanUid,
          eventType: "subscription_integrity_mismatch",
          details: { lastOrderId: row.last_order_id },
        });
        return freeResponse();
      }

      const rec: SubscriptionRecord = {
        uid: cleanUid,
        planId: row.plan_id,
        activatedAt: activatedAtMs,
        expiresAt: expiresAtMs,
        lastOrderId: row.last_order_id,
        updatedAt: Date.parse(row.updated_at) || now,
      };
      store.subscriptions[cleanUid] = rec;
      saveStore(store);

      if (!Number.isFinite(expiresAtMs) || expiresAtMs <= now || row.status !== "active") {
        if (row.status === "active" && expiresAtMs <= now) {
          await syncSubscriptionToSupabase(rec, "expired").catch(() => undefined);
        }
        return freeResponse(activatedAtMs, expiresAtMs);
      }

      return {
        isPremium: true,
        planId: rec.planId,
        activatedAt: rec.activatedAt,
        expiresAt: rec.expiresAt,
        remainingMs: Math.max(0, rec.expiresAt - now),
        maxContextTokens: PREMIUM_CONTEXT_TOKENS,
        geminiLocked: false,
        paymentGatewayConfigured: gatewayReady,
      };
    } catch {
      // Fall back safely to verified local cache if Supabase is temporarily unreachable
    }
  }

  const rec = store.subscriptions[cleanUid];
  if (!rec || !Number.isFinite(rec.expiresAt) || rec.expiresAt <= now) {
    return freeResponse(rec?.activatedAt ?? null, rec?.expiresAt ?? null);
  }

  return {
    isPremium: true,
    planId: rec.planId,
    activatedAt: rec.activatedAt,
    expiresAt: rec.expiresAt,
    remainingMs: Math.max(0, rec.expiresAt - now),
    maxContextTokens: PREMIUM_CONTEXT_TOKENS,
    geminiLocked: false,
    paymentGatewayConfigured: gatewayReady,
  };
}

async function activateSubscriptionForOrder(
  store: BillingStoreData,
  order: BillingOrderRecord,
  now = Date.now()
): Promise<SubscriptionRecord> {
  const existing = store.subscriptions[order.ownerUid];
  if (existing && existing.lastOrderId === order.orderId && existing.expiresAt > now) {
    await syncSubscriptionToSupabase(existing, "active").catch(() => undefined);
    return existing;
  }
  const baseStart =
    existing && Number.isFinite(existing.expiresAt) && existing.expiresAt > now
      ? existing.expiresAt
      : now;
  const nextRec: SubscriptionRecord = {
    uid: order.ownerUid,
    planId: PLAN_ID,
    activatedAt: existing && existing.expiresAt > now ? existing.activatedAt : now,
    expiresAt: baseStart + PLAN_DURATION_MS,
    lastOrderId: order.orderId,
    updatedAt: now,
  };
  store.subscriptions[order.ownerUid] = nextRec;
  saveStore(store);
  await syncOrderToSupabase(order);
  await syncSubscriptionToSupabase(nextRec, "active");
  await recordSecurityAuditLog({
    userId: order.ownerUid,
    eventType: "subscription_activated",
    details: {
      orderId: order.orderId,
      expiresAt: new Date(nextRec.expiresAt).toISOString(),
    },
  });
  return nextRec;
}

export async function createPendingBillingOrder(
  uid: string,
  email: string | null
): Promise<PublicBillingOrder> {
  const cleanUid = uid.trim();
  if (!cleanUid) {
    throw new Error("Autentikasi diperlukan untuk membuat pesanan.");
  }
  const store = loadStore();
  let orderId = `CLINT-${generateRandomTenDigits()}`;
  while (store.orders[orderId]) {
    orderId = `CLINT-${generateRandomTenDigits()}`;
  }

  const now = Date.now();
  const order: BillingOrderRecord = {
    orderId,
    ownerUid: cleanUid,
    ownerEmail: email,
    planId: PLAN_ID,
    paymentMethod: "Qris",
    nominal: PLAN_NOMINAL_IDR,
    adminFee: PLAN_ADMIN_FEE_IDR,
    totalAmount: PLAN_TOTAL_IDR,
    status: "pending",
    provider: "buatqris",
    createdAt: now,
    updatedAt: now,
  };

  store.orders[orderId] = order;
  saveStore(store);
  await syncOrderToSupabase(order);
  return toPublicOrder(order);
}

async function resolveOrderForUser(
  orderId: string,
  uid: string
): Promise<BillingOrderRecord | null> {
  const cleanOrderId = orderId.trim();
  const cleanUid = uid.trim();
  if (!cleanOrderId || !cleanUid) return null;

  if (isSupabaseConfigured()) {
    const dbOrder = await fetchOrderFromSupabase(cleanOrderId);
    if (dbOrder && dbOrder.ownerUid === cleanUid) {
      return dbOrder;
    }
  }

  const store = loadStore();
  const localOrder = store.orders[cleanOrderId];
  if (!localOrder || localOrder.ownerUid !== cleanUid) return null;
  return localOrder;
}

export async function getBillingOrderForUser(
  orderId: string,
  uid: string
): Promise<PublicBillingOrder | null> {
  const order = await resolveOrderForUser(orderId, uid);
  return order ? toPublicOrder(order) : null;
}

function sanitizeSafeExternalUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // ignore invalid URL
  }
  return undefined;
}

function sanitizeSafeDataImage(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  const match = trimmed.match(
    /^(data:image\/(?:png|jpeg|jpg|webp|svg\+xml)(?:;charset=[^;,]+)?;base64,)([A-Za-z0-9+/=\s]+)$/i
  );
  if (match) {
    return `${match[1]}${match[2].replace(/\s+/g, "")}`;
  }
  return undefined;
}

const DEFAULT_PUBLIC_APP_URL = "https://clintai.biz.id";
const STATUS_CHECK_COOLDOWN_MS = 20_000;

export interface BillingStatusCheckResult {
  order: PublicBillingOrder;
  subscription: PublicSubscriptionStatus;
  throttled?: boolean;
  retryAfterSeconds?: number;
  message?: string;
}

const statusCheckNextAllowedAt = new Map<string, number>();
const statusCheckInFlight = new Map<string, Promise<BillingStatusCheckResult>>();

function resolveBuatQrisCallbackUrl(): string | undefined {
  const explicit = (process.env.BUATQRIS_CALLBACK_URL || "").trim();
  const baseRaw = (process.env.PUBLIC_APP_URL || DEFAULT_PUBLIC_APP_URL).trim();
  const candidate = explicit || `${baseRaw.replace(/\/+$/, "")}/api/billing/qris/webhook`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    // ignore invalid URL
  }
  return undefined;
}

function pruneStatusCooldownMap(now: number): void {
  if (statusCheckNextAllowedAt.size <= 500) return;
  for (const [key, allowedAt] of statusCheckNextAllowedAt.entries()) {
    if (allowedAt <= now) {
      statusCheckNextAllowedAt.delete(key);
    }
  }
}

export async function initiateBuatQrisPayment(
  orderId: string,
  uid: string
): Promise<PublicBillingOrder> {
  const store = loadStore();
  const order = await resolveOrderForUser(orderId, uid);
  if (!order) {
    throw new Error("Pesanan pembayaran tidak ditemukan.");
  }

  if (order.status === "success") {
    await activateSubscriptionForOrder(store, order);
    return toPublicOrder(order);
  }

  if (order.status === "expired" || order.status === "failed") {
    throw new Error("Pesanan ini sudah kedaluwarsa atau gagal. Buat pesanan baru untuk melanjutkan.");
  }

  if (order.providerTransactionId && (order.qrUrl || order.qrisImage)) {
    return toPublicOrder(order);
  }

  const creds = getBuatQrisCredentials();
  if (!creds) {
    throw new Error(
      "Gateway pembayaran BuatQris belum dikonfigurasi pada server (BUATQRIS_ACCOUNT_ID dan BUATQRIS_SECRET_TOKEN)."
    );
  }

  const callbackUrl = resolveBuatQrisCallbackUrl();
  const body = new URLSearchParams({
    action: "api_create_qris",
    account_id: creds.accountId,
    secret_token: creds.secretToken,
    amount: String(order.totalAmount),
    description: `Langganan Clint AI Plan 1 Bulan (${order.orderId})`,
    qris_method: creds.qrisMethod,
    fee_by: "user",
  });
  if (callbackUrl) {
    body.set("callback_url", callbackUrl);
  }
  if (creds.testMode) {
    body.set("test", "1");
  }

  const resp = await fetch(BUATQRIS_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body,
    signal: AbortSignal.timeout(15_000),
  });

  const payload = (await resp.json().catch(() => null)) as {
    success?: boolean;
    message?: string;
    error?: string;
    data?: {
      transaction_id?: string | number;
      qr_url?: string;
      qris_image?: string;
      payment_url?: string;
      amount?: number;
      total_amount?: number;
      status?: string;
    };
  } | null;

  if (!resp.ok || !payload?.success || !payload.data) {
    throw new Error(
      payload?.message ||
        payload?.error ||
        `Gagal membuat kode QRIS di BuatQris (HTTP ${resp.status}).`
    );
  }

  const txId = String(payload.data.transaction_id || "").trim();
  const qrUrl = sanitizeSafeExternalUrl(payload.data.qr_url);
  const qrisImage = sanitizeSafeDataImage(payload.data.qris_image);
  const paymentUrl = sanitizeSafeExternalUrl(payload.data.payment_url);

  if (!txId || (!qrUrl && !qrisImage)) {
    throw new Error("Respon QRIS dari BuatQris tidak menyertakan gambar QR yang valid.");
  }

  order.providerTransactionId = txId;
  order.qrUrl = qrUrl;
  order.qrisImage = qrisImage;
  order.paymentUrl = paymentUrl;
  order.updatedAt = Date.now();
  store.orders[order.orderId] = order;
  saveStore(store);
  await syncOrderToSupabase(order);

  return toPublicOrder(order);
}

export async function checkBuatQrisOrderStatus(
  orderId: string,
  uid: string
): Promise<BillingStatusCheckResult> {
  const store = loadStore();
  const order = await resolveOrderForUser(orderId, uid);
  if (!order) {
    throw new Error("Pesanan pembayaran tidak ditemukan.");
  }

  if (order.status === "success") {
    statusCheckNextAllowedAt.delete(order.orderId);
    await activateSubscriptionForOrder(store, order);
    return {
      order: toPublicOrder(order),
      subscription: await getUserSubscriptionStatus(uid),
    };
  }

  if (order.status === "expired" || order.status === "failed" || !order.providerTransactionId) {
    if (order.status !== "pending") {
      statusCheckNextAllowedAt.delete(order.orderId);
    }
    return {
      order: toPublicOrder(order),
      subscription: await getUserSubscriptionStatus(uid),
    };
  }

  const existingInFlight = statusCheckInFlight.get(order.orderId);
  if (existingInFlight) {
    return existingInFlight;
  }

  const nowBeforeCheck = Date.now();
  pruneStatusCooldownMap(nowBeforeCheck);
  const nextAllowedAt = statusCheckNextAllowedAt.get(order.orderId) || 0;
  if (nowBeforeCheck < nextAllowedAt) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((nextAllowedAt - nowBeforeCheck) / 1000)
    );
    return {
      order: toPublicOrder(order),
      subscription: await getUserSubscriptionStatus(uid, nowBeforeCheck),
      throttled: true,
      retryAfterSeconds,
      message: `Status baru saja diperiksa. Pembayaran dipantau otomatis, coba cek manual lagi dalam ${retryAfterSeconds} detik.`,
    };
  }

  const creds = getBuatQrisCredentials();
  if (!creds) {
    throw new Error(
      "Gateway pembayaran BuatQris belum dikonfigurasi pada server."
    );
  }

  // Reserve cooldown before hitting upstream to prevent concurrent or rapid polling
  statusCheckNextAllowedAt.set(
    order.orderId,
    nowBeforeCheck + STATUS_CHECK_COOLDOWN_MS
  );

  const checkPromise = (async (): Promise<BillingStatusCheckResult> => {
    const body = new URLSearchParams({
      action: "api_check_status",
      account_id: creds.accountId,
      secret_token: creds.secretToken,
      transaction_id: order.providerTransactionId!,
    });

    const resp = await fetch(BUATQRIS_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body,
      signal: AbortSignal.timeout(12_000),
    });

    const payload = (await resp.json().catch(() => null)) as {
      success?: boolean;
      message?: string;
      error?: string;
      data?: {
        transaction_id?: string | number;
        status?: string;
        amount?: number | string;
        total_amount?: number | string;
        paid_at?: string;
      };
    } | null;

    if (!resp.ok || !payload?.success || !payload.data) {
      const upstreamMsg = String(payload?.message || payload?.error || "").trim();
      const isRateLimited =
        resp.status === 429 ||
        /terlalu sering|coba lagi dalam|rate\s*limit|polling|webhook/i.test(upstreamMsg);

      if (isRateLimited) {
        const waitMatch = upstreamMsg.match(/(\d+)\s*detik/i);
        const waitSeconds = waitMatch
          ? Math.min(120, Math.max(5, Number(waitMatch[1])))
          : 20;
        const nowLimited = Date.now();
        statusCheckNextAllowedAt.set(
          order.orderId,
          nowLimited + waitSeconds * 1000
        );
        return {
          order: toPublicOrder(order),
          subscription: await getUserSubscriptionStatus(uid, nowLimited),
          throttled: true,
          retryAfterSeconds: waitSeconds,
          message: `Pembayaran sedang dipantau otomatis. Coba cek manual lagi dalam ${waitSeconds} detik.`,
        };
      }

      throw new Error(
        upstreamMsg ||
          `Gagal memeriksa status pembayaran BuatQris (HTTP ${resp.status}).`
      );
    }

    const remoteStatus = String(payload.data.status || "").trim().toLowerCase();
    const remoteAmount = Number(payload.data.total_amount ?? payload.data.amount ?? 0);
    const now = Date.now();

    if (remoteStatus === "success" || remoteStatus === "paid") {
      if (Number.isFinite(remoteAmount) && remoteAmount > 0 && remoteAmount < order.nominal) {
        throw new Error("Nominal pembayaran dari penyedia tidak sesuai tagihan.");
      }
      order.status = "success";
      order.paidAt = order.paidAt || now;
      order.updatedAt = now;
      store.orders[order.orderId] = order;
      saveStore(store);
      statusCheckNextAllowedAt.delete(order.orderId);
      await activateSubscriptionForOrder(store, order, now);
    } else if (remoteStatus === "expired") {
      order.status = "expired";
      order.updatedAt = now;
      store.orders[order.orderId] = order;
      saveStore(store);
      statusCheckNextAllowedAt.delete(order.orderId);
      await syncOrderToSupabase(order);
    } else if (remoteStatus === "failed") {
      order.status = "failed";
      order.updatedAt = now;
      store.orders[order.orderId] = order;
      saveStore(store);
      statusCheckNextAllowedAt.delete(order.orderId);
      await syncOrderToSupabase(order);
    }

    return {
      order: toPublicOrder(order),
      subscription: await getUserSubscriptionStatus(uid, now),
    };
  })();

  statusCheckInFlight.set(order.orderId, checkPromise);
  try {
    return await checkPromise;
  } finally {
    statusCheckInFlight.delete(order.orderId);
  }
}

export async function verifyAndProcessBuatQrisWebhook(params: {
  rawBody: Buffer | string;
  signatureHeader: string;
}): Promise<{ ok: boolean; statusCode: number; message: string }> {
  const webhookSecret = (process.env.BUATQRIS_WEBHOOK_SECRET || "").trim();
  if (!webhookSecret) {
    return {
      ok: false,
      statusCode: 503,
      message: "Webhook secret BuatQris belum dikonfigurasi.",
    };
  }

  const sig = (params.signatureHeader || "").trim();
  if (!sig.startsWith("sha256=")) {
    return { ok: false, statusCode: 401, message: "Signature tidak valid." };
  }

  const rawBuf = Buffer.isBuffer(params.rawBody)
    ? params.rawBody
    : Buffer.from(params.rawBody || "", "utf-8");
  const expected = `sha256=${crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBuf)
    .digest("hex")}`;

  const sigBuf = Buffer.from(sig, "utf-8");
  const expectedBuf = Buffer.from(expected, "utf-8");
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return { ok: false, statusCode: 401, message: "Signature HMAC tidak cocok." };
  }

  let parsed: {
    event?: string;
    transaction_id?: string | number;
    status?: string;
    amount?: number | string;
    total_amount?: number | string;
  };
  try {
    parsed = JSON.parse(rawBuf.toString("utf-8")) as typeof parsed;
  } catch {
    return { ok: false, statusCode: 400, message: "Payload JSON tidak valid." };
  }

  const txId = String(parsed.transaction_id || "").trim();
  if (!txId) {
    return { ok: false, statusCode: 400, message: "transaction_id kosong." };
  }

  const store = loadStore();
  let order = Object.values(store.orders).find(
    (o) => o.providerTransactionId === txId
  );
  if (!order) {
    order = (await fetchOrderByProviderTxFromSupabase(txId)) ?? undefined;
  }
  if (!order) {
    return { ok: true, statusCode: 200, message: "Pesanan tidak terdaftar di sistem ini." };
  }

  const now = Date.now();
  const evt = String(parsed.event || "").trim().toLowerCase();
  const statusVal = String(parsed.status || "").trim().toLowerCase();

  if (evt === "payment.success" || statusVal === "success" || statusVal === "paid") {
    const paidAmt = Number(parsed.total_amount ?? parsed.amount ?? 0);
    if (Number.isFinite(paidAmt) && paidAmt > 0 && paidAmt < order.nominal) {
      return { ok: false, statusCode: 400, message: "Nominal pembayaran tidak sesuai." };
    }
    order.status = "success";
    order.paidAt = order.paidAt || now;
    order.updatedAt = now;
    store.orders[order.orderId] = order;
    saveStore(store);
    statusCheckNextAllowedAt.delete(order.orderId);
    await activateSubscriptionForOrder(store, order, now);
  } else if (evt === "payment.expired" || statusVal === "expired") {
    if (order.status !== "success") {
      order.status = "expired";
      order.updatedAt = now;
      store.orders[order.orderId] = order;
      saveStore(store);
      statusCheckNextAllowedAt.delete(order.orderId);
      await syncOrderToSupabase(order);
    }
  } else if (evt === "payment.failed" || statusVal === "failed") {
    if (order.status !== "success") {
      order.status = "failed";
      order.updatedAt = now;
      store.orders[order.orderId] = order;
      saveStore(store);
      statusCheckNextAllowedAt.delete(order.orderId);
      await syncOrderToSupabase(order);
    }
  }

  return { ok: true, statusCode: 200, message: "OK" };
}
