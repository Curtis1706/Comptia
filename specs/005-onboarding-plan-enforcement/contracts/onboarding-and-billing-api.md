# Contrats API : Inscription, Quotas, Abonnement SaaS & Super-Admin (`005-onboarding-plan-enforcement`)

**Date** : 2026-12-13  
**Format global obligatoire** : Toutes les reponses JSON respectent `{ "success": boolean, "data": ... | null, "error": string | null }`.

---

## 1. Parcours d'inscription multi-etapes (`/api/auth/register/*`)

### 1.1 `POST /api/auth/register/send-otp`

Etend la verification prealable avant envoi du code OTP a 6 chiffres.

- **Requete JSON** : `{ email, name, ifu? }` (`ifu` a 13 chiffres).
- **Reponse `200`** :
```json
{
  "success": true,
  "data": {
    "otp_token": "...",
    "expires_in_seconds": 600,
    "trial_eligible": true
  },
  "error": null
}
```
- **Regle** : `trial_eligible` vaut `false` si `ifu` est deja present dans `SaasIfuTrialRegistry` (bien que la verification d'unicite d'IFU live en 409 bloque deja les doublons actifs).

### 1.2 `POST /api/auth/register`

Valide l'OTP, controle la confirmation du mot de passe et cree de facon atomique l'utilisateur, l'entreprise, le plan comptable SYSCOHADA, l'abonnement SaaS et l'entree `SaasIfuTrialRegistry` si applicable.

- **Requete JSON** :
  - `email`: string (email valide)
  - `password`: string (min 8 car., 1 majuscule, 1 chiffre)
  - `password_confirmation`: string (MUST egaler `password`, sinon `400`)
  - `name`: string
  - `otp_code`: 6 chiffres
  - `otp_token`: string
  - `company`: `{ name, ifu, rccm?, type, sector, tax_regime: "reel" | "simplifie" | "tps", email?, country }`
  - `onboarding`: `{ team_size_range: "1" | "2-5" | "6-15" | "16+", primary_goal: "invoicing" | "accounting" | "payroll" | "all_in_one" }`
  - `plan_selection`: `{ plan: "gratuit" | "pro", billing_frequency?: "monthly" | "yearly" }` (defaut `monthly`)
- **Logique serveur** :
  - Si `plan_selection.plan === "pro"` et IFU eligible dans `SaasIfuTrialRegistry` : cree `Subscription(plan: "pro", status: "trialing", trial_ends_at: +14j, current_period_end: +14j, amount_xof: monthly ? 15000 : 150000)` + cree `SaasIfuTrialRegistry`.
  - Si `plan_selection.plan === "gratuit"` : cree `Subscription(plan: "gratuit", status: "active", current_period_end: +10 ans ou renouvellement mensuel continu, amount_xof: 0)` sans consommer `SaasIfuTrialRegistry`.
  - Si `plan_selection.plan === "pro"` alors que l'IFU n'est plus eligible (cas rare) : refuse avec `409 TRIAL_ALREADY_USED` ou bascule selon choix explicite en Gratuit.
- **Reponse `201`** : `{ user, company, subscription: { plan, status, trial_ends_at, billing_frequency } }`.

---

## 2. Abonnement SaaS, essai differe & preuve de paiement (`/api/settings/billing/*`)

### 2.1 `GET /api/settings/billing` et `GET /api/settings/billing/capabilities`

- `GET /api/settings/billing` : reserve a la gestion d'abonnement (`owner` ou `admin`), execute d'abord `resolveEffectiveSubscription(companyId)` et retourne l'etat complet (`subscription`, `limits`, `usage`, `modules`, `payments`, `pending_payment_proof`, `payment_instructions`, `pricing_catalog`). Le compteur `usage.collaborators` compte strictement `is_active: true`.
- `GET /api/settings/billing/capabilities` : endpoint leger ouvert a tout utilisateur authentifie de l'entreprise (`requireAuth`, tous roles dont `accountant`, `cashier`, `hr`, `expert`, `viewer`) afin d'alimenter `usePlanCapabilities` sans HTTP 403 ni fuite de donnees financieres. Retourne uniquement `{ effective_plan, status, trial_days_remaining, trial_eligible, limits, usage, modules, can_manage_billing }` (`can_manage_billing = role === "owner" || role === "admin"`).

