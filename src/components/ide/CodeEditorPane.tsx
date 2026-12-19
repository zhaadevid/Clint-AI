import React, { useEffect, useRef, useState } from "react";
import Editor, { DiffEditor, type OnMount } from "@monaco-editor/react";
import { apiFetch } from "../../lib/firebaseAuth";
import type * as monacoType from "monaco-editor";
import {
  Check,
  Code2,
  GitCompare,
  Loader2,
  Save,
  Sparkles,
  X,
} from "lucide-react";
import { ensureMonacoSetup, toMonacoLanguage } from "../../lib/monacoSetup";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import { IdeFileDocument } from "./types";
import { InlineAiStatus } from "../../machines/ideMachine";
import { LanguageFileIcon } from "./LanguageFileIcon";

interface CodeEditorPaneProps {
  theme: "light" | "dark";
  openTabs: string[];
  activeFile: IdeFileDocument | null;
  documentsByPath: Record<string, IdeFileDocument>;
  viewMode: "editor" | "diff";
  inlineAiStatus: InlineAiStatus;
  selectedModel: string;
  onSelectTab: (path: string) => void;
  onCloseTab: (path: string) => void;
  onChangeCode: (path: string, nextCode: string) => void;
  onSaveFile: (path: string) => Promise<void>;
  onToggleDiff: () => void;
  onStartInlineAi: () => void;
  onInlineAiSuccess: () => void;
  onInlineAiFail: () => void;
  onInlineAiResolve: () => void;
}

