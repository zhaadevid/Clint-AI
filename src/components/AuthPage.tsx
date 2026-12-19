import React, { useState } from "react";
import { motion, type Variants } from "motion/react";
import { ArrowLeft, Eye, EyeOff, Loader2 } from "lucide-react";
import { ClaudeLogo } from "./ClaudeLogo";
import { VantaCloudsBackground } from "./VantaCloudsBackground";
import {
  mapFirebaseAuthError,
  sendResetPasswordEmail,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
  syncAuthenticatedProfile,
  type AuthUserSummary,
} from "../lib/firebaseAuth";

const GoogleIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" {...props}>
    <path
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      fill="#4285F4"
    />
    <path
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.16v2.84C3.99 20.53 7.7 23 12 23z"
      fill="#34A853"
    />
    <path
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.16C1.43 8.55 1 10.22 1 12s.43 3.45 1.16 4.93l3.68-2.84z"
      fill="#FBBC05"
    />
    <path
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.16 7.07l3.68 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      fill="#EA4335"
    />
  </svg>
);

export interface AuthPageProps {
  theme?: "light" | "dark";
  initialMode?: "login" | "signup";
  initialError?: string | null;
  onBack?: () => void;
  onAuthenticated: (user: AuthUserSummary) => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  theme = "light",
  initialMode = "login",
  initialError = null,
  onBack,
  onAuthenticated,
}) => {
  const isDark = theme === "dark";
  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(initialError);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.08, delayChildren: 0.12 },
    },
  };

  const itemVariants: Variants = {
    hidden: { opacity: 0, y: 14 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { type: "spring", stiffness: 300, damping: 26 },
    },
  };

  const finishAuth = async (user: AuthUserSummary) => {
    try {
      await syncAuthenticatedProfile();
    } catch {
      // Allow sign-in even if Supabase env vars are not configured yet
    }
    onAuthenticated(user);
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setGoogleLoading(true);
    try {
      const result = await signInWithGoogle();
      if (result.status === "redirecting") {
        setStatusMsg("Mengalihkan ke halaman masuk Google...");
        return;
      }
      await finishAuth(result.user);
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg("Masukkan alamat email yang valid.");
      return;
    }
    if (password.length < 8) {
      setErrorMsg("Kata sandi minimal 8 karakter.");
      return;
    }
    if (mode === "signup") {
      if (name.trim().length < 2) {
        setErrorMsg("Masukkan nama lengkap minimal 2 karakter.");
        return;
      }
      if (!termsAccepted) {
        setErrorMsg("Setujui Ketentuan Layanan dan Kebijakan Privasi terlebih dahulu.");
        return;
      }
    }

    setLoading(true);
    try {
      const user =
        mode === "signup"
          ? await signUpWithEmail({
              name: name.trim(),
              email: cleanEmail,
              password,
            })
          : await signInWithEmail(cleanEmail, password);
      await finishAuth(user);
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg("Masukkan email Anda terlebih dahulu untuk reset kata sandi.");
      return;
    }
    setLoading(true);
    try {
      await sendResetPasswordEmail(cleanEmail);
      setStatusMsg("Tautan reset kata sandi telah dikirim ke email Anda.");
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const inputClass = `w-full rounded-full border px-5 py-3 text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-[#D97757]/25 ${
    isDark
      ? "border-[#3E3E3A] bg-[#1F1E1C] text-[#ECEAE4] placeholder:text-[#7E7B73] focus:border-[#D97757]"
      : "border-[#E4E1D8] bg-[#FFFFFF] text-[#1F1E1C] placeholder:text-[#9A958B] focus:border-[#C25A38]"
  }`;

  const isBusy = loading || googleLoading;

  return (
    <div
      className={`fixed inset-0 h-[100dvh] w-full overflow-y-auto overflow-x-hidden overscroll-y-contain font-sans antialiased transition-colors ${
        isDark
          ? "bg-[#151515] text-[#ECEAE4] selection:bg-[#D97757]/30 selection:text-white"
          : "bg-[#FAF9F5] text-[#1F1E1C] selection:bg-[#D97757]/20 selection:text-[#1F1E1C]"
      }`}
    >
      <div className="relative flex min-h-full w-full">
        {/* Left Form Section */}
      <div className="relative flex w-full flex-col lg:w-1/2">
        {/* Header Branding */}
        <div className="flex items-center justify-between p-5 sm:p-8">
          <div className="inline-flex items-center gap-2.5">
            <ClaudeLogo className="size-6 text-[#D97757]" />
            <span className="font-[var(--font-display)] text-lg sm:text-xl font-medium tracking-[-0.02em]">
              Clint AI
            </span>
          </div>

          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                isDark
                  ? "border-[#3E3E3A] bg-[#1F1E1C] text-[#CFCBC2] hover:text-[#ECEAE4] hover:border-[#D97757]"
                  : "border-[#E4E1D8] bg-[#FFFFFF] text-[#5E5B54] hover:text-[#1F1E1C] hover:border-[#C25A38]"
              }`}
            >
              <ArrowLeft className="size-3.5" />
              <span>Kembali</span>
            </button>
          )}
        </div>

        {/* Form Container */}
        <div className="flex flex-1 items-center justify-center px-6 pb-10 pt-2 sm:px-10">
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="w-full max-w-[420px]"
          >
            {/* Titles */}
            <motion.div variants={itemVariants} className="mb-6 text-center">
              <h1 className="font-[var(--font-display)] mb-1.5 text-3xl sm:text-4xl font-normal tracking-tight">
                {mode === "signup" ? "Buat Akun Anda" : "Masuk ke Clint AI"}
              </h1>
              <p
                className={`text-sm ${
                  isDark ? "text-[#9E9C95]" : "text-[#5E5B54]"
                }`}
              >
                {mode === "signup"
                  ? "Simpan riwayat kerja dan sinkronisasi proyek dengan aman."
                  : "Lanjutkan ruang kerja dan riwayat proyek Anda."}
              </p>
            </motion.div>

            {/* Google Login Button */}
            <motion.div variants={itemVariants} className="mb-4">
              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                disabled={isBusy}
                className={`flex w-full cursor-pointer items-center justify-center gap-3 rounded-full border px-6 py-3 text-sm font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                  isDark
                    ? "border-[#3E3E3A] bg-[#1F1E1C] text-[#ECEAE4] hover:bg-[#2A2926]"
                    : "border-[#E4E1D8] bg-[#FFFFFF] text-[#1F1E1C] hover:bg-[#F3F1EC]"
                }`}
              >
                {googleLoading ? (
                  <Loader2 className="size-4 animate-spin text-[#D97757]" />
                ) : (
                  <GoogleIcon className="text-lg" />
                )}
                <span>
                  {mode === "signup" ? "Daftar dengan Google" : "Masuk dengan Google"}
                </span>
              </button>
            </motion.div>

            {/* Divider */}
            <motion.div
              variants={itemVariants}
              className="relative mb-5 flex items-center"
            >
              <div
                className={`grow border-t ${
                  isDark ? "border-[#2D2C29]" : "border-[#E4E1D8]"
                }`}
              />
              <span
                className={`px-4 text-xs uppercase tracking-[0.12em] ${
                  isDark ? "text-[#8B867F]" : "text-[#78746B]"
                }`}
              >
                atau
              </span>
              <div
                className={`grow border-t ${
                  isDark ? "border-[#2D2C29]" : "border-[#E4E1D8]"
                }`}
              />
            </motion.div>

            {/* Form */}
            <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4" noValidate>
              {mode === "signup" && (
                <motion.div variants={itemVariants} className="flex flex-col gap-1.5">
                  <label htmlFor="auth-name" className="text-xs font-medium">
                    Nama Lengkap
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    autoComplete="name"
                    placeholder="Masukkan nama Anda"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    disabled={isBusy}
                    className={inputClass}
                  />
                </motion.div>
              )}

              <motion.div variants={itemVariants} className="flex flex-col gap-1.5">
                <label htmlFor="auth-email" className="text-xs font-medium">
                  Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  placeholder="nama@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isBusy}
                  className={inputClass}
                />
              </motion.div>

              <motion.div variants={itemVariants} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="auth-password" className="text-xs font-medium">
                    Kata Sandi
                  </label>
                  {mode === "login" && (
                    <button
                      type="button"
                      onClick={() => void handleForgotPassword()}
                      disabled={isBusy}
                      className={`text-xs font-medium cursor-pointer hover:underline ${
                        isDark ? "text-[#D97757]" : "text-[#C25A38]"
                      }`}
                    >
                      Lupa kata sandi?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    placeholder="Minimal 8 karakter"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={isBusy}
                    className={`${inputClass} pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                    className={`absolute right-3.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer transition-colors ${
                      isDark
                        ? "text-[#8B867F] hover:text-[#ECEAE4]"
                        : "text-[#78746B] hover:text-[#1F1E1C]"
                    }`}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </motion.div>

              {mode === "signup" && (
                <motion.div variants={itemVariants} className="flex items-start gap-2.5 pt-0.5">
                  <input
                    id="auth-terms"
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(e) => setTermsAccepted(e.target.checked)}
                    disabled={isBusy}
                    className="mt-0.5 h-4 w-4 rounded border-[#D8D4C9] accent-[#C25A38] cursor-pointer"
                  />
                  <label
                    htmlFor="auth-terms"
                    className={`text-xs leading-relaxed cursor-pointer ${
                      isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
                    }`}
                  >
                    Saya menyetujui Ketentuan Layanan dan Kebijakan Privasi Clint AI.
                  </label>
                </motion.div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-xs leading-relaxed text-red-700 dark:text-red-300"
                >
                  {errorMsg}
                </div>
              )}

              {statusMsg && (
                <div
                  role="status"
                  className="rounded-xl border border-emerald-600/30 bg-emerald-600/10 px-4 py-2.5 text-xs leading-relaxed text-emerald-800 dark:text-emerald-300"
                >
                  {statusMsg}
                </div>
              )}

              <motion.div variants={itemVariants} className="mt-1">
                <button
                  type="submit"
                  disabled={isBusy}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#C25A38] px-6 py-3.5 text-sm font-medium text-white shadow-sm transition-all hover:bg-[#AE4D2D] active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {loading && <Loader2 className="size-4 animate-spin" />}
                  <span>{mode === "signup" ? "Daftar" : "Masuk"}</span>
                </button>
              </motion.div>
            </form>

            {/* Footer Toggle */}
            <motion.div
              variants={itemVariants}
              className={`mt-6 text-center text-sm ${
                isDark ? "text-[#9E9C95]" : "text-[#5E5B54]"
              }`}
            >
              {mode === "signup" ? "Sudah punya akun? " : "Belum punya akun? "}
              <button
                type="button"
                onClick={() => {
                  setMode(mode === "signup" ? "login" : "signup");
                  setErrorMsg(null);
                  setStatusMsg(null);
                }}
                className={`cursor-pointer font-semibold hover:underline ${
                  isDark ? "text-[#ECEAE4]" : "text-[#1F1E1C]"
                }`}
              >
                {mode === "signup" ? "Masuk" : "Daftar"}
              </button>
            </motion.div>
          </motion.div>
        </div>
      </div>

      {/* Right Visual Section (Vanta CLOUDS matching Clint AI palette) */}
      <div className="hidden lg:block lg:w-1/2 p-4">
        <div
          className={`relative h-full w-full overflow-hidden rounded-[2rem] border ${
            isDark ? "border-[#2D2C29]" : "border-[#E4E1D8]"
          }`}
        >
          <VantaCloudsBackground isDark={isDark} />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background: isDark
                ? "linear-gradient(to top, rgba(21,21,21,0.78) 0%, rgba(21,21,21,0.18) 55%, rgba(21,21,21,0.28) 100%)"
                : "linear-gradient(to top, rgba(250,249,245,0.82) 0%, rgba(250,249,245,0.12) 55%, rgba(250,249,245,0.18) 100%)",
            }}
          />
          <div className="absolute inset-x-0 bottom-0 p-10">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#C25A38] dark:text-[#D97757]">
              Ruang Kerja Terarah
            </p>
            <h2
              className={`mt-2 font-[var(--font-display)] text-3xl font-light leading-tight ${
                isDark ? "text-[#ECEAE4]" : "text-[#1F1E1C]"
              }`}
            >
              Riset, tulis kode, dan uji dalam satu alur kerja.
            </h2>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
};

export default AuthPage;