- **Reponse `200`** :
```json
{
  "success": true,
  "data": {
    "subscription": {
      "plan": "pro",
      "effective_plan": "pro",
      "status": "trialing",
      "billing_frequency": "monthly",
      "current_period_start": "2026-12-13T12:00:00.000Z",
      "current_period_end": "2026-12-27T12:00:00.000Z",
      "trial_ends_at": "2026-12-27T12:00:00.000Z",
      "trial_days_remaining": 14,
      "amount_xof": 15000,
      "is_custom_price": false,
      "trial_eligible": false
    },
    "limits": {
      "max_invoices_per_month": null,
      "max_users": 5,
      "max_employees": 10,
      "max_ocr_per_month": 150
    },
    "usage": {
      "certified_invoices_this_month": 4,
      "collaborators": 1,
      "active_employees": 2,
      "ocr_scans_this_month": 3,
      "documents": 5,
      "storage_bytes": 1048576
    },
    "modules": {
      "invoicing": { "access": "full" },
      "payroll": { "access": "full", "has_history": true },
      "bank_reconciliation": { "access": "full", "has_history": false },
      "vat_declarations": { "access": "full", "has_history": false },
      "accounting_entries": { "access": "full", "has_history": true },
      "reporting": { "access": "full", "has_history": false }
    },
    "payments": [],
    "pending_payment_proof": null,
    "payment_instructions": {
      "mobile_number": "+229 ...",
      "holder_name": "Harry ALOHOUTADE",
      "networks": ["MTN MoMo", "Moov Money", "Celtiis Cash"]
    },
    "pricing_catalog": {
      "pro": { "monthly_xof": 15000, "yearly_xof": 150000 },
      "entreprise": { "monthly_xof": 45000, "yearly_xof": 450000 }
    }
  },
  "error": null
}
```
- **Valeurs de `modules[k].access`** : `"full"` (Plan Pro / Entreprise / Cabinet), `"read_only"` (Plan Gratuit avec donnees historiques presentes dans ce module), `"locked"` (Plan Gratuit sans donnees historiques dans ce module).

### 2.2 `POST /api/settings/billing/start-trial` (Q4 : Option A)

Permission requise : `company_settings:write` (`owner` ou `admin` uniquement).

- **Requete JSON** : `{ billing_frequency?: "monthly" | "yearly" }`.
- **Controles** :
  - Verifie que le forfait effectif actuel est `gratuit` (`409` sinon).
  - Verifie que `company.ifu` n'existe pas dans `SaasIfuTrialRegistry` (`409` avec code `TRIAL_ALREADY_USED` sinon).
- **Transaction atomique** : met a jour `Subscription` vers `plan: "pro"`, `status: "trialing"`, `trial_ends_at: +14j`, `current_period_end: +14j`, cree `SaasIfuTrialRegistry` et journalise `AuditLog` (`UPDATE`).
- **Reponse `200`** : nouvel etat `subscription` + e-mail de confirmation optionnel.

### 2.3 `POST /api/settings/billing/payment-proof` (Q5 : Option A)

Permission requise : `company_settings:write` (`owner` ou `admin` uniquement). Format `multipart/form-data`.

- **Champs formulaire** :
  - `target_plan`: `"pro" | "entreprise" | "cabinet"`
  - `target_frequency`: `"monthly" | "yearly"`
  - `payment_method`: `"mobile_money_mtn" | "mobile_money_moov" | "mobile_money_celtiis" | "bank_transfer"`
  - `external_ref`: string (min 4 car., unique sur `SubscriptionPayment.external_ref` -> `409` si doublon)
  - `amount_xof`: entier positif (coherence verifiee avec le tarif cible ou le tarif personnalise du client)
  - `notes`: string optionnelle
  - `proof_file`: `File` obligatoire (`image/png`, `image/jpeg`, `image/webp`, `application/pdf`, max 5 Mo)
