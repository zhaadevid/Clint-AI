import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  AudioLines,
  Bot,
  CheckCircle2,
  Code2,
  FileText,
  Globe,
  Menu,
  Moon,
  ShieldCheck,
  SlidersHorizontal,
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

export interface LandingPageProps {
  savedConversationsCount: number;
  theme?: "light" | "dark";
  onToggleTheme?: () => void;
  onEnterWorkspace: (options?: {
    mode?: WorkspaceMode;
    initialPrompt?: string;
    selectedModel?: string;
    openCall?: boolean;
    openSettings?: boolean;
  }) => void;
}

type DocModalKey = "docs" | "privacy" | "terms" | "blog";
type CapabilityKey = "search" | "agent" | "voice";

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
    title: "Menulis file proyek, memasang paket, dan memverifikasi build",
    summary:
      "Dalam Mode Kerja, agen bekerja di ruang kerja proyek terisolasi: menulis berkas HTML, TypeScript, React, atau Flutter Android, memasang dependensi, dan memeriksa hasil build sebelum laporan akhir dikirim.",
    modeOption: { mode: "task" },
    ctaLabel: "Buka Mode Kerja",
    highlights: [
      "Klarifikasi kebutuhan singkat sebelum mulai menulis kode",
      "Penyimpanan file bertahap agar progres tetap aman jika koneksi terputus",
      "Audit kualitas kode, kontras WCAG, dan inspeksi layar 1440px serta 375px",
    ],
    previewTitle: "Ruang Kerja Tugas Terisolasi",
    previewRows: [
      { tag: "Berkas", text: "Menulis kode lengkap ke workspace tanpa potongan placeholder" },
      { tag: "Uji", text: "Menjalankan pemeriksaan sintaks, tsc --noEmit, dan npm run build" },
      { tag: "Pratinjau", text: "Menyediakan tautan preview langsung yang dapat dibuka di tab baru" },
    ],
  },
  voice: {
    index: "03",
    label: "Panggilan Suara",
    title: "Percakapan suara dua arah dengan pemulihan koneksi",
    summary:
      "Terhubung melalui antarmuka panggilan suara langsung untuk berdiskusi secara lisan, lengkap dengan kontrol mikrofon, pemilihan karakter suara, serta penyambungan ulang otomatis saat koneksi diam.",
    modeOption: { openCall: true },
    ctaLabel: "Mulai Panggilan Suara",
    highlights: [
      "Mendukung pengiriman suara ekspresif dan jeda percakapan alami",
      "Kontrol bisu mikrofon dan penyesuaian profil suara di modal panggilan",
      "Rekap percakapan tetap tersimpan rapi di riwayat ruang kerja",
    ],
    previewTitle: "Sesi Suara Real-Time",
    previewRows: [
      { tag: "Audio", text: "Menangkap input mikrofon dengan transkripsi dan respons lisan" },
      { tag: "Koneksi", text: "Menjaga sesi tetap hidup dan menyambung ulang jika terputus" },
      { tag: "Kontrol", text: "Pengaturan suara, teks transkrip, dan akhir sesi dalam satu modal" },
    ],
  },
};

