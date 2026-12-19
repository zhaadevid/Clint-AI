import fs from "fs";
import path from "path";
import {
  resolveSafeWorkspacePath,
  workspaceWriteFile,
  workspaceDeleteFile,
  detectLanguageFromPath,
} from "./agentWorkspace.ts";

export type OpenCodeAgentMode = "build" | "plan";
export type OpenCodePermissionAction = "allow" | "deny";
export type OpenCodeTodoStatus = "pending" | "in_progress" | "completed" | "cancelled";
export type OpenCodeTodoPriority = "high" | "medium" | "low";

export interface OpenCodeTodoItem {
  id: string;
  content: string;
  status: OpenCodeTodoStatus;
  priority: OpenCodeTodoPriority;
}

export interface OpenCodeConfig {
  defaultAgent?: OpenCodeAgentMode;
  permissions?: Partial<Record<"edit" | "write" | "bash" | "delete" | "install", OpenCodePermissionAction>>;
  instructions?: string[];
  rawModel?: string;
}

export interface WorkspaceOpenCodeContext {
  rulesFileName: string | null;
  rulesContent: string;
  config: OpenCodeConfig | null;
  discoveredFiles: string[];
}

const IGNORED_DIRS = new Set([
  "node_modules",
  "dist",
  "build",
  ".next",
  ".cache",
  ".npm-cache",
  ".vite",
  ".git",
  ".turbo",
]);

const BINARY_EXT_RE =
  /\.(png|jpe?g|gif|webp|ico|bmp|tiff|pdf|zip|tar|gz|7z|rar|woff2?|ttf|eot|otf|mp3|wav|ogg|mp4|webm|mov|avi|apk|aab|exe|dll|so|dylib|bin|wasm|sqlite|db)$/i;

const RULE_CANDIDATES = ["AGENTS.md", "OPENCODE.md", "CLAUDE.md"];
const MAX_RULE_BYTES = 12_000;
const MAX_SCAN_FILE_BYTES = 512_000;
const MAX_TODO_SESSIONS = 500;
const MAX_TODO_ITEMS = 50;

const todoSessions = new Map<string, OpenCodeTodoItem[]>();

function touchTodoSession(taskId: string, items: OpenCodeTodoItem[]): void {
  if (todoSessions.has(taskId)) {
    todoSessions.delete(taskId);
  }
  todoSessions.set(taskId, items);
  if (todoSessions.size > MAX_TODO_SESSIONS) {
    const oldestKey = todoSessions.keys().next().value;
    if (oldestKey) todoSessions.delete(oldestKey);
  }
}

export function setWorkspaceTodos(taskId: string, rawTodos: unknown[]): OpenCodeTodoItem[] {
  const allowedStatus = new Set<OpenCodeTodoStatus>([
    "pending",
    "in_progress",
    "completed",
    "cancelled",
  ]);
  const allowedPriority = new Set<OpenCodeTodoPriority>(["high", "medium", "low"]);
  const clean: OpenCodeTodoItem[] = [];

  for (let i = 0; i < Math.min(rawTodos.length, MAX_TODO_ITEMS); i++) {
    const entry = rawTodos[i];
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, unknown>;
    const content = typeof rec.content === "string" ? rec.content.trim().slice(0, 300) : "";
    if (!content) continue;
    const id =
      typeof rec.id === "string" && rec.id.trim()
        ? rec.id.trim().slice(0, 64)
        : `todo-${i + 1}`;
    const rawStatus = typeof rec.status === "string" ? rec.status.trim().toLowerCase() : "pending";
    const rawPriority = typeof rec.priority === "string" ? rec.priority.trim().toLowerCase() : "medium";
    clean.push({
      id,
      content,
      status: allowedStatus.has(rawStatus as OpenCodeTodoStatus)
        ? (rawStatus as OpenCodeTodoStatus)
        : "pending",
      priority: allowedPriority.has(rawPriority as OpenCodeTodoPriority)
        ? (rawPriority as OpenCodeTodoPriority)
        : "medium",
    });
  }

  touchTodoSession(taskId, clean);
  return clean;
}

export function getWorkspaceTodos(taskId: string): OpenCodeTodoItem[] {
  return [...(todoSessions.get(taskId) || [])];
}

export function clearWorkspaceTodos(taskId: string): void {
  todoSessions.delete(taskId);
}

