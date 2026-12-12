"use client";

import React, { useState } from "react";
import { Copy, Check, ChevronDown, ChevronRight } from "lucide-react";

interface JsonViewerProps {
  title?: string;
  data: any;
  defaultExpanded?: boolean;
}

export function JsonViewer({ title, data, defaultExpanded = true }: JsonViewerProps) {
  const [copied, setCopied] = useState(false);
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);

  if (data === null || data === undefined) {
    return (
      <div className="text-xs text-muted italic p-2 bg-background-secondary rounded border border-border">
        {title ? `${title}: ` : ""}Donnée vide ou nulle
      </div>
    );
  }

  const jsonString = typeof data === "string" ? data : JSON.stringify(data, null, 2);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(jsonString);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignorer
    }
  };

  return (
    <div className="rounded border border-border bg-background-secondary text-xs font-mono overflow-hidden">
      <div
        className="flex items-center justify-between px-3 py-2 bg-background border-b border-border cursor-pointer select-none hover:bg-background-secondary/50 transition-colors"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-center space-x-2 font-medium text-ink">
          {isExpanded ? (
            <ChevronDown className="w-4 h-4 text-muted" />
          ) : (
            <ChevronRight className="w-4 h-4 text-muted" />
          )}
          <span>{title || "Données JSON"}</span>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center space-x-1 px-2 py-1 text-[11px] rounded bg-background-secondary hover:bg-border text-ink border border-border transition-colors"
          title="Copier le JSON masqué"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-success" />
              <span className="text-success font-medium">Copié</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-muted" />
              <span>Copier</span>
            </>
          )}
        </button>
      </div>

      {isExpanded && (
        <pre className="p-3 text-[11px] text-ink overflow-x-auto max-h-80 whitespace-pre leading-relaxed select-text font-mono">
          {jsonString}
        </pre>
      )}
    </div>
  );
}
