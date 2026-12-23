# Implementation Plan : Inscription multi-etapes, choix de forfait et application des limites

**Branch**: `005-onboarding-plan-enforcement` | **Date**: 2026-12-13 | **Spec**: [specs/005-onboarding-plan-enforcement/spec.md](./spec.md)

**Input**: Feature specification from `/specs/005-onboarding-plan-enforcement/spec.md`

## Summary

Transformer le parcours d'inscription en un tunnel guide de 4 etapes (identifiants avec confirmation mot de passe, profil fiscal OHADA et besoins metier, choix explicite entre Plan Gratuit et Essai Pro 14 jours, validation OTP 6 chiffres) qui cree atomiquement le compte, le plan comptable SYSCOHADA et la fiche `Subscription`. Mettre en place un moteur centralise d'entitlements (`plan-entitlements.service.ts`) aligne sur `/tarifs`, applique cote serveur et cote interface sur tous les plafonds (10 factures DGI/mois, 1 utilisateur, 10/150 scans OCR/mois avec depot manuel toujours permis, 10 salaries en Pro) et les acces modules (mode lecture seule + export sur historique Pro apres retrogradation), un registre anti-abus par IFU (`SaasIfuTrialRegistry`), l'activation differee de l'essai 14 jours en 1 clic, les rappels automatiques et le circuit de paiement Mobile Money valide par le Super-Admin dans `/admin/subscriptions`.

## Technical Context

**Language/Version**: TypeScript 5 (strict) sur Next.js 16 (App Router) et React 19, Node.js runtime  
**Primary Dependencies**: Prisma ORM (`@prisma/client`), NextAuth v5, Zod, Resend (`src/lib/email.ts`), Cloudflare R2 S3 (`src/lib/storage.ts`), TanStack React Query, Tailwind CSS, Lucide React, InputOTP, shadcn/Radix (`AlertDialog`, `Dialog`), `21st` MCP (catalogue UI)  
**Storage**: PostgreSQL (Coolify) via Prisma ORM + Cloudflare R2 prive pour les justificatifs Mobile Money  
**Testing**: `npx tsc --noEmit`, `pnpm build`, scenarios de bout en bout contre PostgreSQL documentes dans `quickstart.md`  
**Target Platform**: Web Application responsive (Mobile 375px, Tablette 768px, Desktop 1280px+) hebergee sur Vercel  
**Project Type**: Fullstack Next.js App Router (Frontend + Route Handlers API + Cron Worker)  
**Performance Goals**: Controle de quota serveur < 30 ms (requetes `COUNT` indexees par `company_id`), inscription complete < 3 min  
**Constraints**: Zero donnee mockee, zero emoji, zero glassmorphisme, tokens CSS Ceilow stricts, separation stricte SaaS vs API Production (`003-api-billing-access`), decoupage mensuel heure du Benin (`UTC+1`), reponses API au format `{ success, data, error }`  
**Scale/Scope**: ~8 fichiers de migration/services backend, ~18 routes API protegees ou creees, 2 ecrans publics (`/register`, `/tarifs`), 7 vues applicatives (`AppSidebar`, `AppShell`, `Facturation`, `Documents`, `Paie`, `TVA`, `Rapprochement`, `Comptabilite`, `Reporting`, `Parametres`) et le cockpit `/admin/subscriptions`

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Clarte Metier & Sobriete Visuelle Absolue** : VALIDE. L'ensemble des nouvelles etapes, bandeaux de quota, modales de mise a niveau et fiches `/admin/subscriptions` utilisent uniquement des icones Lucide React et du texte clair sans emoji, sans glassmorphisme (`backdrop-blur`), ni bordure decorative asymetrique.
- **II. Tokens Semantiques & Typographie Reglementaire** : VALIDE. Tous les composants UI utilisent exclusivement les variables semantiques Ceilow (`primary`, `ink`, `success`, `warning`, `error`, `background`, `background-secondary`, `border`, `text-muted`) et `Inter` + `tabular-nums` dans l'application.
- **III. Zero Donnee Mockee & Verite Donnees Reelles** : VALIDE. Toutes les jauges, verifications d'eligibilite IFU, historique des modules Pro, preuves Mobile Money et overrides proviennent directement de PostgreSQL via `Subscription`, `SubscriptionPayment`, `SaasIfuTrialRegistry`, `Invoice`, `User`, `Employee` et `Document`.
- **IV. Feedback Utilisateur Systematique, Logs & Audit Trail Immuable** : VALIDE. Chaque depassement de quota, essai differe, depot de justificatif Mobile Money, validation/refus Super-Admin et surcharge de quota est trace via `logger` + `AuditLog` / `AdminAuditLog`, avec toast et etat de chargement explicite sur chaque action asynchrone.
- **V. Ergonomie Mobile-First & Standards Universels du Marche** : VALIDE. Tunnel `/register` en 4 etapes avec progress bar, confirmation de mot de passe inline, modales de blocage accessibles, cibles tactiles >= 44px et revue sur 375px / 768px / 1280px.
- **Contraintes Techniques & Workflow** : VALIDE. Reponses `{ success, data, error }`, `credentials: 'include'`, `21st` MCP consulte avant tout nouveau composant UI, et verification obligatoire `npx tsc --noEmit` + `pnpm build`.

*Post-Design Re-Check (apres Phase 1)* : Aucune violation introduite dans `data-model.md`, `contracts/` ou `quickstart.md`. Le stockage prive R2 et le streaming admin `no-store` preservent la confidentialite des captures Mobile Money.

## Project Structure

### Documentation (this feature)