export const LandingPage: React.FC<LandingPageProps> = ({
  savedConversationsCount,
  theme = "dark",
  onToggleTheme,
  onEnterWorkspace,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [promptValue, setPromptValue] = useState("");
  const [activeCapability, setActiveCapability] = useState<CapabilityKey>("agent");
  const [activeDocModal, setActiveDocModal] = useState<DocModalKey | null>(null);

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
    appType,
  }: {
    message: string;
    agent: PromptAgentOption;
    appType: PromptAppType;
  }) => {
    const clean = message.trim();
    const targetMode: WorkspaceMode = "task";

    let finalPrompt: string | undefined = clean || undefined;
    if (appType === "Mobile App") {
      if (!clean) {
        finalPrompt =
          "Buat aplikasi mobile Flutter dengan arsitektur Riverpod, Material 3, dan verifikasi emulator Android.";
      } else if (!/\b(flutter|android|mobile|apk|dart)\b/i.test(clean)) {
        finalPrompt = `${clean} (Bangun sebagai aplikasi mobile Flutter & Android lengkap beserta uji coba emulator)`;
      }
    }

    onEnterWorkspace({
      mode: targetMode,
      selectedModel: agent.modelId,
      initialPrompt: finalPrompt,
    });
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
      className={`h-full w-full overflow-y-auto overflow-x-hidden font-sans transition-colors duration-200 ${
        isDark
          ? "bg-[#151515] text-[#ECEAE4] selection:bg-[#D97757]/30 selection:text-white"
          : "bg-[#FAF9F5] text-[#1F1E1C] selection:bg-[#D97757]/20 selection:text-[#1F1E1C]"
      }`}
    >
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md transition-colors ${
          isDark
            ? "border-[#2D2C29] bg-[#151515]/92 text-[#ECEAE4]"
            : "border-[#E4E1D8] bg-[#FAF9F5]/92 text-[#1F1E1C]"
        }`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-8 min-w-0">
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="inline-flex shrink-0 cursor-pointer items-center gap-2.5 rounded-sm text-left focus-visible:outline-2 focus-visible:outline-[#D97757]"
            >
              <ClaudeLogo className="size-6 text-[#D97757]" />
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
            </nav>
          </div>

          {savedConversationsCount > 0 && (
            <div className="hidden items-center sm:flex shrink-0">
              <button
                type="button"
                onClick={() => onEnterWorkspace()}
                className={`cursor-pointer whitespace-nowrap rounded-full px-3.5 py-2 text-[13.5px] font-normal transition-colors focus-visible:outline-2 focus-visible:outline-[#D97757] ${
                  isDark
                    ? "text-[#B6B4AC] hover:text-[#ECEAE4]"
                    : "text-[#5E5B54] hover:text-[#1F1E1C]"
                }`}
              >
                Riwayat ({savedConversationsCount})
              </button>
            </div>
          )}

          <div className="flex items-center gap-2 sm:hidden shrink-0">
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
              {savedConversationsCount > 0 && (
                <button
                  type="button"
                  onClick={() => onEnterWorkspace()}
                  className={`min-h-[42px] rounded-md px-3 text-left text-[14px] ${
                    isDark ? "text-[#B6B4AC] hover:text-[#ECEAE4]" : "text-[#5E5B54] hover:text-[#1F1E1C]"
                  }`}
                >
                  Riwayat ({savedConversationsCount})
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      <main>
        {/* Hero: Retool-inspired thin weight 300 display + two-tone split + contrasting Milk prompt card */}
        <section className="mx-auto max-w-5xl px-4 pt-12 pb-16 sm:px-6 sm:pt-20 sm:pb-24">
          <div className="mx-auto max-w-3xl text-center">
            <h1
              className={`text-[clamp(2.25rem,5.2vw,4.3rem)] font-light leading-[1.06] tracking-[-0.025em] ${
                isDark ? "text-[#ECEAE4]" : "text-[#151515]"
              }`}
            >
              <span className="block">Riset, tulis kode, dan uji.</span>
              <span className="mt-1.5 block">
                Dalam satu ruang kerja terarah.
              </span>
            </h1>

            <p
              className={`mx-auto mt-6 max-w-xl text-[15px] font-normal leading-[1.6] ${
                isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
              }`}
            >
              Clint AI menyatukan riset web bersitasi, agen kerja untuk membangun serta memverifikasi proyek multi-file web dan mobile, serta panggilan suara dua arah.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onEnterWorkspace({ mode: "task" })}
                className="min-h-[44px] cursor-pointer whitespace-nowrap rounded-full bg-[#C25A38] px-6 py-2.5 text-[14.5px] font-medium text-white transition-colors hover:bg-[#AE4D2D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D97757]"
              >
                Buka Ruang Kerja
              </button>
              <button
                type="button"
                onClick={() => onEnterWorkspace({ openCall: true })}
                className={`min-h-[44px] cursor-pointer whitespace-nowrap rounded-full border px-6 py-2.5 text-[14.5px] font-normal transition-colors focus-visible:outline-2 focus-visible:outline-[#D97757] ${
                  isDark
                    ? "border-[#3E3E3A] text-[#ECEAE4] hover:border-[#D97757] hover:bg-white/[0.04]"
                    : "border-[#D8D4C9] bg-[#FFFFFF] text-[#1F1E1C] hover:border-[#C25A38]"
                }`}
              >
                Panggilan Suara
              </button>
            </div>
          </div>

          <div className="mx-auto mt-12 max-w-2xl sm:mt-16">
            <PromptAgentTextarea
              value={promptValue}
              onChange={setPromptValue}
              onSubmit={handleSubmitHeroPrompt}
              isDark={isDark}
            />
          </div>
        </section>

        {/* Non-classic interactive workbench section: Asymmetric 12-col split with crisp 4px structural radii */}
        <section
          id="landing-capabilities"
          className={`border-y py-16 sm:py-24 ${
            isDark ? "border-[#2D2C29] bg-[#1B1A18]" : "border-[#E4E1D8] bg-[#F4F3EE]"
          }`}
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
              <div className="max-w-2xl">
                <h2
                  className={`text-[clamp(1.85rem,3.4vw,2.85rem)] font-light leading-[1.1] tracking-[-0.02em] ${
                    isDark ? "text-[#ECEAE4]" : "text-[#1F1E1C]"
                  }`}
                >
                  <span>Alur kerja utama.</span>
                  <span className={`block mt-1 ${isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"}`}>
                    Fokus penuh dari riset hingga verifikasi.
                  </span>
                </h2>
              </div>
              <p
                className={`max-w-sm text-[14px] font-normal leading-[1.55] ${
                  isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
                }`}
              >
                Setiap langkah terhubung dalam satu riwayat kerja sehingga konteks proyek tidak perlu diulang dari awal.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left architectural index selector (5 cols) */}
              <div className="flex flex-col divide-y rounded-2xl border lg:col-span-5 overflow-hidden self-start w-full min-w-0 border-[#3E3E3A]/60 dark:divide-[#2D2C29] divide-[#E4E1D8]">
                {(["search", "agent", "voice"] as CapabilityKey[]).map((key) => {
                  const item = CAPABILITY_PANELS[key];
                  const active = activeCapability === key;
                  const Icon =
                    key === "search" ? Globe : key === "agent" ? Bot : AudioLines;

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
                            className={`text-[15.5px] font-medium ${
                              isDark ? "text-[#ECEAE4]" : "text-[#1F1E1C]"
                            }`}
                          >
                            {item.label}
                          </span>
                          <Icon
                            className={`size-4 shrink-0 ${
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
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-4 border-[#3E3E3A]/40 dark:border-[#3E3E3A] border-[#E4E1D8]">
                    <span className="font-mono text-[12px] uppercase tracking-[0.08em] text-[#C25A38] dark:text-[#D97757]">
                      {currentCap.index} / {currentCap.label}
                    </span>
                    <span
                      className={`text-[12px] ${
                        isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"
                      }`}
                    >
                      {currentCap.previewTitle}
                    </span>
                  </div>

                  <h3
                    className={`mt-5 text-[22px] font-normal leading-[1.25] tracking-[-0.015em] ${
                      isDark ? "text-[#ECEAE4]" : "text-[#1F1E1C]"
                    }`}
                  >
                    {currentCap.title}
                  </h3>

                  <p
                    className={`mt-3 text-[14.5px] font-normal leading-[1.6] ${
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

                <div className="mt-7 flex items-center justify-between pt-4 border-t border-[#3E3E3A]/40 dark:border-[#3E3E3A] border-[#E4E1D8]">
                  <button
                    type="button"
                    onClick={() => onEnterWorkspace(currentCap.modeOption)}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full bg-[#C25A38] px-5 py-2 text-[13.5px] font-medium text-white transition-colors hover:bg-[#AE4D2D] focus-visible:outline-2 focus-visible:outline-[#D97757]"
                  >
                    <span>{currentCap.ctaLabel}</span>
                    <ArrowRight className="size-4" strokeWidth={1.8} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Architectural Ledger Section: Workflow & Standards without classic rounded cards */}
        <section
          id="landing-workflows"
          className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24"
        >
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <h2
                className={`text-[clamp(1.75rem,3.2vw,2.75rem)] font-light leading-[1.12] tracking-[-0.02em] ${
                  isDark ? "text-[#ECEAE4]" : "text-[#1F1E1C]"
                }`}
              >
                <span>Proses terlihat jelas.</span>
                <span className={`block mt-1 ${isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"}`}>
                  Dari kueri pertama hingga hasil verifikasi.
                </span>
              </h2>
            </div>

            <div className="flex flex-wrap gap-3 lg:col-span-5 lg:justify-end">
              <button
                type="button"
                onClick={() =>
                  onEnterWorkspace({
                    mode: "task",
                    initialPrompt:
                      "Buat halaman kalkulator estimasi biaya proyek sederhana dengan ringkasan rincian dan verifikasi build.",
                  })
                }
                className="min-h-[42px] cursor-pointer whitespace-nowrap rounded-full bg-[#C25A38] px-5 py-2 text-[13.5px] font-medium text-white transition-colors hover:bg-[#AE4D2D] focus-visible:outline-2 focus-visible:outline-[#D97757]"
              >
                Uji Tugas Baru
              </button>
              <button
                type="button"
                onClick={() => onEnterWorkspace({ openSettings: true })}
                className={`inline-flex min-h-[42px] cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border px-5 py-2 text-[13.5px] font-normal transition-colors focus-visible:outline-2 focus-visible:outline-[#D97757] ${
                  isDark
                    ? "border-[#3E3E3A] text-[#ECEAE4] hover:border-[#D97757]"
                    : "border-[#D8D4C9] bg-[#FFFFFF] text-[#1F1E1C] hover:border-[#C25A38]"
                }`}
              >
                <SlidersHorizontal className="size-3.5 text-[#D97757]" strokeWidth={1.8} />
                <span>Pengaturan</span>
              </button>
            </div>
          </div>

          {/* Hairline-bordered architectural spec grid */}
          <div
            id="landing-standards"
            className={`mt-10 grid grid-cols-1 divide-y overflow-hidden rounded-2xl border md:grid-cols-3 md:divide-x md:divide-y-0 ${
              isDark
                ? "divide-[#2D2C29] border-[#2D2C29] bg-[#1C1B19]"
                : "divide-[#E4E1D8] border-[#E4E1D8] bg-[#FFFFFF]"
            }`}
          >
            <div className="flex flex-col justify-between p-6 sm:p-7">
              <div>
                <div className="flex items-center justify-between border-t-2 border-[#D97757] pt-4">
                  <span className="font-mono text-[12px] text-[#C25A38] dark:text-[#D97757]">
                    01 / RISET WEB
                  </span>
                  <Globe className="size-4 text-[#D97757]" strokeWidth={1.8} aria-hidden="true" />
                </div>
                <h3
                  className={`mt-4 text-[18px] font-normal ${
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

            <div className="flex flex-col justify-between p-6 sm:p-7">
              <div>
                <div className="flex items-center justify-between border-t-2 border-[#D97757] pt-4">
                  <span className="font-mono text-[12px] text-[#C25A38] dark:text-[#D97757]">
                    02 / AUDIT DESAIN & KODE
                  </span>
                  <ShieldCheck className="size-4 text-[#D97757]" strokeWidth={1.8} aria-hidden="true" />
                </div>
                <h3
                  className={`mt-4 text-[18px] font-normal ${
                    isDark ? "text-[#ECEAE4]" : "text-[#1F1E1C]"
                  }`}
                >
                  Pemeriksaan UI, aksesibilitas, dan teks
                </h3>
                <p
                  className={`mt-2.5 text-[14px] font-normal leading-[1.6] ${
                    isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
                  }`}
                >
                  Sistem memeriksa kepatuhan bebas emoji Unicode, keselarasan rasio kontras WCAG, atribut HTML semantik, serta tata letak pada ukuran 1440px dan 375px.
                </p>
              </div>
              <p className={`mt-6 font-mono text-[11.5px] ${isDark ? "text-[#8B867F]" : "text-[#6E6B63]"}`}>
                Pemeriksaan Otomatis Pra-Rilis
              </p>
            </div>

            <div className="flex flex-col justify-between p-6 sm:p-7">
              <div>
                <div className="flex items-center justify-between border-t-2 border-[#D97757] pt-4">
                  <span className="font-mono text-[12px] text-[#C25A38] dark:text-[#D97757]">
                    03 / BUILD & LANJUTKAN
                  </span>
                  <Terminal className="size-4 text-[#D97757]" strokeWidth={1.8} aria-hidden="true" />
                </div>
                <h3
                  className={`mt-4 text-[18px] font-normal ${
                    isDark ? "text-[#ECEAE4]" : "text-[#1F1E1C]"
                  }`}
                >
                  Progres file tersimpan per langkah
                </h3>
                <p
                  className={`mt-2.5 text-[14px] font-normal leading-[1.6] ${
                    isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
                  }`}
                >
                  Setiap file proyek langsung ditulis ke ruang kerja dan diuji lewat TypeScript/build. Jika koneksi terputus di tengah tugas, tombol Lanjutkan menyambung dari file terakhir.
                </p>
              </div>
              <p className={`mt-6 font-mono text-[11.5px] ${isDark ? "text-[#8B867F]" : "text-[#6E6B63]"}`}>
                Workspace Multi-File & Preview
              </p>
            </div>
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
              <h2 className="mt-2 text-[clamp(1.45rem,2.6vw,2.1rem)] font-light tracking-[-0.02em]">
                Siap mengerjakan sesi berikutnya?
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onEnterWorkspace({ mode: "task" })}
                className="min-h-[42px] cursor-pointer whitespace-nowrap rounded-full bg-[#C25A38] px-5 py-2 text-[13.5px] font-medium text-white transition-colors hover:bg-[#AE4D2D] focus-visible:outline-2 focus-visible:outline-[#D97757]"
              >
                Buat Proyek di Mode Kerja
              </button>
              <button
                type="button"
                onClick={() => onEnterWorkspace({ openCall: true })}
                className={`min-h-[42px] cursor-pointer whitespace-nowrap rounded-full border px-5 py-2 text-[13.5px] font-normal transition-colors focus-visible:outline-2 focus-visible:outline-[#D97757] ${
                  isDark
                    ? "border-[#3E3E3A] text-[#ECEAE4] hover:border-[#D97757]"
                    : "border-[#D2CEC3] bg-[#FAF9F5] text-[#1F1E1C] hover:border-[#C25A38]"
                }`}
              >
                Panggilan Suara
              </button>
            </div>
          </div>

          {/* Bottom asymmetrical index grid */}
          <div className="grid grid-cols-1 gap-10 pt-10 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <ClaudeLogo className="size-5 text-[#D97757]" />
                <span className="text-[15.5px] font-medium tracking-[-0.01em]">Clint AI</span>
              </div>
              <p
                className={`max-w-sm text-[13.5px] font-normal leading-[1.6] ${
                  isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
                }`}
              >
                Antarmuka kerja untuk riset web bersitasi, penulisan kode multi-file dengan verifikasi build, dan panggilan suara langsung.
              </p>
              {onToggleTheme ? (
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 font-mono text-[12px] transition-colors focus-visible:outline-2 focus-visible:outline-[#D97757] ${
                    isDark
                      ? "border-[#3E3E3A] bg-[#242424] text-[#ECEAE4] hover:border-[#D97757]"
                      : "border-[#D8D4C9] bg-[#FAF9F5] text-[#1F1E1C] hover:border-[#C25A38]"
                  }`}
                >
                  {isDark ? <Sun className="size-3.5 text-[#D97757]" /> : <Moon className="size-3.5 text-[#C25A38]" />}
                  <span>Tema: {isDark ? "Dark Terracotta" : "Milk Terracotta"}</span>
                </button>
              ) : (
                <p
                  className={`font-mono text-[12px] ${
                    isDark ? "text-[#8B867F]" : "text-[#6E6B63]"
                  }`}
                >
                  Tema aktif: {isDark ? "Dark Terracotta" : "Milk Terracotta"}
                </p>
              )}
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
                <li>
                  <button
                    type="button"
                    onClick={() => onEnterWorkspace({ openCall: true })}
                    className="cursor-pointer transition-colors hover:text-[#D97757]"
                  >
                    Panggilan Suara
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onEnterWorkspace({ openSettings: true })}
                    className="cursor-pointer transition-colors hover:text-[#D97757]"
                  >
                    Pengaturan
                  </button>
                </li>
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
                  <button
                    type="button"
                    onClick={() => setActiveDocModal("blog")}
                    className="cursor-pointer transition-colors hover:text-[#D97757]"
                  >
                    Blog
                  </button>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-3 space-y-2.5">
              <h3 className="font-mono text-[11.5px] uppercase tracking-[0.08em] text-[#C25A38] dark:text-[#D97757]">
                Kebijakan & Ketentuan
              </h3>
              <ul className="space-y-2 text-[13.5px]">
                <li>
                  <button
                    type="button"
                    onClick={() => setActiveDocModal("privacy")}
                    className="cursor-pointer transition-colors hover:text-[#D97757]"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setActiveDocModal("terms")}
                    className="cursor-pointer transition-colors hover:text-[#D97757]"
                  >
                    Terms of Service
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </footer>

      {/* Accessible Modal Reader for Docs / Privacy Policy / Terms of Service / Blog */}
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
                {activeDocModal === "docs" ? (
                  <Code2 className="size-5 text-[#D97757]" />
                ) : (
                  <FileText className="size-5 text-[#D97757]" />
                )}
                <h3 id="landing-doc-modal-title" className="text-lg font-medium">
                  {activeDocModal === "docs" && "Dokumentasi Clint AI"}
                  {activeDocModal === "privacy" && "Privacy Policy"}
                  {activeDocModal === "terms" && "Terms of Service"}
                  {activeDocModal === "blog" && "Blog & Catatan Rilis"}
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
              {activeDocModal === "docs" && (
                <>
                  <p>
                    Clint AI berfokus pada Mode Kerja otonom dan antarmuka panggilan suara untuk riset web bersitasi serta pengembangan aplikasi web maupun mobile.
                  </p>
                  <h4 className="pt-2 font-medium">Panduan Singkat</h4>
                  <ul className="list-disc space-y-2 pl-5 text-[13.5px]">
                    <li>
                      <strong>Mode Kerja (Web & Mobile):</strong> Agen menyusun rencana, menulis berkas proyek ke ruang kerja terisolasi, menjalankan verifikasi sintaks, build, serta uji emulator Android jika diminta, lalu membuka pratinjau langsung. Jika koneksi terputus sebelum laporan akhir, klik tombol Lanjutkan untuk menyambung dari berkas yang sudah tersimpan.
                    </li>
                    <li>
                      <strong>Riset Web & Sitasi:</strong> Agen menelusuri sumber web langsung dan menyertakan tautan referensi yang dapat diverifikasi.
                    </li>
                    <li>
                      <strong>Panggilan Suara:</strong> Komunikasi lisan dua arah melalui mikrofon dengan pilihan profil suara dan transkrip sesi.
                    </li>
                  </ul>
                </>
              )}

              {activeDocModal === "privacy" && (
                <>
                  <p>
                    Riwayat sesi kerja Anda di peramban disimpan pada penyimpanan lokal perangkat (localStorage), sedangkan berkas proyek tugas disimpan di direktori ruang kerja server untuk keperluan pratinjau dan verifikasi build.
                  </p>
                  <h4 className="pt-2 font-medium">Pengelolaan Data</h4>
                  <ul className="list-disc space-y-2 pl-5 text-[13.5px]">
                    <li>Anda dapat menghapus, mengarsipkan, atau mengekspor riwayat sesi kerja kapan saja melalui menu Pengaturan dan Sidebar.</li>
                    <li>Opsi memori lintas percakapan dapat diaktifkan atau dinonaktifkan langsung dari panel Pengaturan.</li>
                    <li>Lampiran dan prompt hanya dikirimkan saat Anda memulai permintaan ke model atau alat pencarian web yang aktif pada sesi tersebut.</li>
                  </ul>
                </>
              )}

              {activeDocModal === "terms" && (
                <>
                  <p>
                    Clint AI disediakan sebagai alat bantu riset dan pemrograman. Sebelum menggunakan hasil kode atau ringkasan informasi untuk kebutuhan produksi, Anda tetap perlu meninjau kembali hasilnya.
                  </p>
                  <h4 className="pt-2 font-medium">Ketentuan Penggunaan</h4>
                  <ul className="list-disc space-y-2 pl-5 text-[13.5px]">
                    <li>Gunakan ruang kerja tugas dan fitur eksekusi perintah secara wajar untuk pengembangan perangkat lunak, pengujian, dan riset.</li>
                    <li>Jangan memasukkan kredensial rahasia sensitif ke dalam prompt publik atau berkas proyek yang akan dibagikan melalui URL pratinjau.</li>
                    <li>Verifikasi akhir terhadap logika bisnis, keamanan, dan kepatuhan hukum aplikasi tetap menjadi tanggung jawab pengguna.</li>
                  </ul>
                </>
              )}

              {activeDocModal === "blog" && (
                <>
                  <p>
                    Catatan pengembangan antarmuka, standar kualitas UI, dan perbaikan keandalan agen di Clint AI.
                  </p>
                  <h4 className="pt-2 font-medium">Pembaruan Terbaru</h4>
                  <ul className="list-disc space-y-2 pl-5 text-[13.5px]">
                    <li>
                      <strong>Pemulihan Tugas Berkelanjutan:</strong> Tombol Lanjutkan kini menyertakan daftar berkas tersimpan serta sisa langkah rencana agar agen langsung melanjutkan file berikutnya tanpa mengulang dari awal.
                    </li>
                    <li>
                      <strong>Audit Kualitas Terpadu:</strong> Pemeriksaan otomatis pada proyek web mencakup larangan emoji Unicode, pemeriksaan kontras WCAG, atribut semantik HTML, serta kelayakan tampilan desktop dan mobile.
                    </li>
                    <li>
                      <strong>Antarmuka Terracotta & Milk/Dark:</strong> Penataan ulang tipografi, kartu workbench asimetris, dan area input prompt yang bersih di tema terang maupun gelap.
                    </li>
                  </ul>
                </>
              )}
            </div>

            <div
              className={`mt-8 flex items-center justify-between border-t pt-4 ${
                isDark ? "border-[#3E3E3A]" : "border-[#E4E1D8]"
              }`}
            >
              <div className="flex flex-wrap gap-2">
                {(["docs", "blog", "privacy", "terms"] as DocModalKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveDocModal(key)}
                    className={`cursor-pointer rounded-full px-3 py-1 text-[12px] transition-colors ${
                      activeDocModal === key
                        ? "bg-[#C25A38] text-white"
                        : isDark
                          ? "bg-[#30302E] text-[#B6B4AC] hover:text-[#ECEAE4]"
                          : "bg-[#EFECE6] text-[#5E5B54] hover:text-[#1F1E1C]"
                    }`}
                  >
                    {key === "docs" && "Docs"}
                    {key === "blog" && "Blog"}
                    {key === "privacy" && "Privacy"}
                    {key === "terms" && "Terms"}
                  </button>
                ))}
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
