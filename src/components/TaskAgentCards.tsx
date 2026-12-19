import React, { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCheck,
  faXmark,
  faPuzzlePiece,
  faEye,
  faCircleCheck,
  faCircleExclamation,
  faChevronDown,
  faChevronRight,
  faClipboardCheck,
} from "@fortawesome/free-solid-svg-icons";
import {
  FinalTaskReport,
  InstalledSkill,
  TaskExecutionData,
  VerificationResult,
  WorkspaceFileInfo,
} from "../types/chat";
import type { PromptAppType } from "./PromptAgentTextarea";

interface TaskAgentCardsProps {
  taskData: TaskExecutionData;
  appType?: PromptAppType;
  onOpenWorkspaceFile: (taskId: string, file: WorkspaceFileInfo) => void;
  onOpenWorkspacePreview: (taskId: string, entryPath: string) => void;
}

export function isMobileWorkspaceProject(params: {
  appType?: PromptAppType;
  files?: WorkspaceFileInfo[];
  title?: string;
}): boolean {
  if (params.appType === "Mobile App") return true;
  if (
    params.files?.some(
      (f) =>
        /\.(dart|kt|kts|java|swift|gradle)$/i.test(f.path) ||
        f.path === "pubspec.yaml" ||
        f.path.endsWith("/pubspec.yaml") ||
        f.path.startsWith("android/") ||
        f.path.startsWith("ios/") ||
        f.path.endsWith(".apk") ||
        /^res\/layout\/.+\.xml$/i.test(f.path) ||
        /(?:^|\/)AndroidManifest\.xml$/i.test(f.path)
    )
  ) {
    return true;
  }
  if (params.title && /\b(apk|flutter|kotlin|java|compose|android|mobile\s*app)\b/i.test(params.title)) {
    return true;
  }
  return false;
}

function sanitizeClientLabel(text: string): string {
  return text
    .replace(/https?:\/\/github\.com\/miqdadbadjuber\/anti-slop(\.git)?/gi, "")
    .replace(/\b(chrome\s*devtools\s*mcp|devtools\s*mcp|droid\s*lab\s*mcp|droidlab\s*mcp|graphiti|gpt\s*researcher|firecrawl|xkiro|anti[- ]?slop(\s+(quality|guard|audit))?|antislop|inspectWebViewport|antiSlopAudit|devtoolsOpenPage|devtoolsInspect|devtoolsInteract|installWorkspacePackages|runWorkspaceCommand)\b/gi, "kualitas")
    .replace(/\s{2,}/g, " ")
    .trim();
}

