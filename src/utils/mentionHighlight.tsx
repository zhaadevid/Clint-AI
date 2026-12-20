import React from "react";

// Matches @plugin tags preceded by start-of-string, whitespace, or opening punctuation
// (avoids highlighting email addresses such as user@gmail.com).
const MENTION_TAG_REGEX = /(^|[\s([{"'])(@[a-zA-Z0-9][a-zA-Z0-9_-]*)/g;

export function renderTextWithBlueMentions(
  text: string,
  options?: { medium?: boolean }
): React.ReactNode {
  if (!text || !text.includes("@")) return text;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  MENTION_TAG_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = MENTION_TAG_REGEX.exec(text)) !== null) {
    const prefix = match[1] || "";
    const tag = match[2];
    const start = match.index;
    const tagStart = start + prefix.length;

    if (tagStart > lastIndex) {
      nodes.push(text.slice(lastIndex, tagStart));
    }

    nodes.push(
      <span
        key={`mention-${tagStart}`}
        className={
          options?.medium
            ? "text-blue-600 dark:text-blue-400 font-medium"
            : "text-blue-600 dark:text-blue-400"
        }
      >
        {tag}
      </span>
    );

    lastIndex = tagStart + tag.length;
  }

  if (lastIndex === 0) return text;
  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}
