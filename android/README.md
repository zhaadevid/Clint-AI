# Clint AI — Aplikasi Android Native (Kotlin & Jetpack Compose)

Project Android Studio lengkap ini merupakan migrasi native dari aplikasi web React **Clint AI** (`https://clintai.biz.id`) menggunakan **Kotlin**, **Jetpack Compose**, **Material 3**, **Navigation Compose**, **OkHttp (REST + SSE)**, **Kotlinx Serialization**, dan **Firebase Authentication** — tanpa membungkus WebView.

## Fitur Utama
- **Landing Page**: Animasi awan Compose Canvas (`AnimatedCloudsBackground`), tema terang/gelap, kotak prompt interaktif, pemilih provider (`Qwen`, `Gemini`, `Meta`, `DeepSeek`, `GLM`), kartu fitur, paket Plan `50.000 IDR / Bulan`, dan tautan publik.
- **Autentikasi Firebase**: Masuk/Daftar dengan Email & Kata Sandi, Lupa Kata Sandi, Google Sign-In (Credential Manager), serta mode tamu bila `google-services.json` belum dipasang.
- **Workspace Chat & Task Agent**: Responsif (drawer di ponsel, sidebar permanen + split pane IDE otomatis di tablet), header dengan tombol `"Tingkatkan"` & Panggilan Suara, tanpa tombol `"Agent IDE"` di header, streaming SSE `/api/chat` dan `/api/task`, blok pemikiran collapsible, kartu rencana/verifikasi/laporan, dan klarifikasi interaktif.
- **Pemilih Provider & Batas Konteks**: Hanya menampilkan nama & logo (`Qwen`, `Gemini`, `Meta`, `DeepSeek`, `GLM`) dengan gembok Plan pada `Gemini`, `DeepSeek`, dan `GLM`. Indikator lingkaran token real-time 1M / 3M dengan reset otomatis 12 jam.
- **Agent IDE & Pratinjau Hasil**: File Explorer bersarang, editor kode monospace + simpan + Inline AI Edit, Terminal console, dan Pratinjau Hasil native (bingkai smartphone untuk Flutter/Kotlin/Java/Swift dan konsol output untuk C++/C/Python/Web).
- **Panggilan Suara Langsung (Live Call)**: Antarmuka khusus suara dengan orb animasi (`SiriOrb`), pilihan suara & mood, transkrip opsional, mute, interupsi, dan akhiri panggilan (tanpa textarea).
- **Pembayaran QRIS**: Ringkasan pesanan, render QRIS Base64/URL, serta tombol cek status dengan cooldown otomatis.
- **Pengaturan & Plugin OAuth**: Tab Umum, Memori, Skill, Suara, dan Akun; Marketplace Plugin `@mention` menggunakan Chrome Custom Tabs OAuth tanpa input token manual.
- **Halaman Publik**: Blog (4 artikel resmi), Kebijakan Privasi, dan Ketentuan Layanan.

## Cara Membuka & Build APK

1. Buka folder **`android/`** di **Android Studio** (Ladybug / terbaru dengan JDK 17).
2. Letakkan file **`google-services.json`** dari Firebase Console (project `clint-92812`, package `id.biz.clintai.app`) ke folder:
   ```
   android/app/google-services.json
   ```
   Lalu aktifkan plugin Google Services bila diperlukan untuk Google Sign-In.
3. Untuk menguji ke backend lokal emulator, ubah `API_BASE_URL` di `app/build.gradle.kts`:
   ```kotlin
   buildConfigField("String", "API_BASE_URL", "\"http://10.0.2.2:3000\"")
   ```
4. Build APK dari Android Studio (**Build → Build Bundle(s) / APK(s) → Build APK(s)**) atau via terminal:
   ```bash
   ./gradlew assembleDebug
   ./gradlew assembleRelease
   ```

> Catatan: Lingkungan kontainer web ini tidak memiliki Java/Gradle/Android SDK, sehingga kompilasi APK akhir dijalankan langsung di Android Studio atau CI Android Anda.
