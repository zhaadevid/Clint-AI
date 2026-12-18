import React, { useEffect, useMemo } from "react";
import {
  SandpackProvider,
  SandpackPreview,
  useSandpackConsole,
} from "@codesandbox/sandpack-react";
import {
  ExternalLink,
  Laptop,
  RefreshCw,
  Smartphone,
  Tablet,
  TerminalSquare,
  Globe,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { isCrossOriginUrl } from "../../utils/domains";
import { Button } from "../ui/button";
import { TabsList, TabsTrigger } from "../ui/tabs";
import { PreviewEngine, ViewportPreset } from "../../machines/ideMachine";
import { IdeFileDocument, PreviewConsoleEntry } from "./types";

interface LivePreviewPaneProps {
  taskId: string;
  previewUrl?: string;
  theme: "light" | "dark";
  viewportPreset: ViewportPreset;
  previewEngine: PreviewEngine;
  refreshKey: number;
  filesMap: Record<string, IdeFileDocument>;
  allFilePaths: string[];
  onChangeViewport: (preset: ViewportPreset) => void;
  onChangeEngine: (engine: PreviewEngine) => void;
  onRefresh: () => void;
  onOpenConsoleTab: () => void;
  onAppendConsole: (entry: Omit<PreviewConsoleEntry, "id" | "timestamp">) => void;
}

const SandpackConsoleBridge: React.FC<{
  onAppendConsole: (entry: Omit<PreviewConsoleEntry, "id" | "timestamp">) => void;
}> = ({ onAppendConsole }) => {
  const { logs } = useSandpackConsole({ resetOnPreviewRestart: true });
  const lastLenRef = React.useRef(0);

  useEffect(() => {
    if (logs.length <= lastLenRef.current) {
      lastLenRef.current = logs.length;
      return;
    }
    const nextLogs = logs.slice(lastLenRef.current);
    lastLenRef.current = logs.length;
    for (const item of nextLogs) {
      const level =
        item.method === "error"
          ? "error"
          : item.method === "warn"
            ? "warn"
            : item.method === "info"
              ? "info"
              : "log";
      const text = (item.data || [])
        .map((part) => (typeof part === "string" ? part : JSON.stringify(part)))
        .join(" ");
      if (text.trim()) {
        onAppendConsole({ level, message: text });
      }
    }
  }, [logs, onAppendConsole]);

  return null;
};

export const LivePreviewPane: React.FC<LivePreviewPaneProps> = ({
  taskId,
  previewUrl,
  theme,
  viewportPreset,
  previewEngine,
  refreshKey,
  filesMap,
  allFilePaths,
  onChangeViewport,
  onChangeEngine,
  onRefresh,
  onOpenConsoleTab,
  onAppendConsole,
}) => {
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const payload = event.data as {
        source?: string;
        level?: string;
        message?: string;
      } | null;
      if (!payload || payload.source !== "clint-preview-console") return;
      const lvl =
        payload.level === "error" || payload.level === "warn" || payload.level === "info"
          ? payload.level
          : "log";
      if (typeof payload.message === "string" && payload.message.trim()) {
        onAppendConsole({ level: lvl, message: payload.message });
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [onAppendConsole]);

  const resolvedWorkspaceUrl = useMemo(() => {
    const base = previewUrl || `/preview/${encodeURIComponent(taskId)}/`;
    const sep = base.includes("?") ? "&" : "?";
    return `${base}${sep}v=${refreshKey}`;
  }, [previewUrl, taskId, refreshKey]);

  const sandpackSetup = useMemo(() => {
    const files: Record<string, { code: string }> = {};
    for (const [p, doc] of Object.entries(filesMap)) {
      const norm = p.startsWith("/") ? p : `/${p}`;
      files[norm] = { code: doc.content };
    }
    const hasReactEntry =
      Boolean(files["/src/App.tsx"]) ||
      Boolean(files["/src/App.jsx"]) ||
      Boolean(files["/App.tsx"]) ||
      Boolean(files["/App.jsx"]);
    const hasIndexHtml = Boolean(files["/index.html"]);

    if (Object.keys(files).length === 0) {
      files["/index.html"] = {
        code: `<!doctype html><html><body style="font-family:sans-serif;padding:24px;"><h2>Live Preview Siap</h2><p>Mulai buat file HTML atau React melalui chat AI maupun Explorer.</p></body></html>`,
      };
    }

    const template = hasReactEntry
      ? ("react-ts" as const)
      : hasIndexHtml
        ? ("static" as const)
        : ("vanilla" as const);

    return { files, template };
  }, [filesMap]);

  const hasPreviewFiles = allFilePaths.some((p) =>
    /\.(html|htm|tsx|jsx|ts|js|css|svg)$/i.test(p)
  );

  const frameWidthClass =
    viewportPreset === "mobile"
      ? "w-[375px] max-w-full shadow-[0_8px_30px_rgba(0,0,0,0.12)] rounded-2xl border border-[var(--claude-border)]"
      : viewportPreset === "tablet"
        ? "w-[768px] max-w-full shadow-[0_8px_30px_rgba(0,0,0,0.10)] rounded-xl border border-[var(--claude-border)]"
        : "w-full h-full";

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[var(--claude-bg)]">
      {/* Preview Toolbar */}
      <div className="flex items-center justify-between gap-2 px-3 h-10 border-b border-[var(--claude-border)] bg-[var(--claude-sidebar)] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <TabsList className="h-7">
            <TabsTrigger
              active={previewEngine === "workspace"}
              onClick={() => onChangeEngine("workspace")}
              className="py-0.5 text-[11px]"
            >
              <Globe className="w-3 h-3" />
              <span>Workspace</span>
            </TabsTrigger>
            <TabsTrigger
              active={previewEngine === "sandpack"}
              onClick={() => onChangeEngine("sandpack")}
              className="py-0.5 text-[11px]"
            >
              <span>Sandpack</span>
            </TabsTrigger>
          </TabsList>

          <div className="hidden xl:flex items-center px-2.5 h-6.5 rounded-md border border-[var(--claude-border)] bg-[var(--claude-surface)] text-[11px] font-mono text-[var(--claude-text-muted)] max-w-[230px] truncate">
            {previewEngine === "sandpack"
              ? "sandpack://live-bundler"
              : previewUrl || `/preview/${taskId}/`}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <div className="flex items-center rounded-md border border-[var(--claude-border)] bg-[var(--claude-surface)] p-0.5">
            <button
              type="button"
              onClick={() => onChangeViewport("desktop")}
              className={cn(
                "p-1 rounded transition-colors cursor-pointer",
                viewportPreset === "desktop"
                  ? "bg-[var(--claude-accent)] text-white"
                  : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
              )}
              title="Desktop Viewport"
              aria-label="Desktop Viewport"
            >
              <Laptop className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onChangeViewport("tablet")}
              className={cn(
                "p-1 rounded transition-colors cursor-pointer",
                viewportPreset === "tablet"
                  ? "bg-[var(--claude-accent)] text-white"
                  : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
              )}
              title="Tablet Viewport (768px)"
              aria-label="Tablet Viewport"
            >
              <Tablet className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onChangeViewport("mobile")}
              className={cn(
                "p-1 rounded transition-colors cursor-pointer",
                viewportPreset === "mobile"
                  ? "bg-[var(--claude-accent)] text-white"
                  : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]"
              )}
              title="Mobile Viewport (375px)"
              aria-label="Mobile Viewport"
            >
              <Smartphone className="w-3.5 h-3.5" />
            </button>
          </div>

          <Button
            size="icon"
            variant="outline"
            className="h-7 w-7"
            onClick={onOpenConsoleTab}
            title="Buka Console Preview"
            aria-label="Buka Console Preview"
          >
            <TerminalSquare className="w-3.5 h-3.5" />
          </Button>
          <Button
            size="icon"
            variant="outline"
            className="h-7 w-7"
            onClick={onRefresh}
            title="Muat Ulang Pratinjau"
            aria-label="Muat Ulang Pratinjau"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
          {previewUrl && (
            <a
              href={previewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center h-7 w-7 rounded-md border border-[var(--claude-border)] bg-[var(--claude-surface)] text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors"
              title="Buka di tab baru"
              aria-label="Buka pratinjau di tab baru"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>

      {/* Preview Viewport */}
      <div
        className={cn(
          "flex-1 min-h-0 overflow-auto flex justify-center",
          viewportPreset === "desktop"
            ? "p-0"
            : "p-4 bg-[var(--claude-bubble)]/60 items-start"
        )}
      >
        {!hasPreviewFiles ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 gap-2">
            <Globe className="w-8 h-8 text-[var(--claude-accent)]/70" />
            <p className="text-sm font-medium text-[var(--claude-text)]">
              Pratinjau Langsung Belum Tersedia
            </p>
            <p className="text-xs text-[var(--claude-text-muted)] max-w-xs leading-relaxed">
              Buat file HTML, CSS, atau React lewat AI Agent atau File Explorer untuk melihat pratinjau desktop, tablet, dan mobile secara langsung.
            </p>
          </div>
        ) : (
          <div
            className={cn(
              "bg-white overflow-hidden transition-[width] duration-200",
              viewportPreset === "desktop" ? "w-full h-full" : "h-[min(100%,760px)]",
              frameWidthClass
            )}
          >
            {previewEngine === "sandpack" ? (
              <SandpackProvider
                key={`sp-${taskId}-${refreshKey}-${sandpackSetup.template}`}
                template={sandpackSetup.template}
                files={sandpackSetup.files}
                theme={theme === "dark" ? "dark" : "light"}
                options={{ autorun: true, autoReload: true }}
              >
                <SandpackConsoleBridge onAppendConsole={onAppendConsole} />
                <SandpackPreview
                  showOpenInCodeSandbox={false}
                  showRefreshButton={false}
                  style={{ height: "100%", width: "100%" }}
                />
              </SandpackProvider>
            ) : (
              <iframe
                key={`ws-${taskId}-${refreshKey}`}
                title="Live Browser Preview"
                src={resolvedWorkspaceUrl}
                sandbox={
                  isCrossOriginUrl(resolvedWorkspaceUrl)
                    ? "allow-scripts allow-forms allow-same-origin allow-popups"
                    : "allow-scripts allow-forms allow-modals allow-popups"
                }
                className="w-full h-full border-0 bg-white"
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};