export function resolveOpenCodeAgentMode(params: {
  requestedMode?: unknown;
  message?: string;
  config?: OpenCodeConfig | null;
}): OpenCodeAgentMode {
  if (params.requestedMode === "plan") return "plan";
  if (params.requestedMode === "build") return "build";
  if (params.config?.defaultAgent === "plan") return "plan";

  const msg = (params.message || "").trim().toLowerCase();
  if (
    /\b(mode\s+plan|plan\s+only|rencana\s+saja|analisis\s+saja|jangan\s+edit\s+file|tanpa\s+ubah\s+kode|read[- ]only)\b/i.test(
      msg
    )
  ) {
    return "plan";
  }
  return "build";
}

const TOOL_PERMISSION_GROUP: Record<string, keyof NonNullable<OpenCodeConfig["permissions"]>> = {
  workspaceWriteFile: "write",
  workspaceEditFile: "edit",
  workspaceApplyPatch: "edit",
  workspaceDeleteFile: "delete",
  installWorkspacePackages: "install",
  runWorkspaceCommand: "bash",
};

export function evaluateOpenCodePermission(params: {
  toolName: string;
  mode: OpenCodeAgentMode;
  config?: OpenCodeConfig | null;
}): { allowed: boolean; reason?: string } {
  const group = TOOL_PERMISSION_GROUP[params.toolName];
  if (!group) {
    return { allowed: true };
  }

  const explicit = params.config?.permissions?.[group];
  if (explicit === "deny") {
    return {
      allowed: false,
      reason: `Izin '${group}' dinonaktifkan oleh konfigurasi opencode.json di ruang kerja.`,
    };
  }
  if (explicit === "allow") {
    return { allowed: true };
  }

  if (params.mode === "plan") {
    return {
      allowed: false,
      reason: `Mode 'plan' bersifat read-only. Operasi '${group}' (${params.toolName}) diblokir sampai beralih ke mode 'build'.`,
    };
  }
  return { allowed: true };
}

function readSafeRootFile(taskId: string, relName: string): string | null {
  try {
    const { fullPath } = resolveSafeWorkspacePath(taskId, relName, {
      create: false,
      allowHidden: false,
    });
    if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) return null;
    const raw = fs.readFileSync(fullPath, "utf-8");
    return raw.slice(0, MAX_RULE_BYTES);
  } catch {
    return null;
  }
}

export function discoverWorkspaceOpenCodeContext(taskId: string): WorkspaceOpenCodeContext {
  const discoveredFiles: string[] = [];
  let rulesFileName: string | null = null;
  let rulesContent = "";

  for (const candidate of RULE_CANDIDATES) {
    const text = readSafeRootFile(taskId, candidate);
    if (text && text.trim()) {
      discoveredFiles.push(candidate);
      if (!rulesFileName) {
        rulesFileName = candidate;
        rulesContent = text.trim();
      }
    }
  }

  let config: OpenCodeConfig | null = null;
  const rawConfig = readSafeRootFile(taskId, "opencode.json");
  if (rawConfig) {
    discoveredFiles.push("opencode.json");
    try {
      const parsed = JSON.parse(rawConfig) as Record<string, unknown>;
      const permRaw =
        parsed.permission && typeof parsed.permission === "object" && !Array.isArray(parsed.permission)
          ? (parsed.permission as Record<string, unknown>)
          : parsed.permissions && typeof parsed.permissions === "object" && !Array.isArray(parsed.permissions)
            ? (parsed.permissions as Record<string, unknown>)
            : null;
      const permissions: OpenCodeConfig["permissions"] = {};
      if (permRaw) {
        for (const key of ["edit", "write", "bash", "delete", "install"] as const) {
          if (permRaw[key] === "allow" || permRaw[key] === "deny") {
            permissions[key] = permRaw[key];
          }
        }
      }
      const instructions = Array.isArray(parsed.instructions)
        ? parsed.instructions
            .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
            .slice(0, 10)
        : undefined;
      config = {
        defaultAgent:
          parsed.default_agent === "plan" || parsed.defaultAgent === "plan"
            ? "plan"
            : parsed.default_agent === "build" || parsed.defaultAgent === "build"
              ? "build"
              : undefined,
        permissions: Object.keys(permissions).length > 0 ? permissions : undefined,
        instructions,
        rawModel: typeof parsed.model === "string" ? parsed.model.trim().slice(0, 120) : undefined,
      };
    } catch {
      config = null;
    }
  }

  return {
    rulesFileName,
    rulesContent,
    config,
    discoveredFiles,
  };
}