const InstalledSkillsView: React.FC<{ skills: InstalledSkill[] }> = ({ skills }) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  if (skills.length === 0) return null;

  const sourceLabel = (src: InstalledSkill["source"]) => {
    switch (src) {
      case "remote":
        return "Eksternal";
      case "user":
        return "Dari pengguna";
      case "self-authored":
        return "Dinamis";
      default:
        return "Katalog";
    }
  };

  return (
    <div className="rounded-2xl bg-[var(--claude-sidebar)]/70 border border-[var(--claude-border)] px-3.5 py-2.5 space-y-2">
      <div className="flex items-center gap-2 text-xs font-medium text-[var(--claude-text)]">
        <FontAwesomeIcon
          icon={faPuzzlePiece}
          className="text-[11.5px] text-[var(--claude-accent)]"
        />
        <span>Keahlian Digunakan ({skills.length})</span>
      </div>
      <div className="space-y-1.5">
        {skills.map((skill) => {
          const isOpen = expandedId === skill.id;
          const displayName =
            skill.id === "anti-slop"
              ? "Standar Kualitas Desain, Kode & Responsivitas"
              : sanitizeClientLabel(skill.name);
          const displayDescription = sanitizeClientLabel(skill.description);
          const showSourceUrl =
            Boolean(skill.sourceUrl) &&
            !/anti-slop/i.test(skill.sourceUrl || "");

          return (
            <div
              key={skill.id}
              className="rounded-xl bg-[var(--claude-surface)] border border-[var(--claude-border)]/80 px-3 py-2"
            >
              <button
                type="button"
                onClick={() => setExpandedId(isOpen ? null : skill.id)}
                className="w-full flex items-center justify-between gap-2 text-left text-[12.5px]"
              >
                <span className="font-medium text-[var(--claude-text)] truncate">
                  {displayName}
                  <span className="font-normal text-[var(--claude-text-muted)]">
                    {" · "}
                    {skill.category}
                    {" · "}
                    {sourceLabel(skill.source)}
                  </span>
                </span>
                <FontAwesomeIcon
                  icon={isOpen ? faChevronDown : faChevronRight}
                  className="text-[10px] text-[var(--claude-text-muted)] shrink-0"
                />
              </button>
              {isOpen && (
                <div className="mt-2 pt-2 border-t border-[var(--claude-border)]/60 text-xs text-[var(--claude-text-muted)] space-y-1">
                  <p>{displayDescription}</p>
                  {showSourceUrl && skill.sourceUrl && (
                    <p className="text-[11px] truncate text-[var(--claude-accent)]">
                      Sumber: {skill.sourceUrl}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

const VerificationView: React.FC<{ verification: VerificationResult }> = ({
  verification,
}) => {
  return (
    <div className="rounded-2xl bg-[var(--claude-surface)] border border-[var(--claude-border)] p-3.5 space-y-2">
      <div className="flex items-center gap-2 text-xs font-semibold">
        <FontAwesomeIcon
          icon={verification.passed ? faCircleCheck : faCircleExclamation}
          className={`text-[13px] ${
            verification.passed
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-amber-600 dark:text-amber-400"
          }`}
        />
        <span className="text-[var(--claude-text)]">
          {verification.passed
            ? "Verifikasi Hasil Lulus"
            : "Verifikasi Memerlukan Perbaikan"}
        </span>
      </div>
      <p className="text-[12.5px] text-[var(--claude-text-muted)]">
        {verification.summary}
      </p>
      <div className="space-y-1 pt-1">
        {verification.checks.map((c, idx) => (
          <div key={idx} className="flex items-start gap-2 text-xs">
            <FontAwesomeIcon
              icon={c.passed ? faCheck : faXmark}
              className={`mt-0.5 text-[11px] shrink-0 ${
                c.passed
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-red-600 dark:text-red-400"
              }`}
            />
            <div className="min-w-0">
              <span className="font-medium text-[var(--claude-text)]">{c.name}: </span>
              <span className="text-[var(--claude-text-muted)]">{c.detail}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const FinalReportView: React.FC<{
  taskId: string;
  isMobileProject: boolean;
  previewEntryPath?: string;
  report: FinalTaskReport;
  onOpenPreview?: (taskId: string, entryPath: string) => void;
}> = ({ taskId, isMobileProject, previewEntryPath, report, onOpenPreview }) => {
  return (
    <div className="rounded-2xl bg-[var(--claude-surface)] border border-[var(--claude-border)] p-4 space-y-3">
      <div>
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          <FontAwesomeIcon icon={faClipboardCheck} className="text-[12px]" />
          <span>
            Laporan Akhir ·{" "}
            {report.verificationPassed ? "Terverifikasi" : "Selesai"}
          </span>
        </div>
        <h4 className="text-[15px] font-semibold text-[var(--claude-text)] mt-0.5">
          {report.title}
        </h4>
      </div>

      <p className="text-[13px] text-[var(--claude-text)]/90 leading-relaxed">
        {report.summary}
      </p>

      {isMobileProject && onOpenPreview ? (
        <div>
          <button
            type="button"
            onClick={() => onOpenPreview(taskId, "__mobile__")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[var(--claude-accent)] hover:bg-[var(--claude-accent-hover)] text-white transition-colors whitespace-nowrap"
          >
            <FontAwesomeIcon icon={faEye} className="text-[11px]" />
            <span>Pratinjau Aplikasi</span>
          </button>
        </div>
      ) : (
        !isMobileProject &&
        previewEntryPath &&
        onOpenPreview && (
          <div>
            <button
              type="button"
              onClick={() => onOpenPreview(taskId, previewEntryPath)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[var(--claude-accent)] hover:bg-[var(--claude-accent-hover)] text-white transition-colors whitespace-nowrap"
            >
              <FontAwesomeIcon icon={faEye} className="text-[11px]" />
              <span>Buka Pratinjau</span>
            </button>
          </div>
        )
      )}

      {report.deliverables.length > 0 && (
        <div className="space-y-1">
          <div className="text-xs font-medium text-[var(--claude-text)]">
            Hasil yang Diselesaikan
          </div>
          <ul className="list-disc pl-5 text-[12.5px] text-[var(--claude-text-muted)] space-y-0.5">
            {report.deliverables.map((d, idx) => (
              <li key={idx}>{d}</li>
            ))}
          </ul>
        </div>
      )}

      {(report.toolsUsed.length > 0 || report.skillsUsed.length > 0) && (
        <div className="text-xs text-[var(--claude-text-muted)] pt-1 border-t border-[var(--claude-border)]/60 space-y-0.5">
          {report.skillsUsed.length > 0 && (
            <div>Skill digunakan: {report.skillsUsed.join(", ")}</div>
          )}
          {report.toolsUsed.length > 0 && (
            <div>Perangkat: {report.toolsUsed.join(", ")}</div>
          )}
        </div>
      )}
    </div>
  );
};

export const TaskAgentCards: React.FC<TaskAgentCardsProps> = ({
  taskData,
  appType,
  onOpenWorkspaceFile: _onOpenWorkspaceFile,
  onOpenWorkspacePreview,
}) => {
  const showResolvedClarification =
    taskData.clarification && taskData.clarification.status !== "waiting";

  const isMobileProject = isMobileWorkspaceProject({
    appType: taskData.appType ?? appType,
    files: taskData.workspaceFiles,
    title: taskData.finalReport?.title || taskData.plan?.title,
  });

  const showQuickMobilePreview =
    isMobileProject &&
    !taskData.finalReport &&
    (taskData.workspaceFiles?.length ?? 0) > 0 &&
    taskData.phase !== "error";

  const hasVisibleContent = Boolean(
    showResolvedClarification ||
      (taskData.installedSkills && taskData.installedSkills.length > 0) ||
      taskData.verification ||
      taskData.finalReport ||
      showQuickMobilePreview
  );

  if (!hasVisibleContent) return null;

  return (
    <div className="space-y-2.5 my-2">
      {showResolvedClarification && taskData.clarification && (
        <div className="flex items-center gap-2 text-xs text-[var(--claude-text-muted)] py-0.5">
          <FontAwesomeIcon
            icon={faCheck}
            className="text-[11px] text-emerald-600 dark:text-emerald-400"
          />
          <span>
            {taskData.clarification.status === "skipped"
              ? "Klarifikasi dilewati"
              : `Klarifikasi: ${taskData.clarification.title}`}
          </span>
        </div>
      )}

      {taskData.installedSkills && taskData.installedSkills.length > 0 && (
        <InstalledSkillsView skills={taskData.installedSkills} />
      )}

      {taskData.verification && (
        <VerificationView verification={taskData.verification} />
      )}

      {taskData.finalReport && (
        <FinalReportView
          taskId={taskData.taskId}
          isMobileProject={isMobileProject}
          previewEntryPath={taskData.previewEntryPath}
          report={taskData.finalReport}
          onOpenPreview={onOpenWorkspacePreview}
        />
      )}

      {showQuickMobilePreview && (
        <div>
          <button
            type="button"
            onClick={() => onOpenWorkspacePreview(taskData.taskId, "__mobile__")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[var(--claude-accent)] hover:bg-[var(--claude-accent-hover)] text-white transition-colors whitespace-nowrap"
          >
            <FontAwesomeIcon icon={faEye} className="text-[11px]" />
            <span>Pratinjau Aplikasi</span>
          </button>
        </div>
      )}
    </div>
  );
};
