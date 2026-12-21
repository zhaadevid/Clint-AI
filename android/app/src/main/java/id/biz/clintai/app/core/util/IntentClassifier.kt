package id.biz.clintai.app.core.util

import id.biz.clintai.app.domain.model.WorkspaceMode

object IntentClassifier {
    private val greetingOnlyRe = Regex(
        "^(?:halo+|hai+|hi+|hello+|hey+|hei+|pagi|siang|sore|malam|selamat\\s+(?:pagi|siang|sore|malam)|assalamu'?alaikum|apa\\s+kabar|siapa\\s+kamu|kamu\\s+siapa|terima\\s+kasih|makasih|thanks|thank\\s+you|ok|oke|sip|siap|mantap|keren|tes|test|p)[!.?\\s]*$",
        RegexOption.IGNORE_CASE,
    )

    private val infoQuestionPrefixRe = Regex(
        "^(?:apa\\s+(?:itu|bedanya|perbedaan|arti|maksud|fungsi|kelebihan|kekurangan)|apakah|siapa|kapan|dimana|di\\s+mana|berapa|kenapa|mengapa|bagaimana\\s+(?:cara|bisa|kalau|jika)|gimana\\s+(?:cara|bisa|kalau|jika)|cara\\s+(?:membuat|bikin|kerja|pakai|menggunakan|deploy|install|instal|setting|mengatasi)|tips\\s+|rekomendasi\\s+|jelaskan\\s+|terangkan\\s+|bandingkan\\s+|perbedaan\\s+|what\\s+is|what\\s+are|who\\s+is|why\\s+|how\\s+(?:do|to|does|can)|explain\\s+|compare\\s+|summarize\\s+)",
        RegexOption.IGNORE_CASE,
    )

    private val buildVerbRe = Regex(
        "\\b(?:buat(?:kan|in)?|bikin(?:in)?|bangun(?:kan)?|rancang(?:kan)?|kembangkan|develop|build|create|generate|scaffold|make|code|implement(?:asikan)?|desain(?:kan)?|design|setup|siapkan)\\b",
        RegexOption.IGNORE_CASE,
    )

    private val projectTargetRe = Regex(
        "\\b(?:web(?:\\s*app|\\s*site)?|webapp|website|situs|landing\\s*page|company\\s+profile|dashboard|dasbor|admin\\s*panel|portofolio|portfolio|toko\\s+online|e-?commerce|marketplace|kasir|\\bpos\\b|aplikasi|mobile\\s*app|\\bapp\\b|android|flutter|dart|kotlin|\\bapk\\b|ios|react|next\\.?js|vite|vue|svelte|html|css|game|permainan|kalkulator|to-?do|kanban|tracker|crm|erp|saas|sistem)\\b",
        RegexOption.IGNORE_CASE,
    )

    private val existingProjectEditRe = Regex(
        "\\b(?:tambah(?:kan)?|ubah|ganti|edit|hapus|hilangkan|perbaiki|benerin|fix|debug|update|revisi|rapih(?:kan)?|rapikan|warnanya|warna|tombol|button|navbar|header|footer|sidebar|menu|modal|card|halaman|fitur|bug|error|build|compile|deploy|responsif|dark\\s*mode|light\\s*mode|tema|animasi|font|layout|logo|gambar|ikon|api|backend|frontend|kode|file|folder|terminal|flutter|dart|apk|pratinjau|preview|lanjut(?:kan)?)\\b",
        RegexOption.IGNORE_CASE,
    )

    private val explicitChatOnlyRe = Regex(
        "\\b(?:jangan\\s+(?:buat|bikin)\\s+(?:web|website|aplikasi|app|project|proyek|kode)|tanya\\s+(?:biasa|saja|aja)|jawab\\s+(?:saja|aja|singkat)|diskusi\\s+(?:saja|aja))\\b",
        RegexOption.IGNORE_CASE,
    )

    fun classify(
        rawMessage: String,
        hasExistingProject: Boolean = false,
        phaseAction: String = "start",
    ): WorkspaceMode {
        if (phaseAction == "clarify_answer") return WorkspaceMode.TASK
        val text = rawMessage.trim().replace(Regex("\\s+"), " ")
        if (text.isEmpty()) return WorkspaceMode.CHAT
        if (explicitChatOnlyRe.containsMatchIn(text)) return WorkspaceMode.CHAT
        if (greetingOnlyRe.containsMatchIn(text)) return WorkspaceMode.CHAT
        if (infoQuestionPrefixRe.containsMatchIn(text)) {
            if (!(hasExistingProject && existingProjectEditRe.containsMatchIn(text))) {
                return WorkspaceMode.CHAT
            }
        }
        if (buildVerbRe.containsMatchIn(text) && projectTargetRe.containsMatchIn(text)) {
            return WorkspaceMode.TASK
        }
        if (hasExistingProject && existingProjectEditRe.containsMatchIn(text)) {
            return WorkspaceMode.TASK
        }
        return WorkspaceMode.CHAT
    }

    fun isMobileWorkspaceFilePath(filePath: String): Boolean {
        val clean = filePath.trim().replace('\\', '/').trimStart('/')
        if (clean.isEmpty()) return false
        return Regex("\\.(dart|kt|kts|java|swift|gradle)$", RegexOption.IGNORE_CASE).containsMatchIn(clean) ||
            clean == "pubspec.yaml" ||
            clean.endsWith("/pubspec.yaml") ||
            clean.startsWith("android/") ||
            clean.startsWith("ios/") ||
            clean.endsWith(".apk") ||
            Regex("(?:^|/)AndroidManifest\\.xml$", RegexOption.IGNORE_CASE).containsMatchIn(clean)
    }
}
