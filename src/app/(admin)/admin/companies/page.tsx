"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { Search, Building2, Filter, Eye, RefreshCw } from "lucide-react";
import { DataTable, Column } from "@/components/admin/DataTable";
import { StatusBadge, StatusVariant } from "@/components/admin/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface CompanyListItem {
  id: string;
  name: string;
  ifu: string;
  email: string;
  sector: string;
  tax_regime: string;
  plan: string;
  status: "active" | "suspended" | "trialing";
  is_suspended: boolean;
  suspension_reason: string | null;
  created_at: string;
  last_activity_at: string;
  user_count: number;
}

export default function AdminCompaniesPage() {
  const [items, setItems] = useState<CompanyListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [isLoading, setIsLoading] = useState(true);

  // Filtres
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [planFilter, setPlanFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");

  // Debounce search
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(handler);
  }, [search]);

  const loadCompanies = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("pageSize", String(pageSize));
      if (debouncedSearch.trim()) params.set("q", debouncedSearch.trim());
      if (planFilter) params.set("plan", planFilter);
      if (statusFilter) params.set("status", statusFilter);

      const res = await fetch(`/api/admin/companies?${params.toString()}`);
      const json = await res.json();
      if (json.success && json.data) {
        setItems(json.data.items || []);
        setTotal(json.data.total || 0);
      }
    } catch (err) {
      console.error("Erreur lors du chargement des entreprises :", err);
    } finally {
      setIsLoading(false);
    }
  }, [page, pageSize, debouncedSearch, planFilter, statusFilter]);

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  const getStatusVariant = (status: string): StatusVariant => {
    switch (status) {
      case "active":
        return "success";
      case "suspended":
        return "error";
      case "trialing":
        return "warning";
      default:
        return "neutral";
    }
  };

  const getStatusLabel = (status: string): string => {
    switch (status) {
      case "active":
        return "Actif";
      case "suspended":
        return "Suspendu";
      case "trialing":
        return "Période d'essai";
      default:
        return status;
    }
  };

  const columns: Column<CompanyListItem>[] = [
    {
      key: "name",
      header: "Entreprise",
      render: (c) => (
        <div>
          <Link
            href={`/admin/companies/${c.id}`}
            className="font-medium text-ink hover:text-primary transition-colors"
          >
            {c.name}
          </Link>
          <div className="text-xs text-muted font-mono">{c.email}</div>
        </div>
      ),
    },
    {
      key: "ifu",
      header: "Numéro IFU",
      render: (c) => (
        <span className="font-mono text-xs tabular-nums text-muted">{c.ifu}</span>
      ),
    },
    {
      key: "plan",
      header: "Plan",
      render: (c) => (
        <span className="capitalize text-xs font-medium text-ink bg-background px-2.5 py-1 rounded-md border border-border">
          {c.plan}
        </span>
      ),
    },
    {
      key: "status",
      header: "Statut",
      render: (c) => (
        <StatusBadge
          label={getStatusLabel(c.status)}
          variant={getStatusVariant(c.status)}
        />
      ),
    },
    {
      key: "user_count",
      header: "Utilisateurs",
      render: (c) => (
        <span className="text-xs tabular-nums font-medium text-ink">
          {c.user_count}
        </span>
      ),
    },
    {
      key: "last_activity_at",
      header: "Dernière activité",
      render: (c) => {
        const d = new Date(c.last_activity_at);
        return (
          <span className="text-xs tabular-nums text-muted">
            {d.toLocaleDateString("fr-FR")} à {d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
          </span>
        );
      },
    },
    {
      key: "created_at",
      header: "Création",
      render: (c) => {
        const d = new Date(c.created_at);
        return (
          <span className="text-xs tabular-nums text-muted">
            {d.toLocaleDateString("fr-FR")}
          </span>
        );
      },
    },
    {
      key: "actions",
      header: "Action",
      className: "text-right",
      render: (c) => (
        <div className="text-right">
          <Link href={`/admin/companies/${c.id}`}>
            <Button variant="outline" size="sm" className="h-8 border-border text-xs gap-1.5">
              <Eye className="h-3.5 w-3.5" />
              Fiche 360°
            </Button>
          </Link>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Entreprises</h1>
          <p className="text-sm text-muted">
            Supervision, gestion des accès et abonnements de tous les locataires Ceilow.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => loadCompanies()}
          disabled={isLoading}
          className="border-border text-xs gap-1.5 self-start sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
          Actualiser
        </Button>
      </div>

      {/* Barre de filtres */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 rounded-xl border border-border bg-background-secondary p-4">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted" />
          <Input
            placeholder="Rechercher dénomination, IFU, email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-9 text-xs bg-background border-border text-ink"
          />
        </div>

        <div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filtrer par statut"
            className="w-full h-9 rounded-md border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="">Tous les statuts</option>
            <option value="active">Actif</option>
            <option value="trialing">Période d'essai</option>
            <option value="suspended">Suspendu</option>
          </select>
        </div>

        <div>
          <select
            value={planFilter}
            onChange={(e) => {
              setPlanFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filtrer par plan d'abonnement"
            className="w-full h-9 rounded-md border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="">Tous les plans</option>
            <option value="gratuit">Gratuit</option>
            <option value="pro">Pro</option>
            <option value="entreprise">Entreprise</option>
            <option value="cabinet">Cabinet</option>
          </select>
        </div>

        <div className="flex items-center text-xs text-muted tabular-nums sm:justify-end">
          Total : {total} entreprise{total > 1 ? "s" : ""}
        </div>
      </div>

      {/* Table */}
      <DataTable
        columns={columns}
        data={items}
        keyExtractor={(item) => item.id}
        isLoading={isLoading}
        total={total}
        page={page}
        limit={pageSize}
        onPageChange={(newPage) => setPage(newPage)}
        emptyTitle="Aucune entreprise trouvée"
        emptyDescription="Modifiez vos critères de recherche ou réinitialisez les filtres."
      />
    </div>
  );
}
