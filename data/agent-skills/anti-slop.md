# Standar Kualitas Desain, Kode & Responsivitas

Category: Quality & UI Engineering
Source: catalog

Standar kualitas untuk memastikan setiap hasil UI, tulisan, aksesibilitas, tata letak responsif desktop/mobile, dan kode benar-benar siap produksi, bukan template generik.

## 1. Aturan UI & Visual
- **Color & Gradients (R-01, R-29)**: Ikuti palet desain yang disepakati atau arah visual yang jelas. Jangan menumpuk gradasi ungu/neon generik atau border-left tebal tanpa makna.
- **No Emoji Clutter (R-04)**: Jangan pernah menaruh emoji Unicode pada heading, tombol, atau daftar fitur. Gunakan ikon vektor konsisten (`lucide-react` atau `@fortawesome/*`).
- **No Redundant H1 Badge (R-09)**: Jangan menaruh badge pill kecil di atas H1 yang hanya mengulang kata pada judul utama.
- **Restrained Cards & Motion (R-10..R-14, R-19)**: Hindari kotak bersarang berlapis (card di dalam card) dan animasi loop/pulse dekoratif pada elemen statis.
- **Real Content & States (R-17, R-18, R-23, R-27, R-38)**: Jangan memalsukan metrik, testimoni, atau nama placeholder (`John Doe`). Sediakan state kosong, loading, dan error yang menyebutkan penyebab serta langkah lanjut.

## 2. Aturan Copywriting
- Hindari klise AI ("supercharge", "empower", "unlock", "elevate", "seamless", "game-changer", "delve", "tapestry", "in today's fast-paced world", "merevolusi", "tak tertandingi").
- Gunakan kata kerja aktif, kalimat bervariasi panjangnya, spesifik terhadap fungsi nyata, dan label CTA yang menjelaskan hasil langsung.
- Hindari penumpukan tanda seru pada pernyataan netral serta judul template bergaya "Key Takeaways" atau "Final Thoughts".

## 3. Aksesibilitas & Kontras
- **Contrast (R-25)**: Teks normal minimal `4.5:1`; teks besar dan batas elemen UI/fokus minimal `3:1`.
- **Keyboard & Semantics (R-32, R-39)**: Gunakan `<button type="button">` untuk aksi dan `<a href="...">` untuk navigasi, hindari `<div onClick>`. Wajib ada `aria-label` untuk tombol ikon saja, serta indikator fokus yang terlihat (`focus-visible`).

## 4. Tata Letak Desktop & Mobile
- **Zero Horizontal Scroll Leak (R-03)**: Kontainer fleksibel dan grid harus runtuh rapi di viewport sempit (`min-w-0`, `max-w-full`, media responsif) pada desktop (1440px) maupun HP (375px) agar tidak ada komponen yang keluar layar.
- **Tap Targets**: Kontrol interaktif minimal 44x44px atau memiliki area klik/sentuh memadai dan jarak antar tombol cukup.

## 5. Kode & Komentar Bersih
- Hindari komentar banner (`// ==========`), komentar yang mengulang kode baris demi baris (`// Initialize count`), label kosong (`// Helper function`), maupun placeholder TODO kabur.
- Komentar singkat (1 baris) hanya untuk menjelaskan alasan teknis, batasan protokol, atau edge case yang tidak terlihat dari kode.

## Pemeriksaan Akhir
- Jalankan audit kualitas desain/kode serta pemeriksaan tampilan langsung di browser desktop dan mobile sebelum menganggap pekerjaan UI atau aplikasi web selesai.
