"use client";

import { useState, useRef, useEffect } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import {
  Building2,
  BookOpen,
  Users,
  Sliders,
  ShieldCheck,
  Plug,
  Shield,
  CreditCard,
  Crown,
  LogOut,
  Download,
  Plus,
  Save,
  Lock,
  Wallet,
  CheckCircle2,
  ShoppingCart,
  ScanLine,
  Loader2,
  Inbox,
  Eye,
  Search,
  ChevronDown,
  Check,
  LayoutGrid,
  KeyRound,
  FlaskConical,
  Receipt,
  Activity,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetcher } from "@/lib/fetcher";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { formatDateLong } from "@/lib/format";
import { signOut } from "next-auth/react";

import { MecefDiagnostic } from "@/components/settings/MecefDiagnostic";
import { PermissionsMatrix } from "@/components/settings/PermissionsMatrix";
import { ApiAccessPanel } from "@/components/features/api/ApiAccessPanel";
import { ApiKeysManager } from "@/components/features/api/ApiKeysManager";
import { ApiCallLogsTable } from "@/components/features/api/ApiCallLogsTable";
import { SandboxVisualTester } from "@/components/features/api/SandboxVisualTester";
import { WebhooksManager } from "@/components/features/api/WebhooksManager";
import { PartnerLinksManager } from "@/components/features/api/PartnerLinksManager";
import { SaasPaymentProofForm } from "@/components/features/billing/SaasPaymentProofForm";
import { usePlanCapabilities, BILLING_CAPABILITIES_QUERY_KEY } from "@/hooks/usePlanCapabilities";
import { getPaymentProofStatusLabel } from "@/constants/subscription-plans";
import { usePermissions } from "@/hooks/usePermissions";
import type { Module, Permission } from "@/lib/permissions";
import { InviteUserModal, ManageUserModal, UserRoleBadge } from "@/components/settings/UserModals";
import { UserAvatar } from "@/components/ui/user-avatar";

function getInitials(name?: string, email?: string): string {
  if (name && name.trim()) {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }
  if (email) {
    return email.slice(0, 2).toUpperCase();
  }
  return "U";
}

interface SettingSection {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  module: Module;
  level: Permission;
}

const allSections: SettingSection[] = [
  { id: "entreprise", label: "Entreprise", icon: Building2, module: "company_settings", level: "read" },
  { id: "plan", label: "Plan comptable", icon: BookOpen, module: "chart_of_accounts", level: "read" },
  { id: "users", label: "Utilisateurs & Rôles", icon: Users, module: "user_management", level: "read" },
  { id: "permissions", label: "Rôles et permissions", icon: Sliders, module: "user_management", level: "write" },
  { id: "mecef", label: "Certification e-MECeF", icon: ShieldCheck, module: "mecef_settings", level: "read" },
  { id: "integrations", label: "Intégrations", icon: Plug, module: "company_settings", level: "read" },
  { id: "security", label: "Sécurité & Audit", icon: Shield, module: "audit_log", level: "read" },
  { id: "billing", label: "Abonnement et facturation", icon: CreditCard, module: "subscription_billing", level: "read" },
];

