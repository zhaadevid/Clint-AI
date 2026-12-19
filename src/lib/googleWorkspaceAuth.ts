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

export const GOOGLE_WORKSPACE_SCOPES = [
  "https://www.googleapis.com/auth/drive.readonly",
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/gmail.modify",
] as const;

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
// Strictly in-memory OAuth token cache — never stored in localStorage or sessionStorage
let cachedGoogleAccessToken: string | null = null;
let cachedGoogleUserEmail: string | null = null;

function ensureFirebaseAuth(): Auth {
  if (!cachedApp) {
    const effectiveConfig = firebaseConfig.projectId
      ? { ...firebaseConfig, authDomain: `${firebaseConfig.projectId}.firebaseapp.com` }
      : firebaseConfig;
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

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const token = credential?.accessToken;
  if (!token) {
    throw new Error(
      "Token akses Google Workspace tidak diterima. Pastikan izin Drive dan Calendar disetujui."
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
  try {
    const auth = ensureFirebaseAuth();
    await signOut(auth);
  } catch {
    // ignore sign-out error if auth wasn't active
  }
}
