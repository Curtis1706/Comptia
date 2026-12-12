"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  CreditCard,
  DollarSign,
  TrendingUp,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Send,
  PlusCircle,
  Filter,
  Search,
  RefreshCw,
  Info,
  Calendar,
  Building2,
} from "lucide-react";
import Link from "next/link";

interface SubscriptionSummaryData {
  metrics: {
    mrrXof: number;
    mrrAtRiskXof: number;
    arpuXof: number;
    churnRateMonthly: number;
    payingActiveCount: number;
    totalSubscriptions: number;
  };
  breakdownByPlan: Record<string, number>;
  breakdownByStatus: Record<string, number>;
  expiringTrials: Array<{
    id: string;
    companyId: string;
    companyName: string;
    companyIfu: string | null;
    plan: string;
    trialEndsAt: string | null;
    daysRemaining: number;
  }>;
  overdueSubscriptions: Array<{
    id: string;
    companyId: string;
    companyName: string;
    companyIfu: string | null;
    plan: string;
    amountXof: number;
    billingFrequency: string;
    firstOverdueDate: string | null;
    daysOverdue: number;
  }>;
}

interface SubscriptionListItem {
  id: string;
  companyId: string;
  companyName: string;
  companyIfu: string | null;
  companySuspended: boolean;
  plan: string;
  status: string;
  billingFrequency: string;
  amountXof: number;
  isCustomPrice: boolean;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  trialEndsAt: string | null;
  trialDaysRemaining: number | null;
  firstOverdueDate: string | null;
  overdueDays: number | null;
  createdAt: string;
}

interface PaymentListItem {
  id: string;
  subscriptionId: string;
  companyId: string;
  companyName: string;
  companyIfu: string | null;
  plan: string;
  amountXof: number;
  paymentMethod: string;
  status: string;
  externalRef: string | null;
  paidAt: string | null;
  createdAt: string;
}

