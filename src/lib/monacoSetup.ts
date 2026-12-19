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

  (
    self as unknown as {
      MonacoEnvironment?: { getWorker: (_: unknown, label: string) => Worker };
    }
  ).MonacoEnvironment = {
    getWorker(_moduleId: unknown, label: string) {
      if (label === "json") return new jsonWorker();
      if (label === "css" || label === "scss" || label === "less") {
        return new cssWorker();
      }
      if (label === "html" || label === "handlebars" || label === "razor") {
        return new htmlWorker();
      }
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
      { token: "comment", foreground: "6A737D", fontStyle: "italic" },
      { token: "keyword", foreground: "B54826", fontStyle: "bold" },
      { token: "keyword.flow", foreground: "A63A50", fontStyle: "bold" },
      { token: "string", foreground: "1E6B47" },
      { token: "string.escape", foreground: "0F766E" },
      { token: "number", foreground: "9A5B13" },
      { token: "regexp", foreground: "B45309" },
      { token: "type", foreground: "1D4ED8" },
      { token: "type.identifier", foreground: "1D4ED8" },
      { token: "identifier", foreground: "1F1E1C" },
      { token: "variable", foreground: "1F1E1C" },
      { token: "function", foreground: "6D28D9" },
      { token: "annotation", foreground: "92400E" },
      { token: "tag", foreground: "B54826" },
      { token: "attribute.name", foreground: "1D4ED8" },
      { token: "attribute.value", foreground: "1E6B47" },
      { token: "delimiter", foreground: "57534E" },
      { token: "operator", foreground: "7C2D12" },
    ],
    colors: {
      "editor.background": "#FAF9F5",
      "editor.foreground": "#1F1E1C",
      "editorLineNumber.foreground": "#A8A399",
      "editorLineNumber.activeForeground": "#1F1E1C",
      "editorCursor.foreground": "#D97757",
      "editor.selectionBackground": "#D977572B",
      "editor.lineHighlightBackground": "#EFECE4",
      "editorGutter.background": "#FAF9F5",
      "editorIndentGuide.background1": "#E6E2D8",
      "editorIndentGuide.activeBackground1": "#C9C3B6",
      "diffEditor.insertedTextBackground": "#16A34A22",
      "diffEditor.removedTextBackground": "#DC262622",
    },
  });

  monaco.editor.defineTheme("clint-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "comment", foreground: "6A9955", fontStyle: "italic" },
      { token: "keyword", foreground: "C586C0" },
      { token: "keyword.flow", foreground: "C586C0" },
      { token: "string", foreground: "CE9178" },
      { token: "string.escape", foreground: "D7BA7D" },
      { token: "number", foreground: "B5CEA8" },
      { token: "regexp", foreground: "D16969" },
      { token: "type", foreground: "4EC9B0" },
      { token: "type.identifier", foreground: "4EC9B0" },
      { token: "identifier", foreground: "D4D4D4" },
      { token: "variable", foreground: "9CDCFE" },
      { token: "function", foreground: "DCDCAA" },
      { token: "annotation", foreground: "DCDCAA" },
      { token: "tag", foreground: "569CD6" },
      { token: "attribute.name", foreground: "9CDCFE" },
      { token: "attribute.value", foreground: "CE9178" },
      { token: "delimiter", foreground: "A8A8A8" },
      { token: "operator", foreground: "D4D4D4" },
    ],
    colors: {
      "editor.background": "#1E1E1E",
      "editor.foreground": "#D4D4D4",
      "editorLineNumber.foreground": "#6E7681",
      "editorLineNumber.activeForeground": "#E6EDF3",
      "editorCursor.foreground": "#D97757",
      "editor.selectionBackground": "#264F78",
      "editor.lineHighlightBackground": "#2A2D2E",
      "editorGutter.background": "#1E1E1E",
      "editorIndentGuide.background1": "#2F3136",
      "editorIndentGuide.activeBackground1": "#50545D",
      "diffEditor.insertedTextBackground": "#22C55E24",
      "diffEditor.removedTextBackground": "#EF444424",
    },
  });

  return monaco;
}

export function toMonacoLanguage(filePath: string, hintLang?: string): string {
  const lower = filePath.toLowerCase();
  const baseName = lower.split("/").pop() || lower;
  if (baseName === "dockerfile" || baseName.endsWith(".dockerfile")) {
    return "dockerfile";
  }
  if (baseName.startsWith(".env") || baseName.endsWith(".env")) {
    return "ini";
  }

  const ext = baseName.includes(".") ? baseName.split(".").pop() || "" : "";
  const map: Record<string, string> = {
    ts: "typescript",
    tsx: "typescript",
    mts: "typescript",
    cts: "typescript",
    js: "javascript",
    jsx: "javascript",
    mjs: "javascript",
    cjs: "javascript",
    html: "html",
    htm: "html",
    vue: "html",
    svelte: "html",
    css: "css",
    scss: "scss",
    sass: "scss",
    less: "less",
    json: "json",
    arb: "json",
    md: "markdown",
    mdx: "mdx",
    py: "python",
    pyw: "python",
    sql: "sql",
    yaml: "yaml",
    yml: "yaml",
    sh: "shell",
    bash: "shell",
    zsh: "shell",
    xml: "xml",
    svg: "xml",
    plist: "xml",
    dart: "dart",
    java: "java",
    kt: "kotlin",
    kts: "kotlin",
    swift: "swift",
    go: "go",
    rs: "rust",
    php: "php",
    rb: "ruby",
    c: "c",
    h: "c",
    cpp: "cpp",
    cc: "cpp",
    cxx: "cpp",
    hpp: "cpp",
    cs: "csharp",
    gradle: "java",
    groovy: "java",
    ini: "ini",
    properties: "ini",
    toml: "ini",
    conf: "ini",
    r: "r",
    lua: "lua",
    pl: "perl",
    ps1: "powershell",
    bat: "bat",
    cmd: "bat",
    graphql: "graphql",
    gql: "graphql",
    proto: "protobuf",
  };
  if (map[ext]) return map[ext];
  if (hintLang === "tsx") return "typescript";
  if (hintLang === "jsx") return "javascript";
  if (hintLang === "bash") return "shell";
  if (hintLang === "groovy") return "java";
  if (hintLang && hintLang !== "text") return hintLang;
  return "plaintext";
}
