import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMachine } from "@xstate/react";
import {
  Code2,
  Eye,
  PanelLeft,
  PanelRightClose,
  Terminal,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { TabsList, TabsTrigger } from "../ui/tabs";
import { AgentWorkflowPhase, ideMachine } from "../../machines/ideMachine";
import { FileExplorer } from "./FileExplorer";
import { CodeEditorPane } from "./CodeEditorPane";
import { LivePreviewPane } from "./LivePreviewPane";
import { TerminalConsolePane } from "./TerminalConsolePane";
import { IdeFileDocument, IdeTreeEntry, PreviewConsoleEntry } from "./types";

interface AgentIdePanelProps {
  taskId: string;
  theme: "light" | "dark";
  selectedModel: string;
  workflowPhase: AgentWorkflowPhase;
  syncSignal: number;
  previewUrlHint?: string;
  requestedFileOpen?: { path: string; seq: number } | null;
  requestedPreviewOpen?: { entryPath?: string; seq: number } | null;
  onClose?: () => void;
}

const PHASE_LABEL: Record<
  AgentWorkflowPhase,
  { label: string; variant: "default" | "accent" | "success" | "warning" | "destructive" }
> = {
  idle: { label: "Siap", variant: "default" },
  analyzing: { label: "Analisis", variant: "accent" },
  clarifying: { label: "Klarifikasi", variant: "warning" },
  planning: { label: "Perencanaan", variant: "accent" },
  executing: { label: "Menulis Kode", variant: "accent" },
  verifying: { label: "Verifikasi", variant: "warning" },
  completed: { label: "Selesai", variant: "success" },
  error: { label: "Gangguan", variant: "destructive" },
};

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
  workflowPhase,
  syncSignal,
  previewUrlHint,
  requestedFileOpen,
  requestedPreviewOpen,
  onClose,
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
  const activeTabRef = useRef(state.context.activeFilePath);
  activeTabRef.current = state.context.activeFilePath;

  useEffect(() => {
    setServerPreviewUrl(previewUrlHint);
  }, [previewUrlHint]);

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
        const res = await fetch(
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
        const res = await fetch(
          `/api/workspace/${encodeURIComponent(taskId)}/tree`
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          entries?: IdeTreeEntry[];
          projectUrl?: string;
        };
        const nextEntries = Array.isArray(data.entries) ? data.entries : [];
        setEntries(nextEntries);
        if (data.projectUrl) {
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
    [taskId, loadFileContent, send]
  );

  useEffect(() => {
    if (prevTaskIdRef.current !== taskId) {
      prevTaskIdRef.current = taskId;
      setDocumentsByPath({});
      setEntries([]);
      setConsoleEntries([]);
      setServerPreviewUrl(previewUrlHint);
      send({ type: "RESET_FOR_TASK" });
    }
    void refreshTree(true);
  }, [taskId, refreshTree, previewUrlHint, send]);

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
      const res = await fetch(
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
      const res = await fetch(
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
      const res = await fetch(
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
      const res = await fetch(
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

  const activeFile = state.context.activeFilePath
    ? documentsByPath[state.context.activeFilePath] ?? null
    : null;
  const phaseBadge = PHASE_LABEL[state.context.workflowPhase];
  const isPreviewMode = state.context.activeView === "preview";

  return (
    <aside
      className="hidden lg:flex flex-col h-full min-w-0 bg-[var(--claude-bg)] border-l border-[var(--claude-border)]"
      aria-label="Agent AI IDE"
    >
      {/* Top IDE Control Bar */}
      <div className="flex items-center justify-between gap-2 px-3 h-11 border-b border-[var(--claude-border)] bg-[var(--claude-sidebar)] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Button
            size="icon"
            variant={state.context.explorerOpen ? "secondary" : "ghost"}
            className="h-7 w-7"
            onClick={() => send({ type: "TOGGLE_EXPLORER" })}
            title={state.context.explorerOpen ? "Sembunyikan Explorer" : "Tampilkan Explorer"}
            aria-label="Toggle File Explorer"
          >
            <PanelLeft className="w-3.5 h-3.5" />
          </Button>
          <span className="text-xs font-semibold tracking-tight text-[var(--claude-text)] whitespace-nowrap">
            Agent IDE
          </span>
          <Badge variant={phaseBadge.variant}>{phaseBadge.label}</Badge>
          {allFilePaths.length > 0 && (
            <span className="text-[11px] text-[var(--claude-text-muted)] tabular-nums whitespace-nowrap">
              {allFilePaths.length} file
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <TabsList className="h-7">
            <TabsTrigger
              active={!isPreviewMode}
              onClick={() => send({ type: "SET_VIEW", view: "editor" })}
              className="py-0.5 text-[11.5px]"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Code Editor</span>
            </TabsTrigger>
            <TabsTrigger
              active={isPreviewMode}
              onClick={() => send({ type: "SET_VIEW", view: "preview" })}
              className="py-0.5 text-[11.5px]"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Live Preview</span>
            </TabsTrigger>
          </TabsList>

          <Button
            size="icon"
            variant={state.context.terminalOpen ? "secondary" : "ghost"}
            className="h-7 w-7"
            onClick={() => send({ type: "TOGGLE_TERMINAL" })}
            title="Toggle Terminal & Console"
            aria-label="Toggle Terminal"
          >
            <Terminal className="w-3.5 h-3.5" />
          </Button>

          {onClose && (
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              onClick={onClose}
              title="Tutup Panel IDE"
              aria-label="Tutup Panel IDE"
            >
              <PanelRightClose className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Main IDE Split: File Explorer + Editor/Preview + Terminal */}
      <div className="flex-1 flex flex-col min-h-0">
        <div className="flex-1 flex min-h-0">
          {state.context.explorerOpen && (
            <FileExplorer
              entries={entries}
              activePath={state.context.activeFilePath}
              dirtyPaths={dirtyPaths}
              loading={treeLoading}
              onSelectFile={handleSelectFile}
              onCreateEntry={handleCreateEntry}
              onRenameEntry={handleRenameEntry}
              onDeleteEntry={handleDeleteEntry}
              onRefresh={() => void refreshTree(false)}
            />
          )}

          {isPreviewMode ? (
            <LivePreviewPane
              taskId={taskId}
              previewUrl={serverPreviewUrl}
              theme={theme}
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
          onToggleOpen={() => send({ type: "TOGGLE_TERMINAL" })}
          onChangeTab={(tab) => send({ type: "SET_BOTTOM_TAB", tab })}
          onClearConsole={() => setConsoleEntries([])}
          onWorkspaceMutated={() => void refreshTree(false)}
        />
      </div>
    </aside>
  );
};
