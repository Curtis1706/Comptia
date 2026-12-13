# Tasks: Contrôle d'accès, facturation dédiée et quotas de l'API Ceilow

**Input**: Documents de conception dans `/specs/003-api-billing-access/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/api-contracts.md, quickstart.md

**Tests**: non demandés dans la spécification. La validation passe par `quickstart.md`, `npx tsc --noEmit` et `pnpm build`.

**Organization**: tâches regroupées par user story pour permettre une livraison et un test indépendants.

## Format: `[ID] [P?] [Story] Description`

- **[P]** : exécutable en parallèle (fichiers différents, aucune dépendance en attente)
- **[Story]** : US1 à US5, correspondant aux user stories de `spec.md`
- Chaque tâche cite le chemin exact du fichier concerné

## Conventions du projet (rappel de la constitution)

- Réponses API au format `{ success, data, error }` ; TypeScript strict sans `any` injustifié
- Couleurs uniquement par tokens sémantiques ; aucun emoji ; cibles tactiles de 44 px ; cartes empilées sous `lg`
- Toast et indicateur de chargement sur chaque action ; journal d'audit sur chaque décision sensible
- Avant tout composant d'interface, recherche via le MCP `21st` ; composant adapté aux tokens Ceilow
- Après chaque lot : `npx tsc --noEmit` puis `pnpm build` ; mise à jour de `PROJECT_MEMORY.md`

---

## Phase 1: Setup

**Purpose**: préparer le schéma et les contrats partagés

- [X] T001 Ajouter les énumérations `ApiAccessStatus`, `ApiBillingStatus`, `ApiBillingMode`, `ApiPaymentProofStatus`, `ApiBillingFrequency` et les valeurs `API_ACCESS_APPROVE`, `API_ACCESS_REJECT`, `API_ACCESS_REVOKE`, `API_PLAN_CONFIGURE`, `API_SANDBOX_TOGGLE`, `API_PAYMENT_APPROVE`, `API_PAYMENT_REJECT`, `API_PAYMENT_CONFIG_UPDATE` à `AdminAuditAction` dans `prisma/schema.prisma`
- [X] T002 Ajouter les modèles `ApiAccessSubscription`, `ApiAccessRequest`, `ApiPaymentProof`, `ApiIfuTrialRegistry`, `ApiMonthlyUsageSnapshot` avec leurs index et contraintes d'unicité dans `prisma/schema.prisma`
- [X] T003 Ajouter les champs `api_pay_mobile_number`, `api_pay_holder_name`, `api_pay_mobile_networks`, `api_pay_bank_details`, `api_pay_instructions` à `SystemConfig` et les champs `default_monthly_fee_xof`, `default_annual_fee_xof`, `default_included_invoices`, `default_overage_fee_xof` à `PartnerApp` dans `prisma/schema.prisma`
- [X] T004 Exécuter `npx prisma generate` puis `npx prisma db push` sur la base de développement et vérifier la création des tables
- [X] T005 [P] Créer les schémas Zod (demande d'accès, preuve de paiement, décision admin, configuration de paiement, mise à jour de contrat) dans `src/lib/validators/api-access.ts`

---

## Phase 2: Foundational

**Purpose**: logique métier partagée qui bloque toutes les user stories

**CRITIQUE**: aucune user story ne peut démarrer avant la fin de cette phase

- [X] T006 Créer `src/lib/services/api-access.service.ts` : lecture ou création paresseuse de l'abonnement d'une entreprise, calcul de l'état effectif (`trialing`, `grace`, `suspended`, `active`) à partir des dates, fonction `assertProductionAllowed(companyId)` renvoyant les codes `API_PRODUCTION_NOT_APPROVED` et `API_SUBSCRIPTION_SUSPENDED`
- [X] T007 Créer `src/lib/services/api-usage.service.ts` : décompte des factures certifiées d'un mois (heure du Bénin, `mecef_state = confirmed`, créées par clé API ou partenaire en environnement live), mise à jour de `ApiMonthlyUsageSnapshot`, fonction de recalcul complet
- [X] T008 [P] Ajouter dans `src/lib/email.ts` les modèles d'e-mails : nouvelle demande (admin), décision sur demande, preuve soumise (admin), preuve validée ou refusée, relances d'essai J-2 et J-1, entrée en grâce, suspension, alertes de quota 80 % et 100 %
- [X] T009 [P] Ajouter les codes `API_PRODUCTION_NOT_APPROVED`, `API_SUBSCRIPTION_SUSPENDED`, `API_SANDBOX_BLOCKED`, `SANDBOX_DAILY_LIMIT_REACHED` au type `ApiV1ErrorCode` dans `src/lib/api-v1-response.ts`
- [X] T010 Brancher les contrôles dans `requireApiAuth` de `src/lib/api-v1-auth.ts` : refus d'une clé live si accès non approuvé ou suspendu, refus d'une clé de test si le Sandbox est bloqué, sans aucun refus lié au volume mensuel, et maintien de l'accès en lecture aux factures déjà certifiées
- [X] T011 Rendre le plafond Sandbox configurable par client : lecture de `sandbox_daily_limit` à la place de `RATE_LIMITS.v1SandboxDailyInvoices` dans `src/lib/services/invoice.service.ts` et `src/app/api/settings/api-keys/route.ts`
- [X] T012 Créer le script idempotent `scripts/backfill-api-access.ts` (reprise des entreprises ayant une clé live active ou un lien partenaire actif, statut `approved` et `active`, période de 30 jours) conformément à `FR-019`

**Checkpoint**: la base et les contrôles d'exécution sont prêts

---

## Phase 3: User Story 1 - Sandbox libre et Production verrouillée par demande (Priority: P1) MVP

**Goal**: un nouvel inscrit teste tout de suite en Sandbox, la Production reste verrouillée, la demande d'accès est soumise et suivie.

**Independent Test**: scénarios 1 et 2 de `quickstart.md`.

- [X] T013 [US1] Créer `GET /api/settings/api-access` dans `src/app/api/settings/api-access/route.ts` (état Sandbox, état Production, contrat, consommation du mois, coordonnées de paiement, historique des preuves)
- [X] T014 [US1] Créer `POST /api/settings/api-access/request` dans `src/app/api/settings/api-access/request/route.ts` (une seule demande en attente, e-mail immédiat au Super-Admin, entrée d'audit entreprise)
- [X] T015 [US1] Modifier `POST /api/settings/api-keys` dans `src/app/api/settings/api-keys/route.ts` : refuser la clé live sans autorisation approuvée ou en suspension, laisser la clé de test libre, démarrer l'essai de 7 jours à la première clé live (la règle d'unicité par IFU est finalisée en US3)
- [X] T016 [US1] Modifier `GET /api/settings/api-keys` dans `src/app/api/settings/api-keys/route.ts` pour renvoyer l'état d'accès et masquer les prérequis Production tant que l'accès n'est pas approuvé
- [X] T017 [P] [US1] Rechercher via le MCP `21st` un composant de carte avec étapes numérotées, puis créer `src/components/features/api/ApiAccessPanel.tsx` : bloc « Mode Test (Sandbox) » toujours prêt, bloc « Mode Réel (Production) » en trois étapes, tarifs affichés, langage courant
- [X] T018 [P] [US1] Créer `src/components/features/api/ApiAccessRequestDialog.tsx` : formulaire court (usage, volume mensuel estimé, mode de facturation préféré, commentaire), validation en ligne, toast et spinner
- [X] T019 [US1] Intégrer `ApiAccessPanel` dans l'onglet Intégrations de `src/views/Parametres.tsx` et replier par défaut clés, webhooks et journaux tant que la Production n'est pas autorisée
- [X] T020 [US1] Afficher les statuts « En attente », « Rejetée » (avec motif) et « Révoquée » (avec motif) avec possibilité de redéposer une demande dans `src/components/features/api/ApiAccessPanel.tsx`

**Checkpoint**: Sandbox utilisable immédiatement, Production verrouillée, demande envoyable

---

## Phase 4: User Story 2 - Décisions et tarification par le Super-Admin (Priority: P1)

**Goal**: le Super-Admin accepte, refuse, révoque et règle le forfait de chaque client.

**Independent Test**: scénario 3 de `quickstart.md`.

- [X] T021 [US2] Créer `src/lib/services/api-billing.service.ts` : approbation d'une demande avec conditions, refus, révocation (toutes les clés live de l'entreprise), réintégration, blocage et déblocage du Sandbox, modification des tarifs et quotas
- [X] T022 [US2] Créer `POST /api/admin/api-billing/requests/[id]` dans `src/app/api/admin/api-billing/requests/[id]/route.ts` avec `withAdmin("system:write")`, `runAdminMutation`, motif obligatoire, e-mail à l'entreprise
- [X] T023 [US2] Créer `PATCH /api/admin/api-billing/subscriptions/[companyId]` dans `src/app/api/admin/api-billing/subscriptions/[companyId]/route.ts` (tarifs, quotas, plafond Sandbox, mode de facturation, rattachement partenaire, révocation, réintégration, blocage Sandbox, prolongation d'essai, exonération)
- [X] T024 [US2] Créer `GET /api/admin/api-billing` dans `src/app/api/admin/api-billing/route.ts` : file des demandes et liste des clients API avec conditions (les onglets paiements et relevés sont complétés en US3 et US5)
- [X] T025 [P] [US2] Rechercher via `21st` un tableau de données repliable puis créer `src/components/admin/api/ApiRequestsTable.tsx` : colonnes entreprise, demandeur, IFU, usage, volume estimé, date, statut ; sous `lg`, cartes empilées
- [X] T026 [P] [US2] Créer `src/components/admin/api/ApiDecisionDialog.tsx` : formulaire d'acceptation (niveau d'accès, forfait mensuel et annuel, volume inclus, tarif de dépassement, plafond Sandbox, mode de facturation, motif) et de refus, confirmation modale pour la révocation
- [X] T027 [P] [US2] Créer `src/components/admin/api/ApiClientsTable.tsx` : clients autorisés avec conditions éditables, actions modifier, révoquer, bloquer le Sandbox
- [X] T028 [US2] Restructurer `src/app/(admin)/admin/api/page.tsx` en onglets (Demandes, Clients API, puis onglets existants Partenaires, Clés et activité, Webhooks) sans perdre les fonctions actuelles
- [X] T029 [US2] Ajouter le lien et le badge de demandes en attente dans `src/components/admin/AdminSidebar.tsx`

**Checkpoint**: le Super-Admin pilote accès et tarifs

---

## Phase 5: User Story 3 - Essai unique par IFU, preuve de paiement, grâce et suspension (Priority: P1)

**Goal**: un seul essai de 7 jours par IFU, paiement par capture validée par le Super-Admin, grâce de 3 jours puis suspension automatique.

**Independent Test**: scénarios 4, 6, 7 et 10 de `quickstart.md`.

- [X] T030 [US3] Compléter `src/lib/services/api-access.service.ts` : création atomique de l'entrée `ApiIfuTrialRegistry` à la première clé live d'un IFU, refus d'un second essai pour le même IFU, calcul de `trial_ends_at`, entrée en grâce de 3 jours, suspension
- [X] T031 [US3] Compléter `src/lib/services/api-billing.service.ts` : validation d'une preuve (prolongation de 1 ou 12 mois, état `active`, effacement de la grâce et des relances) et refus avec motif
- [X] T032 [US3] Créer `GET` et `POST /api/settings/api-payments` dans `src/app/api/settings/api-payments/route.ts` : upload multipart (PNG, JPEG, WebP, PDF, 5 Mo), envoi sur R2 via `storage.uploadFile` dans `api-payments/<companyId>`, référence unique par canal, montant attendu calculé côté serveur, e-mail au Super-Admin
- [X] T033 [US3] Créer `POST /api/admin/api-billing/payments/[id]` dans `src/app/api/admin/api-billing/payments/[id]/route.ts` (valider ou refuser, motif, audit, e-mail au client)
- [X] T034 [US3] Créer `GET /api/admin/api-billing/payments/[id]/proof` dans `src/app/api/admin/api-billing/payments/[id]/proof/route.ts` : lecture sécurisée depuis R2, `Cache-Control: private, no-store`, aucun accès public
- [X] T035 [US3] Créer `PUT /api/admin/api-billing/payment-config` dans `src/app/api/admin/api-billing/payment-config/route.ts` (numéro Mobile Money, titulaire, réseaux, coordonnées bancaires, consignes)
- [X] T036 [US3] Étendre `src/app/api/cron/api-worker/route.ts` : transitions essai vers grâce vers suspension, relances J-2 et J-1 dédupliquées par `reminder_stage`, aucune relance pour un compte à jour
- [X] T037 [P] [US3] Créer `src/components/features/api/ApiPaymentProofForm.tsx` : coordonnées affichées, choix mensuel ou annuel avec montant calculé, canal, référence, dépôt de capture avec barre de progression, état de chaque preuve
- [X] T038 [P] [US3] Créer `src/components/admin/api/ApiPaymentsTable.tsx` : file des preuves, aperçu de la capture, boutons Valider et Refuser avec motif
- [X] T039 [P] [US3] Créer `src/components/admin/api/ApiPaymentConfigForm.tsx` : édition des coordonnées de paiement
- [X] T040 [US3] Ajouter les onglets Preuves de paiement et Coordonnées de paiement dans `src/app/(admin)/admin/api/page.tsx` et intégrer `ApiPaymentProofForm` dans `src/components/features/api/ApiAccessPanel.tsx`
- [X] T041 [US3] Appliquer le plafond Sandbox par client avec le code `SANDBOX_DAILY_LIMIT_REACHED` et un message clair dans `src/lib/services/invoice.service.ts`

**Checkpoint**: cycle complet essai, paiement, grâce, suspension

---

## Phase 6: User Story 4 - Continuité de caisse et dépassement (Priority: P2)

**Goal**: aucune coupure au dépassement de 5 000 factures, comptage exact, alertes de quota.

**Independent Test**: scénario 5 de `quickstart.md`.

- [X] T042 [US4] Incrémenter `ApiMonthlyUsageSnapshot` à la confirmation DGI d'une facture live créée par API dans `src/lib/services/mecef-state-machine.service.ts` via `api-usage.service.ts`
- [X] T043 [US4] Calculer forfait, dépassement et total dû par mois dans `src/lib/services/api-usage.service.ts` (aucun refus de certification au dépassement)
- [X] T044 [US4] Ajouter dans `src/app/api/cron/api-worker/route.ts` le recalcul des snapshots et les alertes de quota à 80 % et 100 % (une alerte par seuil et par mois)
- [X] T045 [P] [US4] Créer `src/components/features/api/ApiUsageMeter.tsx` : jauge du mois (certifiées, incluses, dépassement, montant estimé) avec explication en une phrase, intégrée dans `ApiAccessPanel.tsx`

**Checkpoint**: consommation exacte et visible, jamais de blocage

---

## Phase 7: User Story 5 - Cockpit Super-Admin, Option A et Option B (Priority: P2)

**Goal**: supervision complète et règles partenaire Option A (`FR-021`).

**Independent Test**: scénarios 8 et 9 de `quickstart.md`.

- [X] T046 [US5] Implémenter dans `src/lib/services/api-access.service.ts` la règle partenaire : établissement rattaché pendant la fenêtre d'essai du partenaire hérite de `trial_ends_at` ; hors fenêtre, clé délivrée immédiatement, statut `payment_review`, aucun nouvel essai
- [X] T047 [US5] Appliquer cette règle dans `src/lib/services/partner-oauth.service.ts` (`provisionPartnerCompany`) et dans `POST /api/settings/api-keys`
- [X] T048 [US5] Gérer le refus d'une preuve d'un établissement en `payment_review` : révoquer uniquement ses clés live dans `src/lib/services/api-billing.service.ts`
- [X] T049 [US5] Compléter `GET /api/admin/api-billing` : relevés mensuels consolidés par partenaire (Option A) et par établissement direct (Option B), exclusion des comptes Sandbox seul et en essai, export CSV
- [X] T050 [P] [US5] Créer `src/components/admin/api/ApiStatementsTable.tsx` : relevé du mois par partenaire et par établissement (forfait, dépassement, total dû)
- [X] T051 [P] [US5] Créer `src/components/admin/api/ApiClientDetailDrawer.tsx` : fiche d'un client (clés actives, débit par minute, appels récents, erreurs, notifications sortantes, actions de modération)
- [X] T052 [US5] Ajouter l'onglet Relevés et le tiroir de détail dans `src/app/(admin)/admin/api/page.tsx` et afficher les KPI (demandes en attente, preuves à vérifier, clients actifs, revenu attendu du mois)
- [X] T053 [US5] Étendre `src/app/api/admin/api-supervision/route.ts` pour joindre l'état de facturation et le dépassement aux clés et journaux affichés

**Checkpoint**: pilotage complet et règles partenaire opérationnelles

---

## Phase 8: Polish et transversal

- [X] T054 [P] Vérifier l'accessibilité et le mobile-first (375 px, 768 px, 1280 px) des écrans Intégrations et `/admin/api` : aucun défilement horizontal, cibles de 44 px, focus et touche Échap sur les modales
- [X] T055 [P] Relire tous les textes en français courant sans jargon inutile (`FR-020`), sans emoji ni tiret cadratin
- [X] T056 Mettre à jour la documentation développeur (`src/app/developers/` et `src/app/api/v1/openapi.json/route.ts`) avec les nouveaux codes d'erreur et la distinction Mode Test et Mode Réel
- [X] T057 Exécuter le script `scripts/backfill-api-access.ts` sur la base cible et contrôler qu'aucun pilote actif n'est coupé
- [X] T058 Exécuter les 11 scénarios de `specs/003-api-billing-access/quickstart.md` et consigner les résultats
- [X] T059 Exécuter `npx tsc --noEmit` puis `pnpm build` (code 0 obligatoire) et mettre à jour `PROJECT_MEMORY.md`

---

## Dépendances et ordre d'exécution

- Setup (Phase 1) puis Foundational (Phase 2) : bloquent tout le reste
- US1, US2 et US3 sont de priorité P1 ; US2 dépend des services de la Phase 2, US3 réutilise les services d'US2 (`api-billing.service.ts`) ; US4 et US5 dépendent d'US3 pour l'état d'abonnement
- Polish (Phase 8) après les stories retenues

```text
Phase 1 -> Phase 2 -> US1 -> US2 -> US3 -> US4
                                    \-> US5
                                         -> Phase 8
```

### Opportunités de parallélisme

- Phase 1 : T005 en parallèle des tâches de schéma une fois T001 à T003 écrites
- Phase 2 : T008 et T009 en parallèle de T006 et T007
- US1 : T017 et T018 ensemble
- US2 : T025, T026 et T027 ensemble
- US3 : T037, T038 et T039 ensemble
- US5 : T050 et T051 ensemble

## Stratégie d'implémentation

1. MVP : Phases 1, 2 et US1 (Sandbox libre, Production verrouillée, demande envoyée) puis US2 (décisions) : le verrou commercial est alors en place.
2. Ajouter US3 (essai unique, paiement par capture, grâce, suspension) pour encaisser.
3. Ajouter US4 puis US5 (continuité, relevés, partenaires Option A).
4. Après chaque phase : `npx tsc --noEmit`, `pnpm build`, mise à jour de `PROJECT_MEMORY.md`.
5. Avant la mise en production : T057 (reprise des comptes) pour ne couper aucun pilote.

## Notes

- Ne jamais afficher une capture de paiement par URL publique.
- Les montants par défaut (13 000, 130 000, 5 000, 3, 500) restent modifiables par client sans redéploiement.
- Le numéro de paiement n'est jamais écrit en dur dans le code.
