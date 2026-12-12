import React from "react";
import { ArrowUpRight, ArrowDownRight, Info } from "lucide-react";
import { cn } from "@/lib/utils";

interface StatCardProps {
  title: string;
  value: string | number;
  explanation?: string;
  subtitle?: string;
  change?: {
    value: string;
    isPositive?: boolean;
    period?: string;
  };
  icon?: React.ReactNode;
  variant?: "default" | "warning" | "error" | "success" | "primary";
  className?: string;
}

export function StatCard({
  title,
  value,
  explanation,
  subtitle,
  change,
  icon,
  variant = "default",
  className,
}: StatCardProps) {
  const borderStyles = {
    default: "border-border",
    warning: "border-warning/50",
    error: "border-destructive/40",
    success: "border-border",
    primary: "border-border",
  };
  const displayExplanation = explanation ?? subtitle ?? "";

  return (
    <div
      className={cn(
        "p-5 rounded-xl bg-background-secondary border transition-shadow",
        borderStyles[variant],
        className
      )}
    >
      <div className="flex items-center justify-between text-muted mb-2">
        <span className="text-xs font-medium uppercase tracking-wider text-muted">
          {title}
        </span>
        {icon && <span className="w-5 h-5 text-muted shrink-0">{icon}</span>}
      </div>

      <div className="flex items-baseline gap-2 mb-1">
        <span className="text-2xl font-bold text-ink tabular-nums tracking-tight">
          {value}
        </span>
        {change && (
          <span
            className={cn(
              "inline-flex items-center text-xs font-semibold tabular-nums",
              change.isPositive
                ? "text-success-deep dark:text-success"
                : "text-destructive-deep dark:text-error"
            )}
          >
            {change.isPositive ? (
              <ArrowUpRight className="w-3.5 h-3.5 mr-0.5" />
            ) : (
              <ArrowDownRight className="w-3.5 h-3.5 mr-0.5" />
            )}
            {change.value}
            {change.period && (
              <span className="text-muted ml-1">({change.period})</span>
            )}
          </span>
        )}
      </div>

      {displayExplanation && (
        <div className="flex items-start gap-1.5 mt-2 pt-2 border-t border-border/60 text-xs text-muted leading-tight">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-muted" aria-hidden="true" />
          <span>{displayExplanation}</span>
        </div>
      )}
    </div>
  );
}