export const Parametres = () => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const rawRequestedSec = searchParams.get("tab") || searchParams.get("sec") || "entreprise";
  const requestedSec = rawRequestedSec === "facturation" ? "billing" : rawRequestedSec;

  const { canRead, canWrite } = usePermissions();

  const { data: currentUser } = useQuery<any>({
    queryKey: ["auth-me"],
    queryFn: () => fetcher("/api/auth/me"),
  });

  const isOwnerOrAdmin = currentUser?.role === "owner" || currentUser?.role === "admin";

  const accessibleSections = allSections.filter((s) => {
    if (s.id === "integrations" || s.id === "mecef" || s.id === "billing") {
      return isOwnerOrAdmin;
    }
    return s.level === "write" ? canWrite(s.module) : canRead(s.module);
  });

  const sec = accessibleSections.some((s) => s.id === requestedSec)
    ? requestedSec
    : accessibleSections[0]?.id || "entreprise";

  const setSec = (s: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (s === "entreprise") params.delete("tab");
    else params.set("tab", s);
    router.push(`${pathname}?${params.toString()}`);
  };

  const handleSignOut = async () => {
    await signOut({ redirect: false });
    if (typeof window !== "undefined") {
      window.location.href = `${window.location.origin}/login`;
    }
  };

  return (
    <div className="flex flex-col w-full space-y-6">
      {/* En-tête de page */}
      <div className="flex flex-col gap-1 pb-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col">
            <h1 className="text-2xl font-bold text-ink tracking-tight font-sans">Configuration</h1>
            <p className="text-sm text-muted">Personnalisez votre espace Ceilow</p>
          </div>
        </div>
      </div>

      {/* Grille 2 Colonnes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Colonne Gauche : Navigation (lg:col-span-3) */}
        <div className="lg:col-span-3 flex flex-col gap-4">
          {/* Menu des 8 onglets : horizontal défilant sur mobile, vertical sur desktop */}
          <nav
            className="bg-background border border-border rounded p-1.5 flex flex-row lg:flex-col gap-1.5 overflow-x-auto lg:overflow-visible scrollbar-none shadow-xs"
            id="config-tabs-nav"
          >
            {accessibleSections.map((s) => {
              const isActive = sec === s.id;
              return (
                <button
                  key={s.id}
                  onClick={() => setSec(s.id)}
                  type="button"
                  className={cn(
                    "shrink-0 lg:shrink flex items-center gap-2.5 px-3 py-2.5 rounded text-xs transition-colors text-left cursor-pointer whitespace-nowrap",
                    "focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1",
                    isActive
                      ? "bg-primary text-ink font-bold shadow-xs"
                      : "text-muted hover:bg-background-secondary hover:text-ink font-medium"
                  )}
                >
                  <s.icon className={cn("h-4 w-4 shrink-0", isActive ? "text-ink" : "text-muted")} />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Carte Session Active */}
          <div className="bg-background border border-border rounded p-4 flex flex-col gap-3 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-muted tracking-wider uppercase font-semibold">Session active</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-background-secondary text-ink text-[11px] font-semibold border border-border">
                <Crown className="w-3 h-3 text-ink" />
                {currentUser?.role ? currentUser.role.toUpperCase() : "PROPRIÉTAIRE"}
              </span>
            </div>
            <div className="flex items-center gap-3 pt-1">
              <UserAvatar
                name={currentUser?.name}
                email={currentUser?.email}
                avatarUrl={currentUser?.avatar_url}
                size={40}
                square={false}
              />
              <div className="flex flex-col min-w-0">
                <span className="text-xs font-semibold text-ink truncate">{currentUser?.name || "Harry ALOHOUTADÉ"}</span>
                <span className="text-[11px] text-muted truncate">{currentUser?.email || "harry@bds.bj"}</span>
              </div>
            </div>
            <div className="pt-2 border-t border-border">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center justify-center gap-2 h-9 px-3 bg-background border border-error text-error-deep hover:bg-error/10 rounded text-xs font-semibold transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>Se déconnecter</span>
              </button>
            </div>
          </div>
        </div>

        {/* Colonne Droite : Contenu Principal des Onglets (lg:col-span-9) */}
        <div className="lg:col-span-9 bg-background border border-border rounded shadow-xs overflow-hidden">
          {sec === "entreprise" && <EntrepriseForm />}
          {sec === "plan" && <PlanComptable />}
          {sec === "users" && <UsersTable />}
          {sec === "permissions" && (
            <div className="p-6">
              <PermissionsMatrix />
            </div>
          )}
          {sec === "mecef" && (
            <div className="p-4 sm:p-6">
              <MecefDiagnostic canManage={isOwnerOrAdmin} />
            </div>
          )}
          {sec === "integrations" && <Integrations canManage={isOwnerOrAdmin} />}
          {sec === "security" && <Audit />}
          {sec === "billing" && <Billing />}
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// ONGLET 1 : ENTREPRISE
// =============================================================================
const EntrepriseForm = () => {
  const queryClient = useQueryClient();
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const {
    data: res,
    isLoading,
    error,
  } = useQuery<any>({
    queryKey: ["company"],
    queryFn: () => fetcher("/api/company"),
  });

  const company = res || {};

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      toast.error("Le fichier dépasse 2MB");
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = reader.result as string;
      try {
        const response = await fetch("/api/company", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ logo_url: base64 }),
        });
        const result = await response.json();
        if (result.success) {
          toast.success("Logo mis à jour");
          queryClient.invalidateQueries({ queryKey: ["company"] });
        } else {
          toast.error(result.error || "Erreur de mise à jour");
        }
      } catch {
        toast.error("Erreur réseau");
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = async () => {
    try {
      const response = await fetch("/api/company", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ logo_url: null }),
      });
      const result = await response.json();
      if (result.success) {
        toast.success("Logo supprimé");
        queryClient.invalidateQueries({ queryKey: ["company"] });
      } else {
        toast.error(result.error);
      }
    } catch {
      toast.error("Erreur réseau");
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSaving(true);
    const formData = new FormData(e.currentTarget);
    const data = Object.fromEntries(formData.entries());

    try {
      const resp = await fetch("/api/company", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(data),
      });
      const result = await resp.json();
      if (result.success) {
        toast.success("Paramètres enregistrés avec succès");
        setIsDirty(false);
        queryClient.invalidateQueries({ queryKey: ["company"] });
      } else {
        toast.error(result.error || "Erreur d'enregistrement");
      }
    } catch {
      toast.error("Erreur lors de l'enregistrement");
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="p-6 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (error || !company) {
    return <div className="text-error-deep text-center p-8">Erreur lors du chargement des données.</div>;
  }

  const initialLogo = company.name ? company.name.slice(0, 2).toUpperCase() : "BÉ";

  return (
    <div className="flex flex-col p-6 gap-6">
      <div>
        <h2 className="text-base font-semibold text-ink">Informations entreprise</h2>
        <p className="text-xs text-muted mt-0.5">Ces informations apparaissent sur vos documents comptables.</p>
      </div>

      {/* Bloc Logo */}
      <div className="flex items-center gap-4 pb-4 border-b border-border">
        <div className="w-14 h-14 bg-background-secondary border border-border rounded flex items-center justify-center text-base font-bold text-ink shrink-0 overflow-hidden">
          {company.logo_url ? (
            <img src={company.logo_url} alt="Logo entreprise" className="w-full h-full object-cover" />
          ) : (
            initialLogo
          )}
        </div>
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleLogoUpload}
              accept="image/png,image/jpeg,image/svg+xml"
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-8 px-3 bg-background border border-border text-ink hover:bg-background-secondary rounded text-xs font-semibold transition-colors cursor-pointer"
            >
              Changer le logo
            </button>
            <button
              type="button"
              onClick={handleRemoveLogo}
              className="h-8 px-2.5 text-muted hover:text-error-deep rounded text-xs transition-colors cursor-pointer"
            >
              Supprimer
            </button>
          </div>
          <span className="text-[13px] text-[#4D4634] not-italic">PNG, JPG ou SVG · Max 2MB</span>
        </div>
      </div>

      {/* Formulaire Entreprise */}
      <form
        ref={formRef}
        onInput={() => setIsDirty(true)}
        className="flex flex-col gap-4"
        onSubmit={handleSubmit}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-ink font-semibold">Raison sociale *</label>
            <input
              name="name"
              defaultValue={company.name || "BÉNIN DIGITAL SERVICES SARL"}
              onChange={() => setIsDirty(true)}
              className="h-[44px] px-3 bg-background border border-[#D8D5D0] rounded text-xs text-ink focus:outline-none focus:border-2 focus:border-ink focus:ring-0 transition-colors"
              type="text"
              required
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-ink font-semibold">IFU / N° Fiscal Bénin</label>
            <div className="relative">
              <input
                className="w-full h-[44px] pl-3 pr-9 bg-background-secondary border border-[#D8D5D0] rounded font-mono text-xs text-ink cursor-not-allowed select-all"
                readOnly
                type="text"
                value={company.ifu || "3202687290155"}
              />
              <Lock className="absolute right-3 top-1/2 -translate-y-1/2 text-muted h-4 w-4" />
            </div>
            <span className="text-[13px] text-[#4D4634] not-italic">Identifiant fiscal non modifiable</span>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-ink font-semibold">Email professionnel</label>
            <input
              name="email"
              defaultValue={company.email || "harry@bds.bj"}
              onChange={() => setIsDirty(true)}
              className="h-[44px] px-3 bg-background border border-[#D8D5D0] rounded text-xs text-ink focus:outline-none focus:border-2 focus:border-ink focus:ring-0 transition-colors"
              type="email"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-ink font-semibold">Téléphone</label>
            <input
              name="phone"
              defaultValue={company.phone || "+229 01 64 20 20 20"}
              onChange={() => setIsDirty(true)}
              placeholder="+229 01 XX XX XX XX"
              className="h-[44px] px-3 bg-background border border-[#D8D5D0] rounded text-xs text-ink focus:outline-none focus:border-2 focus:border-ink focus:ring-0 transition-colors"
              type="tel"
            />
          </div>

          <div className="flex flex-col gap-1.5 md:col-span-2">
            <label className="text-xs text-ink font-semibold">Adresse siège</label>
            <input
              name="address"
              defaultValue={company.address || "Lot 1245, Quartier Fidjrossè, Cotonou"}
              onChange={() => setIsDirty(true)}
              className="h-[44px] px-3 bg-background border border-[#D8D5D0] rounded text-xs text-ink focus:outline-none focus:border-2 focus:border-ink focus:ring-0 transition-colors"
              type="text"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-ink font-semibold">Ville</label>
            <input
              name="city"
              defaultValue={company.city || "Cotonou"}
              onChange={() => setIsDirty(true)}
              className="h-[44px] px-3 bg-background border border-[#D8D5D0] rounded text-xs text-ink focus:outline-none focus:border-2 focus:border-ink focus:ring-0 transition-colors"
              type="text"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-ink font-semibold">Secteur d'activité</label>
            <select
              name="sector"
              defaultValue={company.sector || "tech"}
              onChange={() => setIsDirty(true)}
              className="h-[44px] px-3 bg-background border border-[#D8D5D0] rounded text-xs text-ink focus:outline-none focus:border-2 focus:border-ink focus:ring-0 transition-colors cursor-pointer"
            >
              <option value="tech">Technologies & Numérique</option>
              <option value="commerce_general">Négoce et commerce général</option>
              <option value="services">Services professionnels & Conseil</option>
              <option value="btp">BTP & Construction</option>
              <option value="restauration">Hôtellerie & Restauration</option>
              <option value="sante">Santé & Pharmacie</option>
              <option value="agriculture">Agriculture & Élevage</option>
              <option value="autre">Autre</option>
            </select>
          </div>
        </div>

        {/* Encart Trésorerie & Soldes */}
        <div className="mt-2 p-4 bg-background-secondary border border-border rounded flex flex-col gap-3">
          <div className="flex items-center gap-2 text-ink">
            <Wallet className="h-4 w-4" />
            <span className="text-xs font-semibold uppercase tracking-wider">Trésorerie & Soldes</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div className="flex flex-col gap-1">
              <label className="text-xs text-ink font-semibold">Solde de trésorerie initial (FCFA)</label>
              <input
                name="initial_treasury_balance"
                type="number"
                step="0.01"
                defaultValue={company.initial_treasury_balance ?? 0}
                onChange={() => setIsDirty(true)}
                className="h-[44px] px-3 bg-background border border-border rounded font-mono text-xs text-ink focus:outline-none focus:border-2 focus:border-ink focus:ring-0 tabular-nums"
              />
            </div>
            <p className="text-[13px] text-text-muted not-italic self-end pb-1.5">
              Ce montant sera ajouté au solde calculé de vos comptes de classe 5 (Trésorerie & Banques).
            </p>
          </div>
        </div>

        {/* Pied de formulaire */}
        <div className="pt-4 border-t border-border flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => {
              formRef.current?.reset();
              setIsDirty(false);
            }}
            className="h-10 px-4 bg-background border border-border rounded text-xs text-ink hover:bg-background-secondary transition-colors cursor-pointer"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={!isDirty || isSaving}
            className={cn(
              "h-10 px-5 rounded text-xs font-semibold flex items-center gap-2 transition-colors",
              isDirty && !isSaving
                ? "bg-primary text-ink hover:bg-[#F0CB3A] cursor-pointer"
                : "bg-[#E5E2DC] text-[#8A857D] border border-[#D8D5D0] cursor-not-allowed"
            )}
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Enregistrer les modifications</span>
          </button>
        </div>
      </form>
    </div>
  );
};

// =============================================================================
// ONGLET 2 : PLAN COMPTABLE SYSCOHADA
// =============================================================================
const CLASS_FILTER_OPTIONS = [
  { value: "all", label: "Toutes les classes (1 à 8)" },
  { value: "1", label: "Classe 1 - Capitaux propres & Ressources durables" },
  { value: "2", label: "Classe 2 - Actif immobilisé" },
  { value: "3", label: "Classe 3 - Stocks et en-cours" },
  { value: "4", label: "Classe 4 - Comptes de tiers" },
  { value: "5", label: "Classe 5 - Comptes de trésorerie" },
  { value: "6", label: "Classe 6 - Charges des activités ordinaires" },
  { value: "7", label: "Classe 7 - Produits des activités ordinaires" },
  { value: "8", label: "Classe 8 - Autres charges et produits (HAO)" },
];

