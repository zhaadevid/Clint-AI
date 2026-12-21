package id.biz.clintai.app.data.content

import id.biz.clintai.app.domain.model.BlogPost
import id.biz.clintai.app.domain.model.BlogPostSection
import id.biz.clintai.app.domain.model.BlogTimelineItem

object BlogRepository {
    val posts: List<BlogPost> = listOf(
        BlogPost(
            slug = "agent-ide-editor-dan-pratinjau-smartphone",
            category = "Catatan Rilis",
            publishedAt = "19 Desember 2026",
            readTime = "4 menit baca",
            author = "Tim Engineering Clint AI",
            title = "Panel Editor Kanan, File Explorer Bersarang, dan Pratinjau Frame Smartphone",
            summary = "Pembaruan besar pada alur kerja kode di Clint AI: editor ber-highlight bahasa, folder bertingkat dengan menu cepat, terminal terpadu, serta simulasi layar ponsel langsung di halaman yang sama.",
            aboutLabel = "Arsitektur Workspace & Pratinjau In-Page",
            incidentTimeline = listOf(
                BlogTimelineItem(
                    step = "Latar Belakang",
                    detail = "Sebelumnya pratinjau proyek web mengarah ke subdomain eksternal dan daftar file muncul sebagai kartu di dalam gelembung pesan sehingga alur kerja terasa terpotong.",
                ),
                BlogTimelineItem(
                    step = "Perubahan Utama",
                    detail = "Seluruh pratinjau dipindahkan ke jalur internal halaman Clint AI (/p/{slug}/), kartu File Proyek di bubble dihapus, dan seluruh eksplorasi berkas dipusatkan ke File Explorer kanan.",
                ),
                BlogTimelineItem(
                    step = "Hasil",
                    detail = "Pengguna tetap berada di satu ruang kerja dari perencanaan, penulisan kode, terminal, hingga pengujian layar desktop dan mobile.",
                ),
            ),
            sections = listOf(
                BlogPostSection(
                    heading = "Satu Ruang Kerja Tanpa Berpindah Tab",
                    body = listOf(
                        "Ketika proyek web selesai ditulis atau disunting, pratinjau langsung dimuat di dalam panel kanan Clint AI tanpa membuka tab browser baru ke domain eksternal.",
                        "Untuk proyek Flutter dan Android, panel pratinjau secara otomatis menggunakan bingkai smartphone agar proporsi layout dan navigasi mudah diperiksa sejak iterasi pertama.",
                    ),
                ),
                BlogPostSection(
                    heading = "File Explorer & Terminal yang Lebih Rapi",
                    body = listOf(
                        "Struktur folder mendukung pembuatan berkas dan subfolder langsung di dalam direktori target melalui menu titik tiga, lengkap dengan ikon bahasa pemrograman dan penyorotan sintaks.",
                    ),
                    bullets = listOf(
                        "Console dimulai dalam keadaan tertutup agar ruang editor dan pratinjau lebih lega.",
                        "Terminal terintegrasi menjalankan perintah pembangunan, pemeriksaan tipe, serta pengujian otomatis.",
                        "Mode proyek (Web App atau Mobile App) tetap terkunci sesuai pilihan awal pengguna saat prompt dikirim.",
                    ),
                ),
            ),
        ),
        BlogPost(
            slug = "context-limit-1m-token-dan-reset-otomatis",
            category = "Sistem & Kuota",
            publishedAt = "19 Desember 2026",
            readTime = "3 menit baca",
            author = "Tim Platform Clint AI",
            title = "Pelacakan Batas Konteks 1M Token dengan Reset Otomatis Setiap 12 Jam",
            summary = "Bagaimana Clint AI memantau pemakaian token Input, Output, dan Reasoning secara transparan di dekat pemilih mode proyek serta menjaga stabilitas sesi kerja panjang.",
            aboutLabel = "Transparansi Penggunaan Konteks",
            incidentTimeline = listOf(
                BlogTimelineItem(
                    step = "Permasalahan",
                    detail = "Sesi kerja panjang sering melampaui kapasitas konteks tanpa indikator visual yang jelas sampai permintaan berhenti mendadak.",
                ),
                BlogTimelineItem(
                    step = "Solusi",
                    detail = "Ditambahkan indikator lingkaran 1M token tepat di samping pemilih Web App / Mobile App dengan rincian penggunaan saat diarahkan atau ditekan.",
                ),
                BlogTimelineItem(
                    step = "Mekanisme Reset",
                    detail = "Tampilan hitung mundur waktu reset disembunyikan selama kuota masih tersedia dan hanya muncul otomatis ketika batas 1M token tercapai, lalu pulih kembali setelah 12 jam.",
                ),
            ),
            sections = listOf(
                BlogPostSection(
                    heading = "Rincian Ringkas Tanpa Mengganggu Fokus",
                    body = listOf(
                        "Menu konteks menampilkan persentase penggunaan, jumlah token terpakai dibanding batas 1M, progress bar proporsional, serta pemisahan Input, Output, dan Reasoning.",
                        "Selama penggunaan masih berada di bawah batas 1M, tampilan tetap minimalis tanpa hitungan waktu agar antarmuka composer bersih.",
                    ),
                ),
                BlogPostSection(
                    heading = "Perlindungan Sesi Saat Batas Tercapai",
                    body = listOf(
                        "Saat total token menyentuh 1M dalam jendela 12 jam, tombol kirim akan dikunci sementara dan panel menampilkan sisa waktu hingga reset otomatis berikutnya.",
                    ),
                ),
            ),
        ),
        BlogPost(
            slug = "keamanan-firebase-auth-dan-supabase-rls",
            category = "Keamanan",
            publishedAt = "19 Desember 2026",
            readTime = "5 menit baca",
            author = "Tim Keamanan Clint AI",
            title = "Integrasi Firebase Auth dan Supabase dengan Verifikasi Token RS256 Server-Side",
            summary = "Rincian teknis pengamanan autentikasi pengguna, isolasi kunci rahasia database, validasi origin pada rute workspace, serta penerapan Row Level Security di seluruh tabel.",
            aboutLabel = "Keamanan Akun & Integritas Database",
            incidentTimeline = listOf(
                BlogTimelineItem(
                    step = "Temuan Awal",
                    detail = "Kombinasi Firebase Auth dan Supabase tidak otomatis mengenali sesi pengguna pada kebijakan RLS standar apabila kunci publik digunakan langsung dari peramban.",
                ),
                BlogTimelineItem(
                    step = "Tindakan Perbaikan",
                    detail = "Dibangun verifikasi token Firebase ID RS256 berbasis JWKS resmi Google di server sebelum komunikasi ke Supabase memakai service role key khusus server.",
                ),
                BlogTimelineItem(
                    step = "Hardening Tambahan",
                    detail = "Header CORS wildcard pada respons pratinjau dihapus, validasi origin dipasang di seluruh rute mutasi file dan terminal, serta guard OAuth Gmail diperketat.",
                ),
            ),
            sections = listOf(
                BlogPostSection(
                    heading = "Batas Kepercayaan yang Tegas",
                    body = listOf(
                        "Kredensial Supabase sensitif disimpan hanya di variabel lingkungan server dan tidak pernah dikirim ke bundle peramban.",
                        "Seluruh 6 tabel di skema PostgreSQL mengaktifkan Row Level Security (RLS), mencabut hak akses anon, dan membatasi perubahan kuota maupun log audit hanya dari sisi server.",
                    ),
                ),
                BlogPostSection(
                    heading = "Langkah Lanjutan yang Dipantau",
                    body = listOf(
                        "Tim terus memantau pembaruan dependensi editor kode (termasuk pustaka DOMPurify transitif) serta menyiapkan penegakan kepemilikan proyek per akun untuk seluruh rute workspace.",
                    ),
                ),
            ),
        ),
        BlogPost(
            slug = "transisi-vanta-clouds-dan-halaman-hukum",
            category = "Desain & Antarmuka",
            publishedAt = "19 Desember 2026",
            readTime = "3 menit baca",
            author = "Tim Desain Clint AI",
            title = "Pembaruan Visual Landing Page: Vanta Clouds, Palet Konsisten, dan Rute Penuh",
            summary = "Penyelarasan warna terang dan gelap pada landing page, pembersihan tombol sekunder yang berlebihan, serta pemisahan halaman Blog, Privacy Policy, dan Terms of Service menjadi rute layar penuh.",
            aboutLabel = "Konsistensi Visual & Navigasi Publik",
            incidentTimeline = listOf(
                BlogTimelineItem(
                    step = "Evaluasi Visual",
                    detail = "Latar awan sebelumnya bercampur warna kecokelatan sehingga menurunkan keterbacaan teks dan membuat tampilan hero kurang selaras dengan kartu composer.",
                ),
                BlogTimelineItem(
                    step = "Penyesuaian",
                    detail = "Latar hero beralih ke efek Vanta.js Clouds dengan gradasi blur bersih ke permukaan utama, warna tombol disatukan ke aksen terracotta, dan halaman informasi publik dipisahkan ke URL khusus.",
                ),
            ),
            sections = listOf(
                BlogPostSection(
                    heading = "Tautan Langsung yang Mudah Dibagikan",
                    body = listOf(
                        "Setiap dokumentasi hukum dan artikel kini memiliki alamat permanen layar penuh sendiri sehingga mudah diakses, ditinjau, maupun dibagikan secara langsung.",
                    ),
                    bullets = listOf(
                        "/terms-of-service untuk Ketentuan Layanan Clint AI.",
                        "/privacy-policy untuk Kebijakan Privasi & pengelolaan data.",
                        "/blog dan /blog/{slug} untuk indeks serta detail artikel pembaruan.",
                    ),
                ),
            ),
        ),
    )

    fun findBySlug(slug: String): BlogPost? {
        val clean = slug.trim().lowercase()
        return posts.firstOrNull { it.slug.lowercase() == clean }
    }
}
