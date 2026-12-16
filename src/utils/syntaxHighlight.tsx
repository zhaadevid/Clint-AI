import React from "react";

const KEYWORDS = new Set([
  "abstract", "as", "async", "await", "break", "case", "catch", "class",
  "const", "continue", "debugger", "default", "def", "del", "delete", "do",
  "elif", "else", "enum", "except", "export", "extends", "finally", "fn",
  "for", "from", "func", "function", "global", "if", "impl", "import", "in",
  "interface", "is", "lambda", "let", "match", "mod", "mut", "namespace",
  "new", "nonlocal", "not", "of", "or", "package", "pass", "private",
  "protected", "pub", "public", "raise", "readonly", "return", "self",
  "static", "struct", "super", "switch", "throw", "trait", "try", "type",
  "typeof", "use", "using", "var", "void", "while", "with", "yield",
  "select", "where", "insert", "into", "values", "update", "set", "join",
  "left", "right", "inner", "outer", "group", "order", "by", "having",
  "limit", "create", "table", "alter", "drop", "index", "distinct", "and",
]);

const CONSTANTS_AND_TYPES = new Set([
  "true", "false", "null", "undefined", "NaN", "Infinity", "None", "True",
  "False", "this", "boolean", "number", "string", "object", "any", "unknown",
  "never", "bigint", "symbol", "int", "float", "str", "bool", "list", "dict",
  "Promise", "Array", "Record", "Map", "Set", "Error", "Date", "Math",
  "console", "window", "document", "React", "JSON", "fetch", "Response",
]);

type TokenKind =
  | "plain"
  | "comment"
  | "string"
  | "keyword"
  | "type"
  | "number"
  | "tag"
  | "attr"
  | "func"
  | "punct";

const CLASS_BY_KIND: Record<TokenKind, string> = {
  plain: "text-[#1F1E1C] dark:text-[#ECEAE4]",
  comment: "text-[#7A756B] dark:text-[#8E8B82] italic",
  string: "text-[#2A7B56] dark:text-[#7CC89A]",
  keyword: "text-[#B54B2B] dark:text-[#EA896B] font-medium",
  type: "text-[#9A5B13] dark:text-[#E5B567]",
  number: "text-[#6D47B8] dark:text-[#B89BF4]",
  tag: "text-[#B54B2B] dark:text-[#EA896B]",
  attr: "text-[#2C6B9E] dark:text-[#7BB8E8]",
  func: "text-[#2C6B9E] dark:text-[#7BB8E8]",
  punct: "text-[#6E6B63] dark:text-[#9E9C95]",
};

interface Token {
  kind: TokenKind;
  text: string;
}

function isIdentStart(ch: string): boolean {
  return (
    (ch >= "a" && ch <= "z") ||
    (ch >= "A" && ch <= "Z") ||
    ch === "_" ||
    ch === "$"
  );
}

function isIdentPart(ch: string): boolean {
  return isIdentStart(ch) || (ch >= "0" && ch <= "9") || ch === "-";
}

function isDigit(ch: string): boolean {
  return ch >= "0" && ch <= "9";
}

