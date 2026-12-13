# API Contract: Public API v1 Multi-Entites, e-MECeF, Impression & Capabilities (`004`)

**Base URL**: `/api/v1` | **Format enveloppe standard**: `{ "success": boolean, "data": T | null, "error": string | null, "error_code"?: string, "request_id": string }`

---

## 1. Nouveaux scopes et resolution du profil fiscal

- Ajout du scope `company:mecef_write` dans `API_V1_SCOPES` (`src/lib/validators/api-v1.ts`). Inclus dans le preset `erp_full` (et selectionnable en `custom`). Les scopes existants (`pos`, `invoicing_only`, `read_only`) gardent leurs permissions existantes sans rupture.
- Lorsqu'une requete est authentifiee via une `ApiKey`:
  - Si `apiKey.environment === "test"`: contexte Sandbox (`isSandbox = true`, tenant Sandbox isole, simulateur e-MECeF sans jeton requis).
  - Si `apiKey.environment === "live"` et `apiKey.fiscal_profile_id != null`: `ctx.fiscalProfileId` resout le profil `ApiFiscalProfile` associe (etablissement ou filiale), verifie que `profile.revoked_at === null` (sinon `403 API_PROFILE_REVOKED`) et verifie le statut de facturation propre au profil (`assertProfileProductionAllowed`).
  - **Isolation stricte inter-profils (`C1`)** : Lorsque `ctx.fiscalProfileId != null`, toutes les operations sur les factures (`GET /invoices`, `GET /invoices/{id}`, `/validate`, `/retry-mecef`, `/convert`, `/payments`, `/pdf`, `/qrcode`, `/public-link`, `/send-email`, `/mecef-logs`) appliquent obligatoirement un filtre strict `invoice.fiscal_profile_id === ctx.fiscalProfileId` (retour `404 RESOURCE_NOT_FOUND` en cas d'acces croise entre deux etablissements ou filiales du meme compte).
  - Si `apiKey.environment === "live"` et `apiKey.fiscal_profile_id === null` (cles existantes `003` avant profils): comportement retrocompatible attache a la `Company` et son `ApiAccessSubscription`.

---

## 2. Configuration et test e-MECeF DGI par API

### `PUT /api/v1/company/mecef`
Configure ou met a jour le jeton e-MECeF DGI du profil fiscal cible (ou de l'entreprise si cle historique) et valide immediatement la concordance IFU aupres de la DGI.

- **Scopes requis**: `["company:mecef_write"]`
- **Request JSON**:
```json
{
  "mecef_token": "eyJ0eXAiOiJKV1QiLCJhbGciOi...",
  "mode": "production",
  "ifu": "3201111111111",
  "test_connection": true
}
```
  - `mode`: `"sandbox"` | `"production"` (defaut `"production"`).
  - `ifu`: optionnel si deja fixe sur le profil ; s'il est fourni en discordance avec le profil cible, retourne `422 MECEF_IFU_MISMATCH`.
  - Note Sandbox API (`clw_test_...`): accepte et retourne `200` avec `mode: "simulation"` et avertissement explicite qu'aucun jeton reel n'est stocke ni requis en Sandbox.
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": {
    "fiscal_profile_id": "prof_123",
    "ifu": "3201111111111",
    "mode": "production",
    "nim": "TS01019550",
    "mecef_token_source": "dedicated",
    "verified_at": "2026-12-13T09:10:00.000Z",
    "dgi_status": { "status": true, "ifu": "3201111111111", "nim": "TS01019550" }
  },
  "error": null
}
```
- **Erreurs explicites (`422` / `502`)**:
  - `422 MECEF_IFU_MISMATCH` : Le jeton appartient a l'IFU X alors que le profil declare l'IFU Y. Inclut `details.expected_ifu`, `details.token_ifu` et `details.remediation_steps: string[]`.
  - `422 MECEF_TOKEN_INVALID` : Jeton rejete ou expire par la DGI (`401`/`403` SyGMEF), avec `details.remediation_steps`.
  - `502 MECEF_DGI_UNREACHABLE` : Timeout ou indisponibilite SyGMEF, avec `details.remediation_steps`.

### `POST /api/v1/company/mecef/test` (enrichi)
- Memes verifications strictes IFU/NIM. En cas de discordance d'IFU ou d'erreur DGI, retourne `details.remediation_steps` avec la marche a suivre exacte.

---

## 3. Creation, normalisation et serialisation enrichie des factures

### `POST /api/v1/invoices` (enrichi)
- **Nouveaux champs optionnels dans le body JSON**:
  - `operator_name` (alias accepte `cashier_name`): `string` (max 100 car.), defaut = `operator_name` de la demande ou `"Operateur API"`. Transmis a la DGI dans `operator.name` et imprime sur le ticket / PDF.
  - `branch_name`: `string` (max 120 car.), defaut = `fiscalProfile.branch_name || fiscalProfile.name`. Permet de preciser ou surcharger le point de vente sur le document.
- **Comportement multi-entite & isolation**:
  - Le profil fiscal associe a la cle fournit l'identite `issuer` (nom, IFU, RCCM, adresse, telephone, e-mail, logo, filiale) et la configuration e-MECeF.
  - `invoice.is_web_accounting_synced` est calcule cote serveur (`false` si `profile.ifu !== ownerCompany.ifu`, sinon `profile.sync_to_web_accounting`).

### Payload enrichi de `serializeInvoiceV1` (retourne sur `GET/POST /api/v1/invoices`, `/validate`, `/retry-mecef`)
Ajouts non cassants aux objets existants :
- Au niveau racine :
  - `fiscal_profile_id`: `string | null`
  - `branch_name`: `string | null`
  - `operator_name`: `string | null`
  - `ticket_58mm_pdf_url`: `"/api/v1/invoices/{id}/pdf?format=ticket58"`
  - `qrcode_raw_url`: `"/api/v1/invoices/{id}/qrcode?format=raw"`
- Dans `mecef`:
  - `qr_code_raw`: `string | null` (chaine texte brute ESC/POS exacte, ex. `"F;TS01019550;...;3202687290154;20261213091500"` ou `"SIM1;..."`)
  - `verification_url`: `string | null` (URL officielle `https://mecef.impots.bj/verify?...` ou `https://developper.impots.bj/sygmef-test/verification?...`)
