# Data Model: Gestion multi-IFU, filiales e-MECeF et capacites completes de facturation API

**Feature**: `004-api-multientity-and-capabilities` | **Date**: `2026-12-13` | **Spec**: [spec.md](./spec.md)

Toutes les evolutions ci-dessous sont **100 % additives** sur PostgreSQL / Prisma (aucune colonne ni valeur d'enum existante n'est supprimee ou renommee).

---

## 1. Nouveaux Enums Prisma

```prisma
enum ApiProfileType {
  establishment
  branch
}

enum ApiMecefTokenSource {
  dedicated
  copied_from_web
  inherited_from_parent
}
```

Extension additive de `AdminAuditAction` (existante dans `prisma/schema.prisma`) :
- `API_PROFILE_UPDATED`
- `API_PROFILE_REVOKED`
- `API_PROFILE_REACTIVATED`

---

## 2. Nouveaux Modeles

### 2.1 `ApiFiscalProfile`

Represente un etablissement fiscal (IFU propre) ou une filiale / point de vente (meme IFU rattache a un etablissement parent) gere depuis l'espace API d'un compte `Company` (`owner_company_id`).

| Champ | Type Prisma | Contraintes / Defaut | Role metier |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` | Identifiant unique du profil API |
| `owner_company_id` | `String` | Indexe, FK `Company(id)` `Cascade` | Compte Ceilow proprietaire de l'espace API |
| `parent_profile_id` | `String?` | FK `ApiFiscalProfile(id)` `SetNull`, indexe | Rempli lorsque `profile_type = branch` |
| `profile_type` | `ApiProfileType` | `@default(establishment)` | `establishment` (IFU propre) ou `branch` (filiale meme IFU) |
| `name` | `String` | Obligatoire | Raison sociale ou nom commercial de l'etablissement |
| `branch_name` | `String?` | Optionnel (recommande si `branch`) | Libelle court du point de vente (ex. `Kilimandjaro Calavi`) |
| `ifu` | `String` | 13 chiffres (`^\d{13}$`), indexe | IFU du contribuable (herite du parent si `branch`) |
| `rccm` | `String?` | Optionnel | RCCM affiche sur les factures/tickets |
| `address` | `String?` | Optionnel | Adresse physique affichee sur les factures |
| `city` | `String?` | Optionnel | Ville |
| `country` | `String` | `@default("Benin")` | Pays |
| `phone` | `String?` | Optionnel | Telephone affiche sur les documents |
| `email` | `String?` | Optionnel | E-mail de l'etablissement |
| `website` | `String?` | Optionnel | Site web affiche sur A4 |
| `logo_url` | `String?` | Optionnel | URL S3/R2 du logo propre a l'etablissement |
| `tax_regime` | `TaxRegime` | `@default(reel)` | Regime fiscal DGI (TPS vs reel) pour groupes de taxes |
| `mecef_token_encrypted` | `String?` | Chiffre AES-256-GCM `(profile.id, "api_mecef")` | Jeton e-MECeF propre au profil (jamais retourne en clair) |
| `mecef_token_source` | `ApiMecefTokenSource` | `@default(dedicated)` | Origine explicite du jeton actif |
| `mecef_mode` | `String` | `@default("production")` | `"sandbox"` (developper.impots.bj) ou `"production"` (sygmef.impots.bj) |
| `mecef_nim` | `String?` | Optionnel | NIM DGI detecte lors du test de connexion |
| `mecef_verified_at` | `DateTime?` | Optionnel | Date du dernier test DGI valide avec concordance IFU |
| `sync_to_web_accounting` | `Boolean` | `@default(false)` | Synchronisation facultative compta web (bloquee a `false` si `ifu != ownerCompany.ifu`) |
| `billing_status` | `ApiBillingStatus` | `@default(not_started)` | Etat de facturation propre a ce profil |
| `billing_frequency` | `ApiBillingFrequency` | `@default(monthly)` | `monthly` ou `yearly` |
| `monthly_fee_xof` | `Decimal` | `@db.Decimal(12, 2) @default(13000)` | Tarif mensuel propre au profil (modifiable par Super-Admin) |
| `annual_fee_xof` | `Decimal` | `@db.Decimal(12, 2) @default(130000)` | Tarif annuel propre au profil |
| `included_monthly_invoices` | `Int` | `@default(5000)` | Quota mensuel inclus sans surcout |
| `overage_unit_fee_xof` | `Decimal` | `@db.Decimal(12, 2) @default(3)` | Prix unitaire au-dela du quota inclus |
| `trial_started_at` | `DateTime?` | Optionnel | Debut d'essai applique (unique par IFU) |
| `trial_ends_at` | `DateTime?` | Optionnel | Fin d'essai applicable |
| `grace_ends_at` | `DateTime?` | Optionnel | Fin du delai de grace de 3 jours |
| `current_period_start` | `DateTime?` | Optionnel | Debut periode payee |
| `current_period_end` | `DateTime?` | Optionnel | Fin periode payee |
| `payment_review_since` | `DateTime?` | Optionnel | Date d'activation confiance apres depot preuve de paiement |
| `revoked_at` | `DateTime?` | Optionnel, indexe | Revocation ciblee par Super-Admin (isolee aux autres filiales) |
| `revoked_reason` | `String?` | `@db.Text` | Motif de revocation visible par l'utilisateur |
| `is_active` | `Boolean` | `@default(true)` | Desactivation douce cote client |
| `created_at` | `DateTime` | `@default(now())` | Horodatage de creation |
| `updated_at` | `DateTime` | `@updatedAt` | Horodatage de mise a jour |

**Index et contraintes** :
- `@@index([owner_company_id, is_active])`
- `@@index([owner_company_id, ifu])`
- `@@index([parent_profile_id])`
- `@@index([billing_status, current_period_end])`

### 2.2 `ApiInvoicePublicLink`

Lien temporaire securise et revocable donnant acces uniquement a la previsualisation et au telechargement PDF d'une facture determinee (`FR-007`).

| Champ | Type Prisma | Contraintes / Defaut | Role metier |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` | Identifiant du lien |
| `invoice_id` | `String` | FK `Invoice(id)` `Cascade`, indexe | Facture cible unique |
| `company_id` | `String` | FK `Company(id)` `Cascade`, indexe | Tenant proprietaire |
| `fiscal_profile_id` | `String?` | FK `ApiFiscalProfile(id)` `SetNull` | Profil associe le cas echant |
| `token_hash` | `String` | `@unique` | Hash SHA-256 du jeton `clw_pub_...` |
| `default_format` | `String` | `@default("ticket")` | `"ticket"` (80mm), `"ticket58"` (58mm) ou `"a4"` |
| `expires_at` | `DateTime` | Obligatoire, indexe | Date d'expiration (defaut +7j, configurable 15 min a 30 j) |
| `revoked_at` | `DateTime?` | Optionnel | Horodatage de revocation immediate |
| `view_count` | `Int` | `@default(0)` | Nombre d'ouvertures (reutilisable tant que valide) |
| `last_viewed_at` | `DateTime?` | Optionnel | Derniere ouverture |
| `created_by_api_key_id` | `String?` | Optionnel | Cle API a l'origine du lien |
| `created_at` | `DateTime` | `@default(now())` | Date de generation |

