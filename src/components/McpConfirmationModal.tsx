import React from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Check, X } from "lucide-react";
import type { McpConfirmationRequest } from "../types/chat";
import { PluginBrandIcon } from "./PluginIcons";

interface McpConfirmationModalProps {
  confirmation: McpConfirmationRequest | null;
  isSubmitting: boolean;
  onApprove: () => void;
  onReject: () => void;
}

export const McpConfirmationModal: React.FC<McpConfirmationModalProps> = ({
  confirmation,
  isSubmitting,
  onApprove,
  onReject,
}) => {
  if (!confirmation || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Konfirmasi Aksi Plugin MCP"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[var(--claude-border)] bg-[var(--claude-surface)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--claude-border)] px-5 py-3.5 bg-[var(--claude-sidebar)]/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <PluginBrandIcon
              pluginId={confirmation.pluginId}
              className="w-5 h-5 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-[var(--claude-text)] truncate">
                Konfirmasi Aksi {confirmation.pluginName}
              </div>
              <div className="font-mono text-[11.5px] text-[var(--claude-text-muted)] truncate">
                {confirmation.toolName}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onReject}
            aria-label="Batalkan"
            className="flex size-8 items-center justify-center rounded-lg text-[var(--claude-text-muted)] hover:bg-[var(--claude-hover)] hover:text-[var(--claude-text)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-[13px] text-[var(--claude-text)]">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold">{confirmation.title}</div>
              <p className="text-[12.5px] text-[var(--claude-text-muted)] leading-relaxed">
                {confirmation.description}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[12px] font-medium text-[var(--claude-text-muted)]">
              Parameter yang akan dikirim
            </div>
            <pre className="max-h-44 overflow-auto rounded-xl border border-[var(--claude-border)] bg-[var(--claude-bg)] p-3 font-mono text-[12px] text-[var(--claude-text)]">
              {JSON.stringify(confirmation.args || {}, null, 2)}
            </pre>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-[var(--claude-border)] px-5 py-3.5 bg-[var(--claude-sidebar)]/40">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onReject}
            className="h-10 px-4 rounded-xl border border-[var(--claude-border)] bg-[var(--claude-bg)] text-[13px] font-medium text-[var(--claude-text-muted)] hover:text-[var(--claude-text)] hover:bg-[var(--claude-hover)] transition-colors disabled:opacity-50"
          >
            Batalkan
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onApprove}
            className="inline-flex h-10 items-center gap-2 px-4 rounded-xl bg-[var(--claude-accent)] hover:bg-[var(--claude-accent-hover)] text-white text-[13px] font-medium transition-colors disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
            <span>{isSubmitting ? "Menjalankan..." : "Izinkan & Jalankan"}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
