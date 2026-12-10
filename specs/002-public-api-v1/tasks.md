# Tasks: API Publique Ceilow (v1)

**Input**: Design documents from `/specs/002-public-api-v1/`
**Prerequisites**: [plan.md](file:///e:/Comptia/specs/002-public-api-v1/plan.md) (required), [spec.md](file:///e:/Comptia/specs/002-public-api-v1/spec.md) (required), [research.md](file:///e:/Comptia/specs/002-public-api-v1/research.md), [data-model.md](file:///e:/Comptia/specs/002-public-api-v1/data-model.md), [contracts/](file:///e:/Comptia/specs/002-public-api-v1/contracts/api-v1-endpoints.md), [quickstart.md](file:///e:/Comptia/specs/002-public-api-v1/quickstart.md)

**Tests**: Des tâches de test explicites (caractérisation de non-régression, charge concurrentielle, isolation anti-IDOR, sécurité Webhooks anti-SSRF, flux OAuth et audit de non-fuite de secrets) sont incluses conformément aux exigences de [spec.md](file:///e:/Comptia/specs/002-public-api-v1/spec.md), [plan.md](file:///e:/Comptia/specs/002-public-api-v1/plan.md) et [quickstart.md](file:///e:/Comptia/specs/002-public-api-v1/quickstart.md).

**Organization**: Les tâches sont regroupées par User Story afin de permettre une implémentation et une validation indépendantes par incrément, avec livraison MVP prioritaire sur le pilote Kilimandjaro (Phases 1 à 3).

## Format: `[ID] [P?] [Story] Description`

- **[P]** : Exécutable en parallèle (fichiers distincts, aucune dépendance sur une tâche inachevée de l'étape courante)
- **[Story]** : Rattachement à la User Story (`US1`, `US2`, `US3`, `US4`, `US5`) pour les phases dédiées
- Chaque tâche mentionne le chemin exact du ou des fichiers concernés

## Path Conventions

- Architecture monolithique Next.js App Router : `src/`, `prisma/`, `scripts/`, `docs/` à la racine du dépôt (`e:\Comptia`).

---

## Phase 1 : Setup et Caractérisation de l'Existant (Shared Infrastructure)

**Purpose** : Préparer l'arborescence, poser les filets de caractérisation sur les routes web internes existantes et corriger les dettes techniques identifiées lors de l'audit du dépôt.

- [ ] T001 Créer les répertoires cibles de l'architecture API v1 dans `src/lib/services/`, `src/lib/observability/`, `src/lib/validators/`, `src/app/api/v1/`, `src/app/api/settings/`, `src/app/api/cron/`, `src/components/features/api/`, `src/test/characterization/` et `src/test/api-v1/`
- [ ] T002 [P] Écrire les tests de caractérisation de non-régression pour les routes web `/api/invoices`, `/api/invoices/[id]/convert`, `/api/invoices/[id]/pay`, `/api/invoices/[id]/validate` et `/api/invoices/[id]/retry-mecef` dans `src/test/characterization/invoices-web.test.ts`
- [ ] T003 [P] Écrire les tests de caractérisation de non-régression pour les routes web `/api/accounting/entries`, `/api/accounting/entries/[id]/validate`, `/api/accounting/entries/[id]/reverse`, `/api/third-parties` et `/api/third-parties/[id]` dans `src/test/characterization/accounting-third-parties-web.test.ts`
- [ ] T004 [P] Corriger le bug `validation.error` inexistant dans `src/app/api/accounting/entries/route.ts` et unifier `CreateInvoiceSchema` dans `src/lib/validators.ts` en supprimant le doublon dans `src/app/api/invoices/route.ts`
- [ ] T005 [P] Compléter `paymentMap` avec `mobile_money_mtn`, `mobile_money_moov` et `mobile_money_celtiis` vers `MOBILEMONEY` dans `src/lib/mecef.ts`
- [ ] T006 [P] Documenter les nouvelles variables d'environnement (`MECEF_ENCRYPTION_KEY`, `WEBHOOK_ENCRYPTION_KEY`, `REDIS_URL`, `CRON_SECRET`, `PLATFORM_MAINTENANCE_MODE`) dans `.env.example`

---

## Phase 2 : Foundational (Prérequis Bloquants)

**Purpose** : Socle commun obligatoire (schéma base de données, chiffrement, compteurs atomiques, idempotence, rate limiting, authentification API, middleware, services métier partagés) devant être achevé avant toute implémentation des User Stories.

**CRITICAL** : Aucune implémentation de User Story (US1 à US5) ne doit démarrer avant la complétude de cette phase.

- [ ] T007 Mettre à jour `prisma/schema.prisma` selon `specs/002-public-api-v1/data-model.md` (enums `ApiEnvironment`, `IdempotencyStatus`, `MecefLifecycleState`, modèles `ApiKey`, `SequenceCounter`, `FiscalPeriod`, `PartnerApp`, `PartnerCompanyLink`, `PartnerAuthCode`, `PartnerAccessToken`, `IdempotencyRecord`, `WebhookEndpoint`, `WebhookDelivery`, `ApiCallLog`, `JournalType.od`, évolutions `Company`, `ThirdParty`, `Invoice`, `JournalEntry`, `Document`, `AuditLog`) et générer la migration nommée dans `prisma/migrations/`
- [ ] T008 [P] Implémenter le chiffrement AES-256-GCM versionné (`v1:<iv>:<tag>:<ciphertext>`) avec `company_id` en AAD et clés séparées (`MECEF_ENCRYPTION_KEY` / `WEBHOOK_ENCRYPTION_KEY`) dans `src/lib/crypto.ts`
- [ ] T009 [P] Implémenter la numérotation séquentielle atomique PostgreSQL (`nextSequenceNumber`) sur `SequenceCounter` dans `src/lib/sequence.ts` et rebrancher `nextEntryReference` dans `src/lib/accounting.ts`
- [ ] T010 [P] Implémenter la vérification de suspension `isCompanySuspended` dans `src/lib/company-suspension.ts` et étendre `logAction` (`actor_type`, `user_id?`, `api_key_id`, `partner_app_id`) dans `src/lib/audit.ts`
- [ ] T011 [P] Implémenter le logger structuré serveur et l'insertion asynchrone par lot dans `ApiCallLog` (rétention 90 jours) dans `src/lib/observability/logger.ts`
- [ ] T012 [P] Implémenter les helpers de réponse contractuelle `/api/v1/*` (`successJson`, `errorJson` avec `data: null`, `error_code`, `request_id`, `errors?`, pagination standard et curseur) dans `src/lib/api-v1-response.ts`
- [ ] T013 [P] Implémenter les schémas de validation Zod de l'API v1 (montants XOF entiers, `Decimal(15,4)`, presets `pos`/`erp_full`/`invoicing_only`/`read_only`, payloads tiers, factures, paiements, écritures, webhooks) dans `src/lib/validators/api-v1.ts`
- [ ] T014 [P] Implémenter `IdempotencyGuard` (verrou concurrent initial `processing`, `409 IDEMPOTENCY_IN_PROGRESS` + `Retry-After: 2`, `409 IDEMPOTENCY_CONFLICT`, replay `X-Idempotency-Replayed: true`, réacquisition sur `failed`) dans `src/lib/idempotency.ts`
- [ ] T015 [P] Étendre `src/lib/rate-limit.ts` avec adaptateur Redis optionnel + fallback mémoire fail-open, en-têtes `X-RateLimit-*` et `Retry-After`, profils (`120 req/min` + `500` factures/j Sandbox ; `240 req/min` Live) et file de concurrence bornée DGI (10 appels simultanés/entreprise)
- [ ] T016 Implémenter `SandboxProvisionerService` (création paresseuse du clone Sandbox avec `seedAccountsForCompany`, reset manuel, purge > 45 jours) dans `src/lib/services/sandbox-provisioner.service.ts` et exclure `is_sandbox_tenant = true` des vues web/stats dans `src/lib/auth.ts` et `src/app/api/dashboard/stats/route.ts`
- [ ] T017 Implémenter `requireApiAuth` (résolution Bearer SHA-256 vers `target_company_id`, scopes, `ip_allowlist`, expiration/révocation, `isCompanySuspended`, throttling `last_used_at` max 1/min) dans `src/lib/api-v1-auth.ts`
- [ ] T018 Ajouter la branche dédiée `/api/v1/*` (bypass cookie NextAuth, injection `X-Request-Id`, mode maintenance `full`/`read_only` en `503`, CORS autorisé uniquement sur `GET /api/v1/health` et `GET /api/v1/openapi.json`) et protéger `/oauth/authorize` par session NextAuth dans `src/middleware.ts`
- [ ] T019 [P] Extraire `ThirdPartyService` (CRUD, upsert `external_ref`, import lot max 100, grand livre auxiliaire par curseur) dans `src/lib/services/third-party.service.ts`
- [ ] T020 [P] Extraire `AccountingService` (plan de comptes, soldes, écritures partie double dont journal `od`, garde `FiscalPeriod` clôturée -> `422 FISCAL_PERIOD_CLOSED`, validation, extourne, aperçu TVA, bilan et compte de résultat) dans `src/lib/services/accounting.service.ts`
- [ ] T021 [P] Ajouter le filigrane diagonal `SIMULATION — SANS VALEUR FISCALE` en mode Sandbox dans `src/lib/pdf-templates/InvoicePDF.tsx` et implémenter `PdfService` (`renderToBuffer` serveur, SHA-256, archivage immuable R2 via `src/lib/storage.ts`) dans `src/lib/services/pdf.service.ts`
- [ ] T022 Adapter `src/lib/mecef.ts` (credentials chiffrés par entreprise et extraction automatique du NIM depuis `/info/status`) et implémenter `MecefStateMachineService` (timeout synchrone 15s + repli `submitted`/`unknown`, reprise anti-doublon `GET /invoice/{uid}` puis `PUT /confirm`, validation automatique obligatoire de l'écriture de vente SYSCOHADA uniquement à `confirmed`) dans `src/lib/services/mecef-state-machine.service.ts`
- [ ] T023 Extraire `InvoiceService` (proformas, conversion `source_quote_id`, factures, avoirs plafonnés `SUM <= total_ttc` avec `mecef_original_ref`, `PATCH`/`DELETE` brouillon uniquement, paiements autorisés dès `submitted`/`unknown`/`confirmed`, génération QR code POS) dans `src/lib/services/invoice.service.ts`
- [ ] T024 Rebrancher `/api/invoices/route.ts`, `/api/invoices/[id]/convert/route.ts`, `/api/invoices/[id]/pay/route.ts`, `/api/invoices/[id]/validate/route.ts`, `/api/invoices/[id]/retry-mecef/route.ts`, `/api/accounting/entries/route.ts`, `/api/accounting/entries/[id]/validate/route.ts`, `/api/accounting/entries/[id]/reverse/route.ts`, `/api/third-parties/route.ts` et `/api/third-parties/[id]/route.ts` sur les services partagés puis exécuter les tests `src/test/characterization/` pour valider 0 régression

**Checkpoint** : Fondation technique complète et vérifiée sans régression web. Les User Stories peuvent désormais être développées incrémentalement (US1 MVP en priorité).

---

## Phase 3 : User Story 1 - Facturation Certifiée e-MECeF, Proformas, Avoirs et Justificatifs Officiels (Priority: P1) - MVP

**Goal** : Permettre à un ERP ou une caisse POS externe (pilote boulangerie Kilimandjaro) de synchroniser ses clients, créer et convertir des proformas, émettre des factures et avoirs certifiés e-MECeF (synchrone 15s ou repli asynchrone), encaisser par Mobile Money ou canal classique, et récupérer le QR code et le PDF officiel immuable.

**Independent Test** : Connecter un client muni d'une clé `clw_test_...` pour créer un tiers, émettre une proforma, la convertir en facture, obtenir la certification e-MECeF (`code MECeF`, `NIM`, `counters`, `qr_code`), télécharger le PDF filigrané, encaisser un paiement `mobile_money_mtn` (y compris en attente DGI) et émettre un avoir partiel plafonné.

### Tests pour User Story 1

> **NOTE** : Écrire et exécuter ces tests d'abord (TDD) afin de vérifier les critères d'acceptation, de concurrence et d'isolation anti-IDOR.

- [ ] T025 [P] [US1] Écrire les tests d'intégration du parcours pilote Kilimandjaro (tiers, proforma, conversion, avoir plafonné `422`, paiement en attente DGI, coupure entre `POST /invoice` et `PUT /confirm`, PDF Sandbox filigrané vs Production immuable) dans `src/test/api-v1/us1-invoicing-mecef.test.ts`
- [ ] T026 [P] [US1] Écrire les tests de charge concurrentielle (20 créations parallèles sans collision `SequenceCounter` et 20 rejeux parallèles sur même `Idempotency-Key`, plus vérification fallback mémoire fail-open si Redis indisponible) dans `src/test/api-v1/concurrency-idempotency.test.ts`
- [ ] T027 [P] [US1] Écrire la matrice de tests anti-IDOR, isolation Sandbox/Production et gardes passerelle (`404 RESOURCE_NOT_FOUND` inter-entreprises et inter-environnements, `PLATFORM_MAINTENANCE_MODE` `full`/`read_only` -> `503`, `Company.is_suspended` -> `403`, `ip_allowlist` -> `401`) dans `src/test/api-v1/anti-idor-isolation.test.ts`

### Endpoints Système, Entreprise et Tiers (User Story 1)

- [ ] T028 [P] [US1] Implémenter l'endpoint public `GET /api/v1/health` avec en-têtes CORS dans `src/app/api/v1/health/route.ts`
- [ ] T029 [P] [US1] Implémenter l'endpoint `GET /api/v1/company` (profil entreprise et état Sandbox/e-MECeF sans exposition du jeton) dans `src/app/api/v1/company/route.ts`
- [ ] T030 [P] [US1] Implémenter l'endpoint `POST /api/v1/company/mecef/test` (test DGI et mise à jour auto du NIM, rate-limité) dans `src/app/api/v1/company/mecef/test/route.ts`
- [ ] T031 [P] [US1] Implémenter `GET` et `POST` `/api/v1/third-parties` (upsert `external_ref`) dans `src/app/api/v1/third-parties/route.ts` et `POST /api/v1/third-parties/batch` (max 100 tiers) dans `src/app/api/v1/third-parties/batch/route.ts`
- [ ] T032 [P] [US1] Implémenter `GET` et `PATCH` `/api/v1/third-parties/[id]` (filtré par `company_id`, anti-IDOR `404`) dans `src/app/api/v1/third-parties/[id]/route.ts`
- [ ] T033 [P] [US1] Implémenter `GET /api/v1/third-parties/[id]/ledger` (solde et grand livre auxiliaire paginé par curseur) dans `src/app/api/v1/third-parties/[id]/ledger/route.ts`

### Endpoints Facturation, Avoirs, Paiements, PDF et QR Code (User Story 1)

- [ ] T034 [US1] Implémenter `GET` et `POST /api/v1/invoices` (`IdempotencyGuard`, client inline, `auto_normalize` sync/async, contrôle `credit_note` plafonné) dans `src/app/api/v1/invoices/route.ts`
- [ ] T035 [P] [US1] Implémenter `GET`, `PATCH` et `DELETE /api/v1/invoices/[id]` (mutation limitée à `status === "draft"` et `mecef_state === "draft"`) dans `src/app/api/v1/invoices/[id]/route.ts`
- [ ] T036 [P] [US1] Implémenter `POST /api/v1/invoices/[id]/convert` (conversion proforma vers facture avec `IdempotencyGuard` et `source_quote_id`) dans `src/app/api/v1/invoices/[id]/convert/route.ts`
- [ ] T037 [P] [US1] Implémenter `POST /api/v1/invoices/[id]/validate` (verrouillage, normalisation e-MECeF synchrone 15s / repli asynchrone et écriture comptable à confirmation) dans `src/app/api/v1/invoices/[id]/validate/route.ts`
- [ ] T038 [P] [US1] Implémenter `POST /api/v1/invoices/[id]/retry-mecef` dans `src/app/api/v1/invoices/[id]/retry-mecef/route.ts` et `GET /api/v1/invoices/[id]/mecef-logs` dans `src/app/api/v1/invoices/[id]/mecef-logs/route.ts`
- [ ] T039 [P] [US1] Implémenter `GET` et `POST /api/v1/invoices/[id]/payments` (encaissements multi-canaux dont Mobile Money autorisés dès `submitted`/`unknown`/`confirmed`, avec `IdempotencyGuard`) dans `src/app/api/v1/invoices/[id]/payments/route.ts`
- [ ] T040 [P] [US1] Implémenter `GET /api/v1/invoices/[id]/pdf` (binaire `application/pdf` depuis archive R2 immuable avec `ETag` ou filigrane Sandbox) dans `src/app/api/v1/invoices/[id]/pdf/route.ts`
- [ ] T041 [P] [US1] Implémenter `GET /api/v1/invoices/[id]/qrcode` (PNG data URL, SVG, URL de vérification, code DGI, NIM et compteurs POS 80 mm) dans `src/app/api/v1/invoices/[id]/qrcode/route.ts`
- [ ] T042 [US1] Créer le script CLI sécurisé d'amorçage pour générer les clés pilotes Sandbox et Production (Kilimandjaro) avec affichage unique du secret dans `scripts/create-api-key.ts`

**Checkpoint** : L'MVP Pilote Kilimandjaro (US1) est complet, testable indépendamment via l'API v1 et amorçable via CLI.

---

## Phase 4 : User Story 2 - Environnement Sandbox Isolé et Gestion Libre-Service des Accès API et DGI (Priority: P2)

**Goal** : Permettre aux seuls rôles Dirigeant (`owner`) et Administrateur (`admin`) de configurer leur jeton e-MECeF DGI de façon sécurisée (avec extraction auto du NIM), de créer/révoquer leurs clés API (multi-clés simultanées sans expiration par défaut, profils de permissions prédéfinis, prérequis IFU + e-MECeF pour la Production), de réinitialiser leur Sandbox API-only et de consulter les journaux d'appels API dans `/parametres`.

**Independent Test** : Vérifier en tant que `owner` ou `admin` la configuration chiffrée du jeton DGI avec reconfirmation de mot de passe, la création d'une clé Sandbox puis Production (avec blocage si prérequis absents), le refus `403` pour les rôles `accountant`/`cashier`, l'absence d'affichage de données Sandbox dans le tableau de bord web réel et le reset manuel du Sandbox.

### Tests et API BFF Paramètres (User Story 2)

- [ ] T043 [P] [US2] Écrire les tests d'intégration RBAC (`owner`/`admin` uniquement vs `403` autres rôles), garde Production (IFU + `mecef_verified_at`), rotation multi-clés sans expiration par défaut et reset Sandbox dans `src/test/api-v1/us2-settings-sandbox-rbac.test.ts`
- [ ] T044 [P] [US2] Implémenter `GET` et `PUT /api/settings/mecef` (reconfirmation mot de passe, chiffrement AAD, masquage `last4`, `AuditLog`) dans `src/app/api/settings/mecef/route.ts` et `POST /api/settings/mecef/test` (sync auto du NIM) dans `src/app/api/settings/mecef/test/route.ts`
- [ ] T045 [P] [US2] Implémenter `GET` et `POST /api/settings/api-keys` (presets + `custom`, rotation multi-clés, expiration optionnelle, gate `live`, provisioning Sandbox) dans `src/app/api/settings/api-keys/route.ts` et `DELETE /api/settings/api-keys/[id]` (révocation + `AuditLog`) dans `src/app/api/settings/api-keys/[id]/route.ts`
- [ ] T046 [P] [US2] Implémenter `POST /api/settings/sandbox/reset` (purge des données de l'entreprise fantôme + `AuditLog`) dans `src/app/api/settings/sandbox/reset/route.ts`
- [ ] T047 [P] [US2] Implémenter `GET /api/settings/api-logs` (pagination et filtres environnement, statut HTTP, clé) dans `src/app/api/settings/api-logs/route.ts`

### Interfaces Utilisateur Ceilow (User Story 2)

- [ ] T048 [US2] Rechercher les composants UI (tableaux dépliables, cartes d'accès, formulaires et dialogues de confirmation) sur les serveurs MCP `21st` avant tout codage frontend et consigner la sélection dans `PROJECT_MEMORY.md`
- [ ] T049 [US2] Étendre la vue e-MECeF pour gérer le jeton chiffré par entreprise (reconfirmation mot de passe, masquage `****1234`, bouton de test et synchronisation auto du NIM, skeleton, toasts) dans `src/components/settings/MecefDiagnostic.tsx`
- [ ] T050 [P] [US2] Créer le gestionnaire de clés API (création Sandbox/Live avec presets et expiration optionnelle, modale copie unique du secret, tableau repliable/cartes sous `lg`, révocation via `ConfirmDialog`) dans `src/components/features/api/ApiKeysManager.tsx`
- [ ] T051 [P] [US2] Créer la table des journaux d'appels API (lignes dépliables/cartes mobiles, filtres, états distincts chargement/vide/aucun résultat) dans `src/components/features/api/ApiCallLogsTable.tsx`
- [ ] T052 [P] [US2] Créer la carte de santé et réinitialisation manuelle du Sandbox fantôme (rappel explicite API-only sans basculeur global, `ConfirmDialog` de purge) dans `src/components/features/api/SandboxStatusCard.tsx`
- [ ] T053 [US2] Remplacer les cartes statiques de l'onglet `Integrations` par `ApiKeysManager`, `SandboxStatusCard` et `ApiCallLogsTable` et appliquer la garde RBAC stricte `owner`/`admin` sur les onglets `mecef` et `integrations` dans `src/views/Parametres.tsx`
- [ ] T054 [US2] Vérifier et ajuster les nouveaux composants de `src/views/Parametres.tsx`, `src/components/settings/MecefDiagnostic.tsx` et `src/components/features/api/` aux tokens sémantiques, police Inter + `tnum`, zéro emoji et affichage responsive `375px` / tablette / desktop

**Checkpoint** : Gestion libre-service des accès API, du jeton DGI et du Sandbox opérationnelle pour Dirigeants et Administrateurs.

---

## Phase 5 : User Story 3 - Moteur Comptable SYSCOHADA et Consultation Fiscale et Financière (Priority: P3)

**Goal** : Offrir aux ERP complets et outils de pilotage le contrôle programmatique du plan de comptes SYSCOHADA révisé, des écritures en partie double (incluant le journal `od` avec gestion de clôture/réouverture des périodes fiscales `FiscalPeriod` et comptabilisation automatique obligatoire des ventes) et l'extraction des états TVA, bilan et compte de résultat.

**Independent Test** : Avec une clé preset `erp_full`, créer un compte comptable par lot, enregistrer et valider une écriture `od` équilibrée sur période ouverte, tenter son extourne, clôturer une `FiscalPeriod` via `/api/settings/fiscal-periods/close`, vérifier le rejet `422 FISCAL_PERIOD_CLOSED` puis consulter la prévisualisation TVA, le bilan et le compte de résultat.

- [ ] T055 [P] [US3] Écrire les tests d'intégration du moteur comptable SYSCOHADA, périodes fiscales et reporting (plan de comptes, journal `od`, déséquilibre `422`, clôture/réouverture `FiscalPeriod` et rejet `422 FISCAL_PERIOD_CLOSED`, extourne, pagination curseur, TVA/Bilan/CR) dans `src/test/api-v1/us3-accounting-reporting.test.ts`
- [ ] T056 [P] [US3] Implémenter `GET` et `POST /api/v1/accounts` dans `src/app/api/v1/accounts/route.ts` et `POST /api/v1/accounts/batch` dans `src/app/api/v1/accounts/batch/route.ts`
- [ ] T057 [P] [US3] Implémenter `GET /api/v1/accounts/[code]/balance` (soldes débit, crédit et solde net) dans `src/app/api/v1/accounts/[code]/balance/route.ts`
- [ ] T058 [US3] Implémenter `GET` (curseur) et `POST /api/v1/accounting/entries` (`IdempotencyGuard`, journal `od`, équilibre partie double, blocage période clôturée) dans `src/app/api/v1/accounting/entries/route.ts`
- [ ] T059 [P] [US3] Implémenter `GET /api/v1/accounting/entries/[id]` dans `src/app/api/v1/accounting/entries/[id]/route.ts`
- [ ] T060 [P] [US3] Implémenter `POST /api/v1/accounting/entries/[id]/validate` (validation définitive et événement Outbox) dans `src/app/api/v1/accounting/entries/[id]/validate/route.ts`
- [ ] T061 [P] [US3] Implémenter `POST /api/v1/accounting/entries/[id]/reverse` (contrepassation sur période ouverte) dans `src/app/api/v1/accounting/entries/[id]/reverse/route.ts`
- [ ] T062 [P] [US3] Implémenter `GET /api/v1/vat/preview` (synthèse TVA collectée, déductible et nette par période) dans `src/app/api/v1/vat/preview/route.ts`
- [ ] T063 [P] [US3] Implémenter `GET /api/v1/reporting/balance-sheet` (bilan actif/passif SYSCOHADA en XOF entiers) dans `src/app/api/v1/reporting/balance-sheet/route.ts`
- [ ] T064 [P] [US3] Implémenter `GET /api/v1/reporting/profit-loss` (compte de résultat produits/charges SYSCOHADA en XOF entiers) dans `src/app/api/v1/reporting/profit-loss/route.ts`
- [ ] T065 [P] [US3] Implémenter la gestion BFF des périodes fiscales (`owner`/`admin` + `AuditLog`) dans `src/app/api/settings/fiscal-periods/route.ts`, `src/app/api/settings/fiscal-periods/close/route.ts` et `src/app/api/settings/fiscal-periods/reopen/route.ts`

**Checkpoint** : Moteur comptable SYSCOHADA, clôture des périodes fiscales et endpoints de reporting fiscal et financier pleinement fonctionnels.

---

## Phase 6 : User Story 4 - Notifications Temps Réel (Webhooks) et Portail Développeurs Interactif (Priority: P4)

**Goal** : Garantir la notification temps réel fiable et sécurisée anti-SSRF des événements métier via Outbox transactionnelle + worker cron 1 minute, et publier le portail développeurs interactif `/developers` alimenté par OpenAPI 3.1 généré depuis Zod.

**Independent Test** : Enregistrer un endpoint HTTPS valide (et vérifier le rejet de `http://`, `127.0.0.1`, `169.254.169.254`), déclencher un ping test et une normalisation de facture, contrôler l'en-tête `X-Ceilow-Signature`, le backoff retry et les purges cron, puis ouvrir `/developers` sans session connectée et tester le rendu OpenAPI et les extraits multi-langages.

- [ ] T066 [P] [US4] Écrire les tests anti-SSRF Webhooks (`http://`, `127.0.0.1`, `10.0.0.1`, `169.254.169.254`, redirections), signature `X-Ceilow-Signature`, backoff retry, purges worker cron (Sandbox > 45j, `ApiCallLog` > 90j, `IdempotencyRecord` et `PartnerAuthCode` expirés) et contrat `/api/v1/openapi.json` dans `src/test/api-v1/us4-webhooks-ssrf-openapi.test.ts`
- [ ] T067 [P] [US4] Implémenter la validation SSRF DNS-safe (`dns.lookup(..., { all: true })`, blocage plages privées/loopback/link-local, socket IP validée, `redirect: "error"`, timeout 5s) et le calcul/vérification HMAC-SHA256 `X-Ceilow-Signature` dans `src/lib/webhook-security.ts`
- [ ] T068 [US4] Implémenter `WebhookOutboxService` (insertion `WebhookDelivery` en transaction, dispatch, backoff `1m/5m/30m/2h/12h` vers `dead_letter`, relance manuelle) dans `src/lib/services/webhook-outbox.service.ts` et raccorder les 5 événements dans `src/lib/services/invoice.service.ts`, `src/lib/services/mecef-state-machine.service.ts` et `src/lib/services/accounting.service.ts`
- [ ] T069 [US4] Implémenter le worker cron 1 minute protégé par `CRON_SECRET` (dispatch/retry Webhooks, réconciliation DGI `submitted`/`unknown`, purge Sandbox > 45j, purge `ApiCallLog` > 90j, purge `IdempotencyRecord` et `PartnerAuthCode` expirés) dans `src/app/api/cron/api-worker/route.ts`
- [ ] T070 [P] [US4] Implémenter les endpoints `/api/v1/webhooks` (`GET`, `POST`) dans `src/app/api/v1/webhooks/route.ts`, `DELETE` dans `src/app/api/v1/webhooks/[id]/route.ts`, `POST /test` dans `src/app/api/v1/webhooks/[id]/test/route.ts` et `GET /deliveries` (curseur) dans `src/app/api/v1/webhooks/[id]/deliveries/route.ts`
- [ ] T071 [P] [US4] Implémenter les routes BFF internes Webhooks (RBAC `owner`/`admin`) dans `src/app/api/settings/webhooks/route.ts`, `src/app/api/settings/webhooks/[id]/route.ts`, `src/app/api/settings/webhooks/[id]/test/route.ts`, `src/app/api/settings/webhooks/[id]/deliveries/route.ts` et `src/app/api/settings/webhooks/deliveries/[deliveryId]/retry/route.ts`
- [ ] T072 [US4] Créer l'interface de gestion des Webhooks (recherche MCP `21st` préalable, abonnements par environnement, ping test, tableau dépliable des livraisons, relance `dead_letter`, `ConfirmDialog`) dans `src/components/features/api/WebhooksManager.tsx` et l'intégrer dans `src/views/Parametres.tsx`
- [ ] T073 [P] [US4] Implémenter le générateur de spécification OpenAPI 3.1 à partir des schémas Zod partagés dans `src/lib/openapi.ts`
- [ ] T074 [US4] Implémenter l'endpoint public `GET /api/v1/openapi.json` avec CORS dans `src/app/api/v1/openapi.json/route.ts`
- [ ] T075 [P] [US4] Configurer les métadonnées SEO et données structurées JSON-LD du portail développeurs dans `src/app/developers/layout.tsx`
- [ ] T076 [US4] Créer le portail développeurs interactif (référence OpenAPI dynamique, guide Démarrer en 5 minutes, exemples cURL / PHP / Python / Node.js sans secrets réels, guides `X-Ceilow-Signature` et `Idempotency-Key`, conformité tokens Ceilow) dans `src/app/developers/page.tsx`
- [ ] T077 [US4] Ajouter le lien vers `/developers` dans le pied de page public `src/components/layout/PublicFooter.tsx` et référencer la route dans `src/app/sitemap.ts`

**Checkpoint** : Notifications temps réel sécurisées, automatisation cron 1 minute et documentation publique `/developers` opérationnelles.

---

## Phase 7 : User Story 5 - Mode Partenaire SaaS Connect par Consentement Délégué (Priority: P5)

**Goal** : Permettre aux éditeurs SaaS partenaires vérifiés d'obtenir un accès OAuth 2.0 entreprise par entreprise accordé exclusivement par un `owner` ou `admin`, avec révocation immédiate, gestion CLI opérateur des `PartnerApp` et préparation du cadre juridique DGI SFE et APDP Bénin avant ouverture publique généralisée.

**Independent Test** : Créer et vérifier une `PartnerApp` via `scripts/manage-partner-app.ts`, simuler un échange OAuth 2.0 après consentement d'un `owner` sur `/oauth/authorize` (`PartnerAuthCode` à usage unique), appeler `/api/v1/invoices` avec `X-Ceilow-Company-Id`, puis révoquer le lien dans Paramètres et vérifier le rejet immédiat des jetons.

- [ ] T078 [P] [US5] Écrire les tests d'intégration du flux OAuth 2.0 partenaire (consentement `owner`/`admin` uniquement, usage unique `PartnerAuthCode`, header `X-Ceilow-Company-Id`, respect des scopes, révocation instantanée) dans `src/test/api-v1/us5-partner-oauth.test.ts`
- [ ] T079 [US5] Implémenter `PartnerOAuthService` (codes d'autorisation persistés dans `PartnerAuthCode` à usage unique TTL 5 min, émission/rafraîchissement `PartnerAccessToken`, gestion `PartnerCompanyLink`, révocation en cascade) dans `src/lib/services/partner-oauth.service.ts`
- [ ] T080 [US5] Étendre `requireApiAuth` pour authentifier les jetons `PartnerAccessToken` avec résolution obligatoire de `X-Ceilow-Company-Id`, vérification du lien actif et contrôle strict des scopes dans `src/lib/api-v1-auth.ts`
- [ ] T081 [P] [US5] Créer l'écran de consentement OAuth 2.0 (réservé aux rôles `owner` et `admin`, affichage clair des permissions et de l'environnement, design mobile-first Ceilow) dans `src/app/oauth/authorize/page.tsx`
- [ ] T082 [P] [US5] Implémenter `POST /api/v1/oauth/token` dans `src/app/api/v1/oauth/token/route.ts` et `POST /api/v1/partner/companies` (réservé aux `PartnerApp` vérifiées) dans `src/app/api/v1/partner/companies/route.ts`
- [ ] T083 [P] [US5] Implémenter `GET /api/settings/partner-links` dans `src/app/api/settings/partner-links/route.ts` et `DELETE /api/settings/partner-links/[id]` (révocation + `AuditLog`) dans `src/app/api/settings/partner-links/[id]/route.ts`
- [ ] T084 [US5] Créer le composant de gestion et révocation des applications partenaires autorisées (avec `ConfirmDialog` et affichage mobile en cartes) dans `src/components/features/api/PartnerLinksManager.tsx` et l'intégrer dans `src/views/Parametres.tsx`
- [ ] T085 [P] [US5] Rédiger la documentation juridique et de gouvernance (checklist homologation SFE DGI, projet de CGU API, avenant de sous-traitance APDP Bénin, politique de rétention 10 ans / 90j / 45j) dans `docs/legal/api-v1-cgu-et-dpa-apdp.md`
- [ ] T086 [P] [US5] Créer le script CLI opérateur pour créer, vérifier (`is_verified`), activer/désactiver (`is_active`) une `PartnerApp` et basculer `Company.is_suspended` dans `scripts/manage-partner-app.ts`

**Checkpoint** : Mode Partenaire SaaS Connect OAuth 2.0 complet, administrable par CLI et prêt pour revue juridique.

---

## Phase 8 : Polish, Audit de Sécurité et Contrôles de Livraison

**Purpose** : Vérification transversale de sécurité (zéro fuite de secret), intégration à la suite de tests globale, contrôle qualité UI Constitution Ceilow et validation complète de build avant livraison.

- [ ] T087 [P] Écrire et exécuter l'audit automatisé de non-fuite des secrets (`mecef_token`, `key_hash`, `secret_encrypted` absents des réponses JSON, logs `ApiCallLog`/`MecefLog`/`AuditLog`, messages d'erreur et `/api/v1/openapi.json`) dans `src/test/api-v1/secret-leak-audit.test.ts`
- [ ] T088 Enregistrer toutes les suites `src/test/characterization/*.test.ts` et `src/test/api-v1/*.test.ts` dans `src/test/run-all-tests.ts`
- [ ] T089 [P] Auditer `src/views/Parametres.tsx`, `src/components/features/api/`, `src/app/developers/page.tsx` et `src/app/oauth/authorize/page.tsx` pour confirmer tokens sémantiques, police Inter + `tnum` dans l'app, zéro emoji, zéro `backdrop-blur`, états de chargement, toasts et responsive `375px` / tablette / desktop
- [ ] T090 Exécuter l'ensemble des 6 scénarios de validation bout en bout documentés dans `specs/002-public-api-v1/quickstart.md`
- [ ] T091 Exécuter les contrôles bloquants de livraison (`npx tsc --noEmit`, `pnpm test:unit`, `pnpm build`) sur l'ensemble du projet (`tsconfig.json`, `package.json`) et corriger toute erreur ou avertissement bloquant
- [ ] T092 Mettre à jour `PROJECT_MEMORY.md` après chaque jalon implémenté et consigner la clôture de livraison de `002-public-api-v1`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup & Caractérisation)** : Aucune dépendance ; démarre immédiatement.
- **Phase 2 (Foundational)** : Dépend de Phase 1 ; bloque l'ensemble des User Stories (Phases 3 à 7).
- **Phase 3 (US1 - P1, MVP)** : Dépend de Phase 2 ; aucune dépendance sur US2..US5.
- **Phase 4 (US2 - P2)** : Dépend de Phase 2 (`ApiKey`, `SandboxProvisioner`, `crypto.ts`) ; indépendante de US3..US5.
- **Phase 5 (US3 - P3)** : Dépend de Phase 2 (`AccountingService`, `FiscalPeriod`, `SequenceCounter`, `IdempotencyGuard`) ; indépendante de US2, US4, US5.
- **Phase 6 (US4 - P4)** : Dépend de Phase 2 et des points d'insertion métier de US1/US3 (`InvoiceService`, `MecefStateMachineService`, `AccountingService`) pour l'émission Outbox et le cron.
- **Phase 7 (US5 - P5)** : Dépend de Phase 2 (`PartnerApp`, `PartnerCompanyLink`, `PartnerAuthCode`, `PartnerAccessToken`, `requireApiAuth`) et des composants UI de Phase 4 (`Parametres.tsx`).
- **Phase 8 (Polish & Contrôles)** : Dépend de l'achèvement de toutes les phases cibles avant mise en production.

### User Story Dependencies

- **US1 (P1)** : Autonome après Phase 2 (livrable MVP complet avec CLI `scripts/create-api-key.ts` pour le pilote Kilimandjaro).
- **US2 (P2)** : Autonome après Phase 2 (ajoute le libre-service UI et BFF pour Dirigeant/Administrateur).
- **US3 (P3)** : Autonome après Phase 2 (expose comptabilité SYSCOHADA, périodes fiscales et reporting).
- **US4 (P4)** : S'appuie sur Phase 2 + hooks Outbox dans les services US1/US3.
- **US5 (P5)** : S'appuie sur Phase 2 (`requireApiAuth`) + intégration UI dans `Parametres.tsx` (US2) et revue juridique préalable.

### Within Each User Story

- Tests (`T025`–`T027`, `T043`, `T055`, `T066`, `T078`) rédigés et vérifiés en échec avant implémentation des routes.
- Services métier et garde-fous de sécurité avant les Route Handlers HTTP.
- Endpoints BFF et recherche MCP `21st` avant les composants UI React.
- Vérification mobile/tablette/desktop et `tsc --noEmit` + `pnpm build` à chaque jalon.

---

## Parallel Examples

### Phase 2 (Foundational)

```text
T008 [P] src/lib/crypto.ts
T009 [P] src/lib/sequence.ts + src/lib/accounting.ts
T010 [P] src/lib/company-suspension.ts + src/lib/audit.ts
T011 [P] src/lib/observability/logger.ts
T012 [P] src/lib/api-v1-response.ts
T013 [P] src/lib/validators/api-v1.ts
T014 [P] src/lib/idempotency.ts
T015 [P] src/lib/rate-limit.ts
```

### User Story 1 (MVP Pilote Kilimandjaro)

```text
# Tests en parallèle :
T025 [P] [US1] src/test/api-v1/us1-invoicing-mecef.test.ts
T026 [P] [US1] src/test/api-v1/concurrency-idempotency.test.ts
T027 [P] [US1] src/test/api-v1/anti-idor-isolation.test.ts

# Routes sous-ressources factures en parallèle après T034 :
T035 [P] [US1] src/app/api/v1/invoices/[id]/route.ts
T036 [P] [US1] src/app/api/v1/invoices/[id]/convert/route.ts
T037 [P] [US1] src/app/api/v1/invoices/[id]/validate/route.ts
T039 [P] [US1] src/app/api/v1/invoices/[id]/payments/route.ts
T040 [P] [US1] src/app/api/v1/invoices/[id]/pdf/route.ts
T041 [P] [US1] src/app/api/v1/invoices/[id]/qrcode/route.ts
```

### User Story 2 (Libre-Service UI & RBAC)

```text
# Routes BFF Paramètres en parallèle :
T044 [P] [US2] src/app/api/settings/mecef/route.ts + test/route.ts
T045 [P] [US2] src/app/api/settings/api-keys/route.ts + [id]/route.ts
T046 [P] [US2] src/app/api/settings/sandbox/reset/route.ts
T047 [P] [US2] src/app/api/settings/api-logs/route.ts

# Composants UI après T048 (recherche MCP 21st) :
T050 [P] [US2] src/components/features/api/ApiKeysManager.tsx
T051 [P] [US2] src/components/features/api/ApiCallLogsTable.tsx
T052 [P] [US2] src/components/features/api/SandboxStatusCard.tsx
```

---

## Implementation Strategy

### MVP First (Phases 1 + 2 + 3 — User Story 1 Uniquement)

1. Compléter la **Phase 1** (caractérisation et correctifs d'audit existants).
2. Compléter la **Phase 2** (migration Prisma, services partagés, Sandbox fantôme, auth API, idempotence, rate limit, middleware).
3. Compléter la **Phase 3 (US1)** incluant `scripts/create-api-key.ts`.
4. **STOP et VALIDER** : exécuter `T025`–`T027` + scénario 2 du `quickstart.md` et livrer le pilote **Kilimandjaro** en Sandbox puis Production dès configuration e-MECeF.

### Incremental Delivery

1. **Incrément 1 (MVP)** : Phases 1 + 2 + US1 -> API de facturation e-MECeF + tiers + PDF/QR opérationnelle pour ERP/POS.
2. **Incrément 2** : US2 -> Autonomie complète des Dirigeants/Administrateurs dans `/parametres` (jeton DGI, clés multi-rotation, logs, reset Sandbox).
3. **Incrément 3** : US3 -> Comptabilité SYSCOHADA complète (`accounts`, `accounting/entries`, `fiscal-periods`, `vat/preview`, `reporting`).
4. **Incrément 4** : US4 -> Webhooks Outbox SSRF-safe, worker cron 1 minute et portail public `/developers`.
5. **Incrément 5** : US5 -> Mode Partenaire SaaS Connect OAuth 2.0 (avec CLI `scripts/manage-partner-app.ts` et après validation juridique DGI SFE / CGU / APDP) + Phase 8 Polish final.

---

## Notes

- `[P]` indique des tâches portant sur des fichiers distincts sans dépendance mutuelle immédiate.
- `[USx]` relie chaque tâche à sa User Story d'origine dans `specs/002-public-api-v1/spec.md`.
- Toute tâche UI (`T049`–`T053`, `T072`, `T076`, `T081`, `T084`) impose la vérification préalable des composants sur MCP `21st` et le contrôle responsive `375px` / tablette / desktop.
- Chaque jalon validé doit déclencher `npx tsc --noEmit`, `pnpm test:unit`, `pnpm build` et la mise à jour immédiate de `PROJECT_MEMORY.md`.
