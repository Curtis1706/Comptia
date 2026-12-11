"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { toast } from "sonner";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!token) {
      setErrorMsg("Lien incomplet ou invalide. Demandez un nouveau lien depuis la page de connexion.");
      return;
    }
    if (password.length < 8 || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
      setErrorMsg("Le mot de passe doit contenir au moins 8 caracteres, 1 majuscule et 1 chiffre.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg("Les deux mots de passe ne correspondent pas.");
      return;
    }

    setLoading(true);
    try {
      const resp = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ token, password }),
      });
      const result = await resp.json();
      if (!resp.ok || !result.success) {
        const msg = result.error || "Impossible de reinitialiser le mot de passe.";
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }

      setDone(true);
      toast.success("Mot de passe modifie avec succes.");
      setTimeout(() => {
        router.push("/login");
      }, 1500);
    } catch {
      setErrorMsg("Erreur reseau lors de la mise a jour du mot de passe.");
      toast.error("Erreur reseau lors de la mise a jour.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen w-full bg-background-secondary text-ink flex flex-col items-center justify-center px-4 py-10 font-sans">
      <div className="w-full max-w-[440px] rounded-xl border border-border bg-background p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <Link href="/" className="inline-block">
            <Image
              src="/logo/ceilow_web_sombre.svg"
              alt="Ceilow"
              width={112}
              height={30}
              className="h-7 w-auto"
              style={{ width: "auto" }}
            />
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Connexion</span>
          </Link>
        </div>

        {done ? (
          <div className="space-y-4 text-center py-4">
            <CheckCircle2 className="mx-auto h-10 w-10 text-ink" />
            <h1 className="text-xl font-semibold text-ink">Mot de passe mis a jour</h1>
            <p className="text-sm text-muted">
              Redirection vers la page de connexion en cours...
            </p>
            <Link
              href="/login"
              className="inline-flex items-center justify-center w-full h-11 min-h-[44px] bg-primary text-ink font-semibold text-sm rounded-lg"
            >
              Se connecter maintenant
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <h1 className="text-xl font-semibold text-ink">
                Choisir un nouveau mot de passe
              </h1>
              <p className="text-sm text-muted">
                8 caracteres minimum, incluant au moins une majuscule et un chiffre.
              </p>
            </div>

            {!token && (
              <div className="rounded-lg border border-error bg-error/10 p-3 flex items-start gap-2.5 text-xs text-ink">
                <AlertCircle className="w-4 h-4 text-error shrink-0 mt-0.5" />
                <span>
                  Aucun jeton de reinitialisation detecte dans l&apos;URL. Ouvrez le lien recu par e-mail ou faites une nouvelle demande.
                </span>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-lg border border-error bg-error/10 p-3 flex items-start gap-2.5 text-xs text-ink">
                <AlertCircle className="w-4 h-4 text-error shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="new-password" className="text-sm font-medium text-ink block">
                Nouveau mot de passe
              </label>
              <div className="relative">
                <input
                  id="new-password"
                  type={showPwd ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="new-password"
                  className="w-full h-11 px-3.5 pr-11 text-sm text-ink bg-background border border-border rounded-lg outline-none focus:border-ink focus:ring-2 focus:ring-primary/40"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd(!showPwd)}
                  aria-label={showPwd ? "Masquer" : "Afficher"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-muted hover:text-ink"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="confirm-password" className="text-sm font-medium text-ink block">
                Confirmer le mot de passe
              </label>
              <input
                id="confirm-password"
                type={showPwd ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                autoComplete="new-password"
                className="w-full h-11 px-3.5 text-sm text-ink bg-background border border-border rounded-lg outline-none focus:border-ink focus:ring-2 focus:ring-primary/40"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !token}
              className="w-full h-11 min-h-[44px] bg-primary text-ink font-semibold text-sm rounded-lg flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Mise a jour...</span>
                </>
              ) : (
                <span>Enregistrer le mot de passe</span>
              )}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
