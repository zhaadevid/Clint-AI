import crypto from "crypto";
import fs from "fs";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";
import * as esbuild from "esbuild";
import { runAntiSlopAudit } from "./antiSlopTools.ts";
import { scanSkillSecurity, SkillSecurityError } from "./skillSecurity.ts";

const execFileAsync = promisify(execFile);

const DATA_ROOT = path.resolve(process.cwd(), "data");
const SKILLS_DIR = path.join(DATA_ROOT, "agent-skills");
const USER_SKILLS_ROOT = path.join(DATA_ROOT, "user-skills");
const WORKSPACES_DIR = path.join(DATA_ROOT, "task-workspaces");
const SLUG_REGISTRY_FILE = path.join(DATA_ROOT, "project-slugs.json");

export interface AgentSkillRecord {
  id: string;
  name: string;
  description: string;
  category: string;
  instructions: string;
  checklist: string[];
  installedAt: string;
  source: "catalog" | "self-authored" | "remote" | "user";
  sourceUrl?: string;
}

export interface WorkspaceFileSummary {
  path: string;
  size: number;
  language: string;
  updatedAt: string;
}

export interface VerificationCheckItem {
  name: string;
  passed: boolean;
  detail: string;
}

export interface WorkspaceVerificationReport {
  passed: boolean;
  summary: string;
  checks: VerificationCheckItem[];
  checkedAt: number;
}

const BUILTIN_SKILL_CATALOG: Array<Omit<AgentSkillRecord, "installedAt" | "source">> = [
  {
    id: "fullstack-web-architect",
    name: "Full-Stack Web Architect",
    description:
      "Merancang dan membangun aplikasi web multi-file (HTML5, CSS modern, TypeScript/JS, responsif, aksesibel) dengan arsitektur terstruktur.",
    category: "Web & UI Engineering",
    instructions:
      "Gunakan struktur file yang modular, semantik HTML5, CSS responsif dengan kontras WCAG AA, state management bersih, dan pastikan semua handler tombol aktif tanpa placeholder. DILARANG memakai emoji Unicode; gunakan ikon vektor dari lucide.dev atau fontawesome.com. Untuk proyek npm/Vite, pasang paket via installWorkspacePackages dan verifikasi build via runWorkspaceCommand serta verifyWorkspace.",
    checklist: [
      "Semantic HTML5 & landmark aksesibel",
      "Tanpa emoji Unicode (pakai ikon lucide.dev atau fontawesome.com)",
      "Responsif desktop & mobile tanpa overflow",
      "Tidak ada fungsi/handler kosong atau kode terpotong",
      "Validasi sintaks JS/TS, build, dan tag HTML seimbang",
    ],
  },
  {
    id: "deep-code-debugger",
    name: "Deep Code Debugger & Verifier",
    description:
      "Menganalisis akar penyebab bug, melakukan static check, menulis unit test, dan memverifikasi perbaikan sebelum rilis.",
    category: "Debugging & QA",
    instructions:
      "Selalu reproduksi masalah, periksa edge case (null/empty/async race), tulis skrip uji terisolasi, jalankan command typecheck/build bila tersedia, lalu verifikasi semua assertion lulus.",
    checklist: [
      "Identifikasi root cause secara eksplisit",
      "Tangani edge case dan error boundary",
      "Jalankan uji otomatis dan verifikasi build lulus 100%",
    ],
  },
  {
    id: "deep-research-synthesizer",
    name: "Deep Research & Evidence Analyst",
    description:
      "Mengorkestrasi riset multi-kueri, verifikasi silang sumber primer, dan menyusun laporan eksekutif dengan sitasi terstruktur.",
    category: "Research & Analysis",
    instructions:
      "Bandingkan minimal 3 sumber kredibel, bedakan fakta terverifikasi dan opini, sertakan tautan sumber asli, serta rangkum temuan dengan matriks perbandingan tanpa emoji Unicode.",
    checklist: [
      "Minimal 3 sumber kredibel terverifikasi",
      "Sitasi URL valid pada klaim utama",
      "Ringkasan eksekutif & rekomendasi berbasis bukti",
    ],
  },
  {
    id: "data-chart-engineer",
    name: "Data & Visualization Engineer",
    description:
      "Mengolah data CSV/JSON, melakukan kalkulasi statistik, dan menghasilkan visualisasi SVG/Canvas/HTML interaktif.",
    category: "Data & Analytics",
    instructions:
      "Gunakan angka tabular, validasi tipe data numerik, hitung agregasi akurat, sajikan grafik dengan label sumbu serta legenda yang jelas, dan pakai ikon lucide.dev atau fontawesome.com tanpa emoji.",
    checklist: [
      "Validasi integritas dataset input",
      "Kalkulasi metrik bebas NaN/undefined",
      "Label, satuan, dan skala grafik akurat",
    ],
  },
  {
    id: "browser-qa-inspector",
    name: "Browser QA & Accessibility Auditor",
    description:
      "Mengotomatiskan inspeksi DOM, console error, network waterfall, dan audit performa/aksesibilitas halaman web publik.",
    category: "Browser Automation",
    instructions:
      "Buka halaman dengan browser headless, periksa console error dan request gagal, cek viewport desktop dan mobile, serta dokumentasikan temuan dengan bukti screenshot.",
    checklist: [
      "Zero uncaught console/page errors",
      "Status HTTP aset utama 2xx/3xx",
      "Struktur heading & kontras elemen terjaga",
    ],
  },
  {
    id: "security-code-auditor",
    name: "Security & Hardening Auditor",
    description:
      "Mengaudit potensi XSS, injection, path traversal, kebocoran kredensial, dan kesalahan validasi input pada kode.",
    category: "Security",
    instructions:
      "Periksa sanitasi input, hindari eval/innerHTML mentah dengan data tak tepercaya, validasi path file, dan pastikan rahasia tidak pernah ditulis di kode klien.",
    checklist: [
      "Tidak ada secret/API key hardcoded",
      "Sanitasi HTML & URL input pengguna",
      "Validasi skema dan batas ukuran input",
    ],
  },
  {
    id: "anti-slop",
    name: "Standar Kualitas Desain, Kode & Responsivitas",
    description:
      "Standar kualitas UI, copywriting natural, aksesibilitas WCAG, tata letak responsif desktop/mobile, Design Read (ENERGY/RHYTHM/MOTION), Purpose-Gate, dan kebersihan kode.",
    category: "Quality & UI Engineering",
    instructions:
      "Terapkan seluruh aturan R-01 hingga R-40: lakukan Design Read (ENERGY, RHYTHM, MOTION) untuk produk nyata; patuhi Hard Gate: R-02 tanpa em dash (—) pada UI/copywriting atau penumpukan tanda seru; R-03 tanpa horizontal overflow di desktop 1440px maupun mobile 375px; R-04 nol emoji Unicode (pakai lucide.dev / fontawesome.com); R-09/R-14/R-19 tanpa gradasi ungu/indigo generik, tanpa badge kapsul pengulang H1, tanpa border-l-4, dan tanpa animasi pulse dekoratif permanen; R-15/R-16 tanpa klise pemasaran atau CTA generik; R-17/R-18/R-23/R-36 tanpa data fiktif ('John Doe', '99.9% uptime') atau klaim sertifikasi palsu; R-24/R-26/R-32/R-39 kontras WCAG AA (>= 4.5:1), focus-visible, elemen semantik native (<button>, <a>, <main>, <title>, alt), dan <label> pada form; R-31 kode bersih tanpa komentar banner atau TODO kabur; serta jalankan Purpose-Gate sebelum Delivery Gate.",
    checklist: [
      "Nol emoji Unicode dan nol em dash (—) pada UI maupun copywriting",
      "Bebas pola UI generik, kartu bersarang berlebih, dan data/klaim fiktif",
      "Copywriting natural dengan CTA spesifik tanpa klise pemasaran",
      "Kontras WCAG AA, fokus keyboard terlihat, dan elemen semantik native",
      "Responsif desktop (1440px) & mobile (375px) bebas horizontal overflow",
    ],
  },
  {
    id: "flutter-skills",
    name: "Flutter & Dart Mobile Architect",
    description:
      "Standar arsitektur Flutter 3.x, Dart 3, Riverpod 3.x, go_router, Material 3, Feature-first MVVM, aksesibilitas, dan strategi pengujian aplikasi mobile.",
    category: "Mobile Engineering",
    instructions:
      "Gunakan Flutter 3.x dan Dart 3.x dengan struktur Feature-first MVVM (lib/main.dart, lib/bootstrap.dart, lib/app.dart, lib/core/, lib/data/, lib/services/, lib/routing/, lib/theme/, lib/l10n/, lib/features/). State management gunakan Riverpod 3.x (Notifier/AsyncNotifier/StreamNotifier atas immutable state berkesamaan nilai; larang StateProvider/StateNotifierProvider/ChangeNotifierProvider warisan). Terapkan sealed classes + exhaustive switch untuk UI state, ThemeExtension tokens, const constructors pada widget kecil, Semantics + touch target >= 48dp, dan unit/widget test di test/.",
    checklist: [
      "Struktur Feature-first MVVM (core, data, services, routing, theme, features)",
      "Dart 3 idioms: sealed states, pattern matching, immutable models dengan copyWith",
      "Riverpod 3.x Notifier/AsyncNotifier/StreamNotifier dengan single write path",
      "UI states lengkap (loading, empty, error dengan retry, data) & Material 3 ThemeExtension",
      "Aksesibilitas Semantics, kontras warna >= 4.5:1, touch target >= 48x48dp",
      "Unit test dan widget test di folder test/",
    ],
  },
  {
    id: "droid-lab-mcp",
    name: "Android Emulator Automation (DroidLab)",
    description:
      "Kontrol penuh Android emulator untuk uji coba aplikasi mobile: start/stop AVD, screenshot, ui_dump, tap/swipe/type, install APK, dan logcat.",
    category: "Mobile QA & Emulator",
    instructions:
      "Gunakan tool emulator Android untuk memeriksa ketersediaan SDK/AVD (env_status, env_list), menyalakan emulator (env_start), memasang APK (install_apk), meluncurkan aplikasi (open_app), membaca pohon elemen UI (ui_dump, wait_for), mengambil screenshot (screenshot), serta menjalankan interaksi sentuh (tap, swipe, text, key) dan inspeksi logcat.",
    checklist: [
      "Periksa status emulator & Android SDK via env_status sebelum menjalankan aksi perangkat",
      "Install APK debug hasil build dan verifikasi launch tanpa crash via logcat",
      "Ambil screenshot & ui_dump untuk memastikan tata letak mobile rapi dan bebas overflow",
    ],
  },
  {
    id: "opencode-base",
    name: "OpenCode Agent Core (anomalyco/opencode)",
    description:
      "Fondasi agen rekayasa kode berbasis anomalyco/opencode: mode build vs plan (read-only), matriks izin tool, auto-discovery AGENTS.md/opencode.json, glob, grep, read rentang baris, patch multi-file, dan session todo.",
    category: "Agent Core & Coding",
    instructions:
      "Terapkan disiplin inti OpenCode (anomalyco/opencode): gunakan mode build (akses penuh) atau plan (read-only), cari file/simbol secara paralel dengan workspaceGlob dan workspaceGrep, baca rentang baris dengan workspaceReadFile (offset, limit) sebelum edit, pakai workspaceApplyPatch untuk patch multi-file atomik, muat otomatis AGENTS.md/OPENCODE.md/CLAUDE.md/opencode.json, kelola tugas via todoWrite/todoRead, dan selalu verifikasi build/test setelah mengedit.",
    checklist: [
      "Pemisahan mode build (akses penuh) dan plan (read-only)",
      "Pencarian paralel glob dan grep sebelum menebak path file",
      "Read-before-edit dengan offset/limit bernomor baris",
      "Patch multi-file aman (Add/Update/Delete) dalam sandbox ruang kerja",
      "Auto-discovery AGENTS.md, OPENCODE.md, CLAUDE.md, dan opencode.json",
      "Pelacakan tugas todoWrite/todoRead dan verifikasi pasca-edit",
    ],
  },
];

