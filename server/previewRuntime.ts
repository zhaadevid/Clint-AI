import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

export type PreviewMode = "web" | "mobile-ui" | "executable-cli" | "synthesized-ui" | "synthesized-cli";

export interface PreviewSourceFile {
  path: string;
  content: string;
  language?: string;
}

export interface PreviewDetection {
  mode: PreviewMode;
  language: string;
  languageLabel: string;
  entryFile?: string;
  isMobileFrame: boolean;
}

export interface CliExecutionResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  durationMs: number;
  compiled: boolean;
  compilerError?: string;
  entryFile: string;
  language: string;
  languageLabel: string;
}

const MAX_OUTPUT_BYTES = 64 * 1024;
const EXEC_TIMEOUT_MS = 8_000;
const COMPILE_TIMEOUT_MS = 12_000;
const MAX_CACHE_ENTRIES = 80;

const previewCache = new Map<string, { createdAt: number; payload: Record<string, unknown> }>();

export function computePreviewCacheKey(
  files: PreviewSourceFile[],
  modelHint: string
): string {
  const hash = crypto.createHash("sha256");
  hash.update(`m:${modelHint}\n`);
  const sorted = [...files].sort((a, b) => a.path.localeCompare(b.path));
  for (const f of sorted) {
    hash.update(`F:${f.path}\n${f.content}\n---\n`);
  }
  return hash.digest("hex");
}

export function getCachedPreview(key: string): Record<string, unknown> | null {
  const entry = previewCache.get(key);
  if (!entry) return null;
  // Refresh LRU order
  previewCache.delete(key);
  previewCache.set(key, entry);
  return entry.payload;
}

export function setCachedPreview(key: string, payload: Record<string, unknown>): void {
  previewCache.set(key, { createdAt: Date.now(), payload });
  while (previewCache.size > MAX_CACHE_ENTRIES) {
    const oldest = previewCache.keys().next().value;
    if (!oldest) break;
    previewCache.delete(oldest);
  }
}