- **Effet** :
  - Upload du fichier sur R2 en prive (`storage.uploadPrivateFile`).
  - Creation de `SubscriptionPayment(status: "pending", ...)`.
  - Journalisation `AuditLog` (`CREATE`).
  - Envoi e-mail immediat via `after()` aux destinataires admin (`alhtdharry7@gmail.com` et `firinzegbenitodossou@gmail.com`, ou `ADMIN_ALERT_EMAILS` avec fallback sur ces 2 adresses) contenant nom entreprise, IFU, formule demandee, montant, reference et lien direct `https://ceilow.com/admin/subscriptions`.
- **Reponse `201`** : `{ id, status: "pending", target_plan, target_frequency, amount_xof, external_ref, created_at }`.

---

## 3. Contrat d'erreur standard de quota / module verrouille

Toutes les routes metier bloquees par le forfait retournent HTTP `403 Forbidden` avec ce contrat exact (en gardant `success: false, data: null, error: "..."` exige par les regles Ceilow) :

```json
{
  "success": false,
  "data": null,
  "code": "PLAN_LIMIT_REACHED",
  "error": "Limite du Plan Gratuit atteinte : 10/10 factures certifiees DGI ce mois-ci. Passez au Plan Pro pour continuer a certifier vos factures.",
  "plan_limit": {
    "metric": "certified_invoices_per_month",
    "module": "invoices",
    "current_plan": "gratuit",
    "used": 10,
    "limit": 10,
    "trial_eligible": true,
    "upgrade_url": "/parametres?tab=billing"
  }
}
```

Pour un module verrouille en ecriture (ex: creer un salarie en Plan Gratuit), `code` vaut `"PLAN_MODULE_LOCKED"` et `plan_limit.metric` vaut `"module_access"`.

### Matrice complete des routes serveur gardees

| Domaine | Route(s) bloquee(s) avant execution | Regle appliquee | Routes toujours autorisees en Gratuit |
| :--- | :--- | :--- | :--- |
| **Factures e-MECeF** | `POST /api/invoices/[id]/validate`, `POST /api/invoices/[id]/retry-mecef`, `POST /api/invoices/[id]/convert` (vers facture), `POST /api/invoices` (quand `type != 'quote'` et `validate_immediately = true` si existant) | Plafond `max_invoices_per_month` (`10` en Gratuit) sur factures certifiees DGI du mois `UTC+1` (`api_key_id`, `partner_app_id`, `fiscal_profile_id` tous `null`) | `GET /api/invoices/**`, PDF/Ticket, `send-email`, `POST /api/invoices` (`draft` ou `quote`), `pay` (encaisser une facture existante) |
| **Collaborateurs** | `POST /api/users`, `PATCH /api/users/[id]` (si reactivation `is_active: false -> true`) | Plafond `max_users` (`1` en Gratuit, `5` en Pro) sur `User(is_active: true)` | `GET /api/users`, desactivation |
| **Paie & Salaries** | `POST /api/payroll/employees`, `PATCH /api/payroll/employees/[id]`, `POST /api/payroll/payslips/generate`, `POST /api/payroll/payslips/[id]/validate` | Acces module `payroll` + plafond `max_employees` (`0` en Gratuit, `10` en Pro) | `GET /api/payroll/**`, `GET /api/payroll/payslips/[id]/pdf`, `GET /api/payroll/exports` |
| **OCR & Documents** | `POST /api/documents/upload` (si `run_ocr !== false`), `POST /api/documents/[id]/retry`, `POST /api/accounting/reconcile/bank/ocr` (trace via `AuditLog` `BankOcrScan`) | Plafond `max_ocr_per_month` (`10` en Gratuit, `150` en Pro) cumulant `Document(ocr_triggered_at)` et `AuditLog(BankOcrScan)` | `GET /api/documents/**`, `POST /api/documents/upload` avec `run_ocr=false` (depot manuel sans OCR), `GET /api/documents/[id]/file` |
| **Rapprochement** | `POST /api/accounting/reconcile/bank`, `POST /api/accounting/reconcile/bank/import`, `POST /api/accounting/reconcile/match`, `POST /api/accounting/reconcile/unmatch` | Module `bank_reconciliation` reserve a partir de Pro | `GET /api/accounting/reconcile/bank`, `GET /api/accounting/reconcile/ledger` |
| **TVA DGI** | `POST /api/vat/declarations`, `POST /api/vat/declarations/[id]/submit` | Module `vat_declarations` reserve a partir de Pro | `GET /api/vat/declarations`, `GET /api/vat/preview`, `GET .../pdf` |
| **Comptabilite complete** | `POST /api/accounting/entries`, `POST /api/accounting/entries/[id]/validate`, `POST /api/accounting/entries/[id]/reverse`, `POST /api/accounting/entries/bulk-validate`, `POST /api/accounting/entries/import`, `POST /api/accounting/lettering/match` | Module `accounting_entries` reserve a partir de Pro (creation auto a la certification de facture maintenue) | `GET /api/accounting/entries`, `GET /api/accounting/entries/export` (CSV/Excel de base), `GET /api/accounting/lettering/list`, `GET /api/reporting/**`, `GET /api/reporting/dsf/export` |

