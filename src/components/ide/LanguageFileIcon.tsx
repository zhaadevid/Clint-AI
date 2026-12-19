import React from "react";
import {
  Database,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  Settings,
  Terminal,
} from "lucide-react";
import { cn } from "../../lib/utils";

interface LanguageFileIconProps {
  fileName: string;
  language?: string;
  className?: string;
}

interface LangBadgeSpec {
  label: string;
  bg: string;
  fg: string;
}

function resolveLangBadge(fileName: string, language?: string): LangBadgeSpec | null {
  const lower = fileName.toLowerCase();
  const ext = lower.includes(".") ? lower.split(".").pop() || "" : "";

  if (lower === "dockerfile" || lower.endsWith(".dockerfile")) {
    return { label: "DK", bg: "#2496ED", fg: "#FFFFFF" };
  }
  if (lower === "pubspec.yaml" || ext === "yaml" || ext === "yml") {
    return { label: "YM", bg: "#CB171E", fg: "#FFFFFF" };
  }
  if (lower.startsWith(".env")) {
    return { label: "EV", bg: "#4B5563", fg: "#FBBF24" };
  }

  switch (ext) {
    case "ts":
      return { label: "TS", bg: "#3178C6", fg: "#FFFFFF" };
    case "tsx":
      return { label: "TX", bg: "#0284C7", fg: "#FFFFFF" };
    case "js":
    case "mjs":
    case "cjs":
      return { label: "JS", bg: "#F7DF1E", fg: "#1F1E1C" };
    case "jsx":
      return { label: "JX", bg: "#38BDF8", fg: "#0F172A" };
    case "java":
      return { label: "J", bg: "#E76F00", fg: "#FFFFFF" };
    case "kt":
    case "kts":
      return { label: "KT", bg: "#7F52FF", fg: "#FFFFFF" };
    case "dart":
      return { label: "DT", bg: "#0175C2", fg: "#FFFFFF" };
    case "swift":
      return { label: "SW", bg: "#F05138", fg: "#FFFFFF" };
    case "py":
    case "pyw":
      return { label: "PY", bg: "#3776AB", fg: "#FFD43B" };
    case "go":
      return { label: "GO", bg: "#00ADD8", fg: "#FFFFFF" };
    case "rs":
      return { label: "RS", bg: "#B7410E", fg: "#FFFFFF" };
    case "php":
      return { label: "HP", bg: "#777BB4", fg: "#FFFFFF" };
    case "rb":
      return { label: "RB", bg: "#CC342D", fg: "#FFFFFF" };
    case "c":
    case "h":
      return { label: "C", bg: "#555555", fg: "#FFFFFF" };
    case "cpp":
    case "cc":
    case "cxx":
    case "hpp":
      return { label: "C+", bg: "#00599C", fg: "#FFFFFF" };
    case "cs":
      return { label: "C#", bg: "#512BD4", fg: "#FFFFFF" };
    case "html":
    case "htm":
      return { label: "HT", bg: "#E34F26", fg: "#FFFFFF" };
    case "css":
      return { label: "CS", bg: "#1572B6", fg: "#FFFFFF" };
    case "scss":
    case "sass":
    case "less":
      return { label: "SC", bg: "#CC6699", fg: "#FFFFFF" };
    case "json":
    case "arb":
      return { label: "{}", bg: "#D97706", fg: "#FFFFFF" };
    case "vue":
      return { label: "VU", bg: "#42B883", fg: "#FFFFFF" };
    case "svelte":
      return { label: "SV", bg: "#FF3E00", fg: "#FFFFFF" };
    case "xml":
      return { label: "XM", bg: "#EA580C", fg: "#FFFFFF" };
    case "gradle":
    case "groovy":
      return { label: "GR", bg: "#02303A", fg: "#4298B8" };
    case "md":
    case "mdx":
      return { label: "MD", bg: "#475569", fg: "#FFFFFF" };
    case "apk":
      return { label: "AK", bg: "#3DDC84", fg: "#0F172A" };
    default:
      break;
  }

  if (language === "typescript" || language === "tsx") {
    return { label: "TS", bg: "#3178C6", fg: "#FFFFFF" };
  }
  if (language === "javascript" || language === "jsx") {
    return { label: "JS", bg: "#F7DF1E", fg: "#1F1E1C" };
  }
  if (language === "python") {
    return { label: "PY", bg: "#3776AB", fg: "#FFD43B" };
  }
  if (language === "java") {
    return { label: "J", bg: "#E76F00", fg: "#FFFFFF" };
  }
  if (language === "dart") {
    return { label: "DT", bg: "#0175C2", fg: "#FFFFFF" };
  }
  return null;
}

export const LanguageFileIcon: React.FC<LanguageFileIconProps> = ({
  fileName,
  language,
  className,
}) => {
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  const badge = resolveLangBadge(fileName, language);

  if (badge) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex items-center justify-center w-4 h-4 rounded-[4px] font-mono font-bold leading-none tracking-tighter shrink-0 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)]",
          badge.label.length === 1 ? "text-[10px]" : "text-[7.5px]",
          className
        )}
        style={{ backgroundColor: badge.bg, color: badge.fg }}
      >
        {badge.label}
      </span>
    );
  }

  if (["sh", "bash", "zsh", "ps1", "bat", "cmd"].includes(ext) || language === "bash" || language === "shell") {
    return <Terminal className={cn("w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0", className)} />;
  }
  if (ext === "sql" || language === "sql") {
    return <Database className={cn("w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0", className)} />;
  }
  if (["png", "jpg", "jpeg", "gif", "webp", "svg", "ico", "avif"].includes(ext)) {
    return <FileImage className={cn("w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0", className)} />;
  }
  if (ext === "csv") {
    return <FileSpreadsheet className={cn("w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0", className)} />;
  }
  if (["toml", "ini", "properties", "conf", "lock"].includes(ext)) {
    return <Settings className={cn("w-4 h-4 text-[var(--claude-text-muted)] shrink-0", className)} />;
  }
  if (language && language !== "text" && language !== "plaintext") {
    return <FileCode2 className={cn("w-4 h-4 text-[var(--claude-accent)] shrink-0", className)} />;
  }
  return <FileText className={cn("w-4 h-4 text-[var(--claude-text-muted)] shrink-0", className)} />;
};

export const ExplorerFolderIcon: React.FC<{ expanded?: boolean; className?: string }> = ({
  expanded = false,
  className,
}) =>
  expanded ? (
    <FolderOpen className={cn("w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0", className)} />
  ) : (
    <Folder className={cn("w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0", className)} />
  );
