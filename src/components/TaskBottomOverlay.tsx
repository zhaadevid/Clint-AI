import React, { useState, useEffect } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faShieldHalved,
  faCircleQuestion,
  faChevronDown,
  faChevronUp,
  faCheck,
  faXmark,
  faPen,
} from "@fortawesome/free-solid-svg-icons";
import { ApprovalRequest, ClarificationRequest } from "../types/chat";

interface TaskBottomOverlayProps {
  taskId: string;
  clarification?: ClarificationRequest;
  approval?: ApprovalRequest;
  isGenerating: boolean;
  onSubmitClarification: (
    taskId: string,
    clarificationId: string,
    answers: Record<string, string>,
    skipped?: boolean
  ) => void;
  onRespondApproval: (
    taskId: string,
    approvalId: string,
    decision: "approved" | "revised" | "rejected",
    note?: string
  ) => void;
}

export const TaskBottomOverlay: React.FC<TaskBottomOverlayProps> = ({
  taskId,
  clarification,
  approval,
  isGenerating,
  onSubmitClarification,
  onRespondApproval,
}) => {
  const isWaitingClarification = clarification?.status === "waiting";
  const isPendingApproval = approval?.status === "pending";
  const activeKey = isWaitingClarification
    ? `clar-${clarification!.id}`
    : isPendingApproval
      ? `appr-${approval!.id}`
      : "";

  const [minimized, setMinimized] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [showReviseInput, setShowReviseInput] = useState(false);
  const [revisionNote, setRevisionNote] = useState("");

  useEffect(() => {
    setMinimized(false);
    setShowReviseInput(false);
    setRevisionNote("");
    if (clarification?.answers) {
      setDrafts(clarification.answers);
    } else {
      setDrafts({});
    }
  }, [activeKey]);

  if (!activeKey || isGenerating) return null;

  if (minimized) {
    return (
      <div className="fixed bottom-24 inset-x-0 z-40 flex justify-center px-4 pointer-events-none">
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="pointer-events-auto animate-sheet-slide-up inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--claude-surface)] border border-[var(--claude-border)] shadow-lg text-xs font-medium text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors whitespace-nowrap"
        >
          <FontAwesomeIcon
            icon={isWaitingClarification ? faCircleQuestion : faShieldHalved}
            className="text-[12px] text-[var(--claude-accent)]"
          />
          <span>
            {isWaitingClarification
              ? "Buka Pertanyaan Klarifikasi"
              : "Buka Permintaan Persetujuan"}
          </span>
          <FontAwesomeIcon icon={faChevronUp} className="text-[10px] opacity-70" />
        </button>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/25 dark:bg-black/45 backdrop-blur-[2px] p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={
        isWaitingClarification
          ? "Klarifikasi Kebutuhan"
          : "Permintaan Persetujuan"
      }
    >
      <div className="animate-sheet-slide-up w-full max-w-[700px] rounded-t-3xl sm:rounded-3xl bg-[var(--claude-surface)] border border-[var(--claude-border)] shadow-[0_-10px_40px_rgba(0,0,0,0.14)] dark:shadow-[0_-10px_44px_rgba(0,0,0,0.48)] overflow-hidden flex flex-col max-h-[78vh]">
        {/* Drag Handle + Header */}
        <div className="px-5 pt-3 pb-2.5 border-b border-[var(--claude-border)]/70 flex items-center justify-between gap-3 bg-[var(--claude-sidebar)]/55">
          <div className="flex items-center gap-2 min-w-0">
            <FontAwesomeIcon
              icon={isWaitingClarification ? faCircleQuestion : faShieldHalved}
              className="text-[13px] text-[var(--claude-accent)] shrink-0"
            />
            <span className="text-xs font-semibold text-[var(--claude-text)] truncate">
              {isWaitingClarification
                ? clarification!.title || "Klarifikasi Kebutuhan"
                : "Permintaan Persetujuan"}
            </span>
            {!isWaitingClarification && approval?.riskLevel && (
              <span className="text-[11px] text-[var(--claude-text-muted)] shrink-0 capitalize">
                · Dampak {approval.riskLevel}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMinimized(true)}
            className="w-7 h-7 flex items-center justify-center rounded-full text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors shrink-0"
            title="Perkecil sementara"
            aria-label="Perkecil panel"
          >
            <FontAwesomeIcon icon={faChevronDown} className="text-[11px]" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-5 py-4 space-y-3.5">
          {isWaitingClarification && clarification && (
            <>
              {clarification.context && (
                <p className="text-[12.5px] text-[var(--claude-text-muted)] leading-relaxed">
                  {clarification.context}
                </p>
              )}

              <div className="space-y-3.5">
                {clarification.questions.map((q, idx) => {
                  const currentVal = drafts[q.id] || "";
                  return (
                    <div key={q.id} className="space-y-2">
                      <div className="text-[13.5px] font-medium text-[var(--claude-text)]">
                        {idx + 1}. {q.question}
                      </div>

                      {q.options && q.options.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {q.options.map((opt) => {
                            const selected = currentVal === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() =>
                                  setDrafts((prev) => ({ ...prev, [q.id]: opt }))
                                }
                                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                                  selected
                                    ? "bg-[var(--claude-accent)] text-white border-[var(--claude-accent)]"
                                    : "bg-[var(--claude-sidebar)] hover:bg-[var(--claude-hover)] text-[var(--claude-text)] border-[var(--claude-border)]"
                                }`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      <input
                        type="text"
                        value={currentVal}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [q.id]: e.target.value,
                          }))
                        }
                        placeholder={
                          q.options && q.options.length > 0
                            ? "Atau tulis detail lain sesuai kebutuhan Anda..."
                            : "Tulis jawaban spesifik Anda..."
                        }
                        className="w-full px-3.5 py-2 rounded-xl bg-[var(--claude-bg)] border border-[var(--claude-border)] text-[13px] text-[var(--claude-text)] placeholder:text-[var(--claude-text-muted)]/70 focus:outline-none focus:border-[var(--claude-accent)]"
                      />
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {!isWaitingClarification && isPendingApproval && approval && (
            <>
              <div>
                <h4 className="text-[15px] font-semibold text-[var(--claude-text)] leading-snug">
                  {approval.title}
                </h4>
                {approval.summary && (
                  <p className="text-[13px] text-[var(--claude-text-muted)] mt-1 leading-relaxed">
                    {approval.summary}
                  </p>
                )}
              </div>

              {approval.plannedActions.length > 0 && (
                <ul className="space-y-1.5 text-[12.5px] text-[var(--claude-text)]/90 pl-4 list-disc">
                  {approval.plannedActions.slice(0, 5).map((act, idx) => (
                    <li key={idx} className="leading-snug">
                      {act}
                    </li>
                  ))}
                </ul>
              )}

              {approval.skillsToInstall && approval.skillsToInstall.length > 0 && (
                <div className="text-xs text-[var(--claude-text-muted)] pt-1">
                  Skill disiapkan:{" "}
                  <span className="text-[var(--claude-text)] font-medium">
                    {approval.skillsToInstall.join(", ")}
                  </span>
                </div>
              )}

              {showReviseInput && (
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={revisionNote}
                    onChange={(e) => setRevisionNote(e.target.value)}
                    placeholder="Tulis perubahan rencana yang diinginkan..."
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && revisionNote.trim()) {
                        onRespondApproval(
                          taskId,
                          approval.id,
                          "revised",
                          revisionNote.trim()
                        );
                      }
                    }}
                    className="flex-1 px-3.5 py-2 rounded-xl bg-[var(--claude-bg)] border border-[var(--claude-border)] text-[13px] text-[var(--claude-text)] focus:outline-none focus:border-[var(--claude-accent)]"
                  />
                  <button
                    type="button"
                    disabled={!revisionNote.trim()}
                    onClick={() =>
                      onRespondApproval(
                        taskId,
                        approval.id,
                        "revised",
                        revisionNote.trim()
                      )
                    }
                    className="px-4 py-2 rounded-full text-xs font-medium bg-[var(--claude-text)] text-[var(--claude-bg)] disabled:opacity-45 whitespace-nowrap shrink-0"
                  >
                    Kirim
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3 border-t border-[var(--claude-border)]/70 bg-[var(--claude-sidebar)]/40 flex flex-wrap items-center justify-end gap-2">
          {isWaitingClarification && clarification ? (
            <>
              <button
                type="button"
                onClick={() =>
                  onSubmitClarification(taskId, clarification.id, drafts, true)
                }
                className="px-4 py-2 rounded-full text-xs font-medium text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors whitespace-nowrap shrink-0"
              >
                Lewati
              </button>
              <button
                type="button"
                onClick={() =>
                  onSubmitClarification(taskId, clarification.id, drafts, false)
                }
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-xs font-medium bg-[var(--claude-accent)] hover:bg-[var(--claude-accent-hover)] text-white transition-colors whitespace-nowrap shrink-0"
              >
                <FontAwesomeIcon icon={faCheck} className="text-[11px]" />
                <span>Kirim Jawaban</span>
              </button>
            </>
          ) : approval ? (
            <>
              <button
                type="button"
                onClick={() =>
                  onRespondApproval(taskId, approval.id, "rejected")
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors whitespace-nowrap shrink-0"
              >
                <FontAwesomeIcon icon={faXmark} className="text-[11px]" />
                <span>Tolak</span>
              </button>
              <button
                type="button"
                onClick={() => setShowReviseInput((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium border border-[var(--claude-border)] bg-[var(--claude-surface)] hover:bg-[var(--claude-hover)] text-[var(--claude-text)] transition-colors whitespace-nowrap shrink-0"
              >
                <FontAwesomeIcon icon={faPen} className="text-[10.5px]" />
                <span>Revisi</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onRespondApproval(taskId, approval.id, "approved")
                }
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-xs font-medium bg-[var(--claude-accent)] hover:bg-[var(--claude-accent-hover)] text-white transition-colors whitespace-nowrap shrink-0"
              >
                <FontAwesomeIcon icon={faCheck} className="text-[11px]" />
                <span>Setujui & Jalankan</span>
              </button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