---

## 4. Routes Super-Admin (`/api/admin/subscriptions/*`)

### 4.1 `GET /api/admin/subscriptions/payments/[id]/proof`
- Permission : `subscriptions:read`.
- Stream binaire prive depuis R2 (`storage.getFileBuffer(proof_storage_key)`), header `Cache-Control: private, no-store`, `Content-Type` d'origine (`404` si absent).

### 4.2 `POST /api/admin/subscriptions/payments/[id]/review`
- Permission : `subscriptions:write`.
- Requete JSON : `{ decision: "approve" | "reject", reason?: string }`.
- **Si `approve`** :
  - Verifie `payment.status === "pending"` (`409` sinon).
  - Passe `payment.status = "successful"`, renseigne `reviewed_by_admin_id`, `reviewed_at`.
  - Met a jour `Subscription` : `plan = target_plan ?? subscription.plan`, `status = "active"`, `billing_frequency = target_frequency ?? subscription.billing_frequency`, `current_period_end = max(now, current_period_end) + 1 mois/an`, remet a `null` les compteurs d'alerte d'expiration.
  - Cree `AdminAuditLog` (`SUBSCRIPTION_PAYMENT_APPROVE`) et envoie un e-mail de confirmation au proprietaire de l'entreprise.
- **Si `reject`** :
  - Exige `reason.trim().length >= 5` (`400` sinon).
  - Passe `payment.status = "rejected"`, renseigne `rejection_reason`, `reviewed_by_admin_id`, `reviewed_at`.
  - Cree `AdminAuditLog` (`SUBSCRIPTION_PAYMENT_REJECT`) et envoie un e-mail motive au proprietaire de l'entreprise avec consigne pour soumettre une nouvelle preuve.

### 4.3 `PATCH /api/admin/subscriptions/[companyId]/quotas`
- Permission : `subscriptions:write` (ou `companies:plan_override`).
- Requete JSON :
```json
{
  "custom_max_invoices_per_month": 50,
  "custom_max_users": 3,
  "custom_max_employees": null,
  "custom_max_ocr_per_month": -1,
  "reason": "Accord commercial pilote 6 mois"
}
```
- Persiste sur `Subscription`, journalise `AdminAuditAction.SUBSCRIPTION_QUOTA_OVERRIDE` avec `previous_state` / `new_state`.
- Alignement simultane de `DEFAULT_PLAN_PRICES` dans `src/app/api/admin/companies/[id]/plan/route.ts` : `entreprise: 45000`, `cabinet: 45000` (mensuel) et `450000` (annuel), `pro: 15000 / 150000`.
