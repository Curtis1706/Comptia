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
    success: "bg-success/15 text-success border-success/30",
    warning: "bg-warning/15 text-warning border-warning/30",
    error: "bg-error/15 text-error border-error/30",
    primary: "bg-primary/15 text-primary border-primary/30",
    info: "bg-primary/10 text-ink border-primary/30",
    neutral: "bg-background-secondary text-muted border-border",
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