### 2.3 `ApiProfileMonthlyUsage`

Compteur mensuel et calcul de facturation par profil (`ApiFiscalProfile`) et par mois (`YYYY-MM`, fuseau `Africa/Porto-Novo` UTC+1).

| Champ | Type Prisma | Contraintes / Defaut | Role metier |
| --- | --- | --- | --- |
| `id` | `String` | `@id @default(cuid())` | Identifiant unique |
| `fiscal_profile_id` | `String` | FK `ApiFiscalProfile(id)` `Cascade` | Profil facture |
| `owner_company_id` | `String` | FK `Company(id)` `Cascade`, indexe | Compte proprietaire |
| `billing_month` | `String` | Format `YYYY-MM` | Mois de consommation |
| `certified_invoices` | `Int` | `@default(0)` | Nb de factures Production certifiees dans le mois |
| `included_quota` | `Int` | `@default(5000)` | Plafond inclus |
| `overage_invoices` | `Int` | `@default(0)` | `max(0, certified_invoices - included_quota)` |
| `base_fee_xof` | `Decimal` | `@db.Decimal(12, 2) @default(0)` | Forfait de la periode |
| `overage_fee_xof` | `Decimal` | `@db.Decimal(12, 2) @default(0)` | Surcout depassement calcule |
| `total_due_xof` | `Decimal` | `@db.Decimal(12, 2) @default(0)` | Total mensuel du profil |
| `recomputed_at` | `DateTime` | `@default(now())` | Dernier recalcul |

**Index et contraintes** :
- `@@unique([fiscal_profile_id, billing_month])`
- `@@index([owner_company_id, billing_month])`

---

## 3. Champs Additifs sur les Modeles Existants

### 3.1 `ApiKey`
- `fiscal_profile_id String?` (FK `ApiFiscalProfile(id)` `SetNull`, index `@@index([fiscal_profile_id])`)
  - `null` pour les cles `test` (Sandbox reste libre sans profil fiscal payant requis).
  - Renseigne sur les nouvelles cles `live` afin de router chaque requete vers l'etablissement/filiale cible, son jeton e-MECeF, son identite de document et son statut de facturation. Plusieurs cles `live` peuvent pointer vers le meme `fiscal_profile_id` sans surcout (`FR-012`).