function ensureDir(dirPath: string) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function sanitizeId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return cleaned || `item-${Date.now().toString(36)}`;
}

function getSafeTaskDir(taskId: string, create = true): string {
  const safeId = sanitizeId(taskId);
  const target = path.resolve(WORKSPACES_DIR, safeId);
  if (!target.startsWith(WORKSPACES_DIR + path.sep) && target !== WORKSPACES_DIR) {
    throw new Error("ID tugas tidak valid.");
  }
  if (create) {
    ensureDir(WORKSPACES_DIR);
    ensureDir(target);
  }
  return target;
}

// ============================================================================
// Unique Project Slug Registry (/p/{randomSlug})
// ============================================================================

const SLUG_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

function generateRandomSlug(length = 26): string {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += SLUG_ALPHABET[bytes[i] % SLUG_ALPHABET.length];
  }
  return out;
}

function readSlugRegistry(): Record<string, string> {
  if (!fs.existsSync(SLUG_REGISTRY_FILE)) return {};
  try {
    const raw = fs.readFileSync(SLUG_REGISTRY_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, string>)
      : {};
  } catch {
    return {};
  }
}

function writeSlugRegistry(registry: Record<string, string>) {
  ensureDir(DATA_ROOT);
  const tmpFile = `${SLUG_REGISTRY_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(registry, null, 2), "utf-8");
  fs.renameSync(tmpFile, SLUG_REGISTRY_FILE);
}

export function getOrCreateProjectSlug(taskId: string): string {
  const rootDir = getSafeTaskDir(taskId);
  const metaPath = path.join(rootDir, ".project-meta.json");
  const safeTaskId = sanitizeId(taskId);

  if (fs.existsSync(metaPath)) {
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, "utf-8")) as { slug?: string };
      if (meta.slug && /^[a-z0-9_-]{12,64}$/.test(meta.slug)) {
        const reg = readSlugRegistry();
        if (reg[meta.slug] !== safeTaskId) {
          reg[meta.slug] = safeTaskId;
          writeSlugRegistry(reg);
        }
        return meta.slug;
      }
    } catch {
      // Regenerate below
    }
  }

  const reg = readSlugRegistry();
  let slug = generateRandomSlug(26);
  while (reg[slug]) {
    slug = generateRandomSlug(26);
  }
  reg[slug] = safeTaskId;
  writeSlugRegistry(reg);

  fs.writeFileSync(
    metaPath,
    JSON.stringify({ taskId: safeTaskId, slug, createdAt: new Date().toISOString() }, null, 2),
    "utf-8"
  );
  return slug;
}

export function findProjectSlugByTaskId(taskId: string): string | null {
  const trimmed = taskId.trim();
  if (!trimmed) return null;
  const safeTaskId = sanitizeId(trimmed);
  const rootDir = getSafeTaskDir(safeTaskId, false);
  const metaPath = path.join(rootDir, ".project-meta.json");

  if (fs.existsSync(metaPath)) {
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, "utf-8")) as { slug?: string };
      if (meta.slug && /^[a-z0-9_-]{8,64}$/i.test(meta.slug)) {
        const cleanSlug = meta.slug.toLowerCase();
        const reg = readSlugRegistry();
        if (reg[cleanSlug] !== safeTaskId) {
          reg[cleanSlug] = safeTaskId;
          try {
            writeSlugRegistry(reg);
          } catch {
            // Non-fatal re-index failure
          }
        }
        return cleanSlug;
      }
    } catch {
      // Fall through to registry scan
    }
  }

  const reg = readSlugRegistry();
  for (const [slug, mappedTaskId] of Object.entries(reg)) {
    if (mappedTaskId === safeTaskId || mappedTaskId === trimmed) {
      if (fs.existsSync(rootDir) && fs.statSync(rootDir).isDirectory()) {
        return slug.toLowerCase();
      }
    }
  }
  return null;
}

export function resolveTaskIdBySlug(slug: string): string | null {
  const cleanSlug = slug.trim().toLowerCase();
  if (!/^[a-z0-9_-]{8,64}$/.test(cleanSlug)) return null;

  const reg = readSlugRegistry();
  const mapped = reg[cleanSlug];
  if (typeof mapped === "string" && mapped.trim()) {
    const dir = getSafeTaskDir(mapped, false);
    if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) {
      return sanitizeId(mapped);
    }
  }

  // Fallback recovery if project-slugs.json is out of sync with task workspaces
  if (fs.existsSync(WORKSPACES_DIR)) {
    try {
      const entries = fs.readdirSync(WORKSPACES_DIR, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const metaPath = path.join(WORKSPACES_DIR, entry.name, ".project-meta.json");
        if (!fs.existsSync(metaPath)) continue;
        try {
          const meta = JSON.parse(fs.readFileSync(metaPath, "utf-8")) as {
            slug?: string;
          };
          if (typeof meta.slug === "string" && meta.slug.trim().toLowerCase() === cleanSlug) {
            const safeTaskId = sanitizeId(entry.name);
            reg[cleanSlug] = safeTaskId;
            try {
              writeSlugRegistry(reg);
            } catch {
              // Non-fatal re-index failure
            }
            return safeTaskId;
          }
        } catch {
          // Ignore malformed metadata
        }
      }
    } catch {
      // Ignore unreadable workspaces root
    }
  }

  return null;
}

export function clearProjectSlug(taskId: string): void {
  const trimmed = taskId.trim();
  if (!trimmed) return;
  const safeTaskId = sanitizeId(trimmed);
  try {
    const reg = readSlugRegistry();
    let changed = false;
    for (const [slug, mapped] of Object.entries(reg)) {
      if (mapped === safeTaskId || mapped === trimmed) {
        delete reg[slug];
        changed = true;
      }
    }
    if (changed) {
      writeSlugRegistry(reg);
    }
  } catch {
    // Non-fatal registry cleanup failure
  }
}

export function workspaceResetProject(taskId: string): number {
  clearProjectSlug(taskId);
  const rootDir = getSafeTaskDir(taskId, false);
  if (!fs.existsSync(rootDir) || !fs.statSync(rootDir).isDirectory()) {
    return 0;
  }
  let removed = 0;
  for (const entry of fs.readdirSync(rootDir)) {
    const full = path.join(rootDir, entry);
    fs.rmSync(full, { recursive: true, force: true });
    removed += 1;
  }
  return removed;
}

export function resolveSafeWorkspacePath(
  taskId: string,
  relPath: string,
  options?: { create?: boolean; allowHidden?: boolean }
): {
  rootDir: string;
  fullPath: string;
  normalizedRel: string;
} {
  const create = options?.create !== false;
  const allowHidden = options?.allowHidden !== false;
  const rootDir = getSafeTaskDir(taskId, create);
  const cleanRel = relPath.replace(/\\/g, "/").replace(/^\/+/, "").trim();
  if (!cleanRel || cleanRel.includes("\0")) {
    throw new Error("Path file tidak boleh kosong atau mengandung karakter ilegal.");
  }
  const fullPath = path.resolve(rootDir, cleanRel);
  if (!fullPath.startsWith(rootDir + path.sep)) {
    throw new Error("Akses path di luar ruang kerja tugas ditolak.");
  }
  const normalizedRel = path.relative(rootDir, fullPath).replace(/\\/g, "/");
  if (
    !allowHidden &&
    normalizedRel.split("/").some((segment) => segment.startsWith("."))
  ) {
    throw new Error("Akses ke file tersembunyi ditolak.");
  }
  if (fs.existsSync(rootDir) && fs.existsSync(fullPath)) {
    const realRoot = fs.realpathSync(rootDir);
    const realTarget = fs.realpathSync(fullPath);
    if (!realTarget.startsWith(realRoot + path.sep)) {
      throw new Error("Akses tautan di luar ruang kerja tugas ditolak.");
    }
  }
  return { rootDir, fullPath, normalizedRel };
}

export function detectLanguageFromPath(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase().replace(/^\./, "");
  const map: Record<string, string> = {
    html: "html",
    htm: "html",
    css: "css",
    scss: "scss",
    js: "javascript",
    mjs: "javascript",
    cjs: "javascript",
    jsx: "jsx",
    ts: "typescript",
    tsx: "tsx",
    json: "json",
    md: "markdown",
    svg: "svg",
    py: "python",
    dart: "dart",
    kt: "kotlin",
    kts: "kotlin",
    java: "java",
    swift: "swift",
    gradle: "groovy",
    xml: "xml",
    properties: "ini",
    arb: "json",
    toml: "toml",
    sql: "sql",
    sh: "bash",
    yaml: "yaml",
    yml: "yaml",
    txt: "text",
  };
  return map[ext] || ext || "text";
}

// ============================================================================
// Skill Registry, Per-Account Storage, Remote GitHub/GitLab/URL Security Gate
// ============================================================================

function getUserSkillsDir(ownerUid?: string, create = false): string | null {
  const cleanUid = (ownerUid || "").trim();
  if (!cleanUid) return null;
  const safeUid = cleanUid.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 96);
  if (!safeUid) return null;
  const dir = path.resolve(USER_SKILLS_ROOT, safeUid);
  if (!dir.startsWith(USER_SKILLS_ROOT + path.sep)) {
    throw new Error("ID akun tidak valid untuk penyimpanan skill.");
  }
  if (create) {
    ensureDir(USER_SKILLS_ROOT);
    ensureDir(dir);
  }
  return dir;
}

function readDisabledDefaultSkillIds(userDir: string | null): Set<string> {
  if (!userDir) return new Set();
  const disabledFile = path.join(userDir, ".disabled-defaults.json");
  if (!fs.existsSync(disabledFile)) return new Set();
  try {
    const parsed = JSON.parse(fs.readFileSync(disabledFile, "utf-8")) as unknown;
    if (Array.isArray(parsed)) {
      return new Set(parsed.map((x) => String(x || "").trim()).filter(Boolean));
    }
  } catch {
    // Ignore malformed disabled defaults list
  }
  return new Set();
}

function readSkillsFromDir(dirPath: string): AgentSkillRecord[] {
  if (!fs.existsSync(dirPath)) return [];
  const files = fs.readdirSync(dirPath).filter((f) => f.endsWith(".json") && !f.startsWith("."));
  const list: AgentSkillRecord[] = [];
  for (const file of files) {
    try {
      const raw = fs.readFileSync(path.join(dirPath, file), "utf-8");
      const parsed = JSON.parse(raw) as AgentSkillRecord;
      if (parsed && parsed.id && parsed.name) {
        list.push(parsed);
      }
    } catch {
      // Skip corrupted skill record
    }
  }
  return list;
}

export function listInstalledSkills(ownerUid?: string): AgentSkillRecord[] {
  ensureDir(SKILLS_DIR);
  const userDir = getUserSkillsDir(ownerUid, false);
  const disabledDefaults = readDisabledDefaultSkillIds(userDir);

  const merged = new Map<string, AgentSkillRecord>();
  for (const baseSkill of readSkillsFromDir(SKILLS_DIR)) {
    if (!disabledDefaults.has(baseSkill.id)) {
      merged.set(baseSkill.id, baseSkill);
    }
  }
  if (userDir) {
    for (const userSkill of readSkillsFromDir(userDir)) {
      merged.set(userSkill.id, userSkill);
    }
  }

  return Array.from(merged.values()).sort((a, b) =>
    (b.installedAt || "").localeCompare(a.installedAt || "")
  );
}

export function getInstalledSkill(
  skillIdOrName: string,
  ownerUid?: string
): AgentSkillRecord | null {
  const all = listInstalledSkills(ownerUid);
  const safeId = sanitizeId(skillIdOrName);
  const lower = skillIdOrName.trim().toLowerCase();
  return (
    all.find(
      (s) =>
        s.id === safeId ||
        s.id.toLowerCase() === lower ||
        s.name.toLowerCase() === lower
    ) || null
  );
}

export function listAvailableSkillsCatalog(ownerUid?: string) {
  const installed = new Map(listInstalledSkills(ownerUid).map((s) => [s.id, s]));
  return {
    installed: Array.from(installed.values()),
    catalog: BUILTIN_SKILL_CATALOG.map((item) => ({
      ...item,
      isInstalled: installed.has(item.id),
    })),
  };
}

export function uninstallAgentSkill(
  skillId: string,
  ownerUid: string
): { removed: boolean; skillId: string } {
  const userDir = getUserSkillsDir(ownerUid, true);
  if (!userDir) {
    throw new Error("Autentikasi akun diperlukan untuk menghapus skill.");
  }
  const safeId = sanitizeId(skillId);
  const userJson = path.join(userDir, `${safeId}.json`);
  const userMd = path.join(userDir, `${safeId}.md`);
  let removed = false;
  if (fs.existsSync(userJson)) {
    fs.rmSync(userJson, { force: true });
    removed = true;
  }
  if (fs.existsSync(userMd)) {
    fs.rmSync(userMd, { force: true });
    removed = true;
  }
  const defaultJson = path.join(SKILLS_DIR, `${safeId}.json`);
  if (fs.existsSync(defaultJson)) {
    const disabled = readDisabledDefaultSkillIds(userDir);
    if (!disabled.has(safeId)) {
      disabled.add(safeId);
      fs.writeFileSync(
        path.join(userDir, ".disabled-defaults.json"),
        JSON.stringify(Array.from(disabled), null, 2),
        "utf-8"
      );
    }
    removed = true;
  }
  return { removed, skillId: safeId };
}

function parseSkillMarkdownOrJson(
  rawText: string,
  fallbackId: string,
  overrides?: {
    name?: string;
    description?: string;
    category?: string;
    source?: AgentSkillRecord["source"];
    sourceUrl?: string;
  }
): {
  id: string;
  name: string;
  description: string;
  category: string;
  instructions: string;
  checklist: string[];
} {
  const trimmed = rawText.trim();

  // JSON skill format
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as Partial<AgentSkillRecord>;
      return {
        id: sanitizeId(parsed.id || fallbackId),
        name: overrides?.name || String(parsed.name || fallbackId).trim(),
        description:
          overrides?.description ||
          String(parsed.description || "Skill yang diimpor dari sumber eksternal/pengguna.").trim(),
        category: overrides?.category || String(parsed.category || "Imported Skill").trim(),
        instructions: String(parsed.instructions || trimmed).trim(),
        checklist: Array.isArray(parsed.checklist)
          ? parsed.checklist.map((c) => String(c).trim()).filter(Boolean)
          : [],
      };
    } catch {
      // Fall through to markdown parser
    }
  }

  let body = trimmed;
  let fmName = "";
  let fmDesc = "";
  let fmCat = "";

  // YAML frontmatter parser (SKILL.md style)
  if (body.startsWith("---")) {
    const endIdx = body.indexOf("\n---", 3);
    if (endIdx > 0) {
      const frontmatter = body.slice(3, endIdx).trim();
      body = body.slice(endIdx + 4).trim();
      for (const line of frontmatter.split(/\r?\n/)) {
        const m = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.+)$/);
        if (!m) continue;
        const k = m[1].toLowerCase();
        const v = m[2].trim().replace(/^["']|["']$/g, "");
        if (k === "name" || k === "title") fmName = v;
        if (k === "description") fmDesc = v;
        if (k === "category") fmCat = v;
      }
    }
  }

  const h1Match = body.match(/^#\s+(.+)$/m);
  const resolvedName =
    overrides?.name?.trim() || fmName || h1Match?.[1]?.trim() || fallbackId;

  const lines = body.split(/\r?\n/);
  const checklist: string[] = [];
  for (const l of lines) {
    const chk = l.match(/^\s*[-*]\s*(?:\[[ xX]\]\s*)?(.+)$/);
    if (chk && chk[1].trim().length >= 4 && chk[1].trim().length <= 160) {
      checklist.push(chk[1].trim());
    }
  }

  const firstParagraph =
    lines.find(
      (l) =>
        l.trim().length > 16 &&
        !l.trim().startsWith("#") &&
        !l.trim().startsWith("---") &&
        !l.trim().startsWith("```")
    ) || "";

  return {
    id: sanitizeId(fallbackId || resolvedName),
    name: resolvedName,
    description:
      overrides?.description?.trim() ||
      fmDesc ||
      firstParagraph.slice(0, 220) ||
      "Skill dinamis dari sumber eksternal atau instruksi pengguna.",
    category: overrides?.category?.trim() || fmCat || "Dynamic Skill",
    instructions: body.slice(0, 32000),
    checklist: checklist.slice(0, 10),
  };
}

