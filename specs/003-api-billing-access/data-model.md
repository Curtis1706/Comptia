# Modèle de données : Contrôle d'accès, facturation dédiée et quotas de l'API Ceilow

**Feature** : `003-api-billing-access` | **Date** : 2026-12-13

Le schéma Prisma existant n'est pas modifié sur ses colonnes actuelles ; seules des tables et des valeurs d'énumération sont ajoutées.

## Énumérations

| Enum | Valeurs | Usage |
|------|---------|-------|
| `ApiAccessStatus` | `none`, `pending`, `approved`, `rejected`, `revoked` | Autorisation Production d'une entreprise |
| `ApiBillingStatus` | `not_started`, `trialing`, `active`, `grace`, `suspended`, `payment_review` | Cycle de facturation Production |
| `ApiBillingMode` | `direct`, `partner` | Option B (direct) ou Option A (partenaire) |
| `ApiPaymentProofStatus` | `pending`, `approved`, `rejected` | Justificatif de paiement |
| `ApiBillingFrequency` | `monthly`, `yearly` | Périodicité choisie |

Extension de `AdminAuditAction` : `API_ACCESS_APPROVE`, `API_ACCESS_REJECT`, `API_ACCESS_REVOKE`, `API_PLAN_CONFIGURE`, `API_SANDBOX_TOGGLE`, `API_PAYMENT_APPROVE`, `API_PAYMENT_REJECT`, `API_PAYMENT_CONFIG_UPDATE`.

## Entités

### ApiAccessSubscription (une ligne par entreprise réelle)

| Champ | Type | Défaut | Remarque |
|-------|------|--------|----------|
| `id` | cuid | | |
| `company_id` | string, unique | | Entreprise réelle (jamais un tenant sandbox) |
| `access_status` | `ApiAccessStatus` | `none` | |
| `billing_status` | `ApiBillingStatus` | `not_started` | |
| `billing_mode` | `ApiBillingMode` | `direct` | |
| `partner_app_id` | string? | | Partenaire Option A de rattachement |
| `billing_frequency` | `ApiBillingFrequency` | `monthly` | |
| `monthly_fee_xof` | decimal(12,2) | 13000 | Modifiable par client, 0 autorisé |
| `annual_fee_xof` | decimal(12,2) | 130000 | |
| `included_monthly_invoices` | int | 5000 | |
| `overage_unit_fee_xof` | decimal(12,2) | 3 | |
| `sandbox_daily_limit` | int | 500 | |
| `sandbox_blocked_at` | datetime? | | Blocage Sandbox pour abus |
| `production_enabled_at` | datetime? | | Date d'approbation |
| `trial_started_at` / `trial_ends_at` | datetime? | | Essai 7 jours, hérité pour un établissement rattaché pendant la fenêtre |
| `grace_ends_at` | datetime? | | Fin de grâce de 3 jours |
| `current_period_start` / `current_period_end` | datetime? | | Période payée |
| `payment_review_since` | datetime? | | Établissement ajouté hors fenêtre, preuve à vérifier |
| `decision_reason` | text? | | Dernier motif de rejet ou révocation |
| `reminder_stage` | string? | | Déduplication des relances (`trial_j2`, `trial_j1`, `grace`, `suspended`) |
| `last_quota_alert_month` / `last_quota_alert_level` | string? / int? | | Alertes 80 % et 100 % |
| `created_at` / `updated_at` | datetime | | |

Index : `@@index([access_status])`, `@@index([billing_status, current_period_end])`, `@@index([partner_app_id])`.

### ApiAccessRequest

`id`, `company_id`, `requested_by_user_id`, `use_case` (pos, erp, ecommerce, partenaire, autre), `estimated_monthly_volume` int, `preferred_billing_mode`, `preferred_frequency`, `notes` text?, `status` (`pending`, `approved`, `rejected`, `cancelled`), `reviewed_by_admin_id?`, `reviewed_at?`, `decision_reason?`, `created_at`. Index : `[company_id, status]`, `[status, created_at]`. Règle : une seule demande `pending` par entreprise.

### ApiPaymentProof

`id`, `company_id`, `subscription_id`, `partner_app_id?`, `submitted_by_user_id`, `billing_frequency`, `months_covered` (1 ou 12), `expected_amount_xof`, `payment_method` (`mtn_momo`, `moov_money`, `celtiis_cash`, `bank_transfer`), `transaction_ref`, `proof_storage_key`, `proof_mime_type`, `notes?`, `status`, `reviewed_by_admin_id?`, `reviewed_at?`, `rejection_reason?`, `created_at`. Contrainte : `@@unique([payment_method, transaction_ref])` pour empêcher la réutilisation d'une même référence. Index : `[status, created_at]`, `[company_id, created_at]`.

### ApiIfuTrialRegistry

`id`, `ifu` (unique, 13 chiffres), `first_company_id`, `partner_app_id?`, `trial_started_at`, `trial_ends_at`, `created_at`. Une ligne par IFU, jamais supprimée.

### ApiMonthlyUsageSnapshot

`id`, `company_id`, `billing_month` (string `YYYY-MM`, heure du Bénin), `certified_invoices` int, `included_quota` int, `overage_invoices` int, `base_fee_xof`, `overage_fee_xof`, `total_due_xof`, `is_billable` bool (faux en essai ou Sandbox seul), `recomputed_at`. Contrainte : `@@unique([company_id, billing_month])`.

### Extensions de modèles existants

- `SystemConfig` : `api_pay_mobile_number` (défaut `0162...` à saisir par le Super-Admin), `api_pay_holder_name`, `api_pay_mobile_networks` (liste), `api_pay_bank_details` text?, `api_pay_instructions` text?.
- `PartnerApp` : `default_monthly_fee_xof?`, `default_annual_fee_xof?`, `default_included_invoices?`, `default_overage_fee_xof?` (conditions héritées par les établissements rattachés, surchargeables par établissement).

## Transitions d'état

```mermaid
stateDiagram-v2
    [*] --> none
    none --> pending: demande soumise
    pending --> approved: Super-Admin accepte
    pending --> rejected: Super-Admin refuse
    rejected --> pending: nouvelle demande
    approved --> revoked: Super-Admin retire
    revoked --> pending: nouvelle demande
    approved --> approved: modification des conditions
```

```mermaid
stateDiagram-v2
    [*] --> not_started
    not_started --> trialing: première clé live, IFU sans essai
    not_started --> active: preuve de paiement validée
    trialing --> active: preuve de paiement validée
    trialing --> grace: fin des 7 jours sans paiement
    active --> grace: échéance sans paiement
    grace --> active: preuve de paiement validée
    grace --> suspended: fin des 3 jours de grâce
    suspended --> active: preuve de paiement validée ou dérogation
    not_started --> payment_review: établissement rattaché hors fenêtre d'essai
    payment_review --> active: preuve validée
    payment_review --> suspended: preuve refusée ou clé révoquée
```

## Règles de validation

- Création d'une clé `live` autorisée seulement si `access_status = approved`, IFU à 13 chiffres, `mecef_verified_at` renseigné et `billing_status` différent de `suspended`.
- Un IFU présent dans `ApiIfuTrialRegistry` ne reçoit jamais un second essai.
- Établissement rattaché à un partenaire : hérite de `trial_ends_at` du partenaire si la fenêtre est ouverte, sinon passe en `payment_review` sans essai.
- Une preuve `approved` ajoute `months_covered` mois à `current_period_end` (à partir de la date courante si la période est échue), remet `grace_ends_at` et `reminder_stage` à nul.
- Les factures émises avant une suspension ou une révocation restent lisibles.
