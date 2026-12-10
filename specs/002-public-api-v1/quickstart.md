# Guide de Validation Rapide : API Publique Ceilow (`v1`)

**Branche** : `002-public-api-v1` | **Date** : 2026-12-10 | **Spec** : [spec.md](file:///e:/Comptia/specs/002-public-api-v1/spec.md)

Ce guide décrit les étapes et vérifications exécutables pour valider de bout en bout l'API Publique Ceilow (`v1`), du pilote **Kilimandjaro** jusqu'aux contrôles de concurrence, d'isolation et de sécurité. Les détails du schéma et des contrats figurent dans [data-model.md](file:///e:/Comptia/specs/002-public-api-v1/data-model.md) et [contracts/](file:///e:/Comptia/specs/002-public-api-v1/contracts/api-v1-endpoints.md).

---

## 1. Prérequis et Configuration Locale

1. **Variables d'environnement** (`.env` / VPS / Coolify / Railway) :
   - `DATABASE_URL` : connexion PostgreSQL active.
   - `MECEF_ENCRYPTION_KEY` : clé 32 octets hex/base64 pour le chiffrement AES-256-GCM des jetons e-MECeF DGI.
   - `WEBHOOK_ENCRYPTION_KEY` : clé 32 octets distincte pour le chiffrement des secrets HMAC Webhooks.
   - `CLOUDFLARE_R2_BUCKET_NAME`, `CLOUDFLARE_R2_ENDPOINT`, `CLOUDFLARE_R2_ACCESS_KEY_ID`, `CLOUDFLARE_R2_SECRET_ACCESS_KEY` : archivage immuable des PDFs normalisés.
   - `REDIS_URL` *(optionnel en dev ; recommandé en prod)* : store distribué du rate limiter (fallback local fail-open actif si absent).
   - `CRON_SECRET` : authentification du worker planifié 1 minute.
2. **Migration et client ORM** :
   ```powershell
   npx prisma migrate dev --name add_public_api_v1
   npx prisma generate
   ```
3. **Suite de tests existante et non-régression** :
   ```powershell
   pnpm test:unit
   ```

---

## 2. Scénarios de Validation Bout en Bout

### Scénario 1 : Bootstrap Pilote Kilimandjaro et Santé Système
- Exécuter le script de bootstrap administrateur pour générer une clé `clw_test_...` (preset `erp_full`) sur l'entreprise pilote (provisionnant automatiquement son entreprise fantôme Sandbox).
- Appeler `GET /api/v1/health` et `GET /api/v1/openapi.json` sans clé -> statut `200`, en-têtes CORS présents.
- Appeler `GET /api/v1/company` avec `Authorization: Bearer clw_test_...` -> statut `200`, `data.is_sandbox === true`, aucune exposition de `mecef_token`.

### Scénario 2 : Parcours Pilote Facturation Sandbox (Tiers -> Proforma -> Conversion -> PDF/QR -> Avoir)
1. `POST /api/v1/third-parties` : création d'un client avec `external_ref` -> `201 Created`.
2. `POST /api/v1/invoices` (`type: "quote"`, `Idempotency-Key`) -> `201 Created` avec référence `TEST-DEV-...`.
3. `POST /api/v1/invoices/{quoteId}/convert` (`auto_normalize: true`, `Idempotency-Key`) -> conversion en facture `TEST-FAC-...` avec `source_quote_id = quoteId`.
4. Vérifier `GET /api/v1/invoices/{invoiceId}` : `mecef.state === "confirmed"`, `is_sandbox === true`, `dgi_code` simulé `SIM1-...`, `qr_code_data_url` présent.
5. Vérifier `GET /api/v1/invoices/{invoiceId}/pdf` : PDF retourné (`ETag` présent) comportant le filigrane visible **`SIMULATION — SANS VALEUR FISCALE`** sur toutes les pages.
6. Enregistrer un règlement via `POST /api/v1/invoices/{invoiceId}/payments` (`payment_method: "mobile_money_mtn"`) -> statut mis à jour et écriture de trésorerie générée.
7. Émettre un avoir partiel `POST /api/v1/invoices` (`type: "credit_note"`, `reference_invoice_id: invoiceId`) puis tenter un second avoir dépassant le solde TTC restant -> premier avoir `201`, second avoir rejeté en `422 CREDIT_NOTE_EXCEEDS_ORIGINAL`.
8. Vérifier dans l'application web réelle (tableau de bord, déclarations TVA, journaux) qu'**aucune** facture ni écriture Sandbox n'apparaît.

### Scénario 3 : Résilience DGI, Paiement en Attente et Règles Comptables
1. Simuler un timeout > 15s entre `POST /invoice` et `PUT /confirm` -> réponse `202 Accepted`, `mecef.state === "submitted"` et `mecef_uid` persisté ; aucune écriture comptable de vente encore validée.
2. Enregistrer un paiement immédiatement via `POST /api/v1/invoices/{id}/payments` pendant l'état `submitted` -> statut `201` (caisse non bloquée).
3. Déclencher `POST /api/v1/invoices/{id}/retry-mecef` -> appel `GET /invoice/{uid}` puis `PUT /confirm` sans jamais rappeler `POST /invoice` ; l'écriture de vente SYSCOHADA est validée automatiquement au passage à `confirmed`.
4. Clôturer une `FiscalPeriod` puis tenter `POST /api/v1/accounting/entries` (`journal: "od"`) sur une date de cette période -> rejet `422 FISCAL_PERIOD_CLOSED`.

### Scénario 4 : Charge Concurrentielle (`SequenceCounter` & `IdempotencyGuard`)
1. Lancer 20 requêtes parallèles `POST /api/v1/invoices` avec la **même** `Idempotency-Key` -> exactement 1 soumission DGI effectuée ; les appels concurrents en cours reçoivent `409 IDEMPOTENCY_IN_PROGRESS` + `Retry-After: 2` ; les appels suivants reçoivent `X-Idempotency-Replayed: true` avec le même corps ; un rejeu avec un montant différent retourne `409 IDEMPOTENCY_CONFLICT`.
2. Lancer 20 créations parallèles avec des clés d'idempotence distinctes -> 20 numéros séquentiels strictement croissants et 0 erreur Prisma `P2002`.

### Scénario 5 : Étanchéité Multi-Entreprises (Anti-IDOR) et Sécurité Webhooks
1. Tenter `GET /api/v1/invoices/{id_entreprise_B}` ou `GET /api/v1/invoices/{id_sandbox}` avec une clé `live` de l'entreprise A -> retour uniforme `404 RESOURCE_NOT_FOUND`.
2. Tenter `POST /api/v1/webhooks` vers `http://example.com`, `https://127.0.0.1/hook`, `https://10.0.0.1/hook`, `https://169.254.169.254/latest` -> rejet `422` systématique.
3. Déclarer un endpoint HTTPS valide, déclencher `POST /api/v1/webhooks/{id}/test` et vérifier la signature `X-Ceilow-Signature`.

### Scénario 6 : Contrôles RBAC UI et Vérifications de Livraison
1. Se connecter en `accountant` ou `cashier` et vérifier le blocage `403` sur `/api/settings/api-keys`, `/api/settings/mecef`, `/api/settings/webhooks` ; se connecter en `owner` ou `admin` et vérifier la gestion multi-clés, la reconfirmation de mot de passe e-MECeF (avec extraction auto du NIM), le reset Sandbox et l'affichage Mobile (`375px`), Tablette (`md`) et Desktop (`lg`).
2. Exécuter les contrôles obligatoires de livraison :
   ```powershell
   npx tsc --noEmit
   pnpm test:unit
   pnpm build
   ```
   Vérifier `0` erreur TypeScript, `100 %` des tests passés (incluant `src/test/api-v1/`), et mise à jour de [PROJECT_MEMORY.md](file:///e:/Comptia/PROJECT_MEMORY.md).
