# Implementation Plan: API Publique Ceilow (`v1`) — Facturation Certifiée e-MECeF et Moteur Comptable SYSCOHADA

**Branch**: `002-public-api-v1` | **Date**: 2026-12-10 | **Spec**: [spec.md](file:///e:/Comptia/specs/002-public-api-v1/spec.md)

**Input**: Feature specification from `/specs/002-public-api-v1/spec.md`

## Summary

Faire de Ceilow une infrastructure API de conformité fiscale e-MECeF (DGI Bénin) et comptable SYSCOHADA révisée pour ERP (ex. Odoo, pilote boulangerie Kilimandjaro), caisses POS et éditeurs SaaS partenaires. Sur le plan technique, l'architecture repose sur l'extraction des logiques métier existantes dans une couche de services partagés (`src/lib/services/`), l'isolation structurelle du Sandbox par entreprise fantôme (`is_sandbox_tenant = true`), la numérotation séquentielle atomique PostgreSQL (`SequenceCounter`), un garde d'idempotence transactionnel (`IdempotencyRecord`), une machine d'état résiliente e-MECeF (`MecefLifecycleState`, mode synchrone 15s + reprise asynchrone sans doublon), le chiffrement versionné AES-256-GCM des jetons DGI et secrets Webhooks, l'archivage immuable des PDFs fiscaux sur Cloudflare R2, une file Outbox Webhook protégée contre le SSRF et exécutée par worker cron 1 minute, ainsi qu'une interface d'administration dédiée dans `/parametres` (strictement réservée aux rôles `owner` et `admin`) et un portail développeurs public `/developers`.

## Technical Context

**Language/Version**: TypeScript 5.8.3 (mode strict), Node.js 22+
**Primary Dependencies**: Next.js (App Router, `next: latest`), React 18.3.1, Prisma 7.8.0 (`@prisma/adapter-pg`), NextAuth v5 (`^5.0.0-beta.31`), Zod 3.25.76, `@react-pdf/renderer` 4.5.1, `@aws-sdk/client-s3` (Cloudflare R2), `qrcode` 1.5.4, `lucide-react`, Tailwind CSS 3.4, `sonner`, générateur OpenAPI 3.1 depuis Zod, adaptateur Redis optionnel avec fallback mémoire fail-open
**Storage**: PostgreSQL (via Prisma ORM) pour données transactionnelles, `SequenceCounter`, `IdempotencyRecord`, `FiscalPeriod`, `WebhookDelivery`, `ApiCallLog` et `AuditLog` immuable ; Cloudflare R2 (`src/lib/storage.ts`) pour archivage immuable 10 ans des PDFs certifiés
**Testing**: Suite unitaire `npx tsx src/test/run-all-tests.ts`, tests de caractérisation des routes internes `/api/*`, tests d'intégration et de concurrence `/api/v1/*` (`src/test/api-v1/`), script d'homologation `scripts/mecef-homologation.ts`, validation statique `npx tsc --noEmit` et `pnpm build`
**Target Platform**: Serveur Node.js conteneurisé (VPS / Docker / Coolify / Railway) avec exécution de tâches planifiées toutes les minutes (cron) et navigateur web (mobile 375px+, tablette, desktop) pour `/parametres` et `/developers`
**Project Type**: Application web monolithique full-stack Next.js (App Router : BFF web `/api/*`, API contractuelle publique `/api/v1/*`, interface React SSR/Client)
**Performance Goals**: Certification e-MECeF synchrone sous 15 secondes en conditions DGI normales (bascule `202 Accepted` au-delà) ; `120 req/min` (et `500` factures/j) en clé Sandbox ; `240 req/min` en clé Production avec file de concurrence bornée à 10 appels DGI simultanés par entreprise ; zéro collision à 20+ écritures/factures concurrentes
**Constraints**: Conformité stricte e-MECeF DGI Bénin (Zéro doublon `POST /invoice`), SYSCOHADA révisé (partie double, périodes clôturées, montants XOF entiers + `Decimal(15,4)` pour quantités/prix unitaires), anti-SSRF DNS-safe sur Webhooks, zéro fuite de secrets, zéro régression sur les parcours web existants, conservation fiscale 10 ans vs purge 90j `ApiCallLog` et 45j Sandbox
**Scale/Scope**: Multi-tenant par `company_id` (réel + au plus un Sandbox fantôme par entreprise), environ 35 endpoints `/api/v1/*` + endpoints BFF `/api/settings/*`, 11 nouveaux modèles Prisma + évolutions de 6 modèles existants (et de l'enum `JournalType`), onglets `/parametres?tab=mecef` et `/parametres?tab=integrations` + portail `/developers` + écran `/oauth/authorize`

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Vérification Pré-Design (Phase 0)

| Principe / Contrainte | Évaluation | Plan d'alignement |
|---|---|---|
| I. Clarté Métier & Sobriété Visuelle Absolue | PASS | Zéro emoji, zéro `backdrop-blur`, zéro dégradé ou bordure latérale improvisée sur les composants `/parametres`, le filigrane PDF Sandbox et `/developers` |
| II. Tokens Sémantiques & Typographie | PASS | Utilisation exclusive des tokens `globals.css` (`primary`, `ink`, `success`, `warning`, `error`, `background`, `background-secondary`, `border`, `text-muted`) et `Inter` avec `tnum` dans l'app |
| III. Zéro Donnée Mockée & Vérité Données Réelles | PASS | Suppression définitive des cartes statiques mockées de `Integrations` dans [src/views/Parametres.tsx](file:///e:/Comptia/src/views/Parametres.tsx#L1083-L1185) ; alimentation exclusivement depuis Prisma et PostgreSQL |
| IV. Feedback Utilisateur, Logs & Audit Trail | PASS | Toasts `sonner`, skeletons géométriques, `ConfirmDialog` pour actions destructrices, logger serveur structuré `src/lib/observability/logger.ts` et `AuditLog` immuable distinguant acteur humain/machine |
| V. Ergonomie Mobile-First & Standards Marché | PASS | Layouts validés `375px` / `md` / `lg`, zones tactiles >= 44px, tableaux `ApiKey` / `WebhookDelivery` / `ApiCallLog` transformés en cartes empilées sous `lg` avec lignes dépliables |
| Contraintes Techniques & Format API | PASS (avec extension documentée) | TypeScript strict sans `any`, routes `/api/settings/*` au format `{ success, data, error }`, routes `/api/v1/*` incluant en plus `error_code`, `request_id` et `errors?` (voir Complexity Tracking) ; sessions web `HttpOnly` inchangées ; Bearer dédié sur `/api/v1/*` |
| Workflow Qualité (`21st`, Build, Mémoire) | PASS | Recherche MCP `21st` avant création des composants UI dans `src/components/features/api/` et `/developers`, `npx tsc --noEmit` + `pnpm build` obligatoires, mise à jour continue de `PROJECT_MEMORY.md` |

### Ré-évaluation Post-Design (Phase 1)

- Les contrats générés dans [contracts/api-v1-endpoints.md](file:///e:/Comptia/specs/002-public-api-v1/contracts/api-v1-endpoints.md), [contracts/webhooks-and-events.md](file:///e:/Comptia/specs/002-public-api-v1/contracts/webhooks-and-events.md) et [contracts/internal-settings-ui.md](file:///e:/Comptia/specs/002-public-api-v1/contracts/internal-settings-ui.md) respectent le RBAC strict (`owner` / `admin` uniquement), le masquage définitif du jeton DGI, le secret API affiché une seule fois, et les règles UX Ceilow.
- L'audit réel du dépôt `e:\Comptia` ayant révélé l'absence de `src/lib/company-suspension.ts`, `src/lib/observability/logger.ts`, `/admin` et `Subscription`, le design intègre leur création autonome et le bootstrap pilote via `scripts/create-api-key.ts` sans dépendance fantôme.
- **Statut de la porte** : **VALIDÉE** (aucune violation non justifiée).

## Project Structure

### Documentation (this feature)

```text
specs/002-public-api-v1/
├── plan.md              # Ce plan d'architecture et feuille de route (/speckit-plan)
├── research.md          # Phase 0 : consolidation des 12 décisions et écarts dépôt
├── data-model.md        # Phase 1 : modèles Prisma, contraintes et machine d'état
├── quickstart.md        # Phase 1 : scénarios exécutables de validation bout en bout
├── contracts/
│   ├── api-v1-endpoints.md      # Contrat complet /api/v1/*, scopes, codes d'erreur
│   ├── webhooks-and-events.md   # Contrat Outbox Webhooks, HMAC-SHA256, anti-SSRF
│   └── internal-settings-ui.md  # Contrat BFF /api/settings/* et exigences UI Ceilow
└── tasks.md             # Phase 2 : à générer via /speckit-tasks
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                        # Nouveaux enums/modèles + évolutions Company, Invoice, ThirdParty, AuditLog
└── migrations/                          # Migration SQL nommée add_public_api_v1

scripts/
├── create-api-key.ts                    # Bootstrap CLI sécurisé pour clés pilotes (Kilimandjaro)
└── manage-partner-app.ts                # CLI opérateur PartnerApp (créer, vérifier, désactiver) et suspension entreprise

src/
├── middleware.ts                        # Branche /api/v1/* (bypass NextAuth, maintenance, X-Request-Id, CORS restreint) + protection session /oauth/authorize
├── app/
│   ├── developers/
│   │   ├── layout.tsx                   # Métadonnées SEO portail développeurs public
│   │   └── page.tsx                     # Documentation interactive OpenAPI + guide 5 min + exemples
│   ├── oauth/
│   │   └── authorize/page.tsx           # Écran de consentement OAuth 2.0 (session owner/admin requise)
│   └── api/
│       ├── invoices/                    # BFF existant rebranché sur InvoiceService
│       ├── accounting/entries/          # BFF existant rebranché sur AccountingService (fix validation.error)
│       ├── third-parties/               # BFF existant rebranché sur ThirdPartyService
│       ├── cron/
│       │   └── api-worker/route.ts      # Cron 1 min (webhooks, réconciliation e-MECeF, purges 45j/90j)
│       ├── settings/
│       │   ├── mecef/                   # GET/PUT token chiffré (owner/admin + mdp) + POST test & NIM auto
│       │   ├── api-keys/                # CRUD clés API (presets, rotation multi-clés, expiration optionnelle)
│       │   ├── sandbox/reset/           # Réinitialisation manuelle entreprise fantôme Sandbox
│       │   ├── fiscal-periods/          # GET + POST close / reopen périodes comptables (owner/admin)
│       │   ├── webhooks/                # CRUD Webhooks, test ping, deliveries, retry dead_letter
│       │   ├── api-logs/                # Consultation paginée ApiCallLog
│       │   └── partner-links/           # Supervision/révocation consentements Partenaires SaaS (Phase 4)
│       └── v1/
│           ├── health/route.ts
│           ├── openapi.json/route.ts
│           ├── company/                 # profile + mecef/test
│           ├── third-parties/           # CRUD + batch + [id]/ledger
│           ├── invoices/                # CRUD + convert + validate + retry-mecef + mecef-logs + payments + pdf + qrcode
│           ├── accounts/                # CRUD + batch + [code]/balance
│           ├── accounting/entries/      # CRUD + validate + reverse
│           ├── vat/preview/route.ts
│           ├── reporting/               # balance-sheet + profit-loss
│           ├── webhooks/                # CRUD + test + deliveries
│           └── oauth/ & partner/        # Phase 4 : OAuth 2.0 Partenaires SaaS vérifiés
├── components/
│   ├── settings/MecefDiagnostic.tsx     # Extension saisie chiffrée DGI + sync NIM automatique
│   └── features/api/                    # UI Clés API, Webhooks, ApiCallLog, Reset Sandbox (composants 21st adaptés)
├── views/
│   └── Parametres.tsx                   # Remplacement onglet Integrations statique + garde owner/admin
├── lib/
│   ├── crypto.ts                        # AES-256-GCM versionné v1: avec company_id en AAD
│   ├── company-suspension.ts            # Vérification temps réel Company.is_suspended
│   ├── api-v1-response.ts               # Enveloppe v1 unifiée + pagination curseur + request_id
│   ├── api-v1-auth.ts                   # requireApiAuth (Bearer API Key / OAuth2, scopes, IP allowlist, target_company_id)
│   ├── idempotency.ts                   # IdempotencyGuard transactionnel (lock processing, replay, 409)
│   ├── sequence.ts                      # nextSequenceNumber atomique sur SequenceCounter
│   ├── rate-limit.ts                    # Adaptateur Redis + fallback mémoire fail-open + file DGI
│   ├── webhook-security.ts              # Garde SSRF DNS-safe + signature HMAC-SHA256
│   ├── openapi.ts                       # Génération OpenAPI 3.1 depuis schémas Zod
│   ├── observability/logger.ts          # Logger structuré serveur + batch async ApiCallLog
│   ├── pdf-templates/InvoicePDF.tsx     # Ajout filigrane diagonal SIMULATION en mode Sandbox
│   ├── mecef.ts                         # Correctifs paymentMap Mobile Money + config DGI par entreprise
│   ├── accounting.ts                    # Rebranchement nextEntryReference sur SequenceCounter
│   ├── validators.ts & validators/api-v1.ts
│   └── services/
│       ├── third-party.service.ts
│       ├── invoice.service.ts
│       ├── accounting.service.ts
│       ├── pdf.service.ts               # renderToBuffer + archive R2 SHA-256 immuable
│       ├── mecef-state-machine.service.ts # Synchrone 15s + reprise GET /invoice/{uid} + découplage paiement/écriture
│       ├── sandbox-provisioner.service.ts # Création paresseuse + reset + purge 45j
│       └── webhook-outbox.service.ts    # Insertion transactionnelle Outbox + dispatch & backoff
└── test/
    ├── characterization/                # Non-régression routes web /api/* avant/après refactoring
    └── api-v1/                          # Concurrence, pannes DGI, anti-IDOR, Sandbox, SSRF, OpenAPI, non-fuite
```

**Structure Decision**: Conserver l'architecture monolithique modulaire Next.js App Router existante de `e:\Comptia` en isolant le domaine métier partagé dans `src/lib/services/` afin d'alimenter à parité les routes BFF web (`/api/*`, inchangées pour les utilisateurs finaux) et la passerelle contractuelle `/api/v1/*`.

## Phased Execution Roadmap

1. **Phase 0 — Caractérisation, Assainissement & Services Partagés** : Tests de caractérisation sur `/api/invoices`, `/api/invoices/[id]/convert`, `/api/invoices/[id]/pay`, `/api/accounting/entries`, `/api/third-parties` ; correction des bugs existants (`validation.error` dans `entries/route.ts`, `paymentMap` Mobile Money dans `mecef.ts`, unification `CreateInvoiceSchema`) ; extraction vers `ThirdPartyService`, `InvoiceService`, `AccountingService`, `PdfService` (avec filigrane Sandbox et archivage R2) ; rebranchement des routes `/api/*` sans régression.
2. **Phase 1 — Schéma DB, Sandbox Fantôme, Chiffrement & Machine d'État e-MECeF** : Migration `prisma/schema.prisma`, `src/lib/crypto.ts` (AES-256-GCM AAD), `src/lib/sequence.ts` (`SequenceCounter`), `src/lib/company-suspension.ts`, `SandboxProvisioner`, `MecefStateMachine` (synchrone 15s, reprise sans doublon, extraction auto NIM, découplage paiement/écriture selon Clarifications Q2 & Q4), extension sécurisée de `MecefDiagnostic.tsx` + `/api/settings/mecef` réservé à `owner`/`admin`.
3. **Phase 2a — MVP Passerelle `/api/v1` (Prêt Pilote Kilimandjaro)** : Mise à jour `src/middleware.ts`, `api-v1-auth.ts`, `IdempotencyGuard`, `rate-limit.ts` fail-open, `observability/logger.ts`, endpoints `health`, `company`, `third-parties/*`, `invoices/*` (proformas, conversion, factures, avoirs plafonnés, paiements Mobile Money, PDF immuable, QR code POS, retry & logs) + script CLI `scripts/create-api-key.ts`.
4. **Phase 2b — Moteur Comptable SYSCOHADA Public & Interface Intégrations Complète** : Endpoints `accounts/*`, `accounting/entries/*` (garde `FiscalPeriod` et journal `od`), `vat/preview`, `reporting/*` ; remplacement des cartes factices de `src/views/Parametres.tsx` par les composants réels (`src/components/features/api/` après recherche MCP `21st`) gérant clés multi-rotation/expiration optionnelle, journaux `ApiCallLog` et reset Sandbox pour `owner`/`admin` uniquement.
5. **Phase 3 — Webhooks Sortants SSRF-Safe, Cron Worker 1 Min & Portail Développeurs** : Outbox `WebhookDelivery`, garde SSRF DNS-safe + HMAC-SHA256, route cron `/api/cron/api-worker`, endpoints `/api/v1/webhooks/*`, UI Webhooks dans Paramètres, génération `/api/v1/openapi.json` depuis Zod et page publique `/developers`.
6. **Phase 4 — Mode Partenaire SaaS Connect (OAuth 2.0) & Volet Juridique** : `PartnerApp`, `PartnerCompanyLink`, `PartnerAccessToken`, flux OAuth 2.0 complet avec consentement `owner`/`admin`, finalisation validation DGI SFE, CGU API et avenant sous-traitance APDP Bénin avant ouverture publique généralisée.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

| Violation / Extension | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| Enveloppe d'erreur `/api/v1/*` enrichie (`error_code`, `request_id`, `errors`) et auth `Bearer` (au lieu du seul cookie NextAuth et des 3 champs nus) | Les ERP/POS tiers fonctionnent en machine-à-machine sans navigateur et ont besoin de codes d'erreur programmables stables et d'un `request_id` de support ; `success`, `data` et `error` restent 100 % préservés | Réutiliser les cookies de session navigateur ou retourner uniquement un libellé texte français casserait l'automatisation des intégrateurs tiers |
| Provisionnement d'une entreprise fantôme Sandbox (`is_sandbox_tenant = true`) | Isole structurellement 100 % des requêtes comptables, TVA, lettrage et reporting par `company_id` sans risquer qu'un oubli de filtre pollue la comptabilité réelle | Ajouter un booléen `is_sandbox` sur plus de 10 tables existantes multiplie le risque de fuite inter-environnements lors d'évolutions futures |