function isAndroidJavaOrKotlin(files: PreviewSourceFile[]): boolean {
  return files.some(
    (f) =>
      /(?:^|\/)AndroidManifest\.xml$/i.test(f.path) ||
      /^res\/layout\/.+\.xml$/i.test(f.path) ||
      /build\.gradle(\.kts)?$/i.test(f.path) ||
      /\b(import\s+android\.|import\s+androidx\.|AppCompatActivity|ComponentActivity|@Composable|setContent\s*\{|setContentView\s*\(|Jetpack\s*Compose)\b/.test(
        f.content
      )
  );
}

function isGuiCppOrC(files: PreviewSourceFile[]): boolean {
  return files.some((f) =>
    /\b(#include\s*<(?:QApplication|QtWidgets|gtk\/gtk\.h|SFML\/|SDL2?\/|windows\.h|imgui\.h)|CreateWindow|QMainWindow|gtk_application_new|SDL_CreateWindow)\b/i.test(
      f.content
    )
  );
}

function isWebOnlyFiles(files: PreviewSourceFile[]): boolean {
  return files.some((f) => /\.(html|htm|tsx|jsx|vue|svelte)$/i.test(f.path));
}

export function detectPreviewTarget(
  files: PreviewSourceFile[],
  preferredLang?: string
): PreviewDetection {
  const paths = files.map((f) => f.path);
  const langHint = (preferredLang || "").toLowerCase().trim();

  // Flutter / Dart
  const dartFile =
    files.find((f) => /(?:^|\/)main\.dart$/i.test(f.path)) ||
    files.find((f) => /\.dart$/i.test(f.path));
  if (
    dartFile ||
    paths.some((p) => p === "pubspec.yaml" || p.endsWith("/pubspec.yaml")) ||
    langHint === "dart" ||
    langHint === "flutter"
  ) {
    return {
      mode: "mobile-ui",
      language: "dart",
      languageLabel: "Flutter · Dart",
      entryFile: dartFile?.path || paths[0],
      isMobileFrame: true,
    };
  }

  // Swift / SwiftUI
  const swiftFile = files.find((f) => /\.swift$/i.test(f.path));
  if (swiftFile || langHint === "swift") {
    return {
      mode: "mobile-ui",
      language: "swift",
      languageLabel: "Swift · iOS",
      entryFile: swiftFile?.path || paths[0],
      isMobileFrame: true,
    };
  }

  // Kotlin
  const ktFile =
    files.find((f) => /MainActivity\.kt$/i.test(f.path)) ||
    files.find((f) => /\.(kt|kts)$/i.test(f.path) && !/build\.gradle\.kts$/i.test(f.path));
  if (ktFile || langHint === "kotlin" || langHint === "kt") {
    const isAndroid = isAndroidJavaOrKotlin(files) || paths.some((p) => /^res\/layout\//i.test(p));
    return {
      mode: isAndroid ? "mobile-ui" : "synthesized-cli",
      language: "kotlin",
      languageLabel: isAndroid ? "Kotlin · Android" : "Kotlin",
      entryFile: ktFile?.path || paths[0],
      isMobileFrame: isAndroid,
    };
  }

  // Java
  const javaFile =
    files.find((f) => /MainActivity\.java$/i.test(f.path)) ||
    files.find((f) => /Main\.java$/i.test(f.path)) ||
    files.find((f) => /\.java$/i.test(f.path));
  if (javaFile || langHint === "java") {
    const isAndroid = isAndroidJavaOrKotlin(files);
    const isSwingFx = files.some((f) =>
      /\b(javax\.swing|java\.awt|javafx\.|JFrame|Stage\s+primaryStage)\b/.test(f.content)
    );
    return {
      mode: isAndroid ? "mobile-ui" : isSwingFx ? "synthesized-ui" : "synthesized-cli",
      language: "java",
      languageLabel: isAndroid ? "Java · Android" : isSwingFx ? "Java · GUI" : "Java",
      entryFile: javaFile?.path || paths[0],
      isMobileFrame: isAndroid,
    };
  }

  // Android XML layout standalone
  const xmlLayout = files.find((f) => /^res\/layout\/.+\.xml$/i.test(f.path));
  if (xmlLayout) {
    return {
      mode: "mobile-ui",
      language: "xml",
      languageLabel: "Android XML",
      entryFile: xmlLayout.path,
      isMobileFrame: true,
    };
  }

  // C++ (native g++ available on host)
  const cppFile =
    files.find((f) => /(?:^|\/)main\.(cpp|cc|cxx)$/i.test(f.path)) ||
    files.find((f) => /\.(cpp|cc|cxx)$/i.test(f.path));
  if (cppFile || langHint === "cpp" || langHint === "c++" || langHint === "cc") {
    if (isGuiCppOrC(files)) {
      return {
        mode: "synthesized-ui",
        language: "cpp",
        languageLabel: "C++ · GUI",
        entryFile: cppFile?.path || paths[0],
        isMobileFrame: false,
      };
    }
    return {
      mode: "executable-cli",
      language: "cpp",
      languageLabel: "C++",
      entryFile: cppFile?.path || paths[0],
      isMobileFrame: false,
    };
  }

  // C (native gcc available on host)
  const cFile =
    files.find((f) => /(?:^|\/)main\.c$/i.test(f.path)) ||
    files.find((f) => /\.c$/i.test(f.path));
  if (cFile || langHint === "c") {
    if (isGuiCppOrC(files)) {
      return {
        mode: "synthesized-ui",
        language: "c",
        languageLabel: "C · GUI",
        entryFile: cFile?.path || paths[0],
        isMobileFrame: false,
      };
    }
    return {
      mode: "executable-cli",
      language: "c",
      languageLabel: "C",
      entryFile: cFile?.path || paths[0],
      isMobileFrame: false,
    };
  }

  // Python (native python3 available on host)
  const pyFile =
    files.find((f) => /(?:^|\/)(main|app)\.py$/i.test(f.path)) ||
    files.find((f) => /\.py$/i.test(f.path));
  if (pyFile || langHint === "python" || langHint === "py") {
    const isPyGui = files.some((f) =>
      /\b(import\s+(?:tkinter|PyQt\d|PySide\d|kivy|pygame)|from\s+(?:tkinter|PyQt\d|PySide\d|kivy|streamlit|gradio))\b/i.test(
        f.content
      )
    );
    return {
      mode: isPyGui ? "synthesized-ui" : "executable-cli",
      language: "python",
      languageLabel: isPyGui ? "Python · GUI" : "Python",
      entryFile: pyFile?.path || paths[0],
      isMobileFrame: false,
    };
  }

  // Standalone JS/TS CLI (when no HTML/React frontend)
  if (!isWebOnlyFiles(files)) {
    const goFile = files.find((f) => /\.go$/i.test(f.path));
    if (goFile || langHint === "go" || langHint === "golang") {
      return {
        mode: "synthesized-cli",
        language: "go",
        languageLabel: "Go",
        entryFile: goFile?.path || paths[0],
        isMobileFrame: false,
      };
    }

    const rsFile = files.find((f) => /\.rs$/i.test(f.path));
    if (rsFile || langHint === "rust" || langHint === "rs") {
      return {
        mode: "synthesized-cli",
        language: "rust",
        languageLabel: "Rust",
        entryFile: rsFile?.path || paths[0],
        isMobileFrame: false,
      };
    }

    const csFile = files.find((f) => /\.cs$/i.test(f.path));
    if (csFile || langHint === "cs" || langHint === "csharp" || langHint === "c#") {
      return {
        mode: "synthesized-cli",
        language: "csharp",
        languageLabel: "C#",
        entryFile: csFile?.path || paths[0],
        isMobileFrame: false,
      };
    }

    const phpFile = files.find((f) => /\.php$/i.test(f.path));
    if (phpFile || langHint === "php") {
      return {
        mode: "synthesized-ui",
        language: "php",
        languageLabel: "PHP",
        entryFile: phpFile?.path || paths[0],
        isMobileFrame: false,
      };
    }

    const rbFile = files.find((f) => /\.rb$/i.test(f.path));
    if (rbFile || langHint === "ruby" || langHint === "rb") {
      return {
        mode: "synthesized-cli",
        language: "ruby",
        languageLabel: "Ruby",
        entryFile: rbFile?.path || paths[0],
        isMobileFrame: false,
      };
    }

    const jsFile =
      files.find((f) => /(?:^|\/)(main|index|app)\.(js|mjs|cjs)$/i.test(f.path)) ||
      files.find((f) => /\.(js|mjs|cjs)$/i.test(f.path));
    if (jsFile || ["js", "javascript", "node", "mjs", "cjs"].includes(langHint)) {
      return {
        mode: "executable-cli",
        language: "javascript",
        languageLabel: "JavaScript · Node",
        entryFile: jsFile?.path || paths[0],
        isMobileFrame: false,
      };
    }

    const tsFile = files.find((f) => /\.(ts|mts)$/i.test(f.path));
    if (tsFile || langHint === "ts" || langHint === "typescript") {
      return {
        mode: "synthesized-cli",
        language: "typescript",
        languageLabel: "TypeScript",
        entryFile: tsFile?.path || paths[0],
        isMobileFrame: false,
      };
    }
  }

  return {
    mode: "web",
    language: langHint || "web",
    languageLabel: "Web",
    entryFile: paths[0],
    isMobileFrame: false,
  };
}

function runSpawnCaptured(params: {
  cmd: string;
  args: string[];
  cwd: string;
  stdin?: string;
  timeoutMs: number;
}): Promise<{ stdout: string; stderr: string; exitCode: number | null; timedOut: boolean }> {
  return new Promise((resolve) => {
    let stdoutBuf = Buffer.alloc(0);
    let stderrBuf = Buffer.alloc(0);
    let timedOut = false;
    let settled = false;

    const child = spawn(params.cmd, params.args, {
      cwd: params.cwd,
      shell: false,
      env: {
        PATH: process.env.PATH || "/usr/local/bin:/usr/bin:/bin",
        HOME: params.cwd,
        TMPDIR: params.cwd,
        LANG: "C.UTF-8",
        NO_COLOR: "1",
      },
      stdio: ["pipe", "pipe", "pipe"],
    });

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill("SIGKILL");
      } catch {
        // already exited
      }
    }, params.timeoutMs);

    const finish = (exitCode: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        stdout: stdoutBuf.toString("utf-8"),
        stderr: stderrBuf.toString("utf-8"),
        exitCode,
        timedOut,
      });
    };

    child.stdout.on("data", (chunk: Buffer) => {
      if (stdoutBuf.length < MAX_OUTPUT_BYTES) {
        stdoutBuf = Buffer.concat([stdoutBuf, chunk]).subarray(0, MAX_OUTPUT_BYTES);
      }
    });

    child.stderr.on("data", (chunk: Buffer) => {
      if (stderrBuf.length < MAX_OUTPUT_BYTES) {
        stderrBuf = Buffer.concat([stderrBuf, chunk]).subarray(0, MAX_OUTPUT_BYTES);
      }
    });

    child.on("error", (err) => {
      stderrBuf = Buffer.concat([
        stderrBuf,
        Buffer.from(`\n${err.message}`, "utf-8"),
      ]).subarray(0, MAX_OUTPUT_BYTES);
      finish(1);
    });

    child.on("close", (code) => {
      finish(code);
    });

    try {
      if (params.stdin) {
        child.stdin.write(params.stdin.slice(0, 16 * 1024));
      }
      child.stdin.end();
    } catch {
      // ignore EPIPE if process exited immediately
    }
  });
}

