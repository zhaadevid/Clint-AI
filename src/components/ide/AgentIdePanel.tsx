import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMachine } from "@xstate/react";
import { apiFetch } from "../../lib/firebaseAuth";
import {
  Code2,
  Eye,
  FolderTree,
  PanelLeft,
} from "lucide-react";
import { Button } from "../ui/button";
import { TabsList, TabsTrigger } from "../ui/tabs";
import { AgentWorkflowPhase, ideMachine } from "../../machines/ideMachine";
import type { PromptAppType } from "../PromptAgentTextarea";
import { FileExplorer } from "./FileExplorer";
import { CodeEditorPane } from "./CodeEditorPane";
import { LivePreviewPane } from "./LivePreviewPane";
import { TerminalConsolePane } from "./TerminalConsolePane";
import { IdeFileDocument, IdeTreeEntry, PreviewConsoleEntry } from "./types";
import { isMobileWorkspaceFilePath } from "../../utils/projectReset";

interface AgentIdePanelProps {
  taskId: string;
  theme: "light" | "dark";
  selectedModel: string;
  appType?: PromptAppType;
  workflowPhase: AgentWorkflowPhase;
  syncSignal: number;
  resetSignal?: number;
  previewUrlHint?: string;
  requestedFileOpen?: { path: string; seq: number } | null;
  requestedPreviewOpen?: { entryPath?: string; seq: number } | null;
}

function pickPreferredEntryFile(entries: IdeTreeEntry[]): string | null {
  const files = entries.filter((e) => e.type === "file");
  if (files.length === 0) return null;
  const preferred = [
    "src/App.tsx",
    "src/App.jsx",
    "src/main.tsx",
    "lib/main.dart",
    "index.html",
    "app.js",
    "styles.css",
    "package.json",
  ];
  for (const candidate of preferred) {
    const found = files.find((f) => f.path === candidate);
    if (found) return found.path;
  }
  return files[0].path;
}

