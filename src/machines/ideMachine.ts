import { assign, setup } from "xstate";

export type AgentWorkflowPhase =
  | "idle"
  | "analyzing"
  | "clarifying"
  | "planning"
  | "executing"
  | "verifying"
  | "completed"
  | "error";

export type IdeSurfaceMode = "files" | "editor" | "diff" | "preview";
export type ViewportPreset = "desktop" | "tablet" | "mobile";
export type PreviewEngine = "workspace" | "sandpack";
export type BottomDrawerTab = "terminal" | "console";
export type InlineAiStatus = "idle" | "generating" | "reviewing" | "error";

export interface IdeMachineContext {
  workflowPhase: AgentWorkflowPhase;
  activeView: IdeSurfaceMode;
  viewportPreset: ViewportPreset;
  previewEngine: PreviewEngine;
  previewRefreshKey: number;
  terminalOpen: boolean;
  bottomTab: BottomDrawerTab;
  explorerOpen: boolean;
  openTabs: string[];
  activeFilePath: string | null;
  inlineAiStatus: InlineAiStatus;
}

export type IdeMachineEvent =
  | { type: "SYNC_WORKFLOW_PHASE"; phase: AgentWorkflowPhase }
  | { type: "SET_VIEW"; view: IdeSurfaceMode }
  | { type: "OPEN_FILE"; path: string; focusEditor?: boolean }
  | { type: "CLOSE_TAB"; path: string }
  | { type: "RENAME_PATH"; oldPath: string; newPath: string }
  | { type: "DELETE_PATH"; path: string }
  | { type: "SET_VIEWPORT"; preset: ViewportPreset }
  | { type: "SET_PREVIEW_ENGINE"; engine: PreviewEngine }
  | { type: "REFRESH_PREVIEW" }
  | { type: "TOGGLE_TERMINAL"; open?: boolean }
  | { type: "SET_BOTTOM_TAB"; tab: BottomDrawerTab }
  | { type: "TOGGLE_EXPLORER"; open?: boolean }
  | { type: "SYNC_MOBILE_MODE"; isMobile: boolean }
  | { type: "START_INLINE_AI" }
  | { type: "INLINE_AI_READY" }
  | { type: "INLINE_AI_FAIL" }
  | { type: "RESOLVE_INLINE_AI" }
  | { type: "RESET_FOR_TASK" };

const INITIAL_CONTEXT: IdeMachineContext = {
  workflowPhase: "idle",
  activeView: "editor",
  viewportPreset: "desktop",
  previewEngine: "workspace",
  previewRefreshKey: 0,
  terminalOpen: false,
  bottomTab: "console",
  explorerOpen:
    typeof window !== "undefined" ? window.innerWidth >= 640 : true,
  openTabs: [],
  activeFilePath: null,
  inlineAiStatus: "idle",
};

function renamePathValue(target: string, oldPath: string, newPath: string): string {
  if (target === oldPath) return newPath;
  if (target.startsWith(`${oldPath}/`)) {
    return `${newPath}${target.slice(oldPath.length)}`;
  }
  return target;
}

