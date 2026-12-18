import React, { useState, useMemo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheck, faCopy, faCode, faEye } from "@fortawesome/free-solid-svg-icons";
import { ArtifactItem, ReadingFont } from "../types/chat";
import { isSafeHttpUrl } from "../utils/domains";
import { renderHighlightedCode } from "../utils/syntaxHighlight";

interface MarkdownRendererProps {
  content: string;
  readingFont: ReadingFont;
  onOpenArtifact: (artifact: ArtifactItem) => void;
  variant?: "default" | "thinking";
  isStreaming?: boolean;
}

function isPreviewableLanguage(lang: string): boolean {
  const normalized = lang.toLowerCase();
  return ["html", "htm", "svg", "markdown", "md"].includes(normalized);
}

function inferArtifactTitle(lang: string, code: string): string {
  if (lang === "html" || lang === "htm") {
    const titleMatch = code.match(/<title>(.*?)<\/title>/i);
    if (titleMatch?.[1]) return titleMatch[1].trim();
    return "Pratinjau Halaman HTML";
  }
  if (lang === "svg") return "Grafik Vektor SVG";
  if (lang === "tsx" || lang === "jsx") return "Komponen React";
  if (lang === "ts" || lang === "typescript") return "Skrip TypeScript";
  if (lang === "js" || lang === "javascript") return "Skrip JavaScript";
  if (lang === "py" || lang === "python") return "Skrip Python";
  if (lang === "css") return "Stylesheet CSS";
  if (lang === "json") return "Data JSON";
  return `Artefak ${lang.toUpperCase() || "Kode"}`;
}

/**
 * Splits off an active unclosed ``` code block while streaming so ReactMarkdown
 * does not re-parse thousands of characters of incomplete code on every frame.
 */
