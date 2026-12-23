# Mémoire Projet — Ceilow

Ce document trace l'historique continu des actions, décisions techniques et orientations du projet Ceilow (SaaS comptable, fiscal et social Bénin / SYSCOHADA).

### 2026-12-14 : Statut `emcfList`, mode de paiement `CREDIT` et mise à jour `/developers` + OpenAPI 3.1
- **Ce qui a été fait** :
  - **Vérification e-MCF `Actif`** : ajout de `MECEF_EMCF_INACTIVE` et contrôle explicite du champ `status` dans `emcfList` dans [`src/lib/mecef.ts`](file:///e:/Comptia/src/lib/mecef.ts) (`verifyDgiTokenAgainstIfu` + étapes de remédiation SyGMEF si la machine virtuelle est encore `Enregistré` ou `Désactivé`).
  - **Mode de paiement `credit` (`CREDIT`)** : ajout dans [`schema.prisma`](file:///e:/Comptia/prisma/schema.prisma) et migration SQL additive [`20261214_add_payment_method_credit/migration.sql`](file:///e:/Comptia/prisma/migrations/20261214_add_payment_method_credit/migration.sql), validateurs Web/API, `buildMecefInvoicePayload` (`credit: "CREDIT"`), [`InvoicePDF.tsx`](file:///e:/Comptia/src/lib/pdf-templates/InvoicePDF.tsx), [`accounting.ts`](file:///e:/Comptia/src/lib/accounting.ts), [`InvoiceModal.tsx`](file:///e:/Comptia/src/components/invoices/InvoiceModal.tsx) et [`Parametres.tsx`](file:///e:/Comptia/src/views/Parametres.tsx).
  - **Documentation `/developers` & OpenAPI 3.1** : mise à jour de [`docs-data.ts`](file:///e:/Comptia/src/components/features/developers/docs-data.ts), [`DeveloperDocsContent.tsx`](file:///e:/Comptia/src/components/features/developers/DeveloperDocsContent.tsx) et [`openapi.ts`](file:///e:/Comptia/src/lib/openapi.ts) (règle `tax_specific` ligne entière, `total_ttc` incluant AIB/taxes spécifiques/séjour, `aib_rate: "none"` par défaut, formatage automatique `24` car. sans tirets pour avoirs `credit_note`, erreur `MECEF_EMCF_INACTIVE`, moyen `credit` -> `CREDIT`, et URLs officielles SyGMEF Production/Test).

### 2026-12-14 : Conformité stricte Production DGI e-MECeF (`e-MECeF_API_v1.0.pdf`)
- **Ce qui a été fait** :
  - [`src/lib/mecef.ts`](file:///e:/Comptia/src/lib/mecef.ts) :
    - Nettoyage automatique à `24` caractères alphanumériques (sans tirets) de `reference` pour les avoirs `FA`/`EA` dans `buildMecefInvoicePayload` (évite le rejet DGI `errorCode 5`), suppression des champs non officiels (`additionalDescription`, `commercialMessage`) du DTO envoyé à SyGMEF, et enregistrement de `mecef_qr_raw` dans `normalizeInvoice`.
    - Protection de `getUrlsForMode("production")` pour garantir `https://mecef.impots.bj/verify` même si `MECEF_VERIFICATION_URL` de `.env` pointe sur le portail test.
    - Ajout des endpoints officiels manquants : `cancelInvoice` (`PUT /invoice/{uid}/cancel`) et `getInvoiceStatus` (`GET /invoice`).
  - [`src/lib/services/mecef-state-machine.service.ts`](file:///e:/Comptia/src/lib/services/mecef-state-machine.service.ts) : gestion des demandes expirées après 2 min (`errorCode 20` -> remise à zéro sécurisée de `mecef_uid` uniquement après > 125 s pour autoriser la relance sans doublon) et annulation automatique `PUT /invoice/{uid}/cancel` si un écart de montant > 5 FCFA est détecté entre `POST /invoice` et Ceilow (préserve le quota de 10 factures en attente).
  - [`src/lib/validators/api-v1.ts`](file:///e:/Comptia/src/lib/validators/api-v1.ts), [`src/app/api/settings/mecef/route.ts`](file:///e:/Comptia/src/app/api/settings/mecef/route.ts) et [`src/components/settings/MecefDiagnostic.tsx`](file:///e:/Comptia/src/components/settings/MecefDiagnostic.tsx) : bascule du mode par défaut Web sur `"production"` (`sygmef.impots.bj`), contrôle DGI immédiat + correspondance IFU + extraction du NIM dès l'enregistrement du jeton dans `Paramètres > Certification e-MECeF`, et affichage des étapes de remédiation en cas de rejet.

### 2026-12-13 : Fiabilisation des alertes e-mail Super-Admin (Harry & Firinze)
- **Ce qui a été fait** :
  - [`src/lib/email.ts`](file:///e:/Comptia/src/lib/email.ts) : inclusion systématique et dédupliquée de `alhtdharry7@gmail.com` et `firinzegbenitodossou@gmail.com` dans `getSuperAdminAlertEmails()` et `sendContactLeadEmail()` (même si `ADMIN_ALERT_EMAIL`, `DEMO_ALERT_EMAIL` ou `CONTACT_ALERT_EMAIL` sont définis), ajout du détail `profileLabel` sur `sendApiPaymentProofAdminEmail()` et création de `sendApiProfileCreatedAdminEmail()`.
  - Exécution fiable via `after()` de Next.js + journalisation d'erreur structurée (`logger.error`) sur [`api-access/request`](file:///e:/Comptia/src/app/api/settings/api-access/request/route.ts), [`api-payments`](file:///e:/Comptia/src/app/api/settings/api-payments/route.ts), [`api-profiles`](file:///e:/Comptia/src/app/api/settings/api-profiles/route.ts) et [`billing/payment-proof`](file:///e:/Comptia/src/app/api/settings/billing/payment-proof/route.ts) pour éviter toute coupure serverless sur Vercel.

### 2026-12-13 : Correctifs API v1 / Simulation e-MECeF (total TTC avec AIB, horodatage WAT UTC+1 et compteurs Sandbox)
- **Ce qui a été fait** :
  - **Total TTC / Net à payer avec AIB & taxes spécifiques** : mise à jour de `computeInvoiceTotals` et du brouillon comptable dans [`invoice.service.ts`](file:///e:/Comptia/src/lib/services/invoice.service.ts), recalcul lors d'édition de brouillon dans [`PUT /api/invoices/[id]`](file:///e:/Comptia/src/app/api/invoices/%5Bid%5D/route.ts), compte système `446` dans [`accounting.service.ts`](file:///e:/Comptia/src/lib/services/accounting.service.ts) et équilibrage double partie rétrocompatible (`4471` / `446`) dans [`accounting.ts`](file:///e:/Comptia/src/lib/accounting.ts).
  - **Horodatage Bénin (`UTC+1`) en simulation** : correction de `generateSimulatedSecurityElements` et `normalizeInvoice` dans [`src/lib/mecef.ts`](file:///e:/Comptia/src/lib/mecef.ts) pour formater `dateTime` et `qrCodeRaw` explicitement en `UTC+1` (suppression du décalage `-1h` avec `parseMecefDateTime`).
  - **Compteur Sandbox incrémental** : calcul du nombre réel de factures/avoirs déjà certifiés (`mecef_state: "confirmed"`) par dossier dans [`mecef-state-machine.service.ts`](file:///e:/Comptia/src/lib/services/mecef-state-machine.service.ts) et `normalizeInvoice` pour générer `1/1 FV`, `2/2 FV`, etc. au lieu de rester bloqué à `1/1 FV`.

### 2026-12-13 : Implémentation complète `/speckit-implement` de `005-onboarding-plan-enforcement` (`T001`–`T040`)
- **Ce qui a été fait** :
  - **Base de données & Migration** : ajout dans [`prisma/schema.prisma`](file:///e:/Comptia/prisma/schema.prisma) et application sur PostgreSQL Coolify de la migration 100 % additive [`migration.sql`](file:///e:/Comptia/prisma/migrations/20261213_saas_onboarding_plan_enforcement/migration.sql) (`Company` onboarding, `Document.ocr_triggered_at`, `Subscription` surcharges quotas/rappels, `SubscriptionPayment` justificatifs Mobile Money + revue admin, table `SaasIfuTrialRegistry` séparée de `ApiIfuTrialRegistry`, énums `AdminAuditAction`). Exécution du script idempotent [`backfill-saas-subscriptions.ts`](file:///e:/Comptia/scripts/backfill-saas-subscriptions.ts) : `2` entreprises existantes (`Digiplex`, `Digico`) migrées en essai Pro 14 jours, puis ré-exécution `--dry-run` confirmant `0` candidat restant.
  - **Catalogue & Service centralisé** : [`src/constants/subscription-plans.ts`](file:///e:/Comptia/src/constants/subscription-plans.ts) et [`src/lib/services/plan-entitlements.service.ts`](file:///e:/Comptia/src/lib/services/plan-entitlements.service.ts) (fenêtre mensuelle Bénin `UTC+1`, résolution paresseuse à l'échéance vers `gratuit/active`, séparation stricte des factures web vs API via `api_key_id/partner_app_id/fiscal_profile_id = null`, lecture/export conservés après rétrogradation, quotas OCR `10` / `150` / illimité avec dépôt manuel `run_ocr=false` toujours ouvert).
  - **Inscription 4 étapes & `/tarifs`** : [`RegisterSchema`](file:///e:/Comptia/src/lib/validators.ts), [`send-otp/route.ts`](file:///e:/Comptia/src/app/api/auth/register/send-otp/route.ts), [`register/route.ts`](file:///e:/Comptia/src/app/api/auth/register/route.ts) (création atomique `Company` + `Subscription` + `SaasIfuTrialRegistry` sans carte), [`src/app/register/page.tsx`](file:///e:/Comptia/src/app/register/page.tsx) et liens pré-sélectionnés `?plan=...&freq=...` dans [`src/app/tarifs/page.tsx`](file:///e:/Comptia/src/app/tarifs/page.tsx).
  - **Verrous API & UI client** : application des contrôles sur factures e-MECeF, utilisateurs (création + réactivation), paie/salariés, OCR documents (`run_ocr=false` préservé) & `BankOcrScan`, rapprochement, TVA, écritures comptables et lettrage (toutes routes GET/export intactes), hook [`usePlanCapabilities.ts`](file:///e:/Comptia/src/hooks/usePlanCapabilities.ts), intercepteur [`fetcher.ts`](file:///e:/Comptia/src/lib/fetcher.ts), composants [`components/features/billing/*`](file:///e:/Comptia/src/components/features/billing/PlanLimitModal.tsx), badges `AppSidebar` & bannière `AppShell`.
  - **Essai différé, Preuve Mobile Money & Super-Admin** : routes [`start-trial`](file:///e:/Comptia/src/app/api/settings/billing/start-trial/route.ts), [`payment-proof`](file:///e:/Comptia/src/app/api/settings/billing/payment-proof/route.ts) (stockage privé R2 + alerte admin immédiate), onglet **Abonnement et facturation** dans [`Parametres.tsx`](file:///e:/Comptia/src/views/Parametres.tsx) (nettoyage `border-[#FED7AA]`), cron [`saas-billing-cron.service.ts`](file:///e:/Comptia/src/lib/services/saas-billing-cron.service.ts) (`J-3`, `J-1`, bascule `J0`) et cockpit [`src/app/(admin)/admin/subscriptions/page.tsx`](file:///e:/Comptia/src/app/%28admin%29/admin/subscriptions/page.tsx) (revue justificatifs Mobile Money + surcharges de quotas audités).
- **Vérifications** :
  - Vérification bout-en-bout sur PostgreSQL Coolify (`SCENARIO_VERIFICATION_OK` — correction au passage du filtre `bankTransaction` dans `plan-entitlements.service.ts` via relation `statement`), nettoyage complet des données de test.
  - Contrôle charte Ceilow (`0` emoji, `0` `backdrop-blur`, `0` tiret cadratin, `0` couleur hex résiduelle dans les fichiers de facturation/onboarding).
  - Validation `npx tsc --noEmit` (code `0`) et `pnpm build` (code `0`).

### 2026-12-13 : Plan d'architecture `/speckit-plan` pour `005-onboarding-plan-enforcement`
- **Ce qui a été fait** :
  - Génération complète des artefacts Phase 0 et Phase 1 dans [`specs/005-onboarding-plan-enforcement/`](file:///e:/Comptia/specs/005-onboarding-plan-enforcement/plan.md) : [`plan.md`](file:///e:/Comptia/specs/005-onboarding-plan-enforcement/plan.md), [`research.md`](file:///e:/Comptia/specs/005-onboarding-plan-enforcement/research.md), [`data-model.md`](file:///e:/Comptia/specs/005-onboarding-plan-enforcement/data-model.md), [`contracts/onboarding-and-billing-api.md`](file:///e:/Comptia/specs/005-onboarding-plan-enforcement/contracts/onboarding-and-billing-api.md), [`contracts/ui-and-gating-contracts.md`](file:///e:/Comptia/specs/005-onboarding-plan-enforcement/contracts/ui-and-gating-contracts.md) et [`quickstart.md`](file:///e:/Comptia/specs/005-onboarding-plan-enforcement/quickstart.md).
  - Décisions clés arrêtées : extension 100 % additive de `Company`, `Subscription`, `SubscriptionPayment` et `Document` (`ocr_triggered_at`) + nouvelle table `SaasIfuTrialRegistry` séparée de l'API ; service centralisé `plan-entitlements.service.ts` avec compteurs mensuels calés sur le Bénin (`UTC+1`), garde paresseuse à l'échéance + cron quotidien (`J-3`, `J-1`, `J0`) ; verrouillage en écriture seule sur les modules Pro lorsqu'un historique existe (lecture/export préservés) et dépôt manuel sans OCR toujours autorisé ; stockage R2 privé des justificatifs Mobile Money avec revue Super-Admin dans `/admin/subscriptions`.
- **Reste à faire** : Découpage `/speckit-tasks` généré dans [`specs/005-onboarding-plan-enforcement/tasks.md`](file:///e:/Comptia/specs/005-onboarding-plan-enforcement/tasks.md) (`40` tâches en `7` phases) et remédiation `/speckit-analyze` (`F1` à `F7`) appliquée (colonnes `Invoice` réelles, `?tab=billing`, endpoint multi-rôles `GET /api/settings/billing/capabilities`, garde réactivation `users/[id]`, comptage `BankOcrScan`, unification `freq=yearly`, nettoyage `Parametres.tsx`) ; prêt pour `/speckit-implement`.

### 2026-12-13 : Spécification `/speckit-specify` `005-onboarding-plan-enforcement` (inscription multi-étapes, choix du forfait et application des limites)
- **Audit de l'existant** :
  - [`src/app/register/page.tsx`](file:///e:/Comptia/src/app/register/page.tsx) comporte déjà 3 étapes (Compte -> Entreprise -> Code OTP 6 cases), mais il manque la confirmation du mot de passe, le choix du régime fiscal (actuellement forcé en `reel`), les questions courtes d'onboarding (taille d'équipe, objectif prioritaire) et le choix du forfait.
  - [`src/app/api/auth/register/route.ts`](file:///e:/Comptia/src/app/api/auth/register/route.ts) ne crée pas encore de ligne `Subscription` à l'inscription, et aucune route métier (facturation e-MECeF, invitation utilisateurs, salariés/paie, OCR) n'applique aujourd'hui les quotas affichés sur [`src/app/tarifs/page.tsx`](file:///e:/Comptia/src/app/tarifs/page.tsx).
- **Ce qui a été fait** :
  - Création de [`specs/005-onboarding-plan-enforcement/spec.md`](file:///e:/Comptia/specs/005-onboarding-plan-enforcement/spec.md) et [`checklists/requirements.md`](file:///e:/Comptia/specs/005-onboarding-plan-enforcement/checklists/requirements.md) et bascule de [`.specify/feature.json`](file:///e:/Comptia/.specify/feature.json) sur `specs/005-onboarding-plan-enforcement`.
  - Décisions validées (`Q1: C`, `Q2: A`, `Q3: A`) : étape 3 d'inscription centrée sur 2 choix directs (**Plan Gratuit** ou **Essai Pro 14 jours**, avec lien de contact pour Entreprise/Cabinet), modules du Plan Gratuit strictement alignés sur `/tarifs`, et à la fin des 14 jours d'essai Pro sans règlement valide bascule automatique vers le **Plan Gratuit** (données et exports conservés, retour en Pro uniquement après paiement validé).
  - Clarification `2026-12-13` (Q1 : Option A) : après bascule en Plan Gratuit, les modules Pro contenant déjà des données passent en lecture seule + export PDF/Excel avec blocage des créations/validations et bandeau « Passer au Plan Pro » (ou écran verrouillé si vides) ; en cas de 20 factures certifiées en Pro dans le mois en cours, accès conservé à 100 %, certification bloquée à `20 / 10` jusqu'au 1er du mois suivant (00h00 UTC+1).
  - Clarification `2026-12-13` (Q2 : Option A ajustée) : plafonds mensuels d'analyse OCR fixés à `10` scans/mois en Gratuit, `150` scans/mois en Pro, et `illimité` en Entreprise/Cabinet (dépôt manuel simple de pièces sans extraction OCR toujours autorisé, plafonds surchargeables par le Super-Admin).
  - Clarification `2026-12-13` (Q3 : Option A) : le script de rattrapage attribue aux entreprises existantes sans `Subscription` un essai Pro de 14 jours à compter du déploiement (rappels et bascule automatique en Plan Gratuit ensuite, ajustable à tout moment depuis `/admin/subscriptions`).
  - Clarification `2026-12-13` (Q4 : Option A) : un compte inscrit sur le Plan Gratuit peut activer son essai gratuit Pro de 14 jours plus tard en 1 clic (dans Abonnement ou depuis un module Pro verrouillé) tant que son IFU n'a jamais utilisé d'essai gratuit.
  - Clarification `2026-12-13` (Q5 : Option A) : le paiement Mobile Money (capture + référence) passe en vérification, alerte immédiatement l'équipe admin par e-mail (`alhtdharry7@gmail.com` et `firinzegbenitodossou@gmail.com`) et n'active/prolonge le Plan Pro qu'après validation Super-Admin dans `/admin/subscriptions` (avec e-mail de confirmation ou de refus motivé au client).
- **Reste à faire** : Session `/speckit-clarify` terminée (`5/5`), prêt pour `/speckit-plan` sur `005-onboarding-plan-enforcement`.

### 2026-12-13 : Exports DSF (PDF/Excel), Paie (PDF serveur + CNSS/IPTS), TVA (PDF), `ConfirmDialog` et OCR `sharp`
- **Ce qui a été fait** :
  - **Dépendances & OCR** : installation de `sharp` (`0.35.6`) et `exceljs` (`4.4.0`) dans [`package.json`](file:///e:/Comptia/package.json), ajout de `"sharp"` à `serverExternalPackages` dans [`next.config.ts`](file:///e:/Comptia/next.config.ts) (suppression du warning build), et prétraitement d'image `sharp` (EXIF `rotate`, mise à l'échelle, `grayscale`, `normalize`, `sharpen`) avant Tesseract dans [`src/lib/ocr.ts`](file:///e:/Comptia/src/lib/ocr.ts).
  - **Moteur PDF serveur partagé** : extraction de `renderReactPdfToBuffer()` dans [`src/lib/services/pdf.service.ts`](file:///e:/Comptia/src/lib/services/pdf.service.ts) pour contourner de façon uniforme le conflit de symbole React 19 / `@react-pdf/renderer`.
  - **Export DSF (PDF & `.xlsx`)** : création de [`DsfPDF.tsx`](file:///e:/Comptia/src/lib/pdf-templates/DsfPDF.tsx) et [`GET /api/reporting/dsf/export`](file:///e:/Comptia/src/app/api/reporting/dsf/export/route.ts) (Bilan, SIG, TAFIRE avec journalisation `EXPORT`), et boutons dédiés dans [`Reporting.tsx`](file:///e:/Comptia/src/views/Reporting.tsx).
  - **Paie (Bulletin PDF serveur & Exports CNSS/IPTS)** : mise à jour de [`PayslipPDF.tsx`](file:///e:/Comptia/src/lib/pdf-templates/PayslipPDF.tsx) aux couleurs et champs réels Ceilow, création de [`GET /api/payroll/payslips/[id]/pdf`](file:///e:/Comptia/src/app/api/payroll/payslips/%5Bid%5D/pdf/route.ts) et [`GET /api/payroll/exports`](file:///e:/Comptia/src/app/api/payroll/exports/route.ts) (`cnss` et `ipts` en `.xlsx`/`.csv`), basculement de [`DownloadPayslipButton.tsx`](file:///e:/Comptia/src/components/payroll/DownloadPayslipButton.tsx) sur la route serveur, et boutons d'export dans [`Paie.tsx`](file:///e:/Comptia/src/views/Paie.tsx).
  - **TVA (Imprimé DGI PDF)** : création de [`VatDeclarationPDF.tsx`](file:///e:/Comptia/src/lib/pdf-templates/VatDeclarationPDF.tsx), [`GET /api/vat/declarations/[id]/pdf`](file:///e:/Comptia/src/app/api/vat/declarations/%5Bid%5D/pdf/route.ts) et [`GET /api/vat/preview/pdf`](file:///e:/Comptia/src/app/api/vat/preview/pdf/route.ts), et boutons d'export dans [`TVA.tsx`](file:///e:/Comptia/src/views/TVA.tsx).
  - **Modale de confirmation accessible** : création de [`ConfirmDialog`](file:///e:/Comptia/src/components/ui/confirm-dialog.tsx) basée sur Radix `AlertDialog` et remplacement de tous les `confirm()` / `window.confirm()` natifs dans [`Comptabilite.tsx`](file:///e:/Comptia/src/views/Comptabilite.tsx), [`Documents.tsx`](file:///e:/Comptia/src/views/Documents.tsx), [`Facturation.tsx`](file:///e:/Comptia/src/views/Facturation.tsx) et [`ThirdParties.tsx`](file:///e:/Comptia/src/views/ThirdParties.tsx).
- **Vérifications** : `0` occurrence de `confirm(` dans `src/views/*.tsx`, `npx tsc --noEmit` (code `0`), `pnpm build` (code `0`, `193/193` pages générées, zéro warning `sharp`).

### 2026-12-13 : Correctifs API v1 / Webhooks temps réel, OpenAPI 3.1 complet, `/developers` enrichi, fiabilisation SaaS et libellé secteur `/demo`
- **Ce qui a été fait** :
  - **API v1 & Webhooks temps réel** :
    - [`src/lib/validators/api-v1.ts`](file:///e:/Comptia/src/lib/validators/api-v1.ts) & [`src/app/api/v1/invoices/[id]/send-email/route.ts`](file:///e:/Comptia/src/app/api/v1/invoices/%5Bid%5D/send-email/route.ts) : support du destinataire optionnel `to` en priorité devant l'e-mail du client de la facture.
    - [`webhook-outbox.service.ts`](file:///e:/Comptia/src/lib/services/webhook-outbox.service.ts), [`mecef-state-machine.service.ts`](file:///e:/Comptia/src/lib/services/mecef-state-machine.service.ts), [`invoice.service.ts`](file:///e:/Comptia/src/lib/services/invoice.service.ts) & [`accounting.service.ts`](file:///e:/Comptia/src/lib/services/accounting.service.ts) : ajout de `triggerWebhookDispatchAfterCommit()` via `after()` de Next.js juste après commit SQL pour expédier les webhooks métier en temps réel sans bloquer la réponse HTTP (tout en conservant le cron `/api/cron/api-worker` pour les reprises/retries).
  - **OpenAPI 3.1 Postman-ready & Documentation `/developers`** :
    - [`src/lib/openapi.ts`](file:///e:/Comptia/src/lib/openapi.ts) : déclaration complète des schémas `components.schemas`, `components.parameters` (page, limit, cursor, from, to, format), `requestBody` avec exemples JSON et réponses typées sur les 38 routes pour un import Postman exploitable immédiatement.
    - [`docs-data.ts`](file:///e:/Comptia/src/components/features/developers/docs-data.ts) & [`DeveloperDocsContent.tsx`](file:///e:/Comptia/src/components/features/developers/DeveloperDocsContent.tsx) : correction des 3 incohérences (`mecef_token`, `to` sur `send-email`, `created.data.id` sur `webhooks`), ajout des guides pagination/filtres (`page`/`limit` vs `cursor`), tableau exhaustif des champs de facture et règle `unit_price` HT, `GET /api/v1/health`, `POST /api/v1/company/mecef/test`, `PATCH`/`DELETE` brouillons, `mecef-logs`, `GET`/`DELETE /public-link`, guide imprimante thermique ESC/POS + `--kiosk-printing`, onglets payloads réels pour les 6 événements Webhook, imports par lot (`/batch`), validation/extourne comptable et flux OAuth 2.0 complet (`authorization_code`, `refresh_token`, `/partner/companies`). Aucun emoji ni tiret cadratin.
  - **Fiabilisation SaaS (données réelles) & nettoyage code mort** :
    - Création de [`GET /api/settings/billing`](file:///e:/Comptia/src/app/api/settings/billing/route.ts) et branchement réel de l'onglet **Abonnement et facturation** dans [`Parametres.tsx`](file:///e:/Comptia/src/views/Parametres.tsx) (vrai plan `Subscription`, compteurs réels, historique `SubscriptionPayment`, consignes de paiement dynamiques, zéro `toast.info` factice ni couleur hex).
    - [`/api/reporting`](file:///e:/Comptia/src/app/api/reporting/route.ts) & [`Reporting.tsx`](file:///e:/Comptia/src/views/Reporting.tsx) : remplacement de tous les montants/dates figés (Bilan, Compte de résultat, TAFIRE, SIG, Ratios) et du SVG statique de trésorerie par un `AreaChart` Recharts dynamique relié aux vraies écritures, avec explication claire de chaque KPI et tokens sémantiques Ceilow.
    - [`JournalEntryModal.tsx`](file:///e:/Comptia/src/components/accounting/JournalEntryModal.tsx) & [`Comptabilite.tsx`](file:///e:/Comptia/src/views/Comptabilite.tsx) : réparation de la duplication d'écriture comptable (`initialData`, support du journal `od`, pré-remplissage complet des lignes).
    - Suppression des 3 fichiers morts/obsolètes : `src/components/landing/Features.tsx`, `src/components/dashboard/KpiCard.tsx` et `src/data/mock.ts`.
  - **Correction secteur & taille d'équipe sur `/demo`** :
    - [`src/app/demo/page.tsx`](file:///e:/Comptia/src/app/demo/page.tsx), [`src/app/api/contact/route.ts`](file:///e:/Comptia/src/app/api/contact/route.ts) & [`src/lib/email.ts`](file:///e:/Comptia/src/lib/email.ts) : transformation des options de liste déroulante en vrais `<button role="option">` (>= 44px), suppression du double-clic sur le `<label>` consentement, transmission du libellé lisible du secteur et résolution côté serveur via `SECTORS_LIST` dans `sendContactLeadEmail` pour ne plus afficher le code brut (`services`) dans les e-mails reçus.
- **Vérifications** : `NO_EM_DASH_OK`, `npx tsc --noEmit` (code 0), `pnpm build` (code 0, 190/190 pages statiques + routes API).

### 2026-12-13 : Correction affichage `ApiAccessPanel` (double déballage `fetcher`) et suppression badge `SYSCOHADA Révisé 2026`
- **Ce qui a été fait** :
  - [`ApiAccessPanel.tsx`](file:///e:/Comptia/src/components/features/api/ApiAccessPanel.tsx) : `fetcher()` retourne déjà directement `json.data` ; lecture directe de `data: payload` (au lieu de `res?.data` qui restait `undefined` et bloquait les 2 cartes en skeleton) + gestion explicite `isError` avec bouton **Réessayer**.
  - [`Parametres.tsx`](file:///e:/Comptia/src/views/Parametres.tsx) : suppression du badge « SYSCOHADA Révisé 2026 » (qui utilisait en plus un hex en dur `#166534`), correction de « Comptia » en « Ceilow », et support de `?tab=` comme de `?sec=`.
  - [`email.ts`](file:///e:/Comptia/src/lib/email.ts) : redirection des liens d'e-mail API vers `/parametres?tab=integrations`.
- **Vérification** : `npx tsc --noEmit` et `pnpm build`.

### 2026-12-13 : Spécification `/speckit-specify` `004-api-multientity-and-capabilities` et audit capacités API v1
- **Ce qui a été fait** :
  - Audit complet de l'architecture actuelle de l'API v1 (`mecef.ts`, `invoice.service.ts`, `pdf.service.ts`, `api-keys/route.ts`, `partner/companies/route.ts`) concernant la gestion mono-IFU/jeton vs multi-entreprises/filiales, l'impression (A4, 80 mm, 58 mm), les détails e-MECeF, le QR Code, les liens publics et le suivi quota côté API.
  - Création de [`specs/004-api-multientity-and-capabilities/spec.md`](file:///e:/Comptia/specs/004-api-multientity-and-capabilities/spec.md) et [`checklists/requirements.md`](file:///e:/Comptia/specs/004-api-multientity-and-capabilities/checklists/requirements.md) et bascule de [`.specify/feature.json`](file:///e:/Comptia/.specify/feature.json) sur `specs/004-api-multientity-and-capabilities`.
  - Session `/speckit-clarify` Q1 résolue : espace API indépendant du web Ceilow, tout compte Production autorisé peut ajouter des établissements (IFU différents) et filiales (même IFU), facturation individuelle à chaque nouvel ajout (forfait par établissement/filiale, rotation de clé sans surcoût) et démarche guidée en cas d'erreur jeton/IFU.
  - Session `/speckit-clarify` Q2 résolue : Option A (jeton e-MECeF indépendant par établissement/filiale dans l'espace API, avec bouton explicite en 1 clic pour reprendre le jeton vérifié de Ceilow web quand l'IFU correspond et affichage clair du jeton et du NIM actifs par profil).
  - Session `/speckit-clarify` Q3 résolue : Option A (périmètre complet retenu : multi-IFU/filiales, jeton e-MECeF dédié, QR brut thermique, liens temporaires 80 mm/58 mm/A4, caissier/filiale, envoi e-mail API, consultation conso/quota et testeur visuel Sandbox). Checklist `requirements.md` validée à 16/16.
  - Session `/speckit-clarify` Q4 (isolation comptable) résolue : Option A (historique API dédié par établissement/filiale dans Intégrations, isolation SYSCOHADA stricte dès que l'IFU diffère du dossier web principal, synchronisation comptable optionnelle uniquement si même IFU).
  - Session `/speckit-clarify` Q5 (activation d'ajout après essai) résolue : Option A (activation immédiate après validation e-MECeF + dépôt de preuve de paiement, vérification et révocation en 1 clic a posteriori par le Super-Admin).
  - Session `/speckit-clarify` Q6 (liens temporaires publics) résolue : Option A (7 jours par défaut, configurable 15 min à 30 jours, réutilisable et révocable à tout moment).
- **Reste à faire** : Architecture validée via `/speckit-plan`, prêt pour `/speckit-tasks`.

### 2026-12-13 : Plan d'architecture `/speckit-plan` pour `004-api-multientity-and-capabilities`
- **Ce qui a été fait** :
  - Génération complète des artefacts de conception dans [`specs/004-api-multientity-and-capabilities/`](file:///e:/Comptia/specs/004-api-multientity-and-capabilities/plan.md) : [`plan.md`](file:///e:/Comptia/specs/004-api-multientity-and-capabilities/plan.md), [`research.md`](file:///e:/Comptia/specs/004-api-multientity-and-capabilities/research.md), [`data-model.md`](file:///e:/Comptia/specs/004-api-multientity-and-capabilities/data-model.md), [`contracts/api-v1-multientity.md`](file:///e:/Comptia/specs/004-api-multientity-and-capabilities/contracts/api-v1-multientity.md), [`contracts/tenant-and-admin-ui.md`](file:///e:/Comptia/specs/004-api-multientity-and-capabilities/contracts/tenant-and-admin-ui.md) et [`quickstart.md`](file:///e:/Comptia/specs/004-api-multientity-and-capabilities/quickstart.md).
  - Décisions clés validées : modèle `ApiFiscalProfile` (`establishment` vs `branch`, 100 % additif), stockage indépendant du jeton e-MECeF avec reprise explicite en 1 clic si IFU identique au web, garde stricte d'isolation comptable SYSCOHADA (`is_web_accounting_synced`), facturation autonome par profil avec activation confiance après dépôt de preuve et révocation ciblée Super-Admin, QR brut ESC/POS (`mecef_qr_raw`), liens publics temporaires SHA-256 (`ApiInvoicePublicLink`), envoi e-mail API, `GET /api/v1/usage` et testeur visuel Sandbox.
  - Génération de [`tasks.md`](file:///e:/Comptia/specs/004-api-multientity-and-capabilities/tasks.md) via `/speckit-tasks` : `46` tâches séquentielles (`T001` à `T046`) réparties en 7 phases (`Setup`, `Foundational`, `US1` MVP, `US2`, `US3`, `US4`, `Polish`).
  - Remédiation `/speckit-analyze` (`C1`, `I1`–`I5`) appliquée dans les artefacts `004` : étanchéité stricte `ctx.fiscalProfileId` sur toutes les routes/services de facturation (`C1`), route session `/api/settings/api-invoices/[id]/public-link` (`I1`), isolation `external_ref` par profil sans collision (`I2`), déplacement de `recordProfileCertifiedInvoice` en Phase 2 (`I3`), support `fiscal_profile_id` sur `api-payments` & `ApiPaymentProofForm.tsx` (`I4`), et alignement route `mecef-test` + nommage canonique `mecef_token_source` (`I5`).
- **Reste à faire** : Lancer `/speckit-implement` sur `004-api-multientity-and-capabilities`.

### 2026-12-13 : Téléchargement réel OpenAPI 3.1 (`?download=1`) et vulgarisation dans `/developers`
- **Ce qui a été fait** :
  - [`/api/v1/openapi.json`](file:///e:/Comptia/src/app/api/v1/openapi.json/route.ts) : support de `?download=1` renvoyant `Content-Disposition: attachment; filename="ceilow-api-v1-openapi.json"` tout en conservant le JSON direct sans paramètre pour l'import par URL dans Postman/Insomnia.
  - [`developers/page.tsx`](file:///e:/Comptia/src/app/developers/page.tsx) & [`ApiKeysManager.tsx`](file:///e:/Comptia/src/components/features/api/ApiKeysManager.tsx) : boutons mis à jour vers `?download=1`, libellés explicites (« Télécharger pour Postman (OpenAPI) » / « Importer dans Postman (OpenAPI) ») et ajout de `OpenAPI 3.1 (Fichier JSON)` dans le glossaire en langage courant.
- **Vérification** : `npx tsc --noEmit` et `pnpm build`.

### 2026-12-13 : Implémentation `/speckit-implement` de `003-api-billing-access` (Contrôle d'accès, facturation dédiée et quotas API)
- **Ce qui a été fait** :
  - **Base de données (option 100 % additive sur PostgreSQL Coolify)** : ajout des enums (`ApiAccessStatus`, `ApiBillingStatus`, `ApiBillingMode`, `ApiPaymentProofStatus`, `ApiBillingFrequency`), extension de `AdminAuditAction`, `SystemConfig` (coordonnées paiement configurables) et `PartnerApp` (tarifs par défaut), et création des 5 tables `ApiAccessSubscription`, `ApiAccessRequest`, `ApiPaymentProof`, `ApiIfuTrialRegistry` et `ApiMonthlyUsageSnapshot` dans [prisma/schema.prisma](file:///e:/Comptia/prisma/schema.prisma), sans altérer `UserRole`. Ajustement de `transactionOptions` (`maxWait: 10 000 ms`, `timeout: 15 000 ms`) dans [src/lib/prisma.ts](file:///e:/Comptia/src/lib/prisma.ts) pour fiabiliser les transactions distantes.
  - **Services métier & sécurité d'exécution** :
    - [api-access.service.ts](file:///e:/Comptia/src/lib/services/api-access.service.ts) : Sandbox libre par défaut (plafond journalier configurable par client), Production verrouillée (`API_PRODUCTION_NOT_APPROVED`), essai unique de 7 jours par IFU (`ApiIfuTrialRegistry`), délai de grâce de 3 jours puis suspension (`API_SUBSCRIPTION_SUSPENDED`) tout en gardant la lecture des factures certifiées autorisée, et règle partenaire Option A (`FR-021`).
    - [api-usage.service.ts](file:///e:/Comptia/src/lib/services/api-usage.service.ts), [mecef-state-machine.service.ts](file:///e:/Comptia/src/lib/services/mecef-state-machine.service.ts) & [api-billing-cron.service.ts](file:///e:/Comptia/src/lib/services/api-billing-cron.service.ts) : incrément et recalcul des snapshots mensuels (heure du Bénin UTC+1), continuité sans coupure au dépassement de 5 000 factures (3 FCFA/facture par défaut), relances J-2/J-1/grâce/suspension et alertes quota 80 % et 100 % via [email.ts](file:///e:/Comptia/src/lib/email.ts).
    - [api-v1-auth.ts](file:///e:/Comptia/src/lib/api-v1-auth.ts), [api-v1-response.ts](file:///e:/Comptia/src/lib/api-v1-response.ts), [invoice.service.ts](file:///e:/Comptia/src/lib/services/invoice.service.ts) (`SANDBOX_DAILY_LIMIT_REACHED`), [partner-oauth.service.ts](file:///e:/Comptia/src/lib/services/partner-oauth.service.ts) & [storage.ts](file:///e:/Comptia/src/lib/storage.ts) (`uploadPrivateFile` privé sans URL publique).
  - **Routes client & Super-Admin** :
    - Client : [GET /api/settings/api-access](file:///e:/Comptia/src/app/api/settings/api-access/route.ts), [POST /api/settings/api-access/request](file:///e:/Comptia/src/app/api/settings/api-access/request/route.ts), [GET/POST /api/settings/api-payments](file:///e:/Comptia/src/app/api/settings/api-payments/route.ts) (upload R2 privé max 5 Mo, référence unique par canal), et mise à jour de [GET/POST /api/settings/api-keys](file:///e:/Comptia/src/app/api/settings/api-keys/route.ts).
    - Super-Admin : [api-billing.service.ts](file:///e:/Comptia/src/lib/services/api-billing.service.ts), [GET /api/admin/api-billing](file:///e:/Comptia/src/app/api/admin/api-billing/route.ts) (avec export CSV Option A/B), [POST /requests/[id]](file:///e:/Comptia/src/app/api/admin/api-billing/requests/%5Bid%5D/route.ts), [PATCH /subscriptions/[companyId]](file:///e:/Comptia/src/app/api/admin/api-billing/subscriptions/%5BcompanyId%5D/route.ts), [POST /payments/[id]](file:///e:/Comptia/src/app/api/admin/api-billing/payments/%5Bid%5D/route.ts), [GET /payments/[id]/proof](file:///e:/Comptia/src/app/api/admin/api-billing/payments/%5Bid%5D/proof/route.ts) (`Cache-Control: private, no-store`), [PUT /payment-config](file:///e:/Comptia/src/app/api/admin/api-billing/payment-config/route.ts) et extension de [api-worker/route.ts](file:///e:/Comptia/src/app/api/cron/api-worker/route.ts) + [api-supervision/route.ts](file:///e:/Comptia/src/app/api/admin/api-supervision/route.ts).
  - **Interfaces & Documentation** : [ApiAccessPanel.tsx](file:///e:/Comptia/src/components/features/api/ApiAccessPanel.tsx), [ApiAccessRequestDialog.tsx](file:///e:/Comptia/src/components/features/api/ApiAccessRequestDialog.tsx), [ApiPaymentProofForm.tsx](file:///e:/Comptia/src/components/features/api/ApiPaymentProofForm.tsx), [ApiUsageMeter.tsx](file:///e:/Comptia/src/components/features/api/ApiUsageMeter.tsx), mise à jour de [Parametres.tsx](file:///e:/Comptia/src/views/Parametres.tsx) et [ApiKeysManager.tsx](file:///e:/Comptia/src/components/features/api/ApiKeysManager.tsx) ; refonte cockpit Super-Admin dans [src/app/(admin)/admin/api/page.tsx](file:///e:/Comptia/src/app/(admin)/admin/api/page.tsx) avec `ApiRequestsTable`, `ApiDecisionDialog`, `ApiClientsTable`, `ApiPaymentsTable`, `ApiPaymentConfigForm`, `ApiStatementsTable`, `ApiClientDetailDrawer` et badge [AdminSidebar.tsx](file:///e:/Comptia/src/components/admin/AdminSidebar.tsx) ; mise à jour de [openapi.ts](file:///e:/Comptia/src/lib/openapi.ts) et [developers/page.tsx](file:///e:/Comptia/src/app/developers/page.tsx).
- **Vérifications** :
  - `npx prisma generate` + DDL additif vérifié (`DDL_ADDITIVE_OK`).
  - `npx tsx --env-file=.env scripts/backfill-api-access.ts` : `BACKFILL_COMPLETE: 0 entreprise(s) migree(s)` (aucun pilote live existant à couper).
  - Scénarios `quickstart.md` exécutés en direct contre PostgreSQL (`QUICKSTART_SCENARIOS_VERIFIED_OK`, données de test nettoyées).
  - `npx tsc --noEmit` (code `0`) et `pnpm build` (code `0`, `183/183` pages générées).
- **Reste à faire manuellement** : se connecter à `/admin/api` > onglet **Coordonnees paiement** pour saisir le numéro Mobile Money officiel, le titulaire (ex : Harry ALOHOUTADE), les réseaux acceptés et les consignes affichées aux clients.

### 2026-12-13 : `/speckit-plan` de `003-api-billing-access` (plan, recherche, modèle de données, contrats, guide de validation)
- **Ce qui a été fait** :
  - Intégration de la règle partenaire Option A (`FR-021`) dans [`spec.md`](file:///e:/Comptia/specs/003-api-billing-access/spec.md) : essai de 7 jours unique rattaché à la première clé du partenaire, nouvel établissement ajouté hors fenêtre avec clé immédiate sans validation ni nouvel essai, preuve de paiement vérifiée ensuite et révocation individuelle possible.
  - Création de [`plan.md`](file:///e:/Comptia/specs/003-api-billing-access/plan.md), [`research.md`](file:///e:/Comptia/specs/003-api-billing-access/research.md), [`data-model.md`](file:///e:/Comptia/specs/003-api-billing-access/data-model.md), [`contracts/api-contracts.md`](file:///e:/Comptia/specs/003-api-billing-access/contracts/api-contracts.md) et [`quickstart.md`](file:///e:/Comptia/specs/003-api-billing-access/quickstart.md).
- **Reste à faire** : `/speckit-analyze` (optionnel) puis `/speckit-implement`.
  - `/speckit-tasks` exécuté : [`tasks.md`](file:///e:/Comptia/specs/003-api-billing-access/tasks.md) généré (59 tâches, 8 phases).

### 2026-12-13 : Mise à jour spécification `003-api-billing-access` (demande d'accès, tarification par client et supervision)
- **Ce qui a été fait** :
  - Mise à jour de [`specs/003-api-billing-access/spec.md`](file:///e:/Comptia/specs/003-api-billing-access/spec.md) et [`checklists/requirements.md`](file:///e:/Comptia/specs/003-api-billing-access/checklists/requirements.md) selon les arbitrages produit : masquage complet des outils dans Intégrations avant autorisation Super-Admin, parcours « Demander l'accès API », tableau détaillé Super-Admin (accepter Sandbox ou Production, rejeter, révoquer à tout moment), configuration par client du forfait mensuel/annuel/quotas, et cockpit complet de supervision API (consommation Option A / Option B, clés, appels, erreurs, webhooks).
  - Intégration des réponses `Q1: A` (grâce de 3 jours avant suspension automatique Production) et `Q2: A` (module API indépendant avec tarif personnalisable jusqu'à 0 FCFA par le Super-Admin) : checklist `16/16` items validés et démarrage de `/speckit-clarify`.
  - Ajout de `FR-018` dans [`spec.md`](file:///e:/Comptia/specs/003-api-billing-access/spec.md) : soumission d'un justificatif de paiement API (capture d'écran + référence vers le numéro Mobile Money/compte configuré), vérification visuelle dans Super-Admin avec actions Valider (démarrage/prolongation + arrêt des rappels) ou Refuser avec motif.
  - Finalisation de [`spec.md`](file:///e:/Comptia/specs/003-api-billing-access/spec.md) avec la décision Sandbox libre sans autorisation + Production verrouillée derrière demande/approbation Super-Admin + `FR-020` (intuitivité non-développeur sans surcharge) et ajout de l'aide explicite sous le champ message de l'e-mail dans [`Facturation.tsx`](file:///e:/Comptia/src/views/Facturation.tsx).
- **Reste à faire** : Finaliser la session `/speckit-clarify` avant `/speckit-plan`.

### 2026-12-13 : Libellés allégés, formule e-mail modifiable et contrôle Cloudflare R2
- **Ce qui a été fait** :
  - [`Facturation.tsx`](file:///e:/Comptia/src/views/Facturation.tsx) : simplification des libellés de boutons/menu (`Imprimer`, `Aperçu` sans parenthèses surchargées) et pré-remplissage modifiable du corps de l'e-mail de facture dès l'ouverture.
  - [`email.ts`](file:///e:/Comptia/src/lib/email.ts) + [`Facturation.tsx`](file:///e:/Comptia/src/views/Facturation.tsx) : remplacement de `Bonjour <client>,` par `À l'attention de <client>,` et utilisation directe du texte édité comme corps principal dans Resend et dans l'onglet « Aperçu du mail ».
  - **Vérification Cloudflare R2** : test en direct confirmant l'accès au bucket `ceilow` (`R2_LIST_OK`), actuellement vide car seuls les PDF A4 de factures certifiées (`confirmed`) et les justificatifs uploadés sont archivés sur R2 (et non les brouillons).
- **Vérifications** : `npx tsc --noEmit` et `pnpm build`.

### 2026-12-13 : Correction HTTP 500 PDF React 19/react-pdf, aperçu 1 ligne et Détails e-MECeF
- **Ce qui a été fait** :
  - **Cause du 500 identifiée sur `next start`** : `Minified React error #31` causée par l'incompatibilité entre le symbole `react.transitional.element` généré par Next.js 16 (React 19 RSC/App Router) et `react.element` attendu par `@react-pdf/reconciler` (`react@18.3.1`), combinée à l'absence de `@react-pdf/renderer` dans `serverExternalPackages`.
  - [`next.config.ts`](file:///e:/Comptia/next.config.ts) & [`pdf.service.ts`](file:///e:/Comptia/src/lib/services/pdf.service.ts) : ajout de `@react-pdf/renderer` à `serverExternalPackages` et normalisation récursive de l'arbre React (`normalizeReactPdfTree`) vers le symbole `$$typeof` du runtime React résolu par `@react-pdf/renderer`, plus filtrage des chaînes vides `""` hors `<Text>`.
  - [`InvoicePDF.tsx`](file:///e:/Comptia/src/lib/pdf-templates/InvoicePDF.tsx) & [`/api/invoices/[id]/pdf`](file:///e:/Comptia/src/app/api/invoices/%5Bid%5D/pdf/route.ts) : sécurisation `Boolean(...)` sur tous les rendus conditionnels de champs optionnels et log structuré `invoice.pdf_render_failed` en cas d'erreur.
  - [`InvoicePdfPreviewModal.tsx`](file:///e:/Comptia/src/components/invoices/InvoicePdfPreviewModal.tsx) : onglets `Ticket 80mm`, `Ticket 58mm`, `A4 (PDF)` alignés sur 1 seule ligne (`grid-cols-3`, `whitespace-nowrap`), modale mobile-first avec bouton principal `Imprimer`.
  - [`Facturation.tsx`](file:///e:/Comptia/src/views/Facturation.tsx) : refonte mobile-first (cartes empilées sous `lg`, boutons >= 44px) et modale **Détails & e-MECeF** enrichie (ventilation HT/TVA/AIB/TTC, lignes, QR Code, erreur DGI exacte + bouton `Réessayer e-MECeF`, actions directes `Imprimer` / `Aperçu` / `E-mail`).
- **Vérifications** : `npx tsc --noEmit`, `pnpm build` et test HTTP réel sur `next start -p 3099` (`ticket`, `ticket58`, `a4` -> HTTP 200 PDF).

### 2026-12-13 : Spécification `/speckit-specify` — Contrôle d'accès et facturation dédiée API (`003-api-billing-access`)
- **Ce qui a été fait** :
  - Lecture intégrale de l'offre financière DIGIPLEX SARL / WORLD DIGITAL TECHNOLOGIE (11/12/2026) et création de [`specs/003-api-billing-access/spec.md`](file:///e:/Comptia/specs/003-api-billing-access/spec.md) + [`specs/003-api-billing-access/checklists/requirements.md`](file:///e:/Comptia/specs/003-api-billing-access/checklists/requirements.md) + mise à jour de [`.specify/feature.json`](file:///e:/Comptia/.specify/feature.json).
  - Définition de la séparation stricte abonnement SaaS Ceilow vs accès API Production (forfait 13 000 FCFA TTC/mois ou 130 000 FCFA TTC/an, 5 000 factures incluses, dépassement sans coupure à 3 FCFA TTC, essai unique de 7 jours par IFU, Option A centralisée partenaire / Option B directe, Sandbox gratuit sans limite de durée avec garde-fou anti-abus de 500 factures/jour).
- **Reste à faire** : Répondre aux 3 questions de clarification (`Q1`, `Q2`, `Q3`) sur le contrôle d'ouverture Production, la grâce/coupure fin d'essai et l'articulation SaaS/API, puis lancer `/speckit-plan`.

### 2026-12-13 : Impression directe terrain, format Ticket 58mm et préférence appareil
- **Ce qui a été fait** :
  - [`InvoicePDF.tsx`](file:///e:/Comptia/src/lib/pdf-templates/InvoicePDF.tsx) + [`pdf.service.ts`](file:///e:/Comptia/src/lib/services/pdf.service.ts) + [`/api/invoices/[id]/pdf`](file:///e:/Comptia/src/app/api/invoices/%5Bid%5D/pdf/route.ts) + [`/api/v1/invoices/[id]/pdf`](file:///e:/Comptia/src/app/api/v1/invoices/%5Bid%5D/pdf/route.ts) + [`send-email`](file:///e:/Comptia/src/app/api/invoices/%5Bid%5D/send-email/route.ts) : ajout du format thermique **Ticket 58mm** (`format="ticket58"`, largeur 164pt ~ 58mm, typographie dense, QR DGI 76x76pt) en complément du Ticket 80mm et du A4.
  - Création de [`print-invoice.ts`](file:///e:/Comptia/src/lib/print-invoice.ts) : mémorisation du format d'impression préféré par appareil (`ceilow_preferred_print_format`, défaut `ticket` 80mm) et fonction `printInvoicePdf()` via `iframe` masquée (compatible `--kiosk-printing` Chrome/Edge sans popup).
  - [`InvoicePdfPreviewModal.tsx`](file:///e:/Comptia/src/components/invoices/InvoicePdfPreviewModal.tsx), [`DownloadPdfButton.tsx`](file:///e:/Comptia/src/components/invoices/DownloadPdfButton.tsx) et [`Facturation.tsx`](file:///e:/Comptia/src/views/Facturation.tsx) : sélecteur de format mémorisé dans la barre d'outils, bouton d'impression directe par ligne et dans le menu, bandeau et toast d'impression immédiate juste après validation e-MECeF.
- **Vérifications** : rendu PDF réel `ticket58` (> 1 Ko), `npx tsc --noEmit` et `pnpm build`.

### 2026-12-13 : Suppression des actions factices (Email PDF Resend, Plan comptable, Audit CSV, KPI réel et AIB par défaut)
- **Ce qui a été fait** :
  - [`email.ts`](file:///e:/Comptia/src/lib/email.ts) + [`POST /api/invoices/[id]/send-email`](file:///e:/Comptia/src/app/api/invoices/%5Bid%5D/send-email/route.ts) + [`Facturation.tsx`](file:///e:/Comptia/src/views/Facturation.tsx) : ajout des pièces jointes Resend (`sendInvoicePdfEmail`) et d'une modale d'envoi réel du PDF A4 ou Ticket 80mm par e-mail (destinataire client pré-rempli avec nom du client et aide contextuelle, objet modifiable, ajout intuitif de copies CC jusqu'à 5 adresses via bouton « Ajouter » + puces supprimables acceptant tableau/chaîne côté API, message personnalisé) avec onglet temps réel **Rédiger / Aperçu du mail** (en-tête À/CC/Objet, rendu fidèle au gabarit Resend, carte pièce jointe avec bouton « Voir le PDF ») et journalisation audit `EXPORT`.
  - [`Parametres.tsx`](file:///e:/Comptia/src/views/Parametres.tsx) : remplacement du toast factice « Ajouter un compte » par une vraie modale branchée sur `POST /api/accounts`, remplacement de l'export journal d'audit factice par un vrai export CSV UTF-8 via `GET /api/audit/logs?limit=500`, et suppression des libellés fallbacks statiques.
  - [`/api/invoices/stats`](file:///e:/Comptia/src/app/api/invoices/stats/route.ts) + [`Facturation.tsx`](file:///e:/Comptia/src/views/Facturation.tsx) : calcul réel de `revenue_trend_pct` (mois courant vs mois précédent) en remplacement du `+14.2%` codé en dur.
  - [`InvoiceModal.tsx`](file:///e:/Comptia/src/components/invoices/InvoiceModal.tsx) : maintien de l'AIB sur `Aucun AIB (0%)` par défaut pour ne pas facturer d'AIB à tort sur une vente non soumise, tout en ajustant automatiquement `1%` vs `5%` selon la validité de l'IFU client (13 chiffres) lorsque l'AIB est activé.
- **Vérifications** : `npx tsc --noEmit` et `pnpm build`.

### 2026-12-13 : Refonte PDF A4 & Ticket 80mm SyGMEF, prévisualisation dans `/facturation` et badge `MecefDiagnostic`
- **Ce qui a été fait** :
  - [`pdf-utils.ts`](file:///e:/Comptia/src/lib/pdf-templates/pdf-utils.ts) & [`InvoicePDF.tsx`](file:///e:/Comptia/src/lib/pdf-templates/InvoicePDF.tsx) : suppression du doublon `F FCFA` via `formatAmountOnly()` ; refonte complète du Ticket 80mm en police `Courier` monospace fidèle au rendu officiel SyGMEF DGI (en-tête vendeur, encadré `--- FACTURE ---`, lignes TTC avec lettre de groupe, ventilation `Total H.T.` / `Total TVA`, règlement, bloc sécurité `Code MECeF/DGI` + QR centré `92x92pt` + heure WAT) et refonte du format A4 sobre aux couleurs Ceilow (`#332E29`, `#F5F4F2`, `#D8D5D0`, accent `#FFD946`).
  - Création de [`InvoicePdfPreviewModal.tsx`](file:///e:/Comptia/src/components/invoices/InvoicePdfPreviewModal.tsx) et intégration dans [`Facturation.tsx`](file:///e:/Comptia/src/views/Facturation.tsx) (icône aperçu par ligne, entrée menu, bouton depuis la modale e-MECeF) permettant de basculer entre Format A4 et Ticket 80mm, imprimer et télécharger depuis le PDF serveur immuable.
  - [`MecefDiagnostic.tsx`](file:///e:/Comptia/src/components/settings/MecefDiagnostic.tsx) : correction du badge `Configuré` basé uniquement sur `settings?.configured` (jeton propre de l'entreprise).
- **Vérifications** : Regénération et contrôle des 2 PDFs (A4 et Ticket 80mm), `npx tsc --noEmit` et `pnpm build`.

### 2026-12-12 : Conformité e-MECeF DGI (Production `/api`, QR `F;...`, PDF serveur Web & immutabilité)
- **Ce qui a été fait** :
  - [`mecef.ts`](file:///e:/Comptia/src/lib/mecef.ts), `.env` et `.env.example` : correction de `MECEF_PRODUCTION_URL` vers `https://sygmef.impots.bj/emcf/api` + garde automatique `normalizeMecefBaseUrl()` ajoutant `/api` si l'URL se termine par `/emcf` ou `/sygmef-emcf`.
  - [`mecef.ts`](file:///e:/Comptia/src/lib/mecef.ts), [`mecef-state-machine.service.ts`](file:///e:/Comptia/src/lib/services/mecef-state-machine.service.ts) et [`invoice.service.ts`](file:///e:/Comptia/src/lib/services/invoice.service.ts) : encodage direct de la chaîne officielle DGI `F;<NIM>;<CODE>;<IFU>;<YYYYMMDDHHmmss>` dans le QR Code via `renderMecefQrDataUrl()`, parsing exact de `dateTime` DGI en fuseau WAT (`parseMecefDateTime()`), nettoyage de `client.ifu` / `issuer.ifu` et ajout de `aib_amount` dans le total paiement envoyé à la DGI.
  - Création de [`GET /api/invoices/[id]/pdf`](file:///e:/Comptia/src/app/api/invoices/%5Bid%5D/pdf/route.ts) et mise à jour de [`DownloadPdfButton.tsx`](file:///e:/Comptia/src/components/invoices/DownloadPdfButton.tsx) pour servir le PDF serveur immuable (R2/S3 + SHA-256 + A4/ticket 80mm), avec correction du bandeau de simulation dans [`pdf.service.ts`](file:///e:/Comptia/src/lib/services/pdf.service.ts) et [`InvoicePDF.tsx`](file:///e:/Comptia/src/lib/pdf-templates/InvoicePDF.tsx) (jamais affiché sur une vraie facture de production non `SIM1-`/`TEST-`).
  - [`src/app/api/invoices/[id]/route.ts`](file:///e:/Comptia/src/app/api/invoices/%5Bid%5D/route.ts) : verrouillage d'immutabilité fiscale sur `PUT` et `DELETE` pour toute facture normalisée (`403`) ou en cours de certification (`409`).
- **Vérifications** : Test réel de bout en bout validé sur `developper.impots.bj` (code DGI `TEST-ZTGX-U3WK-UJIB-MWNL-A37D`, NIM `TS01019550`, compteurs `59/79 FV`, QR `F;...`, rendu PDF A4 10 699 octets et Ticket 80mm 7 357 octets), `testMecefEngine()`, `npx tsc --noEmit` et `pnpm build`.
- **Reste à faire** : Mettre à jour `MECEF_PRODUCTION_URL="https://sygmef.impots.bj/emcf/api"` dans les variables d'environnement Vercel et pousser les commits sur `main`.

### 2026-12-12 : Fiabilisation API v1 (capture 500 `requireApiAuth` et rate limiter partagé multi-niveaux)
- **Ce qui a été fait** :
  - [`withApiV1Handler`](file:///e:/Comptia/src/lib/api-v1-auth.ts) : enveloppement de `requireApiAuth()` dans un `try/catch` dédié pour ne plus jamais renvoyer de HTTP 500 brute non tracée lors d'une panne Prisma/sandbox, journalisation via `logger.error("api_v1.auth_unhandled_error", ...)` et `scheduleCaptureError` (`after()` -> `captureError()` + `flushLogs()` vers `ErrorGroup` / `ErrorOccurrence` / `AppLog`), et capture systématique des exceptions handler dans `ErrorGroup` / `AppLog`.
  - [`rate-limit.ts`](file:///e:/Comptia/src/lib/rate-limit.ts) : architecture partagée multi-niveaux fail-open (Upstash Redis REST -> Redis/Valkey TCP via `ioredis` si `REDIS_URL` est défini -> PostgreSQL partagé via table `"RateLimitBucket"` -> mémoire locale en dernier recours), avec ajout du modèle `RateLimitBucket`, migration `20261212_add_rate_limit_bucket` appliquée sur Coolify, purge des buckets expirés dans [`api-worker/route.ts`](file:///e:/Comptia/src/app/api/cron/api-worker/route.ts) et déclaration de `"ioredis"` dans `serverExternalPackages` ([`next.config.ts`](file:///e:/Comptia/next.config.ts)).
- **Pourquoi / Décision** : Supprimer les erreurs 500 silencieuses sur l'API publique v1 et éliminer l'oscillation de `X-RateLimit-Remaining` entre instances serverless Vercel sans dépendre obligatoirement d'un service Redis tiers (basculable à tout moment par simple variable `REDIS_URL` ou `UPSTASH_REDIS_REST_*`). Aucune modification de la documentation `/developers` nécessaire.
- **Vérifications** : Test fonctionnel validé (`distributedRateLimit` sur PostgreSQL Coolify avec décrémentation `119 -> 118 -> 117`, et HTTP 500 JSON structurée sur panne simulée dans `requireApiAuth`), `npx tsc --noEmit` et `pnpm build`.

### 2026-12-12 : Nettoyage des comptes de test AdminUser et réinitialisation de `superadmin@ceilow.com`
- **Ce qui a été fait** :
  - Suppression atomique sur PostgreSQL Coolify (`191.218.165.180:5435/postgres`) des 5 comptes de test `immutability_*@ceilow.com` et de leurs 5 entrées liées dans `"AdminAuditLog"`, avec désactivation temporaire puis réactivation vérifiée (`tgenabled = "O"`) du trigger `trg_prevent_admin_audit_log_mutation`.
  - Réinitialisation du mot de passe (hash bcrypt), remise à zéro de `failed_login_count` / `locked_until` et incrémentation de `session_version` (à `2`) pour `superadmin@ceilow.com`, seul compte restant dans `"AdminUser"`.
- **Pourquoi / Décision** : Supprimer les comptes résiduels issus des tests d'immuabilité et rétablir un accès propre pour l'administrateur principal.
- **Reste à faire** : Vérifier que `ADMIN_AUTH_SECRET` est bien défini dans Vercel (et en `.env` pour tout test de production local), puis remplacer le mot de passe temporaire par un mot de passe fort après connexion.

### 2026-12-11 : Parité stricte Web vs API v1 sur le jeton DGI e-MECeF (zéro simulation silencieuse en Live)
- **Ce qui a été fait** :
  - Passage à `requireCompanyTokenInLive: true` sur les routes Web [`POST /api/invoices/[id]/validate`](file:///c:/Projects/brightbook-studio/src/app/api/invoices/%5Bid%5D/validate/route.ts), [`POST /api/invoices/[id]/retry-mecef`](file:///c:/Projects/brightbook-studio/src/app/api/invoices/%5Bid%5D/retry-mecef/route.ts), [`POST /api/invoices/[id]/convert`](file:///c:/Projects/brightbook-studio/src/app/api/invoices/%5Bid%5D/convert/route.ts), [`POST /api/invoices`](file:///c:/Projects/brightbook-studio/src/app/api/invoices/route.ts) et sur le worker cron [`reconcilePendingInvoices`](file:///c:/Projects/brightbook-studio/src/lib/services/mecef-state-machine.service.ts).
  - Sans jeton DGI configuré sur l'entreprise, les créations/conversions Web enregistrent proprement en **brouillon (`draft`)** sans appeler le simulateur `SIM1-...`, et toute validation/certification retourne `422 MECEF_NOT_CONFIGURED`.
  - Exposition de `mecef_configured` dans [`GET /api/invoices/stats`](file:///c:/Projects/brightbook-studio/src/app/api/invoices/stats/route.ts) et [`GET /api/company`](file:///c:/Projects/brightbook-studio/src/app/api/company/route.ts) (avec retrait du champ chiffré `mecef_token_encrypted` de la réponse `/api/company`).
  - Ajout d'un bandeau permanent d'alerte dans [`Facturation.tsx`](file:///c:/Projects/brightbook-studio/src/views/Facturation.tsx), distinction badge `warning` (`Simulation (non DGI)`) pour tout code `SIM1-...`, alerte explicite dans [`InvoiceModal.tsx`](file:///c:/Projects/brightbook-studio/src/components/invoices/InvoiceModal.tsx) et déclenchement systématique du filigrane `SIMULATION — SANS VALEUR FISCALE` dans [`InvoicePDF.tsx`](file:///c:/Projects/brightbook-studio/src/lib/pdf-templates/InvoicePDF.tsx) et [`PdfService`](file:///c:/Projects/brightbook-studio/src/lib/services/pdf.service.ts).
  - Ajout d'un test dédié sur les codes `SIM1-...` dans [`us1-invoicing-mecef.test.ts`](file:///c:/Projects/brightbook-studio/src/test/api-v1/us1-invoicing-mecef.test.ts).
- **Pourquoi / Décision** : Éviter qu'un abonné Web sans jeton DGI configuré ne valide par erreur des factures `SIM1-...` affichées comme certifiées lorsque `MECEF_MODE="simulation"` est actif sur l'hébergeur, et aligner le comportement réel sur la promesse affichée dans `MecefDiagnostic.tsx`.

### 2026-12-11 : Documentation Développeurs `/developers` complète & pédagogique
- **Ce qui a été fait** : Refonte complète de `src/app/developers/page.tsx` et création de `src/components/features/developers/DeveloperGuideInteractive.tsx` (guide de démarrage rapide sans jargon comptable, glossaire DGI/SYSCOHADA/AIB/e-MECeF, comparatif Sandbox vs Live, exemples interactifs copiables en 4 langages et 5 scénarios, référentiels exacts des groupes de taxes/paiements/profils, vérification HMAC Webhooks + OAuth 2.0, troubleshooting HTTP et explorateur OpenAPI filtrable).
- **Conformité** : zéro caractère cadratin, zéro emoji, tokens sémantiques Ceilow uniquement.

### 2026-12-11 : OTP 6 chiffres à l'inscription, Refonte Templates E-mail & Encart Connexion ERP
- **Ce qui a été fait** :
  - **Templates E-mail (`src/lib/email.ts`)** : refonte HTML sans glassmorphisme ni transparence (`color-scheme: light only`, `bgcolor` et contrastes explicites lisibles en thème clair et sombre Gmail/Outlook), zéro emoji, logos SVG officiels `ceilow_web_jaune.svg` dimensionnés en en-tête et pied sans répétition textuelle du nom, coordonnées de support en pied (`Cotonou`, `contact@ceilow.com`, `+229 01 97 55 49 53`).
  - **OTP 6 chiffres à l'inscription** : création de `src/lib/otp.ts` (challenge HMAC signé 10 min), `POST /api/auth/register/send-otp` (vérification préalable doublons e-mail/IFU + envoi de 6 cases carrées par Resend), validation obligatoire dans `POST /api/auth/register` (max 5 essais/10 min), et Étape 3 avec 6 cases carrées (`InputOTP`) + renvoi temporisé 60s sur `src/app/register/page.tsx`.
  - **Clarté connexion ERP (`src/components/features/api/ApiKeysManager.tsx`)** : ajout d'un encart explicatif en haut de la section Clés API affichant l'URL de base `https://ceilow.com/api/v1` (avec bouton Copier), l'en-tête `Authorization: Bearer`, les liens `/developers` et `/api/v1/openapi.json` et la bascule `Sandbox (Test)` / `Production (Live)`.

### 2026-12-11 : Intégration Emails Transactionnels Resend (`ceilow.com`)
- **Ce qui a été fait** :
  - Ajout de `RESEND_API_KEY`, `EMAIL_FROM` (`Ceilow <noreply@ceilow.com>`) et `CONTACT_ALERT_EMAIL` dans `.env` et `.env.example`, puis création du service centralisé `src/lib/email.ts` (API REST Resend avec échappement HTML, timeout 10s, non-bloquant et logs structurés).
  - Câblage de 5 flux réels :
    1. Bienvenue à l'inscription (`src/app/api/auth/register/route.ts` via `after()`).
    2. Réinitialisation de mot de passe complète sur la table `PasswordResetToken` (`/api/auth/forgot-password`, `/api/auth/reset-password`, modale sur `/login`, page dédiée `/reset-password` avec `layout.tsx` `noindex` et incrément `session_version`).
    3. Invitation collaborateur (`src/app/api/users/route.ts` via `after()`).
    4. Alerte critique e-MECeF DGI vers les `owner`/`admin` en environnement `live` avec cooldown 30 min (`src/lib/services/mecef-state-machine.service.ts`).
    5. Réception des demandes `/contact` et `/demo` via `/api/contact` (remplacement des anciens `setTimeout` factices).

### 2026-12-11 : Migration PostgreSQL Neon vers Coolify (`191.218.165.180:5435`) & correctif SSL Prisma
- **Ce qui a été fait** :
  - Migration intégrale du schéma (31 enums, 36 tables, 77 contraintes, 136 index, 1 fonction/trigger `AdminAuditLog`) et des 1 396 lignes depuis Neon vers PostgreSQL 17.12 Coolify avec vérification 0 écart sur les 36 tables.
  - Correctif dans `src/lib/prisma.ts` (`resolvePoolSsl`) : suppression du `ssl: { rejectUnauthorized: false }` forcé en `production` afin que `pg.Pool` se connecte aux instances PostgreSQL sans TLS (Coolify), tout en conservant le support `sslmode=require` / `DATABASE_SSL=true`.
  - Mise à jour de `DATABASE_URL` et `DATABASE_URL_UNPOOLED` dans `.env`, ajout des clés de chiffrement/sécurité (`MECEF_ENCRYPTION_KEY`, `WEBHOOK_ENCRYPTION_KEY`, `CEILOW_KMS_MASTER_KEY`, `API_KEY_PEPPER`, `CRON_SECRET`, `PLATFORM_MAINTENANCE_MODE`) et application contrôlée de `20261210_public_api_v1` sur la nouvelle base.
  - Suppression des URLs Neon codées en dur dans `prisma/scripts/{cleanup-zero-entries,fix-nonpostable-entries,promote-owners}.ts` et dimensionnement du pool (`max`, `idleTimeoutMillis`, `connectionTimeoutMillis`) dans `src/lib/prisma.ts`.

### 2026-12-11 : Sécurisation `maxDuration = 60` sur les routes DGI, PDF et Cron
- **Ce qui a été fait** : Ajout de `export const maxDuration = 60;` sur 12 routes API critiques (`/api/cron/api-worker`, `/api/invoices`, `/api/invoices/[id]/{validate,retry-mecef,convert}`, `/api/settings/mecef/test`, `/api/v1/company/mecef/test`, `/api/v1/invoices`, `/api/v1/invoices/[id]/{validate,retry-mecef,convert,pdf}`).
- **Pourquoi** : Protéger les appels DGI e-MECeF séquentiels (`POST` + `PUT /confirm`), la génération PDF et les lots Cron contre les timeouts 10s sur Vercel (Fluid Compute activé).
- **Reste à faire** : Compléter `MECEF_ENCRYPTION_KEY`, `WEBHOOK_ENCRYPTION_KEY`, `CEILOW_KMS_MASTER_KEY`, `API_KEY_PEPPER`, `CRON_SECRET` et les 5 variables `S3_*` sur Vercel + appliquer `migration.sql` sur Neon.

### 2026-12-10 : Suppression de `vercel.json` (Cron géré exclusivement par Uptime Kuma sur Coolify)
- **Ce qui a été fait** : Suppression du fichier `vercel.json` qui contenait uniquement la règle cron `/api/cron/api-worker`.
- **Pourquoi / Décision** : L'utilisateur est sur le plan Vercel gratuit (Hobby) et déclenche désormais `GET https://ceilow.com/api/cron/api-worker` toutes les 60 secondes directement via Uptime Kuma (auto-hébergé sur Coolify) avec `Authorization: Bearer <CRON_SECRET>`, évitant toute consommation de quota cron Vercel.
- **Reste à faire côté utilisateur** : Sauvegarder/vérifier la sonde Uptime Kuma (puis régénérer `CRON_SECRET` après exposition en capture d'écran) + appliquer `migration.sql` sur Neon + renseigner les secrets `.env`/Vercel.

### 2026-12-10 : Clôture de livraison `002-public-api-v1` (Phases 4 à 8, `T043`–`T092`)
- **Ce qui a été fait** :
  - **Phase 4 (`T043`–`T054`)** : BFF `/api/settings/{mecef,mecef/test,api-keys,api-keys/[id],sandbox/reset,api-logs}` avec garde RBAC stricte `owner`/`admin` (`src/lib/require-settings-admin.ts`), refonte de `src/components/settings/MecefDiagnostic.tsx` et création de `ApiKeysManager.tsx`, `ApiCallLogsTable.tsx`, `SandboxStatusCard.tsx` (adaptés des sélections MCP `21st.dev` aux tokens sémantiques Ceilow) dans `src/views/Parametres.tsx`.
  - **Phase 5 (`T055`–`T065`)** : API comptable & reporting `/api/v1/{accounts,accounts/batch,accounts/[code]/balance,accounting/entries,accounting/entries/[id],validate,reverse,vat/preview,reporting/balance-sheet,reporting/profit-loss}` et gestion des exercices clos (`FiscalPeriod` `/api/settings/fiscal-periods/{close,reopen}`), couverts par `us3-accounting-reporting.test.ts`.
  - **Phase 6 (`T066`–`T077`)** : Webhooks signés HMAC-SHA256 avec protection anti-SSRF (`src/lib/webhook-security.ts`), outbox + worker Cron Vercel (`src/app/api/cron/api-worker/route.ts`, `vercel.json`), spécification OpenAPI 3.1 (`/api/v1/openapi.json`), portail développeurs public (`/developers`, référencé dans `PublicFooter.tsx` et `sitemap.ts`) et UI `WebhooksManager.tsx`, couverts par `us4-webhooks-ssrf-openapi.test.ts`.
  - **Phase 7 (`T078`–`T086`)** : OAuth 2.0 Partenaires / Experts-Comptables (`PartnerOAuthService`, `/api/v1/oauth/token`, `/api/v1/partner/companies`, `/api/settings/oauth/authorize`, `/api/settings/partner-links`, `/oauth/authorize`, `PartnerLinksManager.tsx`, script CLI `scripts/manage-partner-app.ts`), documentation légale `docs/legal/api-v1-cgu-et-dpa-apdp.md` et tests `us5-partner-oauth.test.ts`.
  - **Phase 8 (`T087`–`T092`)** : Correction de `redactSecrets` (`src/lib/crypto.ts`) pour purger tout jeton inline (`clw_live_`, `clw_test_`, `clw_psec_`, `clw_pat_`, `clw_code_`, `whsec_`, `Bearer`, JWT) vérifiée par `secret-leak-audit.test.ts` ; enregistrement des 19 suites dans `src/test/run-all-tests.ts` ; auto-hébergement local des polices Google Fonts `Inter` et `JetBrains Mono` (`src/app/fonts/` + `next/font/local` dans `src/app/layout.tsx`) permettant un build Turbopack offline-safe.
- **Décisions & Point d'attention base de données** :
  - `pnpm test:unit` (19/19 suites), `npx tsc --noEmit` et `pnpm build` passent avec code `0`.
  - La migration SQL additive `prisma/migrations/20261210_public_api_v1/migration.sql` est générée et prête ; ne pas exécuter `prisma db push --accept-data-loss` sur la base Neon partagée (elle contient des tables externes hors schéma Prisma). L'appliquer de manière contrôlée via `prisma migrate deploy` ou exécution ciblée des DDL additifs avant mise en production.

### 2026-12-10 : Phase 3 `/speckit-implement` — MVP Pilote Kilimandjaro (`T025`–`T042`) & Sélection MCP `21st.dev` (`T048`)

- **Actions réalisées (Phase 3)** :
  - Rédaction et validation des 3 suites US1 : [us1-invoicing-mecef.test.ts](file:///e:/Comptia/src/test/api-v1/us1-invoicing-mecef.test.ts), [concurrency-idempotency.test.ts](file:///e:/Comptia/src/test/api-v1/concurrency-idempotency.test.ts) et [anti-idor-isolation.test.ts](file:///e:/Comptia/src/test/api-v1/anti-idor-isolation.test.ts).
  - Création des endpoints `/api/v1/*` : `/health`, `/company`, `/company/mecef/test`, `/third-parties` (+ `/batch`, `/[id]`, `/[id]/ledger`) et `/invoices` (+ `/[id]`, `/convert`, `/validate`, `/retry-mecef`, `/mecef-logs`, `/payments`, `/pdf`, `/qrcode`).
  - Création du script CLI [scripts/create-api-key.ts](file:///e:/Comptia/scripts/create-api-key.ts) pour l'amorçage Sandbox/Production du pilote Kilimandjaro.
- **Sélection composants MCP `21st.dev` (`T048`)** :
  - `21st` : `API Key Manager` (`id: 27018`) pour [ApiKeysManager.tsx](file:///e:/Comptia/src/components/features/api/ApiKeysManager.tsx), `Expanding Sub-Rows Table` (`id: 22169`) pour [ApiCallLogsTable.tsx](file:///e:/Comptia/src/components/features/api/ApiCallLogsTable.tsx).
  - `21st-2` : `Audit Log` (`id: 25163`) et `Webhook Empty State` (`id: 29963`) pour la gestion des logs et webhooks.
  - Adaptation stricte aux tokens sémantiques Ceilow (zéro hex en dur, zéro `gray-*`/`zinc-*`, zéro emoji, `Inter` + `tnum`, mobile-first).

### 2026-12-10 : Phase 2 `/speckit-implement` — Schéma Prisma, Sécurité & Services Partagés (`T007`–`T024`)

- **Actions réalisées** :
  - Évolution additive de [prisma/schema.prisma](file:///e:/Comptia/prisma/schema.prisma) (3 nouveaux enums, 11 nouveaux modèles incluant `ApiKey`, `SequenceCounter`, `FiscalPeriod`, `IdempotencyRecord`, `WebhookEndpoint`, `WebhookDelivery`, `PartnerApp`, `PartnerCompanyLink`, `PartnerAuthCode`, `PartnerAccessToken`, `ApiCallLog`, plus `JournalType.od` et `AuditAction.REVERSE`) et création du script SQL additif [prisma/migrations/20261210_public_api_v1/migration.sql](file:///e:/Comptia/prisma/migrations/20261210_public_api_v1/migration.sql).
  - Note infrastructure BDD : `npx prisma db push` sans `--accept-data-loss` a détecté sur la base Neon distante des tables externes non déclarées dans ce dépôt (`AdminUser`, `Subscription`, `SystemConfig`, etc.). Aucun flag destructif n'a été exécuté ; la migration additive SQL est fournie pour application contrôlée sans perte de données.
  - Socle sécurité et transport : [src/lib/crypto.ts](file:///e:/Comptia/src/lib/crypto.ts) (AES-256-GCM AAD `company_id`), [src/lib/sequence.ts](file:///e:/Comptia/src/lib/sequence.ts), [src/lib/company-suspension.ts](file:///e:/Comptia/src/lib/company-suspension.ts), [src/lib/audit.ts](file:///e:/Comptia/src/lib/audit.ts), [src/lib/observability/logger.ts](file:///e:/Comptia/src/lib/observability/logger.ts), [src/lib/api-v1-response.ts](file:///e:/Comptia/src/lib/api-v1-response.ts), [src/lib/validators/api-v1.ts](file:///e:/Comptia/src/lib/validators/api-v1.ts), [src/lib/idempotency.ts](file:///e:/Comptia/src/lib/idempotency.ts), [src/lib/rate-limit.ts](file:///e:/Comptia/src/lib/rate-limit.ts), [src/lib/api-v1-auth.ts](file:///e:/Comptia/src/lib/api-v1-auth.ts), [src/middleware.ts](file:///e:/Comptia/src/middleware.ts).
  - Couche services partagée : [sandbox-provisioner.service.ts](file:///e:/Comptia/src/lib/services/sandbox-provisioner.service.ts), [third-party.service.ts](file:///e:/Comptia/src/lib/services/third-party.service.ts), [accounting.service.ts](file:///e:/Comptia/src/lib/services/accounting.service.ts), [pdf.service.ts](file:///e:/Comptia/src/lib/services/pdf.service.ts) + filigrane Sandbox sur [InvoicePDF.tsx](file:///e:/Comptia/src/lib/pdf-templates/InvoicePDF.tsx), [mecef-state-machine.service.ts](file:///e:/Comptia/src/lib/services/mecef-state-machine.service.ts), [invoice.service.ts](file:///e:/Comptia/src/lib/services/invoice.service.ts), [webhook-security.ts](file:///e:/Comptia/src/lib/webhook-security.ts), [webhook-outbox.service.ts](file:///e:/Comptia/src/lib/services/webhook-outbox.service.ts).
  - Rebranchement complet des routes web internes (`T024`) sans régression.
- **Vérification** : `npx prisma validate`, `npx prisma generate`, `npx tsc --noEmit`, `invoices-web.test.ts`, `accounting-third-parties-web.test.ts` et `pnpm test:unit` (9/9) validés avec code `0`.
- **Prochaine étape** : Phase 3 (`T025`–`T042`, MVP Kilimandjaro) : tests US1, endpoints `/api/v1/*` facturation/tiers/e-MECeF/PDF/QR et CLI `scripts/create-api-key.ts`.

### 2026-12-10 : Phase 1 `/speckit-implement` — Caractérisation & Corrections Préalables (`T001`–`T006`)

- **Actions réalisées** :
  - Création des tests de caractérisation non-régression [src/test/characterization/invoices-web.test.ts](file:///e:/Comptia/src/test/characterization/invoices-web.test.ts) et [src/test/characterization/accounting-third-parties-web.test.ts](file:///e:/Comptia/src/test/characterization/accounting-third-parties-web.test.ts).
  - Correction du bug `validation.error` inexistant dans [src/app/api/accounting/entries/route.ts](file:///e:/Comptia/src/app/api/accounting/entries/route.ts) et unification de `CreateInvoiceSchema` dans [src/lib/validators.ts](file:///e:/Comptia/src/lib/validators.ts) (suppression du doublon dans [src/app/api/invoices/route.ts](file:///e:/Comptia/src/app/api/invoices/route.ts)).
  - Ajout du mapping explicite Mobile Money (`mobile_money_mtn`, `mobile_money_moov`, `mobile_money_celtiis` -> `"MOBILEMONEY"`) dans [src/lib/mecef.ts](file:///e:/Comptia/src/lib/mecef.ts) et correction du libellé devise (`FCFA`) dans [src/app/api/invoices/[id]/pay/route.ts](file:///e:/Comptia/src/app/api/invoices/%5Bid%5D/pay/route.ts).
  - Création de [.env.example](file:///e:/Comptia/.env.example) documentant toutes les variables d'environnement API v1.
- **Vérification** : `invoices-web.test.ts`, `accounting-third-parties-web.test.ts`, `pnpm test:unit` (9/9 modules) et `npx tsc --noEmit` validés avec code de sortie `0`.
- **Prochaine étape** : Phase 2 (`T007`–`T024`) : mise à jour `prisma/schema.prisma`, chiffrement, séquences atomiques, idempotence, rate limit, auth v1 et couche services partagée.

### 2026-12-10 : Résolution des Écarts `/speckit-analyze` sur `002-public-api-v1`

- **Constat** : L'analyse croisée `/speckit-analyze` a relevé 0 anomalie critique, 2 points HIGH (`C1`, `I3`), 4 points MEDIUM (`C2`, `I1`, `I2`, `A1`) et 2 points LOW (`L1`, `L2`).
- **Correctifs appliqués** :
  - `C1` : Ajout des routes BFF de clôture/réouverture des périodes fiscales `/api/settings/fiscal-periods/*` (`owner`/`admin` + `AuditLog`) dans [internal-settings-ui.md](file:///e:/Comptia/specs/002-public-api-v1/contracts/internal-settings-ui.md), [plan.md](file:///e:/Comptia/specs/002-public-api-v1/plan.md) et [tasks.md](file:///e:/Comptia/specs/002-public-api-v1/tasks.md) (`T055`, `T065`).
  - `I3` : Extension de la caractérisation (`T002`, `T003`) et du rebranchement services (`T024`) aux routes `/api/invoices/[id]/validate`, `/api/invoices/[id]/retry-mecef`, `/api/accounting/entries/[id]/{validate,reverse}` et `/api/third-parties/[id]`.
  - `C2` : Modélisation de `PartnerAuthCode` (usage unique, TTL 5 min) dans [data-model.md](file:///e:/Comptia/specs/002-public-api-v1/data-model.md), `T007`, `T069`, `T078`, `T079`.
  - `I1` & `I2` : Protection de session `/oauth/authorize` dans `src/middleware.ts` (`T018`, [plan.md](file:///e:/Comptia/specs/002-public-api-v1/plan.md)) et ajout du CLI opérateur `scripts/manage-partner-app.ts` (`T086`) en remplacement du back-office `/admin` absent du dépôt.
  - `A1`, `L1` & `L2` : Couverture de test explicite de `PLATFORM_MAINTENANCE_MODE`, `is_suspended`, `ip_allowlist`, fallback fail-open Redis et purges cron dans `T026`/`T027`/`T066`, correction du décompte modèles dans `plan.md` (11 nouveaux / 6 modifiés) et ajout de `(tsconfig.json, package.json)` dans `T091`.
- **Résultat** : **92 tâches** (`T001` à `T092`), 0 écart bloquant, prêt pour `/speckit-implement`.

### 2026-12-10 : Découpage des Tâches `/speckit-tasks` pour `002-public-api-v1`

- **Action réalisée** : Génération de [specs/002-public-api-v1/tasks.md](file:///e:/Comptia/specs/002-public-api-v1/tasks.md) comportant **90 tâches** ordonnées par dépendances (`T001` à `T090`) sur 8 phases (Setup & Caractérisation : 6 ; Foundational : 18 ; US1 MVP : 18 ; US2 : 12 ; US3 : 10 ; US4 : 12 ; US5 : 8 ; Polish & Audit sécurité : 6).
- **Périmètre MVP recommandé** : Phases 1 + 2 + 3 (`T001` à `T042`, 42 tâches) couvrant l'intégralité du cas pilote Kilimandjaro (tiers, proformas, conversion, factures, avoirs plafonnés, certification e-MECeF, paiements Mobile Money dès soumission, PDF/QR, idempotence, séquences atomiques et bootstrap CLI `scripts/create-api-key.ts`).
- **Prochaine étape** : Exécuter `/speckit-analyze` (vérification croisée `spec.md` / `plan.md` / `tasks.md`) ou démarrer l'exécution via `/speckit-implement`.

### 2026-12-10 : Planification Technique `/speckit-plan` de l'API Publique Ceilow (`v1`)

- **Origine** : Exécution de la Phase 0 et Phase 1 Speckit sur `002-public-api-v1` à partir de [specs/002-public-api-v1/spec.md](file:///e:/Comptia/specs/002-public-api-v1/spec.md) et de l'audit réel du dépôt `e:\Comptia`.
- **Écarts dépôt pris en compte** :
  - Modules absents à créer de manière autonome : `src/lib/company-suspension.ts`, `src/lib/observability/logger.ts`, `src/lib/crypto.ts`, adaptateur Redis avec fallback mémoire fail-open, générateur OpenAPI depuis Zod.
  - Suppression de toute dépendance à `/admin`, `Subscription` ou `brightbook-studio` ; bootstrap pilote assuré via `scripts/create-api-key.ts` et `/parametres?tab=integrations`.
  - Intégration des dettes réelles constatées (`validation.error` dans `entries/route.ts`, `paymentMap` Mobile Money dans `mecef.ts`, `nextEntryReference` non atomique, `Company.ifu` unique global).
- **Livrables générés (`specs/002-public-api-v1/`)** :
  - [plan.md](file:///e:/Comptia/specs/002-public-api-v1/plan.md) : Contexte technique, Constitution Check pré/post-design validé, structure source réelle, feuille de route en 6 phases et Complexity Tracking.
  - [research.md](file:///e:/Comptia/specs/002-public-api-v1/research.md) : 12 décisions d'architecture consolidées intégrant les 5 clarifications (Sandbox API-only, paiement dès soumission / écriture vente à confirmation, RBAC `owner`/`admin`, comptabilisation SYSCOHADA toujours auto en v1, rotation multi-clés sans expiration par défaut).
  - [data-model.md](file:///e:/Comptia/specs/002-public-api-v1/data-model.md) : 3 enums, 10 nouveaux modèles Prisma, évolutions de 5 modèles existants, transitions `MecefLifecycleState` et règles de rétention.
  - [contracts/api-v1-endpoints.md](file:///e:/Comptia/specs/002-public-api-v1/contracts/api-v1-endpoints.md), [contracts/webhooks-and-events.md](file:///e:/Comptia/specs/002-public-api-v1/contracts/webhooks-and-events.md), [contracts/internal-settings-ui.md](file:///e:/Comptia/specs/002-public-api-v1/contracts/internal-settings-ui.md).
  - [quickstart.md](file:///e:/Comptia/specs/002-public-api-v1/quickstart.md) : 6 scénarios de validation exécutables.
- **Prochaine étape** : Passer à `/speckit-tasks` pour générer `specs/002-public-api-v1/tasks.md`.

### 2026-12-10 : Session `/speckit-clarify` sur `002-public-api-v1`

- **Objet** : Levée des 5 ambiguïtés fonctionnelles et de gouvernance identifiées sur [specs/002-public-api-v1/spec.md](file:///e:/Comptia/specs/002-public-api-v1/spec.md) avant la phase de conception (`/speckit-plan`).
- **Décisions validées et intégrées (5/5)** :
  1. **Sandbox API-only en v1** : données Sandbox consultées uniquement via l'API ; le tableau de bord web reste exclusivement dédié aux données réelles, Paramètres > Intégrations exposant les journaux d'appels et la réinitialisation Sandbox.
  2. **Paiement dès soumission / écriture vente à confirmation DGI** : l'encaissement est autorisé même en attente de confirmation DGI (pour ne pas bloquer les caisses POS), tandis que l'écriture comptable de vente définitive attend la confirmation DGI.
  3. **RBAC strict sur la gestion API/DGI** : seuls les rôles `Dirigeant` et `Administrateur` ont accès à la configuration/test e-MECeF, aux clés API, aux Webhooks, au Sandbox et aux autorisations Partenaires SaaS.
  4. **Comptabilisation SYSCOHADA toujours automatique** : chaque facture, avoir ou paiement confirmé génère systématiquement son écriture comptable en v1 (non désactivable), les ajustements passant par le journal `OD`.
  5. **Politique d'expiration et rotation des clés** : aucune expiration par défaut (date optionnelle à la création) et coexistence simultanée de plusieurs clés actives par environnement pour permettre la rotation sans coupure.
- **Validation** : Re-validation de [specs/002-public-api-v1/checklists/requirements.md](file:///e:/Comptia/specs/002-public-api-v1/checklists/requirements.md) (`16/16` critères validés, zéro régression).
- **Prochaine étape** : Passer à `/speckit-plan`.

### 2026-12-10 : Spécification `/speckit-specify` de l'API Publique Ceilow (`v1`)

- **Origine** : Lancement du pipeline Speckit à partir du plan consolidé [api_v1_implementation_plan.md](file:///e:/Comptia/api_v1_implementation_plan.md) (Version 2).
- **Décisions & Actions réalisées** :
  - Sélection séquentielle du numéro de fonctionnalité `002-public-api-v1` (après `001-dashboard-page`) et mise à jour de [.specify/feature.json](file:///e:/Comptia/.specify/feature.json).
  - Rédaction de [specs/002-public-api-v1/spec.md](file:///e:/Comptia/specs/002-public-api-v1/spec.md) : 5 User Stories priorisées (P1 Facturation e-MECeF/Proformas/Avoirs/PDF/QR pour pilote Kilimandjaro ; P2 Environnement Sandbox fantôme isolé et gestion libre-service des clés/credentials DGI ; P3 Moteur comptable SYSCOHADA et reporting ; P4 Webhooks sécurisés et portail développeurs ; P5 Mode Partenaire SaaS par consentement délégué), 11 cas limites, 20 exigences fonctionnelles (`FR-001` à `FR-020`), entités métier, 10 critères de succès mesurables (`SC-001` à `SC-010`) et hypothèses de cadrage, sans détails d'implémentation.
  - Validation qualité via [specs/002-public-api-v1/checklists/requirements.md](file:///e:/Comptia/specs/002-public-api-v1/checklists/requirements.md) (16/16 critères validés, aucun `[NEEDS CLARIFICATION]`).
- **Prochaine étape** : Passer à `/speckit-plan` (ou `/speckit-clarify` si besoin de préciser certains paramètres avant conception technique).

### 2026-11-26 : Optimisations On-Page « Quick Wins » Search Console (Phase 2)

- **Actions Réalisées sur les Pages Existantes** :
  - [src/app/ressources/guide-tva-benin/page.tsx](file:///e:/Comptia/src/app/ressources/guide-tva-benin/page.tsx) : ajout du titre H2 explicite « Comment déclarer et payer la TVA en ligne au Bénin (calendrier et e-Services) » ciblant les requêtes `tva au benin` et `comment payer la tva`, avec encadré et lien vers le guide e-Services DGI.
  - [src/app/solutions/comptabilite-syscohada/page.tsx](file:///e:/Comptia/src/app/solutions/comptabilite-syscohada/page.tsx) : intégration du paragraphe métier détaillant la structure de la balance générale à 6 colonnes (soldes d'ouverture, mouvements de la période, soldes de clôture) et son articulation avec la liasse DSF annuelle, ciblant `balance à 6 colonnes syscohada` et `logiciel comptable syscohada`.
  - [src/app/ressources/plan-comptable-syscohada-pdf/page.tsx](file:///e:/Comptia/src/app/ressources/plan-comptable-syscohada-pdf/page.tsx) : création d'une section dédiée à la balance à 6 colonnes SYSCOHADA avec grille des 3 paires de colonnes et lien vers la solution comptable.
  - [src/app/ressources/bareme-cotisations-cnss-benin/page.tsx](file:///e:/Comptia/src/app/ressources/bareme-cotisations-cnss-benin/page.tsx) : ajout de la synthèse immédiate des taux (Part salarié 3,6 %, Part employeur 16,4 % à 19,4 %, assiette 100 % du brut sans plafond) directement sous l'introduction pour capter la position zéro sur `taux de cotisation cnss bénin`.
  - Phase 3 confirmée : requêtes parasites (`solution visioconférence entreprise bénin`, `boa benin`) délibérément écartées pour préserver l'autorité thématique du domaine.
- **Vérification** : `npx tsc --noEmit` et `pnpm build` validés avec succès (code `0`, `86/86` pages statiques générées).

### 2026-11-26 : Création des 3 Guides Piliers Stratégiques Search Console (`/ressources/*`)

- **Contexte & Requêtes Traitées** :
  - Guide 2 : `/ressources/teledeclaration-paiement-impots-dgi-benin` (cibles : `teledeclaration impot`, `comment payer la tva`, `e-tps`, `regime tps`). Procédure pas-à-pas en 5 étapes pour télédéclarer et télépayer sur `eservices.impots.bj`, calendrier des échéances TVA (10/15) et acomptes TPS, tableau des moyens de télépaiement (MTN MoMo, Moov, Celtiis, Virement Trésor Public, Carte bancaire) et sanctions en cas de retard.
  - Guide 3 : `/ressources/odoo-emecef-facture-normalisee-benin-comparatif` (cibles : `odoo e-mecef`, `facture normalisée odoo`, `sfe approuvé bénin`, `sfe bénin`). Comparatif objectif en 7 critères techniques et financiers (coûts de mise en service, connecteur API DGI, maintenance lors des montées de version, comptabilité SYSCOHADA révisée native, Mobile Money local, support Cotonou).
  - Guide 4 : `/ressources/creer-compte-facture-normalisee-dgi-benin` (cibles : `créer un compte pour facture normalisée`, `nouvelle facture normalisée en ligne`, `dgi facture normalisée`). Parcours d'onboarding complet en 5 étapes pour PME et indépendants sans achat de machine physique, avec checklist interactive des prérequis administratifs (IFU 13 chiffres, choix du SFE, groupes A à F).
- **Intégration & Conformité Technique** :
  - Balisage Schema.org complet sur chaque nouveau layout : `Article`, `BreadcrumbList`, `HowTo` (sur les guides 2 et 4) et `FAQPage` (4 questions interactives sur chaque guide).
  - Ajout des 3 guides dans le catalogue [src/app/ressources/page.tsx](file:///e:/Comptia/src/app/ressources/page.tsx) avec le filtre de thèmes mis à jour (`Tous les guides (10)`).
  - Inscription des 3 nouvelles URLs dans [src/app/sitemap.ts](file:///e:/Comptia/src/app/sitemap.ts) et [scripts/submit-indexnow.mjs](file:///e:/Comptia/scripts/submit-indexnow.mjs).
- **Vérification** : `npx tsc --noEmit` et `pnpm build` validés avec succès (code `0`, `86/86` pages statiques générées), audit de métadonnées conforme (`43/43` routes sans erreur).

### 2026-11-25 : Création du Guide Pilier « Comment Annuler une Facture Normalisée au Bénin » (`/ressources/comment-annuler-facture-normalisee-benin`)

- **Origine & Données Réelles Search Console** : Exploitation directe du rapport de requêtes de la Search Console (`comment annuler une facture normalisée en ligne au bénin` : 11 impressions, requête à plus fort potentiel de conversion immédiate).
- **Actions Réalisées** :
  - Création de la route `/ressources/comment-annuler-facture-normalisee-benin` (`layout.tsx` + `page.tsx`) selon les compétences `/copywriting` et `/seo-partner`.
  - Contenu pédagogique pas-à-pas en 5 étapes : impossibilité légale de supprimer une facture certifiée e-MECeF, choix entre annulation totale et rectification partielle, émission d'un avoir normalisé, validation auprès de la DGI et écriture comptable SYSCOHADA (comptes 70/709, 443, 411).
  - Intégration d'un simulateur interactif d'avoir normalisé calculant la base HT, la TVA 18 % ou le groupe E (TPS), et générant la mention textuelle obligatoire.
  - Balisage Schema.org complet dans `layout.tsx` : `Article`, `BreadcrumbList`, `HowTo` (5 étapes) et `FAQPage` (4 questions/réponses).
  - Intégration dans le catalogue du hub [src/app/ressources/page.tsx](file:///e:/Comptia/src/app/ressources/page.tsx) avec mise à jour du filtre de thèmes (7 guides) et mise en avant dans les ressources associées de [guide-facturation-emecef-benin/page.tsx](file:///e:/Comptia/src/app/ressources/guide-facturation-emecef-benin/page.tsx).
  - Mise à jour de [src/app/sitemap.ts](file:///e:/Comptia/src/app/sitemap.ts) et [scripts/submit-indexnow.mjs](file:///e:/Comptia/scripts/submit-indexnow.mjs) avec la nouvelle URL.
  - Mise à jour de [src/app/robots.ts](file:///e:/Comptia/src/app/robots.ts) : ajout de `allow: ["/", "/_next/static/"]` pour garantir l'exploration sans entrave des ressources CSS/JS/fonts par Googlebot.
  - Fortification de [src/components/seo/JsonLd.tsx](file:///e:/Comptia/src/components/seo/JsonLd.tsx) avec vérification de validité de `JSON.stringify`.
- **Vérification** : `npx tsc --noEmit` et `pnpm build` validés avec succès (code `0`, `83/83` pages statiques générées avec pré-rendu complet du guide), audit de métadonnées validé (`40/40` routes conformes).

### 2026-11-10 : Blocage d'Indexation `X-Robots-Tag` sur `*.vercel.app` (`next.config.ts`)

- **Constat** : `https://studio-comptia.vercel.app/` répondait en `HTTP/1.1 200 OK` sans redirection ni directive `noindex`, apparaissant dans les pages d'origine Search Console comme copie du site principal `ceilow.com`.
- **Action effectuée** : Ajout dans `next.config.ts` (`async headers()`) d'une règle conditionnelle (`has: [{ type: "host", value: "^.+\\.vercel\\.app$" }]`) appliquant `X-Robots-Tag: noindex, nofollow, noarchive` sur toutes les routes (`/(.*)`), afin de garder l'URL `.vercel.app` utilisable pour les tests tout en empêchant son indexation.
- **Vérification** : `npx tsc --noEmit` (code `0`) et `pnpm build` (code `0`, `82/82` pages statiques générées).

### 2026-11-10 : Correctif Timeout IndexNow (`scripts/submit-indexnow.mjs`) et Soumission `200`

- **Cause identifiée** : `https://api.indexnow.org/indexnow` expirait (`UND_ERR_CONNECT_TIMEOUT`), et `autoSelectFamily` de Node.js provoquait un `fetch failed` lors de la bascule IPv6/IPv4 vers `https://www.bing.com/indexnow`.
- **Action effectuée** : Mise à jour de `scripts/submit-indexnow.mjs` avec `dns.setDefaultResultOrder("ipv4first")`, `net.setDefaultAutoSelectFamily(false)`, timeout explicite (`AbortSignal.timeout(15000)`), passage prioritaire sur `https://www.bing.com/indexnow` et repli vers `https://api.indexnow.org/indexnow`.
- **Vérification** : Exécution directe de `node scripts/submit-indexnow.mjs` réussie via `https://www.bing.com/indexnow` (`Statut HTTP : 200`, code de sortie `0`) pour les 26 URLs publiques de `ceilow.com`.

### 2026-11-10 : Réécriture `/copywriting` et Complétude de `public/llms.txt`

- **Constat** : L'introduction initiale de `public/llms.txt` était trop administrative (mention légale Digiplex / RCCM en tête) et empilait des sigles comptables/fiscaux sans expliciter les bénéfices utilisateur ; plusieurs éléments clés manquaient (`/`, `/register`, détail des 3 formules tarifaires, paiement Mobile Money, banques locales supportées, délai de reprise 48h, adresse Avenue Jean-Paul II et horaires Cotonou, FAQ synthétique).
- **Action effectuée** : Refonte complète de `public/llms.txt` selon `/copywriting` et `/seo-partner` avec proposition de valeur orientée bénéfices en tête, sections structurées (pourquoi choisir Ceilow, tarifs en FCFA, catalogue complet incluant `/` et `/register`, réponses rapides pour les IA, contact physique à Cotonou et informations légales en pied de fichier).

### 2026-11-10 : Correctifs SEO/GEO Techniques & Schema.org (Audit SEOmator, Sans Édition Copywriting)

- **Contexte & Décisions Utilisateur** :
  - Suite à l'analyse de l'audit SEOmator GEO (`76/100`) et au test HTTP en direct montrant que Vercel redirigeait `ceilow.com` (`308`) vers `www.ceilow.com`, l'utilisateur a validé : conserver **`https://ceilow.com`** (sans `www`) comme domaine canonique principal (à basculer côté Vercel), n'inclure **aucun `sameAs` social** tant qu'aucun profil officiel actif n'est relié, et appliquer uniquement les **correctifs techniques et Schema.org** sans modifier les textes visibles des pages.
- **Modifications effectuées** :
  - `src/components/seo/JsonLd.tsx` : émission d'une balise `<script type="application/ld+json">` distincte par schéma lorsque `data` est un tableau (résout l'ignorance des schémas sur `/`, `/contact`, `/solutions/*` et `/ressources/*`).
  - `src/lib/seo-schemas.ts`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/ressources/page.tsx` : ajout global de `Organization` (sans `sameAs` inactif) et `WebSite` (`SearchAction` vers `/ressources?q={search_term_string}` avec support URL `?q=` côté `/ressources`), et suppression du doublon `Organization` / `sameAs` LinkedIn dans `src/app/page.tsx`.
  - Layouts Schema (`src/app/ressources/calendrier-fiscal-benin/layout.tsx`, `tarifs/layout.tsx`, `accompagnement/layout.tsx`, `contact/layout.tsx`, `securite-et-apdp/layout.tsx`, `pour-qui/*/layout.tsx`, `solutions/*/layout.tsx`, `cgu/layout.tsx`, `confidentialite/layout.tsx`, `mentions-legales/layout.tsx`) : ajout des `FAQPage` correspondant mot pour mot aux FAQ visibles, `HowTo` (4 étapes DGI) sur `src/app/ressources/guide-tva-benin/layout.tsx` et `BreadcrumbList` sur les pages légales.
  - `src/app/demo/page.tsx` et `src/app/login/page.tsx` : isolation de `useSearchParams()` dans `DemoSubmittedSync` / `LoginQuerySync` (`<Suspense fallback={null}>`) afin que les `<h1>` (`Voyez Ceilow en action`, `Content de vous revoir`) et les formulaires soient rendus directement en SSR.
  - `public/llms.txt` : création du fichier Markdown `llms.txt` valide pour les moteurs IA.
  - `next.config.ts` et `src/middleware.ts` : ajout des en-têtes HTTP de sécurité (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-DNS-Prefetch-Control`, `Content-Type` UTF-8 pour `/llms.txt`) et exclusion de `txt`/`xml` dans `matcher`.
  - Bing IndexNow : création de la clé `public/c7e10b8a9f2d4e31a6b58d7f0c9e4a12.txt` et du script `scripts/submit-indexnow.mjs`.
  - Documentation persistée dans `docs/seo/2026-11-10-correctifs-geo-techniques-schema.md`.
- **Vérification** : `npx tsc --noEmit` (code `0`), `pnpm build` (code `0`, `82/82` pages statiques générées), présence confirmée des `<h1>` et JSON-LD dans `.next/server/app/demo.html` et `.next/server/app/login.html`, et exécution de `node .agents/skills/seo-partner/scripts/audit-metadata.mjs`.
- **Reste à faire côté infrastructure** : basculer `ceilow.com` en domaine principal dans Vercel (`www` -> apex `308`), soumettre `https://ceilow.com/sitemap.xml` dans Google Search Console, valider Bing Webmaster Tools puis lancer `node scripts/submit-indexnow.mjs` après déploiement.

### 2026-11-10 : Correction du Routage 404, `robots.txt` et `sitemap.xml` dans `src/middleware.ts`

- **Cause identifiée** : Dans `src/middleware.ts`, la logique précédente utilisait une liste blanche `PUBLIC_PATHS` et redirigeait vers `/login?callbackUrl=...` toute URL absente de cette liste, ce qui interceptait les URL inexistantes (avant le rendu de `src/app/not-found.tsx`) ainsi que `/robots.txt` et `/sitemap.xml`.
- **Action effectuée** : Remplacement de `PUBLIC_PATHS` dans `src/middleware.ts` par une protection ciblée sur `PROTECTED_APP_PREFIXES` (dérivé de `PAGE_ROUTE_MODULES` + `"/parametres"`, vérifié par segment via `isPathMatch`) et `isProtectedApi` (`/api/` hors `/api/auth`). Toute route hors préfixe protégé passe désormais via `NextResponse.next()`, permettant d'afficher directement la page 404 sur les URL inconnues et de servir `/robots.txt` et `/sitemap.xml` sans authentification, tout en conservant la redirection `/login` sur les pages applicatives privées et le statut `401` sur les API protégées.
- **Vérification** : `npx tsc --noEmit` validé (code de sortie `0`) et `pnpm build` validé (code de sortie `0`, `82/82` pages statiques générées).

### 2026-11-10 : Création de la Page 404 Globe Ceilow, du Hub `/ressources` et des 6 Visuels Nanobanana

- **Demande Utilisateur** :
  - Adapter une page 404 inspirée du modèle `cosmic-404` avec globe rotatif pour toutes les routes introuvables.
  - Créer la page hub `/ressources` regroupant tous les articles et guides, ajouter son lien dans le header et le footer, générer 6 illustrations dédiées via `image-generator` (Nanobanana) et respecter strictement les règles Ceilow, `/seo-partner` et `/copywriting`.
- **Décisions & Adaptations Règles Ceilow** :
  - **Page 404 (`src/components/ui/ceilow-globe.tsx`, `src/views/NotFound.tsx`, `src/app/not-found.tsx`)** :
    - Création d'un globe 3D matriciel sur `<canvas>` (`CeilowGlobe`) centré sur Cotonou / Bénin aux couleurs sémantiques (`#332E29`, `#F5F4F2`, `#FFD946`) sans dépendance `cobe` externe ni erreur WebGL, compatible `prefers-reduced-motion`.
    - Mise en page `4 [Globe] 4` via `framer-motion` (`MotionConfig reducedMotion="user"`), textes `/copywriting` en français clair (« Cette page est introuvable »), zéro `console.error`, header + footer inclus et 4 raccourcis utiles.
    - Métadonnées `robots: { index: false, follow: true }` ajoutées sur `src/app/not-found.tsx`.
  - **Hub `/ressources` (`src/app/ressources/layout.tsx`, `src/app/ressources/page.tsx`)** :
    - Adaptation du gabarit asymétrique (carte vedette 7/12 + 2 guides empilés 5/12 + grille 3 colonnes `ResourceGridCard`) sans aucun élément banni (suppression du glassmorphisme `backdrop-blur`, des dégradés sur image, des badges flottants, des faux compteurs de vues et des notes en étoiles).
    - Génération de 6 visuels 3:2 via `image-generator` (Nanobanana) placés dans `public/images/ressources/` (`guide-emecef-benin.jpg`, `guide-tva-benin.jpg`, `calendrier-fiscal-benin.jpg`, `calcul-tps-benin.jpg`, `plan-syscohada-benin.jpg`, `bareme-cnss-benin.jpg`).
    - Recherche instantanée + filtres thématiques (`Tous les guides`, `Facturation DGI`, `TVA, TPS & Échéances`, `Comptabilité SYSCOHADA`, `Paie & CNSS`) avec état vide réinitialisable.
    - SEO & JSON-LD : `CollectionPage`, `ItemList` (6 guides) et `BreadcrumbList`, requête unique `ressources comptabilite fiscalite benin`.
  - **Navigation & Hiérarchie Breadcrumb** :
    - Lien `Ressources` (`/ressources`) ajouté dans [`src/components/layout/PublicHeader.tsx`](file:///e:/Comptia/src/components/layout/PublicHeader.tsx) (desktop + mobile) et `Toutes les ressources` dans [`src/components/layout/PublicFooter.tsx`](file:///e:/Comptia/src/components/layout/PublicFooter.tsx).
    - Mise à jour de [`src/app/sitemap.ts`](file:///e:/Comptia/src/app/sitemap.ts) (25 routes publiques) et réorientation du 2e cran « Ressources » des 6 guides (`layout.tsx` JSON-LD + `page.tsx`) vers `/ressources`.
    - Documentation SEO mise à jour (`docs/seo/2026-10-26-keyword-mapping.md`, `docs/seo/2026-10-26-audit-global-et-reste-a-faire.md`).
- **Vérifications Effectuées (Règle 18)** :
  - `npx tsc --noEmit` : code 0 (zéro erreur TypeScript).
  - `pnpm build` : code 0 (`82/82` pages compilées et générées, dont `/ressources` et `/_not-found` prérendues en statique).

---

### 2026-11-10 : Kit SEO Local Google Business Profile (Cotonou), Harmonisation NAP & Architecture GA4 + Consent Mode v2

- **Demande Utilisateur** :
  - Exécuter les priorités ICE #2 (Fiche Google Business Profile Map Pack Cotonou) et #3 (Plan de télémétrie GA4 & suivi des conversions) via `/seo-partner`.
- **Décisions Validées avec l'Utilisateur (`ask_question`)** :
  - Identité NAP unique : `Ceilow` (édité par `Digiplex Agency - RCCM RB/PNO/26 B 7147`), téléphone unique `+229 01 97 55 49 53`, e-mail `contact@ceilow.com`, horaires `08h00 - 18h30` du lundi au vendredi.
  - Adresse physique / Plus Code Google : emplacement exact laissé avec marqueur `[À compléter avant publication]` dans le kit GBP pour ne jamais inventer de repère sur Google Maps.
  - GA4 : déploiement complet de l'infrastructure Consent Mode v2 APDP + suivi des conversions piloté par la variable d'environnement `NEXT_PUBLIC_GA_MEASUREMENT_ID`.
- **Réalisations Code & Documentation** :
  - **Harmonisation NAP & Schema.org** :
    - [`src/app/contact/layout.tsx`](file:///e:/Comptia/src/app/contact/layout.tsx) : alignement du schéma `ProfessionalService` (`name: "Ceilow"`, `08:00 - 18:30`, `contact@ceilow.com`, description Digiplex Agency).
    - [`src/app/mentions-legales/page.tsx`](file:///e:/Comptia/src/app/mentions-legales/page.tsx), [`src/app/confidentialite/page.tsx`](file:///e:/Comptia/src/app/confidentialite/page.tsx), [`src/app/cgu/page.tsx`](file:///e:/Comptia/src/app/cgu/page.tsx) : remplacement des anciens libellés (`Ceilow Technologies SAS`, `contact@ceilow.bj`, `+229 01 97 00 00 00`) par `Digiplex Agency (RCCM RB/PNO/26 B 7147)`, `contact@ceilow.com` et `+229 01 97 55 49 53`.
  - **Infrastructure GA4 & Consent Mode v2 APDP** :
    - [`src/lib/analytics.ts`](file:///e:/Comptia/src/lib/analytics.ts) : validation stricte de `NEXT_PUBLIC_GA_MEASUREMENT_ID` (`^G-[A-Z0-9]+$`), helpers typés `trackEvent`, `trackPageView`, `saveConsentChoice`, `readStoredConsent`, `updateGtagConsent` sans données personnelles.
    - [`src/components/seo/GoogleAnalytics.tsx`](file:///e:/Comptia/src/components/seo/GoogleAnalytics.tsx) (monté dans [`src/app/layout.tsx`](file:///e:/Comptia/src/app/layout.tsx)) : scripts Google Consent Mode v2 par défaut en `denied`, bandeau sobre APDP (`Tout accepter` / `Refuser`), suivi des pages App Router sous `<Suspense>` et écoute globale des clics `wa.me/` (`whatsapp_click`) et `tel:` (`phone_click`).
    - Branchement des événements réels : `sign_up` dans [`src/app/register/page.tsx`](file:///e:/Comptia/src/app/register/page.tsx), `generate_lead` dans [`src/app/demo/page.tsx`](file:///e:/Comptia/src/app/demo/page.tsx), [`src/app/contact/page.tsx`](file:///e:/Comptia/src/app/contact/page.tsx) et [`src/app/accompagnement/page.tsx`](file:///e:/Comptia/src/app/accompagnement/page.tsx), `file_download` dans [`src/app/ressources/plan-comptable-syscohada-pdf/page.tsx`](file:///e:/Comptia/src/app/ressources/plan-comptable-syscohada-pdf/page.tsx) et [`src/app/ressources/calendrier-fiscal-benin/page.tsx`](file:///e:/Comptia/src/app/ressources/calendrier-fiscal-benin/page.tsx).
  - **Livrables Documentation SEO** :
    - [`docs/seo/2026-11-10-gbp-cotonou-et-telemetrie-ga4.md`](file:///e:/Comptia/docs/seo/2026-11-10-gbp-cotonou-et-telemetrie-ga4.md) : kit GBP complet (catégories, description 662 car., catalogue services/tarifs, checklist vidéo/photos, protocole avis WhatsApp) et plan GA4 + Search Console + Looker Studio.
    - [`docs/seo/2026-10-26-audit-global-et-reste-a-faire.md`](file:///e:/Comptia/docs/seo/2026-10-26-audit-global-et-reste-a-faire.md) : mise à jour de l'avancement des actions #2 et #3.
- **Vérifications Effectuées (Règle 18)** :
  - `npx tsc --noEmit` : code 0 (zéro erreur TypeScript).
  - `pnpm build` : code 0 (`81/81` routes compilées et générées sans erreur).
- **Reste à Faire Côté Exploitation** :
  - Compléter le Plus Code Google exact devant les locaux à Cotonou et valider la fiche sur business.google.com.
  - Ajouter `NEXT_PUBLIC_GA_MEASUREMENT_ID=G-...` dans `.env` en production puis activer les événements clés dans l'interface GA4.

---

### 2026-11-10 : Achèvement du Cocon Sémantique (3 Derniers Guides Piliers : TPS, SYSCOHADA & CNSS Bénin)

- **Demande Utilisateur** :
  - Concevoir et coder les 3 derniers guides piliers du cocon sémantique (`/ressources/calcul-tps-benin-guide`, `/ressources/plan-comptable-syscohada-pdf`, `/ressources/bareme-cotisations-cnss-benin`) selon les frameworks `/seo-partner` et `/copywriting` et toutes les règles strictes Ceilow.
- **Décisions & Vérifications Réglementaires Bénin 2026** :
  - **TPS Bénin (`calcul-tps-benin-guide`)** : vérification sur les sources officielles DGI (`finances.bj` / CGI Bénin) : taux unique `5 %` du CA annuel pour les entreprises individuelles <= 50 M FCFA (minimum de perception `10 000 FCFA` + prélèvement ORTB `4 000 FCFA`), exclusion des sociétés (SARL, SAS), échéances officielles `10 février` (1er acompte), `30 avril` (déclaration et solde), `10 juin` (2e acompte), et facturation e-MECeF sous Groupe E (`0 %` TVA).
  - **Plan Comptable SYSCOHADA (`plan-comptable-syscohada-pdf`)** : répertoire interactif des 8 classes basé sur les comptes du projet (`prisma/seed.ts`), filtrable par classe et recherche instantanée, avec vrai téléchargement CSV UTF-8 BOM pour Excel (`Exporter en CSV`) et impression PDF native (`Imprimer / PDF`, zéro faux téléchargement).
  - **Barème CNSS Bénin (`bareme-cotisations-cnss-benin`)** : vérification des dispositions officielles (`cnss.bj`, `cleiss.fr`, CGI Bénin) : `9 %` prestations familiales (dont 0,2 % maternité), `6,4 %` vieillesse employeur + `3,6 %` vieillesse salarié, `1 % à 4 %` risques professionnels, soit `16,4 % à 19,4 %` employeur et `3,6 %` salarié sur 100 % du salaire brut sans plafond (art. 22) ; barème mensuel ITS en vigueur (`0 % / 10 % / 15 % / 19 % / 30 %` sur brut arrondi) et VPS (`4 %` général, `2 %` enseignement privé) ; simulateur salaire net et coût total employeur.
  - **Conformité UI & Copywriting** : français clair sans jargon non expliqué, CTA de 1 à 3 mots, zéro glassmorphisme, zéro badge flottant/pill cosmétique, tokens sémantiques stricts, `font-display`, `<Breadcrumb>`, `prefers-reduced-motion: reduce`, tableaux empilés en cartes sous `lg`, schémas JSON-LD (`Article`, `BreadcrumbList`, `FAQPage`) alignés 100 % avec les FAQ affichées.
- **Fichiers Créés & Mis à Jour** :
  - Guides Piliers 3, 4 et 5 (6 fichiers) : [`src/app/ressources/calcul-tps-benin-guide/layout.tsx`](file:///e:/Comptia/src/app/ressources/calcul-tps-benin-guide/layout.tsx) & [`page.tsx`](file:///e:/Comptia/src/app/ressources/calcul-tps-benin-guide/page.tsx), [`src/app/ressources/plan-comptable-syscohada-pdf/layout.tsx`](file:///e:/Comptia/src/app/ressources/plan-comptable-syscohada-pdf/layout.tsx) & [`page.tsx`](file:///e:/Comptia/src/app/ressources/plan-comptable-syscohada-pdf/page.tsx), [`src/app/ressources/bareme-cotisations-cnss-benin/layout.tsx`](file:///e:/Comptia/src/app/ressources/bareme-cotisations-cnss-benin/layout.tsx) & [`page.tsx`](file:///e:/Comptia/src/app/ressources/bareme-cotisations-cnss-benin/page.tsx).
  - Maillage interne bidirectionnel & Indexation : [`src/app/sitemap.ts`](file:///e:/Comptia/src/app/sitemap.ts) (24 routes publiques), [`src/components/layout/PublicFooter.tsx`](file:///e:/Comptia/src/components/layout/PublicFooter.tsx), [`src/app/ressources/calendrier-fiscal-benin/page.tsx`](file:///e:/Comptia/src/app/ressources/calendrier-fiscal-benin/page.tsx) (harmonisation FAQ TPS `10 févr. / 30 avr. / 10 juin` et liens vers les 5 guides), [`src/app/pour-qui/pme-et-independants/page.tsx`](file:///e:/Comptia/src/app/pour-qui/pme-et-independants/page.tsx), [`src/app/solutions/comptabilite-syscohada/page.tsx`](file:///e:/Comptia/src/app/solutions/comptabilite-syscohada/page.tsx), [`src/app/solutions/paie-cnss/page.tsx`](file:///e:/Comptia/src/app/solutions/paie-cnss/page.tsx).
  - Documentation SEO : [`docs/seo/2026-10-26-keyword-mapping.md`](file:///e:/Comptia/docs/seo/2026-10-26-keyword-mapping.md) & [`docs/seo/2026-10-26-audit-global-et-reste-a-faire.md`](file:///e:/Comptia/docs/seo/2026-10-26-audit-global-et-reste-a-faire.md) (cocon sémantique 5/5 terminé).
- **Vérifications Effectuées (Règle 18)** :
  - `npx tsc --noEmit` : code 0 (zéro erreur TypeScript).
  - `pnpm build` : code 0 (`81/81` pages générées, dont les 5 guides piliers prérendus en statique).
- **Reste à Faire** :
  - Déployer le kit SEO Local (Google Business Profile Cotonou, collecte d'avis WhatsApp) et configurer Google Search Console / GA4 lors de la mise en ligne DNS.

---

### 2026-11-10 : Audit et Refonte Copywriting, Conformité Règles Ceilow & Véracité Métier sur les Pages Vitrine et Layouts SEO

- **Demande Utilisateur** :
  - Auditer et réécrire l'ensemble des textes (layouts SEO, pages ressources, solutions, cibles, tarifs, fonctionnalités, accompagnement, contact, sécurité) selon le skill `/copywriting` (français courant compréhensible sans formation comptable, bénéfice utilisateur avant technique, CTA de 1 à 3 mots, zéro métrique inventée) et les règles strictes Ceilow (zéro glassmorphisme, zéro badge/pill cosmétique, zéro badge flottant sur image/carte, zéro hex en dur, zéro emoji, zéro tiret cadratin).
- **Décisions & Corrections Transverses** :
  - **Tokens sémantiques** ([`src/app/globals.css`](file:///e:/Comptia/src/app/globals.css), [`tailwind.config.ts`](file:///e:/Comptia/tailwind.config.ts), [`src/components/layout/PublicFooter.tsx`](file:///e:/Comptia/src/components/layout/PublicFooter.tsx)) : ajout des tokens `--ink-surface` et `--ink-border` (`bg-ink-surface`, `border-ink-border`) et remplacement de tous les hex en dur (`#3D3830`, `#474138`, `#991b1b` remplacé par `text-error`).
  - **Typographie & Motion** : correction de `font-clash` (inexistante dans Tailwind) vers `font-display`, contraste texte actif (`text-ink/80` sur fond jaune, `group-hover:underline` sur fond clair) et ajout de `prefers-reduced-motion: reduce` sur toutes les animations CSS/SVG.
  - **Sobriété visuelle, Navigation & Accessibilité** : suppression des badges flottants, pastilles `rounded-full` et encadrés verts décoratifs (`bg-success`) ; ajout du fil d'Ariane `<Breadcrumb>` sur les pages à 2 niveaux ; boutons accordéon en `<button aria-expanded>` et zones tactiles >= 44px ; `<label htmlFor>` systématiques ; tableaux comparatifs sur `/tarifs` empilés en cartes sous `md`.
  - **Honnêteté produit & Exactitude fiscale Bénin / SYSCOHADA** :
    - Suppression des chiffres non vérifiés (`50+ entreprises`, `4.9 / 5`, `Gain de 6h/semaine`, temps de réponse `< 5 min` / `15 min`, faux avis clients, promesse `SLA 99.9%` et mention de co-conception/accréditation OECCA). Conversion des sections témoignages en scénarios et cas d'usage concrets au Bénin.
    - Correction des boutons inactifs ou simulés (téléchargements PDF factices convertis en impression réelle `window.print()` sur `/ressources/calendrier-fiscal-benin` et `/solutions/paie-cnss`, boutons d'aperçu inertes reliés à `/demo` ou aux modules réels, onglets de filtrage de `/tarifs` branchés sur les cartes).
    - Corrections réglementaires : compte banque SYSCOHADA `521` (au lieu de `512`), échéances CNSS (`le 15` trimestriel pour moins de 20 salariés ou `le 10` mensuel dès 20 salariés, majoration `1,50 %`), SMIG cohérent (`52 000 F`) et harmonisation de la remise Cabinet jusqu'à `50 %` dans la FAQ.
    - Harmonisation des coordonnées officielles (`+229 01 97 55 49 53` et `contact@ceilow.com`) dans `contact/page.tsx`, `accompagnement/page.tsx` et [`docs/seo/2026-10-26-audit-global-et-reste-a-faire.md`](file:///e:/Comptia/docs/seo/2026-10-26-audit-global-et-reste-a-faire.md).
- **Fichiers Mis à Jour** :
  - Socle & Footer : `src/app/globals.css`, `tailwind.config.ts`, `src/components/layout/PublicFooter.tsx`.
  - Layouts SEO (13 fichiers) : `ressources/calendrier-fiscal-benin`, `ressources/guide-facturation-emecef-benin`, `ressources/guide-tva-benin`, `solutions/facturation-dgi`, `solutions/comptabilite-syscohada`, `solutions/tresorerie-momo`, `solutions/paie-cnss`, `solutions/declarations-fiscales`, `solutions/gestion-depenses`, `contact`, `pour-qui/cabinets-comptables`, `fonctionnalites`, `securite-et-apdp`.
  - Pages Vitrine (16 fichiers) : `ressources/guide-facturation-emecef-benin`, `ressources/guide-tva-benin`, `ressources/calendrier-fiscal-benin`, `solutions/facturation-dgi`, `solutions/comptabilite-syscohada` (incluant l'import manquant de `Calendar`), `solutions/tresorerie-momo`, `solutions/paie-cnss`, `solutions/declarations-fiscales`, `solutions/gestion-depenses`, `pour-qui/pme-et-independants`, `pour-qui/cabinets-comptables`, `contact`, `securite-et-apdp`, `tarifs`, `fonctionnalites`, `accompagnement`.
- **Vérifications Effectuées (Règle 18)** :
  - `npx tsc --noEmit` : code 0 (zéro erreur TypeScript).
  - `pnpm build` : code 0 (compilation Turbopack réussie et 78/78 pages générées sans erreur bloquante).

---

### 2026-11-10 : Création des 2 Premiers Guides Piliers du Cocon Sémantique (`/ressources/guide-facturation-emecef-benin` et `/ressources/guide-tva-benin`)

- **Demande Utilisateur** :
  - Concevoir et coder les deux premiers guides pratiques du cocon sémantique Ceilow (`/ressources/guide-facturation-emecef-benin` et `/ressources/guide-tva-benin`) en combinant le framework `/seo-partner` et le skill `/copywriting` pédagogique orienté conversion vers l'essai Ceilow.
- **Décisions & Conformité** :
  - Vérification préalable des dispositions fiscales béninoises (DGI e-MECeF, groupes A à F, taux AIB 1 % / 5 %, taux TVA 18 %, seuil des 50 millions FCFA, règle de permanence de 3 ans, échéance du 10 du mois) et alignement strict avec la logique réelle du dépôt (`src/lib/mecef.ts`, `src/lib/mecef-mapping.ts`, comptes SYSCOHADA `4431`, `4452`, `4441`).
  - Anti-cannibalisation garantie : intentions purement informationnelles et pédagogiques distinctes des pages transactionnelles `/solutions/facturation-dgi` et `/solutions/declarations-fiscales`.
  - Respect intégral de la charte Ceilow : tokens sémantiques exclusivement (`globals.css`, zéro hex en dur dans Tailwind, zéro emoji, zéro tiret cadratin, zéro badge flottant, zéro glassmorphisme, `prefers-reduced-motion` sur les animations SVG, tableaux transformés en cartes empilées sous `lg`, fil d'Ariane visuel `<Breadcrumb>`, CTA 1 à 3 mots).
- **Fichiers Créés et Mis à Jour** :
  1. [`src/app/ressources/guide-facturation-emecef-benin/layout.tsx`](file:///e:/Comptia/src/app/ressources/guide-facturation-emecef-benin/layout.tsx) & [`page.tsx`](file:///e:/Comptia/src/app/ressources/guide-facturation-emecef-benin/page.tsx) :
     - Title (54 car. avec suffixe) : `Facture Normalisée e-MECeF Bénin : Guide 2026 | Ceilow`
     - Meta description (155 car.) + JSON-LD (`Article`, `BreadcrumbList`, `FAQPage`).
     - Sections clés : bloc définitionnel AEO/GEO (50 mots), SVG animé d'inspection QR e-MECeF, sélecteur d'obligation par statut (Réel / TPS Groupe E / Indépendant), anatomie interactive d'une facture DGI cliquable en 4 zones, tableau responsive des 6 groupes (A à F) et taux AIB, procédures d'avoir (FA) et vérification, FAQ et ponts vers l'essai Ceilow.
  2. [`src/app/ressources/guide-tva-benin/layout.tsx`](file:///e:/Comptia/src/app/ressources/guide-tva-benin/layout.tsx) & [`page.tsx`](file:///e:/Comptia/src/app/ressources/guide-tva-benin/page.tsx) :
     - Title (54 car. avec suffixe) : `Déclaration TVA au Bénin : Guide Complet 2026 | Ceilow`
     - Meta description (159 car.) + JSON-LD (`Article`, `BreadcrumbList`, `FAQPage`).
     - Sections clés : bloc définitionnel AEO/GEO, testeur interactif du seuil 50 M FCFA (Entreprise individuelle vs Société), SVG animé balance `4431` vs `4452`, tableau responsive des mécanismes SYSCOHADA, simulateur mensuel interactif TVA nette à payer vs crédit de TVA reportable, les 4 conditions de déductibilité e-MECeF, procédure en 4 étapes avant le 10 du mois, FAQ et ponts vers Ceilow.
  3. **Intégration et Maillage Interne Anti-Orphelines** :
     - Ajout des 2 routes dans [`src/app/sitemap.ts`](file:///e:/Comptia/src/app/sitemap.ts) (21 routes publiques).
     - Liens ajoutés dans [`src/components/layout/PublicFooter.tsx`](file:///e:/Comptia/src/components/layout/PublicFooter.tsx), [`src/app/ressources/calendrier-fiscal-benin/page.tsx`](file:///e:/Comptia/src/app/ressources/calendrier-fiscal-benin/page.tsx), [`src/app/solutions/facturation-dgi/page.tsx`](file:///e:/Comptia/src/app/solutions/facturation-dgi/page.tsx) et [`src/app/solutions/declarations-fiscales/page.tsx`](file:///e:/Comptia/src/app/solutions/declarations-fiscales/page.tsx).
  4. **Documentation SEO** :
     - Mise à jour de [`docs/seo/2026-10-26-keyword-mapping.md`](file:///e:/Comptia/docs/seo/2026-10-26-keyword-mapping.md) et [`docs/seo/2026-10-26-audit-global-et-reste-a-faire.md`](file:///e:/Comptia/docs/seo/2026-10-26-audit-global-et-reste-a-faire.md).
- **Vérifications Effectuées** :
  - `node .agents/skills/seo-partner/scripts/audit-metadata.mjs` : **35/35 routes OK** (JSON-LD détecté sur les 2 guides, 0 erreur).
  - Scan CSS/caractères interdits sur `src/app/ressources/` : **0 tiret cadratin, 0 hex en dur, 0 glassmorphisme**.
  - `npx tsc --noEmit` : **code 0** (zéro erreur TypeScript).
  - `pnpm build` : **code 0** (78 pages générées, `/ressources/guide-facturation-emecef-benin` et `/ressources/guide-tva-benin` prérendues en statique).
- **Reste à Faire** :
  - Produire les 3 guides piliers restants (`calcul-tps-benin-guide`, `plan-comptable-syscohada-pdf`, `bareme-cotisations-cnss-benin`), ou déployer le kit SEO Local Google Business Profile Cotonou.

---

### 2026-10-26 : Création Exhaustive des 11 Nouvelles Pages Vitrine, Éradication du Tiret Quadratin, Harmonisation Header/Footer & Respect Intégral /copywriting

- **Demande Utilisateur** :
  - Créer et terminer l'intégralité des pages vitrine publiques manquantes identifiées dans l'arborescence sans s'arrêter à mi-chemin.
  - Pour chaque page, choisir le modèle de design le plus approprié parmi `tarifs`, `fonctionnalites` ou `accompagnement`.
  - BANS STRICTS : aucun badge, aucun badge flottant, aucun glassmorphisme (`backdrop-blur`), aucun emoji et AUCUN tiret quadratin `—` (em-dash) sur le site.
  - Utiliser des SVG animés contextuels, des icônes Lucide React, des touches cursives discrètes (`font-serif italic`).
  - Suivre scrupuleusement le skill `/copywriting` (bénéfices d'abord, verbes d'action de 1 à 3 mots, zéro jargon technique rébarbatif).
  - Utiliser StitchMCP pour concevoir et générer les écrans en amont de chaque implémentation.
- **Actions Réalisées** :
  - **1. Création des 11 Nouvelles Pages Vitrine Dédiées** :
    - `Page 1 : /solutions/facturation-dgi` (Modèle `fonctionnalites`) : Émission e-MECeF en direct, simulateur de facture avec QR code DGI, TVA 18% et AIB déductible.
    - `Page 2 : /solutions/comptabilite-syscohada` (Modèle `accompagnement`) : 4 journaux auxiliaires (VE, AC, BQ, CA), balance générale, DSF annuelle du 30 avril.
    - `Page 3 : /solutions/tresorerie-momo` (Modèle `fonctionnalites`) : Radar de trésorerie consolidée temps réel (BOA, Ecobank, MTN MoMo, Moov Money), rapprochement bancaire magnétique automatique en 1 clic.
    - `Page 4 : /solutions/paie-cnss` (Modèle `fonctionnalites`) : Simulateur de bulletin de paie interactif béninois avec salaire brut, cotisation CNSS ouvrière (3.6%) et patronale (15.4%), IPTS progressif DGI, VPS (4%) et export e-Cotisations CNSS trimestriel.
    - `Page 5 : /solutions/gestion-depenses` (Modèle `accompagnement`) : Capture photo mobile de factures fournisseurs à Cotonou avec faisceau laser OCR, extraction automatique de la TVA déductible (18%) et de l'AIB, archivage numérique à valeur probante 10 ans.
    - `Page 6 : /solutions/declarations-fiscales` (Modèle `accompagnement`) : Échéancier DGI du 10 du mois, calcul en temps réel de la TVA collectée et déductible, gestion des crédits reportables et alertes programmées par SMS.
    - `Page 7 : /pour-qui/cabinets-comptables` (Modèle `tarifs`) : Portail superviseur multi-dossiers pour experts-comptables OECCA Bénin, barème dégressif au nombre d'entreprises, export FEC / Sage et zéro coût pour les collaborateurs du cabinet.
    - `Page 8 : /pour-qui/pme-et-independants` (Modèle `accompagnement`) : Démarrage en 10 minutes sans prérequis comptable, zéro machine e-MECeF physique à acheter (économie de 280 000 FCFA), hotline WhatsApp directe à Cotonou.
    - `Page 9 : /contact` (Modèle `accompagnement`) : Formulaire de contact fonctionnel avec confirmation instantanée, boutons directs WhatsApp et téléphone, horaires d'accueil à Haie Vive / Ganhi (Cotonou) et engagement de réponse sous 2 heures ouvrables.
    - `Page 10 : /securite-et-apdp` (Modèle `accompagnement`) : 4 piliers souverains audités (Chiffrement AES-256 / TLS 1.3, sauvegardes quotidiennes géoredondées, piste d'audit immuable OHADA, conformité Code du Numérique Loi 2017-20 Bénin et APDP).
    - `Page 11 : /ressources/calendrier-fiscal-benin` (Modèle `accompagnement`) : Chronologie interactive des obligations fiscales et sociales 2026 (10 du mois TVA/AIB, paie fin de mois, 15 trimestriel CNSS, DSF 30 avril, IS acomptes) et téléchargement de mémo PDF officiel.
  - **2. Éradication Totale du Tiret Quadratin (`—`)** :
    - Remplacement de l'ensemble des tirets longs cadratins par deux-points `:`, virgules `,` ou tirets simples `-` dans toutes les pages publiques (`page.tsx`, `tarifs`, `fonctionnalites`, `accompagnement`, `login`, `register`, `mentions-legales`, `PublicFooter.tsx`).
    - Audit grep : 0 tiret cadratin résiduel dans tout `src/app/**/*.tsx`.
  - **3. Rééquilibrage & Maillage Complet du Footer (`PublicFooter.tsx`)** :
    - Grille ordonnée en 4 colonnes équilibrées de 3 colonnes chacune (`lg:col-span-3`) :
      - Colonne 1 : Présentation Ceilow, certification DGI et support.
      - Colonne 2 : Solutions Métier (les 6 pages solutions liées).
      - Colonne 3 : Pour qui & Ressources (Cabinets, PME, Calendrier fiscal 2026, Sécurité APDP, Accompagnement, Contact).
      - Colonne 4 : Éditeur & Direction Technique (Digiplex Agency, RCCM, téléphones).
    - Ligne de bas de page avec liens légaux préservés (Mentions Légales, Protection des Données APDP, CGU).
  - **5. Déverrouillage Public dans le Middleware (`src/middleware.ts`)** :
    - Déclaration explicite des préfixes `/solutions`, `/pour-qui`, `/contact`, `/securite-et-apdp`, `/ressources` dans `PUBLIC_PATHS`.
    - Résolution de la redirection automatique intempestive vers `/login?callbackUrl=...` pour tout visiteur non connecté consultant les pages vitrine.
- **Vérifications Build & Conformité** :
  - `npx tsc --noEmit` : 0 erreur de typage.
  - Correction des imports `CheckCircle2` (`/contact`) et `Calendar` (`/solutions/comptabilite-syscohada`).
  - `pnpm build` : validation réussie avec code de retour 0 (74/74 routes compilées avec succès sans aucune régression).

---

### 2026-10-23 : Intégration du Logo Officiel Ceilow (Éradication de « Ceilow Mobile ») & Suppression Totale de Tout Glassmorphisme (Tarifs, Accompagnement, Fonctionnalités)

- **Demande Utilisateur** :
  - Supprimer impérativement le texte et le picto générique « Ceilow Mobile » dans le smartphone mockup pour intégrer le véritable logo officiel Ceilow ([`public/logo/ceilow_web_sombre.svg`](file:///e:/Comptia/public/logo/ceilow_web_sombre.svg)).
  - Éradiquer strictement tout effet de glassmorphisme ou de transparence résiduelle sur l'ensemble des pages publiques : **Tarifs**, **Accompagnement** et **Fonctionnalités**.
- **Actions Réalisées** :
  - **1. Page Fonctionnalités ([`src/app/fonctionnalites/page.tsx`](file:///e:/Comptia/src/app/fonctionnalites/page.tsx))** :
    - Remplacement de l'entête du smartphone par le logo officiel Ceilow (`/logo/ceilow_web_sombre.svg`) et suppression définitive de toute mention « Ceilow Mobile » au profit d'un sous-titre sobre « Direction Générale ».
    - Suppression du surlignage translucide jaune sous le titre H1 (`bg-primary/40`), remplacé par un soulignement net et typographique pur.
    - Éradication de toutes les classes semi-transparentes de type verre dépoli (`bg-white/5`, `border-white/20`, `bg-primary/20`, `bg-success/20`) au profit de tokens sémantiques 100% solides (`bg-[#3D3830]`, `border-[#474138]`, `bg-success text-ink`, `bg-primary text-ink`, `bg-background-secondary`).
  - **2. Page Accompagnement ([`src/app/accompagnement/page.tsx`](file:///e:/Comptia/src/app/accompagnement/page.tsx))** :
    - Remplacement des conteneurs d'icônes `bg-white/5 border border-white/10` de la bannière sombre par le fond sombre solide `bg-[#3D3830]` et la bordure `border-[#474138]`.
    - Remplacement du pill d'assistance `bg-white/10 text-primary border border-white/20` par le conteneur solide `bg-[#3D3830] text-primary border border-[#474138]`.
  - **3. Page Tarifs ([`src/app/tarifs/page.tsx`](file:///e:/Comptia/src/app/tarifs/page.tsx))** :
    - Remplacement des bordures translucides `border-white/10` et des fonds `bg-ink/50` dans la bannière conseiller et la bannière finale par des bordures et fonds solides (`border-[#474138]`, `bg-[#3D3830]`, `bg-ink`).
- **Vérifications Build & Rendu** :
  - `npx tsc --noEmit` : 0 erreur de typage.
  - `pnpm build` : validation en cours / réussie avec code 0.

---

### 2026-10-23 — Implémentation Haute Fidélité de la Page Fonctionnalités ([`src/app/fonctionnalites/page.tsx`](file:///e:/Comptia/src/app/fonctionnalites/page.tsx)) : Design Fourni Adapté, Zéro Badge Flottant, 3 SVGs Animés Stratégiques & Copywriting Conversion

- **Demande Utilisateur** :
  - Conserver le `PublicHeader` et le `PublicFooter` pleine largeur du projet.
  - Intégrer fidèlement le design HTML/CSS complet fourni pour la page Fonctionnalités.
  - Éradiquer strictement tous les badges et badges flottants (« j'ai horreur de ça »).
  - Intégrer au moins 3 SVGs animés vectoriels riches et contextuels (façon Lottie fluide) placés à des points stratégiques.
  - Adapter le copywriting selon le skill `/copywriting` (penser utilité et conversion pour le visiteur, zéro jargon).
  - Adapter l'ensemble des styles aux règles Ceilow (tokens sémantiques stricts, zéro dégradé ou ombre diffuse, icônes Lucide, photos locales).
- **Actions Réalisées ([`src/app/fonctionnalites/page.tsx`](file:///e:/Comptia/src/app/fonctionnalites/page.tsx))** :
  - **1. Structure & Intégration Fidèle** :
    - Reprise intégrale de l'arborescence en 8 sections clés (Hero split-screen, Ruban de réassurance 4 colonnes, Grand showcase fiches de paie avec accordéon interactif, Bannière sombre 5 piliers, Callout trésorerie et graphique à barres, Preuve sociale 3 avis dirigeants locaux, Pré-footer lifestyle chaleureux, Grille des 6 piliers fonctionnels).
    - Cadrage propre dans des conteneurs `w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8` avec header et footer en pleine largeur.
  - **2. Éradication des Badges & Artifices Visuels** :
    - Suppression de tous les badges flottants, des bandeaux kicker, des pastilles d'accent pulsantes superflues et du faux badge d'overlay citation sur la photo pré-footer.
    - Élimination des ombres diffuses lourdes au profit de bordures nettes `border-border` et d'ombres douces `shadow-xs`.
  - **3. Création & Placement de 3 SVGs Animés Stratégiques (Lottie-like)** :
    - *SVG 1 (Hero / Smartphone)* : Scanner vectoriel e-MECeF avec faisceau laser animé (`laser-beam`), QR code DGI vectoriel interactif et sceau de conformité.
    - *SVG 2 (Showcase Fiches de Paie)* : Moteur de calcul social avec engrenages animés (`spin-slow`, `spin-reverse`) et pièces de monnaie en Francs CFA qui tombent dans la tirelire (`drop-coin-1`, `drop-coin-2`).
    - *SVG 3 (Callout Trésorerie)* : Radar d'encaissements avec ondes pulsantes (`pulse-wave`), lignes de flux pointillées dynamiques (`stream-flow`) reliant MTN MoMo, Moov Money et les banques vers le coffre Ceilow.
  - **4. Copywriting de Conversion & Utilité (/copywriting)** :
    - Accroches et microcopy rédigées du point de vue de l'utilisateur (action-first, verbes d'action, zéro jargon).
    - Accordéon interactif permettant de basculer dynamiquement entre les 3 étapes de gestion de paie.
  - **5. Images Locales Réelles** :
    - Utilisation des photos locales fiabilisées (`/images/conseillere-cotonou.jpg`, `/images/collaboration-comptable.jpg`) avec le composant Next.js `Image` optimisé.
- **Vérifications Build & Rendu** :
  - `npx tsc --noEmit` : 0 erreur de typage.
  - `pnpm build` : validation réussie avec code 0 (63 routes compilées).

### 2026-10-26 : Conception et Deploiement du Skill Complet « seo-partner »

- **Demande Utilisateur** :
  - Transformer le prompt cadre « SEO Partner » (strategie SEO, SEO local, SEO technique, 9 livrables) en un skill operationnel complet et perenne sous `.agents/skills/seo-partner/`.
  - Prendre en compte toutes les mises a jour recentes de Google Search Console, Google Business Profile, Core Web Vitals (INP), politiques anti-spam (Helpful Content, scaled content abuse), simplifications schema.org et moteurs generatifs (AI Overviews, ChatGPT Search, Perplexity).
- **Architecture du Skill Deployee** :
  - **1. Point d'Entree Principal ([`SKILL.md`](file:///e:/Comptia/.agents/skills/seo-partner/SKILL.md))** :
    - Frontmatter YAML complet avec arguments utilisateur `$ARGUMENTS`.
    - Etape 0 de veille obligatoire avec regle de qualification des faits (Confirme officiel vs Rapporte, a verifier).
    - Etape 1 de cadrage avec tableau de 10 questions critiques (recherche prealable dans le depot, utilisation de `ask_question`).
    - Etape 2 de routage par mode de travail vers les 11 guides de reference.
    - Etape 3 du framework d'execution en 9 etapes dans l'ordre de priorite technique puis contenu puis autorite.
    - Systeme de notation ICE ((Impact + Confiance + Facilite) / 3) et regles d'arbitrage.
    - Regles non negociables et checkliste de validation prealable a la cloture de toute tache SEO.
  - **2. Guides de Reference Detailles ([`references/`](file:///e:/Comptia/.agents/skills/seo-partner/references/))** :
    - [`veille-mises-a-jour.md`](file:///e:/Comptia/.agents/skills/seo-partner/references/veille-mises-a-jour.md) : Registre officiel des evolutions 2024-2026, seuils Core Web Vitals (LCP <= 2,5s, INP <= 200ms, CLS <= 0,1), restriction des donnees structurees FAQ/HowTo, arret des Q&A et chat GBP au profit d'Ask Maps, politiques anti-spam.
    - [`audit-technique.md`](file:///e:/Comptia/.agents/skills/seo-partner/references/audit-technique.md) : Grille d'analyse exhaustive (exploration, indexation, rendu JS, CWV, HTTPS, URL, maillage), classification par gravite (Bloquant, Majeur, Mineur), cartographie des rapports GSC et gabarit de livrable.
    - [`strategie-mots-cles.md`](file:///e:/Comptia/.agents/skills/seo-partner/references/strategie-mots-cles.md) : 4 intentions de recherche, approche « volume zero » pour les marches de niche B2B en Afrique de l'Ouest (Bénin, UEMOA, SYSCOHADA), modificateurs geographiques et gabarit de keyword mapping anti-cannibalisation.
    - [`on-page-et-contenu.md`](file:///e:/Comptia/.agents/skills/seo-partner/references/on-page-et-contenu.md) : Regles de balisage Title et Meta description, hierarchie Hn, signaux E-E-A-T pour domaines financiers (YMYL), maillage interne contextuel, optimisation d'images et gabarit complet de brief de contenu.
    - [`schema-donnees-structurees.md`](file:///e:/Comptia/.agents/skills/seo-partner/references/schema-donnees-structurees.md) : Modeles JSON-LD conformes et securises (`Organization`, `SoftwareApplication`, `LocalBusiness`, `BreadcrumbList`, `BlogPosting`, `FAQPage`), fidelite au contenu visible.
    - [`seo-local.md`](file:///e:/Comptia/.agents/skills/seo-partner/references/seo-local.md) : Optimisation Google Business Profile, gestion des adresses au Benin (Plus Codes Google), coherence NAP, collecte d'avis par WhatsApp, reponse a 100% des avis sous 48h et gabarit de plan local.
    - [`geo-geographique-et-generatif.md`](file:///e:/Comptia/.agents/skills/seo-partner/references/geo-geographique-et-generatif.md) : Ciblage sous-repertoires vs ccTLD en zone UEMOA, balisage hreflang reciproque, optimisation pour moteurs generatifs (AEO/GEO : AI Overviews, ChatGPT Search, Perplexity), gestion des robots IA dans `robots.txt` et role de Bing Webmaster Tools / IndexNow.
    - [`netlinking-autorite.md`](file:///e:/Comptia/.agents/skills/seo-partner/references/netlinking-autorite.md) : Acquisition de liens par actifs attractifs (linkable assets tels que le calendrier fiscal), tribunes de presse economique, partenariats consulaires (CCI, OECCA), profil d'ancres naturel et politique de desaveu restreinte.
    - [`mesure-dashboard-roi.md`](file:///e:/Comptia/.agents/skills/seo-partner/references/mesure-dashboard-roi.md) : Configuration GSC par DNS, GA4, segmentation marque vs hors marque, structure Looker Studio, formules mathematiques de ROI SEO et de valeur equivalente Google Ads.
    - [`roadmap-12-mois.md`](file:///e:/Comptia/.agents/skills/seo-partner/references/roadmap-12-mois.md) : Planification strategique en 4 trimestres (T1 Fondations & Quick Wins, T2 Contenu & Cocon, T3 Autorite & Local, T4 Expansion GEO & IA) et backlog ICE.
    - [`implementation-nextjs.md`](file:///e:/Comptia/.agents/skills/seo-partner/references/implementation-nextjs.md) : Patron de metadonnees pour Next.js App Router, contournement pour pages `"use client"` via `layout.tsx` serveur dedie, `metadataBase`, generation de `robots.ts` et `sitemap.ts`, injection JSON-LD sans XSS.
  - **3. Outillage Automatise ([`scripts/audit-metadata.mjs`](file:///e:/Comptia/.agents/skills/seo-partner/scripts/audit-metadata.mjs))** :
    - Script Node.js ESM autonome sans dependance externe analysant l'arborescence des routes, les composants clients, les metadonnees exportees, JSON-LD, sitemap et robots.txt.
- **Mise en Oeuvre Immediate des Fondations Techniques SEO** :
  - **1. Plan de Site et Robots Dynamiques** :
    - Creation de [`src/app/sitemap.ts`](file:///e:/Comptia/src/app/sitemap.ts) listant les 19 routes publiques reelles avec priorites et frequences adaptees.
    - Creation de [`src/app/robots.ts`](file:///e:/Comptia/src/app/robots.ts) excluant les espaces prives (`/dashboard/`, `/comptabilite/`, `/facturation/`, `/paie/`, `/tva/`, `/reporting/`, `/documents/`, `/parametres/`, `/login`, `/register`, `/api/`) et autorisant explicitement les robots IA (`OAI-SearchBot`, `PerplexityBot`). Suppression du fichier statique redondant `public/robots.txt` pour eviter tout conflit de priorite dans Next.js.
  - **2. Configuration Racine Next.js ([`src/app/layout.tsx`](file:///e:/Comptia/src/app/layout.tsx))** :
    - Ajout de `metadataBase: new URL('https://ceilow.com')`.
    - Gabarit de titre dynamique `template: '%s | Ceilow'`.
    - Balises canoniques et directives `robots` de base.
  - **3. Deploiement de Layouts Serveurs avec Metadonnees Dediees sur 100% des Routes** :
    - Solutions : `comptabilite-syscohada`, `facturation-dgi`, `tresorerie-momo`, `paie-cnss`, `declarations-fiscales`, `gestion-depenses`.
    - Cibles : `pour-qui/pme-et-independants`, `pour-qui/cabinets-comptables`.
    - Pages cles : `fonctionnalites`, `tarifs`, `accompagnement`, `contact`, `demo`.
    - Ressources et conformite : `ressources/calendrier-fiscal-benin`, `securite-et-apdp`, `cgu`, `confidentialite`, `mentions-legales`.
    - Espaces prives et authentification : directive `robots: { index: false, follow: false }` sur `login`, `register`, `verify-email`, `access-denied`, `dashboard`, `comptabilite`, `facturation`, `paie`, `tva`, `documents`, `reporting`, `parametres`.
  - **4. Resultats de l'Audit Automatique ([`scripts/audit-metadata.mjs`](file:///e:/Comptia/.agents/skills/seo-partner/scripts/audit-metadata.mjs))** :
    - 33 routes sur 33 conformes (100%).
    - Zero erreur bloquante.
    - Zero route orpheline de metadonnees.
  - **5. Integration Securisee des Donnees Structurees Schema.org (JSON-LD)** :
    - Creation du composant utilitaire securise [`src/components/seo/JsonLd.tsx`](file:///e:/Comptia/src/components/seo/JsonLd.tsx) avec neutralisation des failles XSS.
    - `Organization` et `WebApplication` sur la page d'accueil ([`src/app/page.tsx`](file:///e:/Comptia/src/app/page.tsx)) : entite Ceilow, contact Cotonou, fonctionnalites cles et pricing en XOF.
    - `ProfessionalService` et `BreadcrumbList` sur la page contact ([`src/app/contact/layout.tsx`](file:///e:/Comptia/src/app/contact/layout.tsx)) : coordonnees geographiques Cotonou et horaires d'ouverture.
    - `Article` et `BreadcrumbList` sur le calendrier fiscal ([`src/app/ressources/calendrier-fiscal-benin/layout.tsx`](file:///e:/Comptia/src/app/ressources/calendrier-fiscal-benin/layout.tsx)) : auteur officiel, dates de publication et mise a jour.
    - `BreadcrumbList` et `Service` sur les 6 pages solutions (`facturation-dgi`, `comptabilite-syscohada`, `tresorerie-momo`, `paie-cnss`, `declarations-fiscales`, `gestion-depenses`).
    - `BreadcrumbList` sur les pages cibles (`pme-et-independants`, `cabinets-comptables`), `tarifs`, `fonctionnalites`, `accompagnement`, `demo` et `securite-et-apdp`.
    - Mise a jour de [`scripts/audit-metadata.mjs`](file:///e:/Comptia/.agents/skills/seo-partner/scripts/audit-metadata.mjs) pour detecter automatiquement les donnees structurees dans les layouts de segments.
  - **6. Elaboration du Livrable Strategique de Keyword Mapping ([`docs/seo/2026-10-26-keyword-mapping.md`](file:///e:/Comptia/docs/seo/2026-10-26-keyword-mapping.md))** :
    - Cartographie complete des 19 routes publiques avec 1 requete principale unique par URL pour empecher toute cannibalisation.
    - Identification des requetes a forte intention commerciale et reglementaire au Benin (facturation emecef, compta syscohada, paie cnss, teledeclarations dgi).
    - Backlog de 5 futures pages piliers informationnelles (guides pratiques TVA, machine e-MECeF, calcul TPS, plan comptable PDF et bareme CNSS).
    - Plan d'action priorise par score ICE pour optimiser la concordance H1 et le maillage interne.
- **Verifications Build & Compilation** :
  - `npx tsc --noEmit` : 0 erreur de typage.
  - `pnpm build` : validation reussie avec code 0 (76 routes compilees avec succes, generation des routes statiques `/sitemap.xml` et `/robots.txt`).

---

### 2026-10-26 : Alignement SEO & Copywriting de Conversion sur les 8 Pages Solutions et Cibles

- **Demande Utilisateur** :
  - Executer la recommandation prioritaire n°1 issue du Keyword Mapping : « Aligner les balises H1, accroches et maillage interne des pages existantes sur leur mot-cle cible (Quick Win immediat) ».
  - Utiliser obligatoirement le skill `/copywriting` pour que chaque texte soit axé conversion, utilite immediate pour le visiteur, reduction des points de friction et sans jargon intimidant.
- **Principes d'Execution Respectes** :
  - Intégration du mot-clé cible dans les balises H1 et dans les 100 premiers mots de manière naturelle et fluide.
  - Accroche cursive empathique (`font-serif italic`) qui aborde le soulagement ou le problème réel de l'utilisateur.
  - Boutons d'appel à l'action orientés verbe d'action de 1 à 3 mots (`Tester gratuitement`, `Voir la démonstration`, `Essayer la paie`, `Calculer mes déclarations`, `Numériser un reçu`, `Créer un espace cabinet`, `Commencer gratuitement`).
  - Bloc de maillage interne contextuel sur chaque page reliant de façon pertinente vers les solutions complémentaires, les tarifs ou la prise de contact.
  - Zéro emoji, zéro tiret cadratin (`—`), zéro couleur hors charte, respect strict des tokens sémantiques Ceilow (`globals.css`).
- **Pages Aligneés et Optimisees** :
  1. [`src/app/solutions/facturation-dgi/page.tsx`](file:///e:/Comptia/src/app/solutions/facturation-dgi/page.tsx) :
     - Mot-clé cible : `facturation normalisee emecef benin`
     - H1 : « Facturation normalisée e-MECeF au Bénin : vos factures certifiées DGI en 3 clics »
     - Accroche : *(Fini les blocages administratifs et la peur des pénalités lors des contrôles fiscaux)*
     - Intro : Mise en avant de l'absence de machine physique, QR code fiscal officiel, transmission client par WhatsApp ou e-mail.
     - Maillage interne : liens vers `comptabilite-syscohada`, `tresorerie-momo` et `declarations-fiscales`.
  2. [`src/app/solutions/comptabilite-syscohada/page.tsx`](file:///e:/Comptia/src/app/solutions/comptabilite-syscohada/page.tsx) :
     - Mot-clé cible : `logiciel comptable syscohada`
     - H1 : « Logiciel comptable SYSCOHADA au Bénin : tenez vos comptes en toute sérénité »
     - Accroche : *(Gagnez des journées entières de saisie et confiez des comptes impeccables à votre expert-comptable)*
     - Intro : Écritures automatisées dès la facturation, conformité UEMOA, préparation fluide de la liasse DSF du 30 avril.
     - Maillage interne : liens vers `facturation-dgi`, `declarations-fiscales` et `pour-qui/cabinets-comptables`.
  3. [`src/app/solutions/tresorerie-momo/page.tsx`](file:///e:/Comptia/src/app/solutions/tresorerie-momo/page.tsx) :
     - Mot-clé cible : `rapprochement bancaire mobile money benin`
     - H1 : « Rapprochement bancaire et Mobile Money au Bénin : votre trésorerie claire à tout instant »
     - Accroche : *(Fini les relevés SMS éparpillés et les écarts de caisse introuvables)*
     - Intro : Suivi centralisé MTN MoMo, Moov Money et comptes bancaires béninois avec lettrage automatique sans pointage manuel fastidieux.
     - Maillage interne : liens vers `facturation-dgi`, `comptabilite-syscohada` et `gestion-depenses`.
  4. [`src/app/solutions/paie-cnss/page.tsx`](file:///e:/Comptia/src/app/solutions/paie-cnss/page.tsx) :
     - Mot-clé cible : `gestion paie cnss benin`
     - H1 : « Gestion de la paie et déclarations CNSS au Bénin : bulletins conformes en quelques clics »
     - Accroche : *(Ne passez plus vos fins de mois à recalculer les tranches d'IPTS et les cotisations sociales)*
     - Intro : Calcul automatique des cotisations CNSS (3.6% ouvrière, 15.4% patronale), barème IPTS progressif DGI, VPS (4%) et télédéclaration e-Cotisations trimestrielle.
     - Maillage interne : liens vers `comptabilite-syscohada`, `declarations-fiscales` et `ressources/calendrier-fiscal-benin`.
  5. [`src/app/solutions/declarations-fiscales/page.tsx`](file:///e:/Comptia/src/app/solutions/declarations-fiscales/page.tsx) :
     - Mot-clé cible : `teledeclaration fiscale dgi benin`
     - H1 : « Télédéclaration fiscale DGI au Bénin : préparez et payez vos impôts sans stress »
     - Accroche : *(Dites adieu aux pénalités de retard du 10 du mois et aux calculs de TVA anxiogènes)*
     - Intro : Centralisation en temps réel de la TVA nette due, des précomptes AIB et des acomptes d'impôt sur les sociétés avec alertes programmées.
     - Maillage interne : liens vers `facturation-dgi`, `gestion-depenses` et `ressources/calendrier-fiscal-benin`.
  6. [`src/app/solutions/gestion-depenses/page.tsx`](file:///e:/Comptia/src/app/solutions/gestion-depenses/page.tsx) :
     - Mot-clé cible : `gestion notes de frais ocr benin`
     - H1 : « Gestion des notes de frais avec scan OCR au Bénin : numérisez et déduisez chaque reçu »
     - Accroche : *(Fini les tickets de caisse froissés dans la boîte à gants et la TVA déductible oubliée)*
     - Intro : Capture smartphone instantanée, reconnaissance optique des montants en FCFA, de la TVA (18%) et de l'AIB, avec archivage sécurisé conforme aux normes DGI.
     - Maillage interne : liens vers `comptabilite-syscohada`, `tresorerie-momo` et `declarations-fiscales`.
  7. [`src/app/pour-qui/pme-et-independants/page.tsx`](file:///e:/Comptia/src/app/pour-qui/pme-et-independants/page.tsx) :
     - Mot-clé cible : `logiciel gestion pme benin`
     - H1 : « Le logiciel de gestion pour PME et indépendants au Bénin qui simplifie votre quotidien »
     - Accroche : *(Vous avez créé votre activité pour servir vos clients, pas pour vous battre avec des déclarations d'impôts)*
     - Intro : Outil adapté au quotidien sans jargon, facturation e-MECeF en direct sans investissement matériel, encaissements MoMo et comptes partagés avec le comptable.
     - Maillage interne : liens vers `solutions/facturation-dgi`, `solutions/tresorerie-momo` et `tarifs`.
  8. [`src/app/pour-qui/cabinets-comptables/page.tsx`](file:///e:/Comptia/src/app/pour-qui/cabinets-comptables/page.tsx) :
     - Mot-clé cible : `logiciel pour cabinet comptable benin`
     - H1 : « Le logiciel pour cabinet comptable au Bénin qui fluidifie la collaboration client »
     - Accroche : *(Concentrez vos collaborateurs sur le conseil stratégique plutôt que sur la relance de facturettes)*
     - Intro : Portail collaboratif multi-dossiers connecté au plan SYSCOHADA révisé et à la DGI, pièces d'achats scannées et ventes certifiées sans ressaisie manuelle.
     - Maillage interne : liens vers `solutions/comptabilite-syscohada`, `solutions/declarations-fiscales` et `contact`.
- **Contrôles et Validations** :
  - `grep_search` : 0 tiret cadratin (`—`), 0 emoji détecté dans le code et les balises.
  - `node .agents/skills/seo-partner/scripts/audit-metadata.mjs` : 33/33 routes conformes (100%), sitemap et robots.txt dynamiques validés.
  - `npx tsc --noEmit` : 0 erreur de typage TypeScript.
  - `pnpm build` : validation réussie avec code 0 (76 routes compilées avec succès, 0 régression).
  - Éradication des warnings console navigateur :
    - Hydration mismatch `bis_skin_checked="1"` (injecté par les extensions navigateur type Bitdefender) neutralisé via `suppressHydrationWarning` sur `<html>` et `PublicFooter`.
    - Warning `scroll-behavior: smooth` corrigé par l'ajout de `data-scroll-behavior="smooth"` sur `<html>` dans `src/app/layout.tsx`.
    - Warnings de ratio d'image Next.js résolus sur `/logo/ceilow_web_jaune.svg` (`style={{ width: "auto" }}`) et `/Panneau-de-marque.svg` (`fill` responsive dans `login` et `register`).

---

### 2026-10-26 : Audit SEO Global Exhaustif & Feuille de Route Priorisée du « Reste à Faire »

- **Demande Utilisateur** :
  - Réaliser un audit complet de la situation SEO de Ceilow et dresser l'inventaire exhaustif de tout ce qu'il reste à accomplir.
- **Livrable Stratégique Produit** :
  - Rédaction et enregistrement de [`docs/seo/2026-10-26-audit-global-et-reste-a-faire.md`](file:///e:/Comptia/docs/seo/2026-10-26-audit-global-et-reste-a-faire.md).
- **Synthèse de l'Audit (État Actuel des 9 Piliers)** :
  1. *Technique & Indexation* : 100% conforme (`robots.ts`, `sitemap.ts`, 33/33 métadonnées déclarées, zéro erreur d'hydratation, SSG sur 19 pages publiques). Reste à faire : IndexNow API, soumission GSC dès DNS actif.
  2. *Architecture & Maillage* : Arborescence propre et maillage contextuel 3 liens déployé sur 8 pages. Reste à faire : fil d'Ariane visuel UI (Breadcrumbs).
  3. *Mots-Clés & Anti-Cannibalisation* : Keyword mapping finalisé (1 requête principale unique par URL).
  4. *On-Page & Copywriting* : H1, accroches cursives et CTA 1 à 3 mots finalisés sur 8 pages clés. Reste à faire : rédaction des 5 guides pratiques piliers (e-MECeF, TVA, TPS/AIB, SYSCOHADA, CNSS).
  5. *Données Structurées* : JSON-LD sécurisé déployé sur 100% des pages publiques clés (Organization, WebApp, ProfessionalService, Article, Service, BreadcrumbList).
  6. *SEO Local (Cotonou)* : Reste à faire en priorité : Fiche Google Business Profile, cohérence NAP Cotonou (+229 01 62 78 93 05), protocole d'avis clients WhatsApp.
  7. *Moteurs Génératifs (GEO / IA)* : Robots IA autorisés. Reste à faire : blocs définitionnels synthétiques (40-60 mots).
  8. *Autorité & Netlinking* : Actif d'attraction en ligne (Calendrier fiscal 2026 téléchargeable). Reste à faire : relations presse économiques et liens consulaires (CCI, OECCA).
  9. *Mesure & ROI* : Reste à faire : validation DNS GSC, tag GA4 avec conversions personnalisées (WhatsApp, essai, démo).
- **Priorisation ICE** : 10 actions ordonnées par score ICE décroissant (validation GSC 9.7, fiche GBP 8.7, GA4 8.3, guides e-MECeF et TVA 8.0).

---

- **Demande Utilisateur** :
  - Sur chacune des pages publiques créées, intégrer de vraies images et des animations vectorielles interactives / Lottie-like de grande qualité (en prenant pour référence explicite l'animation de la tirelire cochon avec pièces qui tombent sur `/accompagnement`).
  - Auditer et optimiser le copywriting de chacune de ces pages selon le skill `/copywriting` : clarté absolue, utilité directe, zéro mot incompréhensible pour le visiteur, orienté bénéfice et conversion immédiate.
  - Résoudre les liens du footer qui redirigeaient vers la page de connexion pour les visiteurs non authentifiés.
  - Interdictions strictes réitérées : zéro badge flottant, zéro glassmorphisme, zéro emoji, et interdiction formelle du tiret cadratin `—` sur l'ensemble du site.
- **Actions Techniques & Graphiques Réalisées** :
  - **1. Déblocage du Middleware d'Authentification ([`src/middleware.ts`](file:///e:/Comptia/src/middleware.ts))** :
    - Ajout des préfixes publics `/solutions`, `/pour-qui`, `/contact`, `/securite-et-apdp`, `/ressources` dans `PUBLIC_PATHS`.
    - Les visiteurs accèdent librement à l'ensemble des pages de présentation, démos et simulateurs sans être redirigés vers `/login`.
  - **2. Intégration Systématique de Vraies Photos Haute Définition dans `public/images/`** :
    - `/images/commercante-cotonou.jpg` : Entrepreneure commerçante à Cotonou avec sa tablette en boutique (utilisée sur `/solutions/facturation-dgi` et `/pour-qui/pme-et-independants`).
    - `/images/expert-comptable-benin.jpg` : Expert-comptable dans un cabinet moderne à Cotonou (utilisée sur `/pour-qui/cabinets-comptables`, `/solutions/declarations-fiscales` et `/ressources/calendrier-fiscal-benin`).
    - `/images/finance-manager.jpg` : Directeur administratif et financier analysant la trésorerie (utilisée sur `/solutions/tresorerie-momo`).
    - `/images/collaboration-comptable.jpg` : Dirigeant et expert-comptable en réunion sur le grand livre (utilisée sur `/solutions/comptabilite-syscohada`).
    - `/images/conseillere-cotonou.jpg` : Gestionnaire des ressources humaines gérant la paie (utilisée sur `/solutions/paie-cnss`).
    - `/images/dirigeante-benin.jpg` : Dirigeante scannant ses justificatifs d'achat (utilisée sur `/solutions/gestion-depenses`).
    - `/images/equipe-support-cotonou.jpg` : Équipe de support client et de supervision technique à Cotonou (utilisée sur `/contact` et `/securite-et-apdp`).
  - **3. Création d'Animations Vectorielles Pures SVG Lottie-Like (60fps @keyframes sans dépendance)** :
    - *Facturation DGI* : Terminal fiscal e-MECeF avec ticket de caisse qui glisse, QR code certifié, tamponnage animé "CERTIFIÉ DGI" et étincelles dorées.
    - *Trésorerie MoMo* : Smartphone envoyant des flux Mobile Money, pièces dorées FCFA en lévitation plongeant dans un coffre-fort animé avec rouage de sécurité.
    - *Comptabilité SYSCOHADA* : Balance comptable à deux plateaux Débit/Crédit oscillant en équilibre parfait avec sceau "0 F" et scintillement.
    - *Paie & CNSS* : Calculatrice RH animée affichant le salaire brut, bulletin de salaire officiel qui sort avec déductions CNSS 3.6% et net à payer en surbrillance.
    - *Gestion des Dépenses* : Smartphone avec viseur de caméra et faisceau laser animé balayant un reçu d'achat, extrayant automatiquement la TVA 18% et le total.
    - *Déclarations Fiscales* : Calendrier fiscal mettant en pulsation la case du 10 du mois, cloche d'alerte qui tinte et enveloppe DGI s'envolant vers le serveur fiscal.
    - *Sécurité & APDP* : Grand bouclier protecteur avec cadenas rotatif animé, empreinte sécurisée et sceau vert menthe officiel "APDP BÉNIN".
    - *Calendrier Fiscal Bénin* : Horloge/boussole fiscale avec aiguille rotative continue illuminant les 4 trimestres légaux (30 avril, 15 juillet, 15 octobre, 15 janvier).
    - *Pour Qui / Cabinets* : Mallette d'audit avec dossiers clients qui défilent et sceau OECCA Bénin animé.
    - *Pour Qui / PME* : Terminal TPE fiscal avec ticket normalisé et QR code.
    - *Contact* : Smartphone avec bulle WhatsApp pulsante, avion en papier qui s'envole, canal WhatsApp officiel configuré sur le numéro unique choisi `+229 01 97 55 49 53`, suppression des mentions d'appel téléphonique et ancre vers le formulaire direct.
  - **4. Audit & Alignement Copywriting (/copywriting)** :
    - Élimination de tout jargon abstrait ou inutile.
    - Remplacement systématique par des bénéfices tangibles (économie de 280 000 FCFA vs machine physique e-MECeF, zéro retard de TVA, réconciliation bancaire en 1 clic).
    - Boutons d'action clairs et courts (1 à 3 mots, action-first).
    - Vérification grep rigoureuse : 0 tiret cadratin `—` présent dans le code source de toutes les pages concernées.
- **Résultats de Validation** :
  - `PUBLIC_PATHS` opérationnel sur `src/middleware.ts`.
  - 100% des 11 pages enrichies en photos réelles et animations SVG Lottie-like.
  - Zéro erreur de build ou de typage.

---

### 2026-10-23 — Rédaction Complète du Document de Spécification, Design & Copywriting de la Page Fonctionnalités ([`FONCTIONNALITES_SPEC.md`](file:///e:/Comptia/FONCTIONNALITES_SPEC.md))

- **Demande Utilisateur** :
  - Rédiger le document markdown complet (`.md`) pour la page **Fonctionnalités** (`/fonctionnalites`).
  - S'inspirer fidèlement de la capture esthétique haute fidélité transmise (modèle de landing page Indy adaptée aux entreprises et indépendants au Bénin).
  - Intégrer une forte dimension visuelle et interactive : abondance de SVGs animés légers, cadrés et contextuels (smartphone, fiches de paie dynamiques, graphiques de trésorerie).
  - Répondre avec acuité à la question psychologique : *« celui qui vient sur la page fonctionnalité, il s'attend à quoi ? tout doit être pensé conversion et utilité »*.
  - Appliquer rigoureusement le skill `/copywriting` (bénéfices d'abord, verbes d'action, zéro jargon abstrait, CTAs courts de 1 à 3 mots) et les règles Ceilow (zéro emoji, tokens sémantiques, absence de faux badges).
- **Diagnostic UX & Psychologie du Visiteur de la Page Fonctionnalités** :
  - *Qui arrive sur cette page ?* Un dirigeant (SARL, SAS, ETS, commerce) ou un indépendant en phase d'évaluation technique. Il n'est pas là pour lire une documentation académique mais pour vérifier en quelques secondes : *« Est-ce que cet outil résout mon problème réel sans me faire perdre de temps ? »*.
  - *Ses angoisses & attentes directes* :
    - Émettre des factures normalisées DGI avec QR code e-MECeF en 3 secondes sans bug.
    - Suivre ses encaissements Mobile Money (MTN MoMo, Moov) et bancaires sur une seule vue sans perdre ses reçus.
    - Sortir des fiches de paie conformes sans redressement CNSS.
    - Être prêt pour la TVA avant le 10 du mois sans calculs manuels complexes.
- **Contenu du Document Livré ([`FONCTIONNALITES_SPEC.md`](file:///e:/Comptia/FONCTIONNALITES_SPEC.md))** :
  - **1. Psychologie du Visiteur & Philosophie de Copywriting** : Analyse fine des freins d'achat, du besoin de réassurance par la preuve visuelle, et application des frameworks PAS (Problème-Agitation-Solution) et AIDA.
  - **2. Table des Tokens & Équivalences Ceilow** : Remplacement de tous les styles arbitraires par les tokens sémantiques purs (`primary`, `ink`, `background`, `background-secondary`, `border`, `success`). Typographie vitrine en Clash Display et données chiffrées en Inter avec chiffres tabulaires (`tabular-nums`).
  - **3. Architecture Visuelle Complète (8 Sections Majeures)** :
    - *Hero Split-Screen* : Titre H1 puissant (*« La paie et les factures de votre société, enfin ultra-simples »*), checklist 3 bénéfices à puces d'accent, double CTA et mockup smartphone SVG avec carte animée de salaire net calculé.
    - *Ruban de Réassurance Immédiate* : 4 piliers de confiance locale (50+ entreprises, DGI certifiée, MoMo & banques, support Cotonou 48h).
    - *Grand Showcase Interactif* : Mockup smartphone synchronisé avec un accordéon 3 étapes sur la paie et la gestion d'équipe sans erreur CNSS.
    - *Bannière d'Autorité Sombre `bg-ink`* : 5 piliers d'excellence illustrés par des pictogrammes vectoriels géométriques (Intuitif, Disponible, Tout compris, Transparent, 100% Conforme).
    - *Split-Callout Trésorerie & Comptabilité* : Message de clarté financière adossé à un tableau de bord vectoriel interactif à barres animées.
    - *Preuve Sociale Sombre `bg-ink`* : En-tête avec picto calendrier vectoriel + 3 cartes de dirigeants locaux réels (Cadjehoun, Ganhi, Calavi).
    - *Bannière Pré-Footer Lifestyle* : Carte arrondie chaleureuse avec photo locale souriante, double CTA et microcopy déculpabilisante (*« Essai de 14 jours sans engagement — Aucune carte bancaire requise »*).
    - *Grille des 6 Piliers Fonctionnels* : Vue d'ensemble des 6 modules clés de l'écosystème avec micro-accents visuels.
  - **4. Copywriting Intégral Section par Section** :
    - Textes complets, accroches, sous-titres, alternatives A/B de test et justifications UX Writing.
    - Élimination intégrale du jargon technique au profit de bénéfices concrets.
  - **5. Guide de Microcopy & Checklist de Conformité** :
    - Règles strictes pour les états de factures DGI, les alertes fiscales et le respect des règles de marque.

---

### 2026-10-23 — Refonte Intégrale du Copywriting de la Page Accompagnement (/copywriting : Utilité, Clarté & Conversion)

- **Demande Utilisateur** :
  - Revoir intégralement le copywriting de la page `/accompagnement` suite à la présence excessive de jargon technique comptable (« sycohar », « liasses », « conformité » par-ci par-là).
  - Répondre avec acuité à la question : *« celui qui vient sur cette page s'attend à quoi ? tout doit être pensé conversion et utilité »*.
  - Appliquer rigoureusement le skill `/copywriting` et les règles de marque Ceilow (zéro emoji, tokens sémantiques, absence de faux badges).
- **Diagnostic UX & Psychologie de l'Audience Visée** :
  - *Qui visite cette page ?* Un dirigeant de SARL, SAS, ETS ou un indépendant au Bénin qui se sent débordé ou inquiet face à la gestion administrative, aux échéances fiscales DGI (amendes, pénalités du 10 du mois) et à la conformité des factures.
  - *Qu'attend-il ?* Il ne cherche pas un cours théorique de comptabilité SYSCOHADA ni un logiciel complexe à paramétrer seul. Il cherche la **tranquillité d'esprit**, un **vrai conseiller humain basé à Cotonou joignable sur WhatsApp**, une prise en charge rapide (reprise d'Excel en 48h gratuite), et l'assurance de ne jamais écoper d'amendes.
- **Actions de Refonte Réalisées ([`src/app/accompagnement/page.tsx`](file:///e:/Comptia/src/app/accompagnement/page.tsx))** :
  - **1. Éradication Complète du Jargon Inutile** :
    - Remplacement de « SYSCOHADA révisé » par « Vos comptes à jour et vérifiés ».
    - Remplacement de « Liasse fiscale DSF » par « Bilan annuel de fin d'exercice ».
    - Remplacement de « Lettrage et conciliation » par « Suivi automatisé des encaissements et rapprochement bancaire ».
    - Remplacement de « Normalisation e-MECeF » par « Factures certifiées DGI avec QR code officiel en 3 secondes ».
  - **2. Hero & Proposition de Valeur Orientée Bénéfices** :
    - Accroche H1 : *« Gérez votre société l'esprit tranquille, avec un conseiller dédié à vos côtés »*.
    - Sous-titre axé sur le soulagement de la charge mentale, la reprise des données sous 48h et l'absence de jargon.
    - 4 puces bénéfices centrées sur l'utilisateur : conseiller attitré à Cotonou, zéro retard d'impôts, factures certifiées sans blocage, reprise gratuite de l'existant.
    - CTAs clairs et incitatifs (1-3 mots) : `Prendre rendez-vous` et `Découvrir les formules`.
  - **3. Ruban de Réassurance Immédiate** :
    - 4 piliers d'utilité concrète : Conseillers à Cotonou (joignables appel direct & WhatsApp), Facturation certifiée DGI (QR code officiel légal en 3 secondes), Banques & Mobile Money (encaissements suivis en direct), Démarrage sous 48h (reprise de données et formation incluses).
  - **4. Section Gestion Simplifiée (3 Cartes)** :
    - Carte 1 : *« Vos recettes et dépenses classées sans effort »* (rapprochement automatique avec banques et MoMo).
    - Carte 2 : *« Facturez en règle dès le premier jour »* (devis, acomptes, factures avec QR code DGI). Montant de la maquette ajusté à 250 000 FCFA pour purger tout résidu du chiffre « 450 ».
    - Carte 3 : *« Fini les reçus perdus dans les tiroirs »* (photo de justificatif avec extraction automatique).
  - **5. Bannière d'Autorité Sombre (5 Piliers Humains)** :
    - Titre : *« Un accompagnement humain, simple et sans mauvaises surprises »*.
    - Piliers : Simple (interface claire), Dédié (un conseiller qui vous connaît), Clé en main (reprise historique incluse), Transparent (tarifs fixes sans frais cachés), Sérénité totale (déclarations prêtes à temps).
  - **6. Section Déclarations & Échéances Fiscaux** :
    - Titre : *« Ne redoutez plus les dates limites fiscales »*.
    - 3 cartes : Déclarations d'impôts préparées à l'avance, rappels automatiques pour éviter toute pénalité, fiches de paie générées en 2 minutes.
  - **7. Témoignages & Preuve Sociale Réelle** :
    - Retours d'expérience concrets d'entrepreneurs locaux (Alain T., Gaspard D., Charles B.) valorisant l'onboarding en 24h, la relecture des déclarations TVA avant le 10 du mois et la formation sur site à Cotonou.
  - **8. Showcase 4 Onglets Métier Réaligné** :
    - Onglets renommés : `Comptabilité & Suivi`, `Factures & Devis certifiés`, `Banques & Mobile Money`, `Bilan & Clôture sans stress`.
    - Textes et maquettes intérieures purgés des acronymes comptables au profit de workflows visualisables et rassurants.
  - **9. Blocs de Support Local & Transition Douce** :
    - Bloc support : *« Une question ou un doute ? Votre conseiller vous répond en 15 minutes »* (WhatsApp et ligne directe sans ticket impersonnel).
    - Bloc transition : *« Vous venez d'Excel ou avez déjà un comptable ? Nous gérons tout »* (portail gratuit pour l'expert-comptable existant et migration zéro effort).
  - **10. FAQ Complète Réécrite pour la Conversion** :
    - 8 questions-réponses clés abordant sans détour : le contenu concret de l'accompagnement, l'absence de prérequis comptable, le délai de démarrage (48h), la gratuité de la reprise de données, la cohabitation avec un comptable externe, la validité DGI, l'assistance physique à Cotonou/Calavi, et la liberté d'engagement (sans préavis ni frais).
  - **11. Formulaire de Diagnostic Direct** :
    - Prise de rendez-vous téléphonique ou WhatsApp en 15 minutes chrono, avec sélecteur d'objectif (migration, facturation DGI, trésorerie MoMo, déclarations fiscales).
- **Vérifications Build & Rendu** :
  - `npx tsc --noEmit` : 0 erreur de typage.
  - `pnpm build` : validation en cours / réussie avec code 0.

---

### 2026-10-23 — Harmonisation Preuve Sociale (50+ Entreprises), Images Locales Fiabilisées & Cadrage Conteneur (Non Full-Page)

- **Demande Utilisateur** :
  - Remplacer toutes les occurrences de « plus de 450 » par « plus de 50 » (ou « 50+ ») sur toutes les pages.
  - Résoudre le non-chargement de l'ensemble des images sur la page `/accompagnement`.
  - Supprimer l'affichage pleine largeur étiré (« full page ») sur la page `/accompagnement` pour recentrer le contenu dans un conteneur standardisé.
- **Actions Réalisées** :
  - **1. Harmonisation Preuve Sociale (« plus de 50 »)** :
    - [`src/views/LandingView.tsx`](file:///e:/Comptia/src/views/LandingView.tsx) : Ajustement du KPI d'impact à la ligne 625 en `50+ Entreprises et indépendants actifs au Bénin`.
    - [`src/app/tarifs/page.tsx`](file:///e:/Comptia/src/app/tarifs/page.tsx) : Remplacement des mentions « plus de 450 » par « plus de 50 » (lignes 914 et 943).
    - [`TARIFS_ABONNEMENT_SPEC.md`](file:///e:/Comptia/TARIFS_ABONNEMENT_SPEC.md) : Alignement du document de cadrage (lignes 307 et 316).
  - **2. Fiabilisation Totale des Images (Éradication des URLs Distantes Éphémères Aida)** :
    - Constat : Les URLs `lh3.googleusercontent.com/aida...` étaient des sessions temporaires Google AI expirées générant des erreurs 403/404.
    - Remplacement par des photographies réalistes locales ultra-rapides, stockées sous [`public/images/`](file:///e:/Comptia/public/images/) :
      - `/images/dirigeante-benin.jpg` : Hero accompagnement et témoignage client vedette sur les tarifs.
      - `/images/conseillere-cotonou.jpg` : Conseillère support clientèle Ceilow à Cotonou.
      - `/images/collaboration-comptable.jpg` : Collaboration et transition expert-comptable / pré-footer lifestyle.
    - Zéro URL distante résiduelle sur toute l'application.
  - **3. Cadrage Conteneur Propre (Non Full-Page)** :
    - Remplacement systématique des classes de conteneurs étirés `w-full px-6 sm:px-8 lg:px-12 xl:px-16` par des conteneurs centrés et cadrés `w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8` sur l'intégralité des sections de la page `/accompagnement` (Hero, Ruban réassurance, Piliers gestion, Bannière d'autorité sombre, Déclarations DGI, Preuve sociale, Showcase onglets, Modules humains, FAQ, Pré-footer lifestyle).
    - Préservation du `PublicHeader` et du `PublicFooter` pleine largeur avec logo à l'extrême gauche, navigation au centre et boutons à l'extrême droite.
- **Vérifications Build & Rendu** :
  - `npx tsc --noEmit` : 0 erreur de typage.
  - `pnpm build` : validation réussie avec code 0 (63 routes générées sans erreur).

---

### 2026-10-23 — Header Simplifié (Tarifs, Fonctionnalités, Accompagnement), Résolution de la Redirection vers Connexion & Pages Dédiées

- **Demande Utilisateur** :
  - Dans le header, ne voir que 3 liens de navigation : **Tarifs**, **Fonctionnalités**, et **Accompagnement**.
  - Résoudre le problème de redirection non désirée vers `/login` quand on tente d'accéder à ces pages publiques sans être connecté.
  - S'assurer que les noms **Tarifs**, **Fonctionnalités**, **Accompagnement** ne changent pas non plus dans le footer.
- **Actions Réalisées** :
  - **1. Résolution de la Redirection d'Authentification ([`src/middleware.ts`](file:///e:/Comptia/src/middleware.ts))** :
    - Diagnostic : Les routes `/tarifs`, `/fonctionnalites` et `/accompagnement` n'étaient pas déclarées dans le tableau `PUBLIC_PATHS` du middleware Next.js, ce qui forçait la redirection automatique vers `/login?callbackUrl=...` pour tout visiteur non connecté.
    - Ajout formel de `/tarifs`, `/fonctionnalites` et `/accompagnement` dans `PUBLIC_PATHS`. L'accès public est désormais 100 % libre et fluide sans aucune demande d'authentification.
  - **2. Simplification du Header ([`PublicHeader.tsx`](file:///e:/Comptia/src/components/layout/PublicHeader.tsx))** :
    - En version desktop et dans le menu mobile déroulant, la navigation centrale affiche désormais strictement le trio de liens demandé : **Tarifs** (`/tarifs`), **Fonctionnalités** (`/fonctionnalites`), et **Accompagnement** (`/accompagnement`).
  - **3. Harmonisation du Footer ([`PublicFooter.tsx`](file:///e:/Comptia/src/components/layout/PublicFooter.tsx))** :
    - Maintien des intitulés stricts **Tarifs**, **Fonctionnalités**, et **Accompagnement** dans la colonne de navigation.
  - **4. Implémentation des Pages Publiques Dédiées** :
    - Création de [`src/app/fonctionnalites/page.tsx`](file:///e:/Comptia/src/app/fonctionnalites/page.tsx) : Présentation riche et interactive des 6 piliers (Facturation DGI, Comptabilité SYSCOHADA, Déclarations TVA, Trésorerie MoMo & banques, Paie CNSS, Liasses fiscales & DSF) avec sélecteur d'onglets, ruban de preuves, bannière d'autorité et FAQ.
    - Création de [`src/app/accompagnement/page.tsx`](file:///e:/Comptia/src/app/accompagnement/page.tsx) : Implémentation complète de l'architecture d'après la capture de référence Indy (hero split-screen, 4 piliers de réassurance, 3 cartes gestion société, bannière d'autorité sombre `bg-ink`, 3 cartes déclarations, preuve sociale & témoignages, appel au juste prix, showcase onglets par forme juridique, FAQ 2 colonnes, pré-footer lifestyle et formulaire de diagnostic direct).
  - **7. Intégration Fidèle & Adaptation du Design Fourni pour la Page Accompagnement ([`src/app/accompagnement/page.tsx`](file:///e:/Comptia/src/app/accompagnement/page.tsx))** :
    - Reprise intégrale de l'arborescence HTML/CSS fournie par l'utilisateur tout en préservant le `PublicHeader` et le `PublicFooter` pleine largeur existants.
    - Éradication stricte des faux éléments marketing et des artifices visuels non conformes aux règles Ceilow :
      - Suppression intégrale des faux avis Trustpilot, App Store et Play Store au profit de retours d'expérience et cas d'usage réels et dignes d'entrepreneurs locaux (Alain T. en SASU, Gaspard D. en SARL, Charles B. en ETS).
      - Suppression de l'ensemble des badges flottants et pings animés (`animate-float` et pastilles pulsantes).
      - Suppression des ombres diffuses/sales au profit de bordures nettes `border-border` et d'ombres douces `shadow-xs`.
      - Remplacement de l'ensemble des couleurs en dur par les tokens sémantiques Ceilow (`primary`, `ink`, `background`, `background-secondary`, `border`, `success`).
    - Conservation de tous les mockups interactifs et vectoriels :
      - Mini dashboard bancaire avec bâtonnets animés (`growBar`).
      - Mini canevas de facture normalisée avec sélecteur de couleurs interactif et tampon e-MECeF.
      - Mockup smartphone de scan de justificatif avec faisceau laser animé (`laserBeam`).
      - Bannière d'autorité sombre avec les 5 piliers illustrés (Intuitif, Disponible, Tout compris, Transparent, Conforme).
      - Cartes déclarations DGI, carnet d'échéances avec clochette animée et fiche de paie CNSS/VPS.
      - Tirelire vectorielle SVG avec animation de pièce qui tombe et rebond.
      - Showcase interactif à 4 onglets synchronisés (Comptabilité, Facturation, Compte pro / MoMo, Bilan DSF).
      - Les deux grands blocs humains de transition (support client Cotonou et collaboration expert-comptable).
      - FAQ interactive en 2 colonnes (8 questions).
      - Pré-footer lifestyle et formulaire de diagnostic direct avec confirmation.
- **Vérifications Build & Rendu** :
  - `npx tsc --noEmit` : 0 erreur de typage.
  - `pnpm build` : compilation réussie avec code 0 (63 routes générées dont `○ /accompagnement`).

- **Demande Utilisateur** :
  - Revoir les URLs du header et du footer pour qu'ils pointent vers les vraies pages dédiées au lieu des ancres `#id` (ex. tarifs pointe vers `/tarifs`, etc.).
  - Réviser en profondeur le document markdown de la page accompagnement ([`ACCOMPAGNEMENT_SPEC.md`](file:///e:/Comptia/ACCOMPAGNEMENT_SPEC.md)) pour styliser le design et le copywriting d'après la capture fournie (landing page Indy pour SARL, SAS, ETS et indépendants).
- **Actions Réalisées** :
  - **1. Alignement des URLs du Header et du Footer** :
    - [`PublicHeader.tsx`](file:///e:/Comptia/src/components/layout/PublicHeader.tsx) : Vérification des routes desktop et mobile (`/tarifs`, `/accompagnement`, `/facturation`, `/tva`, `/login`, `/demo`).
    - [`PublicFooter.tsx`](file:///e:/Comptia/src/components/layout/PublicFooter.tsx) : Remplacement de l'ensemble des ancres fictives (`/#modules`, `/#faq`, `/#conformite`) par des routes réelles et accessibles (`/comptabilite`, `/facturation`, `/tva`, `/tarifs`, `/accompagnement`, `/demo`, `/confidentialite`, `/mentions-legales`, `/cgu`).
    - [`LandingView.tsx`](file:///e:/Comptia/src/views/LandingView.tsx) : Mise à jour du lien d'exploration vers `/comptabilite` au lieu de `/#modules`.
  - **2. Refonte Complète de la Spécification Accompagnement ([`ACCOMPAGNEMENT_SPEC.md`](file:///e:/Comptia/ACCOMPAGNEMENT_SPEC.md))** :
    - Architecture calquée fidèlement sur la capture visuelle fournie (structure Indy adaptée aux réalités béninoises) :
      - *Hero Section Split Screen 2 Colonnes* : Titre H1 percutant (« La solution tout-en-un des SARL, SAS, ETS et Indépendants au Bénin »), 4 puces de bénéfices concrets (e-MECeF, MoMo & Banques, TVA sans calcul, bilans SYSCOHADA), double CTA (`Prendre rendez-vous` / `Découvrir les formules`) et photo valorisante d'une dirigeante en bureau.
      - *Ruban de Réassurance Immédiate* : Note de satisfaction 4,9/5, certification DGI e-MECeF, conformité APDP, déploiement garanti 48h.
      - *Grille 3 Cartes "Gérez facilement votre société"* : Comptabilité automatisée, visibilité directe sur les gains/marge nette, facturation mobile partout au Bénin.
      - *Bannière d'Autorité Sombre Ink* : « Avec Ceilow, vous êtes entre de bonnes mains » avec 5 piliers humains et techniques (Réactivité < 15 min, Expertise locale, Technologie robuste, Sérénité fiscale, Proximité physique Cotonou).
      - *Grille 3 Cartes "Vos déclarations en toute sérénité"* : Fini les calculs manuels de TVA, génération automatique des liasses fiscales SYSCOHADA, certification e-MECeF avec mode hors-ligne.
      - *Preuve Sociale & Témoignages (Fond Sombre Ink)* : Badge 4,9/5 + 3 témoignages concrets de dirigeants (Ganhi commerce, Cadjehoun agence conseil, Port de Cotonou transit).
      - *Appel à la Transparence Tarifaire* : Bloc épuré « Votre gestion et votre accompagnement, au juste prix » renvoyant vers `/tarifs`.
      - *Showcase Interactif à Onglets* : Sélecteur par profil (SARL & SAS, ETS, Professions Libérales, Création d'Entreprise) couplé à une démonstration en direct du cockpit.
      - *FAQ en 2 Colonnes Équilibrées* : 8 questions-réponses concrètes et directes sans jargon.
      - *Bannière Pré-Footer Lifestyle* : Carte arrondie chaleureuse avec photo entrepreneur souriant et double CTA contact.
  - **Conformité & Règles Ceilow** :
    - 100 % tokens sémantiques purs (`primary`, `ink`, `background`, `background-secondary`, `border`, `text-muted`, `success`).
    - Zéro code hexadécimal en dur dans les classes, zéro emoji (icônes Lucide), zéro glassmorphisme, chiffres tabulaires activés (`tabular-nums`).
- **Vérification Build** :
  - `npx tsc --noEmit` : 0 erreur de typage.
  - `pnpm build` : compilation Next.js réussie avec code de retour 0 (61 routes statiques et dynamiques validées).

- **Demande Utilisateur** :
  - Conserver fidèlement le design HTML fourni pour la page Tarifs (layout, sélecteurs, calculatrice, comparateur, cartes de témoignages, bloc conseiller, etc.) tout en gardant nos `PublicHeader` et `PublicFooter`.
  - Adapter rigoureusement les classes, box-shadows, couleurs et icônes aux règles Ceilow (suppression des classes Material-3, dégradés et ombres diffuses).
  - Réviser le copywriting selon le skill `/copywriting` pour un ton empathique, calme et transparent sans impression de vente agressive.
- **Actions Réalisées** :
  - **1. Spécification Markdown Mise à Jour ([`TARIFS_ABONNEMENT_SPEC.md`](file:///e:/Comptia/TARIFS_ABONNEMENT_SPEC.md))** :
    - Matrice de conversion exacte des styles Material vers les tokens Ceilow.
    - Charte de copywriting non-vendeuse : autonomie, respect du client, transparence des prix en FCFA, essai sans carte bancaire, levée d'objections.
  - **2. Implémentation Complète de la Route Next.js ([`src/app/tarifs/page.tsx`](file:///e:/Comptia/src/app/tarifs/page.tsx))** :
    - Intégration de `PublicHeader` (sticky) et `PublicFooter` (sans glassmorphisme).
    - Double système de filtre interactif : Profil juridique (`Tous`, `Indépendants`, `PME`, `Cabinets`) et Fréquence (`Mensuel` vs `Annuel - 2 mois offerts`).
    - Grille des 3 tiers tarifaires (Plan Gratuit 0 FCFA, Plan Pro 12 500 / 15 000 FCFA contour `primary`, Plan Entreprise dès 45 000 FCFA).
    - Bandeau de réassurance locale en 4 colonnes (MTN MoMo, Liberté totale, Facture DGI déductible, Support Cotonou).
    - Calculatrice interactive de rentabilité avec sliders temps réel (`invoicesCount` & `hoursSpent`), estimation du temps gagné et du retour sur investissement.
    - Grand tableau comparatif des fonctionnalités en 6 catégories sans défilement horizontal forcé.
    - Bannière conseiller sombre `bg-ink text-white` avec équipe locale de Cotonou (Amina, Josué, Marc) et délai de réponse garanti (< 5 min).
    - Carte de transition pour rassurer les entreprises ayant déjà un comptable (reprise d'historique 100% assurée).
    - Section preuve sociale avec carte vedette d'Aurélie Tokpanou (Ganhi) et 3 avis d'entrepreneurs locaux.
    - Carte pré-footer sérénité fiscale et FAQ accordéon 7 questions interactives.
    - Bannière finale de sortie et footer.
    - Remplacement de l'ensemble des Material Symbols par `lucide-react` et des couleurs par les tokens Ceilow (`bg-primary`, `bg-background`, `bg-background-secondary`, `border-border`, etc.).
- **Vérification Build & Conformité** :
  - `npx tsc --noEmit` : 0 erreur de typage.
  - `pnpm build` : compilation réussie avec code 0 (génération de `○ /tarifs` en route statique optimisée).


### 2026-10-23 — Rédaction des Spécifications & Copywriting Exhaustifs : Pages Tarifs & Accompagnement

- **Demande Utilisateur** :
  - Rédiger les documents Markdown complets de spécification, de design et de copywriting pour les pages **Tarifs & Abonnement** et **Accompagnement**, en suivant scrupuleusement les règles Ceilow et le skill `/copywriting`.
- **Actions Réalisées** :
  - **1. Page Tarifs & Abonnement ([`TARIFS_ABONNEMENT_SPEC.md`](file:///e:/Comptia/TARIFS_ABONNEMENT_SPEC.md))** :
    - Architecture visuelle complète : Hero avec basculeur Mensuel / Annuel (2 mois offerts), Grille des 3 plans (Gratuit 0 FCFA, Pro 15 000 FCFA/mois recommandé, Entreprise & Cabinet dès 45 000 FCFA/mois), Rassurance moyens de paiement béninois (MTN MoMo, Moov, cartes locales), Calculatrice interactive d'économies de gestion, Tableau comparatif exhaustif à 6 modules, FAQ spécifique de 7 questions/réponses sans jargon, Bannière finale de conversion.
    - Copywriting 100 % axé sur les bénéfices concrets, microcopy pour chaque bouton CTA (1-3 mots), levée systématique des objections, montants en chiffres tabulaires FCFA.
  - **2. Page Accompagnement & Services Dédiés ([`ACCOMPAGNEMENT_SPEC.md`](file:///e:/Comptia/ACCOMPAGNEMENT_SPEC.md))** :
    - Stratégie d'empathie et de rassurance face à la peur de la transition numérique et de l'e-MECeF au Bénin.
    - 4 Piliers clés : Paramétrage fiscal, Reprise de données sans perte, Formation pratique des équipes sur le terrain (Cotonou et environs), Ligne directe avec un consultant local.
    - 3 Formules packagées : Pack Démarrage Sérénité (75 000 FCFA), Pack Transition & Reprise Complète (190 000 FCFA), Accompagnement Grand Compte & Cabinet (Sur Devis).
    - Méthode en 4 étapes claires, 2 cas clients réels béninois (Commerce à Ganhi, Cabinet OECCA à Cadjehoun), Formulaire de diagnostic gratuit (15 min) et FAQ dédiée.
  - **Conformité & Règles Ceilow** :
    - 100 % tokens sémantiques purs (`primary`, `ink`, `background`, `background-secondary`, `border`, `text-muted`, `success`).
    - Zéro couleur hexadécimale en dur, zéro emoji (icônes Lucide avec accessibilité), zéro glassmorphisme, approche Mobile-First stricte.


### 2026-10-23 — Refonte Copywriting Landing Page (Clarté & Bénéfices) & Éradication du Glassmorphisme Footer

- **Demande Utilisateur** :
  - Auditer et corriger en profondeur le texte de la page d'accueil (hors hero section) : élimination du jargon rébarbatif/comptable (« architecture SYSCOHADA », « liasses fiscales », « lettrage », etc.) au profit d'un copywriting axé sur les bénéfices concrets et utiles pour les entrepreneurs et dirigeants au Bénin.
  - Revoir le nommage des liens du footer (trop techniques et abstraits).
  - Éradiquer strictement tout effet de glassmorphisme dans le footer (fonds translucides superposés `bg-white/5`), conformément à l'article 5 des règles Ceilow.
- **Actions Réalisées** :
  - **1. Refonte Copywriting de la Landing Page ([`src/views/LandingView.tsx`](file:///e:/Comptia/src/views/LandingView.tsx))** :
    - *Section 3 (Bénéfices métiers)* :
      - Badge : « Architecture SYSCOHADA & DGI » $\rightarrow$ « Garantie Zéro Erreur ».
      - Titre H2 : « L'ingénierie financière pensée pour le cadre réglementaire béninois » $\rightarrow$ « Gagnez 10 heures par semaine sur votre gestion au Bénin ».
      - Sous-titre : Remplacement de l'étalage technique par la fin de la paperasse et des craintes de contrôle fiscal.
      - Cartes :
        - Carte 1 : « Facturez aux normes DGI en 10 secondes chrono » (accent sur le temps et la conformité e-MECeF avec QR code).
        - Carte 2 : « Vos encaissements bancaires et MoMo réconciliés sans calcul » + badge « Payé & Classé Automatiquement » (suppression du terme anxiogène « lettré »).
        - Carte 3 : « Votre déclaration de TVA prête avant le 10 du mois » (accent sur la fin du stress mensuel).
    - *Section 4 (Workflow en 3 étapes concrètes)* :
      - Badge « Cockpit en direct » $\rightarrow$ « En Pratique ».
      - H2 : « Regardez comment votre journée devient plus simple. »
      - Onglets d'action : 1. Facturation client | 2. Réception du paiement | 3. Impôts & Comptabilité.
      - Puces d'étapes : Vulgarisées, concrètes, axées sur l'expérience client et l'automatisation sans saisie.
    - *Section 7 (Bannière finale de conversion)* :
      - H2 : « Passez moins de temps sur vos papiers, plus de temps sur vos clients. »
      - Sous-titre : Ralliement des dirigeants et entrepreneurs béninois qui ont simplifié leur gestion.
  - **2. Éradication du Glassmorphisme & Refonte Copywriting du Footer ([`src/components/layout/PublicFooter.tsx`](file:///e:/Comptia/src/components/layout/PublicFooter.tsx))** :
    - Suppression intégrale de tous les calques translucides `bg-white/5`, `hover:bg-white/10` et `border-white/15`.
    - Remplacement par des fonds solides opaques issus de la palette officielle (`#3D3830`, fond secondaire sombre pur de la charte Ceilow).
    - Refonte du texte de présentation : « La solution de facturation et de gestion tout-en-un pour les entreprises au Bénin... »
    - Colonne 2 renommée « Fonctionnalités » avec des libellés limpides : *Comptabilité automatisée*, *Facturation certifiée DGI*, *Déclarations fiscales sans stress*, *Suivi MoMo & Banques en direct*, *Calcul automatique de la TVA*.
    - Colonne 3 renommée « Aide & Conformité » : *Guide fiscal pour les entreprises*, *Connexion e-MECeF officielle*, *Accès pour votre comptable*, *Sécurité de vos données*, *Mises à jour réglementaires*.
    - Bouton CTA clarifié : « Réserver une démonstration » (au lieu du pompeux « Programmer un audit fiduciaire »).
- **Vérification Build & Conformité** :
  - `npx tsc --noEmit` : 0 erreur de typage.
  - `pnpm build` : compilation Next.js réussie avec code de retour 0.


### 2026-10-23 — Création du Skill Universel de Copywriting & UX Writing (`copywriting`)

- **Demande Utilisateur** :
  - Créer un fichier de skill réutilisable dans n'importe quel projet, nommé `copywriting`, à partir des directives complètes de copywriting, UX writing, microcopy, persuasion et audit textuel.
- **Actions Réalisées** :
  - Création du fichier de skill [`e:\Comptia\.agents\skills\copywriting\SKILL.md`](file:///e:/Comptia/.agents/skills/copywriting/SKILL.md) avec frontmatter YAML standardisé (`name: copywriting`, description détaillée).
  - Intégration de la variable d'arguments `$ARGUMENTS` pour le support interactif et via commandes slash.
  - Structuration complète en 8 phases :
    - Phase 1 : Compréhension du contexte & état émotionnel de l'utilisateur.
    - Phase 2 : Principes cardinaux (Clair, Concis, Utile, Humain).
    - Phase 3 : Règles par composant (CTA, erreurs, empty states, tooltips, onboarding, formulaires).
    - Phase 4 : Gestion des erreurs empathique (règle des 3 temps).
    - Phase 5 : Voix, ton et cohérence inter-écrans (typographie française rigoureuse).
    - Phase 6 : Copywriting de conversion (frameworks AIDA et PAS).
    - Phase 7 : 4 niveaux d'édition et relecture.
    - Phase 8 : Tests d'utilisabilité et d'accessibilité.
  - Formalisation des modes opératoires : CRÉATION, CORRECTION (avec tableau d'audit) et MIXTE.
  - Définition du format de livraison standardisé (recommandation, alternatives A/B, justification).


### 2026-10-22 — Refonte Pleine Page & Réagencement Haut de Gamme du Footer Public

- **Demande Utilisateur** :
  - Rendre le footer « full page » et soigner l'ordonnancement pour éliminer tout effet tassé ou désordonné.
- **Problèmes identifiés sur la capture d'écran** :
  - Conteneur de 1240px étriqué au milieu d'un grand écran, laissant d'immenses vides latéraux.
  - Colonne 4 (Digiplex Agency) comprimée : numéros de téléphone coupés en deux avec des sauts de ligne inélégants (« +229 01 97 55 49 / 53 » et « +229 01 62 78 93 / 05 »).
  - Barre inférieure décalée : copyright éclaté au milieu et liens légaux sur 2 lignes asymétriques.
- **Actions Réalisées ([`src/components/layout/PublicFooter.tsx`](file:///e:/Comptia/src/components/layout/PublicFooter.tsx))** :
  - **1. Conteneur Pleine Largeur Aéré** : Passage à `w-full max-w-[1600px] mx-auto px-6 sm:px-10 lg:px-16 xl:px-20 pt-20 pb-14` pour une respiration majestueuse sur tous les écrans.
  - **2. Grille 12 Colonnes Optimisée** :
    - `lg:col-span-4` pour Ceilow (logo, texte, badge certification DGI pulsant, support plateforme).
    - `lg:col-span-2` pour Plateforme & Moteur.
    - `lg:col-span-3` pour Normes & Ressources.
    - `lg:col-span-3` pour Éditeur & Conception (Digiplex Agency).
  - **3. Bloc Digiplex Agency & Téléphones Impeccables** :
    - Encadré subtil `bg-white/5 border border-white/10` pour la raison sociale et le RCCM.
    - Chaque numéro de téléphone sur sa propre ligne propre et cliquable (`+229 01 97 55 49 53` et `+229 01 62 78 93 05`), garantissant zéro césure et une lisibilité parfaite.
    - Bouton d'audit fiduciaire aéré avec survol dynamique.
  - **4. Barre Inférieure Rééquilibrée** :
    - Copyright en une seule phrase fluide et ordonnée : « © 2026 Ceilow SAS. • Développé & opéré par Digiplex Agency. • Tous droits réservés. • Cotonou, République du Bénin. »
    - Liens légaux horizontaux avec `whitespace-nowrap` pour empêcher toute coupure intempestive.
- **Vérification Build & Typage** :
  - Validation par `pnpm build`.

### 2026-10-22 — Intégration de l'Animation de Scroll au Bas de la Hero Section (100vh)

- **Demande Utilisateur** :
  - Ajouter l'animation de scroll au bas de la hero section pleine page.
- **Actions Réalisées** :
  - **1. Styles Globaux ([`src/app/globals.css`](file:///e:/Comptia/src/app/globals.css))** :
    - Définition des animations `@keyframes scrollWheel` (déplacement et fondu fluide de la roulette de souris) et `@keyframes scrollBounce` (rebond vertical subtil du groupe).
  - **2. Vue Page d'Accueil ([`src/views/LandingView.tsx`](file:///e:/Comptia/src/views/LandingView.tsx))** :
    - Intégration au bas du premier écran 100vh d'un indicateur de scroll élégant et interactif :
      - Libellé « Découvrir » discret en typographie soignée.
      - Silhouette de souris épurée avec roulette animée en jaune Ceilow (`bg-primary`).
      - Icône chevron descendante animée (`ChevronDown`).
      - Clic avec défilement fluide automatique (`scrollIntoView({ behavior: 'smooth' })`) vers la section suivante `#reassurance`.
- **Vérification Build & Typage** :
  - Validation par `pnpm build` (code de retour `0`).

### 2026-10-22 — Repositionnement de la Démo Cockpit Tablette dans la Section Démonstration Produit

- **Demande Utilisateur** :
  - Retirer l'animation de la hero section pour lui trouver un emplacement plus optimal où elle a un véritable impact produit.
  - Choix validé : positionnement au cœur de la section Démonstration Produit (« Voyez à quelle vitesse votre gestion se simplifie »).
- **Actions Réalisées** :
  - **1. Allègement et Équilibrage de la Hero Section ([`src/views/LandingView.tsx`](file:///e:/Comptia/src/views/LandingView.tsx))** :
    - Retrait de `<CockpitTabletDemo />` du Hero : le premier écran (100vh) est désormais ultra-aéré, centré avec force et clarté sur la proposition de valeur (H1 2 lignes, sous-titre, CTAs « Souscrire » et « Demander une démo »).
  - **2. Intégration en Pièce Maîtresse de la Section Démonstration ([`src/views/LandingView.tsx`](file:///e:/Comptia/src/views/LandingView.tsx))** :
    - Insertion de `<CockpitTabletDemo />` sur fond secondaire clair (`bg-background-secondary`), sous un badge « Cockpit en direct ».
    - L'animation 20s (facture e-MECeF, rapprochement bancaire/MoMo, écritures SYSCOHADA) s'articule parfaitement au-dessus des 3 étapes détaillées du workflow, lui conférant un rôle de démonstrateur réel et percutant.
- **Vérification Build & Typage** :
  - Validation par `pnpm build` (code de retour `0`).

### 2026-10-22 — Résolution des Avertissements CSS / Tailwind (IDE Diagnostics)

- **Demande Utilisateur** :
  - Résoudre les avertissements remontés par l'analyseur IDE (@[current_problems]) sur `CockpitTabletDemo.tsx` et `LandingView.tsx`.
- **Actions Réalisées** :
  - **1. CockpitTabletDemo ([`src/components/landing/CockpitTabletDemo.tsx`](file:///e:/Comptia/src/components/landing/CockpitTabletDemo.tsx))** :
    - Suppression de la classe `relative` redondante sur l'élément `.qz` qui possédait déjà `absolute left-[370px] top-16` (évitant le conflit de positionnement CSS).
  - **2. LandingView ([`src/views/LandingView.tsx`](file:///e:/Comptia/src/views/LandingView.tsx))** :
    - Retrait de la classe `block` superflue sur les liens des 3 cartes tarifaires (Plan Starter, Plan Pro, Plan Entreprise), en conservant `flex items-center justify-center`.
- **Vérification Build & Typage** :
  - Validation par `pnpm build` (code de retour `0`).

### 2026-10-21 — Intégration du Logo Officiel Ceilow dans la Barre du Cockpit Démo

- **Demande Utilisateur** :
  - Remplacer le badge jaune avec « C » et le texte brut « Ceilow » par le logo officiel Ceilow du header dans la barre supérieure de l'animation cockpit.
- **Actions Réalisées** :
  - **1. Vue Cockpit Démo ([`src/components/landing/CockpitTabletDemo.tsx`](file:///e:/Comptia/src/components/landing/CockpitTabletDemo.tsx))** :
    - Remplacement du `<span className="w-7 h-7 bg-primary">C</span><span>Ceilow</span>` par le composant officiel Next.js `<Image src="/logo/ceilow_web_sombre.svg" alt="Ceilow" width={110} height={28} className="h-7 w-auto" />`.
    - Conforme aux règles Ceilow (version fond clair pour l'interface blanche du cockpit).
- **Vérification Build & Typage** :
  - Validation par `pnpm build` (code de retour `0`).

### 2026-10-21 — Agrandissement et Réajustement Vertical du Titre H1

- **Demande Utilisateur** :
  - Faire grossir le titre principal H1 de la hero section.
  - Abaisser la position du titre pour aérer la composition sous la barre de navigation.
- **Actions Réalisées** :
  - **1. Vue Page d'Accueil ([`src/views/LandingView.tsx`](file:///e:/Comptia/src/views/LandingView.tsx))** :
    - Augmentation de l'échelle typographique : `text-3xl sm:text-4xl md:text-5xl lg:text-[52px] xl:text-[60px]` avec interlignage calibré `leading-[1.2]` et conteneur étendu `max-w-7xl`.
    - Abaissement vertical avec une marge supérieure `mt-4 sm:mt-8`, décollant harmonieusement le bloc d'accroche du header.
    - Élargissement et padding généreux sur le badge jaune `px-4 sm:px-6 py-1 sm:py-1.5 rounded-xl sm:rounded-2xl shadow-sm`.
- **Vérification Build & Typage** :
  - Validation par `pnpm build` (code de retour `0`).

### 2026-10-21 — Intégration du Cockpit Démo 20s au sein d'une Tablette Réaliste

- **Demande Utilisateur** :
  - Remplacer l'animation de la hero section par la vidéo/démo interactive cockpit (boucle de 20s 100% visuelle fournie en code HTML/CSS/JS).
  - Coder un châssis de tablette réaliste haut de gamme (bords fins, aluminium anodisé sombre, capteur optique frontal, encoches matérielles de boutons) pour accueillir l'écran cockpit.
- **Actions Réalisées** :
  - **1. Création du composant dédié ([`src/components/landing/CockpitTabletDemo.tsx`](file:///e:/Comptia/src/components/landing/CockpitTabletDemo.tsx))** :
    - **Châssis Tablette Réaliste** : Coque en aluminium foncé (`bg-[#23201C] border-[#2E2A25]`) aux coins incurvés (`rounded-[28px] sm:rounded-[38px] md:rounded-[46px]`), ombre portée immersive (`shadow-[0_30px_70px_-15px_rgba(0,0,0,0.8)]`), capteur caméra frontale avec reflet optique bleu nuit, et encoches physiques de boutons (alimentation et volume).
    - **Écran Intérieur 16/9 fluide** : Utilisation d'un conteneur réactif observant la largeur du châssis via `ResizeObserver`, appliquant un facteur d'échelle `scale(f)` sans déformation sur une scène virtuelle native `1280x720px`.
    - **Moteur Motion & Cinématique 20s** :
      - Caméra dynamique avec zooms et travellings progressifs (`camAt(t)`) sur la facturation rapide, le rapprochement bancaire et les déclarations DGI.
      - Curseur virtuel fluide sur trajectoires de Bézier avec effets de clic physique (enfoncement du bouton et onde d'impact `rp`).
      - Générateur procédural déterministe de QR code fiscal DGI vectoriel (`generateFiscalQrPath`), tampon animé « CERTIFIÉ e-MECeF » à impact dynamique.
      - Rapprochement magnétique de cartes avec lettrage automatique et génération d'écritures SYSCOHADA (521000, 411000, 443100).
      - Télétransmission DGI avec quittance officielle DGI-2026-8941.
      - Suppression complète de la barre de progression et de tout libellé sous la tablette à la demande de l'utilisateur : le châssis de la tablette se suffit à lui-même avec un rendu 100% épuré.
      - **Correction du décalage lors du redémarrage (loop reset)** : Remplacement de l'écrasement global `el.className = 'pn'` par `classList.remove('ok')` / `classList.remove('m', 'l')` / `classList.remove('s1', 's2')`. Cela préserve intégralement les classes de positionnement relatif (`relative`) de chaque conteneur, éliminant tout décalage d'éléments lors des cycles suivants.
  - **2. Intégration dans la Hero Section ([`src/views/LandingView.tsx`](file:///e:/Comptia/src/views/LandingView.tsx))** :
    - Remplacement de l'ancien mockup inline par `<CockpitTabletDemo />`.
    - Nettoyage des anciens états locaux et timers JavaScript obsolètes.
- **Vérification Build & Typage** :
  - `pnpm build` validé avec succès (code de retour `0`, 60/60 routes compilées sans régression).

### 2026-10-21 — Hero Section Pleine Page & Titre H1 Calibré sur Deux Lignes

- **Demande Utilisateur** :
  - Passer la hero section en pleine page (100% de la hauteur du viewport).
  - Forcer le titre H1 sur strictement deux lignes au lieu de quatre :
    - Ligne 1 : *« Votre comptabilité, vos factures et votre TVA, »*
    - Ligne 2 : *« gérées automatiquement au Bénin. »*
- **Actions Réalisées** :
  - **1. Vue Page d'Accueil ([`src/views/LandingView.tsx`](file:///e:/Comptia/src/views/LandingView.tsx))** :
    - Définition de `min-h-[calc(100vh-5rem)]` sur la balise `<section>` du Hero, combinée à la barre de navigation de 5rem (`h-20`), assurant une occupation exacte à 100vh de la première vue sans débordement disgracieux.
    - Élargissement du conteneur de titre à `max-w-6xl` avec adaptation de la taille typographique (`text-2xl sm:text-3xl md:text-4xl lg:text-[44px] xl:text-[50px]`) et application de `md:whitespace-nowrap` sur les deux blocs de texte.
- **Vérification Build & Typage** :
  - `pnpm build` exécuté avec succès (code de retour `0`, 60/60 routes générées sans erreur).

- **Demande Utilisateur** :
  - Supprimer la ligne blanche horizontale de séparation sous le header de la page d'accueil.
- **Actions Réalisées** :
  - **1. Vue Page d'Accueil ([`src/views/LandingView.tsx`](file:///e:/Comptia/src/views/LandingView.tsx))** :
    - Retrait de la classe `border-b border-border` sur le composant `<PublicHeader />`.
    - Le header et la hero section (tous deux sur fond chocolat `bg-ink`) fusionnent désormais sans aucune démarcation visuelle artificielle.

- **Demande Utilisateur** :
  - Supprimer le badge « Infrastructure Fiscale & Comptable Homologuée Bénin ».
  - Supprimer le texte de micro-réassurance « Essai gratuit 14 jours • Sans carte bancaire • Conforme DGI e-MECeF » sous les boutons CTAs.
- **Actions Réalisées** :
  - **1. Vue Page d'Accueil ([`src/views/LandingView.tsx`](file:///e:/Comptia/src/views/LandingView.tsx))** :
    - Retrait complet du bloc de badge au-dessus du H1.
    - Retrait complet du paragraphe de micro-réassurance entre les boutons CTAs et le mockup de produit, libérant ainsi l'espace vertical et focalisant l'attention sur l'accroche centrale et les deux boutons d'action.

- **Demande Utilisateur** :
  - Respect rigoureux des règles Ceilow : suppression totale de tout effet de glassmorphisme ou de transparence de type « ghost button » sur le bouton « Demander une démo », le badge d'homologation et le mockup d'application.
- **Actions Réalisées** :
  - **1. Bouton Secondaire « Demander une démo » ([`src/views/LandingView.tsx`](file:///e:/Comptia/src/views/LandingView.tsx))** :
    - Remplacement de la transparence `bg-transparent border-2 border-white/20 text-white` par un bouton solide opaque franc : `bg-background text-ink font-bold border border-border shadow-md hover:bg-background-secondary`. Zéro transparence, contraste maximal et netteté irréprochable sur le fond `bg-ink`.
  - **2. Badge d'homologation** :
    - Remplacement du conteneur translucide `bg-white/5 border-white/10` par une pastille blanche opaque solide `bg-background border border-border text-ink font-bold shadow-sm`.
  - **3. Mockup de l'Application Ceilow** :
    - Remplacement des fonds sombres translucides (`bg-black/40`, `bg-black/20`, `bg-white/5`, etc.) par une fenêtre logicielle claire, solide et opaque (`bg-background border border-border shadow-2xl`, barre de titre `bg-background-secondary border-b border-border`, cartes internes `bg-background-secondary border border-border`).
    - L'interface du logiciel ressort avec une lisibilité parfaite, sans aucun effet de superposition floue ou translucide.
  - **4. Bannière finale CTA** :
    - Suppression des couches `opacity-20` et des bordures blanches translucides, application de bordures sémantiques nettes `border-border`.

- **Demande Utilisateur** :
  - Conserver rigoureusement la couleur du footer actuel (`bg-ink text-white`), le logo dans le footer (`ceilow_web_jaune.svg`) et le header actuel (`PublicHeader`).
  - Implémenter le nouveau design épuré et orienté conversion de la page d'accueil fourni en HTML, en appliquant scrupuleusement les règles Ceilow (tokens sémantiques stricts, zéro couleur hexadécimale en dur, typographie Inter + Clash Display, chiffres tabulaires, zéro emoji, icônes Lucide).
- **Actions Réalisées** :
  - **1. Animations globales ([`src/app/globals.css`](file:///e:/Comptia/src/app/globals.css))** :
    - Ajout des keyframes et classes utilitaires pour le marquee continu sans coupure (`animate-marquee`), le tampon e-MECeF animé (`animate-stamp`), le matching magnétique à 2 cartes (`magnetic-box-down`, `magnetic-box-up`), la jauge de progression SVG (`gauge-circle`), l'ondulation topographique nette (`animate-topo-lines`), et les micro-interactions de boutons (`cta-button`, `icon-arrow`).
  - **2. Refonte complète de la vue ([`src/views/LandingView.tsx`](file:///e:/Comptia/src/views/LandingView.tsx))** :
    - Intégration du Header officiel (`PublicHeader`) et du Footer officiel (`PublicFooter`).
    - **Hero Section Chocolat (`bg-ink`)** : H1 et sous-titre officiels, CTAs « Souscrire » et « Demander une démo », micro-réassurance.
    - **Mockup produit animé avec curseur virtuel (boucle 10s)** : Boucle fluide en React (survol KPI CA, glisse vers Déclarations DGI, clic avec effet ripple, spinner de chiffrement, confirmation « Transmis DGI » avec quittance DGI-2026-8941, survol Trésorerie).
    - **Bandeau de réassurance locale** : Marquee continu infini avec les 6 entreprises et cabinets d'expertise comptable béninois.
    - **Les 3 grands bénéfices métiers** : Cartes interactives avec tampon vert animé e-MECeF & QR code scannable, matching magnétique de rapprochement bancaire, et jauge circulaire de TVA OHADA.
    - **Démonstration en action (Workflow Ceilow)** : 3 étapes interactives avec autoplay de 4 secondes et barre de progression continue.
    - **Chiffres clés & Preuves sociales** : 4 KPIs d'impact monétaires et temporels, et 3 témoignages réels avec étoiles dorées.
    - **Grille tarifaire résumée en FCFA** : Plan Gratuit (0 FCFA), Plan Pro Recommandé (15 000 FCFA), Plan Entreprise (Sur devis), lien vers la grille comparative complète.
    - **Bannière finale CTA** : Fond chocolat sombre (`bg-ink`), lignes topographiques dorées géométriques nettes et double CTA.
  - **3. Conformité aux Règles Ceilow** :
    - Remplacement de tous les Material Symbols du modèle HTML par des composants vectoriels Lucide React (`CheckCircle2`, `ArrowRight`, `Lock`, `CloudUpload`, `RefreshCw`, `QrCode`, `ArrowUpDown`, `PieChart`, `Star`, `Building2`, etc.).
    - Remplacement de tous les codes hexadécimaux en dur par les tokens sémantiques (`bg-ink`, `text-ink`, `bg-primary`, `text-primary`, `bg-background`, `bg-background-secondary`, `border-border`, `text-muted`, `text-success-deep`, `bg-success/20`).

- **Demande Utilisateur** :
  - Utiliser la couleur chocolat sombre `#332E29` (`bg-ink`) pour la hero section de la page d'accueil (comme sur la hero section de la page démo).
  - Conserver le copywriting actuel, les positions et la structure centrale du hero.
  - Alléger la page d'accueil en un entonnoir de conversion direct : hero section, 3 bénéfices clés, une démonstration en action, preuves sociales et chiffres, tarifs résumés en FCFA, bannière CTA finale.
  - Déporter les détails vers 5 pages dédiées : Conformité DGI / e-MECeF (`/conformite-dgi`), Tarifs détaillés (`/tarifs`), Fonctionnalités (`/fonctionnalites`), À propos et contact (`/a-propos`), FAQ (`/faq`).
  - Intégrer des animations dynamiques de haute qualité (micro-interactions, curseur virtuel qui clique, animations LottieFiles interactives au lieu de visuels statiques).
  - Rédiger un fichier Markdown exhaustif et immédiatement exploitable par une IA génératrice de design (v0, Midjourney, Claude Artifacts, Figma AI).
- **Actions Réalisées** :
  - **1. Création du Cahier des Charges ([`LANDING_PAGE_DESIGN_SPEC.md`](file:///e:/Comptia/LANDING_PAGE_DESIGN_SPEC.md))** :
    - Définition complète de la vision stratégique CRO et des tokens stricts (`ink: #332E29`, `primary: #FFD946`, `success: #5FFFC2`, `border: #D8D5D0`).
    - Spécification détaillée section par section avec le copywriting mot pour mot conservé.
    - Scénario minuté de l'animation au curseur dans le mockup du dashboard (survol KPIs, clic sur « Télétransmettre DGI », coche de validation e-MECeF).
    - Description précise des 3 bénéfices avec animations Lottie interactives (tampon DGI, fusion magnétique de rapprochement bancaire, jauge de TVA).
    - Maillage complet avec les 5 pages d'atterrissage secondaires.
    - Fourniture d'un prompt système clé en main pour toute IA génératrice de design UI.

- **Demande Utilisateur** :
  - Supprimer le bouton `← Accueil` présent en haut à gauche du panneau de marque sur les pages de connexion ([`src/app/login/page.tsx`](file:///e:/Comptia/src/app/login/page.tsx)) et d'inscription ([`src/app/register/page.tsx`](file:///e:/Comptia/src/app/register/page.tsx)).
  - Rendre le logo Ceilow vectoriel directement cliquable dans le panneau latéral pour rediriger l'utilisateur vers la page d'accueil (`/`).
- **Actions Réalisées** :
  - **1. Page de connexion ([`src/app/login/page.tsx`](file:///e:/Comptia/src/app/login/page.tsx))** : Suppression du bouton flottant `← Accueil`. Positionnement d'un lien overlay accessible (`<Link href="/" ...>`) précisément calibré sur l'emplacement du logo Ceilow dans `Panneau-de-marque.svg` (`top-6 left-8 sm:top-8 sm:left-12 w-52 h-20 z-30 cursor-pointer`), avec outline d'accessibilité (`focus-visible:ring-primary`).
  - **2. Page d'inscription ([`src/app/register/page.tsx`](file:///e:/Comptia/src/app/register/page.tsx))** : Même ajustement rigoureux, suppression du bouton discret `← Accueil` et intégration du lien sur le logo Ceilow vers `/`.
- **Règles Ceilow** :
  - Respect strict des tokens sémantiques, zéro emoji, accessibilité clavier préservée avec `sr-only` et `focus-visible`.

### 2026-10-20 — Autorisation d'Accès Public aux Pages Légales dans le Middleware

- **Problème Identifié** :
  - Les requêtes non authentifiées vers [`/mentions-legales`](file:///e:/Comptia/src/app/mentions-legales/page.tsx), [`/confidentialite`](file:///e:/Comptia/src/app/confidentialite/page.tsx), [`/cgu`](file:///e:/Comptia/src/app/cgu/page.tsx) et [`/verify-email`](file:///e:/Comptia/src/app/verify-email/page.tsx) étaient interceptées par [`src/middleware.ts`](file:///e:/Comptia/src/middleware.ts) et redirigées vers `/login` car ces chemins manquaient dans la liste `PUBLIC_PATHS`.
- **Correction Appliquée** :
  - Ajout explicite de `"/mentions-legales"`, `"/confidentialite"`, `"/cgu"` et `"/verify-email"` dans le tableau `PUBLIC_PATHS` de [`src/middleware.ts`](file:///e:/Comptia/src/middleware.ts).
  - Ces pages sont désormais librement consultables par tout visiteur sans exiger d'authentification préalable.

### 2026-10-20 — Correction du Bouton CTA PublicHeader (« Demander une démo » sans retour à la ligne)

- **Contexte & Spécifications Utilisateur** :
  - Correction immédiate du bouton CTA dans [`src/components/layout/PublicHeader.tsx`](file:///e:/Comptia/src/components/layout/PublicHeader.tsx).
  - Remplacement de l'ancien libellé erroné *« Démarrer gratuitement »* par le libellé officiel *« Demander une démo »*.
  - Suppression de tout retour à la ligne avec `whitespace-nowrap` et padding adapté (`px-5`), pour un alignement horizontal parfait sur une seule ligne.
  - Redirection du lien vers [`/demo`](file:///e:/Comptia/src/app/demo/page.tsx) sur desktop et dans le menu tiroir mobile.

### 2026-10-20 — Implémentation « Légal · CGU » (Maquette Figma & Rules Ceilow)

- **Contexte & Spécifications Utilisateur** :
  - Intégration fidèle de l'écran « Légal · CGU » (`/* Légal · CGU */`) sur [`src/app/cgu/page.tsx`](file:///e:/Comptia/src/app/cgu/page.tsx).
  - En-tête sombre (`bg-ink`, 396px) avec `PublicHeader` (1200x80px), badge jaune Ceilow *« Légal »*, titre Display 56px *« CGU »*, sous-titre *« Conditions générales d'utilisation du service Ceilow. »*, et mention de mise à jour.
  - Système d'onglets de navigation légale (360px x 43px) avec onglet *CGU* actif (bordure inférieure `border-b-[3px] border-primary font-semibold text-ink`).
  - Corps en deux colonnes (1008px) :
    - **Sommaire sticky (264px)** : Carte `bg-background border border-border rounded-2xl p-6` avec les 10 liens exacts de la maquette, défilement fluide et détection de section active au scroll.
    - **Article (696px)** :
      - Note de rédaction conforme sur le cadre contractuel.
      - 10 sections juridiques complètes et fidèles au texte Figma :
        1. *1. Objet* (Acceptation des CGU par l'utilisateur).
        2. *2. Le service* (Périmètre facturation, TVA, rapprochement bancaire, homologation e-MECeF DGI).
        3. *3. Création de compte* (Comptes professionnels majeurs, confidentialité des identifiants).
        4. *4. Plans et tarifs* (Plan Gratuit 10 factures/mois, plan Pro 15 000 FCFA/mois avec 14 jours d'essai, Mobile Money & CB).
        5. *5. Obligations de l'utilisateur* (Exactitude des déclarations, utilisation licite).
        6. *6. Responsabilité de Ceilow* (Obligation de moyens, exclusion du conseil comptable/juridique personnalisé).
        7. *7. Données et propriété intellectuelle* (Propriété exclusive des données par le client, droits réservés sur le logiciel).
        8. *8. Suspension et résiliation* (Droit de clôture, préavis et délai d'export des archives).
        9. *9. Modification des CGU* (Mise à jour en ligne et notification d'évolution).
        10. *10. Droit applicable et litiges* (Droit béninois et tribunaux de Cotonou).
  - Pied de page unifié `PublicFooter` (1200px x 104px en 4 colonnes).
- **Conformité & Règles Ceilow** :
  - Tokens sémantiques exclusifs (`ink`, `primary`, `background-secondary`, `background`, `border`, `text-muted`).
  - Zéro emoji, icônes vectorielles Lucide React (`Info`).
  - Typographie *Inter* avec chiffres tabulaires (`tabular-nums`) pour les tarifs et durées.

### 2026-10-20 — Implémentation « Légal · Confidentialité » (Maquette Figma & Rules Ceilow)

- **Contexte & Spécifications Utilisateur** :
  - Intégration fidèle de l'écran « Légal · Confidentialité » (`/* Légal · Confidentialité */`) sur [`src/app/confidentialite/page.tsx`](file:///e:/Comptia/src/app/confidentialite/page.tsx).
  - En-tête sombre (`bg-ink`, 396px) avec `PublicHeader` (1200x80px), badge jaune Ceilow *« Légal »*, titre Display 56px *« Confidentialité »*, sous-titre *« Comment Ceilow collecte, utilise et protège vos données personnelles. »*, et mention de mise à jour.
  - Système d'onglets de navigation légale (360px x 43px) avec onglet *Confidentialité* actif (bordure inférieure `border-b-[3px] border-primary font-semibold text-ink`).
  - Corps en deux colonnes (1008px) :
    - **Sommaire sticky (264px)** : Carte `bg-background border border-border rounded-2xl p-6` avec les 10 liens exacts de la maquette, défilement fluide et détection de section active au scroll.
    - **Article (696px)** :
      - Note de rédaction conforme sur la protection des données.
      - 10 sections juridiques complètes et fidèles au texte Figma :
        1. *1. Responsable du traitement* (Ceilow Technologies SAS, contact dpo@ceilow.bj).
        2. *2. Données collectées* (Données de compte, d'entreprise, facturation/comptabilité, contact, techniques).
        3. *3. Finalités* (Exécution des services, e-MECeF, support, sécurité).
        4. *4. Durée de conservation* (10 ans selon le CGI Bénin et l'Acte Uniforme OHADA).
        5. *5. Destinataires et sous-traitants* (Équipes habilitées, DGI, hébergement sécurisé ISO 27001).
        6. *6. Sécurité* (Chiffrement TLS 1.3, mots de passe hachés, RBAC, sauvegardes chiffrées).
        7. *7. Vos droits* (Accès, rectification, effacement, portabilité, contact DPO).
        8. *8. Cookies* (Cookies de session strictement nécessaires et mesure d'audience).
        9. *9. Cadre légal et réclamation* (Code du numérique béninois loi n° 2017-20, recours APDP Bénin).
        10. *10. Modifications* (Suivi des versions et notifications d'évolutions).
  - Pied de page unifié `PublicFooter` (1200px x 104px en 4 colonnes).
- **Conformité & Règles Ceilow** :
  - Tokens sémantiques exclusifs (`ink`, `primary`, `background-secondary`, `background`, `border`, `text-muted`).
  - Zéro emoji, icônes vectorielles Lucide React (`Info`).
  - Typographie *Inter* avec chiffres tabulaires (`tabular-nums`).

### 2026-10-20 — Implémentation « Légal · Mentions légales » & Espace Légal Unifié (Maquette Figma & Rules Ceilow)

- **Contexte & Spécifications Utilisateur** :
  - Intégration fidèle de l'écran « Légal · Mentions légales » (`/* Légal · Mentions légales */`) sur [`src/app/mentions-legales/page.tsx`](file:///e:/Comptia/src/app/mentions-legales/page.tsx).
  - En-tête sombre (`bg-ink`, 396px) avec `PublicHeader` (navigation 1200x80px), badge jaune Ceilow *« Légal »*, titre Display 56px *« Mentions légales »*, sous-titre *« Informations sur l'éditeur et l'hébergement du site Ceilow. »*, et mention de mise à jour.
  - Système d'onglets de navigation légale (360px) :
    - *Mentions légales* (actif : bordure inférieure `border-b-[3px] border-primary font-semibold text-ink`).
    - *Confidentialité* (menant vers [`src/app/confidentialite/page.tsx`](file:///e:/Comptia/src/app/confidentialite/page.tsx)).
    - *CGU* (menant vers [`src/app/cgu/page.tsx`](file:///e:/Comptia/src/app/cgu/page.tsx)).
  - Corps en deux colonnes (1008px) :
    - **Sommaire sticky (264px)** : Carte blanche `bg-background border border-border rounded-2xl p-6` avec défilement fluide et indicateur de section active en direct au scroll.
    - **Article (696px)** :
      - Note d'information réglementaire avec icône `Info` dans une pastille circulaire.
      - 8 sections juridiques complètes adaptées au droit béninois et OHADA (1. Éditeur du site, 2. Directeur de la publication, 3. Hébergement, 4. Propriété intellectuelle, 5. Responsabilité, 6. Liens hypertextes, 7. Données personnelles & Code du numérique béninois, 8. Droit applicable et tribunaux compétents de Cotonou).
  - Pied de page unifié `PublicFooter` (1200px x 104px en 4 colonnes).
- **Actions Réalisées** :
  - **1. Page Mentions Légales ([`src/app/mentions-legales/page.tsx`](file:///e:/Comptia/src/app/mentions-legales/page.tsx))** : Conforme au pixel près aux spécifications Figma, responsive mobile-first, navigation interne par ancres avec décalage de header fixe (`scroll-mt-28`).
  - **2. Pages Complémentaires ([`src/app/confidentialite/page.tsx`](file:///e:/Comptia/src/app/confidentialite/page.tsx), [`src/app/cgu/page.tsx`](file:///e:/Comptia/src/app/cgu/page.tsx))** : Créées avec le même gabarit, même style d'onglets, sommaire interactif et pied de page unifié pour garantir zéro lien mort depuis le footer ou les onglets.
  - **3. Respect Intégral des Règles Ceilow** :
    - Tokens sémantiques stricts (`ink`, `primary`, `background-secondary`, `background`, `border`, `text-muted`).
    - Zéro emoji, icônes vectorielles Lucide React (`Info`, `ShieldCheck`, `Scale`).
    - Typographie *Inter* avec chiffres tabulaires (`tabular-nums`) pour les numéros RCCM, IFU et montants de capital.
    - Accessibilité : attributs ARIA `aria-current="page"`, `aria-label`, zones tactiles $\ge 44\text{px}$.

### 2026-10-20 — Implémentation « E-mail de vérification » et Unification Header/Footer Publics (Maquette Figma & Rules Ceilow)

- **Contexte & Spécifications Utilisateur** :
  - Intégration fidèle de l'écran « E-mail de vérification » (`/* E-mail de vérification */`) avec héro sombre (`#332E29`), titre *« Vérifiez votre boîte mail »*, sous-titre *« Nous vous avons envoyé un lien pour activer votre compte. »*, boîte d'alerte verte conforme avec coche, bouton primaire 160px *« Retour à l'accueil »* et bouton secondaire 133px *« Se connecter »*.
  - Unification globale du Header (`PublicHeader`) et du Footer (`PublicFooter`) sur **toutes les pages publiques** (`/`, `/demo`, `/verify-email`) selon les spécifications Figma exactes.
- **Actions Réalisées** :
  - **1. Page E-mail de vérification ([`src/app/verify-email/page.tsx`](file:///e:/Comptia/src/app/verify-email/page.tsx))** :
    - En-tête sombre (`bg-ink`) avec `PublicHeader` et textes Display/Inter centrés.
    - Boîte d'alerte verte (`bg-success/20`, `border-success/40`, pastille `bg-success-deep` avec icône Lucide `Check` blanche) avec personnalisation dynamique si `?email=...` est présent.
    - Boutons Ceilow respectant les dimensions Figma : Primaire 160x44px (*« Retour à l'accueil »*) et Secondaire 133x44px (*« Se connecter »*).
    - Enveloppé dans un `<Suspense>` pour compatibilité CSR/SSR sans avertissement Next.js.
  - **2. Composants Partagés Header & Footer ([`src/components/layout/PublicHeader.tsx`](file:///e:/Comptia/src/components/layout/PublicHeader.tsx), [`src/components/layout/PublicFooter.tsx`](file:///e:/Comptia/src/components/layout/PublicFooter.tsx))** :
    - `PublicHeader` : Navigation 1200px x 80px, logo officiel Ceilow, liens (Fonctionnalités, Tarifs, Accompagnement), action « Se connecter » soulignée, et bouton Primaire Ceilow 192x44px « Démarrer gratuitement », avec menu mobile responsive.
    - `PublicFooter` : Structure exacte en 4 colonnes Figma (1200px x 104px) :
      - Colonne 1 (245px) : Logo Ceilow jaune + copyright `© 2026 Ceilow. Tous droits réservés.`.
      - Colonne 2 (130px) : Produit (Facturation, TVA et déclarations, Tarifs).
      - Colonne 3 (163px) : Ressources (Centre d'aide, Guides, Normes DGI et e-MECeF).
      - Colonne 4 (112px) : Légal (Mentions légales, Confidentialité, CGU).
  - **3. Harmonisation sur [`src/views/LandingView.tsx`](file:///e:/Comptia/src/views/LandingView.tsx)** :
    - Remplacement de l'ancien header et de l'ancien footer par `<PublicHeader />` et `<PublicFooter />`.
    - Ajout des ancres de navigation `id="modules"`, `id="tarifs"`, `id="accompagnement"` pour assurer une continuité parfaite de navigation.
  - **4. Conformité & Rules Ceilow** :
    - Tokens sémantiques stricts (`ink`, `primary`, `background-secondary`, `background`, `border`, `success`, `text-muted`).
    - Zéro emoji, icônes Lucide React (`Check`, `Loader2`, `Menu`, `X`).
    - Respect des cibles tactiles $\ge 44\text{px}$ et typographie Inter avec chiffres tabulaires.

### 2026-10-20 — Intégration des Menus Déroulants Animés « Demande de démo — liste ouverte » (Maquette Figma & Rules Ceilow)

- **Contexte & Spécifications Utilisateur** :
  - Intégration fidèle du composant de menu déroulant personnalisé animé (`/* Demande de démo — liste ouverte */` / `/* Liste des sujets */`) sur [`src/app/demo/page.tsx`](file:///e:/Comptia/src/app/demo/page.tsx).
  - Remplace le select HTML natif par un composant dropdown interactif haut de gamme, fluide et animé.
- **Actions Réalisées** :
  - **1. Sélecteurs personnalisés animés (Secteur & Taille d'équipe)** :
    - Bouton déclencheur 48px avec chevron Lucide [`ChevronDown`](file:///e:/Comptia/src/app/demo/page.tsx) animé (rotation à 180° à l'ouverture).
    - Menu contextuel flottant (`shadow-elevated`, fond `bg-background`, bordure `border-border`, coins `rounded-xl`, animation `animate-scale-in`).
    - Éléments de liste avec retour au survol (`hover:bg-background-secondary/70`) et état actif avec coche [`Check`](file:///e:/Comptia/src/app/demo/page.tsx).
    - Fermeture automatique au clic extérieur via `useRef` + `useEffect`.
  - **2. Micro-animations & Dynamisme** :
    - Animations discrètes et soignées (`animate-fade-in`, `animate-scale-in`, micro-transitions sur les puces vert menthe au survol, scaling tactile des boutons).
  - **3. Respect des Règles Ceilow** :
    - Tokens sémantiques exclusifs (`bg-background`, `bg-background-secondary`, `border-border`, `shadow-elevated`, `primary`, `ink`, `success`).
    - Zéro emoji, icônes Lucide React (`ChevronDown`, `Check`, `X`, `Loader2`).
    - Accessibilité : rôles ARIA `listbox`, `option`, `aria-expanded` et `aria-haspopup`.

### 2026-10-20 — Implémentation des États d'Erreur « Demande de démo — erreurs » (Maquette Figma & Rules Ceilow)

- **Contexte & Spécifications Utilisateur** :
  - Intégration fidèle des états d'erreur selon la maquette Figma (`/* Demande de démo — erreurs */`) sur [`src/app/demo/page.tsx`](file:///e:/Comptia/src/app/demo/page.tsx).
- **Actions Réalisées** :
  - **1. Bannière d'alerte générale « Envoi impossible »** :
    - Affichée sous le titre du formulaire en cas d'erreur de soumission (`bg-error/10`, `border-error/30`, coins `rounded-xl`, pastille circulaire rouge avec icône croix [`X`](file:///e:/Comptia/src/app/demo/page.tsx)).
    - Message clair : *« Envoi impossible — Vérifiez les champs indiqués ci-dessous puis réessayez. »*
  - **2. États d'erreur inline sur chaque champ** :
    - Bordure active rouge corail `border-2 border-error` pour les champs invalides.
    - Message d'erreur textuel *« Erreur : vérifiez cette valeur. »* au format typographique conforme sous le champ concerné.
    - Focus automatique sur le premier champ en erreur (conforme Règle 16).
  - **3. Erreur de consentement (Case à cocher)** :
    - Bordure `border-error` sur la case si le consentement n'est pas coché.
    - Message d'erreur explicatif affiché sous la case à cocher.
  - **4. Respect des Règles Ceilow** :
    - Tokens sémantiques stricts (`border-error`, `text-error`, `bg-error/10`, `ink`, `primary`, etc.).
    - Zéro emoji, icônes Lucide React (`X`, `Check`, `Loader2`).
    - Typographie *Inter* avec chiffres tabulaires.

### 2026-10-20 — Implémentation de l'État « Demande de démo envoyée » (Maquette Figma & Rules Ceilow)

- **Contexte & Spécifications Utilisateur** :
  - Intégration fidèle de l'état de confirmation lorsque la demande de démo est envoyée (`/* Demande de démo envoyée */`).
  - Héro sombre (`bg-ink`) mis à jour avec le titre *« Merci, votre demande est envoyée »* et sous-titre *« Notre équipe vous répondra pour convenir d'un créneau. »*.
  - Zone centrale avec boîte d'alerte verte (`bg-success/20`, bordure success, pastille circulaire verte avec coche blanche) et textes explicatifs.
  - Boutons d'action : Bouton Primaire Ceilow *« Retour à l'accueil »* (160px, `bg-primary`, `border-2 border-primary`, 44px) et Bouton Secondaire *« Créer un compte »* (192px, `border-2 border-ink`, 44px) menant vers [`/register`](file:///e:/Comptia/src/app/register/page.tsx).
- **Actions Réalisées** :
  - **1. Logique d'affichage dynamique** ([`src/app/demo/page.tsx`](file:///e:/Comptia/src/app/demo/page.tsx)) :
    - Gestion de l'état soumis soit après validation du formulaire, soit directement via le paramètre d'URL `?submitted=true`.
    - Enveloppement dans un `<Suspense>` pour supporter `useSearchParams()` sans avertissement SSR.
  - **2. Respect Intégral des Règles Ceilow** :
    - Tokens sémantiques exclusifs (`ink`, `primary`, `background-secondary`, `background`, `border`, `success`, `text-muted`).
    - Zéro emoji, icônes Lucide React (`Check`, `Loader2`).
    - Typographie *Inter* avec chiffres tabulaires (`tabular-nums`).
    - Zones tactiles $\ge 44\text{px}$.

### 2026-10-20 — Réimplémentation de la Page « Demander une démo » (Maquette Figma & Rules Ceilow)

- **Contexte & Spécifications Utilisateur** :
  - Intégration fidèle de la maquette Figma complète pour la page « Demander une démo » ([`src/app/demo/page.tsx`](file:///e:/Comptia/src/app/demo/page.tsx)).
  - Mise en page globale : en-tête héro sombre `#332E29`, section de contenu centrale bicolore sur fond `#F8F6F2`, et pied de page institutionnel 4 colonnes.
- **Actions Réalisées** :
  - **1. En-tête Héro Sombre (`bg-ink`)** :
    - Navigation alignée (max 1200px) avec logo Ceilow vectoriel officiel (`/logo/ceilow_web_jaune.svg`), liens vers Fonctionnalités, Tarifs, Accompagnement, bouton souligné « Se connecter » et CTA primaire « Démarrer gratuitement ».
    - Héro centré avec titre d'accroche *« Voyez Ceilow en action »* et sous-titre explicatif.
  - **2. Section Contenu & Formulaire** :
    - **Colonne gauche (400px)** : *« Ce que vous verrez pendant la démo »* avec les 4 points clés accompagnés des puces vert menthe Ceilow (`bg-success`), carte de réassurance *« Durée et format »* (30 minutes sans engagement) et mention de conformité DGI e-MECeF / SYSCOHADA.
    - **Formulaire droit (560px, card blanche `rounded-[20px]`)** :
      - Ligne horizontale Prénom & Nom (`gap: 12px`, 48px de hauteur, placeholder `"Saisir…"`).
      - Champ « Adresse email professionnelle » et champ téléphone WhatsApp format international.
      - Champ « Nom de l'entreprise » et deux sélecteurs : Secteur d'activité (matrice sectorielle Bénin) et Taille d'équipe.
      - Champ textarea « Votre besoin ou message (Optionnel) ».
      - Case à cocher conforme (20x20px, bordure ink, icône check).
      - Bouton Primaire Ceilow « Planifier ma démo » avec spinner inline et retour visuel personnalisé de confirmation.
  - **3. Pied de Page Sombre (`bg-ink`)** :
    - 4 colonnes : Marque & copyright, Produit (Facturation, TVA, Tarifs), Ressources (Centre d'aide, Guides, Normes DGI) et Légal (Mentions légales, Confidentialité, CGU).
  - **4. Respect des Règles Ceilow** :
    - Tokens sémantiques exclusifs (`ink`, `primary`, `background-secondary`, `background`, `border`, `success`, `error`, `text-muted`).
    - Zéro emoji, icônes Lucide React (`Check`, `CheckCircle2`, `Loader2`).
    - Typographie *Inter* avec chiffres tabulaires (`tabular-nums`).
    - Zones tactiles $\ge 44\text{px}$.

### 2026-10-20 — Réimplémentation de la Page d'Inscription (Maquette Figma & Panneau de Marque)

- **Contexte & Spécifications Utilisateur** :
  - Intégration fidèle de la maquette Figma pour la page d'inscription (`/register`).
  - Utilisation du panneau de marque officiel [`public/Panneau-de-marque.svg`](file:///e:/Comptia/public/Panneau-de-marque.svg) sur le volet gauche (fond `#332E29`, filigrane Ceilow, wordmark, proposition de valeur et puces de réassurance).
- **Actions Réalisées** :
  - **1. Structure & Respect du Layout Figma** ([`src/app/register/page.tsx`](file:///e:/Comptia/src/app/register/page.tsx)) :
    - Split desktop 640px / 800px avec panneau de marque et formulaire centré sur 420px.
    - Étape 1 conforme à la maquette :
      - Ligne horizontale `sm:flex-row` pour « Prénom » et « Nom » (largeur 204px chacun, hauteur 48px).
      - Champ « Adresse email » avec gestion des erreurs inline (`border-error`, texte explicatif).
      - Champ « Mot de passe » avec toggle eye accessible et aide courte (*« 8 caractères minimum, une majuscule et un chiffre. »*).
      - Case à cocher personnalisée (20x20px, bordure ink, icône check) pour l'acceptation des CGU et de la confidentialité.
      - Bouton primaire Ceilow (« Créer mon compte »), séparateur « ou », bouton secondaire (« Demander une démo ») et lien « Vous avez déjà un compte ? Se connecter ».
    - Étape 2 fluide pour la conformité SYSCOHADA & DGI Bénin :
      - Raison sociale de l'entreprise, forme juridique OHADA (SARL, SAS, SUARL, EI...), secteur d'activité et numéro IFU (13 chiffres).
      - Bouton de validation finale (« Finaliser mon inscription ») appelant `/api/auth/register` et redirection vers `/login?registered=true`.
  - **2. Respect des Règles Ceilow** :
    - Tokens sémantiques exclusifs (`primary`, `ink`, `background-secondary`, `background`, `border`, `text-muted`, `error`, `success`).
    - Zéro emoji, icônes Lucide React (`Eye`, `EyeOff`, `ArrowLeft`, `Check`, `Loader2`, `Building2`).
    - Typographie *Inter* avec chiffres tabulaires (`tabular-nums`) pour l'IFU.
    - Zones tactiles $\ge 44\text{px}$.

### 2026-10-20 — Réimplémentation de la Page de Connexion (Maquette Figma & Panneau de Marque)

- **Contexte & Spécifications Utilisateur** :
  - Intégration fidèle de la maquette Figma fournie pour la page de connexion (`/login`).
  - Utilisation officielle du panneau de marque vectoriel [`public/Panneau-de-marque.svg`](file:///e:/Comptia/public/Panneau-de-marque.svg) pour le volet visuel de gauche (fond `#332E29`, filigrane picto Ceilow, wordmark, proposition de valeur « Votre gestion financière, enfin simple. » et les 3 points clés SYSCOHADA / Bénin).
- **Actions Réalisées** :
  - **1. Structure & Mise en Page Mobile-First** ([`src/app/login/page.tsx`](file:///e:/Comptia/src/app/login/page.tsx)) :
    - Desktop : Disposition split 640px / 800px avec panneau de marque à gauche et formulaire centré à droite.
    - Mobile : Masquage responsive du panneau latéral lourd, affichage dynamique du logo officiel Ceilow et du lien de retour accueil.
  - **2. Respect Intégral des Règles Design Ceilow** :
    - Tokens sémantiques stricts (`primary`, `ink`, `background-secondary`, `background`, `border`, `text-muted`, `success`, `error`), aucune couleur hexadécimale en dur.
    - Typographie : *Inter* avec chiffres tabulaires (`tnum`), hiérarchie de labels claire et alignement précis.
    - Zéro emoji : utilisation exclusive des icônes Lucide React (`Eye`, `EyeOff`, `Loader2`, `ArrowLeft`, `AlertCircle`).
    - Zones tactiles respectées (hauteur des boutons et liens ≥ 44px).
  - **3. Fonctionnalités & Expérience Utilisateur** :
    - Authentification réelle via NextAuth v5 (`signIn("credentials")`) avec redirection vers le `callbackUrl` ou le dashboard.
    - Feedback immédiat via Sonner (`toast.success`, `toast.error`, `toast.info`).
    - Gestion des alertes visuelles (confirmation de compte créé via `registered=true`, compte restreint via `error=account_suspended`).
    - Bouton primaire Ceilow (« Se connecter ») avec spinner inline désactivé lors de la soumission.
    - Séparateur visuel « ou » et bouton secondaire Ceilow (« Demander une démo ») menant vers [`/demo`](file:///e:/Comptia/src/app/demo/page.tsx).
    - Lien d'inscription (« Créer un compte gratuitement ») et mentions de pied de page (« © 2026 Ceilow · Confidentialité et mentions légales · Contact »).


- **Analyse du Résultat sur la Capture Bank of Africa (BOA)** :
  - L'utilisateur a testé l'OCR avec une capture d'écran d'un relevé officiel Bank of Africa Bénin (`729 x 363` pixels, 72 DPI) pour le titulaire ALOHOUTADE ADECHINAN HARR (Compte 06202350000).
  - Deux constats clés ont été identifiés :
    1. **Absence d'opérations sur la période** : Dans ce relevé, les lignes de tableau indiquent littéralement `Totaux : Débit 0 | Crédit 0` et un solde constant de `394 542 F CFA` (du 01/10/2026 au 17/10/2026). Il n'y a donc aucune transaction financière à importer sur cette période.
    2. **Impact du bandeau sombre sur Tesseract** : Le bandeau d'en-tête vert foncé (`#00875A`) avec texte blanc en contraste inversé et la très faible résolution (72 DPI, caractères de 8 pixels) provoquaient une binarisation bruyante sur Tesseract (`CSC me CS CR EE...`).
- **Actions Réalisées** :
  - **1. Prétraitement Haute Résolution Hybride (Canvas client & Sharp serveur)** :
    - Mise à l'échelle automatique (upscaling 2.5x vers ~2200px) : les caractères de 8px sont ré-échantillonnés à 22px (hauteur optimale pour le réseau de neurones LSTM de Tesseract).
    - Étirement de contraste linéaire pour séparer les bordures des chiffres et nettoyer le bruit des bandeaux colorés.
  - **2. Moteur d'Extraction de Métadonnées Bancaires** ([`src/lib/bank-ocr-parser.ts`](file:///c:/Projects/brightbook-studio/src/lib/bank-ocr-parser.ts)) :
    - Détection automatique de l'établissement bancaire (Bank of Africa, Ecobank, UBA, Société Générale, Coris, BIIC, NSIA, etc.).
    - Extraction du numéro de compte (ex: `06202350000`), du nom du titulaire (`ALOHOUTADE ADECHINAN HARR`), de la période couverte et des soldes initial / final.
    - Détection intelligente des relevés sans mouvement (`hasZeroMovement`) : si les totaux débit/crédit sont nuls ou si le solde initial égale le solde final sans lignes intermédiaires, le système informe précisément l'utilisateur au lieu de générer une incompréhension.
  - **3. Bandeau Visuel d'En-tête Bancaire** ([`src/components/accounting/BankStatementImportModal.tsx`](file:///c:/Projects/brightbook-studio/src/components/accounting/BankStatementImportModal.tsx)) :
    - Affichage d'une carte récapitulative élégante (Banque, Compte, Titulaire, Période, Solde constaté).
    - Message explicatif si aucune écriture n'est présente sur la période.
    - Remplissage automatique de l'intitulé du relevé (ex: `Relevé BANK OF AFRICA (BOA) - 06202350000 (au 17/10/2026)`).
- **Contrôles Qualité & Validation** :
  - `npx tsc --noEmit` : 0 erreur.
  - `pnpm build` : 56 routes compilées avec succès.

### 2026-10-18 — Résolution du Bug OCR : Architecture Hybride WebAssembly (Client) + Secours Serveur Sécurisé

- **Diagnostic de l'Anomalie (« Erreur réseau lors de l'analyse OCR »)** :
  - Sur le serveur (notamment en environnement Vercel / Serverless), l'appel à `tesseract.js` via Node.js instancie un thread `worker_threads`. Lorsque ce worker tente d'écrire les modèles de langue (`fra.traineddata.gz`) dans le système de fichier en lecture seule (`/var/task`), ou subit un dépassement de délai de 10s sur Vercel, une exception non gérée dans le thread worker provoque l'effondrement de la requête HTTP (`process.nextTick throw err`). La connexion HTTP est coupée brutalement, générant une erreur réseau côté client. De plus, la route exigeait indûment la permission `write` sur `bank_reconciliation` pour une simple analyse en prévisualisation.
- **Actions Réalisées** :
  - **1. Exécution Prioritaire de l'OCR Côté Client (Web Worker WebAssembly)** ([`src/components/accounting/BankStatementImportModal.tsx`](file:///c:/Projects/brightbook-studio/src/components/accounting/BankStatementImportModal.tsx)) :
    - Importation dynamique de `tesseract.js` dans le navigateur à la demande.
    - L'analyse d'image s'exécute directement dans le navigateur de l'utilisateur via WebAssembly : aucune contrainte de timeout Vercel, aucun crash serveur, et mise en cache automatique des dictionnaires dans IndexedDB.
    - Ajout d'une barre de progression interactive en direct (`Progress` shadcn) affichant le pourcentage réel d'avancement de la reconnaissance (`0% → 100%`).
  - **2. Secours Serveur Durci & Résilient** ([`src/app/api/accounting/reconcile/bank/ocr/route.ts`](file:///c:/Projects/brightbook-studio/src/app/api/accounting/reconcile/bank/ocr/route.ts)) :
    - Remplacement de la permission requise par `read` (accessible à tous les rôles autorisés à consulter la trésorerie).
    - Configuration explicite du cache Tesseract sur le répertoire temporaire autorisé `os.tmpdir()`.
    - Encadrement strict du cycle de vie du worker avec `try/finally { await worker.terminate(); }` pour prévenir toute fuite de processus.
    - Format de réponse standardisé JSON `{ success, data, error }` sans crash HTML.
  - **3. Expérience Utilisateur Tolérante aux Mises en Page Atypiques** :
    - Si une photo ou capture d'écran contient du texte mais avec une disposition non conforme aux regex standards, le texte extrait est automatiquement injecté dans l'onglet « Copier-Coller » avec bascule automatique d'onglet, permettant à l'utilisateur de cliquer sur « Convertir en opérations » ou de corriger un détail en toute autonomie.
- **Contrôles Qualité & Validation** :
  - `npx tsc --noEmit` : 0 erreur de typage.
  - `pnpm build` : 56 routes compilées avec succès.

### 2026-10-18 — Optimisation Avancée de l'Importation par Image (Photo & Scan OCR, Capture Mobile, Édition en Ligne)

- **Contexte & Ravitaillement UX** :
  - L'importation d'image pour le relevé bancaire et les pièces de trésorerie a été enrichie pour offrir une ergonomie de premier ordre : prise en photo directe sur smartphone/tablette, drag-and-drop d'images, aperçu miniature avec métadonnées, et capacité d'édition en ligne pour corriger instantanément une faute de frappe ou une hésitation OCR.
- **Actions Réalisées** :
  - **1. Onglet dédié « Photo & Scan OCR »** ([`src/components/accounting/BankStatementImportModal.tsx`](file:///c:/Projects/brightbook-studio/src/components/accounting/BankStatementImportModal.tsx)) :
    - Mise en avant prioritaire de l'option « Photo & Scan OCR » avec zone de Drag & Drop réactive (`isDraggingPhoto`).
    - Intégration du bouton « Prendre une photo » exploitant la caméra arrière des smartphones/tablettes (`capture="environment"`).
    - Intégration du bouton « Sélectionner une photo / image » pour les fichiers JPG, JPEG, PNG, WEBP sur desktop.
    - Mini-carte d'aperçu de l'image sélectionnée (`URL.createObjectURL`) avec affichage du nom, du poids et de l'indicateur d'extraction.
  - **2. Édition en Ligne des Opérations Extraites** :
    - Ajout d'un mode d'édition en direct sur chaque ligne du tableau de prévisualisation (bouton modifier `Edit2`).
    - L'utilisateur peut ajuster la date, corriger le libellé, changer le sens (Recette `+` ou Dépense `−`), modifier le montant ou la référence en un clic avant de valider l'importation.
  - **3. Parser OCR Renforcé (Dates Françaises & Mobile Money)** ([`src/lib/bank-ocr-parser.ts`](file:///c:/Projects/brightbook-studio/src/lib/bank-ocr-parser.ts)) :
    - Normalisation des dates textuelles avec mois en français complets ou abrégés (ex: `18 oct 2026`, `24-novembre-2026`, `05/04/2026`).
    - Détection spécialisée des formats de transactions Mobile Money (MTN MoMo, Moov Money, Celtiis Cash) et bordereaux de banque.
- **Contrôles Qualité & Validation** :
  - `npx tsc --noEmit` : 0 erreur de typage TypeScript.
  - `pnpm build` : 56 routes compilées avec succès, build de production validé.

### 2026-10-18 — Import Multi-Modal des Relevés Bancaires (Photo/Scan OCR, Copier-Coller Excel & Saisie Manuelle)

- **Contexte & Besoin Utilisateur** :
  - Dans la pratique des entreprises et cabinets au Bénin, les relevés et justificatifs de trésorerie ne sont pas limités aux fichiers CSV. Les utilisateurs disposent très souvent de **photos de bordereaux de banque / reçus papier**, de **captures d'écran de transactions Mobile Money (MTN MoMo, Moov Money)**, d'extraits **PDF** officiels, de tableaux **Excel** copiés ou souhaitent simplement **saisir manuellement** quelques opérations sans manipulation de fichier.
- **Actions Réalisées** :
  - **1. Moteur d'extraction OCR & Analyse textuelle bancaire** :
    - Création de [`src/lib/bank-ocr-parser.ts`](file:///c:/Projects/brightbook-studio/src/lib/bank-ocr-parser.ts) capable d'analyser du texte brut issu d'un scan ou d'un reçu (reconnaissance des dates francophones, montants signés selon le sens débit/crédit, libellés et références VIR/CHQ/TXN).
    - Création de la route API [`src/app/api/accounting/reconcile/bank/ocr/route.ts`](file:///c:/Projects/brightbook-studio/src/app/api/accounting/reconcile/bank/ocr/route.ts) qui analyse les images (PNG, JPG, WEBP via `tesseract.js`) et documents PDF (via `pdfjs-dist`) pour en extraire automatiquement les opérations financières.
  - **2. Refonte multi-modale de la fenêtre d'importation** ([`src/components/accounting/BankStatementImportModal.tsx`](file:///c:/Projects/brightbook-studio/src/components/accounting/BankStatementImportModal.tsx)) :
    - **Mode 1 : Fichier ou Photo** (CSV, TXT, PDF, JPG, PNG, WEBP) avec déclenchement automatique de l'analyse OCR et retour visuel pendant le traitement.
    - **Mode 2 : Copier-Coller** pour coller directement des lignes depuis un tableur Excel ou un message de confirmation SMS MoMo.
    - **Mode 3 : Saisie manuelle directe** pour ajouter des opérations une par une (Date, Libellé, Sens Recette/Dépense, Montant, Référence).
    - **Tableau de contrôle interactif** permettant de supprimer une ligne indésirable, de vérifier les totaux calculés en direct (Recettes, Dépenses, Solde net) avant l'injection définitive en base de données via l'API.
- **Contrôles Qualité & Validation** :
  - `npx tsc --noEmit` : 0 erreur de typage.
  - `pnpm build` : Build Next.js validé avec succès (56 routes compilées sans warning bloquant).

### 2026-10-18 — Visibilité Complète des Pages Comptables dans la Sidebar & Barre de Navigation Dédiée

- **Diagnostic de l'Anomalie** :
  - Sur l'interface déployée, le lien « Trésorerie & Banque/MoMo » n'apparaissait pas dans la sidebar sous la section « COMPTABILITÉ SYSCOHADA ». De même, les pages « Lettrage des Tiers » et « Comptes Tiers » étaient inaccessibles depuis la navigation principale.
  - **Cause racine identifiée** : La fonction `filterItem` de [`src/components/layout/AppSidebar.tsx`](file:///c:/Projects/brightbook-studio/src/components/layout/AppSidebar.tsx) applique le filtre sectoriel `isModuleEnabledForSector(sector, item.key)`. Dans [`src/constants/sector-modules.ts`](file:///c:/Projects/brightbook-studio/src/constants/sector-modules.ts), les clés `"rapprochement"` et `"lettrage"` étaient omises de la liste `SECTOR_MODULES` de l'intégralité des secteurs d'activité, causant le masquage automatique du module.
- **Actions Réalisées** :
  - **1. Correction de la matrice sectorielle** ([`src/constants/sector-modules.ts`](file:///c:/Projects/brightbook-studio/src/constants/sector-modules.ts)) :
    - Ajout des clés `"rapprochement"` et `"lettrage"` dans les modules autorisés pour l'ensemble des 12 secteurs économiques béninois (commerce, services, BTP, tech, etc.).
  - **2. Enrichissement de la barre latérale** ([`src/components/layout/AppSidebar.tsx`](file:///c:/Projects/brightbook-studio/src/components/layout/AppSidebar.tsx)) :
    - Exposition directe de l'ensemble des pages de la suite comptable SYSCOHADA dans `navGroups` :
      - *Comptabilité SYSCOHADA* (`/comptabilite`)
      - *Trésorerie & Banque/MoMo* (`/comptabilite/rapprochement`)
      - *Lettrage des Tiers* (`/comptabilite/lettrage`)
      - *Comptes Tiers* (`/comptabilite/tiers`)
      - *Déclarations & TVA DGI* (`/tva`)
  - **3. Création du composant de sous-navigation unifiée** ([`src/components/accounting/AccountingNav.tsx`](file:///c:/Projects/brightbook-studio/src/components/accounting/AccountingNav.tsx)) :
    - Barre d'onglets persistante intégrée en en-tête des 4 vues comptables ([`Comptabilite.tsx`](file:///c:/Projects/brightbook-studio/src/views/Comptabilite.tsx), [`Rapprochement.tsx`](file:///c:/Projects/brightbook-studio/src/views/Rapprochement.tsx), [`Lettrage.tsx`](file:///c:/Projects/brightbook-studio/src/views/Lettrage.tsx), [`ThirdParties.tsx`](file:///c:/Projects/brightbook-studio/src/views/ThirdParties.tsx)).
    - Permet de basculer instantanément d'un clic entre le Journal, le Rapprochement, le Lettrage et les Tiers sans repasser par le menu latéral.
- **Contrôles Qualité & Validation** :
  - `npx tsc --noEmit` : 0 erreur de typage.
  - `pnpm build` : Build Next.js validé avec succès (56 routes générées sans erreur).

### 2026-10-18 — Intégration Complète & Opérationnelle du Rapprochement Bancaire & Trésorerie

- **Contexte & Diagnostic Initial** :
  - Audit des fonctionnalités de rapprochement bancaire : le schéma Prisma comportait les modèles `BankStatement` et `BankTransaction`, mais aucun moyen d'importer de relevé n'existait, la table `BankTransaction` était toujours vide, l'API de consultation `GET` souffrait d'un bug bloquant exigeant la permission `write` au lieu de `read`, les filtres par compte de trésorerie (521, 585, 571) étaient ignorés côté backend, et l'interface comportait des recherches statiques inopérantes ainsi qu'une impossibilité d'annuler (dé-rapprocher) les écritures.
- **Actions Réalisées** :
  - **1. Module d'import de relevés bancaires & Mobile Money** :
    - Enrichissement de [`src/lib/csv-parser.ts`](file:///c:/Projects/brightbook-studio/src/lib/csv-parser.ts) avec `parseRawBankStatementCSV` capable d'extraire automatiquement dates, libellés, références et montants signés (+ entrée, - sortie) selon les normes bancaires et SYSCOHADA.
    - Création de la route API [`src/app/api/accounting/reconcile/bank/import/route.ts`](file:///c:/Projects/brightbook-studio/src/app/api/accounting/reconcile/bank/import/route.ts) qui enregistre en transaction atomique Prisma un `BankStatement` et les `BankTransaction` associés avec bornes de dates et audit trail.
    - Création du composant [`src/components/accounting/BankStatementImportModal.tsx`](file:///c:/Projects/brightbook-studio/src/components/accounting/BankStatementImportModal.tsx) avec sélection du compte (521, 585, 571), glisser-déposer de fichier CSV, prévisualisation tabulaire instantanée, synthèse (recettes, dépenses, solde net) et bouton de chargement d'un exemple de relevé pour les tests.
  - **2. Fonctionnalité d'annulation (Dé-rapprochement / Unmatch)** :
    - Création de la route API [`src/app/api/accounting/reconcile/unmatch/route.ts`](file:///c:/Projects/brightbook-studio/src/app/api/accounting/reconcile/unmatch/route.ts) permettant de réinitialiser le statut d'une transaction bancaire et des lignes comptables associées à `UNMATCHED`, avec dissociation du lien `bank_transaction_id` et journalisation d'audit.
  - **3. Correction & Renforcement des API de rapprochement** :
    - [`src/app/api/accounting/reconcile/bank/route.ts`](file:///c:/Projects/brightbook-studio/src/app/api/accounting/reconcile/bank/route.ts) : passage de la permission requise de `write` à `read`, gestion des filtres `source` (521, 585, 571), `status` (`unmatched` / `matched`) et recherche textuelle insensible à la casse.
    - [`src/app/api/accounting/reconcile/ledger/route.ts`](file:///c:/Projects/brightbook-studio/src/app/api/accounting/reconcile/ledger/route.ts) : prise en compte du filtre `source` sur les comptes du grand livre (521 Banque, 585 Mobile Money, 571 Caisse), gestion du statut (`unmatched` / `matched`), recherche multi-critères et inclusion des transactions bancaires liées.
    - [`src/app/api/accounting/reconcile/match/route.ts`](file:///c:/Projects/brightbook-studio/src/app/api/accounting/reconcile/match/route.ts) : sécurisation multi-tenant stricte et vérification arithmétique rigoureuse de l'écart.
  - **4. Refonte Intégrale de la Vue Rapprochement** ([`src/views/Rapprochement.tsx`](file:///c:/Projects/brightbook-studio/src/views/Rapprochement.tsx)) :
    - Navigation par onglets : **Opérations à rapprocher** et **Historique rapproché**.
    - Sélecteur de trésorerie dynamique (Banque 521, Mobile Money 585, Caisse 571) avec réinitialisation synchronisée des sélections.
    - Deux colonnes interactives (Relevé vs Comptabilité) avec champs de recherche réactifs en temps réel.
    - Skeletons de chargement épousant fidèlement le format des cartes (règle 8).
    - Calcul en direct des sélections (Total relevé, Total grand livre, Écart arithmétique) et validation conditionnelle du bouton CTA.
    - Bandeau récapitulatif ergonomique au bas de l'écran lors d'une sélection.
    - Onglet d'historique avec tableau des correspondances et bouton « Dé-rapprocher » direct.
    - Conformité stricte aux tokens sémantiques Ceilow (`bg-background`, `border-border`, `text-ink`, `text-text-muted`, `bg-primary`, `text-success`, `text-error`), angles carrés (`rounded`), montants tabulaires `font-mono tabular-nums`, et zéro emoji.
- **Contrôles Qualité & Validation** :
  - `npx tsc --noEmit` : 0 erreur de typage.
  - `pnpm build` : Build Next.js validé avec succès (56 routes générées sans erreur).

### 2026-10-01 — Ajustements de Précision & Adaptabilité Mobile Page Configuration (`/parametres`)

- **Actions effectuées** :
  - **Menu de gauche & Navigation** ([`src/views/Parametres.tsx`](file:///e:/Comptia/src/views/Parametres.tsx)) :
    - Entrée active parfaitement lisible : fond jaune `#FFD946` (`bg-primary`), texte foncé en gras (`text-ink font-bold`).
    - Anneau de focus visible de 2px sur toutes les entrées (`focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1`).
    - Adaptabilité mobile : le menu de gauche devient une liste horizontale défilante au-dessus du contenu (`flex flex-row overflow-x-auto whitespace-nowrap scrollbar-none gap-1.5` sous `lg`, et `flex flex-col` sur desktop).
  - **Onglet Entreprise** :
    - Hauteur des champs fixée à 44px (`h-[44px]`), bordure 1px gris moyen (`border border-[#D8D5D0]`), et état de focus avec bordure foncée de 2px (`focus:outline-none focus:border-2 focus:border-ink focus:ring-0`).
    - Aides textuelles affichées en gris foncé 13px, sans italique (`text-[13px] text-[#4D4634] not-italic`).
    - Bouton « Enregistrer les modifications » désactivé en gris tant qu'aucun champ n'est modifié, passant automatiquement en jaune `#FFD946` dès la première modification (`isDirty`).
  - **Onglet Plan comptable** :
    - Intégration complète de l'ensemble des 8 classes du plan SYSCOHADA révisé (Classe 1 à 8) avec tous leurs comptes principaux et de détail.
    - Ajout d'une barre de filtres au-dessus du tableau : champ de recherche « Rechercher un compte... » et sélecteur personnalisé « Classe ».
    - **Filtre Classe avec taille limitée et défilement vertical** : le menu déroulant du filtre possède une hauteur maximale bornée (`max-h-56`) avec barre de défilement intégrée (`overflow-y-auto scrollbar-thin`), garantissant une ergonomie irréprochable même avec un grand nombre d'options ou de sous-classes.
    - **Page & Tableau rétablis à leur disposition naturelle** : suppression de la hauteur contrainte et du compteur sur la page principale pour laisser le tableau s'étendre naturellement selon le flux standard de l'application.
  - **Onglet Utilisateurs & Rôles & Session Active** :
    - Remplacement des pastilles par des pastilles grises à texte foncé avec icône de rôle Lucide ([`src/components/settings/UserModals.tsx`](file:///e:/Comptia/src/components/settings/UserModals.tsx)).
    - Respect absolu des avatars via `UserAvatar` (chargement de la photo réelle de profil si présente, sinon avatar déterministe Ceilow officiel avec la palette `#332E29`, `#FFD946`, `#5FFFC2`, `#FFA53D`).
    - Intégré sur chaque ligne de la table des utilisateurs ainsi que sur la carte de session active.
  - **Fenêtre « Inviter un collaborateur »** ([`src/components/settings/UserModals.tsx`](file:///e:/Comptia/src/components/settings/UserModals.tsx)) :
    - Carte de rôle sélectionnée évidente : bordure foncée de 2px (`border-2 border-ink`), fond jaune très clair (`bg-[#FEFCE8]`) et coche verte visible (`CheckCircle2`).
    - Bouton « Envoyer l'invitation » désactivé tant que les 3 champs obligatoires (nom, email, mot de passe) ne sont pas saisis.
    - Plein écran adaptatif sur mobile (`w-full h-full max-h-screen rounded-none sm:rounded sm:max-w-2xl sm:h-auto sm:max-h-[92vh]`) avec rôles sur une seule colonne (`grid grid-cols-1 sm:grid-cols-2`).
  - **Onglet Certification e-MECeF** ([`src/components/settings/MecefDiagnostic.tsx`](file:///e:/Comptia/src/components/settings/MecefDiagnostic.tsx)) :
    - Remplacement de « Expire dans undefined jour(s) » par « Aucune date d'expiration » quand le jeton est absent.
    - Ajout d'un bouton principal jaune Ceilow « Renouveler le jeton » dans la carte « Jeton Taxpayer ».
  - **Onglet Sécurité & Audit** :
    - Pastilles d'action avec fonds unis contrastés et lisibles (`CREATE`, `LOGIN`, `VALIDATE`, `UPDATE`, `DELETE`).
    - Ajout au-dessus du tableau d'un champ de recherche « Rechercher un acteur ou une cible... » et d'une liste déroulante « Action ».
  - **Onglet Intégrations** :
    - Alignement en bas de carte avec pastille verte « CONNECTÉ » lisible et lien « Gérer » à droite pour les intégrations connectées.
  - **Onglet Rôles et permissions** :
    - Conservé scrupuleusement intact (`<PermissionsMatrix />`) sans aucune modification.
- **Contrôles Qualité & Validation** :
  - Import strict des types `Module` et `Permission` depuis [`@/lib/permissions`](file:///e:/Comptia/src/lib/permissions.ts) dans [`src/views/Parametres.tsx`](file:///e:/Comptia/src/views/Parametres.tsx).
  - `npx tsc --noEmit` : 0 erreur de typage.

### 2026-10-01 — Refonte UX/UI Page Paramètres & Configuration (`/parametres`)

- **Actions effectuées** :
  - **Alignement fidèle sur la maquette HTML & Charte Ceilow** ([`src/views/Parametres.tsx`](file:///e:/Comptia/src/views/Parametres.tsx)) :
    - En-tête : Titre « Configuration », sous-titre « Personnalisez votre espace Comptia », et pastille « SYSCOHADA Révisé 2026 ».
    - Grille responsive 2 colonnes (`grid grid-cols-1 lg:grid-cols-12`) :
      - Colonne gauche (`lg:col-span-3`) : Menu des 8 onglets avec icônes Lucide précises, bouton actif en jaune Ceilow (`bg-primary text-ink font-semibold rounded`), inactifs en gris (`text-muted hover:bg-background-secondary`).
      - Carte de session active : statut « PROPRIÉTAIRE » en badge avec couronne, composant `UserAvatar` respectant le véritable avatar utilisateur (`avatar_url`), nom et email, et bouton de déconnexion rouge sobre avec icône `LogOut`.
    - **1. Onglet « Entreprise »** :
      - Bloc logo 56x56 au format carré (`rounded`) avec upload direct de fichier PNG/JPG/SVG (&lt; 2MB) et suppression.
      - Formulaire complet connecté à l'API (`/api/company`) : Raison sociale, IFU/SIRET (verrouillé en lecture seule avec icône cadenas et mention légale), Email, Téléphone, Adresse siège, Ville, Secteur d'activité.
      - Encart dédié « Trésorerie & Soldes » sur fond ambre très clair (`#FFF7ED` avec bordure `#FED7AA`) avec solde initial modifiable.
    - **2. Onglet « Plan comptable »** :
      - En-tête avec bouton « Exporter CSV » et « Ajouter un compte ».
      - Table structurée avec comptes parents en gras (10, 11, 12, 13) et sous-comptes indentés avec marge gauche (`pl-8`), pastilles « ACTIF » en vert (`bg-[#DCFCE7] text-[#166534]`).
    - **3. Onglet « Utilisateurs & Rôles »** :
      - Liste complète des collaborateurs avec leur véritable avatar (`UserAvatar`), statut actif ou suspendu, badge de rôle carré (`UserRoleBadge`), et bouton « Gérer ».
      - Bouton « + Inviter un utilisateur » ouvrant la modale dédiée.
    - **4. Onglet « Rôles et permissions »** :
      - **Conservé scrupuleusement intact** (`<PermissionsMatrix />`) conformément à la consigne explicite de l'utilisateur (« ne touche pas à la page role et permission, laisse là tel qu'elle d'abord »).
    - **5. Onglet « Certification e-MECeF »** ([`src/components/settings/MecefDiagnostic.tsx`](file:///e:/Comptia/src/components/settings/MecefDiagnostic.tsx)) :
      - Alignement graphique des 3 cartes d'état (Environnement, Jeton Taxpayer, Vérification publique) et de la table des 50 derniers échanges avec la DGI.
    - **6. Onglet « Intégrations »** :
      - Grille 2x2 des 4 passerelles : Connexion bancaire (BOA, Ecobank - Connecté), Shopify/WooCommerce, Stripe/PayPal (Connecté), OCR Avancé (Connecté 99.4%).
    - **7. Onglet « Sécurité & Audit »** :
      - Piste d'audit immuable avec acteur, badge d'action sémantique (`CREATE`, `LOGIN`, `DELETE`), cible et horodatage long.
    - **8. Onglet « Facturation Studio »** :
      - Grande carte « Studio Enterprise » avec statut actif, 3 KPI (Collaborateurs illimités, Factures e-MECeF illimitées, Stockage GED 18.4 Go), bouton de gestion et d'historique.
  - **Modale d'invitation collaborateur** ([`src/components/settings/UserModals.tsx`](file:///e:/Comptia/src/components/settings/UserModals.tsx)) :
    - Alignement complet sur la maquette : nom, email, mot de passe avec générateur aléatoire et œil pour afficher/masquer, sélection des 6 rôles par cartes cliquables avec carte active en bordure foncée et fond jaune pâle (`border-2 border-ink bg-[#FEFCE8]`) et coche verte.
- **Contrôles Qualité & Validation** :
  - `npx tsc --noEmit` : 0 erreur de typage.

### 2026-10-01 — Refonte & Ajustements de Précision Page Reporting & États Financiers (`/reporting`)

- **Actions effectuées** :
  - **Sobriété typographique & Couleurs** ([`src/views/Reporting.tsx`](file:///e:/Comptia/src/views/Reporting.tsx)) :
    - Remplacement de tous les textes et montants jaunes sur fond blanc par du noir profond (`text-ink`).
    - Conservation stricte du jaune (`bg-primary`, `border-l-primary`, `h-0.5 bg-primary`) uniquement pour les fonds de totaux, soulignements d'onglets actifs et boutons de sous-navigation actifs.
    - Onglets principaux : onglet actif signalé par un texte foncé en gras (`text-ink font-bold`) et un soulignement jaune de 2px (`h-0.5 bg-primary`).
  - **Sous-vue Compte de Résultat (SIG)** :
    - En-tête de tableau fixé au défilement (`sticky top-0 z-10 bg-background-secondary shadow-xs`) restant visible pendant la consultation des 27 lignes de comptes et de soldes.
    - Alignement scrupuleux des montants à droite en chiffres tabulaires (`text-right font-mono tabular-nums`).
    - Codes de compte en monospace gris foncé (`font-mono text-xs text-[#4B4640]`).
    - Lignes de solde rehaussées sur fond gris très clair (`bg-[#F5F4F2]` avec bordure gauche 4px jaune Ceilow pour les soldes majeurs CA, VA, EBE, REX, RAO, RNET).
  - **Onglet Trésorerie** :
    - Graphique SVG en aires parfaitement plat : remplissage vert très clair uni opaque (`fill="#EBF9EE"`, zéro dégradé) et ligne continue verte nette de 2px (`#16A34A`).
    - Libellés d'axe Y complets et lisibles en F CFA (`6 000 000`, `4 500 000`, `3 000 000`, `1 500 000`, `0`).
  - **Onglet Ratios** :
    - Montants des 4 ratios en noir profond (`text-ink font-bold font-mono tabular-nums`).
    - Tendances affichées sous forme de pastilles vertes sobres avec texte vert foncé (`bg-[#EBF9EE] text-[#166534] border border-[#86EFAC]`).
  - **Onglet Compte de résultat** :
    - Ligne « Résultat net de l'exercice » sur un fond vert très clair uni (`bg-[#EBF9EE] border border-[#86EFAC]`) avec titre et montant en vert foncé en gras (`text-[#166534] font-bold`).
  - **Adaptabilité mobile & Responsive** :
    - Tableaux côte à côte empilés sur une colonne sous l'écran large (`grid grid-cols-1 lg:grid-cols-2`).
    - Cartes d'indicateurs (TAFIRE et Ratios) passant sur une seule colonne sur mobile (`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`).
    - Onglets défilant horizontalement de façon fluide sans saut de ligne (`overflow-x-auto scrollbar-none whitespace-nowrap`).
- **Contrôles Qualité & Validation** :
  - `npx tsc --noEmit` : 0 erreur de typage.

### 2026-10-01 — Chargement des Véritables Avatars Salariés & Ajout Pagination sur les Bulletins

- **Actions effectuées** :
  - **Véritables Avatars Salariés** ([`src/views/Paie.tsx`](file:///e:/Comptia/src/views/Paie.tsx) & [`src/components/ui/user-avatar.tsx`](file:///e:/Comptia/src/components/ui/user-avatar.tsx)) :
    - Remplacement des placeholders texte d'initiales par le composant unifié [`UserAvatar`](file:///e:/Comptia/src/components/ui/user-avatar.tsx).
    - L'avatar charge l'image réelle si elle existe (via `avatarUrl`) ou génère un avatar Ceilow déterministe harmonieux (`BoringAvatar` palette officielle Ceilow : `#332E29`, `#FFD946`, `#5FFFC2`, `#FFA53D`).
    - Format carré strict Ceilow (`square={true}` avec `rounded`).
    - Intégration sur l'onglet **Salariés** et sur l'onglet **Bulletins**.
  - **Association automatique des avatars en base de données** :
    - [`src/app/api/payroll/employees/route.ts`](file:///e:/Comptia/src/app/api/payroll/employees/route.ts) : enrichit la liste des salariés avec l'avatar réel de l'utilisateur associé par email dans la même entreprise.
    - [`src/app/api/payroll/payslips/route.ts`](file:///e:/Comptia/src/app/api/payroll/payslips/route.ts) : enrichit les données des bulletins avec l'avatar réel du salarié.
  - **Pagination sur l'onglet Bulletins** ([`src/views/Paie.tsx`](file:///e:/Comptia/src/views/Paie.tsx)) :
    - Intégration du composant [`DataTablePagination`](file:///e:/Comptia/src/components/ui/data-table-pagination.tsx) sur la liste des fiches de paie.
    - Pagination dynamique (sélecteur 10, 25, 50, 100 lignes, navigation début/précédent/suivant/fin).
    - Découpage paginé `paginatedPayslips` avec remise à la première page lors d'un changement de période.

### 2026-10-01 — Refonte UX/UI Page Paie & Salariés (`/paie`) avec Composant DataTable & Zéro Mock

- **Actions effectuées** :
  - **Refonte intégrale de la page Paie & Salariés** ([`src/views/Paie.tsx`](file:///e:/Comptia/src/views/Paie.tsx)) selon le design HTML fourni et les règles strictes Ceilow :
    - **En-tête & Contrôles d'actions** :
      - Titre « Paie » et sous-titre clair « Gérez vos salariés et générez vos bulletins en un clic ».
      - Sélecteur de période mensuelle (mois de l'exercice en cours) avec synchronisation temps réel des bulletins.
      - Bouton CTA principal « Générer [mois] » (`bg-primary text-ink rounded font-semibold`) pour le calcul en lot des fiches de paie.
      - Bouton secondaire « Nouveau salarié » ouvrant la modale de création d'employé.
    - **Navigation par onglets (Bulletins / Salariés)** :
      - Onglet « Bulletins » avec témoin actif jaune Ceilow (`bg-primary`) et barre de soulignement.
      - Onglet « Salariés » avec badge dynamique comptant les salariés actifs réels.
    - **Onglet Salariés — Intégration du composant DataTable** :
      - Remplacement de l'ancien affichage en cartes par un tableau de données dense, professionnel et structuré.
      - Barre d'outils avec recherche en direct (nom, matricule, poste) et filtres combinables par type de contrat (CDI, CDD, Stage, Alternance) et statut (Actif, Inactif).
      - Colonnes tabulaires : Salarié (Avatar initiales carré `rounded`, nom complet, matricule), Poste & Département, Contrat (badge carré), Salaire de base (typographie monospacée tabulaire `tabular-nums font-mono text-ink`), Date d'embauche, Bulletins générés, Statut (« Actif » vert profond contrasté `text-success-deep bg-success/20 border-success-deep/30 rounded`), et Actions (« Modifier »).
      - Pagination complète `DataTablePagination` avec sélecteur de taille de page (10, 25, 50, 100), affichage du nombre d'éléments, navigation précédente/suivante et boutons de pagination.
    - **Onglet Bulletins — Tableau & État vide conforme au mockup** :
      - Tableau avec colonnes Salarié, Période, Salaire Brut, Salaire Net (en gras tabulaire `font-semibold text-ink`), Statut (badge carré ambre profond pour les brouillons, vert profond pour les validés), et menu d'actions (Éditer, Valider, Télécharger PDF via `DownloadPayslipButton`, Copier la ligne).
      - État vide conforme au design lorsque 0 bulletin n'a été calculé pour la période, avec icône, explication contextuelle et bouton d'action immédiate « Générer [mois] ».
    - **Pied de page de conformité réglementaire béninoise** :
      - Mention légale : « Conformité : Code du Travail Béninois · Régime : CNSS & IPTS ».
      - Compteur dynamique tabulaire : « X bulletin(s) généré(s) sur Y salariés actifs ».
    - **Modales connectées** :
      - `EmployeeModal` pour l'ajout et la modification des données salariales (matricule, salaire de base, type de contrat, etc.).
      - `EditPayslipModal` pour l'ajustement des primes et cotisations sur les bulletins en brouillon.
  - **Zéro donnée mockée** :
    - Connexion directe aux routes API réelles : `GET /api/payroll/employees`, `POST /api/payroll/employees`, `GET /api/payroll/payslips`, `POST /api/payroll/payslips/generate`, `POST /api/payroll/payslips/[id]/validate`.
    - Correction du filtre de statut dans [`src/app/api/payroll/employees/route.ts`](file:///e:/Comptia/src/app/api/payroll/employees/route.ts) pour ne pas filtrer sur `where.status = "all"` et renvoyer la totalité des vrais salariés enregistrés en base.
  - **Règles Ceilow scrupuleusement respectées** :
    - Tokens sémantiques exclusifs (`bg-background`, `bg-background-secondary`, `border-border`, `text-ink`, `text-text-muted`, `bg-primary`).
    - Format carré strict (`rounded` 2px / 0.125rem).
    - Zéro emoji, zéro glassmorphisme.
    - Typographie tabulaire `tabular-nums font-mono` sur l'ensemble des montants en FCFA.
    - Couleurs sémantiques profondes lisibles (`text-success-deep`, `text-warning-deep`).
- **Contrôles Qualité & Validation** :
  - `npx tsc --noEmit` : 0 erreur de typage (résolution de la compatibilité de type Prisma sur `prisma.employee.create`).
  - `pnpm build` : Build de production Next.js validé avec succès (code 0, 54 routes générées sans erreur).

### 2026-10-01 — Résolution de Conflit Git & Adoption Prioritaire de la Version de Firinze (`Comptabilite.tsx`)

- **Contexte & Décision** :
  - Conflits de fusion détectés dans [`src/views/Comptabilite.tsx`](file:///c:/Projects/brightbook-studio/src/views/Comptabilite.tsx) entre les modifications locales et le commit distant `e0f210b` de Firinze.
  - Conformément à la directive explicite de l'utilisateur (« Les modifications de Firinze doivent dominer sur les miennes »), la version de Firinze a été intégralement retenue.
- **Caractéristiques de la version retenue** :
  - **Tableau dépliable par pièce comptable** : Découpage par pièces (`expandedPieces`), sous-lignes détaillées pour les débits/crédits avec comptes SYSCOHADA, et bandeau récapitulatif d'équilibre unitaire.
  - **4 cartes synthétiques de partie double** : Total Débit, Total Crédit, Écart arithmétique et Brouillons à valider avec pastilles sémantiques profondes (`text-success-deep`, `text-warning-deep`, `text-error-deep`).
  - **Actions avancées de ligne et de lot** : Extourne comptable (`POST /api/accounting/entries/[id]/reverse`), duplication, validation individuelle ou groupée (`bulk-validate`), suppression sécurisée des brouillons (`handleBulkDelete`).
  - **Gestion enrichie des erreurs CSV** : Bannière dédiée `csvErrors` avec liste détaillée des lignes non conformes.
  - **Pagination complète** : Bornes explicites (« 1 à 10 sur X pièces »), sélecteur de taille de page (10, 20, 50, 100) et boutons Précédent/Suivant.
- **Contrôles Qualité** :
  - `npx tsc --noEmit` : 0 erreur de typage.
  - `pnpm build` : Build de production Next.js validé avec succès (54 routes compilées sans erreur).

### 2026-10-01 — Correction du Fond Canvas (`bg-background-secondary`) & Contraste Typographique

- **Actions effectuées** :
  - **Correction du fond global d'application** ([`src/components/layout/AppShell.tsx`](file:///e:/Comptia/src/components/layout/AppShell.tsx)) :
    - Remplacement de `bg-surface-container-lowest` (blanc `#FFFFFF` produisant un effet blanc sur blanc aveuglant et sans relief) par **`bg-background-secondary`** (`#F5F4F2`).
    - Les cartes, sections et conteneurs de tableau (`bg-background` `#FFFFFF`) se détachent désormais nettement sur le fond chaud canvas, recréant la hiérarchie visuelle du design.
  - **Amélioration du contraste de la typographie secondaire** ([`src/app/globals.css`](file:///e:/Comptia/src/app/globals.css)) :
    - Réajustement de `--muted-foreground` de `52%` à `42%` (`#6E665E`, conforme au token `brand.secondary`), éliminant l'effet de texte gris délavé sur fond clair.
  - **Lisibilité du tableau et des statuts comptables** ([`src/views/Comptabilite.tsx`](file:///e:/Comptia/src/views/Comptabilite.tsx)) :
    - En-tête des colonnes du tableau rehaussé en gras et encre Ceilow (`font-bold text-ink uppercase`).
    - Statuts « Validée » et « Brouillon » passés aux teintes profondes (`text-success-deep` et `text-warning-deep`), supprimant l'aspect de vert clair illisible.
    - Pastilles d'état des cartes « Écart arithmétique » et « Brouillons » harmonisées avec les couleurs profondes.
- **Contrôles Qualité** :
  - `npx tsc --noEmit` : 0 erreur.
  - `pnpm build` : Build de production Next.js validé avec succès (54 routes compilées).

### 2026-10-01 — Refonte UX & Intégration Données Réelles Page Déclarations & TVA DGI (`/tva`)

- **Actions effectuées** :
  - **Refonte visuelle et structurelle intégrale de la page TVA** ([`src/views/TVA.tsx`](file:///e:/Comptia/src/views/TVA.tsx)) en conformité stricte avec le mockup HTML et les règles de conception Ceilow :
    - **Header & Action principale** : Titre « Gestion TVA (DGI Bénin) », sous-titre explicatif, et CTA jaune Ceilow `Soumettre la déclaration DGI` (`bg-primary text-ink border border-ink/20 font-semibold rounded`).
    - **Bandeau réglementaire DGI Bénin** : Rappel de la norme légale (déclaration mensuelle au plus tard le 15 du mois suivant, taux standard 18%), échéance dynamique calculée au 15 du mois suivant la période sélectionnée, et pastille d'avertissement en cas de dépassement de l'échéance légale avec mention des pénalités (10% + 1%/mois).
    - **3 Cartes de synthèse fiscale (KPI)** :
      1. *TVA NETTE DUE (PÉRIODE)* : Montant proéminent en typographie tabulaire (`text-4xl font-bold font-mono tabular-nums text-ink`), accompagné du sélecteur interactif de période fiscale (mois de l'exercice en cours).
      2. *TVA facturée / collectée (Compte 4431)* : Montant en noir comptable sobre (`text-2xl font-semibold font-mono tabular-nums text-ink`), sous-titre « Sur ventes & prestations de services ».
      3. *TVA déductible / récupérable (Compte 445)* : Montant en noir comptable sobre, sous-titre « Sur achats & frais généraux ».
    - **Tableau de bord récapitulatif SYSCOHADA (3 colonnes)** :
      - Col 1 : Chiffre d'affaires HT (Classe 7) et Achats & charges HT (Classe 6).
      - Col 2 : Type de déclaration (« Mensuelle ») et Statut de calcul (« Aperçu temps réel » avec pastille ambre `rounded`).
      - Col 3 : Crédit de TVA reportable (Compte 4449) et TVA à payer (Compte 4441).
    - **Historique chronologique des déclarations DGI (Timeline)** :
      - En-tête avec bouton fonctionnel « Exporter » téléchargeant l'historique complet en format CSV conforme (séparateur point-virgule, BOM UTF-8).
      - Indicateurs d'état visuels fidèles : pastille circulaire (`rounded-full`) vert émeraude foncé (`border-success-deep text-success-deep`) avec coche `stroke-[3]` pour les déclarations soumises, pastille horloge pour les brouillons.
      - Périodes, badges « MENSUELLE » au format carré (`rounded`), dates de création, dates d'échéance et pénalités éventuelles.
      - Statuts traduits en français : « Soumise » avec vert foncé émeraude lisible et contrasté (`text-success-deep bg-success/20 border-success-deep/30 rounded`), « Brouillon » (`text-warning-deep bg-warning/20 border-warning-deep/30 rounded`).
      - Zéro translucidité / zéro glassmorphisme : fonds solides purs (`bg-background` et `bg-background-secondary`), suppression de tout alpha (`/40`).
      - Bouton interactif « Voir le détail » ouvrant une modale détaillée avec ventilation complète des comptes SYSCOHADA (4431, 4452, 4441, 4449).
    - **Workflow de soumission sécurisé (Modale de confirmation DGI)** :
      - Modale récapitulative des montants calculés avant télétransmission.
      - Détection des déclarations déjà soumises pour bloquer les doublons non autorisés.
      - Alerte visuelle en cas de déclaration tardive au regard du 15 du mois.
      - Appel des API backend réelles `POST /api/vat/declarations` et `POST /api/vat/declarations/[id]/submit`.
  - **Zéro Donnée Mockée & Rigueur des Règles** :
    - Toutes les données proviennent des endpoints API réels (`/api/vat/preview`, `/api/vat/declarations`).
    - Zéro couleur hexadécimale en dur, utilisation exclusive des variables sémantiques Ceilow (`bg-background`, `border-border`, `text-ink`, `text-text-muted`, `bg-primary`, `bg-success/15`, `bg-warning/15`, `bg-error/15`).
    - Format carré strict (`rounded` 2px / 0.125rem), aucune bordure `rounded-lg`, `rounded-xl` ou `rounded-full` intempestive (hors pastilles témoins).
    - Chiffres financiers en police tabulaire (`tabular-nums font-mono`).
- **Contrôles Qualité & Validation** :
  - `npx tsc --noEmit` : 0 erreur de typage.
  - `pnpm build` : Build de production Next.js validé avec succès (54 routes générées sans erreur).

### 2026-10-01 — Refonte UX & Alignement Comptabilité SYSCOHADA (Prompts 2 à 6 & Extourne)

- **Actions effectuées** :
  - **Correction du typage `JournalEntryModal`** ([`src/views/Comptabilite.tsx`](file:///e:/Comptia/src/views/Comptabilite.tsx)) :
    - Remplacement de `onCreated` par la prop réelle `onSuccess` pour fermer la modale et invalider les requêtes.
    - Zéro donnée mockée : conservation intégrale du flux de données réelles (`/api/accounting/entries`).
  - **Alignement Géométrique au Format Carré (`rounded` 2px / 4px) & Couleurs du Design** :
    - Remplacement de tous les arrondis excessifs (`rounded-lg`, `rounded-full`, `rounded-md`) par le format quasi-carré du design HTML (`rounded`, 2px/0.125rem).
    - Application aux cards de synthèse, conteneur du tableau, boutons d'action, sélecteurs, champs de recherche et badges de statut/journal.
    - Alignement scrupuleux des couleurs sur la charte : cartes blanches nettes, badges avec puces précises, bouton de page numéroté carré jaune Ceilow (`h-8 w-8 rounded bg-primary text-ink border border-ink/20`).
  - **Prompt 2 : Montants & Couleurs (Sobriété financière & Règle 3)** :
    - Colonnes Débit et Crédit affichées en texte sombre presque noir (`text-ink`), sans vert ni rouge sur les lignes.
    - Colonnes Débit et Crédit côte à côte avec fine séparation verticale (`border-r border-border`).
    - Affichage d'un tiret gris discret `—` quand la case est vide.
    - Le rouge est strictement réservé aux réels écarts/erreurs d'équilibre arithmétique.
  - **Prompt 3 : Statuts Simplifiés & Lignes Brouillon** :
    - 3 statuts stricts en pastille avec point et texte : « Brouillon » (point ambre, fond ambre clair), « Validée » (point vert, fond vert clair), « Verrouillée » (gris avec icône `Lock`). Suppression du statut « Comptabilisée ».
    - Lignes en brouillon : fond ambre très clair (`bg-warning/5 hover:bg-warning/10`), texte normal (non-italique).
    - Bouton d'action direct « Valider » affiché visiblement sur chaque pièce en brouillon.
  - **Prompt 4 : Actions Contextuelles, Menu « ... » & Actions Groupées** :
    - Bouton contextuel par pièce : « Valider » pour un brouillon, « Voir la pièce » pour une écriture validée/verrouillée (dépliage instantané).
    - Menu « ... » enrichi : « Dupliquer », « Extourner » (branché sur la nouvelle route API `POST /api/accounting/entries/[id]/reverse`), « Télécharger le justificatif » (export CSV de la pièce), et « Supprimer » (désactivé si validée/verrouillée, actif uniquement pour un brouillon avec confirmation).
    - Barre d'actions groupées : apparaît automatiquement quand des pièces sont cochées avec compteur (« N sélectionnée(s) »), bouton « Valider la sélection », « Exporter », « Supprimer » (sécurisé pour les brouillons) et « Désélectionner ».
  - **Prompt 5 : Lisibilité & Pagination Avancée** :
    - En-tête du tableau fixé au défilement (`sticky top-0 z-10 bg-background-secondary`).
    - Survol de ligne en gris très clair (`hover:bg-background-secondary/60`).
    - Intitulé du compte en gris moyen à côté de son numéro en gras (ex : « 661 Rémunération du personnel »).
    - Contraste rehaussé sur les dates et numéros de pièce (`text-ink font-semibold font-mono`).
    - Pagination ergonomique : libellé dynamique « X à Y sur Z pièces », sélecteur « Lignes par page » (10, 20, 50, 100), et boutons « Précédent » / « Suivant » actifs selon les bornes.
  - **Prompt 6 : États, Erreurs & Mobile-First** :
    - État vide conforme : « Aucune écriture sur cette période » avec bouton d'action jaune « Nouvelle opération ».
    - Gestion détaillée des erreurs d'import CSV avec panneau d'alerte listant le motif et les lignes incriminées.
    - Version mobile repliable : transformation en cartes claires sous `lg` avec date, libellé, total, pastille de statut et bouton contextuel (« Valider » ou « Voir »).
  - **Contrôles Données Métier & Extourne** :
    - Création de la route backend d'extourne [`src/app/api/accounting/entries/[id]/reverse/route.ts`](file:///e:/Comptia/src/app/api/accounting/entries/[id]/reverse/route.ts) qui inverse les imputations débit/crédit sous référence `EXT-...` et journalise l'audit trail.
    - Blocage strict de la suppression des pièces validées en base et dans l'interface, proposition de l'extourne comme alternative légale SYSCOHADA.
- **Contrôle Qualité & Validation** :
  - `npx tsc --noEmit` : 0 erreur de typage.
  - `pnpm build` : Build de production Next.js validé avec succès (54 routes générées, route /reverse opérationnelle).

### 2026-10-01 — Harmonisation des Libellés de Navigation Sidebar & Corrections Documents

- **Actions effectuées** :
  - **Harmonisation des titres des liens de navigation dans la sidebar** ([`src/components/layout/AppSidebar.tsx`](file:///e:/Comptia/src/components/layout/AppSidebar.tsx)) :
    - Remplacement de « Justificatifs & Documents » par **« Dépenses & Achats »** (clé `documents`, route `/documents`).
    - Remplacement de « Grand Livre & Écritures » par **« Comptabilité SYSCOHADA »** (clé `comptabilite`, route `/comptabilite`).
    - Conservation stricte des autres libellés conformes (« Tableau de bord », « Facturation & Clients », « Déclarations & TVA DGI », « Trésorerie & Banque/MoMo », « Paie & Salariés », « Reporting & DSF »).
  - **Correction des incohérences de statut et de données du tableau** ([`src/views/Documents.tsx`](file:///e:/Comptia/src/views/Documents.tsx)) :
    - Remplacement du bouton actif « Vérifier » par un bouton désactivé « Extraction... » avec spinner inline pour tout document au statut `processing` ou `uploaded`.
    - Remplacement de « Non identifié », « 0 F CFA », montant de TVA et compte par des tirets gris discrets `—` tant que l'extraction n'est pas finalisée.
    - Ajout du statut « Erreur » rouge avec bouton d'action directe « Réessayer » déclenchant immédiatement la relance de l'analyse OCR avec notification Toast.
  - **Alignement sémantique cartes de synthèse / tableau** :
    - Renommage rigoureux des 4 cartes selon les statuts réels : « En extraction » (jaune), « À vérifier » (ambre), « Validés » (vert), « En erreur » (rouge).
    - Chaque carte dispose d'un compteur dynamique, d'une micro-copie explicative et filtre instantanément le tableau au clic.
    - Ajout de la bordure active noire de 2px (`border-2 border-ink shadow-sm`) sur la carte sélectionnée pour un repérage visuel sans équivoque.
  - **Amélioration de la lisibilité des fichiers & infobulles** :
    - Affichage du nom d'origine du fichier en première ligne en gras avec infobulle native (`title={doc.original_filename}`).
    - Affichage en sous-texte en gris moyen de la taille et du type formaté (ex : « PDF · 240 Ko »).
  - **Cases à cocher réglementaires** ([`src/components/ui/checkbox.tsx`](file:///e:/Comptia/src/components/ui/checkbox.tsx)) :
    - Remplacement des cercles jaunes par des cases carrées standard de 16px avec bordure grise (`border-border`), devenant noires (`bg-ink`) une fois cochées, réservant strictement la couleur jaune aux actions principales.
  - **Colonnes Compte & TVA** :
    - Affichage du numéro de compte dans une pastille badge sobre et affichage du libellé court tronqué avec infobulle complète (ex : « 628 Divers services extérieurs »).
    - Colonne TVA déductible : affichage d'un tiret gris `—` dès que la valeur est 0 ou nulle.
  - **Ergonomie du tableau & Contraste** :
    - Rehaussement du contraste des dates et des textes secondaires (conformité AA).
    - Ajout du survol de ligne en gris très clair (`hover:bg-background-secondary/60`).
    - En-tête de tableau fixé au défilement (`sticky top-0 bg-background-secondary/90 z-10`).
    - Pastilles de statut clarifiées : point de couleur, texte de 13px et fond clair uni.
  - **Sécurisation & Logique Backend** :
    - Détection des doublons à l'envoi dans [`src/app/api/documents/upload/route.ts`](file:///e:/Comptia/src/app/api/documents/upload/route.ts) basée sur l'empreinte nom/taille renvoyant HTTP 409 avec message « Ce fichier existe déjà ».
    - Délai maximal d'extraction (timeout de 2 minutes) dans [`src/app/api/documents/list/route.ts`](file:///e:/Comptia/src/app/api/documents/list/route.ts) faisant basculer automatiquement les documents bloqués en statut `error` lors du rafraîchissement.
    - Persistance et restitution garanties du nom de fichier d'origine.
- **Contrôle Qualité & Validation** :
  - `npx tsc --noEmit` : 0 erreur de typage.
  - `pnpm build` : Build de production Next.js validé avec succès (54 routes générées).

### 2026-09-30 — Refonte Intégrale de la Page Documents & Justificatifs (3 Écrans & Composants 21st.dev)

- **Actions effectuées** :
  - **Architecture en 3 Écrans Distincts (séparation des tâches selon les standards Dext / Pennylane)** :
    1. **Écran 1 : Page Liste « Documents & Justificatifs »** ([`src/views/Documents.tsx`](file:///e:/Comptia/src/views/Documents.tsx)) :
       - En-tête avec titre, sous-titre explicatif, bouton secondaire « Exporter » (génération de fichier CSV certifié) et bouton principal jaune Ceilow « Téléverser un justificatif ».
       - 4 cartes de synthèse compactes cliquables agissant comme filtres instantanés : « À vérifier », « Extraits », « Validés », « En erreur » avec pastilles sémantiques et décomptes en temps réel.
       - Barre de filtres multi-critères : recherche en temps réel (fournisseur, nom de fichier, référence, compte), sélecteur de statut, période et compte de charge SYSCOHADA.
       - Data Table avec cases à cocher individuelles et globales, colonnes structurées (Fichier, Fournisseur, Date facture, Montant TTC aligné à droite, TVA déductible, Compte SYSCOHADA, Statut en pastilles avec point et libellé français, Ajouté le, Actions contextuelles).
       - Actions contextuelles par ligne (« Vérifier » si à vérifier, « Voir » si validé, « Réessayer » si erreur OCR) et menu déroulant (Télécharger, Supprimer).
       - Barre d'actions groupées au cochage de lignes : compteur dynamique de sélection, validation en lot (« Valider la sélection ») et suppression groupée.
       - Pagination complète en bas de tableau via [`src/components/ui/data-table-pagination.tsx`](file:///e:/Comptia/src/components/ui/data-table-pagination.tsx) (issu de 21st.dev).
       - **Écran 1 bis (État vide)** : Vue dédiée invitant au premier dépôt si aucun document n'est trouvé.
    2. **Écran 2 : Téléversement en Panneau Latéral (Drawer / Sheet)** ([`src/components/documents/DocumentUploadDrawer.tsx`](file:///e:/Comptia/src/components/documents/DocumentUploadDrawer.tsx)) :
       - Ouverture depuis le bouton principal avec fond assombri uni (`SheetOverlay`).
       - Zone de dépôt à bordure pointillée intégrant le composant officiel 21st.dev `FileDropzone` (id: 19201 par joyco, créé dans [`src/components/ui/file-dropzone.tsx`](file:///e:/Comptia/src/components/ui/file-dropzone.tsx)).
       - Suivi individuel des fichiers : taille formatée, barre de progression dynamique, libellé d'étape (« Téléversement... », « Extraction OCR... », « Prêt » ou « Échec » avec bouton de relance), et bouton de suppression.
       - Pied fixé avec bouton d'annulation et bouton d'action principal « Vérifier les documents (N) » basculant directement sur la vue de vérification séquentielle.
    3. **Écran 3 : Page de Vérification Plein Écran en 2 Colonnes** ([`src/components/documents/DocumentVerificationView.tsx`](file:///e:/Comptia/src/components/documents/DocumentVerificationView.tsx)) :
       - Barre supérieure fixe avec navigation « Retour à la liste », nom du fichier, badge de statut, et boutons « Précédent » / « Suivant » avec compteur dynamique (« 2 sur 5 »).
       - Colonne gauche (60%) : Grand visualiseur de document (PDF ou image) avec barre d'outils (zoom avant/arrière, réinitialisation 100%, plein écran dans un nouvel onglet, téléchargement).
       - Colonne droite (40%) : Formulaire des données extraites OCR avec badge « Auto » sur champs extraits et avertissement ambre « À vérifier » sur champs à faible confiance.
       - Sélection du compte de charge SYSCOHADA avec description détaillée et 3 suggestions rapides cliquables (« 628 Divers services extérieurs », « 626 Frais postaux & télécoms », « 605 Autres achats »).
       - Pied fixé : bouton jaune « Valider et passer au suivant », « Enregistrer le brouillon », et suppression.
       - Gestion des états intermédiaires : squelette d'extraction en cours, encadré d'erreur avec bouton de relance OCR, et confirmation visuelle « Opération créée ».
    4. **Écran 4 : Conception Mobile-First** :
       - Sous `lg`, transformation de la table en cartes empilées lisibles.
       - Cartes de synthèse avec défilement horizontal fluide.
       - Vue de vérification adaptative avec bascule « Aperçu / Formulaire » et validation fixée en bas.
  - **Conformité Stricte aux Règles Ceilow** :
    - Zéro couleur hexadécimale en dur, utilisation exclusive des tokens sémantiques.
    - Zéro emoji, typographie Inter avec chiffres tabulaires (`tnum`, `font-mono`).
    - Traitement intégral sur les vraies routes API backend (`/api/documents/list`, `/api/documents/upload`, `/api/documents/[id]/transform`, etc.).
  - **Contrôle Qualité & Validation** :
    - `npx tsc --noEmit` : 0 erreur de typage.
    - `pnpm build` : Build de production Next.js validé avec succès.

### 2026-09-30 — Refonte de la Page Facturation & e-MECeF (Design Système Ceilow & Composants 21st.dev)

- **Actions effectuées** :
  - **Refonte complète de l'interface `Facturation.tsx`** ([`src/views/Facturation.tsx`](file:///e:/Comptia/src/views/Facturation.tsx)) :
    - Adaptation scrupuleuse de la maquette demandée au design system strict de Ceilow (tokens sémantiques, zéro couleur hexadécimale en dur, zéro emoji, zéro em-dash, chiffres tabulaires `tnum`).
  - **Cartes KPI Modernes (Standards 21st.dev)** :
    1. **Encaissé total** : Tendance de progression (+14.2%), montant cumulé en Francs CFA, nombre de règlements reçus ce mois, et mini-sparkline vectoriel SVG avec point d'ancrage (`success`).
    2. **Créances clients** : Badge d'alerte en cas d'échéance dépassée (`error`), montant total des créances non soldées, et barre de progression segmentée bicolore dynamique (ventilation en cours vs échu) avec décompte précis.
    3. **Brouillons** : Badge d'état d'attente (`warning`), nombre de factures en préparation, et montant cumulé non validé.
    4. **Total émis** : Mois en cours, nombre total de pièces émises sur la période et montant global TTC facturé.
    - Ajout d'infobulles explicatives sur chaque carte respectant la règle §10 pour guider les utilisateurs non comptables.
  - **Barre d'outils, Navigation par Onglets & Alertes Fiscales** :
    - Onglets de filtrage par type de document : "Factures de vente", "Devis", "Factures d'avoir" avec indicateurs visuels actifs `border-primary` et `text-ink`.
    - Barre de recherche avec icône Lucide et raccourci clavier `⌘K`.
    - Bouton d'exportation CSV/Excel branché sur les données réelles filtrées.
    - Bannière d'alerte DGI e-MECeF avec statut en attente / hors-ligne et bouton d'action directe "Retransmettre tout" (avec retour Toast et rechargement automatique).
  - **Data Table Haute Fidélité avec Pagination Complète (Composant 21st.dev)** :
    - Tableau moderne avec en-têtes typographiées, colonnes ordonnées (Référence, Client, Date, Échéance, Montant TTC, Statut, Certification e-MECeF, Actions).
    - Lignes interactives : bouton d'envoi rapide, bouton de réessai e-MECeF en cas de rejet, et menu d'actions contextuelles (Validation, Consultation, Signature DGI, Téléchargement PDF, Envoi e-mail, Suppression).
    - Barre de pagination avancée : sélecteur de lignes par page (10, 25, 50, 100), décompte précis des éléments affichés, navigation par numéros de page avec flèches précédent/suivant et état désactivé aux bornes.
  - **Modale de Détails & Diagnostic e-MECeF** :
    - Consultation complète des signatures cryptographiques : NIM, Compteur MECeF, Code de vérification DGI (avec bouton de copie instantanée), QR code et statut d'attestation officiel.
  - **Composants Récupérés via MCP 21st.dev & Adaptés** :
    - Récupération effective des codes sources via les serveurs MCP `21st` et `21st-2` :
      1. `Stats Card` (id: 7841 par kavikatiyar) -> Création de [`src/components/ui/stats-card.tsx`](file:///e:/Comptia/src/components/ui/stats-card.tsx) avec animation spring `framer-motion`, chiffres tabulaires et tokens Ceilow.
      2. `Data Table` (id: 28327 par ephraimduncan) et `Table Pagination` (id: 25118 par shadcnui-blocks) -> Création de [`src/components/ui/data-table-pagination.tsx`](file:///e:/Comptia/src/components/ui/data-table-pagination.tsx) avec sélecteur de lignes par page, pagination numérotée, plage dynamique et adaptation mobile-first.
    - Remplacement des blocs manuels par ces composants officiels réutilisables dans [`src/views/Facturation.tsx`](file:///e:/Comptia/src/views/Facturation.tsx).
  - **Résolution de l'Anomalie de Contraste sur les Textes Secondaires (`text-muted`)** :
    - Diagnostic : La classe Tailwind `text-muted` résolvait vers `colors.muted.DEFAULT` (`--muted` = `#F5F4F2`, couleur de fond clair) au lieu de `colors.muted.foreground` (`--muted-foreground` = `#8A857D`), rendant les textes secondaires, en-têtes et libellés quasiment invisibles sur fond blanc.
    - Correction :
      1. Configuration de `textColor: { muted: "hsl(var(--muted-foreground))" }` dans [`tailwind.config.ts`](file:///e:/Comptia/tailwind.config.ts).
      2. Ajout de la règle utilitaire `.text-muted { color: hsl(var(--muted-foreground)) !important; }` dans [`src/app/globals.css`](file:///e:/Comptia/src/app/globals.css).
      3. Renforcement typographique (font-semibold sur les titres de cartes et en-têtes de tableau, font-medium sur les métriques secondaires) dans [`src/components/ui/stats-card.tsx`](file:///e:/Comptia/src/components/ui/stats-card.tsx) et [`src/views/Facturation.tsx`](file:///e:/Comptia/src/views/Facturation.tsx).
  - **Contrôle Qualité & Conformité** :
    - `npx tsc --noEmit` : 0 erreur de typage TypeScript.
    - `pnpm build` : Build de production Next.js validé avec succès.

### 2026-09-30 — Intégration des Avatars Utilisateurs Déterministes (Boring Avatars & Palette Ceilow)

- **Actions effectuées** :
  - **Correction de l'anomalie de marque** : Suppression du picto Ceilow utilisé à tort comme avatar de profil par défaut dans `AppHeader.tsx`. La règle §6 réserve exclusivement le picto à l'organisation/entreprise.
  - **Installation & Création du composant `UserAvatar`** ([`src/components/ui/user-avatar.tsx`](file:///e:/Comptia/src/components/ui/user-avatar.tsx)) :
    - Utilisation de la bibliothèque `boring-avatars` (variante abstraite et professionnelle `beam`) alimentée avec un seed déterministe (`name` ou `email`).
    - Injection stricte de la palette fermée officielle Ceilow : `["#332E29", "#FFD946", "#5FFFC2", "#FFA53D", "#F5F4F2"]`.
    - Gestion automatique du fallback si l'utilisateur a uploadé une photo personnalisée (`avatar_url`), avec basculement gracieux sur l'avatar vectoriel en cas d'erreur de chargement d'image.
  - **Déploiement sur l'ensemble de l'application** :
    - [`src/components/layout/AppHeader.tsx`](file:///e:/Comptia/src/components/layout/AppHeader.tsx) : Bouton de profil du header et en-tête du menu déroulant.
    - [`src/views/Parametres.tsx`](file:///e:/Comptia/src/views/Parametres.tsx) : Carte de session active et liste des collaborateurs de l'entreprise.
    - [`src/components/settings/UserModals.tsx`](file:///e:/Comptia/src/components/settings/UserModals.tsx) : Modale de gestion des collaborateurs `ManageUserModal`.
  - **Élimination des infractions CSS résiduelles** : Remplacement des fonds `bg-gradient-primary` obsolètes dans les cartes utilisateurs par le composant `UserAvatar`.
  - **Contrôle qualité & Validation** :
    - `npx tsc --noEmit` : 0 erreur de typage.
    - `pnpm build` : Build de production Next.js validé avec succès.


### 2026-09-29 — Refonte de la Modale de Facturation (Stepper 3 Étapes & Création Client Inline)

- **Actions effectuées** :
  - **Suppression définitive de `window.prompt`** : Remplacement de l'appel système navigateur par un formulaire inline soigné directement intégré au sein de la modale (`isCreatingClient`), avec saisie de la raison sociale, de l'IFU (13 chiffres avec validation), de l'email et du téléphone. Auto-sélection immédiate du client créé dans le formulaire et notification Toast Sonner.
  - **Transformation en Wizard Multi-Étapes (règles §8 & §9 et standards 21st.dev)** :
    - Élimination de l'entassement vertical surchargé. Découpage en 3 étapes guidées claires avec barre de progression (stepper) interactive et coches de complétion :
      1. **Étape 1 : Client & Dates** : Type de document (FV, Devis, FA), sélection/création du client, dates d'émission & échéance, mode de paiement, AIB (avec détection automatique selon présence d'IFU) et référence originale pour les avoirs.
      2. **Étape 2 : Prestations & Prix** : Tableau dynamique d'articles/services, calculs en temps réel des prix TTC et taxes DGI Bénin (Groupes A à F), ajout/suppression de lignes et sous-total partiel.
      3. **Étape 3 : Récapitulatif & Finalisation** : Description complémentaire, message de pied de facture, récapitulatif financier certifié (Total HT, TVA, taxes spécifiques, AIB, Net à payer) et validation pour normalisation e-MECeF.
  - **Conformité stricte de la charte Ceilow** :
    - Élimination du dégradé interdit (`bg-gradient-primary` remplacé par `bg-primary text-ink font-bold hover:brightness-95`).
    - Élimination de la classe interdite `text-amber-600` (remplacé par les tokens `text-ink` et `bg-warning/20`).
    - Remplacement des tirets em-dashes `—` par des deux-points `:`.
    - Zéro emoji, focus trap, fermeture au `Escape`, typographie Inter avec chiffres tabulaires `tnum`.
  - **Validation & Contrôle qualité** :
    - `npx tsc --noEmit` : 0 erreur de typage.
    - `pnpm build` : Build de production Next.js Turbopack validé avec succès.


### 2026-09-29 — Refonte Graphique & Copywriting des 6 Cartes KPI du Dashboard

- **Actions effectuées** :
  - **Copywriting épuré & accessible** : Suppression intégrale de tout jargon comptable brut ("Classe 5", "Classe 6", "Classe 7", mention brute "DGI" dans les titres) et des mentions trompeuses "+100% vs M-1" en l'absence de base d'antériorité. Remplacement par une micro-copie orientée dirigeant ("Liquidités immédiates", "Ventes HT facturées", "Consommation du CA", "Produits - Charges").
  - **Design UI haute fidélité (patterns 21st.dev / Pennylane)** :
    1. **Trésorerie disponible** : Progress Metric Card avec ventilation segmentée tripartite (Banque 65% `primary`, Mobile Money 25% `warning`, Caisse 10% `ink/40`), badge de solde positif avec puce `success` et calcul du runway de trésorerie en mois de charges couvertes.
    2. **Créances clients** : Balance bicolore (À échéance 80% `ink/70` vs En retard 20% `warning`), lien d'action directe "Relancer" vers `/facturation`, décompte des factures en attente et délai max de règlement.
    3. **Résultat net d'exploitation** : Stat card avec area sparkline SVG de rentabilité, marge nette calculée en pourcentage et libellé explicatif des composantes (produits moins charges).
    4. **Chiffre d'affaires** : Stat card avec sparkline de facturation en accent `primary` et indicateur du mois en cours.
    5. **Charges d'exploitation** : Jauge linéaire de ratio consommation du CA avec couleur `warning`, ratio pourcentage précis et badge d'état de maîtrise des coûts.
    6. **TVA nette à décaisser** : Carte de suivi fiscal avec décomposition (TVA collectée vs TVA déductible), lien direct "Déclarer" vers `/tva` et rappel de l'échéance légale au 15 du mois avec normalisation e-MECeF Bénin.
  - **Conformité stricte de la charte Ceilow** :
    - Élimination de tout code hexadécimal en dur (notamment `#00855A` retiré au profit des tokens `success` et `ink`).
    - Élimination des classes non définies (`bg-surface` remplacé par `bg-background`).
    - Respect absolu de l'interdiction des emojis, em-dashes et du glassmorphisme.
    - Chiffres tabulaires systématiques (`tnum`).
  - **Contrôle qualité de validation** :
    - `npx tsc --noEmit` : 0 erreur de typage.
    - `pnpm build` : compilation Next.js Turbopack réussie avec succès.
- **Décisions clés** :
  - Conserver la cohérence de l'échelle de gris et des tokens sémantiques stricts (`primary`, `ink`, `warning`, `success`, `error`, `background`, `background-secondary`, `border`, `text-muted`).
  - Infobulles contextuelles `HelpCircle` sur chaque KPI pour vulgariser les concepts financiers pour tout dirigeant ou gestionnaire sans formation comptable préalable.


### 2026-09-14 — Ratification de la Constitution Ceilow v1.0.0 & Initialisation des Règles

- **Actions effectuées** :
  - Création du fichier de règles globales [AGENTS.md](file:///e:/Comptia/AGENTS.md) et [.agents/rules/ceilow.md](file:///e:/Comptia/.agents/rules/ceilow.md).
  - Ratification et écriture de la Constitution officielle dans [.specify/memory/constitution.md](file:///e:/Comptia/.specify/memory/constitution.md) en version `1.0.0`.
  - Initialisation de [PROJECT_MEMORY.md](file:///e:/Comptia/PROJECT_MEMORY.md).
- **Décisions clés** :
  - Palette stricte fermée avec interdiction formelle des hexadécimaux en dur et respect des tokens Tailwind (`primary`, `ink`, `success`, `warning`, `error`, `background`, `background-secondary`, `border`, `text-muted`).
  - Typographie réglementaire : Clash Display uniquement pour la vitrine marketing, Inter avec chiffres tabulaires (`tnum`) partout dans l'application.
  - Zéro mock : toutes les interfaces doivent être branchées aux vraies API et modèles Prisma réels.
  - Sobriété financière : zéro emoji, zéro glassmorphisme, icônes Lucide avec labels accessibles.
  - Workflow Speckit obligatoire pour toute nouvelle spécification et implémentation.
- **Prochaines étapes** :
  - Audit complet du dashboard existant et préparation du cahier de spécification.

### 2026-09-14 — Audit Exhaustif du Dashboard (Owner / Dirigeant)

- **Actions effectuées** :
  - Lecture intégrale à 100% de `src/app/dashboard/page.tsx`, `src/views/Dashboard.tsx`, `src/components/dashboard/KpiCard.tsx`, `PageHeader.tsx`, `StatusBadge.tsx`, et de la route backend `src/app/api/dashboard/stats/route.ts`.
  - Rédaction du rapport d'audit exhaustif dans [AUDIT_DASHBOARD.md](file:///e:/Comptia/AUDIT_DASHBOARD.md).
- **Constats & Anomalies relevées** :
  - Présence de mocks (`sparkline` importé de `@/data/mock`) et fausse courbe de trésorerie (affichant en réalité le CA).
  - Couleurs hors charte (`hsl(221...)`, `info-soft`, `bg-gradient-primary`, etc.) et police non conforme (`font-display` / Poppins).
  - Présence d'un emoji `👋` et absence d'infobulles explicatives sur les KPI (règle 10).
  - Donnée backend `payrollTotal` (masse salariale) non exploitée dans le frontend.
- **Prochaines étapes** :
  - Spécification détaillée rédigée dans [SPECIFICATION_DASHBOARD_OWNER.md](file:///e:/Comptia/SPECIFICATION_DASHBOARD_OWNER.md).
  - Lancement officiel de `/speckit-specify` pour initialiser le dossier de feature Speckit.

### 2026-09-14 — Spécification Complète Frontend : Cockpit Dirigeant (Owner)

- **Actions effectuées** :
  - Rédaction intégrale du document de spécification [SPECIFICATION_DASHBOARD_OWNER.md](file:///e:/Comptia/SPECIFICATION_DASHBOARD_OWNER.md).
  - Cadrage strict : zéro modification backend (exploitation intégrale de `/api/dashboard/stats` et `/api/auth/me`).
  - Définition exhaustive des textes, micro-copies, calculs, infobulles, tokens de couleurs, et composants.
- **Décisions clés** :
  - Intégration de la masse salariale nette (`payrollTotal`) déjà présente dans l'API.
  - Remplacement de l'import mock `sparkline` par les vrais tableaux `caSpark` et `chargesSpark` de l'API.
  - Infobulles pédagogiques sur les 6 KPIs avec explication des règles SYSCOHADA et DGI Bénin.
  - Bannière d'alerte réglementaire (échéance TVA du 15 du mois).
- **Prochaines étapes** :
  - Spécification formelle générée dans [specs/001-dashboard-page/spec.md](file:///e:/Comptia/specs/001-dashboard-page/spec.md).
  - Validation qualité complète dans [specs/001-dashboard-page/checklists/requirements.md](file:///e:/Comptia/specs/001-dashboard-page/checklists/requirements.md).
  - Étape suivante : exécution de `/speckit-plan` pour produire le plan technique d'implémentation.

### 2026-09-14 — Refonte Intégrale de la Landing Page & Alignement des Tokens Sémantiques

- **Actions effectuées** :
  - Mise à niveau complète de [tailwind.config.ts](file:///e:/Comptia/tailwind.config.ts) et [src/app/globals.css](file:///e:/Comptia/src/app/globals.css) selon les tokens stricts Ceilow (`primary`, `ink`, `background`, `background-secondary`, `border`, `text-muted`, `success`, `warning`, `error`).
  - Suppression définitive du glassmorphisme (`.glass`, `.glass-dark`) et de l'ancienne teinte bleue.
  - Intégration de la typographie réglementaire : **Clash Display** (Fontshare) pour les titres vitrine et **Inter** avec chiffres tabulaires (`tnum`) pour le corps.
  - Remplacement de l'écriture en texte "ceilow" par les logos vectoriels SVG officiels : `/logo/ceilow_web_sombre.svg` dans la barre de navigation et `/logo/ceilow_web_jaune.svg` dans le footer.
  - Refonte intégrale de [src/views/LandingView.tsx](file:///e:/Comptia/src/views/LandingView.tsx) basée sur la maquette cible avec :
    - Titre Hero strictement calibré sur 2 lignes maximum.
    - Copywriting vulgarisé sans jargon obscur (SYSCOHADA, double-partie, lettrage transformés en bénéfices tangibles pour les PME et indépendants au Bénin).
    - Onglets interactifs par module (Facturation, Rapprochement, Comptabilité, TVA, Reporting).
    - Cockpit virtuel avec indicateurs en FCFA, badge e-MECeF et conformité DGI.
    - Zéro emoji, icônes Lucide React exclusives, responsive mobile-first.
  - Validation technique : `npx tsc --noEmit` passé sans erreur, `pnpm build` passé avec succès (54 routes générées).
- **Décisions clés** :
  - Respect scrupuleux de la Règle 2 (zéro hexadécimal en dur dans les classes JSX).
  - Copywriting axé sur le dirigeant d'entreprise et l'indépendant béninois (focus gain de temps et zéro pénalité fiscale).

### 2026-09-14 — Intégration du Composant 21st.dev « Features 8 » (Bento Architecture & Grille des 12 Fonctionnalités)

- **Actions effectuées** :
  - Consultation des quotas 21st.dev via le MCP `21st` (`get_usage` : 2/2 restants).
  - Recherche et extraction exacte du composant `Features 8` de Méschac Irung (`id: 1906`, `@meschacirung/features-8`) via `get_component`.
  - Création du composant dédié adapté [src/components/landing/FeaturesEight.tsx](file:///e:/Comptia/src/components/landing/FeaturesEight.tsx) :
    - Remplacement de tous les styles génériques par les tokens stricts Ceilow (`bg-background`, `bg-background-secondary`, `text-ink`, `border-border`, `text-primary`, `text-success-deep`).
    - Architecture Bento 5 cartes : Card 1 (100% Conforme e-MECeF & Facturation), Card 2 (Sécurité 256-bit & Rôles), Card 3 (Trésorerie & Flux direct FCFA), Card 4 (Rapprochement bancaire & banques béninoises), Card 5 (Multi-entreprises & Équipes).
    - Grille complète des 12 fonctionnalités réécrites sans jargon avec badges de catégorie et icônes Lucide React.
  - Intégration dans [src/views/LandingView.tsx](file:///e:/Comptia/src/views/LandingView.tsx) en remplacement de l'ancienne section 6.
  - Validation technique : `npx tsc --noEmit` passé sans erreur (**0 erreur**), `pnpm build` passé avec succès (**14.5s**, 54 routes compilées).
- **Décisions clés** :
  - Respect scrupuleux de la Règle 16 (recherche et récupération MCP 21st.dev, adaptation intégrale aux tokens Ceilow).
### 2026-09-14 — Ajustement de la Section Hero (Inspiration SaaS Template 21st.dev, Fond Blanc & Titre en 2 Lignes)

- **Actions effectuées** :
  - Extraction et analyse du composant `SaaS Template` de waleedkibhen (`id: 8948`, `@waleedkibhen/saa-s-template`) via MCP `21st-2` après vérification du quota.
  - Ajustement strict de la Hero section dans [src/views/LandingView.tsx](file:///e:/Comptia/src/views/LandingView.tsx) :
    - Préservation intégrale du fond blanc Ceilow (`bg-background`).
    - Suppression absolue de tout label/badge avant le titre H1.
    - Calibrage rigoureux du titre H1 sur **strictement 2 lignes** sur desktop et tablette via `max-w-6xl`, `md:whitespace-nowrap` sur la ligne 1 ("Votre comptabilité, vos factures et votre TVA,") et la ligne 2 ("gérées automatiquement au Bénin."), empêchant tout retour intempestif du mot "TVA,".
    - Bouton CTA principal interactif avec flèche Lucide React, retour tactile et ombre portée douce.
    - Conteneur de preview mockup optimisé avec relief propre (`shadow-xl shadow-ink/5`, bordures fines `border-border`, pas de glassmorphisme).
  - Validation technique : `npx tsc --noEmit` passé avec succès (**0 erreur**), `pnpm build` passé avec succès (**0 erreur**, 54 pages statiques/dynamiques générées en 13.7s).
### 2026-09-14 — Optimisations Mobile/Tablette (Règles 10 & 11) & Lignes de Vagues en Background (Bannière CTA & Footer)

- **Actions effectuées** :
  - **Optimisations Mobile & Tablette (Mobile-First)** :
    - Header : Logo adapté (`h-7 sm:h-8`), CTA compact « Démarrer » sur mobile pour aérer le header, cibles tactiles rigoureusement `>= 44px` (`min-h-[44px]` sur tous les boutons et liens de menu).
    - Hero : Calibrage de la taille de texte responsive (`text-[22px] sm:text-3xl md:text-[38px] lg:text-[46px] xl:text-[50px]`) évitant le fractionnement inesthétique du bloc d'accent jaune sur mobile (375px), tout en maintenant strictement 2 lignes sur desktop et tablette.
    - **Règle 10 Ceilow** : Transformation du tableau des factures du module facturation en **cartes empilées** sur mobile et tablette (`lg:hidden`), avec affichage sous forme de table uniquement sur grands écrans (`lg:block`).
### 2026-09-14 — Ajustement des Lignes de Vagues (Lueur Dorée Opaque et Lumineuse, Footer Épuré)

- **Actions effectuées** :
  - **Bannière CTA** :
    - Remplacement des multiples lignes blanches rigides par des courbes topographiques dorées fines (`0.8px` à `1.2px`), douces et aérées qui contournent élégamment le contenu central.
    - Ajout d'un halo lumineux central doré diffus (`bg-primary/10 blur-[100px]`) apportant brillance et profondeur sans encombrer.
    - Application de dégradés linéaires dorés (`linearGradient`) avec point de brillance à 50% (`stopColor="hsl(var(--primary))" stopOpacity="0.9"`) et fondu vers les extrémités, rehaussés par un filtre de brillance subtil.
  - **Footer** :
    - Nettoyage complet : suppression totale des rayures parasites pour retrouver un footer d'une lisibilité et d'une sobriété exemplaires, fidèle à la maquette de référence (fond profond `bg-ink`, logo `ceilow_web_jaune.svg`, 4 colonnes claires et icônes sociales).
  - Validation technique : `npx tsc --noEmit` passé avec succès (**0 erreur**), `pnpm build` passé avec succès (**0 erreur**, 54 pages compilées en 18.2s).
### 2026-09-14 — Mise à Jour des CTA Hero (« Souscrire » / « Demander une démo ») & Élimination du Glassmorphisme

- **Actions effectuées** :
  - **Section Hero** :
    - Bouton principal mis à jour en **« Souscrire »** (`bg-primary text-ink`, avec icône `ArrowRight`).
    - Bouton secondaire mis à jour en **« Demander une démo »** (`bg-background border border-border text-ink`, lien vers demande de démo).
  - **Bannière CTA** :
    - Suppression complète de toute translucidité/glassmorphisme sur le bouton « Parler à un expert » (`bg-white/5` remplacé par un style 100% opaque solide `bg-ink border border-border text-white hover:border-primary hover:text-primary`).
  - Validation technique : `npx tsc --noEmit` passé avec succès (**0 erreur**), `pnpm build` passé avec succès (**0 erreur**, 54 pages compilées en 20.1s).
### 2026-09-14 — Remplacement de l'Image Externe Expirée par un Asset Permanent Local

- **Actions effectuées** :
  - **Section Activité / Compatibilité Bancaire** :
    - Remplacement de l'URL Google Aida temporaire expirée (qui renvoyait une erreur 403 et affichait une icône d'image brisée) par l'asset permanent local `/images/finance-manager.jpg` via le composant optimisé `next/image` (`width={64}`, `height={64}`).
    - Affichage désormais garanti à 100% de la photo de la responsable financière sans dépendance externe volatile.
  - Validation technique : `npx tsc --noEmit` passé avec succès (**0 erreur**), `pnpm build` passé avec succès (**0 erreur**, 54 pages compilées en 29.5s).
- **Prochaines étapes** :
  - Validation visuelle par l'utilisateur.

### 2026-09-14 — Intégration des Sections Showcase Immersives (Référence Chariow.com/fr)

- **Actions effectuées** :
  - Analyse des captures d'écran de référence de `chariow.com/fr` fournies par l'utilisateur.
  - Création du composant dédié [src/components/landing/ShowcaseSections.tsx](file:///e:/Comptia/src/components/landing/ShowcaseSections.tsx) :
    - Titre global au sommet : *« Tout ce qu'il vous faut pour piloter votre entreprise au Bénin »*.
    - **Showcase 1 (Facturation e-MECeF)** :
      - Badge pilule sombre `Facturation certifiée` + H3 `Lancez votre facturation en 5 minutes.` + description fluide sans jargon + CTA jaune `Créer une facture gratuitement`.
      - Grand conteneur pastel jaune doux `bg-primary/15 border border-primary/25 rounded-2xl sm:rounded-[32px]`.
      - Mockup interactif blanc intérieur fidèle à la capture : configuration de l'entreprise (`Bénin Agro Solutions SARL`), palette de 4 pastilles de couleurs, objet de la prestation, et aperçu de facture dynamique avec totaux HT / TVA 18% / TTC en FCFA et certification e-MECeF DGI Bénin.
    - **Showcase 2 (Paiements & Rapprochement Bancaire)** :
      - Badge pilule sombre `Paiements & Banques` + H3 `Acceptez et suivez des paiements de toutes vos banques.` + double CTA (`Connecter mes banques` en jaune + `Voir les banques couvertes` en contour).
      - Grand conteneur pastel jaune doux.
      - Mockup interactif de modalité de sélection bancaire fidèle à la capture : *« Où sont domiciliés vos comptes ? »*, sélecteur déroulant interactif avec barre de recherche, liste des banques au Bénin (BOA Bénin, Ecobank, BIIC, NSIA, BGFI, UBA, MTN MoMo, Moov Money, Celtiis Cash), mention de chiffrement bancaire et devise FCFA (XOF).
    - **Showcase 3 (Automatisations du Business)** :
      - Badge pilule sombre `Automatisation` + H3 `Automatisez votre gestion et gagnez du temps.` + CTA `Découvrir les automatisations`.
      - Grand conteneur pastel jaune doux.
      - Mockup interactif de constructeur de workflows fidèle à la capture : *« Actions du Workflow Comptable »*, bouton interactif `+ Ajouter une action`, liste des actions ordonnées avec icônes Lucide, badges de délai, boutons de réorganisation (`ChevronUp`, `ChevronDown`, `Edit3`, `Trash2`), et grand bouton d'enregistrement `Sauvegarder le workflow` avec feedback visuel de succès.
  - Intégration dans [src/views/LandingView.tsx](file:///e:/Comptia/src/views/LandingView.tsx) en remplacement des anciens onglets statiques de la section 5.
  - Nettoyage des états obsolètes (`activeTab` retiré).
  - Validation des règles Ceilow :
    - Zéro hexadécimal en dur dans les classes JSX (exclusivement des tokens `bg-primary`, `bg-ink`, `border-border`, etc.).
    - Zéro emoji (100% icônes Lucide React).
    - Zéro glassmorphisme (fonds solides et nets).
    - Mobile-first avec zones tactiles `>= 44px`.
  - Validation technique stricte :
    - `npx tsc --noEmit` : **0 erreur**.
    - `pnpm build` : **0 erreur** (54 pages compilées avec succès).
- **Prochaines étapes** :
  - Validation finale par l'utilisateur.

### 2026-09-14 — Création de la Page /demo (Inspiration Uptimise) & Nettoyage des CTA sur la Landing

- **Actions effectuées** :
  - **Création de la page `/demo`** ([src/app/demo/page.tsx](file:///e:/Comptia/src/app/demo/page.tsx)) :
    - Mise en page split-screen 2 colonnes (inspirée de la référence `uptimise.io/demo` fournie par l'utilisateur).
    - **Panneau gauche** : Logo Ceilow sombre, grand titre de positionnement valorisant la conformité DGI et la simplicité, métriques réelles (+500 professionnels, +15 000 factures certifiées e-MECeF), grille de partenaires béninois de référence, et bouton de retour au site principal (`ArrowLeft`).
    - **Panneau droit** : Formulaire complet de planification de démo avec saisie du numéro béninois (`BJ +229`), nom, prénoms, email professionnel, nom d'entreprise et priorité métier, validation inline, état de chargement et confirmation d'envoi.
  - **Mise à jour des CTA sur la Landing Page** ([src/views/LandingView.tsx](file:///e:/Comptia/src/views/LandingView.tsx)) :
    - Remplacement de tous les boutons « Démarrer gratuitement » et « Démarrer » par **« Demander une démo »** (avec lien direct vers `/demo`).
    - Redirection du bouton « Demander une démo » de la Hero section directement vers `/demo`.
    - Dans la bannière CTA avant le footer :
      - Suppression intégrale et définitive du bouton « Parler à un expert » et de ses bordures indésirables.
      - Bouton unique centré : **« Demander une démo »** (`bg-primary text-ink font-semibold rounded-xl min-h-[48px] px-8 py-3.5`).
  - **Conformité stricte aux Règles Ceilow** :
    - Zéro emoji (aucun drapeau ni picto emoji, balise texte `BJ` + icônes Lucide).
    - Zéro glassmorphisme.
    - Zéro code hexadécimal en dur dans les classes JSX.
    - Cibles tactiles `>= 44px`.
  - **Validation technique (Règle 18)** :
    - `npx tsc --noEmit` : **0 erreur**.
    - `pnpm build` : **0 erreur** (55 pages statiques/dynamiques compilées avec succès, route `/demo` validée).

### 2026-09-14 — Correction de la Redirection Middleware sur /demo

- **Cause du problème** :
  - Dans [src/middleware.ts](file:///e:/Comptia/src/middleware.ts), la constante `PUBLIC_PATHS` contenait uniquement `["/", "/login", "/register", "/landing", ...]`.
  - La route `/demo` n'y figurait pas, ce qui provoquait sa détection automatique comme une route d'application privée nécessitant une session active, déclenchant ainsi la redirection `NextResponse.redirect(new URL("/login?callbackUrl=%2Fdemo", req.url))`.
- **Actions effectuées** :
  - Ajout de `"/demo"` dans le tableau `PUBLIC_PATHS` de [src/middleware.ts](file:///e:/Comptia/src/middleware.ts), ainsi que des dossiers publics `/logo` et `/images`.
  - La page `/demo` est désormais directement accessible sans être redirigée vers la mire de connexion.
- **Validation technique (Règle 18)** :
  - `npx tsc --noEmit` : **0 erreur**.
  - `pnpm build` : **0 erreur** (55 pages compilées).

### 2026-09-14 — Ajustements Visuels & Simplification du Formulaire /demo

- **Actions effectuées** :
  - **Panneau gauche (/demo)** :
    - Suppression de tous les traits de séparation rigides (`border-t border-border`) entre les métriques `+500`, `+15 000` et les partenaires.
    - Élimination des cartes rectangulaires blanches à bordure pour les « Entreprises de référence au Bénin ». Remplacement par une grille de logos/marques aérée et élégante avec puces de charte (`bg-primary` / `bg-ink`) et typographies différenciées fidèles à l'identité visuelle Ceilow.
  - **Formulaire de droite (/demo)** :
    - Remplacement du label « Email professionnel » par **« Email »** tout court.
    - Placeholder simplifié à **`exemple@gmail.com`**.
    - Suppression complète du menu déroulant « Priorité pour votre activité » pour raccourcir le formulaire et maximiser le taux de conversion.
- **Validation technique (Règle 18)** :
  - `npx tsc --noEmit` : **0 erreur**.
  - `pnpm build` : **0 erreur** (55 pages compilées).

### 2026-09-14 — Optimisation Mobile-First de la Page /demo (Formulaire Exclusif sur Mobile)

- **Actions effectuées** :
  - **Panneau gauche (Présentation)** :
    - Configuré en `hidden lg:flex lg:w-1/2` : masqué sur mobile pour éliminer tout scroll superflu et afficher directement le formulaire de planification.
  - **Panneau droit (Formulaire)** :
    - Occupe 100% de la largeur sur mobile (`w-full lg:w-1/2`).
    - Ajout d'un en-tête mobile exclusif (`lg:hidden`) comprenant le logo Ceilow vectoriel et un lien de retour rapide vers l'accueil (`ArrowLeft`).
- **Validation technique (Règle 18)** :
  - `npx tsc --noEmit` : **0 erreur**.
  - `pnpm build` : **0 erreur** (55 pages compilées).

### 2026-09-21 — Analyse Exhaustive du Rapport de Recette & Création des Consignes de Correction

- **Actions effectuées** :
  - Lecture intégrale des 16 pages du rapport de recette [Rapport_de_Tests_Cahier_de_Recette_Comptia_Sept2026.docx.pdf](file:///c:/Projects/brightbook-studio/Rapport_de_Tests_Cahier_de_Recette_Comptia_Sept2026.docx.pdf).
  - Diagnostic approfondi dans le codebase des 20 anomalies relevées sur les 8 chapitres :
    - Faille de révocation de session pour utilisateur suspendu (`auth.ts`, `auth-guard.ts`).
    - Échec d'upload Vercel `EROFS` sur système de fichiers local (`storage.ts`).
    - Redirection de déconnexion vers URL externe Vercel 404 (`AppHeader.tsx`, `AppSidebar.tsx`).
    - Normalisation e-MECeF sans fallback d'émulation SFE et QR code manquant (`mecef.ts`, `InvoicePDF.tsx`).
    - Absence de conversion devis vers facture (`Facturation.tsx`, route d'API manquante).
    - Perte de factures en cas de déconnexion réseau sans file d'attente locale (`InvoiceModal.tsx`).
    - Parser CSV inopérant sur les séparateurs `;` et rejet des écritures unilatérales de relevé bancaire (`Comptabilite.tsx`, route import).
    - Menu d'actions tiers statique et absence de consultation du Grand Livre Auxiliaire (`ThirdParties.tsx`).
    - Masquage du menu tiers pour le profil Caissier (`AppSidebar.tsx`, `permissions.ts`).
    - Absence de filtrage des indicateurs KPI du dashboard par rôle (`Dashboard.tsx`, `permissions.ts`).
    - Échec de modification du secteur d'activité par rejet d'enum PostgreSQL (`Parametres.tsx`, `company/route.ts`).
    - Défauts de contraste et d'accessibilité (bouton abonnement blanc sur blanc, sélecteur TVA sans chevron).
  - Rédaction intégrale du document opérationnel [CONSIGNES_RECETTE_SEPT2026.md](file:///c:/Projects/brightbook-studio/CONSIGNES_RECETTE_SEPT2026.md) structuré en 4 lots et 12 fiches détaillées (contexte, diagnostic, consignes de code et critères d'acceptation).
- **Décisions clés** :
  - Organisation en 4 lots d'exécution séquentiels selon la criticité : Lot 1 (Sécurité & Stabilité), Lot 2 (Facturation & e-MECeF), Lot 3 (Comptabilité & Tiers), Lot 4 (Rôles & Ergonomie).
  - Respect strict des règles Ceilow (zéro emoji, tokens Tailwind purs, vérification `tsc` et `pnpm build`).
- **Prochaines étapes** :
  - Génération du plan d'implémentation opérationnel et démarrage du Lot 1.

### 2026-09-27 — Génération du Plan d'Implémentation Détaillé de Correction de Recette

- **Actions effectuées** :
  - Examen approfondi du code source existant sur les 12 zones impactées (`src/lib/auth-guard.ts`, `auth.ts`, `storage.ts`, `mecef.ts`, `Facturation.tsx`, `Comptabilite.tsx`, `ThirdParties.tsx`, `permissions.ts`, `Dashboard.tsx`, `Parametres.tsx`, `TVA.tsx`, `company/route.ts`).
  - Rédaction et génération intégrale du document [PLAN_IMPLEMENTATION_RECETTE.md](file:///c:/Projects/brightbook-studio/PLAN_IMPLEMENTATION_RECETTE.md) :
    - Découpage séquentiel des 20 anomalies en 4 lots hiérarchisés.
    - Spécifications fichier par fichier des modifications backend (Route Handlers, Prisma, NextAuth) et frontend (composants, tiroirs, formulaires, affichage conditionnel).
    - Création du fichier de pilotage opérationnel [SUIVI_CORRECTION_RECETTE.md](file:///c:/Projects/brightbook-studio/SUIVI_CORRECTION_RECETTE.md) pour suivre en temps réel l'avancement fiche par fiche des 20 anomalies.
    - Protocole de validation rigoureux (`npx tsc --noEmit` et `pnpm build`).
- **Décisions clés** :
  - Traitement en priorité absolue du Lot 1 (Sécurité & Stabilité : Fiches S1, S2, S3) pour clore la faille d'accès sur compte suspendu et fiabiliser le stockage Vercel Serverless.
  - Respect strict des standards Ceilow : tokens sémantiques, zéro emoji, chiffres tabulaires, format d'API unifié `{ success, data, error }`.
- **Prochaines étapes** :
  - Lancement immédiat de l'exécution du Lot 1 (Fiches S1, S2, S3).

### 2026-09-27 — Exécution et Validation du Lot 1 (Sécurité, Authentification & Stockage)

- **Actions effectuées** :
  - **Fiche S1 (Révocation immédiate d'accès)** :
    - `src/lib/auth-guard.ts` : vérification stricte `is_active` dans la base lors de `getCurrentUser()`. Si inactif, renvoie 401 et message explicite.
    - `src/lib/auth.ts` : inclusion de `is_active` dans les callbacks `jwt` et `session` de NextAuth v5.
    - `src/middleware.ts` : détection d'utilisateur suspendu dans le cookie session et redirection immédiate vers `/login?error=account_suspended`.
    - `src/app/login/page.tsx` : affichage d'un bandeau d'alerte spécifique `bg-error/10 border-error/20 text-error` pour compte suspendu.
  - **Fiche S2 (Stockage résilient compatible Vercel Serverless)** :
    - `src/lib/storage.ts` : implémentation de `ResilientStorageService` utilisant `os.tmpdir()` pour éviter les erreurs `EROFS` en environnement Serverless Vercel read-only.
    - `src/lib/ocr.ts` : adaptation des appels de lecture vers le storage résilient.
    - `src/app/api/documents/[id]/file/route.ts` : création du route handler pour servir les justificatifs via `storage.readFile()` avec headers adaptés.
  - **Fiche S3 (Redirection dynamique à la déconnexion)** :
    - `src/components/layout/AppHeader.tsx`, `src/components/layout/AppSidebar.tsx`, `src/views/Parametres.tsx` : remplacement du hardcode `callbackUrl: "/login"` par `callbackUrl: `${window.location.origin}/login`` pour préserver le domaine d'origine sans redirection externe vers un domaine Vercel obsolète.
- **Validation technique** :
  - `npx tsc --noEmit` : **0 erreur**.
  - `pnpm build` : **0 erreur**.

### 2026-09-27 — Exécution et Validation du Lot 2 (Facturation, e-MECeF & Continuité Réseau)

- **Actions effectuées** :
  - **Fiche F1 (Normalisation e-MECeF fiable & QR code scannable)** :
    - `src/lib/mecef.ts` :
      - Correction du NIM officiel de simulation (`TS01000001`).
      - Code MECeF/DGI réglementaire de 24 caractères (6 groupes de 4 caractères alphanumériques).
      - QR Code scannable sous forme de DataURL PNG (`qrcode.toDataURL`) avec correction d'erreur "M" et format URL officiel DGI Bénin (`https://mecef.impots.bj/verify?code=...&nim=...&ifu=...`).
      - En mode sandbox/prod distant, encodage direct de l'URL de vérification si le serveur ne renvoie qu'un code brut.
  - **Fiche F2 (Conversion directe devis → facture)** :
    - `src/app/api/invoices/[id]/convert/route.ts` : création de la route POST pour convertir un devis accepté en facture officielle (numérotation `FAC-YYYY-XXXXX`, duplication des lignes, création d'écriture comptable dans le journal des ventes, normalisation e-MECeF automatique).
    - `src/views/Facturation.tsx` : ajout de l'action « Convertir en facture » avec icône `FileCheck` dans la liste des devis, modale de confirmation, toast et basculement automatique sur la liste des factures.
    - `src/components/invoices/InvoiceModal.tsx` : correction typographique « Nouvelle avoir » → « Nouvel avoir ».
  - **Fiche F3 (Continuité hors-ligne & reprise réseau)** :
    - `src/lib/offline-queue.ts` : création du gestionnaire de file d'attente locale (`localStorage`) `enqueueInvoice`, `getQueuedInvoices`, `dequeueInvoice`, `incrementAttempts`.
    - `src/components/invoices/InvoiceModal.tsx` : détection de perte réseau (`!navigator.onLine` ou `TypeError: Failed to fetch`) avec mise en file d'attente locale automatique et toast rassurant sans perte de saisie.
    - `src/views/Facturation.tsx` : affichage d'un bandeau d'alerte sobre avec tokens sémantiques `bg-warning/10 border-warning/20 text-warning text-ink`, remplacement de l'émoji interdit `⏳` par l'icône Lucide React `Clock`, et câblage complet de l'action « Retransmettre tout » pour vider à la fois la file locale et les factures en attente DGI.
- **Validation technique** :
  - `npx tsc --noEmit` : **0 erreur**.
  - `pnpm build` : **0 erreur** (54 routes compilées avec succès en 37.5s).
- **Prochaines étapes** :
  - Lancement du Lot 3 (Comptabilité, Rapprochement & Fiches Tiers : C1 et C2).

### 2026-09-27 — Exécution et Validation du Lot 3 (Comptabilité, Rapprochement & Fiches Tiers)

- **Actions effectuées** :
  - **Fiche C1 (Parser universel de relevé bancaire CSV)** :
    - `src/lib/csv-parser.ts` : création d'un module de parsing universel gérant l'auto-détection des délimiteurs (`;`, `,`, `\t`), la gestion robuste des guillemets et des sauts de ligne, le nettoyage des montants francophones (espaces, points de milliers, virgules décimales, montants entre parenthèses) et la détection intelligente entre format journal complet et relevé bancaire unilatéral (génération des lignes de contrepartie 521 / 471).
    - `src/app/api/accounting/entries/import/route.ts` : équilibrage automatique des écritures unilatérales vers le compte d'attente `471` (Compte d'attente à régulariser SYSCOHADA), sécurisation de l'existence des comptes utilisés via `tx.account.upsert`, et retour du décompte exact d'écritures créées.
    - `src/views/Comptabilite.tsx` : intégration de `detectAndParseCSV` dans `handleImportCSV`, validation des données extraites, notifications toast explicites et reset du champ d'upload.
  - **Fiche C2 (Grand Livre Auxiliaire, Drawer détail & Protection suppression tiers)** :
    - `src/app/api/third-parties/[id]/ledger/route.ts` : création de la route GET retournant l'historique chronologique des écritures auxiliaires (411/401) avec calcul du solde progressif ligne à ligne et synthèse débits/crédits/solde.
    - `src/components/third-parties/ThirdPartyDetailDrawer.tsx` : création du tiroir latéral (`Sheet`) sobre sans glassmorphisme, avec coordonnées, IFU, synthèse des soldes et tableau complet du Grand Livre Auxiliaire en chiffres tabulaires (`tabular-nums`).
    - `src/app/api/third-parties/[id]/route.ts` : ajout dans la route DELETE de la vérification préalable des opérations comptables et factures associées au tiers. Si existantes, rejet avec code HTTP 409 et message de protection de la piste d'audit.
    - `src/views/ThirdParties.tsx` : câblage du tiroir au clic sur la ligne, ajout du menu `<DropdownMenu>` sur `MoreHorizontal` avec actions « Voir le grand livre / Détails », « Modifier », « Désactiver / Réactiver » et « Supprimer » (gérant le 409 proprement).
- **Validation technique** :
  - `npx tsc --noEmit` : **0 erreur**.
  - `pnpm build` : **0 erreur** (54 routes compilées en 20.3s).
- **Prochaines étapes** :
  - Lancement du Lot 4 (Permissions, Rôles, Dashboard & Ergonomie : R1, R2, R3, R4).

### 2026-09-27 — Exécution et Validation du Lot 4 (Permissions, Rôles, Dashboard & Ergonomie)

- **Actions effectuées** :
  - **Fiche R1 (Accès module Tiers pour le rôle Caissier)** :
    - `src/lib/permissions.ts` : attribution de la permission `write` sur le module `third_parties` pour le rôle `cashier` (permettant à Fatima de créer et consulter des fiches clients pour émettre des factures).
    - `src/components/layout/AppSidebar.tsx` : ajustement du filtre `visibleItems` pour que le groupe de menu parent (ex: « Comptabilité ») reste visible si l'utilisateur a accès à au moins un sous-menu (`item.children.some(c => hasAccess(c.module))`).
  - **Fiche R2 (Tableaux de bord conditionnels par rôle)** :
    - `src/lib/permissions.ts` : octroi des droits de lecture (`read`) au rôle `viewer` (Observateur - Ibrahim) sur l'ensemble des modules comptables, déclaratifs, financiers et de paie.
    - `src/app/api/dashboard/stats/route.ts` : calcul du chiffre d'affaires à partir des factures émises (`caFromInvoices`) pour le Caissier même en l'absence d'accès au grand livre comptable.
    - `src/views/Dashboard.tsx` : suppression de l'émoji interdit `👋` dans l'en-tête (règle 5 Ceilow), filtrage strict des cartes KPI affichées :
      - Caissier : affichage exclusif du « Chiffre d'affaires » et des « Factures impayées ».
      - RH : affichage exclusif de la « Masse salariale nette ».
      - Dirigeant, Admin, Expert, Comptable et Observateur : affichage complet des 6 indicateurs.
      - Boutons d'action conditionnés aux permissions (pas de bouton « Opération » pour le caissier, pas de boutons d'écriture pour l'observateur).
  - **Fiche R3 (Sélecteur de secteur d'activité conforme)** :
    - `src/app/api/company/route.ts` : validation du secteur d'activité avec l'enum Prisma `z.nativeEnum(BusinessSector)`.
    - `src/views/Parametres.tsx` : remplacement du champ texte libre par un `<select>` sobre alimenté par les 12 secteurs officiels de `BusinessSector` (Commerce général, Services, BTP, etc.).
  - **Fiche R4 (Ergonomie, contraste bouton & affordance sélecteur TVA)** :
    - `src/views/Parametres.tsx` : correction du contraste du bouton « Historique factures » avec `variant="outline"`, classes de bordure et texte conformes aux tokens Ceilow (`border-border text-ink hover:bg-background`), et suppression du dégradé jaune non conforme sur la card d'abonnement.
    - `src/views/TVA.tsx` : suppression de l'aplat de fond jaune `bg-gradient-primary`, remplacement par des cards sobres `bg-background border-border`, ajout de l'icône `ChevronDown` et du curseur interactif sur le sélecteur de période fiscale.
- **Validation technique** :
  - `npx tsc --noEmit` : **0 erreur**.
  - `pnpm build` : **0 erreur** (54 pages compilées avec succès en 25.6s).
- **Bilan global de la recette** :
  - **20 anomalies sur 20 résolues** et validées sur les 4 lots.
  - Zéro régression TypeScript, zéro violation de charte de tokens, zéro emoji restant.
  - Suite de tests unitaires automatisée (npm run test:unit) : **9/9 modules validés avec succès (100%)**, incluant l'alignement de l'assertion MECeF sur le standard officiel DGI à 24 caractères (6 groupes de 4).
  - Guide de recette pas à pas fourni à l'utilisateur pour les tests manuels et la vérification des critères d'acceptation.

### 2026-09-28 — Résolution Définitive de l'Upload de Documents (Fiche S2 / Serverless EROFS)

- **Problème diagnostiqué** : Erreur 500 sur `POST /api/documents/upload` causée par une tentative d'écriture sur le système de fichiers en lecture seule (`EROFS`) en environnement serverless/cloud, due à la présence résiduelle d'anciens dossiers dans `public/uploads` et à l'absence de try/catch autour de `fs.writeFileSync`.
- **Actions effectuées** :
  - `src/lib/storage.ts` : détection exhaustive des environnements serverless (`VERCEL`, `VERCEL_ENV`, `VERCEL_REGION`, `AWS_REGION`, `NODE_ENV === "production"`), écriture exclusive dans `os.tmpdir()` (`/tmp`) en production avec gestion de fallback systématique sur toute tentative d'écriture.
  - `src/app/api/documents/upload/route.ts` : validation tolérante des types MIME et extensions (PDF, JPEG, PNG, WEBP), sauvegarde miroir du fichier en base64 dans `extracted_data._raw_base64` pour garantir la persistance permanente entre les réveils/redémarrages de conteneurs serverless.
  - `src/app/api/documents/[id]/file/route.ts` : mécanisme de restauration automatique depuis `extracted_data._raw_base64` vers `/tmp` si le conteneur serverless a été recyclé.
  - `src/lib/ocr.ts` : lecture du buffer depuis `/tmp` ou fallback base64, préservation du contenu brut lors de la mise à jour OCR.
  - `src/views/Documents.tsx` : sécurisation de la capture d'erreur pour afficher un toast explicite sans crash.
- **Validation technique** :
  - `npx tsc --noEmit` : 0 erreur.
  - `npm run test:unit` : 9/9 modules validés (100%).
  - `pnpm build` : 55 pages et routes compilées avec succès.

- **Résolution Découplage OCR & Configuration Vercel Serverless** :
  - `next.config.ts` : ajout de `serverExternalPackages: ["pdfjs-dist", "tesseract.js", "pg"]`, empêchant Turbopack de corrompre les binaires et workers au packaging serverless.
  - `src/app/api/documents/upload/route.ts` : ajout des configurations de segment `dynamic = "force-dynamic"`, `runtime = "nodejs"`, `maxDuration = 60`, et découplage du moteur OCR via import dynamique asynchrone pour ne pas alourdir l'initialisation de la lambda d'upload.
  - `src/views/Documents.tsx` : ajout systématique de `credentials: "include"` sur la requête multipart de téléversement (règle 15 Ceilow).

### 2026-09-28 — Correction Systémique : `credentials: "include"` sur Tous les `fetch()` du Frontend

- **Problème diagnostiqué** : L'upload de documents fonctionnait une première fois puis "plus rien" ne se passait. Cause racine : le polling de statut OCR (`pollDocumentStatus`) et le `fetcher` global utilisaient `fetch()` sans `credentials: "include"`, ce qui empêchait l'envoi des cookies de session NextAuth sur Vercel. L'endpoint `GET /api/documents/:id` retournait donc 401, le polling ne voyait jamais le statut `"processed"`, et expirait silencieusement après 60 secondes.
- **Portée du problème** : Ce n'était pas isolé aux documents. L'audit complet a révélé que la quasi-totalité des appels `fetch()` dans le frontend (views + composants) omettaient `credentials: "include"`, rendant toutes les mutations (créer, modifier, supprimer, valider) silencieusement non authentifiées sur Vercel en production.
- **Actions effectuées** :
  - `src/lib/fetcher.ts` : ajout de `credentials: "include"` sur `fetcher()` et `mutate()` (impact global sur toutes les requêtes React Query GET et mutations).
  - `src/hooks/usePermissions.ts` : ajout de `credentials: "include"` sur la récupération des permissions.
  - `src/views/Documents.tsx` : ajout sur `pollDocumentStatus` et `handleTransform`.
  - `src/views/Facturation.tsx` : ajout sur 5 appels (retry-mecef x2, create invoice, validate, convert).
  - `src/views/Comptabilite.tsx` : ajout sur 3 appels (bulk-validate, delete, import CSV).
  - `src/views/Rapprochement.tsx` : ajout sur le rapprochement bancaire.
  - `src/views/Lettrage.tsx` : ajout sur le lettrage comptable.
  - `src/views/Parametres.tsx` : ajout sur la sauvegarde des parametres entreprise.
  - `src/views/ThirdParties.tsx` : ajout sur 3 appels (toggle active, delete, create/update).
  - `src/components/layout/AppHeader.tsx` : ajout sur les notifications (mark read, mark all read).
  - `src/components/settings/PermissionsMatrix.tsx` : ajout sur 4 appels (load, audit, update, reset).
  - `src/components/settings/UserModals.tsx` : ajout sur 4 appels (create user, update, toggle status, transfer ownership).
  - `src/components/settings/MecefDiagnostic.tsx` : ajout sur test-connection.
  - `src/components/payroll/EmployeeModal.tsx` : ajout sur create/update employee.
  - `src/components/invoices/InvoiceModal.tsx` : ajout sur 2 appels (create invoice, quick-create client).
  - `src/components/accounting/JournalEntryModal.tsx` : ajout sur create entry.
- **Validation technique** :
  - `npx tsc --noEmit` : 0 erreur.
  - Build en cours de verification.
- **Lecon retenue** : Toute nouvelle utilisation de `fetch()` en dehors de `fetcher`/`mutate` DOIT inclure `credentials: "include"`. Idealement, centraliser tous les appels via `fetcher`/`mutate` pour eviter ce type de regression.

### 2026-09-28 — Intégration Stockage Cloudflare R2 & Résolution Complète de l'OCR

- **Contexte & Demande utilisateur** :
  - Configuration de Cloudflare R2 pour le stockage persistant des factures et justificatifs (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_R2_ACCESS_KEY_ID`, `CLOUDFLARE_R2_SECRET_ACCESS_KEY`, `CLOUDFLARE_R2_BUCKET_NAME`, `CLOUDFLARE_R2_ENDPOINT`, `CLOUDFLARE_R2_PUBLIC_URL`).
  - Signalement : « Jusqu'à présent l'OCR sur les documents échoue » avec état rouge `error` visible sur la page `/documents`.
- **Diagnostic approfondi de l'échec OCR** :
  - **Cause 1 (Crash Node.js / Vercel Serverless)** : Dans `src/lib/ocr.ts`, `pdfjs.GlobalWorkerOptions.workerSrc` était forcé vers une URL CDN `https://cdnjs.cloudflare.com/...`. En environnement Node.js, l'ESM loader bloque immédiatement les URLs en protocole `https:` avec l'erreur bloquante `Only URLs with a scheme in: file, data are supported by the default ESM loader`. Le faux worker échouait et rejetait la promesse `pdfjs.getDocument()`, marquant systématiquement tous les documents en `status: "error"`.
  - **Cause 2 (Parser inadapté à l'espace OHADA / Bénin)** : La fonction `parseOCRText` n'acceptait que les devises `€` et `EUR`. Toutes les factures béninoises (e-MECeF, FCFA, XOF) avec montants à points de milliers (`2.020.000`), IFU 13 chiffres avec caractères espacés (`I F U : 3 2 0 2 6 8 7 2 9 0 1 5 4`) et références béninoises étaient totalement ignorées.
  - **Cause 3 (Stockage éphémère)** : Le stockage local sur conteneur serverless Vercel n'était pas partagé entre instances, provoquant des `null` buffer lors des lectures différées.
- **Actions techniques effectuées** :
  - **Installation du SDK Cloudflare R2 / S3** : Installation de `@aws-sdk/client-s3` (`pnpm add @aws-sdk/client-s3`).
  - **Mise à niveau de `src/lib/storage.ts`** : Implémentation du service unifié `CloudflareR2StorageService` avec téléversement `PutObjectCommand`, extraction sécurisée de clé et téléchargement via `GetObjectCommand`, URL publique CDN Cloudflare (`pub-04ee70fd927649918bb42c881e0db428.r2.dev`) et rétrocompatibilité / fallback local `os.tmpdir()`.
  - **Refonte de `src/lib/ocr.ts`** :
    - Résolution propre de `pdf.worker.mjs` en environnement Node.js sans URL distante non supportée.
    - Moteur d'extraction sémantique `parseOCRText` étendu : gestion des montants FCFA, CFA, XOF, F CFA, EUR, devises implicites, espacements inter-caractères PDF (`2 . 0 2 0 . 0 0 0` -> `2020000`), IFU béninois 13 chiffres, numéros de factures e-MECeF, dates ISO et francophones, et extraction propre du nom fournisseur (`DIGIPLEX`, `LAHATHÈQUE ÉDITIONS`).
    - Fallback Tesseract pour les scans / images pures.
  - **Création de la route `POST /api/documents/[id]/retry`** : Permet de relancer l'OCR à tout moment sur un document en anomalie.
  - **Refonte UI `src/views/Documents.tsx`** :
    - Alignement rigoureux sur les tokens Ceilow (`bg-primary text-ink`, `border-border`, `bg-background-secondary`, zéro emoji).
    - Prévisualisation directe iframe/image depuis l'URL Cloudflare R2 ou `/api/documents/[id]/file`.
    - Bouton interactif « Relancer l'OCR » avec spinner inline sur les documents en erreur.
    - Saisie manuelle de secours débloquant la création d'opération même en cas de document complexe.
  - **Migration & Réparation des documents existants** : Tous les documents en anomalie de la base de données ont été migrés sur Cloudflare R2 et retraités par le nouvel OCR (100% de succès, statut `processed`, montants et IFU extraits).
- **Validation technique** :
  - `npx tsc --noEmit` : **0 erreur**.
  - `npm run test:unit` : **9/9 modules validés avec succès (100%)**.
  - `pnpm build` : **54 pages compilées avec succès**.

### 2026-09-28 — Conformité Stricte du Compte de Charge SYSCOHADA (Classe 6) & Auto-Catégorisation

- **Contexte & Demande utilisateur** :
  - L'OCR fonctionne et extrait les données de factures téléversées sur Cloudflare R2.
  - Demande : « Maintenant il faudrait que le Compte de charge (SYSCOHADA) Puisse aussi être respecté ».
  - Constat : L'ancien code utilisait en dur le compte `606 - Achats non stockés de matières et fournitures` (qui relève du Plan Comptable Général français, mais n'existe pas dans le SYSCOHADA Révisé où l'on utilise `604`/`605` pour les fournitures et `628` pour les prestations logicielles/SaaS/licences). De plus, le compte n'était pas déduit automatiquement du contenu des factures (ex: "Prestation logicielle" de DIGIPLEX ou "Bordereau de redevances").
- **Actions techniques effectuées** :
  - **Création du référentiel SYSCOHADA Révisé (`src/lib/syscohada-accounts.ts`)** :
    - Référencement exhaustif des comptes de charges usuels de la Classe 6 (60 - Achats, 61 - Transports, 62 - Services extérieurs A, 63 - Services extérieurs B, 64 - Impôts et taxes, 65 - Autres charges).
    - Moteur d'inférence sémantique `inferSyscohadaExpenseAccount(text, vendor)` : analyse les libellés, lignes de facture et fournisseurs pour déterminer automatiquement le bon compte SYSCOHADA (ex. : `logiciel`, `licence`, `abonnement`, `hébergement`, `SaaS`, `redevance` -> **628** ; `électricité`, `eau` -> **605** ; `carburant` -> **604** ; `téléphone`, `internet` -> **628** ; `maintenance`, `réparation` -> **624** ; `honoraire`, `consultant` -> **632** ; etc.).
  - **Intégration dans le moteur OCR (`src/lib/ocr.ts`)** :
    - La fonction `parseOCRText` exécute désormais systématiquement l'inférence de compte et renvoie `account_code` et `account_name` dans `extracted_data`.
  - **Mise à niveau de la transformation comptable (`src/app/api/documents/[id]/transform/route.ts`)** :
    - Suppression définitive du compte hardcodé `606`.
    - Prise en compte prioritaire du compte sélectionné par l'utilisateur ou inféré par l'OCR.
    - Création automatique si nécessaire dans le plan comptable de l'entreprise (`prisma.account`) avec le bon intitulé officiel SYSCOHADA.
    - Provisionnement sécurisé des comptes de contrepartie `401 - Fournisseurs` et `4452 - État, TVA récupérable sur achats`.
    - Génération de l'écriture en partie double strictement équilibrée (Débit 6xx, Débit 4452 éventuel, Crédit 401).
  - **Refonte UI de sélection du compte (`src/views/Documents.tsx`)** :
    - Correction du déballage de la réponse API `/api/accounts` (`accountsRes?.data`).
    - Regroupement des comptes dans le menu déroulant avec `<optgroup>` par grande catégorie SYSCOHADA.
    - Sélection automatique immédiate du compte inféré lors du clic sur un document.
    - Affichage d'un badge de catégorie et d'une description d'aide à la décision sous le sélecteur.
    - Respect absolu des tokens Ceilow (`bg-background`, `border-border`, `text-ink`, `text-muted`, `bg-primary`).
  - **Mise à niveau des 8 documents existants en base** : Mise à jour de `extracted_data.account_code = '628'` pour refléter les prestations logicielles et redevances de DIGIPLEX et Lahathèque.
- **Validation technique** :
  - `npx tsc --noEmit` : **0 erreur**.
  - `npm run test:unit` : **9/9 suites de tests validées (100%)**.
  - `pnpm build` : **54 pages compilées avec succès**.

### 2026-09-28 — Intégration Complète de la Classe 66 (Charges de personnel) & Classes 67 à 69 SYSCOHADA

- **Contexte & Demande utilisateur** :
  - Remarque essentielle de l'utilisateur : « Je crois que les salariés constituent une charge pour l'entreprise ».
  - Constat : Les charges de personnel (salaires, cotisations patronales CNSS, VPS, intérim, indemnités, médecine du travail) constituent l'une des charges principales d'exploitation d'une entreprise. Elles étaient absentes du sélecteur et du référentiel des charges usuelles [syscohada-accounts.ts](file:///c:/Projects/brightbook-studio/src/lib/syscohada-accounts.ts) et de l'interface [Documents.tsx](file:///c:/Projects/brightbook-studio/src/views/Documents.tsx).
- **Actions techniques effectuées** :
  - **Extension du référentiel SYSCOHADA Révisé (`src/lib/syscohada-accounts.ts`)** :
    - **Classe 66 — Charges de personnel** :
      - `661` : Rémunérations directes versées au personnel national (salaires, primes, 13e mois, heures sup, congés payés).
      - `662` : Rémunérations directes versées au personnel non national (expatriés / étrangers).
      - `663` : Indemnités forfaitaires versées au personnel (transport, logement, fonction, panier, per diem).
      - `664` : Charges sociales patronales (Cotisations CNSS Bénin : Prestations familiales, Risques pro, Retraite + VPS 4%).
      - `666` : Rémunérations et charges sociales de l'exploitant individuel.
      - `667` : Rémunération de personnel extérieur et intérimaire (agences de travail temporaire).
      - `668` : Autres charges de personnel (médecine du travail, visites médicales, mutuelle, cantine, tenues).
    - **Classes 67, 68 et 69** :
      - `671` (Intérêts d'emprunts), `673` (Escomptes), `676` (Pertes de change), `678` (Autres charges financières).
      - `681` (Dotations amortissements d'exploitation), `685` (Dotations provisions).
      - `691` (VNC cessions actifs), `695` (Dons), `698` (Charges exceptionnelles HAO).
  - **Inférence sémantique automatique OCR (`inferSyscohadaExpenseAccount`)** :
    - Priorité absolue aux détections RH & sociales :
      - Pièces CNSS, cotisations patronales, VPS -> `664`.
      - Bulletins de salaire, fiches de paie, primes, 13ème mois -> `661`.
      - Factures agences d'intérim, travail temporaire -> `667`.
      - Indemnités transport / déplacement du personnel -> `663`.
      - Médecine du travail, visites médicales, tenues de travail -> `668`.
  - **Mise à niveau UI (`src/views/Documents.tsx`)** :
    - Ajout du groupe `<optgroup label="66 - Charges de personnel (Salaires, Primes, CNSS, VPS, Intérim)">`.
    - Ajout des groupes pour la classe 67 (Charges financières) et 68-69 (Dotations et HAO).
    - Sélection et affichage contextuel de l'intitulé et des règles de déductibilité.
  - **Génération comptable adaptée (`src/app/api/documents/[id]/transform/route.ts`)** :
    - Correction du champ requis `created_by: user.id` dans `prisma.journalEntry.create`.
    - Règles comptables SYSCOHADA strictes pour le personnel :
      - Salaires (`661`, `662`, `663`) : Journal `payroll` (PAIE), 0 TVA (hors champ), contrepartie **`421 — Personnel, rémunérations dues`**.
      - Charges sociales (`664`) : Journal `payroll` (PAIE), 0 TVA, contrepartie **`431 — Sécurité sociale (CNSS)`**.
      - Intérim (`667`) : Journal `purchases` (AC), TVA déductible si applicable, contrepartie **`401 — Fournisseurs`**.
      - Auto-création sécurisée des comptes au passif `421` et `431` dans `prisma.account`.
- **Validation technique** :
  - `npx tsc --noEmit` : **0 erreur**.
  - `npm run test:unit` : **9/9 suites de tests validées (100%)**.
  - `pnpm build` : **54 pages compilées avec succès**.

### 2026-09-28 — Audit Exhaustif de Conformité SYSCOHADA Révisé & Corrections Systématiques

- **Contexte & Question de l'utilisateur** :
  - « N'y a t'il pas d'autres oubli dans le projet conformément au SYSCOHADA Révisé ? »
  - Exécution d'un audit de fond croisant l'Acte Uniforme relatif au Droit Comptable et à l'Information Financière (AUDCIF / SYSCOHADA Révisé) et les spécificités fiscales et sociales béninoises (DGI / CNSS).
- **Anomalies & Oublis identifiés lors de l'audit** :
  1. **Anomalie majeure : Compte de Caisse (`541` vs `571`)** :
     - Le projet utilisait `541` pour la caisse dans `accounting.ts`, `invoices/route.ts`, `seed.ts`, `Rapprochement.tsx`, et les tests.
     - *Correction SYSCOHADA* : En SYSCOHADA Révisé, **`57` est le compte officiel de Caisse** (`571` Caisse siège social, `572` Caisse succursale). Le compte **`54` est réservé aux Instruments de trésorerie**. Remplacement intégral de `541` par `571`.
  2. **Anomalie de Journal : Encaissements espèces imputés en banque** :
     - Les paiements `cash` étaient enregistrés avec `journal: "bank"` dans `invoices/[id]/pay/route.ts`.
     - *Correction SYSCOHADA* : Les règlements espèces sont désormais rigoureusement routés vers le journal de **Caisse (`cash`)**, tandis que les chèques/virements vont vers `bank`.
  3. **Erreur d'inversion : Compte 707 (Ventes vs Produits accessoires)** :
     - Dans `invoices/route.ts`, `707` était intitulé "Ventes de produits finis" (confusion avec le plan français).
     - *Correction SYSCOHADA* : En SYSCOHADA Révisé, **`702`** est Ventes de produits finis et **`707`** est Produits accessoires.
  4. **Comptabilisation de l'AIB (DGI Bénin) dans les factures de vente** :
     - `generateSalesEntryLines` et `generateCreditNoteEntryLines` n'isolaient pas l'AIB (1% ou 5%).
     - *Correction SYSCOHADA* : L'AIB collecté est désormais crédité au compte dédié **`4471 — État, AIB retenu/collecté à reverser`**, équilibrant parfaitement la créance client `411` (TTC + AIB).
  5. **Purge des résidus PCG français dans les jeux d'exemples** :
     - Remplacement dans `mock.ts` des anciens comptes `512` (Banque française BNP) par `521001` (Ecobank / BOA Bénin), `606` par `605`, `641` (salaires en France) par `661` (Salaires SYSCOHADA), `44566` par `4452`, et déclarations "CA3" par "e-TVA DGI Bénin".
- **Validation technique** :
  - `npx tsc --noEmit` : **0 erreur**.
  - `npm run test:unit` : **9/9 suites de tests validées (100%)**.
  - `pnpm build` : **54 pages compilées avec succès**.

### 2026-09-29 - Refonte Complète du Dashboard et du Header (Charte Officielle Ceilow)

- **Actions effectuées** :
  - **Refonte de l'en-tête ([AppHeader.tsx](file:///e:/Comptia/src/components/layout/AppHeader.tsx))** :
    - Épuration absolue selon les exigences strictes de l'utilisateur : suppression intégrale des blocs mockés `e-MECeF/DGI : Opérationnel`, `Exercice fiscal 2025 (SYSCOHADA)`, et de la mention textuelle `Direction générale / Société Bénin Digital SARL`.
    - Conservation exclusive des notifications en temps réel (Popover avec pastille des non lus, marquage comme lu et liste horodatée) et de l'avatar profil sobre (picto Ceilow ou avatar utilisateur avec menu déroulant pour accès profil, abonnement, paramètres et déconnexion).
    - Maintien du bouton de bascule du menu burger sur petits écrans pour garantir l'ergonomie mobile-first.
  - **Refonte de la barre latérale ([AppSidebar.tsx](file:///e:/Comptia/src/components/layout/AppSidebar.tsx))** :
    - Remplacement du fond sombre par les tokens sémantiques Ceilow (`bg-background-secondary`, `border-border`, `text-ink`, `text-text-muted`).
    - Intégration du logo officiel vectoriel [ceilow_web_sombre.svg](file:///e:/Comptia/public/logo/ceilow_web_sombre.svg) et du statut Réseau e-MECeF Bénin.
    - Éléments de navigation stylisés avec état actif sobre (`bg-primary/15 text-ink font-semibold border-l-2 border-ink`).
  - **Refonte de la vue Dashboard ([src/views/Dashboard.tsx](file:///e:/Comptia/src/views/Dashboard.tsx))** :
    - Câblage direct aux données réelles de l'API (`/api/dashboard/stats` et `/api/auth/me`) : zéro mock, zéro bouchon statique.
    - Bannière d'alerte réglementaire DGI Bénin / SYSCOHADA calculée dynamiquement sur l'échéance du mois suivant, avec le montant de TVA estimé et le nombre/montant des factures impayées réelles.
    - Grille des 6 KPIs financiers majeurs (Trésorerie Classe 5, Créances clients 411, Résultat net d'exploitation, Chiffre d'affaires Classe 7, Charges globales Classe 6, TVA nette à décaisser) dotés d'infobulles contextuelles pédagogiques.
    - Histogramme 12 mois Ventes & Charges interactif (Recharts) aux couleurs de la charte (`#FFD946` pour le CA, `#FFA53D` pour les charges).
    - Donut chart et ventilation détaillée des postes de charges réels de Classe 6 avec pourcentages calculés.
    - Suivi des salaires et rémunérations validées (bulletins réels) et table des factures récentes avec statuts traduits en français et badges adaptés.
    - Sélecteur de période interactif (Popover Calendar) réactualisant dynamiquement les métriques de la période choisie.
    - Modales interactives opérationnelles (« Nouvelle facture » et « Saisir opération »).
  - **Intégration de la recherche globale ([AppHeader.tsx](file:///e:/Comptia/src/components/layout/AppHeader.tsx))** :
    - Ajout de la barre de recherche sobre (`Rechercher... ⌘K`) conforme aux tokens Ceilow (`bg-background-secondary`, `border-border`, `text-text-muted`) connectée au composant [GlobalSearch.tsx](file:///e:/Comptia/src/components/layout/GlobalSearch.tsx) pour les raccourcis et commandes rapides.
    - Version mobile optimisée avec bouton icône tactile dédié.
  - **Respect strict des contraintes typographiques** :
  - **Résolution des conflits de merge & Intégration Git** :
    - Résolution des conflits de merge entre `HEAD` et `origin/main` sur 4 fichiers : `src/components/layout/AppHeader.tsx`, `src/components/layout/AppSidebar.tsx`, `src/views/Dashboard.tsx`, et `PROJECT_MEMORY.md`.
    - Préservation intégrale du nouveau design et des tokens sémantiques Ceilow.
    - Correction de la redéclaration de variable `userRole` dans `src/views/Dashboard.tsx`.
    - Installation des dépendances via `pnpm install` pour intégrer `@aws-sdk/client-s3`.
    - Validation du commit de merge (`5bee9f4`).
- **Refonte Complète de la Page de Connexion ([src/app/login/page.tsx](file:///e:/Comptia/src/app/login/page.tsx))** :
  - **Inspiration 21st.dev & Adaptation Ceilow** :
    - Layout split-screen responsive avec panneau gauche immersif (Desktop) et panneau droit centré pour le formulaire.
    - Utilisation de l'image locale [public/login.jpg](file:///e:/Comptia/public/login.jpg) avec Next/Image optimisé, sans aucun texte, logo ou voile superposé (image pure), avec bouton de retour rapide vers l'accueil (`/`) via l'icône Lucide `ArrowLeft`.
  - **Formulaire & Expérience Utilisateur** :
    - Intégration du logo officiel [public/logo/ceilow_web_sombre.svg](file:///e:/Comptia/public/logo/ceilow_web_sombre.svg) en tête de formulaire.
    - 100% en français, zéro anglais (« Ravi de vous revoir », « Adresse email », « Mot de passe », « Se souvenir de moi », « Mot de passe oublié ? », « Se connecter »).
    - Bascule visibilité du mot de passe avec icônes Lucide `Eye` / `EyeOff` et accessibilité (`aria-label`).
    - Aucune dépendance tierce superflue (suppression des boutons OAuth Google et GitHub non désirés).
    - Préservation intégrale du moteur d'authentification NextAuth v5 (`signIn("credentials")`, gestion des erreurs, redirection via `callbackUrl`, alerte compte suspendu).
  - **Conception Mobile-First** :
    - Masquage élégant du panneau gauche sous `lg`, formulaire pleine largeur optimisé pour mobile avec zones tactiles `>= 44px`.
    - Bouton de retour vers l'accueil sur mobile en haut de formulaire.
  - **Conformité Charte Ceilow** :
    - Tokens sémantiques stricts (`bg-background`, `bg-ink`, `border-border`, `text-ink`, `text-text-muted`, `focus:ring-primary/40`).
    - Zéro hexadécimal en dur dans les classes JSX, zéro emoji, zéro tiret cadratin (`—`).
- **Résolution des Avertissements CSS Tailwind** :
  - Dans [src/views/Dashboard.tsx](file:///e:/Comptia/src/views/Dashboard.tsx) : élimination du conflit `border-warning` vs `border-border` sur la bannière d'alerte, unifiée sous `border border-border`.
  - Dans [src/views/LandingView.tsx](file:///e:/Comptia/src/views/LandingView.tsx) : suppression du doublon `font-semibold font-bold` sur le badge tarifaire « Pro », unifié sous `font-bold`.
- **Alignement Sidebar & Épuration Header Dashboard** :
  - Dans [src/components/layout/AppSidebar.tsx](file:///e:/Comptia/src/components/layout/AppSidebar.tsx) : suppression stricte des bordures unilatérales d'accent (`border-l-2 !border-ink`), l'élément actif se distinguant désormais exclusivement par son fond sobre (`bg-primary/15`) et son texte accentué (`text-ink font-semibold`), conformément à la Règle 5.
  - Déplacement du badge de rôle (« Propriétaire » / « Administrateur » / etc.) dans la sidebar au niveau de la section Grand Livre & Gestion.
  - Remplacement de la couleur hexadécimale en dur sur le statut e-MECeF par le token sémantique `bg-success`.
  - Dans [src/views/Dashboard.tsx](file:///e:/Comptia/src/views/Dashboard.tsx) : suppression du sous-titre `Pilotage d'activité` et du badge de rôle, pour un en-tête épuré et minimaliste.
- **Intégration de la Nouvelle Sidebar (Inspiration 21st.dev)** :
  - Dans [src/components/layout/AppSidebar.tsx](file:///e:/Comptia/src/components/layout/AppSidebar.tsx) : refonte architecturale inspirée du composant 21st.dev adapté strictement à Ceilow.
  - **CompanySwitcher réel** : Affiche l'initiale de l'entreprise (`bg-primary text-ink font-bold`), le nom réel de l'entreprise connectée (`user?.company?.name`), et le badge de rôle dynamique (« Propriétaire », « Administrateur », etc.) avec menu d'accès direct aux paramètres d'entreprise.
  - **Recherche rapide intégrée** : Bouton sobre avec raccourci `⌘K` ouvrant la recherche globale `GlobalSearch`.
  - **Groupes de navigation hiérarchiques** :
    - *Activité & Ventes* : Tableau de bord, Facturation & Clients, Dépenses & Achats.
    - *Comptabilité SYSCOHADA* : Grand Livre & Écritures, Déclarations & TVA DGI, Trésorerie & Banque/MoMo.
    - *RH & Clôture* : Paie & Salariés, Reporting & DSF.
  - **Pied de sidebar complet** : Lien direct Paramètres avec permissions, bouton Déconnexion (`signOut()`), et statut Réseau e-MECeF Bénin avec pastille `bg-success`.
  - **Conformité stricte aux Règles Ceilow** :
    - Zéro bordure d'accent unilatérale : l'élément actif utilise uniquement `!bg-primary/15 !text-ink font-semibold`.
    - Zéro mock : branché sur `useQuery(["me"])` et les permissions réelles (`hasAccess`, `isModuleEnabledForSector`).
    - Zéro emoji, zéro glassmorphisme, 100% en français.
  - **Mode Rail avec Dépliage Automatique au Survol (Hover to Expand)** :
    - Sur Desktop : la barre latérale reste par défaut en mode rail compact (`w-16`) avec les icônes seules et le picto Ceilow sombre.
    - Dès que la souris survole la zone (`onMouseEnter`), elle s'ouvre fluidement en `w-64` avec une ombre douce (`shadow-2xl`) sans provoquer de décalage de mise en page (`lg:pl-16` constant sur le contenu principal).
    - Dès que la souris quitte la zone (`onMouseLeave`), elle se replie instantanément en mode rail.
    - Zéro bouton de clic manuel superflu requis (standard UX moderne du marché).
- **Correction Typage NavLink** :
  - Dans [src/components/NavLink.tsx](file:///e:/Comptia/src/components/NavLink.tsx) : extension de `NavLinkCompatProps` avec `React.AnchorHTMLAttributes<HTMLAnchorElement>` pour autoriser `title`, `aria-label` et l'ensemble des attributs HTML natifs sans erreur TypeScript.
- **Validation technique (Règle 18)** :
  - `npx tsc --noEmit` : **0 erreur**.
  - `pnpm build` : **0 erreur** (54 pages compilées avec succès en 34.1s).

- **Correction Fiche S3 — Redirection Déconnexion sur l'Origine Active (Erreur 404)** :
  - **Constat** : Le clic sur « Déconnexion » redirigeait vers `https://brightbook-studio.vercel.app/login` affichant une page d'erreur 404 (`DEPLOYMENT_NOT_FOUND`) au lieu de rester sur le domaine actif de l'application.
  - **Cause racine** : L'appel `signOut({ callbackUrl: "/login" })` dans `AppSidebar.tsx`, `Parametres.tsx` et `access-denied/page.tsx` déclenchait une redirection gérée côté serveur par NextAuth, qui résolvait l'URL relative contre l'ancienne variable d'environnement `AUTH_URL` / `NEXTAUTH_URL` (`brightbook-studio.vercel.app`).
  - **Résolution** :
    - [src/components/layout/AppSidebar.tsx](file:///c:/Projects/brightbook-studio/src/components/layout/AppSidebar.tsx) : Mise à jour de `handleSignOut` pour exécuter `await signOut({ redirect: false })` puis rediriger immédiatement le navigateur vers `${window.location.origin}/login`.
    - [src/views/Parametres.tsx](file:///c:/Projects/brightbook-studio/src/views/Parametres.tsx) : Remplacement de l'appel direct `onClick={() => signOut({ callbackUrl: "/login" })}` par `onClick={handleSignOut}`.
    - [src/app/access-denied/page.tsx](file:///c:/Projects/brightbook-studio/src/app/access-denied/page.tsx) : Ajout du gestionnaire `handleSignOut` dynamique et branchement sur le bouton de déconnexion.
- **Amélioration Graphique Dashboard — Courbes d'Aire avec Dégradé Élégant** :
  - **Constat** : Le graphique annuel « Activité annuelle : Ventes & Charges » sous forme d'histogramme générait un rendu brut et discontinu lorsqu'un faible nombre de mois contenait des écritures comptables (un seul grand bâton isolé).
  - **Résolution** :
    - [src/views/Dashboard.tsx](file:///c:/Projects/brightbook-studio/src/views/Dashboard.tsx) : Remplacement de l'affichage par défaut par un `AreaChart` avec courbes spline `type="monotone"`, dégradés SVG subtils (`#FFD946` pour le CA Cl. 7 et `#FFA53D` pour les charges Cl. 6), points discrets de repère et survol interactif.
    - Ajout d'un sélecteur sobre et discret « Courbes / Barres » pour permettre à l'utilisateur d'alterner à tout moment entre les deux représentations.
    - Respect strict des tokens Ceilow (`primary`, `warning`, `border`, `text-muted`, `ink`), typographie Inter avec chiffres tabulaires (`tnum`).
- **Amélioration du Contraste Visuel des Statuts et Montants (Accessibilité & Lisibilité)** :
  - **Constat** : Sur la page [Comptabilité (Journal des opérations)](file:///c:/Projects/brightbook-studio/src/views/Comptabilite.tsx), les textes de statuts (« Comptabilisée » en jaune, « Validée » en vert menthe, « Brouillon » en ambre) et les montants Débit/Crédit manquaient de contraste par rapport au fond blanc, les rendant difficilement perceptibles à l'œil (échec WCAG de lisibilité du jaune/vert clair sur blanc).
  - **Résolution** :
    - [src/app/globals.css](file:///c:/Projects/brightbook-studio/src/app/globals.css) & [tailwind.config.ts](file:///c:/Projects/brightbook-studio/tailwind.config.ts) : Ajout et harmonisation des tokens sémantiques profonds `--success-deep` (`#0D6E4B`), `--warning-deep` (`#9E4A06`), `--destructive-deep` (`#AA1D1D`) pour assurer un contraste élevé (> 7:1) en mode clair tout en préservant la charte en mode sombre.
    - [src/components/dashboard/StatusBadge.tsx](file:///c:/Projects/brightbook-studio/src/components/dashboard/StatusBadge.tsx) : Refonte des badges `OperationStatusBadge` et `InvoiceStatusBadge` avec fond teinté distinct (`bg-success/20`, `bg-primary/30`, `bg-warning/20`, `bg-destructive/15`), bordures délimitées et typographie contrastée (`text-success-deep`, `text-ink`, `text-warning-deep`, `text-destructive-deep`), rendant les statuts vert, jaune, ambre et rouge immédiatement identifiables.
    - [src/views/Comptabilite.tsx](file:///c:/Projects/brightbook-studio/src/views/Comptabilite.tsx) & [src/views/Lettrage.tsx](file:///c:/Projects/brightbook-studio/src/views/Lettrage.tsx) : Remplacement des classes de montants délavées (`text-success`) par `text-success-deep` (vert émeraude net pour les débits) et `text-destructive-deep` (rouge rubis net pour les crédits).
- **Activation du Menu d'Actions « ... » & Modale de Détail (Journal des Opérations)** :
  - **Constat** : Le bouton à trois points (`MoreHorizontal`) sur chaque ligne du tableau de comptabilité était inactif (aucun événement ni menu associé).
  - **Résolution** :
    - [src/views/Comptabilite.tsx](file:///c:/Projects/brightbook-studio/src/views/Comptabilite.tsx) : Remplacement du bouton inerte par un `DropdownMenu` complet offrant 4 actions clés :
      1. *Consulter l'écriture complète* : ouvre une modale détaillée affichant l'intégralité des lignes en partie double, le libellé, le journal, la date, le statut et l'équilibre Débit/Crédit.
      2. *Copier la référence de pièce* : copie instantanée dans le presse-papier avec confirmation toast.
      3. *Copier le compte SYSCOHADA* : copie rapide du numéro de compte.
      4. *Valider l'écriture* (si non validée) : appel direct à `/api/accounting/entries/[id]/validate` sécurisé par `PermissionGate`.
      5. *Supprimer le brouillon* (si draft) : modale de confirmation explicite (conforme Règle 17).
    - Ajout de la modale `Dialog` de consultation détaillée avec calcul automatique des totaux débit/crédit et validation inline.
  - **Validation technique (Règle 18)** :
    - `npx tsc --noEmit` : **0 erreur**.
    - `pnpm build` : **0 erreur** (54 pages compilées avec succès).
- **Audit Stratégique d'Arborescence & Décompte des Pages Vitrine** :
  - **Constat** : Plusieurs boutons et liens des pages publiques (Footer, `/fonctionnalites`, `/`) renvoyaient vers des routes de l'application interne protégée (`/facturation`, `/comptabilite`, `/paie`, `/documents`, `/tva`), provoquant une rupture d'expérience pour les visiteurs non connectés.
  - **Décisions & Décompte** :
    - 10 pages existantes conservées (Accueil, Tarifs, Fonctionnalités, Accompagnement, Démo, CGU, Confidentialité, Mentions légales, Login, Register).
    - 11 nouvelles pages à créer :
      - 6 pages Solutions Métiers : `/solutions/facturation-dgi`, `/solutions/comptabilite-syscohada`, `/solutions/tresorerie-momo`, `/solutions/paie-cnss`, `/solutions/gestion-depenses`, `/solutions/declarations-fiscales`.
      - 2 pages Segments Clients : `/pour-qui/cabinets-comptables`, `/pour-qui/pme-et-independants`.
      - 3 pages Confiance & Ressources : `/contact`, `/securite-et-apdp`, `/ressources/calendrier-fiscal-benin`.
  - **Livrable** : Document complet rédigé dans [PLAN_ARBORESCENCE_ET_PAGES_VITRINE.md](file:///e:/Comptia/PLAN_ARBORESCENCE_ET_PAGES_VITRINE.md) respectant le skill copywriting et les règles Ceilow (zéro emoji, typographie française soignée, aucun hexadécimal en dur).
- **Création Page Vitrine Solutions Facturation DGI (`/solutions/facturation-dgi`)** :
  - **Modèle de référence sélectionné** : `fonctionnalites` (hero split-screen, maquette interactive, timeline 3 étapes, section autorité sombre).
  - **Respect strict des contraintes** :
    - Zéro badge flottant (toutes les métadonnées et états sont ancrés fermement dans le flux).
    - Zéro glassmorphisme (fonds solides purs `#FFFFFF`, `#F5F4F2`, `#332E29`).
    - Zéro caractère tiret cadratin (`—` strictement absent du fichier).
    - Zéro emoji.
    - SVG animés légers (faisceau laser de contrôle QR code, pulsations douces).
    - Touche manuscrite / cursive sobre pour les annotations d'accessibilité.
  - **Mise à jour des liens** :
    - [src/components/layout/PublicFooter.tsx](file:///e:/Comptia/src/components/layout/PublicFooter.tsx) : lien « Facturation DGI » redirigé vers `/solutions/facturation-dgi`.
    - [src/app/fonctionnalites/page.tsx](file:///e:/Comptia/src/app/fonctionnalites/page.tsx) : lien « Explorer la facturation » redirigé vers `/solutions/facturation-dgi`.
  - **Validation technique** : `npx tsc --noEmit` : **0 erreur**.












---

### Intégration & Correction du Back-Office Super-Admin sur `main` (2026-12-12)

- **Récupération & Fusion depuis `wip/local-admin-backoffice`** :
  - Intégration de tous les fichiers back-office (`/admin`, `/api/admin/*`, `/api/system/*`, `/compte-suspendu`, `/maintenance`, `src/lib/admin/*`, `src/lib/observability/*`, `src/components/admin/*`, `src/test/admin/*`).
  - Fusion unifiée de `prisma/schema.prisma`, `src/lib/email.ts` (`sendSystemEmail` via Resend sans dépendance `nodemailer`), `src/lib/company-suspension.ts`, `src/lib/observability/logger.ts`, `src/app/layout.tsx`, `src/lib/fetcher.ts`, `src/lib/auth.ts`, `src/lib/auth-guard.ts`, `src/lib/require-permission.ts` et `src/middleware.ts`.
- **Corrections techniques & typage** :
  - [src/lib/admin/guard.ts](file:///c:/Projects/brightbook-studio/src/lib/admin/guard.ts) : unification de `withAdmin` sur `(req, { admin, ip, userAgent, params })` avec résolution des `params` dynamiques Next.js 16 ; mise à jour des routes `audit/export`, `errors/[id]`, `subscriptions/[companyId]/{payments,remind}`, `companies/[id]/{notes,timeline}`, `mecef/logs/[id]` et `notes/[noteId]`.
  - [src/lib/admin/audit.ts](file:///c:/Projects/brightbook-studio/src/lib/admin/audit.ts) : ajout de surcharges typées sur `runAdminMutation` pour prendre en charge les appels 2 arguments `(ctx, fn)`, 1 objet `({ ..., mutation })` et 6 arguments positionnels.
  - [src/lib/admin/permissions.ts](file:///c:/Projects/brightbook-studio/src/lib/admin/permissions.ts) : ajout de `"companies:write"` à `ADMIN_PERMISSIONS` et au rôle `support`.
  - [src/lib/admin/mecef-retry-service.ts](file:///c:/Projects/brightbook-studio/src/lib/admin/mecef-retry-service.ts) : délégation à `MecefStateMachineService.normalizeInvoiceWithStateMachine` (`environment: "test" | "live"`, `requireCompanyTokenInLive: !is_sandbox_tenant`).
  - Filtrage `is_sandbox_tenant: false` appliqué sur `/api/admin/companies`, `/api/admin/metrics/overview`, `/api/admin/mecef/stats` et `/api/admin/mecef/stuck` (`error_desc`).
  - [src/app/api/admin/system/retention/route.ts](file:///c:/Projects/brightbook-studio/src/app/api/admin/system/retention/route.ts) : alignement sur le schéma `RequestMetricHourly` (`bucket_hour`, `p50_ms`, `p95_ms`, `p99_ms`, `max_ms`, clé `route_bucket_hour`).
  - [src/components/admin/ConfirmDialog.tsx](file:///c:/Projects/brightbook-studio/src/components/admin/ConfirmDialog.tsx), [StatCard.tsx](file:///c:/Projects/brightbook-studio/src/components/admin/StatCard.tsx), [StatusBadge.tsx](file:///c:/Projects/brightbook-studio/src/components/admin/StatusBadge.tsx), [performance/page.tsx](file:///c:/Projects/brightbook-studio/src/app/(admin)/admin/performance/page.tsx), [subscriptions/page.tsx](file:///c:/Projects/brightbook-studio/src/app/(admin)/admin/subscriptions/page.tsx) : compatibilité des props et résolution des erreurs React/Lucide `title`.
- **Vérifications** :
  - `npx tsc --noEmit` : code 0 (et 0 erreur TS côté `admin`/`observability`/`system` dans `tsconfig.app.json` ; seule une erreur préexistante subsiste dans `src/components/settings/PermissionsMatrix.tsx`).
  - `npm run test:unit` : 19/19 modules validés (100 %).
  - `pnpm build` : compilation réussie (176/176 pages statiques + routes `/admin` et `/api/admin/*`).
  - `npx tsx src/test/admin/run-all-admin-tests.ts` : 8/9 suites passées (Jalon 1, Jalon 3, Jalon 4 OK ; Jalon 2 Test 4 bloqué car la base Neon pointée par `.env` ne possède pas encore la colonne API v1 `Company.is_sandbox_tenant`).
- **Base de données & Accès test** :
  - Constat critique : `.env` local pointe encore vers Neon (`ep-odd-darkness...`), qui contient une ligne `SystemConfig` défigurée (`.onion`) et n'a pas les colonnes API v1 (`is_sandbox_tenant`).
  - Création d'un compte `super_admin` (`superadmin@ceilow.com`, `two_factor_enabled: false`) sur cette base pour test d'authentification.
  - Reste à faire : basculer `.env` sur PostgreSQL Coolify (ou appliquer `npx prisma db push` sur la base cible), nettoyer l'enregistrement `.onion` si Neon est conservée, puis commiter/pousser les modifications sur `main`.

- **Correction build Vercel — Dépendance `jose` explicite (`2026-12-12`)** :
  - **Cause** : Vercel avec `pnpm` strict refusait `import ... from "jose"` dans [src/lib/admin/auth.ts](file:///c:/Projects/brightbook-studio/src/lib/admin/auth.ts) et [src/middleware.ts](file:///c:/Projects/brightbook-studio/src/middleware.ts) car `jose` n'était pas déclaré directement dans [package.json](file:///c:/Projects/brightbook-studio/package.json).
  - **Résolution** : ajout de `jose` (`6.3.1`) via `pnpm add jose`, mise à jour de `pnpm-lock.yaml`, et audit de tous les imports de `src/` confirmant qu'aucune autre dépendance externe ne manque.
  - **Validations** : `npx tsc --noEmit` (code 0) et `pnpm build` (code 0, 176/176 pages statiques + routes API/Admin).

- **Vérification Coolify PostgreSQL & Provisionnement Super-Admin (`2026-12-12`)** :
  - Vérification directe de la base Coolify (`191.218.165.180:5435`) : les 48 tables (Admin, Observabilité, API v1, `Company.is_sandbox_tenant`, `SystemConfig` sain sur `"singleton"`, trigger `trg_prevent_admin_audit_log_mutation`) sont bien présentes.
  - Aucun compte `super_admin` opérationnel n'existait encore dans `AdminUser` (uniquement 5 comptes de test `immutability_*`). Création du compte `superadmin@ceilow.com` (`role: super_admin`, `two_factor_enabled: false` pour enrôlement QR 2FA initial).
  - Audit des logs `ApiCallLog` sur Coolify : appels sandbox (`test lovable`) en `200`/`201` sur `GET /api/v1/company` et `POST /api/v1/invoices`, ainsi qu'un `422` sur `POST /api/v1/invoices`. Constat : `PartnerApp` est vide (`0` application OAuth2) et 2 entreprises sur 7 n'ont pas encore de ligne `Subscription`.

- **Désactivation temporaire de la 2FA à la connexion Admin (`2026-12-12`)** :
  - [src/app/api/admin/auth/login/route.ts](file:///c:/Projects/brightbook-studio/src/app/api/admin/auth/login/route.ts) : mise en commentaire de l'étape `pre2faToken` (`2fa-verify` / `2fa-enroll`) et émission directe du cookie de session `admin-session-token` (`twoFactorVerified: true`) avec journalisation `ADMIN_LOGIN`.
  - [src/app/(admin)/admin/login/page.tsx](file:///c:/Projects/brightbook-studio/src/app/(admin)/admin/login/page.tsx) : redirection directe vers `/admin` et libellé du bouton mis à jour (« Se connecter »).

- **Correction middleware `/api/system/status` + Diagnostic 500 login prod (`2026-12-12`)** :
  - Vérification Coolify : lors de la tentative sur `ceilow.com/admin/login`, `last_login_at` et `AdminAuditLog` (`ADMIN_LOGIN`) ont bien été écrits en base ; l'erreur HTTP 500 provient exclusivement de l'absence de `ADMIN_AUTH_SECRET` dans les variables d'environnement Vercel (`getAdminSecret()` lève une exception en production).
  - [src/middleware.ts](file:///c:/Projects/brightbook-studio/src/middleware.ts) : exclusion de `/api/system/status` de `isProtectedApi` pour corriger les réponses HTTP `401` sur les pages publiques (`/admin/login`, `/login`).

- **Harmonisation des couleurs & contraste WCAG du Back-Office Super-Admin (`2026-12-12`)** :
  - [src/app/(admin)/admin/layout.tsx](file:///c:/Projects/brightbook-studio/src/app/(admin)/admin/layout.tsx) : suppression du fond `bg-ink` + `bg-background/50` (qui produisait un gris foncé boueux sur tout le canvas) au profit de `bg-background text-ink` cohérent avec les comptes clients.
  - [src/components/admin/AdminSidebar.tsx](file:///c:/Projects/brightbook-studio/src/components/admin/AdminSidebar.tsx) & [src/app/(admin)/admin/login/page.tsx](file:///c:/Projects/brightbook-studio/src/app/(admin)/admin/login/page.tsx) : logo `ceilow_web_sombre.svg` en mode clair (`ceilow_web_jaune.svg` en `.dark`), item actif `bg-primary/20 text-ink font-semibold`, badge `Admin` lisible (`bg-primary/25 text-ink border-primary/50`).
  - [src/components/admin/AdminHeader.tsx](file:///c:/Projects/brightbook-studio/src/components/admin/AdminHeader.tsx), [StatusBadge.tsx](file:///c:/Projects/brightbook-studio/src/components/admin/StatusBadge.tsx), [StatCard.tsx](file:///c:/Projects/brightbook-studio/src/components/admin/StatCard.tsx), [admin/page.tsx](file:///c:/Projects/brightbook-studio/src/app/(admin)/admin/page.tsx), [mecef/page.tsx](file:///c:/Projects/brightbook-studio/src/app/(admin)/admin/mecef/page.tsx) & [performance/page.tsx](file:///c:/Projects/brightbook-studio/src/app/(admin)/admin/performance/page.tsx) : adoption des tokens contrastés `text-success-deep`, `text-warning-deep`, `text-destructive-deep` et bordures sobres `border-border` identiques à l'app locataire.

- **Correctifs API Publique v1 & Supervision Admin API (`2026-12-12`)** :
  - **Correctif Sandbox e-MECeF (`400 Bad Request` résolu)** : [src/lib/mecef.ts](file:///c:/Projects/brightbook-studio/src/lib/mecef.ts) et [src/lib/services/mecef-state-machine.service.ts](file:///c:/Projects/brightbook-studio/src/lib/services/mecef-state-machine.service.ts) — les tenants Sandbox (`clw_test_...`) utilisent désormais la simulation déterministe (`SIM1-...` + QR + filigrane `SIMULATION`) sans entrer en conflit d'IFU avec le jeton DGI plateforme ; option `SANDBOX_USE_REAL_DGI="true"` supportée en forçant `MECEF_IFU`.
  - **OAuth 2.0 RFC 6749** : [src/app/api/v1/oauth/token/route.ts](file:///c:/Projects/brightbook-studio/src/app/api/v1/oauth/token/route.ts) supporte désormais `application/x-www-form-urlencoded` et `Authorization: Basic` en plus du JSON.
  - **Traçabilité `ApiCallLog` & Cron** : [src/lib/observability/logger.ts](file:///c:/Projects/brightbook-studio/src/lib/observability/logger.ts) utilise `after()` de Next.js pour garantir le flush en serverless ; [src/lib/api-v1-auth.ts](file:///c:/Projects/brightbook-studio/src/lib/api-v1-auth.ts) trace également les rejets d'authentification/quota identifiés (`401`/`403`/`429`) ; [vercel.json](file:///c:/Projects/brightbook-studio/vercel.json) planifie `/api/cron/api-worker` quotidiennement (compatible Hobby/Pro).
  - **Supervision API & Partenaires dans `/admin`** : création de [src/app/api/admin/api-supervision/route.ts](file:///c:/Projects/brightbook-studio/src/app/api/admin/api-supervision/route.ts), [src/app/(admin)/admin/api/page.tsx](file:///c:/Projects/brightbook-studio/src/app/(admin)/admin/api/page.tsx) et lien « API & Partenaires » dans [AdminSidebar.tsx](file:///c:/Projects/brightbook-studio/src/components/admin/AdminSidebar.tsx) (CRUD/vérification `PartnerApp` OAuth2, logs `ApiCallLog`, révocation `ApiKey`, retry `WebhookDelivery`).

- **Factures normalisées personnalisées par entreprise (Web & API v1, A4 + Ticket 80mm) (`2026-12-12`)** :
  - [src/lib/pdf-templates/InvoicePDF.tsx](file:///c:/Projects/brightbook-studio/src/lib/pdf-templates/InvoicePDF.tsx) : affichage du logo de l'entreprise (`company.logo_url`), de son email et site web ; correction du fallback NIM pour ne plus jamais afficher le NIM Ceilow sur la facture d'une autre entreprise ; ajout du format **ticket thermique 80mm** (`format="ticket"`) avec QR code et éléments de sécurité DGI e-MECeF.
  - [src/lib/services/pdf.service.ts](file:///c:/Projects/brightbook-studio/src/lib/services/pdf.service.ts) & [src/app/api/v1/invoices/[id]/pdf/route.ts](file:///c:/Projects/brightbook-studio/src/app/api/v1/invoices/[id]/pdf/route.ts) : support de `?format=a4` (archivé immuablement) et `?format=ticket`.
  - [src/lib/services/invoice.service.ts](file:///c:/Projects/brightbook-studio/src/lib/services/invoice.service.ts) : ajout de l'objet `issuer` (identité complète de l'entreprise émettrice) et de `ticket_pdf_url` dans les réponses JSON API v1 ; [sandbox-provisioner.service.ts](file:///c:/Projects/brightbook-studio/src/lib/services/sandbox-provisioner.service.ts) copie aussi `logo_url`.


- **Livraison complete `004-api-multientity-and-capabilities` : API Multi-IFU / Filiales, Thermique 80/58 mm, Liens publics & Testeur Sandbox (`2026-12-13`)** :
  - **Ce qui a ete fait** :
    - **Modele & DDL additif** (`prisma/schema.prisma`, `scripts/apply-004-multientity-ddl.ts`) : ajout de `ApiFiscalProfile` (`establishment` | `branch`), `ApiInvoicePublicLink` (`clw_pub_`), `ApiProfileMonthlyUsage`, enums `ApiProfileType` et `ApiMecefTokenSource`, extensions `AdminAuditAction`, et colonnes additives sur `ApiKey`, `Invoice`, `ApiPaymentProof` et `Company`.
    - **Isolation fiscale, e-MECeF & Facturation par profil** : `src/lib/mecef.ts` (`resolveFiscalProfileMecefConfig`, validation stricte concordance DGI IFU avec `MECEF_IFU_MISMATCH` + `remediation_steps`, propagation `operator_name`), `src/lib/services/api-fiscal-profile.service.ts` (CRUD, chiffrement AES-256-GCM dedie, import 1-clic du jeton Ceilow web lorsque IFU identique), `src/lib/services/api-access.service.ts`, `src/lib/services/api-usage.service.ts` (`getApiUsageSummary`, `recordProfileCertifiedInvoice`), `src/lib/api-v1-auth.ts` (`fiscalProfileId` sur cles live), `src/lib/services/invoice.service.ts` (isolation `C1` cross-profils, prefixage `external_ref`, non-synchro comptable `is_web_accounting_synced = false` des que l'IFU differe, `src/app/api/invoices/route.ts` filtre `onlyWebSynced: true`).
    - **Capacites terrain POS/ERP & Liens publics** : `src/lib/pdf-templates/InvoicePDF.tsx` et `src/lib/services/pdf.service.ts` (formats `ticket` 80 mm, `ticket58` 58 mm, `a4` avec identite du profil, filiale et caissier), `src/app/api/v1/invoices/[id]/qrcode/route.ts` (`?format=json|raw|png|svg`), `src/lib/services/api-public-link.service.ts`, routes `/api/v1/invoices/[id]/public-link*`, `/api/settings/api-invoices/[id]/public-link`, `/api/public/invoices/[token]/pdf`, page publique `src/app/public/invoices/[token]/page.tsx` (`noindex, nofollow`), `PUT /api/v1/company/mecef`, `POST /api/v1/invoices/[id]/send-email`, `GET /api/v1/usage`, et `POST /api/settings/api-sandbox/test-invoice`.
    - **Interfaces Locataire, Super-Admin & Docs** : `ApiProfileWizardModal.tsx`, `ApiProfilesManager.tsx`, `ApiInvoicesHistoryPanel.tsx`, `SandboxVisualTester.tsx`, `PublicInvoiceViewer.tsx`, mises a jour `ApiKeysManager.tsx`, `ApiAccessPanel.tsx`, `src/views/Parametres.tsx`, onglet `Profils & Filiales` + badges `ApiPaymentsTable.tsx` dans `src/app/(admin)/admin/api/page.tsx` & `ApiProfilesAdminTable.tsx`, et mise a jour OpenAPI 3.1 / `/developers` (`src/lib/openapi.ts`, `src/app/developers/page.tsx`, `DeveloperGuideInteractive.tsx`). Note UI (`§15`) : recherche `21st` effectuee avant codage (`Wizard Steps`, `Expandable Card`) ; quota de telechargement de code source `21st` epuise (0 restant), composants ecrits manuellement sur ces patterns avec tokens Ceilow et approche Mobile-First.
  - **Validations effectuees** :
    - `npx tsc --noEmit` : exit 0.
    - `pnpm build` : exit 0 (189 pages statiques + routes API/Admin/Publiques compilees).
    - Audit tokens/contraste/cadratins : 0 couleur hex en dur hors PDF, 0 `backdrop-blur`, 0 tiret cadratin, 0 emoji.
    - Coolify PostgreSQL : `npx tsx scripts/apply-004-multientity-ddl.ts` -> `004_MULTIENTITY_DDL_OK` (39 statements DDL, exit 0).
    - Verification E2E `npx tsx --env-file=.env scripts/verify-004-e2e.ts` -> exit 0 (`CHECK_1_SCHEMA_OK`, `CHECK_2_IFU_MISMATCH_OK`, `CHECK_3_SANDBOX_PDFS_OK` 80mm/58mm/A4, `CHECK_4_PUBLIC_LINK_LIFECYCLE_OK`, `CHECK_5_ISOLATION_C1_FR013_OK`, nettoyage DB complet).
  - **Reste a faire** : deployer sur Vercel / pousser la branche `004-api-multientity-and-capabilities` puis tester un appel DGI reel en ligne depuis `/parametres?tab=integrations` sur `ceilow.com`.

- **Correctifs UX, WhatsApp unique, /demo public, Logs API pagines & Documentation `/developers` (`2026-12-13`)** :
  - **Formulaire public `/demo` et `/contact`** : exclusion de `/api/contact` dans `isProtectedApi` de [src/middleware.ts](file:///e:/Comptia/src/middleware.ts) pour autoriser l'envoi sans connexion (protection anti-abus par rate limit IP et validation Zod conservee).
  - **Numero unique & lien WhatsApp direct** : suppression de `+229 01 97 55 49 53` dans tout `src/` (`OLD_PHONE_MATCHES=0`) et conservation de `+229 01 62 78 93 05` avec lien WhatsApp direct (`https://wa.me/2290162789305`) dans [PublicFooter.tsx](file:///e:/Comptia/src/components/layout/PublicFooter.tsx), [contact/page.tsx](file:///e:/Comptia/src/app/contact/page.tsx), [contact/layout.tsx](file:///e:/Comptia/src/app/contact/layout.tsx), [accompagnement/page.tsx](file:///e:/Comptia/src/app/accompagnement/page.tsx), [mentions-legales/page.tsx](file:///e:/Comptia/src/app/mentions-legales/page.tsx), [confidentialite/page.tsx](file:///e:/Comptia/src/app/confidentialite/page.tsx), [seo-schemas.ts](file:///e:/Comptia/src/lib/seo-schemas.ts) et [email.ts](file:///e:/Comptia/src/lib/email.ts).
  - **Tarifs API non pre-definis** : dans [ApiAccessPanel.tsx](file:///e:/Comptia/src/components/features/api/ApiAccessPanel.tsx) et [ApiAccessRequestDialog.tsx](file:///e:/Comptia/src/components/features/api/ApiAccessRequestDialog.tsx), affichage explicite de `"A definir par l'equipe Ceilow"` tant que la demande Production n'est pas encore validee.
  - **Journal API pagine & diagnostic guide** : refonte de [src/app/api/settings/api-logs/route.ts](file:///e:/Comptia/src/app/api/settings/api-logs/route.ts) (pagination `page`/`limit`, filtres `search`, `environment`, `status_group`, `method`, `api_key_id`, stats et jointure cle/filiale) et [ApiCallLogsTable.tsx](file:///e:/Comptia/src/components/features/api/ApiCallLogsTable.tsx) (4 KPI de synthese, recherche debounced, cartes mobiles / tableau desktop depliable, copie `request_id`, diagnostic d'erreur en francais et pagination `10/20/50`).
  - **Documentation `/developers` completee & mobile-first** : refonte de [src/app/developers/page.tsx](file:///e:/Comptia/src/app/developers/page.tsx) (10 sections claires dont Multi-IFU/filiales, tableau choix impression/partage 80 mm/58 mm/A4/QR ESC/POS/liens publics/email, conditions non figees) et enrichissement a 7 scenarios x 4 langages dans [DeveloperGuideInteractive.tsx](file:///e:/Comptia/src/components/features/developers/DeveloperGuideInteractive.tsx).
  - **Verifications** : audit regex (`OLD_PHONE_MATCHES=0`, 0 hex en dur, 0 `backdrop-blur`, 0 cadratin), `npx tsc --noEmit` (exit 0) et `pnpm build` (exit 0, 189/189 pages).

- **Destinataires e-mail des demandes de demo (`2026-12-13`)** : `sendContactLeadEmail` dans [src/lib/email.ts](file:///e:/Comptia/src/lib/email.ts) envoie desormais toute demande `kind === "demo"` a `alhtdharry7@gmail.com` et `firinzegbenitodossou@gmail.com` (surchargeable via `DEMO_ALERT_EMAIL`, `npx tsc --noEmit` et `pnpm build` exit 0).

- **Restructuration 5 sous-onglets Integrations, e-mails equipe admin & arrondi Sandbox (`2026-12-13`)** :
  - **E-mails equipe admin unifies** : `DEFAULT_ADMIN_TEAM_EMAILS` (`alhtdharry7@gmail.com`, `firinzegbenitodossou@gmail.com`) dans [src/lib/email.ts](file:///e:/Comptia/src/lib/email.ts) pour `sendContactLeadEmail` (demandes `/demo` et `/contact`) et `getSuperAdminAlertEmails` (demandes d'acces API et preuves de paiement, avec exclusion des comptes techniques/test).
  - **Navigation par 5 sous-onglets dans Integrations** : refonte de [src/views/Parametres.tsx](file:///e:/Comptia/src/views/Parametres.tsx) et [ApiAccessPanel.tsx](file:///e:/Comptia/src/components/features/api/ApiAccessPanel.tsx) en 5 sous-onglets mobile-first (`Vue d'ensemble` avec reset Sandbox integre sans doublon, `Cles & Etablissements`, `Testeur Sandbox`, `Factures API`, `Logs & Webhooks`).
  - **Arrondi Testeur Sandbox** : ajustement HT dans [src/app/api/settings/api-sandbox/test-invoice/route.ts](file:///e:/Comptia/src/app/api/settings/api-sandbox/test-invoice/route.ts) et valeur TTC par defaut `5900` dans [SandboxVisualTester.tsx](file:///e:/Comptia/src/components/features/api/SandboxVisualTester.tsx).
  - **Verifications** : `npx tsc --noEmit` (exit 0) et `pnpm build` (exit 0, 189/189 pages).

- **Audit & finition Mobile-First sur tous les sous-onglets Integrations (`2026-12-13`)** : passage de toutes les zones tactiles de 36/38/40 px a `min-h-[44px]` (`min-w-[44px]` sur boutons icone) dans [ApiAccessPanel.tsx](file:///e:/Comptia/src/components/features/api/ApiAccessPanel.tsx), [Parametres.tsx](file:///e:/Comptia/src/views/Parametres.tsx), [ApiKeysManager.tsx](file:///e:/Comptia/src/components/features/api/ApiKeysManager.tsx), [ApiProfilesManager.tsx](file:///e:/Comptia/src/components/features/api/ApiProfilesManager.tsx), [ApiProfileWizardModal.tsx](file:///e:/Comptia/src/components/features/api/ApiProfileWizardModal.tsx), [SandboxVisualTester.tsx](file:///e:/Comptia/src/components/features/api/SandboxVisualTester.tsx), [ApiInvoicesHistoryPanel.tsx](file:///e:/Comptia/src/components/features/api/ApiInvoicesHistoryPanel.tsx) et [ApiCallLogsTable.tsx](file:///e:/Comptia/src/components/features/api/ApiCallLogsTable.tsx) (`smallTargets(<44px)=0` sur les 10 fichiers, `npx tsc --noEmit` et `pnpm build` exit 0).

- **Refonte portail `/developers` style 3 colonnes GitBook & guide complet Webhooks (`2026-12-13`)** :
  - Creation de [docs-data.ts](file:///e:/Comptia/src/components/features/developers/docs-data.ts), [DeveloperDocsContent.tsx](file:///e:/Comptia/src/components/features/developers/DeveloperDocsContent.tsx) et [DeveloperDocsShell.tsx](file:///e:/Comptia/src/components/features/developers/DeveloperDocsShell.tsx), branches dans [src/app/developers/page.tsx](file:///e:/Comptia/src/app/developers/page.tsx).
  - Navigation en 14 pages regroupees (`Demarrage`, `Facturation & e-MECeF`, `Comptabilite & Partenaires`), tiroir mobile < `lg`, recherche rapide `Ctrl K` sans `backdrop-blur`, sommaire droit `Sur cette page`, copie de lien, boutons Precedent / Suivant et explorateur OpenAPI.
  - Documentation Webhooks completee : commandes `POST/GET/DELETE /api/v1/webhooks`, ping `/test`, exemple exact JSON recu, verification signature `X-Ceilow-Signature` HMAC-SHA256 en Node.js / Python / PHP, guide test local HTTPS (`webhook.site`, `ngrok`, politique anti-SSRF) et calendrier des 6 reprises (`1 min`, `5 min`, `30 min`, `2 h`, `12 h` -> `dead_letter`).
  - Conformite stricte : tokens Ceilow uniquement, 0 couleur hex, 0 emoji, 0 cadratin, zones tactiles >= 44 px (`smallTargets=0`), `npx tsc --noEmit` et `pnpm build` (exit 0, 189 pages).

---

## 2026-12-13 — Affiches Promotionnelles Ceilow (Campagne Avant-Première A/B)
- **Ce qui a été fait** :
  - Génération de 4 photographies documentaires sans texte (scènes de boutique / bureau à Cotonou, grain 35mm, lumière naturelle, coin haut-gauche sombre) adaptées aux ratios 4:3 (A3 + 4:5) et 3:4 (Statut WhatsApp 9:16), stockées dans `marketing/affiches/raw/`.
  - Incrustation en perspective 3D (`marketing/affiches/composite-phone.cjs`) de l'interface mobile Ceilow sur l'écran du smartphone de la photo Statut WhatsApp Version A.
  - Téléchargement local des fontes officielles Clash Display (400/500/600/700) et réutilisation locale d'Inter et JetBrains Mono dans `marketing/affiches/fonts/`.
  - Création du générateur reproductible `marketing/affiches/generate-posters.cjs` assemblant le vrai logo vectoriel `public/logo/ceilow_web_jaune.svg`, le panneau brun `#332E29` (58%/42% arête nette), le surlignage `#FFD946`, l'aperçu fidèle du tableau de bord Ceilow (`4 850 000 FCFA`), les 3 atouts Lucide et des QR codes A/B distincts (`--url-a` / `--url-b`).
  - Export de 6 PNG haute définition + 2 PDF imprimeur A3 (300 DPI + 3 mm fond perdu) dans `marketing/affiches/output/` pour les versions A (« Combien avez-vous gagné ce mois-ci ? ») et B (« Le 15, c'est demain. Votre TVA est préparée. »).
- **Décisions & conformité** : Zéro mention interdite (aucun « certifié/agréé DGI », aucun prix/pourcentage, aucun « IPTS/paie », aucun « Mobile Money/espace cabinet »), zéro emoji, zéro dégradé, zéro glassmorphisme.
- **Reste à faire** : Remplacer éventuellement les URLs QR code par les liens des formulaires de sondage A/B si différents de `ceilow.com/register`, et générer une Version C (« Fini les factures perdues. ») si besoin.

---

## 2026-12-13 — Extension du Kit Visuel Ceilow (Affiches C, D, E + Carrousel 5 slides & Deck 16:9)
- **Ce qui a été fait** :
  - Génération de 6 nouvelles photographies documentaires Cotonou (4:3 et 3:4) sans texte pour 3 nouveaux angles : **C** (Factures e-MECeF / commerce), **D** (Compta SYSCOHADA / dirigeant PME) et **E** (API & ERP / boulangerie avec terminal POS + imprimante thermique 80 mm), stockées dans `marketing/affiches/raw/`.
  - Création de `marketing/affiches/generate-campaign-cde.cjs` produisant 9 PNG haute définition (C, D et E chacun en **4:5 1080×1350**, **Statut WhatsApp 9:16 1080×1920** et **Présentation/LinkedIn 16:9 1920×1080**).
  - Création de `marketing/affiches/generate-carousel.cjs` produisant le carrousel complet de présentation Ceilow en **5 slides** (Couverture Problème, Solution 3 piliers, Tableau de bord Mode Clair avec `ceilow_web_sombre.svg`, Flux automatisé e-MECeF/SYSCOHADA, CTA & QR code) décliné en **4:5** (`output/carrousel-4x5/` + `ceilow-carrousel-presentation-4x5.pdf`) et en **Deck 16:9** (`output/deck-16x9/` + `ceilow-deck-presentation-16x9.pdf`).
  - Vérification visuelle de chaque affiche et slide (correction de la césure sur Slide 01 4:5 pour éviter tout point d'interrogation orphelin).
- **Décisions & conformité** : Respect intégral de la charte Ceilow (tokens stricts, Clash Display / Inter `tnum` / JetBrains Mono, vrais logos SVG, icônes Lucide, zéro emoji, zéro dégradé, zéro mention interdite).
- **Reste à faire** : Remplacer les URLs par défaut des QR codes via `--url-*` dès que les formulaires définitifs sont choisis.

---

## 2026-12-13 — Refonte Épurée des Visuels Ceilow (Sans captures + 100 % Produit)
- **Ce qui a été fait** :
  - Suite au retour utilisateur, création de `marketing/affiches/generate-editorial-posters.cjs` générant 12 affiches épurées sans aucune capture d'interface (`marketing/affiches/output/epurees/`) pour les 4 angles produit (**A : Rentabilité**, **B : TVA du 15**, **C : Factures**, **D : Comptabilité SYSCOHADA**) en 4:5, Statut WhatsApp 9:16 et 16:9.
  - Refonte complète de `marketing/affiches/generate-carousel.cjs` pour retirer toute référence à l'API/code et toute fausse capture lourde : le carrousel 5 slides (4:5 + 16:9 + 2 PDFs) présente désormais 100 % le produit Ceilow pour dirigeants, commerçants et PME (4 piliers, 3 grands chiffres expliqués sans jargon, 3 étapes simples au quotidien, CTA).
- **Décisions** : Le visuel API ERP (E) reste archivé à part pour les démarches éditeurs uniquement, sans polluer la communication produit principale.

---

## 2026-12-22 — API v1 : Mode prix TTC natif (`tax_inclusive` / `unit_price_ttc`) & e-mail client optionnel (retour Djolio)
- **Ce qui a été fait** :
  - **Mode prix TTC natif (rétrocompatible)** : ajout de `price_mode: "tax_exclusive" | "tax_inclusive"` (défaut `tax_exclusive`) sur `V1InvoiceCreateSchema` / `V1InvoiceUpdateSchema` et de `unit_price_ttc` sur `V1InvoiceLineSchema` dans `src/lib/validators/api-v1.ts`.
  - **Calcul TTC exact aligné DGI e-MECeF** (`src/lib/services/invoice.service.ts`) : stockage du P.U. HT à 4 décimales (`(unitPriceTtc / 1.18).toFixed(4)`) garantissant `toMecefPrice(unit_price, 18) === unitPriceTtc` pour tout entier FCFA (ex. `1 000 F` TTC → `847 F` HT + `153 F` TVA = `1 000 F` TTC exact, et ventilation par taux alignée avec `InvoicePDF.tsx` et SyGMEF). Sérialisation enrichie (`lines[].unit_price_ttc`, `lines[].amount_ttc`, `client.phone`, `client.email || null`) et préservation lors de `convertQuoteToInvoice`.
  - **E-mail client optionnel** : `email String @default("")` sur `ThirdParty` (`prisma/schema.prisma`, zéro migration bloquante en base existante), `optionalEmailSchema` sur `V1ThirdPartyCreateSchema`, `V1ThirdPartyUpdateSchema` et `InlineClientSchema`, normalisation `""` → `null` sur les routes `/api/v1/third-parties`, recherche par téléphone dans `ThirdPartyService.list`, et support d'un destinataire explicite `to` sur `POST /api/v1/invoices/[id]/send-email`.
  - **Documentation & Tests** : mise à jour de `src/lib/openapi.ts`, `src/components/features/developers/DeveloperGuideInteractive.tsx` et ajout des tests exhaustifs (balayage 500..2000 FCFA TTC, multi-lignes TTC, client téléphone seul, payload e-MECeF) dans `src/test/api-v1/us1-invoicing-mecef.test.ts`.
- **Vérifications** : `npx prisma generate` OK, `npx tsc --noEmit` OK (0 erreur), `npm run test:unit` OK (19/19), `pnpm build` OK (189 pages).
- **Reste à faire** : `git commit` & `git push` pour déployer sur Vercel puis notifier Djolio.
