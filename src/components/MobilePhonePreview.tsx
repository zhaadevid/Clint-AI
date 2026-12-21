import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  BatteryCharging,
  CheckCircle2,
  Loader2,
  Play,
  RefreshCw,
  Signal,
  Terminal,
  Wifi,
} from "lucide-react";
import { apiFetch } from "../lib/firebaseAuth";
import { cn } from "../lib/utils";
import { isMobileWorkspaceFilePath } from "../utils/projectReset";

export type MobileFramework = "flutter" | "kotlin" | "java" | "mobile";

export interface MobileFileDoc {
  path: string;
  content: string;
  language?: string;
}

export interface CliExecutionPayload {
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

export interface PreviewResultResponse {
  kind: "html" | "synthesized-console" | "console";
  language: string;
  languageLabel: string;
  isMobileFrame: boolean;
  html?: string;
  execution?: CliExecutionPayload;
  cached?: boolean;
  error?: string;
}

export function isPreviewableNonWebPath(filePath: string): boolean {
  const clean = (filePath || "").trim().replace(/\\/g, "/");
  if (!clean) return false;
  return (
    isMobileWorkspaceFilePath(clean) ||
    /\.(c|h|cpp|cc|cxx|hpp|py|go|rs|cs|php|rb|sql)$/i.test(clean)
  );
}

export function isPreviewableCodeLanguage(lang: string): boolean {
  const l = (lang || "").trim().toLowerCase();
  return [
    "dart",
    "flutter",
    "kotlin",
    "kt",
    "kts",
    "java",
    "swift",
    "cpp",
    "c++",
    "cc",
    "cxx",
    "hpp",
    "c",
    "h",
    "python",
    "py",
    "go",
    "golang",
    "rust",
    "rs",
    "csharp",
    "cs",
    "c#",
    "php",
    "ruby",
    "rb",
    "xml",
    "javascript",
    "js",
    "mjs",
    "cjs",
    "typescript",
    "ts",
  ].includes(l);
}

export function isMobileCodeLanguage(lang: string): boolean {
  const l = (lang || "").trim().toLowerCase();
  return ["dart", "flutter", "kotlin", "kt", "swift", "xml"].includes(l);
}

export function detectProjectLanguageLabel(allFilePaths: string[]): string {
  if (
    allFilePaths.some(
      (p) => p === "pubspec.yaml" || p.endsWith("/pubspec.yaml") || /\.dart$/i.test(p)
    )
  ) {
    return "Flutter · Dart";
  }
  if (allFilePaths.some((p) => /\.swift$/i.test(p))) return "Swift · iOS";
  if (allFilePaths.some((p) => /\.kt$/i.test(p))) return "Kotlin";
  if (allFilePaths.some((p) => /\.java$/i.test(p))) return "Java";
  if (allFilePaths.some((p) => /\.(cpp|cc|cxx|hpp)$/i.test(p))) return "C++";
  if (allFilePaths.some((p) => /\.(c|h)$/i.test(p))) return "C";
  if (allFilePaths.some((p) => /\.py$/i.test(p))) return "Python";
  if (allFilePaths.some((p) => /\.go$/i.test(p))) return "Go";
  if (allFilePaths.some((p) => /\.rs$/i.test(p))) return "Rust";
  if (allFilePaths.some((p) => /\.cs$/i.test(p))) return "C#";
  if (allFilePaths.some((p) => /\.php$/i.test(p))) return "PHP";
  if (allFilePaths.some((p) => /\.rb$/i.test(p))) return "Ruby";
  return "Pratinjau Hasil";
}

export const PhoneDeviceFrame: React.FC<{
  children: React.ReactNode;
  darkScreen?: boolean;
  className?: string;
}> = ({ children, darkScreen = false, className }) => {
  return (
    <div
      className={cn(
        "relative mx-auto flex flex-col w-[332px] sm:w-[366px] max-w-full h-[min(100%,710px)] min-h-[520px] rounded-[42px] p-[9px] bg-gradient-to-b from-[#2A2926] via-[#1C1B19] to-[#121110] shadow-[0_24px_60px_-14px_rgba(0,0,0,0.45),0_0_0_1px_rgba(255,255,255,0.12)_inset] select-none shrink-0",
        className
      )}
    >
      <span
        aria-hidden="true"
        className="hidden sm:block absolute -left-[3px] top-24 w-[3px] h-8 rounded-l bg-[#33322E]"
      />
      <span
        aria-hidden="true"
        className="hidden sm:block absolute -left-[3px] top-36 w-[3px] h-12 rounded-l bg-[#33322E]"
      />
      <span
        aria-hidden="true"
        className="hidden sm:block absolute -right-[3px] top-28 w-[3px] h-14 rounded-r bg-[#33322E]"
      />

      <div
        className={cn(
          "flex-1 flex flex-col min-h-0 w-full rounded-[34px] overflow-hidden border border-black/30",
          darkScreen ? "bg-[#161514] text-[#ECEAE4]" : "bg-white text-[#1F1E1C]"
        )}
      >
        {/* Status Bar */}
        <div
          className={cn(
            "relative flex items-center justify-between px-6 pt-2.5 pb-2 text-[11px] font-semibold tracking-tight shrink-0",
            darkScreen ? "bg-[#161514] text-[#ECEAE4]" : "bg-white text-[#1F1E1C]"
          )}
        >
          <span className="tabular-nums">09:41</span>
          <div
            aria-hidden="true"
            className="absolute left-1/2 -translate-x-1/2 top-2 w-[92px] h-[22px] rounded-full bg-[#0D0D0C] flex items-center justify-end pr-2.5 shadow-inner"
          >
            <span className="w-2 h-2 rounded-full bg-[#1E293B] ring-1 ring-white/10" />
          </div>
          <div className="flex items-center gap-1.5">
            <Signal className="w-3 h-3" />
            <Wifi className="w-3 h-3" />
            <BatteryCharging className="w-3.5 h-3.5" />
          </div>
        </div>

        {/* Viewport */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {children}
        </div>

        {/* Home Indicator */}
        <div
          className={cn(
            "h-5 flex items-center justify-center shrink-0",
            darkScreen ? "bg-[#161514]" : "bg-white"
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "w-28 h-1 rounded-full",
              darkScreen ? "bg-white/25" : "bg-black/20"
            )}
          />
        </div>
      </div>
    </div>
  );
};

interface ResultPreviewSurfaceProps {
  theme: "light" | "dark";
  taskId?: string;
  allFilePaths?: string[];
  code?: string;
  language?: string;
  filename?: string;
  refreshKey?: number;
  className?: string;
}

export const ResultPreviewSurface: React.FC<ResultPreviewSurfaceProps> = ({
  theme,
  taskId,
  allFilePaths = [],
  code,
  language,
  filename,
  refreshKey = 0,
  className,
}) => {
  const isDark = theme === "dark";
  const [result, setResult] = useState<PreviewResultResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stdinValue, setStdinValue] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  const labelHint = useMemo(() => {
    if (allFilePaths.length > 0) return detectProjectLanguageLabel(allFilePaths);
    if (language) {
      const l = language.toLowerCase();
      if (l === "dart" || l === "flutter") return "Flutter · Dart";
      if (l === "kt" || l === "kotlin") return "Kotlin";
      if (l === "java") return "Java";
      if (l === "cpp" || l === "c++" || l === "cc") return "C++";
      if (l === "c") return "C";
      if (l === "py" || l === "python") return "Python";
      if (l === "swift") return "Swift · iOS";
      if (l === "go" || l === "golang") return "Go";
      if (l === "rs" || l === "rust") return "Rust";
      if (l === "cs" || l === "csharp") return "C#";
      if (l === "php") return "PHP";
      if (l === "rb" || l === "ruby") return "Ruby";
      return language.toUpperCase();
    }
    return "Pratinjau Hasil";
  }, [allFilePaths, language]);

  const filesSig = useMemo(() => {
    if (taskId) return `ws:${taskId}:${allFilePaths.join(",")}:${refreshKey}`;
    return `code:${language || ""}:${filename || ""}:${(code || "").length}:${refreshKey}`;
  }, [taskId, allFilePaths, language, filename, code, refreshKey]);

  const runPreview = useCallback(
    async (options?: { forceRefresh?: boolean; stdin?: string }) => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setError(null);
      try {
        const endpoint = taskId
          ? `/api/workspace/${encodeURIComponent(taskId)}/preview-result`
          : "/api/preview/code-result";

        const body = taskId
          ? {
              theme,
              forceRefresh: Boolean(options?.forceRefresh),
              stdin: options?.stdin ?? stdinValue,
            }
          : {
              code: code || "",
              language: language || "",
              filename: filename || "",
              theme,
              forceRefresh: Boolean(options?.forceRefresh),
              stdin: options?.stdin ?? stdinValue,
            };

        const res = await apiFetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        const data = (await res.json().catch(() => ({}))) as PreviewResultResponse;
        if (!res.ok) {
          throw new Error(
            data.error || `Gagal menjalankan pratinjau hasil (HTTP ${res.status}).`
          );
        }
        if (!controller.signal.aborted) {
          setResult(data);
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setError(
          err instanceof Error
            ? err.message
            : "Terjadi kendala saat menyiapkan pratinjau hasil."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [taskId, code, language, filename, theme, stdinValue]
  );

  useEffect(() => {
    void runPreview({ forceRefresh: false });
    return () => {
      abortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filesSig, theme]);

  if (loading && !result) {
    return (
      <div
        className={cn(
          "flex-1 h-full w-full flex flex-col items-center justify-center p-6 text-center gap-3",
          isDark ? "bg-[#161514] text-[#ECEAE4]" : "bg-[#FAF9F5] text-[#1F1E1C]",
          className
        )}
      >
        <Loader2 className="w-7 h-7 animate-spin text-[#C25A38] dark:text-[#D97757]" />
        <div className="space-y-1">
          <p className="text-[13.5px] font-medium">
            Menyiapkan pratinjau {labelHint}...
          </p>
          <p
            className={cn(
              "text-[12px] max-w-[260px] leading-relaxed",
              isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"
            )}
          >
            Merender tampilan hasil dan logika langsung dari kode sumber proyek.
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div
        className={cn(
          "flex-1 h-full w-full flex flex-col items-center justify-center p-6 text-center gap-4",
          isDark ? "bg-[#161514] text-[#ECEAE4]" : "bg-[#FAF9F5] text-[#1F1E1C]",
          className
        )}
      >
        <AlertCircle className="w-8 h-8 text-red-500" />
        <div className="space-y-1 max-w-xs">
          <p className="text-[13.5px] font-semibold">
            Pratinjau {labelHint} gagal dimuat
          </p>
          <p
            className={cn(
              "text-[12px] leading-relaxed",
              isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
            )}
          >
            {error}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void runPreview({ forceRefresh: true })}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#C25A38] hover:bg-[#AE4D2D] px-4 py-2 text-xs font-medium text-white transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Coba Lagi</span>
        </button>
      </div>
    );
  }

  if (result?.kind === "console" && result.execution) {
    const exec = result.execution;
    const isOk = exec.exitCode === 0 && exec.compiled;

    return (
      <div
        className={cn(
          "flex-1 h-full w-full flex flex-col min-h-0",
          isDark ? "bg-[#121211] text-[#ECEAE4]" : "bg-[#1A1A18] text-[#F1EFEA]",
          className
        )}
      >
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-white/10 bg-[#1B1A18] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Terminal className="w-3.5 h-3.5 text-[#D97757] shrink-0" />
            <span className="text-[12px] font-semibold truncate">
              {exec.languageLabel}
            </span>
            {exec.entryFile && (
              <span className="text-[11px] font-mono text-white/50 truncate hidden sm:inline">
                {exec.entryFile}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={cn(
                "inline-flex items-center gap-1 text-[11px] font-mono tabular-nums",
                isOk ? "text-emerald-400" : "text-red-400"
              )}
            >
              {isOk ? (
                <CheckCircle2 className="w-3 h-3" />
              ) : (
                <AlertCircle className="w-3 h-3" />
              )}
              <span>
                {exec.compiled ? `exit ${exec.exitCode ?? 0}` : "compile error"} ·{" "}
                {exec.durationMs}ms
              </span>
            </span>
            <button
              type="button"
              disabled={loading}
              onClick={() => void runPreview({ forceRefresh: true })}
              className="inline-flex items-center gap-1 rounded-md bg-[#C25A38] hover:bg-[#AE4D2D] px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Play className="w-3 h-3" />
              )}
              <span>Jalankan</span>
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto p-4 font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap break-words select-text">
          {exec.stdout ? (
            <div className="text-[#F1EFEA]">{exec.stdout}</div>
          ) : !exec.stderr ? (
            <div className="text-white/45 italic">
              (Program selesai tanpa mencetak output)
            </div>
          ) : null}

          {exec.stderr && (
            <div className="mt-3 pt-3 border-t border-red-500/25 text-red-300">
              {exec.stderr}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runPreview({ forceRefresh: true, stdin: stdinValue });
          }}
          className="shrink-0 flex items-center gap-2 px-3 py-2 border-t border-white/10 bg-[#1B1A18]"
        >
          <span className="text-[11px] font-mono text-white/45 shrink-0">
            stdin &gt;
          </span>
          <input
            type="text"
            value={stdinValue}
            onChange={(e) => setStdinValue(e.target.value)}
            placeholder="Input opsional untuk program (Enter untuk jalankan ulang)..."
            className="flex-1 min-w-0 bg-transparent text-[12px] font-mono text-white placeholder:text-white/35 outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="text-[11px] font-medium text-[#D97757] hover:text-[#E59277] disabled:opacity-50 shrink-0 cursor-pointer"
          >
            Kirim
          </button>
        </form>
      </div>
    );
  }

  const html = result?.html || "";
  return (
    <div className={cn("relative flex-1 h-full w-full min-h-0 flex flex-col", className)}>
      {loading && (
        <div className="absolute top-2 right-2 z-20 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 text-[11px] text-white backdrop-blur-xs">
          <Loader2 className="w-3 h-3 animate-spin" />
          <span>Memperbarui...</span>
        </div>
      )}
      <iframe
        title={`Pratinjau Hasil ${result?.languageLabel || labelHint}`}
        sandbox="allow-scripts allow-forms"
        srcDoc={html}
        className="w-full h-full flex-1 border-0 bg-white"
      />
    </div>
  );
};
