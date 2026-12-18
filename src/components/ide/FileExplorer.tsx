import React, { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileJson,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Globe,
  Palette,
  Pencil,
  RefreshCw,
  Search,
  Smartphone,
  Trash2,
  X,
  Check,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { IdeTreeEntry } from "./types";

interface FileExplorerProps {
  entries: IdeTreeEntry[];
  activePath: string | null;
  dirtyPaths: Set<string>;
  loading: boolean;
  onSelectFile: (path: string) => void;
  onCreateEntry: (path: string, type: "file" | "folder") => Promise<void>;
  onRenameEntry: (oldPath: string, newPath: string) => Promise<void>;
  onDeleteEntry: (path: string) => Promise<void>;
  onRefresh: () => void;
}

interface TreeNode {
  path: string;
  name: string;
  type: "file" | "folder";
  language: string;
  children: TreeNode[];
}

function getFileIcon(name: string, language: string) {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  if (ext === "html" || ext === "htm" || language === "html") {
    return <Globe className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0" />;
  }
  if (ext === "css" || ext === "scss" || language === "css") {
    return <Palette className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />;
  }
  if (ext === "json" || language === "json") {
    return <FileJson className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />;
  }
  if (ext === "dart" || language === "dart") {
    return <Smartphone className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />;
  }
  if (["ts", "tsx", "js", "jsx", "mjs", "cjs", "py"].includes(ext)) {
    return <FileCode2 className="w-3.5 h-3.5 text-[var(--claude-accent)] shrink-0" />;
  }
  return <FileText className="w-3.5 h-3.5 text-[var(--claude-text-muted)] shrink-0" />;
}

function buildTree(entries: IdeTreeEntry[]): TreeNode[] {
  const root: TreeNode[] = [];
  const nodeMap = new Map<string, TreeNode>();

  const ensureFolder = (folderPath: string): TreeNode => {
    const existing = nodeMap.get(folderPath);
    if (existing) return existing;
    const parts = folderPath.split("/");
    const name = parts[parts.length - 1];
    const node: TreeNode = {
      path: folderPath,
      name,
      type: "folder",
      language: "folder",
      children: [],
    };
    nodeMap.set(folderPath, node);
    if (parts.length === 1) {
      root.push(node);
    } else {
      const parentPath = parts.slice(0, -1).join("/");
      const parent = ensureFolder(parentPath);
      parent.children.push(node);
    }
    return node;
  };

  for (const entry of entries) {
    if (entry.type === "folder") {
      ensureFolder(entry.path);
    }
  }

  for (const entry of entries) {
    if (entry.type !== "file") continue;
    const parts = entry.path.split("/");
    const node: TreeNode = {
      path: entry.path,
      name: entry.name,
      type: "file",
      language: entry.language,
      children: [],
    };
    if (parts.length === 1) {
      root.push(node);
    } else {
      const parent = ensureFolder(parts.slice(0, -1).join("/"));
      parent.children.push(node);
    }
  }

  const sortNodes = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    for (const n of nodes) {
      if (n.children.length > 0) sortNodes(n.children);
    }
  };
  sortNodes(root);
  return root;
}

