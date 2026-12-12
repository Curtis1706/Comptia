"use client";

import React from "react";
import Link from "next/link";
import { ShieldAlert, Mail, ArrowLeft, LogOut } from "lucide-react";
import { signOut } from "next-auth/react";
import { Button } from "@/components/ui/button";

export default function CompteSuspenduPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12 text-ink sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-8 rounded-lg border border-border bg-background-secondary p-8 shadow-sm">
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-error/10 text-error">
            <ShieldAlert className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-ink">
            Accès entreprise suspendu
          </h1>
          <p className="mt-3 text-sm text-muted">
            L'accès à l'espace de votre entreprise a été temporairement suspendu par l'administration Ceilow.
          </p>
        </div>

        <div className="rounded-md border border-border bg-background p-4 text-xs leading-relaxed text-muted">
          Pour rétablir vos accès ou obtenir des précisions sur le motif de cette mesure (impayé, vérification de conformité, sécurité ou demande interne), veuillez contacter notre équipe support muni de votre numéro IFU.
        </div>

        <div className="space-y-3">
          <a
            href="mailto:support@ceilow.bj?subject=Demande%20de%20deblocage%20compte%20entreprise"
            className="flex w-full items-center justify-center gap-2 rounded-md bg-ink px-4 py-2.5 text-sm font-medium text-background transition-colors hover:bg-ink/90"
          >
            <Mail className="h-4 w-4" />
            Contacter le support (support@ceilow.bj)
          </a>

          <div className="flex gap-2">
            <Button
              variant="outline"
              className="flex-1 border-border text-xs text-ink"
              onClick={() => signOut({ callbackUrl: "/login" })}
            >
              <LogOut className="mr-2 h-3.5 w-3.5" />
              Se déconnecter
            </Button>
            <Link
              href="/"
              className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-background"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Accueil
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
