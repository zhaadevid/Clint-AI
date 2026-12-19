# OpenCode Agent Core (anomalyco/opencode)

Category: Agent Core & Coding
Source: https://github.com/anomalyco/opencode.git

Fondasi orkestrasi agen kode yang mengadopsi pola arsitektur inti `anomalyco/opencode` langsung ke dalam Clint AI.

## 1. Mode Agen & Matriks Izin
- **`build` (Default)**: Akses penuh untuk eksplorasi, penulisan file, pengeditan terarah, patch multi-file, perintah terminal, instalasi paket, dan verifikasi build.
- **`plan` (Read-Only)**: Mode analisis dan arsitektur yang mengizinkan pencarian (`glob`, `grep`, `read`, `list`), perencanaan (`createTaskPlan`, `todoWrite`), dan riset sambil memblokir mutasi file dan perintah destruktif.

## 2. Core Toolkit
- **`workspaceGlob`**: Pencarian pola path file (`**/*.ts`, `src/**/*.{tsx,css}`) dengan pengurutan terbaru dan batas aman.
- **`workspaceGrep`**: Pencarian regex lintas file di ruang kerja dengan filter `include`, mode case-insensitive, dan perlindungan ReDoS.
- **`workspaceReadFile` (dengan `offset` & `limit`)**: Pembacaan file bernomor baris secara bertahap agar konteks tetap efisien pada file besar.
- **`workspaceApplyPatch`**: Dukungan format patch multi-file (`*** Begin Patch`, `*** Add File:`, `*** Update File:`, `*** Delete File:`, `*** Move to:`).
- **`todoWrite` / `todoRead`**: Pelacakan checklist progres tugas terstruktur per sesi.

## 3. Auto-Discovery Aturan Proyek
Membaca otomatis `AGENTS.md`, `OPENCODE.md`, `CLAUDE.md`, dan `opencode.json` dari direktori utama proyek untuk menyuntikkan konvensi, instruksi build, dan konfigurasi izin tool.

## 4. Disiplin Kerja
1. Cari dengan `glob`/`grep` sebelum menebak path.
2. Baca file terlebih dahulu sebelum melakukan `edit` atau `patch`.
3. Lakukan perubahan minimal yang tepat sasaran.
4. Verifikasi perubahan dengan typecheck/build/test sebelum menyelesaikan tugas.
