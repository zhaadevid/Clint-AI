import React, { useEffect, useState, useMemo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faXmark,
  faCopy,
  faCheck,
  faCode,
  faEye,
} from "@fortawesome/free-solid-svg-icons";
import { ArtifactItem } from "../types/chat";
import { isCrossOriginUrl, isSafeHttpUrl } from "../utils/domains";
import { apiFetch } from "../lib/firebaseAuth";
import {
  MobileFileDoc,
  PhoneDeviceFrame,
  ResultPreviewSurface,
  isMobileCodeLanguage,
  isPreviewableCodeLanguage,
} from "./MobilePhonePreview";
import { isMobileWorkspaceFilePath } from "../utils/projectReset";
import {
  renderHighlightedCode,
  renderHighlightedLine,
} from "../utils/syntaxHighlight";

interface ArtifactPanelProps {
  artifact: ArtifactItem;
  theme?: "light" | "dark";
  onClose: () => void;
}

function isAllowedPreviewUrl(raw: string | undefined): raw is string {
  if (!raw || typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith("/preview/") || trimmed.startsWith("/p/")) &&
    !trimmed.startsWith("//")
  ) {
    return true;
  }
  if (!isSafeHttpUrl(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const isOfficialHost =
      host === "clintai.biz.id" || host === "www.clintai.biz.id";
    const isSameOrigin =
      typeof window !== "undefined" && parsed.origin === window.location.origin;
    return isSameOrigin || (isOfficialHost && parsed.protocol === "https:");
  } catch {
    return false;
  }
}

function sanitizeSvgMarkup(rawSvg: string): string {
  return rawSvg
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<script\b[^>]*\/?>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(?:href|xlink:href)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, "");
}

function supportsPreview(artifact: ArtifactItem): boolean {
  if (artifact.kind === "mobile") return true;
  if (isAllowedPreviewUrl(artifact.previewUrl)) return true;
  const l = artifact.language.toLowerCase();
  return (
    ["html", "htm", "svg", "markdown", "md"].includes(l) ||
    isPreviewableCodeLanguage(l)
  );
}

/**
 * Bundles sibling CSS and JS code blocks from the same assistant reply into standalone HTML
 * so srcDoc preview renders styles and interactivity together with index.html.
 */
