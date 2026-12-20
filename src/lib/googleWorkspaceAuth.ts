import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from "firebase/auth";
import firebaseConfig from "../../firebase-applet-config.json";

export const GOOGLE_WORKSPACE_PRIMARY_URL = "https://clintai.biz.id";

export const GOOGLE_WORKSPACE_SCOPES = [
  "https://www.googleapis.com/auth/drive.readonly",
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/gmail.modify",
  "https://www.googleapis.com/auth/documents.readonly",
  "https://www.googleapis.com/auth/documents",
  "https://www.googleapis.com/auth/spreadsheets.readonly",
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/forms.body",
  "https://www.googleapis.com/auth/forms.responses.readonly",
  "https://www.googleapis.com/auth/meetings.space.readonly",
  "https://www.googleapis.com/auth/meetings.space.created",
  "https://www.googleapis.com/auth/youtube.readonly",
] as const;

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
// Strictly in-memory OAuth token cache — never stored in localStorage or sessionStorage
let cachedGoogleAccessToken: string | null = null;
let cachedGoogleUserEmail: string | null = null;

function resolveWorkspaceAuthDomain(): string {
  if (typeof window !== "undefined") {
    const host = window.location.hostname.toLowerCase();
    if (host === "clintai.biz.id" || host === "www.clintai.biz.id") {
      return "clintai.biz.id";
    }
  }
  return firebaseConfig.projectId
    ? `${firebaseConfig.projectId}.firebaseapp.com`
    : firebaseConfig.authDomain;
}

function ensureFirebaseAuth(): Auth {
  if (!cachedApp) {
    const effectiveConfig = {
      ...firebaseConfig,
      authDomain: resolveWorkspaceAuthDomain(),
    };
    cachedApp = getApps().length > 0 ? getApp() : initializeApp(effectiveConfig);
  }
  if (!cachedAuth) {
    cachedAuth = getAuth(cachedApp);
  }
  return cachedAuth;
}

export function subscribeGoogleWorkspaceAuth(
  listener: (user: { email: string | null; hasToken: boolean }) => void
): () => void {
  try {
    const auth = ensureFirebaseAuth();
    return onAuthStateChanged(auth, (user: User | null) => {
      if (!user) {
        cachedGoogleAccessToken = null;
        cachedGoogleUserEmail = null;
      } else {
        cachedGoogleUserEmail = user.email || user.displayName || "Akun Google";
      }
      listener({
        email: cachedGoogleUserEmail,
        hasToken: Boolean(cachedGoogleAccessToken),
      });
    });
  } catch {
    return () => undefined;
  }
}

export function getGoogleWorkspaceToken(): string | null {
  return cachedGoogleAccessToken;
}

export function getGoogleWorkspaceEmail(): string | null {
  return cachedGoogleUserEmail;
}

export function clearGoogleWorkspaceMemoryToken(): void {
  cachedGoogleAccessToken = null;
}

export async function signInGoogleWorkspace(): Promise<{
  accessToken: string;
  email: string;
}> {
  const auth = ensureFirebaseAuth();
  const provider = new GoogleAuthProvider();
  for (const scope of GOOGLE_WORKSPACE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: "consent select_account",
  });

  let result;
  try {
    result = await signInWithPopup(auth, provider);
  } catch (err) {
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code?: unknown }).code || "")
        : "";
    const msg = err instanceof Error ? err.message : String(err || "");
    if (
      code.includes("access-denied") ||
      /access_denied|verification process|developer-approved testers|403/i.test(msg)
    ) {
      throw new Error(
        "Akses Google diblokir (403: Testing Mode). Tambahkan email Google Anda ke Google Cloud Console > Google Auth Platform (OAuth consent screen) > Audience > Test users, atau ubah status aplikasi ke Publish."
      );
    }
    throw err;
  }
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const token = credential?.accessToken;
  if (!token) {
    throw new Error(
      "Token akses Google Workspace tidak diterima. Pastikan izin Google Workspace disetujui."
    );
  }
  cachedGoogleAccessToken = token;
  cachedGoogleUserEmail =
    result.user.email || result.user.displayName || "Akun Google";

  return {
    accessToken: token,
    email: cachedGoogleUserEmail,
  };
}

export async function signOutGoogleWorkspace(): Promise<void> {
  cachedGoogleAccessToken = null;
  cachedGoogleUserEmail = null;
}
