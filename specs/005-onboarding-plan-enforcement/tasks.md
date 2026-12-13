---

description: "Actionable, dependency-ordered task list for 005-onboarding-plan-enforcement"
---

# Tasks: Inscription multi-etapes, choix de forfait et application reelle des limites d'abonnement

**Input**: Design documents from `/specs/005-onboarding-plan-enforcement/`  
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/onboarding-and-billing-api.md`, `contracts/ui-and-gating-contracts.md`, `quickstart.md`

**Tests**: Aucune tache de test automatise dediee n'a ete demandee dans `spec.md` ; la validation finale s'appuie sur `npx tsc --noEmit`, `pnpm build` et les 7 scenarios de bout en bout decrits dans `quickstart.md`.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (`[US1]`, `[US2]`, `[US3]`, `[US4]`)
- Include exact file paths in descriptions

---

## Phase 1: Setup (Schema Prisma, migration SQL additive & constantes)

**Purpose**: Preparer les extensions de base de donnees 100 % additives, le referentiel unique des forfaits et le script de rattrapage des entreprises existantes.

- [X] T001 Etendre les modeles `Company` (`team_size_range`, `primary_goal`, `onboarding_completed_at`), `Subscription` (`custom_max_*`, colonnes idempotence rappels `trial_reminder_*`, `renewal_reminder_sent_at`), `SubscriptionPayment` (`target_plan`, `target_frequency`, `proof_storage_key`, `proof_mime_type`, `proof_size_bytes`, `submitted_by_user_id`, `reviewed_by_admin_id`, `reviewed_at`, `rejection_reason`, `notes`), `Document` (`ocr_triggered_at`), l'enum `AdminAuditAction` et creer le modele `SaasIfuTrialRegistry` dans `prisma/schema.prisma`
- [X] T002 Creer le script de migration SQL 100 % additive (`ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, `ALTER TYPE ... ADD VALUE IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS "SaasIfuTrialRegistry"`, index associes) dans `prisma/migrations/20261213_saas_onboarding_plan_enforcement/migration.sql`
- [X] T003 [P] Creer le referentiel centralise `PLAN_CAPABILITIES` (tarifs mensuels/annuels alignes sur `/tarifs`, plafonds factures DGI `10/null`, utilisateurs `1/5/null`, salaries `0/10/null`, OCR `10/150/null`, matrice modules et libelles francais) dans `src/constants/subscription-plans.ts`
- [X] T004 [P] Creer le script idempotent de rattrapage des entreprises live sans fiche `Subscription` (mode `--dry-run` + attribution d'un essai Pro 14 jours a compter du deploiement avec entree `SaasIfuTrialRegistry`) dans `scripts/backfill-saas-subscriptions.ts`

---

## Phase 2: Foundational (Moteur d'entitlements, e-mails SaaS, API billing & composants UI de base)

**Purpose**: Mettre en place le socle serveur et frontend partage par toutes les User Stories (DOIT etre termine avant les Phases 3 a 6).

**CRITICAL**: No user story work can begin until this phase is complete.

- [X] T005 Implementer le service centralise des droits et quotas (`getBeninMonthWindow`, `resolveEffectiveSubscription` avec bascule paresseuse d'echeance vers `gratuit`, compteurs sur `Invoice` avec `api_key_id: null` / `partner_app_id: null` / `fiscal_profile_id: null`, `User(is_active: true)`, `Document(ocr_triggered_at)` + `AuditLog(BankOcrScan)`, `getCompanyPlanCapabilities`, `assertPlanQuotaAvailable`, `assertPlanModuleWriteAllowed`, `isSaasTrialEligibleByIfu`, `buildPlanLimitErrorResponse` code 403 `PLAN_LIMIT_REACHED`/`PLAN_MODULE_LOCKED`) dans `src/lib/services/plan-entitlements.service.ts`
- [X] T006 [P] Ajouter les gabarits d'e-mails transactionnels Resend conformes Ceilow (rappels essai `J-3`/`J-1`, bascule automatique en Gratuit a `J0`, rappel renouvellement Pro, alerte immediate preuve Mobile Money SaaS vers `alhtdharry7@gmail.com` et `firinzegbenitodossou@gmail.com`, confirmation ou refus motive au client) dans `src/lib/email.ts`
- [X] T007 Enrichir `GET /api/settings/billing` (avec `collaborators` filtre sur `is_active: true`, `limits`, `usage`, `modules`, `trial_eligible`, `trial_days_remaining`, `pending_payment_proof`, `pricing_catalog`) dans `src/app/api/settings/billing/route.ts` et creer l'endpoint leger multi-roles `GET /api/settings/billing/capabilities` (`requireAuth`) dans `src/app/api/settings/billing/capabilities/route.ts`
- [X] T008 [P] Creer le hook partage `usePlanCapabilities` (React Query sur `/api/settings/billing/capabilities`, helpers `canWriteModule`, `isReadOnlyModule`, `isQuotaReached`, `canManageBilling`) dans `src/hooks/usePlanCapabilities.ts`
- [X] T009 [P] Rechercher via MCP `21st` puis creer et adapter aux tokens Ceilow (mobile-first >= 44px, zero emoji, zero glassmorphisme) les composants partages `PlanLimitModal.tsx`, `PlanGateBanner.tsx`, `PlanLockedScreen.tsx` et `TrialExpiryBanner.tsx` dans `src/components/features/billing/`

**Checkpoint**: Le socle de calcul des droits, compteurs UTC+1, e-mails et composants UI est pret ; les User Stories P1 et P2 peuvent demarrer.

---

## Phase 3: User Story 1 - Inscription guidee en 4 etapes avec confirmation mot de passe, profil fiscal et forfait (Priority: P1) - MVP

**Goal**: Garantir qu'un nouvel inscrit confirme son mot de passe, renseigne son vrai regime fiscal et profil entreprise, choisit entre Plan Gratuit et Essai Pro 14 jours (ou devis cabinet/entreprise), valide son OTP 6 chiffres et demarre avec un abonnement reel en base.

**Independent Test**: Parcourir les 4 etapes sur `/register` (et depuis `/tarifs?plan=pro&freq=annual`) sur mobile 375px et desktop 1280px, verifier le rejet si confirmation mot de passe differe, la detection d'eligibilite essai par IFU, la verification OTP et la creation atomique en base de `Company`, `User`, plan SYSCOHADA, `Subscription` et `SaasIfuTrialRegistry`.

### Implementation for User Story 1

- [X] T010 [P] [US1] Etendre `RegisterSchema` (validation `password_confirmation` identique a `password`, `onboarding: { team_size_range, primary_goal }`, `plan_selection: { plan, billing_frequency }`) dans `src/lib/validators.ts`
- [X] T011 [P] [US1] Mettre a jour `POST /api/auth/register/send-otp` pour verifier l'eligibilite de l'IFU dans `SaasIfuTrialRegistry` et retourner `trial_eligible` dans `src/app/api/auth/register/send-otp/route.ts`
- [X] T012 [US1] Mettre a jour `POST /api/auth/register` pour creer de maniere atomique `Company` (avec `tax_regime`, `team_size_range`, `primary_goal`, `onboarding_completed_at`), `User`, plan SYSCOHADA, `Subscription` (`gratuit/active` ou `pro/trialing` 14j), `SaasIfuTrialRegistry` (si Pro essai et IFU eligible, sinon rejet 409 `TRIAL_ALREADY_USED`) et trace `AuditLog` dans `src/app/api/auth/register/route.ts` (depends on T005, T010)
- [X] T013 [P] [US1] Mettre a jour les liens CTA des offres Gratuit et Pro sur `/tarifs` vers `/register?plan=gratuit` et `/register?plan=pro&freq=...` (et devis Cabinet/Entreprise vers `/demo`) dans `src/app/tarifs/page.tsx`
- [X] T014 [US1] Refondre le wizard `/register` en 4 etapes mobile-first (Etape 1 confirmation mot de passe + bouton oeil sur les 2 champs, Etape 2 profil OHADA + regime fiscal DGI + taille equipe + objectif, Etape 3 cartes Plan Gratuit vs Essai Pro 14j pre-selectionnees par query params + mention eligibilite IFU + lien devis `/demo`, Etape 4 OTP 6 cases) dans `src/app/register/page.tsx` (depends on T011, T012)

**Checkpoint**: User Story 1 est entierement fonctionnelle et testable de bout en bout des l'inscription.

---

## Phase 4: User Story 2 - Application stricte des plafonds et limites du forfait actif (Priority: P1)

**Goal**: Bloquer cote serveur avant persistance ou appel DGI tout depassement de quota (10 factures DGI/mois en Gratuit avec conservation des 20 factures lors d'une retrogradation, 1 utilisateur en Gratuit / 5 en Pro, 10 salaries en Pro, 10/150 scans OCR/mois avec depot manuel sans OCR toujours autorise) et afficher des modales explicatives actionnables cote interface.

**Independent Test**: Placer une entreprise sur Plan Gratuit, tester la 11e certification e-MECeF (refusee 403 `PLAN_LIMIT_REACHED`, brouillons/devis toujours OK), tester le cas des 20 factures certifiees puis bascule Gratuit (`20/10` bloque jusqu'au 1er du mois suivant UTC+1), tester la 2e invitation utilisateur (403) et le 11e scan OCR (403 avec option depot manuel sans OCR `run_ocr=false`), puis tester le 11e salarie actif en Plan Pro (403).

### Implementation for User Story 2

- [X] T015 [P] [US2] Proteger la certification e-MECeF contre le depassement du quota mensuel SaaS (`max_invoices_per_month` sur factures ou `api_key_id`, `partner_app_id` et `fiscal_profile_id` sont tous `null`) avant tout appel DGI dans `src/app/api/invoices/[id]/validate/route.ts`, `src/app/api/invoices/[id]/retry-mecef/route.ts`, `src/app/api/invoices/[id]/convert/route.ts` et `src/app/api/invoices/route.ts`
- [X] T016 [P] [US2] Proteger la creation et la reactivation d'un collaborateur par le plafond `max_users` (`1` Gratuit, `5` Pro, illimite Entreprise/Cabinet sur `is_active: true`) dans `src/app/api/users/route.ts` et `src/app/api/users/[id]/route.ts`
- [X] T017 [P] [US2] Proteger les creations/activations de salaries et generations/validations de paie par `assertPlanModuleWriteAllowed(..., "payroll")` et le plafond `max_employees` (`0` Gratuit, `10` Pro) dans `src/app/api/payroll/employees/route.ts`, `src/app/api/payroll/employees/[id]/route.ts`, `src/app/api/payroll/payslips/generate/route.ts` et `src/app/api/payroll/payslips/[id]/validate/route.ts`
- [X] T018 [P] [US2] Proteger les analyses OCR (`max_ocr_per_month`: `10` Gratuit, `150` Pro) tout en renseignant `Document.ocr_triggered_at`, en journalisant `AuditLog` (`entity: "BankOcrScan"`) dans `reconcile/bank/ocr` et en laissant le depot manuel simple (`run_ocr=false`) toujours autorise dans `src/app/api/documents/upload/route.ts`, `src/app/api/documents/[id]/retry/route.ts` et `src/app/api/accounting/reconcile/bank/ocr/route.ts`
- [X] T019 [P] [US2] Proteger les routes d'ecriture des modules Pro (`bank_reconciliation` sur `src/app/api/accounting/reconcile/{bank,bank/import,match,unmatch}/route.ts`, `vat_declarations` sur `src/app/api/vat/declarations/{route,[id]/submit/route}.ts` et `accounting_entries` manuel sur `src/app/api/accounting/entries/{route,import/route,bulk-validate/route,[id]/validate/route,[id]/reverse/route}.ts` + `lettering/match/route.ts`) tout en gardant tous les `GET` et exports PDF/Excel/CSV ouverts
- [X] T020 [US2] Afficher le compteur mensuel de factures DGI (sur Gratuit) et brancher l'interception des erreurs HTTP `403 PLAN_LIMIT_REACHED` vers `PlanLimitModal` dans `src/views/Facturation.tsx` (depends on T008, T009, T015)
- [X] T021 [P] [US2] Afficher la jauge collaborateurs actifs et ouvrir `PlanLimitModal` lors d'un blocage `403` sur invitation dans l'onglet Utilisateurs de `src/views/Parametres.tsx` (depends on T008, T009, T016)
- [X] T022 [P] [US2] Afficher le compteur mensuel OCR, ajouter la bascule ou le repli explicite « Deposer sans OCR » (`run_ocr=false`) lorsque la limite OCR est atteinte et ouvrir `PlanLimitModal` sur `403` dans `src/views/Documents.tsx` (depends on T008, T009, T018)

**Checkpoint**: Tous les plafonds et protections serveur/UI de la grille tarifaire sont verrouilles et testables de facon autonome.

---

## Phase 5: User Story 3 - Controle d'acces modules, essai differe 1 clic et paiement Mobile Money (Priority: P2)

**Goal**: Offrir une transparence totale sur les jauges reelles d'utilisation, permettre a un compte Gratuit d'activer son essai Pro 14 jours en 1 clic (1 seule fois par IFU), soumettre un justificatif Mobile Money avec alerte admin immediate, et appliquer le mode lecture seule + export sur l'historique des modules Pro apres retrogradation.

**Independent Test**: Ouvrir Abonnement et facturation sur un compte Gratuit puis cliquer sur « Demarrer mon essai Pro 14 jours », verifier les jauges en temps reel, soumettre une capture Mobile Money + reference (verifiee `pending` + e-mail admin), et verifier que `/paie`, `/tva`, `/comptabilite/rapprochement`, `/comptabilite` et `/reporting` affichent `PlanGateBanner` en lecture seule/export si historique present ou `PlanLockedScreen` si vides.

### Implementation for User Story 3

- [X] T023 [P] [US3] Creer la route `POST /api/settings/billing/start-trial` (activation en 1 clic de l'essai Pro 14 jours pour un compte `gratuit` dont l'IFU est absent de `SaasIfuTrialRegistry`, journalisation `AuditLog`, rejet `409 TRIAL_ALREADY_USED` sinon) dans `src/app/api/settings/billing/start-trial/route.ts`
- [X] T024 [P] [US3] Creer la route `POST /api/settings/billing/payment-proof` (`multipart/form-data`, validation MIME/5 Mo, upload R2 prive via `storage.uploadPrivateFile`, controle unicite `external_ref`, creation `SubscriptionPayment` `status: "pending"`, journalisation `AuditLog`, envoi e-mail immediat via `after()` a `alhtdharry7@gmail.com` et `firinzegbenitodossou@gmail.com`) dans `src/app/api/settings/billing/payment-proof/route.ts`
- [X] T025 [US3] Creer le composant `SaasPaymentProofForm.tsx` (selection formule/periodicite mensuelle ou annuelle, montant dynamique, coordonnees Mobile Money Ceilow, barre de progression upload + reference, suivi statut `En cours de verification` / `Refuse`) dans `src/components/features/billing/SaasPaymentProofForm.tsx` (depends on T009, T024)
- [X] T026 [US3] Renommer l'onglet « Facturation Studio » en « Abonnement et facturation » (et accepter `?tab=facturation` en alias vers `billing`), puis integrer les 4 jauges temps reel, le decompte d'essai, le bouton 1 clic « Demarrer mon essai Pro 14 jours », l'historique des reglements et `SaasPaymentProofForm` dans `src/views/Parametres.tsx` (depends on T007, T008, T023, T025)
- [X] T027 [P] [US3] Ajouter l'indicateur discret `Pro` sur les entrees de menu verrouillees en Plan Gratuit dans `src/components/layout/AppSidebar.tsx` et afficher `TrialExpiryBanner` (`<= 3 jours`) + contexte global `PlanLimitModal` dans `src/components/layout/AppShell.tsx`
- [X] T028 [P] [US3] Appliquer le mode lecture seule + export avec `PlanGateBanner` (si historique present) ou `PlanLockedScreen` (si vide) et blocage des boutons de creation/calcul/validation dans `src/views/Paie.tsx` et `src/views/TVA.tsx`
- [X] T029 [P] [US3] Appliquer le mode lecture seule + export avec `PlanGateBanner` ou `PlanLockedScreen` (imports/match bancaires) dans `src/views/Rapprochement.tsx` et sur les actions d'ecriture manuelle/lettrage dans `src/views/Comptabilite.tsx` et `src/views/Lettrage.tsx`
- [X] T030 [P] [US3] Appliquer le controle lecture seule/verrouillage du module Reporting & DSF (exports PDF/Excel historiques conserves si ecritures presentes) dans `src/views/Reporting.tsx`

**Checkpoint**: L'utilisateur voit sa consommation exacte, peut activer son essai ou payer par Mobile Money, et navigue sans blocage d'export apres retrogradation.

---

## Phase 6: User Story 4 - Cycle de vie essais 14 jours, cron de relance et pilotage Super-Admin (Priority: P2)

**Goal**: Automatiser les rappels J-3, J-1 et la bascule automatique vers le Plan Gratuit a J0 sans perte de donnees, et donner au Super-Admin tous les outils pour verifier les captures Mobile Money, valider/refuser en 1 clic et ajuster les quotas par entreprise.

**Independent Test**: Simuler `J-3`, `J-1` et expiration dans `processSaasBillingCron`, inspecter la capture R2 privee dans `/admin/subscriptions`, tester Valider (activation/prolongation + e-mail client) et Refuser (motif obligatoire + e-mail client), et tester la surcharge d'un quota custom (`PATCH /quotas`) avec trace dans `AdminAuditLog`.

### Implementation for User Story 4

- [X] T031 [P] [US4] Implementer `processSaasBillingCron(now)` (envoi idempotent des e-mails J-3 / J-1, bascule automatique vers `gratuit/active` a l'echeance d'un essai ou abonnement expire avec conservation integrale des donnees) dans `src/lib/services/saas-billing-cron.service.ts` et le raccorder dans `src/app/api/cron/api-worker/route.ts`
- [X] T032 [P] [US4] Creer la route de telechargement prive `GET /api/admin/subscriptions/payments/[id]/proof` (`Cache-Control: private, no-store`, `storage.getFileBuffer`) et etendre la liste `GET /api/admin/subscriptions/payments` avec filtre `status` et champs `hasProof` / `targetPlan` / `rejectionReason` dans `src/app/api/admin/subscriptions/payments/[id]/proof/route.ts` et `src/app/api/admin/subscriptions/payments/route.ts`
- [X] T033 [US4] Creer la route `POST /api/admin/subscriptions/payments/[id]/review` (validation `approve` qui active/prolonge la periode et envoie l'e-mail de confirmation client, ou refus `reject` avec motif obligatoire et e-mail client, trace `AdminAuditLog`) dans `src/app/api/admin/subscriptions/payments/[id]/review/route.ts` (depends on T006)
- [X] T034 [P] [US4] Creer la route `PATCH /api/admin/subscriptions/[companyId]/quotas` (edition des 4 overrides `custom_max_*` + `reason` + audit `SUBSCRIPTION_QUOTA_OVERRIDE`) dans `src/app/api/admin/subscriptions/[companyId]/quotas/route.ts`
- [X] T035 [P] [US4] Aligner `DEFAULT_PLAN_PRICES` (`entreprise: 45000`, `cabinet: 45000`) et support annuel dans `src/app/api/admin/companies/[id]/plan/route.ts` et supporter le passage `trialing -> active` lors de l'enregistrement manuel d'un paiement dans `src/app/api/admin/subscriptions/[companyId]/payments/route.ts`
- [X] T036 [US4] Ajouter dans `/admin/subscriptions` la file de revue des justificatifs Mobile Money en attente (badge compteur, apercu image/PDF R2 en modale, boutons **Valider** / **Refuser avec motif**) ainsi que l'edition des quotas personnalises par entreprise dans `src/app/(admin)/admin/subscriptions/page.tsx` (depends on T032, T033, T034)

**Checkpoint**: Le cycle complet d'expiration, de relance et de supervision/validation Super-Admin est operationnel.

---

## Phase 7: Polish & Validation finale

**Purpose**: Appliquer les changements en base, rattraper les comptes existants et verifier la qualite globale, le responsive et la compilation.

- [X] T037 Executer `npx prisma generate`, appliquer la migration SQL additive `prisma/migrations/20261213_saas_onboarding_plan_enforcement/migration.sql` sur PostgreSQL Coolify, puis executer `npx tsx --env-file=.env scripts/backfill-saas-subscriptions.ts --dry-run` puis en execution reelle (et reverifier idempotence)
- [X] T038 Executer et verifier les 7 scenarios bout-en-bout decrits dans `specs/005-onboarding-plan-enforcement/quickstart.md` (inscription 4 etapes, blocage 11e facture et cas 20 factures, OCR vs depot manuel, lecture seule modules Pro, essai differe 1 clic, preuve Mobile Money + revue Super-Admin, et non-regression API Production)
- [X] T039 Auditer le responsive mobile (`375px`), tablette (`768px`) et desktop (`1280px`), remplacer la bordure hex residuelle `border-[#FED7AA]` dans `src/views/Parametres.tsx`, verifier l'absence d'emojis/glassmorphisme et executer `npx tsc --noEmit` et `pnpm build` jusqu'a reussite complete (`0` erreur)
- [X] T040 Mettre a jour `PROJECT_MEMORY.md` avec le recapitulatif final d'implementation, migrations appliquees et resultats des tests de verification

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)** : Aucune dependance, demarre immediatement (`T001` -> `T002`, avec `T003` et `T004` en parallele).
- **Phase 2 (Foundational)** : Depend de Phase 1 (`T001` et `T003` termines) et **BLOQUE** les Phases 3 a 6.
- **Phase 3 (US1 - MVP Inscription 4 etapes)** : Depend de Phase 2 (`T005`, `T006`).
- **Phase 4 (US2 - Plafonds quotas & blocages serveur/UI)** : Depend de Phase 2 (`T005`, `T008`, `T009`). Peut tourner en parallele avec US1 ou juste apres.
- **Phase 5 (US3 - Modules lecture seule, essai differe & preuve Mobile Money)** : Depend de Phase 2 (`T005`..`T009`) et s'integre sur `Parametres.tsx` avec `T021` (Phase 4).
- **Phase 6 (US4 - Cron echeances & cockpit Super-Admin)** : Depend de Phase 2 (`T005`, `T006`) et complete le circuit initie par `T024` (US3).
- **Phase 7 (Polish)** : Depend de l'achevement des Phases 1 a 6.

### Parallel Opportunities

- **Phase 1** : `T003` (`subscription-plans.ts`) et `T004` (`backfill-saas-subscriptions.ts`) peuvent etre ecrits en parallele une fois `T001` valide.
- **Phase 2** : `T006` (`email.ts`), `T008` (`usePlanCapabilities.ts`) et `T009` (`components/features/billing/*`) portent sur des fichiers distincts et sont parallelisables.
- **Phase 3 (US1)** : `T010`, `T011` et `T013` peuvent etre realises en parallele avant l'assemblage `T012` et `T014`.
- **Phase 4 (US2)** : Toutes les taches de gardes backend (`T015`, `T016`, `T017`, `T018`, `T019`) ciblent des route handlers totalement distincts et peuvent etre implementees en parallele ; cote UI, `T020`, `T021` et `T022` ciblent 3 vues separees.
- **Phase 5 (US3)** : `T023` (`start-trial`), `T024` (`payment-proof`), `T027` (`AppSidebar`/`AppShell`), `T028` (`Paie`/`TVA`), `T029` (`Rapprochement`/`Comptabilite`) et `T030` (`Reporting`) peuvent avancer en parallele.
- **Phase 6 (US4)** : `T031` (cron), `T032` (proof GET), `T034` (`quotas`) et `T035` (`plan`/`payments` alignment) sont mutuellement independants.

---

## Parallel Example: User Story 2 (Backend Enforcement)

```text
En parallele apres Phase 2 :
- T015 [US2] Gardes factures e-MECeF dans src/app/api/invoices/...
- T016 [US2] Garde utilisateurs dans src/app/api/users/route.ts
- T017 [US2] Gardes paie & salaries dans src/app/api/payroll/...
- T018 [US2] Gardes OCR & mode run_ocr=false dans src/app/api/documents/... et reconcile/bank/ocr
- T019 [US2] Gardes ecriture Rapprochement, TVA & Comptabilite manuelle
```

---

## Implementation Strategy

### MVP First (Phase 1 + Phase 2 + User Story 1 + User Story 2)

1. Completer Phase 1 (Prisma + migration additive + `subscription-plans.ts` + script backfill).
2. Completer Phase 2 (`plan-entitlements.service.ts`, e-mails, `/api/settings/billing`, hook et composants UI).
3. Livrer **US1** (inscription 4 etapes avec confirmation mot de passe, regime fiscal, choix forfait et OTP) et valider independamment l'inscription de bout en bout.
4. Livrer **US2** (application serveur et UI des plafonds de factures, collaborateurs, salaries et OCR).

### Incremental Delivery

5. Ajouter **US3** (activation differee essai 14j en 1 clic, formulaire justificatif Mobile Money, mode lecture seule/export sur modules Pro).
6. Ajouter **US4** (cron J-3/J-1/J0, validation/refus captures dans `/admin/subscriptions` et quotas sur mesure).
7. Finaliser Phase 7 (migration Coolify + backfill + scenarios `quickstart.md` + `tsc` + `pnpm build` + `PROJECT_MEMORY.md`).