export const FileExplorer: React.FC<FileExplorerProps> = ({
  entries,
  activePath,
  dirtyPaths,
  loading,
  onSelectFile,
  onCreateEntry,
  onRenameEntry,
  onDeleteEntry,
  onRefresh,
}) => {
  const [search, setSearch] = useState("");
  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(() => new Set());
  const [creatingType, setCreatingType] = useState<"file" | "folder" | null>(null);
  const [creatingParent, setCreatingParent] = useState<string>("");
  const [creatingName, setCreatingName] = useState("");
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [confirmDeletePath, setConfirmDeletePath] = useState<string | null>(null);
  const [busyError, setBusyError] = useState<string | null>(null);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) => e.path.toLowerCase().includes(q));
  }, [entries, search]);

  const tree = useMemo(() => buildTree(filteredEntries), [filteredEntries]);

  const toggleFolder = (folderPath: string) => {
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderPath)) next.delete(folderPath);
      else next.add(folderPath);
      return next;
    });
  };

  const selectedFolderPrefix = useMemo(() => {
    if (!activePath) return "";
    const parts = activePath.split("/");
    return parts.length > 1 ? parts.slice(0, -1).join("/") : "";
  }, [activePath]);

  const startCreate = (type: "file" | "folder", parent = "") => {
    setBusyError(null);
    setRenamingPath(null);
    setConfirmDeletePath(null);
    setCreatingType(type);
    setCreatingParent(parent);
    setCreatingName("");
  };

  const submitCreate = async () => {
    if (!creatingType) return;
    const trimmed = creatingName.trim().replace(/^\/+|\/+$/g, "");
    if (!trimmed) {
      setCreatingType(null);
      return;
    }
    const fullPath = creatingParent ? `${creatingParent}/${trimmed}` : trimmed;
    try {
      setBusyError(null);
      await onCreateEntry(fullPath, creatingType);
      if (creatingParent) {
        setCollapsedFolders((prev) => {
          const next = new Set(prev);
          next.delete(creatingParent);
          return next;
        });
      }
      setCreatingType(null);
      setCreatingName("");
    } catch (err) {
      setBusyError(err instanceof Error ? err.message : "Gagal membuat item.");
    }
  };

  const startRename = (node: TreeNode) => {
    setBusyError(null);
    setCreatingType(null);
    setConfirmDeletePath(null);
    setRenamingPath(node.path);
    setRenameValue(node.name);
  };

  const submitRename = async (oldPath: string) => {
    const trimmed = renameValue.trim().replace(/^\/+|\/+$/g, "");
    if (!trimmed) {
      setRenamingPath(null);
      return;
    }
    const parts = oldPath.split("/");
    const newPath =
      parts.length > 1 ? `${parts.slice(0, -1).join("/")}/${trimmed}` : trimmed;
    if (newPath === oldPath) {
      setRenamingPath(null);
      return;
    }
    try {
      setBusyError(null);
      await onRenameEntry(oldPath, newPath);
      setRenamingPath(null);
    } catch (err) {
      setBusyError(err instanceof Error ? err.message : "Gagal mengganti nama.");
    }
  };

  const handleDelete = async (targetPath: string) => {
    try {
      setBusyError(null);
      await onDeleteEntry(targetPath);
      setConfirmDeletePath(null);
    } catch (err) {
      setBusyError(err instanceof Error ? err.message : "Gagal menghapus.");
    }
  };

  const renderNode = (node: TreeNode, depth: number) => {
    const isFolder = node.type === "folder";
    const isExpanded = search.trim().length > 0 || !collapsedFolders.has(node.path);
    const isActive = !isFolder && activePath === node.path;
    const isDirty = !isFolder && dirtyPaths.has(node.path);
    const isRenaming = renamingPath === node.path;
    const isConfirmDelete = confirmDeletePath === node.path;

    return (
      <div key={node.path}>
        <div
          className={cn(
            "group flex items-center justify-between gap-1 px-2 py-1 rounded-md text-[12px] transition-colors select-none",
            isActive
              ? "bg-[var(--claude-accent)]/14 text-[var(--claude-text)] font-medium"
              : "text-[var(--claude-text)]/85 hover:bg-[var(--claude-hover)]"
          )}
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
        >
          {isRenaming ? (
            <div className="flex items-center gap-1 flex-1 min-w-0">
              <Input
                autoFocus
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void submitRename(node.path);
                  if (e.key === "Escape") setRenamingPath(null);
                }}
                className="h-6 text-[11.5px] px-1.5"
                aria-label="Nama baru"
              />
              <Button
                size="icon"
                variant="ghost"
                className="h-6 w-6"
                onClick={() => void submitRename(node.path)}
                title="Simpan nama"
              >
                <Check className="w-3 h-3 text-emerald-600" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-6 w-6"
                onClick={() => setRenamingPath(null)}
                title="Batal"
              >
                <X className="w-3 h-3" />
              </Button>
            </div>
          ) : isConfirmDelete ? (
            <div className="flex items-center justify-between gap-1 flex-1 min-w-0">
              <span className="text-[11px] text-red-600 dark:text-red-400 truncate">
                Hapus {node.name}?
              </span>
              <div className="flex items-center gap-0.5 shrink-0">
                <Button
                  size="xs"
                  variant="destructive"
                  className="h-5 px-1.5 text-[10px]"
                  onClick={() => void handleDelete(node.path)}
                >
                  Ya
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  className="h-5 px-1.5 text-[10px]"
                  onClick={() => setConfirmDeletePath(null)}
                >
                  Batal
                </Button>
              </div>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  if (isFolder) toggleFolder(node.path);
                  else onSelectFile(node.path);
                }}
                className="flex items-center gap-1.5 flex-1 min-w-0 text-left cursor-pointer"
                title={node.path}
              >
                {isFolder ? (
                  <>
                    {isExpanded ? (
                      <ChevronDown className="w-3 h-3 text-[var(--claude-text-muted)] shrink-0" />
                    ) : (
                      <ChevronRight className="w-3 h-3 text-[var(--claude-text-muted)] shrink-0" />
                    )}
                    {isExpanded ? (
                      <FolderOpen className="w-3.5 h-3.5 text-[var(--claude-accent)] shrink-0" />
                    ) : (
                      <Folder className="w-3.5 h-3.5 text-[var(--claude-accent)] shrink-0" />
                    )}
                  </>
                ) : (
                  <>
                    <span className="w-3 shrink-0" />
                    {getFileIcon(node.name, node.language)}
                  </>
                )}
                <span className="truncate font-mono text-[11.5px]">{node.name}</span>
                {isDirty && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-[var(--claude-accent)] shrink-0"
                    title="Belum disimpan"
                  />
                )}
              </button>

              <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                {isFolder && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      startCreate("file", node.path);
                    }}
                    className="p-1 rounded hover:bg-[var(--claude-bubble)] text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] cursor-pointer"
                    title={`File baru di ${node.name}`}
                  >
                    <FilePlus2 className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    startRename(node);
                  }}
                  className="p-1 rounded hover:bg-[var(--claude-bubble)] text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] cursor-pointer"
                  title="Ganti nama"
                >
                  <Pencil className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setConfirmDeletePath(node.path);
                  }}
                  className="p-1 rounded hover:bg-[var(--claude-bubble)] text-[var(--claude-text-muted)] hover:text-red-600 cursor-pointer"
                  title="Hapus"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </>
          )}
        </div>

        {isFolder && isExpanded && (
          <div>
            {node.children.map((child) => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <aside
      className="w-[228px] shrink-0 border-r border-[var(--claude-border)] bg-[var(--claude-sidebar)] flex flex-col min-h-0 select-none"
      aria-label="Penjelajah File Proyek"
    >
      <div className="flex items-center justify-between gap-1 px-2.5 py-2 border-b border-[var(--claude-border)]">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--claude-text-muted)] truncate">
          Explorer
        </span>
        <div className="flex items-center gap-0.5 shrink-0">
          <Button
            size="icon"
            variant="ghost"
            className="h-6 w-6"
            onClick={() => startCreate("file", selectedFolderPrefix)}
            title="Buat File Baru"
            aria-label="Buat File Baru"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="h-6 w-6"
            onClick={() => startCreate("folder", selectedFolderPrefix)}
            title="Buat Folder Baru"
            aria-label="Buat Folder Baru"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="h-6 w-6"
            onClick={onRefresh}
            title="Muat Ulang File"
            aria-label="Muat Ulang File"
          >
            <RefreshCw className={cn("w-3 h-3", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      <div className="px-2 py-1.5 border-b border-[var(--claude-border)]">
        <div className="relative flex items-center">
          <Search className="w-3 h-3 text-[var(--claude-text-muted)] absolute left-2 pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari file..."
            className="h-6.5 pl-6.5 pr-6 text-[11.5px] bg-[var(--claude-surface)]"
            aria-label="Cari file dalam proyek"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-1.5 text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] cursor-pointer"
              aria-label="Bersihkan pencarian"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {creatingType && (
        <div className="px-2 py-1.5 border-b border-[var(--claude-border)] bg-[var(--claude-surface)] space-y-1">
          <div className="text-[10.5px] text-[var(--claude-text-muted)] truncate">
            {creatingType === "folder" ? "Folder baru" : "File baru"}
            {creatingParent ? ` di ${creatingParent}/` : ""}
          </div>
          <div className="flex items-center gap-1">
            <Input
              autoFocus
              value={creatingName}
              onChange={(e) => setCreatingName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void submitCreate();
                if (e.key === "Escape") setCreatingType(null);
              }}
              placeholder={creatingType === "folder" ? "src/components" : "app.tsx"}
              className="h-6 text-[11.5px]"
            />
            <Button
              size="icon"
              variant="default"
              className="h-6 w-6"
              onClick={() => void submitCreate()}
              title="Buat"
            >
              <Check className="w-3 h-3" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-6 w-6"
              onClick={() => setCreatingType(null)}
              title="Batal"
            >
              <X className="w-3 h-3" />
            </Button>
          </div>
        </div>
      )}

      {busyError && (
        <div className="px-2.5 py-1.5 text-[11px] text-red-600 dark:text-red-400 bg-red-500/8 border-b border-red-500/20 break-words">
          {busyError}
        </div>
      )}

      <div className="flex-1 overflow-y-auto overflow-x-hidden p-1.5 space-y-0.5">
        {tree.length === 0 ? (
          <div className="px-2 py-6 text-center space-y-2">
            <p className="text-[11.5px] text-[var(--claude-text-muted)] leading-relaxed">
              {search
                ? "Tidak ada file yang cocok."
                : "Belum ada file di ruang kerja ini."}
            </p>
            {!search && (
              <Button
                size="xs"
                variant="outline"
                onClick={() => startCreate("file", "")}
              >
                <FilePlus2 className="w-3 h-3" />
                <span>Buat File</span>
              </Button>
            )}
          </div>
        ) : (
          tree.map((node) => renderNode(node, 0))
        )}
      </div>
    </aside>
  );
};