function buildBundledHtmlDoc(
  htmlCode: string,
  siblingFiles?: ArtifactItem["siblingFiles"]
): string {
  if (!siblingFiles || siblingFiles.length === 0) {
    return htmlCode;
  }

  let bundled = htmlCode;
  const cssBlocks = siblingFiles.filter((f) => f.language === "css");
  const jsBlocks = siblingFiles.filter(
    (f) => f.language === "js" || f.language === "javascript"
  );
  const usedCss = new Set<number>();
  const usedJs = new Set<number>();

  bundled = bundled.replace(
    /<link\b[^>]*rel=["']?stylesheet["']?[^>]*href=["']([^"']+)["'][^>]*\/?>/gi,
    (fullTag, href: string) => {
      if (/^(?:https?:)?\/\//i.test(href)) return fullTag;
      const cleanHref = href.replace(/^\.\//, "").toLowerCase();
      const idx = cssBlocks.findIndex(
        (b, i) =>
          !usedCss.has(i) &&
          b.name &&
          (b.name.toLowerCase() === cleanHref ||
            cleanHref.endsWith(`/${b.name.toLowerCase()}`))
      );
      const targetIdx = idx >= 0 ? idx : cssBlocks.findIndex((_, i) => !usedCss.has(i));
      if (targetIdx < 0) return fullTag;
      usedCss.add(targetIdx);
      return `<style>\n${cssBlocks[targetIdx].code}\n</style>`;
    }
  );

  bundled = bundled.replace(
    /<script\b([^>]*)src=["']([^"']+)["']([^>]*)>\s*<\/script>/gi,
    (fullTag, pre: string, src: string, post: string) => {
      if (/^(?:https?:)?\/\//i.test(src)) return fullTag;
      const cleanSrc = src.replace(/^\.\//, "").toLowerCase();
      const idx = jsBlocks.findIndex(
        (b, i) =>
          !usedJs.has(i) &&
          b.name &&
          (b.name.toLowerCase() === cleanSrc ||
            cleanSrc.endsWith(`/${b.name.toLowerCase()}`))
      );
      const targetIdx = idx >= 0 ? idx : jsBlocks.findIndex((_, i) => !usedJs.has(i));
      if (targetIdx < 0) return fullTag;
      usedJs.add(targetIdx);
      const safeAttrs = `${pre} ${post}`.replace(/\btype=["']module["']/gi, "").trim();
      return `<script ${safeAttrs}>\n${jsBlocks[targetIdx].code}\n</script>`;
    }
  );

  const remainingCss = cssBlocks
    .filter((_, i) => !usedCss.has(i))
    .map((b) => `<style>\n${b.code}\n</style>`)
    .join("\n");
  if (remainingCss) {
    bundled = /<\/head>/i.test(bundled)
      ? bundled.replace(/<\/head>/i, `${remainingCss}\n</head>`)
      : `${remainingCss}\n${bundled}`;
  }

  const remainingJs = jsBlocks
    .filter((_, i) => !usedJs.has(i))
    .map((b) => `<script>\n${b.code}\n</script>`)
    .join("\n");
  if (remainingJs) {
    bundled = /<\/body>/i.test(bundled)
      ? bundled.replace(/<\/body>/i, `${remainingJs}\n</body>`)
      : `${bundled}\n${remainingJs}`;
  }

  return bundled;
}

function pickPreferredMobileFile(paths: string[]): string | null {
  if (paths.length === 0) return null;
  const preferred = [
    "lib/main.dart",
    "app/src/main/java/MainActivity.kt",
    "app/src/main/java/MainActivity.java",
    "MainActivity.kt",
    "MainActivity.java",
    "pubspec.yaml",
  ];
  for (const p of preferred) {
    const exact = paths.find((candidate) => candidate === p);
    if (exact) return exact;
  }
  return (
    paths.find((p) => /\.(dart|kt|kts|java)$/i.test(p)) ||
    paths.find((p) => /^res\/layout\/.+\.xml$/i.test(p)) ||
    paths[0]
  );
}

export const ArtifactPanel: React.FC<ArtifactPanelProps> = ({
  artifact,
  theme = "light",
  onClose,
}) => {
  const isMobileArtifact = artifact.kind === "mobile" && Boolean(artifact.taskId);
  const safePreviewUrl = !isMobileArtifact && isAllowedPreviewUrl(artifact.previewUrl)
    ? artifact.previewUrl.trim()
    : undefined;
  const canPreview = supportsPreview(artifact);

  const [mobileFilePaths, setMobileFilePaths] = useState<string[]>(() =>
    (artifact.workspaceFiles || []).map((f) => f.path)
  );
  const [mobileFilesMap, setMobileFilesMap] = useState<Record<string, MobileFileDoc>>({});
  const [selectedMobilePath, setSelectedMobilePath] = useState<string | null>(() =>
    pickPreferredMobileFile((artifact.workspaceFiles || []).map((f) => f.path))
  );

  const mobileFilesSig = (artifact.workspaceFiles || [])
    .map((f) => `${f.path}:${f.size}`)
    .join("|");

  useEffect(() => {
    if (!isMobileArtifact || !artifact.taskId) return;
    let active = true;
    const taskId = artifact.taskId;

    const loadMobileWorkspace = async () => {
      let paths = (artifact.workspaceFiles || []).map((f) => f.path);
      try {
        const treeRes = await apiFetch(
          `/api/workspace/${encodeURIComponent(taskId)}/tree?appType=Mobile%20App`
        );
        if (treeRes.ok) {
          const data = (await treeRes.json()) as {
            entries?: Array<{ path: string; type: string }>;
          };
          if (Array.isArray(data.entries)) {
            const diskPaths = data.entries
              .filter((e) => e.type === "file")
              .map((e) => e.path);
            if (diskPaths.length > 0) {
              paths = diskPaths;
            }
          }
        }
      } catch {
        // Fallback to workspaceFiles passed in artifact
      }

      if (!active) return;
      setMobileFilePaths(paths);
      setSelectedMobilePath((prev) =>
        prev && paths.includes(prev) ? prev : pickPreferredMobileFile(paths)
      );

      const preloadTargets = paths
        .filter(
          (p) =>
            isMobileWorkspaceFilePath(p) ||
            /^res\/.*\.xml$/i.test(p) ||
            /build\.gradle(\.kts)?$/i.test(p) ||
            /pubspec\.yaml$/i.test(p)
        )
        .slice(0, 20);

      await Promise.all(
        preloadTargets.map(async (filePath) => {
          try {
            const res = await apiFetch(
              `/api/workspace/${encodeURIComponent(taskId)}/files?path=${encodeURIComponent(filePath)}&appType=Mobile%20App`
            );
            if (!res.ok || !active) return;
            const fileData = (await res.json()) as {
              path: string;
              content: string;
              language?: string;
            };
            if (!active || typeof fileData.content !== "string") return;
            setMobileFilesMap((prev) => ({
              ...prev,
              [filePath]: {
                path: fileData.path || filePath,
                content: fileData.content,
                language: fileData.language || "text",
              },
            }));
          } catch {
            // Skip unreadable file
          }
        })
      );
    };

    void loadMobileWorkspace();
    return () => {
      active = false;
    };
  }, [isMobileArtifact, artifact.id, artifact.taskId, mobileFilesSig]);

  // Lazy-fetch selected mobile file if clicked after initial preload
  useEffect(() => {
    if (!isMobileArtifact || !artifact.taskId || !selectedMobilePath) return;
    if (mobileFilesMap[selectedMobilePath]) return;
    let active = true;
    void apiFetch(
      `/api/workspace/${encodeURIComponent(artifact.taskId)}/files?path=${encodeURIComponent(selectedMobilePath)}&appType=Mobile%20App`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          fileData: { path?: string; content?: string; language?: string } | null
        ) => {
          if (!active || !fileData || typeof fileData.content !== "string") return;
          setMobileFilesMap((prev) => ({
            ...prev,
            [selectedMobilePath]: {
              path: fileData.path || selectedMobilePath,
              content: fileData.content!,
              language: fileData.language || "text",
            },
          }));
        }
      )
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [isMobileArtifact, artifact.taskId, selectedMobilePath, mobileFilesMap]);

  const activeMobileDoc = selectedMobilePath
    ? mobileFilesMap[selectedMobilePath]
    : undefined;
  const displayCode = isMobileArtifact
    ? activeMobileDoc?.content || ""
    : artifact.code;
  const displayLanguage = isMobileArtifact
    ? activeMobileDoc?.language || artifact.language
    : artifact.language;

  const hasCode = isMobileArtifact
    ? mobileFilePaths.length > 0
    : displayCode.trim().length > 0;
  const [tab, setTab] = useState<"preview" | "code">(canPreview ? "preview" : "code");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setTab(canPreview ? "preview" : "code");
    setCopied(false);
  }, [artifact.id, canPreview]);

  const activeTab = !canPreview ? "code" : !hasCode ? "preview" : tab;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(displayCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const lines = useMemo(() => displayCode.split("\n"), [displayCode]);

  const svgDoc = useMemo(
    () => `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline';" />
    <style>
      html, body { margin: 0; height: 100%; display: flex; align-items: center; justify-content: center; background: #ffffff; }
      svg { max-width: 92%; max-height: 92%; height: auto; }
    </style>
  </head>
  <body>${sanitizeSvgMarkup(artifact.code)}</body>
</html>`,
    [artifact.code]
  );

  const htmlDoc = useMemo(() => {
    const lang = artifact.language.toLowerCase();
    if (lang === "svg") return svgDoc;
    return buildBundledHtmlDoc(artifact.code, artifact.siblingFiles);
  }, [artifact.code, artifact.language, artifact.siblingFiles, svgDoc]);

  return (
    <aside
      className={`fixed inset-0 lg:static z-50 lg:z-auto flex flex-col w-full shrink-0 bg-[var(--claude-surface)] border-l border-[var(--claude-border)] h-full ${
        isMobileArtifact ? "lg:w-[48%] xl:w-[50%]" : "lg:w-[46%] xl:w-[48%]"
      }`}
      aria-label="Panel Pratinjau"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-[var(--claude-border)] bg-[var(--claude-sidebar)]/60">
        {canPreview && hasCode ? (
          <div className="relative grid grid-cols-2 p-0.5 rounded-full bg-[var(--claude-bubble)] border border-[var(--claude-border)]">
            <span
              aria-hidden="true"
              className={`absolute inset-y-0.5 left-0.5 w-[calc(50%-2px)] rounded-full bg-[var(--claude-surface)] shadow-xs transition-transform duration-200 ease-out ${
                activeTab === "code" ? "translate-x-full" : "translate-x-0"
              }`}
            />
            <button
              type="button"
              onClick={() => setTab("preview")}
              className={`relative z-10 inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === "preview"
                  ? "text-[var(--claude-text)]"
                  : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
              }`}
            >
              <FontAwesomeIcon icon={faEye} className="text-[11px]" />
              <span>Pratinjau</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("code")}
              className={`relative z-10 inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === "code"
                  ? "text-[var(--claude-text)]"
                  : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
              }`}
            >
              <FontAwesomeIcon icon={faCode} className="text-[11px]" />
              <span>Kode</span>
            </button>
          </div>
        ) : canPreview ? (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--claude-bubble)] border border-[var(--claude-border)] text-xs font-medium text-[var(--claude-text)]">
            <FontAwesomeIcon icon={faEye} className="text-[11px] text-[var(--claude-accent)]" />
            <span>Pratinjau</span>
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--claude-bubble)] border border-[var(--claude-border)] text-xs font-medium text-[var(--claude-text)]">
            <FontAwesomeIcon icon={faCode} className="text-[11px]" />
            <span>Kode</span>
          </div>
        )}

        <div className="flex items-center gap-1.5 shrink-0 min-w-0">
          {isMobileArtifact && activeTab === "code" && mobileFilePaths.length > 0 && (
            <select
              value={selectedMobilePath || ""}
              onChange={(e) => setSelectedMobilePath(e.target.value)}
              aria-label="Pilih berkas kode"
              className="max-w-[175px] sm:max-w-[230px] h-8 px-2.5 rounded-lg border border-[var(--claude-border)] bg-[var(--claude-surface)] text-xs font-mono text-[var(--claude-text)] truncate outline-none"
            >
              {mobileFilePaths.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          )}

          {activeTab === "code" && displayCode.trim().length > 0 && (
            <button
              type="button"
              onClick={handleCopy}
              className="w-8 h-8 flex items-center justify-center rounded-full text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors"
              title="Salin kode"
              aria-label="Salin kode"
            >
              <FontAwesomeIcon
                icon={copied ? faCheck : faCopy}
                className={`text-[13.5px] ${
                  copied ? "text-emerald-600 dark:text-emerald-400" : ""
                }`}
              />
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-full text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors"
            title="Tutup pratinjau"
            aria-label="Tutup pratinjau"
          >
            <FontAwesomeIcon icon={faXmark} className="text-[14px]" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        {activeTab === "preview" && canPreview ? (
          isMobileArtifact ? (
            <div className="min-h-full w-full flex items-center justify-center p-4 sm:p-6 bg-[var(--claude-bg)]">
              <PhoneDeviceFrame darkScreen={theme === "dark"}>
                <ResultPreviewSurface
                  taskId={artifact.taskId}
                  allFilePaths={mobileFilePaths}
                  theme={theme}
                />
              </PhoneDeviceFrame>
            </div>
          ) : safePreviewUrl ? (
            <iframe
              title={artifact.title}
              sandbox={
                isCrossOriginUrl(safePreviewUrl)
                  ? "allow-scripts allow-forms allow-same-origin allow-popups"
                  : "allow-scripts allow-forms allow-modals allow-popups"
              }
              src={safePreviewUrl}
              className="w-full h-full bg-white border-0"
            />
          ) : artifact.language.toLowerCase() === "markdown" ||
          artifact.language.toLowerCase() === "md" ? (
            <div className="p-6 prose-sm max-w-none font-serif text-[16px] leading-[1.7] text-[var(--claude-text)] space-y-3">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {artifact.code}
              </ReactMarkdown>
            </div>
          ) : isPreviewableCodeLanguage(artifact.language) &&
            !["html", "htm", "svg"].includes(artifact.language.toLowerCase()) ? (
            isMobileCodeLanguage(artifact.language) ? (
              <div className="min-h-full w-full flex items-center justify-center p-4 sm:p-6 bg-[var(--claude-bg)]">
                <PhoneDeviceFrame darkScreen={theme === "dark"}>
                  <ResultPreviewSurface
                    code={artifact.code}
                    language={artifact.language}
                    filename={artifact.title}
                    theme={theme}
                  />
                </PhoneDeviceFrame>
              </div>
            ) : (
              <ResultPreviewSurface
                code={artifact.code}
                language={artifact.language}
                filename={artifact.title}
                theme={theme}
              />
            )
          ) : (
            <iframe
              title={artifact.title}
              sandbox={
                artifact.language.toLowerCase() === "svg"
                  ? ""
                  : "allow-scripts allow-forms allow-modals allow-popups"
              }
              srcDoc={htmlDoc}
              className="w-full h-full bg-white border-0"
            />
          )
        ) : lines.length > 1200 ? (
          <pre className="p-4 font-mono text-[13px] leading-[1.6] text-[var(--claude-text)] bg-[#F7F6F2] dark:bg-[#1D1D1B] min-h-full overflow-x-auto m-0">
            <code>{renderHighlightedCode(displayCode, displayLanguage)}</code>
          </pre>
        ) : (
          <div className="p-4 font-mono text-[13px] leading-[1.6] text-[var(--claude-text)] bg-[#F7F6F2] dark:bg-[#1D1D1B] min-h-full overflow-x-auto">
            <table className="w-full border-collapse">
              <tbody>
                {lines.map((line, i) => (
                  <tr key={i}>
                    <td className="select-none pr-4 text-right text-[var(--claude-text-muted)]/60 tabular-nums align-top w-10">
                      {i + 1}
                    </td>
                    <td className="whitespace-pre">
                      {renderHighlightedLine(line, displayLanguage)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </aside>
  );
};