```text
specs/005-onboarding-plan-enforcement/
├── spec.md                                  # Specification et 5 clarifications metier
├── checklists/requirements.md               # Grille de qualite spec (16/16)
├── research.md                              # Phase 0 : 8 arbitrages techniques
├── data-model.md                            # Phase 1 : extensions Prisma & etats
├── quickstart.md                            # Phase 1 : guide de validation E2E
├── contracts/
│   ├── onboarding-and-billing-api.md        # Contrats API & matrice des gardes
│   └── ui-and-gating-contracts.md           # Contrats UI, /register, bandeaux & modales
└── plan.md                                  # Ce fichier
```

### Source Code (repository root)

```text
prisma/
└── schema.prisma                                     # Extensions Company, Subscription, SubscriptionPayment, Document, AdminAuditAction + SaasIfuTrialRegistry

scripts/
└── backfill-saas-subscriptions.ts                    # Rattrapage idempotent des entreprises sans Subscription (essai Pro 14j, Q3 Option A)

src/
├── constants/
│   └── subscription-plans.ts                         # Grille de reference (tarifs, libelles, plafonds, modules)
├── lib/
│   ├── validators.ts                                 # Extension RegisterSchema (password_confirmation, onboarding, plan_selection)
│   ├── email.ts                                      # Emails J-3/J-1/J0, alerte preuve Mobile Money admin, validation/refus paiement SaaS
│   └── services/
│       ├── plan-entitlements.service.ts              # Resolution forfait, bascule paresseuse echeance, compteurs UTC+1, gardes serveur
│       └── saas-billing-cron.service.ts              # Traitement cron J-3 / J-1 / expiration -> gratuit
├── hooks/
│   └── usePlanCapabilities.ts                        # Hook React Query consommant /api/settings/billing
├── app/
│   ├── register/page.tsx                             # Refonte wizard 4 etapes + ?plan=&freq=
│   ├── tarifs/page.tsx                               # Liens CTA avec ?plan=gratuit / ?plan=pro&freq=...
│   └── api/
│       ├── auth/register/send-otp/route.ts           # Retourne trial_eligible
│       ├── auth/register/route.ts                    # Creation atomique Subscription + SaasIfuTrialRegistry
│       ├── settings/billing/
│       │   ├── route.ts                              # Enrichi limits, usage, modules, trial_eligible, pending_payment_proof
│       │   ├── capabilities/route.ts                 # Lecture seule multi-roles (requireAuth) pour usePlanCapabilities
│       │   ├── start-trial/route.ts                  # Essai Pro 14j differe en 1 clic (Q4 Option A)
│       │   └── payment-proof/route.ts                # Upload R2 prive + alerte e-mail admin (Q5 Option A)
│       ├── admin/
│       │   ├── companies/[id]/plan/route.ts          # Alignement tarifs Entreprise/Cabinet (45 000 FCFA)
│       │   └── subscriptions/
│       │       ├── [companyId]/quotas/route.ts       # Override quotas custom Super-Admin
│       │       └── payments/
│       │           ├── route.ts                      # Filtre statut & indicateur hasProof
│       │           └── [id]/
│       │               ├── proof/route.ts            # Streaming R2 prive no-store
│       │               └── review/route.ts           # Validation / refus motive + audit + e-mail
│       ├── cron/api-worker/route.ts                  # Appel processSaasBillingCron(now)
│       ├── invoices/...                              # Gardes plafond 10/mois (validate, retry-mecef, convert, route)
│       ├── users/                                    # Garde plafond utilisateurs actifs (POST + reactivation [id]/route.ts)
│       │   ├── route.ts
│       │   └── [id]/route.ts
│       ├── payroll/...                               # Garde module Pro + plafond salaries (10 en Pro)
│       ├── documents/...                             # Garde plafond OCR (10 / 150) tout en preservant depot manuel sans OCR
│       ├── vat/...                                   # Garde ecriture TVA (lecture/PDF autorises)
│       └── accounting/...                            # Garde ecriture rapprochement & saisie/lettrage manuel (lecture/export autorises)
├── components/
│   ├── layout/
│   │   ├── AppSidebar.tsx                            # Badge discret Pro sur modules verrouilles
│   │   └── AppShell.tsx                              # TrialExpiryBanner & contexte PlanLimitModal
│   └── features/billing/
│       ├── PlanGateBanner.tsx                        # Bandeau mode lecture seule sur modules Pro avec historique
│       ├── PlanLockedScreen.tsx                      # Ecran de presentation module Pro vide
│       ├── PlanLimitModal.tsx                        # Modale explicative blocage quota
│       ├── TrialExpiryBanner.tsx                     # Rappel J-3 / J0 dans l'application
│       └── SaasPaymentProofForm.tsx                  # Formulaire capture Mobile Money + reference
├── views/
│   ├── Facturation.tsx, Documents.tsx, Paie.tsx, TVA.tsx, Rapprochement.tsx, Comptabilite.tsx, Reporting.tsx, Parametres.tsx
└── app/(admin)/admin/subscriptions/page.tsx          # Revue captures Mobile Money + edition quotas personnalises
```

**Structure Decision**: Application Next.js App Router unifiee (`src/`) suivant exactement les repertoires existants (`src/lib/services/`, `src/components/features/`, `src/views/`, `src/app/api/`), sans introduire de micro-service ni de couche redondante.

## Complexity Tracking

Aucune violation de la Constitution Ceilow relevee : l'architecture s'appuie sur les modeles existants (`Subscription`, `SubscriptionPayment`, `SystemConfig`, `AdminAuditLog`) et les patterns deja en place (`storage.uploadPrivateFile`, `email.ts`, `usePlanCapabilities`, `/admin/subscriptions`).