function tokenizeCode(code: string, language: string): Token[] {
  const lang = language.toLowerCase();
  const isMarkup = ["html", "htm", "xml", "svg", "vue", "svelte"].includes(lang);
  const isCss = ["css", "scss", "sass", "less"].includes(lang);
  const isHashComment = ["python", "py", "bash", "sh", "zsh", "yaml", "yml", "toml", "ruby", "rb", "dockerfile", "makefile", "r"].includes(lang);
  const isSql = lang === "sql";
  const isJson = lang === "json" || lang === "jsonl";

  const tokens: Token[] = [];
  const push = (kind: TokenKind, text: string) => {
    if (!text) return;
    const last = tokens[tokens.length - 1];
    if (last && last.kind === kind) {
      last.text += text;
    } else {
      tokens.push({ kind, text });
    }
  };

  let i = 0;
  const len = code.length;
  let insideHtmlTag = false;

  while (i < len) {
    const ch = code[i];
    const next = code[i + 1] || "";

    // HTML comments
    if (isMarkup && code.startsWith("<!--", i)) {
      const end = code.indexOf("-->", i + 4);
      const sliceEnd = end === -1 ? len : end + 3;
      push("comment", code.slice(i, sliceEnd));
      i = sliceEnd;
      continue;
    }

    // Block comments /* ... */
    if (!isJson && ch === "/" && next === "*") {
      const end = code.indexOf("*/", i + 2);
      const sliceEnd = end === -1 ? len : end + 2;
      push("comment", code.slice(i, sliceEnd));
      i = sliceEnd;
      continue;
    }

    // Line comments // or -- (SQL) or # (Python/Bash/YAML)
    if (
      (!isJson && !isMarkup && ch === "/" && next === "/") ||
      (isSql && ch === "-" && next === "-") ||
      (isHashComment && ch === "#")
    ) {
      const end = code.indexOf("\n", i);
      const sliceEnd = end === -1 ? len : end;
      push("comment", code.slice(i, sliceEnd));
      i = sliceEnd;
      continue;
    }

    // HTML/JSX opening or closing tag markers
    if (isMarkup && ch === "<") {
      const nextCh = code[i + 1] || "";
      if (nextCh === "!" || nextCh === "?" || nextCh === "/" || isIdentStart(nextCh)) {
        insideHtmlTag = true;
        let j = i + 1;
        if (code[j] === "/" || code[j] === "!" || code[j] === "?") j++;
        while (j < len && (isIdentPart(code[j]) || code[j] === ":")) j++;
        push("punct", code.slice(i, i + (code[i + 1] === "/" ? 2 : 1)));
        const tagStart = i + (code[i + 1] === "/" ? 2 : 1);
        if (j > tagStart) {
          push("tag", code.slice(tagStart, j));
        }
        i = j;
        continue;
      }
    }

    if (isMarkup && insideHtmlTag && (ch === ">" || (ch === "/" && next === ">"))) {
      insideHtmlTag = false;
      if (ch === "/") {
        push("punct", "/>");
        i += 2;
      } else {
        push("punct", ">");
        i += 1;
      }
      continue;
    }

    // Strings ("...", '...', `...`)
    if (ch === '"' || ch === "'" || (!isJson && ch === "`")) {
      const quote = ch;
      let j = i + 1;
      while (j < len) {
        if (code[j] === "\\") {
          j += 2;
          continue;
        }
        if (code[j] === quote) {
          j++;
          break;
        }
        if (quote !== "`" && code[j] === "\n") break;
        j++;
      }
      const strToken = code.slice(i, j);
      // JSON property keys before ':'
      if (isJson && quote === '"') {
        let k = j;
        while (k < len && (code[k] === " " || code[k] === "\t")) k++;
        if (code[k] === ":") {
          push("attr", strToken);
          i = j;
          continue;
        }
      }
      push("string", strToken);
      i = j;
      continue;
    }

    // CSS Hex colors (#fff, #D97757)
    if (isCss && ch === "#" && (isDigit(next) || (next >= "a" && next <= "f") || (next >= "A" && next <= "F"))) {
      let j = i + 1;
      while (
        j < len &&
        (isDigit(code[j]) ||
          (code[j] >= "a" && code[j] <= "f") ||
          (code[j] >= "A" && code[j] <= "F"))
      ) {
        j++;
      }
      push("number", code.slice(i, j));
      i = j;
      continue;
    }

    // Numbers
    if (isDigit(ch)) {
      let j = i + 1;
      while (
        j < len &&
        (isDigit(code[j]) ||
          code[j] === "." ||
          code[j] === "x" ||
          code[j] === "X" ||
          code[j] === "_" ||
          (code[j] >= "a" && code[j] <= "f") ||
          (code[j] >= "A" && code[j] <= "F"))
      ) {
        j++;
      }
      if (isCss) {
        while (j < len && ((code[j] >= "a" && code[j] <= "z") || code[j] === "%")) {
          j++;
        }
      }
      push("number", code.slice(i, j));
      i = j;
      continue;
    }

    // Identifiers, keywords, attributes, CSS properties, functions
    if (isIdentStart(ch)) {
      let j = i + 1;
      while (j < len && isIdentPart(code[j])) j++;
      const word = code.slice(i, j);

      if (isMarkup && insideHtmlTag) {
        let k = j;
        while (k < len && (code[k] === " " || code[k] === "\t")) k++;
        if (code[k] === "=") {
          push("attr", word);
          i = j;
          continue;
        }
      }

      if (isCss) {
        let k = j;
        while (k < len && (code[k] === " " || code[k] === "\t")) k++;
        if (code[k] === ":") {
          push("attr", word);
          i = j;
          continue;
        }
      }

      if (KEYWORDS.has(word) || (isSql && KEYWORDS.has(word.toLowerCase()))) {
        push("keyword", word);
      } else if (CONSTANTS_AND_TYPES.has(word)) {
        push("type", word);
      } else {
        let k = j;
        while (k < len && (code[k] === " " || code[k] === "\t")) k++;
        if (code[k] === "(") {
          push("func", word);
        } else if (word[0] >= "A" && word[0] <= "Z" && word.length > 1) {
          push("type", word);
        } else {
          push("plain", word);
        }
      }
      i = j;
      continue;
    }

    // Punctuation vs whitespace/plain
    if ("{}[]().,:;+-*/=<>!&|?~%^".includes(ch)) {
      push("punct", ch);
    } else {
      push("plain", ch);
    }
    i++;
  }

  return tokens;
}

export function renderHighlightedCode(
  code: string,
  language: string
): React.ReactNode {
  if (!code) return null;
  // Cap tokenization length only for ultra-massive 80k+ files to keep UI instant
  if (code.length > 80000) {
    return <span className={CLASS_BY_KIND.plain}>{code}</span>;
  }

  const tokens = tokenizeCode(code, language);
  return tokens.map((tok, idx) =>
    tok.kind === "plain" ? (
      <React.Fragment key={idx}>{tok.text}</React.Fragment>
    ) : (
      <span key={idx} className={CLASS_BY_KIND[tok.kind]}>
        {tok.text}
      </span>
    )
  );
}

export function renderHighlightedLine(
  line: string,
  language: string
): React.ReactNode {
  if (!line) return " ";
  const tokens = tokenizeCode(line, language);
  return tokens.map((tok, idx) =>
    tok.kind === "plain" ? (
      <React.Fragment key={idx}>{tok.text}</React.Fragment>
    ) : (
      <span key={idx} className={CLASS_BY_KIND[tok.kind]}>
        {tok.text}
      </span>
    )
  );
}
