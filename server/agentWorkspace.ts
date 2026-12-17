import crypto from "crypto";
import fs from "fs";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";
import * as esbuild from "esbuild";

const execFileAsync = promisify(execFile);

const DATA_ROOT = path.resolve(process.cwd(), "data");
const SKILLS_DIR = path.join(DATA_ROOT, "agent-skills");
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
      "Gunakan struktur file yang modular, semantik HTML5, CSS responsif dengan kontras WCAG AA, state management bersih, dan pastikan semua handler tombol aktif tanpa placeholder.",
    checklist: [
      "Semantic HTML5 & landmark aksesibel",
      "Responsif desktop & mobile tanpa overflow",
      "Tidak ada fungsi/handler kosong atau kode terpotong",
      "Validasi sintaks JS/TS & tag HTML seimbang",
    ],
  },
  {
    id: "deep-code-debugger",
    name: "Deep Code Debugger & Verifier",
    description:
      "Menganalisis akar penyebab bug, melakukan static check, menulis unit test, dan memverifikasi perbaikan sebelum rilis.",
    category: "Debugging & QA",
    instructions:
      "Selalu reproduksi masalah, periksa edge case (null/empty/async race), tulis skrip uji terisolasi, lalu verifikasi semua assertion lulus.",
    checklist: [
      "Identifikasi root cause secara eksplisit",
      "Tangani edge case dan error boundary",
      "Jalankan uji otomatis dan pastikan 100% lulus",
    ],
  },
  {
    id: "deep-research-synthesizer",
    name: "Deep Research & Evidence Analyst",
    description:
      "Mengorkestrasi riset multi-kueri, verifikasi silang sumber primer, dan menyusun laporan eksekutif dengan sitasi terstruktur.",
    category: "Research & Analysis",
    instructions:
      "Bandingkan minimal 3 sumber kredibel, bedakan fakta terverifikasi dan opini, sertakan tautan sumber asli, serta rangkum temuan dengan matriks perbandingan.",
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
      "Gunakan angka tabular, validasi tipe data numerik, hitung agregasi akurat, dan sajikan grafik dengan label sumbu serta legenda yang jelas.",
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
// Unique Project Slug Registry (em.clintai.biz.id/{randomSlug})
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
    sql: "sql",
    sh: "bash",
    yaml: "yaml",
    yml: "yaml",
    txt: "text",
  };
  return map[ext] || ext || "text";
}

// ============================================================================
// Skill Registry, Remote GitHub/GitLab/URL Self-Installation & Execution
// ============================================================================

export function listInstalledSkills(): AgentSkillRecord[] {
  ensureDir(SKILLS_DIR);
  const files = fs.readdirSync(SKILLS_DIR).filter((f) => f.endsWith(".json"));
  const list: AgentSkillRecord[] = [];
  for (const file of files) {
    try {
      const raw = fs.readFileSync(path.join(SKILLS_DIR, file), "utf-8");
      const parsed = JSON.parse(raw) as AgentSkillRecord;
      if (parsed && parsed.id && parsed.name) {
        list.push(parsed);
      }
    } catch {
      // Skip corrupted skill record
    }
  }
  return list.sort((a, b) => (b.installedAt || "").localeCompare(a.installedAt || ""));
}