export const ideMachine = setup({
  types: {
    context: {} as IdeMachineContext,
    events: {} as IdeMachineEvent,
  },
}).createMachine({
  id: "agentIdeWorkflow",
  initial: "idle",
  context: INITIAL_CONTEXT,
  on: {
    SET_VIEW: {
      actions: assign({
        activeView: ({ event }) => event.view,
      }),
    },
    OPEN_FILE: {
      actions: assign(({ context, event }) => {
        const exists = context.openTabs.includes(event.path);
        return {
          openTabs: exists ? context.openTabs : [...context.openTabs, event.path],
          activeFilePath: event.path,
          activeView:
            event.focusEditor === false
              ? context.activeView
              : context.activeView === "preview" || context.activeView === "files"
                ? "editor"
                : context.activeView,
        };
      }),
    },
    CLOSE_TAB: {
      actions: assign(({ context, event }) => {
        const nextTabs = context.openTabs.filter((p) => p !== event.path);
        let nextActive = context.activeFilePath;
        if (context.activeFilePath === event.path) {
          const oldIdx = context.openTabs.indexOf(event.path);
          nextActive =
            nextTabs[Math.min(oldIdx, nextTabs.length - 1)] ?? null;
        }
        return {
          openTabs: nextTabs,
          activeFilePath: nextActive,
        };
      }),
    },
    RENAME_PATH: {
      actions: assign(({ context, event }) => ({
        openTabs: context.openTabs.map((p) =>
          renamePathValue(p, event.oldPath, event.newPath)
        ),
        activeFilePath: context.activeFilePath
          ? renamePathValue(context.activeFilePath, event.oldPath, event.newPath)
          : null,
      })),
    },
    DELETE_PATH: {
      actions: assign(({ context, event }) => {
        const isRemoved = (p: string) =>
          p === event.path || p.startsWith(`${event.path}/`);
        const nextTabs = context.openTabs.filter((p) => !isRemoved(p));
        const nextActive =
          context.activeFilePath && isRemoved(context.activeFilePath)
            ? nextTabs[0] ?? null
            : context.activeFilePath;
        return {
          openTabs: nextTabs,
          activeFilePath: nextActive,
        };
      }),
    },
    SET_VIEWPORT: {
      actions: assign({
        viewportPreset: ({ event }) => event.preset,
      }),
    },
    SET_PREVIEW_ENGINE: {
      actions: assign({
        previewEngine: ({ event }) => event.engine,
      }),
    },
    REFRESH_PREVIEW: {
      actions: assign({
        previewRefreshKey: ({ context }) => context.previewRefreshKey + 1,
      }),
    },
    TOGGLE_TERMINAL: {
      actions: assign({
        terminalOpen: ({ context, event }) =>
          typeof event.open === "boolean" ? event.open : !context.terminalOpen,
      }),
    },
    SET_BOTTOM_TAB: {
      actions: assign({
        bottomTab: ({ event }) => event.tab,
        terminalOpen: true,
      }),
    },
    TOGGLE_EXPLORER: {
      actions: assign({
        explorerOpen: ({ context, event }) =>
          typeof event.open === "boolean" ? event.open : !context.explorerOpen,
      }),
    },
    SYNC_MOBILE_MODE: {
      actions: assign({
        viewportPreset: ({ event }) => (event.isMobile ? "mobile" : "desktop"),
      }),
    },
    START_INLINE_AI: {
      actions: assign({
        inlineAiStatus: "generating",
      }),
    },
    INLINE_AI_READY: {
      actions: assign({
        inlineAiStatus: "reviewing",
        activeView: "diff",
      }),
    },
    INLINE_AI_FAIL: {
      actions: assign({
        inlineAiStatus: "error",
      }),
    },
    RESOLVE_INLINE_AI: {
      actions: assign({
        inlineAiStatus: "idle",
        activeView: "editor",
      }),
    },
    RESET_FOR_TASK: {
      target: ".idle",
      actions: assign({
        workflowPhase: "idle",
        openTabs: [],
        activeFilePath: null,
        inlineAiStatus: "idle",
        activeView: "editor",
        previewRefreshKey: ({ context }) => context.previewRefreshKey + 1,
      }),
    },
    SYNC_WORKFLOW_PHASE: [
      {
        guard: ({ event }) => event.phase === "analyzing",
        target: ".analyzing",
        actions: assign({ workflowPhase: "analyzing" }),
      },
      {
        guard: ({ event }) => event.phase === "clarifying",
        target: ".clarifying",
        actions: assign({ workflowPhase: "clarifying" }),
      },
      {
        guard: ({ event }) => event.phase === "planning",
        target: ".planning",
        actions: assign({ workflowPhase: "planning" }),
      },
      {
        guard: ({ event }) => event.phase === "executing",
        target: ".executing",
        actions: assign({ workflowPhase: "executing" }),
      },
      {
        guard: ({ event }) => event.phase === "verifying",
        target: ".verifying",
        actions: assign({ workflowPhase: "verifying" }),
      },
      {
        guard: ({ event }) => event.phase === "completed",
        target: ".completed",
        actions: assign({
          workflowPhase: "completed",
          previewRefreshKey: ({ context }) => context.previewRefreshKey + 1,
        }),
      },
      {
        guard: ({ event }) => event.phase === "error",
        target: ".error",
        actions: assign({ workflowPhase: "error" }),
      },
      {
        target: ".idle",
        actions: assign({ workflowPhase: "idle" }),
      },
    ],
  },
  states: {
    idle: {},
    analyzing: {},
    clarifying: {},
    planning: {},
    executing: {},
    verifying: {},
    completed: {},
    error: {},
  },
});
