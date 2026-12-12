"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Shield, Lock, Mail, Loader2, AlertCircle } from "lucide-react";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const res = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        setError(data.error || "Identifiants administrateur invalides.");
        return;
      }

      /*
      // [2FA TEMPORAIREMENT EN COMMENTAIRE]
      if (data.data?.next === "2fa-verify") {
        router.push("/admin/login/2fa");
      } else if (data.data?.next === "2fa-enroll") {
        router.push("/admin/login/enroll");
      } else {
        router.push("/admin");
      }
      */
      router.push("/admin");
      router.refresh();
    } catch {
      setError("Erreur de connexion au serveur d'administration.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md p-8 bg-background-secondary border border-border rounded-2xl shadow-xl space-y-6">
      <div className="text-center space-y-2">
        <div className="flex justify-center mb-3">
          <Image
            src="/logo/ceilow_web_sombre.svg"
            alt="Ceilow"
            width={120}
            height={30}
            className="h-8 w-auto dark:hidden"
            priority
          />
          <Image
            src="/logo/ceilow_web_jaune.svg"
            alt="Ceilow"
            width={120}
            height={30}
            className="h-8 w-auto hidden dark:block"
            priority
          />
        </div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-primary/25 text-ink border border-primary/50 dark:text-primary">
          <Shield className="w-3.5 h-3.5" />
          Accès Réservé Super-Admin
        </div>
        <h1 className="text-xl font-bold text-ink">Connexion Console Centrale</h1>
        <p className="text-xs text-muted">
          Accès restreint aux seuls opérateurs habilités Ceilow.
        </p>
      </div>

      {error && (
        <div className="p-3 bg-error/15 border border-error/30 rounded-lg flex items-start gap-2.5 text-xs text-error">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="admin-email"
            className="block text-xs font-medium text-ink"
          >
            Adresse email officielle
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="admin-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@ceilow.com"
              className="w-full pl-9 pr-3 py-2 text-sm bg-background border border-border rounded-lg text-ink placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary font-sans"
              disabled={isLoading}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="admin-password"
            className="block text-xs font-medium text-ink"
          >
            Mot de passe sécurisé
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="admin-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••••••"
              className="w-full pl-9 pr-3 py-2 text-sm bg-background border border-border rounded-lg text-ink placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary font-sans"
              disabled={isLoading}
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg bg-primary text-ink hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2 mt-2"
        >
          {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
          {/* <span>Continuer vers la vérification 2FA</span> */}
          <span>Se connecter</span>
        </button>
      </form>

      <div className="pt-4 border-t border-border/80 text-center text-[11px] text-muted space-y-1">
        <p>Toutes les tentatives d&apos;authentification sont auditées et tracées.</p>
        <p className="text-muted/60">Verrouillage automatique après 5 échecs consécutifs.</p>
      </div>
    </div>
  );
}
