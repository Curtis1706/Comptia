# Modèle de Données : API Publique Ceilow (`v1`)

**Branche** : `002-public-api-v1` | **Date** : 2026-12-10 | **Spec** : [spec.md](file:///e:/Comptia/specs/002-public-api-v1/spec.md)

Ce document décrit les ajouts et évolutions à apporter à [prisma/schema.prisma](file:///e:/Comptia/prisma/schema.prisma), les règles de validation et les transitions d'état métier.

---

## 1. Nouveaux Enums

| Enum | Valeurs | Rôle |
|---|---|---|
| `ApiEnvironment` | `test`, `live` | Distingue strictement l'environnement Sandbox fantôme de la Production réelle |
| `IdempotencyStatus` | `processing`, `completed`, `failed` | Verrou atomique pour rejeu sécurisé des requêtes concurrentes |
| `MecefLifecycleState` | `not_required`, `draft`, `submitting`, `submitted`, `confirmed`, `failed`, `unknown` | Machine d'état résiliente pour la certification DGI en 2 étapes |

---

## 2. Nouvelles Entités

### 2.1 `ApiKey`
- **Champs clés** : `id` (`cuid`), `company_id` (référence l'entreprise réelle propriétaire), `target_company_id` (référence l'entreprise fantôme si `test`, ou `company_id` si `live`), `created_by_user_id` (`String?`), `name`, `prefix` (ex. `clw_live_9f3a8b1c`), `key_hash` (`@unique`, SHA-256 du secret complet), `environment` (`ApiEnvironment`), `preset` (`pos | erp_full | invoicing_only | read_only | custom`), `scopes` (`String[]`), `ip_allowlist` (`String[]`, défaut `[]`), `rate_limit_rpm` (`Int`, défaut `120` test / `240` live), `last_used_at` (`DateTime?`), `expires_at` (`DateTime?`, nul par défaut selon Clarification Q5), `revoked_at` (`DateTime?`), `created_at`, `updated_at`.
- **Relations** : `company` (`Company`, `onDelete: Cascade`), `target_company` (`Company`, `onDelete: Cascade`), `created_by_user` (`User?`, `onDelete: SetNull`).
- **Index** : `@@index([company_id, revoked_at])`, `@@index([target_company_id])`, `@@index([prefix])`.
- **Règles** : Plusieurs clés actives peuvent coexister pour un même `(company_id, environment)` ; le secret brut n'est jamais persisté ; toute clé `live` requiert `Company.ifu` valide et `Company.mecef_verified_at != null`.

### 2.2 `SequenceCounter`
- **Champs clés** : `id` (`cuid`), `company_id`, `prefix` (`FAC`, `DEV`, `AVO`, `VTE`, `PAY`, `OD`, etc.), `year` (`Int`), `current_value` (`Int`, défaut `0`), `updated_at`.
- **Contrainte** : `@@unique([company_id, prefix, year])`.
- **Rôle** : Incrémenté atomiquement via `INSERT ... ON CONFLICT DO UPDATE RETURNING current_value` en transaction.

### 2.3 `FiscalPeriod`
- **Champs clés** : `id` (`cuid`), `company_id`, `year` (`Int`), `month` (`Int`, `1..12` ou `0` pour clôture annuelle), `is_closed` (`Boolean`, défaut `false`), `closed_at` (`DateTime?`), `closed_by_id` (`String?`), `created_at`.
- **Contrainte & Index** : `@@unique([company_id, year, month])`, `@@index([company_id, is_closed])`.
- **Rôle** : Bloque toute création ou modification d'écriture comptable dont la `date` appartient à une période où `is_closed = true` (`422 FISCAL_PERIOD_CLOSED`).

### 2.4 `PartnerApp`, `PartnerCompanyLink`, `PartnerAuthCode` et `PartnerAccessToken`
- **`PartnerApp`** : `id`, `name`, `slug` (`@unique`), `owner_email`, `client_id` (`@unique`), `client_secret_hash`, `redirect_uris` (`String[]`), `default_scopes` (`String[]`), `is_active` (`Boolean`), `is_verified` (`Boolean`), `created_at`, `updated_at`.
- **`PartnerCompanyLink`** : `id`, `partner_app_id`, `company_id`, `scopes` (`String[]`), `environment` (`ApiEnvironment`), `status` (`active | revoked`), `granted_by_id` (`String?`, uniquement `owner` ou `admin`), `created_at`, `revoked_at` (`DateTime?`). Contrainte `@@unique([partner_app_id, company_id])`, index `@@index([company_id, status])`.
- **`PartnerAuthCode`** : `id`, `partner_app_id`, `company_id`, `code_hash` (`@unique`), `redirect_uri`, `scopes` (`String[]`), `environment` (`ApiEnvironment`), `code_challenge` (`String?`), `expires_at` (TTL 5 min), `used_at` (`DateTime?`), `created_at`. Index `@@index([expires_at])` (garantit l'usage unique et l'anti-rejeu lors de l'échange OAuth 2.0).
- **`PartnerAccessToken`** : `id`, `partner_app_id`, `company_id`, `token_hash` (`@unique`), `refresh_hash` (`String? @unique`), `scopes` (`String[]`), `environment` (`ApiEnvironment`), `expires_at`, `revoked_at` (`DateTime?`), `created_at`. Index `@@index([company_id])`, `@@index([expires_at])`.

### 2.5 `IdempotencyRecord`
- **Champs clés** : `id`, `company_id`, `actor_key`, `idempotency_key`, `method`, `path`, `request_hash`, `status` (`IdempotencyStatus`), `status_code` (`Int?`), `response_body` (`Json?`), `expires_at`, `created_at`, `updated_at`.
- **Contrainte & Index** : `@@unique([company_id, actor_key, idempotency_key, method, path])`, `@@index([expires_at])`.

### 2.6 `WebhookEndpoint` et `WebhookDelivery`
- **`WebhookEndpoint`** : `id`, `company_id` (pointe vers l'entreprise réelle ou fantôme selon `environment`), `environment` (`ApiEnvironment`), `url`, `secret_encrypted` (format `v1:` avec `company_id` en AAD), `events` (`String[]`), `is_active` (`Boolean`), `description` (`String?`), `created_at`, `updated_at`. Index `@@index([company_id, environment, is_active])`.
- **`WebhookDelivery`** : `id`, `endpoint_id`, `company_id`, `event`, `payload` (`Json`), `http_status` (`Int?`), `response_body` (`String? @db.Text`), `attempts` (`Int`, défaut `0`), `status` (`pending | delivered | failed | dead_letter`), `next_retry_at` (`DateTime?`), `delivered_at` (`DateTime?`), `last_error` (`String?`), `created_at`. Index `@@index([status, next_retry_at])`, `@@index([company_id, created_at])`.

### 2.7 `ApiCallLog`
- **Champs clés** : `id`, `company_id`, `api_key_id` (`String?`), `partner_app_id` (`String?`), `environment` (`ApiEnvironment`), `method`, `route`, `status_code` (`Int`), `duration_ms` (`Int`), `ip_address` (`String?`), `request_id`, `error_code` (`String?`), `created_at`.
- **Index** : `@@index([company_id, created_at])`, `@@index([api_key_id, created_at])`, `@@index([created_at])`.
- **Rétention** : purge automatique après **90 jours** par le worker cron.

---

## 3. Évolutions des Modèles Existants (`prisma/schema.prisma`)

1. **`JournalType`** : ajouter `od` aux valeurs existantes (`purchases`, `sales`, `bank`, `cash`, `payroll`).
2. **`Company`** :
   - Remplacer `ifu String @unique` par `@@unique([ifu, is_sandbox_tenant])`.
   - Ajouter `is_suspended Boolean @default(false)`, `is_sandbox_tenant Boolean @default(false)`, `parent_company_id String? @unique`, relation réflexive `parent_company` / `sandbox_company`.
   - Ajouter `mecef_token_encrypted String?`, `mecef_token_last4 String?`, `mecef_nim_configured String?`, `mecef_verified_at DateTime?`, `mecef_mode_override String?`, `api_plan String @default("launch_free")`.
   - Ajouter les relations vers `ApiKey`, `SequenceCounter`, `FiscalPeriod`, `WebhookEndpoint`, `PartnerCompanyLink`, `PartnerAccessToken`, `IdempotencyRecord`.
3. **`ThirdParty`** :
   - Ajouter `external_ref String?` + `@@unique([company_id, external_ref])`.
4. **`Invoice`** :
   - Ajouter `source_quote_id String?`, `reference_invoice_id String?`, `external_ref String?` + `@@unique([company_id, external_ref])`.
   - Ajouter `mecef_state MecefLifecycleState @default(draft)` (complétant `mecef_status` pour couvrir `submitting`, `submitted`, `unknown`).
   - Ajouter `pdf_storage_key String?`, `pdf_sha256 String?`, `pdf_generated_at DateTime?`.
   - Ajouter `api_key_id String?`, `partner_app_id String?`, et rendre `created_by String?` (`User?`).
5. **`JournalEntry` & `Document`** :
   - Rendre `created_by` / `uploaded_by` nullable (`String?`, `User?`) et ajouter `api_key_id String?`, `partner_app_id String?`.
6. **`AuditLog`** :
   - Ajouter `actor_type String @default("user")`, `api_key_id String?`, `partner_app_id String?` et rendre `user_id String?` (`User?`).

---

## 4. Transitions d'État et Règles d'Intégrité

### 4.1 Machine d'état `MecefLifecycleState` (Factures et Avoirs)
- `draft` -> `submitting` : au déclenchement de la certification (`/validate` ou `auto_normalize: true`).
- `submitting` -> `submitted` : dès que `POST /invoice` répond avec `mecef_uid` (sauvegarde immédiate en base).
- `submitting` -> `unknown` : timeout ou coupure réseau avant réception de `mecef_uid`.
- `submitted` -> `confirmed` : après succès de `PUT /confirm` -> sauvegarde `mecef_dgi_code`, `mecef_nim`, `mecef_qr_code`, `mecef_counters`, `mecef_datetime`, génération et archivage du PDF (`pdf_storage_key`, `pdf_sha256`), **validation automatique de l'écriture comptable de vente SYSCOHADA** (Clarification Q2 & Q4) et insertion Outbox `invoice.normalized`.
- `submitted` -> `unknown` : timeout ou coupure réseau sur `PUT /confirm`.
- `submitted` -> `failed` : rejet métier définitif 4xx de la DGI -> insertion Outbox `invoice.mecef_failed`. Si des paiements ont été encaissés pendant l'attente (Clarification Q2), ils restent rattachés à la facture sans validation d'écriture de vente.
- `unknown` -> `confirmed` | `failed` : réconciliation via `GET /invoice/{uid}` puis `PUT /confirm` (cron 1 min ou `POST /retry-mecef`), **sans jamais rappeler `POST /invoice`**.
- `failed` -> `submitting` : nouvelle tentative après correction de la facture.

### 4.2 Règles métier complémentaires
- **Plafonnement des avoirs** : pour toute facture `type = "credit_note"`, `reference_invoice_id` est obligatoire, doit pointer vers une facture `confirmed` du même `company_id`, et `SUM(total_ttc des avoirs existants non annulés) + total_ttc(nouvel avoir) <= total_ttc(facture d'origine)`.
- **Modification / Suppression** : `PATCH` et `DELETE` autorisés uniquement si `status = "draft"` ET `mecef_state = "draft"`.
- **Conservation et purge** :
  - Pièces fiscales, PDF R2 (`invoices/{company_id}/{invoice.id}.pdf`), écritures validées, `MecefLog`, `AuditLog` : conservation immuable **10 ans** (aucun `DELETE` physique en Production).
  - `ApiCallLog` : rétention glissante **90 jours**.
  - Données des entreprises fantômes Sandbox inactives : purge automatique **45 jours** (ou à la demande via réinitialisation manuelle).
