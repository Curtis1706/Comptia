# Modele de Donnees : Inscription multi-etapes, choix de forfait et limites (`005-onboarding-plan-enforcement`)

**Date** : 2026-12-13  
**Branche** : `005-onboarding-plan-enforcement`  
**Principe** : Extensions 100 % additives sur `prisma/schema.prisma`, sans suppression ni modification destructive de colonnes existantes.

---

## 1. Modifications des modeles existants

### 1.1 `Company` (profil d'onboarding collecte a l'etape 2)

| Champ ajoute | Type Prisma | Defaut / Contrainte | Usage metier |
| :--- | :--- | :--- | :--- |
| `team_size_range` | `String?` | Nullable (`1`, `2-5`, `6-15`, `16+`) | Taille d'equipe renseignee a l'etape 2 pour personnaliser le parcours et les statistiques SaaS. |
| `primary_goal` | `String?` | Nullable (`invoicing`, `accounting`, `payroll`, `all_in_one`) | Besoin prioritaire declare a l'inscription (accueil et aide contextuelle). |
| `onboarding_completed_at` | `DateTime?` | Nullable | Horodatage de fin du parcours d'inscription initial. |

### 1.2 `Subscription` (surcharges de quotas et idempotence des rappels)

Le modele existant porte deja `plan` (`SubscriptionPlan`: `gratuit`, `pro`, `entreprise`, `cabinet`), `status` (`SubscriptionStatus`: `trialing`, `active`, `past_due`, `canceled`, `incomplete`), `billing_frequency`, `current_period_start`, `current_period_end`, `trial_ends_at`, `amount_xof`, `is_custom_price`.

| Champ ajoute | Type Prisma | Defaut / Contrainte | Usage metier |
| :--- | :--- | :--- | :--- |
| `custom_max_invoices_per_month` | `Int?` | `null` | Override Super-Admin (`null` = defaut forfait, `-1` = illimite, `>= 0` = plafond exact). |
| `custom_max_users` | `Int?` | `null` | Override Super-Admin du nombre maximal d'utilisateurs actifs. |
| `custom_max_employees` | `Int?` | `null` | Override Super-Admin du nombre maximal de salaries actifs en Paie. |
| `custom_max_ocr_per_month` | `Int?` | `null` | Override Super-Admin du nombre maximal d'analyses OCR mensuelles. |
| `trial_reminder_j3_sent_at` | `DateTime?` | `null` | Idempotence e-mail de rappel J-3 avant fin d'essai Pro. |
| `trial_reminder_j1_sent_at` | `DateTime?` | `null` | Idempotence e-mail de rappel J-1 avant fin d'essai Pro. |
| `trial_expired_notified_at` | `DateTime?` | `null` | Idempotence notification de bascule automatique vers le Plan Gratuit a J0. |
| `renewal_reminder_sent_at` | `DateTime?` | `null` | Idempotence e-mail de rappel avant echeance d'un abonnement payant actif. |

### 1.3 `SubscriptionPayment` (justificatif Mobile Money et revue Super-Admin)

Le modele existant porte `id`, `subscription_id`, `amount_xof`, `payment_method`, `status`, `external_ref (@unique)`, `paid_at`, `created_at`.

| Champ ajoute | Type Prisma | Defaut / Contrainte | Usage metier |
| :--- | :--- | :--- | :--- |
| `target_plan` | `SubscriptionPlan?` | Nullable | Formule demandee lors du paiement (`pro`, `entreprise`, `cabinet`). |
| `target_frequency` | `BillingFrequency?` | Nullable | Periodicite demandee (`monthly` ou `yearly`). |
| `proof_storage_key` | `String?` | Nullable | Cle objet R2 privee de la capture d'ecran ou du recu PDF (max 5 Mo). |
| `proof_mime_type` | `String?` | Nullable | Type MIME valide (`image/png`, `image/jpeg`, `image/webp`, `application/pdf`). |
| `proof_size_bytes` | `Int?` | Nullable | Taille du justificatif en octets. |
| `submitted_by_user_id` | `String?` | Nullable | Identifiant de l'utilisateur ayant depose la preuve. |
| `reviewed_by_admin_id` | `String?` | Nullable | Identifiant de l'administrateur ayant valide ou refuse la preuve. |
| `reviewed_at` | `DateTime?` | Nullable | Date et heure de decision Super-Admin. |
| `rejection_reason` | `String?` | Nullable (`@db.Text`) | Motif obligatoire en cas de refus, transmis par e-mail au client. |
| `notes` | `String?` | Nullable (`@db.Text`) | Precision libre ajoutee par le client lors du depot. |

- **Valeurs normalisees de `SubscriptionPayment.status`** : `pending` (en cours de verification), `successful` (valide par Super-Admin ou paiement enregistre), `rejected` (refuse avec motif), `failed`.
- **Index recommande** : `@@index([status, created_at])` pour filtrer rapidement la file d'attente `/admin/subscriptions`.

### 1.4 `Document` et `AuditLog` (decompte reel des analyses OCR vs depot manuel)

| Champ ajoute | Type Prisma | Defaut / Contrainte | Usage metier |
| :--- | :--- | :--- | :--- |
| `ocr_triggered_at` | `DateTime?` | Nullable | Renseigne a chaque lancement d'extraction OCR (`upload` avec OCR ou `retry`) ; reste `null` si le fichier est depose manuellement sans OCR. |