const PlanComptable = () => {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedClass, setSelectedClass] = useState("all");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isAddAccountOpen, setIsAddAccountOpen] = useState(false);
  const [newAccountCode, setNewAccountCode] = useState("");
  const [newAccountName, setNewAccountName] = useState("");
  const [newAccountType, setNewAccountType] = useState<"asset" | "liability" | "equity" | "revenue" | "expense">("expense");
  const [newAccountParent, setNewAccountParent] = useState("");
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [accountFormError, setAccountFormError] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccountFormError(null);
    const code = newAccountCode.trim();
    const name = newAccountName.trim();
    if (code.length < 3) {
      setAccountFormError("Le code compte doit contenir au moins 3 chiffres.");
      return;
    }
    if (!name) {
      setAccountFormError("Saisissez un intitulé de compte.");
      return;
    }

    setCreatingAccount(true);
    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          code,
          name,
          type: newAccountType,
          parent_code: newAccountParent.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (res.status === 401 || res.status === 403) {
        window.location.href = "/login";
        return;
      }
      if (!res.ok || !json?.success) {
        const msg = json?.error || `Erreur lors de la création (HTTP ${res.status})`;
        setAccountFormError(msg);
        toast.error(msg);
        return;
      }

      toast.success(`Compte ${code} ajouté au plan comptable.`);
      setNewAccountCode("");
      setNewAccountName("");
      setNewAccountParent("");
      setAccountFormError(null);
      setIsAddAccountOpen(false);
      queryClient.invalidateQueries({ queryKey: ["accounts"] });
    } catch {
      const msg = "Erreur réseau lors de l'ajout du compte.";
      setAccountFormError(msg);
      toast.error(msg);
    } finally {
      setCreatingAccount(false);
    }
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const { data: res, isLoading } = useQuery<any>({
    queryKey: ["accounts"],
    queryFn: () => fetcher("/api/accounts?limit=500"),
  });

  const apiAccounts = res || [];

  // Plan comptable complet SYSCOHADA révisé (Classes 1 à 8)
  const defaultAccounts = [
    // CLASSE 1 : COMPTES DE RESSOURCES DURABLES
    { code: "10", label: "Capital", type: "Equity", statut: "ACTIF", isClass: true },
    { code: "101", label: "Capital social", type: "Equity", statut: "ACTIF" },
    { code: "102", label: "Capital par dotation", type: "Equity", statut: "ACTIF" },
    { code: "103", label: "Capital personnel", type: "Equity", statut: "ACTIF" },
    { code: "104", label: "Compte de l'exploitant", type: "Equity", statut: "ACTIF" },
    { code: "11", label: "Réserves", type: "Equity", statut: "ACTIF", isClass: true },
    { code: "111", label: "Réserve légale", type: "Equity", statut: "ACTIF" },
    { code: "112", label: "Réserves statutaires ou contractuelles", type: "Equity", statut: "ACTIF" },
    { code: "113", label: "Réserves réglementées", type: "Equity", statut: "ACTIF" },
    { code: "118", label: "Autres réserves", type: "Equity", statut: "ACTIF" },
    { code: "12", label: "Report à nouveau", type: "Equity", statut: "ACTIF", isClass: true },
    { code: "121", label: "Report à nouveau créditeur (solde créditeur)", type: "Equity", statut: "ACTIF" },
    { code: "129", label: "Report à nouveau débiteur (solde débiteur)", type: "Equity", statut: "ACTIF" },
    { code: "13", label: "Résultat net de l'exercice", type: "Equity", statut: "ACTIF", isClass: true },
    { code: "131", label: "Résultat net : Bénéfice", type: "Equity", statut: "ACTIF" },
    { code: "139", label: "Résultat net : Perte", type: "Equity", statut: "ACTIF" },
    { code: "14", label: "Subventions d'investissement", type: "Equity", statut: "ACTIF", isClass: true },
    { code: "16", label: "Emprunts et dettes assimilées", type: "Liability", statut: "ACTIF", isClass: true },
    { code: "161", label: "Emprunts obligataires", type: "Liability", statut: "ACTIF" },
    { code: "162", label: "Emprunts auprès des établissements de crédit", type: "Liability", statut: "ACTIF" },
    { code: "17", label: "Dettes de crédit-bail et assimilés", type: "Liability", statut: "ACTIF", isClass: true },
    { code: "19", label: "Provisions financières pour risques et charges", type: "Liability", statut: "ACTIF", isClass: true },

    // CLASSE 2 : COMPTES D'ACTIF IMMOBILISÉ
    { code: "20", label: "Charges immobilisées", type: "Asset", statut: "ACTIF", isClass: true },
    { code: "201", label: "Frais d'établissement", type: "Asset", statut: "ACTIF" },
    { code: "21", label: "Immobilisations incorporelles", type: "Asset", statut: "ACTIF", isClass: true },
    { code: "211", label: "Frais de développement", type: "Asset", statut: "ACTIF" },
    { code: "212", label: "Brevets, licences, concessions et droits similaires", type: "Asset", statut: "ACTIF" },
    { code: "213", label: "Logiciels et sites internet", type: "Asset", statut: "ACTIF" },
    { code: "214", label: "Marques et fonds de commerce", type: "Asset", statut: "ACTIF" },
    { code: "22", label: "Terrains", type: "Asset", statut: "ACTIF", isClass: true },
    { code: "221", label: "Terrains agricoles et forestiers", type: "Asset", statut: "ACTIF" },
    { code: "222", label: "Terrains nus", type: "Asset", statut: "ACTIF" },
    { code: "223", label: "Terrains bâtis", type: "Asset", statut: "ACTIF" },
    { code: "23", label: "Bâtiments et installations techniques", type: "Asset", statut: "ACTIF", isClass: true },
    { code: "231", label: "Bâtiments industriels et commerciaux", type: "Asset", statut: "ACTIF" },
    { code: "232", label: "Installations techniques et agencements", type: "Asset", statut: "ACTIF" },
    { code: "24", label: "Matériel, mobilier et équipements", type: "Asset", statut: "ACTIF", isClass: true },
    { code: "241", label: "Matériel et outillage industriel", type: "Asset", statut: "ACTIF" },
    { code: "244", label: "Matériel de transport", type: "Asset", statut: "ACTIF" },
    { code: "245", label: "Matériel de bureau et matériel informatique", type: "Asset", statut: "ACTIF" },
    { code: "246", label: "Mobilier de bureau", type: "Asset", statut: "ACTIF" },
    { code: "25", label: "Avances et acomptes versés sur immobilisations", type: "Asset", statut: "ACTIF", isClass: true },
    { code: "27", label: "Autres immobilisations financières", type: "Asset", statut: "ACTIF", isClass: true },
    { code: "271", label: "Prêts et créances financières", type: "Asset", statut: "ACTIF" },
    { code: "275", label: "Dépôts et cautionnements versés", type: "Asset", statut: "ACTIF" },
    { code: "28", label: "Amortissements des immobilisations", type: "Asset", statut: "ACTIF", isClass: true },
    { code: "281", label: "Amortissements des immobilisations incorporelles", type: "Asset", statut: "ACTIF" },
    { code: "283", label: "Amortissements des bâtiments et installations", type: "Asset", statut: "ACTIF" },
    { code: "284", label: "Amortissements du matériel et mobilier", type: "Asset", statut: "ACTIF" },
    { code: "29", label: "Provisions pour dépréciation des immobilisations", type: "Asset", statut: "ACTIF", isClass: true },

    // CLASSE 3 : COMPTES DE STOCKS
    { code: "31", label: "Marchandises", type: "Asset", statut: "ACTIF", isClass: true },
    { code: "311", label: "Marchandises A", type: "Asset", statut: "ACTIF" },
    { code: "312", label: "Marchandises B", type: "Asset", statut: "ACTIF" },
    { code: "32", label: "Matières premières et fournitures liées", type: "Asset", statut: "ACTIF", isClass: true },
    { code: "321", label: "Matières premières A", type: "Asset", statut: "ACTIF" },
    { code: "33", label: "Autres approvisionnements", type: "Asset", statut: "ACTIF", isClass: true },
    { code: "335", label: "Fournitures de bureau et consommables", type: "Asset", statut: "ACTIF" },
    { code: "34", label: "Produits en cours", type: "Asset", statut: "ACTIF", isClass: true },
    { code: "35", label: "Services en cours", type: "Asset", statut: "ACTIF", isClass: true },
    { code: "36", label: "Produits finis", type: "Asset", statut: "ACTIF", isClass: true },
    { code: "37", label: "Produits intermédiaires et résiduels", type: "Asset", statut: "ACTIF", isClass: true },
    { code: "38", label: "Stocks en cours de route et en dépôt", type: "Asset", statut: "ACTIF", isClass: true },
    { code: "39", label: "Dépréciations des stocks", type: "Asset", statut: "ACTIF", isClass: true },

    // CLASSE 4 : COMPTES DE TIERS
    { code: "40", label: "Fournisseurs et comptes rattachés", type: "Liability", statut: "ACTIF", isClass: true },
    { code: "401", label: "Fournisseurs, dettes en compte", type: "Liability", statut: "ACTIF" },
    { code: "402", label: "Fournisseurs, effets à payer", type: "Liability", statut: "ACTIF" },
    { code: "408", label: "Fournisseurs, factures non parvenues", type: "Liability", statut: "ACTIF" },
    { code: "409", label: "Fournisseurs débiteurs (avances et acomptes)", type: "Asset", statut: "ACTIF" },
    { code: "41", label: "Clients et comptes rattachés", type: "Asset", statut: "ACTIF", isClass: true },
    { code: "411", label: "Clients", type: "Asset", statut: "ACTIF" },
    { code: "412", label: "Clients, effets à recevoir", type: "Asset", statut: "ACTIF" },
    { code: "416", label: "Créances clients litigieuses ou douteuses", type: "Asset", statut: "ACTIF" },
    { code: "418", label: "Clients, factures à établir", type: "Asset", statut: "ACTIF" },
    { code: "419", label: "Clients créditeurs (avances reçues)", type: "Liability", statut: "ACTIF" },
    { code: "42", label: "Personnel", type: "Liability", statut: "ACTIF", isClass: true },
    { code: "421", label: "Personnel, rémunérations dues", type: "Liability", statut: "ACTIF" },
    { code: "422", label: "Comités d'entreprise et œuvres sociales", type: "Liability", statut: "ACTIF" },
    { code: "425", label: "Personnel, avances et acomptes accordés", type: "Asset", statut: "ACTIF" },
    { code: "428", label: "Personnel, charges à payer et congés payés", type: "Liability", statut: "ACTIF" },
    { code: "43", label: "Organismes sociaux", type: "Liability", statut: "ACTIF", isClass: true },
    { code: "431", label: "Sécurité sociale (CNSS Bénin)", type: "Liability", statut: "ACTIF" },
    { code: "432", label: "Caisses de retraite complémentaire", type: "Liability", statut: "ACTIF" },
    { code: "438", label: "Organismes sociaux, charges à payer", type: "Liability", statut: "ACTIF" },
    { code: "44", label: "État et collectivités publiques", type: "Liability", statut: "ACTIF", isClass: true },
    { code: "441", label: "État, impôt sur les bénéfices (IS/IBA)", type: "Liability", statut: "ACTIF" },
    { code: "442", label: "État, impôts et taxes recouvrables sur tiers", type: "Liability", statut: "ACTIF" },
    { code: "443", label: "État, TVA facturée (collectée)", type: "Liability", statut: "ACTIF" },
    { code: "4431", label: "TVA facturée sur ventes de biens", type: "Liability", statut: "ACTIF" },
    { code: "4432", label: "TVA facturée sur prestations de services", type: "Liability", statut: "ACTIF" },
    { code: "444", label: "État, TVA due ou crédit de TVA", type: "Liability", statut: "ACTIF" },
    { code: "4441", label: "État, TVA due à reverser", type: "Liability", statut: "ACTIF" },
    { code: "4449", label: "État, crédit de TVA à reporter", type: "Asset", statut: "ACTIF" },
    { code: "445", label: "État, TVA récupérable (déductible)", type: "Asset", statut: "ACTIF" },
    { code: "4451", label: "TVA récupérable sur immobilisations", type: "Asset", statut: "ACTIF" },
    { code: "4452", label: "TVA récupérable sur achats de marchandises", type: "Asset", statut: "ACTIF" },
    { code: "4454", label: "TVA récupérable sur services extérieurs", type: "Asset", statut: "ACTIF" },
    { code: "446", label: "État, autres impôts et taxes", type: "Liability", statut: "ACTIF" },
    { code: "447", label: "État, impôts retenus à la source (IPTS, AIR, RAS)", type: "Liability", statut: "ACTIF" },
    { code: "4471", label: "AIR (Acompte sur Impôt assis sur les Revenus)", type: "Liability", statut: "ACTIF" },
    { code: "4472", label: "RAS (Retenue À la Source sur prestataires)", type: "Liability", statut: "ACTIF" },
    { code: "4473", label: "IPTS retenu sur salaires", type: "Liability", statut: "ACTIF" },
    { code: "448", label: "État, charges à payer (VPS, taxe d'apprentissage)", type: "Liability", statut: "ACTIF" },
    { code: "47", label: "Débiteurs et créditeurs divers", type: "Liability", statut: "ACTIF", isClass: true },
    { code: "471", label: "Comptes d'attente à régulariser", type: "Liability", statut: "ACTIF" },
    { code: "48", label: "Créances et dettes hors activités ordinaires (HAO)", type: "Liability", statut: "ACTIF", isClass: true },
    { code: "49", label: "Dépréciations des comptes de tiers", type: "Asset", statut: "ACTIF", isClass: true },

    // CLASSE 5 : COMPTES DE TRÉSORERIE
    { code: "51", label: "Valeurs à encaisser", type: "Asset", statut: "ACTIF", isClass: true },
    { code: "511", label: "Effets à encaisser", type: "Asset", statut: "ACTIF" },
    { code: "512", label: "Chèques à encaisser", type: "Asset", statut: "ACTIF" },
    { code: "52", label: "Banques", type: "Asset", statut: "ACTIF", isClass: true },
    { code: "521", label: "Banques locales en monnaie nationale (FCFA)", type: "Asset", statut: "ACTIF" },
    { code: "522", label: "Banques en devises", type: "Asset", statut: "ACTIF" },
    { code: "53", label: "Établissements financiers et assimilés", type: "Asset", statut: "ACTIF", isClass: true },
    { code: "531", label: "Chèques postaux", type: "Asset", statut: "ACTIF" },
    { code: "54", label: "Instruments de trésorerie", type: "Asset", statut: "ACTIF", isClass: true },
    { code: "56", label: "Banques, crédits de trésorerie et découverts", type: "Liability", statut: "ACTIF", isClass: true },
    { code: "57", label: "Caisses", type: "Asset", statut: "ACTIF", isClass: true },
    { code: "571", label: "Caisse siège social", type: "Asset", statut: "ACTIF" },
    { code: "572", label: "Caisse succursale / secondaire", type: "Asset", statut: "ACTIF" },
    { code: "58", label: "Virements internes", type: "Asset", statut: "ACTIF", isClass: true },
    { code: "581", label: "Virements de fonds", type: "Asset", statut: "ACTIF" },
    { code: "585", label: "Mobile Money (MTN MoMo, Moov Money, Celtiis)", type: "Asset", statut: "ACTIF" },
    { code: "59", label: "Dépréciations des comptes de trésorerie", type: "Asset", statut: "ACTIF", isClass: true },

    // CLASSE 6 : COMPTES DE CHARGES
    { code: "60", label: "Achats et variations de stocks", type: "Expense", statut: "ACTIF", isClass: true },
    { code: "601", label: "Achats de marchandises", type: "Expense", statut: "ACTIF" },
    { code: "602", label: "Achats de matières premières et fournitures", type: "Expense", statut: "ACTIF" },
    { code: "603", label: "Variations des stocks de biens achetés", type: "Expense", statut: "ACTIF" },
    { code: "6031", label: "Variation des stocks de marchandises", type: "Expense", statut: "ACTIF" },
    { code: "604", label: "Achats stockés de matières et fournitures", type: "Expense", statut: "ACTIF" },
    { code: "605", label: "Autres achats (eau, électricité, carburant)", type: "Expense", statut: "ACTIF" },
    { code: "61", label: "Transports", type: "Expense", statut: "ACTIF", isClass: true },
    { code: "611", label: "Transports sur achats", type: "Expense", statut: "ACTIF" },
    { code: "612", label: "Transports sur ventes", type: "Expense", statut: "ACTIF" },
    { code: "62", label: "Services extérieurs A", type: "Expense", statut: "ACTIF", isClass: true },
    { code: "621", label: "Sous-traitance générale", type: "Expense", statut: "ACTIF" },
    { code: "622", label: "Locations et charges locatives", type: "Expense", statut: "ACTIF" },
    { code: "624", label: "Entretien, réparations et maintenance", type: "Expense", statut: "ACTIF" },
    { code: "625", label: "Primes d'assurance", type: "Expense", statut: "ACTIF" },
    { code: "63", label: "Services extérieurs B", type: "Expense", statut: "ACTIF", isClass: true },
    { code: "631", label: "Frais bancaires et commissions", type: "Expense", statut: "ACTIF" },
    { code: "632", label: "Rémunérations d'intermédiaires et honoraires", type: "Expense", statut: "ACTIF" },
    { code: "633", label: "Frais de formation du personnel", type: "Expense", statut: "ACTIF" },
    { code: "634", label: "Publicité, publications et relations publiques", type: "Expense", statut: "ACTIF" },
    { code: "635", label: "Frais de télécommunications et internet", type: "Expense", statut: "ACTIF" },
    { code: "637", label: "Déplacements, missions et réceptions", type: "Expense", statut: "ACTIF" },
    { code: "64", label: "Impôts et taxes", type: "Expense", statut: "ACTIF", isClass: true },
    { code: "641", label: "Impôts et taxes directs (Patente, taxes foncières)", type: "Expense", statut: "ACTIF" },
    { code: "645", label: "Impôts et taxes indirects", type: "Expense", statut: "ACTIF" },
    { code: "646", label: "Droits d'enregistrement et de timbre", type: "Expense", statut: "ACTIF" },
    { code: "65", label: "Autres charges", type: "Expense", statut: "ACTIF", isClass: true },
    { code: "651", label: "Pertes sur créances clients irrécouvrables", type: "Expense", statut: "ACTIF" },
    { code: "66", label: "Charges de personnel", type: "Expense", statut: "ACTIF", isClass: true },
    { code: "661", label: "Rémunérations directes versées au personnel", type: "Expense", statut: "ACTIF" },
    { code: "664", label: "Charges sociales patronales (CNSS 15.4%, VPS 4%)", type: "Expense", statut: "ACTIF" },
    { code: "67", label: "Frais financiers et charges assimilées", type: "Expense", statut: "ACTIF", isClass: true },
    { code: "671", label: "Intérêts des emprunts et dettes financières", type: "Expense", statut: "ACTIF" },
    { code: "676", label: "Pertes de change", type: "Expense", statut: "ACTIF" },
    { code: "68", label: "Dotations aux amortissements et provisions", type: "Expense", statut: "ACTIF", isClass: true },
    { code: "681", label: "Dotations aux amortissements d'exploitation", type: "Expense", statut: "ACTIF" },
    { code: "69", label: "Dotations aux provisions et dépréciations HAO", type: "Expense", statut: "ACTIF", isClass: true },

    // CLASSE 7 : COMPTES DE PRODUITS
    { code: "70", label: "Ventes", type: "Revenue", statut: "ACTIF", isClass: true },
    { code: "701", label: "Ventes de marchandises", type: "Revenue", statut: "ACTIF" },
    { code: "702", label: "Ventes de produits finis", type: "Revenue", statut: "ACTIF" },
    { code: "706", label: "Services vendus (Prestations de services)", type: "Revenue", statut: "ACTIF" },
    { code: "707", label: "Produits accessoires (ports, commissions)", type: "Revenue", statut: "ACTIF" },
    { code: "71", label: "Subventions d'exploitation", type: "Revenue", statut: "ACTIF", isClass: true },
    { code: "72", label: "Production immobilisée", type: "Revenue", statut: "ACTIF", isClass: true },
    { code: "73", label: "Variations de stocks de biens et services produits", type: "Revenue", statut: "ACTIF", isClass: true },
    { code: "75", label: "Autres produits", type: "Revenue", statut: "ACTIF", isClass: true },
    { code: "758", label: "Produits divers d'exploitation", type: "Revenue", statut: "ACTIF" },
    { code: "77", label: "Revenus financiers et produits assimilés", type: "Revenue", statut: "ACTIF", isClass: true },
    { code: "771", label: "Intérêts de prêts et créances diverses", type: "Revenue", statut: "ACTIF" },
    { code: "776", label: "Gains de change", type: "Revenue", statut: "ACTIF" },
    { code: "78", label: "Reprises d'amortissements et provisions", type: "Revenue", statut: "ACTIF", isClass: true },
    { code: "79", label: "Reprises de provisions et dépréciations HAO", type: "Revenue", statut: "ACTIF", isClass: true },

    // CLASSE 8 : COMPTES DES AUTRES CHARGES ET PRODUITS (HAO)
    { code: "81", label: "Valeurs comptables des cessions d'immobilisations", type: "Expense", statut: "ACTIF", isClass: true },
    { code: "82", label: "Produits des cessions d'immobilisations", type: "Revenue", statut: "ACTIF", isClass: true },
    { code: "83", label: "Charges HAO (Hors Activités Ordinaires)", type: "Expense", statut: "ACTIF", isClass: true },
    { code: "831", label: "Charges HAO constatées (dons, pénalités)", type: "Expense", statut: "ACTIF" },
    { code: "84", label: "Produits HAO", type: "Revenue", statut: "ACTIF", isClass: true },
    { code: "841", label: "Produits HAO constatés", type: "Revenue", statut: "ACTIF" },
    { code: "85", label: "Dotations HAO", type: "Expense", statut: "ACTIF", isClass: true },
    { code: "86", label: "Reprises HAO", type: "Revenue", statut: "ACTIF", isClass: true },
    { code: "87", label: "Participations des travailleurs", type: "Expense", statut: "ACTIF", isClass: true },
    { code: "88", label: "Subventions d'équilibre", type: "Revenue", statut: "ACTIF", isClass: true },
    { code: "89", label: "Impôts sur le résultat (IS / TPS)", type: "Expense", statut: "ACTIF", isClass: true },
    { code: "891", label: "Impôt sur les sociétés (IS)", type: "Expense", statut: "ACTIF" },
    { code: "892", label: "Taxe Professionnelle Synthétique (TPS)", type: "Expense", statut: "ACTIF" },
  ];

  // Fusion transparente du plan SYSCOHADA et des comptes personnalisés de l'entreprise
  const accountsMap = new Map<string, any>();
  defaultAccounts.forEach((acc) => accountsMap.set(acc.code, acc));
  if (Array.isArray(apiAccounts) && apiAccounts.length > 0) {
    apiAccounts.forEach((a: any) => {
      accountsMap.set(a.code, {
        code: a.code,
        label: a.name || a.label,
        type: a.type || "Asset",
        statut: a.is_active ? "ACTIF" : "INACTIF",
        isClass: a.code.length <= 2,
      });
    });
  }
  const accountsList = Array.from(accountsMap.values()).sort((a, b) =>
    a.code.localeCompare(b.code, undefined, { numeric: true })
  );

  const filteredAccounts = accountsList.filter((a) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery = !q || a.code.toLowerCase().includes(q) || a.label.toLowerCase().includes(q);
    const matchesClass = selectedClass === "all" || a.code.startsWith(selectedClass);
    return matchesQuery && matchesClass;
  });

  const handleExportCSV = () => {
    const csvContent =
      "data:text/csv;charset=utf-8,Code;Libellé;Type;Statut\n" +
      filteredAccounts.map((a) => `${a.code};${a.label};${a.type};${a.statut}`).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "plan_comptable_syscohada.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Plan comptable exporté en CSV");
  };

  return (
    <div className="flex flex-col p-6 gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-border gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Plan comptable SYSCOHADA</h2>
          <p className="text-xs text-muted mt-0.5">Configuration de vos comptes de classe 1 à 8.</p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleExportCSV}
            className="h-9 px-3 bg-background border border-border rounded text-xs text-ink hover:bg-background-secondary transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="h-4 w-4 text-muted" />
            <span>Exporter CSV</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAccountFormError(null);
              setIsAddAccountOpen(true);
            }}
            className="h-9 px-3 bg-primary text-ink rounded text-xs font-semibold flex items-center gap-1.5 hover:bg-primary/90 transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Ajouter un compte</span>
          </button>
        </div>
      </div>

      {/* Barre de recherche et filtre classe */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher un compte..."
            className="w-full h-10 pl-9 pr-3 bg-background border border-[#D8D5D0] rounded text-xs text-ink focus:outline-none focus:border-2 focus:border-ink"
          />
        </div>
        {/* Filtre Classe avec taille limitée et défilement */}
        <div className="relative w-full sm:w-72" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setIsDropdownOpen((prev) => !prev)}
            className="w-full h-10 px-3 bg-background border border-[#D8D5D0] rounded text-xs text-ink flex items-center justify-between gap-2 focus:outline-none focus:border-2 focus:border-ink cursor-pointer transition-colors"
          >
            <span className="truncate">
              {CLASS_FILTER_OPTIONS.find((o) => o.value === selectedClass)?.label || "Toutes les classes (1 à 8)"}
            </span>
            <ChevronDown
              className={cn(
                "h-4 w-4 text-muted shrink-0 transition-transform duration-200",
                isDropdownOpen && "rotate-180"
              )}
            />
          </button>

          {isDropdownOpen && (
            <div className="absolute right-0 top-full mt-1 w-full bg-background border border-border rounded shadow-lg z-30 max-h-56 overflow-y-auto scrollbar-thin py-1">
              {CLASS_FILTER_OPTIONS.map((opt) => {
                const isSelected = selectedClass === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setSelectedClass(opt.value);
                      setIsDropdownOpen(false);
                    }}
                    className={cn(
                      "w-full px-3 py-2 text-xs text-left flex items-center justify-between gap-2 transition-colors cursor-pointer",
                      isSelected
                        ? "bg-primary/15 font-semibold text-ink"
                        : "text-ink hover:bg-background-secondary"
                    )}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && <Check className="h-3.5 w-3.5 text-ink shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Tableau */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-border h-9 text-[11px] text-muted uppercase tracking-wider font-semibold">
              <th className="py-2 px-4 w-32">CODE</th>
              <th className="py-2 px-4">LIBELLÉ</th>
              <th className="py-2 px-4 w-32">TYPE</th>
              <th className="py-2 px-4 w-28 text-center">STATUT</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-xs text-ink">
            {isLoading ? (
              [...Array(6)].map((_, i) => (
                <tr key={i} className="border-b border-border">
                  <td colSpan={4} className="px-4 py-3"><Skeleton className="h-4 w-full" /></td>
                </tr>
              ))
            ) : filteredAccounts.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-8 text-center text-muted">
                  Aucun compte trouvé correspondant aux critères.
                </td>
              </tr>
            ) : (
              filteredAccounts.map((r, i) => (
                <tr
                  key={r.code || i}
                  className={cn(
                    "transition-colors",
                    r.isClass
                      ? "bg-background hover:bg-background-secondary/50 font-semibold"
                      : "bg-[#FBFBFA] hover:bg-background-secondary/40"
                  )}
                >
                  <td
                    className={cn(
                      "py-2.5 px-4 font-mono text-xs whitespace-nowrap",
                      r.isClass ? "text-ink font-semibold" : "pl-8 text-muted"
                    )}
                  >
                    {r.code}
                  </td>
                  <td
                    className={cn(
                      "py-2.5 px-4 text-xs",
                      r.isClass ? "text-ink font-semibold" : "pl-8 text-ink"
                    )}
                  >
                    {r.label}
                  </td>
                  <td className="py-2.5 px-4 text-muted text-xs capitalize">{r.type}</td>
                  <td className="py-2.5 px-4 text-center">
                    <span className="inline-block px-2 py-0.5 rounded bg-[#DCFCE7] text-[#166534] text-[11px] font-semibold">
                      {r.statut}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modale simple d'ajout d'un compte comptable SYSCOHADA */}
      <Dialog
        open={isAddAccountOpen}
        onOpenChange={(open) => {
          if (!open && !creatingAccount) setIsAddAccountOpen(false);
        }}
      >
        <DialogContent className="max-w-md bg-background border border-border p-5">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-ink">
              Ajouter un compte SYSCOHADA
            </DialogTitle>
            <DialogDescription className="text-xs text-muted">
              Créez un sous-compte ou compte auxiliaire rattaché à votre plan comptable.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateAccount} className="space-y-4 pt-2">
            {accountFormError && (
              <div className="rounded border border-error/40 bg-error/10 p-2.5 text-xs text-ink">
                {accountFormError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="acc-code" className="block text-xs font-medium text-ink">
                  Numéro de compte *
                </label>
                <input
                  id="acc-code"
                  type="text"
                  value={newAccountCode}
                  onChange={(e) => setNewAccountCode(e.target.value)}
                  placeholder="Ex: 6055"
                  className="w-full min-h-[44px] px-3 bg-background border border-border rounded text-xs font-mono text-ink focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="acc-type" className="block text-xs font-medium text-ink">
                  Nature comptable *
                </label>
                <select
                  id="acc-type"
                  value={newAccountType}
                  onChange={(e) => setNewAccountType(e.target.value as any)}
                  className="w-full min-h-[44px] px-3 bg-background border border-border rounded text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="asset">Actif (Classe 2, 3, 4, 5)</option>
                  <option value="liability">Passif / Tiers (Classe 1, 4)</option>
                  <option value="equity">Capitaux propres (Classe 1)</option>
                  <option value="expense">Charges (Classe 6, 8)</option>
                  <option value="revenue">Produits (Classe 7, 8)</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="acc-name" className="block text-xs font-medium text-ink">
                Intitulé du compte *
              </label>
              <input
                id="acc-name"
                type="text"
                value={newAccountName}
                onChange={(e) => setNewAccountName(e.target.value)}
                placeholder="Ex: Fournitures informatiques"
                className="w-full min-h-[44px] px-3 bg-background border border-border rounded text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="acc-parent" className="block text-xs font-medium text-ink">
                Compte parent (optionnel)
              </label>
              <input
                id="acc-parent"
                type="text"
                value={newAccountParent}
                onChange={(e) => setNewAccountParent(e.target.value)}
                placeholder="Ex: 605"
                className="w-full min-h-[44px] px-3 bg-background border border-border rounded text-xs font-mono text-ink focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                disabled={creatingAccount}
                onClick={() => setIsAddAccountOpen(false)}
                className="min-h-[44px] px-4 rounded border border-border bg-background text-xs font-medium text-ink hover:bg-background-secondary cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={creatingAccount}
                className="min-h-[44px] px-4 rounded bg-primary text-ink text-xs font-semibold hover:bg-primary/90 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {creatingAccount && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>{creatingAccount ? "Enregistrement..." : "Créer le compte"}</span>
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

// =============================================================================
// ONGLET 3 : UTILISATEURS & RÔLES
// =============================================================================
const UsersTable = () => {
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const { capabilities, isQuotaReached } = usePlanCapabilities();
  const userLimit = capabilities?.limits?.max_users ?? null;
  const activeUsersCount = capabilities?.usage?.collaborators ?? 0;
  const userQuotaReached = isQuotaReached("active_users");

  const { data: currentUser } = useQuery<any>({
    queryKey: ["auth-me"],
    queryFn: () => fetcher("/api/auth/me"),
  });

  const { data: res, isLoading } = useQuery<any>({
    queryKey: ["users"],
    queryFn: () => fetcher("/api/users"),
  });
  const users = res || [];

  return (
    <div className="flex flex-col p-6 gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-border gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Équipe & Accès</h2>
          <div className="flex flex-wrap items-center gap-2 mt-0.5">
            <p className="text-xs text-muted">Gérez les collaborateurs et leurs permissions.</p>
            {userLimit !== null && (
              <span
                className={cn(
                  "inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold tabular-nums border",
                  userQuotaReached
                    ? "bg-warning/15 text-ink border-warning/40"
                    : "bg-background-secondary text-muted border-border"
                )}
              >
                Utilisateurs actifs : {activeUsersCount} / {userLimit}
              </span>
            )}
          </div>
        </div>
        <button
          onClick={() => setIsInviteOpen(true)}
          type="button"
          className="h-10 px-4 bg-primary text-ink rounded text-xs font-semibold flex items-center gap-2 hover:bg-[#F0CB3A] transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>Inviter un utilisateur</span>
        </button>
      </div>

      <div className="flex flex-col divide-y divide-border border border-border rounded overflow-hidden">
        {isLoading ? (
          [...Array(4)].map((_, i) => (
            <div key={i} className="p-4 flex items-center gap-3">
              <Skeleton className="w-10 h-10 rounded-full" />
              <div className="flex-1 space-y-1">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-48" />
              </div>
            </div>
          ))
        ) : (
          users.map((u: any) => {
            const isOwner = u.role === "owner";
            return (
              <div
                key={u.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between bg-background hover:bg-background-secondary/40 transition-colors gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar
                    name={u.name}
                    email={u.email}
                    avatarUrl={u.avatar_url}
                    size={40}
                    square={false}
                  />
                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-ink truncate">{u.name}</span>
                      {!u.is_active && (
                        <span className="inline-block px-2 py-0.5 bg-error/15 text-error-deep rounded text-[10px] font-semibold uppercase">
                          Suspendu
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-muted truncate">{u.email}</span>
                  </div>
                </div>

                <div className="flex items-center gap-4 self-end sm:self-auto shrink-0">
                  <UserRoleBadge role={u.role} />
                  {isOwner ? (
                    <span className="text-xs text-muted italic">Fixe</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSelectedUser(u)}
                      className="text-xs font-semibold text-ink hover:underline cursor-pointer"
                    >
                      Gérer
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      <InviteUserModal isOpen={isInviteOpen} onClose={() => setIsInviteOpen(false)} />
      <ManageUserModal
        user={selectedUser}
        currentUserRole={currentUser?.role}
        isOpen={Boolean(selectedUser)}
        onClose={() => setSelectedUser(null)}
      />
    </div>
  );
};

// =============================================================================
// ONGLET 6 : INTÉGRATIONS & API PUBLIQUE
// =============================================================================
type IntegrationSubTab = "overview" | "keys" | "tester" | "invoices" | "logs";

const INTEGRATION_SUBTABS: Array<{
  id: IntegrationSubTab;
  label: string;
  Icon: typeof LayoutGrid;
}> = [
  { id: "overview", label: "Vue d'ensemble", Icon: LayoutGrid },
  { id: "keys", label: "Cles & Etablissements", Icon: KeyRound },
  { id: "tester", label: "Testeur Sandbox", Icon: FlaskConical },
  { id: "invoices", label: "Factures API", Icon: Receipt },
  { id: "logs", label: "Logs & Webhooks", Icon: Activity },
];

const Integrations = ({ canManage }: { canManage: boolean }) => {
  const [activeSubTab, setActiveSubTab] = useState<IntegrationSubTab>("overview");
  const [preselectedProfileId, setPreselectedProfileId] = useState<string | null>(null);

  const handleCreateKeyForProfile = (profileId: string) => {
    setPreselectedProfileId(profileId);
    setActiveSubTab("keys");
  };

  return (
    <div className="flex flex-col p-4 sm:p-6 gap-5 font-sans tabular-nums min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-border">
        <div>
          <h2 className="text-base font-semibold text-ink">Integrations et API Publique Ceilow (v1)</h2>
          <p className="text-xs text-muted mt-0.5">
            Testez votre caisse ou logiciel gratuitement, puis activez la facturation officielle en Production selon vos besoins.
          </p>
        </div>
        <a
          href="/developers"
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[44px] px-3 inline-flex items-center justify-center rounded border border-border bg-background text-xs font-semibold text-ink hover:bg-background-secondary transition-colors shrink-0"
        >
          Documentation /developers
        </a>
      </div>

      {!canManage ? (
        <div className="rounded border border-warning/40 bg-warning/10 p-4 text-xs text-ink">
          Acces restreint : seuls les roles Dirigeant (owner) et Administrateur (admin) peuvent gerer les cles API, les webhooks et les partenaires SaaS.
        </div>
      ) : (
        <div className="space-y-5 min-w-0">
          {/* Barre de sous-onglets intuitive et scrollable sur mobile */}
          <div
            role="tablist"
            aria-label="Sections Integrations API"
            className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-border"
          >
            {INTEGRATION_SUBTABS.map(({ id, label, Icon }) => {
              const active = activeSubTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveSubTab(id)}
                  className={cn(
                    "min-h-[44px] px-3.5 rounded-lg inline-flex items-center gap-2 text-xs whitespace-nowrap transition-colors cursor-pointer shrink-0",
                    active
                      ? "bg-primary/20 text-ink font-semibold"
                      : "text-muted hover:text-ink hover:bg-background-secondary"
                  )}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {activeSubTab === "overview" && (
            <ApiAccessPanel
              section="overview"
              onGoToKeys={() => setActiveSubTab("keys")}
              onGoToTester={() => setActiveSubTab("tester")}
              onCreateKeyForProfile={handleCreateKeyForProfile}
            />
          )}

          {activeSubTab === "keys" && (
            <div className="space-y-6">
              <ApiAccessPanel
                section="profiles"
                onCreateKeyForProfile={handleCreateKeyForProfile}
              />
              <ApiKeysManager
                preselectedProfileId={preselectedProfileId}
                onConsumePreselectedProfile={() => setPreselectedProfileId(null)}
              />
            </div>
          )}

          {activeSubTab === "tester" && <SandboxVisualTester />}

          {activeSubTab === "invoices" && <ApiAccessPanel section="invoices" />}

          {activeSubTab === "logs" && (
            <div className="space-y-8">
              <ApiCallLogsTable />
              <WebhooksManager />
              <PartnerLinksManager />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// =============================================================================
// ONGLET 7 : SÉCURITÉ & AUDIT
// =============================================================================
const Audit = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedAction, setSelectedAction] = useState("all");
  const [exportingAudit, setExportingAudit] = useState(false);

  const { data: res, isLoading } = useQuery<any>({
    queryKey: ["audit-logs"],
    queryFn: () => fetcher("/api/audit/logs?limit=50"),
  });
  const logs = res?.data || res || [];

  const filteredLogs = logs.filter((l: any) => {
    const actionUpper = (l.action || "CREATE").toUpperCase();
    const actor = (l.user?.name || "Système").toLowerCase();
    const target = (
      l.resource
        ? `${l.resource} #${l.resource_id ? l.resource_id.slice(-4) : "-"}`
        : "Opération"
    ).toLowerCase();
    const q = searchQuery.trim().toLowerCase();

    const matchesQuery = !q || actor.includes(q) || target.includes(q);
    const matchesAction = selectedAction === "all" || actionUpper === selectedAction;
    return matchesQuery && matchesAction;
  });

  const handleExportAuditCsv = async () => {
    setExportingAudit(true);
    try {
      const resp = await fetch("/api/audit/logs?limit=500", { credentials: "include" });
      if (resp.status === 401 || resp.status === 403) {
        window.location.href = "/login";
        return;
      }
      const json = await resp.json().catch(() => null);
      const exportRows: any[] =
        resp.ok && json?.success && Array.isArray(json.data) ? json.data : filteredLogs;

      const escapeCsv = (val: unknown) => {
        const s = String(val ?? "").replace(/"/g, '""');
        return `"${s}"`;
      };

      const header = ["Date", "Acteur", "Email", "Action", "Ressource", "ID Cible", "Adresse IP"];
      const csvRows = [
        header.map(escapeCsv).join(";"),
        ...exportRows.map((l: any) =>
          [
            l.created_at ? new Date(l.created_at).toISOString() : "",
            l.user?.name || "Système",
            l.user?.email || "",
            l.action || "",
            l.resource || "",
            l.resource_id || "",
            l.ip_address || "",
          ]
            .map(escapeCsv)
            .join(";")
        ),
      ];

      const blob = new Blob(["\uFEFF" + csvRows.join("\n")], {
        type: "text/csv;charset=utf-8;",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `journal_audit_ceilow_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(`${exportRows.length} entrée(s) d'audit exportées en CSV.`);
    } catch {
      toast.error("Erreur lors de l'export du journal d'audit.");
    } finally {
      setExportingAudit(false);
    }
  };

  const getActionBadgeClass = (action: string) => {
    switch (action.toUpperCase()) {
      case "CREATE":
        return "bg-[#DCFCE7] text-[#166534] border border-[#86EFAC]";
      case "LOGIN":
        return "bg-[#F0ECE3] text-[#2B2520] border border-[#DCD6CD]";
      case "VALIDATE":
        return "bg-[#E0F2FE] text-[#0369A1] border border-[#BAE6FD]";
      case "UPDATE":
        return "bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]";
      case "DELETE":
        return "bg-[#FEE2E2] text-[#991B1B] border border-[#FECACA]";
      default:
        return "bg-background-secondary text-ink border border-border";
    }
  };

  return (
    <div className="flex flex-col p-6 gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-border gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-ink" />
            <h2 className="text-base font-semibold text-ink">Sécurité & Piste d'audit</h2>
          </div>
          <p className="text-xs text-muted mt-0.5">Activités immuables enregistrées sur votre instance.</p>
        </div>
        <button
          className="min-h-[44px] px-3 bg-background border border-border rounded text-xs text-ink hover:bg-background-secondary transition-colors flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          type="button"
          disabled={exportingAudit}
          onClick={handleExportAuditCsv}
        >
          {exportingAudit ? (
            <Loader2 className="h-4 w-4 animate-spin text-muted" aria-hidden="true" />
          ) : (
            <Download className="h-4 w-4 text-muted" aria-hidden="true" />
          )}
          <span>{exportingAudit ? "Export..." : "Exporter journal (CSV)"}</span>
        </button>
      </div>

      {/* Barre de recherche et filtre d'action */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher un acteur ou une cible..."
            className="w-full h-10 pl-9 pr-3 bg-background border border-[#D8D5D0] rounded text-xs text-ink focus:outline-none focus:border-2 focus:border-ink"
          />
        </div>
        <div className="w-full sm:w-56">
          <select
            value={selectedAction}
            onChange={(e) => setSelectedAction(e.target.value)}
            className="w-full h-10 px-3 bg-background border border-[#D8D5D0] rounded text-xs text-ink focus:outline-none focus:border-2 focus:border-ink cursor-pointer"
          >
            <option value="all">Toutes les actions</option>
            <option value="CREATE">CREATE (Création)</option>
            <option value="LOGIN">LOGIN (Connexion)</option>
            <option value="VALIDATE">VALIDATE (Validation)</option>
            <option value="UPDATE">UPDATE (Modification)</option>
            <option value="DELETE">DELETE (Suppression)</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto border border-border rounded">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-background-secondary border-b-2 border-border h-8 text-[11px] text-muted uppercase tracking-wider font-semibold">
              <th className="py-2 px-4">ACTEUR</th>
              <th className="py-2 px-4 w-32">ACTION</th>
              <th className="py-2 px-4">CIBLE</th>
              <th className="py-2 px-4 text-right">HORODATAGE</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-xs text-ink">
            {isLoading ? (
              [...Array(4)].map((_, i) => (
                <tr key={i} className="border-b border-border">
                  <td colSpan={4} className="px-4 py-3"><Skeleton className="h-4 w-full" /></td>
                </tr>
              ))
            ) : filteredLogs.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-12 px-4 text-center bg-background">
                  <div className="flex flex-col items-center justify-center gap-2 max-w-sm mx-auto">
                    <Inbox className="h-8 w-8 text-muted" />
                    <span className="text-sm font-semibold text-ink">Aucun événement trouvé</span>
                    <p className="text-xs text-muted">Ajustez vos filtres ou effectuez de nouvelles actions pour les voir s'afficher.</p>
                  </div>
                </td>
              </tr>
            ) : (
              filteredLogs.map((l: any, idx: number) => {
                const actionUpper = (l.action || "CREATE").toUpperCase();

                return (
                  <tr
                    key={l.id || idx}
                    className={cn(
                      "transition-colors",
                      idx % 2 === 0 ? "bg-background hover:bg-background-secondary/50" : "bg-[#FBFBFA] hover:bg-background-secondary/40"
                    )}
                  >
                    <td className="py-3 px-4 font-semibold text-ink whitespace-nowrap">
                      {l.user?.name || "Système"}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={cn(
                          "inline-block px-2.5 py-1 rounded text-[11px] font-semibold uppercase border",
                          getActionBadgeClass(actionUpper)
                        )}
                      >
                        {actionUpper}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-muted">
                      {l.resource
                        ? `${l.resource} #${l.resource_id ? l.resource_id.slice(-4) : "-"}`
                        : "Opération"}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-ink tabular-nums whitespace-nowrap">
                      {l.created_at ? formatDateLong(l.created_at) : "-"}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// =============================================================================
// ONGLET 8 : ABONNEMENT ET FACTURATION (donnees reelles)
// =============================================================================
const PLAN_LABELS: Record<string, string> = {
  gratuit: "Gratuit",
  pro: "Pro",
  entreprise: "Entreprise",
  cabinet: "Cabinet",
};

const SUBSCRIPTION_STATUS_LABELS: Record<string, { label: string; tone: string }> = {
  trialing: { label: "Essai gratuit", tone: "bg-warning/15 text-warning-deep" },
  active: { label: "Actif", tone: "bg-success/15 text-success-deep" },
  past_due: { label: "Paiement en retard", tone: "bg-destructive/15 text-destructive-deep" },
  canceled: { label: "Annule", tone: "bg-background-secondary text-muted" },
  incomplete: { label: "Incomplet", tone: "bg-warning/15 text-warning-deep" },
};

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  paid: "Paye",
  succeeded: "Paye",
  pending: "En attente",
  failed: "Echoue",
  refunded: "Rembourse",
};

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: "Especes",
  bank_transfer: "Virement bancaire",
  check: "Cheque",
  mobile_money_mtn: "MTN Mobile Money",
  mobile_money_moov: "Moov Money",
  mobile_money_celtiis: "Celtiis Cash",
  credit_card: "Carte bancaire",
  credit: "A credit",
  western_union: "Transfert",
  other: "Autre",
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} Go`;
}

const WHATSAPP_BILLING_URL =
  "https://wa.me/2290162789305?text=Bonjour%20l%27%C3%A9quipe%20Ceilow%2C%20je%20souhaite%20changer%20ma%20formule%20d%27abonnement.";

const BillingGaugeRow = ({
  label,
  used,
  limit,
  helper,
}: {
  label: string;
  used: number;
  limit: number | null;
  helper: string;
}) => {
  const pct = limit && limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const reached = limit !== null && used >= limit;

  return (
    <div className="flex flex-col gap-1.5 p-3.5 rounded-lg border border-border bg-background">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted">{label}</span>
        <span className="font-mono text-sm font-bold text-ink tabular-nums">
          {used} / {limit === null ? "Illimité" : limit}
        </span>
      </div>
      {limit !== null && (
        <div className="w-full h-1.5 rounded-full bg-background-secondary overflow-hidden">
          <div
            className={cn("h-full transition-all", reached ? "bg-warning" : "bg-ink")}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
      <span className="text-[11px] text-muted leading-snug">{helper}</span>
    </div>
  );
};

const Billing = () => {
  const queryClient = useQueryClient();
  const [startingTrial, setStartingTrial] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery<any>({
    queryKey: ["settings-billing"],
    queryFn: () => fetcher("/api/settings/billing"),
  });

  const handleStartTrial = async () => {
    setStartingTrial(true);
    try {
      const res = await fetch("/api/settings/billing/start-trial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ billing_frequency: "monthly" }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error || "Impossible d'activer l'essai gratuit Pro.");
        return;
      }
      toast.success("Essai gratuit Pro de 14 jours activé !");
      await Promise.all([
        refetch(),
        queryClient.invalidateQueries({ queryKey: BILLING_CAPABILITIES_QUERY_KEY }),
      ]);
    } catch {
      toast.error("Erreur réseau lors de l'activation de l'essai.");
    } finally {
      setStartingTrial(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col p-6 gap-4" aria-busy="true">
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex flex-col items-start gap-3 p-6">
        <h2 className="text-base font-semibold text-ink">Abonnement et facturation</h2>
        <p className="text-xs text-muted">
          {(error as Error | null)?.message || "Impossible de charger votre abonnement."} Réessayez dans un instant.
        </p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="min-h-[44px] px-4 bg-background border border-border text-ink hover:bg-background-secondary rounded text-xs font-semibold transition-colors cursor-pointer"
        >
          Réessayer
        </button>
      </div>
    );
  }

  const sub = data.subscription;
  const limits = data.limits;
  const usage = data.usage;
  const payments: any[] = data.payments || [];
  const pendingProof = data.pending_payment_proof ?? null;
  const latestRejectedProof = payments.find((p) => p.status === "rejected") ?? null;
  const instructions = data.payment_instructions;
  const pricingCatalog = data.pricing_catalog ?? {
    pro: { monthly_xof: 15000, yearly_xof: 150000 },
    entreprise: { monthly_xof: 45000, yearly_xof: 450000 },
    cabinet: { monthly_xof: 45000, yearly_xof: 450000 },
  };

  const effectivePlan = sub?.effective_plan || sub?.plan || "gratuit";
  const statusMeta = sub ? SUBSCRIPTION_STATUS_LABELS[sub.status] : null;
  const endDate =
    sub?.status === "trialing" && sub?.trial_ends_at ? sub.trial_ends_at : sub?.current_period_end;

  return (
    <div className="flex flex-col p-4 sm:p-6 gap-6">
      <div>
        <h2 className="text-base font-semibold text-ink">Abonnement et facturation</h2>
        <p className="text-xs text-muted mt-0.5">
          Votre formule Ceilow, vos plafonds du mois en cours (heure du Bénin) et le suivi de vos règlements. La facturation de l&apos;API se gère dans l&apos;onglet Intégrations.
        </p>
      </div>

      {/* Carte Formule actuelle & Jauges */}
      <div className="p-4 sm:p-6 bg-background-secondary border border-border rounded-xl flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs uppercase tracking-wider text-muted font-semibold">
            Formule actuelle
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {sub?.status === "trialing" && typeof sub?.trial_days_remaining === "number" && (
              <span className="inline-flex items-center px-3 py-1 rounded text-xs font-semibold bg-primary/25 text-ink">
                {sub.trial_days_remaining} jour(s) restant(s)
              </span>
            )}
            {statusMeta && (
              <span
                className={cn(
                  "inline-flex items-center px-3 py-1 rounded text-xs font-semibold",
                  statusMeta.tone
                )}
              >
                {statusMeta.label}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <h3 className="text-2xl font-bold text-ink tracking-tight">
            {PLAN_LABELS[effectivePlan] || effectivePlan}
          </h3>
          <p className="text-xs text-muted">
            {sub?.amount_xof > 0
              ? `${sub.amount_xof.toLocaleString("fr-FR")} F CFA, facturation ${
                  sub.billing_frequency === "yearly" ? "annuelle" : "mensuelle"
                }`
              : "Formule gratuite sans engagement."}
            {sub?.is_custom_price ? " Tarif personnalisé par l'équipe Ceilow." : ""}
          </p>
          {endDate && effectivePlan !== "gratuit" && (
            <p className="text-xs text-ink">
              {sub?.status === "trialing" ? "Fin de l'essai gratuit : " : "Prochaine échéance : "}
              <span className="font-semibold">{formatDateLong(endDate)}</span>
            </p>
          )}
        </div>

        {/* 4 Jauges explicatives temps réel */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 pt-2 border-t border-border">
          <BillingGaugeRow
            label="Factures DGI ce mois"
            used={usage.certified_invoices_this_month}
            limit={limits?.max_invoices_per_month ?? null}
            helper="Factures certifiées DGI depuis le 1er du mois (devis et brouillons non comptés)."
          />
          <BillingGaugeRow
            label="Collaborateurs actifs"
            used={usage.collaborators}
            limit={limits?.max_users ?? null}
            helper="Comptes actifs pouvant se connecter à votre entreprise."
          />
          <BillingGaugeRow
            label="Salariés en Paie"
            used={usage.active_employees ?? 0}
            limit={limits?.max_employees ?? null}
            helper={
              effectivePlan === "gratuit"
                ? "Module disponible à partir du Plan Pro (jusqu'à 10 salariés)."
                : "Salariés actifs gérés dans la paie CNSS / IPTS."
            }
          />
          <BillingGaugeRow
            label="Scans OCR ce mois"
            used={usage.ocr_scans_this_month ?? 0}
            limit={limits?.max_ocr_per_month ?? null}
            helper={`Extraction automatique des reçus et relevés (${formatBytes(
              usage.storage_bytes
            )} stockés).`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {effectivePlan === "gratuit" && sub?.trial_eligible && (
            <button
              type="button"
              onClick={handleStartTrial}
              disabled={startingTrial}
              className="min-h-[44px] px-5 inline-flex items-center gap-2 bg-primary text-ink rounded-lg text-xs font-semibold hover:bg-primary/90 transition-colors cursor-pointer disabled:opacity-60"
            >
              {startingTrial ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Activation...</span>
                </>
              ) : (
                <span>Démarrer mon essai Pro 14 jours</span>
              )}
            </button>
          )}

          <a
            href={WHATSAPP_BILLING_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-4 inline-flex items-center bg-background border border-border text-ink hover:bg-background-secondary rounded-lg text-xs font-semibold transition-colors"
          >
            Support WhatsApp Ceilow
          </a>

          <a
            href="/parametres?tab=integrations"
            className="min-h-[44px] px-4 inline-flex items-center bg-background border border-border text-ink hover:bg-background-secondary rounded-lg text-xs font-semibold transition-colors"
          >
            Facturation de l&apos;API
          </a>
        </div>
      </div>

      {/* Formulaire de justificatif Mobile Money */}
      <SaasPaymentProofForm
        currentPlan={effectivePlan}
        instructions={instructions}
        pricingCatalog={pricingCatalog}
        pendingProof={pendingProof}
        latestRejectedProof={latestRejectedProof}
        onSubmitted={() => {
          void refetch();
          void queryClient.invalidateQueries({ queryKey: BILLING_CAPABILITIES_QUERY_KEY });
        }}
      />

      {/* Historique des règlements */}
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-ink">Historique des règlements</h3>
        {payments.length === 0 ? (
          <div className="p-6 bg-background-secondary border border-border rounded text-xs text-muted">
            Aucun règlement enregistré pour le moment. Vos preuves Mobile Money et validations apparaîtront ici.
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-2 md:hidden">
              {payments.map((p) => (
                <div
                  key={p.id}
                  className="p-3 bg-background-secondary border border-border rounded text-xs flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-ink tabular-nums">
                      {p.amount_xof.toLocaleString("fr-FR")} F CFA
                    </span>
                    <span className="font-semibold text-ink">
                      {getPaymentProofStatusLabel(p.status)}
                    </span>
                  </div>
                  <span className="text-muted">
                    {PAYMENT_METHOD_LABELS[p.payment_method] || p.payment_method}
                    {p.external_ref ? ` · Réf ${p.external_ref}` : ""}
                  </span>
                  {p.rejection_reason && (
                    <span className="text-error">Motif : {p.rejection_reason}</span>
                  )}
                  <span className="text-muted">{formatDateLong(p.paid_at || p.created_at)}</span>
                </div>
              ))}
            </div>
            <div className="hidden md:block border border-border rounded overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-background-secondary text-muted uppercase font-semibold border-b border-border">
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5">Formule / Moyen</th>
                    <th className="px-4 py-2.5">Référence</th>
                    <th className="px-4 py-2.5">Statut</th>
                    <th className="px-4 py-2.5 text-right">Montant</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-2.5 text-ink">
                        {formatDateLong(p.paid_at || p.created_at)}
                      </td>
                      <td className="px-4 py-2.5 text-muted">
                        {p.target_plan ? `${PLAN_LABELS[p.target_plan] || p.target_plan} · ` : ""}
                        {PAYMENT_METHOD_LABELS[p.payment_method] || p.payment_method}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-ink">
                        {p.external_ref || "N/A"}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="font-medium text-ink">
                          {getPaymentProofStatusLabel(p.status)}
                        </span>
                        {p.rejection_reason && (
                          <p className="text-[11px] text-error mt-0.5">{p.rejection_reason}</p>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">
                        {p.amount_xof.toLocaleString("fr-FR")} F CFA
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default Parametres;
