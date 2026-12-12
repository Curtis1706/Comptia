"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronRight, ChevronLeft, Inbox, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface Column<T> {
  key: string;
  header: string;
  className?: string;
  render?: (item: T) => React.ReactNode;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyExtractor: (item: T) => string;
  renderExpandedRow?: (item: T) => React.ReactNode;
  isLoading?: boolean;
  total?: number;
  page?: number;
  limit?: number;
  onPageChange?: (page: number) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
}

export function DataTable<T>({
  columns,
  data,
  keyExtractor,
  renderExpandedRow,
  isLoading = false,
  total,
  page = 1,
  limit = 25,
  onPageChange,
  emptyTitle = "Aucun enregistrement trouvé",
  emptyDescription = "Aucune donnée ne correspond aux critères sélectionnés.",
  className,
}: DataTableProps<T>) {
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());

  const toggleRow = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const totalPages = total !== undefined ? Math.max(1, Math.ceil(total / limit)) : 1;

  return (
    <div className={cn("border border-border rounded-xl bg-background-secondary overflow-hidden", className)}>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-border bg-background/50 text-xs font-semibold text-muted uppercase tracking-wider">
              {renderExpandedRow && <th className="w-10 px-4 py-3" aria-label="Déplier" />}
              {columns.map((col) => (
                <th key={col.key} className={cn("px-4 py-3", col.className)}>
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {isLoading ? (
              // Skeleton loading rows
              Array.from({ length: 5 }).map((_, idx) => (
                <tr key={`skeleton-${idx}`} className="animate-pulse">
                  {renderExpandedRow && (
                    <td className="px-4 py-3">
                      <div className="w-4 h-4 bg-border/40 rounded" />
                    </td>
                  )}
                  {columns.map((col) => (
                    <td key={`skeleton-col-${col.key}`} className="px-4 py-3">
                      <div className="h-4 bg-border/40 rounded w-3/4" />
                    </td>
                  ))}
                </tr>
              ))
            ) : data.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length + (renderExpandedRow ? 1 : 0)}
                  className="px-6 py-12 text-center text-muted"
                >
                  <Inbox className="w-10 h-10 mx-auto mb-2 text-muted/60" aria-hidden="true" />
                  <p className="font-semibold text-ink text-sm">{emptyTitle}</p>
                  <p className="text-xs text-muted mt-1">{emptyDescription}</p>
                </td>
              </tr>
            ) : (
              data.map((item) => {
                const key = keyExtractor(item);
                const isExpanded = expandedKeys.has(key);

                return (
                  <React.Fragment key={key}>
                    <tr
                      className={cn(
                        "hover:bg-background/40 transition-colors",
                        isExpanded && "bg-background/60"
                      )}
                    >
                      {renderExpandedRow && (
                        <td className="px-4 py-3 text-muted">
                          <button
                            type="button"
                            onClick={() => toggleRow(key)}
                            className="p-1 hover:text-ink rounded transition-colors"
                            aria-label={isExpanded ? "Replier la ligne" : "Déplier la ligne"}
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-4 h-4" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )}
                          </button>
                        </td>
                      )}
                      {columns.map((col) => (
                        <td key={col.key} className={cn("px-4 py-3 text-ink", col.className)}>
                          {col.render ? col.render(item) : (item as any)[col.key]}
                        </td>
                      ))}
                    </tr>
                    {isExpanded && renderExpandedRow && (
                      <tr className="bg-background/80 border-t border-border">
                        <td
                          colSpan={columns.length + 1}
                          className="px-6 py-4 animate-in fade-in-50"
                        >
                          {renderExpandedRow(item)}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {total !== undefined && onPageChange && (
        <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-background/30 text-xs text-muted">
          <div>
            Affichage de <span className="font-semibold text-ink tabular-nums">{data.length}</span> sur{" "}
            <span className="font-semibold text-ink tabular-nums">{total}</span> résultat(s)
          </div>
          <div className="flex items-center gap-2">
            <span>
              Page <span className="font-semibold text-ink tabular-nums">{page}</span> sur{" "}
              <span className="font-semibold text-ink tabular-nums">{totalPages}</span>
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onPageChange(page - 1)}
                disabled={page <= 1 || isLoading}
                className="p-1.5 rounded border border-border hover:text-ink disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                aria-label="Page précédente"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onPageChange(page + 1)}
                disabled={page >= totalPages || isLoading}
                className="p-1.5 rounded border border-border hover:text-ink disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                aria-label="Page suivante"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