function splitStreamingCodeFence(text: string): {
  stableMarkdown: string;
  openLang: string | null;
  openCode: string;
} {
  const fenceRegex = /^```([^\n]*)$/gm;
  let count = 0;
  let lastIndex = -1;
  let lastLang = "text";
  let lastMatchLen = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(text)) !== null) {
    count++;
    lastIndex = match.index;
    lastLang = match[1].trim() || "text";
    lastMatchLen = match[0].length;
  }

  if (count % 2 === 1 && lastIndex >= 0) {
    const stableMarkdown = text.slice(0, lastIndex);
    let openCode = text.slice(lastIndex + lastMatchLen);
    if (openCode.startsWith("\n")) {
      openCode = openCode.slice(1);
    }
    return {
      stableMarkdown,
      openLang: lastLang,
      openCode,
    };
  }

  return {
    stableMarkdown: text,
    openLang: null,
    openCode: "",
  };
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = React.memo(
  ({
    content,
    readingFont,
    onOpenArtifact,
    variant = "default",
    isStreaming = false,
  }) => {
    const [copiedId, setCopiedId] = useState<string | null>(null);

    const handleCopyCode = async (code: string, id: string) => {
      try {
        await navigator.clipboard.writeText(code);
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 1800);
      } catch {
        // Ignore clipboard failure
      }
    };

    const fontClass =
      variant === "thinking"
        ? "font-sans text-[13px] leading-[1.62] text-[var(--claude-text-muted)] space-y-2"
        : readingFont === "serif"
          ? "font-serif text-[16.5px] leading-[1.74] text-[var(--claude-text)] space-y-3.5"
          : "font-sans text-[15.25px] leading-[1.68] text-[var(--claude-text)] space-y-3.5";

    const { stableMarkdown, openLang, openCode } = useMemo(() => {
      if (!isStreaming) {
        return { stableMarkdown: content, openLang: null, openCode: "" };
      }
      return splitStreamingCodeFence(content);
    }, [content, isStreaming]);

    return (
      <div className={`${fontClass} w-full max-w-full min-w-0 break-words`}>
        {stableMarkdown && (
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              pre: ({ children }) => <>{children}</>,
              h1: ({ children }) => (
                <h1 className="font-sans text-[1.4rem] font-semibold tracking-tight text-[var(--claude-text)] mt-5 mb-2 first:mt-0">
                  {children}
                </h1>
              ),
              h2: ({ children }) => (
                <h2 className="font-sans text-[1.2rem] font-semibold tracking-tight text-[var(--claude-text)] mt-4 mb-1.5 first:mt-0">
                  {children}
                </h2>
              ),
              h3: ({ children }) => (
                <h3 className="font-sans text-[1.05rem] font-semibold text-[var(--claude-text)] mt-3.5 mb-1 first:mt-0">
                  {children}
                </h3>
              ),
              p: ({ children }) => <p className="my-0">{children}</p>,
              ul: ({ children }) => (
                <ul className="list-disc pl-5 space-y-1.5 my-2 marker:text-[var(--claude-text-muted)]">
                  {children}
                </ul>
              ),
              ol: ({ children }) => (
                <ol className="list-decimal pl-5 space-y-1.5 my-2 marker:text-[var(--claude-text-muted)] marker:font-sans marker:text-sm">
                  {children}
                </ol>
              ),
              li: ({ children }) => <li className="pl-1">{children}</li>,
              a: ({ href, children }) => {
                const rawHref = typeof href === "string" ? href.trim() : "";
                const isSafe =
                  isSafeHttpUrl(rawHref) ||
                  rawHref.startsWith("#") ||
                  /^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(rawHref);
                if (!isSafe) {
                  return (
                    <span className="text-[var(--claude-text-muted)] underline decoration-dotted">
                      {children}
                    </span>
                  );
                }
                return (
                  <a
                    href={rawHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[var(--claude-accent)] underline underline-offset-2 decoration-[var(--claude-accent)]/50 hover:decoration-[var(--claude-accent)] transition-colors"
                  >
                    {children}
                  </a>
                );
              },
              blockquote: ({ children }) => (
                <blockquote className="my-3 px-4 py-3 rounded-xl bg-[var(--claude-sidebar)] border border-[var(--claude-border)] text-[var(--claude-text)]/90 italic">
                  {children}
                </blockquote>
              ),
              hr: () => (
                <hr className="my-5 border-t border-[var(--claude-border)]" />
              ),
              table: ({ children }) => (
                <div className="my-3 overflow-x-auto rounded-xl border border-[var(--claude-border)] bg-[var(--claude-surface)]">
                  <table className="w-full text-left font-sans text-[13.5px] border-collapse tabular-nums">
                    {children}
                  </table>
                </div>
              ),
              thead: ({ children }) => (
                <thead className="bg-[var(--claude-sidebar)] border-b border-[var(--claude-border)] text-[var(--claude-text)] font-semibold">
                  {children}
                </thead>
              ),
              th: ({ children }) => (
                <th className="px-3.5 py-2.5 font-medium">{children}</th>
              ),
              td: ({ children }) => (
                <td className="px-3.5 py-2 border-t border-[var(--claude-border)]/70">
                  {children}
                </td>
              ),
              code: ({ className, children, ...props }) => {
                const match = /language-(\w+)/.exec(className || "");
                const codeString = String(children).replace(/\n$/, "");
                const isBlock = Boolean(match) || codeString.includes("\n");

                if (!isBlock) {
                  return (
                    <code
                      className="font-mono text-[0.84em] px-1.5 py-0.5 rounded-md bg-[var(--claude-bubble)] text-[var(--claude-text)] border border-[var(--claude-border)]/60"
                      {...props}
                    >
                      {children}
                    </code>
                  );
                }

                const language = match?.[1] || "text";
                let hash = 0;
                for (let i = 0; i < codeString.length; i++) {
                  hash = (hash * 31 + codeString.charCodeAt(i)) | 0;
                }
                const blockId = `${language}-${codeString.length}-${(hash >>> 0).toString(36)}`;
                const lineCount = codeString.split("\n").length;
                const canArtifact =
                  isPreviewableLanguage(language) || lineCount >= 6;
                const artifactTitle = inferArtifactTitle(language, codeString);

                return (
                  <div className="my-3.5 w-full max-w-full min-w-0 rounded-xl overflow-hidden border border-[var(--claude-border)] bg-[#F7F6F2] dark:bg-[#1D1D1B] font-sans">
                    <div className="flex items-center justify-between gap-2 px-3.5 py-2 bg-[#EFECE5] dark:bg-[#282825] border-b border-[var(--claude-border)] text-xs text-[var(--claude-text-muted)]">
                      <span className="font-mono lowercase select-none truncate">
                        {language}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {canArtifact && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenArtifact({
                                id: blockId,
                                title: artifactTitle,
                                language,
                                code: codeString,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-[var(--claude-text)] bg-[var(--claude-surface)] border border-[var(--claude-border)] hover:border-[var(--claude-accent)]/60 transition-colors whitespace-nowrap"
                          >
                            <FontAwesomeIcon
                              icon={
                                isPreviewableLanguage(language) ? faEye : faCode
                              }
                              className="text-[11px] text-[var(--claude-accent)]"
                            />
                            <span>Artefak</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleCopyCode(codeString, blockId)}
                          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors whitespace-nowrap"
                          aria-label="Salin kode"
                        >
                          <FontAwesomeIcon
                            icon={copiedId === blockId ? faCheck : faCopy}
                            className={`text-[11.5px] ${
                              copiedId === blockId
                                ? "text-emerald-600 dark:text-emerald-400"
                                : ""
                            }`}
                          />
                          <span>{copiedId === blockId ? "Tersalin" : "Salin"}</span>
                        </button>
                      </div>
                    </div>

                    <pre className="w-full max-w-full p-4 overflow-x-auto text-[13px] leading-[1.6] font-mono text-[var(--claude-text)] m-0">
                      <code>{renderHighlightedCode(codeString, language)}</code>
                    </pre>
                  </div>
                );
              },
            }}
          >
            {stableMarkdown}
          </ReactMarkdown>
        )}

        {openLang !== null && (
          <div className="my-3.5 w-full max-w-full min-w-0 rounded-xl overflow-hidden border border-[var(--claude-border)] bg-[#F7F6F2] dark:bg-[#1D1D1B] font-sans">
            <div className="flex items-center justify-between gap-2 px-3.5 py-2 bg-[#EFECE5] dark:bg-[#282825] border-b border-[var(--claude-border)] text-xs text-[var(--claude-text-muted)]">
              <span className="font-mono lowercase select-none truncate">
                {openLang}
              </span>
              <span className="text-[11px] text-[var(--claude-accent)] animate-pulse shrink-0">
                Menulis kode...
              </span>
            </div>
            <pre className="w-full max-w-full p-4 overflow-x-auto text-[13px] leading-[1.6] font-mono text-[var(--claude-text)] m-0">
              <code>{renderHighlightedCode(openCode, openLang)}</code>
            </pre>
          </div>
        )}
      </div>
    );
  }
);
