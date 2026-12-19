export function isMobileWorkspaceFilePath(filePath: string): boolean {
  const clean = (filePath || "").trim().replace(/\\/g, "/").replace(/^\/+/, "");
  if (!clean) return false;
  return (
    /\.(dart|kt|kts|java|swift|gradle)$/i.test(clean) ||
    clean === "pubspec.yaml" ||
    clean.endsWith("/pubspec.yaml") ||
    clean.startsWith("android/") ||
    clean.startsWith("ios/") ||
    clean.endsWith(".apk") ||
    /^res\/layout\/.+\.xml$/i.test(clean) ||
    /(?:^|\/)AndroidManifest\.xml$/i.test(clean)
  );
}

const EDIT_OR_CONTINUE_RE =
  /\b(ubah|ganti|tambah(kan)?|perbaiki|benerin|update|revisi|edit|modifikasi|hapus|lanjut(kan)?|sebelumnya|yang\s+tadi|di\s+(sini|web\s+ini|website\s+ini|aplikasi\s+ini|halaman\s+ini|proyek\s+ini|fitur\s+ini))\b/i;

const FEATURE_ONLY_ADD_RE =
  /\b(?:buat(?:kan)?|bikin(?:kan)?|tambah(?:kan)?|bangun(?:kan)?)\s+(?:fitur|halaman|page|bagian|tombol|komponen|menu|popup|modal|dialog|section|chart|grafik|tabel|endpoint|api|form|formulir|modul)\b/i;

const NEW_PROJECT_VERB_RE =
  /\b(buat(kan)?|bikin(kan)?|bangun(kan)?|create|build|generate|make)\b/i;

const NEW_PROJECT_NOUN_RE =
  /\b(apk|aplikasi|app|website|web|situs|portofolio|portfolio|kasir|pos|toko|e-?commerce|game|kalkulator|catatan|notes|dashboard|crm|erp|landing\s*page|sistem|laundry|restoran|cafe|apotek|klinik|chat|tracker)\b/i;

export function detectNewDistinctProjectBuild(params: {
  message: string;
  requestedAppType?: "Web App" | "Mobile App";
  existingFilePaths: string[];
}): boolean {
  const existing = (params.existingFilePaths || []).filter(Boolean);
  if (existing.length === 0) return false;

  const msg = (params.message || "").trim();
  if (!msg) return false;

  const existingIsMobile = existing.some(isMobileWorkspaceFilePath);
  const existingIsWeb =
    existing.some((p) => /\.(html|htm|tsx|jsx|css|js|ts|vue|svelte)$/i.test(p)) &&
    !existingIsMobile;

  const requestWantsMobile =
    params.requestedAppType === "Mobile App" ||
    /\b(apk|android|flutter|dart|pubspec|kotlin|jetpack\s*compose|mobile\s*app|aplikasi\s*(android|mobile|hp))\b/i.test(
      msg
    ) ||
    (/\bjava\b/i.test(msg) && /\b(android|apk|aplikasi|activity)\b/i.test(msg));

  if (existingIsWeb && requestWantsMobile) {
    return true;
  }

  const requestWantsWeb =
    /\b(web|website|situs|portofolio|portfolio|landing\s*page|html|react|next\.?js)\b/i.test(
      msg
    ) &&
    !/\b(android|apk|flutter|kotlin|java|mobile)\b/i.test(msg);

  if (existingIsMobile && requestWantsWeb) {
    return true;
  }

  if (
    NEW_PROJECT_VERB_RE.test(msg) &&
    NEW_PROJECT_NOUN_RE.test(msg) &&
    !EDIT_OR_CONTINUE_RE.test(msg) &&
    !FEATURE_ONLY_ADD_RE.test(msg)
  ) {
    return true;
  }

  return false;
}