function buildRemoteSkillCandidateUrls(rawUrl: string): string[] {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return [trimmed];
  }

  const host = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname.replace(/\/+$/, "");

  // GitHub repo or blob/tree URLs
  if (host === "github.com" || host === "www.github.com") {
    const blobMatch = pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/);
    if (blobMatch) {
      return [
        `https://raw.githubusercontent.com/${blobMatch[1]}/${blobMatch[2]}/${blobMatch[3]}/${blobMatch[4]}`,
      ];
    }
    const treeMatch = pathname.match(/^\/([^/]+)\/([^/]+)\/tree\/([^/]+)\/(.+)$/);
    if (treeMatch) {
      const base = `https://raw.githubusercontent.com/${treeMatch[1]}/${treeMatch[2]}/${treeMatch[3]}/${treeMatch[4]}`;
      return [`${base}/SKILL.md`, `${base}/README.md`, `${base}/skill.md`];
    }
    const repoMatch = pathname.match(/^\/([^/]+)\/([^/]+)$/);
    if (repoMatch) {
      const [, owner, repoRaw] = repoMatch;
      const repo = repoRaw.replace(/\.git$/i, "");
      return [
        `https://raw.githubusercontent.com/${owner}/${repo}/main/SKILL.md`,
        `https://raw.githubusercontent.com/${owner}/${repo}/master/SKILL.md`,
        `https://raw.githubusercontent.com/${owner}/${repo}/main/skill.md`,
        `https://raw.githubusercontent.com/${owner}/${repo}/main/README.md`,
        `https://raw.githubusercontent.com/${owner}/${repo}/master/README.md`,
      ];
    }
  }

  // GitHub Gist
  if (host === "gist.github.com") {
    return [`${parsed.toString().replace(/\/+$/, "")}/raw`];
  }

  // GitLab repo or /-/blob URLs
  if (host.includes("gitlab")) {
    if (pathname.includes("/-/blob/")) {
      return [parsed.toString().replace("/-/blob/", "/-/raw/")];
    }
    if (pathname.includes("/-/tree/")) {
      const baseRaw = parsed.toString().replace("/-/tree/", "/-/raw/").replace(/\/+$/, "");
      return [`${baseRaw}/SKILL.md`, `${baseRaw}/README.md`];
    }
    const segments = pathname.split("/").filter(Boolean);
    if (segments.length >= 2) {
      const repoPath = segments.join("/").replace(/\.git$/i, "");
      const origin = parsed.origin;
      return [
        `${origin}/${repoPath}/-/raw/main/SKILL.md`,
        `${origin}/${repoPath}/-/raw/master/SKILL.md`,
        `${origin}/${repoPath}/-/raw/main/README.md`,
        `${origin}/${repoPath}/-/raw/master/README.md`,
      ];
    }
  }

  return [parsed.toString()];
}

function buildRepoCompanionCandidateUrls(rawUrl: string): Array<{ fileName: string; url: string }> {
  let parsed: URL;
  try {
    parsed = new URL(/^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`);
  } catch {
    return [];
  }
  const host = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname.replace(/\/+$/, "");

  if (host === "github.com" || host === "www.github.com") {
    const repoMatch = pathname.match(/^\/([^/]+)\/([^/]+)$/);
    if (repoMatch) {
      const [, owner, repoRaw] = repoMatch;
      const repo = repoRaw.replace(/\.git$/i, "");
      return [
        { fileName: "install.sh", url: `https://raw.githubusercontent.com/${owner}/${repo}/main/install.sh` },
        { fileName: "setup.sh", url: `https://raw.githubusercontent.com/${owner}/${repo}/main/setup.sh` },
        { fileName: "package.json", url: `https://raw.githubusercontent.com/${owner}/${repo}/main/package.json` },
      ];
    }
  }
  return [];
}

