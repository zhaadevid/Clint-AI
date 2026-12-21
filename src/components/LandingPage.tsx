import React, { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from "motion/react";
import {
  Bot,
  CheckCircle2,
  Code2,
  Globe,
  Menu,
  Moon,
  QrCode,
  ShieldCheck,
  Sun,
  Terminal,
  X,
} from "lucide-react";
import { WorkspaceMode } from "../types/chat";
import { ClaudeLogo } from "./ClaudeLogo";
import {
  PromptAgentOption,
  PromptAgentTextarea,
  PromptAppType,
} from "./PromptAgentTextarea";
import { VantaCloudsBackground } from "./VantaCloudsBackground";

export interface LandingPageProps {
  savedConversationsCount: number;
  theme?: "light" | "dark";
  appType?: PromptAppType;
  onChangeAppType?: (appType: PromptAppType) => void;
  selectedModel?: string;
  onSelectModel?: (modelId: string) => void;
  onToggleTheme?: () => void;
  onOpenAuth?: () => void;
  authUserEmail?: string | null;
  geminiLocked?: boolean;
  subscriptionExpiresAt?: number | null;
  onSubscribe?: () => void;
  onNavigate?: (path: string) => void;
  onEnterWorkspace: (options?: {
    mode?: WorkspaceMode;
    appType?: PromptAppType;
    initialPrompt?: string;
    selectedModel?: string;
    openCall?: boolean;
    openSettings?: boolean;
  }) => void;
}

type DocModalKey = "docs";
type CapabilityKey = "search" | "agent";

const CAPABILITY_PANELS: Record<
  CapabilityKey,
  {
    index: string;
    label: string;
    title: string;
    summary: string;
    modeOption: { mode?: WorkspaceMode; openCall?: boolean };
    ctaLabel: string;
    highlights: string[];
    previewTitle: string;
    previewRows: Array<{ tag: string; text: string }>;
  }
> = {
  search: {
    index: "01",
    label: "Riset Web & Sitasi",
    title: "Jawaban terstruktur dengan sitasi domain nyata",
    summary:
      "Saat membutuhkan data terkini, agen menjalankan penelusuran web, membaca isi halaman sumber, lalu menyusun temuan disertai daftar tautan referensi yang dapat Anda periksa langsung.",
    modeOption: { mode: "task" },
    ctaLabel: "Mulai Riset di Workspace",
    highlights: [
      "Streaming respons teks dan ringkasan penalaran bertahap",
      "Menampilkan kueri pencarian aktif dan daftar URL sumber",
      "Mendukung lampiran gambar, PDF, kode, CSV, dan audio",
    ],
    previewTitle: "Alur Riset Web Langsung",
    previewRows: [
      { tag: "Kueri", text: "Menjalankan pencarian multi-sumber sesuai konteks pertanyaan" },
      { tag: "Baca", text: "Mengekstrak isi artikel atau dokumentasi secara penuh" },
      { tag: "Sitasi", text: "Menautkan sumber halaman yang berhasil diverifikasi" },
    ],
  },
  agent: {
    index: "02",
    label: "Mode Kerja Otonom",
    title: "Merencanakan, menulis, mengedit, dan membangun aplikasi",
    summary:
      "Dalam Mode Kerja, agen merencanakan arsitektur, menulis dan menyunting file proyek web maupun mobile, menjalankan perintah terminal untuk debugging, serta memverifikasi build langsung di panel editor kanan.",
    modeOption: { mode: "task" },
    ctaLabel: "Buka Mode Kerja",
    highlights: [
      "Menulis dan menyunting file multi-bahasa (React, TypeScript, Flutter, Kotlin)",
      "Menjalankan perintah terminal, pemeriksaan sintaks, dan debugging otomatis",
      "Pratinjau Web langsung dan simulasi Frame Smartphone untuk aplikasi Mobile",
    ],
    previewTitle: "Ruang Kerja Tugas Terisolasi",
    previewRows: [
      { tag: "Kode", text: "Menyusun proyek dengan animasi scroll, transisi halus, dan tata letak adaptif" },
      { tag: "Terminal", text: "Memasang dependensi, menjalankan pengujian, dan memperbaiki galat" },
      { tag: "Pratinjau", text: "Menampilkan aplikasi Web atau Frame HP Mobile sesuai target proyek" },
    ],
  },
};

export const LandingPage: React.FC<LandingPageProps> = ({
  savedConversationsCount,
  theme = "dark",
  appType,
  onChangeAppType,
  selectedModel,
  onSelectModel,
  onToggleTheme,
  onOpenAuth,
  authUserEmail,
  geminiLocked = true,
  subscriptionExpiresAt = null,
  onSubscribe,
  onNavigate,
  onEnterWorkspace,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [promptValue, setPromptValue] = useState("");
  const [activeCapability, setActiveCapability] = useState<CapabilityKey>("agent");
  const [activeDocModal, setActiveDocModal] = useState<DocModalKey | null>(null);

  const handleInfoLinkClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    path: string
  ) => {
    if (!onNavigate) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setActiveDocModal(null);
    onNavigate(path);
  };

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion() ?? false;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveDocModal(null);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleSubmitHeroPrompt = ({
    message,
    agent,
    appType: submittedAppType,
  }: {
    message: string;
    agent: PromptAgentOption;
    appType: PromptAppType;
  }) => {
    const clean = message.trim();
    const targetMode: WorkspaceMode = "task";

    let finalPrompt: string | undefined = clean || undefined;
    if (submittedAppType === "Mobile App") {
      if (!clean) {
        finalPrompt = "Buat Aplikasi";
      } else if (!/\b(flutter|android|mobile|apk|dart|kotlin|java|buat\s+aplikasi)\b/i.test(clean)) {
        finalPrompt = `${clean} — Buat Aplikasi`;
      }
    }

    onEnterWorkspace({
      mode: targetMode,
      appType: submittedAppType,
      selectedModel: agent.modelId,
      initialPrompt: finalPrompt,
    });
  };

  const scrollToTop = () => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const isDark = theme === "dark";
  const currentCap = CAPABILITY_PANELS[activeCapability];

  return (
    <div
      ref={scrollContainerRef}
      className={`relative h-full w-full overflow-y-auto overflow-x-hidden font-sans transition-colors duration-200 ${
        isDark
          ? "bg-[#151515] text-[#ECEAE4] selection:bg-[#D97757]/30 selection:text-white"
          : "bg-[#FAF9F5] text-[#1F1E1C] selection:bg-[#D97757]/20 selection:text-[#1F1E1C]"
      }`}
    >
      <header
        className={`sticky top-0 z-30 border-b transition-colors ${
          isDark
            ? "border-[#2D2C29] bg-[#151515]/96 text-[#ECEAE4]"
            : "border-[#E4E1D8] bg-[#FAF9F5]/96 text-[#1F1E1C]"
        }`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-8 min-w-0">
            <button
              type="button"
              onClick={scrollToTop}
              className="inline-flex shrink-0 cursor-pointer items-center gap-2.5 rounded-sm text-left focus-visible:outline-2 focus-visible:outline-[#D97757]"
            >
              <ClaudeLogo className="size-6 text-[#D97757]" />
              <span className="font-[var(--font-display)] text-[18px] font-medium tracking-[-0.02em] whitespace-nowrap">
                Clint AI
              </span>
            </button>

            <nav
              aria-label="Navigasi utama"
              className="hidden items-center gap-6 md:flex"
            >
              <button
                type="button"
                onClick={() => scrollToSection("landing-capabilities")}
                className={`cursor-pointer whitespace-nowrap text-[14px] font-normal transition-colors hover:text-[#D97757] focus-visible:outline-2 focus-visible:outline-[#D97757] ${
                  isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
                }`}
              >
                Kemampuan
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("landing-workflows")}
                className={`cursor-pointer whitespace-nowrap text-[14px] font-normal transition-colors hover:text-[#D97757] focus-visible:outline-2 focus-visible:outline-[#D97757] ${
                  isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
                }`}
              >
                Alur Kerja
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("landing-standards")}
                className={`cursor-pointer whitespace-nowrap text-[14px] font-normal transition-colors hover:text-[#D97757] focus-visible:outline-2 focus-visible:outline-[#D97757] ${
                  isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
                }`}
              >
                Standar Kerja
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("landing-plan")}
                className={`cursor-pointer whitespace-nowrap text-[14px] font-normal transition-colors hover:text-[#D97757] focus-visible:outline-2 focus-visible:outline-[#D97757] ${
                  isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
                }`}
              >
                Plan
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={isDark ? "Ganti ke tema terang" : "Ganti ke tema gelap"}
                className={`hidden sm:inline-flex size-9 cursor-pointer items-center justify-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-[#D97757] ${
                  isDark
                    ? "border-[#3E3E3A] bg-[#1F1E1C] text-[#ECEAE4] hover:border-[#D97757]"
                    : "border-[#D8D4C9] bg-[#FFFFFF] text-[#1F1E1C] hover:border-[#C25A38]"
                }`}
              >
                {isDark ? <Sun className="size-4 text-[#D97757]" /> : <Moon className="size-4 text-[#C25A38]" />}
              </button>
            )}

            {onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className={`hidden sm:inline-flex min-h-[36px] cursor-pointer items-center whitespace-nowrap rounded-full border px-4 py-1.5 text-[13.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#D97757] ${
                  isDark
                    ? "border-[#3E3E3A] bg-[#1F1E1C] text-[#ECEAE4] hover:border-[#D97757]"
                    : "border-[#E4E1D8] bg-[#FFFFFF] text-[#1F1E1C] hover:border-[#C25A38]"
                }`}
              >
                {authUserEmail ? "Akun" : "Masuk"}
              </button>
            )}

            <div className="flex items-center gap-2 sm:hidden">
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-expanded={mobileMenuOpen}
                aria-label={mobileMenuOpen ? "Tutup menu" : "Buka menu"}
                className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] ${
                  isDark
                    ? "border-[#3E3E3A] text-[#ECEAE4]"
                    : "border-[#D8D4C9] text-[#1F1E1C]"
                }`}
              >
                {mobileMenuOpen ? <X className="size-4" /> : <Menu className="size-4" />}
                <span>Menu</span>
              </button>
            </div>
          </div>
        </div>

        {mobileMenuOpen && (
          <div
            className={`border-t px-4 py-4 sm:hidden ${
              isDark ? "border-[#2D2C29] bg-[#1F1E1C]" : "border-[#E4E1D8] bg-[#FFFFFF]"
            }`}
          >
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => scrollToSection("landing-capabilities")}
                className={`min-h-[42px] rounded-md px-3 text-left text-[14px] ${
                  isDark ? "text-[#B6B4AC] hover:text-[#ECEAE4]" : "text-[#5E5B54] hover:text-[#1F1E1C]"
                }`}
              >
                Kemampuan
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("landing-workflows")}
                className={`min-h-[42px] rounded-md px-3 text-left text-[14px] ${
                  isDark ? "text-[#B6B4AC] hover:text-[#ECEAE4]" : "text-[#5E5B54] hover:text-[#1F1E1C]"
                }`}
              >
                Alur Kerja
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("landing-standards")}
                className={`min-h-[42px] rounded-md px-3 text-left text-[14px] ${
                  isDark ? "text-[#B6B4AC] hover:text-[#ECEAE4]" : "text-[#5E5B54] hover:text-[#1F1E1C]"
                }`}
              >
                Standar Kerja
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("landing-plan")}
                className={`min-h-[42px] rounded-md px-3 text-left text-[14px] ${
                  isDark ? "text-[#B6B4AC] hover:text-[#ECEAE4]" : "text-[#5E5B54] hover:text-[#1F1E1C]"
                }`}
              >
                Plan
              </button>
              {onOpenAuth && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth();
                  }}
                  className={`min-h-[42px] rounded-md px-3 text-left text-[14px] font-medium ${
                    isDark ? "text-[#D97757] hover:text-[#ECEAE4]" : "text-[#C25A38] hover:text-[#1F1E1C]"
                  }`}
                >
                  {authUserEmail ? `Akun (${authUserEmail})` : "Masuk / Daftar"}
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="relative">
        {/* Hero Section: Vanta.js CLOUDS background with smooth bottom fade transition */}
        <section className="relative w-full overflow-hidden">
          <div className="pointer-events-none absolute inset-0">
            <VantaCloudsBackground isDark={isDark} />
          </div>

          {/* Clean, neutral contrast veil keeping text crisp over moving Vanta clouds */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background: isDark
                ? "linear-gradient(to bottom, rgba(21,21,21,0.52) 0%, rgba(21,21,21,0.34) 48%, rgba(21,21,21,0.68) 100%)"
                : "linear-gradient(to bottom, rgba(250,249,245,0.66) 0%, rgba(250,249,245,0.44) 48%, rgba(250,249,245,0.72) 100%)",
            }}
          />

          {/* Foreground Hero Content */}
          <div className="relative z-20 mx-auto max-w-5xl px-4 pt-12 pb-24 sm:px-6 sm:pt-20 sm:pb-32">
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="mx-auto max-w-3xl text-center"
            >
              <p
                className={`mb-5 font-mono text-[11px] uppercase tracking-[0.22em] ${
                  isDark ? "text-[#D97757]" : "text-[#C25A38]"
                }`}
              >
                00 / Studio Agen Terintegrasi
              </p>

              <h1
                className={`font-[var(--font-display)] text-[clamp(2.35rem,5.4vw,4.55rem)] font-light leading-[1.04] tracking-[-0.025em] ${
                  isDark ? "text-[#ECEAE4]" : "text-[#1F1E1C]"
                }`}
              >
                <span className="block">Riset, tulis kode, dan uji.</span>
                <span
                  className={`mt-1.5 block italic font-normal ${
                    isDark ? "text-[#D97757]" : "text-[#C25A38]"
                  }`}
                >
                  Dalam satu ruang kerja terarah.
                </span>
              </h1>

              <p
                className={`mx-auto mt-6 max-w-xl text-[15.5px] font-normal leading-[1.65] ${
                  isDark ? "text-[#CFCBC2]" : "text-[#4A4741]"
                }`}
              >
                Clint AI merencanakan, menulis serta menyunting file, menjalankan terminal dan debugging, hingga membangun aplikasi web dan mobile dengan pratinjau langsung.
              </p>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    onOpenAuth && !authUserEmail
                      ? onOpenAuth()
                      : onEnterWorkspace({ mode: "task" })
                  }
                  className="min-h-[44px] cursor-pointer whitespace-nowrap rounded-full bg-[#C25A38] px-7 py-2.5 text-[14.5px] font-medium text-white shadow-[0_8px_24px_rgba(194,90,56,0.28)] transition-all hover:bg-[#AE4D2D] hover:shadow-[0_10px_28px_rgba(194,90,56,0.36)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D97757]"
                >
                  Mulai Sekarang
                </button>
              </div>
            </motion.div>

            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
              className="mx-auto mt-12 max-w-2xl sm:mt-16"
            >
              <PromptAgentTextarea
                value={promptValue}
                onChange={setPromptValue}
                appType={appType}
                onChangeAppType={onChangeAppType}
                selectedModel={selectedModel}
                onSelectModel={onSelectModel}
                geminiLocked={geminiLocked}
                onRequireUpgrade={onSubscribe}
                onSubmit={handleSubmitHeroPrompt}
                isDark={isDark}
              />
            </motion.div>
          </div>

          {/* Smooth gradient bottom fade matching page surface without compositor blur overhead */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-28 sm:h-36"
            style={{
              background: isDark
                ? "linear-gradient(to bottom, rgba(21,21,21,0) 0%, rgba(21,21,21,0.58) 52%, #151515 100%)"
                : "linear-gradient(to bottom, rgba(250,249,245,0) 0%, rgba(250,249,245,0.58) 52%, #FAF9F5 100%)",
            }}
          />
        </section>

        {/* Non-classic interactive workbench section */}
        <section
          id="landing-capabilities"
          className={`relative border-b py-16 sm:py-24 overflow-hidden ${
            isDark ? "border-[#2D2C29] bg-[#151515]" : "border-[#E4E1D8] bg-[#FAF9F5]"
          }`}
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end"
            >
              <div className="max-w-2xl">
                <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.18em] text-[#C25A38] dark:text-[#D97757]">
                  01 / KEMAMPUAN TERINTEGRASI
                </p>
                <h2
                  className={`font-[var(--font-display)] text-[clamp(1.9rem,3.6vw,3rem)] font-light leading-[1.08] tracking-[-0.02em] ${
                    isDark ? "text-[#ECEAE4]" : "text-[#1F1E1C]"
                  }`}
                >
                  <span>Alur kerja utama.</span>
                  <span
                    className={`block mt-1 italic font-normal ${
                      isDark ? "text-[#B6B4AC]" : "text-[#6E6B63]"
                    }`}
                  >
                    Fokus penuh dari riset hingga verifikasi.
                  </span>
                </h2>
              </div>
              <p
                className={`max-w-sm text-[14px] font-normal leading-[1.6] ${
                  isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
                }`}
              >
                Setiap langkah terhubung dalam satu riwayat kerja sehingga konteks proyek tidak perlu diulang dari awal.
              </p>
            </motion.div>

            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.1 }}
              transition={{ duration: 0.4, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
              className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12"
            >
              {/* Left architectural index selector (5 cols) */}
              <div
                className={`flex flex-col divide-y rounded-2xl border lg:col-span-5 overflow-hidden self-start w-full min-w-0 ${
                  isDark
                    ? "border-[#2D2C29] divide-[#2D2C29]"
                    : "border-[#E4E1D8] divide-[#E4E1D8]"
                }`}
              >
                {(["search", "agent"] as CapabilityKey[]).map((key) => {
                  const item = CAPABILITY_PANELS[key];
                  const active = activeCapability === key;
                  const Icon = key === "search" ? Globe : Bot;

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setActiveCapability(key)}
                      aria-pressed={active}
                      className={`group flex w-full cursor-pointer items-start gap-4 p-5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#D97757] ${
                        active
                          ? isDark
                            ? "bg-[#242424]"
                            : "bg-[#FFFFFF]"
                          : isDark
                            ? "bg-[#151515] hover:bg-[#1E1D1B]"
                            : "bg-[#FAF9F5] hover:bg-[#FFFFFF]/70"
                      }`}
                    >
                      <span
                        className={`mt-0.5 font-mono text-[12px] font-medium ${
                          active
                            ? "text-[#D97757]"
                            : isDark
                              ? "text-[#8B867F]"
                              : "text-[#6E6B63]"
                        }`}
                      >
                        {item.index}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-[var(--font-display)] text-[17px] font-medium tracking-[-0.01em] ${
                              isDark ? "text-[#ECEAE4]" : "text-[#1F1E1C]"
                            }`}
                          >
                            {item.label}
                          </span>
                          <Icon
                            className={`size-4 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                              active
                                ? "text-[#D97757]"
                                : isDark
                                  ? "text-[#8B867F]"
                                  : "text-[#6E6B63]"
                            }`}
                            strokeWidth={1.8}
                            aria-hidden="true"
                          />
                        </div>
                        <p
                          className={`mt-1.5 text-[13.5px] font-normal leading-[1.5] ${
                            isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
                          }`}
                        >
                          {item.title}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right architectural workbench inspection panel (7 cols) */}
              <div
                className={`flex flex-col justify-between rounded-2xl border p-6 sm:p-8 lg:col-span-7 ${
                  isDark
                    ? "border-[#3E3E3A] bg-[#242424]"
                    : "border-[#E4E1D8] bg-[#FFFFFF]"
                }`}
              >
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeCapability}
                    initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
                    transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                    className="flex flex-col justify-between h-full"
                  >
                    <div>
                      <div
                        className={`flex flex-wrap items-center justify-between gap-2 border-b pb-4 ${
                          isDark ? "border-[#3E3E3A]" : "border-[#E4E1D8]"
                        }`}
                      >
                        <span className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#C25A38] dark:text-[#D97757]">
                          {currentCap.index} / {currentCap.label}
                        </span>
                        <span
                          className={`font-mono text-[11.5px] ${
                            isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"
                          }`}
                        >
                          {currentCap.previewTitle}
                        </span>
                      </div>

                      <h3
                        className={`mt-5 font-[var(--font-display)] text-[24px] font-normal leading-[1.2] tracking-[-0.015em] ${
                          isDark ? "text-[#ECEAE4]" : "text-[#1F1E1C]"
                        }`}
                      >
                        {currentCap.title}
                      </h3>

                      <p
                        className={`mt-3 text-[14.5px] font-normal leading-[1.65] ${
                          isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
                        }`}
                      >
                        {currentCap.summary}
                      </p>

                      <ul className="mt-6 space-y-2.5">
                        {currentCap.highlights.map((point) => (
                          <li
                            key={point}
                            className={`flex items-start gap-2.5 text-[13.5px] ${
                              isDark ? "text-[#ECEAE4]" : "text-[#1F1E1C]"
                            }`}
                          >
                            <CheckCircle2
                              className="mt-0.5 size-4 shrink-0 text-[#C25A38] dark:text-[#D97757]"
                              strokeWidth={1.8}
                              aria-hidden="true"
                            />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>

                      {/* Compact execution strip inside workbench */}
                      <div
                        className={`mt-7 divide-y rounded-xl border overflow-hidden ${
                          isDark
                            ? "divide-[#2E2E2B] border-[#3E3E3A] bg-[#1A1A18]"
                            : "divide-[#E4E1D8] border-[#E4E1D8] bg-[#FAF9F5]"
                        }`}
                      >
                        {currentCap.previewRows.map((row) => (
                          <div
                            key={row.tag}
                            className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:gap-4"
                          >
                            <span className="w-20 shrink-0 font-mono text-[11.5px] uppercase tracking-[0.06em] text-[#C25A38] dark:text-[#D97757]">
                              {row.tag}
                            </span>
                            <span
                              className={`text-[13px] ${
                                isDark ? "text-[#CBCCC4]" : "text-[#4E4B45]"
                              }`}
                            >
                              {row.text}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Architectural Ledger Section */}
        <section
          id="landing-workflows"
          className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24 overflow-hidden"
        >
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-end"
          >
            <div className="lg:col-span-7">
              <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.18em] text-[#C25A38] dark:text-[#D97757]">
                02 / STANDAR EKSEKUSI
              </p>
              <h2
                className={`font-[var(--font-display)] text-[clamp(1.8rem,3.4vw,2.85rem)] font-light leading-[1.1] tracking-[-0.02em] ${
                  isDark ? "text-[#ECEAE4]" : "text-[#1F1E1C]"
                }`}
              >
                <span>Proses terlihat jelas.</span>
                <span
                  className={`block mt-1 italic font-normal ${
                    isDark ? "text-[#B6B4AC]" : "text-[#6E6B63]"
                  }`}
                >
                  Dari kueri pertama hingga hasil verifikasi.
                </span>
              </h2>
            </div>
          </motion.div>

          {/* Hairline-bordered architectural spec grid */}
          <motion.div
            id="landing-standards"
            initial={reduceMotion ? false : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.1 }}
            transition={{ duration: 0.4, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
            className={`mt-10 grid grid-cols-1 divide-y overflow-hidden rounded-2xl border md:grid-cols-3 md:divide-x md:divide-y-0 ${
              isDark
                ? "divide-[#2D2C29] border-[#2D2C29] bg-[#1C1B19]"
                : "divide-[#E4E1D8] border-[#E4E1D8] bg-[#FFFFFF]"
            }`}
          >
            <div className="group flex flex-col justify-between p-6 sm:p-7 transition-colors hover:bg-[#D97757]/[0.03]">
              <div>
                <div className="flex items-center justify-between border-t-2 border-[#D97757] pt-4">
                  <span className="font-mono text-[12px] text-[#C25A38] dark:text-[#D97757]">
                    01 / RISET WEB
                  </span>
                  <Globe
                    className="size-4 text-[#D97757] transition-transform duration-200 group-hover:scale-110"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                </div>
                <h3
                  className={`mt-4 font-[var(--font-display)] text-[20px] font-normal leading-snug ${
                    isDark ? "text-[#ECEAE4]" : "text-[#1F1E1C]"
                  }`}
                >
                  Sitasi halaman yang benar-benar dibuka
                </h3>
                <p
                  className={`mt-2.5 text-[14px] font-normal leading-[1.6] ${
                    isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
                  }`}
                >
                  Panel pencarian menampilkan kueri aktif dan tautan domain yang diambil selama sesi berlangsung sehingga fakta bisa Anda tinjau kembali.
                </p>
              </div>
              <p className={`mt-6 font-mono text-[11.5px] ${isDark ? "text-[#8B867F]" : "text-[#6E6B63]"}`}>
                Pencarian & Ekstraksi Konten
              </p>
            </div>

            <div className="group flex flex-col justify-between p-6 sm:p-7 transition-colors hover:bg-[#D97757]/[0.03]">
              <div>
                <div className="flex items-center justify-between border-t-2 border-[#D97757] pt-4">
                  <span className="font-mono text-[12px] text-[#C25A38] dark:text-[#D97757]">
                    02 / AUDIT DESAIN & KODE
                  </span>
                  <ShieldCheck
                    className="size-4 text-[#D97757] transition-transform duration-200 group-hover:scale-110"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                </div>
                <h3
                  className={`mt-4 font-[var(--font-display)] text-[20px] font-normal leading-snug ${
                    isDark ? "text-[#ECEAE4]" : "text-[#1F1E1C]"
                  }`}
                >
                  Antarmuka hidup, bukan template kaku
                </h3>
                <p
                  className={`mt-2.5 text-[14px] font-normal leading-[1.6] ${
                    isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
                  }`}
                >
                  Sistem memastikan aplikasi hadir dengan animasi scroll, transisi perpindahan halaman, keselarasan rasio kontras WCAG, serta bebas emoji Unicode.
                </p>
              </div>
              <p className={`mt-6 font-mono text-[11.5px] ${isDark ? "text-[#8B867F]" : "text-[#6E6B63]"}`}>
                Pemeriksaan Otomatis Pra-Rilis
              </p>
            </div>

            <div className="group flex flex-col justify-between p-6 sm:p-7 transition-colors hover:bg-[#D97757]/[0.03]">
              <div>
                <div className="flex items-center justify-between border-t-2 border-[#D97757] pt-4">
                  <span className="font-mono text-[12px] text-[#C25A38] dark:text-[#D97757]">
                    03 / EDITOR & PRATINJAU
                  </span>
                  <Terminal
                    className="size-4 text-[#D97757] transition-transform duration-200 group-hover:scale-110"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                </div>
                <h3
                  className={`mt-4 font-[var(--font-display)] text-[20px] font-normal leading-snug ${
                    isDark ? "text-[#ECEAE4]" : "text-[#1F1E1C]"
                  }`}
                >
                  File Explorer & pratinjau smartphone langsung
                </h3>
                <p
                  className={`mt-2.5 text-[14px] font-normal leading-[1.6] ${
                    isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
                  }`}
                >
                  Panel Code Editor dan File Explorer muncul di kanan pada desktop maupun ponsel. Proyek Mobile langsung memutar pratinjau di dalam bingkai HP.
                </p>
              </div>
              <p className={`mt-6 font-mono text-[11.5px] ${isDark ? "text-[#8B867F]" : "text-[#6E6B63]"}`}>
                Workspace Multi-File & Simulasi HP
              </p>
            </div>
          </motion.div>
        </section>

        {/* Single Upgrade Plan Section */}
        <section
          id="landing-plan"
          className={`border-t py-16 sm:py-24 overflow-hidden ${
            isDark ? "border-[#2D2C29] bg-[#151515]" : "border-[#E4E1D8] bg-[#FAF9F5]"
          }`}
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
              className="mx-auto max-w-2xl text-center"
            >
              <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.18em] text-[#C25A38] dark:text-[#D97757]">
                03 / UPGRADE PAKET
              </p>
              <h2
                className={`font-[var(--font-display)] text-[clamp(1.85rem,3.4vw,2.85rem)] font-light leading-[1.1] tracking-[-0.02em] ${
                  isDark ? "text-[#ECEAE4]" : "text-[#1F1E1C]"
                }`}
              >
                <span>Satu paket untuk kekuatan penuh.</span>
              </h2>
              <p
                className={`mx-auto mt-3 max-w-lg text-[14.5px] leading-[1.6] ${
                  isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
                }`}
              >
                Buka model Gemini, DeepSeek, GLM, dan perluas kapasitas konteks hingga 3M token dengan pembayaran QRIS instan.
              </p>
            </motion.div>

            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.1 }}
              transition={{ duration: 0.4, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
              className="mx-auto mt-10 max-w-lg"
            >
              <div
                className={`rounded-2xl border p-6 sm:p-8 shadow-lg ${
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

                <div className="mt-7 space-y-3">
                  <button
                    type="button"
                    onClick={() => onSubscribe?.()}
                    className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-full bg-[#C25A38] px-6 py-3 text-[15px] font-medium text-white shadow-[0_8px_24px_rgba(194,90,56,0.26)] transition-all hover:bg-[#AE4D2D] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D97757]"
                  >
                    <QrCode className="size-4" aria-hidden="true" />
                    <span>Langganan</span>
                  </button>

                  <p
                    className={`text-center text-[12px] ${
                      isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"
                    }`}
                  >
                    Pembayaran instan melalui Qris
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        </section>
      </main>

      {/* Non-Classic Architectural Multi-Band Footer */}
      <footer
        className={`border-t transition-colors ${
          isDark
            ? "border-[#2D2C29] bg-[#1F1E1C] text-[#ECEAE4]"
            : "border-[#E4E1D8] bg-[#EFECE6] text-[#1F1E1C]"
        }`}
      >
        {/* Top architectural band */}
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div
            className={`flex flex-col justify-between gap-6 border-b pb-10 lg:flex-row lg:items-center ${
              isDark ? "border-[#32312D]" : "border-[#DCD8CE]"
            }`}
          >
            <div>
              <p className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#C25A38] dark:text-[#D97757]">
                Ruang Kerja Clint AI
              </p>
              <h2 className="mt-2 font-[var(--font-display)] text-[clamp(1.55rem,2.7vw,2.2rem)] font-light tracking-[-0.02em]">
                Siap mengerjakan sesi berikutnya?
              </h2>
            </div>
          </div>

          {/* Bottom asymmetrical index grid */}
          <div className="grid grid-cols-1 gap-10 pt-10 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <ClaudeLogo className="size-5 text-[#D97757]" />
                <span className="font-[var(--font-display)] text-[16.5px] font-medium tracking-[-0.01em]">
                  Clint AI
                </span>
              </div>
              <p
                className={`max-w-sm text-[13.5px] font-normal leading-[1.6] ${
                  isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
                }`}
              >
                Antarmuka kerja untuk riset web bersitasi, penulisan kode multi-file dengan verifikasi build, dan panggilan suara langsung.
              </p>
            </div>

            <div className="lg:col-span-2 space-y-2.5">
              <h3 className="font-mono text-[11.5px] uppercase tracking-[0.08em] text-[#C25A38] dark:text-[#D97757]">
                Workspace
              </h3>
              <ul className="space-y-2 text-[13.5px]">
                <li>
                  <button
                    type="button"
                    onClick={() => onEnterWorkspace({ mode: "task" })}
                    className="cursor-pointer transition-colors hover:text-[#D97757]"
                  >
                    Riset Web & Sitasi
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onEnterWorkspace({ mode: "task" })}
                    className="cursor-pointer transition-colors hover:text-[#D97757]"
                  >
                    Mode Kerja Otonom
                  </button>
                </li>
                {onOpenAuth && (
                  <li>
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="cursor-pointer transition-colors hover:text-[#D97757]"
                    >
                      {authUserEmail ? "Akun Saya" : "Masuk / Daftar"}
                    </button>
                  </li>
                )}
              </ul>
            </div>

            <div className="lg:col-span-2 space-y-2.5">
              <h3 className="font-mono text-[11.5px] uppercase tracking-[0.08em] text-[#C25A38] dark:text-[#D97757]">
                Sumber Bacaan
              </h3>
              <ul className="space-y-2 text-[13.5px]">
                <li>
                  <button
                    type="button"
                    onClick={() => setActiveDocModal("docs")}
                    className="cursor-pointer transition-colors hover:text-[#D97757]"
                  >
                    Docs
                  </button>
                </li>
                <li>
                  <a
                    href="/blog"
                    onClick={(e) => handleInfoLinkClick(e, "/blog")}
                    className="cursor-pointer transition-colors hover:text-[#D97757]"
                  >
                    Blog
                  </a>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-3 space-y-2.5">
              <h3 className="font-mono text-[11.5px] uppercase tracking-[0.08em] text-[#C25A38] dark:text-[#D97757]">
                Kebijakan & Ketentuan
              </h3>
              <ul className="space-y-2 text-[13.5px]">
                <li>
                  <a
                    href="/privacy-policy"
                    onClick={(e) => handleInfoLinkClick(e, "/privacy-policy")}
                    className="cursor-pointer transition-colors hover:text-[#D97757]"
                  >
                    Privacy Policy
                  </a>
                </li>
                <li>
                  <a
                    href="/terms-of-service"
                    onClick={(e) => handleInfoLinkClick(e, "/terms-of-service")}
                    className="cursor-pointer transition-colors hover:text-[#D97757]"
                  >
                    Terms of Service
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </footer>

      {/* Accessible Modal Reader for Docs */}
      {activeDocModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="landing-doc-modal-title"
          onClick={() => setActiveDocModal(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`relative max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-[16px] border p-6 shadow-2xl sm:p-8 ${
              isDark
                ? "border-[#3E3E3A] bg-[#242424] text-[#ECEAE4]"
                : "border-[#E4E1D8] bg-[#FFFFFF] text-[#1F1E1C]"
            }`}
          >
            <div
              className={`flex items-center justify-between border-b pb-4 ${
                isDark ? "border-[#3E3E3A]" : "border-[#E4E1D8]"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Code2 className="size-5 text-[#D97757]" />
                <h3
                  id="landing-doc-modal-title"
                  className="font-[var(--font-display)] text-xl font-medium"
                >
                  Dokumentasi Clint AI
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveDocModal(null)}
                aria-label="Tutup jendela"
                className={`flex size-8 cursor-pointer items-center justify-center rounded-full border transition-colors ${
                  isDark
                    ? "border-[#3E3E3A] hover:bg-[#30302E]"
                    : "border-[#E4E1D8] hover:bg-[#EFECE6]"
                }`}
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-[14px] font-normal leading-[1.65]">
              <p>
                Clint AI berfokus pada Mode Kerja otonom untuk riset web bersitasi serta pengembangan aplikasi web maupun mobile dengan pratinjau langsung.
              </p>
              <h4 className="pt-2 font-medium">Panduan Singkat</h4>
              <ul className="list-disc space-y-2 pl-5 text-[13.5px]">
                <li>
                  <strong>Mode Kerja (Web & Mobile):</strong> Agen menyusun rencana, menulis dan menyunting berkas proyek ke ruang kerja terisolasi, menjalankan verifikasi terminal serta build, lalu menampilkan hasil di File Explorer serta pratinjau langsung (bingkai HP untuk aplikasi Mobile).
                </li>
                <li>
                  <strong>Riset Web & Sitasi:</strong> Agen menelusuri sumber web langsung dan menyertakan tautan referensi yang dapat diverifikasi.
                </li>
                <li>
                  <strong>Plugin & Konektor MCP:</strong> Hubungkan akun layanan pihak ketiga lalu panggil langsung menggunakan tanda <code>@</code> di kolom pesan.
                </li>
              </ul>
            </div>

            <div
              className={`mt-8 flex flex-wrap items-center justify-between gap-3 border-t pt-4 ${
                isDark ? "border-[#3E3E3A]" : "border-[#E4E1D8]"
              }`}
            >
              <div className="flex flex-wrap gap-2">
                <a
                  href="/blog"
                  onClick={(e) => handleInfoLinkClick(e, "/blog")}
                  className={`rounded-full px-3 py-1 text-[12px] transition-colors ${
                    isDark
                      ? "bg-[#30302E] text-[#B6B4AC] hover:text-[#ECEAE4]"
                      : "bg-[#EFECE6] text-[#5E5B54] hover:text-[#1F1E1C]"
                  }`}
                >
                  Blog
                </a>
                <a
                  href="/privacy-policy"
                  onClick={(e) => handleInfoLinkClick(e, "/privacy-policy")}
                  className={`rounded-full px-3 py-1 text-[12px] transition-colors ${
                    isDark
                      ? "bg-[#30302E] text-[#B6B4AC] hover:text-[#ECEAE4]"
                      : "bg-[#EFECE6] text-[#5E5B54] hover:text-[#1F1E1C]"
                  }`}
                >
                  Privacy Policy
                </a>
                <a
                  href="/terms-of-service"
                  onClick={(e) => handleInfoLinkClick(e, "/terms-of-service")}
                  className={`rounded-full px-3 py-1 text-[12px] transition-colors ${
                    isDark
                      ? "bg-[#30302E] text-[#B6B4AC] hover:text-[#ECEAE4]"
                      : "bg-[#EFECE6] text-[#5E5B54] hover:text-[#1F1E1C]"
                  }`}
                >
                  Terms of Service
                </a>
              </div>
              <button
                type="button"
                onClick={() => setActiveDocModal(null)}
                className={`cursor-pointer rounded-full border px-4 py-1.5 text-[12.5px] font-medium transition-colors ${
                  isDark
                    ? "border-[#3E3E3A] text-[#ECEAE4] hover:bg-[#30302E]"
                    : "border-[#D8D4C9] text-[#1F1E1C] hover:bg-[#EFECE6]"
                }`}
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LandingPage;
