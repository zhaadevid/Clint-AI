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
  faArrowUpRightFromSquare,
} from "@fortawesome/free-solid-svg-icons";
import { ArtifactItem } from "../types/chat";
import { isCrossOriginUrl, isSafeHttpUrl } from "../utils/domains";
import {
  renderHighlightedCode,
  renderHighlightedLine,
} from "../utils/syntaxHighlight";

interface ArtifactPanelProps {
  artifact: ArtifactItem;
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
  if (isAllowedPreviewUrl(artifact.previewUrl)) return true;
  const l = artifact.language.toLowerCase();
  return ["html", "htm", "svg", "markdown", "md"].includes(l);
}

export const ArtifactPanel: React.FC<ArtifactPanelProps> = ({ artifact, onClose }) => {
  const safePreviewUrl = isAllowedPreviewUrl(artifact.previewUrl)
    ? artifact.previewUrl.trim()
    : undefined;
  const canPreview = supportsPreview(artifact);
  const [tab, setTab] = useState<"preview" | "code">(canPreview ? "preview" : "code");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setTab(canPreview ? "preview" : "code");
    setCopied(false);
  }, [artifact.id, canPreview]);

  const activeTab = canPreview ? tab : "code";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(artifact.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const lines = useMemo(() => artifact.code.split("\n"), [artifact.code]);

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

  return (
    <aside
      className="fixed inset-0 lg:static z-50 lg:z-auto flex flex-col w-full lg:w-[46%] xl:w-[48%] shrink-0 bg-[var(--claude-surface)] border-l border-[var(--claude-border)] h-full"
      aria-label="Panel Artefak"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-[var(--claude-border)] bg-[var(--claude-sidebar)]/60">
        {canPreview ? (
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
        ) : (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--claude-bubble)] border border-[var(--claude-border)] text-xs font-medium text-[var(--claude-text)]">
            <FontAwesomeIcon icon={faCode} className="text-[11px]" />
            <span>Kode</span>
          </div>
        )}

        <div className="flex items-center gap-1 shrink-0">
          {safePreviewUrl && activeTab === "preview" && (
            <a
              href={safePreviewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-8 h-8 flex items-center justify-center rounded-full text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors"
              title={`Buka ${safePreviewUrl} di tab baru`}
              aria-label="Buka live preview di tab baru"
            >
              <FontAwesomeIcon icon={faArrowUpRightFromSquare} className="text-[12.5px]" />
            </a>
          )}
          {activeTab === "code" && (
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
            title="Tutup panel artefak"
            aria-label="Tutup panel artefak"
          >
            <FontAwesomeIcon icon={faXmark} className="text-[14px]" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        {activeTab === "preview" && canPreview ? (
          safePreviewUrl ? (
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
          ) : (
            <iframe
              title={artifact.title}
              sandbox={
                artifact.language.toLowerCase() === "svg" ? "" : "allow-scripts"
              }
              srcDoc={
                artifact.language.toLowerCase() === "svg"
                  ? svgDoc
                  : artifact.code
              }
              className="w-full h-full bg-white border-0"
            />
          )
        ) : lines.length > 1200 ? (
          <pre className="p-4 font-mono text-[13px] leading-[1.6] text-[var(--claude-text)] bg-[#F7F6F2] dark:bg-[#1D1D1B] min-h-full overflow-x-auto m-0">
            <code>{renderHighlightedCode(artifact.code, artifact.language)}</code>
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
                      {renderHighlightedLine(line, artifact.language)}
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
