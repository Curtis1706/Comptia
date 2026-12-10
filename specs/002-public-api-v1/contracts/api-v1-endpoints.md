# Contrat d'Interface : API Publique Ceilow (`/api/v1/*`)

**Branche** : `002-public-api-v1` | **Date** : 2026-12-10 | **Spec** : [spec.md](file:///e:/Comptia/specs/002-public-api-v1/spec.md)

---

## 1. Conventions Transversales

### 1.1 Authentification et En-têtes
- **Clé API** : `Authorization: Bearer clw_test_<secret>` (Sandbox) ou `Authorization: Bearer clw_live_<secret>` (Production).
- **Partenaire SaaS OAuth 2.0 (Phase 4)** : `Authorization: Bearer <access_token>` + `X-Ceilow-Company-Id: <company_id>`.
- **Idempotence** : `Idempotency-Key: <uuid_v4_ou_cle_client>` obligatoire sur `POST /api/v1/invoices`, `POST /api/v1/invoices/{id}/convert`, `POST /api/v1/invoices/{id}/validate`, `POST /api/v1/invoices/{id}/payments`, `POST /api/v1/accounting/entries`.
- **Traçabilité et Quota (réponse)** : `X-Request-Id`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, `Retry-After` (sur `429` ou `409 IDEMPOTENCY_IN_PROGRESS`), `X-Idempotency-Replayed: true` (sur rejeu idempotent), `ETag: "<pdf_sha256>"` (sur PDF immuable).
- **Politique CORS** : Aucun en-tête `Access-Control-Allow-Origin` sur les routes authentifiées. CORS autorisé uniquement sur `GET /api/v1/health` et `GET /api/v1/openapi.json`.

### 1.2 Enveloppes JSON et Formats Monétaires
- **Succès** :
  ```json
  {
    "success": true,
    "data": {},
    "error": null
  }
  ```
- **Erreur** :
  ```json
  {
    "success": false,
    "data": null,
    "error": "Message explicite en français (quoi, pourquoi, comment corriger)",
    "error_code": "CREDIT_NOTE_EXCEEDS_ORIGINAL",
    "request_id": "req_01J...",
    "errors": [
      { "field": "lines.0.quantity", "message": "La quantité doit être supérieure à 0" }
    ]
  }
  ```
- **Pagination standard** (listes modérées : `third-parties`, `invoices`) : `?page=1&limit=25` -> `meta: { total, page, limit, total_pages }`.
- **Pagination par curseur** (flux volumineux : `third-parties/{id}/ledger`, `accounting/entries`, `webhooks/{id}/deliveries`) : `?cursor=<id>&limit=50` -> `meta: { next_cursor, has_more, limit }`.
- **Montants XOF** : `currency: "XOF"`. Totaux (`subtotal_ht`, `vat_amount`, `total_ttc`, `aib_amount`, `amount`) en **entiers FCFA**. Quantités et prix unitaires validés jusqu'à 4 décimales (`Decimal(15,4)`).

### 1.3 Codes HTTP et `error_code` Principaux

| HTTP | `error_code` | Cas d'usage |
|---|---|---|
| `400` | `IDEMPOTENCY_KEY_REQUIRED` | En-tête `Idempotency-Key` absent sur route mutatrice requise |
| `401` | `UNAUTHORIZED` / `API_KEY_REVOKED` / `API_KEY_EXPIRED` | Clé invalide, révoquée, expirée, ou IP hors `ip_allowlist` |
| `403` | `INSUFFICIENT_SCOPE` / `COMPANY_SUSPENDED` | Scope manquant ou entreprise suspendue |
| `404` | `RESOURCE_NOT_FOUND` | Ressource absente ou appartenant à une autre entreprise / autre environnement (anti-IDOR) |
| `409` | `IDEMPOTENCY_IN_PROGRESS` / `IDEMPOTENCY_CONFLICT` / `DUPLICATE_EXTERNAL_REF` | Requête concurrente en cours (`Retry-After: 2`), charge utile différente ou doublon `external_ref` |
| `422` | `VALIDATION_ERROR` / `FISCAL_PERIOD_CLOSED` / `CREDIT_NOTE_EXCEEDS_ORIGINAL` / `INVOICE_IMMUTABLE` / `UNBALANCED_JOURNAL_ENTRY` / `MECEF_NOT_CONFIGURED` | Erreur de validation Zod ou règle métier fiscale/comptable |
| `429` | `RATE_LIMIT_EXCEEDED` / `SANDBOX_DAILY_QUOTA_EXCEEDED` | Dépassement RPM (`120` test / `240` live) ou `500` factures/j Sandbox |
| `503` | `MAINTENANCE_MODE` | Plateforme en maintenance totale (`full`) ou lecture seule (`read_only`) |

---

## 2. Presets et Scopes

| Preset | Scopes inclus | Usage cible |
|---|---|---|
| `pos` | `company:read`, `third_parties:read`, `third_parties:write`, `invoices:read`, `invoices:write`, `invoices:validate`, `webhooks:read` | Caisse comptoir / point de vente (ex. boulangerie) |
| `erp_full` | Preset `pos` + `accounts:read`, `accounts:write`, `accounting:read`, `accounting:write`, `accounting:validate`, `reporting:read`, `webhooks:write` | ERP complet (Odoo, Dolibarr, Sage) |
| `invoicing_only` | `company:read`, `third_parties:read`, `third_parties:write`, `invoices:read`, `invoices:write`, `invoices:validate` | Facturation e-MECeF uniquement |
| `read_only` | `company:read`, `third_parties:read`, `invoices:read`, `accounts:read`, `accounting:read`, `reporting:read` | BI, reporting, export |
| `custom` | Sélection manuelle parmi les scopes ci-dessus + optionnellement `company:mecef_test` | Besoin spécifique |

*Exclusion de sécurité* : aucun scope API ne permet de lire ou modifier le jeton e-MECeF DGI (`PUT /company/mecef` n'existe pas sur `/api/v1/*`).

---

## 3. Catalogue des Endpoints `/api/v1/*`

### 3.1 Système & Entreprise
- `GET /api/v1/health` *(Public, CORS)* : Retourne `{ status: "ok", version: "v1", database: "ok", timestamp }`.
- `GET /api/v1/openapi.json` *(Public, CORS)* : Document OpenAPI 3.1 généré depuis les schémas Zod.
- `GET /api/v1/company` (`company:read`) : Retourne `{ id, name, ifu, rccm, tax_regime, sector, currency: "XOF", is_sandbox, mecef_configured, mecef_nim, mecef_verified_at }`.
- `POST /api/v1/company/mecef/test` (`company:mecef_test`, rate-limité) : Interroge `/info/status` auprès de la DGI, rafraîchit `mecef_nim_configured` et `mecef_verified_at`, retourne l'état DGI sans exposer le jeton.

### 3.2 Tiers (Clients & Fournisseurs)
- `GET /api/v1/third-parties` (`third_parties:read`) : Filtres `type` (`client | supplier`), `ifu`, `external_ref`, `search`, pagination standard.
- `POST /api/v1/third-parties` (`third_parties:write`) : Crée un tiers ou effectue un upsert si `external_ref` correspond à un enregistrement existant de l'entreprise cible.
- `POST /api/v1/third-parties/batch` (`third_parties:write`) : Import atomique ou rapport par ligne jusqu'à **100 tiers** maximum par requête.
- `GET /api/v1/third-parties/{id}` (`third_parties:read`) : Détail du tiers (404 si autre entreprise/environnement).
- `PATCH /api/v1/third-parties/{id}` (`third_parties:write`) : Mise à jour partielle des coordonnées, IFU, RCCM ou délai de paiement.
- `GET /api/v1/third-parties/{id}/ledger` (`third_parties:read`) : Solde et grand livre auxiliaire avec pagination par curseur.

### 3.3 Facturation, Proformas, Avoirs & e-MECeF
- `GET /api/v1/invoices` (`invoices:read`) : Filtres `type` (`invoice | quote | credit_note`), `status`, `mecef_state`, `client_id`, `external_ref`, `from`, `to`, pagination standard.
- `POST /api/v1/invoices` (`invoices:write`, + `invoices:validate` si `auto_normalize: true`, `Idempotency-Key` requis) :
  - Paramètres clés : `type`, `external_ref?`, `client_id` ou objet `client` inline (résolution par `external_ref` ou `ifu`), `issue_date`, `due_date`, `lines[]` (`description`, `quantity`, `unit_price`, `tax_group: A..F`, `tax_specific?`, `accounting_account?`), `aib_rate` (`none | rate_1 | rate_5`), `payment_method?`, `auto_normalize` (`boolean`), `normalization_mode` (`"sync" | "async"`, défaut `"sync"`).
  - Si `type === "credit_note"` : `reference_invoice_id` obligatoire, contrôle `somme(avoirs) + nouvel_avoir <= total_ttc(facture_origine)` (`422`), extraction automatique de `mecef_original_ref`.
  - Si `normalization_mode === "sync"` et DGI répond < 15s -> `201 Created` avec bloc `mecef` complet (`state: "confirmed"`, `dgi_code`, `nim`, `uid`, `counters`, `datetime`, `qr_code_data_url`, `verification_url`, `is_sandbox`) et écriture SYSCOHADA générée/validée automatiquement.
  - Si délai > 15s ou `normalization_mode === "async"` -> `202 Accepted` avec `mecef.state: "submitted" | "unknown"` et `polling_url: "/api/v1/invoices/{id}"`.
- `GET /api/v1/invoices/{id}` (`invoices:read`) : Détail complet + objet `mecef` + `pdf_url` + état Sandbox (`is_sandbox`).
- `PATCH /api/v1/invoices/{id}` (`invoices:write`) : Autorisé uniquement si `status === "draft"` ET `mecef_state === "draft"` (`422 INVOICE_IMMUTABLE` sinon).
- `DELETE /api/v1/invoices/{id}` (`invoices:write`) : Autorisé uniquement si `status === "draft"` ET `mecef_state === "draft"`.
- `POST /api/v1/invoices/{id}/convert` (`invoices:write`, + `invoices:validate` si `auto_normalize: true`, `Idempotency-Key` requis) : Convertit une proforma (`quote`) en facture définitive (`source_quote_id = id`).
- `POST /api/v1/invoices/{id}/validate` (`invoices:validate`, `Idempotency-Key` requis) : Fige la facture et lance la normalisation e-MECeF (synchrone 15s ou repli asynchrone) suivie de la validation automatique de l'écriture de vente SYSCOHADA dès `confirmed`.
- `POST /api/v1/invoices/{id}/retry-mecef` (`invoices:validate`) : Reprend/réconcilie une facture en `submitted`, `unknown` ou `failed` (`GET /invoice/{uid}` puis `PUT /confirm` sans jamais recréer `POST /invoice` si `mecef_uid` existe).
- `GET /api/v1/invoices/{id}/mecef-logs` (`invoices:read`) : Historique des tentatives e-MECeF expurgé de tout jeton secret.
- `GET /api/v1/invoices/{id}/payments` (`invoices:read`) : Liste des règlements et solde restant dû.
- `POST /api/v1/invoices/{id}/payments` (`invoices:write`, `Idempotency-Key` requis) : Autorisé sur facture `submitted`, `unknown` ou `confirmed` (Clarification Q2) ; supporte `cash`, `bank_transfer`, `check`, `mobile_money_mtn`, `mobile_money_moov`, `mobile_money_celtiis`, `credit_card`, `western_union`, `other` ; génère l'écriture de trésorerie associée.
- `GET /api/v1/invoices/{id}/pdf` (`invoices:read`) : Retourne `application/pdf`. Flux immuable archivé R2 (`ETag: "<pdf_sha256>"`) si `confirmed` (avec filigrane `SIMULATION — SANS VALEUR FISCALE` si Sandbox), ou PDF dynamique marqué `PROFORMA / BROUILLON` sinon.
- `GET /api/v1/invoices/{id}/qrcode` (`invoices:read`) : Retourne `{ qr_code_data_url, qr_code_svg, verification_url, dgi_code, nim, counters, datetime, is_sandbox }` pour impression thermique POS 80 mm.

### 3.4 Comptabilité SYSCOHADA & Reporting (Phase 2b)
- `GET /api/v1/accounts` (`accounts:read`), `POST /api/v1/accounts` (`accounts:write`), `POST /api/v1/accounts/batch` (`accounts:write`).
- `GET /api/v1/accounts/{code}/balance` (`accounts:read`) : Soldes débit, crédit, solde net à date ou sur période.
- `GET /api/v1/accounting/entries` (`accounting:read`, pagination par curseur).
- `POST /api/v1/accounting/entries` (`accounting:write`, `Idempotency-Key` requis) : Supporte le journal `od` (et autres journaux), contrôle l'équilibre strict partie double et rejette si `date` tombe dans une `FiscalPeriod` avec `is_closed = true` (`422 FISCAL_PERIOD_CLOSED`).
- `GET /api/v1/accounting/entries/{id}` (`accounting:read`).
- `POST /api/v1/accounting/entries/{id}/validate` (`accounting:validate`) : Fige l'écriture (`validated`).
- `POST /api/v1/accounting/entries/{id}/reverse` (`accounting:validate`) : Génère l'écriture d'extourne/contrepassation sur période ouverte.
- `GET /api/v1/vat/preview` (`reporting:read`) : Aperçu TVA collectée, déductible et nette pour une période.
- `GET /api/v1/reporting/balance-sheet` (`reporting:read`) : Bilan actif/passif SYSCOHADA.
- `GET /api/v1/reporting/profit-loss` (`reporting:read`) : Compte de résultat produits/charges SYSCOHADA.

### 3.5 Webhooks Sortants (Phase 3)
- `GET /api/v1/webhooks` (`webhooks:read`)
- `POST /api/v1/webhooks` (`webhooks:write`) — Validation SSRF stricte préalable ; secret HMAC retourné une seule fois à la création.
- `DELETE /api/v1/webhooks/{id}` (`webhooks:write`)
- `POST /api/v1/webhooks/{id}/test` (`webhooks:write`)
- `GET /api/v1/webhooks/{id}/deliveries` (`webhooks:read`, pagination par curseur)

### 3.6 Partenaires SaaS Connect OAuth 2.0 (Phase 4)
- `GET /oauth/authorize` (interface web de consentement réservée aux rôles `owner` / `admin` de l'entreprise cliente).
- `POST /api/v1/oauth/token` (échange code / refresh token pour `PartnerApp` vérifiée uniquement).
- `POST /api/v1/partner/companies` (création/liaison entreprise partenaire pour `PartnerApp` vérifiée sous réserve de validation juridique préalable).
