# Implementation Plan: Contrôle d'accès, facturation dédiée et quotas de l'API Ceilow

**Branch**: `003-api-billing-access` | **Date**: 2026-12-13 | **Spec**: [spec.md](file:///e:/Comptia/specs/003-api-billing-access/spec.md)

**Input**: Feature specification from `/specs/003-api-billing-access/spec.md`

## Summary

Séparer l'accès et la facturation de l'API de l'abonnement SaaS Ceilow. Le Sandbox reste libre (500 factures simulées par jour, réglable). La Production est verrouillée derrière une demande approuvée par le Super-Admin, un forfait propre à chaque client (13 000 FCFA par mois ou 130 000 FCFA par an par défaut, 5 000 factures incluses, 3 FCFA par facture en dépassement sans jamais couper la caisse), un essai unique de 7 jours par IFU, trois jours de grâce puis suspension, et une validation de paiement par capture et référence. Un partenaire Option A obtient les clés de ses nouveaux établissements immédiatement, sans nouvel essai, avec contrôle de paiement a posteriori. Un cockpit Super-Admin unifié suit demandes, tarifs, paiements, consommation et activité API.

Approche technique : nouveaux modèles Prisma dédiés, contrôles ajoutés à la création de clé et à `requireApiAuth`, comptage mensuel matérialisé, extension du cron existant, stockage des preuves sur R2, extension de la page `/admin/api` et de l'onglet Intégrations.

## Technical Context

**Language/Version**: TypeScript strict, Next.js 16 (App Router, Route Handlers), React 19 côté Next, Node.js 26

**Primary Dependencies**: Prisma 7 (`@prisma/adapter-pg`), NextAuth v5, Zod, `@aws-sdk/client-s3` (R2), Resend (REST), Tailwind CSS, Lucide React, TanStack Query

**Storage**: PostgreSQL (Coolify) pour les données, Cloudflare R2 pour les captures de paiement, Redis ou PostgreSQL pour le limiteur de débit

**Testing**: `npx tsc --noEmit`, `pnpm build`, scénarios de `quickstart.md`, scripts `tsx` ciblés ; suite existante `pnpm test:unit`

**Target Platform**: Vercel (Hobby) pour l'application, Uptime Kuma sur Coolify pour l'appel minute du cron

**Project Type**: Application web full-stack (SaaS comptable)

**Performance Goals**: décision d'accès évaluée à chaque appel API sans requête supplémentaire coûteuse (une lecture indexée sur `ApiAccessSubscription`), affichage du relevé en moins d'une seconde grâce à `ApiMonthlyUsageSnapshot`

**Constraints**: aucune coupure de caisse au dépassement de volume ; format de réponse `{ success, data, error }` ; aucun secret exposé ; captures jamais publiques ; mobile-first ; zéro donnée simulée

**Scale/Scope**: quelques centaines d'établissements à court terme, jusqu'à plusieurs milliers de factures certifiées par établissement et par mois

## Constitution Check

*GATE: validé avant la recherche, revalidé après la conception.*

| Principe | Verdict | Justification |
|----------|---------|---------------|
| I. Clarté métier et sobriété visuelle | Conforme | Deux blocs simples, outils techniques repliés, aucun emoji ni effet décoratif |
| II. Tokens sémantiques et typographie | Conforme | Tokens `bg-background`, `text-ink`, `border-border`, `bg-primary/10` ; Inter en application |
| III. Zéro donnée mockée | Conforme | Toutes les données viennent de Prisma et des routes authentifiées ; coordonnées de paiement lues depuis `SystemConfig` |
| IV. Feedback, journaux et audit immuable | Conforme | Toast sur chaque action, spinner sur chaque bouton, `runAdminMutation` pour toute décision, logs structurés |
| V. Mobile-first et standards du marché | Conforme | Cibles de 44 px, cartes empilées sous `lg`, confirmation modale avant révocation, wizard en trois étapes |
| Contraintes techniques | Conforme | TypeScript strict, format de réponse unique, cookies `HttpOnly`, build vérifié avant livraison |

Aucune violation : section Complexity Tracking vide.

## Project Structure

### Documentation (this feature)

```text
specs/003-api-billing-access/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── api-contracts.md
├── checklists/
│   └── requirements.md
└── tasks.md             # produit par /speckit-tasks
```

### Source Code (repository root)

```text
prisma/
└── schema.prisma                                   # nouveaux enums, 5 modèles, extensions SystemConfig, PartnerApp, AdminAuditAction

scripts/
└── backfill-api-access.ts                          # reprise des comptes existants (FR-019)

src/lib/
├── services/
│   ├── api-access.service.ts                       # état d'accès, essai par IFU, héritage partenaire, grâce, suspension
│   ├── api-billing.service.ts                      # tarifs, validation de preuve, prolongation de période
│   └── api-usage.service.ts                        # comptage mensuel et snapshots
├── validators/api-access.ts                        # schémas Zod
├── api-v1-auth.ts                                  # contrôles live et Sandbox ajoutés
├── rate-limit.ts                                   # plafond Sandbox par client
└── email.ts                                        # modèles d'e-mails d'accès, preuve, relances, quotas

src/app/api/
├── settings/
│   ├── api-access/route.ts                         # GET état
│   ├── api-access/request/route.ts                 # POST demande
│   ├── api-payments/route.ts                       # GET et POST preuves
│   └── api-keys/route.ts                           # contrôles live ajoutés
├── admin/api-billing/
│   ├── route.ts                                    # GET cockpit
│   ├── requests/[id]/route.ts                      # approuver ou refuser
│   ├── subscriptions/[companyId]/route.ts          # modifier, révoquer, bloquer
│   ├── payments/[id]/route.ts                      # valider ou refuser
│   ├── payments/[id]/proof/route.ts                # lecture sécurisée de la capture
│   └── payment-config/route.ts                     # coordonnées de paiement
└── cron/api-worker/route.ts                        # transitions, relances, quotas

src/components/features/api/
├── ApiAccessPanel.tsx                              # blocs Test et Réel, parcours en 3 étapes
├── ApiAccessRequestDialog.tsx
├── ApiPaymentProofForm.tsx
└── ApiUsageMeter.tsx

src/app/(admin)/admin/api/page.tsx                  # onglets du cockpit
src/components/admin/api/                           # tableaux demandes, clients, preuves, relevés
```

**Structure Decision**: application Next.js unique existante. Les nouveaux services regroupent la logique métier ; les routes restent minces et valident par Zod. Les composants client sont rangés dans `components/features/api/`, les composants du cockpit dans `components/admin/api/`. Les composants UI génériques (tableau, carte, jauge) sont d'abord recherchés via le MCP `21st`.

## Complexity Tracking

Aucune violation de la constitution à justifier.
