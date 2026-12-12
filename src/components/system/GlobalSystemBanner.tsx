"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AlertTriangle, Info, X, Clock } from "lucide-react";

export function GlobalSystemBanner() {
  const pathname = usePathname();
  const [status, setStatus] = useState<any>(null);
  const [announcementDismissed, setAnnouncementDismissed] = useState(true);

  useEffect(() => {
    // Vérifier si l'annonce a été masquée pour la session
    const isDismissed = sessionStorage.getItem("ceilow_announcement_dismissed") === "true";
    setAnnouncementDismissed(isDismissed);

    const checkStatus = async () => {
      try {
        const res = await fetch("/api/system/status");
        const json = await res.json();
        if (json.success && json.data) {
          setStatus(json.data);
        }
      } catch {
        // Ignorer silencieusement
      }
    };

    checkStatus();
    const interval = setInterval(checkStatus, 30000);
    return () => clearInterval(interval);
  }, []);

  const handleDismissAnnouncement = () => {
    sessionStorage.setItem("ceilow_announcement_dismissed", "true");
    setAnnouncementDismissed(true);
  };

  const hasAnnouncement = status?.announcement?.active && !announcementDismissed;
  const isReadOnlyMaintenance = status?.maintenance?.enabled && status?.maintenance?.scope === "read_only";

  if (pathname.startsWith("/admin") || pathname.startsWith("/maintenance")) {
    return null;
  }

  if (!hasAnnouncement && !isReadOnlyMaintenance) {
    return null;
  }

  return (
    <div className="w-full z-40 text-xs">
      {/* 1. Alerte maintenance lecture seule */}
      {isReadOnlyMaintenance && (
        <div className="bg-warning/20 border-b border-warning/40 px-4 py-2 text-ink flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-warning shrink-0" />
            <span>
              <strong>Maintenance en cours (Lecture seule) :</strong> Les consultations sont autorisées, mais les opérations de création, modification et validation sont temporairement bloquées.
            </span>
          </div>
          {status.maintenance?.estimatedEndAt && (
            <div className="flex items-center gap-1 text-2xs text-muted shrink-0 font-mono">
              <Clock className="h-3 w-3 text-warning" />
              <span>
                Fin estimée :{" "}
                {new Date(status.maintenance.estimatedEndAt).toLocaleTimeString("fr-FR", {
                  timeZone: "Africa/Porto-Novo",
                  hour: "2-digit",
                  minute: "2-digit",
                })} (UTC+1)
              </span>
            </div>
          )}
        </div>
      )}

      {/* 2. Annonce globale */}
      {hasAnnouncement && (
        <div className="bg-primary/20 border-b border-primary/40 px-4 py-2 text-ink flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4 text-primary shrink-0" />
            <div>
              {status.announcement.title && (
                <strong className="mr-1.5">{status.announcement.title} :</strong>
              )}
              <span>{status.announcement.message}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDismissAnnouncement}
            className="text-muted hover:text-ink transition-colors p-0.5 rounded"
            title="Fermer l'annonce pour cette session"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
