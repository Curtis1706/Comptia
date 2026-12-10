# Plan Complet d'Implémentation — API Publique Ceilow (`v1`) — Version 2

> **Statut** : Version 2 consolidée après revue d'architecture et validation des choix structurants — prête pour passage en pipeline Speckit (`/speckit-specify` → `/speckit-plan` → `/speckit-tasks` → `/speckit-implement`)
> **Périmètre** : Facturation certifiée e-MECeF (DGI Bénin) & Moteur comptable SYSCOHADA pour ERP, caisses POS et SaaS tiers
> **Infrastructure cible** : VPS / Docker / Coolify / Railway (processus longs et crons natifs 1 min disponibles)

---

## 1. Contexte Général, Objectif Stratégique & Décisions Validées

### 1.1 Vision Produit
Faire de Ceilow une **infrastructure API de conformité fiscale et comptable** (*Compliance & Accounting-as-a-Service* pour la zone OHADA / République du Bénin).

Les logiciels métiers (ERP, caisses POS, boutiques e-commerce, SaaS verticaux) maîtrisent la vente, les stocks et la production, mais souhaitent déléguer à Ceilow :
1. **La certification fiscale e-MECeF auprès de la DGI Bénin** (protocole en 2 étapes `POST /invoice` → `PUT /confirm`, groupes de taxation A-F, AIB, avoirs liés à une facture originale, QR code officiel, PDF conforme, gestion des pannes DGI).
2. **La traduction comptable SYSCOHADA révisé** (plan de comptes, écritures équilibrées en partie double, verrouillage de périodes, suivi des tiers, TVA, encaissements, états financiers).

### 1.2 Publics Cibles
1. **Entreprises clientes de Ceilow** : connectent leur propre ERP (Odoo, Dolibarr, Sage, ERP interne), caisse POS ou boutique en ligne à leur compte Ceilow.
2. **Éditeurs de SaaS & intégrateurs partenaires** : embarquent Ceilow via OAuth 2.0 dans leur propre logiciel pour équiper leurs propres clients finaux.
3. **Développeurs & équipes internes** : intègrent rapidement l'API grâce à un Sandbox isolé et une documentation interactive OpenAPI.

### 1.3 Cas d'Usage Pilote : ERP Kilimandjaro (Boulangerie)
Kilimandjaro gère les ventes, la production, les stocks et les factures proforma de boulangerie. Ses besoins valident le MVP (Phase 2a) :
- Création/synchronisation de clients et création de factures / proformas (`quote` → `invoice`) et avoirs (`credit_note`).
- Normalisation e-MECeF DGI et génération comptable SYSCOHADA automatiques.
- Récupération du **statut de normalisation**, du **code MECeF/DGI**, du **NIM**, des **compteurs**, du **QR code** (pour impression ticket/ERP) et du **PDF officiel conforme**.
- Accès gratuit au Sandbox et à la documentation avant la mise en production.

### 1.4 Décisions d'Architecture Verrouillées (V2)

| Sujet | Décision retenue | Implication technique |
|---|---|---|
| **Récupération du NIM** | **Automatique depuis la DGI** (`/info/status`) lors de l'enregistrement/test du jeton. | Aucun champ NIM saisi à la main par le client ; suppression des discordances jeton/NIM. |
| **Isolation Sandbox / Live** | **Entreprise fantôme Sandbox** rattachée à l'entreprise réelle (`is_sandbox_tenant = true`). | Isolation structurelle native par `company_id` sur 100 % des modèles (tiers, factures, paiements, écritures, TVA, logs). Zéro risque de fuite. |
| **Normalisation par défaut** | **Synchrone par défaut** avec timeout maîtrisé (15s) et bascule automatique en file de reprise + webhook si la DGI tarde ; option `normalization_mode: "async"` (`202 Accepted`) disponible. | Un ERP/POS obtient immédiatement le QR code en conditions normales sans bloquer si la DGI subit une latence. |
| **Hébergement** | **VPS / Docker / Coolify / Railway** | Support natif des workers/crons 1 min pour retries webhooks et réconciliation DGI, et des traitements PDF synchrones. |
| **Modèle d'accès au lancement** | **Ouvert gratuitement** pour attirer partenaires et intégrateurs. | Pas de blocage commercial, mais quotas techniques fair-use + instrumentation `ApiCallLog` + clés `live` conditionnées à `IFU valide + e-MECeF vérifié`. |

---

## 2. Audit Technique de l'Existant & Dettes à Traiter