export const CodeEditorPane: React.FC<CodeEditorPaneProps> = ({
  theme,
  openTabs,
  activeFile,
  documentsByPath,
  viewMode,
  inlineAiStatus,
  selectedModel,
  onSelectTab,
  onCloseTab,
  onChangeCode,
  onSaveFile,
  onToggleDiff,
  onStartInlineAi,
  onInlineAiSuccess,
  onInlineAiFail,
  onInlineAiResolve,
}) => {
  const editorRef = useRef<monacoType.editor.IStandaloneCodeEditor | null>(null);
  const [inlinePromptOpen, setInlinePromptOpen] = useState(false);
  const [inlineInstruction, setInlineInstruction] = useState("");
  const [inlineSelectionText, setInlineSelectionText] = useState("");
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [proposedCode, setProposedCode] = useState<string | null>(null);
  const [proposedModelUsed, setProposedModelUsed] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    ensureMonacoSetup();
  }, []);

  useEffect(() => {
    setInlinePromptOpen(false);
    setInlineError(null);
    setProposedCode(null);
    setProposedModelUsed(null);
  }, [activeFile?.path]);

  const handleOpenInlinePrompt = () => {
    if (!activeFile) return;
    const ed = editorRef.current;
    let selected = "";
    if (ed) {
      const sel = ed.getSelection();
      const model = ed.getModel();
      if (sel && model && !sel.isEmpty()) {
        selected = model.getValueInRange(sel);
      }
    }
    setInlineSelectionText(selected);
    setInlineError(null);
    setInlinePromptOpen(true);
  };

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      if (activeFile) {
        void triggerSave(activeFile.path);
      }
    });
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyK, () => {
      handleOpenInlinePrompt();
    });
  };

  const triggerSave = async (filePath: string) => {
    try {
      setSaving(true);
      await onSaveFile(filePath);
    } finally {
      setSaving(false);
    }
  };

  const submitInlineEdit = async () => {
    if (!activeFile || !inlineInstruction.trim()) return;
    try {
      setInlineError(null);
      onStartInlineAi();
      const res = await apiFetch("/api/ide/inline-edit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filePath: activeFile.path,
          code: activeFile.content,
          selection: inlineSelectionText,
          instruction: inlineInstruction.trim(),
          model: selectedModel,
        }),
      });
      const data = (await res.json()) as {
        editedCode?: string;
        modelUsed?: string;
        error?: string;
      };
      if (!res.ok || !data.editedCode) {
        throw new Error(data.error || "Gagal memproses edit AI.");
      }
      const cleanModelUsed = (data.modelUsed || "")
        .replace(/:free$/i, "")
        .replace(/\b(free|gratis)\b/gi, "")
        .replace(/\s{2,}/g, " ")
        .trim();
      setProposedCode(data.editedCode);
      setProposedModelUsed(cleanModelUsed || null);
      onInlineAiSuccess();
    } catch (err) {
      setInlineError(err instanceof Error ? err.message : "Gagal menjalankan edit AI.");
      onInlineAiFail();
    }
  };

  const acceptProposedEdit = async () => {
    if (!activeFile || proposedCode === null) return;
    onChangeCode(activeFile.path, proposedCode);
    setProposedCode(null);
    setProposedModelUsed(null);
    setInlinePromptOpen(false);
    setInlineInstruction("");
    onInlineAiResolve();
  };

  const rejectProposedEdit = () => {
    setProposedCode(null);
    setProposedModelUsed(null);
    onInlineAiResolve();
  };

  const monacoTheme = theme === "dark" ? "clint-dark" : "clint-milk";
  const monacoLang = activeFile
    ? toMonacoLanguage(activeFile.path, activeFile.language)
    : "plaintext";

  const showAiReviewDiff = proposedCode !== null && activeFile !== null;
  const showDiff = showAiReviewDiff || (viewMode === "diff" && activeFile !== null);

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[var(--claude-bg)]">
      {/* Tabs Strip */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--claude-border)] bg-[var(--claude-sidebar)] px-2 h-9 shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto min-w-0 no-scrollbar">
          {openTabs.length === 0 ? (
            <span className="px-2 text-[11.5px] text-[var(--claude-text-muted)] whitespace-nowrap">
              Pilih file di Explorer untuk mulai mengedit
            </span>
          ) : (
            openTabs.map((tabPath) => {
              const doc = documentsByPath[tabPath];
              const isSelected = activeFile?.path === tabPath;
              const fileName = tabPath.split("/").pop() || tabPath;
              return (
                <div
                  key={tabPath}
                  className={cn(
                    "group inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border text-[11.5px] shrink-0 transition-colors",
                    isSelected
                      ? "bg-[var(--claude-surface)] border-[var(--claude-border)] text-[var(--claude-text)] font-medium"
                      : "border-transparent text-[var(--claude-text-muted)] hover:bg-[var(--claude-hover)] hover:text-[var(--claude-text)]"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelectTab(tabPath)}
                    className="inline-flex items-center gap-1.5 cursor-pointer font-mono whitespace-nowrap"
                    title={tabPath}
                  >
                    <LanguageFileIcon
                      fileName={fileName}
                      language={doc?.language}
                    />
                    <span>{fileName}</span>
                    {doc?.dirty && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-[var(--claude-accent)]"
                        title="Perubahan belum disimpan"
                      />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(tabPath);
                    }}
                    className="p-0.5 rounded hover:bg-[var(--claude-bubble)] opacity-70 hover:opacity-100 cursor-pointer"
                    aria-label={`Tutup ${fileName}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        {activeFile && (
          <div className="flex items-center gap-1 shrink-0">
            <Button
              size="xs"
              variant={inlinePromptOpen ? "default" : "outline"}
              onClick={handleOpenInlinePrompt}
              title="Inline AI Editing (Ctrl/Cmd+K)"
            >
              <Sparkles className="w-3 h-3" />
              <span>Edit AI</span>
            </Button>
            <Button
              size="xs"
              variant={viewMode === "diff" ? "secondary" : "outline"}
              onClick={onToggleDiff}
              title="Lihat Diff Perubahan"
            >
              <GitCompare className="w-3 h-3" />
              <span>Diff</span>
            </Button>
            <Button
              size="xs"
              variant={activeFile.dirty ? "default" : "outline"}
              disabled={!activeFile.dirty || saving}
              onClick={() => void triggerSave(activeFile.path)}
              title="Simpan File (Ctrl/Cmd+S)"
            >
              {saving ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Save className="w-3 h-3" />
              )}
              <span>Simpan</span>
            </Button>
          </div>
        )}
      </div>

      {/* Inline AI Editing Prompt Bar */}
      {inlinePromptOpen && activeFile && (
        <div className="px-3 py-2 border-b border-[var(--claude-border)] bg-[var(--claude-surface)] flex flex-col gap-1.5 shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-[var(--claude-accent)] shrink-0" />
            <Input
              autoFocus
              value={inlineInstruction}
              onChange={(e) => setInlineInstruction(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void submitInlineEdit();
                }
                if (e.key === "Escape") {
                  setInlinePromptOpen(false);
                }
              }}
              placeholder={
                inlineSelectionText
                  ? "Instruksi edit AI untuk bagian terpilih..."
                  : `Instruksi edit AI untuk ${activeFile.path.split("/").pop()}...`
              }
              className="h-7 flex-1 text-xs"
            />
            {inlineSelectionText && (
              <Badge variant="accent">Seleksi aktif</Badge>
            )}
            <Button
              size="sm"
              disabled={!inlineInstruction.trim() || inlineAiStatus === "generating"}
              onClick={() => void submitInlineEdit()}
            >
              {inlineAiStatus === "generating" ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>Memproses</span>
                </>
              ) : (
                <span>Terapkan</span>
              )}
            </Button>
            <Button
              size="icon"
              variant="ghost"
              onClick={() => setInlinePromptOpen(false)}
              title="Tutup bar AI"
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
          {inlineError && (
            <p className="text-[11px] text-red-600 dark:text-red-400">{inlineError}</p>
          )}
        </div>
      )}

      {/* Diff Review Banner for Inline AI */}
      {showAiReviewDiff && (
        <div className="px-3 py-1.5 border-b border-[var(--claude-border)] bg-[var(--claude-accent)]/10 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <GitCompare className="w-3.5 h-3.5 text-[var(--claude-accent)] shrink-0" />
            <span className="text-[11.5px] font-medium text-[var(--claude-text)] truncate">
              Pratinjau perubahan Inline AI
            </span>
            {proposedModelUsed && (
              <Badge variant="default" className="font-mono text-[10.5px]">
                {proposedModelUsed}
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button size="xs" variant="outline" onClick={rejectProposedEdit}>
              <X className="w-3 h-3" />
              <span>Tolak</span>
            </Button>
            <Button size="xs" variant="default" onClick={() => void acceptProposedEdit()}>
              <Check className="w-3 h-3" />
              <span>Terima Perubahan</span>
            </Button>
          </div>
        </div>
      )}

      {/* Main Editor / Diff Surface */}
      <div className="flex-1 min-h-0 relative">
        {!activeFile ? (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-2">
            <div className="w-10 h-10 rounded-xl border border-[var(--claude-border)] bg-[var(--claude-surface)] flex items-center justify-center text-[var(--claude-accent)]">
              <Code2 className="w-5 h-5" />
            </div>
            <p className="text-sm font-medium text-[var(--claude-text)]">
              Agent AI Code Editor
            </p>
            <p className="text-xs text-[var(--claude-text-muted)] max-w-sm leading-relaxed">
              Pilih file di Explorer untuk membuka tab editor dengan syntax highlighting, pelengkapan kode, diff viewer, dan penyuntingan AI inline.
            </p>
          </div>
        ) : activeFile.loading ? (
          <div className="h-full flex items-center justify-center gap-2 text-xs text-[var(--claude-text-muted)]">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--claude-accent)]" />
            <span>Memuat {activeFile.path}...</span>
          </div>
        ) : showDiff ? (
          <DiffEditor
            height="100%"
            theme={monacoTheme}
            language={monacoLang}
            original={
              showAiReviewDiff ? activeFile.content : activeFile.baselineContent
            }
            modified={
              showAiReviewDiff ? proposedCode ?? activeFile.content : activeFile.content
            }
            options={{
              readOnly: showAiReviewDiff,
              renderSideBySide: true,
              minimap: { enabled: false },
              fontFamily: "JetBrains Mono, ui-monospace, monospace",
              fontSize: 12.5,
              lineHeight: 20,
              scrollBeyondLastLine: false,
              automaticLayout: true,
            }}
          />
        ) : (
          <Editor
            height="100%"
            theme={monacoTheme}
            path={activeFile.path}
            language={monacoLang}
            value={activeFile.content}
            onChange={(val) => onChangeCode(activeFile.path, val ?? "")}
            onMount={handleMount}
            options={{
              minimap: { enabled: false },
              fontFamily: "JetBrains Mono, ui-monospace, monospace",
              fontSize: 12.5,
              lineHeight: 20,
              tabSize: 2,
              wordWrap: "on",
              quickSuggestions: true,
              suggestOnTriggerCharacters: true,
              parameterHints: { enabled: true },
              formatOnPaste: true,
              scrollBeyondLastLine: false,
              smoothScrolling: true,
              automaticLayout: true,
              renderLineHighlight: "all",
              bracketPairColorization: { enabled: true },
              guides: { bracketPairs: true, indentation: true },
              folding: true,
              showFoldingControls: "mouseover",
              lineNumbersMinChars: 3,
              padding: { top: 10, bottom: 10 },
            }}
          />
        )}
      </div>
    </div>
  );
};
