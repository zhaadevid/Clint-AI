import React, { useEffect, useMemo, useState } from "react";
import {
  SandpackProvider,
  SandpackPreview,
  useSandpackConsole,
} from "@codesandbox/sandpack-react";
import {
  BatteryCharging,
  ChevronRight,
  Code2,
  FileCode2,
  Globe,
  Laptop,
  Layers,
  Package,
  RefreshCw,
  Signal,
  Smartphone,
  Tablet,
  Wifi,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { isCrossOriginUrl } from "../../utils/domains";
import { Button } from "../ui/button";
import { PreviewEngine, ViewportPreset } from "../../machines/ideMachine";
import { IdeFileDocument, PreviewConsoleEntry } from "./types";

interface LivePreviewPaneProps {
  taskId: string;
  previewUrl?: string;
  theme: "light" | "dark";
  isMobileApp?: boolean;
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
  onSelectFile?: (path: string) => void;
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

function formatScreenTitle(filePath: string): string {
  const base = filePath.split("/").pop() || filePath;
  return base
    .replace(/\.(dart|kt|kts|java|swift)$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function extractMobileAppSummary(
  filesMap: Record<string, IdeFileDocument>,
  allFilePaths: string[]
) {
  const pubspec = filesMap["pubspec.yaml"]?.content || "";
  const nameMatch = pubspec.match(/^\s*name:\s*([a-zA-Z0-9_-]+)/m);
  const descMatch = pubspec.match(/^\s*description:\s*["']?([^"'\n]+)["']?/m);
  const mainDart =
    filesMap["lib/main.dart"]?.content ||
    filesMap["lib/app.dart"]?.content ||
    "";
  const titleMatch = mainDart.match(/title:\s*['"]([^'"]+)['"]/);
  const hexColorMatch = (
    filesMap["lib/theme/app_theme.dart"]?.content ||
    mainDart ||
    ""
  ).match(/Color\(0xFF([0-9A-Fa-f]{6})\)/);

  const rawName = titleMatch?.[1] || nameMatch?.[1] || "Mobile App";
  const appTitle = rawName
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
  const description =
    descMatch?.[1]?.trim() ||
    "Aplikasi mobile terstruktur dengan navigasi dan manajemen state modern.";
  const accentHex = hexColorMatch?.[1] ? `#${hexColorMatch[1]}` : "#D97757";

  const deps: string[] = [];
  const depLines = pubspec.split("\n");
  let inDeps = false;
  for (const line of depLines) {
    if (/^dependencies:\s*$/.test(line)) {
      inDeps = true;
      continue;
    }
    if (inDeps && /^\S/.test(line)) {
      inDeps = false;
    }
    if (inDeps) {
      const m = line.match(/^\s{2}([a-zA-Z0-9_]+):/);
      if (m && m[1] !== "flutter" && m[1] !== "sdk") {
        deps.push(m[1]);
      }
    }
  }

  const screenFiles = allFilePaths.filter(
    (p) =>
      /\.(dart|kt|kts|java|swift)$/i.test(p) &&
      !/(_test\.dart|\.g\.dart|\.freezed\.dart)$/i.test(p)
  );
  const prioritizedScreens = [
    ...screenFiles.filter((p) => /(screen|page|view|home|dashboard)/i.test(p)),
    ...screenFiles.filter(
      (p) =>
        !/(screen|page|view|home|dashboard)/i.test(p) &&
        /(main\.dart|app\.dart|MainActivity)/i.test(p)
    ),
    ...screenFiles.filter(
      (p) =>
        !/(screen|page|view|home|dashboard|main\.dart|app\.dart|MainActivity)/i.test(
          p
        )
    ),
  ].slice(0, 6);

  return {
    appTitle,
    description,
    accentHex,
    deps: deps.slice(0, 6),
    screens: prioritizedScreens,
    totalFiles: allFilePaths.length,
  };
}

const PhoneDeviceFrame: React.FC<{
  children: React.ReactNode;
  darkScreen?: boolean;
}> = ({ children, darkScreen = false }) => {
  return (
    <div className="relative mx-auto flex flex-col w-[336px] sm:w-[366px] max-w-full h-[min(100%,720px)] min-h-[520px] rounded-[42px] p-[9px] bg-gradient-to-b from-[#2A2926] via-[#1C1B19] to-[#121110] shadow-[0_24px_60px_-14px_rgba(0,0,0,0.45),0_0_0_1px_rgba(255,255,255,0.12)_inset] select-none shrink-0">
      {/* Side hardware buttons */}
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
        {/* Status bar + dynamic island */}
        <div
          className={cn(
            "relative flex items-center justify-between px-6 pt-2.5 pb-2 text-[11px] font-semibold tracking-tight shrink-0",
            darkScreen
              ? "bg-[#161514] text-[#ECEAE4]"
              : "bg-white text-[#1F1E1C]"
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

        {/* Inner viewport content */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {children}
        </div>

        {/* Bottom home gesture pill */}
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

const MobileProjectPhoneSimulator: React.FC<{
  filesMap: Record<string, IdeFileDocument>;
  allFilePaths: string[];
  theme: "light" | "dark";
  onSelectFile?: (path: string) => void;
}> = ({ filesMap, allFilePaths, theme, onSelectFile }) => {
  const info = useMemo(
    () => extractMobileAppSummary(filesMap, allFilePaths),
    [filesMap, allFilePaths]
  );
  const [activeTabIdx, setActiveTabIdx] = useState(0);

  const selectedScreen =
    info.screens[Math.min(activeTabIdx, Math.max(0, info.screens.length - 1))] ||
    null;
  const selectedSource = selectedScreen ? filesMap[selectedScreen]?.content || "" : "";

  const detectedWidgets = useMemo(() => {
    if (!selectedSource) return [];
    const matches = selectedSource.match(
      /\b(Scaffold|AppBar|CustomScrollView|SliverAppBar|ListView|GridView|NavigationBar|BottomNavigationBar|FloatingActionButton|Card|ElevatedButton|TextField|TabBar)\b/g
    );
    return Array.from(new Set(matches || [])).slice(0, 6);
  }, [selectedSource]);

  const isDark = theme === "dark";

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden select-text">
      {/* Simulated Material 3 Top App Bar */}
      <div
        className="px-4 py-3 text-white shrink-0"
        style={{ backgroundColor: info.accentHex }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wider opacity-85 font-mono">
              Android · Mobile Build
            </p>
            <h3 className="text-[15px] font-semibold truncate leading-snug">
              {info.appTitle}
            </h3>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10.5px] font-medium whitespace-nowrap">
            {info.totalFiles} file
          </span>
        </div>
      </div>

      {/* Scrollable Screen Body */}
      <div
        className={cn(
          "flex-1 overflow-y-auto p-3.5 space-y-3",
          isDark ? "bg-[#1C1B19] text-[#ECEAE4]" : "bg-[#FAF9F5] text-[#1F1E1C]"
        )}
      >
        <div
          className={cn(
            "rounded-2xl p-3.5 border space-y-2",
            isDark
              ? "bg-[#262522] border-[#383632]"
              : "bg-white border-[#E4E1D8]"
          )}
        >
          <div className="flex items-center gap-2 text-[11px] font-medium text-[#D97757]">
            <Layers className="w-3.5 h-3.5" />
            <span>Ringkasan Modul Aktif</span>
          </div>
          <p
            className={cn(
              "text-[12px] leading-relaxed",
              isDark ? "text-[#B6B4AC]" : "text-[#5E5B54]"
            )}
          >
            {info.description}
          </p>
          {info.deps.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-1">
              {info.deps.map((dep) => (
                <span
                  key={dep}
                  className={cn(
                    "inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-mono border",
                    isDark
                      ? "bg-[#1C1B19] border-[#3E3E3A] text-[#ECEAE4]"
                      : "bg-[#F4F3EE] border-[#E4E1D8] text-[#1F1E1C]"
                  )}
                >
                  <Package className="w-2.5 h-2.5 text-[#D97757]" />
                  {dep}
                </span>
              ))}
            </div>
          )}
        </div>

        {info.screens.length > 0 ? (
          <div
            className={cn(
              "rounded-2xl p-3.5 border space-y-2.5",
              isDark
                ? "bg-[#262522] border-[#383632]"
                : "bg-white border-[#E4E1D8]"
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-semibold">
                {selectedScreen ? formatScreenTitle(selectedScreen) : "Layar Utama"}
              </span>
              {selectedScreen && onSelectFile && (
                <button
                  type="button"
                  onClick={() => onSelectFile(selectedScreen)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#D97757] hover:underline cursor-pointer"
                >
                  <Code2 className="w-3 h-3" />
                  <span>Buka Kode</span>
                </button>
              )}
            </div>

            {selectedScreen && (
              <p
                className={cn(
                  "text-[11px] font-mono truncate",
                  isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"
                )}
              >
                {selectedScreen}
              </p>
            )}

            {detectedWidgets.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {detectedWidgets.map((w) => (
                  <span
                    key={w}
                    className={cn(
                      "px-2 py-0.5 rounded-md text-[10.5px] font-mono",
                      isDark
                        ? "bg-[#32302C] text-[#D9D6CE]"
                        : "bg-[#EFECE6] text-[#3B3935]"
                    )}
                  >
                    {w}
                  </span>
                ))}
              </div>
            )}

            <div className="space-y-1 pt-1">
              {info.screens.map((screenPath, idx) => {
                const isSelected = idx === activeTabIdx;
                return (
                  <button
                    key={screenPath}
                    type="button"
                    onClick={() => setActiveTabIdx(idx)}
                    className={cn(
                      "w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-[11.5px] transition-colors cursor-pointer",
                      isSelected
                        ? "bg-[#D97757]/15 text-[#D97757] font-medium"
                        : isDark
                          ? "hover:bg-[#302E2A] text-[#CBC8C0]"
                          : "hover:bg-[#F4F3EE] text-[#4A4741]"
                    )}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{formatScreenTitle(screenPath)}</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div
            className={cn(
              "rounded-2xl p-4 border text-center space-y-2",
              isDark
                ? "bg-[#262522] border-[#383632]"
                : "bg-white border-[#E4E1D8]"
            )}
          >
            <Smartphone className="w-7 h-7 mx-auto text-[#D97757]" />
            <p className="text-[12.5px] font-medium">
              Siap Membangun Aplikasi Mobile
            </p>
            <p
              className={cn(
                "text-[11px] leading-relaxed",
                isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"
              )}
            >
              Tulis prompt aplikasi Android atau Flutter di chat; seluruh file kode akan masuk ke File Explorer dan tampil di layar perangkat ini.
            </p>
          </div>
        )}
      </div>

      {/* Simulated Bottom Navigation Bar inside phone */}
      {info.screens.length > 1 && (
        <div
          className={cn(
            "grid border-t px-2 py-1.5 shrink-0",
            isDark
              ? "bg-[#191816] border-[#2E2C28]"
              : "bg-white border-[#E4E1D8]"
          )}
          style={{
            gridTemplateColumns: `repeat(${Math.min(3, info.screens.length)}, minmax(0, 1fr))`,
          }}
        >
          {info.screens.slice(0, 3).map((screenPath, idx) => {
            const active = activeTabIdx === idx;
            return (
              <button
                key={screenPath}
                type="button"
                onClick={() => setActiveTabIdx(idx)}
                className={cn(
                  "flex flex-col items-center justify-center py-1 rounded-lg text-[10px] truncate px-1 cursor-pointer transition-colors",
                  active
                    ? "text-[#D97757] font-semibold"
                    : isDark
                      ? "text-[#9E9C95]"
                      : "text-[#6E6B63]"
                )}
              >
                <span className="truncate max-w-full">
                  {formatScreenTitle(screenPath)}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const LivePreviewPane: React.FC<LivePreviewPaneProps> = ({
  taskId,
  previewUrl,
  theme,
  isMobileApp = false,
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
  onSelectFile,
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

  const hasWebPreviewFiles = allFilePaths.some((p) =>
    /\.(html|htm|tsx|jsx|ts|js|css|svg)$/i.test(p)
  );
  const hasMobileSourceFiles =
    isMobileApp ||
    allFilePaths.some(
      (p) =>
        /\.(dart|kt|kts|java|swift|gradle)$/i.test(p) ||
        p === "pubspec.yaml" ||
        p.startsWith("android/")
    );

  const hasBuiltDist = allFilePaths.includes("dist/index.html");
  const hasUnbuiltReactEntry =
    !hasBuiltDist &&
    allFilePaths.some((p) =>
      ["src/App.tsx", "src/App.jsx", "App.tsx", "App.jsx"].includes(p)
    );
  const effectiveEngine: PreviewEngine =
    previewEngine === "sandpack" || hasUnbuiltReactEntry
      ? "sandpack"
      : "workspace";

  const renderPhoneFrame = viewportPreset === "mobile" || isMobileApp;

  const previewSurfaceNode = !hasWebPreviewFiles ? (
    hasMobileSourceFiles ? (
      <MobileProjectPhoneSimulator
        filesMap={filesMap}
        allFilePaths={allFilePaths}
        theme={theme}
        onSelectFile={onSelectFile}
      />
    ) : (
      <div className="h-full flex flex-col items-center justify-center text-center p-6 gap-2">
        <Globe className="w-8 h-8 text-[var(--claude-accent)]/70" />
        <p className="text-sm font-medium text-[var(--claude-text)]">
          Pratinjau Langsung Belum Tersedia
        </p>
        <p className="text-xs text-[var(--claude-text-muted)] max-w-xs leading-relaxed">
          Buat file proyek lewat AI Agent atau File Explorer untuk melihat pratinjau desktop, tablet, dan mobile secara langsung.
        </p>
      </div>
    )
  ) : effectiveEngine === "sandpack" ? (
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
  );

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[var(--claude-bg)]">
      {/* Preview Toolbar */}
      <div className="flex items-center justify-between gap-2 px-3 h-10 border-b border-[var(--claude-border)] bg-[var(--claude-sidebar)] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {isMobileApp ? (
            <div className="inline-flex items-center gap-1.5 px-2.5 h-7 rounded-md border border-[var(--claude-border)] bg-[var(--claude-surface)] text-[11px] font-medium text-[var(--claude-text)]">
              <Smartphone className="w-3.5 h-3.5 text-[var(--claude-accent)]" />
              <span>Pratinjau Perangkat</span>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 h-6.5 rounded-md border border-[var(--claude-border)] bg-[var(--claude-surface)] text-[11px] font-mono text-[var(--claude-text-muted)] max-w-[260px] truncate">
              <Globe className="w-3 h-3 text-[var(--claude-accent)] shrink-0" />
              <span className="truncate">
                {effectiveEngine === "sandpack"
                  ? "Pratinjau Live"
                  : resolvedWorkspaceUrl}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!isMobileApp && (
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
          )}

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
        </div>
      </div>

      {/* Preview Viewport */}
      <div
        className={cn(
          "flex-1 min-h-0 overflow-auto flex justify-center",
          renderPhoneFrame || viewportPreset === "tablet"
            ? "p-4 bg-[var(--claude-bubble)]/60 items-center sm:items-start"
            : "p-0"
        )}
      >
        {!hasWebPreviewFiles && !hasMobileSourceFiles ? (
          previewSurfaceNode
        ) : renderPhoneFrame ? (
          <PhoneDeviceFrame darkScreen={theme === "dark" && !hasWebPreviewFiles}>
            {previewSurfaceNode}
          </PhoneDeviceFrame>
        ) : (
          <div
            className={cn(
              "bg-white overflow-hidden transition-[width] duration-200",
              viewportPreset === "tablet"
                ? "w-[768px] max-w-full h-[min(100%,760px)] shadow-[0_8px_30px_rgba(0,0,0,0.10)] rounded-xl border border-[var(--claude-border)]"
                : "w-full h-full"
            )}
          >
            {previewSurfaceNode}
          </div>
        )}
      </div>
    </div>
  );
};
