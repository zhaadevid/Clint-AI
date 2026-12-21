import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { apiFetch } from "../lib/firebaseAuth";
import type { BillingOrder, SubscriptionStatus } from "../types/chat";
import { ClaudeLogo } from "./ClaudeLogo";

export type BillingCheckoutStep = "confirm" | "qris" | "receipt";

interface BillingCheckoutPageProps {
  order: BillingOrder;
  step: BillingCheckoutStep;
  theme: "light" | "dark";
  onBack: () => void;
  onStepChange: (nextStep: BillingCheckoutStep) => void;
  onOrderUpdated: (nextOrder: BillingOrder) => void;
  onSubscriptionUpdated: (nextSub: SubscriptionStatus) => void;
  onNewOrder: () => void;
  onEnterWorkspace: () => void;
}

function formatRupiahDots(amount: number): string {
  return Math.round(amount).toLocaleString("id-ID");
}

function AnimatedReceiptCheck({ isDark }: { isDark: boolean }) {
  const reduceMotion = useReducedMotion() ?? false;
  return (
    <motion.div
      initial={reduceMotion ? false : { scale: 0.8, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className={`mx-auto flex size-16 items-center justify-center rounded-full border ${
        isDark
          ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-400"
          : "border-emerald-600/25 bg-emerald-500/10 text-emerald-600"
      }`}
    >
      <svg
        viewBox="0 0 48 48"
        className="size-10"
        fill="none"
        aria-hidden="true"
      >
        <motion.circle
          cx="24"
          cy="24"
          r="20"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          initial={reduceMotion ? false : { pathLength: 0, opacity: 0.3 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
        />
        <motion.path
          d="M15 24.5L21.2 30.7L33.5 18.2"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={reduceMotion ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.38, delay: 0.22, ease: "easeOut" }}
        />
      </svg>
    </motion.div>
  );
}

export const BillingCheckoutPage: React.FC<BillingCheckoutPageProps> = ({
  order,
  step,
  theme,
  onBack,
  onStepChange,
  onOrderUpdated,
  onSubscriptionUpdated,
  onNewOrder,
  onEnterWorkspace,
}) => {
  const isDark = theme === "dark";
  const reduceMotion = useReducedMotion() ?? false;
  const [isInitiatingPay, setIsInitiatingPay] = useState(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [qrFallbackToDataUri, setQrFallbackToDataUri] = useState(false);
  const [qrImageBroken, setQrImageBroken] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  const checkInFlightRef = useRef(false);
  const localPollInFlightRef = useRef(false);
  const lastRemoteCheckRef = useRef(0);
  const cooldownSecondsRef = useRef(0);

  useEffect(() => {
    cooldownSecondsRef.current = cooldownSeconds;
  }, [cooldownSeconds]);

  useEffect(() => {
    setQrFallbackToDataUri(false);
    setQrImageBroken(false);
  }, [order.orderId, order.qrUrl, order.qrisImage]);

  // Countdown for manual check button cooldown
  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  const applyOrderResult = useCallback(
    (
      nextOrder: BillingOrder,
      nextSubscription?: SubscriptionStatus,
      manual = false,
      meta?: { throttled?: boolean; retryAfterSeconds?: number; message?: string }
    ) => {
      onOrderUpdated(nextOrder);
      if (nextSubscription) {
        onSubscriptionUpdated(nextSubscription);
      }
      if (nextOrder.status === "success") {
        setStatusNote(null);
        setCooldownSeconds(0);
        onStepChange("receipt");
      } else if (nextOrder.status === "expired") {
        setCooldownSeconds(0);
        setStatusNote("Masa berlaku kode QRIS telah habis.");
      } else if (nextOrder.status === "failed") {
        setCooldownSeconds(0);
        setStatusNote("Pembayaran dibatalkan atau gagal diproses.");
      } else if (meta?.throttled) {
        const waitSec = Math.max(1, meta.retryAfterSeconds ?? 20);
        setCooldownSeconds(waitSec);
        if (manual) {
          setStatusNote(
            meta.message ||
              `Status baru saja diperiksa. Pembayaran dipantau otomatis, coba cek manual lagi dalam ${waitSec} detik.`
          );
        }
      } else if (manual) {
        setCooldownSeconds(20);
        setStatusNote(
          "Pembayaran masih berstatus Pending. Silakan selesaikan scan QRIS."
        );
      }
    },
    [onOrderUpdated, onStepChange, onSubscriptionUpdated]
  );

  const handleInitiatePayment = async () => {
    if (isInitiatingPay) return;
    setErrorMsg(null);
    setStatusNote(null);
    setIsInitiatingPay(true);
    try {
      const res = await apiFetch(
        `/api/billing/orders/${encodeURIComponent(order.orderId)}/pay`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        order?: BillingOrder;
        error?: string;
      };
      if (!res.ok || !data.order) {
        throw new Error(
          data.error || `Gagal membuat pembayaran QRIS (HTTP ${res.status}).`
        );
      }
      onOrderUpdated(data.order);
      if (data.order.status === "success") {
        onStepChange("receipt");
      } else {
        setCooldownSeconds(0);
        lastRemoteCheckRef.current = Date.now();
        onStepChange("qris");
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Terjadi kendala saat menyiapkan QRIS."
      );
    } finally {
      setIsInitiatingPay(false);
    }
  };

  // Reads only our server/DB order record updated by BuatQris webhook (no upstream rate-limit cost)
  const syncOrderFromLocal = useCallback(async () => {
    if (localPollInFlightRef.current) return;
    localPollInFlightRef.current = true;
    try {
      const res = await apiFetch(
        `/api/billing/orders/${encodeURIComponent(order.orderId)}`
      );
      const data = (await res.json().catch(() => ({}))) as {
        order?: BillingOrder;
        subscription?: SubscriptionStatus;
      };
      if (!res.ok || !data.order) return;
      if (data.order.status !== "pending") {
        applyOrderResult(data.order, data.subscription, false);
      }
    } catch {
      // silent background sync
    } finally {
      localPollInFlightRef.current = false;
    }
  }, [order.orderId, applyOrderResult]);

  // Calls upstream BuatQris check_status through server-side cooldown guard
  const checkOrderStatus = useCallback(
    async (manual: boolean) => {
      if (checkInFlightRef.current) return;
      if (manual && cooldownSecondsRef.current > 0) return;
      checkInFlightRef.current = true;
      lastRemoteCheckRef.current = Date.now();
      if (manual) {
        setIsCheckingStatus(true);
        setErrorMsg(null);
      }
      try {
        const res = await apiFetch(
          `/api/billing/orders/${encodeURIComponent(order.orderId)}/status`
        );
        const data = (await res.json().catch(() => ({}))) as {
          order?: BillingOrder;
          subscription?: SubscriptionStatus;
          throttled?: boolean;
          retryAfterSeconds?: number;
          message?: string;
          error?: string;
        };
        if (!res.ok || !data.order) {
          if (manual) {
            throw new Error(
              data.error ||
                `Gagal memeriksa status pembayaran (HTTP ${res.status}).`
            );
          }
          return;
        }
        applyOrderResult(data.order, data.subscription, manual, {
          throttled: data.throttled,
          retryAfterSeconds: data.retryAfterSeconds,
          message: data.message,
        });
      } catch (err) {
        if (manual) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : "Gagal memeriksa status ke server."
          );
        }
      } finally {
        checkInFlightRef.current = false;
        if (manual) {
          setIsCheckingStatus(false);
        }
      }
    },
    [order.orderId, applyOrderResult]
  );

  // Fast local webhook sync (every 4s) + gentle upstream backup check (every 30s)
  useEffect(() => {
    if (step !== "qris" || order.status !== "pending") return;

    if (lastRemoteCheckRef.current === 0) {
      lastRemoteCheckRef.current = Date.now();
    }

    const localTimer = window.setInterval(() => {
      void syncOrderFromLocal();
    }, 4000);

    const backupRemoteTimer = window.setInterval(() => {
      if (Date.now() - lastRemoteCheckRef.current >= 28_000) {
        void checkOrderStatus(false);
      }
    }, 30_000);

    return () => {
      window.clearInterval(localTimer);
      window.clearInterval(backupRemoteTimer);
    };
  }, [step, order.status, syncOrderFromLocal, checkOrderStatus]);

  const activeQrSrc =
    (!qrFallbackToDataUri && order.qrUrl) || order.qrisImage || "";

  return (
    <div
      className={`min-h-[100dvh] w-full flex flex-col overflow-y-auto font-sans transition-colors ${
        isDark
          ? "bg-[#151515] text-[#ECEAE4]"
          : "bg-[#FAF9F5] text-[#1F1E1C]"
      }`}
    >
      {/* Top Bar */}
      <header
        className={`shrink-0 border-b px-4 py-3.5 sm:px-6 ${
          isDark
            ? "border-[#2D2C29] bg-[#151515]"
            : "border-[#E4E1D8] bg-[#FAF9F5]"
        }`}
      >
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ClaudeLogo className="size-5 text-[#D97757]" />
            <span className="font-[var(--font-display)] text-[17px] font-medium tracking-[-0.015em]">
              Clint AI
            </span>
          </div>

          {step !== "receipt" && (
            <button
              type="button"
              onClick={onBack}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                isDark
                  ? "border-[#3E3E3A] bg-[#1F1E1C] text-[#ECEAE4] hover:border-[#D97757]"
                  : "border-[#E4E1D8] bg-[#FFFFFF] text-[#1F1E1C] hover:border-[#C25A38]"
              }`}
            >
              <ArrowLeft className="size-3.5" />
              <span>Kembali</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Full-Screen Content */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:px-6 sm:py-12">
        <motion.div
          key={step}
          initial={reduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className={`w-full max-w-md rounded-2xl border p-6 sm:p-8 shadow-lg ${
            isDark
              ? "border-[#3E3E3A] bg-[#242320] text-[#ECEAE4]"
              : "border-[#E4E1D8] bg-[#FFFFFF] text-[#1F1E1C]"
          }`}
        >
          {step === "confirm" && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#C25A38] dark:text-[#D97757]">
                  Konfirmasi Pembayaran
                </p>
                <h1 className="font-[var(--font-display)] text-[26px] font-normal leading-tight tracking-[-0.02em]">
                  Paket Plan — 1 Bulan
                </h1>
                <p
                  className={`text-[13.5px] leading-relaxed ${
                    isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
                  }`}
                >
                  Akses penuh model Gemini dan Context 3M selama 30 hari.
                </p>
              </div>

              <div
                className={`divide-y rounded-xl border ${
                  isDark
                    ? "divide-[#34332F] border-[#3E3E3A] bg-[#1A1917]"
                    : "divide-[#EAE7DF] border-[#E4E1D8] bg-[#FAF9F5]"
                }`}
              >
                <div className="flex items-center justify-between gap-4 px-4 py-3 text-[13.5px]">
                  <span className={isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"}>
                    Jenis Transaksi
                  </span>
                  <span className="font-medium">{order.paymentMethod}</span>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3 text-[13.5px]">
                  <span className={isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"}>
                    Nominal
                  </span>
                  <span className="font-mono tabular-nums font-medium">
                    {formatRupiahDots(order.nominal)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3 text-[13.5px]">
                  <span className={isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"}>
                    Biaya Admin
                  </span>
                  <span className="font-mono tabular-nums font-medium">
                    {formatRupiahDots(order.adminFee)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3.5 text-[14.5px]">
                  <span className="font-semibold">Total Nominal</span>
                  <span className="font-mono tabular-nums font-semibold text-[#C25A38] dark:text-[#D97757]">
                    {formatRupiahDots(order.totalAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3 text-[13.5px]">
                  <span className={isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"}>
                    Status
                  </span>
                  <span className="font-mono text-[12.5px] font-medium text-amber-600 dark:text-amber-400">
                    Pending
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3 text-[13.5px]">
                  <span className={isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"}>
                    Order ID
                  </span>
                  <span className="font-mono text-[12.5px] tabular-nums font-medium select-all">
                    {order.orderId}
                  </span>
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-[13px] leading-relaxed text-red-600 dark:text-red-400">
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                disabled={isInitiatingPay}
                onClick={handleInitiatePayment}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-full bg-[#C25A38] px-6 py-3 text-[15px] font-medium text-white shadow-sm transition-all hover:bg-[#AE4D2D] disabled:opacity-60 cursor-pointer"
              >
                {isInitiatingPay ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    <span>Menyiapkan Qris...</span>
                  </>
                ) : (
                  <span>Membayar</span>
                )}
              </button>
            </div>
          )}

          {step === "qris" && (
            <div className="space-y-6 text-center">
              <div className="space-y-1">
                <h1 className="font-[var(--font-display)] text-[28px] font-normal tracking-[-0.02em]">
                  Qris
                </h1>
                <p className="font-mono text-[18px] font-semibold tabular-nums text-[#C25A38] dark:text-[#D97757]">
                  IDR {formatRupiahDots(order.totalAmount)}
                </p>
                <p
                  className={`font-mono text-[12px] tabular-nums ${
                    isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"
                  }`}
                >
                  Order ID: {order.orderId}
                </p>
              </div>

              {/* Real QRIS Code Frame from buatqris.site */}
              <div className="mx-auto flex flex-col items-center justify-center rounded-2xl border border-[#E4E1D8] bg-white p-5 shadow-xs">
                {activeQrSrc && !qrImageBroken ? (
                  <img
                    src={activeQrSrc}
                    alt={`Kode QRIS untuk ${order.orderId}`}
                    referrerPolicy="no-referrer"
                    onError={() => {
                      if (!qrFallbackToDataUri && order.qrisImage) {
                        setQrFallbackToDataUri(true);
                      } else {
                        setQrImageBroken(true);
                      }
                    }}
                    className="h-60 w-60 max-w-full object-contain select-none"
                  />
                ) : (
                  <div className="flex h-60 w-60 flex-col items-center justify-center gap-3 text-[#4A4741]">
                    <QrCode className="size-12 text-[#8E8A80]" />
                    <p className="text-[12.5px] leading-snug">
                      Gambar QRIS gagal dimuat di browser. Silakan coba buat order baru.
                    </p>
                  </div>
                )}
                <p className="mt-3 text-[11.5px] font-medium text-[#5E5B54]">
                  Pindai dengan aplikasi bank atau e-wallet pendukung QRIS
                </p>
              </div>

              {order.status === "pending" && (
                <div
                  className={`flex items-center justify-center gap-2 text-[12.5px] ${
                    isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"
                  }`}
                >
                  <RefreshCw className="size-3.5 animate-spin text-[#C25A38] dark:text-[#D97757]" />
                  <span>Menunggu konfirmasi pembayaran otomatis...</span>
                </div>
              )}

              {statusNote && (
                <div
                  className={`rounded-xl border px-4 py-2.5 text-[12.5px] ${
                    order.status === "expired" || order.status === "failed"
                      ? "border-red-500/35 bg-red-500/10 text-red-600 dark:text-red-400"
                      : isDark
                        ? "border-[#3E3E3A] bg-[#1A1917] text-[#CFCBC2]"
                        : "border-[#E4E1D8] bg-[#FAF9F5] text-[#4A4741]"
                  }`}
                >
                  {statusNote}
                </div>
              )}

              {errorMsg && (
                <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-[12.5px] text-red-600 dark:text-red-400">
                  {errorMsg}
                </div>
              )}

              <div className="space-y-2.5">
                {order.status === "expired" || order.status === "failed" ? (
                  <button
                    type="button"
                    onClick={onNewOrder}
                    className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-full bg-[#C25A38] px-6 py-3 text-[14.5px] font-medium text-white shadow-sm transition-all hover:bg-[#AE4D2D] cursor-pointer"
                  >
                    <span>Buat Order Baru</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isCheckingStatus || cooldownSeconds > 0}
                    onClick={() => void checkOrderStatus(true)}
                    className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-full bg-[#C25A38] px-6 py-3 text-[14.5px] font-medium text-white shadow-sm transition-all hover:bg-[#AE4D2D] disabled:opacity-60 cursor-pointer"
                  >
                    {isCheckingStatus ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        <span>Memeriksa status...</span>
                      </>
                    ) : cooldownSeconds > 0 ? (
                      <span>Tunggu {cooldownSeconds}d</span>
                    ) : (
                      <span>Cek status</span>
                    )}
                  </button>
                )}
              </div>
            </div>
          )}

          {step === "receipt" && (
            <div className="space-y-6">
              <div className="text-center space-y-3">
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#C25A38] dark:text-[#D97757]">
                  Digital Payment Receipt
                </p>

                <AnimatedReceiptCheck isDark={isDark} />

                <div className="space-y-1">
                  <h1 className="font-[var(--font-display)] text-[26px] font-normal tracking-[-0.02em]">
                    Pembayaran Berhasil
                  </h1>
                  <p className="font-mono text-[24px] font-semibold tabular-nums text-[#C25A38] dark:text-[#D97757]">
                    IDR {formatRupiahDots(order.totalAmount)}.00
                  </p>
                </div>
              </div>

              <div
                className={`divide-y rounded-xl border ${
                  isDark
                    ? "divide-[#34332F] border-[#3E3E3A] bg-[#1A1917]"
                    : "divide-[#EAE7DF] border-[#E4E1D8] bg-[#FAF9F5]"
                }`}
              >
                <div className="flex items-center justify-between gap-4 px-4 py-3 text-[13.5px]">
                  <span className={isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"}>
                    Jenis Transaksi
                  </span>
                  <span className="font-medium">{order.paymentMethod}</span>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3 text-[13.5px]">
                  <span className={isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"}>
                    Nominal
                  </span>
                  <span className="font-mono tabular-nums font-medium">
                    {formatRupiahDots(order.nominal)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3 text-[13.5px]">
                  <span className={isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"}>
                    Biaya Admin
                  </span>
                  <span className="font-mono tabular-nums font-medium">
                    {formatRupiahDots(order.adminFee)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3.5 text-[14.5px]">
                  <span className="font-semibold">Total Nominal</span>
                  <span className="font-mono tabular-nums font-semibold">
                    {formatRupiahDots(order.totalAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3 text-[13.5px]">
                  <span className={isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"}>
                    Status
                  </span>
                  <span className="font-mono text-[12.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                    Success
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3 text-[13.5px]">
                  <span className={isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"}>
                    Order ID
                  </span>
                  <span className="font-mono text-[12.5px] tabular-nums font-medium select-all">
                    {order.orderId}
                  </span>
                </div>
              </div>

              <div
                className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-[12.5px] ${
                  isDark
                    ? "border-emerald-500/25 bg-emerald-500/8 text-emerald-300"
                    : "border-emerald-600/20 bg-emerald-50 text-emerald-800"
                }`}
              >
                <ShieldCheck className="mt-0.5 size-4 shrink-0" />
                <span>
                  Model Gemini dan Context 3M aktif di akun Anda selama 1 bulan.
                </span>
              </div>

              <button
                type="button"
                onClick={onEnterWorkspace}
                className="w-full min-h-[46px] inline-flex items-center justify-center rounded-full bg-[#C25A38] px-6 py-3 text-[15px] font-medium text-white shadow-sm transition-all hover:bg-[#AE4D2D] cursor-pointer"
              >
                Masuk
              </button>
            </div>
          )}
        </motion.div>
      </main>
    </div>
  );
};

export default BillingCheckoutPage;
