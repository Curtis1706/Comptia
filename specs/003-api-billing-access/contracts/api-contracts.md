# Contrats d'interface : Contrôle d'accès, facturation dédiée et quotas de l'API Ceilow

**Feature** : `003-api-billing-access` | **Date** : 2026-12-13

Toutes les réponses JSON suivent le contrat Ceilow : `{ "success": boolean, "data": object | null, "error": string | null }` avec le code HTTP adéquat (400, 401, 403, 404, 409, 422, 500). Les routes client exigent le rôle propriétaire ou administrateur de l'entreprise (`requireSettingsOwnerOrAdmin`). Les routes Super-Admin passent par `withAdmin("system:read" | "system:write")` et journalisent via `runAdminMutation` (motif d'au moins 10 caractères pour toute action sensible).

## A. Endpoints client (Paramètres, onglet Intégrations)

### GET /api/settings/api-access
Retourne l'état complet pour construire l'écran.

```json
{
  "success": true,
  "data": {
    "sandbox": { "available": true, "blocked": false, "daily_limit": 500, "used_today": 12 },
    "production": {
      "access_status": "none | pending | approved | rejected | revoked",
      "billing_status": "not_started | trialing | active | grace | suspended | payment_review",
      "decision_reason": null,
      "trial_ends_at": null,
      "grace_ends_at": null,
      "current_period_end": null,
      "prerequisites": { "ifu_valid": true, "mecef_verified": false }
    },
    "contract": {
      "billing_mode": "direct",
      "billing_frequency": "monthly",
      "monthly_fee_xof": 13000,
      "annual_fee_xof": 130000,
      "included_monthly_invoices": 5000,
      "overage_unit_fee_xof": 3
    },
    "usage_current_month": { "certified_invoices": 0, "included_quota": 5000, "overage_invoices": 0, "estimated_total_due_xof": 0 },
    "pending_request": null,
    "payment_instructions": { "mobile_number": "...", "holder_name": "...", "networks": ["MTN", "Moov", "Celtiis"], "bank_details": null, "instructions": "..." },
    "payment_proofs": []
  },
  "error": null
}
```

### POST /api/settings/api-access/request
Corps : `{ use_case, estimated_monthly_volume, preferred_billing_mode, preferred_frequency, notes? }`. Crée une `ApiAccessRequest` `pending`, notifie le Super-Admin par e-mail. Erreurs : 409 si une demande est déjà en attente ou si l'accès est déjà approuvé ; 422 si validation échoue.

### POST /api/settings/api-payments
Multipart : `proof` (PNG, JPEG, WebP ou PDF, 5 Mo maximum), `transaction_ref`, `payment_method`, `billing_frequency`, `notes?`. Le montant attendu est calculé côté serveur à partir du contrat. Envoie la capture sur R2, crée une `ApiPaymentProof` `pending`, notifie le Super-Admin. Erreurs : 403 si l'accès Production n'est pas approuvé, 409 si la référence existe déjà pour ce canal, 413 si le fichier dépasse 5 Mo, 415 si le type est refusé.

