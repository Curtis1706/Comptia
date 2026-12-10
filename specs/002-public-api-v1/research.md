# Recherche Technique et Décisions d'Architecture : API Publique Ceilow (`v1`)

**Branche** : `002-public-api-v1` | **Date** : 2026-12-10 | **Spec** : [spec.md](file:///e:/Comptia/specs/002-public-api-v1/spec.md)

Ce document consolide les décisions techniques (Phase 0) issues de l'audit du dépôt réel `e:\Comptia`, du plan initial [api_v1_implementation_plan.md](file:///e:/Comptia/api_v1_implementation_plan.md) et des 5 clarifications validées le 2026-12-10.

---

### 1. Alignement avec l'état réel du dépôt `e:\Comptia`

- **Decision** : Créer de manière autonome dans `e:\Comptia` les modules référencés dans le plan initial mais absents du dépôt (`src/lib/company-suspension.ts`, `src/lib/observability/logger.ts`, `src/lib/crypto.ts`), utiliser le schéma existant `Company` (sans dépendre d'un modèle `Subscription` inexistant) et fournir un bootstrap pilote via `scripts/create-api-key.ts` et `/parametres?tab=integrations` sans dépendance à un back-office `/admin` absent.
- **Rationale** : L'audit direct du dépôt montre que `src/lib/company-suspension.ts`, `src/lib/observability/`, `/api/admin/*`, `/admin/companies/[id]` et `Subscription` n'existent pas dans `e:\Comptia` (contrairement au dépôt de référence `brightbook-studio`). De plus, `src/app/api/accounting/entries/route.ts` (ligne 92) lit `validation.error` inexistant sur `validateDoubleEntry()`, `src/lib/mecef.ts` (lignes 437-443) omet `mobile_money_mtn`, `mobile_money_moov` et `mobile_money_celtiis` dans `paymentMap`, `getMecefConfig()` lit uniquement `process.env`, et `nextEntryReference()` (`src/lib/accounting.ts` lignes 77-100) utilise `findFirst` non atomique. Corriger ces dettes en Phase 0 garantit une base saine pour les services partagés sans bloquer le pilote Kilimandjaro sur un module `/admin` hors périmètre.
- **Alternatives considered** : Implémenter tout un portail `/admin` et un module `Subscription` en prérequis (rejeté : hors périmètre `002-public-api-v1` et retarderait la Phase 2a).

---

### 2. Isolation Sandbox par Entreprise Fantôme et Accès API-only en v1

- **Decision** : Provisionner paresseusement au plus une entreprise fantôme (`is_sandbox_tenant = true`, `parent_company_id = realCompany.id`) lors de la création de la première clé `clw_test_*`, remplacer l'unicité globale de `Company.ifu` par `@@unique([ifu, is_sandbox_tenant])`, et maintenir le pilotage Sandbox exclusivement via l'API en v1 (Clarification Q1 : aucun basculeur global dans le tableau de bord web ; `Paramètres > Intégrations` expose uniquement les journaux d'appels et le bouton de réinitialisation Sandbox).
- **Rationale** : L'isolation par `company_id` via une entité fantôme protège structurellement 100 % des modèles (`ThirdParty`, `Account`, `Invoice`, `InvoicePayment`, `JournalEntry`, `VatDeclaration`, `Document`, `MecefLog`) sans nécessiter de filtrer `is_sandbox` sur chaque requête comptable ou fiscale existante. L'exclusion de `is_sandbox_tenant = true` dans les vues d'authentification et statistiques préserve les données réelles.
- **Alternatives considered** : Ajouter une colonne `is_sandbox` sur toutes les tables métier (rejeté : risque critique de fuite si un filtre est oublié dans un rapport ou une déclaration TVA) ; ajouter un basculeur global dans l'UI web (rejeté par Clarification Q1 : risque de confusion dirigeant et surcoût UI v1).

---

### 3. Machine d'État e-MECeF, Reprise Anti-Doublon et Découplage Paiement / Comptabilisation

- **Decision** : Ajouter `mecef_state` (`MecefLifecycleState`: `not_required`, `draft`, `submitting`, `submitted`, `confirmed`, `failed`, `unknown`), exécuter par défaut en mode synchrone avec timeout 15s (bascule en `202 Accepted` / `submitted` ou `unknown` + reprise via cron 1 min ou `retry-mecef`), extraire automatiquement `mecef_nim` via `/info/status` lors du test DGI, autoriser l'enregistrement des paiements dès la soumission (`submitted`/`unknown`/`confirmed`), et ne valider l'écriture comptable de vente SYSCOHADA qu'au passage à `confirmed` avec comptabilisation automatique non désactivable en v1 (Clarifications Q2 & Q4).
- **Rationale** : En caisse (ex. boulangerie Kilimandjaro), un ralentissement DGI ne doit ni bloquer l'encaissement client, ni créer un doublon fiscal, ni produire une écriture de vente définitive si la DGI rejette finalement la facture. Sauvegarder `mecef_uid` immédiatement après `POST /invoice` impose à toute reprise d'appeler `GET /invoice/{uid}` puis `PUT /confirm` sans jamais rappeler `POST /invoice`. Si une facture retombe en `failed` après encaissement, le paiement reste rattaché en attente de régularisation/reprise.
- **Alternatives considered** : Bloquer tout encaissement avant confirmation DGI (rejeté par Clarification Q2 : bloque la caisse en cas de latence DGI) ; rendre la comptabilisation optionnelle par facture (rejeté par Clarification Q4 : risque d'écart entre ventes déclarées à la DGI et comptabilité SYSCOHADA ; les ajustements spécifiques utilisent le journal `od`).

---

### 4. Numérotation Séquentielle Atomique PostgreSQL

- **Decision** : Remplacer `findFirst({ orderBy: { reference: "desc" } })` dans `src/app/api/invoices/route.ts` et `nextEntryReference()` dans `src/lib/accounting.ts` par une fonction `nextSequenceNumber(tx, companyId, prefix, year)` exécutant un `INSERT ... ON CONFLICT ("company_id", "prefix", "year") DO UPDATE SET "current_value" = "SequenceCounter"."current_value" + 1 RETURNING "current_value"` au sein de la transaction Prisma.
- **Rationale** : Deux appels ERP ou caisses simultanés lisant le même `MAX/findFirst` génèrent la même référence et échouent en erreur Prisma `P2002`. Un compteur atomique verrouillé au niveau ligne par PostgreSQL garantit zéro collision même sous 20 à 50 requêtes concurrentes.
- **Alternatives considered** : Génération aléatoire ou UUID en référence métier (rejeté : non conforme aux exigences de continuité séquentielle comptable SYSCOHADA et DGI) ; verrou applicatif Redis (rejeté : moins fiable que la contrainte transactionnelle directe en base).

---

### 5. Idempotence Concurrentielle (`IdempotencyGuard`)

- **Decision** : Imposer l'en-tête `Idempotency-Key` sur les mutations critiques (`POST /api/v1/invoices`, `/convert`, `/validate`, `/payments`, `POST /api/v1/accounting/entries`), insérer un verrou initial `IdempotencyRecord` à l'état `processing` avec `request_hash = sha256(canonicalJson(body))` et expiration 24h ; en cas de `P2002`, comparer `request_hash` (`409 IDEMPOTENCY_CONFLICT` si différent), retourner `409 IDEMPOTENCY_IN_PROGRESS` + `Retry-After: 2` si toujours `processing`, rejouer la réponse stockée (`X-Idempotency-Replayed: true`) si `completed`, ou réacquérir atomiquement si `failed`.
- **Rationale** : Une simple vérification `SELECT` avant écriture souffre de condition de concurrence (*race condition*) sur des rejeux parallèles. Le verrou unique préalable en base élimine tout double envoi vers la DGI.
- **Alternatives considered** : Cache d'idempotence uniquement dans Redis (rejeté : moins durable que la persistance transactionnelle PostgreSQL en cas de redémarrage).

---

### 6. Chiffrement Versionné des Secrets (`src/lib/crypto.ts`)

- **Decision** : Implémenter un chiffrement AES-256-GCM via `node:crypto` natif au format versionné `v1:<iv_hex>:<auth_tag_hex>:<ciphertext_hex>` en passant `company_id` comme AAD (*Additional Authenticated Data*), avec deux variables d'environnement distinctes `MECEF_ENCRYPTION_KEY` (jetons e-MECeF) et `WEBHOOK_ENCRYPTION_KEY` (secrets HMAC Webhooks), strictement séparées de `AUTH_SECRET` / `ADMIN_AUTH_SECRET`.
- **Rationale** : L'AAD lie cryptographiquement chaque secret chiffré à son `company_id` propriétaire (empêchant toute réutilisation croisée en base), et le préfixe `v1:` permet une rotation future des clés sans coupure.
- **Alternatives considered** : Chiffrement sans AAD ou partage du secret d'authentification NextAuth (rejeté : augmente le rayon d'impact en cas de fuite ou de rotation).

---

### 7. Limitation de Débit Distribuée, Fail-Open et File DGI

- **Decision** : Remplacer le `Map` isolé de `src/lib/rate-limit.ts` par une abstraction supportant un backend Redis optionnel (via `REDIS_URL` avec client léger ou HTTP Redis compatible Edge/Node) dotée d'un fallback mémoire fail-open en cas d'indisponibilité Redis, émettant les en-têtes `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` et `Retry-After` en `429`. Appliquer `120 req/min` (+ plafond `500` factures/jour) en Sandbox, `240 req/min` en Production, et une file de concurrence bornée à 10 appels DGI simultanés par entreprise.
- **Rationale** : `package.json` ne contient actuellement aucune dépendance Redis ; concevoir un adaptateur avec fallback fail-open préserve la continuité d'encaissement des caisses POS même si Redis est absent en dev ou momentanément indisponible en production.
- **Alternatives considered** : Bloqueur strict *fail-closed* sur Redis ou plafond bas à `30 req/min` (rejeté : provoquerait des rejets `429` inacceptables aux heures de pointe en boulangerie).

---

### 8. Archivage PDF Fiscal Immuable et Filigrane Sandbox

- **Decision** : Générer côté serveur le buffer PDF officiel via `renderToBuffer(<InvoicePDF ... />)` de `@react-pdf/renderer` (déjà installé en `4.5.1`) dans un `PdfService`, ajouter le filigrane diagonal `SIMULATION — SANS VALEUR FISCALE` sur chaque page lorsque `is_sandbox = true`, calculer son empreinte SHA-256 (`pdf_sha256`), et archiver dans Cloudflare R2 via `src/lib/storage.ts` sous la clé immuable `invoices/{company_id}/{invoice.id}.pdf` dès `mecef_state === "confirmed"`, puis servir directement ce binaire avec `ETag` sur `GET /api/v1/invoices/{id}/pdf`.
- **Rationale** : Réutilise `InvoicePDF.tsx` et `CloudflareR2StorageService` déjà éprouvés tout en garantissant l'immuabilité fiscale sur 10 ans en Production et la distinction visuelle anti-fraude en Sandbox.
- **Alternatives considered** : Régénération PDF à la volée à chaque téléchargement même après certification (rejeté : vulnérable aux évolutions futures du template PDF et plus lent sous charge).

---

### 9. Webhooks Outbox Transactionnels et Protection SSRF DNS-Safe

- **Decision** : Insérer les `WebhookDelivery` (`status = "pending"`) dans la même `prisma.$transaction` que le changement d'état métier, valider les URLs à l'inscription et à chaque livraison (HTTPS obligatoire en production, résolution `dns.lookup(..., { all: true })` avec rejet des plages loopback, privées RFC1918/ULA et link-local/métadonnées `169.254.0.0/16`, socket connecté à l'IP résolue pour prévenir le DNS rebinding, `redirect: "error"`, timeout 5s), signer via `X-Ceilow-Signature: t=<unix_ts>,v1=<hmac_sha256>` et orchestrer les retries (`1m`, `5m`, `30m`, `2h`, `12h` -> `dead_letter`) via un worker cron 1 minute.
- **Rationale** : Le pattern Outbox garantit qu'aucune notification n'est perdue ni émise pour une transaction annulée ; le contrôle DNS au moment de l'envoi ferme les vecteurs de contournement SSRF par rebinding ou redirection.
- **Alternatives considered** : Envoi synchrone dans la requête API ou vérification regex naïve de l'URL uniquement à la création (rejeté : vulnérable aux timeouts tiers et au DNS rebinding).

---

### 10. Contrat OpenAPI 3.1 depuis Zod et Portail Développeurs `/developers`

- **Decision** : Centraliser les schémas de validation API v1 dans un module dédié (`src/lib/validators/api-v1.ts` adossé à `src/lib/validators.ts` unifié) et générer dynamiquement la spécification OpenAPI 3.1 servie par `GET /api/v1/openapi.json` (via utilitaire léger typé sur Zod 3.25 ou `@asteasolutions/zod-to-openapi`) afin d'alimenter la page publique `/developers` conforme à la Constitution Ceilow (zéro emoji, zéro glassmorphisme, tokens sémantiques, exemples cURL / PHP / Python / Node.js sans secrets réels).
- **Rationale** : Une source unique Zod garantit l'alignement permanent entre la validation d'exécution et la documentation publique OpenAPI.
- **Alternatives considered** : Rédiger manuellement un fichier `openapi.yaml` séparé (rejeté : dérive inévitable entre code et documentation).

---

### 11. Gouvernance RBAC Stricte et Cycle de Vie des Clés API

- **Decision** : Restreindre l'ensemble des actions de gestion (configuration/test jeton e-MECeF, création/révocation clés API, gestion Webhooks, réinitialisation Sandbox, consentement/révocation Partenaires SaaS) aux seuls rôles `owner` et `admin` (Clarification Q3). Autoriser la coexistence simultanée de plusieurs clés actives par environnement (`test` et `live`), sans date d'expiration par défaut avec expiration optionnelle à la création (Clarification Q5), et bloquer toute création de clé `live` sans `Company.ifu` valide ni `mecef_verified_at` renseigné.
- **Rationale** : Limite l'exposition des opérations fiscalement engageantes tout en permettant aux caisses POS et ERP d'effectuer une rotation des clés sans coupure d'activité.
- **Alternatives considered** : Clé unique par environnement ou expiration obligatoire forcée (rejeté par Clarification Q5 : risque d'interruption brutale en caisse) ; délégation à la matrice RBAC générique dès la v1 (rejeté par Clarification Q3).

---

### 12. Mode Partenaire SaaS Connect (OAuth 2.0 Exclusif) et Prérequis Réglementaires

- **Decision** : Implémenter en Phase 4 le modèle `PartnerApp`, `PartnerCompanyLink` et `PartnerAccessToken` avec flux OAuth 2.0 complet (autorisation explicite entreprise par entreprise accordée par un `owner` ou `admin`, entête `X-Ceilow-Company-Id`, révocation instantanée), sans jamais utiliser de clé maître statique partagée. Conditionner l'ouverture publique généralisée à la finalisation de la validation DGI SFE, des CGU API et de l'avenant APDP Bénin.
- **Rationale** : Le consentement granulaire OAuth 2.0 protège les données fiscales des clients finaux contre une compromission globale d'un éditeur partenaire et répond aux exigences de sous-traitance de l'APDP Bénin.
- **Alternatives considered** : Clé API maître multi-entreprises `clw_part_*` (rejeté explicitement pour risque de sécurité systémique).