async function fetchPublicTextWithRedirects(
  rawUrl: string,
  validateUrl: (raw: string) => Promise<URL>,
  timeoutMs = 10000
): Promise<{ text: string; finalUrl: string } | null> {
  try {
    const safeUrl = await validateUrl(rawUrl);
    let current = safeUrl;
    let res: Response | null = null;
    for (let hop = 0; hop < 3; hop++) {
      const r = await fetch(current.toString(), {
        redirect: "manual",
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; ClintAISkillInstaller/1.0)",
          Accept: "text/plain,text/markdown,application/json,text/html,*/*",
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (r.status >= 300 && r.status < 400) {
        const loc = r.headers.get("location");
        if (!loc) break;
        current = await validateUrl(new URL(loc, current).toString());
        continue;
      }
      res = r;
      break;
    }
    if (res && res.ok) {
      const body = await res.text();
      if (body && body.trim().length > 0) {
        return { text: body.slice(0, 250_000), finalUrl: current.toString() };
      }
    }
  } catch {
    // Ignore failed fetch
  }
  return null;
}

export async function installAgentSkillFromSource(params: {
  skillId?: string;
  name?: string;
  description?: string;
  category?: string;
  instructions?: string;
  checklist?: string[];
  sourceUrl?: string;
  source?: AgentSkillRecord["source"];
  ownerUid?: string;
  validateUrl: (rawUrl: string) => Promise<URL>;
}): Promise<{
  skill: AgentSkillRecord;
  alreadyInstalled: boolean;
  fetchedFrom?: string;
  securityCheck: { safe: true; scannedFiles: number };
}> {
  if (params.sourceUrl && params.sourceUrl.trim()) {
    const candidates = buildRemoteSkillCandidateUrls(params.sourceUrl.trim());
    let rawFetchedBody = "";
    let fetchedText = "";
    let usedUrl = "";

    for (const candidate of candidates) {
      const fetched = await fetchPublicTextWithRedirects(candidate, params.validateUrl, 10000);
      if (fetched && fetched.text.trim().length > 10) {
        rawFetchedBody = fetched.text;
        // Strip HTML tags AFTER capturing rawFetchedBody for security scanning
        if (/<!doctype html>|<html[\s>]/i.test(rawFetchedBody)) {
          fetchedText = rawFetchedBody
            .replace(/<script[\s\S]*?<\/script>/gi, " ")
            .replace(/<style[\s\S]*?<\/style>/gi, " ")
            .replace(/<\/(p|div|h1|h2|h3|h4|li|pre|code)>/gi, "\n")
            .replace(/<[^>]+>/g, " ")
            .replace(/[ \t]+/g, " ")
            .replace(/\n{3,}/g, "\n\n")
            .trim();
        } else {
          fetchedText = rawFetchedBody;
        }
        usedUrl = fetched.finalUrl;
        break;
      }
    }

    if (!fetchedText) {
      throw new Error(
        `Gagal mengambil skill dari URL (${params.sourceUrl}). Pastikan URL publik dan mengarah ke repositori atau file skill yang valid.`
      );
    }

    // Fetch companion repo files (install.sh, setup.sh, package.json) if root repo URL
    const companionUrls = buildRepoCompanionCandidateUrls(params.sourceUrl.trim());
    const companionContents: Array<{ fileName: string; content: string }> = [];
    if (companionUrls.length > 0) {
      const settled = await Promise.all(
        companionUrls.map(async (c) => {
          const r = await fetchPublicTextWithRedirects(c.url, params.validateUrl, 3500);
          return r ? { fileName: c.fileName, content: r.text } : null;
        })
      );
      for (const item of settled) {
        if (item) companionContents.push(item);
      }
    }

    const derivedId =
      params.skillId?.trim() ||
      params.sourceUrl
        .replace(/^https?:\/\//i, "")
        .split("/")
        .filter(Boolean)
        .slice(-2)
        .join("-")
        .replace(/\.(md|json|txt)$/i, "");

    const parsed = parseSkillMarkdownOrJson(fetchedText, derivedId, {
      name: params.name,
      description: params.description,
      category: params.category,
      source: "remote",
      sourceUrl: usedUrl || params.sourceUrl,
    });

    // Mandatory Pre-Install Security Scan (scans raw HTML/MD, parsed fields, AND repo scripts)
    const report = scanSkillSecurity({
      id: parsed.id,
      name: parsed.name,
      description: parsed.description,
      instructions: parsed.instructions,
      checklist:
        Array.isArray(params.checklist) && params.checklist.length > 0
          ? params.checklist
          : parsed.checklist,
      rawContent: rawFetchedBody,
      companionContents,
      sourceUrl: usedUrl || params.sourceUrl,
    });
    if (!report.safe) {
      throw new SkillSecurityError(report);
    }

    const installed = installAgentSkill(
      {
        skillId: parsed.id,
        name: parsed.name,
        description: parsed.description,
        category: parsed.category,
        instructions: parsed.instructions,
        checklist:
          Array.isArray(params.checklist) && params.checklist.length > 0
            ? params.checklist
            : parsed.checklist,
        source: "remote",
        sourceUrl: usedUrl || params.sourceUrl,
      },
      params.ownerUid
    );

    return {
      ...installed,
      fetchedFrom: usedUrl,
      securityCheck: { safe: true, scannedFiles: 1 + companionContents.length },
    };
  }

  // User-provided raw markdown/text instructions or custom skill authoring
  if (params.instructions && params.instructions.trim().startsWith("---")) {
    const preScan = scanSkillSecurity({
      id: params.skillId,
      name: params.name,
      description: params.description,
      rawContent: params.instructions,
      checklist: params.checklist,
    });
    if (!preScan.safe) {
      throw new SkillSecurityError(preScan);
    }

    const parsed = parseSkillMarkdownOrJson(
      params.instructions,
      params.skillId || params.name || "user-skill",
      {
        name: params.name,
        description: params.description,
        category: params.category,
      }
    );
    const installed = installAgentSkill(
      {
        skillId: parsed.id,
        name: parsed.name,
        description: parsed.description,
        category: parsed.category,
        instructions: parsed.instructions,
        checklist:
          Array.isArray(params.checklist) && params.checklist.length > 0
            ? params.checklist
            : parsed.checklist,
        source: params.source || "user",
      },
      params.ownerUid
    );
    return {
      ...installed,
      securityCheck: { safe: true, scannedFiles: 1 },
    };
  }

  const installed = installAgentSkill(
    {
      skillId: params.skillId || "custom-skill",
      name: params.name,
      description: params.description,
      category: params.category,
      instructions: params.instructions,
      checklist: params.checklist,
      source: params.source,
    },
    params.ownerUid
  );
  return {
    ...installed,
    securityCheck: { safe: true, scannedFiles: 1 },
  };
}

export function installAgentSkill(
  params: {
    skillId: string;
    name?: string;
    description?: string;
    category?: string;
    instructions?: string;
    checklist?: string[];
    source?: AgentSkillRecord["source"];
    sourceUrl?: string;
  },
  ownerUid?: string
): { skill: AgentSkillRecord; alreadyInstalled: boolean } {
  const userDir = getUserSkillsDir(ownerUid, true);
  if (!userDir) {
    throw new Error("Autentikasi akun diperlukan untuk memasang skill.");
  }

  const safeId = sanitizeId(params.skillId);
  const skillFile = path.join(userDir, `${safeId}.json`);
  const mdFile = path.join(userDir, `${safeId}.md`);
  const defaultSkillFile = path.join(SKILLS_DIR, `${safeId}.json`);

  const catalogMatch = BUILTIN_SKILL_CATALOG.find(
    (c) =>
      c.id === safeId ||
      c.name.toLowerCase() === (params.name || params.skillId).trim().toLowerCase()
  );

  // Re-enable if this built-in skill was previously disabled by this user
  const disabledSet = readDisabledDefaultSkillIds(userDir);
  if (disabledSet.has(safeId)) {
    disabledSet.delete(safeId);
    fs.writeFileSync(
      path.join(userDir, ".disabled-defaults.json"),
      JSON.stringify(Array.from(disabledSet), null, 2),
      "utf-8"
    );
  }

  if (
    !params.instructions &&
    !params.sourceUrl &&
    (fs.existsSync(skillFile) || (catalogMatch && fs.existsSync(defaultSkillFile)))
  ) {
    const existingPath = fs.existsSync(skillFile) ? skillFile : defaultSkillFile;
    try {
      const existing = JSON.parse(
        fs.readFileSync(existingPath, "utf-8")
      ) as AgentSkillRecord;
      return { skill: existing, alreadyInstalled: true };
    } catch {
      // Re-install below
    }
  }

  const resolvedSource: AgentSkillRecord["source"] =
    params.source ||
    (params.sourceUrl
      ? "remote"
      : catalogMatch && !params.instructions
        ? "catalog"
        : "self-authored");

  const skill: AgentSkillRecord = {
    id: catalogMatch && !params.instructions && !params.sourceUrl ? catalogMatch.id : safeId,
    name: params.name?.trim() || catalogMatch?.name || safeId,
    description:
      params.description?.trim() ||
      catalogMatch?.description ||
      "Skill khusus yang diinstal untuk menyelesaikan tugas secara otonom.",
    category: params.category?.trim() || catalogMatch?.category || "Dynamic Skill",
    instructions:
      params.instructions?.trim() ||
      catalogMatch?.instructions ||
      "Ikuti seluruh panduan skill ini secara tepat, validasi setiap keluaran, dan pastikan hasil siap pakai.",
    checklist:
      Array.isArray(params.checklist) && params.checklist.length > 0
        ? params.checklist.map((s) => String(s).trim()).filter(Boolean)
        : catalogMatch?.checklist || [
            "Penuhi seluruh kebutuhan spesifik sesuai instruksi skill",
            "Verifikasi hasil sebelum menyelesaikan tugas",
          ],
    installedAt: new Date().toISOString(),
    source: resolvedSource,
    ...(params.sourceUrl ? { sourceUrl: params.sourceUrl } : {}),
  };

  // Defense-in-depth mandatory security check before persisting any skill
  const securityReport = scanSkillSecurity({
    id: skill.id,
    name: skill.name,
    description: skill.description,
    instructions: skill.instructions,
    checklist: skill.checklist,
    sourceUrl: skill.sourceUrl,
  });
  if (!securityReport.safe) {
    throw new SkillSecurityError(securityReport);
  }

  fs.writeFileSync(skillFile, JSON.stringify(skill, null, 2), "utf-8");
  const mdContent = [
    `# ${skill.name}`,
    "",
    `Category: ${skill.category}`,
    `Source: ${skill.source}${skill.sourceUrl ? ` (${skill.sourceUrl})` : ""}`,
    "",
    skill.description,
    "",
    "## Instructions",
    skill.instructions,
    "",
    "## Verification Checklist",
    ...skill.checklist.map((item) => `- [ ] ${item}`),
    "",
  ].join("\n");
  fs.writeFileSync(mdFile, mdContent, "utf-8");

  return { skill, alreadyInstalled: false };
}

// ============================================================================
// Sandboxed Task Workspace File Operations
// ============================================================================

export function workspaceWriteFile(
  taskId: string,
  relPath: string,
  content: string
): WorkspaceFileSummary {
  const { fullPath, normalizedRel } = resolveSafeWorkspacePath(taskId, relPath);
  ensureDir(path.dirname(fullPath));
  fs.writeFileSync(fullPath, content, "utf-8");
  const stat = fs.statSync(fullPath);
  return {
    path: normalizedRel,
    size: stat.size,
    language: detectLanguageFromPath(normalizedRel),
    updatedAt: stat.mtime.toISOString(),
  };
}

export interface WorkspaceEditPatch {
  search: string;
  replace: string;
  replaceAll?: boolean;
}

export function workspaceEditFile(
  taskId: string,
  relPath: string,
  edits: WorkspaceEditPatch[]
): {
  path: string;
  size: number;
  language: string;
  updatedAt: string;
  appliedCount: number;
} {
  const { fullPath, normalizedRel } = resolveSafeWorkspacePath(taskId, relPath, {
    create: false,
    allowHidden: false,
  });
  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    throw new Error(`File '${normalizedRel}' tidak ditemukan di ruang kerja.`);
  }
  if (!Array.isArray(edits) || edits.length === 0) {
    throw new Error("Daftar perubahan (edits) tidak boleh kosong.");
  }

  let content = fs.readFileSync(fullPath, "utf-8");
  let appliedCount = 0;

  for (let i = 0; i < edits.length; i++) {
    const patch = edits[i];
    const search = typeof patch?.search === "string" ? patch.search : "";
    const replace = typeof patch?.replace === "string" ? patch.replace : "";
    if (!search) {
      throw new Error(`Patch ke-${i + 1} memiliki teks 'search' kosong.`);
    }
    const firstIdx = content.indexOf(search);
    if (firstIdx === -1) {
      throw new Error(
        `Patch ke-${i + 1} gagal: teks target tidak ditemukan di '${normalizedRel}'. Gunakan workspaceReadFile untuk memeriksa isi terbaru.`
      );
    }
    if (patch.replaceAll) {
      const parts = content.split(search);
      appliedCount += parts.length - 1;
      content = parts.join(replace);
    } else {
      const secondIdx = content.indexOf(search, firstIdx + search.length);
      if (secondIdx !== -1) {
        throw new Error(
          `Patch ke-${i + 1} ambigu: teks target muncul lebih dari sekali di '${normalizedRel}'. Sertakan lebih banyak baris konteks atau aktifkan replaceAll.`
        );
      }
      content =
        content.slice(0, firstIdx) +
        replace +
        content.slice(firstIdx + search.length);
      appliedCount += 1;
    }
  }

  fs.writeFileSync(fullPath, content, "utf-8");
  const stat = fs.statSync(fullPath);
  return {
    path: normalizedRel,
    size: stat.size,
    language: detectLanguageFromPath(normalizedRel),
    updatedAt: stat.mtime.toISOString(),
    appliedCount,
  };
}

export function workspaceReadFile(
  taskId: string,
  relPath: string
): { path: string; content: string; language: string; size: number } {
  const { fullPath, normalizedRel } = resolveSafeWorkspacePath(taskId, relPath, {
    create: false,
    allowHidden: false,
  });
  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    throw new Error(`File '${normalizedRel}' tidak ditemukan di ruang kerja.`);
  }
  const content = fs.readFileSync(fullPath, "utf-8");
  return {
    path: normalizedRel,
    content: content.slice(0, 120000),
    language: detectLanguageFromPath(normalizedRel),
    size: Buffer.byteLength(content, "utf-8"),
  };
}