function globToRegExp(glob: string): RegExp {
  const normalized = glob.replace(/\\/g, "/").replace(/^\.\//, "");
  let re = "^";
  let i = 0;

  while (i < normalized.length) {
    const ch = normalized[i];
    if (ch === "*") {
      if (normalized[i + 1] === "*") {
        if (normalized[i + 2] === "/") {
          re += "(?:.*/)?";
          i += 3;
          continue;
        }
        re += ".*";
        i += 2;
        continue;
      }
      re += "[^/]*";
      i += 1;
      continue;
    }
    if (ch === "?") {
      re += "[^/]";
      i += 1;
      continue;
    }
    if (ch === "{") {
      const closeIdx = normalized.indexOf("}", i + 1);
      if (closeIdx > i + 1) {
        const parts = normalized
          .slice(i + 1, closeIdx)
          .split(",")
          .map((p) => p.replace(/[.+^$|()[\]\\]/g, "\\$&"));
        re += `(?:${parts.join("|")})`;
        i = closeIdx + 1;
        continue;
      }
    }
    re += ch.replace(/[.+^$|()[\]\\{}]/g, "\\$&");
    i += 1;
  }

  re += "$";
  return new RegExp(re, "i");
}

function collectWorkspaceFiles(
  rootDir: string,
  baseDir: string,
  maxFiles = 1500
): Array<{ relPath: string; fullPath: string; mtimeMs: number; size: number }> {
  const out: Array<{ relPath: string; fullPath: string; mtimeMs: number; size: number }> = [];
  if (!fs.existsSync(baseDir)) return out;

  const stack = [baseDir];
  while (stack.length > 0 && out.length < maxFiles) {
    const dir = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".") && entry.name !== ".env.example") continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name)) {
          stack.push(fullPath);
        }
        continue;
      }
      if (!entry.isFile()) continue;
      try {
        const st = fs.statSync(fullPath);
        const relPath = path.relative(rootDir, fullPath).replace(/\\/g, "/");
        out.push({ relPath, fullPath, mtimeMs: st.mtimeMs, size: st.size });
        if (out.length >= maxFiles) break;
      } catch {
        continue;
      }
    }
  }
  return out;
}

function resolveSearchDirs(taskId: string, subPath?: string): { rootDir: string; baseDir: string } {
  const { rootDir } = resolveSafeWorkspacePath(taskId, "AGENTS.md", {
    create: false,
    allowHidden: false,
  });
  const cleaned = (subPath || "").replace(/\\/g, "/").replace(/^\.\/?/, "").replace(/^\/+/, "").trim();
  if (!cleaned) {
    return { rootDir, baseDir: rootDir };
  }
  const { fullPath } = resolveSafeWorkspacePath(taskId, cleaned, {
    create: false,
    allowHidden: false,
  });
  return { rootDir, baseDir: fullPath };
}

