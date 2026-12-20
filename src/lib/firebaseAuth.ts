import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAnalytics, isSupported as isAnalyticsSupported, type Analytics } from "firebase/analytics";
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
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

const REDIRECT_PENDING_KEY = "clint_auth_redirect_pending_v1";

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedAnalytics: Analytics | null = null;
let analyticsInitStarted = false;
let persistenceInitStarted = false;

function resolveEffectiveFirebaseConfig() {
  // Always use the default Firebase project authDomain (<projectId>.firebaseapp.com)
  // so Google OAuth always receives the registered https://<projectId>.firebaseapp.com/__/auth/handler
  // redirect_uri instead of triggering Error 400: redirect_uri_mismatch on custom domains.
  const effectiveAuthDomain = firebaseConfig.projectId
    ? `${firebaseConfig.projectId}.firebaseapp.com`
    : firebaseConfig.authDomain;

  return {
    ...firebaseConfig,
    authDomain: effectiveAuthDomain,
  };
}

function ensureFirebaseApp(): FirebaseApp {
  if (!cachedApp) {
    cachedApp =
      getApps().length > 0 ? getApp() : initializeApp(resolveEffectiveFirebaseConfig());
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

let persistencePromise: Promise<void> | null = null;

function ensureAuthPersistence(auth: Auth): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (!persistencePromise) {
    persistencePromise = setPersistence(auth, browserLocalPersistence).catch(
      () => undefined
    );
  }
  return persistencePromise;
}

function getFirebaseAuth(): Auth {
  const app = ensureFirebaseApp();
  if (!cachedAuth) {
    cachedAuth = getAuth(app);
    if (!persistenceInitStarted && typeof window !== "undefined") {
      persistenceInitStarted = true;
      void ensureAuthPersistence(cachedAuth);
    }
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
      return "Metode masuk ini belum diaktifkan di Firebase Console.";
    case "auth/unauthorized-domain":
      return "Domain saat ini belum didaftarkan di Authorized Domains Firebase Console. Tambahkan domain ini atau masuk lewat clintai.biz.id.";
    case "auth/account-exists-with-different-credential":
      return "Email ini sudah terdaftar dengan metode masuk berbeda.";
    case "auth/popup-closed-by-user":
      return "Jendela masuk Google terputus sebelum selesai. Jika Anda tidak menutupnya, peramban atau mode pratinjau memutus koneksi jendela pop-up — buka langsung di tab browser utama atau masuk dengan Email & Kata Sandi.";
    case "auth/cancelled-popup-request":
      return "Permintaan pop-up sebelumnya dibatalkan. Silakan klik Masuk dengan Google lagi.";
    case "auth/popup-blocked":
      return "Pop-up diblokir peramban. Mengalihkan ke halaman masuk Google...";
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

export function hasPendingRedirectLogin(): boolean {
  try {
    return typeof sessionStorage !== "undefined" && sessionStorage.getItem(REDIRECT_PENDING_KEY) === "1";
  } catch {
    return false;
  }
}

export function clearPendingRedirectLogin(): void {
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.removeItem(REDIRECT_PENDING_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

export async function consumeRedirectAuthResult(): Promise<{
  user: AuthUserSummary | null;
  hadPendingRedirect: boolean;
  error?: string;
}> {
  const hadPendingRedirect = hasPendingRedirectLogin();
  try {
    const auth = getFirebaseAuth();
    await ensureAuthPersistence(auth);
    const res = await getRedirectResult(auth);
    clearPendingRedirectLogin();
    if (res?.user) {
      return { user: toSummary(res.user), hadPendingRedirect: true };
    }
    if (hadPendingRedirect && auth.currentUser) {
      return { user: toSummary(auth.currentUser), hadPendingRedirect: true };
    }
    if (hadPendingRedirect) {
      return {
        user: null,
        hadPendingRedirect: true,
        error:
          "Sesi masuk Google tidak terbaca setelah pengalihan karena pembatasan cookie/storage peramban. Pastikan tidak memakai mode samaran, atau masuk dengan Email & Kata Sandi.",
      };
    }
    return { user: null, hadPendingRedirect: false };
  } catch (err) {
    clearPendingRedirectLogin();
    return {
      user: null,
      hadPendingRedirect,
      error: mapFirebaseAuthError(err),
    };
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

export async function signInWithGoogle(): Promise<
  { status: "signed_in"; user: AuthUserSummary } | { status: "redirecting" }
> {
  const auth = getFirebaseAuth();
  await ensureAuthPersistence(auth);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  const startedAt = Date.now();
  try {
    const cred = await signInWithPopup(auth, provider);
    clearPendingRedirectLogin();
    return { status: "signed_in", user: toSummary(cred.user) };
  } catch (err) {
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code?: unknown }).code || "")
        : "";
    const elapsedMs = Date.now() - startedAt;
    // Fallback to redirect flow on top-level windows when popups are blocked or
    // immediately severed by mobile browser/COOP policies before user interaction.
    const isTopWindow = typeof window !== "undefined" && window.self === window.top;
    const isImmediatePopupSever = code === "auth/popup-closed-by-user" && elapsedMs < 4000;
    if (
      isTopWindow &&
      (code === "auth/popup-blocked" ||
        code === "auth/operation-not-supported-in-this-environment" ||
        isImmediatePopupSever)
    ) {
      try {
        sessionStorage.setItem(REDIRECT_PENDING_KEY, "1");
      } catch {
        // Ignore storage quota failure
      }
      await signInWithRedirect(auth, provider);
      return { status: "redirecting" };
    }
    throw err;
  }
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<AuthUserSummary> {
  const auth = getFirebaseAuth();
  await ensureAuthPersistence(auth);
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return toSummary(cred.user);
}

export async function signUpWithEmail(params: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthUserSummary> {
  const auth = getFirebaseAuth();
  await ensureAuthPersistence(auth);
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
  clearPendingRedirectLogin();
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
  return fetch(input, { ...init, credentials: init?.credentials ?? "include", headers });
}

/**
 * Kept as a safe no-op for backward compatibility; browsers/sandboxes may expose
 * `window.fetch` as a read-only getter.
 */
export function installApiAuthFetchInterceptor(): void {
  // Intentionally does not mutate window.fetch
}
