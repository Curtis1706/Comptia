"use client";

import React, { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import type { OpenApiPathItem } from "@/components/features/developers/DeveloperGuideInteractive";
import {
  DeveloperDocsContent,
  InlineCopyButton,
} from "@/components/features/developers/DeveloperDocsContent";
import {
  DOC_GROUPS,
  DOC_PAGES,
  ERROR_CODE_ROWS,
  type DocPageId,
  type DocPageMeta,
} from "@/components/features/developers/docs-data";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Building2,
  ChevronLeft,
  ChevronRight,
  Code2,
  CreditCard,
  FileJson,
  FileText,
  FlaskConical,
  KeyRound,
  Link2,
  ListChecks,
  Menu,
  MessageCircle,
  Printer,
  Search,
  Sparkles,
  Webhook,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

const PAGE_ICONS: Record<DocPageId, typeof BookOpen> = {
  welcome: Sparkles,
  authentication: KeyRound,
  responses: FileJson,
  errors: AlertTriangle,
  sandbox: FlaskConical,
  webhooks: Webhook,
  invoices: FileText,
  "print-share": Printer,
  "payments-credits": CreditCard,
  "multi-entity": Building2,
  references: ListChecks,
  accounting: BookOpen,
  oauth: Link2,
  openapi: Code2,
};

const VALID_IDS = new Set<string>(DOC_PAGES.map((p) => p.id));

export function DeveloperDocsShell({
  openApiVersion,
  pathItems,
}: {
  openApiVersion: string;
  pathItems: OpenApiPathItem[];
}) {
  const searchParams = useSearchParams();
  const initialParam = searchParams.get("page");
  const initialPage: DocPageId =
    initialParam && VALID_IDS.has(initialParam)
      ? (initialParam as DocPageId)
      : "welcome";

  const [activePageId, setActivePageId] = useState<DocPageId>(initialPage);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const param = searchParams.get("page");
    if (param && VALID_IDS.has(param)) {
      setActivePageId(param as DocPageId);
    }
  }, [searchParams]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const currentIndex = DOC_PAGES.findIndex((p) => p.id === activePageId);
  const activePage: DocPageMeta = DOC_PAGES[currentIndex >= 0 ? currentIndex : 0];
  const prevPage = currentIndex > 0 ? DOC_PAGES[currentIndex - 1] : null;
  const nextPage =
    currentIndex >= 0 && currentIndex < DOC_PAGES.length - 1
      ? DOC_PAGES[currentIndex + 1]
      : null;

  const navigateTo = (id: DocPageId) => {
    setActivePageId(id);
    setMobileMenuOpen(false);
    setSearchOpen(false);
    if (typeof window !== "undefined") {
      const nextUrl = new URL(window.location.href);
      if (id === "welcome") {
        nextUrl.searchParams.delete("page");
      } else {
        nextUrl.searchParams.set("page", id);
      }
      window.history.replaceState({}, "", nextUrl.toString());
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pageMatches = DOC_PAGES.filter(
      (p) =>
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.searchKeywords.toLowerCase().includes(q)
    );
    const routeMatches = q
      ? pathItems
          .filter(
            (r) =>
              r.path.toLowerCase().includes(q) ||
              r.operations.some((o) => o.summary.toLowerCase().includes(q))
          )
          .slice(0, 6)
      : [];
    const errorMatches = q
      ? ERROR_CODE_ROWS.filter(
          (e) =>
            e.code.toLowerCase().includes(q) || e.cause.toLowerCase().includes(q)
        ).slice(0, 4)
      : [];
    return { pageMatches, routeMatches, errorMatches };
  }, [searchQuery, pathItems]);

  const currentShareUrl =
    activePage.id === "welcome"
      ? "https://ceilow.com/developers"
      : `https://ceilow.com/developers?page=${activePage.id}`;

  const renderSidebarNav = () => (
    <nav aria-label="Navigation documentation API" className="space-y-6 py-4 px-3">
      {DOC_GROUPS.map((group) => (
        <div key={group.id} className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-muted">
            {group.label}
          </p>
          {group.pages.map((pid) => {
            const meta = DOC_PAGES.find((p) => p.id === pid);
            if (!meta) return null;
            const Icon = PAGE_ICONS[pid] || FileText;
            const isActive = activePageId === pid;
            return (
              <button
                key={pid}
                type="button"
                onClick={() => navigateTo(pid)}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "w-full min-h-[44px] px-3 py-2 rounded-lg flex items-center gap-2.5 text-left text-xs transition-colors cursor-pointer",
                  isActive
                    ? "bg-primary/20 text-ink font-semibold"
                    : "text-muted hover:text-ink hover:bg-background-secondary"
                )}
              >
                <Icon
                  className={cn("w-4 h-4 shrink-0", isActive ? "text-ink" : "text-muted")}
                  aria-hidden="true"
                />
                <span className="truncate">{meta.title}</span>
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen flex flex-col bg-background text-ink font-sans tabular-nums">
      {/* Topbar fixe sobre style documentation */}
      <header className="sticky top-0 z-40 h-16 border-b border-border bg-background">
        <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Ouvrir le menu documentation"
              className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-border text-ink hover:bg-background-secondary cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>

            <Link
              href="/"
              className="flex items-center gap-2.5 shrink-0"
              title="Accueil Ceilow"
            >
              <Image
                src="/logo/ceilow_web_sombre.svg"
                alt="Ceilow"
                width={110}
                height={28}
                className="h-6 w-auto dark:hidden"
                priority
              />
              <Image
                src="/logo/ceilow_web_jaune.svg"
                alt="Ceilow"
                width={110}
                height={28}
                className="h-6 w-auto hidden dark:block"
                priority
              />
            </Link>

            <span className="hidden sm:inline-flex items-center rounded-md border border-border bg-background-secondary px-2 py-0.5 text-[11px] font-semibold text-ink">
              Developpeurs v1
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden md:flex items-center gap-1 text-xs">
              <Link
                href="/parametres?tab=integrations"
                className="min-h-[44px] px-3 inline-flex items-center rounded-lg text-muted hover:text-ink hover:bg-background-secondary transition-colors"
              >
                Tableau de bord
              </Link>
              <a
                href="/api/v1/openapi.json?download=1"
                download="ceilow-api-v1-openapi.json"
                className="min-h-[44px] px-3 inline-flex items-center rounded-lg text-muted hover:text-ink hover:bg-background-secondary transition-colors"
              >
                OpenAPI JSON
              </a>
              <Link
                href="/"
                className="min-h-[44px] px-3 inline-flex items-center rounded-lg text-muted hover:text-ink hover:bg-background-secondary transition-colors"
              >
                Site web
              </Link>
            </div>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="min-h-[44px] px-3 inline-flex items-center gap-2 rounded-lg border border-border bg-background-secondary text-xs text-muted hover:text-ink transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Rechercher dans la doc...</span>
              <span className="sm:hidden">Rechercher</span>
              <kbd className="hidden lg:inline-block rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted">
                Ctrl K
              </kbd>
            </button>
          </div>
        </div>
      </header>

      {/* Grille 3 colonnes */}
      <div className="flex-1 w-full max-w-[1440px] mx-auto flex min-w-0">
        {/* Sidebar gauche Desktop */}
        <aside className="hidden lg:block w-64 shrink-0 border-r border-border sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto bg-background">
          {renderSidebarNav()}
        </aside>

        {/* Contenu principal */}
        <main className="flex-1 min-w-0 px-4 sm:px-8 lg:px-12 py-8">
          <div className="max-w-3xl mx-auto space-y-8 min-w-0">
            {/* Fil d'Ariane + Copier */}
            <div className="space-y-4 pb-6 border-b border-border">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs text-muted">
                  <span>Documentation</span>
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{activePage.groupLabel}</span>
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="text-ink font-medium">{activePage.title}</span>
                </div>
                <InlineCopyButton text={currentShareUrl} label="Copier le lien" />
              </div>

              <div className="space-y-2">
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink tracking-tight">
                  {activePage.title}
                </h1>
                <p className="text-sm sm:text-base text-muted leading-relaxed">
                  {activePage.subtitle}
                </p>
              </div>
            </div>

            {/* Corps de la page active */}
            <DeveloperDocsContent
              pageId={activePage.id}
              openApiVersion={openApiVersion}
              pathItems={pathItems}
              onNavigate={navigateTo}
            />

            {/* Cartes Precedent / Suivant */}
            <div className="pt-8 border-t border-border grid grid-cols-1 sm:grid-cols-2 gap-3">
              {prevPage ? (
                <button
                  type="button"
                  onClick={() => navigateTo(prevPage.id)}
                  className="min-h-[60px] rounded-xl border border-border bg-background-secondary p-4 flex items-center justify-between gap-3 text-left hover:border-ink transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
                  <div className="min-w-0 flex-1 text-right sm:text-left">
                    <span className="block text-[11px] text-muted">Precedent</span>
                    <span className="block text-xs font-semibold text-ink truncate">
                      {prevPage.title}
                    </span>
                  </div>
                </button>
              ) : (
                <div className="hidden sm:block" />
              )}

              {nextPage && (
                <button
                  type="button"
                  onClick={() => navigateTo(nextPage.id)}
                  className="min-h-[60px] rounded-xl border border-border bg-background-secondary p-4 flex items-center justify-between gap-3 text-left hover:border-ink transition-colors cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <span className="block text-[11px] text-muted">Suivant</span>
                    <span className="block text-xs font-semibold text-ink truncate">
                      {nextPage.title}
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Pied compact */}
            <footer className="pt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <span>API Ceilow v1 (OpenAPI {openApiVersion})</span>
              <div className="flex flex-wrap items-center gap-4">
                <a
                  href="https://wa.me/2290162789305"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-ink underline"
                >
                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  WhatsApp +229 01 62 78 93 05
                </a>
                <a href="mailto:contact@ceilow.com" className="hover:text-ink underline">
                  contact@ceilow.com
                </a>
              </div>
            </footer>
          </div>
        </main>

        {/* Sommaire colonne droite Desktop XL */}
        <aside className="hidden xl:block w-56 shrink-0 sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto py-8 px-4">
          <div className="space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sur cette page</span>
            </p>
            <ul className="space-y-1 text-xs">
              {activePage.toc.map((item) => (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    className="block py-1.5 text-muted hover:text-ink transition-colors"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      {/* Tiroir navigation mobile < lg */}
      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu documentation mobile"
          className="fixed inset-0 z-50 lg:hidden flex"
        >
          <div
            className="fixed inset-0 bg-ink/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full bg-background border-r border-border flex flex-col">
            <div className="h-16 px-4 border-b border-border flex items-center justify-between">
              <span className="text-sm font-bold text-ink">Documentation API</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fermer le menu"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-border text-ink cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {renderSidebarNav()}
              <div className="p-4 border-t border-border space-y-2 text-xs">
                <Link
                  href="/parametres?tab=integrations"
                  className="min-h-[44px] px-3 rounded-lg border border-border bg-background-secondary flex items-center font-semibold text-ink"
                >
                  Ouvrir mon espace Integrations
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fenetre recherche rapide Ctrl+K */}
      {searchOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Rechercher dans la documentation"
          className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-16 sm:pt-24"
        >
          <div
            className="fixed inset-0 bg-ink/40"
            onClick={() => setSearchOpen(false)}
          />
          <div className="relative z-10 w-full max-w-xl rounded-xl border border-border bg-background overflow-hidden">
            <div className="p-3 border-b border-border flex items-center gap-2">
              <Search className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher une page, route (/webhooks) ou erreur (MECEF_IFU_MISMATCH)..."
                className="flex-1 min-h-[44px] bg-transparent text-sm text-ink placeholder:text-muted focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Fermer la recherche"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-border text-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4 text-xs">
              {searchResults.pageMatches.length === 0 &&
              searchResults.routeMatches.length === 0 &&
              searchResults.errorMatches.length === 0 ? (
                <p className="p-6 text-center text-muted">
                  Aucun resultat pour cette recherche.
                </p>
              ) : (
                <>
                  {searchResults.pageMatches.length > 0 && (
                    <div className="space-y-1">
                      <p className="px-2 text-[11px] font-bold uppercase text-muted">Pages</p>
                      {searchResults.pageMatches.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => navigateTo(p.id)}
                          className="w-full min-h-[44px] px-3 py-2 rounded-lg flex flex-col items-start text-left hover:bg-background-secondary cursor-pointer"
                        >
                          <span className="font-semibold text-ink">{p.title}</span>
                          <span className="text-[11px] text-muted line-clamp-1">{p.subtitle}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.errorMatches.length > 0 && (
                    <div className="space-y-1">
                      <p className="px-2 text-[11px] font-bold uppercase text-muted">Codes d&apos;erreur</p>
                      {searchResults.errorMatches.map((err) => (
                        <button
                          key={err.code}
                          type="button"
                          onClick={() => navigateTo("errors")}
                          className="w-full min-h-[44px] px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-left hover:bg-background-secondary cursor-pointer"
                        >
                          <code className="font-mono font-semibold text-ink">{err.code}</code>
                          <span className="text-[11px] text-muted">HTTP {err.status}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.routeMatches.length > 0 && (
                    <div className="space-y-1">
                      <p className="px-2 text-[11px] font-bold uppercase text-muted">Routes OpenAPI</p>
                      {searchResults.routeMatches.map((r) => (
                        <button
                          key={r.path}
                          type="button"
                          onClick={() => navigateTo("openapi")}
                          className="w-full min-h-[44px] px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-left hover:bg-background-secondary cursor-pointer"
                        >
                          <code className="font-mono text-ink truncate">{r.path}</code>
                          <span className="text-[11px] text-muted shrink-0">
                            {r.operations.map((o) => o.method.toUpperCase()).join(", ")}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
