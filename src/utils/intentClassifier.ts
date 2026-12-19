import type { WorkspaceMode } from "../types/chat";

export interface IntentClassificationOptions {
  hasExistingProject?: boolean;
  phaseAction?: "start" | "clarify_answer" | "followup";
}

// Pure greetings or brief acknowledgements
const GREETING_ONLY_RE =
  /^(?:halo+|hai+|hi+|hello+|hey+|hei+|pagi|siang|sore|malam|selamat\s+(?:pagi|siang|sore|malam)|assalamu'?alaikum|apa\s+kabar|siapa\s+kamu|kamu\s+siapa|terima\s+kasih|makasih|thanks|thank\s+you|ok|oke|sip|siap|mantap|keren|tes|test|p)[!.?\s]*$/i;

// Questions asking *about* concepts/how-to/comparisons (never build a project)
const INFORMATIONAL_QUESTION_PREFIX_RE =
  /^(?:apa\s+(?:itu|bedanya|perbedaan|arti|maksud|fungsi|kelebihan|kekurangan)|apakah|siapa|kapan|dimana|di\s+mana|berapa|kenapa|mengapa|bagaimana\s+(?:cara|bisa|kalau|jika)|gimana\s+(?:cara|bisa|kalau|jika)|cara\s+(?:membuat|bikin|kerja|pakai|menggunakan|deploy|install|instal|setting|mengatasi)|tips\s+|rekomendasi\s+|jelaskan\s+|terangkan\s+|bandingkan\s+|perbedaan\s+|contoh\s+(?:kalimat|surat|email|soal|teks|puisi|deskripsi|query|kode\s+singkat)|tolong\s+(?:jelaskan|bandingkan|ringkas|rangkum|terjemahkan|hitung|jawab|cek\s+ejaan|periksa\s+kalimat)|ringkas\s+|rangkum\s+|terjemahkan\s+|translate\s+|hitung\s+|what\s+is|what\s+are|who\s+is|when\s+is|where\s+is|why\s+|how\s+(?:do|to|does|can)|explain\s+|compare\s+|difference\s+between|summarize\s+|define\s+)/i;

// Explicit requests to write non-software text/documents/media even if they start with "buatkan"
const NON_APP_CREATION_RE =
  /\b(?:puisi|pantun|cerpen|cerita|dongeng|esai|essay|artikel|makalah|proposal|skripsi|surat|email|pesan\s+wa|chat\s+wa|caption|bio|headline|tagline|slogan|skrip\s+video|naskah|pidato|cv|resume|ringkasan|rangkuman|jadwal|roadmap|rencana\s+belajar|resep|menu\s+makan|list|daftar\s+(?:pertanyaan|buku|film|tugas\s+harian)|soal|quiz\s+teks|query\s+sql|rumus\s+excel|presentasi|outline|prompt|nama\s+(?:brand|toko|produk|bayi|kucing|tim)|ide\s+(?:konten|bisnis|judul|skripsi)|terjemahan)\b/i;

// Strong action verbs for creating or building software
const BUILD_VERB_RE =
  /\b(?:buat(?:kan|in)?|bikin(?:in)?|bangun(?:kan)?|rancang(?:kan)?|kembangkan|develop|build|create|generate|scaffold|make(?:\s+me)?|code(?:\s+me)?|implement(?:asikan)?|desain(?:kan)?|design|setup|siapkan|buatin|bikinkan|bantu\s+(?:buat|bikin|bangun))\b/i;

// Concrete Web App / Mobile App / Game / Software project targets
const PROJECT_TARGET_RE =
  /\b(?:web(?:\s*app|\s*site)?|webapp|website|situs(?:\s+web)?|landing\s*page|company\s+profile|profil\s+perusahaan|halaman\s+(?:web|utama|landing|login|register|daftar|produk|kontak|dashboard|checkout)|dashboard|dasbor|admin\s*panel|panel\s+admin|portofolio|portfolio|toko\s+online|online\s+shop|e-?commerce|marketplace|kasir|\bpos\b|aplikasi|mobile\s*app|\bapp\b|android|flutter|dart|kotlin|\bapk\b|ios|react(?:\s*js)?|next\.?js|vite|vue(?:\s*js)?|svelte|astro|tailwind|html|css|game|permainan|kalkulator|calculator|stopwatch|timer|pomodoro|to-?do(?:\s*list)?|kanban|tracker|crm|erp|saas|sistem\s+(?:informasi|manajemen|booking|reservasi|absensi|perpustakaan|inventaris|penjualan|keuangan)|form(?:ulir)?\s+(?:login|pendaftaran|registrasi|kontak|booking)|booking\s+app|chat\s*app|clone|prototipe|prototype|ui\s+kit|antarmuka)\b/i;

// Explicit requests to modify, debug, or inspect an existing workspace project
const EXISTING_PROJECT_EDIT_RE =
  /\b(?:tambah(?:kan)?|ubah|ganti|edit|hapus|hilangkan|perbaiki|benerin|fix|debug|update|revisi|poles|rapih(?:kan)?|rapikan|sesuaikan|warnanya|warna|tombol|button|navbar|header|footer|sidebar|menu|modal|popup|card|kartu|halaman|page|route|fitur|bug|error|galat|crash|build|compile|deploy|responsif|responsive|mobile|desktop|dark\s*mode|light\s*mode|tema|animasi|scroll|parallax|font|tipografi|layout|tata\s+letak|logo|gambar|ikon|icon|database|api|backend|frontend|kode|file|folder|terminal|npm|flutter|dart|apk|pratinjau|preview|lanjut(?:kan)?)\b/i;

// Phrases explicitly asking the assistant NOT to build a website/app
const EXPLICIT_CHAT_ONLY_RE =
  /\b(?:jangan\s+(?:buat|bikin)\s+(?:web|website|aplikasi|app|project|proyek|kode)|tanya\s+(?:biasa|saja|aja)|jawab\s+(?:saja|aja|singkat|di\s+chat)|diskusi\s+(?:saja|aja)|tanpa\s+(?:bikin|buat)\s+(?:web|website|aplikasi|app|file))\b/i;

// Explicit standalone app-building phrasing even without a standard verb ("website toko kopi", "toko online flutter")
const STANDALONE_PROJECT_PHRASE_RE =
  /^(?:tolong\s+|coba\s+)?(?:buatkan|bikin|buatin)?\s*(?:website|web\s*app|landing\s*page|aplikasi\s+(?:web|mobile|android|flutter|kasir|pos|toko)|portfolio|portofolio|dashboard|admin\s+panel|game|kalkulator)\s+\S+/i;

/**
 * Distinguishes normal conversational questions ("chat") from
 * Web App / Mobile App creation or editing requests ("task").
 */
export function classifyPromptIntent(
  rawMessage: string,
  options: IntentClassificationOptions = {}
): WorkspaceMode {
  const { hasExistingProject = false, phaseAction } = options;

  if (phaseAction === "clarify_answer") {
    return "task";
  }

  const text = (rawMessage || "").trim().replace(/\s+/g, " ");
  if (!text) return "chat";

  if (EXPLICIT_CHAT_ONLY_RE.test(text)) {
    return "chat";
  }

  if (GREETING_ONLY_RE.test(text)) {
    return "chat";
  }

  // Strong educational / comparison / how-to question -> ALWAYS chat
  if (INFORMATIONAL_QUESTION_PREFIX_RE.test(text)) {
    // Allow follow-up edits phrased politely like "bagaimana kalau warnanya diubah?" only if project exists
    const isDirectProjectChangeAsk =
      hasExistingProject &&
      /\b(?:di\s+(?:web|aplikasi|proyek|halaman)\s+ini|ubah|ganti|perbaiki|benerin|tambahkan|hapus|warnanya)\b/i.test(
        text
      ) &&
      !/\b(?:apa\s+itu|apa\s+beda|perbedaan|bandingkan|jelaskan|cara\s+membuat|cara\s+bikin)\b/i.test(
        text
      );
    if (!isDirectProjectChangeAsk) {
      return "chat";
    }
  }

  // Explicit request to build a Web App / Mobile App / Game / Software project
  const hasBuildVerb = BUILD_VERB_RE.test(text);
  const hasProjectTarget = PROJECT_TARGET_RE.test(text);
  const isNonAppWrite = NON_APP_CREATION_RE.test(text) && !/\b(?:web\s*app|website|landing\s*page|aplikasi\s+(?:web|mobile|android|flutter))\b/i.test(text);

  if (!isNonAppWrite && hasBuildVerb && hasProjectTarget) {
    // Double-check against phrasing like "kenapa saya harus bikin website?"
    if (text.endsWith("?") && /\b(?:kenapa|mengapa|apakah|bagaimana|gimana|apa|perlu\s+gak|bagus\s+gak|mending|lebih\s+baik)\b/i.test(text)) {
      return "chat";
    }
    return "task";
  }

  if (!isNonAppWrite && STANDALONE_PROJECT_PHRASE_RE.test(text) && !text.endsWith("?")) {
    return "task";
  }

  // Continuing an existing project conversation: keep editing/debugging in "task" mode
  if (hasExistingProject && EXISTING_PROJECT_EDIT_RE.test(text)) {
    if (
      text.endsWith("?") &&
      /\b(?:apa\s+itu|apa\s+beda|perbedaan|bandingkan|jelaskan|siapa|kapan|berapa|kenapa|mengapa)\b/i.test(
        text
      )
    ) {
      return "chat";
    }
    return "task";
  }

  // Default safely to normal chat so casual questions never trigger web/app generation
  return "chat";
}