### GET /api/settings/api-keys (modifié)
Ajoute au résultat `access` (statut d'autorisation et de facturation) et masque `live_prerequisites` si l'accès n'est pas approuvé. Le plafond Sandbox renvoyé est `sandbox_daily_limit` du contrat.

### POST /api/settings/api-keys (modifié)
Pour `environment = "live"` :
- 403 `API_PRODUCTION_NOT_APPROVED` si `access_status` n'est pas `approved`.
- 403 `API_SUBSCRIPTION_SUSPENDED` si `billing_status = suspended`.
- À la première clé live d'un IFU absent de `ApiIfuTrialRegistry` : ouverture de l'essai de 7 jours dans la même transaction.
- Établissement rattaché à un partenaire : voir règle `FR-021` (essai hérité si la fenêtre est ouverte, sinon `payment_review` et clé délivrée immédiatement).
Pour `environment = "test"` : 403 `API_SANDBOX_BLOCKED` seulement si le Super-Admin a bloqué le Sandbox.

## B. Endpoints Super-Admin

### GET /api/admin/api-billing
Paramètres : `tab` (`requests`, `clients`, `payments`, `statements`), `status`, `q`, `month`. Retourne KPI (demandes en attente, preuves à vérifier, clients actifs, revenu du mois attendu), liste des demandes, clients API avec leurs conditions, preuves à vérifier, relevés mensuels consolidés par partenaire (Option A) et par établissement direct (Option B).

### POST /api/admin/api-billing/requests/{id}
`{ action: "approve", access_level, billing_mode, partner_app_id?, billing_frequency, monthly_fee_xof, annual_fee_xof, included_monthly_invoices, overage_unit_fee_xof, sandbox_daily_limit, reason }` ou `{ action: "reject", reason }`. Notifie l'entreprise. Audit : `API_ACCESS_APPROVE` ou `API_ACCESS_REJECT`.

### PATCH /api/admin/api-billing/subscriptions/{companyId}
Champs modifiables : tarifs, quotas, plafond Sandbox, mode de facturation, rattachement partenaire ; actions : `revoke_production` (révoque toutes les clés live de l'entreprise, motif obligatoire), `reinstate_production`, `block_sandbox`, `unblock_sandbox`, `extend_trial`, `waive_payment`. Audit : `API_ACCESS_REVOKE`, `API_PLAN_CONFIGURE`, `API_SANDBOX_TOGGLE`.

### POST /api/admin/api-billing/payments/{id}
`{ action: "approve" | "reject", reason? }`. Approbation : période prolongée de `months_covered`, état `active`, relances arrêtées, e-mail à l'entreprise. Refus : motif obligatoire ; si l'entreprise est en `payment_review`, ses clés live sont révoquées, sans effet sur les autres établissements du partenaire. Audit : `API_PAYMENT_APPROVE` ou `API_PAYMENT_REJECT`.

### GET /api/admin/api-billing/payments/{id}/proof
Flux binaire de la capture relue depuis R2, réservé au Super-Admin, `Cache-Control: private, no-store`.

### PUT /api/admin/api-billing/payment-config
`{ mobile_number, holder_name, networks[], bank_details?, instructions? }`. Audit : `API_PAYMENT_CONFIG_UPDATE`.

## C. Contrat d'exécution de l'API publique v1

`requireApiAuth` ajoute, pour une clé `live`, les contrôles suivants avant toute autre logique métier :

| Code d'erreur | HTTP | Condition |
|---------------|------|-----------|
| `API_PRODUCTION_NOT_APPROVED` | 403 | Accès Production non approuvé ou révoqué |
| `API_SUBSCRIPTION_SUSPENDED` | 403 | Fin de grâce dépassée sans paiement validé |
| `API_SANDBOX_BLOCKED` | 403 | Sandbox bloqué par le Super-Admin pour abus |
| `SANDBOX_DAILY_LIMIT_REACHED` | 429 | Plafond journalier Sandbox atteint |

Garantie de continuité : aucun code de refus n'est lié au volume mensuel certifié. Le franchissement de `included_monthly_invoices` incrémente uniquement `overage_invoices`. Pendant la période de grâce, les appels restent autorisés. Les routes de lecture de factures déjà certifiées (`GET /api/v1/invoices/{id}`, PDF, QR) restent accessibles même suspendu.

## D. Cron (`/api/cron/api-worker`, existant, étendu)

Étapes ajoutées : transitions `trialing` vers `grace` et `grace` vers `suspended`, relances J-2 et J-1, alertes de quota à 80 % et 100 %, recalcul de `ApiMonthlyUsageSnapshot`. Idempotent grâce à `reminder_stage` et `last_quota_alert_*`.

## E. Contrats d'interface utilisateur

- **Paramètres, Intégrations** : deux blocs. « Mode Test (Sandbox) » prêt à l'emploi. « Mode Réel (Production) » en trois étapes : demander l'accès, suivre l'essai et le contrat, payer et envoyer la preuve. Outils techniques repliés. Textes en langage courant, sans jargon.
- **/admin/api** : onglets Demandes, Clients API, Preuves de paiement, Relevés mensuels (Option A et B), Partenaires OAuth2, Clés et activité, Coordonnées de paiement. Tableaux repliables sous `lg`, jamais de défilement horizontal forcé.
