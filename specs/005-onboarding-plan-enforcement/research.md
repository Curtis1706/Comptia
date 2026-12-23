# Recherche & Arbitrages Techniques : Inscription multi-etapes, choix de forfait et application des limites (`005-onboarding-plan-enforcement`)

**Date** : 2026-12-13  
**Branche** : `005-onboarding-plan-enforcement`  
**Source** : `specs/005-onboarding-plan-enforcement/spec.md`

---

## 1. Separation stricte Abonnement SaaS vs Abonnement API Production

- **Decision** : Creer une table dediee `SaasIfuTrialRegistry` distincte de `ApiIfuTrialRegistry` (`003-api-billing-access`), et exclure du compteur mensuel SaaS toutes les factures emises via l'API publique (`api_key_id IS NOT NULL`, `partner_app_id IS NOT NULL` ou `fiscal_profile_id IS NOT NULL`) ainsi que les tenants Sandbox (`company.is_sandbox_tenant = true`).
- **Rationale** : Un commercant ou integrateur peut utiliser l'API Production Ceilow avec son propre forfait API (`13 000 FCFA/mois`, `5 000 factures`) tout en gardant un compte SaaS sur le Plan Gratuit, et inversement. Partager les compteurs de factures ou le registre d'essai IFU creerait des blocages croises illicites.
- **Alternatives considered** : Reutiliser `ApiIfuTrialRegistry` avec un champ `scope` (ecarte pour conserver une separation schema stricte et des migrations 100 % additives sans risque sur `003-api-billing-access`).

---

## 2. Table centralisee des capacites (`PLAN_CAPABILITIES`) et surcharges Super-Admin

