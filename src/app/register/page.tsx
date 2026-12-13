"use client";

import React, { Suspense, useState, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Check,
  Mail,
  CheckCircle2,
  Building2,
} from "lucide-react";
import { toast } from "sonner";
import { SECTORS_LIST } from "@/constants/sector-modules";
import {
  ONBOARDING_PRIMARY_GOALS,
  ONBOARDING_TEAM_SIZES,
  TAX_REGIME_OPTIONS,
} from "@/constants/subscription-plans";
import { trackEvent } from "@/lib/analytics";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";

const OHADA_COMPANY_TYPES = [
  { value: "SARL", label: "SARL : Société à Responsabilité Limitée" },
  { value: "SUARL", label: "SUARL : SARL Unipersonnelle" },
  { value: "SAS", label: "SAS : Société par Actions Simplifiée" },
  { value: "SA", label: "SA : Société Anonyme" },
  { value: "EI", label: "EI : Entreprise Individuelle" },
  { value: "SNC", label: "SNC : Société en Nom Collectif" },
  { value: "SCS", label: "SCS : Société en Commandite Simple" },
  { value: "GIE", label: "GIE : Groupement d'Intérêt Économique" },
  { value: "COOP", label: "COOP : Société Coopérative OHADA" },
  { value: "ASSOCIATION", label: "Association / ONG" },
];

const STEP_LABELS: Record<1 | 2 | 3 | 4, string> = {
  1: "Identifiants",
  2: "Activité et besoins",
  3: "Forfait de départ",
  4: "Vérification e-mail",
};

function RegisterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialPlanParam = searchParams.get("plan")?.toLowerCase();
  const initialFreqParam = searchParams.get("freq")?.toLowerCase();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpToken, setOtpToken] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [trialEligible, setTrialEligible] = useState(true);

  const formRef = useRef<HTMLFormElement>(null);

  const [formData, setFormData] = useState({
    prenom: "",
    nom: "",
    email: "",
    password: "",
    passwordConfirmation: "",
    acceptTerms: false,
    companyName: "",
    ifu: "",
    rccm: "",
    companyType: "SARL",
    companySector: "services",
    taxRegime: "reel" as "reel" | "simplifie" | "tps",
    teamSizeRange: "2-5" as "1" | "2-5" | "6-15" | "16+",
    primaryGoal: "invoicing" as "invoicing" | "accounting" | "payroll" | "all_in_one",
    selectedPlan: (initialPlanParam === "gratuit" ? "gratuit" : "pro") as "gratuit" | "pro",
    billingFrequency: (
      initialFreqParam === "yearly" || initialFreqParam === "annual" ? "yearly" : "monthly"
    ) as "monthly" | "yearly",
  });

  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const focusFirstError = (newErrors: Record<string, string>) => {
    const firstKey = Object.keys(newErrors)[0];
    if (!firstKey) return;
    requestAnimationFrame(() => {
      const el = document.getElementById(firstKey);
      if (el) el.focus();
    });
  };

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));

    if (errors[name]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const validateConfirmBlur = () => {
    if (
      formData.passwordConfirmation &&
      formData.password !== formData.passwordConfirmation
    ) {
      setErrors((prev) => ({
        ...prev,
        passwordConfirmation: "Les deux mots de passe ne correspondent pas.",
      }));
    }
  };

  const validateStep1 = () => {
    const newErrors: Record<string, string> = {};

    if (!formData.prenom.trim()) {
      newErrors.prenom = "Veuillez renseigner votre prénom.";
    }
    if (!formData.nom.trim()) {
      newErrors.nom = "Veuillez renseigner votre nom.";
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!formData.email.trim()) {
      newErrors.email = "Veuillez renseigner votre adresse e-mail.";
    } else if (!emailRegex.test(formData.email.trim())) {
      newErrors.email = "Format d'adresse e-mail invalide.";
    }

    if (!formData.password) {
      newErrors.password = "Veuillez définir un mot de passe.";
    } else if (formData.password.length < 8) {
      newErrors.password = "Le mot de passe doit comporter au moins 8 caractères.";
    } else if (!/[A-Z]/.test(formData.password)) {
      newErrors.password = "Le mot de passe doit contenir au moins une lettre majuscule.";
    } else if (!/[0-9]/.test(formData.password)) {
      newErrors.password = "Le mot de passe doit contenir au moins un chiffre.";
    }

    if (!formData.passwordConfirmation) {
      newErrors.passwordConfirmation = "Veuillez confirmer votre mot de passe.";
    } else if (formData.password !== formData.passwordConfirmation) {
      newErrors.passwordConfirmation = "Les deux mots de passe ne correspondent pas.";
    }

    if (!formData.acceptTerms) {
      newErrors.acceptTerms = "Veuillez accepter les conditions d'utilisation.";
      toast.error("Veuillez accepter les conditions d'utilisation pour continuer.");
    }

    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) {
      focusFirstError(newErrors);
      return false;
    }
    return true;
  };

  const validateStep2 = () => {
    const newErrors: Record<string, string> = {};

    if (!formData.companyName.trim()) {
      newErrors.companyName = "Veuillez renseigner la raison sociale de votre entreprise.";
    }

    const ifuTrimmed = formData.ifu.trim();
    if (!ifuTrimmed) {
      newErrors.ifu = "L'Identifiant Fiscal Unique (IFU) est obligatoire.";
    } else if (!/^\d{13}$/.test(ifuTrimmed)) {
      newErrors.ifu = "L'IFU doit comporter exactement 13 chiffres.";
    }

    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) {
      focusFirstError(newErrors);
      return false;
    }
    return true;
  };

  const handleStep1Submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validateStep1()) {
      setStep(2);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleStep2Submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep2()) {
      toast.error("Veuillez vérifier les informations de votre entreprise.");
      return;
    }
    setStep(3);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const requestSignupOtp = async () => {
    const normalizedEmail = formData.email.trim().toLowerCase();
    const fullName = `${formData.prenom.trim()} ${formData.nom.trim()}`;
    const resp = await fetch("/api/auth/register/send-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        email: normalizedEmail,
        name: fullName,
        ifu: formData.ifu.trim(),
      }),
    });
    const result = await resp.json();
    if (!resp.ok || !result.success) {
      toast.error(result.error || "Impossible d'envoyer le code de vérification.");
      return { ok: false, trialEligible: true };
    }

    const eligible = result.data?.trial_eligible !== false;
    setTrialEligible(eligible);
    if (!eligible && formData.selectedPlan === "pro") {
      setFormData((prev) => ({ ...prev, selectedPlan: "gratuit" }));
      toast.info(
        "Cet IFU a déjà utilisé l'essai gratuit Pro. Le Plan Gratuit a été sélectionné pour démarrer."
      );
    }

    setOtpToken(result.data.otp_token);
    setOtpCode("");
    setResendCooldown(60);
    return { ok: true, trialEligible: eligible };
  };

  const handleStep3Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await requestSignupOtp();
      if (res.ok) {
        toast.success("Un code à 6 chiffres vient d'être envoyé à votre adresse e-mail.");
        setStep(4);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch {
      toast.error("Erreur réseau lors de l'envoi du code de vérification.");
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || loading) return;
    setLoading(true);
    try {
      const res = await requestSignupOtp();
      if (res.ok) {
        toast.success("Nouveau code envoyé par e-mail.");
      }
    } catch {
      toast.error("Erreur réseau lors du renvoi du code.");
    } finally {
      setLoading(false);
    }
  };

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otpCode.trim())) {
      toast.error("Veuillez saisir les 6 chiffres reçus par e-mail.");
      return;
    }

    setLoading(true);

    try {
      const normalizedEmail = formData.email.trim().toLowerCase();
      const effectivePlan = !trialEligible ? "gratuit" : formData.selectedPlan;

      const payload = {
        name: `${formData.prenom.trim()} ${formData.nom.trim()}`,
        email: normalizedEmail,
        password: formData.password,
        password_confirmation: formData.passwordConfirmation,
        otp_code: otpCode.trim(),
        otp_token: otpToken,
        company: {
          name: formData.companyName.trim(),
          email: normalizedEmail,
          ifu: formData.ifu.trim(),
          rccm: formData.rccm.trim() || undefined,
          type: formData.companyType,
          sector: formData.companySector,
          tax_regime: formData.taxRegime,
          country: "Bénin",
        },
        onboarding: {
          team_size_range: formData.teamSizeRange,
          primary_goal: formData.primaryGoal,
        },
        plan_selection: {
          plan: effectivePlan,
          billing_frequency: formData.billingFrequency,
        },
      };

      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        if (result.errors && Array.isArray(result.errors) && result.errors.length > 0) {
          result.errors.forEach((err: { field?: string; message: string }) => {
            toast.error(err.message || "Erreur de validation. Vérifiez vos informations.");
          });
        } else {
          toast.error(result.error || "Une erreur est survenue lors de la création de votre compte.");
        }
      } else {
        trackEvent("sign_up", {
          method: "email",
          company_type: formData.companyType,
          company_sector: formData.companySector,
          plan: effectivePlan,
        });
        toast.success(
          effectivePlan === "pro"
            ? "Compte créé avec votre essai gratuit Pro de 14 jours !"
            : "Compte créé sur le Plan Gratuit et plan comptable SYSCOHADA initialisé !"
        );
        router.push("/login?registered=true");
      }
    } catch {
      toast.error("Une erreur réseau est survenue. Veuillez vérifier votre connexion.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen w-full flex flex-col lg:flex-row bg-background-secondary">
      {/* PANNEAU GAUCHE : MARQUE */}
      <div className="hidden lg:flex lg:w-[520px] xl:w-[600px] shrink-0 min-h-screen bg-ink relative overflow-hidden items-center justify-center">
        <Link
          href="/"
          title="Ceilow : Retour à l'accueil"
          aria-label="Ceilow : Retour à l'accueil"
          className="absolute top-6 left-8 sm:top-8 sm:left-12 w-52 h-20 z-30 cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span className="sr-only">Retour à l'accueil Ceilow</span>
        </Link>

        <div className="relative w-full h-full min-h-screen">
          <Image
            src="/Panneau-de-marque.svg"
            alt="Ceilow - Votre gestion financière, enfin simple"
            fill
            sizes="600px"
            priority
            className="object-cover select-none"
          />
        </div>
      </div>

      {/* PANNEAU DROIT : FORMULAIRE 4 ETAPES */}
      <div className="flex-1 min-h-screen flex flex-col justify-between items-center px-5 py-8 sm:px-10 sm:py-10 lg:px-14 lg:py-12">
        <div className="w-full flex-1 flex items-center justify-center">
          <div className={`w-full ${step === 3 ? "max-w-[560px]" : "max-w-[460px]"} flex flex-col transition-all`}>
            {/* En-tête mobile */}
            <div className="lg:hidden flex items-center justify-between mb-6 pb-4 border-b border-border">
              <Link
                href="/"
                className="inline-block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
              >
                <Image
                  src="/logo/ceilow_web_sombre.svg"
                  alt="Ceilow"
                  width={120}
                  height={32}
                  className="h-8 w-auto dark:hidden"
                  style={{ width: "auto" }}
                  priority
                />
                <Image
                  src="/logo/ceilow_web_jaune.svg"
                  alt="Ceilow"
                  width={120}
                  height={32}
                  className="h-8 w-auto hidden dark:block"
                  style={{ width: "auto" }}
                  priority
                />
              </Link>
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted hover:text-ink transition-colors min-h-[44px]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Accueil</span>
              </Link>
            </div>

            {/* Barre de progression 4 étapes */}
            <div className="mb-5">
              <div className="flex items-center justify-between text-xs font-semibold text-text-muted mb-2">
                <span>
                  Étape {step} sur 4 : {STEP_LABELS[step]}
                </span>
                <span className="tabular-nums text-ink">{step * 25} %</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-border overflow-hidden">
                <div
                  className="h-full bg-primary transition-all duration-300"
                  style={{ width: `${step * 25}%` }}
                />
              </div>
            </div>

            {/* Titre & sous-titre */}
            <div className="flex flex-col gap-1.5 mb-6">
              <h1 className="text-2xl sm:text-[28px] font-semibold text-ink leading-[34px] tracking-tight">
                {step === 1
                  ? "Créez votre compte"
                  : step === 2
                  ? "Votre activité et vos besoins"
                  : step === 3
                  ? "Choisissez votre forfait"
                  : "Confirmez votre e-mail"}
              </h1>
              <p className="text-sm sm:text-base text-text-muted leading-6">
                {step === 1
                  ? "Gratuit pour démarrer. Prêt en moins de 3 minutes."
                  : step === 2
                  ? "Renseignez votre entreprise pour adapter votre plan comptable SYSCOHADA et votre fiscalité DGI."
                  : step === 3
                  ? "Démarrez gratuitement ou essayez le Plan Pro complet pendant 14 jours sans carte bancaire."
                  : `Saisissez le code à 6 chiffres envoyé à ${formData.email.trim().toLowerCase()}.`}
              </p>
            </div>

            {/* ETAPE 1 : IDENTIFIANTS + CONFIRMATION MOT DE PASSE */}
            {step === 1 && (
              <form ref={formRef} onSubmit={handleStep1Submit} className="flex flex-col gap-4">
                <div className="flex flex-col sm:flex-row gap-3 w-full">
                  <div className="flex-1 flex flex-col gap-1.5">
                    <label htmlFor="prenom" className="text-sm font-semibold text-ink">
                      Prénom
                    </label>
                    <input
                      id="prenom"
                      type="text"
                      name="prenom"
                      value={formData.prenom}
                      onChange={handleInputChange}
                      placeholder="Saisir..."
                      autoComplete="given-name"
                      className={`w-full h-12 px-4 text-base text-ink bg-background border ${
                        errors.prenom ? "border-2 border-error" : "border-border"
                      } rounded-lg outline-none transition-all placeholder:text-text-muted focus:border-ink focus:ring-2 focus:ring-primary/40`}
                    />
                    {errors.prenom && <p className="text-xs text-error">{errors.prenom}</p>}
                  </div>

                  <div className="flex-1 flex flex-col gap-1.5">
                    <label htmlFor="nom" className="text-sm font-semibold text-ink">
                      Nom
                    </label>
                    <input
                      id="nom"
                      type="text"
                      name="nom"
                      value={formData.nom}
                      onChange={handleInputChange}
                      placeholder="Saisir..."
                      autoComplete="family-name"
                      className={`w-full h-12 px-4 text-base text-ink bg-background border ${
                        errors.nom ? "border-2 border-error" : "border-border"
                      } rounded-lg outline-none transition-all placeholder:text-text-muted focus:border-ink focus:ring-2 focus:ring-primary/40`}
                    />
                    {errors.nom && <p className="text-xs text-error">{errors.nom}</p>}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="email" className="text-sm font-semibold text-ink">
                    Adresse e-mail
                  </label>
                  <input
                    id="email"
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleInputChange}
                    placeholder="nom@entreprise.bj"
                    autoComplete="email"
                    className={`w-full h-12 px-4 text-base text-ink bg-background border ${
                      errors.email ? "border-2 border-error" : "border-border"
                    } rounded-lg outline-none transition-all placeholder:text-text-muted focus:border-ink focus:ring-2 focus:ring-primary/40`}
                  />
                  {errors.email && <p className="text-xs text-error">{errors.email}</p>}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="password" className="text-sm font-semibold text-ink">
                    Mot de passe
                  </label>
                  <div className="relative">
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      name="password"
                      value={formData.password}
                      onChange={handleInputChange}
                      placeholder="Saisir..."
                      autoComplete="new-password"
                      className={`w-full h-12 px-4 pr-12 text-base text-ink bg-background border ${
                        errors.password ? "border-2 border-error" : "border-border"
                      } rounded-lg outline-none transition-all placeholder:text-text-muted focus:border-ink focus:ring-2 focus:ring-primary/40`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                      title={showPassword ? "Masquer" : "Afficher"}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-text-muted hover:text-ink rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                  {errors.password ? (
                    <p className="text-xs text-error">{errors.password}</p>
                  ) : (
                    <p className="text-xs text-text-muted">
                      8 caractères minimum, une majuscule et un chiffre.
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="passwordConfirmation"
                    className="text-sm font-semibold text-ink"
                  >
                    Confirmer le mot de passe
                  </label>
                  <div className="relative">
                    <input
                      id="passwordConfirmation"
                      type={showPasswordConfirm ? "text" : "password"}
                      name="passwordConfirmation"
                      value={formData.passwordConfirmation}
                      onChange={handleInputChange}
                      onBlur={validateConfirmBlur}
                      placeholder="Répétez votre mot de passe..."
                      autoComplete="new-password"
                      className={`w-full h-12 px-4 pr-12 text-base text-ink bg-background border ${
                        errors.passwordConfirmation ? "border-2 border-error" : "border-border"
                      } rounded-lg outline-none transition-all placeholder:text-text-muted focus:border-ink focus:ring-2 focus:ring-primary/40`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasswordConfirm((prev) => !prev)}
                      aria-label={
                        showPasswordConfirm
                          ? "Masquer la confirmation du mot de passe"
                          : "Afficher la confirmation du mot de passe"
                      }
                      title={showPasswordConfirm ? "Masquer" : "Afficher"}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-text-muted hover:text-ink rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                    >
                      {showPasswordConfirm ? (
                        <EyeOff className="w-5 h-5" />
                      ) : (
                        <Eye className="w-5 h-5" />
                      )}
                    </button>
                  </div>
                  {errors.passwordConfirmation && (
                    <p className="text-xs text-error">{errors.passwordConfirmation}</p>
                  )}
                </div>

                <div className="flex items-start gap-3 pt-1">
                  <label
                    htmlFor="acceptTerms"
                    className="flex items-start gap-3 cursor-pointer select-none min-h-[44px]"
                  >
                    <span className="relative flex items-center justify-center w-5 h-5 mt-0.5 shrink-0 rounded border-2 border-ink bg-background">
                      <input
                        id="acceptTerms"
                        type="checkbox"
                        name="acceptTerms"
                        checked={formData.acceptTerms}
                        onChange={handleInputChange}
                        className="peer sr-only"
                      />
                      {formData.acceptTerms && (
                        <Check className="w-3.5 h-3.5 text-ink stroke-[3]" />
                      )}
                    </span>
                    <span className="text-sm text-ink leading-5">
                      J&apos;accepte les conditions d&apos;utilisation et la politique de confidentialité de Ceilow.
                    </span>
                  </label>
                </div>
                {errors.acceptTerms && (
                  <p className="text-xs text-error -mt-2">{errors.acceptTerms}</p>
                )}

                <button
                  type="submit"
                  className="w-full h-11 min-h-[44px] bg-primary border-2 border-primary text-ink font-semibold text-[15px] rounded-lg hover:bg-primary-hover active:scale-[0.99] transition-all flex items-center justify-center gap-2 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink cursor-pointer mt-1"
                >
                  <span>Continuer</span>
                </button>

                <div className="flex items-center gap-3 w-full py-1">
                  <div className="h-[1px] bg-border flex-1" />
                  <span className="text-sm text-text-muted select-none">ou</span>
                  <div className="h-[1px] bg-border flex-1" />
                </div>

                <Link
                  href="/demo"
                  className="w-full h-11 min-h-[44px] border-2 border-ink bg-transparent hover:bg-ink/5 active:scale-[0.99] text-ink font-semibold text-[15px] rounded-lg flex items-center justify-center gap-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span>Demander une démo</span>
                </Link>

                <p className="text-center text-sm text-ink pt-2">
                  Vous avez déjà un compte ?{" "}
                  <Link
                    href="/login"
                    className="font-semibold underline underline-offset-4 hover:text-primary transition-colors"
                  >
                    Se connecter
                  </Link>
                </p>
              </form>
            )}

            {/* ETAPE 2 : PROFIL ENTREPRISE, REGIME FISCAL & BESOINS */}
            {step === 2 && (
              <form onSubmit={handleStep2Submit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="companyName" className="text-sm font-semibold text-ink">
                    Nom ou Raison sociale
                  </label>
                  <input
                    id="companyName"
                    type="text"
                    name="companyName"
                    value={formData.companyName}
                    onChange={handleInputChange}
                    placeholder="Ex: Bénin Logistique SARL"
                    className={`w-full h-12 px-4 text-base text-ink bg-background border ${
                      errors.companyName ? "border-2 border-error" : "border-border"
                    } rounded-lg outline-none transition-all placeholder:text-text-muted focus:border-ink focus:ring-2 focus:ring-primary/40`}
                  />
                  {errors.companyName && (
                    <p className="text-xs text-error">{errors.companyName}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="companyType" className="text-sm font-semibold text-ink">
                      Forme juridique (OHADA)
                    </label>
                    <select
                      id="companyType"
                      name="companyType"
                      value={formData.companyType}
                      onChange={handleInputChange}
                      className="w-full h-12 px-3 text-sm text-ink bg-background border border-border rounded-lg outline-none transition-all focus:border-ink focus:ring-2 focus:ring-primary/40 cursor-pointer"
                    >
                      {OHADA_COMPANY_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="companySector" className="text-sm font-semibold text-ink">
                      Secteur d&apos;activité
                    </label>
                    <select
                      id="companySector"
                      name="companySector"
                      value={formData.companySector}
                      onChange={handleInputChange}
                      className="w-full h-12 px-3 text-sm text-ink bg-background border border-border rounded-lg outline-none transition-all focus:border-ink focus:ring-2 focus:ring-primary/40 cursor-pointer"
                    >
                      {SECTORS_LIST.map((s) => (
                        <option key={s.key} value={s.key}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="taxRegime" className="text-sm font-semibold text-ink">
                    Régime fiscal (DGI Bénin)
                  </label>
                  <select
                    id="taxRegime"
                    name="taxRegime"
                    value={formData.taxRegime}
                    onChange={handleInputChange}
                    className="w-full h-12 px-3 text-sm text-ink bg-background border border-border rounded-lg outline-none transition-all focus:border-ink focus:ring-2 focus:ring-primary/40 cursor-pointer"
                  >
                    {TAX_REGIME_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-text-muted">
                    {TAX_REGIME_OPTIONS.find((o) => o.value === formData.taxRegime)?.description}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="ifu" className="text-sm font-semibold text-ink">
                      IFU (13 chiffres)
                    </label>
                    <input
                      id="ifu"
                      type="text"
                      name="ifu"
                      maxLength={13}
                      value={formData.ifu}
                      onChange={handleInputChange}
                      placeholder="Ex: 3201234567890"
                      className={`w-full h-12 px-4 text-base text-ink tabular-nums bg-background border ${
                        errors.ifu ? "border-2 border-error" : "border-border"
                      } rounded-lg outline-none transition-all placeholder:text-text-muted focus:border-ink focus:ring-2 focus:ring-primary/40`}
                    />
                    {errors.ifu && <p className="text-xs text-error">{errors.ifu}</p>}
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="rccm" className="text-sm font-semibold text-ink">
                      RCCM (Optionnel)
                    </label>
                    <input
                      id="rccm"
                      type="text"
                      name="rccm"
                      value={formData.rccm}
                      onChange={handleInputChange}
                      placeholder="Ex: RB/COT/24-B-123"
                      className="w-full h-12 px-4 text-base text-ink bg-background border border-border rounded-lg outline-none transition-all placeholder:text-text-muted focus:border-ink focus:ring-2 focus:ring-primary/40"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="teamSizeRange" className="text-sm font-semibold text-ink">
                      Taille de votre équipe
                    </label>
                    <select
                      id="teamSizeRange"
                      name="teamSizeRange"
                      value={formData.teamSizeRange}
                      onChange={handleInputChange}
                      className="w-full h-12 px-3 text-sm text-ink bg-background border border-border rounded-lg outline-none transition-all focus:border-ink focus:ring-2 focus:ring-primary/40 cursor-pointer"
                    >
                      {ONBOARDING_TEAM_SIZES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="primaryGoal" className="text-sm font-semibold text-ink">
                      Besoin principal
                    </label>
                    <select
                      id="primaryGoal"
                      name="primaryGoal"
                      value={formData.primaryGoal}
                      onChange={handleInputChange}
                      className="w-full h-12 px-3 text-sm text-ink bg-background border border-border rounded-lg outline-none transition-all focus:border-ink focus:ring-2 focus:ring-primary/40 cursor-pointer"
                    >
                      {ONBOARDING_PRIMARY_GOALS.map((g) => (
                        <option key={g.value} value={g.value}>
                          {g.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-col gap-3 pt-2">
                  <button
                    type="submit"
                    className="w-full h-11 min-h-[44px] bg-primary border-2 border-primary text-ink font-semibold text-[15px] rounded-lg hover:bg-primary-hover active:scale-[0.99] transition-all flex items-center justify-center gap-2 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink cursor-pointer"
                  >
                    <span>Choisir mon forfait</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="w-full h-11 min-h-[44px] border-2 border-ink bg-transparent hover:bg-ink/5 active:scale-[0.99] text-ink font-semibold text-[15px] rounded-lg flex items-center justify-center gap-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Retour à mes identifiants</span>
                  </button>
                </div>
              </form>
            )}

            {/* ETAPE 3 : CHOIX DU FORFAIT (GRATUIT OU ESSAI PRO 14 JOURS) */}
            {step === 3 && (
              <form onSubmit={handleStep3Submit} className="flex flex-col gap-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Carte Plan Gratuit */}
                  <button
                    type="button"
                    onClick={() => setFormData((p) => ({ ...p, selectedPlan: "gratuit" }))}
                    className={`text-left rounded-xl p-5 border-2 transition-all flex flex-col justify-between cursor-pointer bg-background ${
                      formData.selectedPlan === "gratuit"
                        ? "border-primary bg-primary/10"
                        : "border-border hover:border-ink/40"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-base font-bold text-ink">Plan Gratuit</span>
                        <span
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                            formData.selectedPlan === "gratuit"
                              ? "border-ink bg-primary"
                              : "border-border bg-background"
                          }`}
                        >
                          {formData.selectedPlan === "gratuit" && (
                            <Check className="w-3 h-3 text-ink stroke-[3]" />
                          )}
                        </span>
                      </div>
                      <p className="text-xl font-bold text-ink tabular-nums mb-3">
                        0 FCFA <span className="text-xs font-normal text-text-muted">/ mois</span>
                      </p>
                      <ul className="space-y-2 text-xs text-ink">
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-success-deep shrink-0 mt-0.5" />
                          <span>10 factures DGI e-MECeF / mois</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-success-deep shrink-0 mt-0.5" />
                          <span>Devis, clients et fournisseurs</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-success-deep shrink-0 mt-0.5" />
                          <span>10 scans OCR / mois + dépôt manuel illimité</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-success-deep shrink-0 mt-0.5" />
                          <span>1 utilisateur administrateur</span>
                        </li>
                      </ul>
                    </div>
                  </button>

                  {/* Carte Plan Pro Essai 14 jours */}
                  <button
                    type="button"
                    onClick={() => setFormData((p) => ({ ...p, selectedPlan: "pro" }))}
                    className={`text-left rounded-xl p-5 border-2 transition-all flex flex-col justify-between cursor-pointer bg-background ${
                      formData.selectedPlan === "pro"
                        ? "border-primary bg-primary/10"
                        : "border-border hover:border-ink/40"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-base font-bold text-ink">Plan Pro</span>
                        <span
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                            formData.selectedPlan === "pro"
                              ? "border-ink bg-primary"
                              : "border-border bg-background"
                          }`}
                        >
                          {formData.selectedPlan === "pro" && (
                            <Check className="w-3 h-3 text-ink stroke-[3]" />
                          )}
                        </span>
                      </div>
                      <span className="inline-block text-[11px] font-semibold text-ink bg-background-secondary border border-border rounded px-2 py-0.5 mb-2">
                        Essai gratuit 14 jours sans carte
                      </span>
                      <p className="text-xl font-bold text-ink tabular-nums mb-1">
                        {formData.billingFrequency === "yearly" ? "12 500 FCFA" : "15 000 FCFA"}{" "}
                        <span className="text-xs font-normal text-text-muted">/ mois</span>
                      </p>
                      <p className="text-[11px] text-text-muted mb-3">
                        Après 14 jours, bascule automatique vers Gratuit si non réglé.
                      </p>
                      <ul className="space-y-2 text-xs text-ink">
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-success-deep shrink-0 mt-0.5" />
                          <span>Factures certifiées DGI illimitées</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-success-deep shrink-0 mt-0.5" />
                          <span>Paie (jusqu&apos;à 10 salariés), TVA &amp; DSF</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-success-deep shrink-0 mt-0.5" />
                          <span>Rapprochement bancaire &amp; 150 OCR / mois</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-success-deep shrink-0 mt-0.5" />
                          <span>Jusqu&apos;à 5 collaborateurs</span>
                        </li>
                      </ul>
                    </div>
                  </button>
                </div>

                {formData.selectedPlan === "pro" && (
                  <div className="rounded-lg border border-border bg-background p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs font-medium text-ink">
                      Préférence après votre essai gratuit :
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setFormData((p) => ({ ...p, billingFrequency: "monthly" }))
                        }
                        className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          formData.billingFrequency === "monthly"
                            ? "border-ink bg-primary/20 text-ink"
                            : "border-border bg-background text-text-muted"
                        }`}
                      >
                        Mensuel (15 000 F)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFormData((p) => ({ ...p, billingFrequency: "yearly" }))
                        }
                        className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          formData.billingFrequency === "yearly"
                            ? "border-ink bg-primary/20 text-ink"
                            : "border-border bg-background text-text-muted"
                        }`}
                      >
                        Annuel (150 000 F)
                      </button>
                    </div>
                  </div>
                )}

                <div className="rounded-lg border border-border bg-background px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs text-text-muted">
                    <Building2 className="w-4 h-4 text-ink shrink-0" />
                    <span>Cabinet comptable ou grand groupe ?</span>
                  </div>
                  <Link
                    href="/demo"
                    className="text-xs font-semibold text-ink underline underline-offset-4 hover:text-primary shrink-0 min-h-[44px] inline-flex items-center"
                  >
                    Demander un devis
                  </Link>
                </div>

                <div className="flex flex-col gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 min-h-[44px] bg-primary border-2 border-primary text-ink font-semibold text-[15px] rounded-lg hover:bg-primary-hover active:scale-[0.99] transition-all flex items-center justify-center gap-2 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink disabled:opacity-60 cursor-pointer"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-ink" />
                        <span>Envoi du code en cours...</span>
                      </>
                    ) : (
                      <span>Recevoir mon code de vérification</span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    disabled={loading}
                    className="w-full h-11 min-h-[44px] border-2 border-ink bg-transparent hover:bg-ink/5 active:scale-[0.99] text-ink font-semibold text-[15px] rounded-lg flex items-center justify-center gap-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Retour aux informations entreprise</span>
                  </button>
                </div>
              </form>
            )}

            {/* ETAPE 4 : VERIFICATION OTP 6 CHIFFRES */}
            {step === 4 && (
              <form onSubmit={handleFinalSubmit} className="flex flex-col gap-5">
                <div className="rounded-lg border border-border bg-background p-4 flex items-start gap-3">
                  <Mail className="w-5 h-5 text-ink shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="text-xs text-text-muted leading-relaxed">
                    Un code confidentiel à 6 chiffres valable 10 minutes vient d&apos;être envoyé à{" "}
                    <strong className="text-ink">{formData.email.trim().toLowerCase()}</strong>. Vérifiez vos spams si nécessaire.
                  </p>
                </div>

                <div className="flex flex-col items-center gap-3 py-2">
                  <label htmlFor="signup-otp" className="text-sm font-semibold text-ink">
                    Code de vérification à 6 chiffres
                  </label>
                  <InputOTP
                    id="signup-otp"
                    maxLength={6}
                    inputMode="numeric"
                    value={otpCode}
                    onChange={(val) => setOtpCode(val.replace(/\D/g, "").slice(0, 6))}
                    autoFocus
                  >
                    <InputOTPGroup className="gap-2 sm:gap-2.5">
                      {[0, 1, 2, 3, 4, 5].map((idx) => (
                        <InputOTPSlot
                          key={idx}
                          index={idx}
                          className="h-12 w-11 sm:h-12 sm:w-12 rounded-lg border border-border bg-background text-ink text-lg font-bold tabular-nums first:rounded-lg last:rounded-lg"
                        />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                </div>

                <div className="flex items-center justify-between text-xs text-text-muted">
                  <span>Vous n&apos;avez rien reçu ?</span>
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={resendCooldown > 0 || loading}
                    className="font-semibold text-ink hover:underline disabled:opacity-50 cursor-pointer min-h-[44px] inline-flex items-center"
                  >
                    {resendCooldown > 0
                      ? `Renvoyer le code (${resendCooldown} s)`
                      : "Renvoyer le code"}
                  </button>
                </div>

                <div className="flex flex-col gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={loading || otpCode.length !== 6}
                    className="w-full h-11 min-h-[44px] bg-primary border-2 border-primary text-ink font-semibold text-[15px] rounded-lg hover:bg-primary-hover active:scale-[0.99] transition-all flex items-center justify-center gap-2 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink disabled:opacity-60 cursor-pointer"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-ink" />
                        <span>Validation et création...</span>
                      </>
                    ) : (
                      <span>Vérifier et créer mon compte</span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    disabled={loading}
                    className="w-full h-11 min-h-[44px] border-2 border-ink bg-transparent hover:bg-ink/5 active:scale-[0.99] text-ink font-semibold text-[15px] rounded-lg flex items-center justify-center gap-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Modifier mon adresse e-mail</span>
                  </button>
                </div>
              </form>
            )}

            <div className="mt-10 pt-6 border-t border-border/60 text-center">
              <p className="text-xs font-medium text-text-muted">
                © 2026 Ceilow · Confidentialité et mentions légales · Contact
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full flex items-center justify-center bg-background-secondary">
          <Loader2 className="w-6 h-6 animate-spin text-ink" />
        </div>
      }
    >
      <RegisterContent />
    </Suspense>
  );
}