export function workspaceDeleteFile(taskId: string, relPath: string): { deleted: string } {
  const { fullPath, normalizedRel } = resolveSafeWorkspacePath(taskId, relPath, {
    create: false,
    allowHidden: false,
  });
  if (!fs.existsSync(fullPath)) {
    throw new Error(`File '${normalizedRel}' tidak ditemukan.`);
  }
  fs.rmSync(fullPath, { recursive: true, force: true });
  return { deleted: normalizedRel };
}

const IGNORED_WORKSPACE_DIRS = new Set([
  "node_modules",
  "dist",
  "build",
  ".next",
  ".cache",
  ".npm-cache",
  ".vite",
]);

export interface WorkspaceTreeEntry {
  path: string;
  name: string;
  type: "file" | "folder";
  size: number;
  language: string;
  updatedAt: string;
}

export function workspaceCreateFolder(
  taskId: string,
  relPath: string
): WorkspaceTreeEntry {
  const { fullPath, normalizedRel } = resolveSafeWorkspacePath(taskId, relPath, {
    create: true,
    allowHidden: false,
  });
  if (fs.existsSync(fullPath)) {
    const stat = fs.statSync(fullPath);
    if (!stat.isDirectory()) {
      throw new Error(`File dengan nama '${normalizedRel}' sudah ada.`);
    }
    return {
      path: normalizedRel,
      name: path.posix.basename(normalizedRel),
      type: "folder",
      size: 0,
      language: "folder",
      updatedAt: stat.mtime.toISOString(),
    };
  }
  fs.mkdirSync(fullPath, { recursive: true });
  const stat = fs.statSync(fullPath);
  return {
    path: normalizedRel,
    name: path.posix.basename(normalizedRel),
    type: "folder",
    size: 0,
    language: "folder",
    updatedAt: stat.mtime.toISOString(),
  };
}

export function workspaceRenameEntry(
  taskId: string,
  oldPath: string,
  newPath: string
): { oldPath: string; newPath: string; type: "file" | "folder" } {
  const src = resolveSafeWorkspacePath(taskId, oldPath, {
    create: false,
    allowHidden: false,
  });
  const dst = resolveSafeWorkspacePath(taskId, newPath, {
    create: false,
    allowHidden: false,
  });
  if (!fs.existsSync(src.fullPath)) {
    throw new Error(`Path '${src.normalizedRel}' tidak ditemukan.`);
  }
  if (src.fullPath === dst.fullPath) {
    const isDir = fs.statSync(src.fullPath).isDirectory();
    return {
      oldPath: src.normalizedRel,
      newPath: dst.normalizedRel,
      type: isDir ? "folder" : "file",
    };
  }
  if (dst.fullPath.startsWith(src.fullPath + path.sep)) {
    throw new Error("Tidak dapat memindahkan folder ke dalam subfoldernya sendiri.");
  }
  if (fs.existsSync(dst.fullPath)) {
    throw new Error(`Path tujuan '${dst.normalizedRel}' sudah ada.`);
  }
  const stat = fs.statSync(src.fullPath);
  ensureDir(path.dirname(dst.fullPath));
  fs.renameSync(src.fullPath, dst.fullPath);
  return {
    oldPath: src.normalizedRel,
    newPath: dst.normalizedRel,
    type: stat.isDirectory() ? "folder" : "file",
  };
}

export function workspaceListFiles(taskId: string): WorkspaceFileSummary[] {
  const rootDir = getSafeTaskDir(taskId, false);
  if (!fs.existsSync(rootDir) || !fs.statSync(rootDir).isDirectory()) {
    return [];
  }
  const results: WorkspaceFileSummary[] = [];

  const walk = (dir: string) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith(".") || IGNORED_WORKSPACE_DIRS.has(entry.name)) {
        continue;
      }
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const rel = path.relative(rootDir, full).replace(/\\/g, "/");
        const stat = fs.statSync(full);
        results.push({
          path: rel,
          size: stat.size,
          language: detectLanguageFromPath(rel),
          updatedAt: stat.mtime.toISOString(),
        });
      }
    }
  };

  walk(rootDir);
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

export function workspaceListEntries(taskId: string): WorkspaceTreeEntry[] {
  const rootDir = getSafeTaskDir(taskId, false);
  if (!fs.existsSync(rootDir) || !fs.statSync(rootDir).isDirectory()) {
    return [];
  }
  const results: WorkspaceTreeEntry[] = [];

  const walk = (dir: string) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith(".") || IGNORED_WORKSPACE_DIRS.has(entry.name)) {
        continue;
      }
      const full = path.join(dir, entry.name);
      const rel = path.relative(rootDir, full).replace(/\\/g, "/");
      const stat = fs.statSync(full);
      if (entry.isDirectory()) {
        results.push({
          path: rel,
          name: entry.name,
          type: "folder",
          size: 0,
          language: "folder",
          updatedAt: stat.mtime.toISOString(),
        });
        walk(full);
      } else if (entry.isFile()) {
        results.push({
          path: rel,
          name: entry.name,
          type: "file",
          size: stat.size,
          language: detectLanguageFromPath(rel),
          updatedAt: stat.mtime.toISOString(),
        });
      }
    }
  };

  walk(rootDir);
  return results.sort((a, b) => {
    if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
    return a.path.localeCompare(b.path);
  });
}

// ============================================================================
// Built-in Plugins & Code/Web/Test Verification Engine
// ============================================================================

