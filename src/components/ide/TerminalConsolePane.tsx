import React, { useEffect, useRef } from "react";
import { Terminal as XTerm } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import { ChevronDown, ChevronUp, Terminal, Trash2, AlertCircle } from "lucide-react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { TabsList, TabsTrigger } from "../ui/tabs";
import { BottomDrawerTab } from "../../machines/ideMachine";
import { PreviewConsoleEntry } from "./types";

interface TerminalConsolePaneProps {
  taskId: string;
  theme: "light" | "dark";
  isOpen: boolean;
  activeTab: BottomDrawerTab;
  consoleEntries: PreviewConsoleEntry[];
  onToggleOpen: () => void;
  onChangeTab: (tab: BottomDrawerTab) => void;
  onClearConsole: () => void;
  onWorkspaceMutated?: () => void;
}

export const TerminalConsolePane: React.FC<TerminalConsolePaneProps> = ({
  taskId,
  theme,
  isOpen,
  activeTab,
  consoleEntries,
  onToggleOpen,
  onChangeTab,
  onClearConsole,
  onWorkspaceMutated,
}) => {
  const xtermHostRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<XTerm | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const lineBufferRef = useRef("");
  const historyRef = useRef<string[]>([]);
  const historyIndexRef = useRef(-1);
  const runningRef = useRef(false);
  const taskIdRef = useRef(taskId);
  const onMutatedRef = useRef(onWorkspaceMutated);

  useEffect(() => {
    taskIdRef.current = taskId;
  }, [taskId]);

  useEffect(() => {
    onMutatedRef.current = onWorkspaceMutated;
  }, [onWorkspaceMutated]);

  useEffect(() => {
    const host = xtermHostRef.current;
    if (!host) return;

    const term = new XTerm({
      cursorBlink: true,
      fontSize: 12,
      lineHeight: 1.35,
      fontFamily: "JetBrains Mono, ui-monospace, monospace",
      convertEol: true,
      theme:
        theme === "dark"
          ? {
              background: "#1A1A18",
              foreground: "#ECEAE4",
              cursor: "#D97757",
              selectionBackground: "#D9775740",
            }
          : {
              background: "#F5F3EC",
              foreground: "#1F1E1C",
              cursor: "#D97757",
              selectionBackground: "#D9775730",
            },
    });

    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host);
    fit.fit();

    termRef.current = term;
    fitRef.current = fit;

    const writePrompt = () => {
      term.write("\r\n\x1b[38;2;217;119;87mworkspace\x1b[0m $ ");
    };

    term.writeln(
      "Clint IDE Terminal (ketik `ls`, `npm run build`, `tsc --noEmit`, `help`, atau `clear`)"
    );
    term.write("\x1b[38;2;217;119;87mworkspace\x1b[0m $ ");

    const runCommand = async (rawCmd: string) => {
      const cmd = rawCmd.trim();
      if (!cmd) {
        writePrompt();
        return;
      }
      historyRef.current.unshift(cmd);
      historyRef.current = historyRef.current.slice(0, 50);
      historyIndexRef.current = -1;

      if (cmd === "clear" || cmd === "cls") {
        term.clear();
        term.write("\x1b[38;2;217;119;87mworkspace\x1b[0m $ ");
        return;
      }

      if (cmd === "help") {
        term.writeln(
          "\r\nPerintah yang didukung: npm, npx, node, tsc, vite, vitest, esbuild, eslint, flutter, dart, ls, mkdir, cp, mv, cat, grep, find, clear"
        );
        writePrompt();
        return;
      }

      runningRef.current = true;
      term.write("\r\n");
      try {
        const res = await fetch(
          `/api/workspace/${encodeURIComponent(taskIdRef.current)}/terminal`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ command: cmd }),
          }
        );
        const data = (await res.json()) as {
          passed?: boolean;
          exitCode?: number;
          stdout?: string;
          stderr?: string;
          error?: string;
        };
        if (!res.ok) {
          term.writeln(`\x1b[31mError: ${data.error || "Perintah ditolak."}\x1b[0m`);
        } else {
          if (data.stdout) term.writeln(data.stdout.replace(/\n$/, ""));
          if (data.stderr) term.writeln(`\x1b[33m${data.stderr.replace(/\n$/, "")}\x1b[0m`);
          if (!data.stdout && !data.stderr) {
            term.writeln(
              data.passed
                ? "Selesai (exit code 0)"
                : `Keluar dengan kode ${data.exitCode ?? 1}`
            );
          }
          if (/^(npm|mkdir|cp|mv|flutter|dart)\b/i.test(cmd)) {
            onMutatedRef.current?.();
          }
        }
      } catch (err) {
        term.writeln(
          `\x1b[31m${err instanceof Error ? err.message : "Gagal menjalankan perintah."}\x1b[0m`
        );
      } finally {
        runningRef.current = false;
        writePrompt();
      }
    };

    const dataDisposable = term.onData((data) => {
      if (runningRef.current) return;
      if (data === "\r") {
        const cmd = lineBufferRef.current;
        lineBufferRef.current = "";
        void runCommand(cmd);
        return;
      }
      if (data === "\u007F") {
        if (lineBufferRef.current.length > 0) {
          lineBufferRef.current = lineBufferRef.current.slice(0, -1);
          term.write("\b \b");
        }
        return;
      }
      if (data === "\u0003") {
        lineBufferRef.current = "";
        term.write("^C");
        writePrompt();
        return;
      }
      if (data === "\x1b[A") {
        if (historyIndexRef.current + 1 < historyRef.current.length) {
          historyIndexRef.current += 1;
          const prevCmd = historyRef.current[historyIndexRef.current];
          while (lineBufferRef.current.length > 0) {
            lineBufferRef.current = lineBufferRef.current.slice(0, -1);
            term.write("\b \b");
          }
          lineBufferRef.current = prevCmd;
          term.write(prevCmd);
        }
        return;
      }
      if (data === "\x1b[B") {
        while (lineBufferRef.current.length > 0) {
          lineBufferRef.current = lineBufferRef.current.slice(0, -1);
          term.write("\b \b");
        }
        if (historyIndexRef.current > 0) {
          historyIndexRef.current -= 1;
          const nextCmd = historyRef.current[historyIndexRef.current];
          lineBufferRef.current = nextCmd;
          term.write(nextCmd);
        } else {
          historyIndexRef.current = -1;
        }
        return;
      }
      if (data >= " ") {
        lineBufferRef.current += data;
        term.write(data);
      }
    });

    const ro = new ResizeObserver(() => {
      try {
        fit.fit();
      } catch {
        // Ignore fit error when collapsed
      }
    });
    ro.observe(host);

    return () => {
      ro.disconnect();
      dataDisposable.dispose();
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!termRef.current) return;
    termRef.current.options.theme =
      theme === "dark"
        ? {
            background: "#1A1A18",
            foreground: "#ECEAE4",
            cursor: "#D97757",
            selectionBackground: "#D9775740",
          }
        : {
            background: "#F5F3EC",
            foreground: "#1F1E1C",
            cursor: "#D97757",
            selectionBackground: "#D9775730",
          };
  }, [theme]);

  useEffect(() => {
    if (isOpen && activeTab === "terminal") {
      requestAnimationFrame(() => {
        try {
          fitRef.current?.fit();
        } catch {
          // Ignore
        }
      });
    }
  }, [isOpen, activeTab]);

  const errorCount = consoleEntries.filter((c) => c.level === "error").length;

  return (
    <div
      className={cn(
        "border-t border-[var(--claude-border)] bg-[var(--claude-sidebar)] flex flex-col shrink-0 transition-[height] duration-150",
        isOpen ? "h-[196px]" : "h-9"
      )}
    >
      <div className="flex items-center justify-between gap-2 px-2.5 h-9 shrink-0 border-b border-[var(--claude-border)]">
        <div className="flex items-center gap-2">
          <TabsList className="h-7">
            <TabsTrigger
              active={activeTab === "terminal"}
              onClick={() => onChangeTab("terminal")}
              className="py-0.5 text-[11px]"
            >
              <Terminal className="w-3 h-3" />
              <span>Terminal</span>
            </TabsTrigger>
            <TabsTrigger
              active={activeTab === "console"}
              onClick={() => onChangeTab("console")}
              className="py-0.5 text-[11px]"
            >
              <AlertCircle className="w-3 h-3" />
              <span>Console</span>
              {consoleEntries.length > 0 && (
                <span
                  className={cn(
                    "ml-0.5 px-1 rounded text-[10px] tabular-nums",
                    errorCount > 0
                      ? "bg-red-500/15 text-red-600 dark:text-red-400"
                      : "bg-[var(--claude-bubble)] text-[var(--claude-text-muted)]"
                  )}
                >
                  {consoleEntries.length}
                </span>
              )}
            </TabsTrigger>
          </TabsList>
        </div>

        <div className="flex items-center gap-1">
          {isOpen && activeTab === "console" && consoleEntries.length > 0 && (
            <Button
              size="icon"
              variant="ghost"
              className="h-6 w-6"
              onClick={onClearConsole}
              title="Bersihkan Console"
            >
              <Trash2 className="w-3 h-3" />
            </Button>
          )}
          <Button
            size="icon"
            variant="ghost"
            className="h-6 w-6"
            onClick={onToggleOpen}
            title={isOpen ? "Sembunyikan Terminal" : "Buka Terminal"}
          >
            {isOpen ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" />
            )}
          </Button>
        </div>
      </div>

      <div className={cn("flex-1 min-h-0 relative", !isOpen && "hidden")}>
        <div
          ref={xtermHostRef}
          className={cn(
            "w-full h-full px-2 py-1.5",
            activeTab !== "terminal" && "hidden"
          )}
        />
        {activeTab === "console" && (
          <div className="w-full h-full overflow-y-auto px-3 py-2 font-mono text-[11.5px] space-y-1 bg-[var(--claude-bg)]">
            {consoleEntries.length === 0 ? (
              <p className="text-[var(--claude-text-muted)] text-xs py-2">
                Belum ada log console dari pratinjau browser.
              </p>
            ) : (
              consoleEntries.map((entry) => (
                <div
                  key={entry.id}
                  className={cn(
                    "flex items-start gap-2 py-0.5 border-b border-[var(--claude-border)]/50",
                    entry.level === "error"
                      ? "text-red-600 dark:text-red-400"
                      : entry.level === "warn"
                        ? "text-amber-700 dark:text-amber-400"
                        : "text-[var(--claude-text)]"
                  )}
                >
                  <span className="text-[10px] text-[var(--claude-text-muted)] tabular-nums shrink-0 pt-0.5">
                    {new Date(entry.timestamp).toLocaleTimeString("id-ID", {
                      hour12: false,
                    })}
                  </span>
                  <span className="uppercase text-[10px] font-semibold w-10 shrink-0 pt-0.5">
                    {entry.level}
                  </span>
                  <span className="break-words whitespace-pre-wrap flex-1">
                    {entry.message}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
