"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { Search, Users, RefreshCw, Eye, Shield } from "lucide-react";
import { DataTable, Column } from "@/components/admin/DataTable";
import { StatusBadge, StatusVariant } from "@/components/admin/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface UserListItem {
  id: string;
  name: string;
  email: string;
  role: string;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
  company: {
    id: string;
    name: string;
    ifu: string;
    is_suspended: boolean;
  };
}

export default function AdminUsersPage() {
  const [items, setItems] = useState<UserListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [isLoading, setIsLoading] = useState(true);

  // Filtres
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(handler);
  }, [search]);

  const loadUsers = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("pageSize", String(pageSize));
      if (debouncedSearch.trim()) params.set("q", debouncedSearch.trim());
      if (roleFilter) params.set("role", roleFilter);
      if (statusFilter) params.set("status", statusFilter);

      const res = await fetch(`/api/admin/users?${params.toString()}`);
      const json = await res.json();
      if (json.success && json.data) {
        setItems(json.data.items || []);
        setTotal(json.data.total || 0);
      }
    } catch (err) {
      console.error("Erreur chargement utilisateurs :", err);
    } finally {
      setIsLoading(false);
    }
  }, [page, pageSize, debouncedSearch, roleFilter, statusFilter]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const getRoleVariant = (role: string): StatusVariant => {
    switch (role) {
      case "owner":
        return "primary";
      case "admin":
        return "warning";
      case "accountant":
      case "expert":
        return "neutral";
      default:
        return "neutral";
    }
  };

  const columns: Column<UserListItem>[] = [
    {
      key: "name",
      header: "Utilisateur",
      render: (u) => (
        <div>
          <Link
            href={`/admin/users/${u.id}`}
            className="font-medium text-ink hover:text-primary transition-colors"
          >
            {u.name}
          </Link>
          <div className="text-xs text-muted font-mono">{u.email}</div>
        </div>
      ),
    },
    {
      key: "company",
      header: "Entreprise",
      render: (u) => (
        <div>
          <Link
            href={`/admin/companies/${u.company.id}`}
            className="text-xs font-medium text-ink hover:underline"
          >
            {u.company.name}
          </Link>
          <div className="text-2xs text-muted font-mono">IFU: {u.company.ifu}</div>
        </div>
      ),
    },
    {
      key: "role",
      header: "Rôle",
      render: (u) => (
        <span className="capitalize text-xs font-medium text-ink bg-background px-2.5 py-0.5 rounded-full border border-border">
          {u.role}
        </span>
      ),
    },
    {
      key: "status",
      header: "Statut",
      render: (u) => (
        <StatusBadge
          label={u.is_active ? "Actif" : "Inactif"}
          variant={u.is_active ? "success" : "error"}
        />
      ),
    },
    {
      key: "last_login_at",
      header: "Dernière connexion",
      render: (u) => {
        if (!u.last_login_at) return <span className="text-xs text-muted">—</span>;
        const d = new Date(u.last_login_at);
        return (
          <span className="text-xs tabular-nums text-muted">
            {d.toLocaleDateString("fr-FR")} à {d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
          </span>
        );
      },
    },
    {
      key: "created_at",
      header: "Inscription",
      render: (u) => {
        const d = new Date(u.created_at);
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
      render: (u) => (
        <div className="text-right">
          <Link href={`/admin/users/${u.id}`}>
            <Button variant="outline" size="sm" className="h-8 border-border text-xs gap-1.5">
              <Eye className="h-3.5 w-3.5" />
              Profil & Accès
            </Button>
          </Link>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Utilisateurs</h1>
          <p className="text-sm text-muted">
            Gestion transversale des comptes utilisateurs sur l'ensemble des locataires Ceilow.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => loadUsers()}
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
            placeholder="Rechercher nom, email, entreprise..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-9 text-xs bg-background border-border text-ink"
          />
        </div>

        <div>
          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filtrer par rôle"
            className="w-full h-9 rounded-md border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="">Tous les rôles</option>
            <option value="owner">Propriétaire (owner)</option>
            <option value="admin">Administrateur (admin)</option>
            <option value="accountant">Comptable (accountant)</option>
            <option value="cashier">Caissier (cashier)</option>
            <option value="hr">Ressources humaines (hr)</option>
            <option value="expert">Expert-comptable (expert)</option>
            <option value="viewer">Lecteur seul (viewer)</option>
          </select>
        </div>

        <div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filtrer par statut utilisateur"
            className="w-full h-9 rounded-md border border-border bg-background px-3 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="">Tous les statuts</option>
            <option value="active">Actif</option>
            <option value="inactive">Inactif / Désactivé</option>
          </select>
        </div>

        <div className="flex items-center text-xs text-muted tabular-nums sm:justify-end">
          Total : {total} utilisateur{total > 1 ? "s" : ""}
        </div>
      </div>

      <DataTable
        columns={columns}
        data={items}
        keyExtractor={(item) => item.id}
        isLoading={isLoading}
        total={total}
        page={page}
        limit={pageSize}
        onPageChange={(newPage) => setPage(newPage)}
        emptyTitle="Aucun utilisateur trouvé"
        emptyDescription="Modifiez vos critères de recherche ou réinitialisez les filtres."
      />
    </div>
  );
}
