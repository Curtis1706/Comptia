"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import { Wrench, RefreshCw, Clock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function MaintenancePage() {
  const [status, setStatus] = useState<any>(null);
  const [isChecking, setIsChecking] = useState(false);

  const fetchStatus = async () => {
    setIsChecking(true);
    try {
      const res = await fetch("/api/system/status");
      const json = await res.json();
      if (json.success && json.data) {
        setStatus(json.data);
        if (!json.data.maintenance?.enabled) {
          // Si la maintenance est terminée, renvoyer sur la page d'accueil ou dashboard
          window.location.href = "/dashboard";
        }
      }
    } catch {
      // Ignorer les erreurs réseau temporaires
    } finally {
      setIsChecking(false);
    }
  };

  useEffect(() => {
    fetchStatus();
    const interval = setInterval(fetchStatus, 15000);
    return () => clearInterval(interval);
  }, []);

  const message =
    status?.maintenance?.message ||
    "Notre équipe technique effectue actuellement une opération de maintenance et d'optimisation sur la plateforme Ceilow.";
  const estimatedEndAt = status?.maintenance?.estimatedEndAt;

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 text-ink">
      <div className="w-full max-w-md rounded-2xl border border-border bg-background-secondary p-8 shadow-sm text-center space-y-6">
        <div className="flex justify-center">
          <Image
            src="/logo/ceilow_web_sombre.svg"
            alt="Ceilow"
            width={130}
            height={32}
            className="h-8 w-auto dark:hidden"
            priority
          />
          <Image
            src="/logo/ceilow_web_jaune.svg"
            alt="Ceilow"
            width={130}
            height={32}
            className="h-8 w-auto hidden dark:block"
            priority
          />
        </div>

        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/20 border border-primary/40 text-ink">
          <Wrench className="h-6 w-6 text-ink" />
        </div>

        <div className="space-y-2">
          <h1 className="text-xl font-bold tracking-tight text-ink">
            Maintenance en cours
          </h1>
          <p className="text-xs text-muted leading-relaxed">
            {message}
          </p>
        </div>

        {estimatedEndAt && (
          <div className="rounded-lg border border-border bg-background p-3.5 text-xs text-muted flex items-center justify-center gap-2">
            <Clock className="h-4 w-4 text-primary shrink-0" />
            <span>
              Fin estimée :{" "}
              <strong className="text-ink font-semibold">
                {new Date(estimatedEndAt).toLocaleString("fr-FR", {
                  timeZone: "Africa/Porto-Novo",
                  day: "2-digit",
                  month: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                })} (UTC+1)
              </strong>
            </span>
          </div>
        )}

        <div className="pt-2 flex flex-col sm:flex-row gap-3">
          <Button
            onClick={fetchStatus}
            disabled={isChecking}
            className="w-full bg-primary text-ink hover:bg-primary/90 text-xs gap-1.5 font-medium"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isChecking ? "animate-spin" : ""}`} />
            {isChecking ? "Vérification..." : "Vérifier la disponibilité"}
          </Button>
        </div>

        <div className="pt-4 border-t border-border/60 text-2xs text-muted flex items-center justify-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-success" />
          <span>Vos données comptables et factures e-MECeF restent protégées et intègres.</span>
        </div>
      </div>
    </div>
  );
}