export function workspaceGlob(params: {
  taskId: string;
  pattern: string;
  subPath?: string;
  limit?: number;
}): { pattern: string; matches: string[]; truncated: boolean; count: number } {
  const pattern = (params.pattern || "**/*").trim().slice(0, 200);
  const limit = Math.max(1, Math.min(200, Math.floor(params.limit ?? 100)));
  const { rootDir, baseDir } = resolveSearchDirs(params.taskId, params.subPath);

  const files = collectWorkspaceFiles(rootDir, baseDir);
  const regex = globToRegExp(pattern);
  const matched = files
    .filter((f) => {
      if (regex.test(f.relPath)) return true;
      if (!pattern.includes("/") && regex.test(path.basename(f.relPath))) return true;
      return false;
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);

  const truncated = matched.length > limit;
  const sliced = matched.slice(0, limit).map((f) => f.relPath);
  return {
    pattern,
    matches: sliced,
    truncated,
    count: sliced.length,
  };
}

function isUnsafeRegexPattern(pattern: string): boolean {
  if (pattern.length > 200) return true;
  // Reject classic catastrophic backtracking shapes like (a+)+ or (.*)*
  return /\((?:[^()]*[+*][^()]*)\)[+*]/.test(pattern);
}

export function workspaceGrep(params: {
  taskId: string;
  pattern: string;
  subPath?: string;
  include?: string;
  caseInsensitive?: boolean;
  limit?: number;
}): {
  pattern: string;
  matches: Array<{ path: string; line: number; text: string }>;
  truncated: boolean;
  filesMatched: number;
} {
  const pattern = (params.pattern || "").trim();
  if (!pattern) {
    throw new Error("Parameter pattern pada pencarian teks wajib diisi.");
  }
  if (isUnsafeRegexPattern(pattern)) {
    throw new Error("Pola regex terlalu panjang atau berisiko melambat.");
  }

  let regex: RegExp;
  try {
    regex = new RegExp(pattern, params.caseInsensitive ? "i" : "");
  } catch (err) {
    throw new Error(`Pola regex tidak valid: ${err instanceof Error ? err.message : String(err)}`);
  }

  const limit = Math.max(1, Math.min(200, Math.floor(params.limit ?? 100)));
  const includeRegex = params.include?.trim() ? globToRegExp(params.include.trim()) : null;

  const { rootDir, baseDir } = resolveSearchDirs(params.taskId, params.subPath);

  const files = collectWorkspaceFiles(rootDir, baseDir).sort(
    (a, b) => b.mtimeMs - a.mtimeMs
  );

  const matches: Array<{ path: string; line: number; text: string }> = [];
  const fileSet = new Set<string>();
  let truncated = false;

  for (const file of files) {
    if (BINARY_EXT_RE.test(file.relPath) || file.size > MAX_SCAN_FILE_BYTES) continue;
    if (includeRegex && !includeRegex.test(file.relPath) && !includeRegex.test(path.basename(file.relPath))) {
      continue;
    }
    let content: string;
    try {
      content = fs.readFileSync(file.fullPath, "utf-8");
    } catch {
      continue;
    }
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (regex.test(lines[i])) {
        fileSet.add(file.relPath);
        matches.push({
          path: file.relPath,
          line: i + 1,
          text: lines[i].trim().slice(0, 300),
        });
        if (matches.length >= limit) {
          truncated = true;
          break;
        }
      }
    }
    if (truncated) break;
  }

  return {
    pattern,
    matches,
    truncated,
    filesMatched: fileSet.size,
  };
}

export function workspaceReadRange(params: {
  taskId: string;
  relPath: string;
  offset?: number;
  limit?: number;
}): {
  path: string;
  content: string;
  language: string;
  size: number;
  totalLines: number;
  offset: number;
  limit: number;
  truncated: boolean;
} {
  const { fullPath, normalizedRel } = resolveSafeWorkspacePath(params.taskId, params.relPath, {
    create: false,
    allowHidden: false,
  });
  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    throw new Error(`File '${normalizedRel}' tidak ditemukan di ruang kerja.`);
  }
  const raw = fs.readFileSync(fullPath, "utf-8");
  const lines = raw.split(/\r?\n/);
  const totalLines = lines.length;
  const offset = Math.max(1, Math.floor(params.offset ?? 1));
  const limit = Math.max(1, Math.min(2000, Math.floor(params.limit ?? 2000)));
  const startIdx = Math.min(offset - 1, totalLines);
  const endIdx = Math.min(startIdx + limit, totalLines);
  const slice = lines.slice(startIdx, endIdx);
  const numbered = slice
    .map((line, i) => `${String(startIdx + i + 1).padStart(4, " ")}: ${line}`)
    .join("\n")
    .slice(0, 120_000);

  return {
    path: normalizedRel,
    content: numbered,
    language: detectLanguageFromPath(normalizedRel),
    size: Buffer.byteLength(raw, "utf-8"),
    totalLines,
    offset,
    limit,
    truncated: endIdx < totalLines || numbered.length >= 120_000,
  };
}

interface PatchHunk {
  lines: string[];
}

interface PatchFileOp {
  kind: "add" | "update" | "delete";
  filePath: string;
  moveTo?: string;
  addContent?: string;
  hunks: PatchHunk[];
}

