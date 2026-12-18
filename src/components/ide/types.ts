export interface IdeTreeEntry {
  path: string;
  name: string;
  type: "file" | "folder";
  size: number;
  language: string;
  updatedAt: string;
}

export interface IdeFileDocument {
  path: string;
  content: string;
  baselineContent: string;
  language: string;
  dirty: boolean;
  loading?: boolean;
}

export interface PreviewConsoleEntry {
  id: string;
  level: "log" | "info" | "warn" | "error";
  message: string;
  timestamp: number;
}