- Dans `issuer`:
  - Provenance prioritaire du `ApiFiscalProfile` si present, incluant `branch_name: string | null`.

---

## 4. QR Code brut thermique & PDFs 80 mm / 58 mm / A4

### `GET /api/v1/invoices/[id]/qrcode`
- **Query param**: `format=json|png|svg|raw` (defaut: `json`, compatible avec l'existant).
- **`format=json` (ou omis)**: Enveloppe standard `{ success: true, data: { invoice_id, reference, qr_code_raw, qr_code_data_url, qr_code_svg, verification_url, dgi_code, nim, counters, datetime, branch_name, operator_name, is_sandbox } }`.
- **`format=raw`**: Reponse `text/plain; charset=utf-8` contenant uniquement `qr_code_raw` (pret a imprimer via commande thermique ESC/POS sans parser de JSON).
- **`format=png`**: Reponse `image/png` binaire directe du QR Code.
- **`format=svg`**: Reponse `image/svg+xml` directe du QR Code.

### `GET /api/v1/invoices/[id]/pdf`
- **Query param**: `format=a4|ticket|ticket58` (defaut `a4`).
- Retourne le PDF binaire (`application/pdf`) avec en-tete `issuer` issu du `ApiFiscalProfile` (dont `logo_url`, `ifu`, `rccm`, `branch_name`) et la ligne `Operateur / Caissier : <operator_name>` sur les formats A4, Ticket 80 mm et Ticket 58 mm.

---

## 5. Liens publics temporaires d'aperçu et d'impression (`FR-007`)

### `POST /api/v1/invoices/[id]/public-link`
- **Scopes requis**: `["invoices:read"]`
- **Request JSON** (tous champs optionnels) :
```json
{
  "format": "ticket",
  "expires_in_minutes": 10080
}
```
  - `format`: `"ticket"` | `"ticket58"` | `"a4"` (defaut `"ticket"`).
  - `expires_in_minutes`: entier entre `15` (15 minutes) et `43200` (30 jours), defaut `10080` (7 jours).
- **Response `201 Created`**:
```json
{
  "success": true,
  "data": {
    "link_id": "lnk_...",
    "url": "https://ceilow.com/public/invoices/clw_pub_...",
    "pdf_url": "https://ceilow.com/api/public/invoices/clw_pub_.../pdf?format=ticket",
    "default_format": "ticket",
    "expires_at": "2026-12-20T09:15:00.000Z"
  },
  "error": null
}
```

### `DELETE /api/v1/invoices/[id]/public-link/[linkId]`
- **Scopes requis**: `["invoices:read"]`
- Revoque immediatement le lien (`revoked_at = now()`).

### Routes publiques non authentifiees (navigateur / client final)
- **`GET /public/invoices/[token]`** : Page web responsive sobre (tokens Ceilow, sans sidebar, `noindex, nofollow`) permettant de previsualiser les details e-MECeF, choisir `Ticket 80 mm` / `Ticket 58 mm` / `A4` et cliquer sur Imprimer ou Telecharger PDF. Si le lien est expire, revoque ou introuvable, affiche une page neutre « Ce lien d'aperçu n'est plus valide ou a expire » sans exposer aucune donnee fiscale ni identifiant d'API.
- **`GET /api/public/invoices/[token]/pdf?format=ticket|ticket58|a4`** : Sert le flux PDF correspondant avec `Cache-Control: private, no-store` et `X-Robots-Tag: noindex, nofollow`. Retourne `410 Gone` (`PUBLIC_LINK_EXPIRED`) si expire/revoque, ou `404` si introuvable.

---

## 6. Envoi de facture par e-mail via API (`FR-008`)

### `POST /api/v1/invoices/[id]/send-email`
- **Scopes requis**: `["invoices:write"]` (ou `["invoices:read"]` ? Non, envoi sortant = `["invoices:write"]`).
- **Request JSON** (champs optionnels) :
```json
{
  "subject": "Votre facture normalisee FAC-2026-00012",
  "message": "A l'attention de Societe Cliente,\n\nVeuillez trouver ci-joint votre facture certifiee.",
  "format": "a4",
  "cc": ["comptabilite@client.bj"]
}
```
  - `format`: `"a4"` | `"ticket"` | `"ticket58"` (defaut `"a4"`).
  - `cc`: tableau max 5 e-mails valides.
- **Regles**:
  - Verifie que `invoice.client.email` est present et valide ; sinon `422 MISSING_CLIENT_EMAIL` avant tout appel Resend.
  - Genere le PDF via `PdfService`, envoie via `sendInvoiceEmail`, et ecrit une entree dans `AuditLog`.
- **Response `200 OK`**: `{ success: true, data: { sent: true, to: "...", cc: [...], format: "a4", message_id: "..." }, error: null }`.

---

## 7. Consultation de consommation, quota et statut d'acces (`FR-009`)

### `GET /api/v1/usage`
- **Scopes requis**: `[]` (toute cle API active ou jeton partenaire valide autorise a consulter son propre statut).
- **Response `200 OK`**:
```json
{
  "success": true,
  "data": {
    "environment": "live",
    "fiscal_profile": {
      "id": "prof_123",
      "name": "Kilimandjaro SARL",
      "branch_name": "Kilimandjaro Calavi",
      "ifu": "3201111111111",
      "profile_type": "branch",
      "mecef_verified": true,
      "mecef_nim": "TS01019550"
    },
    "access_status": "approved",
    "billing_status": "active",
    "trial_ends_at": null,
    "current_period_end": "2027-01-13T00:00:00.000Z",
    "grace_ends_at": null,
    "monthly": {
      "billing_month": "2026-12",
      "certified_invoices": 412,
      "included_quota": 5000,
      "remaining_included": 4588,
      "overage_invoices": 0,
      "overage_unit_fee_xof": 3,
      "estimated_overage_fee_xof": 0
    },
    "sandbox": {
      "daily_invoices_used": 14,
      "daily_invoices_limit": 500
    }
  },
  "error": null
}
```
