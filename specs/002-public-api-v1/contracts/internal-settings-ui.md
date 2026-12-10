# Contrat des Interfaces Web Internes & Ergonomie : Paramètres API, e-MECeF et Portail Développeurs

**Branche** : `002-public-api-v1` | **Date** : 2026-12-10 | **Spec** : [spec.md](file:///e:/Comptia/specs/002-public-api-v1/spec.md)

---

## 1. Contrôle d'Accès RBAC Strict (Clarification Q3)

- L'accès aux sections API / e-MECeF / Webhooks / Sandbox Reset / Partenaires SaaS (routes BFF `/api/settings/*` et onglets UI `/parametres?tab=mecef` et `/parametres?tab=integrations`) est **strictement réservé aux rôles `owner` (Dirigeant) et `admin` (Administrateur)** de l'entreprise.
- Tout autre rôle (`accountant`, `cashier`, `hr`, `expert`, `viewer`) reçoit `403 Accès refusé` côté API interne et ne voit pas ces contrôles d'action en écriture dans l'interface.
- En v1 (Clarification Q1), le tableau de bord web reste exclusivement dédié aux données réelles de production (aucun basculeur global « Mode Sandbox » dans l'application).

---

## 2. Contrats BFF Internes (`/api/*`, Session NextAuth `HttpOnly`)

Format uniforme imposé par la Constitution Ceilow : `{ success: boolean, data: T | null, error: string | null }`.

### 2.1 Configuration e-MECeF Entreprise
- `GET /api/settings/mecef` : Retourne `{ configured, last4, nim, verified_at, mode_override, ifu_valid }` (jamais le jeton brut).
- `PUT /api/settings/mecef` : Reçoit `{ token, current_password }`. Vérifie le mot de passe de l'utilisateur connecté (`owner` ou `admin`), chiffre le jeton avec `MECEF_ENCRYPTION_KEY` (`v1:` + AAD `company_id`), enregistre `mecef_token_last4`, écrit `AuditLog`, puis masque immédiatement le champ.
- `POST /api/settings/mecef/test` : Déchiffre le jeton de l'entreprise, appelle `/info/status` DGI, extrait et persiste automatiquement `mecef_nim_configured` et `mecef_verified_at` (aucun champ NIM saisi manuellement), journalise l'action et retourne le statut.

### 2.2 Clés API & Sandbox
- `GET /api/settings/api-keys` : Liste des clés (`id`, `name`, `prefix`, `environment`, `preset`, `scopes`, `ip_allowlist`, `rate_limit_rpm`, `last_used_at`, `expires_at`, `revoked_at`) + statut du Sandbox fantôme (`exists`, `sandbox_company_id`, `invoices_count`).
- `POST /api/settings/api-keys` : Crée une clé (`name`, `environment`, `preset`, `scopes?`, `ip_allowlist?`, `expires_at?`).
  - Plusieurs clés actives autorisées simultanément par environnement ; `expires_at` nul par défaut (Clarification Q5).
  - Si `environment === "test"` et aucune entreprise fantôme n'existe encore : déclenche `SandboxProvisioner.ensureSandboxTenant(companyId)`.
  - Si `environment === "live"` : bloque en `422` si `Company.ifu` invalide ou `Company.mecef_verified_at === null`.
  - Retourne `raw_secret` **une seule et unique fois** dans la réponse de création + écrit `AuditLog`.
- `DELETE /api/settings/api-keys/[id]` : Révoque la clé (`revoked_at = now()`) après confirmation modale côté UI + écrit `AuditLog`.
- `POST /api/settings/sandbox/reset` : Purge et réinitialise les données de l'entreprise fantôme Sandbox (`invoices`, `payments`, `journal_entries`, `third_parties`, `sequence_counters`, `mecef_logs`) après confirmation explicite dans l'UI + écrit `AuditLog`.

### 2.3 Webhooks & Journaux API
- `GET /api/settings/webhooks` / `POST /api/settings/webhooks` / `DELETE /api/settings/webhooks/[id]` : Gestion des endpoints par environnement (validation SSRF + chiffrement `WEBHOOK_ENCRYPTION_KEY`, secret affiché une seule fois à la création).
- `POST /api/settings/webhooks/[id]/test` : Envoie un événement `webhook.ping` immédiat et retourne le statut de livraison.
- `GET /api/settings/webhooks/[id]/deliveries` : Liste paginée avec lignes dépliables (`payload`, `http_status`, `attempts`, `last_error`).
- `POST /api/settings/webhooks/deliveries/[deliveryId]/retry` : Relance manuelle d'une livraison en `dead_letter` ou `failed`.
- `GET /api/settings/api-logs` : Consultation paginée des `ApiCallLog` (filtres `environment`, `status_code`, `api_key_id`).

### 2.4 Consentements Partenaires SaaS (Phase 4)
- `GET /api/settings/partner-links` / `DELETE /api/settings/partner-links/[id]` : Liste des applications partenaires autorisées sur l'entreprise et révocation immédiate des accès (`PartnerCompanyLink` + `PartnerAccessToken`).

### 2.5 Périodes Fiscales (Clôture / Réouverture)
- `GET /api/settings/fiscal-periods` : Liste les périodes mensuelles et annuelles de l'entreprise (`year`, `month`, `is_closed`, `closed_at`, `closed_by_id`).
- `POST /api/settings/fiscal-periods/close` : Clôture une période (`{ year, month }`) après confirmation explicite côté UI + enregistrement `AuditLog` immuable.
- `POST /api/settings/fiscal-periods/reopen` : Rouvre une période clôturée (`{ year, month, reason }`) avec motif obligatoire + enregistrement `AuditLog` immuable.

---

## 3. Exigences UI & Constitution Ceilow

1. **Composants 21st.dev d'abord** : Avant de coder les tableaux dépliables, formulaires, sélecteurs de scopes ou cartes de documentation `/developers`, interroger les serveurs MCP `21st` (sans composant premium) puis adapter intégralement aux tokens de `globals.css`.
2. **Tokens & Sobriété** :
   - Aucune couleur hexadécimale en dur, aucune classe `gray-*` ou `blue-*`, uniquement `primary`, `ink`, `success`, `warning`, `error`, `background`, `background-secondary`, `border`, `text-muted`.
   - Aucun emoji, aucun `backdrop-blur`, aucun dégradé artificiel, aucune bordure d'accent latérale (`border-l-4`, `border-t-4`).
   - Police `Inter` + `font-feature-settings: "tnum"` dans `/parametres` ; icônes exclusivement `lucide-react` avec `title` ou libellé accessible.
3. **Ergonomie & Mobile-First** :
   - Zones tactiles `>= 44px`, vérification obligatoire à `375px`, tablette (`md`) et desktop (`lg`/`xl`).
   - Tableaux des clés API, livraisons Webhook et `ApiCallLog` transformés en cartes empilées sous `lg` avec lignes dépliables pour les détails (jamais de scroll horizontal forcé).
   - États explicites distincts : skeleton géométrique au chargement, état vide actionnable, état « aucun résultat » sur filtre, spinner inline sur bouton lors de mutation.
   - Modale de confirmation obligatoire (focus trap + `Escape`) pour toute révocation de clé API, suppression de webhook, réinitialisation Sandbox ou révocation partenaire.
   - Toast (`sonner`) obligatoire sur chaque action (copie unique du secret, test DGI, création/révocation clé, ping webhook, réinitialisation Sandbox, erreur réseau).
4. **Portail Public `/developers`** :
   - Accessible sans authentification, alimenté en direct par `GET /api/v1/openapi.json`.
   - Guide *Démarrer en 5 minutes* orienté cas pilote (Tiers -> Proforma -> Conversion -> Facture certifiée -> PDF & QR Code).
   - Exemples vérifiés sans secrets réels en `cURL`, `PHP (Laravel)`, `Python (Odoo/Django)` et `Node.js`, plus guides `X-Ceilow-Signature` et `Idempotency-Key`.
