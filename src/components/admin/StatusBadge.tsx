import React from "react";
import { cn } from "@/lib/utils";

export type StatusVariant =
  | "success"
  | "warning"
  | "error"
  | "neutral"
  | "primary"
  | "info";

interface StatusBadgeProps {
  label: string;
  variant?: StatusVariant;
  className?: string;
  icon?: React.ReactNode;
}

export function StatusBadge({
  label,
  variant = "neutral",
  className,
  icon,
}: StatusBadgeProps) {
  const variantStyles: Record<StatusVariant, string> = {
    success:
      "bg-success/20 text-success-deep border-success/40 font-semibold dark:text-success",
    warning:
      "bg-warning/20 text-warning-deep border-warning/40 font-semibold dark:text-warning",
    error:
      "bg-destructive/15 text-destructive-deep border-destructive/35 font-semibold dark:text-error",
    primary:
      "bg-primary/30 text-ink border-primary/60 font-semibold dark:text-foreground",
    info:
      "bg-primary/20 text-ink border-primary/40 font-semibold dark:text-foreground",
    neutral:
      "bg-background-secondary text-muted border-border font-medium",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border font-sans",
        variantStyles[variant],
        className
      )}
    >
      {icon && <span className="w-3.5 h-3.5 shrink-0">{icon}</span>}
      <span>{label}</span>
    </span>
  );
}