function parseOpenCodePatch(patchText: string): PatchFileOp[] {
  const rawLines = patchText.replace(/\r\n/g, "\n").split("\n");
  const ops: PatchFileOp[] = [];
  let i = 0;

  while (i < rawLines.length) {
    const line = rawLines[i];
    if (line.startsWith("*** Begin Patch") || line.startsWith("*** End Patch") || line.trim() === "") {
      i += 1;
      continue;
    }

    if (line.startsWith("*** Add File:")) {
      const filePath = line.slice("*** Add File:".length).trim();
      i += 1;
      const added: string[] = [];
      while (i < rawLines.length && !rawLines[i].startsWith("*** ")) {
        const cur = rawLines[i];
        added.push(cur.startsWith("+") ? cur.slice(1) : cur);
        i += 1;
      }
      ops.push({ kind: "add", filePath, addContent: added.join("\n"), hunks: [] });
      continue;
    }

    if (line.startsWith("*** Delete File:")) {
      const filePath = line.slice("*** Delete File:".length).trim();
      ops.push({ kind: "delete", filePath, hunks: [] });
      i += 1;
      continue;
    }

    if (line.startsWith("*** Update File:")) {
      const filePath = line.slice("*** Update File:".length).trim();
      i += 1;
      let moveTo: string | undefined;
      if (i < rawLines.length && rawLines[i].startsWith("*** Move to:")) {
        moveTo = rawLines[i].slice("*** Move to:".length).trim();
        i += 1;
      }
      const hunks: PatchHunk[] = [];
      let currentHunk: string[] | null = null;
      while (i < rawLines.length && !rawLines[i].startsWith("*** ")) {
        const cur = rawLines[i];
        if (cur.startsWith("@@")) {
          if (currentHunk && currentHunk.length > 0) {
            hunks.push({ lines: currentHunk });
          }
          currentHunk = [];
          i += 1;
          continue;
        }
        if (currentHunk === null) {
          currentHunk = [];
        }
        currentHunk.push(cur);
        i += 1;
      }
      if (currentHunk && currentHunk.length > 0) {
        hunks.push({ lines: currentHunk });
      }
      ops.push({ kind: "update", filePath, moveTo, hunks });
      continue;
    }

    i += 1;
  }

  return ops;
}

function applyHunksToContent(original: string, hunks: PatchHunk[], filePath: string): string {
  const eol = original.includes("\r\n") ? "\r\n" : "\n";
  let lines = original.replace(/\r\n/g, "\n").split("\n");

  for (const hunk of hunks) {
    const searchLines: string[] = [];
    const replaceLines: string[] = [];

    for (const raw of hunk.lines) {
      if (raw.startsWith("+")) {
        replaceLines.push(raw.slice(1));
      } else if (raw.startsWith("-")) {
        searchLines.push(raw.slice(1));
      } else if (raw.startsWith(" ")) {
        const content = raw.slice(1);
        searchLines.push(content);
        replaceLines.push(content);
      } else {
        searchLines.push(raw);
        replaceLines.push(raw);
      }
    }

    if (searchLines.length === 0) {
      lines = [...lines, ...replaceLines];
      continue;
    }

    let matchIdx = -1;
    for (let start = 0; start <= lines.length - searchLines.length; start++) {
      let ok = true;
      for (let j = 0; j < searchLines.length; j++) {
        if (lines[start + j] !== searchLines[j]) {
          ok = false;
          break;
        }
      }
      if (ok) {
        matchIdx = start;
        break;
      }
    }

    if (matchIdx === -1) {
      // Fallback: trimmed line comparison for minor indentation drift
      for (let start = 0; start <= lines.length - searchLines.length; start++) {
        let ok = true;
        for (let j = 0; j < searchLines.length; j++) {
          if (lines[start + j].trim() !== searchLines[j].trim()) {
            ok = false;
            break;
          }
        }
        if (ok) {
          matchIdx = start;
          break;
        }
      }
    }

    if (matchIdx === -1) {
      throw new Error(`Hunk patch tidak cocok pada file '${filePath}'.`);
    }

    lines = [
      ...lines.slice(0, matchIdx),
      ...replaceLines,
      ...lines.slice(matchIdx + searchLines.length),
    ];
  }

  return lines.join(eol);
}