export function getInstalledSkill(skillIdOrName: string): AgentSkillRecord | null {
  const all = listInstalledSkills();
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

export function listAvailableSkillsCatalog() {
  const installed = new Map(listInstalledSkills().map((s) => [s.id, s]));
  return {
    installed: Array.from(installed.values()),
    catalog: BUILTIN_SKILL_CATALOG.map((item) => ({
      ...item,
      isInstalled: installed.has(item.id),
    })),
  };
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

export async function installAgentSkillFromSource(params: {
  skillId?: string;
  name?: string;
  description?: string;
  category?: string;
  instructions?: string;
  checklist?: string[];
  sourceUrl?: string;
  source?: AgentSkillRecord["source"];
  validateUrl: (rawUrl: string) => Promise<URL>;
}): Promise<{ skill: AgentSkillRecord; alreadyInstalled: boolean; fetchedFrom?: string }> {
  if (params.sourceUrl && params.sourceUrl.trim()) {
    const candidates = buildRemoteSkillCandidateUrls(params.sourceUrl.trim());
    let fetchedText = "";
    let usedUrl = "";

    for (const candidate of candidates) {
      try {
        const safeUrl = await params.validateUrl(candidate);
        let current = safeUrl;
        let res: Response | null = null;
        for (let hop = 0; hop < 3; hop++) {
          const r = await fetch(current.toString(), {
            redirect: "manual",
            headers: {
              "User-Agent": "Mozilla/5.0 (compatible; ClintAISkillInstaller/1.0)",
              Accept: "text/plain,text/markdown,application/json,text/html,*/*",
            },
            signal: AbortSignal.timeout(10000),
          });
          if (r.status >= 300 && r.status < 400) {
            const loc = r.headers.get("location");
            if (!loc) break;
            current = await params.validateUrl(new URL(loc, current).toString());
            continue;
          }
          res = r;
          break;
        }
        if (res && res.ok) {
          const body = await res.text();
          if (body && body.trim().length > 10) {
            // Strip HTML tags if a webpage was fetched directly
            if (/<!doctype html>|<html[\s>]/i.test(body)) {
              fetchedText = body
                .replace(/<script[\s\S]*?<\/script>/gi, " ")
                .replace(/<style[\s\S]*?<\/style>/gi, " ")
                .replace(/<\/(p|div|h1|h2|h3|h4|li|pre|code)>/gi, "\n")
                .replace(/<[^>]+>/g, " ")
                .replace(/[ \t]+/g, " ")
                .replace(/\n{3,}/g, "\n\n")
                .trim();
            } else {
              fetchedText = body;
            }
            usedUrl = current.toString();
            break;
          }
        }
      } catch {
        // Try next candidate
      }
    }

    if (!fetchedText) {
      throw new Error(
        `Gagal mengambil skill dari URL (${params.sourceUrl}). Pastikan URL publik dan mengarah ke repositori atau file skill yang valid.`
      );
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

    const installed = installAgentSkill({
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
    });

    return { ...installed, fetchedFrom: usedUrl };
  }

  // User-provided raw markdown/text instructions or custom skill authoring
  if (params.instructions && params.instructions.trim().startsWith("---")) {
    const parsed = parseSkillMarkdownOrJson(
      params.instructions,
      params.skillId || params.name || "user-skill",
      {
        name: params.name,
        description: params.description,
        category: params.category,
      }
    );
    return installAgentSkill({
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
    });
  }

  return installAgentSkill({
    skillId: params.skillId || "custom-skill",
    name: params.name,
    description: params.description,
    category: params.category,
    instructions: params.instructions,
    checklist: params.checklist,
    source: params.source,
  });
}

export function installAgentSkill(params: {
  skillId: string;
  name?: string;
  description?: string;
  category?: string;
  instructions?: string;
  checklist?: string[];
  source?: AgentSkillRecord["source"];
  sourceUrl?: string;
}): { skill: AgentSkillRecord; alreadyInstalled: boolean } {
  ensureDir(SKILLS_DIR);
  const safeId = sanitizeId(params.skillId);
  const skillFile = path.join(SKILLS_DIR, `${safeId}.json`);
  const mdFile = path.join(SKILLS_DIR, `${safeId}.md`);

  const catalogMatch = BUILTIN_SKILL_CATALOG.find(
    (c) =>
      c.id === safeId ||
      c.name.toLowerCase() === (params.name || params.skillId).trim().toLowerCase()
  );

  if (fs.existsSync(skillFile) && !params.instructions && !params.sourceUrl) {
    try {
      const existing = JSON.parse(
        fs.readFileSync(skillFile, "utf-8")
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

export function workspaceListFiles(taskId: string): WorkspaceFileSummary[] {
  const rootDir = getSafeTaskDir(taskId, false);
  if (!fs.existsSync(rootDir) || !fs.statSync(rootDir).isDirectory()) {
    return [];
  }
  const results: WorkspaceFileSummary[] = [];

  const walk = (dir: string) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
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

export async function verifyWorkspace(
  taskId: string
): Promise<WorkspaceVerificationReport> {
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
          .replace(/^\.\//, "");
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
