# Anti-Slop Quality Filter (miqdadbadjuber/anti-slop)

Category: Quality & UI Engineering
Source: https://github.com/miqdadbadjuber/anti-slop.git

Filter wajib untuk memastikan setiap UI, copywriting, tata letak mobile/desktop, aksesibilitas, dan kode bebas dari pola generik AI ("AI slop") sekaligus tetap hidup, spesifik, dan berkarakter sesuai arah desain (`DESIGN.md`).

## 0. Prinsip Inti & Design Read
- **Purpose Test**: Sebelum memakai teknik visual (gradient, glassmorphism, badge, bayangan besar, ikon, pola grid), jawab: *apa fungsi teknik ini dalam hierarki, identitas, atau keterbacaan?* Jika hanya default AI, hapus.
- **Design Read & Dials**: Tetapkan arah desain dari `DESIGN.md` atau permintaan pengguna beserta 3 dial: `ENERGY` (tenang vs ekspresif), `RHYTHM` (seragam vs kontras tempo), `MOTION` (statis vs hidup). Jangan diam-diam jatuh ke tampilan steril tanpa karakter.

## 1. Hard Gate (Wajib Mutlak, Tanpa Pengecualian)
- **R-02 (Copywriting - Larangan Em Dash)**: DILARANG menggunakan karakter em dash (`—`) pada teks UI atau copywriting yang ditulis agen. Gunakan koma (`,`), titik (`.`), titik dua (`:`), atau tanda kurung `()`.
- **R-03 (Responsivitas Mobile)**: Tata letak mobile adalah tata letak tersendiri yang menata ulang kolom, tipografi, dan jarak. Nol horizontal overflow, tidak ada teks/kartu terpotong atau keluar layar, target sentuh minimal 44x44px.
- **R-17 & R-18 & R-36 (Kejujuran Data & Klaim)**: DILARANG memalsukan angka statistik, metrik pertumbuhan, testimoni fiktif ("John Doe"), nama tim rekaan, atau klaim kepatuhan/performa tanpa sumber nyata ("SOC 2", "ISO 27001", "300% faster"). Kosong atau jujur lebih baik daripada menipu.
- **R-23 (Aset & Identitas)**: Jangan mengarang logo/foto/identitas fiktif sebagai hasil final tanpa dasar. Gunakan tipografi nama produk atau avatar inisial/placeholder yang jujur.
- **R-24 & R-26 (Navigasi & Kontrol Hidup)**: Setiap link di navbar harus menuju bagian/halaman yang benar-benar ada. Setiap tombol, dropdown, modal, pencarian, dan formulir harus berfungsi nyata (modal bisa ditutup dengan Escape, form memvalidasi dan memberi umpan balik). Nol kontrol mati atau placebo.
- **R-25 (Kontras Warna WCAG AA)**: Teks normal minimal rasio kontras `4.5:1`, teks besar (`>= 18px`) dan batas komponen/fokus minimal `3.0:1`. Cek seluruh area teks di atas foto atau gradasi.
- **R-27 (State UI Lengkap)**: Sediakan empty state, loading state, dan error state yang informatif (penyebab + langkah lanjut).
- **R-28 (FAQ Relevan)**: Hanya tampilkan pertanyaan yang benar-benar relevan dengan cara kerja produk, bukan pertanyaan template generik.
- **R-32 & R-39 (Aksesibilitas Keyboard & Semantik)**: Gunakan `<button type="button">` untuk aksi dan `<a href>` untuk navigasi (hindari `<div onClick>`). Terapkan `cursor: pointer`, indikator fokus terlihat (`focus-visible`), `<label>` untuk field, `alt` untuk gambar, `<html lang>`, `<title>`, dan landmark `<main>`.
- **R-34 & R-35 (Verifikasi Nyata)**: Jika ada toggle Light/Dark, kedua mode wajib bekerja penuh dengan kontras teruji. Bangun/uji di browser desktop dan mobile sebelum menyimpulkan selesai.

## 2. Purpose-Gate (Teknik Diizinkan Bila Punya Alasan Jelas)
- **R-01 / R-07 / R-10 / R-12 / R-13**: Hindari gradasi ungu/neon default, background grid/dot tanpa alasan identitas, glassmorphism di semua elemen sekaligus, bayangan besar berlebihan di setiap kartu, dan glow di semua border.
- **R-04 (Ikon & Emoji)**: DILARANG menggunakan emoji Unicode pada heading, tombol, maupun daftar UI. Gunakan ikon vektor konsisten (`lucide-react` / `@fortawesome/*`) hanya jika mendukung fungsi atau kejelasan.
- **R-08 / R-09 / R-14 / R-19**: Jangan menaruh panah dekoratif (`->`) di setiap tombol, jangan menaruh pill badge ("AI Powered", "Beta", "New") di atas H1 yang mengulang judul, jangan pakai `border-l-4` dekoratif pada kartu, jangan samakan semua ukuran/padding kartu fitur tanpa hierarki, dan jangan pakai animasi `animate-pulse` / `animate-bounce` permanen pada elemen statis.

## 3. Craftsmanship, Copywriting & Kode Bersih
- **R-05 / R-11 / R-15 / R-20 / R-29 / R-30**: Hindari tata letak template AI klise (kartu 3 kolom identik, footer 4 kolom kaku tanpa variasi, seluruh elemen dibuat pill tanpa variasi radius). Gunakan CTA spesifik hasil nyata (hindari sekadar "Get Started", "Learn More", "Try Now"). Jaga palet terfokus (2-3 warna inti + 1 aksen utama).
- **R-16 (Copywriting Natural)**: DILARANG klise AI ("supercharge", "empower", "unlock", "elevate", "seamless", "game-changer", "delve", "tapestry", "cutting-edge", "next-level", "merevolusi", "tak tertandingi", "di era digital", "I hope this helps!"). Tulis lugas, jujur sesuai kemampuan nyata produk, dengan panjang kalimat bervariasi.
- **R-31 (Komentar Kode Bersih)**: Hapus komentar banner (`// ====`), komentar narasi langkah (`// Step 1:`), label kosong (`// Helper function`), maupun TODO kabur. Komentar 1 baris hanya untuk alasan teknis atau edge case.

## Delivery Gate
Sebelum menyelesaikan tugas UI/web apa pun, verifikasi dengan tool `antiSlopAudit` dan inspeksi browser desktop (1440px) serta mobile (375px) bahwa nol aturan Hard Gate dilanggar.