export function workspaceApplyPatch(params: {
  taskId: string;
  patchText: string;
}): {
  applied: Array<{ kind: "add" | "update" | "delete"; path: string; size?: number }>;
  totalOperations: number;
} {
  const patchText = (params.patchText || "").trim();
  if (!patchText) {
    throw new Error("Teks patch tidak boleh kosong.");
  }
  const ops = parseOpenCodePatch(patchText);
  if (ops.length === 0) {
    throw new Error(
      "Format patch tidak dikenali. Gunakan '*** Begin Patch', '*** Add File:', '*** Update File:', atau '*** Delete File:'."
    );
  }

  const applied: Array<{ kind: "add" | "update" | "delete"; path: string; size?: number }> = [];

  for (const op of ops) {
    if (!op.filePath) {
      throw new Error("Operasi patch memiliki path file kosong.");
    }
    if (op.kind === "add") {
      const saved = workspaceWriteFile(params.taskId, op.filePath, op.addContent ?? "");
      applied.push({ kind: "add", path: saved.path, size: saved.size });
      continue;
    }
    if (op.kind === "delete") {
      const deleted = workspaceDeleteFile(params.taskId, op.filePath);
      applied.push({ kind: "delete", path: deleted.deleted });
      continue;
    }
    const { fullPath, normalizedRel } = resolveSafeWorkspacePath(params.taskId, op.filePath, {
      create: false,
      allowHidden: false,
    });
    if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
      throw new Error(`File '${normalizedRel}' tidak ditemukan untuk di-patch.`);
    }
    const current = fs.readFileSync(fullPath, "utf-8");
    const updated = applyHunksToContent(current, op.hunks, normalizedRel);
    const targetPath = op.moveTo?.trim() || normalizedRel;
    const saved = workspaceWriteFile(params.taskId, targetPath, updated);
    if (op.moveTo?.trim() && targetPath !== normalizedRel) {
      workspaceDeleteFile(params.taskId, normalizedRel);
    }
    applied.push({ kind: "update", path: saved.path, size: saved.size });
  }

  return {
    applied,
    totalOperations: applied.length,
  };
}

export function buildOpenCodeBasePrompt(params: {
  mode: OpenCodeAgentMode;
  context: WorkspaceOpenCodeContext;
}): string {
  const sections: string[] = [
    `DISIPLIN INTI AGEN KODE (MODE AKTIF: ${params.mode.toUpperCase()}):`,
    params.mode === "plan"
      ? "- **Mode Plan (Read-Only)**: Anda sedang berada pada mode perencanaan dan analisis. Gunakan pencarian file (`workspaceGlob`), pencarian teks (`workspaceGrep`), pembacaan rentang baris (`workspaceReadFile`), dan daftar todo (`todoWrite`/`todoRead`) untuk memetakan arsitektur. DILARANG mengubah, menulis, menghapus file, atau menjalankan perintah destruktif sampai pengguna meminta implementasi (mode build)."
      : "- **Mode Build (Akses Penuh)**: Anda memiliki akses penuh untuk membaca, mencari, menulis, mengedit, menerapkan patch multi-file (`workspaceApplyPatch`), memasang paket, dan memverifikasi proyek.",
    "- **Read-Before-Edit & Pencarian Paralel**: Sebelum menebak lokasi kode, gunakan `workspaceGlob` dan `workspaceGrep` secara paralel. Sebelum mengedit file yang sudah ada, baca bagian terkait dengan `workspaceReadFile` (pakai `offset` dan `limit` untuk file besar).",
    "- **Edit Presisi & Patch Multi-File**: Utamakan `workspaceEditFile` atau `workspaceApplyPatch` untuk perubahan terarah dibanding menulis ulang seluruh file besar. Jaga agar perubahan tetap minimal dan sesuai permintaan.",
    "- **Pelacakan Tugas Terstruktur (`todoWrite` / `todoRead`)**: Untuk pekerjaan multi-langkah, perbarui daftar tugas (`todoWrite`) dengan status `pending`, `in_progress`, `completed`, atau `cancelled` agar progres selalu transparan.",
    "- **Verifikasi Pasca-Edit**: Setelah mengubah kode, selalu jalankan pemeriksaan nyata (`verifyWorkspace`, typecheck, build, atau pengujian) dan perbaiki error sebelum menyatakan selesai.",
    "- **Gaya Komunikasi Ringkas**: Langsung eksekusi dengan tool yang relevan tanpa basa-basi pembuka panjang. Laporkan hasil akhir secara faktual dan akurat.",
  ];

  if (params.context.rulesFileName && params.context.rulesContent) {
    sections.push(
      `ATURAN PROYEK OTOMATIS (${params.context.rulesFileName}):\n${params.context.rulesContent}`
    );
  }
  if (params.context.config?.instructions?.length) {
    sections.push(
      `INSTRUKSI KONFIGURASI PROYEK (opencode.json):\n${params.context.config.instructions
        .map((line) => `- ${line}`)
        .join("\n")}`
    );
  }

  return sections.join("\n");
}