export const AgentIdePanel: React.FC<AgentIdePanelProps> = ({
  taskId,
  theme,
  selectedModel,
  appType,
  workflowPhase,
  syncSignal,
  resetSignal = 0,
  previewUrlHint,
  requestedFileOpen,
  requestedPreviewOpen,
}) => {
  const [state, send] = useMachine(ideMachine);
  const [entries, setEntries] = useState<IdeTreeEntry[]>([]);
  const [treeLoading, setTreeLoading] = useState(false);
  const [documentsByPath, setDocumentsByPath] = useState<Record<string, IdeFileDocument>>({});
  const [serverPreviewUrl, setServerPreviewUrl] = useState<string | undefined>(previewUrlHint);
  const [consoleEntries, setConsoleEntries] = useState<PreviewConsoleEntry[]>([]);

  const docsRef = useRef(documentsByPath);
  docsRef.current = documentsByPath;
  const prevTaskIdRef = useRef(taskId);
  const prevResetSignalRef = useRef(resetSignal);
  const activeTabRef = useRef(state.context.activeFilePath);
  activeTabRef.current = state.context.activeFilePath;
  const prevIsMobileRef = useRef(false);

  useEffect(() => {
    setServerPreviewUrl(appType === "Mobile App" ? undefined : previewUrlHint);
  }, [previewUrlHint, appType]);

  useEffect(() => {
    send({ type: "SYNC_WORKFLOW_PHASE", phase: workflowPhase });
  }, [workflowPhase, send]);

  const loadFileContent = useCallback(
    async (filePath: string, forceRefresh = false) => {
      const existing = docsRef.current[filePath];
      if (!forceRefresh && existing && !existing.loading) {
        return;
      }

      setDocumentsByPath((prev) => ({
        ...prev,
        [filePath]: {
          path: filePath,
          content: prev[filePath]?.content ?? "",
          baselineContent: prev[filePath]?.baselineContent ?? "",
          language: prev[filePath]?.language ?? "text",
          dirty: prev[filePath]?.dirty ?? false,
          loading: !prev[filePath],
        },
      }));

      try {
        const res = await apiFetch(
          `/api/workspace/${encodeURIComponent(taskId)}/files?path=${encodeURIComponent(filePath)}`
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          path: string;
          content: string;
          language: string;
          projectUrl?: string;
        };
        if (data.projectUrl) {
          setServerPreviewUrl(data.projectUrl);
        }
        setDocumentsByPath((prev) => {
          const current = prev[filePath];
          if (current?.dirty) {
            return {
              ...prev,
              [filePath]: {
                ...current,
                baselineContent: data.content,
                loading: false,
              },
            };
          }
          return {
            ...prev,
            [filePath]: {
              path: data.path,
              content: data.content,
              baselineContent: data.content,
              language: data.language,
              dirty: false,
              loading: false,
            },
          };
        });
      } catch {
        setDocumentsByPath((prev) => {
          const current = prev[filePath];
          if (!current) return prev;
          return {
            ...prev,
            [filePath]: { ...current, loading: false },
          };
        });
      }
    },
    [taskId]
  );

  const refreshTree = useCallback(
    async (autoOpenFirst = false) => {
      if (!taskId) return;
      setTreeLoading(true);
      try {
        const res = await apiFetch(
          `/api/workspace/${encodeURIComponent(taskId)}/tree${
            appType === "Mobile App" ? "?appType=Mobile%20App" : ""
          }`
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          entries?: IdeTreeEntry[];
          projectUrl?: string;
          isMobileWorkspace?: boolean;
        };
        const nextEntries = Array.isArray(data.entries) ? data.entries : [];
        setEntries(nextEntries);
        if (data.isMobileWorkspace || appType === "Mobile App") {
          setServerPreviewUrl(undefined);
        } else if (data.projectUrl) {
          setServerPreviewUrl(data.projectUrl);
        }

        // Refresh already-loaded non-dirty files so AI writes appear immediately
        const filePathsSet = new Set(
          nextEntries.filter((e) => e.type === "file").map((e) => e.path)
        );
        for (const loadedPath of Object.keys(docsRef.current)) {
          if (filePathsSet.has(loadedPath)) {
            void loadFileContent(loadedPath, true);
          }
        }

        if (data.isMobileWorkspace || appType === "Mobile App") {
          const preloadMobileTargets = nextEntries
            .filter(
              (e) =>
                e.type === "file" &&
                (isMobileWorkspaceFilePath(e.path) ||
                  /^res\/.*\.xml$/i.test(e.path) ||
                  /build\.gradle(\.kts)?$/i.test(e.path) ||
                  e.path === "pubspec.yaml")
            )
            .slice(0, 20);
          for (const target of preloadMobileTargets) {
            if (!docsRef.current[target.path]) {
              void loadFileContent(target.path, false);
            }
          }
        } else {
          const preloadWebTargets = nextEntries
            .filter(
              (e) =>
                e.type === "file" &&
                !e.path.startsWith("node_modules/") &&
                !e.path.startsWith("dist/") &&
                /\.(html|htm|css|scss|js|mjs|jsx|ts|tsx|json|svg)$/i.test(e.path)
            )
            .slice(0, 40);
          for (const target of preloadWebTargets) {
            if (!docsRef.current[target.path]) {
              void loadFileContent(target.path, false);
            }
          }
        }

        if (autoOpenFirst && !activeTabRef.current) {
          const preferred = pickPreferredEntryFile(nextEntries);
          if (preferred) {
            send({ type: "OPEN_FILE", path: preferred, focusEditor: false });
            void loadFileContent(preferred, true);
          }
        }
      } finally {
        setTreeLoading(false);
      }
    },
    [taskId, appType, loadFileContent, send]
  );

  useEffect(() => {
    if (prevTaskIdRef.current !== taskId) {
      prevTaskIdRef.current = taskId;
      prevIsMobileRef.current = false;
      setDocumentsByPath({});
      setEntries([]);
      setConsoleEntries([]);
      setServerPreviewUrl(previewUrlHint);
      send({ type: "RESET_FOR_TASK" });
    }
    void refreshTree(true);
  }, [taskId, refreshTree, previewUrlHint, send]);

  useEffect(() => {
    if (resetSignal > 0 && resetSignal !== prevResetSignalRef.current) {
      prevResetSignalRef.current = resetSignal;
      prevIsMobileRef.current = false;
      setDocumentsByPath({});
      setEntries([]);
      setConsoleEntries([]);
      setServerPreviewUrl(undefined);
      send({ type: "RESET_FOR_TASK" });
      void refreshTree(true);
    }
  }, [resetSignal, refreshTree, send]);

  useEffect(() => {
    if (syncSignal > 0) {
      void refreshTree(true);
      send({ type: "REFRESH_PREVIEW" });
    }
  }, [syncSignal, refreshTree, send]);

  useEffect(() => {
    if (!requestedFileOpen?.path) return;
    send({ type: "OPEN_FILE", path: requestedFileOpen.path, focusEditor: true });
    void loadFileContent(requestedFileOpen.path, true);
  }, [requestedFileOpen, loadFileContent, send]);

  useEffect(() => {
    if (!requestedPreviewOpen) return;
    send({ type: "SET_VIEW", view: "preview" });
    send({ type: "REFRESH_PREVIEW" });
  }, [requestedPreviewOpen, send]);

  const handleSelectFile = useCallback(
    (filePath: string) => {
      send({ type: "OPEN_FILE", path: filePath, focusEditor: true });
      void loadFileContent(filePath, false);
      if (typeof window !== "undefined" && window.innerWidth < 640) {
        send({ type: "TOGGLE_EXPLORER", open: false });
      }
    },
    [send, loadFileContent]
  );

  const handleChangeCode = useCallback((filePath: string, nextCode: string) => {
    setDocumentsByPath((prev) => {
      const existing = prev[filePath];
      if (!existing) return prev;
      return {
        ...prev,
        [filePath]: {
          ...existing,
          content: nextCode,
          dirty: nextCode !== existing.baselineContent,
        },
      };
    });
  }, []);

  const handleSaveFile = useCallback(
    async (filePath: string) => {
      const doc = docsRef.current[filePath];
      if (!doc) return;
      const res = await apiFetch(
        `/api/workspace/${encodeURIComponent(taskId)}/files`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            path: filePath,
            type: "file",
            content: doc.content,
          }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Gagal menyimpan file.");
      }
      const data = (await res.json()) as { projectUrl?: string };
      if (data.projectUrl) setServerPreviewUrl(data.projectUrl);
      setDocumentsByPath((prev) => ({
        ...prev,
        [filePath]: {
          ...prev[filePath],
          baselineContent: doc.content,
          dirty: false,
        },
      }));
      send({ type: "REFRESH_PREVIEW" });
      void refreshTree(false);
    },
    [taskId, send, refreshTree]
  );

  const handleCreateEntry = useCallback(
    async (relPath: string, type: "file" | "folder") => {
      const res = await apiFetch(
        `/api/workspace/${encodeURIComponent(taskId)}/files`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            path: relPath,
            type,
            content: "",
          }),
        }
      );
      const data = (await res.json()) as { error?: string; projectUrl?: string };
      if (!res.ok) {
        throw new Error(data.error || "Gagal membuat item.");
      }
      if (data.projectUrl) setServerPreviewUrl(data.projectUrl);
      await refreshTree(false);
      if (type === "file") {
        send({ type: "OPEN_FILE", path: relPath, focusEditor: true });
        await loadFileContent(relPath, true);
      }
    },
    [taskId, refreshTree, send, loadFileContent]
  );

  const handleRenameEntry = useCallback(
    async (oldPath: string, newPath: string) => {
      const res = await apiFetch(
        `/api/workspace/${encodeURIComponent(taskId)}/files/rename`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ oldPath, newPath }),
        }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Gagal mengganti nama.");
      }
      setDocumentsByPath((prev) => {
        const next: Record<string, IdeFileDocument> = {};
        for (const [k, v] of Object.entries(prev)) {
          if (k === oldPath) {
            next[newPath] = { ...v, path: newPath };
          } else if (k.startsWith(`${oldPath}/`)) {
            const updatedKey = `${newPath}${k.slice(oldPath.length)}`;
            next[updatedKey] = { ...v, path: updatedKey };
          } else {
            next[k] = v;
          }
        }
        return next;
      });
      send({ type: "RENAME_PATH", oldPath, newPath });
      await refreshTree(false);
      send({ type: "REFRESH_PREVIEW" });
    },
    [taskId, send, refreshTree]
  );

  const handleDeleteEntry = useCallback(
    async (relPath: string) => {
      const res = await apiFetch(
        `/api/workspace/${encodeURIComponent(taskId)}/files?path=${encodeURIComponent(relPath)}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Gagal menghapus item.");
      }
      setDocumentsByPath((prev) => {
        const next: Record<string, IdeFileDocument> = {};
        for (const [k, v] of Object.entries(prev)) {
          if (k !== relPath && !k.startsWith(`${relPath}/`)) {
            next[k] = v;
          }
        }
        return next;
      });
      send({ type: "DELETE_PATH", path: relPath });
      await refreshTree(false);
      send({ type: "REFRESH_PREVIEW" });
    },
    [taskId, send, refreshTree]
  );

  const handleAppendConsole = useCallback(
    (entry: Omit<PreviewConsoleEntry, "id" | "timestamp">) => {
      setConsoleEntries((prev) => [
        ...prev.slice(-199),
        {
          ...entry,
          id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: Date.now(),
        },
      ]);
    },
    []
  );

  const dirtyPaths = useMemo(() => {
    const set = new Set<string>();
    for (const [p, doc] of Object.entries(documentsByPath)) {
      if (doc.dirty) set.add(p);
    }
    return set;
  }, [documentsByPath]);

  const allFilePaths = useMemo(
    () => entries.filter((e) => e.type === "file").map((e) => e.path),
    [entries]
  );

  const isMobileApp = useMemo(
    () =>
      appType === "Mobile App" ||
      allFilePaths.some((p) => isMobileWorkspaceFilePath(p)),
    [appType, allFilePaths]
  );

  useEffect(() => {
    if (prevIsMobileRef.current !== isMobileApp) {
      prevIsMobileRef.current = isMobileApp;
      send({ type: "SYNC_MOBILE_MODE", isMobile: isMobileApp });
      if (isMobileApp) {
        setServerPreviewUrl(undefined);
      }
    }
  }, [isMobileApp, send]);

  const activeFile = state.context.activeFilePath
    ? documentsByPath[state.context.activeFilePath] ?? null
    : null;
  const isPreviewMode = state.context.activeView === "preview";
  const isFilesMode = state.context.activeView === "files";

  return (
    <div
      role="region"
      className="flex flex-col h-full w-full min-w-0 bg-[var(--claude-bg)] border-l border-[var(--claude-border)]"
      aria-label="Agent AI IDE"
    >
      {/* Top IDE Control Bar */}
      <div className="flex items-center justify-between gap-2 px-3 h-11 border-b border-[var(--claude-border)] bg-[var(--claude-sidebar)] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Button
            size="icon"
            variant={state.context.explorerOpen ? "secondary" : "ghost"}
            className="hidden sm:inline-flex h-7 w-7 shrink-0"
            onClick={() => send({ type: "TOGGLE_EXPLORER" })}
            title={state.context.explorerOpen ? "Sembunyikan Explorer" : "Tampilkan Explorer"}
            aria-label="Toggle File Explorer"
          >
            <PanelLeft className="w-3.5 h-3.5" />
          </Button>
          <span className="text-xs font-semibold tracking-tight text-[var(--claude-text)] whitespace-nowrap">
            Agent IDE
          </span>
          {allFilePaths.length > 0 && (
            <span className="text-[11px] text-[var(--claude-text-muted)] tabular-nums whitespace-nowrap hidden sm:inline">
              {allFilePaths.length} file
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <TabsList className="h-7">
            <TabsTrigger
              active={isFilesMode}
              onClick={() => send({ type: "SET_VIEW", view: "files" })}
              className="sm:hidden py-0.5 text-[11.5px]"
            >
              <FolderTree className="w-3.5 h-3.5" />
              <span>Files</span>
            </TabsTrigger>
            <TabsTrigger
              active={!isPreviewMode && !isFilesMode}
              onClick={() => send({ type: "SET_VIEW", view: "editor" })}
              className="py-0.5 text-[11.5px]"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Editor</span>
            </TabsTrigger>
            <TabsTrigger
              active={isPreviewMode}
              onClick={() => send({ type: "SET_VIEW", view: "preview" })}
              className="py-0.5 text-[11.5px]"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview</span>
            </TabsTrigger>
          </TabsList>
        </div>
      </div>

      {/* Main IDE Split: File Explorer + Editor/Preview + Terminal */}
      <div className="flex-1 flex flex-col min-h-0">
        <div className="flex-1 flex min-h-0 relative">
          {state.context.explorerOpen && !isFilesMode && (
            <FileExplorer
              entries={entries}
              activePath={state.context.activeFilePath}
              dirtyPaths={dirtyPaths}
              loading={treeLoading}
              className="hidden sm:flex w-[228px] shrink-0"
              onSelectFile={handleSelectFile}
              onCreateEntry={handleCreateEntry}
              onRenameEntry={handleRenameEntry}
              onDeleteEntry={handleDeleteEntry}
              onRefresh={() => void refreshTree(false)}
            />
          )}

          {isFilesMode ? (
            <FileExplorer
              entries={entries}
              activePath={state.context.activeFilePath}
              dirtyPaths={dirtyPaths}
              loading={treeLoading}
              className="flex-1 w-full border-r-0"
              onSelectFile={handleSelectFile}
              onCreateEntry={handleCreateEntry}
              onRenameEntry={handleRenameEntry}
              onDeleteEntry={handleDeleteEntry}
              onRefresh={() => void refreshTree(false)}
            />
          ) : isPreviewMode ? (
            <LivePreviewPane
              taskId={taskId}
              previewUrl={isMobileApp ? undefined : serverPreviewUrl}
              theme={theme}
              isMobileApp={isMobileApp}
              viewportPreset={state.context.viewportPreset}
              previewEngine={state.context.previewEngine}
              refreshKey={state.context.previewRefreshKey}
              filesMap={documentsByPath}
              allFilePaths={allFilePaths}
              onChangeViewport={(preset) =>
                send({ type: "SET_VIEWPORT", preset })
              }
              onChangeEngine={(engine) =>
                send({ type: "SET_PREVIEW_ENGINE", engine })
              }
              onRefresh={() => send({ type: "REFRESH_PREVIEW" })}
              onOpenConsoleTab={() =>
                send({ type: "SET_BOTTOM_TAB", tab: "console" })
              }
              onAppendConsole={handleAppendConsole}
              onSelectFile={handleSelectFile}
            />
          ) : (
            <CodeEditorPane
              theme={theme}
              openTabs={state.context.openTabs}
              activeFile={activeFile}
              documentsByPath={documentsByPath}
              viewMode={state.context.activeView === "diff" ? "diff" : "editor"}
              inlineAiStatus={state.context.inlineAiStatus}
              selectedModel={selectedModel}
              onSelectTab={(path) =>
                send({ type: "OPEN_FILE", path, focusEditor: true })
              }
              onCloseTab={(path) => send({ type: "CLOSE_TAB", path })}
              onChangeCode={handleChangeCode}
              onSaveFile={handleSaveFile}
              onToggleDiff={() =>
                send({
                  type: "SET_VIEW",
                  view: state.context.activeView === "diff" ? "editor" : "diff",
                })
              }
              onStartInlineAi={() => send({ type: "START_INLINE_AI" })}
              onInlineAiSuccess={() => send({ type: "INLINE_AI_READY" })}
              onInlineAiFail={() => send({ type: "INLINE_AI_FAIL" })}
              onInlineAiResolve={() => send({ type: "RESOLVE_INLINE_AI" })}
            />
          )}
        </div>

        <TerminalConsolePane
          taskId={taskId}
          theme={theme}
          isOpen={state.context.terminalOpen}
          activeTab={state.context.bottomTab}
          consoleEntries={consoleEntries}
          allFilePaths={allFilePaths}
          onToggleOpen={() => send({ type: "TOGGLE_TERMINAL" })}
          onChangeTab={(tab) => send({ type: "SET_BOTTOM_TAB", tab })}
          onClearConsole={() => setConsoleEntries([])}
          onWorkspaceMutated={() => void refreshTree(false)}
        />
      </div>
    </div>
  );
};
