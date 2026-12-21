import React, { useEffect } from "react";
import { ArrowLeft, CheckCircle2, Loader2, QrCode } from "lucide-react";

interface UpgradePlanPageProps {
  theme: "light" | "dark";
  geminiLocked: boolean;
  subscriptionExpiresAt?: number | string | null;
  isLoading: boolean;
  errorMessage: string | null;
  onClearError: () => void;
  onBack: () => void;
  onSubscribe: () => void;
}

export const AstroidIcon: React.FC<{ className?: string }> = ({
  className = "w-6 h-6",
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`lucide lucide-astroid preview-icon ${className}`}
    aria-hidden="true"
  >
    <path d="M12.983 21.186a1 1 0 0 1-1.966 0 10 10 0 0 0-8.203-8.203 1 1 0 0 1 0-1.966 10 10 0 0 0 8.203-8.203 1 1 0 0 1 1.966 0 10 10 0 0 0 8.203 8.203 1 1 0 0 1 0 1.966 10 10 0 0 0-8.203 8.203" />
  </svg>
);

export const UpgradePlanPage: React.FC<UpgradePlanPageProps> = ({
  theme,
  geminiLocked,
  subscriptionExpiresAt,
  isLoading,
  errorMessage,
  onClearError,
  onBack,
  onSubscribe,
}) => {
  const isDark = theme === "dark";

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onBack();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [onBack]);

  return (
    <div className="app-viewport-shell flex flex-col bg-[var(--claude-bg)] text-[var(--claude-text)] overflow-hidden">
      {/* Minimal Header: [←][Tingkatkan] */}
      <header
        className={`shrink-0 flex items-center gap-3 px-4 sm:px-6 h-14 border-b ${
          isDark
            ? "border-[#2F2E2A] bg-[#1F1E1C]"
            : "border-[#E9E6DD] bg-[#FAF9F5]"
        }`}
      >
        <button
          type="button"
          onClick={onBack}
          aria-label="Kembali"
          className={`inline-flex size-9 items-center justify-center rounded-full border transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)] ${
            isDark
              ? "border-[#3A3935] bg-[#262522] text-[#ECEAE4] hover:bg-[#31302C]"
              : "border-[#E2DFD6] bg-[#FFFFFF] text-[#1F1E1C] hover:bg-[#F2EFE7]"
          }`}
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <h1 className="text-[16px] sm:text-[17px] font-semibold tracking-tight">
          Tingkatkan
        </h1>
      </header>

      {/* Clean Centered Body */}
      <main className="flex-1 min-h-0 overflow-y-auto px-4 py-10 sm:px-6 sm:py-14 flex flex-col items-center justify-center">
        <div className="w-full max-w-md flex flex-col items-center">
          {/* Icon */}
          <div className="text-[#C25A38] dark:text-[#D97757]">
            <AstroidIcon className="w-12 h-12 sm:w-14 sm:h-14" />
          </div>

          {/* Heading */}
          <h2
            className={`mt-4 text-center font-[var(--font-display)] text-[28px] sm:text-[34px] font-normal leading-tight tracking-[-0.02em] ${
              isDark ? "text-[#F3F1EC]" : "text-[#1F1E1C]"
            }`}
          >
            Dapatkan Clint AI Plan
          </h2>

          {errorMessage && (
            <div
              role="alert"
              className="mt-5 w-full flex items-start justify-between gap-3 rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-[13px] text-red-700 dark:text-red-300"
            >
              <span className="leading-relaxed">{errorMessage}</span>
              <button
                type="button"
                onClick={onClearError}
                className="shrink-0 text-[12px] font-medium underline hover:no-underline cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}

          {/* Plan Card */}
          <div
            className={`mt-8 w-full rounded-2xl border p-6 sm:p-8 shadow-lg ${
              isDark
                ? "border-[#3E3E3A] bg-[#242320] text-[#ECEAE4]"
                : "border-[#E4E1D8] bg-[#FFFFFF] text-[#1F1E1C]"
            }`}
          >
            <div
              className={`flex items-start justify-between gap-4 border-b pb-5 ${
                isDark ? "border-[#34332F]" : "border-[#EAE7DF]"
              }`}
            >
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#C25A38] dark:text-[#D97757]">
                  {geminiLocked ? "Tersedia Sekarang" : "Paket Aktif"}
                </p>
                <h3 className="mt-0.5 font-[var(--font-display)] text-[26px] font-normal leading-tight tracking-[-0.02em]">
                  Plan
                </h3>
              </div>

              <div className="text-right">
                <div className="font-mono text-[26px] font-semibold tabular-nums leading-none">
                  50.000
                </div>
                <div
                  className={`mt-1 font-mono text-[12px] ${
                    isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"
                  }`}
                >
                  IDR / Bulan
                </div>
              </div>
            </div>

            <ul className="mt-6 space-y-3 text-[14px]">
              {[
                "Unlock Gemini, DeepSeek & GLM",
                "Context 3M",
                "Penalaran arsitektur kode, riset mendalam & pratinjau penuh",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="mt-0.5 size-4 shrink-0 text-[#C25A38] dark:text-[#D97757]"
                    strokeWidth={1.85}
                    aria-hidden="true"
                  />
                  <span className={isDark ? "text-[#E2E0D8]" : "text-[#2A2824]"}>
                    {item}
                  </span>
                </li>
              ))}
            </ul>

            {!geminiLocked && subscriptionExpiresAt && (
              <div
                className={`mt-5 rounded-xl border px-3.5 py-2.5 text-[12.5px] font-mono ${
                  isDark
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : "border-emerald-600/25 bg-emerald-50 text-emerald-800"
                }`}
              >
                Aktif hingga{" "}
                {new Date(subscriptionExpiresAt).toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </div>
            )}

            <button
              type="button"
              disabled={isLoading}
              onClick={onSubscribe}
              className="mt-7 w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-full bg-[#C25A38] px-6 py-3 text-[15px] font-medium text-white shadow-[0_8px_24px_rgba(194,90,56,0.26)] transition-all hover:bg-[#AE4D2D] disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D97757]"
            >
              {isLoading ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  <span>Menyiapkan...</span>
                </>
              ) : (
                <>
                  <QrCode className="size-4" aria-hidden="true" />
                  <span>{geminiLocked ? "Langganan" : "Perpanjang"}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
