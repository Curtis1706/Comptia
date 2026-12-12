"use client";

import React, { useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface ConfirmDialogProps {
  isOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title: string;
  description: string;
  impactWarning?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isDestructive?: boolean;
  variant?: "default" | "destructive" | "danger" | "warning";
  isLoading?: boolean;
  requireReason?: boolean;
  onConfirm: (reason: string) => Promise<void> | void;
  onCancel?: () => void;
  children?: React.ReactNode;
}

export function ConfirmDialog({
  isOpen,
  open,
  onOpenChange,
  title,
  description,
  impactWarning,
  confirmLabel = "Confirmer",
  cancelLabel = "Annuler",
  isDestructive = false,
  variant = "default",
  isLoading = false,
  requireReason = true,
  onConfirm,
  onCancel,
  children,
}: ConfirmDialogProps) {
  const [reason, setReason] = useState("");

  const visible = isOpen ?? open ?? false;
  const destructive =
    isDestructive || variant === "destructive" || variant === "danger";

  if (!visible) return null;

  const isReasonValid = !requireReason || reason.trim().length >= 10;

  const handleClose = () => {
    setReason("");
    onCancel?.();
    onOpenChange?.(false);
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isReasonValid || isLoading) return;
    await onConfirm(reason.trim());
    setReason("");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialog-title"
    >
      <div className="w-full max-w-lg bg-background-secondary border border-border rounded-xl shadow-lg p-6 space-y-5 animate-in fade-in-50 zoom-in-95">
        <div className="flex items-start gap-4">
          <div
            className={cn(
              "w-10 h-10 rounded-lg flex items-center justify-center shrink-0",
              destructive
                ? "bg-error/15 text-error"
                : "bg-warning/15 text-warning"
            )}
          >
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 id="dialog-title" className="text-lg font-semibold text-ink">
              {title}
            </h2>
            <p className="text-sm text-muted leading-relaxed">
              {description}
            </p>
          </div>
        </div>

        {impactWarning && (
          <div className="p-3 bg-background border border-border rounded-lg text-xs text-muted">
            <span className="font-semibold text-ink">Impact opérationnel : </span>
            {impactWarning}
          </div>
        )}

        {children}

        {requireReason && (
          <div className="space-y-1.5">
            <label
              htmlFor="confirm-reason"
              className="block text-xs font-medium text-ink"
            >
              Motif formel obligatoire (min. 10 caractères) :
            </label>
            <textarea
              id="confirm-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explication claire du motif administratif pour la piste d'audit..."
              className="w-full px-3 py-2 text-sm bg-background border border-border rounded-lg text-ink placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary font-sans"
              disabled={isLoading}
            />
            <div className="flex justify-between text-xs text-muted">
              <span>{reason.trim().length} / 10 caractères requis</span>
              {reason.trim().length > 0 && reason.trim().length < 10 && (
                <span className="text-error">Motif trop court</span>
              )}
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-border">
          <button
            type="button"
            onClick={handleClose}
            disabled={isLoading}
            className="px-4 py-2 text-sm font-medium text-muted hover:text-ink bg-transparent rounded-lg border border-border transition-colors disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!isReasonValid || isLoading}
            className={cn(
              "inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed",
              destructive
                ? "bg-error text-white hover:bg-error/90"
                : "bg-primary text-ink hover:bg-primary/90"
            )}
          >
            {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