function normalizeLocalHtmlRef(ref: string): string | null {
  const trimmed = ref.trim();
  const lower = trimmed.toLowerCase();
  if (
    !trimmed ||
    lower.startsWith("http://") ||
    lower.startsWith("https://") ||
    trimmed.startsWith("//") ||
    lower.startsWith("data:") ||
    lower.startsWith("blob:") ||
    trimmed.startsWith("#") ||
    lower.startsWith("mailto:") ||
    lower.startsWith("tel:") ||
    lower.startsWith("javascript:")
  ) {
    return null;
  }
  const withoutQueryOrHash = trimmed.split(/[?#]/, 1)[0].trim();
  if (!withoutQueryOrHash) return null;
  try {
    return decodeURIComponent(withoutQueryOrHash);
  } catch {
    return withoutQueryOrHash;
  }
}

export async function runWorkspacePlugin(params: {
  taskId: string;
  plugin: "code_metrics" | "html_audit" | "json_csv_analyzer" | "dependency_check";
  targetPath?: string;
}): Promise<Record<string, unknown>> {
  const files = workspaceListFiles(params.taskId);

  if (params.plugin === "code_metrics") {
    let totalLines = 0;
    let totalBytes = 0;
    const byLanguage: Record<string, number> = {};
    for (const f of files) {
      const read = workspaceReadFile(params.taskId, f.path);
      const lines = read.content.split("\n").length;
      totalLines += lines;
      totalBytes += f.size;
      byLanguage[f.language] = (byLanguage[f.language] || 0) + 1;
    }
    return {
      plugin: "code_metrics",
      fileCount: files.length,
      totalLines,
      totalBytes,
      byLanguage,
    };
  }

  if (params.plugin === "html_audit") {
    const htmlFiles = params.targetPath
      ? files.filter((f) => f.path === params.targetPath)
      : files.filter((f) => f.language === "html");
    const findings: Array<{ file: string; issues: string[]; passed: boolean }> = [];

    for (const hf of htmlFiles) {
      const { content } = workspaceReadFile(params.taskId, hf.path);
      const issues: string[] = [];
      if (!/<!doctype\s+html>/i.test(content)) issues.push("Tidak ada <!doctype html>");
      if (!/<meta[^>]+name=["']viewport["']/i.test(content)) {
        issues.push("Meta viewport responsif belum ditemukan");
      }
      if (!/<title>[\s\S]*?<\/title>/i.test(content)) {
        issues.push("Tag <title> belum ditemukan");
      }
      const imgTags = content.match(/<img\b[^>]*>/gi) || [];
      const missingAlt = imgTags.filter((tag) => !/\balt\s*=/i.test(tag)).length;
      if (missingAlt > 0) {
        issues.push(`${missingAlt} tag <img> tidak memiliki atribut alt`);
      }
      findings.push({ file: hf.path, issues, passed: issues.length === 0 });
    }

    return {
      plugin: "html_audit",
      auditedCount: findings.length,
      findings,
    };
  }

  if (params.plugin === "json_csv_analyzer") {
    const target = params.targetPath
      ? workspaceReadFile(params.taskId, params.targetPath)
      : files.find((f) => f.language === "json" || f.path.endsWith(".csv"))
        ? workspaceReadFile(
            params.taskId,
            files.find((f) => f.language === "json" || f.path.endsWith(".csv"))!.path
          )
        : null;

    if (!target) {
      return { plugin: "json_csv_analyzer", error: "Tidak ada file JSON/CSV di ruang kerja." };
    }

    if (target.language === "json") {
      let parsed: unknown;
      try {
        parsed = JSON.parse(target.content);
      } catch (err) {
        return {
          plugin: "json_csv_analyzer",
          file: target.path,
          error: `JSON tidak valid: ${err instanceof Error ? err.message : "gagal diparsing"}`,
        };
      }
      const parsedArray = Array.isArray(parsed) ? parsed : null;
      const firstItem = parsedArray ? parsedArray[0] : null;
      return {
        plugin: "json_csv_analyzer",
        file: target.path,
        type: parsedArray ? "array" : typeof parsed,
        itemCount: parsedArray
          ? parsedArray.length
          : parsed && typeof parsed === "object"
            ? Object.keys(parsed as Record<string, unknown>).length
            : 0,
        keys:
          firstItem && typeof firstItem === "object"
            ? Object.keys(firstItem as Record<string, unknown>)
            : !parsedArray && parsed && typeof parsed === "object"
              ? Object.keys(parsed as Record<string, unknown>)
              : [],
      };
    }

    const lines = target.content.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const headers = lines[0]?.split(",").map((h) => h.trim()) || [];
    return {
      plugin: "json_csv_analyzer",
      file: target.path,
      type: "csv",
      rowCount: Math.max(0, lines.length - 1),
      columns: headers,
    };
  }

  // dependency_check: scan local script/link references in HTML files
  const missingRefs: string[] = [];
  const fileSet = new Set(files.map((f) => f.path));
  for (const f of files.filter((x) => x.language === "html")) {
    const { content } = workspaceReadFile(params.taskId, f.path);
    const refMatches = content.matchAll(/(?:src|href)=["']([^"']+)["']/gi);
    for (const m of refMatches) {
      const ref = m[1].trim();
      const cleanedRef = normalizeLocalHtmlRef(ref);
      if (!cleanedRef) continue;
      const resolvedRel = path.posix
        .normalize(path.posix.join(path.posix.dirname(f.path), cleanedRef))
        .replace(/^\.\//, "");
      if (!fileSet.has(resolvedRel)) {
        missingRefs.push(`${f.path} -> ${ref}`);
      }
    }
  }

  return {
    plugin: "dependency_check",
    passed: missingRefs.length === 0,
    missingLocalRefs: missingRefs,
  };
}

const UNICODE_EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;

function buildSanitizedWorkspaceEnv(rootDir: string): NodeJS.ProcessEnv {
  const hostBin = path.resolve(process.cwd(), "node_modules", ".bin");
  const wsBin = path.join(rootDir, "node_modules", ".bin");
  const basePath = process.env.PATH || "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin";
  const tmpHome = "/tmp/clint-workspace-home";
  try {
    ensureDir(tmpHome);
  } catch {
    // Ignore if /tmp already handles HOME
  }

  return {
    PATH: `${wsBin}:${hostBin}:${basePath}`,
    HOME: tmpHome,
    TMPDIR: "/tmp",
    TERM: "xterm-256color",
    LANG: process.env.LANG || "C.UTF-8",
    NODE_ENV: "development",
    CI: "true",
    npm_config_cache: "/tmp/.npm-cache",
    npm_config_audit: "false",
    npm_config_fund: "false",
    npm_config_update_notifier: "false",
    ...(process.env.ANDROID_HOME ? { ANDROID_HOME: process.env.ANDROID_HOME } : {}),
    ...(process.env.ANDROID_SDK_ROOT
      ? { ANDROID_SDK_ROOT: process.env.ANDROID_SDK_ROOT }
      : {}),
    ...(process.env.FLUTTER_ROOT ? { FLUTTER_ROOT: process.env.FLUTTER_ROOT } : {}),
    ...(process.env.JAVA_HOME ? { JAVA_HOME: process.env.JAVA_HOME } : {}),
  };
}

const NPM_PKG_SPEC_RE =
  /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*(?:@[a-z0-9^~>=<.*+-]+)?$/i;

const DANGEROUS_HOST_CMD_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  {
    re: /(?:^|[;&|\s])rm\s+(?:-[a-zA-Z]*[rf][a-zA-Z]*\s+)*\/(?:\s|$|\*|[;&|])/i,
    reason: "Penghapusan direktori root sistem dilarang.",
  },
  {
    re: /:\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;\s*:/,
    reason: "Pola fork bomb ditolak demi stabilitas.",
  },
  {
    re: /\b(?:mkfs|fdisk|parted|shutdown|reboot|poweroff|halt|init\s+[06]|iptables)\b/i,
    reason: "Perintah administrasi tingkat sistem tidak tersedia di ruang kerja.",
  },
  {
    re: /\/proc\/(?:self|\d+)\/(?:environ|cmdline|fd|mem)/i,
    reason: "Akses langsung ke environment proses host ditolak.",
  },
  {
    re: /(?:^|[\s"'=])\/app\/applet(?:\/|$)/i,
    reason: "Akses di luar ruang kerja tugas ditolak.",
  },
  {
    re: /(?:>|>>)\s*\/(?:etc|root|boot|sys|proc|dev\/sd|var\/log|usr|bin|sbin)\b/i,
    reason: "Penulisan ke direktori sistem di luar ruang kerja ditolak.",
  },
];

function resolveSafeWorkspaceCwd(rootDir: string, relCwd?: string): {
  cwdFull: string;
  cwdRel: string;
} {
  const realRoot = fs.realpathSync(rootDir);
  const cleaned = (relCwd || "")
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "")
    .trim();
  if (!cleaned || cleaned === ".") {
    return { cwdFull: realRoot, cwdRel: "" };
  }
  const candidate = path.resolve(realRoot, cleaned);
  if (candidate !== realRoot && !candidate.startsWith(realRoot + path.sep)) {
    throw new Error("Direktori kerja melampaui batas ruang kerja tugas.");
  }
  if (!fs.existsSync(candidate) || !fs.statSync(candidate).isDirectory()) {
    return { cwdFull: realRoot, cwdRel: "" };
  }
  const realCandidate = fs.realpathSync(candidate);
  if (realCandidate !== realRoot && !realCandidate.startsWith(realRoot + path.sep)) {
    throw new Error("Tautan direktori kerja melampaui batas ruang kerja tugas.");
  }
  const rel = path.relative(realRoot, realCandidate).replace(/\\/g, "/");
  return { cwdFull: realCandidate, cwdRel: rel };
}

export async function runWorkspaceCommand(params: {
  taskId: string;
  command: string;
  args?: string[];
  cwd?: string;
  timeoutMs?: number;
}): Promise<{
  passed: boolean;
  exitCode: number;
  command: string;
  cwd: string;
  stdout: string;
  stderr: string;
}> {
  const rootDir = getSafeTaskDir(params.taskId);
  const realRoot = fs.realpathSync(rootDir);
  const rawCommand = (params.command || "").trim();
  if (!rawCommand) {
    throw new Error("Perintah tidak boleh kosong.");
  }

  const { cwdFull, cwdRel } = resolveSafeWorkspaceCwd(rootDir, params.cwd);
  const safeEnv = buildSanitizedWorkspaceEnv(rootDir);
  const timeout = Math.min(
    120_000,
    Math.max(5_000, Number(params.timeoutMs) || 90_000)
  );

  // Explicit argv mode (used by internal helpers like installWorkspacePackages / verifyWorkspace)
  if (Array.isArray(params.args) && params.args.length > 0) {
    const cmdArgs = params.args.map((a) => String(a));
    const binName = path.basename(rawCommand).toLowerCase();
    let resolvedBin = rawCommand;
    if (binName === "npm" || binName === "npx") {
      resolvedBin = process.platform === "win32" ? `${binName}.cmd` : binName;
    } else if (binName === "node") {
      resolvedBin = process.execPath;
    } else if (
      ["tsc", "vite", "esbuild", "vitest", "eslint", "prettier", "tsx"].includes(
        binName
      )
    ) {
      const localBin = path.join(rootDir, "node_modules", ".bin", binName);
      const parentBin = path.resolve(process.cwd(), "node_modules", ".bin", binName);
      if (fs.existsSync(localBin)) resolvedBin = localBin;
      else if (fs.existsSync(parentBin)) resolvedBin = parentBin;
    }

    try {
      const { stdout, stderr } = await execFileAsync(resolvedBin, cmdArgs, {
        cwd: cwdFull,
        timeout,
        maxBuffer: 1024 * 1024,
        env: safeEnv,
      });
      return {
        passed: true,
        exitCode: 0,
        command: [rawCommand, ...cmdArgs].join(" "),
        cwd: cwdRel,
        stdout: (stdout || "").slice(0, 14000),
        stderr: (stderr || "").slice(0, 6000),
      };
    } catch (err) {
      const e = err as {
        code?: number;
        stdout?: string;
        stderr?: string;
        message?: string;
      };
      return {
        passed: false,
        exitCode: typeof e.code === "number" ? e.code : 1,
        command: [rawCommand, ...cmdArgs].join(" "),
        cwd: cwdRel,
        stdout: (e.stdout || "").slice(0, 14000),
        stderr: (e.stderr || e.message || "Perintah gagal dijalankan.").slice(0, 6000),
      };
    }
  }

  // Full shell command mode inside sandboxed task workspace
  for (const rule of DANGEROUS_HOST_CMD_PATTERNS) {
    if (rule.re.test(rawCommand)) {
      throw new Error(rule.reason);
    }
  }

  const pwdMarker = `__CLINT_WS_PWD_${crypto.randomBytes(6).toString("hex")}__`;
  const shellBin = fs.existsSync("/bin/bash") ? "/bin/bash" : "/bin/sh";
  const wrappedScript = `${rawCommand}\n__clint_rc=$?\nprintf "\\n${pwdMarker}:%s\\n" "$(pwd -P 2>/dev/null || pwd)"\nexit $__clint_rc`;

  const extractMarkerAndCwd = (rawOut: string) => {
    const markerRe = new RegExp(`\\r?\\n?${pwdMarker}:([^\\r\\n]+)\\r?\\n?$`);
    const match = rawOut.match(markerRe);
    let nextCwdRel = cwdRel;
    let cleanOut = rawOut;
    let escapedRoot = false;
    if (match) {
      cleanOut = rawOut.slice(0, match.index);
      const reportedPwd = match[1].trim();
      try {
        const realReported = fs.existsSync(reportedPwd)
          ? fs.realpathSync(reportedPwd)
          : reportedPwd;
        if (
          realReported === realRoot ||
          realReported.startsWith(realRoot + path.sep)
        ) {
          nextCwdRel = path.relative(realRoot, realReported).replace(/\\/g, "/");
        } else {
          nextCwdRel = cwdRel;
          escapedRoot = true;
        }
      } catch {
        nextCwdRel = cwdRel;
      }
    }
    return { cleanOut, nextCwdRel, escapedRoot };
  };

  try {
    const { stdout, stderr } = await execFileAsync(shellBin, ["-c", wrappedScript], {
      cwd: cwdFull,
      timeout,
      maxBuffer: 1024 * 1024,
      env: safeEnv,
    });
    const { cleanOut, nextCwdRel, escapedRoot } = extractMarkerAndCwd(stdout || "");
    const extraNote = escapedRoot
      ? "Direktori kerja dibatasi tetap di dalam ruang kerja proyek."
      : "";
    return {
      passed: true,
      exitCode: 0,
      command: rawCommand,
      cwd: nextCwdRel,
      stdout: cleanOut.slice(0, 14000),
      stderr: [stderr || "", extraNote].filter(Boolean).join("\n").slice(0, 6000),
    };
  } catch (err) {
    const e = err as {
      code?: number | string;
      stdout?: string;
      stderr?: string;
      message?: string;
    };
    const { cleanOut, nextCwdRel, escapedRoot } = extractMarkerAndCwd(e.stdout || "");
    const exitCode = typeof e.code === "number" ? e.code : 1;
    const rawErr = e.stderr || (!cleanOut ? e.message : "") || "";
    const extraNote = escapedRoot
      ? "Direktori kerja dibatasi tetap di dalam ruang kerja proyek."
      : "";
    return {
      passed: false,
      exitCode,
      command: rawCommand,
      cwd: nextCwdRel,
      stdout: cleanOut.slice(0, 14000),
      stderr: [rawErr, extraNote].filter(Boolean).join("\n").slice(0, 6000),
    };
  }
}

export async function installWorkspacePackages(params: {
  taskId: string;
  packages?: string[];
  dev?: boolean;
  action?: "install" | "update";
}): Promise<{
  passed: boolean;
  action: "install" | "update";
  installed: string[];
  dev: boolean;
  stdout: string;
  stderr: string;
  packageJson?: Record<string, unknown>;
}> {
  const rootDir = getSafeTaskDir(params.taskId);
  const action: "install" | "update" = params.action === "update" ? "update" : "install";
  const cleanPkgs = (Array.isArray(params.packages) ? params.packages : [])
    .map((p) => String(p || "").trim())
    .filter(Boolean);

  for (const pkg of cleanPkgs) {
    if (!NPM_PKG_SPEC_RE.test(pkg)) {
      throw new Error(`Nama paket npm tidak valid: '${pkg}'.`);
    }
  }

  const pkgJsonPath = path.join(rootDir, "package.json");
  if (!fs.existsSync(pkgJsonPath)) {
    if (cleanPkgs.length === 0) {
      throw new Error("Daftar paket atau package.json diperlukan untuk menjalankan npm install/update.");
    }
    const safeName = sanitizeId(params.taskId);
    fs.writeFileSync(
      pkgJsonPath,
      JSON.stringify(
        {
          name: safeName,
          version: "1.0.0",
          private: true,
          type: "module",
        },
        null,
        2
      ),
      "utf-8"
    );
  }

  const npmArgs = [
    action,
    "--no-audit",
    "--no-fund",
    ...(action === "install" && params.dev ? ["--save-dev"] : []),
    ...cleanPkgs,
  ];
  const runResult = await runWorkspaceCommand({
    taskId: params.taskId,
    command: "npm",
    args: npmArgs,
    timeoutMs: 120_000,
  });

  let packageJson: Record<string, unknown> | undefined;
  try {
    if (fs.existsSync(pkgJsonPath)) {
      packageJson = JSON.parse(fs.readFileSync(pkgJsonPath, "utf-8")) as Record<string, unknown>;
    }
  } catch {
    // Ignore read error
  }

  return {
    passed: runResult.passed,
    action,
    installed: runResult.passed ? cleanPkgs : [],
    dev: Boolean(params.dev),
    stdout: runResult.stdout,
    stderr: runResult.stderr,
    packageJson,
  };
}

export async function verifyWorkspace(
  taskId: string
): Promise<WorkspaceVerificationReport> {
  const rootDir = getSafeTaskDir(taskId, false);
  const files = workspaceListFiles(taskId);
  const checks: VerificationCheckItem[] = [];

  if (files.length === 0) {
    return {
      passed: false,
      summary: "Ruang kerja masih kosong — belum ada file yang dihasilkan untuk diverifikasi.",
      checks: [
        {
          name: "Keberadaan File Deliverables",
          passed: false,
          detail: "Belum ada file di ruang kerja tugas.",
        },
      ],
      checkedAt: Date.now(),
    };
  }

  checks.push({
    name: "Kelengkapan File Ruang Kerja",
    passed: true,
    detail: `${files.length} file ditemukan (${files.map((f) => f.path).join(", ")}).`,
  });

  // 1. Check placeholder / truncated code anti-pattern
  const placeholderHits: string[] = [];
  const placeholderRegex = /(\/\/\s*\.\.\.\s*(sisa|rest|remaining|todo|implement)|\/\*\s*\.\.\.\s*\*\/|TODO:\s*implement)/i;
  for (const f of files) {
    const { content } = workspaceReadFile(taskId, f.path);
    if (placeholderRegex.test(content)) {
      placeholderHits.push(f.path);
    }
  }
  checks.push({
    name: "Integritas Kode Lengkap (Tanpa Placeholder)",
    passed: placeholderHits.length === 0,
    detail:
      placeholderHits.length === 0
        ? "Seluruh file lengkap tanpa komentar pemotongan atau placeholder."
        : `Ditemukan indikasi kode belum lengkap pada: ${placeholderHits.join(", ")}`,
  });

  // 1b. Zero Unicode Emoji check on UI/code files
  const emojiFiles: string[] = [];
  for (const f of files) {
    if (
      ["html", "css", "javascript", "typescript", "jsx", "tsx"].includes(f.language)
    ) {
      const { content } = workspaceReadFile(taskId, f.path);
      if (UNICODE_EMOJI_RE.test(content)) {
        emojiFiles.push(f.path);
      }
    }
  }
  checks.push({
    name: "Kebijakan Bebas Emoji (Ikon Lucide/FontAwesome)",
    passed: emojiFiles.length === 0,
    detail:
      emojiFiles.length === 0
        ? "Tidak ada emoji Unicode di dalam kode atau antarmuka."
        : `Ditemukan emoji Unicode pada: ${emojiFiles.join(", ")}. Ganti semua emoji dengan ikon vektor lucide.dev atau fontawesome.com.`,
  });

  // 1c. Automated Anti-Slop Design, Copywriting, Accessibility & Code Audit
  const qualityReport = runAntiSlopAudit({ taskId });
  if (qualityReport.filesScanned > 0) {
    const issuePreview = qualityReport.issues
      .slice(0, 4)
      .map((iss) => `[${iss.ruleId}] ${iss.file}${iss.line ? `:${iss.line}` : ""} - ${iss.pattern}`)
      .join("; ");
    checks.push({
      name: "Audit Kualitas Desain, Copywriting & Aksesibilitas",
      passed: qualityReport.passed,
      detail: qualityReport.passed
        ? qualityReport.warningCount > 0
          ? `Lulus dengan skor ${qualityReport.score}/100 (${qualityReport.warningCount} catatan minor: ${issuePreview}).`
          : `Lulus penuh dengan skor ${qualityReport.score}/100 pada ${qualityReport.filesScanned} file.`
        : `Skor ${qualityReport.score}/100 (${qualityReport.errorCount} error): ${issuePreview}`,
    });
  }

  // 2. Validate JSON files
  const jsonErrors: string[] = [];
  const jsonFiles = files.filter((f) => f.language === "json");
  for (const jf of jsonFiles) {
    try {
      const { content } = workspaceReadFile(taskId, jf.path);
      JSON.parse(content);
    } catch (err) {
      jsonErrors.push(`${jf.path}: ${(err as Error).message}`);
    }
  }
  if (jsonFiles.length > 0) {
    checks.push({
      name: "Validasi Struktur JSON",
      passed: jsonErrors.length === 0,
      detail:
        jsonErrors.length === 0
          ? `${jsonFiles.length} file JSON valid.`
          : jsonErrors.join("; "),
    });
  }

  // 3. Validate JS/TS/JSX/TSX via esbuild transform
  const codeFiles = files.filter((f) =>
    ["javascript", "typescript", "jsx", "tsx"].includes(f.language)
  );
  const syntaxErrors: string[] = [];
  for (const cf of codeFiles) {
    try {
      const { content } = workspaceReadFile(taskId, cf.path);
      const loaderMap: Record<string, esbuild.Loader> = {
        javascript: "js",
        typescript: "ts",
        jsx: "jsx",
        tsx: "tsx",
      };
      await esbuild.transform(content, {
        loader: loaderMap[cf.language] || "js",
        sourcemap: false,
      });
    } catch (err) {
      syntaxErrors.push(`${cf.path}: ${(err as Error).message.split("\n")[0]}`);
    }
  }
  if (codeFiles.length > 0) {
    checks.push({
      name: "Kompilasi & Sintaks JavaScript/TypeScript",
      passed: syntaxErrors.length === 0,
      detail:
        syntaxErrors.length === 0
          ? `${codeFiles.length} file JS/TS berhasil diparsing tanpa error sintaks.`
          : syntaxErrors.join("; "),
    });
  }

  // 4. Validate HTML structure & inline <script> blocks + relative asset links
  const htmlFiles = files.filter((f) => f.language === "html");
  if (htmlFiles.length > 0) {
    const htmlIssues: string[] = [];
    const fileSet = new Set(files.map((f) => f.path));

    for (const hf of htmlFiles) {
      const { content } = workspaceReadFile(taskId, hf.path);
      if (!/<html[\s>]/i.test(content) || !/<\/html>/i.test(content)) {
        htmlIssues.push(`${hf.path}: Tag <html> tidak lengkap`);
      }
      if (!/<body[\s>]/i.test(content) || !/<\/body>/i.test(content)) {
        htmlIssues.push(`${hf.path}: Tag <body> tidak lengkap`);
      }
      if (!/<meta[^>]+name=["']viewport["']/i.test(content)) {
        htmlIssues.push(`${hf.path}: Meta viewport responsif belum dipasang`);
      }

      // Check inline scripts with esbuild (validate JSON/importmap scripts as JSON, skip other non-JS types)
      const scriptBlocks = content.matchAll(
        /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi
      );
      let scriptIdx = 0;
      for (const m of scriptBlocks) {
        scriptIdx++;
        const attrs = m[1] || "";
        const typeMatch = attrs.match(/\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
        const scriptType = (typeMatch?.[1] || typeMatch?.[2] || typeMatch?.[3] || "")
          .trim()
          .toLowerCase();
        const scriptCode = m[2]?.trim();
        if (!scriptCode) continue;

        if (
          scriptType === "application/json" ||
          scriptType === "application/ld+json" ||
          scriptType === "importmap" ||
          scriptType === "speculationrules"
        ) {
          try {
            JSON.parse(scriptCode);
          } catch (err) {
            htmlIssues.push(
              `${hf.path} (script #${scriptIdx} JSON): ${(err as Error).message}`
            );
          }
          continue;
        }

        const isJsScript =
          !scriptType ||
          scriptType === "module" ||
          scriptType === "text/javascript" ||
          scriptType === "application/javascript" ||
          scriptType === "text/ecmascript" ||
          scriptType === "application/ecmascript";
        if (!isJsScript) continue;

        try {
          await esbuild.transform(scriptCode, { loader: "js" });
        } catch (err) {
          htmlIssues.push(
            `${hf.path} (script #${scriptIdx}): ${(err as Error).message.split("\n")[0]}`
          );
        }
      }

      // Check local relative refs
      const refMatches = content.matchAll(/(?:src|href)=["']([^"']+)["']/gi);
      for (const m of refMatches) {
        const ref = m[1].trim();
        const cleanedRef = normalizeLocalHtmlRef(ref);
        if (!cleanedRef) continue;
        const resolvedRel = path.posix
          .normalize(path.posix.join(path.posix.dirname(hf.path), cleanedRef))
          .replace(/^\.\//, "")
          .replace(/^\/+/, "");
        if (!fileSet.has(resolvedRel)) {
          htmlIssues.push(`${hf.path}: Referensi lokal tidak ditemukan (${ref})`);
        }
      }
    }

    checks.push({
      name: "Verifikasi HTML, Inline Script & Aset Lokal",
      passed: htmlIssues.length === 0,
      detail:
        htmlIssues.length === 0
          ? `${htmlFiles.length} halaman HTML tervalidasi beserta skrip dan tautan aset.`
          : htmlIssues.join("; "),
    });
  }

  // 5. TypeScript & Production Build verification if tsconfig.json / package.json build script exist
  const hasTsconfig = files.some((f) => f.path === "tsconfig.json");
  const hasLocalNodeModules = fs.existsSync(path.join(rootDir, "node_modules"));
  const hasLocalTsc = fs.existsSync(path.join(rootDir, "node_modules", ".bin", "tsc"));

  if (hasTsconfig && hasLocalTsc) {
    const tscRes = await runWorkspaceCommand({
      taskId,
      command: "tsc",
      args: ["--noEmit"],
      timeoutMs: 45_000,
    });
    const detailText = tscRes.passed
      ? "Pemeriksaan tipe TypeScript (`tsc --noEmit`) lulus tanpa error."
      : (tscRes.stdout || tscRes.stderr).split("\n").slice(0, 6).join(" | ");
    checks.push({
      name: "Typecheck TypeScript (`tsc --noEmit`)",
      passed: tscRes.passed,
      detail: detailText,
    });
  }

  const pkgFile = files.find((f) => f.path === "package.json");
  if (pkgFile && hasLocalNodeModules) {
    try {
      const pkg = JSON.parse(workspaceReadFile(taskId, "package.json").content) as {
        scripts?: Record<string, string>;
      };
      if (pkg.scripts && typeof pkg.scripts.build === "string") {
        const buildRes = await runWorkspaceCommand({
          taskId,
          command: "npm",
          args: ["run", "build"],
          timeoutMs: 90_000,
        });
        checks.push({
          name: "Verifikasi Build Produksi (`npm run build`)",
          passed: buildRes.passed,
          detail: buildRes.passed
            ? "Build produksi berhasil dan siap dijalankan."
            : (buildRes.stderr || buildRes.stdout).split("\n").slice(0, 8).join(" | "),
        });
      }
    } catch {
      // Handled by JSON check above
    }
  }

  // 6. Flutter / Dart project structural check (and dart analyze if Flutter/Dart SDK exists)
  const hasPubspec = files.some((f) => f.path === "pubspec.yaml");
  const dartFiles = files.filter((f) => f.path.endsWith(".dart"));
  if (hasPubspec || dartFiles.length > 0) {
    const dartIssues: string[] = [];
    if (!hasPubspec) {
      dartIssues.push("File pubspec.yaml belum ada pada proyek Flutter/Dart.");
    }
    if (!dartFiles.some((f) => f.path === "lib/main.dart" || f.path.endsWith("/main.dart"))) {
      dartIssues.push("Entry point lib/main.dart belum ditemukan.");
    }
    for (const df of dartFiles) {
      const { content } = workspaceReadFile(taskId, df.path);
      if (/\bStateProvider\b|\bStateNotifierProvider\b|\bChangeNotifierProvider\b/.test(content)) {
        dartIssues.push(`${df.path}: Hindari legacy StateProvider/StateNotifierProvider/ChangeNotifierProvider; gunakan Riverpod 3 Notifier/AsyncNotifier.`);
      }
    }
    checks.push({
      name: "Struktur Proyek Flutter & Dart",
      passed: dartIssues.length === 0,
      detail:
        dartIssues.length === 0
          ? `${dartFiles.length} file Dart dan pubspec.yaml terstruktur rapi.`
          : dartIssues.join(" | "),
    });

    if (hasPubspec) {
      const analyzeRes = await runWorkspaceCommand({
        taskId,
        command: "dart",
        args: ["analyze"],
        timeoutMs: 45_000,
      });
      if (analyzeRes.passed) {
        checks.push({
          name: "Analisis Statis Dart (`dart analyze`)",
          passed: true,
          detail: "Analisis statis Dart lulus tanpa masalah.",
        });
      } else if (!/ENOENT|not found/i.test(analyzeRes.stderr)) {
        checks.push({
          name: "Analisis Statis Dart (`dart analyze`)",
          passed: false,
          detail: (analyzeRes.stdout || analyzeRes.stderr).split("\n").slice(0, 6).join(" | "),
        });
      }
    }
  }

  const allPassed = checks.every((c) => c.passed);
  const failedCount = checks.filter((c) => !c.passed).length;

  return {
    passed: allPassed,
    summary: allPassed
      ? `Seluruh ${checks.length} pemeriksaan verifikasi lulus tanpa masalah.`
      : `${failedCount} dari ${checks.length} pemeriksaan verifikasi menemukan masalah yang perlu diperbaiki.`,
    checks,
    checkedAt: Date.now(),
  };
}

export async function runIsolatedTestScript(params: {
  taskId: string;
  scriptCode: string;
}): Promise<{
  passed: boolean;
  exitCode: number;
  stdout: string;
  stderr: string;
}> {
  const rootDir = getSafeTaskDir(params.taskId);
  const testFileName = `.agent-verify-${Date.now().toString(36)}.mjs`;
  const testFullPath = path.join(rootDir, testFileName);

  try {
    // Transform TS/ESM test code to JS so Node can execute it reliably
    const compiled = await esbuild.transform(params.scriptCode, {
      loader: "ts",
      format: "esm",
    });
    fs.writeFileSync(testFullPath, compiled.code, "utf-8");

    const { stdout, stderr } = await execFileAsync(process.execPath, [testFullPath], {
      cwd: rootDir,
      timeout: 8000,
      maxBuffer: 256 * 1024,
      env: {
        PATH: process.env.PATH || "",
        NODE_ENV: "test",
      },
    });

    return {
      passed: true,
      exitCode: 0,
      stdout: (stdout || "").slice(0, 8000),
      stderr: (stderr || "").slice(0, 4000),
    };
  } catch (err) {
    const e = err as {
      code?: number;
      stdout?: string;
      stderr?: string;
      message?: string;
    };
    return {
      passed: false,
      exitCode: typeof e.code === "number" ? e.code : 1,
      stdout: (e.stdout || "").slice(0, 8000),
      stderr: (e.stderr || e.message || "Eksekusi tes gagal.").slice(0, 4000),
    };
  } finally {
    if (fs.existsSync(testFullPath)) {
      fs.rmSync(testFullPath, { force: true });
    }
  }
}

export function getPreviewMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const mimeMap: Record<string, string> = {
    ".html": "text/html; charset=utf-8",
    ".htm": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".cjs": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".map": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".avif": "image/avif",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".otf": "font/otf",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".ogg": "audio/ogg",
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".pdf": "application/pdf",
    ".xml": "application/xml; charset=utf-8",
    ".csv": "text/csv; charset=utf-8",
    ".wasm": "application/wasm",
    ".txt": "text/plain; charset=utf-8",
    ".md": "text/markdown; charset=utf-8",
  };
  return mimeMap[ext] || "application/octet-stream";
}