export default function SubscriptionsAdminPage() {
  const [activeTab, setActiveTab] = useState<"overview" | "trials" | "overdue" | "payments">("overview");

  const [summary, setSummary] = useState<SubscriptionSummaryData | null>(null);
  const [subscriptions, setSubscriptions] = useState<SubscriptionListItem[]>([]);
  const [payments, setPayments] = useState<PaymentListItem[]>([]);

  const [subTotal, setSubTotal] = useState(0);
  const [subPage, setSubPage] = useState(1);
  const [subPageSize] = useState(20);
  const [subTotalPages, setSubTotalPages] = useState(1);

  const [paymentTotal, setPaymentTotal] = useState(0);
  const [paymentPage, setPaymentPage] = useState(1);
  const [paymentPageSize] = useState(20);
  const [paymentTotalPages, setPaymentTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filtres souscriptions
  const [planFilter, setPlanFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  // Modale Enregistrer un Paiement
  const [paymentModalSub, setPaymentModalSub] = useState<SubscriptionListItem | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<string>("bank_transfer");
  const [paymentRef, setPaymentRef] = useState<string>("");
  const [paymentReason, setPaymentReason] = useState<string>("");
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentSuccess, setPaymentSuccess] = useState<string | null>(null);

  // Relance en cours
  const [remindingCompanyId, setRemindingCompanyId] = useState<string | null>(null);
  const [remindMessage, setRemindMessage] = useState<{ id: string; text: string; isError: boolean } | null>(null);

  const fetchSummary = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/subscriptions/summary", { credentials: "include" });
      const json = await res.json();
      if (json.success) {
        setSummary(json.data);
      }
    } catch {
      // Ignorer
    }
  }, []);

  const fetchSubscriptions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: subPage.toString(),
        pageSize: subPageSize.toString(),
      });
      if (planFilter) params.set("plan", planFilter);
      if (statusFilter) params.set("status", statusFilter);
      if (searchQuery.trim()) params.set("q", searchQuery.trim());

      const res = await fetch(`/api/admin/subscriptions?${params.toString()}`, { credentials: "include" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Impossible de charger les abonnements.");
      }
      setSubscriptions(json.data.items);
      setSubTotal(json.data.total);
      setSubTotalPages(json.data.totalPages);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [subPage, subPageSize, planFilter, statusFilter, searchQuery]);

  const fetchPayments = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        page: paymentPage.toString(),
        pageSize: paymentPageSize.toString(),
      });
      const res = await fetch(`/api/admin/subscriptions/payments?${params.toString()}`, { credentials: "include" });
      const json = await res.json();
      if (json.success) {
        setPayments(json.data.items);
        setPaymentTotal(json.data.total);
        setPaymentTotalPages(json.data.totalPages);
      }
    } catch {
      // Ignorer
    }
  }, [paymentPage, paymentPageSize]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  useEffect(() => {
    if (activeTab === "overview") {
      fetchSubscriptions();
    } else if (activeTab === "payments") {
      fetchPayments();
    }
  }, [activeTab, fetchSubscriptions, fetchPayments]);

  const handleRecordPaymentSubmit = async () => {
    if (!paymentModalSub) return;
    if (paymentReason.trim().length < 10) {
      setPaymentError("Le motif d'audit doit comporter au moins 10 caractères.");
      return;
    }
    if (!paymentRef.trim()) {
      setPaymentError("La référence externe de transaction est obligatoire.");
      return;
    }

    setPaymentLoading(true);
    setPaymentError(null);
    setPaymentSuccess(null);

    try {
      const res = await fetch(`/api/admin/subscriptions/${paymentModalSub.companyId}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          amountXof: Number(paymentAmount),
          paymentMethod,
          externalRef: paymentRef.trim(),
          reason: paymentReason.trim(),
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Échec de l'enregistrement du paiement.");
      }

      setPaymentSuccess("Paiement enregistré avec succès. Période prolongée et abonnement actif.");
      setTimeout(() => {
        setPaymentModalSub(null);
        setPaymentRef("");
        setPaymentReason("");
        setPaymentSuccess(null);
        fetchSummary();
        fetchSubscriptions();
      }, 1500);
    } catch (err: any) {
      setPaymentError(err.message || "Erreur de paiement.");
    } finally {
      setPaymentLoading(false);
    }
  };

  const handleSendReminder = async (companyId: string) => {
    setRemindingCompanyId(companyId);
    setRemindMessage(null);
    try {
      const res = await fetch(`/api/admin/subscriptions/${companyId}/remind`, {
        method: "POST",
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Échec de l'envoi de la relance.");
      }
      setRemindMessage({ id: companyId, text: "Relance transmise avec succès.", isError: false });
    } catch (err: any) {
      setRemindMessage({ id: companyId, text: err.message || "Erreur de relance.", isError: true });
    } finally {
      setRemindingCompanyId(null);
    }
  };

  const getStatusBadge = (st: string) => {
    switch (st) {
      case "active":
        return <span className="px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-success/15 text-ink">ACTIVE</span>;
      case "trialing":
        return <span className="px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-primary/20 text-ink">ESSAI</span>;
      case "past_due":
        return <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-error/15 text-error">IMPAYÉ</span>;
      case "canceled":
        return <span className="px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-background-secondary border border-border text-muted">ANNULÉ</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-mono text-muted">{st}</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Abonnements & Monétisation</h1>
          <p className="text-sm text-muted mt-1">
            Pilotage des souscriptions, suivi du MRR, gestion des impayés et relances amiables.
          </p>
        </div>
        <button
          onClick={() => {
            fetchSummary();
            if (activeTab === "overview") fetchSubscriptions();
            if (activeTab === "payments") fetchPayments();
          }}
          disabled={loading}
          className="inline-flex items-center space-x-2 px-3 py-2 text-xs font-medium rounded bg-background border border-border text-ink hover:bg-background-secondary transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Actualiser</span>
        </button>
      </div>

      {/* Cartes KPI Financières */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 rounded border border-border bg-background">
            <div className="flex items-center justify-between text-xs text-muted">
              <span className="font-medium">MRR (Revenu Mensuel Récurrent)</span>
              <span title="Somme mensualisée des abonnements actifs exclusivement (hors essais et impayés)">
                <Info className="w-3.5 h-3.5 text-muted" />
              </span>
            </div>
            <div className="text-2xl font-bold font-mono text-ink tabular-nums mt-1">
              {summary.metrics.mrrXof.toLocaleString("fr-FR")} FCFA
            </div>
            <div className="text-[11px] text-muted mt-1">
              {summary.metrics.payingActiveCount} client(s) payant(s) actif(s)
            </div>
          </div>

          <div className="p-4 rounded border border-border bg-background">
            <div className="flex items-center justify-between text-xs text-muted">
              <span className="font-medium">MRR à Risque</span>
              <span title="Revenu récurrent des souscriptions actuellement en statut 'past_due' (impayé)">
                <Info className="w-3.5 h-3.5 text-muted" />
              </span>
            </div>
            <div className="text-2xl font-bold font-mono text-error tabular-nums mt-1">
              {summary.metrics.mrrAtRiskXof.toLocaleString("fr-FR")} FCFA
            </div>
            <div className="text-[11px] text-muted mt-1">
              {summary.overdueSubscriptions.length} entreprise(s) en impayé
            </div>
          </div>

          <div className="p-4 rounded border border-border bg-background">
            <div className="flex items-center justify-between text-xs text-muted">
              <span className="font-medium">ARPU (Revenu Moyen / Client)</span>
              <span title="MRR divisé par le nombre de souscriptions actives payantes">
                <Info className="w-3.5 h-3.5 text-muted" />
              </span>
            </div>
            <div className="text-2xl font-bold font-mono text-ink tabular-nums mt-1">
              {summary.metrics.arpuXof.toLocaleString("fr-FR")} FCFA
            </div>
            <div className="text-[11px] text-muted mt-1">Par compte payant par mois</div>
          </div>

          <div className="p-4 rounded border border-border bg-background">
            <div className="flex items-center justify-between text-xs text-muted">
              <span className="font-medium">Attrition Mensuelle (Churn)</span>
              <span title="Pourcentage des clients payants annulés au cours du mois en cours">
                <Info className="w-3.5 h-3.5 text-muted" />
              </span>
            </div>
            <div className="text-2xl font-bold font-mono text-ink tabular-nums mt-1">
              {summary.metrics.churnRateMonthly} %
            </div>
            <div className="text-[11px] text-muted mt-1">Taux sur le mois calendaire</div>
          </div>
        </div>
      )}

      {/* Barre d'onglets */}
      <div className="border-b border-border flex space-x-6 text-xs font-medium">
        <button
          onClick={() => setActiveTab("overview")}
          className={`pb-3 transition-colors ${
            activeTab === "overview"
              ? "border-b-2 border-primary text-ink font-bold"
              : "text-muted hover:text-ink"
          }`}
        >
          Tous les abonnements ({subTotal})
        </button>

        <button
          onClick={() => setActiveTab("trials")}
          className={`pb-3 transition-colors ${
            activeTab === "trials"
              ? "border-b-2 border-primary text-ink font-bold"
              : "text-muted hover:text-ink"
          }`}
        >
          Essais expirant sous 7j ({summary?.expiringTrials.length || 0})
        </button>

        <button
          onClick={() => setActiveTab("overdue")}
          className={`pb-3 transition-colors ${
            activeTab === "overdue"
              ? "border-b-2 border-primary text-ink font-bold"
              : "text-muted hover:text-ink"
          }`}
        >
          Impayés à régulariser ({summary?.overdueSubscriptions.length || 0})
        </button>

        <button
          onClick={() => setActiveTab("payments")}
          className={`pb-3 transition-colors ${
            activeTab === "payments"
              ? "border-b-2 border-primary text-ink font-bold"
              : "text-muted hover:text-ink"
          }`}
        >
          Historique des règlements ({paymentTotal})
        </button>
      </div>

      {error && (
        <div className="p-3 text-xs rounded bg-error/10 border border-error/20 text-error">
          {error}
        </div>
      )}

      {/* ONGLET 1 : VUE D'ENSEMBLE */}
      {activeTab === "overview" && (
        <div className="space-y-4">
          {/* Filtres */}
          <div className="p-4 rounded border border-border bg-background grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">Recherche</label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted" />
                <input
                  type="text"
                  placeholder="Entreprise ou IFU..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full text-xs pl-8 pr-2.5 py-1.5 rounded border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-muted mb-1">Plan</label>
              <select
                value={planFilter}
                onChange={(e) => setPlanFilter(e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 rounded border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="">Tous les plans</option>
                <option value="gratuit">Gratuit</option>
                <option value="pro">Professionnel</option>
                <option value="entreprise">Entreprise</option>
                <option value="cabinet">Cabinet d&apos;Expertise</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-muted mb-1">Statut</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 rounded border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="">Tous les statuts</option>
                <option value="active">Actif</option>
                <option value="trialing">Période d&apos;essai</option>
                <option value="past_due">Impayé (Past Due)</option>
                <option value="canceled">Annulé</option>
              </select>
            </div>
          </div>

          {/* Tableau */}
          <div className="rounded border border-border bg-background overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-background-secondary text-muted uppercase text-[10px] tracking-wider font-semibold">
                    <th className="py-2.5 px-3">Entreprise</th>
                    <th className="py-2.5 px-3">Plan</th>
                    <th className="py-2.5 px-3">Statut</th>
                    <th className="py-2.5 px-3 text-right">Montant (XOF)</th>
                    <th className="py-2.5 px-3">Échéance</th>
                    <th className="py-2.5 px-3">Essai</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {loading && subscriptions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-muted">
                        Chargement des abonnements...
                      </td>
                    </tr>
                  ) : subscriptions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-muted">
                        Aucun abonnement trouvé.
                      </td>
                    </tr>
                  ) : (
                    subscriptions.map((sub) => (
                      <tr key={sub.id} className="hover:bg-background-secondary/30 transition-colors">
                        <td className="py-2.5 px-3">
                          <Link
                            href={`/admin/companies/${sub.companyId}`}
                            className="font-medium text-ink hover:text-primary transition-colors block"
                          >
                            {sub.companyName}
                          </Link>
                          {sub.companyIfu && (
                            <span className="text-[10px] text-muted font-mono">IFU: {sub.companyIfu}</span>
                          )}
                        </td>

                        <td className="py-2.5 px-3 font-medium uppercase text-[11px] text-ink">
                          {sub.plan}
                        </td>

                        <td className="py-2.5 px-3">{getStatusBadge(sub.status)}</td>

                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-ink">
                          {sub.amountXof.toLocaleString("fr-FR")} FCFA
                          <span className="block text-[10px] text-muted font-normal">
                            {sub.billingFrequency === "yearly" ? "Annuel" : "Mensuel"}
                          </span>
                        </td>

                        <td className="py-2.5 px-3 font-mono text-[11px] text-muted whitespace-nowrap">
                          {new Date(sub.currentPeriodEnd).toLocaleDateString("fr-FR")}
                        </td>

                        <td className="py-2.5 px-3 font-mono text-[11px] text-muted">
                          {sub.trialDaysRemaining !== null ? (
                            <span className="text-ink font-medium">{sub.trialDaysRemaining}j restants</span>
                          ) : (
                            "-"
                          )}
                        </td>

                        <td className="py-2.5 px-3 text-right space-x-1 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setPaymentModalSub(sub);
                              setPaymentAmount(sub.amountXof);
                              setPaymentRef("");
                              setPaymentReason("");
                              setPaymentError(null);
                            }}
                            className="inline-flex items-center space-x-1 px-2 py-1 text-[11px] rounded bg-background border border-border text-ink hover:bg-background-secondary transition-colors"
                            title="Enregistrer un paiement manuel"
                          >
                            <PlusCircle className="w-3 h-3 text-muted" />
                            <span>Règlement</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-background-secondary/50 text-xs text-muted">
              <div>
                Total : <span className="font-medium text-ink tabular-nums">{subTotal}</span> abonnements
              </div>
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => setSubPage((p) => Math.max(1, p - 1))}
                  disabled={subPage <= 1}
                  className="px-2.5 py-1 rounded border border-border bg-background text-ink hover:bg-background-secondary disabled:opacity-40"
                >
                  Précédent
                </button>
                <span className="tabular-nums text-ink font-medium">
                  Page {subPage} / {Math.max(1, subTotalPages)}
                </span>
                <button
                  onClick={() => setSubPage((p) => Math.min(subTotalPages, p + 1))}
                  disabled={subPage >= subTotalPages}
                  className="px-2.5 py-1 rounded border border-border bg-background text-ink hover:bg-background-secondary disabled:opacity-40"
                >
                  Suivant
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ONGLET 2 : ESSAIS EXPIRANT */}
      {activeTab === "trials" && (
        <div className="rounded border border-border bg-background overflow-hidden">
          <div className="px-4 py-3 bg-background-secondary border-b border-border">
            <h3 className="text-xs font-semibold text-ink uppercase tracking-wider text-muted">
              Entreprises dont la période d&apos;essai se termine sous 7 jours
            </h3>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border text-muted bg-background">
                  <th className="py-2.5 px-3">Entreprise</th>
                  <th className="py-2.5 px-3">Plan en cours</th>
                  <th className="py-2.5 px-3">Fin d&apos;essai</th>
                  <th className="py-2.5 px-3">Jours restants</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {summary?.expiringTrials.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-muted">
                      Aucun essai n&apos;expire dans les 7 prochains jours.
                    </td>
                  </tr>
                ) : (
                  summary?.expiringTrials.map((t) => (
                    <tr key={t.id} className="hover:bg-background-secondary/30">
                      <td className="py-2.5 px-3 font-medium text-ink">
                        <Link href={`/admin/companies/${t.companyId}`} className="hover:text-primary">
                          {t.companyName}
                        </Link>
                      </td>
                      <td className="py-2.5 px-3 uppercase text-[11px] font-mono text-ink">{t.plan}</td>
                      <td className="py-2.5 px-3 font-mono text-muted">
                        {t.trialEndsAt ? new Date(t.trialEndsAt).toLocaleDateString("fr-FR") : "-"}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-warning tabular-nums">
                        {t.daysRemaining} jour(s)
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <Link
                          href={`/admin/companies/${t.companyId}`}
                          className="px-2.5 py-1 text-[11px] rounded bg-background border border-border text-ink hover:bg-background-secondary"
                        >
                          Prolonger sur la fiche
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ONGLET 3 : IMPAYÉS */}
      {activeTab === "overdue" && (
        <div className="rounded border border-border bg-background overflow-hidden">
          <div className="px-4 py-3 bg-background-secondary border-b border-border flex items-center justify-between">
            <h3 className="text-xs font-semibold text-ink uppercase tracking-wider text-muted">
              Souscriptions en statut &apos;past_due&apos; (Impayé en attente de régularisation)
            </h3>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border text-muted bg-background">
                  <th className="py-2.5 px-3">Entreprise</th>
                  <th className="py-2.5 px-3">Plan</th>
                  <th className="py-2.5 px-3 text-right">Montant dû</th>
                  <th className="py-2.5 px-3">Retard (jours)</th>
                  <th className="py-2.5 px-3">Premier impayé</th>
                  <th className="py-2.5 px-3 text-right">Relance & Paiement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {summary?.overdueSubscriptions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-muted">
                      Aucun abonnement en impayé actuellement.
                    </td>
                  </tr>
                ) : (
                  summary?.overdueSubscriptions.map((ov) => (
                    <tr key={ov.id} className="hover:bg-background-secondary/30">
                      <td className="py-2.5 px-3 font-medium text-ink">
                        <Link href={`/admin/companies/${ov.companyId}`} className="hover:text-primary">
                          {ov.companyName}
                        </Link>
                      </td>
                      <td className="py-2.5 px-3 uppercase text-[11px] font-mono text-ink">{ov.plan}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-error tabular-nums">
                        {ov.amountXof.toLocaleString("fr-FR")} FCFA
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-error tabular-nums">
                        {ov.daysOverdue} jours
                      </td>
                      <td className="py-2.5 px-3 font-mono text-muted">
                        {ov.firstOverdueDate ? new Date(ov.firstOverdueDate).toLocaleDateString("fr-FR") : "-"}
                      </td>
                      <td className="py-2.5 px-3 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleSendReminder(ov.companyId)}
                          disabled={remindingCompanyId === ov.companyId}
                          className="inline-flex items-center space-x-1 px-2.5 py-1 text-[11px] rounded bg-warning/15 hover:bg-warning/25 text-ink border border-warning/30 font-medium transition-colors disabled:opacity-40"
                          title="Envoyer une relance par e-mail (1 max par 3 jours)"
                        >
                          <Send className="w-3 h-3 text-ink" />
                          <span>Relancer</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setPaymentModalSub({
                              id: ov.id,
                              companyId: ov.companyId,
                              companyName: ov.companyName,
                              companyIfu: ov.companyIfu,
                              companySuspended: false,
                              plan: ov.plan,
                              status: "past_due",
                              billingFrequency: ov.billingFrequency,
                              amountXof: ov.amountXof,
                              isCustomPrice: false,
                              currentPeriodStart: "",
                              currentPeriodEnd: "",
                              trialEndsAt: null,
                              trialDaysRemaining: null,
                              firstOverdueDate: ov.firstOverdueDate,
                              overdueDays: ov.daysOverdue,
                              createdAt: "",
                            });
                            setPaymentAmount(ov.amountXof);
                            setPaymentRef("");
                            setPaymentReason("");
                            setPaymentError(null);
                          }}
                          className="inline-flex items-center space-x-1 px-2.5 py-1 text-[11px] rounded bg-primary text-ink hover:bg-primary/90 font-medium transition-colors"
                        >
                          <PlusCircle className="w-3 h-3 text-ink" />
                          <span>Encaisser</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {remindMessage && (
            <div
              className={`p-3 text-xs m-3 rounded border ${
                remindMessage.isError
                  ? "bg-error/10 border-error/20 text-error"
                  : "bg-success/10 border-success/20 text-ink"
              }`}
            >
              {remindMessage.text}
            </div>
          )}
        </div>
      )}

      {/* ONGLET 4 : HISTORIQUE PAIEMENTS */}
      {activeTab === "payments" && (
        <div className="rounded border border-border bg-background overflow-hidden">
          <div className="px-4 py-3 bg-background-secondary border-b border-border">
            <h3 className="text-xs font-semibold text-ink uppercase tracking-wider text-muted">
              Paiements et règlements enregistrés
            </h3>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border text-muted bg-background">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Entreprise</th>
                  <th className="py-2.5 px-3 text-right">Montant</th>
                  <th className="py-2.5 px-3">Méthode</th>
                  <th className="py-2.5 px-3">Statut</th>
                  <th className="py-2.5 px-3">Réf. Externe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-mono text-[11px]">
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-muted font-sans text-xs">
                      Aucun paiement enregistré pour l&apos;instant.
                    </td>
                  </tr>
                ) : (
                  payments.map((p) => (
                    <tr key={p.id} className="hover:bg-background-secondary/30">
                      <td className="py-2.5 px-3 text-muted whitespace-nowrap">
                        {new Date(p.createdAt).toLocaleDateString("fr-FR")}
                      </td>
                      <td className="py-2.5 px-3 font-sans font-medium text-ink">
                        {p.companyName}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-ink tabular-nums">
                        {p.amountXof.toLocaleString("fr-FR")} FCFA
                      </td>
                      <td className="py-2.5 px-3 font-sans text-muted">
                        {p.paymentMethod.replace(/_/g, " ")}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-success/15 text-ink font-semibold">
                          {p.status.toUpperCase()}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-muted">{p.externalRef || "-"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modale d'enregistrement de paiement manuel */}
      {paymentModalSub && (
        <div className="fixed inset-0 z-50 bg-ink/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded bg-background border border-border p-5 space-y-4 shadow-xl">
            <h3 className="text-base font-semibold text-ink">Enregistrer un règlement d&apos;abonnement</h3>
            <p className="text-xs text-muted">
              Entreprise : <span className="font-semibold text-ink">{paymentModalSub.companyName}</span> (Plan {paymentModalSub.plan}).
              Ce paiement prolongera la période et réactivera l&apos;abonnement.
            </p>

            {paymentError && (
              <div className="p-2.5 text-xs rounded bg-error/10 border border-error/20 text-error">
                {paymentError}
              </div>
            )}

            {paymentSuccess && (
              <div className="p-2.5 text-xs rounded bg-success/10 border border-success/20 text-ink">
                {paymentSuccess}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-ink mb-1">Montant perçu (FCFA)</label>
                <input
                  type="number"
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(parseFloat(e.target.value) || 0)}
                  className="w-full text-xs p-2 rounded border border-border bg-background text-ink font-mono font-bold focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-ink mb-1">Méthode de paiement</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full text-xs p-2 rounded border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  <option value="bank_transfer">Virement bancaire</option>
                  <option value="mobile_money_mtn">MTN Mobile Money</option>
                  <option value="mobile_money_moov">Moov Money</option>
                  <option value="mobile_money_celtiis">Celtiis Cash</option>
                  <option value="cash">Espèces</option>
                  <option value="check">Chèque</option>
                  <option value="credit_card">Carte bancaire</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-ink mb-1">
                  Référence externe / N° de transaction (unique)
                </label>
                <input
                  type="text"
                  placeholder="Ex: VIR-2026-001, MOMO-TX-9988..."
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  className="w-full text-xs p-2 rounded border border-border bg-background text-ink font-mono focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-ink mb-1">
                  Motif d&apos;audit obligatoire (≥ 10 caractères)
                </label>
                <textarea
                  rows={2}
                  value={paymentReason}
                  onChange={(e) => setPaymentReason(e.target.value)}
                  placeholder="Explication claire du paiement reçu et vérifié par l'équipe..."
                  className="w-full text-xs p-2 rounded border border-border bg-background text-ink focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <span className="text-[11px] text-muted">
                  {paymentReason.length}/10 caractères minimum
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setPaymentModalSub(null)}
                disabled={paymentLoading}
                className="px-3 py-1.5 text-xs rounded border border-border text-ink hover:bg-background-secondary"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleRecordPaymentSubmit}
                disabled={paymentLoading || paymentReason.trim().length < 10 || !paymentRef.trim()}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium rounded bg-primary text-ink hover:bg-primary/90 disabled:opacity-40"
              >
                {paymentLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirmer le règlement</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