### 2.1 Fondations existantes réutilisables
- **Réponses HTTP standardisées** : `successJson`, `errorResponse`, `paginatedResponse`, `zodErrorResponse`, `handlePrismaError` dans [api-response.ts](file:///c:/Projects/brightbook-studio/src/lib/api-response.ts).
- **Moteur e-MECeF DGI** : séquence 2 étapes (`postInvoice`, `confirmInvoice`, `getInfoStatus`, `normalizeInvoice`), `MecefLog` dans [mecef.ts](file:///c:/Projects/brightbook-studio/src/lib/mecef.ts).
- **Moteur comptable SYSCOHADA** : `validateDoubleEntry`, `generateSalesEntryLines`, `generateCreditNoteEntryLines`, `generatePaymentEntryLines` dans [accounting.ts](file:///c:/Projects/brightbook-studio/src/lib/accounting.ts).
- **Stockage Cloudflare R2 / S3** : `CloudflareR2StorageService` déjà opérationnel dans [storage.ts](file:///c:/Projects/brightbook-studio/src/lib/storage.ts).
- **Template PDF** : composant React-PDF pur [InvoicePDF.tsx](file:///c:/Projects/brightbook-studio/src/lib/pdf-templates/InvoicePDF.tsx) (actuellement appelé côté navigateur dans [DownloadPdfButton.tsx](file:///c:/Projects/brightbook-studio/src/components/invoices/DownloadPdfButton.tsx)).
- **Suspension temps réel & Observabilité** : [company-suspension.ts](file:///c:/Projects/brightbook-studio/src/lib/company-suspension.ts), [audit.ts](file:///c:/Projects/brightbook-studio/src/lib/audit.ts), `withObservability` dans [wrapper.ts](file:///c:/Projects/brightbook-studio/src/lib/observability/wrapper.ts).

### 2.2 Écarts et bugs existants à corriger dès la Phase 0 / Phase 1

1. **Authentification uniquement par session web** : [middleware.ts](file:///c:/Projects/brightbook-studio/src/middleware.ts) et [auth-guard.ts](file:///c:/Projects/brightbook-studio/src/lib/auth-guard.ts) ne reconnaissent que le cookie NextAuth.
2. **Logique métier couplée aux Route Handlers** : [invoices/route.ts](file:///c:/Projects/brightbook-studio/src/app/api/invoices/route.ts), [convert/route.ts](file:///c:/Projects/brightbook-studio/src/app/api/invoices/%5Bid%5D/convert/route.ts), [pay/route.ts](file:///c:/Projects/brightbook-studio/src/app/api/invoices/%5Bid%5D/pay/route.ts) doivent être extraits dans `src/lib/services/`.
3. **Schémas Zod dupliqués** : `CreateInvoiceSchema` existe en double dans [validators.ts](file:///c:/Projects/brightbook-studio/src/lib/validators.ts) et [invoices/route.ts](file:///c:/Projects/brightbook-studio/src/app/api/invoices/route.ts).
4. **Bug `validation.error` dans [entries/route.ts](file:///c:/Projects/brightbook-studio/src/app/api/accounting/entries/route.ts#L92)** : `validateDoubleEntry()` ne retourne pas de propriété `error` (cause d'erreur TS et message `undefined`).
5. **Numérotation non atomique sous concurrence** : `findFirst({ orderBy: { reference: "desc" } })` dans `invoices/route.ts` et `nextEntryReference()` dans [accounting.ts](file:///c:/Projects/brightbook-studio/src/lib/accounting.ts#L77-L100) provoquent des collisions `P2002` en cas d'appels ERP parallèles.
6. **`paymentMap` incomplet dans [mecef.ts](file:///c:/Projects/brightbook-studio/src/lib/mecef.ts#L437-L443)** : `mobile_money_mtn`, `mobile_money_moov` et `mobile_money_celtiis` manquent et retombent en `ESPECES`.
7. **Configuration e-MECeF globale** : [mecef.ts](file:///c:/Projects/brightbook-studio/src/lib/mecef.ts#L88-L119) lit `process.env` au lieu des credentials DGI propres à chaque `Company`.
8. **FK `User` non-nullables** : `Invoice.created_by`, `JournalEntry.created_by`, `Document.uploaded_by`, `AuditLog.user_id` dans [schema.prisma](file:///c:/Projects/brightbook-studio/prisma/schema.prisma) bloqueraient les écritures machine-à-machine.
9. **`Company.ifu` unique global** : incompatible avec une entreprise fantôme Sandbox portant le même IFU sans clé composite `[ifu, is_sandbox_tenant]`.
10. **Aucun PDF serveur immuable** : besoin d'archiver les PDFs normalisés dans R2 ([storage.ts](file:///c:/Projects/brightbook-studio/src/lib/storage.ts)) et d'exposer `GET /api/v1/invoices/{id}/pdf`.
11. **Rate limit en mémoire** : [rate-limit.ts](file:///c:/Projects/brightbook-studio/src/lib/rate-limit.ts) utilise un `Map` local sans fallback distribué ni header `Retry-After`.
12. **Onglet *Intégrations* statique dans [Parametres.tsx](file:///c:/Projects/brightbook-studio/src/views/Parametres.tsx#L1083-L1185)** : cartes factices à remplacer par des composants réels reliés à l'API.

---

## 3. Architecture Cible

```mermaid
flowchart TB
    subgraph Clients["Clients API"]
        ERP["ERP / Caisse / Site\nBearer clw_live_... ou clw_test_..."]
        SAAS["SaaS Partenaire (OAuth2 exclusif)\nBearer Access Token + X-Ceilow-Company-Id"]
    end

    subgraph Edge["Next.js Middleware (/api/v1/*)"]
        MW["- Bypass session NextAuth\n- Mode maintenance (503 full / read_only)\n- Pas de CORS (sauf health & openapi.json)\n- Injection X-Request-Id"]
    end

    subgraph Gateway["Passerelle API v1 (/src/app/api/v1/*)"]
        AUTH["requireApiAuth(req, scope)\n- Résolution Company réelle ou fantôme Sandbox\n- Vérif hash SHA-256, scopes, IP allowlist, suspension\n- Throttling last_used_at (max 1/min)"]
        RL["Rate Limiter Distribué\n- Redis (fail-open + plafond local)\n- Headers X-RateLimit-* + Retry-After"]
        IDEM["Idempotency Guard Concurrence\n- Lock DB initial status=processing\n- 409 si en cours ou payload différent"]
        OBS["withObservability + ApiCallLog (async batch)"]
    end

    subgraph Services["Couche Services Partagée (/src/lib/services/)"]
        S_INV["InvoiceService + SequenceCounter atomique"]
        S_ACC["AccountingService + FiscalPeriod lock"]
        S_TP["ThirdPartyService"]
        S_PDF["PdfService (renderToBuffer + archive R2 SHA-256)"]
        S_MEC["MecefStateMachine (sync 15s / fallback async)"]
    end

    subgraph Outbox["Persistance, Stockage & Sorties"]
        DB[("PostgreSQL / Prisma\n+ Outbox WebhookDelivery\n+ AuditLog immuable")]
        R2["Cloudflare R2\nPDFs fiscaux immuables"]
        DGI["API DGI e-MECeF"]
        WORKER["Cron Worker (1 min)\n- Dispatch & retry Webhooks (SSRF-safe)\n- Réconciliation e-MECeF unknown/submitted\n- Purge Sandbox (30-60j)"]
    end

    ERP --> MW
    SAAS --> MW
    MW --> AUTH --> RL --> IDEM --> OBS
    OBS --> S_INV & S_ACC & S_TP & S_PDF
    S_INV --> S_MEC --> DGI
    S_PDF --> R2
    S_INV & S_ACC & S_TP --> DB
    DB --> WORKER
```

### Principes d'isolation et de séparation
- `/api/*` : BFF interne de l'application web Ceilow (session NextAuth cookie `HttpOnly`).
- `/api/admin/*` : Back-office Super-Admin (session admin 2FA).
- `/api/v1/*` : **API publique contractuelle** (Bearer API Key ou OAuth2 partenaire, zéro session navigateur, zéro CORS sur les routes authentifiées).

---

## 4. Isolation Sandbox (`Entreprise Fantôme`) & Chiffrement

### 4.1 Fonctionnement de l'Entreprise Fantôme Sandbox
- Chaque `Company` réelle (`is_sandbox_tenant = false`, `parent_company_id = null`) peut posséder **au plus une entreprise fantôme Sandbox** (`is_sandbox_tenant = true`, `parent_company_id = realCompany.id`).
- **Provisioning paresseux** : lors de la création de la première clé `clw_test_*` d'une entreprise, le backend crée automatiquement son clone Sandbox (copie `name`, `ifu`, `tax_regime`, `sector` + exécution de `seedAccountsForCompany` pour son propre plan SYSCOHADA).
- **Routage transparent** :
  - Une clé `clw_test_*` résout automatiquement `actor.companyId = sandboxCompany.id`.
  - Une clé `clw_live_*` (ou la session web par défaut) résout `actor.companyId = realCompany.id`.
  - **Conséquence** : tous les modèles existants (`ThirdParty`, `Account`, `Invoice`, `InvoiceLine`, `InvoicePayment`, `JournalEntry`, `JournalLine`, `VatDeclaration`, `Document`, `MecefLog`) sont **structurellement isolés** par `company_id` sans risque d'oubli d'un filtre `is_sandbox` dans une requête reporting ou TVA.
- **Séparation Dashboard & Billing** :
  - Les requêtes Super-Admin (`/admin/companies`, MRR, statistiques d'inscriptions) et `Subscription` excluent systématiquement `is_sandbox_tenant = true`.
  - Un bouton « Mode Sandbox / Réinitialiser le Sandbox » permet de purger et réinitialiser l'entreprise fantôme à tout moment, complété par une purge automatique des données Sandbox > 45 jours.
- **Distinction visuelle anti-fraude** :
  - Factures Sandbox préfixées `TEST-FAC-...`, code simulé `SIM1-...`, `is_sandbox = true` dans les réponses JSON, et **filigrane diagonal `SIMULATION — SANS VALEUR FISCALE`** incrusté sur chaque page de [InvoicePDF.tsx](file:///c:/Projects/brightbook-studio/src/lib/pdf-templates/InvoicePDF.tsx).

### 4.2 Chiffrement Versionné des Secrets (`src/lib/crypto.ts`)
- **Clés séparées** :
  - `MECEF_ENCRYPTION_KEY` (chiffrement des jetons DGI e-MECeF des entreprises).
  - `WEBHOOK_ENCRYPTION_KEY` (chiffrement des secrets HMAC des webhooks).
  - Strictement distinctes de `ADMIN_AUTH_SECRET` (utilisé pour le TOTP admin dans [totp.ts](file:///c:/Projects/brightbook-studio/src/lib/admin/totp.ts)).
- **Format versionné avec AAD** : `v1:<iv_hex>:<auth_tag_hex>:<ciphertext_hex>`, en passant `company_id` comme **AAD (Additional Authenticated Data)** AES-256-GCM afin qu'un secret chiffré ne puisse jamais être déplacé vers une autre entreprise en base, tout en permettant la rotation de clé (`v2:...`).

---

## 5. Modélisation Prisma Complète (`prisma/schema.prisma`)

### 5.1 Nouveaux enums et modèles

```prisma
enum ApiEnvironment {
  test
  live
}

enum IdempotencyStatus {
  processing
  completed
  failed
}

enum MecefLifecycleState {
  not_required
  draft
  submitting
  submitted        // mecef_uid persisté après POST /invoice, PUT /confirm en attente
  confirmed        // Code MECeF/DGI + QR code reçus
  failed           // Rejet fonctionnel ou erreur définitive DGI
  unknown          // Timeout / coupure réseau à réconcilier via GET /invoice/{uid}
}

model ApiKey {
  id                 String         @id @default(cuid())
  company_id         String         // Pointe toujours vers la Company réelle (propriétaire)
  target_company_id  String         // Pointe vers sandboxCompany.id si test, realCompany.id si live
  created_by_user_id String?
  name               String
  prefix             String         // Ex: "clw_live_9f3a8b1c"
  key_hash           String         @unique // SHA-256 du secret complet
  environment        ApiEnvironment @default(test)
  preset             String?        // erp_full | pos | invoicing_only | read_only | custom
  scopes             String[]
  ip_allowlist       String[]       @default([])
  rate_limit_rpm     Int            @default(120)
  last_used_at       DateTime?
  expires_at         DateTime?
  revoked_at         DateTime?
  created_at         DateTime       @default(now())
  updated_at         DateTime       @updatedAt

  company            Company        @relation("RealCompanyApiKeys", fields: [company_id], references: [id], onDelete: Cascade)
  target_company     Company        @relation("TargetCompanyApiKeys", fields: [target_company_id], references: [id], onDelete: Cascade)
  created_by_user    User?          @relation(fields: [created_by_user_id], references: [id], onDelete: SetNull)

  @@index([company_id, revoked_at])
  @@index([target_company_id])
  @@index([prefix])
}

model SequenceCounter {
  id            String   @id @default(cuid())
  company_id    String
  prefix        String   // Ex: "FAC", "DEV", "AVO", "VTE", "PAY", "OD"
  year          Int
  current_value Int      @default(0)
  updated_at    DateTime @updatedAt

  company       Company  @relation(fields: [company_id], references: [id], onDelete: Cascade)

  @@unique([company_id, prefix, year])
}

model FiscalPeriod {
  id           String    @id @default(cuid())
  company_id   String
  year         Int
  month        Int       // 1..12 (ou 0 pour clôture annuelle complète)
  is_closed    Boolean   @default(false)
  closed_at    DateTime?
  closed_by_id String?
  created_at   DateTime  @default(now())

  company      Company   @relation(fields: [company_id], references: [id], onDelete: Cascade)

  @@unique([company_id, year, month])
  @@index([company_id, is_closed])
}

model PartnerApp {
  id                 String   @id @default(cuid())
  name               String
  slug               String   @unique
  owner_email        String
  client_id          String   @unique
  client_secret_hash String
  redirect_uris      String[] @default([])
  default_scopes     String[] @default([])
  is_active          Boolean  @default(true)
  is_verified        Boolean  @default(false)
  created_at         DateTime @default(now())
  updated_at         DateTime @updatedAt

  company_links      PartnerCompanyLink[]
  access_tokens      PartnerAccessToken[]
}

model PartnerCompanyLink {
  id             String         @id @default(cuid())
  partner_app_id String
  company_id     String
  scopes         String[]
  environment    ApiEnvironment @default(live)
  status         String         @default("active") // active | revoked
  granted_by_id  String?
  created_at     DateTime       @default(now())
  revoked_at     DateTime?

  partner_app    PartnerApp     @relation(fields: [partner_app_id], references: [id], onDelete: Cascade)
  company        Company        @relation(fields: [company_id], references: [id], onDelete: Cascade)

  @@unique([partner_app_id, company_id])
  @@index([company_id, status])
}

model PartnerAccessToken {
  id             String     @id @default(cuid())
  partner_app_id String
  company_id     String
  token_hash     String     @unique
  refresh_hash   String?    @unique
  scopes         String[]
  environment    ApiEnvironment @default(live)
  expires_at     DateTime
  revoked_at     DateTime?
  created_at     DateTime   @default(now())

  partner_app    PartnerApp @relation(fields: [partner_app_id], references: [id], onDelete: Cascade)
  company        Company    @relation(fields: [company_id], references: [id], onDelete: Cascade)

  @@index([company_id])
  @@index([expires_at])
}

model IdempotencyRecord {
  id              String            @id @default(cuid())
  company_id      String
  actor_key       String
  idempotency_key String
  method          String
  path            String
  request_hash    String
  status          IdempotencyStatus @default(processing)
  status_code     Int?
  response_body   Json?
  expires_at      DateTime
  created_at      DateTime          @default(now())
  updated_at      DateTime          @updatedAt

  company         Company           @relation(fields: [company_id], references: [id], onDelete: Cascade)

  @@unique([company_id, actor_key, idempotency_key, method, path])
  @@index([expires_at])
}

model WebhookEndpoint {
  id               String         @id @default(cuid())
  company_id       String         // Pointe vers realCompany ou sandboxCompany selon environment
  environment      ApiEnvironment @default(live)
  url              String
  secret_encrypted String         // Versionné v1: avec company_id comme AAD
  events           String[]
  is_active        Boolean        @default(true)
  description      String?
  created_at       DateTime       @default(now())
  updated_at       DateTime       @updatedAt

  company          Company           @relation(fields: [company_id], references: [id], onDelete: Cascade)
  deliveries       WebhookDelivery[]

  @@index([company_id, environment, is_active])
}

model WebhookDelivery {
  id            String          @id @default(cuid())
  endpoint_id   String
  company_id    String
  event         String
  payload       Json
  http_status   Int?
  response_body String?         @db.Text
  attempts      Int             @default(0)
  status        String          @default("pending") // pending | delivered | failed | dead_letter
  next_retry_at DateTime?
  delivered_at  DateTime?
  last_error    String?
  created_at    DateTime        @default(now())

  endpoint      WebhookEndpoint @relation(fields: [endpoint_id], references: [id], onDelete: Cascade)

  @@index([status, next_retry_at])
  @@index([company_id, created_at])
}

model ApiCallLog {
  id             String         @id @default(cuid())
  company_id     String
  api_key_id     String?
  partner_app_id String?
  environment    ApiEnvironment
  method         String
  route          String
  status_code    Int
  duration_ms    Int
  ip_address     String?
  request_id     String
  error_code     String?
  created_at     DateTime       @default(now())

  @@index([company_id, created_at])
  @@index([api_key_id, created_at])
  @@index([created_at])
}
```

### 5.2 Modifications des modèles existants dans [schema.prisma](file:///c:/Projects/brightbook-studio/prisma/schema.prisma)

1. **`JournalType`** : ajouter `od` (Opérations Diverses) en plus de `purchases`, `sales`, `bank`, `cash`, `payroll`.
2. **`Company`** :
   - Remplacer `ifu String @unique` par `@@unique([ifu, is_sandbox_tenant])`.
   - Ajouter : `is_sandbox_tenant Boolean @default(false)`, `parent_company_id String? @unique`, relation self `parent_company` / `sandbox_company`.
   - Ajouter : `mecef_token_encrypted String?`, `mecef_token_last4 String?`, `mecef_verified_at DateTime?`, `mecef_mode_override String?`, `api_plan String @default("launch_free")`.
   - Ajouter relations vers `ApiKey`, `SequenceCounter`, `FiscalPeriod`, `WebhookEndpoint`, `PartnerCompanyLink`, `PartnerAccessToken`, `IdempotencyRecord`.
3. **`ThirdParty`** :
   - Ajouter `external_ref String?` + `@@unique([company_id, external_ref])`.
4. **`Invoice`** :
   - Ajouter `source_quote_id String?` (traçabilité proforma → facture), `reference_invoice_id String?` (lien obligatoire vers la facture d'origine pour un avoir `credit_note`), `external_ref String?` (`@@unique([company_id, external_ref])`).
   - Ajouter `mecef_state MecefLifecycleState @default(draft)` (en parallèle ou évolution propre de `mecef_status` pour couvrir `submitting`, `submitted`, `unknown`).
   - Ajouter `pdf_storage_key String?`, `pdf_sha256 String?`, `pdf_generated_at DateTime?` (immuabilité fiscale dans R2).
   - Ajouter `api_key_id String?`, `partner_app_id String?`, et rendre `created_by String?` (`User?`).
5. **`JournalEntry` & `Document`** :
   - Ajouter `api_key_id String?`, `partner_app_id String?`, et rendre `created_by` / `uploaded_by` nullable (`String?`).
6. **`AuditLog`** :
   - Ajouter `actor_type String @default("user")`, `api_key_id String?`, `partner_app_id String?`, et rendre `user_id String?` (`User?`).

---

## 6. Machine d'État e-MECeF, Concurrence & Immuabilité

### 6.1 Machine d'état e-MECeF (Résilience aux coupures DGI)

```mermaid
stateDiagram-v2
    [*] --> draft: Création facture
    draft --> submitting: Début appel DGI
    submitting --> submitted: POST /invoice OK (mecef_uid sauvegardé immédiatement)
    submitting --> unknown: Timeout / coupure réseau avant réception UID
    submitted --> confirmed: PUT /confirm OK (code + QR sauvegardés + PDF R2 archivé)
    submitted --> unknown: Timeout / coupure réseau sur PUT /confirm
    submitted --> failed: Rejet DGI définitif (4xx métier)
    unknown --> confirmed: Cron / retry-mecef vérifie GET /invoice/{uid} ou confirme
    unknown --> failed: Réconciliation confirme échec ou expiration
    failed --> submitting: Nouvelle tentative corrigée
```

- **Règle d'or anti-doublon DGI** : si `invoice.mecef_uid` est déjà présent en base (`submitted` ou `unknown`), `retryInvoiceMecef` appelle d'abord `GET /invoice/{uid}` puis `PUT /confirm` **sans jamais rappeler `POST /invoice`**.
- **Mode synchrone par défaut (15s)** :
  - Si la séquence complète réussit sous 15s → réponse `201 Created` (ou `200 OK`) avec `mecef.state = "confirmed"`, `dgi_code`, `qr_code`, et lancement immédiat de l'archivage PDF R2 + webhook `invoice.normalized`.
  - Si la DGI expire (> 15s) → la facture reste persistée en `submitted` ou `unknown`, la requête répond `202 Accepted` (ou `201` avec `mecef.state = "submitted"` et `polling_url`), le worker cron de reprise finalise en arrière-plan et émet le webhook `invoice.normalized` ou `invoice.mecef_failed`.
  - Si le client envoie `normalization_mode: "async"`, le handler répond immédiatement `202 Accepted` sans bloquer la caisse POS.

### 6.2 Idempotence concurrentielle (`IdempotencyGuard`)
1. Extraction de `Idempotency-Key` (obligatoire sur `POST /invoices`, `/convert`, `/validate`, `/payments`, `/accounting/entries`).
2. Calcul `request_hash = sha256(canonicalJson(body))`.
3. `INSERT INTO IdempotencyRecord (..., status = 'processing', expires_at = now() + 24h)`.
4. Si violation d'unicité `P2002` :
   - Lecture de la ligne existante :
   - Si `existing.request_hash !== request_hash` → `409 Conflict` (`IDEMPOTENCY_CONFLICT`).
   - Si `existing.status === "processing"` → `409 Conflict` (`IDEMPOTENCY_IN_PROGRESS`) + header `Retry-After: 2`.
   - Si `existing.status === "completed"` → retour exact de `existing.status_code` et `existing.response_body` avec header `X-Idempotency-Replayed: true`.
   - Si `existing.status === "failed"` → autoriser la réacquisition atomique du verrou pour retry.
5. À la fin du handler : mise à jour atomique en `completed` (réponse sérialisée) ou `failed` si erreur 5xx imprévue.

### 6.3 Numérotation Séquentielle Atomique
Remplacement de `findFirst` par une fonction `nextSequenceNumber(tx, companyId, prefix, year)` exécutant une requête atomique PostgreSQL :
```sql
INSERT INTO "SequenceCounter" ("id", "company_id", "prefix", "year", "current_value", "updated_at")
VALUES ($1, $2, $3, $4, 1, NOW())
ON CONFLICT ("company_id", "prefix", "year")
DO UPDATE SET "current_value" = "SequenceCounter"."current_value" + 1, "updated_at" = NOW()
RETURNING "current_value";
```
Garantit **zéro collision** même avec 50 requêtes ERP simultanées.

### 6.4 Immuabilité des PDFs Fiscaux
- Dès qu'une facture (en `live` comme en `test`) atteint `mecef_state === "confirmed"`, `PdfService` génère le PDF via `renderToBuffer(<InvoicePDF ... />)` et l'upload dans Cloudflare R2 (`invoices/{company_id}/{invoice.id}.pdf`) via [storage.ts](file:///c:/Projects/brightbook-studio/src/lib/storage.ts), en enregistrant `pdf_storage_key` et `pdf_sha256`.
- Les appels suivants à `GET /api/v1/invoices/{id}/pdf` renvoient directement le buffer archivé dans R2 (`Content-Type: application/pdf`, `ETag: "<pdf_sha256>"`, `Cache-Control: private, max-age=3600`).
- Les brouillons et proformas (`quote`) sont générés à la volée avec mention « PROFORMA / BROUILLON ».

---

## 7. Contrat API Public `/api/v1/*`

### 7.1 Règles transversales
- **Versionnage** : `/api/v1` pour l'URL (changements cassants uniquement). Pas de double versionnage concurrent.
- **Montants & Précision** :
  - Tous les montants monétaires retournés et attendus sont exprimés en **FCFA (XOF)** sans décimales pour les totaux (`subtotal_ht`, `vat_amount`, `total_ttc`, `aib_amount` en **entiers**), et chaînes décimales/nombres validés à précision bornée (`Decimal(15,4)`) pour `quantity` et `unit_price`. Devise explicite `"currency": "XOF"`.
- **Corps d'erreur unifié** :
  ```json
  {
    "success": false,
    "data": null,
    "error": "Message explicite en français (quoi, pourquoi, comment corriger)",
    "error_code": "INVOICE_CREDIT_LIMIT_EXCEEDED",
    "request_id": "req_01J...",
    "errors": [{ "field": "lines.0.quantity", "message": "La quantité doit être positive" }]
  }
  ```
- **Protection IDOR systématique** : toute lecture/mutation par `{id}` filtre sur `{ id, company_id: ctx.companyId }`. Si absent, retourne **`404 Ressource introuvable`** (jamais `403`, pour ne pas révéler l'existence d'un ID tiers).
- **Pagination** :
  - Standard page/limit sur les listes modérées (`third-parties`, `invoices`).
  - **Pagination par curseur** (`cursor`, `limit`, `next_cursor`, `has_more`) sur les flux volumineux (`accounting/entries`, `third-parties/{id}/ledger`, `api-logs`, `webhooks/{id}/deliveries`).

### 7.2 Presets de Scopes (anti-surprivilège)
Dans l'UI de création de clé API, 4 presets simplifiés (plus mode avancé `custom`) :
1. **`pos`** *(Caisse / Boulangerie comptoir)* : `company:read`, `third_parties:read`, `third_parties:write`, `invoices:read`, `invoices:write`, `invoices:validate`, `webhooks:read`.
2. **`erp_full`** *(ERP complet type Kilimandjaro / Odoo)* : preset `pos` + `accounts:read`, `accounts:write`, `accounting:read`, `accounting:write`, `accounting:validate`, `reporting:read`, `webhooks:write`.
3. **`invoicing_only`** *(Facturation sans comptabilité directe)* : `company:read`, `third_parties:read`, `third_parties:write`, `invoices:read`, `invoices:write`, `invoices:validate`.
4. **`read_only`** *(BI / Reporting / Export)* : `company:read`, `third_parties:read`, `invoices:read`, `accounts:read`, `accounting:read`, `reporting:read`.

*Note de sécurité : aucun scope ne permet de modifier les credentials e-MECeF DGI de production. `PUT /company/mecef` n'existe pas sur `/api/v1` et reste exclusivement accessible via la session web authentifiée.*

### 7.3 Catalogue Complet des Endpoints `/api/v1/*`

#### A. Système & Entreprise
- `GET /api/v1/health` *(Public, CORS autorisé)* — État API, version, connectivité DB.
- `GET /api/v1/openapi.json` *(Public, CORS autorisé)* — Spécification OpenAPI 3.1 générée depuis Zod.
- `GET /api/v1/company` (`company:read`) — Profil entreprise (`id`, `name`, `ifu`, `rccm`, `tax_regime`, `sector`, `is_sandbox`, `mecef_configured`, `mecef_nim`, `mecef_verified_at`).
- `POST /api/v1/company/mecef/test` (`company:mecef_test` — scope non inclus dans les presets par défaut, rate-limité) — Vérifie le statut DGI et rafraîchit le NIM.

#### B. Tiers (Clients & Fournisseurs)
- `GET /api/v1/third-parties` (`third_parties:read`) — Liste filtrable (`type`, `ifu`, `external_ref`, `search`).
- `POST /api/v1/third-parties` (`third_parties:write`) — Création (ou upsert si `external_ref` fourni).
- `POST /api/v1/third-parties/batch` (`third_parties:write`) — Import initial par lot (max 100 tiers/requête).
- `GET /api/v1/third-parties/{id}` (`third_parties:read`)
- `PATCH /api/v1/third-parties/{id}` (`third_parties:write`)
- `GET /api/v1/third-parties/{id}/ledger` (`third_parties:read`, pagination par curseur) — Solde et grand livre auxiliaire.

#### C. Facturation, Proformas, Avoirs & e-MECeF DGI
- `GET /api/v1/invoices` (`invoices:read`) — Filtres `type`, `status`, `mecef_state`, `client_id`, `external_ref`, `from`, `to`.
- `POST /api/v1/invoices` (`invoices:write`, + `invoices:validate` si `auto_normalize: true`) :
  - Supporte `type: "invoice" | "quote" | "credit_note"`.
  - Pour `credit_note` : `reference_invoice_id` obligatoire + contrôle serveur que `somme(avoirs existants + nouvel avoir) <= total_ttc(facture d'origine)` + récupération automatique de `mecef_original_ref` (code MECeF/DGI 24 caractères).
  - Supporte `client_id` ou objet `client` inline (résolution/création automatique par `external_ref` ou `ifu`).
  - Supporte `normalization_mode: "sync" | "async"`.
- `GET /api/v1/invoices/{id}` (`invoices:read`) — Détail complet + objet `mecef` (`state`, `dgi_code`, `nim`, `uid`, `counters`, `datetime`, `qr_code_data_url`, `verification_url`, `is_sandbox`).
- `PATCH /api/v1/invoices/{id}` (`invoices:write`) — Modification autorisée **uniquement** si `status === "draft"` et `mecef_state === "draft"`.
- `DELETE /api/v1/invoices/{id}` (`invoices:write`) — Suppression autorisée **uniquement** si brouillon non soumis à la DGI.
- `POST /api/v1/invoices/{id}/convert` (`invoices:write`, + `invoices:validate` si `auto_normalize: true`) — Convertit une proforma (`quote`) en facture définitive (`source_quote_id`).
- `POST /api/v1/invoices/{id}/validate` (`invoices:validate`) — Fige la facture, valide l'écriture et exécute la normalisation e-MECeF.
- `POST /api/v1/invoices/{id}/retry-mecef` (`invoices:validate`) — Reprend/réconcilie une facture bloquée en `submitted`, `unknown` ou `failed`.
- `GET /api/v1/invoices/{id}/mecef-logs` (`invoices:read`) — Historique des tentatives e-MECeF pour diagnostic ERP.
- `GET /api/v1/invoices/{id}/payments` (`invoices:read`) — Liste des règlements de la facture et solde restant dû.
- `POST /api/v1/invoices/{id}/payments` (`invoices:write`) — Enregistre un paiement et génère l'écriture de trésorerie.
- `GET /api/v1/invoices/{id}/pdf` (`invoices:read`) — PDF binaire (`application/pdf`), immuable depuis R2 si normalisé, ou généré avec filigrane `SIMULATION` en Sandbox.
- `GET /api/v1/invoices/{id}/qrcode` (`invoices:read`) — QR code (`data_url` PNG, SVG, `verification_url`, `dgi_code`, `nim`, `counters`) pour impression thermique POS 80 mm.

#### D. Moteur Comptable SYSCOHADA & Fiscalité (Phase 2b / 3)
- `GET /api/v1/accounts` (`accounts:read`), `POST /api/v1/accounts` (`accounts:write`), `POST /api/v1/accounts/batch` (`accounts:write`).
- `GET /api/v1/accounts/{code}/balance` (`accounts:read`).
- `GET /api/v1/accounting/entries` (`accounting:read`, pagination par curseur).
- `POST /api/v1/accounting/entries` (`accounting:write`) — Refuse toute écriture si la date tombe dans une `FiscalPeriod` clôturée (`422 FISCAL_PERIOD_CLOSED`) ; supporte le journal `od`.
- `GET /api/v1/accounting/entries/{id}` (`accounting:read`), `POST /api/v1/accounting/entries/{id}/validate` (`accounting:validate`), `POST /api/v1/accounting/entries/{id}/reverse` (`accounting:validate`).
- `GET /api/v1/vat/preview` (`reporting:read`), `GET /api/v1/reporting/balance-sheet` (`reporting:read`), `GET /api/v1/reporting/profit-loss` (`reporting:read`).

#### E. Webhooks & Partenaires SaaS
- `GET /api/v1/webhooks` (`webhooks:read`), `POST /api/v1/webhooks` (`webhooks:write`), `DELETE /api/v1/webhooks/{id}` (`webhooks:write`), `POST /api/v1/webhooks/{id}/test` (`webhooks:write`), `GET /api/v1/webhooks/{id}/deliveries` (`webhooks:read`, curseur).
- **Phase 4 (OAuth 2.0 exclusif pour Partenaires SaaS)** : `GET /oauth/authorize`, `POST /api/v1/oauth/token`, `POST /api/v1/partner/companies` (partenaire vérifié uniquement).

---

## 8. Sécurité, Webhooks SSRF-Safe & Rate Limiting

### 8.1 Webhooks Transactionnels & Anti-SSRF
1. **Pattern Outbox transactionnel** : chaque événement (`invoice.normalized`, `invoice.mecef_failed`, `invoice.paid`, `invoice.converted`, `accounting_entry.validated`) insère sa ligne `WebhookDelivery` (`status: "pending"`) **dans la même `prisma.$transaction`** que le changement d'état métier.
2. **Protection SSRF stricte** (à la création du webhook **et** à chaque tentative d'envoi) :
   - HTTPS obligatoire en production (`http://` refusé sauf environnement de dev local).
   - Résolution DNS préalable via `dns.lookup(..., { all: true })` avec rejet immédiat de toute IP loopback (`127.0.0.0/8`, `::1`), privée (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `fc00::/7`), link-local / métadonnées cloud (`169.254.0.0/16`, `fe80::/10`).
   - Socket connecté directement sur l'IP validée (anti DNS-rebinding), timeout court (5 secondes), `redirect: "error"` (zéro redirection suivie).
3. **Signature & Backoff** :
   - Header `X-Ceilow-Signature: t=<unix_ts>,v1=<hmac_sha256>`.
   - Retries automatiques via le cron 1 min du VPS/Coolify/Railway (`1m`, `5m`, `30m`, `2h`, `12h`), puis statut `dead_letter` relançable manuellement.

### 8.2 Rate Limiting & Résilience Pics POS
- **Profils adaptés aux pics caisse/boulangerie** :
  - Clé `test` : `120 req/min` (plafond anti-boucle : `500` factures Sandbox / jour).
  - Clé `live` : `240 req/min` en lecture/écriture générale ; file de concurrence bornée (ex. max 10 appels DGI simultanés par entreprise + file d'attente douce) sur la normalisation plutôt qu'un rejet `429` brutal à 30 req/min lors d'un coup de feu en boulangerie.
- **Stratégie Redis** :
  - Store principal Redis (fenêtre glissante) + **politique `fail-open` avec limiteur local de secours** si Redis tombe, afin de ne jamais bloquer la facturation caisse des clients.
  - Headers `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` et `Retry-After` en `429`.

### 8.3 Politique CORS, Logs & Conservation OHADA
- **CORS** : aucun header `Access-Control-Allow-Origin` sur les routes authentifiées `/api/v1/*` (empêche l'appel depuis un frontend navigateur avec fuite de clé secrète). CORS autorisé uniquement sur `GET /api/v1/health` et `GET /api/v1/openapi.json`.
- **Throttling `ApiKey.last_used_at`** : mise à jour asynchrone au plus 1 fois par minute par clé.
- **Journalisation `ApiCallLog`** : insertion asynchrone par lots (non-bloquante, comme `src/lib/observability/logger.ts`), rétention automatique **90 jours** (distincte d'`AuditLog`).
- **Gouvernance & Conservation OHADA / DGI / APDP Bénin** *(pré-requis avant ouverture publique `live` généralisée)* :
  - Validation formelle des conditions DGI SFE sur le mandat/stockage de jetons e-MECeF pour le compte d'entreprises tierces.
  - Rédaction des **CGU API** et de l'**avenant de sous-traitance données personnelles (APDP Bénin)** pour les partenaires SaaS.
  - Politique d'archivage **10 ans immuable** (factures, PDFs R2, écritures validées, `MecefLog`, `AuditLog`) vs **purge automatique 45 jours** sur les entreprises fantômes Sandbox.

---

## 9. Interfaces Utilisateur & Portail Développeurs

Respect strict de la **Constitution Ceilow** (tokens sémantiques purs de `globals.css`, Inter + `tabular-nums`, zéro emoji, zéro glassmorphisme, icônes Lucide React, recherche préalable via MCP `21st`, mobile/tablette/desktop vérifiés).

1. **Configuration e-MECeF Entreprise (Dashboard Web uniquement — `/parametres?tab=mecef`)** :
   - Extension sécurisée de `MecefDiagnostic` : saisie du jeton e-MECeF DGI avec reconfirmation de session/mot de passe, masquage immédiat (`****1234`), bouton « Tester et synchroniser avec la DGI » qui interroge `/info/status` et renseigne automatiquement `mecef_nim_configured` et `mecef_verified_at`.
2. **Onglet « Intégrations & API » (`/parametres?tab=integrations`)** :
   - Remplacement des cartes mockées de [Parametres.tsx](file:///c:/Projects/brightbook-studio/src/views/Parametres.tsx) par des composants réels (`src/components/features/api/`):
     - **Clés API** : création (`Sandbox` vs `Live`, choix d'un preset ou scopes personnalisés, `ip_allowlist`), affichage unique du secret avec copie, révocation via `ConfirmDialog`. Blocage clair si on tente de créer une clé `live` sans `mecef_verified_at` ou IFU valide.
     - **Webhooks** : ajout URL HTTPS, sélection d'événements par environnement, bouton « Envoyer un ping test », tableau dépliable des livraisons et relance des `dead_letter`.
     - **Journaux API & Santé Sandbox** : tableau repliable (cartes empilées sous `lg`) des appels `ApiCallLog` + bouton « Réinitialiser mon environnement Sandbox ».
3. **Bootstrap Opérationnel Pilote (sans attendre toute l'UI)** :
   - Script CLI sécurisé `scripts/create-api-key.ts` + action Super-Admin dans `/admin/companies/[id]` permettant de générer les premières clés Sandbox/Live pour **Kilimandjaro** dès la fin de la Phase 2a.
4. **Portail Documentation `/developers`** :
   - Documentation interactive alimentée par `GET /api/v1/openapi.json` (généré depuis Zod).
   - Guide *Démarrer en 5 minutes* (Tiers → Proforma → Conversion → Facture normalisée → PDF & QR Code).
   - Exemples vérifiés sans secrets réels en **cURL, PHP (Laravel), Python (Odoo/Django), Node.js**.
   - Guide vérification HMAC-SHA256 des webhooks et gestion `Idempotency-Key`.

---

## 10. Plan d'Exécution Détaillé en 6 Phases

### Phase 0 — Caractérisation, Assainissement & Services Partagés
1. Écrire des **tests de caractérisation** sur le comportement actuel des routes `/api/invoices`, `/api/invoices/[id]/convert`, `/api/invoices/[id]/pay`, `/api/accounting/entries`, `/api/third-parties`.
2. Corriger les dettes identifiées : `CreateInvoiceSchema` unifié dans [validators.ts](file:///c:/Projects/brightbook-studio/src/lib/validators.ts), bug `validation.error` dans [entries/route.ts](file:///c:/Projects/brightbook-studio/src/app/api/accounting/entries/route.ts#L92), `paymentMap` Mobile Money dans [mecef.ts](file:///c:/Projects/brightbook-studio/src/lib/mecef.ts).
3. Extraire `ThirdPartyService`, `InvoiceService`, `AccountingService`, `PdfService` (avec filigrane `SIMULATION — SANS VALEUR FISCALE` dans [InvoicePDF.tsx](file:///c:/Projects/brightbook-studio/src/lib/pdf-templates/InvoicePDF.tsx) et archivage R2 via [storage.ts](file:///c:/Projects/brightbook-studio/src/lib/storage.ts)).
4. Rebrancher les routes internes `/api/*` sur ces services et valider 100 % des tests de caractérisation.

### Phase 1 — Base de Données, Entreprise Fantôme Sandbox, Chiffrement & Machine d'État e-MECeF
1. Mettre à jour [schema.prisma](file:///c:/Projects/brightbook-studio/prisma/schema.prisma) (nouveaux modèles + `SequenceCounter` + `FiscalPeriod` + `JournalType.od` + `is_sandbox_tenant` + `@@unique([ifu, is_sandbox_tenant])` + relations complètes).
2. Appliquer la migration SQL nommée et adapter les requêtes admin/auth pour exclure `is_sandbox_tenant = true` des vues SaaS réelles.
3. Implémenter `src/lib/crypto.ts` (AES-256-GCM versionné `v1:` avec `company_id` en AAD et clés séparées).
4. Implémenter `SandboxProvisioner` (création paresseuse + reset de l'entreprise fantôme) et `MecefStateMachine` (états `submitting` / `submitted` / `confirmed` / `failed` / `unknown`, timeout 15s + reprise `GET /invoice/{uid}`, extraction auto du NIM depuis `/info/status`).
5. Mettre à jour l'onglet e-MECeF de [Parametres.tsx](file:///c:/Projects/brightbook-studio/src/views/Parametres.tsx) (saisie sécurisée jeton DGI + test connexion + synchronisation auto du NIM).

### Phase 2a — MVP Passerelle `/api/v1` (Prêt pour pilote Kilimandjaro)
1. Mettre à jour [middleware.ts](file:///c:/Projects/brightbook-studio/src/middleware.ts) (branche `/api/v1/*`, maintenance, sans CORS sur endpoints privés, `X-Request-Id`).
2. Implémenter `requireApiAuth` (hash SHA-256, `target_company_id`, scopes, `ip_allowlist`, suspension, throttling `last_used_at`), `IdempotencyGuard` (verrou concurrent `processing` → `409`), rate limiter distribué (`fail-open` + `Retry-After`) et `ApiCallLog` asynchrone.
3. Livrer les endpoints MVP :
   - `/api/v1/health`, `/api/v1/company`, `/api/v1/company/mecef/test`
   - `/api/v1/third-parties/*` (+ `/batch`, `/ledger`)
   - `/api/v1/invoices/*` (`GET`, `POST` avec `auto_normalize` sync/async et `credit_note` contrôlé, `PATCH`/`DELETE` brouillon, `convert`, `validate`, `retry-mecef`, `mecef-logs`, `payments`, `pdf` R2 immuable, `qrcode`).
4. Livrer le script `scripts/create-api-key.ts` et le panneau minimal dans `/admin/companies/[id]` pour générer les clés pilotes Kilimandjaro immédiatement.

### Phase 2b — Moteur Comptable Public & Interface Complète Paramètres API
1. Livrer les endpoints `/api/v1/accounts/*`, `/api/v1/accounting/entries/*` (avec garde `FiscalPeriod` et journal `od`), `/api/v1/vat/preview`, `/api/v1/reporting/*`.
2. Remplacer l'onglet *Intégrations* de [Parametres.tsx](file:///c:/Projects/brightbook-studio/src/views/Parametres.tsx) par la gestion complète des clés API (presets de scopes + mode custom), des journaux API et de la réinitialisation Sandbox.

### Phase 3 — Webhooks Sortants SSRF-Safe, Cron Worker & Portail Développeurs
1. Implémenter `Outbox` transactionnel `WebhookDelivery`, garde SSRF DNS-safe, signature `X-Ceilow-Signature`, et worker cron 1 min (dispatch webhooks + réconciliation factures DGI `unknown`/`submitted` + purge Sandbox > 45j + rétention `ApiCallLog` 90j).
2. Livrer les endpoints `/api/v1/webhooks/*` et l'UI Webhooks dans Paramètres.
3. Générer `/api/v1/openapi.json` depuis Zod et livrer le portail `/developers`.

### Phase 4 — Mode Partenaire SaaS Connect (OAuth 2.0) & Conformité Finale
1. Implémenter `PartnerApp`, `PartnerCompanyLink`, `PartnerAccessToken` et flux OAuth 2.0 complet (pas de clé statique `clw_part_`).
2. Finaliser le volet juridique (validation DGI SFE, CGU API, DPA APDP Bénin) avant ouverture publique généralisée du mode Partenaire.
3. Ajouter la gestion des `PartnerApp` et la supervision API globale dans `/admin`.

---

## 11. Stratégie de Tests & Critères d'Acceptation

1. **Tests de caractérisation & non-régression** : toutes les routes web existantes (`/api/invoices/*`, `/api/accounting/*`, `/api/third-parties/*`) conservent 100 % de leur comportement après extraction dans `src/lib/services/`.
2. **Tests de concurrence (charge parallèle)** :
   - 20 requêtes simultanées avec la même `Idempotency-Key` → 1 seule exécution, 1 seul `mecef_uid`, les autres reçoivent `409 Retry-After` puis le replay exact.
   - 20 créations simultanées de factures/écritures → numéros `SequenceCounter` strictement croissants sans aucune collision `P2002`.
3. **Tests d'injection de pannes DGI** :
   - Coupure entre `POST /invoice` et `PUT /confirm` → état `submitted` avec `mecef_uid` sauvé, reprise `retry-mecef` ne crée pas de seconde facture DGI.
   - Timeout complet → bascule `unknown` + réconciliation cron + émission webhook.
   - Avoirs cumulatifs dépassant la facture originale → rejet `422`.
4. **Tests systématiques d'isolation & anti-IDOR** :
   - Matrice générée sur chaque endpoint `/api/v1/*` : accès à un `{id}` d'une autre entreprise ou de l'autre environnement (Sandbox ↔ Live) retourne toujours `404`.
   - Clé `test` ne touche jamais les données réelles ni l'URL DGI Production ; PDF Sandbox contient toujours le filigrane `SIMULATION`.
5. **Tests de sécurité & contrat** :
   - SSRF webhooks (tentative sur `127.0.0.1`, `10.0.0.1`, `169.254.169.254`, HTTP non chiffré → rejet).
   - Validation de contrat OpenAPI (requêtes/réponses conformes aux schémas).
   - Audit de non-fuite : aucun secret (`mecef_token`, `key_hash`, `secret_encrypted`) n'apparaît dans les réponses API, logs (`ApiCallLog`, `AppLog`, `MecefLog`), messages d'erreur ou exemples OpenAPI.
6. **Contrôles de livraison obligatoires** : `npx tsc --noEmit`, `pnpm build`, suite tests unitaires + admin + `src/test/api-v1/`, et mise à jour continue de [PROJECT_MEMORY.md](file:///c:/Projects/brightbook-studio/PROJECT_MEMORY.md).
