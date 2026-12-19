import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAnalytics, isSupported as isAnalyticsSupported, type Analytics } from "firebase/analytics";
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type Auth,
  type User,
} from "firebase/auth";
import firebaseConfig from "../../firebase-applet-config.json";

export interface AuthUserSummary {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  providerId: string;
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedAnalytics: Analytics | null = null;
let analyticsInitStarted = false;

function ensureFirebaseApp(): FirebaseApp {
  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  }
  if (!analyticsInitStarted && typeof window !== "undefined") {
    analyticsInitStarted = true;
    void isAnalyticsSupported()
      .then((supported) => {
        if (supported && cachedApp && !cachedAnalytics) {
          cachedAnalytics = getAnalytics(cachedApp);
        }
      })
      .catch(() => {
        // Ignore analytics blocked by browser / ad blocker / sandbox iframe
      });
  }
  return cachedApp;
}

function getFirebaseAuth(): Auth {
  const app = ensureFirebaseApp();
  if (!cachedAuth) {
    cachedAuth = getAuth(app);
  }
  return cachedAuth;
}

function toSummary(user: User): AuthUserSummary {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
    emailVerified: user.emailVerified,
    providerId: user.providerData[0]?.providerId || "firebase",
  };
}

export function mapFirebaseAuthError(err: unknown): string {
  const code =
    err && typeof err === "object" && "code" in err
      ? String((err as { code?: unknown }).code || "")
      : "";
  switch (code) {
    case "auth/invalid-email":
      return "Format email tidak valid.";
    case "auth/user-disabled":
      return "Akun ini sedang dinonaktifkan.";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "Email atau kata sandi tidak cocok.";
    case "auth/email-already-in-use":
      return "Email ini sudah terdaftar. Silakan masuk.";
    case "auth/weak-password":
      return "Kata sandi minimal 8 karakter dengan kombinasi huruf dan angka.";
    case "auth/operation-not-allowed":
      return "Metode masuk Email/Kata Sandi belum diaktifkan di Firebase Console. Gunakan Masuk dengan Google atau aktifkan Email/Password di Authentication > Sign-in method.";
    case "auth/popup-closed-by-user":
      return "Jendela masuk Google ditutup sebelum selesai.";
    case "auth/popup-blocked":
      return "Pop-up diblokir oleh peramban. Izinkan pop-up untuk melanjutkan.";
    case "auth/too-many-requests":
      return "Terlalu banyak percobaan. Tunggu beberapa saat lalu coba lagi.";
    case "auth/network-request-failed":
      return "Koneksi jaringan gagal. Periksa internet Anda.";
    default:
      return err instanceof Error && err.message
        ? err.message
        : "Gagal memproses autentikasi.";
  }
}

export function subscribeAuthState(
  callback: (user: AuthUserSummary | null, ready: boolean) => void
): () => void {
  try {
    const auth = getFirebaseAuth();
    return onAuthStateChanged(auth, (user) => {
      callback(user ? toSummary(user) : null, true);
    });
  } catch {
    callback(null, true);
    return () => undefined;
  }
}

export async function getCurrentIdToken(forceRefresh = false): Promise<string | null> {
  try {
    const auth = getFirebaseAuth();
    const user = auth.currentUser;
    if (!user) return null;
    return await user.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export async function signInWithGoogle(): Promise<AuthUserSummary> {
  const auth = getFirebaseAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const cred = await signInWithPopup(auth, provider);
  return toSummary(cred.user);
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<AuthUserSummary> {
  const auth = getFirebaseAuth();
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return toSummary(cred.user);
}

export async function signUpWithEmail(params: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthUserSummary> {
  const auth = getFirebaseAuth();
  const cred = await createUserWithEmailAndPassword(
    auth,
    params.email.trim(),
    params.password
  );
  const cleanName = params.name.trim().slice(0, 80);
  if (cleanName) {
    await updateProfile(cred.user, { displayName: cleanName });
  }
  return toSummary(auth.currentUser || cred.user);
}

export async function sendResetPasswordEmail(email: string): Promise<void> {
  const auth = getFirebaseAuth();
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutUser(): Promise<void> {
  const auth = getFirebaseAuth();
  await signOut(auth);
}

export async function syncAuthenticatedProfile(): Promise<{
  synced: boolean;
  supabaseConfigured: boolean;
  error?: string;
}> {
  const token = await getCurrentIdToken();
  if (!token) {
    return { synced: false, supabaseConfigured: false, error: "Sesi belum tersedia." };
  }
  const res = await fetch("/api/auth/sync", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
  });
  const data = (await res.json().catch(() => ({}))) as {
    synced?: boolean;
    supabaseConfigured?: boolean;
    error?: string;
  };
  if (!res.ok) {
    return {
      synced: false,
      supabaseConfigured: Boolean(data.supabaseConfigured),
      error: data.error || "Gagal menyinkronkan profil.",
    };
  }
  return {
    synced: Boolean(data.synced),
    supabaseConfigured: Boolean(data.supabaseConfigured),
  };
}

/**
 * Authenticated fetch wrapper for same-origin `/api/*` calls.
 * Attaches the signed-in user's Firebase ID Token without mutating `window.fetch`.
 */
export async function apiFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const headers = new Headers(
    init?.headers ?? (input instanceof Request ? input.headers : undefined)
  );
  if (!headers.has("Authorization") && !headers.has("X-Firebase-Auth")) {
    const token = await getCurrentIdToken(false);
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }
  return fetch(input, { ...init, headers });
}

/**
 * Kept as a safe no-op for backward compatibility; browsers/sandboxes may expose
 * `window.fetch` as a read-only getter.
 */
export function installApiAuthFetchInterceptor(): void {
  // Intentionally does not mutate window.fetch
}