- **Index recommande** : `@@index([company_id, ocr_triggered_at])`.
- **OCR bancaire en memoire** : `POST /api/accounting/reconcile/bank/ocr` ne cree pas de ligne `Document` ; chaque analyse reussie enregistre une entree `AuditLog` (`action: "CREATE"`, `entity: "BankOcrScan"`). Le compteur mensuel OCR additionne `Document` (`ocr_triggered_at` dans le mois `UTC+1`) et `AuditLog` (`entity = 'BankOcrScan'` dans le mois `UTC+1`).

### 1.5 `Invoice` (precision du compteur mensuel UTC+1)

Aucun nouveau champ requis : le modele `Invoice` possede deja `company_id`, `type`, `mecef_state`, `mecef_confirmed_at`, `issue_date`, `api_key_id`, `partner_app_id`, `fiscal_profile_id`.  
Le compteur mensuel SaaS filtre strictement :
- `company_id = <companyId>` (et `company.is_sandbox_tenant = false`)
- `mecef_state = 'confirmed'`
- `type != 'quote'`
- `api_key_id IS NULL` et `partner_app_id IS NULL` et `fiscal_profile_id IS NULL`
- Fenetre mensuelle Benin (`UTC+1`) sur `mecef_confirmed_at` (avec repli `issue_date` si `mecef_confirmed_at IS NULL`).

### 1.6 `AdminAuditAction` (nouvelles actions d'audit immuable)

Ajout de 3 valeurs a l'enum `AdminAuditAction` :
- `SUBSCRIPTION_PAYMENT_APPROVE`
- `SUBSCRIPTION_PAYMENT_REJECT`
- `SUBSCRIPTION_QUOTA_OVERRIDE`

---

## 2. Nouveau modele : `SaasIfuTrialRegistry`

Garantit qu'un contribuable (IFU 13 chiffres) ne peut activer l'essai gratuit Pro de 14 jours qu'une seule fois pour son compte SaaS Ceilow, independamment de `ApiIfuTrialRegistry`.

| Champ | Type Prisma | Contrainte | Description |
| :--- | :--- | :--- | :--- |
| `id` | `String` | `@id @default(cuid())` | Cle primaire. |
| `ifu` | `String` | `@unique` | Numero IFU normalise a 13 chiffres. |
| `first_company_id` | `String` | Non nul | Entreprise ayant consomme l'essai unique. |
| `first_subscription_id` | `String` | Non nul | Identifiant de la fiche `Subscription` initiale. |
| `trial_started_at` | `DateTime` | Non nul | Date de debut de l'essai unique de 14 jours. |
| `trial_ends_at` | `DateTime` | Non nul | Date de fin calculee (`+14 jours`). |
| `created_at` | `DateTime` | `@default(now())` | Horodatage d'enregistrement. |

- **Index** : `@unique` sur `ifu` (recherche O(1)), `@@index([first_company_id])`.

---

## 3. Regles d'integrite et transitions d'etat

### Machine a etats de l'abonnement SaaS

```mermaid
stateDiagram-v2
    [*] --> GratuitActif : "Inscription Plan Gratuit"
    [*] --> ProEssai14j : "Inscription Essai Pro 14j (IFU eligible)"
    GratuitActif --> ProEssai14j : "Clic Essai 14j (IFU absent de SaasIfuTrialRegistry)"
    ProEssai14j --> GratuitActif : "Fin des 14 jours sans paiement valide (bascule auto)"
    ProEssai14j --> ProActif : "Preuve Mobile Money validee ou override Admin"
    GratuitActif --> ProActif : "Preuve Mobile Money validee ou override Admin"
    ProActif --> ProActif : "Renouvellement valide (periode +1 mois ou +1 an)"
    ProActif --> GratuitActif : "Echeance depassee sans renouvellement (donnees intactes)"
    ProActif --> EntrepriseOuCabinet : "Mise a niveau ou override Super-Admin"
```

### Cycle de vie d'un justificatif de paiement SaaS

```mermaid
stateDiagram-v2
    [*] --> EnVerification : "Client soumet capture + reference unique (status: pending)"
    EnVerification --> Valide : "Super-Admin clique Valider (status: successful, periode activee)"
    EnVerification --> Refuse : "Super-Admin saisit motif et clique Refuser (status: rejected)"
```

---

## 4. Strategie de migration SQL (100 % additive)

Sur PostgreSQL Coolify (avec trigger d'immutabilite existant sur `AdminAuditLog`) :
1. Executer `ALTER TYPE "AdminAuditAction" ADD VALUE IF NOT EXISTS ...` pour les 3 nouvelles actions.
2. Executer `ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS ...` pour `team_size_range`, `primary_goal`, `onboarding_completed_at`.
3. Executer `ALTER TABLE "Subscription" ADD COLUMN IF NOT EXISTS ...` pour les 4 colonnes `custom_max_*` et les 4 colonnes d'idempotence e-mail.
4. Executer `ALTER TABLE "SubscriptionPayment" ADD COLUMN IF NOT EXISTS ...` pour les 10 champs de justificatif et revue + index `(status, created_at)`.
5. Executer `ALTER TABLE "Document" ADD COLUMN IF NOT EXISTS "ocr_triggered_at" TIMESTAMP(3)` + index `(company_id, ocr_triggered_at)` (et optionnellement initialiser les documents existants ayant deja `status = 'processed'` a `created_at` si besoin de compte exact sur le mois courant).
6. Executer `CREATE TABLE IF NOT EXISTS "SaasIfuTrialRegistry"` avec contrainte unique sur `ifu`.
7. Executer ensuite `npx tsx --env-file=.env scripts/backfill-saas-subscriptions.ts` (d'abord `--dry-run`, puis execution reelle) pour creer un essai Pro de 14 jours a compter du deploiement sur chaque entreprise live sans `Subscription`.
