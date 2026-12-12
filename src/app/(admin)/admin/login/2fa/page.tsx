"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { KeyRound, ShieldCheck, Loader2, AlertCircle, ArrowLeft } from "lucide-react";

export default function Admin2faVerifyPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setWarning(null);
    setIsLoading(true);

    const payload = useRecovery
      ? { recoveryCode: recoveryCode.trim() }
      : { code: code.trim() };

    try {
      const res = await fetch("/api/admin/auth/2fa-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        setError(data.error || "Code de validation incorrect.");
        return;
      }

      if (data.data?.warning) {
        setWarning(data.data.warning);
        setTimeout(() => {
          router.push("/admin");
          router.refresh();
        }, 3000);
      } else {
        router.push("/admin");
        router.refresh();
      }
    } catch {
      setError("Erreur de communication avec le serveur d'authentification.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md p-8 bg-background-secondary border border-border rounded-2xl shadow-xl space-y-6">
      <div className="text-center space-y-2">
        <div className="flex justify-center mb-3">
          <Image
            src="/logo/ceilow_web_jaune.svg"
            alt="Ceilow"
            width={120}
            height={30}
            className="h-8 w-auto"
            priority
          />
        </div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-primary/20 text-primary border border-primary/30">
          <ShieldCheck className="w-3.5 h-3.5" />
          Étape 2 — Validation 2FA
        </div>
        <h1 className="text-xl font-bold text-ink">
          {useRecovery ? "Code de Secours d'Urgence" : "Double Authentification (TOTP)"}
        </h1>
        <p className="text-xs text-muted">
          {useRecovery
            ? "Saisissez l'un de vos 10 codes de secours à usage unique."
            : "Consultez votre application d'authentification pour obtenir le code à 6 chiffres."}
        </p>
      </div>

      {error && (
        <div className="p-3 bg-error/15 border border-error/30 rounded-lg flex items-start gap-2.5 text-xs text-error">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{error}</span>
        </div>
      )}

      {warning && (
        <div className="p-3 bg-warning/15 border border-warning/30 rounded-lg flex items-start gap-2.5 text-xs text-warning">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{warning}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {!useRecovery ? (
          <div className="space-y-1.5">
            <label
              htmlFor="totp-code"
              className="block text-xs font-medium text-ink"
            >
              Code à 6 chiffres
            </label>
            <input
              id="totp-code"
              type="text"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              autoFocus
              required
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              placeholder="000000"
              className="w-full px-4 py-3 text-center text-2xl font-mono tracking-[0.5em] bg-background border border-border rounded-lg text-ink placeholder:text-muted/40 focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary tabular-nums"
              disabled={isLoading}
            />
          </div>
        ) : (
          <div className="space-y-1.5">
            <label
              htmlFor="recovery-code"
              className="block text-xs font-medium text-ink"
            >
              Code de secours (format : XXXX-XXXX)
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="recovery-code"
                type="text"
                autoFocus
                required
                value={recoveryCode}
                onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
                placeholder="A1B2-C3D4"
                className="w-full pl-9 pr-3 py-2 text-sm font-mono bg-background border border-border rounded-lg text-ink placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary uppercase"
                disabled={isLoading}
              />
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={isLoading || (!useRecovery && code.length !== 6)}
          className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg bg-primary text-ink hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2 mt-2"
        >
          {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>Valider et accéder au Back Office</span>
        </button>
      </form>

      <div className="flex items-center justify-between pt-4 border-t border-border/80 text-xs">
        <button
          type="button"
          onClick={() => router.push("/admin/login")}
          className="inline-flex items-center gap-1 text-muted hover:text-ink transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Retour</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setUseRecovery(!useRecovery);
            setError(null);
          }}
          className="text-primary hover:underline font-medium"
        >
          {useRecovery ? "Utiliser le code TOTP" : "Utiliser un code de secours"}
        </button>
      </div>
    </div>
  );
}
