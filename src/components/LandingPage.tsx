import React, { useState } from "react";
import {
  ArrowRight,
  ArrowUp,
  AudioLines,
  Bot,
  Check,
  Globe,
  Menu,
  MessageSquare,
  Moon,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Sun,
  Terminal,
  X,
  FileText,
  Lock,
  BookOpen,
  Sparkles,
} from "lucide-react";
import heroGlassPrism from "../assets/images/hero_glass_prism_1797538856782.jpg";
import { WorkspaceMode } from "../types/chat";
import { ClaudeLogo } from "./ClaudeLogo";

export interface LandingPageProps {
  savedConversationsCount: number;
  theme?: "light" | "dark";
  onToggleTheme?: () => void;
  onEnterWorkspace: (options?: {
    mode?: WorkspaceMode;
    initialPrompt?: string;
    openCall?: boolean;
    openSettings?: boolean;
  }) => void;
}

const SAMPLE_PROMPTS: Array<{ mode: WorkspaceMode; text: string }> = [
  {
    mode: "task",
    text: "Bangun aplikasi web kasir & stok harian multi-file dengan laporan grafik penjualan serta formulir input transaksi, lalu verifikasi hasilnya.",
  },
  {
    mode: "chat",
    text: "Cari berita teknologi dan perkembangan model AI terbuka terbaru minggu ini beserta rangkuman sumber terverifikasi.",
  },
  {
    mode: "task",
    text: "Audit komponen UI halaman produk berikut terhadap standar aksesibilitas WCAG, kontras warna, dan kebersihan tata letak mobile.",
  },
  {
    mode: "chat",
    text: "Bandingkan arsitektur WebSocket dan Server-Sent Events untuk aplikasi streaming real-time dalam tabel yang ringkas.",
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  savedConversationsCount,
  theme = "dark",
  onToggleTheme,
  onEnterWorkspace,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [promptMode, setPromptMode] = useState<WorkspaceMode>("task");
  const [sampleIndex, setSampleIndex] = useState(0);
  const [promptValue, setPromptValue] = useState(SAMPLE_PROMPTS[0].text);
  const [activeDocModal, setActiveDocModal] = useState<"docs" | "privacy" | "terms" | "blog" | null>(null);

  const handleShufflePrompt = () => {
    const nextIdx = (sampleIndex + 1) % SAMPLE_PROMPTS.length;
    setSampleIndex(nextIdx);
    setPromptMode(SAMPLE_PROMPTS[nextIdx].mode);
    setPromptValue(SAMPLE_PROMPTS[nextIdx].text);
  };

  const handleSubmitHeroPrompt = (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = promptValue.trim();
    onEnterWorkspace({
      mode: promptMode,
      initialPrompt: clean || undefined,
    });
  };

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const isDark = theme === "dark";

  return (
    <div
      className={`h-full w-full overflow-y-auto overflow-x-hidden font-sans transition-colors duration-200 ${
        isDark
          ? "bg-[#161514] text-[#ECEAE4] selection:bg-[#D97757]/30 selection:text-white"
          : "bg-[#FAF9F5] text-[#1F1E1C] selection:bg-[#D97757]/20 selection:text-[#1F1E1C]"
      }`}
    >
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md transition-colors ${
          isDark
            ? "border-white/[0.08] bg-[#161514]/92 text-[#ECEAE4]"
            : "border-[#E4E1D8]/80 bg-[#FAF9F5]/92 text-[#1F1E1C]"
        }`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-7">
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="inline-flex shrink-0 cursor-pointer items-center gap-2.5 rounded-md text-left focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]"
            >
              <ClaudeLogo className="size-6 text-[var(--claude-accent)]" />
              <span className="text-[17px] font-medium tracking-[-0.02em] whitespace-nowrap">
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
                className={`cursor-pointer whitespace-nowrap text-[14px] font-light transition-colors hover:text-[var(--claude-accent)] focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)] ${
                  isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"
                }`}
              >
                Kemampuan
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("landing-workflows")}
                className={`cursor-pointer whitespace-nowrap text-[14px] font-light transition-colors hover:text-[var(--claude-accent)] focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)] ${
                  isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"
                }`}
              >
                Alur Kerja
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("landing-engineering")}
                className={`cursor-pointer whitespace-nowrap text-[14px] font-light transition-colors hover:text-[var(--claude-accent)] focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)] ${
                  isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"
                }`}
              >
                Standar Kualitas
              </button>
            </nav>
          </div>

          <div className="hidden items-center gap-3 sm:flex">
            {savedConversationsCount > 0 && (
              <button
                type="button"
                onClick={() => onEnterWorkspace()}
                className={`cursor-pointer whitespace-nowrap rounded-full px-3.5 py-2 text-[13.5px] font-normal transition-colors ${
                  isDark
                    ? "text-[#9E9C95] hover:text-[#ECEAE4]"
                    : "text-[#6E6B63] hover:text-[#1F1E1C]"
                }`}
              >
                Riwayat ({savedConversationsCount})
              </button>
            )}

            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label="Alihkan tema tampilan"
                className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border transition-colors ${
                  isDark
                    ? "border-[#3E3E3A] bg-[#1F1E1C] text-[#ECEAE4] hover:border-[var(--claude-accent)]"
                    : "border-[#E4E1D8] bg-[#FFFFFF] text-[#1F1E1C] hover:border-[var(--claude-accent)]"
                }`}
              >
                {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
              </button>
            )}

            <button
              type="button"
              onClick={() => onEnterWorkspace({ openCall: true })}
              className={`cursor-pointer whitespace-nowrap rounded-full border px-4 py-2 text-[13.5px] font-normal transition-colors ${
                isDark
                  ? "border-[#3E3E3A] text-[#ECEAE4] hover:border-[var(--claude-accent)] hover:bg-white/[0.04]"
                  : "border-[#E4E1D8] text-[#1F1E1C] hover:border-[var(--claude-accent)] hover:bg-black/[0.02]"
              }`}
            >
              Panggilan Suara
            </button>

            <button
              type="button"
              onClick={() => onEnterWorkspace({ mode: "chat" })}
              className="cursor-pointer whitespace-nowrap rounded-full bg-[var(--claude-accent)] px-5 py-2 text-[13.5px] font-medium text-white transition-colors hover:bg-[var(--claude-accent-hover)] shadow-sm"
            >
              Mulai Workspace
            </button>
          </div>

          <div className="flex items-center gap-2 sm:hidden">
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label="Alihkan tema"
                className={`flex h-9 w-9 items-center justify-center rounded-full border ${
                  isDark
                    ? "border-[#3E3E3A] bg-[#1F1E1C] text-[#ECEAE4]"
                    : "border-[#E4E1D8] bg-[#FFFFFF] text-[#1F1E1C]"
                }`}
              >
                {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? "Tutup menu" : "Buka menu"}
              className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] ${
                isDark
                  ? "border-[#3E3E3A] text-[#ECEAE4]"
                  : "border-[#E4E1D8] text-[#1F1E1C]"
              }`}
            >
              {mobileMenuOpen ? <X className="size-4" /> : <Menu className="size-4" />}
              <span>Menu</span>
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div
            className={`border-t px-4 py-4 sm:hidden ${
              isDark ? "border-[#3E3E3A] bg-[#1F1E1C]" : "border-[#E4E1D8] bg-[#FFFFFF]"
            }`}
          >
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => scrollToSection("landing-capabilities")}
                className={`min-h-[40px] rounded-md px-3 text-left text-[14px] ${
                  isDark ? "text-[#9E9C95] hover:text-[#ECEAE4]" : "text-[#6E6B63] hover:text-[#1F1E1C]"
                }`}
              >
                Kemampuan
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("landing-workflows")}
                className={`min-h-[40px] rounded-md px-3 text-left text-[14px] ${
                  isDark ? "text-[#9E9C95] hover:text-[#ECEAE4]" : "text-[#6E6B63] hover:text-[#1F1E1C]"
                }`}
              >
                Alur Kerja
              </button>
              <button
                type="button"
                onClick={() => scrollToSection("landing-engineering")}
                className={`min-h-[40px] rounded-md px-3 text-left text-[14px] ${
                  isDark ? "text-[#9E9C95] hover:text-[#ECEAE4]" : "text-[#6E6B63] hover:text-[#1F1E1C]"
                }`}
              >
                Standar Kualitas
              </button>
              <div className="mt-2 flex flex-col gap-2 pt-2 border-t border-[var(--claude-border)]">
                <button
                  type="button"
                  onClick={() => onEnterWorkspace({ openCall: true })}
                  className="min-h-[40px] rounded-full border border-[var(--claude-border)] px-4 py-2 text-center text-[14px]"
                >
                  Panggilan Suara
                </button>
                <button
                  type="button"
                  onClick={() => onEnterWorkspace({ mode: "chat" })}
                  className="min-h-[40px] rounded-full bg-[var(--claude-accent)] px-4 py-2 text-center text-[14px] text-white font-medium"
                >
                  Mulai Workspace
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      <main>
        {/* Hero Section with Terracotta & Milk/Dark styling */}
        <section className="mx-auto max-w-5xl px-4 pt-12 pb-16 sm:px-6 sm:pt-20 sm:pb-24">
          <div className="mx-auto max-w-3xl text-center">
            <h1
              className={`text-[clamp(2.35rem,5.2vw,4.2rem)] font-light leading-[1.08] tracking-[-0.022em] ${
                isDark ? "text-[#ECEAE4]" : "text-[#1F1E1C]"
              }`}
              style={{ fontFamily: "var(--font-serif), Georgia, serif" }}
            >
              <span className="block">Riset, bangun, dan bicara.</span>
              <span className={`block mt-1 ${isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"}`}>
                Satu ruang kerja AI yang utuh.
              </span>
            </h1>

            <p
              className={`mx-auto mt-6 max-w-xl text-[15px] font-light leading-[1.6] tracking-[0.01em] ${
                isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"
              }`}
            >
              Clint AI memadukan penelusuran web langsung dengan sitasi sumber, agen tugas otonom yang membangun dan memverifikasi kode nyata, serta panggilan suara natural.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onEnterWorkspace({ mode: "chat" })}
                className="min-h-[44px] cursor-pointer whitespace-nowrap rounded-full bg-[var(--claude-accent)] px-6 py-2.5 text-[14.5px] font-medium text-white transition-colors hover:bg-[var(--claude-accent-hover)] shadow-sm"
              >
                Buka Workspace
              </button>
              <button
                type="button"
                onClick={() => onEnterWorkspace({ mode: "task" })}
                className={`min-h-[44px] cursor-pointer whitespace-nowrap rounded-full border px-6 py-2.5 text-[14.5px] font-normal transition-colors ${
                  isDark
                    ? "border-[#3E3E3A] text-[#ECEAE4] hover:bg-white/[0.04]"
                    : "border-[#E4E1D8] text-[#1F1E1C] hover:bg-black/[0.02]"
                }`}
              >
                Coba Mode Tugas Otonom
              </button>
            </div>
          </div>

          {/* Floated Prompt Card */}
          <div className="relative mx-auto mt-12 sm:mt-16 max-w-3xl">
            <div
              className={`overflow-hidden rounded-[24px] sm:rounded-[32px] border ${
                isDark ? "border-[#3E3E3A] bg-[#1F1E1C]" : "border-[#E4E1D8] bg-[#FFFFFF]"
              } p-5 sm:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.18)]`}
            >
              <form onSubmit={handleSubmitHeroPrompt}>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-[var(--claude-border)]">
                  <div
                    role="group"
                    aria-label="Pilih mode kerja awal"
                    className="inline-flex items-center rounded-full bg-[var(--claude-bubble)] p-1"
                  >
                    <button
                      type="button"
                      onClick={() => setPromptMode("chat")}
                      className={`min-h-[32px] cursor-pointer rounded-full px-3.5 py-1 text-[13px] font-medium transition-colors ${
                        promptMode === "chat"
                          ? "bg-[var(--claude-accent)] text-white shadow-sm"
                          : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
                      }`}
                    >
                      Mode Obrolan
                    </button>
                    <button
                      type="button"
                      onClick={() => setPromptMode("task")}
                      className={`min-h-[32px] cursor-pointer rounded-full px-3.5 py-1 text-[13px] font-medium transition-colors ${
                        promptMode === "task"
                          ? "bg-[var(--claude-accent)] text-white shadow-sm"
                          : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
                      }`}
                    >
                      Mode Tugas
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleShufflePrompt}
                    className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] text-[var(--claude-text-muted)] transition-colors hover:bg-[var(--claude-hover)] hover:text-[var(--claude-text)]"
                  >
                    <Shuffle className="size-3.5" strokeWidth={1.8} aria-hidden="true" />
                    <span>Contoh prompt</span>
                  </button>
                </div>

                <label htmlFor="landing-hero-prompt" className="sr-only">
                  Instruksi untuk Clint AI
                </label>
                <textarea
                  id="landing-hero-prompt"
                  value={promptValue}
                  onChange={(e) => setPromptValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSubmitHeroPrompt();
                    }
                  }}
                  rows={3}
                  placeholder="Ketik pertanyaan riset atau proyek yang ingin Anda bangun..."
                  className="mt-3.5 w-full resize-none bg-transparent text-[15px] font-normal leading-[1.55] text-[var(--claude-text)] placeholder:text-[var(--claude-text-muted)] focus:outline-none"
                />

                <div className="mt-4 flex items-center justify-between gap-3 pt-2 border-t border-[var(--claude-border)]/60">
                  <span className="text-[12.5px] text-[var(--claude-text-muted)]">
                    {promptMode === "task"
                      ? "Membangun kode, verifikasi build, dan pratinjau langsung."
                      : "Menelusuri web dengan sitasi dan penalaran terstruktur."}
                  </span>

                  <button
                    type="submit"
                    aria-label="Kirim instruksi dan buka workspace"
                    className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--claude-accent)] text-white transition-transform hover:scale-[1.04] active:scale-[0.96] shadow-sm"
                  >
                    <ArrowUp className="size-4.5" strokeWidth={2.1} aria-hidden="true" />
                  </button>
                </div>
              </form>
            </div>
          </div>
        </section>

        {/* Capabilities Section */}
        <section
          id="landing-capabilities"
          className={`border-y py-16 sm:py-24 ${
            isDark ? "border-[#3E3E3A] bg-[#1F1E1C]/60" : "border-[#E4E1D8] bg-[#F4F3EE]/50"
          }`}
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <h2
                className={`text-[clamp(1.85rem,3.4vw,2.8rem)] font-light leading-[1.12] tracking-[-0.02em] ${
                  isDark ? "text-[#ECEAE4]" : "text-[#1F1E1C]"
                }`}
              >
                <span>Dirancang untuk kerja nyata.</span>
                <span className={`block mt-1 ${isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"}`}>
                  Bukan sekadar obrolan biasa.
                </span>
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
              <article
                className={`flex flex-col justify-between rounded-2xl border p-6 transition-colors ${
                  isDark
                    ? "border-[#3E3E3A] bg-[#30302E]"
                    : "border-[#E4E1D8] bg-[#FFFFFF]"
                }`}
              >
                <div>
                  <div className="flex items-center gap-2 text-[var(--claude-accent)]">
                    <MessageSquare className="size-4" strokeWidth={1.8} aria-hidden="true" />
                    <span className="text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--claude-text-muted)]">
                      Obrolan & Web Search
                    </span>
                  </div>
                  <h3 className="mt-4 text-[20px] font-medium leading-[1.3] text-[var(--claude-text)]">
                    Riset langsung dengan sitasi sumber
                  </h3>
                  <p className="mt-3 text-[14px] font-light leading-[1.6] text-[var(--claude-text-muted)]">
                    Mencari informasi terkini di web, membaca isi halaman penuh, menampilkan kueri aktif beserta favicon sumber terverifikasi, dan menyertakan sitasi ringkas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEnterWorkspace({ mode: "chat" })}
                  className="mt-6 inline-flex min-h-[36px] w-fit cursor-pointer items-center gap-2 text-[13.5px] font-medium text-[var(--claude-accent)] hover:underline"
                >
                  <span>Buka Mode Obrolan</span>
                  <ArrowRight className="size-3.5" strokeWidth={1.8} />
                </button>
              </article>

              <article
                className={`flex flex-col justify-between rounded-2xl border p-6 transition-colors ${
                  isDark
                    ? "border-[#3E3E3A] bg-[#30302E]"
                    : "border-[#E4E1D8] bg-[#FFFFFF]"
                }`}
              >
                <div>
                  <div className="flex items-center gap-2 text-[var(--claude-accent)]">
                    <Bot className="size-4" strokeWidth={1.8} aria-hidden="true" />
                    <span className="text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--claude-text-muted)]">
                      Agen Tugas Otonom
                    </span>
                  </div>
                  <h3 className="mt-4 text-[20px] font-medium leading-[1.3] text-[var(--claude-text)]">
                    Tulis kode, pasang paket, verifikasi build
                  </h3>
                  <p className="mt-3 text-[14px] font-light leading-[1.6] text-[var(--claude-text-muted)]">
                    Membangun proyek multi-file, memasang dependensi npm, menjalankan perintah terminal, dan menguji pratinjau langsung di desktop serta mobile.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEnterWorkspace({ mode: "task" })}
                  className="mt-6 inline-flex min-h-[36px] w-fit cursor-pointer items-center gap-2 text-[13.5px] font-medium text-[var(--claude-accent)] hover:underline"
                >
                  <span>Buka Mode Tugas</span>
                  <ArrowRight className="size-3.5" strokeWidth={1.8} />
                </button>
              </article>

              <article
                className={`flex flex-col justify-between rounded-2xl border p-6 transition-colors ${
                  isDark
                    ? "border-[#3E3E3A] bg-[#30302E]"
                    : "border-[#E4E1D8] bg-[#FFFFFF]"
                }`}
              >
                <div>
                  <div className="flex items-center gap-2 text-[var(--claude-accent)]">
                    <AudioLines className="size-4" strokeWidth={1.8} aria-hidden="true" />
                    <span className="text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--claude-text-muted)]">
                      Suara Realistis
                    </span>
                  </div>
                  <h3 className="mt-4 text-[20px] font-medium leading-[1.3] text-[var(--claude-text)]">
                    Panggilan suara ekspresif & stabil
                  </h3>
                  <p className="mt-3 text-[14px] font-light leading-[1.6] text-[var(--claude-text-muted)]">
                    Suara alami dengan intonasi emosional, karakter anime, jeda wajar, dan pemulihan koneksi otomatis saat dibisukan dalam waktu lama.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEnterWorkspace({ openCall: true })}
                  className="mt-6 inline-flex min-h-[36px] w-fit cursor-pointer items-center gap-2 text-[13.5px] font-medium text-[var(--claude-accent)] hover:underline"
                >
                  <span>Mulai Panggilan Suara</span>
                  <ArrowRight className="size-3.5" strokeWidth={1.8} />
                </button>
              </article>
            </div>
          </div>
        </section>

        {/* Workflows & Engineering Section */}
        <section
          id="landing-workflows"
          className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24"
        >
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-5">
              <h2
                className={`text-[clamp(1.75rem,3.2vw,2.7rem)] font-light leading-[1.12] tracking-[-0.02em] ${
                  isDark ? "text-[#ECEAE4]" : "text-[#1F1E1C]"
                }`}
              >
                <span>Kontrol penuh dari riset</span>
                <span className={`block mt-1 ${isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"}`}>
                  hingga rilis siap pakai.
                </span>
              </h2>
              <p
                className={`mt-4 text-[14.5px] font-light leading-[1.6] ${
                  isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"
                }`}
              >
                Seluruh proses berjalan transparan: Anda melihat kueri penelusuran nyata, daftar file proyek yang ditulis, hasil audit kualitas, hingga tautan pratinjau live.
              </p>

              <div className="mt-7 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() =>
                    onEnterWorkspace({
                      mode: "task",
                      initialPrompt:
                        "Buat halaman web portofolio produk yang bersih dan responsif, lalu jalankan audit kualitas serta verifikasi build sebelum menyimpulkan.",
                    })
                  }
                  className="min-h-[42px] cursor-pointer whitespace-nowrap rounded-full bg-[var(--claude-accent)] px-5 py-2 text-[13.5px] font-medium text-white transition-colors hover:bg-[var(--claude-accent-hover)] shadow-sm"
                >
                  Uji Alur Kerja Tugas
                </button>
                <button
                  type="button"
                  onClick={() => onEnterWorkspace({ openSettings: true })}
                  className={`inline-flex min-h-[42px] cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border px-5 py-2 text-[13.5px] font-normal transition-colors ${
                    isDark
                      ? "border-[#3E3E3A] text-[#ECEAE4] hover:border-[var(--claude-accent)]"
                      : "border-[#E4E1D8] text-[#1F1E1C] hover:border-[var(--claude-accent)]"
                  }`}
                >
                  <SlidersHorizontal className="size-3.5 text-[var(--claude-accent)]" strokeWidth={1.8} />
                  <span>Buka Pengaturan</span>
                </button>
              </div>
            </div>

            <div id="landing-engineering" className="space-y-4 lg:col-span-7">
              <div
                className={`rounded-2xl border p-6 transition-colors ${
                  isDark
                    ? "border-[#3E3E3A] bg-[#30302E]"
                    : "border-[#E4E1D8] bg-[#FFFFFF]"
                }`}
              >
                <div className="flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--claude-accent)]">
                  <Globe className="size-3.5" strokeWidth={1.8} />
                  <span>01 · Penelusuran Web Terstruktur</span>
                </div>
                <h3 className="mt-2.5 text-[18px] font-medium text-[var(--claude-text)]">
                  Kueri nyata, domain terverifikasi, tanpa data demo
                </h3>
                <p className="mt-2 text-[14px] font-light leading-[1.6] text-[var(--claude-text-muted)]">
                  Menampilkan kueri aktif dan tautan sumber asli yang berhasil diambil pada sesi tersebut, lengkap dengan tautan langsung dan ringkasan sitasi.
                </p>
              </div>

              <div
                className={`rounded-2xl border p-6 transition-colors ${
                  isDark
                    ? "border-[#3E3E3A] bg-[#30302E]"
                    : "border-[#E4E1D8] bg-[#FFFFFF]"
                }`}
              >
                <div className="flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--claude-accent)]">
                  <ShieldCheck className="size-3.5" strokeWidth={1.8} />
                  <span>02 · Audit Kualitas Desain & Kode</span>
                </div>
                <h3 className="mt-2.5 text-[18px] font-medium text-[var(--claude-text)]">
                  Bebas pola UI generik, bebas emoji, kontras WCAG terukur
                </h3>
                <p className="mt-2 text-[14px] font-light leading-[1.6] text-[var(--claude-text-muted)]">
                  Memindai kode UI, copywriting, aksesibilitas keyboard, tata letak mobile, serta rasio kontras warna secara otomatis sebelum hasil diserahkan.
                </p>
              </div>

              <div
                className={`rounded-2xl border p-6 transition-colors ${
                  isDark
                    ? "border-[#3E3E3A] bg-[#30302E]"
                    : "border-[#E4E1D8] bg-[#FFFFFF]"
                }`}
              >
                <div className="flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--claude-accent)]">
                  <Terminal className="size-3.5" strokeWidth={1.8} />
                  <span>03 · Verifikasi Build & Pratinjau Live</span>
                </div>
                <h3 className="mt-2.5 text-[18px] font-medium text-[var(--claude-text)]">
                  Teruji di ruang kerja, siap dibuka langsung di pratinjau
                </h3>
                <p className="mt-2 text-[14px] font-light leading-[1.6] text-[var(--claude-text-muted)]">
                  Kompilasi TypeScript, validasi HTML/aset lokal, eksekusi tes terisolasi, hingga build produksi diperiksa sebelum tautan pratinjau live disajikan.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Non-Classic Interactive Architectural Footer */}
      <footer
        className={`border-t py-12 px-4 sm:px-6 transition-colors ${
          isDark ? "border-[#3E3E3A] bg-[#1F1E1C]" : "border-[#E4E1D8] bg-[#F4F3EE]"
        }`}
      >
        <div className="mx-auto max-w-6xl flex flex-col items-start justify-between gap-8 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <ClaudeLogo className="size-5 text-[var(--claude-accent)]" />
            <span className="text-[15px] font-medium tracking-[-0.01em]">Clint AI</span>
            <span className={`text-[13px] font-light ${isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"}`}>
              · Ruang kerja AI terintegrasi
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-[13.5px] font-normal">
            <button
              type="button"
              onClick={() => setActiveDocModal("docs")}
              className="cursor-pointer text-[var(--claude-text)] hover:text-[var(--claude-accent)] transition-colors"
            >
              Docs
            </button>
            <button
              type="button"
              onClick={() => setActiveDocModal("privacy")}
              className="cursor-pointer text-[var(--claude-text)] hover:text-[var(--claude-accent)] transition-colors"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setActiveDocModal("terms")}
              className="cursor-pointer text-[var(--claude-text)] hover:text-[var(--claude-accent)] transition-colors"
            >
              Terms of Service
            </button>
            <button
              type="button"
              onClick={() => setActiveDocModal("blog")}
              className="cursor-pointer text-[var(--claude-text)] hover:text-[var(--claude-accent)] transition-colors"
            >
              Blog
            </button>
          </div>
        </div>
      </footer>

      {/* Interactive Docs / Legal / Blog Modal Reader */}
      {activeDocModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-call-overlay"
        >
          <div
            className={`relative w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-3xl border p-6 sm:p-8 shadow-2xl ${
              isDark ? "border-[#3E3E3A] bg-[#262624] text-[#ECEAE4]" : "border-[#E4E1D8] bg-[#FFFFFF] text-[#1F1E1C]"
            }`}
          >
            <div className="flex items-center justify-between pb-4 border-b border-[var(--claude-border)]">
              <div className="flex items-center gap-2.5">
                <Sparkles className="size-5 text-[var(--claude-accent)]" />
                <h3 className="text-lg font-medium">
                  {activeDocModal === "docs" && "Dokumentasi & Panduan Clint AI"}
                  {activeDocModal === "privacy" && "Kebijakan Privasi (Privacy Policy)"}
                  {activeDocModal === "terms" && "Ketentuan Layanan (Terms of Service)"}
                  {activeDocModal === "blog" && "Catatan Pembaruan & Blog"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveDocModal(null)}
                aria-label="Tutup jendela"
                className="flex size-8 items-center justify-center rounded-full border border-[var(--claude-border)] hover:bg-[var(--claude-hover)] transition-colors"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-[14px] font-light leading-[1.6]">
              {activeDocModal === "docs" && (
                <>
                  <p>
                    Clint AI menyediakan ruang kerja ganda yang dirancang khusus untuk pengembang, peneliti, dan kreator profesional.
                  </p>
                  <h4 className="font-medium text-[var(--claude-text)] pt-2">Fitur Utama:</h4>
                  <ul className="list-disc pl-5 space-y-1.5 text-[13.5px]">
                    <li><strong>Mode Obrolan:</strong> Riset internet real-time dengan sitasi domain terverifikasi dan streaming respons instan.</li>
                    <li><strong>Mode Tugas Otonom:</strong> Agen coding multi-file yang menulis skrip, memasang dependensi, menjalankan perintah, dan memverifikasi build di browser.</li>
                    <li><strong>Panggilan Suara Realistis:</strong> Interaksi suara berlatensi rendah dengan ragam emosi, pemulihan koneksi otomatis, dan tanpa jeda galat.</li>
                    <li><strong>Pengaturan Terstruktur:</strong> Pengelolaan riwayat, ekspor chat, dan pengaturan profil terorganisir per halaman.</li>
                  </ul>
                </>
              )}

              {activeDocModal === "privacy" && (
                <>
                  <p>
                    Privasi Anda adalah prioritas utama kami. Clint AI menjaga kerahasiaan data sesi dan riwayat obrolan Anda dengan standar keamanan tinggi.
                  </p>
                  <h4 className="font-medium text-[var(--claude-text)] pt-2">Komitmen Kami:</h4>
                  <ul className="list-disc pl-5 space-y-1.5 text-[13.5px]">
                    <li>Data riwayat obrolan disimpan secara lokal pada perangkat Anda atau sesi terenkripsi.</li>
                    <li>Tidak ada penjualan data pribadi kepada pihak ketiga.</li>
                    <li>Anda memiliki kendali penuh untuk menghapus atau mengekspor riwayat chat kapan saja.</li>
                  </ul>
                </>
              )}

              {activeDocModal === "terms" && (
                <>
                  <p>
                    Dengan menggunakan layanan Clint AI, Anda menyetujui ketentuan penggunaan yang berlaku untuk mendukung produktivitas dan etika kecerdasan buatan.
                  </p>
                  <h4 className="font-medium text-[var(--claude-text)] pt-2">Ketentuan Layanan:</h4>
                  <ul className="list-disc pl-5 space-y-1.5 text-[13.5px]">
                    <li>Layanan disediakan untuk penggunaan produktif, riset, dan pengembangan perangkat lunak.</li>
                    <li>Pengguna bertanggung jawab penuh atas konten yang dihasilkan atau dijalankan melalui agen otonom.</li>
                    <li>Kami berkomitmen menjaga ketersediaan layanan dan pembaruan berkala.</li>
                  </ul>
                </>
              )}

              {activeDocModal === "blog" && (
                <>
                  <p>
                    Ikuti perkembangan terbaru fitur, peningkatan performa, dan standar kualitas di Clint AI.
                  </p>
                  <h4 className="font-medium text-[var(--claude-text)] pt-2">Pembaruan Terkini:</h4>
                  <ul className="list-disc pl-5 space-y-1.5 text-[13.5px]">
                    <li><strong>Desain Antarmuka Baru:</strong> Mengadopsi palet Terracotta & Milk/Dark dengan tata letak editorial yang bersih dan fokus.</li>
                    <li><strong>Pemeriksaan Tampilan Mobile & Desktop:</strong> Peningkatan ketepatan audit responsif untuk memastikan tidak ada komponen yang keluar layar.</li>
                    <li><strong>Optimasi Suara Live:</strong> Peningkatan stabilitas reconnect otomatis dan respons suara natural.</li>
                  </ul>
                </>
              )}
            </div>

            <div className="mt-8 pt-4 border-t border-[var(--claude-border)] flex justify-end">
              <button
                type="button"
                onClick={() => setActiveDocModal(null)}
                className="rounded-full bg-[var(--claude-accent)] px-5 py-2 text-xs font-medium text-white hover:bg-[var(--claude-accent-hover)] transition-colors"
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
