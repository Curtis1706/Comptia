"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  QrCode,
  Key,
  Copy,
  Check,
  Download,
  Loader2,
  AlertCircle,
  ShieldCheck,
} from "lucide-react";

export default function Admin2faEnrollPage() {
  const router = useRouter();
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [hasConfirmedSaved, setHasConfirmedSaved] = useState(false);
  const [hasCopiedCodes, setHasCopiedCodes] = useState(false);
  const [hasCopiedSecret, setHasCopiedSecret] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isFetchingQr, setIsFetchingQr] = useState(true);

  useEffect(() => {
    async function fetchEnrollData() {
      try {
        const res = await fetch("/api/admin/auth/2fa-enroll");
        const data = await res.json();
        if (!res.ok || !data.success) {
          setError(data.error || "Impossible de charger la clé d'enrôlement 2FA.");
          return;
        }
        setQrCodeDataUrl(data.data.qrCodeDataUrl);
        setSecret(data.data.secret);
      } catch {
        setError("Erreur de connexion au serveur d'enrôlement.");
      } finally {
        setIsFetchingQr(false);
      }
    }
    fetchEnrollData();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const res = await fetch("/api/admin/auth/2fa-enroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim() }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        setError(data.error || "Code de validation incorrect.");
        return;
      }

      setRecoveryCodes(data.data.recoveryCodes);
    } catch {
      setError("Erreur lors de la validation du code.");
    } finally {
      setIsLoading(false);
    }
  };

  const copySecret = async () => {
    if (!secret) return;
    await navigator.clipboard.writeText(secret);
    setHasCopiedSecret(true);
    setTimeout(() => setHasCopiedSecret(false), 2000);
  };

  const copyRecoveryCodes = async () => {
    if (!recoveryCodes) return;
    await navigator.clipboard.writeText(recoveryCodes.join("\n"));
    setHasCopiedCodes(true);
    setTimeout(() => setHasCopiedCodes(false), 2000);
  };

  const downloadRecoveryCodes = () => {
    if (!recoveryCodes) return;
    const blob = new Blob(
      [
        `CEILOW SUPER-ADMIN - CODES DE SECOURS D'URGENCE\n`,
        `Généré le : ${new Date().toLocaleString("fr-FR")}\n\n`,
        `Chaque code est à usage unique :\n`,
        recoveryCodes.map((c, i) => `${i + 1}. ${c}`).join("\n"),
        `\n\nConservez ces codes en lieu hautement sécurisé (gestionnaire de mots de passe ou coffre physique).`,
      ],
      { type: "text/plain;charset=utf-8" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ceilow-admin-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFinish = () => {
    router.push("/admin");
    router.refresh();
  };

  return (
    <div className="w-full max-w-lg p-8 bg-background-secondary border border-border rounded-2xl shadow-xl space-y-6">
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
          Configuration Obligatoire 2FA
        </div>
        <h1 className="text-xl font-bold text-ink">
          {recoveryCodes ? "Codes de Secours d'Urgence" : "Activer la Double Authentification"}
        </h1>
        <p className="text-xs text-muted">
          {recoveryCodes
            ? "Ces 10 codes sont indispensables pour récupérer l'accès en cas de perte de votre appareil."
            : "Scannez le code QR avec votre application d'authentification (Google Authenticator, Bitwarden, etc.)."}
        </p>
      </div>

      {error && (
        <div className="p-3 bg-error/15 border border-error/30 rounded-lg flex items-start gap-2.5 text-xs text-error">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{error}</span>
        </div>
      )}

      {isFetchingQr ? (
        <div className="py-12 flex flex-col items-center justify-center gap-3 text-muted">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <span className="text-xs">Génération de la clé de sécurité...</span>
        </div>
      ) : recoveryCodes ? (
        // Step 2B: Display Recovery Codes
        <div className="space-y-5 animate-in fade-in-50">
          <div className="p-4 bg-background border border-border rounded-xl">
            <div className="grid grid-cols-2 gap-2 font-mono text-xs text-ink font-semibold text-center select-all">
              {recoveryCodes.map((rc, idx) => (
                <div key={rc} className="p-2 bg-background-secondary rounded border border-border/60">
                  <span className="text-muted text-[10px] mr-1.5">{idx + 1}.</span>
                  {rc}
                </div>
              ))}
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={copyRecoveryCodes}
              className="flex-1 py-2 px-3 text-xs font-medium rounded-lg border border-border hover:bg-background transition-colors flex items-center justify-center gap-1.5 text-ink"
            >
              {hasCopiedCodes ? (
                <>
                  <Check className="w-3.5 h-3.5 text-success" />
                  <span className="text-success font-semibold">Copiés</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copier les 10 codes</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={downloadRecoveryCodes}
              className="flex-1 py-2 px-3 text-xs font-medium rounded-lg border border-border hover:bg-background transition-colors flex items-center justify-center gap-1.5 text-ink"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Télécharger (.txt)</span>
            </button>
          </div>

          <label className="flex items-start gap-2.5 p-3 bg-warning/10 border border-warning/30 rounded-lg cursor-pointer">
            <input
              type="checkbox"
              checked={hasConfirmedSaved}
              onChange={(e) => setHasConfirmedSaved(e.target.checked)}
              className="mt-0.5 rounded border-border text-primary focus:ring-primary"
            />
            <span className="text-xs text-ink font-medium leading-tight">
              J&apos;ai sauvegardé mes 10 codes de secours en lieu sûr. Je comprends qu&apos;ils ne seront plus jamais affichés.
            </span>
          </label>

          <button
            type="button"
            onClick={handleFinish}
            disabled={!hasConfirmedSaved}
            className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg bg-primary text-ink hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            <span>Accéder à la console Super-Admin</span>
          </button>
        </div>
      ) : (
        // Step 2A: QR Code & First Validation
        <div className="space-y-5">
          <div className="flex flex-col items-center justify-center p-4 bg-background border border-border rounded-xl">
            {qrCodeDataUrl ? (
              <Image
                src={qrCodeDataUrl}
                alt="Code QR pour authentificateur"
                width={200}
                height={200}
                className="rounded-lg shadow-sm"
              />
            ) : (
              <QrCode className="w-36 h-36 text-muted" />
            )}

            {secret && (
              <div className="mt-3 text-center w-full">
                <span className="text-[11px] text-muted block mb-1">
                  Clé textuelle si scan impossible :
                </span>
                <div className="flex items-center justify-center gap-2 bg-background-secondary py-1 px-3 rounded border border-border">
                  <span className="font-mono text-xs text-ink select-all">
                    {secret}
                  </span>
                  <button
                    type="button"
                    onClick={copySecret}
                    className="p-1 text-muted hover:text-ink"
                    title="Copier la clé"
                  >
                    {hasCopiedSecret ? (
                      <Check className="w-3.5 h-3.5 text-success" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="verify-code"
                className="block text-xs font-medium text-ink text-center"
              >
                Saisissez le premier code généré par l&apos;application pour valider :
              </label>
              <input
                id="verify-code"
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                placeholder="000000"
                className="w-full px-4 py-2.5 text-center text-xl font-mono tracking-[0.4em] bg-background border border-border rounded-lg text-ink placeholder:text-muted/40 focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary tabular-nums"
                disabled={isLoading}
              />
            </div>

            <button
              type="submit"
              disabled={isLoading || code.length !== 6}
              className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg bg-primary text-ink hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Activer la 2FA et générer les codes de secours</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