### 3.2 `Invoice`
- `fiscal_profile_id String?` (FK `ApiFiscalProfile(id)` `SetNull`, index `@@index([company_id, fiscal_profile_id])`)
- `branch_name String?` (libelle filiale fige sur la facture au moment de l'emission)
- `operator_name String?` (nom du caissier/operateur transmis par la caisse ou saisi dans le testeur Sandbox)
- `mecef_qr_raw String?` (contenu texte brut exact du QR Code DGI, ex. `F;NIM;CODE;IFU;YYYYMMDDHHmmss` ou chaine de simulation `SIM1;...`)
- `is_web_accounting_synced Boolean @default(true)` (fixe a `true` pour les factures web Ceilow ; fixe selon `profile.sync_to_web_accounting` pour les factures API, soit `false` par defaut et obligatoirement `false` si `profile.ifu != ownerCompany.ifu`).
- **Isolation `external_ref` inter-profils (`I2`)** : Pour preserver sans rupture la contrainte additive `@@unique([company_id, external_ref])` lorsque deux etablissements d'un meme integrateur envoient le meme `external_ref` (ex. `"TICKET-001"`), le service d'idempotence/creation prefxe le stockage DB par `${fiscal_profile_id}:${external_ref}` des que `fiscal_profile_id` est present (et restitue l'`external_ref` brut d'origine dans `serializeInvoiceV1`). Les cles historiques sans profil conservent l'`external_ref` non prefixe.

### 3.3 `ApiPaymentProof`
- `fiscal_profile_id String?` (FK `ApiFiscalProfile(id)` `SetNull`, index `@@index([fiscal_profile_id, created_at])`)
  - Permet de rattacher une preuve de paiement Mobile Money / virement soit a l'abonnement principal (retrocompatibilite `003`), soit explicitement a un etablissement ou une filiale donnee lors de son ajout ou renouvellement.

### 3.4 `Company`
- Relation additive : `api_fiscal_profiles ApiFiscalProfile[]`

---

## 4. Transitions d'Etat & Invariants Metier

### 4.1 Cycle de facturation d'un `ApiFiscalProfile`

| Transition | Condition declenchante | Statut resultante | Emission Live autorisee |
| --- | --- | --- | --- |
| Creation initiale pendant essai actif du compte | `ApiAccessSubscription` dans ses 7 jours d'essai et IFU non deja consomme (ou meme IFU de l'essai actif) | `trialing` (`trial_ends_at` herite de la fenetre active) | Oui (si e-MECeF verifie) |
| Creation apres fin de la fenetre initiale + depot preuve | Jeton e-MECeF verifie + soumission preuve de paiement (`FR-012`, Q5 Option A) | `payment_review` (`payment_review_since = now()`) | Oui immediatement (modele confiance) |
| Validation preuve par Super-Admin | Clic « Valider » dans `/admin/api` (`API_PAYMENT_APPROVED`) | `active` (`current_period_start`, `current_period_end`) | Oui |
| Rejet preuve ou abus sur une filiale | Clic « Revoquer / Refuser » sur la preuve ou sur la filiale (`API_PROFILE_REVOKED`) | `revoked_at` renseigne (`billing_status = suspended`) | Non (`403 API_PROFILE_REVOKED`) ; les autres filiales restent intactes |
| Echeance depassee sans renouvellement | Cron / calcul dynamique depasse `current_period_end + 3 jours` | `grace` (3j) puis `suspended` | `grace`: Oui ; `suspended`: Non (`403 API_PROFILE_SUSPENDED`), lecture/PDF autorisee |

### 4.2 Invariants critiques

1. **Concordance IFU/Jeton (`FR-003`)** : Aucun profil Production ne peut passer `mecef_verified_at != null` si `DGI status.ifu !== profile.ifu`. Un changement d'`ifu` sur un profil reinitialise automatiquement `mecef_verified_at = null` et `mecef_nim = null`.
2. **Isolation comptable (`FR-013`)** : `if (profile.ifu !== ownerCompany.ifu) profile.sync_to_web_accounting = false` force cote API et service. Toute facture avec `is_web_accounting_synced = false` ne cree aucune `JournalEntry` et n'apparait pas dans les totaux comptables ou TVA du dossier web principal.
3. **Securite des liens publics (`FR-007`)** : Un lien public est valide uniquement si `link.revoked_at === null && link.expires_at > new Date()`. Toute ouverture reussie incremente `view_count` de maniere atomique sans authentification requise.
4. **Confidentialite des secrets (`FR-005`)** : Aucun champ `mecef_token_encrypted`, aucune donnee de chiffrement ni aucun `token_hash` n'est jamais serialize dans les reponses JSON, logs `ApiCallLog`, logs `MecefLog` ou `AuditLog`.
5. **Etanchéite stricte inter-profils (`C1`, `FR-001`)** : Toute requete `/api/v1/*` authentifiee par une cle liee a un profil (`ctx.fiscalProfileId != null`) filtre imperativement les lectures et mutations (`list`, `getById`, `validate`, `retry-mecef`, `convert`, `payments`, `pdf`, `qrcode`, `public-link`, `send-email`) sur `invoice.fiscal_profile_id === ctx.fiscalProfileId`, en retournant `404 RESOURCE_NOT_FOUND` si l'ID appartient a un autre profil du meme `owner_company_id`.
6. **Nommage canonique (`I5`)** : Le champ `mecef_token_source` du modele `ApiFiscalProfile` est expose sous le nom identique `mecef_token_source` dans les reponses JSON internes et API v1.
