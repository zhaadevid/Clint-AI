import React, { useEffect, useRef } from "react";
import { ArrowLeft, ArrowRight, Clock, FileText, ShieldCheck, BookOpen } from "lucide-react";
import { ClaudeLogo } from "./ClaudeLogo";
import { BLOG_POSTS, findBlogPostBySlug } from "../data/blogPosts";

interface BaseInfoPageProps {
  theme: "light" | "dark";
  activePath: string;
  onNavigate: (path: string) => void;
}

const PageShell: React.FC<{
  theme: "light" | "dark";
  activePath: string;
  onNavigate: (path: string) => void;
  children: React.ReactNode;
}> = ({ theme, activePath, onNavigate, children }) => {
  const isDark = theme === "dark";
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [activePath]);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  const navItems = [
    { href: "/blog", label: "Blog" },
    { href: "/privacy-policy", label: "Privacy Policy" },
    { href: "/terms-of-service", label: "Terms of Service" },
  ];

  return (
    <div
      ref={scrollRef}
      className={`fixed inset-0 h-[100dvh] w-full overflow-y-auto overflow-x-hidden overscroll-y-contain font-sans transition-colors ${
        isDark
          ? "bg-[#151515] text-[#ECEAE4] selection:bg-[#D97757]/30 selection:text-white"
          : "bg-[#FAF9F5] text-[#1F1E1C] selection:bg-[#D97757]/20 selection:text-[#1F1E1C]"
      }`}
    >
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md ${
          isDark
            ? "border-[#2D2C29] bg-[#151515]/92"
            : "border-[#E4E1D8] bg-[#FAF9F5]/92"
        }`}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-6 min-w-0">
            <a
              href="/"
              onClick={(e) => handleLinkClick(e, "/")}
              className="inline-flex shrink-0 items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-[#D97757]"
            >
              <ClaudeLogo className="size-6 text-[#D97757]" />
              <span className="font-[var(--font-display)] text-[18px] font-medium tracking-[-0.02em]">
                Clint AI
              </span>
            </a>

            <nav aria-label="Halaman informasi" className="hidden sm:flex items-center gap-5">
              {navItems.map((item) => {
                const isActive =
                  activePath === item.href || activePath.startsWith(`${item.href}/`);
                return (
                  <a
                    key={item.href}
                    href={item.href}
                    onClick={(e) => handleLinkClick(e, item.href)}
                    className={`text-[13.5px] whitespace-nowrap transition-colors ${
                      isActive
                        ? isDark
                          ? "font-medium text-[#D97757]"
                          : "font-medium text-[#C25A38]"
                        : isDark
                          ? "text-[#B6B4AC] hover:text-[#ECEAE4]"
                          : "text-[#5E5B54] hover:text-[#1F1E1C]"
                    }`}
                  >
                    {item.label}
                  </a>
                );
              })}
            </nav>
          </div>

          <a
            href="/"
            onClick={(e) => handleLinkClick(e, "/")}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition-colors ${
              isDark
                ? "border-[#3E3E3A] bg-[#1F1E1C] text-[#ECEAE4] hover:border-[#D97757]"
                : "border-[#E4E1D8] bg-[#FFFFFF] text-[#1F1E1C] hover:border-[#C25A38]"
            }`}
          >
            <ArrowLeft className="size-3.5" />
            <span>Beranda</span>
          </a>
        </div>

        <nav
          aria-label="Navigasi informasi seluler"
          className={`flex sm:hidden items-center gap-4 overflow-x-auto border-t px-4 py-2 ${
            isDark ? "border-[#2D2C29]" : "border-[#E4E1D8]"
          }`}
        >
          {navItems.map((item) => {
            const isActive =
              activePath === item.href || activePath.startsWith(`${item.href}/`);
            return (
              <a
                key={item.href}
                href={item.href}
                onClick={(e) => handleLinkClick(e, item.href)}
                className={`text-[12.5px] whitespace-nowrap transition-colors ${
                  isActive
                    ? isDark
                      ? "font-medium text-[#D97757]"
                      : "font-medium text-[#C25A38]"
                    : isDark
                      ? "text-[#B6B4AC]"
                      : "text-[#5E5B54]"
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
        {children}
      </main>

      <footer
        className={`mt-8 border-t ${
          isDark ? "border-[#2D2C29] bg-[#1B1A18]" : "border-[#E4E1D8] bg-[#EFECE6]"
        }`}
      >
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2 text-xs text-[var(--claude-text-muted)]">
            <ClaudeLogo className="size-4 text-[#D97757]" />
            <span>Clint AI</span>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-[13px]">
            {navItems.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={(e) => handleLinkClick(e, item.href)}
                className={`transition-colors hover:text-[#D97757] ${
                  isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
                }`}
              >
                {item.label}
              </a>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
};

export const TermsOfServicePage: React.FC<BaseInfoPageProps> = (props) => {
  const isDark = props.theme === "dark";
  const sections = [
    {
      title: "1. Penerimaan Ketentuan",
      paragraphs: [
        "Dengan mengakses atau menggunakan Clint AI di https://clintai.biz.id maupun layanan turunannya, Anda menyetujui untuk terikat oleh Ketentuan Layanan ini. Apabila Anda tidak menyetujui salah satu bagian dari ketentuan ini, mohon hentikan penggunaan layanan.",
      ],
    },
    {
      title: "2. Ruang Lingkup Layanan",
      paragraphs: [
        "Clint AI menyediakan ruang kerja berbasis agen AI untuk riset web bersitasi, perencanaan arsitektur, penulisan dan penyuntingan kode multi-file, eksekusi terminal terisolasi, pratinjau aplikasi web dan mobile, serta integrasi plugin MCP yang Anda hubungkan secara sadar.",
      ],
    },
    {
      title: "3. Akun Pengguna & Keamanan",
      paragraphs: [
        "Anda bertanggung jawab menjaga kerahasiaan akun, kredensial masuk (Google maupun Email/Kata Sandi melalui Firebase Auth), serta seluruh aktivitas yang terjadi melalui sesi Anda. Segera perbarui kata sandi atau hubungi kami jika Anda mencurigai adanya akses tanpa izin.",
      ],
    },
    {
      title: "4. Penggunaan yang Diizinkan & Larangan",
      paragraphs: [
        "Anda setuju untuk menggunakan ruang kerja, eksekusi terminal, dan integrasi plugin secara sah dan bertanggung jawab. Dilarang menggunakan layanan untuk:",
      ],
      bullets: [
        "Menjalankan skrip berbahaya, pemindaian ilegal, serangan denial-of-service, atau upaya menembus sistem pihak lain.",
        "Mengunggah, membagikan, atau meminta pembuatan konten yang melanggar hukum maupun hak kekayaan intelektual pihak ketiga.",
        "Menyimpan kredensial rahasia produksi di dalam prompt publik atau berkas proyek yang tidak terenkripsi.",
      ],
    },
    {
      title: "5. Batas Konteks & Kuota Sistem",
      paragraphs: [
        "Clint AI menerapkan batas pemakaian konteks sebesar 1M token per jendela 12 jam untuk menjaga keandalan sistem. Ketika batas tersebut tercapai, pengiriman permintaan baru ditangguhkan sementara hingga waktu reset otomatis berakhir.",
      ],
    },
    {
      title: "6. Tanggung Jawab atas Output AI",
      paragraphs: [
        "Kode, ringkasan riset, maupun rekomendasi teknis yang dihasilkan oleh AI bersifat alat bantu pengembangan. Sebelum menerapkan hasil kerja ke lingkungan produksi atau mengambil keputusan penting, Anda bertanggung jawab meninjau, menguji, dan memverifikasi keamanan serta kepatuhan hasilnya.",
      ],
    },
    {
      title: "7. Konektor Pihak Ketiga (MCP & OAuth)",
      paragraphs: [
        "Saat Anda menghubungkan layanan pihak ketiga seperti Google Drive, Google Calendar, Gmail, Supabase, Vercel, Canva, atau Figma, akses tersebut tunduk pada ketentuan masing-masing penyedia layanan. Anda dapat memutuskan sambungan plugin kapan saja dari menu Plugin.",
      ],
    },
    {
      title: "8. Perubahan Ketentuan",
      paragraphs: [
        "Kami dapat memperbarui Ketentuan Layanan ini sewaktu-waktu seiring berkembangnya fitur dan kewajiban hukum. Tanggal pembaruan terbaru akan selalu dicantumkan di bagian atas halaman ini.",
      ],
    },
  ];

  return (
    <PageShell {...props}>
      <div className="space-y-10">
        <div
          className={`border-b pb-8 ${
            isDark ? "border-[#2D2C29]" : "border-[#E4E1D8]"
          }`}
        >
          <div className="inline-flex items-center gap-2 font-mono text-[11.5px] uppercase tracking-[0.16em] text-[#C25A38] dark:text-[#D97757]">
            <FileText className="size-3.5" />
            <span>Dokumen Legal</span>
          </div>
          <h1 className="mt-3 font-[var(--font-display)] text-[clamp(2.1rem,4vw,3.1rem)] font-light leading-[1.08] tracking-[-0.02em]">
            Terms of Service
          </h1>
          <p
            className={`mt-3 text-sm ${
              isDark ? "text-[#9E9C95]" : "text-[#5E5B54]"
            }`}
          >
            Terakhir diperbarui: 19 Desember 2026 · Berlaku untuk https://clintai.biz.id
          </p>
        </div>

        <div className="space-y-8">
          {sections.map((section) => (
            <section key={section.title} className="space-y-3">
              <h2 className="font-[var(--font-display)] text-[22px] font-normal tracking-[-0.01em]">
                {section.title}
              </h2>
              {section.paragraphs.map((p, idx) => (
                <p
                  key={idx}
                  className={`text-[15px] leading-[1.7] ${
                    isDark ? "text-[#CFCBC2]" : "text-[#3F3C36]"
                  }`}
                >
                  {p}
                </p>
              ))}
              {section.bullets && (
                <ul
                  className={`list-disc space-y-1.5 pl-5 text-[14.5px] leading-[1.65] ${
                    isDark ? "text-[#CFCBC2]" : "text-[#3F3C36]"
                  }`}
                >
                  {section.bullets.map((b, idx) => (
                    <li key={idx}>{b}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </div>
    </PageShell>
  );
};

export const PrivacyPolicyPage: React.FC<BaseInfoPageProps> = (props) => {
  const isDark = props.theme === "dark";
  const sections = [
    {
      title: "1. Data yang Kami Kumpulkan",
      paragraphs: [
        "Kami memproses data seperlunya untuk menjalankan fitur ruang kerja Clint AI secara aman dan akurat:",
      ],
      bullets: [
        "Informasi akun dari Firebase Auth (UID, email, nama tampilan, foto profil jika tersedia, dan status verifikasi email).",
        "Riwayat percakapan, lampiran, dan preferensi antarmuka yang Anda simpan di peramban (localStorage) atau disinkronkan ke basis data Supabase Anda.",
        "Berkas proyek di ruang kerja tugas server untuk keperluan pengeditan, kompilasi, terminal, dan pratinjau langsung di dalam halaman Clint AI.",
        "Statistik pemakaian token konteks (Input, Output, Reasoning) untuk mengelola batas 1M token setiap 12 jam.",
      ],
    },
    {
      title: "2. Cara Kami Menggunakan Data",
      paragraphs: [
        "Data digunakan semata-mata untuk mengoperasikan ruang kerja AI, memverifikasi sesi masuk secara kriptografis, menjaga keamanan sistem melalui pencatatan audit non-sensitif, serta mengeksekusi alat yang Anda panggil secara eksplisit.",
      ],
    },
    {
      title: "3. Penyimpanan & Perlindungan Keamanan",
      paragraphs: [
        "Setiap permintaan sinkronisasi profil ke Supabase wajib melalui verifikasi signature Firebase ID Token (RS256) di sisi server. Kunci rahasia basis data hanya disimpan di variabel lingkungan server dan tidak pernah dikirimkan ke peramban.",
        "Seluruh tabel basis data dilindungi oleh kebijakan Row Level Security (RLS) tanpa akses anonim publik, sementara token integrasi pihak ketiga disimpan menggunakan cookie sesi terenkripsi HttpOnly.",
      ],
    },
    {
      title: "4. Integrasi Google Workspace & Plugin MCP",
      paragraphs: [
        "Akses ke Google Drive, Google Calendar, Gmail, Supabase, Vercel, Canva, dan Figma hanya dilakukan setelah Anda memberikan persetujuan OAuth secara sadar. Kami tidak menjual data akun pihak ketiga maupun menggunakannya di luar perintah yang Anda jalankan.",
      ],
    },
    {
      title: "5. Kontrol & Hak Pengguna",
      paragraphs: [
        "Anda dapat menghapus riwayat percakapan, menonaktifkan memori lintas sesi, memutuskan sambungan plugin MCP, serta keluar dari akun kapan saja langsung melalui antarmuka Clint AI.",
      ],
    },
    {
      title: "6. Kebijakan Pembaruan",
      paragraphs: [
        "Kebijakan Privasi ini dapat diperbarui mengikuti perubahan fitur keamanan atau regulasi yang berlaku. Setiap perubahan penting akan dicantumkan pada halaman ini beserta tanggal pembaruan terbaru.",
      ],
    },
  ];

  return (
    <PageShell {...props}>
      <div className="space-y-10">
        <div
          className={`border-b pb-8 ${
            isDark ? "border-[#2D2C29]" : "border-[#E4E1D8]"
          }`}
        >
          <div className="inline-flex items-center gap-2 font-mono text-[11.5px] uppercase tracking-[0.16em] text-[#C25A38] dark:text-[#D97757]">
            <ShieldCheck className="size-3.5" />
            <span>Perlindungan Data</span>
          </div>
          <h1 className="mt-3 font-[var(--font-display)] text-[clamp(2.1rem,4vw,3.1rem)] font-light leading-[1.08] tracking-[-0.02em]">
            Privacy Policy
          </h1>
          <p
            className={`mt-3 text-sm ${
              isDark ? "text-[#9E9C95]" : "text-[#5E5B54]"
            }`}
          >
            Terakhir diperbarui: 19 Desember 2026 · Berlaku untuk https://clintai.biz.id
          </p>
        </div>

        <div className="space-y-8">
          {sections.map((section) => (
            <section key={section.title} className="space-y-3">
              <h2 className="font-[var(--font-display)] text-[22px] font-normal tracking-[-0.01em]">
                {section.title}
              </h2>
              {section.paragraphs.map((p, idx) => (
                <p
                  key={idx}
                  className={`text-[15px] leading-[1.7] ${
                    isDark ? "text-[#CFCBC2]" : "text-[#3F3C36]"
                  }`}
                >
                  {p}
                </p>
              ))}
              {section.bullets && (
                <ul
                  className={`list-disc space-y-1.5 pl-5 text-[14.5px] leading-[1.65] ${
                    isDark ? "text-[#CFCBC2]" : "text-[#3F3C36]"
                  }`}
                >
                  {section.bullets.map((b, idx) => (
                    <li key={idx}>{b}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </div>
    </PageShell>
  );
};

export const BlogIndexPage: React.FC<BaseInfoPageProps> = (props) => {
  const isDark = props.theme === "dark";

  const openPost = (e: React.MouseEvent<HTMLAnchorElement>, slug: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    props.onNavigate(`/blog/${slug}`);
  };

  return (
    <PageShell {...props}>
      <div className="space-y-10">
        <div
          className={`border-b pb-8 ${
            isDark ? "border-[#2D2C29]" : "border-[#E4E1D8]"
          }`}
        >
          <div className="inline-flex items-center gap-2 font-mono text-[11.5px] uppercase tracking-[0.16em] text-[#C25A38] dark:text-[#D97757]">
            <BookOpen className="size-3.5" />
            <span>Blog & Catatan Rilis</span>
          </div>
          <h1 className="mt-3 font-[var(--font-display)] text-[clamp(2.1rem,4vw,3.1rem)] font-light leading-[1.08] tracking-[-0.02em]">
            Pembaruan, Kejadian, dan Catatan Teknis
          </h1>
          <p
            className={`mt-3 max-w-2xl text-[15px] leading-[1.65] ${
              isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
            }`}
          >
            Dokumentasi terbuka mengenai perubahan arsitektur, peningkatan keamanan, dan pembaruan antarmuka Clint AI.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5">
          {BLOG_POSTS.map((post) => (
            <a
              key={post.slug}
              href={`/blog/${post.slug}`}
              onClick={(e) => openPost(e, post.slug)}
              className={`group block rounded-2xl border p-6 sm:p-7 transition-colors ${
                isDark
                  ? "border-[#2D2C29] bg-[#1C1B19] hover:border-[#D97757]/60"
                  : "border-[#E4E1D8] bg-[#FFFFFF] hover:border-[#C25A38]/60"
              }`}
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11.5px]">
                <span className="uppercase tracking-[0.1em] text-[#C25A38] dark:text-[#D97757]">
                  {post.category}
                </span>
                <span className={isDark ? "text-[#8B867F]" : "text-[#78746B]"}>
                  {post.publishedAt}
                </span>
                <span
                  className={`inline-flex items-center gap-1 ${
                    isDark ? "text-[#8B867F]" : "text-[#78746B]"
                  }`}
                >
                  <Clock className="size-3" />
                  {post.readTime}
                </span>
              </div>

              <h2 className="mt-3 font-[var(--font-display)] text-[22px] sm:text-[25px] font-normal leading-snug tracking-[-0.015em] group-hover:text-[#C25A38] dark:group-hover:text-[#D97757] transition-colors">
                {post.title}
              </h2>

              <p
                className={`mt-2.5 text-[14.5px] leading-[1.65] ${
                  isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
                }`}
              >
                {post.summary}
              </p>

              <div className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#C25A38] dark:text-[#D97757]">
                <span>Baca selengkapnya</span>
                <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </a>
          ))}
        </div>
      </div>
    </PageShell>
  );
};

export const BlogDetailPage: React.FC<BaseInfoPageProps & { slug: string }> = ({
  slug,
  ...props
}) => {
  const isDark = props.theme === "dark";
  const post = findBlogPostBySlug(slug);

  const handleNav = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    props.onNavigate(path);
  };

  if (!post) {
    return (
      <PageShell {...props}>
        <div
          className={`rounded-2xl border p-8 sm:p-10 text-center space-y-4 ${
            isDark
              ? "border-[#2D2C29] bg-[#1C1B19]"
              : "border-[#E4E1D8] bg-[#FFFFFF]"
          }`}
        >
          <h1 className="font-[var(--font-display)] text-2xl font-normal">
            Artikel tidak ditemukan
          </h1>
          <p
            className={`text-sm ${
              isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
            }`}
          >
            Slug <span className="font-mono">{slug}</span> tidak tersedia di daftar blog Clint AI.
          </p>
          <div className="pt-2">
            <a
              href="/blog"
              onClick={(e) => handleNav(e, "/blog")}
              className="inline-flex items-center gap-2 rounded-full bg-[#C25A38] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#AE4D2D]"
            >
              <ArrowLeft className="size-4" />
              <span>Kembali ke Blog</span>
            </a>
          </div>
        </div>
      </PageShell>
    );
  }

  const related = BLOG_POSTS.filter((p) => p.slug !== post.slug).slice(0, 2);

  return (
    <PageShell {...props}>
      <article className="space-y-10">
        <div>
          <a
            href="/blog"
            onClick={(e) => handleNav(e, "/blog")}
            className={`inline-flex items-center gap-1.5 text-[13px] font-medium transition-colors hover:text-[#D97757] ${
              isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
            }`}
          >
            <ArrowLeft className="size-3.5" />
            <span>Semua Artikel</span>
          </a>

          <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11.5px]">
            <span className="uppercase tracking-[0.12em] text-[#C25A38] dark:text-[#D97757]">
              {post.category}
            </span>
            <span className={isDark ? "text-[#8B867F]" : "text-[#78746B]"}>
              {post.publishedAt}
            </span>
            <span className={isDark ? "text-[#8B867F]" : "text-[#78746B]"}>
              {post.readTime}
            </span>
          </div>

          <h1 className="mt-3 font-[var(--font-display)] text-[clamp(2rem,4vw,3rem)] font-light leading-[1.1] tracking-[-0.02em]">
            {post.title}
          </h1>

          <p
            className={`mt-4 text-[16px] leading-[1.7] ${
              isDark ? "text-[#CFCBC2]" : "text-[#3F3C36]"
            }`}
          >
            {post.summary}
          </p>

          <p
            className={`mt-4 font-mono text-xs ${
              isDark ? "text-[#8B867F]" : "text-[#78746B]"
            }`}
          >
            Oleh {post.author} · Topik: {post.aboutLabel}
          </p>
        </div>

        {/* Incident / Event Timeline Summary Card */}
        <section
          aria-label="Ringkasan kejadian dan kronologi"
          className={`rounded-2xl border p-6 space-y-4 ${
            isDark
              ? "border-[#2D2C29] bg-[#1C1B19]"
              : "border-[#E4E1D8] bg-[#FFFFFF]"
          }`}
        >
          <h2 className="font-mono text-[11.5px] uppercase tracking-[0.14em] text-[#C25A38] dark:text-[#D97757]">
            Tentang Apa & Kronologi Kejadian
          </h2>
          <div
            className={`divide-y ${
              isDark ? "divide-[#2D2C29]" : "divide-[#E4E1D8]"
            }`}
          >
            {post.incidentTimeline.map((item) => (
              <div
                key={item.step}
                className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:gap-5"
              >
                <span className="w-36 shrink-0 font-mono text-[12px] font-medium text-[#C25A38] dark:text-[#D97757]">
                  {item.step}
                </span>
                <p
                  className={`text-[14.5px] leading-[1.6] ${
                    isDark ? "text-[#CFCBC2]" : "text-[#3F3C36]"
                  }`}
                >
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Full Article Sections */}
        <div className="space-y-8">
          {post.sections.map((section) => (
            <section key={section.heading} className="space-y-3">
              <h2 className="font-[var(--font-display)] text-[23px] font-normal tracking-[-0.015em]">
                {section.heading}
              </h2>
              {section.body.map((paragraph, idx) => (
                <p
                  key={idx}
                  className={`text-[15.5px] leading-[1.75] ${
                    isDark ? "text-[#CFCBC2]" : "text-[#3F3C36]"
                  }`}
                >
                  {paragraph}
                </p>
              ))}
              {section.bullets && (
                <ul
                  className={`list-disc space-y-1.5 pl-5 text-[15px] leading-[1.7] ${
                    isDark ? "text-[#CFCBC2]" : "text-[#3F3C36]"
                  }`}
                >
                  {section.bullets.map((b, idx) => (
                    <li key={idx}>{b}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        {/* Related Articles */}
        {related.length > 0 && (
          <div
            className={`border-t pt-8 space-y-4 ${
              isDark ? "border-[#2D2C29]" : "border-[#E4E1D8]"
            }`}
          >
            <h2 className="font-mono text-[11.5px] uppercase tracking-[0.14em] text-[#C25A38] dark:text-[#D97757]">
              Artikel Lainnya
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {related.map((item) => (
                <a
                  key={item.slug}
                  href={`/blog/${item.slug}`}
                  onClick={(e) => handleNav(e, `/blog/${item.slug}`)}
                  className={`rounded-2xl border p-5 transition-colors ${
                    isDark
                      ? "border-[#2D2C29] bg-[#1C1B19] hover:border-[#D97757]/60"
                      : "border-[#E4E1D8] bg-[#FFFFFF] hover:border-[#C25A38]/60"
                  }`}
                >
                  <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#C25A38] dark:text-[#D97757]">
                    {item.category}
                  </p>
                  <h3 className="mt-2 font-[var(--font-display)] text-[18px] font-normal leading-snug">
                    {item.title}
                  </h3>
                </a>
              ))}
            </div>
          </div>
        )}
      </article>
    </PageShell>
  );
};
