import crypto from "node:crypto";

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;
const SALT_BYTES = 32;
const MAX_MEM = 64 * 1024 * 1024;

function scryptDerive(
  password: string,
  salt: Buffer,
  keyLen: number,
  options: crypto.ScryptOptions
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keyLen, options, (err, derivedKey) => {
      if (err) {
        reject(err);
      } else {
        resolve(derivedKey);
      }
    });
  });
}

export interface HashedPasswordRecord {
  /** Encoded string: scrypt$N$r$p$<saltHex>$<hashHex> */
  encoded: string;
  /** Hex-encoded random per-user salt */
  saltHex: string;
  /** Hex-encoded derived key */
  hashHex: string;
  /** Algorithm identifier stored in DB */
  algorithm: "scrypt-v1";
}

export function validatePasswordStrength(password: string): {
  valid: boolean;
  reason?: string;
} {
  if (typeof password !== "string" || password.length < 8) {
    return { valid: false, reason: "Kata sandi minimal 8 karakter." };
  }
  if (password.length > 256) {
    return { valid: false, reason: "Kata sandi terlalu panjang (maksimal 256 karakter)." };
  }
  const hasLetter = /[a-zA-Z]/.test(password);
  const hasNumber = /\d/.test(password);
  if (!hasLetter || !hasNumber) {
    return {
      valid: false,
      reason: "Kata sandi harus mengandung kombinasi huruf dan angka.",
    };
  }
  return { valid: true };
}

/**
 * Hashes a user password with scrypt + unique random 32-byte salt per user.
 * Never stores or logs plaintext passwords.
 */
export async function hashPassword(password: string): Promise<HashedPasswordRecord> {
  const salt = crypto.randomBytes(SALT_BYTES);
  const derived = await scryptDerive(password, salt, KEY_LENGTH, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: MAX_MEM,
  });

  const saltHex = salt.toString("hex");
  const hashHex = derived.toString("hex");
  return {
    encoded: `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${saltHex}$${hashHex}`,
    saltHex,
    hashHex,
    algorithm: "scrypt-v1",
  };
}

/**
 * Constant-time password verification against an encoded scrypt hash string
 * or separate saltHex + hashHex values stored in PostgreSQL.
 */
export async function verifyPassword(
  password: string,
  stored: string | { saltHex: string; hashHex: string }
): Promise<boolean> {
  if (typeof password !== "string" || !password) return false;

  let n = SCRYPT_N;
  let r = SCRYPT_R;
  let p = SCRYPT_P;
  let saltHex = "";
  let hashHex = "";

  if (typeof stored === "string") {
    const parts = stored.split("$");
    if (parts.length !== 6 || parts[0] !== "scrypt") return false;
    n = Number(parts[1]);
    r = Number(parts[2]);
    p = Number(parts[3]);
    saltHex = parts[4];
    hashHex = parts[5];
  } else {
    saltHex = stored.saltHex;
    hashHex = stored.hashHex;
  }

  if (
    !Number.isInteger(n) ||
    !Number.isInteger(r) ||
    !Number.isInteger(p) ||
    n < 1024 ||
    n > 131072 ||
    r < 1 ||
    r > 32 ||
    p < 1 ||
    p > 8 ||
    !/^[0-9a-f]{32,128}$/i.test(saltHex) ||
    !/^[0-9a-f]{64,256}$/i.test(hashHex)
  ) {
    return false;
  }

  const salt = Buffer.from(saltHex, "hex");
  const expected = Buffer.from(hashHex, "hex");
  const derived = await scryptDerive(password, salt, expected.length, {
    N: n,
    r,
    p,
    maxmem: MAX_MEM,
  });

  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

let ephemeralAuditSalt: string | null = null;

/**
 * One-way SHA-256 HMAC hash with server salt for privacy-preserving logs/identifiers.
 */
export function hashWithServerSalt(value: string): string {
  const fromEnv = (process.env.AUDIT_HASH_SALT || "").trim();
  if (!fromEnv && !ephemeralAuditSalt) {
    ephemeralAuditSalt = crypto.randomBytes(32).toString("hex");
  }
  const salt = fromEnv || ephemeralAuditSalt!;
  return crypto.createHmac("sha256", salt).update(value).digest("hex");
}