export async function runCodePreview(params: {
  files: PreviewSourceFile[];
  detection: PreviewDetection;
  stdin?: string;
}): Promise<CliExecutionResult> {
  const { files, detection } = params;
  const startedAt = Date.now();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "clint-preview-"));
  const safeStdin = typeof params.stdin === "string" ? params.stdin.slice(0, 16 * 1024) : "";

  try {
    // Write source files strictly inside temp sandbox dir
    const writtenPaths: string[] = [];
    for (const f of files.slice(0, 30)) {
      const cleanRel = f.path.replace(/\\/g, "/").replace(/^\/+/, "").trim();
      if (!cleanRel || cleanRel.includes("\0")) continue;
      const target = path.resolve(tmpDir, cleanRel);
      if (!target.startsWith(tmpDir + path.sep)) continue;
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, f.content, "utf-8");
      writtenPaths.push(cleanRel);
    }

    const entryRel =
      (detection.entryFile && writtenPaths.includes(detection.entryFile)
        ? detection.entryFile
        : writtenPaths[0]) || "";

    if (!entryRel) {
      return {
        stdout: "",
        stderr: "Tidak ada berkas sumber yang dapat dijalankan.",
        exitCode: 1,
        durationMs: Date.now() - startedAt,
        compiled: false,
        entryFile: "",
        language: detection.language,
        languageLabel: detection.languageLabel,
      };
    }

    if (detection.language === "c" || detection.language === "cpp") {
      const compiler = detection.language === "cpp" ? "g++" : "gcc";
      const srcFiles = writtenPaths.filter((p) =>
        detection.language === "cpp" ? /\.(cpp|cc|cxx)$/i.test(p) : /\.c$/i.test(p)
      );
      const binPath = path.join(tmpDir, "__clint_out");
      const compileArgs =
        detection.language === "cpp"
          ? ["-std=c++17", "-O1", "-o", binPath, ...srcFiles, "-lm"]
          : ["-std=c11", "-O1", "-o", binPath, ...srcFiles, "-lm"];

      const compileRes = await runSpawnCaptured({
        cmd: compiler,
        args: compileArgs,
        cwd: tmpDir,
        timeoutMs: COMPILE_TIMEOUT_MS,
      });

      if (compileRes.timedOut || compileRes.exitCode !== 0 || !fs.existsSync(binPath)) {
        return {
          stdout: compileRes.stdout,
          stderr: compileRes.timedOut
            ? "Proses kompilasi melebihi batas waktu (12 detik)."
            : compileRes.stderr || "Kompilasi gagal.",
          exitCode: compileRes.exitCode ?? 1,
          durationMs: Date.now() - startedAt,
          compiled: false,
          compilerError: compileRes.stderr || "Kompilasi gagal.",
          entryFile: entryRel,
          language: detection.language,
          languageLabel: detection.languageLabel,
        };
      }

      const execRes = await runSpawnCaptured({
        cmd: binPath,
        args: [],
        cwd: tmpDir,
        stdin: safeStdin,
        timeoutMs: EXEC_TIMEOUT_MS,
      });

      return {
        stdout: execRes.stdout,
        stderr: execRes.timedOut
          ? `${execRes.stderr}\n[Dihentikan: melewati batas waktu 8 detik]`.trim()
          : execRes.stderr,
        exitCode: execRes.timedOut ? 124 : execRes.exitCode,
        durationMs: Date.now() - startedAt,
        compiled: true,
        entryFile: entryRel,
        language: detection.language,
        languageLabel: detection.languageLabel,
      };
    }

    if (detection.language === "python") {
      const execRes = await runSpawnCaptured({
        cmd: "python3",
        args: ["-I", entryRel],
        cwd: tmpDir,
        stdin: safeStdin,
        timeoutMs: EXEC_TIMEOUT_MS,
      });
      return {
        stdout: execRes.stdout,
        stderr: execRes.timedOut
          ? `${execRes.stderr}\n[Dihentikan: melewati batas waktu 8 detik]`.trim()
          : execRes.stderr,
        exitCode: execRes.timedOut ? 124 : execRes.exitCode,
        durationMs: Date.now() - startedAt,
        compiled: true,
        entryFile: entryRel,
        language: detection.language,
        languageLabel: detection.languageLabel,
      };
    }

    if (detection.language === "javascript") {
      const execRes = await runSpawnCaptured({
        cmd: process.execPath,
        args: ["--max-old-space-size=128", entryRel],
        cwd: tmpDir,
        stdin: safeStdin,
        timeoutMs: EXEC_TIMEOUT_MS,
      });
      return {
        stdout: execRes.stdout,
        stderr: execRes.timedOut
          ? `${execRes.stderr}\n[Dihentikan: melewati batas waktu 8 detik]`.trim()
          : execRes.stderr,
        exitCode: execRes.timedOut ? 124 : execRes.exitCode,
        durationMs: Date.now() - startedAt,
        compiled: true,
        entryFile: entryRel,
        language: detection.language,
        languageLabel: detection.languageLabel,
      };
    }

    return {
      stdout: "",
      stderr: `Runtime asli untuk ${detection.languageLabel} tidak terpasang di host.`,
      exitCode: 1,
      durationMs: Date.now() - startedAt,
      compiled: false,
      entryFile: entryRel,
      language: detection.language,
      languageLabel: detection.languageLabel,
    };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup errors
    }
  }
}

