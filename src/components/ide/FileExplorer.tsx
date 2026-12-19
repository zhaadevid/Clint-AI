import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  FilePlus2,
  FolderPlus,
  MoreVertical,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { ExplorerFolderIcon, LanguageFileIcon } from "./LanguageFileIcon";
import { IdeTreeEntry } from "./types";

interface FileExplorerProps {
  entries: IdeTreeEntry[];
  activePath: string | null;
  dirtyPaths: Set<string>;
  loading: boolean;
  className?: string;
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
  className,
  onSelectFile,
  onCreateEntry,
  onRenameEntry,
  onDeleteEntry,
  onRefresh,
}) => {
  const [search, setSearch] = useState("");
  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(
    () => new Set()
  );
  const [creatingType, setCreatingType] = useState<"file" | "folder" | null>(
    null
  );
  const [creatingParent, setCreatingParent] = useState<string>("");
  const [creatingName, setCreatingName] = useState("");
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [confirmDeletePath, setConfirmDeletePath] = useState<string | null>(
    null
  );
  const [openMenuPath, setOpenMenuPath] = useState<string | null>(null);
  const [busyError, setBusyError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenuPath) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest("[data-explorer-menu]")) return;
      setOpenMenuPath(null);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenuPath(null);
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [openMenuPath]);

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

  const startCreate = (type: "file" | "folder", parent = "") => {
    setBusyError(null);
    setOpenMenuPath(null);
    setRenamingPath(null);
    setConfirmDeletePath(null);
    if (parent) {
      setCollapsedFolders((prev) => {
        const next = new Set(prev);
        next.delete(parent);
        return next;
      });
    }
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
    setOpenMenuPath(null);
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

  const renderInlineCreateBox = (parentFolder: string, depth: number) => {
    if (!creatingType || creatingParent !== parentFolder) return null;
    return (
      <div
        className="my-1 mr-1 rounded-lg border border-[var(--claude-accent)]/40 bg-[var(--claude-surface)] p-1.5 space-y-1"
        style={{ marginLeft: `${depth * 14 + 8}px` }}
      >
        <div className="flex items-center gap-1.5 text-[10.5px] text-[var(--claude-text-muted)]">
          {creatingType === "folder" ? (
            <FolderPlus className="w-3 h-3 text-amber-500 shrink-0" />
          ) : (
            <FilePlus2 className="w-3 h-3 text-[var(--claude-accent)] shrink-0" />
          )}
          <span className="truncate">
            {creatingType === "folder" ? "Folder baru" : "File baru"}
            {parentFolder ? ` di ${parentFolder}/` : ""}
          </span>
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
            placeholder={creatingType === "folder" ? "components" : "index.tsx"}
            className="h-6 text-[11.5px] px-2"
            aria-label={
              creatingType === "folder" ? "Nama folder baru" : "Nama file baru"
            }
          />
          <Button
            size="icon"
            variant="default"
            className="h-6 w-6 shrink-0"
            onClick={() => void submitCreate()}
            title="Buat"
          >
            <Check className="w-3 h-3" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="h-6 w-6 shrink-0"
            onClick={() => setCreatingType(null)}
            title="Batal"
          >
            <X className="w-3 h-3" />
          </Button>
        </div>
      </div>
    );
  };

  const renderNode = (node: TreeNode, depth: number) => {
    const isFolder = node.type === "folder";
    const isExpanded =
      search.trim().length > 0 || !collapsedFolders.has(node.path);
    const isActive = !isFolder && activePath === node.path;
    const isDirty = !isFolder && dirtyPaths.has(node.path);
    const isRenaming = renamingPath === node.path;
    const isConfirmDelete = confirmDeletePath === node.path;
    const isMenuOpen = openMenuPath === node.path;

    return (
      <div key={node.path}>
        <div
          className={cn(
            "group relative flex items-center justify-between gap-1 px-2 py-1 rounded-md text-[12px] transition-colors select-none",
            isActive
              ? "bg-[var(--claude-accent)]/15 text-[var(--claude-text)] font-medium"
              : "text-[var(--claude-text)]/90 hover:bg-[var(--claude-hover)]"
          )}
          style={{ paddingLeft: `${depth * 14 + 8}px` }}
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
                  setOpenMenuPath(null);
                  if (isFolder) toggleFolder(node.path);
                  else onSelectFile(node.path);
                }}
                className="flex items-center gap-1.5 flex-1 min-w-0 text-left cursor-pointer py-0.5"
                title={node.path}
              >
                {isFolder ? (
                  <>
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5 text-[var(--claude-text-muted)] shrink-0" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-[var(--claude-text-muted)] shrink-0" />
                    )}
                    <ExplorerFolderIcon expanded={isExpanded} />
                  </>
                ) : (
                  <>
                    <span className="w-3.5 shrink-0" />
                    <LanguageFileIcon
                      fileName={node.name}
                      language={node.language}
                    />
                  </>
                )}
                <span className="truncate font-mono text-[12px]">
                  {node.name}
                </span>
                {isDirty && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-[var(--claude-accent)] shrink-0"
                    title="Belum disimpan"
                  />
                )}
              </button>

              <div className="relative shrink-0" data-explorer-menu>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenMenuPath((prev) =>
                      prev === node.path ? null : node.path
                    );
                  }}
                  aria-expanded={isMenuOpen}
                  aria-haspopup="menu"
                  aria-label={`Opsi untuk ${node.name}`}
                  title={`Opsi ${node.name}`}
                  className={cn(
                    "inline-flex items-center justify-center w-6 h-6 rounded-md transition-colors cursor-pointer",
                    isMenuOpen
                      ? "bg-[var(--claude-bubble)] text-[var(--claude-text)]"
                      : "text-[var(--claude-text-muted)] hover:bg-[var(--claude-bubble)] hover:text-[var(--claude-text)]"
                  )}
                >
                  <MoreVertical className="w-3.5 h-3.5" />
                </button>

                {isMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full mt-1 z-40 w-36 rounded-xl border border-[var(--claude-border)] bg-[var(--claude-surface)] shadow-lg py-1 text-[12px]"
                  >
                    {isFolder && (
                      <>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={(e) => {
                            e.stopPropagation();
                            startCreate("file", node.path);
                          }}
                          className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-[var(--claude-text)] hover:bg-[var(--claude-hover)] cursor-pointer"
                        >
                          <FilePlus2 className="w-3.5 h-3.5 text-[var(--claude-accent)] shrink-0" />
                          <span>File</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={(e) => {
                            e.stopPropagation();
                            startCreate("folder", node.path);
                          }}
                          className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-[var(--claude-text)] hover:bg-[var(--claude-hover)] cursor-pointer"
                        >
                          <FolderPlus className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span>Folder</span>
                        </button>
                        <div className="my-1 border-t border-[var(--claude-border)]" />
                      </>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={(e) => {
                        e.stopPropagation();
                        startRename(node);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-[var(--claude-text)] hover:bg-[var(--claude-hover)] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5 text-[var(--claude-text-muted)] shrink-0" />
                      <span>Ganti Nama</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenMenuPath(null);
                        setConfirmDeletePath(node.path);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Hapus</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {isFolder && isExpanded && (
          <div>
            {renderInlineCreateBox(node.path, depth + 1)}
            {node.children.map((child) => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label="Penjelajah File Proyek"
      className={cn(
        "border-r border-[var(--claude-border)] bg-[var(--claude-sidebar)] flex flex-col min-h-0 select-none",
        className
      )}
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
            onClick={() => startCreate("file", "")}
            title="Buat File Baru"
            aria-label="Buat File Baru"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="h-6 w-6"
            onClick={() => startCreate("folder", "")}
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
            className="h-7 pl-6.5 pr-6 text-[11.5px] bg-[var(--claude-surface)]"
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

      {busyError && (
        <div className="px-2.5 py-1.5 text-[11px] text-red-600 dark:text-red-400 bg-red-500/8 border-b border-red-500/20 break-words">
          {busyError}
        </div>
      )}

      <div className="flex-1 overflow-y-auto overflow-x-hidden p-1.5 space-y-0.5">
        {renderInlineCreateBox("", 0)}

        {tree.length === 0 && !creatingType ? (
          <div className="px-2 py-6 text-center space-y-2">
            <p className="text-[11.5px] text-[var(--claude-text-muted)] leading-relaxed">
              {search
                ? "Tidak ada file yang cocok."
                : "Belum ada file di ruang kerja ini."}
            </p>
            {!search && (
              <div className="flex items-center justify-center gap-1.5">
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => startCreate("file", "")}
                >
                  <FilePlus2 className="w-3 h-3" />
                  <span>File</span>
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => startCreate("folder", "")}
                >
                  <FolderPlus className="w-3 h-3" />
                  <span>Folder</span>
                </Button>
              </div>
            )}
          </div>
        ) : (
          tree.map((node) => renderNode(node, 0))
        )}
      </div>
    </div>
  );
};
