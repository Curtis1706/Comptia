"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  User,
  Building2,
  KeyRound,
  LogOut,
  UserX,
  ShieldAlert,
  Clock,
  History,
  AlertTriangle,
  Shield,
  Activity,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { JsonViewer } from "@/components/admin/JsonViewer";
import { useToast } from "@/components/ui/use-toast";

export default function AdminUserDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const id = params?.id as string;

  const [data, setData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Modales d'actions
  const [resetPwdOpen, setResetPwdOpen] = useState(false);
  const [forceLogoutOpen, setForceLogoutOpen] = useState(false);
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);
  const [selectedRole, setSelectedRole] = useState<string>("viewer");

  const [actionLoading, setActionLoading] = useState(false);

  const loadData = useCallback(async () => {
    if (!id) return;
    setIsLoading(true);
    try {
      const res = await fetch(`/api/admin/users/${id}`);
      const json = await res.json();
      if (json.success && json.data) {
        setData(json.data);
        if (json.data.profile?.role) {
          setSelectedRole(json.data.profile.role);
        }
      } else {
        toast({
          title: "Erreur",
          description: json.error || "Utilisateur introuvable",
          variant: "destructive",
        });
      }
    } catch (err) {
      console.error(err);
      toast({
        title: "Erreur réseau",
        description: "Impossible de joindre le serveur",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Actions
  const handleResetPassword = async (reason: string) => {
    setActionLoading(true);
    try {
      const res = await fetch(`/api/admin/users/${id}/reset-pwd`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Échec de l'envoi du lien de réinitialisation");
      }
      toast({
        title: "Lien envoyé",
        description: json.message,
      });
      setResetPwdOpen(false);
      await loadData();
    } catch (err: any) {
      toast({
        title: "Erreur",
        description: err.message,
        variant: "destructive",
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleForceLogout = async (reason: string) => {
    setActionLoading(true);
    try {
      const res = await fetch(`/api/admin/users/${id}/force-logout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Échec de la déconnexion forcée");
      }
      toast({
        title: "Sessions révoquées",
        description: json.message,
      });
      setForceLogoutOpen(false);
      await loadData();
    } catch (err: any) {
      toast({
        title: "Erreur",
        description: err.message,
        variant: "destructive",
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeactivate = async (reason: string) => {
    setActionLoading(true);
    try {
      const res = await fetch(`/api/admin/users/${id}/deactivate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Échec de la désactivation");
      }
      toast({
        title: "Utilisateur désactivé",
        description: json.message,
      });
      setDeactivateOpen(false);
      await loadData();
    } catch (err: any) {
      toast({
        title: "Erreur",
        description: err.message,
        variant: "destructive",
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleRoleChange = async (reason: string) => {
    setActionLoading(true);
    try {
      const res = await fetch(`/api/admin/users/${id}/role`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: selectedRole, reason }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Échec du changement de rôle");
      }
      toast({
        title: "Rôle modifié",
        description: json.message,
      });
      setRoleOpen(false);
      await loadData();
    } catch (err: any) {
      toast({
        title: "Erreur",
        description: err.message,
        variant: "destructive",
      });
    } finally {
      setActionLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-6 w-32 bg-border/50 rounded" />
        <div className="h-32 w-full bg-background-secondary rounded-xl border border-border" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-border bg-background-secondary p-8 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-warning" />
        <h2 className="mt-2 text-lg font-semibold text-ink">Utilisateur introuvable</h2>
        <Link href="/admin/users" className="mt-4 inline-block">
          <Button variant="outline" size="sm" className="border-border text-xs">
            Retour à la liste des utilisateurs
          </Button>
        </Link>
      </div>
    );
  }

  const { profile, stats, login_events, admin_audit_logs } = data;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/admin/users"
          className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-ink transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Retour à la liste des utilisateurs
        </Link>
      </div>

      {/* En-tête profil */}
      <div className="rounded-xl border border-border bg-background-secondary p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-ink">{profile.name}</h1>
              <StatusBadge
                label={profile.is_active ? "Actif" : "Inactif"}
                variant={profile.is_active ? "success" : "error"}
              />
              <span className="capitalize text-xs font-semibold px-2.5 py-0.5 rounded-full bg-primary/15 text-ink border border-primary/30">
                Rôle {profile.role}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-muted font-mono">
              <span>Email : <strong className="text-ink">{profile.email}</strong></span>
              <span>
                Entreprise :{" "}
                <Link
                  href={`/admin/companies/${profile.company.id}`}
                  className="text-ink font-semibold underline hover:text-primary"
                >
                  {profile.company.name}
                </Link>{" "}
                (IFU: {profile.company.ifu})
              </span>
              <span>Version de session : <span className="tabular-nums font-semibold">{profile.session_version}</span></span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setResetPwdOpen(true)}
              className="border-border text-xs gap-1.5 text-ink"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Réinitialiser le mot de passe
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setForceLogoutOpen(true)}
              className="border-warning/40 text-warning hover:bg-warning/10 text-xs gap-1.5"
            >
              <LogOut className="h-3.5 w-3.5" />
              Déconnecter de force
            </Button>

            {profile.is_active && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDeactivateOpen(true)}
                className="border-error/40 text-error hover:bg-error/10 text-xs gap-1.5"
              >
                <UserX className="h-3.5 w-3.5" />
                Désactiver le compte
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedRole(profile.role);
                setRoleOpen(true);
              }}
              className="border-border text-xs gap-1.5 text-ink"
            >
              <Shield className="h-3.5 w-3.5" />
              Changer de rôle
            </Button>
          </div>
        </div>
      </div>

      {/* Métriques clés */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-1">
          <div className="flex items-center gap-2 text-muted text-xs">
            <Activity className="h-4 w-4" />
            Sessions actives (ce mois)
          </div>
          <div className="text-2xl font-bold tracking-tight text-ink tabular-nums">
            {stats.monthly_sessions}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-1">
          <div className="flex items-center gap-2 text-muted text-xs">
            <Clock className="h-4 w-4" />
            Dernière connexion
          </div>
          <div className="text-sm font-semibold text-ink tabular-nums">
            {profile.last_login_at
              ? new Date(profile.last_login_at).toLocaleString("fr-FR")
              : "Aucune connexion enregistrée"}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-1">
          <div className="flex items-center gap-2 text-muted text-xs">
            <Building2 className="h-4 w-4" />
            Statut entreprise
          </div>
          <div className="text-sm font-semibold text-ink">
            {profile.company.is_suspended ? (
              <span className="text-error">Entreprise suspendue</span>
            ) : (
              <span className="text-success">Entreprise active</span>
            )}
          </div>
        </div>
      </div>

      {/* Historique des connexions */}
      <div className="rounded-xl border border-border bg-background-secondary overflow-hidden">
        <div className="p-4 border-b border-border">
          <h3 className="text-sm font-semibold text-ink">Historique des connexions récentes (20 dernières)</h3>
          <p className="text-xs text-muted">Surveillance de l'origine réseau et des agents utilisateurs.</p>
        </div>
        {login_events.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted">
            Aucun événement de connexion historique enregistré pour cet utilisateur.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border text-muted font-medium bg-background/50">
                  <th className="p-3">Horodatage</th>
                  <th className="p-3">Adresse IP</th>
                  <th className="p-3">Navigateur / User-Agent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {login_events.map((e: any) => (
                  <tr key={e.id} className="hover:bg-background/40">
                    <td className="p-3 font-mono tabular-nums text-muted">
                      {new Date(e.created_at).toLocaleString("fr-FR")}
                    </td>
                    <td className="p-3 font-mono font-medium text-ink tabular-nums">
                      {e.ip_address}
                    </td>
                    <td className="p-3 text-muted truncate max-w-md">
                      {e.user_agent}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Historique des actions d'administration sur cet utilisateur */}
      {admin_audit_logs.length > 0 && (
        <div className="rounded-xl border border-border bg-background-secondary overflow-hidden">
          <div className="p-4 border-b border-border">
            <h3 className="text-sm font-semibold text-ink">Historique des interventions admin sur ce compte</h3>
          </div>
          <div className="divide-y divide-border">
            {admin_audit_logs.map((action: any) => (
              <div key={action.id} className="p-4 space-y-2 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                  <div>
                    <span className="font-semibold text-ink uppercase mr-2">[{action.action}]</span>
                    <span className="text-muted">par <strong className="text-ink">{action.admin?.name}</strong></span>
                  </div>
                  <span className="text-muted tabular-nums font-mono text-2xs">
                    {new Date(action.created_at).toLocaleString("fr-FR")}
                  </span>
                </div>
                {action.reason && (
                  <div className="text-xs text-muted bg-background p-2 rounded border border-border/50">
                    <strong>Motif :</strong> {action.reason}
                  </div>
                )}
                {(action.previous_state || action.new_state) && (
                  <JsonViewer data={{ avant: action.previous_state, apres: action.new_state }} title="Diff" />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modales de confirmation */}

      {/* 1. Reset Mot de passe */}
      <ConfirmDialog
        open={resetPwdOpen}
        onOpenChange={setResetPwdOpen}
        title={`Réinitialiser le mot de passe de ${profile.name}`}
        description={`Un jeton de sécurité à usage unique (valable 15 minutes) sera généré et envoyé par email à ${profile.email}. Le lien ne vous sera pas communiqué pour préserver la confidentialité.`}
        confirmLabel="Envoyer le lien de réinitialisation"
        isLoading={actionLoading}
        onConfirm={handleResetPassword}
      />

      {/* 2. Force logout */}
      <ConfirmDialog
        open={forceLogoutOpen}
        onOpenChange={setForceLogoutOpen}
        title={`Déconnecter de force ${profile.name}`}
        description="Cette action invalidera immédiatement toutes les sessions actives de l'utilisateur sur tous ses terminaux. L'utilisateur devra se ré-authentifier."
        confirmLabel="Révoquer les sessions"
        variant="destructive"
        isLoading={actionLoading}
        onConfirm={handleForceLogout}
      />

      {/* 3. Désactiver utilisateur */}
      <ConfirmDialog
        open={deactivateOpen}
        onOpenChange={setDeactivateOpen}
        title={`Désactiver le compte de ${profile.name}`}
        description="L'utilisateur perdra immédiatement l'accès à son espace. S'il s'agit du seul administrateur/propriétaire actif, l'opération sera refusée par mesure de sécurité."
        confirmLabel="Confirmer la désactivation"
        variant="destructive"
        isLoading={actionLoading}
        onConfirm={handleDeactivate}
      />

      {/* 4. Changer rôle */}
      <ConfirmDialog
        open={roleOpen}
        onOpenChange={setRoleOpen}
        title={`Modifier le rôle de ${profile.name}`}
        description="Modifie les permissions RBAC au sein de l'entreprise. Seul un super-administrateur peut exécuter cette modification."
        confirmLabel="Appliquer le nouveau rôle"
        isLoading={actionLoading}
        onConfirm={handleRoleChange}
      >
        <div className="pt-2">
          <label className="text-xs font-medium text-ink block mb-1">Nouveau rôle</label>
          <select
            value={selectedRole}
            onChange={(e) => setSelectedRole(e.target.value)}
            className="w-full h-9 rounded-md border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="owner">Propriétaire (owner)</option>
            <option value="admin">Administrateur (admin)</option>
            <option value="accountant">Comptable (accountant)</option>
            <option value="cashier">Caissier (cashier)</option>
            <option value="hr">Ressources humaines (hr)</option>
            <option value="expert">Expert-comptable (expert)</option>
            <option value="viewer">Lecteur seul (viewer)</option>
          </select>
        </div>
      </ConfirmDialog>
    </div>
  );
}