export function buildPreviewSynthPrompt(params: {
  files: PreviewSourceFile[];
  detection: PreviewDetection;
  theme: "light" | "dark";
}): { systemInstruction: string; userPrompt: string } {
  const { files, detection, theme } = params;
  const maxTotalChars = 48_000;
  let used = 0;
  const snippets: string[] = [];

  // Prioritize entry / screen / UI / layout / theme files first
  const priorityScore = (p: string) => {
    const l = p.toLowerCase();
    if (/(main\.dart|mainactivity|app\.dart|contentview\.swift|main\.java|main\.kt|main\.cpp|main\.c)$/.test(l)) return 0;
    if (/(screen|page|view|home|dashboard|theme|color|style|layout|widget|ui|component)/.test(l)) return 1;
    if (/(pubspec\.yaml|strings\.xml|colors\.xml|model|data|provider|controller|viewmodel|state)/.test(l)) return 2;
    return 3;
  };

  const sorted = [...files]
    .filter((f) => !/(node_modules\/|dist\/|\.git\/|_test\.|Test\.|\.g\.dart$|\.lock$)/i.test(f.path))
    .sort((a, b) => priorityScore(a.path) - priorityScore(b.path));

  for (const f of sorted) {
    if (used >= maxTotalChars) break;
    const content = (f.content || "").slice(0, Math.min(10_000, maxTotalChars - used));
    used += content.length;
    snippets.push(`=== FILE: ${f.path} ===\n${content}`);
  }

  const isMobile = detection.isMobileFrame;
  const isCli = detection.mode === "synthesized-cli";

  const systemInstruction = isCli
    ? `Kamu adalah mesin eksekutor pratinjau hasil program (${detection.languageLabel}).
Tugasmu adalah menganalisis kode sumber berikut dan menghasilkan SATU dokumen HTML mandiri (tanpa markdown fence) yang menampilkan HASIL OUTPUT PROGRAM SEBENARNYA saat dijalankan di terminal / konsol (bukan daftar file, bukan penjelasan kode!).
Aturan ketat:
1. Kembalikan HANYA HTML lengkap mulai dari <!doctype html> hingga </html>.
2. Buat tampilan konsol output modern bersih dengan font monospace, kontras tinggi (tema ${theme === "dark" ? "gelap #121212" : "terang #FAF9F5"}), menampilkan stdout hasil eksekusi nyata kode secara akurat (perhitungan, teks cetak, tabel ASCII, menu interaktif).
3. Jika program memiliki input pengguna (Scanner/readln/cin/scanf/input), buatkan form input kecil yang benar-benar menjalankan ulang logika program menggunakan JavaScript di dalam halaman!
4. DILARANG menampilkan daftar berkas proyek, tab nama file, path file seperti "lib/app.dart", atau kode mentah.`
    : `Kamu adalah compiler visual presisi tinggi yang menerjemahkan kode aplikasi ${detection.languageLabel} menjadi HASIL TAMPILAN APLIKASI NYATA yang interaktif dalam SATU file HTML+CSS+JS mandiri.
Aturan SANGAT KETAT:
1. Kembalikan HANYA dokumen HTML lengkap mulai dari <!doctype html> sampai </html>, TANPA pembungkus markdown (\`\`\`html).
2. TAMPILKAN HASIL UI ASLI DARI KODE — bukan daftar file, bukan tab nama file (seperti "App / Main / Bootstrap / Constants"), bukan kartu path file (seperti "lib/app.dart"), bukan tombol "</> Kode", dan bukan placeholder generik seperti "Ringkasan Utama / Aktivitas Harian / Simpan Aksi".
3. Ikuti 100% desain, warna, tipografi, nama aplikasi, judul AppBar, teks, item data, ikon SVG inline, tombol, form, kalkulator, grafik, tab navigasi, bottom navigation bar, dan logika interaksi yang ADA DI DALAM KODE SUMBER.
4. Pastikan seluruh fitur utama (navigasi antar layar, tambah/hapus item, tombol aksi, counter, kalkulasi, filter/search, modal/dialog, snackbar/toast, toggle state) BENAR-BENAR berfungsi dengan JavaScript murni inline (tanpa library eksternal/CDN wajib agar selalu tampil instan).
5. ${
        isMobile
          ? `Karena ini adalah aplikasi mobile (${detection.languageLabel}), desain agar mengisi penuh viewport bingkai ponsel (width: 100%, height: 100%, overflow-x: hidden, touch-friendly, tanpa frame HP ganda di dalam HTML!). Gunakan tema ${theme === "dark" ? "gelap" : "terang"} sesuai definisi ThemeData/MaterialTheme di kode (fallback: ${theme}).`
          : `Desain tampilan aplikasi desktop/web yang bersih, responsif, mengisi penuh viewport dengan tema ${theme === "dark" ? "gelap" : "terang"}.`
      }
6. Gunakan hanya CSS inline (<style>) dan JS inline (<script>) mandiri tanpa import eksternal yang bisa gagal dimuat.`;

  const userPrompt = [
    `Bahasa / Framework: ${detection.languageLabel}`,
    `Mode Pratinjau: ${isCli ? "Terminal Output & Interaksi Input" : isMobile ? "Layar Aplikasi Mobile Interaktif" : "Tampilan Hasil Aplikasi Interaktif"}`,
    `Kode Sumber Proyek (${snippets.length} berkas):`,
    snippets.join("\n\n"),
    "",
    "Hasilkan HTML lengkap pratinjau hasil aplikasi yang 100% nyata & interaktif sekarang.",
  ].join("\n");

  return { systemInstruction, userPrompt };
}

export function extractRenderedHtml(raw: string): string {
  const trimmed = (raw || "").trim();
  const fenced = trimmed.match(/```(?:html)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : trimmed).trim();
  const docIdx = candidate.search(/<!doctype\s+html|<html[\s>]/i);
  const html = docIdx >= 0 ? candidate.slice(docIdx) : candidate;
  if (!/<html|<body|<div|<main|<style/i.test(html)) {
    return "";
  }
  return html;
}