- **Decision** : Centraliser la matrice officielle des 4 forfaits (`gratuit`, `pro`, `entreprise`, `cabinet`) dans un service unique cote serveur (`src/lib/services/plan-entitlements.service.ts`) aligne sur `src/app/tarifs/page.tsx`, et ajouter 4 colonnes nullable d'override sur `Subscription` (`custom_max_invoices_per_month`, `custom_max_users`, `custom_max_employees`, `custom_max_ocr_per_month`). Convention uniforme : `null` = defaut du forfait, `-1` = illimite, `>= 0` = plafond personnalise.
- **Rationale** : Une source unique de verite evite toute divergence entre le badge affiche a l'ecran, les tarifs Super-Admin et le blocage serveur. La convention `-1` / `null` permet au Super-Admin d'accorder facilement des quotas sur mesure a un client pilote depuis `/admin/subscriptions` sans changer son type de forfait.
- **Alternatives considered** : Stocker la grille uniquement en base dans `SystemConfig` (plus lent sans cache et risque d'oubli lors des evolutions ; mieux vaut des constantes TypeScript versionnees + overrides par `Subscription`).

### Matrice de reference retenue

| Capacite / Module | Plan Gratuit | Plan Pro (14j essai ou actif) | Entreprise | Cabinet |
| :--- | :--- | :--- | :--- | :--- |
| Tarif mensuel par defaut | `0 FCFA` | `15 000 FCFA` | `45 000 FCFA` | `45 000 FCFA` |
| Tarif annuel par defaut | `0 FCFA` | `150 000 FCFA` (`12 500/mois`) | `450 000 FCFA` | `450 000 FCFA` |
| Factures DGI e-MECeF / mois | `10` | Illimite (`null`) | Illimite (`null`) | Illimite (`null`) |
| Utilisateurs / collaborateurs | `1` (proprietaire seul) | `5` | Illimite (`null`) | Illimite (`null`) |
| Salaries actifs en Paie | `0` (module verrouille) | `10` | Illimite (`null`) | Illimite (`null`) |
| Scans OCR / mois | `10` | `150` | Illimite (`null`) | Illimite (`null`) |
| Modules libres | Dashboard, Facturation (<=10), Devis, Tiers, Documents (depot manuel) | Tous les modules PME (Paie, TVA, Rapprochement, Comptabilite, Reporting/DSF) | Tous + multi-societes | Tous + portail cabinet |

---

## 3. Decoupage calendaire mensuel a l'heure du Benin (UTC+1)

- **Decision** : Introduire un utilitaire `getBeninMonthWindow(now)` retournant `[startUtc, endUtc)` exactement cale sur `00:00:00` le 1er du mois a `UTC+1` (soit `23:00:00Z` le dernier jour du mois precedent). Compter les factures certifiees DGI sur `mecef_confirmed_at >= startUtc` (avec repli `issue_date >= startUtc` si `mecef_confirmed_at` est nul sur d'anciennes lignes, uniquement lorsque `mecef_state = 'confirmed'`, `type != 'quote'`, `api_key_id IS NULL`, `partner_app_id IS NULL` et `fiscal_profile_id IS NULL`).
- **Rationale** : Un horodatage calcule via `new Date(now.getFullYear(), now.getMonth(), 1)` sur Vercel (UTC) provoque un decalage d'une heure a minuit Cotonou (`UTC+1`). Utiliser un calcul explicite `UTC+1` garantit la coherence avec les compteurs mensuels API (`003-api-billing-access`) et la regle specifiee.
- **Alternatives considered** : Utiliser une dependance `date-fns-tz` supplementaire (inutile pour un decalage fixe `UTC+1` sans changement d'heure au Benin).

---

## 4. Distinction depot manuel simple vs analyse OCR (`Document.ocr_triggered_at`)

- **Decision** : Ajouter la colonne nullable `ocr_triggered_at DateTime?` (indexee avec `company_id`) sur `Document` et un champ optionnel `run_ocr` (par defaut `true` pour retrocompatibilite UI, ou `false` quand le quota est atteint / sur choix utilisateur) dans `POST /api/documents/upload`. Pour `POST /api/accounting/reconcile/bank/ocr` (qui analyse les releves en memoire sans creer de ligne `Document`), chaque appel reussi enregistre un `AuditLog` (`action: "CREATE"`, `entity: "BankOcrScan"`). Le compteur OCR mensuel (`UTC+1`) additionne les `Document` avec `ocr_triggered_at` dans le mois et les `AuditLog` (`entity = "BankOcrScan"`) du mois.
- **Rationale** : La specification exige que le depot manuel simple de pieces justificatives sans extraction OCR reste possible sur tous les forfaits meme lorsque le plafond mensuel OCR (`10` ou `150`) est atteint (`FR-006`, `FR-007`).
- **Alternatives considered** : Compter `prisma.document.count()` brut sur le mois (bloquerait injustement l'archivage manuel de factures/recus sans OCR des que 10 fichiers sont uploades en Gratuit).

---

## 5. Expiration d'essai 14 jours et d'abonnement : garde paresseuse + cron quotidien

- **Decision** : Evaluer l'echeance a deux niveaux complementaires :
  1. **Evaluation temps reel (paresseuse)** dans `resolveEffectiveSubscription(companyId)` : si `subscription.plan !== 'gratuit'`, qu'aucun justificatif `pending` n'est pas encore tranche ou que la date limite (`trial_ends_at` pour `trialing`, `current_period_end` pour `active`) est strictement depassee, basculer immediatement en base vers `plan = 'gratuit'`, `status = 'active'`, `amount_xof = 0`, en journalisant l'evenement, avant de retourner les droits effectifs.
  2. **Cron quotidien** (`processSaasBillingCron(now)` rattache a `/api/cron/api-worker`) : envoie les rappels e-mail d'essai `J-3`, `J-1`, `J0` et de renouvellement avec colonnes d'idempotence (`trial_reminder_j3_sent_at`, `trial_reminder_j1_sent_at`, `trial_expired_notified_at`, `renewal_reminder_sent_at`), et execute la bascule automatique vers `gratuit` meme si le client ne s'est pas connecte.
- **Rationale** : `vercel.json` execute `/api/cron/api-worker` une fois par jour a 03h00 UTC. L'evaluation paresseuse garantit qu'un essai expire a 10h00 est applique a 10h01 sans attendre 03h00 le lendemain, tandis que le cron assure les relances e-mail a J-3/J-1/J0.
- **Alternatives considered** : Bloquer uniquement au cron (laisserait un delai jusqu'a 24h apres expiration) ; cron dedie toutes les heures (inutile et incompatible avec les limites simples de planification).

---

## 6. Modules Pro en mode lecture seule et export apres retrogradation (Q1 : Option A)

- **Decision** : Introduire deux niveaux de controle sur les modules Pro (`payroll`, `bank_reconciliation`, `vat_declarations`, `accounting_entries` manuel, `reporting`) :
  - **Routes `GET` et d'export** (`/api/payroll/**` GET + PDF/CNSS/IPTS, `/api/vat/**` GET + PDF/CSV, `/api/accounting/reconcile/bank` + `ledger`, `/api/accounting/entries` + `export` + `lettering/list`, `/api/reporting/**` + `dsf/export`) : **toujours autorisees** en lecture pour que l'historique cree pendant l'essai ou avant expiration reste 100 % consultable et exportable (conformite OHADA / APDP).
  - **Routes d'ecriture/mutation** (`POST`, `PUT`, `PATCH`, `DELETE` sur employes, paie, validation TVA, import/match rapprochement, creation/validation/lettrage d'ecritures manuelles) : protegees par `assertPlanModuleWriteAllowed(companyId, module)`, renvoyant HTTP `403` avec code `PLAN_MODULE_LOCKED` lorsque le forfait effectif est `gratuit`.
  - **Interface Frontend** : verifier s'il existe des donnees historiques dans le module. Si oui, afficher les tableaux et boutons d'export en lecture seule avec un bandeau `PlanGateBanner` (« Votre forfait Gratuit permet de consulter et exporter votre historique. Passez au Plan Pro pour creer ou valider... ») et desactiver les boutons d'action ; si le module est completement vide, afficher `<PlanLockedScreen>` presentant le module et le bouton d'activation (essai 14j en 1 clic si eligible, sinon passage Pro).
- **Rationale** : Repond exactement a la decision Q1 Option A : zero perte ou blocage d'export sur les donnees saisies, tout en empechant l'utilisation active des modules payants sur le Plan Gratuit.
- **Alternatives considered** : Middleware global bloquant meme les `GET` sur `/api/payroll` et `/api/vat` (empecherait de consulter et exporter l'historique depuis ces pages).

---

## 7. Justificatifs Mobile Money SaaS sur `SubscriptionPayment` et stockage R2 prive

- **Decision** : Etendre le modele existant `SubscriptionPayment` plutot que creer une nouvelle table parallele, en ajoutant `target_plan`, `target_frequency`, `proof_storage_key`, `proof_mime_type`, `proof_size_bytes`, `submitted_by_user_id`, `reviewed_by_admin_id`, `reviewed_at`, `rejection_reason`, `notes`. Stocker le justificatif sur R2 via `storage.uploadPrivateFile()` (max 5 Mo, PNG/JPG/WEBP/PDF) et le servir via la route admin `GET /api/admin/subscriptions/payments/[id]/proof` (`Cache-Control: private, no-store`).
- **Rationale** : Reutilise exactement les patterns eprouves de `003-api-billing-access` (`ApiPaymentProof`), evite toute dispersion de l'historique financier des abonnements entre deux tables, et repond a Q5 Option A (activation/prolongation uniquement au clic Super-Admin sur Valider, avec alerte e-mail immediate a `alhtdharry7@gmail.com` et `firinzegbenitodossou@gmail.com`).
- **Alternatives considered** : Creer une table separee `SaasPaymentProof` (dupliquerait les montants et references externes deja geres par `SubscriptionPayment`).

---

## 8. Inscription en 4 etapes, essai differe en 1 clic et rattrapage des comptes existants

- **Decision** :
  - **Inscription (`/register` + `/api/auth/register`)** : passer de 3 a 4 etapes (`1. Identifiants + confirmation mot de passe`, `2. Entreprise + regime fiscal + taille equipe + objectif`, `3. Choix du forfait Gratuit ou Essai Pro 14j + lien devis`, `4. Code OTP 6 chiffres`). Les boutons de `/tarifs` passent `/register?plan=gratuit` ou `/register?plan=pro&freq=annual|monthly` pour pre-selectionner l'etape 3.
  - **Essai differe (Q4 Option A)** : exposer `POST /api/settings/billing/start-trial` permettant a un dirigeant/admin inscrit sur le Plan Gratuit d'activer en 1 clic ses 14 jours d'essai Pro tant que son IFU est absent de `SaasIfuTrialRegistry`.
  - **Rattrapage comptes existants (Q3 Option A)** : script idempotent `scripts/backfill-saas-subscriptions.ts` (+ mode `--dry-run`) creant pour toute entreprise live sans `Subscription` une fiche `pro / trialing` de 14 jours a compter du lancement, avec entree dans `SaasIfuTrialRegistry`.
- **Rationale** : Garantit un demarrage sans rupture de service pour les utilisateurs pilotes deja inscrits et une conversion fluide depuis la page Tarifs comme depuis l'application.
- **Alternatives considered** : Laisser les comptes existants sans `Subscription` et attribuer `gratuit` en memoire (couperait brutalement les comptes pilotes qui testent actuellement la Paie, la TVA ou le Reporting).
