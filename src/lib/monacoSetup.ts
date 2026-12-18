import { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import editorWorker from "monaco-editor/editor/editor.worker.js?worker";
import jsonWorker from "monaco-editor/language/json/json.worker.js?worker";
import cssWorker from "monaco-editor/language/css/css.worker.js?worker";
import htmlWorker from "monaco-editor/language/html/html.worker.js?worker";
import tsWorker from "monaco-editor/language/typescript/ts.worker.js?worker";

let initialized = false;

export function ensureMonacoSetup(): typeof monaco {
  if (initialized) return monaco;
  initialized = true;

  (self as unknown as { MonacoEnvironment?: { getWorker: (_: unknown, label: string) => Worker } }).MonacoEnvironment = {
    getWorker(_moduleId: unknown, label: string) {
      if (label === "json") return new jsonWorker();
      if (label === "css" || label === "scss" || label === "less") return new cssWorker();
      if (label === "html" || label === "handlebars" || label === "razor") return new htmlWorker();
      if (label === "typescript" || label === "javascript") return new tsWorker();
      return new editorWorker();
    },
  };

  loader.config({ monaco });

  monaco.typescript.typescriptDefaults.setCompilerOptions({
    target: monaco.typescript.ScriptTarget.Latest,
    allowNonTsExtensions: true,
    moduleResolution: monaco.typescript.ModuleResolutionKind.NodeJs,
    module: monaco.typescript.ModuleKind.ESNext,
    jsx: monaco.typescript.JsxEmit.ReactJSX,
    allowJs: true,
    noEmit: true,
    esModuleInterop: true,
  });

  monaco.typescript.javascriptDefaults.setCompilerOptions({
    target: monaco.typescript.ScriptTarget.Latest,
    allowNonTsExtensions: true,
    allowJs: true,
    checkJs: false,
    jsx: monaco.typescript.JsxEmit.ReactJSX,
  });

  monaco.editor.defineTheme("clint-milk", {
    base: "vs",
    inherit: true,
    rules: [
      { token: "comment", foreground: "8C877E", fontStyle: "italic" },
      { token: "keyword", foreground: "B54826" },
      { token: "string", foreground: "2B6E4E" },
      { token: "number", foreground: "9A5B13" },
      { token: "type", foreground: "245C8A" },
    ],
    colors: {
      "editor.background": "#FAF9F5",
      "editor.foreground": "#1F1E1C",
      "editorLineNumber.foreground": "#A8A399",
      "editorLineNumber.activeForeground": "#1F1E1C",
      "editorCursor.foreground": "#D97757",
      "editor.selectionBackground": "#D977572B",
      "editor.lineHighlightBackground": "#F2EFE8",
      "editorGutter.background": "#FAF9F5",
      "diffEditor.insertedTextBackground": "#16A34A22",
      "diffEditor.removedTextBackground": "#DC262622",
    },
  });

  monaco.editor.defineTheme("clint-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "comment", foreground: "7E7C74", fontStyle: "italic" },
      { token: "keyword", foreground: "E88869" },
      { token: "string", foreground: "85C69A" },
      { token: "number", foreground: "E0B46C" },
      { token: "type", foreground: "84B8E6" },
    ],
    colors: {
      "editor.background": "#1E1E1C",
      "editor.foreground": "#ECEAE4",
      "editorLineNumber.foreground": "#6D6B64",
      "editorLineNumber.activeForeground": "#ECEAE4",
      "editorCursor.foreground": "#D97757",
      "editor.selectionBackground": "#D9775738",
      "editor.lineHighlightBackground": "#272724",
      "editorGutter.background": "#1E1E1C",
      "diffEditor.insertedTextBackground": "#22C55E24",
      "diffEditor.removedTextBackground": "#EF444424",
    },
  });

  return monaco;
}

export function toMonacoLanguage(filePath: string, hintLang?: string): string {
  const ext = filePath.split(".").pop()?.toLowerCase() || "";
  const map: Record<string, string> = {
    ts: "typescript",
    tsx: "typescript",
    js: "javascript",
    jsx: "javascript",
    mjs: "javascript",
    cjs: "javascript",
    html: "html",
    htm: "html",
    css: "css",
    scss: "scss",
    less: "less",
    json: "json",
    md: "markdown",
    mdx: "markdown",
    py: "python",
    sql: "sql",
    yaml: "yaml",
    yml: "yaml",
    sh: "shell",
    bash: "shell",
    xml: "xml",
    svg: "xml",
    dart: "dart",
  };
  if (map[ext]) return map[ext];
  if (hintLang === "tsx") return "typescript";
  if (hintLang === "jsx") return "javascript";
  if (hintLang && hintLang !== "text") return hintLang;
  return "plaintext";
}
