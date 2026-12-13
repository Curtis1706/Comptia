# Implementation Plan: Gestion multi-IFU, filiales e-MECeF et capacites completes de facturation API

**Branch**: `004-api-multientity-and-capabilities` | **Date**: `2026-12-13` | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/004-api-multientity-and-capabilities/spec.md`

## Summary

Cette iteration dote l'API Publique Ceilow v1 et son espace `Parametres > Integrations` d'une gestion multi-etablissements (IFU distincts) et multi-filiales (meme IFU, point de vente/NIM et jeton e-MECeF dedies ou herites), entierement separee de la comptabilite web Ceilow. Chaque profil fiscal (`ApiFiscalProfile`) dispose de sa propre validation DGI stricte IFU/jeton avec demarche guidee en cas d'erreur, de sa reprise explicite en 1 clic du jeton Ceilow web si l'IFU correspond, et d'une facturation autonome activee des depot de preuve de paiement (avec controle et revocation isolee en 1 clic cote Super-Admin). En complement, l'API v1 et le Sandbox livrent le contenu QR brut ESC/POS (`qr_code_raw`), les 3 formats imprimables (`80 mm`, `58 mm`, `A4`) tagues filiale/caissier, les liens publics temporaires et revocables (`/public/invoices/[token]`), l'envoi d'e-mail via API, la route de suivi consommation (`GET /api/v1/usage`) et un testeur visuel Sandbox sans outil externe.

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node.js 20+, Next.js App Router (`next: latest`), React `18.3.1`
**Primary Dependencies**: Prisma `7.8.0` (`@prisma/client`, `@prisma/adapter-pg`, `pg`), NextAuth `5.0.0-beta.31`, Zod `3.25.76`, `@react-pdf/renderer` `4.5.1`, `qrcode` `1.5.4`, Resend HTTP API (`src/lib/email.ts`), AWS S3 SDK (`@aws-sdk/client-s3` vers Cloudflare R2), `ioredis`, Tailwind CSS, Lucide React
**Storage**: PostgreSQL (Coolify `191.218.165.180:5435`, pool `pg`) + stockage objet S3 / Cloudflare R2 (`src/lib/storage.ts`) + cache Redis optionnel
**Testing**: Typecheck strict (`npx tsc --noEmit`), Build de production Next.js (`pnpm build`), suite unitaire (`pnpm test:unit`), verification DGI (`pnpm mecef:homologation`) et scenarios bout-en-bout (`quickstart.md`)
**Target Platform**: Application web responsive (Mobile-First 375px -> Desktop 1280px+) + API REST HTTP JSON / PDF / Text deployee sur Vercel / Node.js
**Project Type**: Full-stack Web Application & Public REST API v1 (Next.js App Router monolithique avec Route Handlers)
**Performance Goals**: `< 1 s` sur `GET /api/v1/usage`, generation liens temporaires et routage profil ; budget synchrone DGI e-MECeF de `15 s` avec bascule asynchrone/cron securisee ; ZERO layout shift via skeletons geometriques
**Constraints**: Charte Ceilow stricte (tokens semantiques uniquement, zero hex en dur, zero emoji, zero `backdrop-blur`, zero bordure d'accent asymetrique, police Inter `tnum`, composants recherches via `21st` MCP avant creation), enveloppe API `{ success, data, error }`, piste d'audit immuable, aucune donnee mockee, DDL PostgreSQL 100 % additif
**Scale/Scope**: ~30 fichiers impactes (schema Prisma additif, 5 services metier, 7 endpoints `/api/v1/*`, 2 endpoints publics `/public/*`, 7 endpoints `/api/settings/*`, 2 endpoints `/api/admin/*`, 6 composants UI client/admin)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Evaluation Pre-Design (Phase 0)

| Principe Constitution | Exigence applicable | Statut | Alignement |
| --- | --- | --- | --- |
| I. Clarte Metier & Sobriete | Zero emoji, zero glassmorphisme, zero bordure decorative, action > decoration | PASS | Tous les composants (`ApiProfilesManager`, `SandboxVisualTester`, `/public/invoices/[token]`) utilisent uniquement Lucide React + surfaces pures |
| II. Tokens Semantiques & Typo | Zero hex en dur (`#...`), zero `gray-*`, Inter `tnum` | PASS | Tokens `bg-primary`, `text-ink`, `bg-background-secondary`, `border-border`, `text-muted`, `text-success-deep`, `text-warning-deep`, `text-destructive-deep` |
| III. Zero Donnee Mockee | 100 % Prisma + Route Handlers reels | PASS | `SandboxVisualTester` appelle un vrai endpoint `POST /api/settings/api-sandbox/test-invoice` sur le tenant Sandbox PostgreSQL |
| IV. Feedback, Logs & Audit | Toast + skeleton/spinner + logger structure + `AuditLog` / `AdminAuditLog` | PASS | Toutes les mutations (profils, import jeton web, envoi e-mail API, revocation Super-Admin) journalisent dans l'audit trail et affichent toasts et loaders |
| V. Mobile-First & Ergonomie | Valide 375px / tablette / desktop, wizard pour flux sequentiel, tableaux pliables | PASS | Creation/edition profil + preuve en wizard 3 etapes (`ApiProfileWizardModal`), tableau historique API pliable et cartes empilees sous `lg` |
| Contraintes Backend & API | Format `{ success, data, error }`, TS strict, NextAuth / Bearer auth, `credentials: 'include'` | PASS | Toutes les nouvelles routes internes et `/api/v1/*` utilisent `successJson`/`apiV1Success` et des schemas Zod stricts |
| Workflow Composants & Build | Recherche MCP `21st` avant UI custom ; `tsc --noEmit` + `pnpm build` | PASS | Planifie explicitement dans les contrats UI |

### Evaluation Post-Design (apres Phase 1)

- **Gate 1 (Isolation comptable multi-IFU)**: Verifie dans [data-model.md](./data-model.md) (`ApiFiscalProfile.sync_to_web_accounting` + `Invoice.is_web_accounting_synced`) et [research.md](./research.md) (R4). Aucune facture d'un IFU different ne peut penetrer le grand livre SYSCOHADA. -> **PASS**
- **Gate 2 (Secret & conformite DGI)**: Chiffrement AES-256-GCM dedie par `(profile.id, "api_mecef")`, validation IFU stricte sur `GET /api/info/status`, hash SHA-256 pour `ApiInvoicePublicLink`, aucune fuite dans les reponses ou logs. -> **PASS**
- **Gate 3 (Compatibilite descendante BDD & API `003`)**: Tous les ajouts Prisma sont additifs (`nullable` ou avec `@default`), les cles `live` existantes sans `fiscal_profile_id` continuent de fonctionner sur la `Company` principale, et les contrats `/api/v1/*` etendent sans rupture les payloads existants. -> **PASS**

## Project Structure

### Documentation (this feature)

```text
specs/004-api-multientity-and-capabilities/
├── spec.md                              # Specification fonctionnelle & clarifications Q1-Q6
├── plan.md                              # Ce document (/speckit-plan)
├── research.md                          # Decisions d'architecture R1-R8
├── data-model.md                        # Modeles Prisma additifs & invariants
├── quickstart.md                        # Scenarios de validation bout-en-bout
├── checklists/
│   └── requirements.md                  # Checklist qualite (16/16)
└── contracts/
    ├── api-v1-multientity.md            # Contrat REST Public API v1 & routes publiques
    └── tenant-and-admin-ui.md           # Contrat API internes client/admin & composants UI
```

### Source Code (repository root)

```text
prisma/
└── schema.prisma                                        # Ajout ApiFiscalProfile, ApiInvoicePublicLink, ApiProfileMonthlyUsage + champs additifs ApiKey/Invoice/ApiPaymentProof

src/
├── middleware.ts                                        # Exclusion /public/invoices/* et /api/public/invoices/* de l'auth NextAuth + headers noindex
├── lib/
│   ├── api-v1-auth.ts                                   # Resolution ApiFiscalProfile sur cle live + verification revocation/facturation ciblee
│   ├── mecef.ts                                         # Resolution config e-MECeF via fiscal_profile_id + validation IFU stricte + remediation_steps
│   ├── email.ts                                         # Adaptation support format PDF (ticket, ticket58, a4) et corps personnalisable
│   ├── pdf-templates/
│   │   └── InvoicePDF.tsx                               # En-tete prioritaire fiscal_profile (IFU, RCCM, filiale) + ligne caissier/operateur (80mm, 58mm, A4)
│   ├── validators/
│   │   ├── api-v1.ts                                    # Scope company:mecef_write, PUT /company/mecef, public-link, send-email, operator_name/branch_name
│   │   └── api-profiles.ts                              # Schemas Zod profils fiscaux, filiales et testeur Sandbox
│   └── services/
│       ├── api-fiscal-profile.service.ts                # CRUD profils/filiales, import jeton web 1 clic, validation DGI IFU/NIM, remediation
│       ├── api-access.service.ts                        # Support per-profile billing_status, trust-first payment_review et revocation isolee
│       ├── api-usage.service.ts                         # Compteurs mensuels ApiProfileMonthlyUsage + donnees /api/v1/usage
│       ├── api-public-link.service.ts                   # Generation/validation/revocation ApiInvoicePublicLink
│       ├── mecef-state-machine.service.ts               # Persistence mecef_qr_raw, operator.name DGI, garde is_web_accounting_synced
│       ├── invoice.service.ts                           # Creation multi-profil, serializeInvoiceV1 enrichi, getQrCodePayload(raw/png/svg)
│       └── pdf.service.ts                               # Chargement relation fiscal_profile et rendu multi-format
├── app/
│   ├── public/
│   │   └── invoices/[token]/page.tsx                    # Page publique temporaire aperçu/impression client final (80mm/58mm/A4)
│   ├── api/
│   │   ├── invoices/route.ts                            # Filtre par defaut is_web_accounting_synced: true sur le web Facturation
│   │   ├── public/invoices/[token]/pdf/route.ts         # Flux PDF public temporaire sans auth (Cache-Control: no-store)
│   │   ├── v1/
│   │   │   ├── company/mecef/route.ts                   # PUT /api/v1/company/mecef
│   │   │   ├── company/mecef/test/route.ts              # Validation stricte IFU + remediation_steps
│   │   │   ├── invoices/[id]/qrcode/route.ts            # Support ?format=json|png|svg|raw
│   │   │   ├── invoices/[id]/public-link/route.ts       # POST creation lien temporaire
│   │   │   ├── invoices/[id]/public-link/[linkId]/route.ts # DELETE revocation lien temporaire
│   │   │   ├── invoices/[id]/send-email/route.ts        # POST envoi facture PDF par e-mail via API
│   │   │   ├── usage/route.ts                           # GET suivi conso, quota et statut d'acces
│   │   │   └── openapi.json/route.ts                    # Mise a jour OpenAPI 3.1 avec tous les nouveaux endpoints/champs
│   │   ├── settings/
│   │   │   ├── api-keys/route.ts                        # Liaison cle live <-> fiscal_profile_id (rotation sans surcout)
│   │   │   ├── api-payments/route.ts                    # Liaison preuve de paiement <-> fiscal_profile_id (I4)
│   │   │   ├── api-profiles/route.ts                    # GET/POST etablissements & filiales
│   │   │   ├── api-profiles/mecef-test/route.ts         # Test connexion DGI pre-enregistrement wizard Step 2 (I5)
│   │   │   ├── api-profiles/[id]/route.ts               # GET/PATCH/DELETE profil
│   │   │   ├── api-profiles/[id]/mecef/test/route.ts    # Test connexion DGI + concordance IFU + remediation
│   │   │   ├── api-profiles/[id]/mecef/import-web/route.ts # Reprise explicite 1 clic du jeton web Ceilow
│   │   │   ├── api-invoices/route.ts                    # Historique dedie des factures API par profil/filiale
│   │   │   ├── api-invoices/[id]/public-link/route.ts   # Generation/revocation lien public depuis l'UI web (I1)
│   │   │   └── api-sandbox/test-invoice/route.ts        # Endpoint pour le testeur visuel Sandbox integre
│   │   └── admin/api-billing/
│   │       ├── route.ts                                 # Inclusion des profils multi-IFU/filiales dans la console Admin
│   │       ├── payments/[id]/route.ts                   # Validation/refus preuve reliee a un fiscal_profile_id
│   │       └── profiles/[id]/route.ts                   # Override tarifaire & revocation/reactivation isolee d'un profil
│   ├── (admin)/admin/api/page.tsx                       # Onglet Etablissements & Filiales API + actions Super-Admin
│   └── developers/page.tsx                              # Documentation vulgarisee mise a jour (multi-IFU, ESC/POS, liens, conso)
└── components/features/api/
    ├── ApiAccessPanel.tsx                               # Orchestration espace API + onglets Profils / Historique API / Sandbox Visuel
    ├── ApiProfilesManager.tsx                           # Liste/gestion etablissements, filiales, origine jeton/NIM, actions rapides
    ├── ApiProfileWizardModal.tsx                        # Wizard 3 etapes (Identite -> e-MECeF DGI -> Preuve/Cle)
    ├── ApiPaymentProofForm.tsx                          # Reutilise avec fiscalProfileId pour paiement/renouvellement cible (I4)
    ├── ApiInvoicesHistoryPanel.tsx                      # Tableau/cartes mobiles des factures API filtrees par profil/filiale
    ├── SandboxVisualTester.tsx                          # Assistant visuel Sandbox sans outil externe (80mm/58mm/A4 + JSON)
    └── ApiKeysManager.tsx                               # Selecteur de profil fiscal a la creation de cle Live
```

**Structure Decision**: Monolithe Next.js App Router existant conserve. Chaque responsabilite metier est isolee dans `src/lib/services/`, les schemas Zod dans `src/lib/validators/`, les composants UI dans `src/components/features/api/` et les routes HTTP dans `src/app/api/`, en reutilisation directe de l'existant (`PdfService`, `sendInvoiceEmail`, `MecefStateMachineService`, `sandbox-provisioner.service.ts`).

## Complexity Tracking

Aucune violation de la Constitution Ceilow n'est requise ou toleree. L'ajout des 3 tables (`ApiFiscalProfile`, `ApiInvoicePublicLink`, `ApiProfileMonthlyUsage`) reste minimal, strictement normalise et 100 % additif pour ne casser aucune cle API ni facture existante.
