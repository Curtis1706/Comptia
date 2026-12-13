# Internal API & UI Contracts: Espace Client (`/parametres`), Super-Admin (`/admin/api`) & Documentation (`004`)

Toutes les routes JSON internes respectent strictement le format `{ "success": boolean, "data": T | null, "error": string | null }` avec authentification NextAuth v5 (`requireSettingsOwnerOrAdmin`) ou Admin (`requireAdminSession`).

---

## 1. Routes Internes Espace Client (`owner` / `admin`)

### 1.1 `GET /api/settings/api-profiles` & `POST /api/settings/api-profiles`
- **`GET`**: Retourne :
  - `profiles`: liste des `ApiFiscalProfile` du compte avec leurs `billing_status`, `effective_billing_status`, `mecef_token_source`, `mecef_mode`, `mecef_nim`, `mecef_verified_at`, compteur du mois en cours (`certified_invoices`, `included_quota`), nombre de cles actives rattachees (`keys_count`), `sync_to_web_accounting`, et `can_import_web_token` (`true` si `profile.ifu === company.ifu && Boolean(company.mecef_verified_at)`).
  - `web_company_mecef`: `{ ifu, name, mecef_verified: boolean, mecef_nim: string | null, mecef_mode: string | null }` (jamais le jeton en clair) afin d'afficher explicitement si la reprise en 1 clic est disponible.
- **`POST`**: Cree un nouvel etablissement (`profile_type: "establishment"`) ou une nouvelle filiale (`profile_type: "branch"`, rattachee a `parent_profile_id` sur le meme IFU).
  - Champs obligatoires : `profile_type`, `name` (ou `branch_name` pour une filiale), `ifu` (13 chiffres pour etablissement ; auto-deduit du parent pour filiale).
  - Champs optionnels : `rccm`, `address`, `city`, `phone`, `email`, `website`, `tax_regime`, `sync_to_web_accounting` (force a `false` si `ifu !== company.ifu`), configuration e-MECeF (`mecef_token_source`: `"dedicated"` | `"copied_from_web"` | `"inherited_from_parent"`, `mecef_token`, `mecef_mode`), et si l'essai initial de 7 jours est depasse : infos de preuve de paiement (`billing_frequency`, `payment_method`, `transaction_ref`, `proof_storage_key`, `proof_mime_type`).
  - Verification immediate du jeton e-MECeF DGI avec concordance stricte d'IFU avant activation (`422 MECEF_IFU_MISMATCH` avec `remediation_steps` si echec).
  - Application des regles Q1/Q5 (`FR-012`) :
    - Si essai actif sur cet IFU / premiere fenetre -> `billing_status = "trialing"`.
    - Sinon -> exige preuve de paiement et passe immediatement a `billing_status = "payment_review"` (emission Live autorisee des validation DGI).

### 1.2 `GET / PATCH / DELETE /api/settings/api-profiles/[id]`
- **`PATCH`**: Met a jour l'identite commerciale, `branch_name`, `mecef_mode`, `mecef_token` (rechiffre et reverifie DGI), `sync_to_web_accounting` (verifie `profile.ifu === company.ifu`), ou desactive le profil (`is_active: false`). Un changement d'`ifu` reinitialise `mecef_verified_at = null`.
- **`DELETE`**: Autorise uniquement si aucune facture Production n'est rattachee a ce profil ; sinon retourne `409` et invite a desactiver (`is_active: false`).

### 1.3 `POST /api/settings/api-profiles/[id]/mecef/test` & `POST /api/settings/api-profiles/mecef-test`
- Teste la connexion DGI e-MECeF avec soit le jeton deja enregistre sur le profil (`/[id]/mecef/test`), soit un `ifu`, `mecef_token` et `mode` fournis avant sauvegarde dans le wizard (`/api/settings/api-profiles/mecef-test`).
- Valide `status.ifu === expectedIfu`, met a jour `mecef_nim` et `mecef_verified_at` si le jeton est sauvegarde, et retourne en cas d'erreur : `error`, `error_code` (`MECEF_IFU_MISMATCH`, `MECEF_TOKEN_INVALID`, `MECEF_DGI_UNREACHABLE`), `expected_ifu`, `token_ifu` et `remediation_steps: string[]`.

### 1.4 `POST /api/settings/api-profiles/[id]/mecef/import-web`
- Bouton explicite 1 clic (`FR-002`, Q2 Option A).
- Verifie que `profile.ifu === ownerCompany.ifu` et que `ownerCompany.mecef_token_encrypted` est configure et verifie (sinon `422` explicite).
- Copie de maniere autonome le jeton dechiffre puis le rechiffre sous `(profile.id, "api_mecef")`, passe `mecef_token_source = "copied_from_web"`, verifie DGI et enregistre le NIM actif.

### 1.5 `GET /api/settings/api-invoices` & `POST / DELETE /api/settings/api-invoices/[id]/public-link`
- `GET /api/settings/api-invoices` : liste paginee des factures API du compte (`environment`: `"test"` | `"live"`, `fiscal_profile_id`, `search`, `page`, `limit`).
- `POST /api/settings/api-invoices/[id]/public-link` (authentifie session NextAuth `owner`/`admin`, `I1`) : genere un lien public temporaire (`format`, `expires_in_minutes`) directement depuis l'historique API dans `Parametres > Integrations` sans passer par une cle Bearer. `DELETE` revoque le lien.
- Sert exclusivement l'onglet **Historique Factures API** dans `Parametres > Integrations` (`FR-013`), garantissant qu'aucune facture d'un IFU tiers n'est melangee au module web `Facturation`.

### 1.6 `POST /api/settings/api-sandbox/test-invoice`
- Cree et certifie en Mode Test (Sandbox) une facture de demonstration dans le tenant Sandbox isole (`FR-010`, `FR-011`) avec :
  - `branch_name` (defaut `"Caisse Test Principale"`),
  - `operator_name` (defaut nom de l'utilisateur connecte),
  - `client_name`, `description`, `unit_price_ttc`, `tax_group` (`A`..`F`).
- Retourne le payload complet `serializeInvoiceV1` (`mecef.dgi_code`, `mecef.nim`, `mecef.qr_code_raw`, `mecef.qr_code_data_url`, liens `/api/invoices/[id]/pdf?format=ticket|ticket58|a4` ou proxy auth navigateur) pour affichage instantane dans `SandboxVisualTester.tsx`.

### 1.7 `POST /api/settings/api-keys` (etendu)
- Accepte `fiscal_profile_id?: string`.
- Obligatoire pour les nouvelles cles `environment: "live"` des qu'au moins un `ApiFiscalProfile` existe (ou auto-selection du profil choisi dans le wizard/selecteur).
- Creer plusieurs cles `live` sur le meme `fiscal_profile_id` (rotation, caisse 2, ERP + site web) n'entraine aucun nouveau paiement (`FR-012`).
- Verifie que le profil cible n'est ni revoque (`revoked_at`) ni suspendu.

### 1.8 `POST /api/settings/api-payments` (etendu, `I4`)
- Accepte un champ optionnel `fiscal_profile_id?: string`.
- Verifie que le profil cible appartient bien a `user.company_id`, attache `fiscal_profile_id` sur la ligne `ApiPaymentProof` creee, et passe immediatement ce profil a `billing_status = "payment_review"` (`payment_review_since = now()`) afin d'activer sans attente le nouvel etablissement ou renouvellement (sous verification a posteriori du Super-Admin).

---

## 2. Routes Super-Admin (`/api/admin/api-billing/*`)

### 2.1 `GET /api/admin/api-billing` (etendu)
- Ajoute dans la reponse la liste `profiles` (etablissements et filiales multi-IFU) avec : `id`, `owner_company_name`, `name`, `branch_name`, `ifu`, `profile_type`, `mecef_nim`, `mecef_mode`, `mecef_verified_at`, `billing_status`, `effective_billing_status`, `monthly_fee_xof`, `annual_fee_xof`, `included_monthly_invoices`, `overage_unit_fee_xof`, `current_month_certified`, `revoked_at`, `revoked_reason`, `pending_proofs_count`.

### 2.2 `PATCH /api/admin/api-billing/profiles/[id]`
- Permet au Super-Admin d'effectuer deux familles d'actions tracees dans `AdminAuditLog`:
  - `action: "update_pricing"`: modifier `monthly_fee_xof`, `annual_fee_xof`, `included_monthly_invoices`, `overage_unit_fee_xof`, `billing_frequency` pour cet etablissement/filiale.
  - `action: "revoke"` (`reason` obligatoire): positionne `revoked_at = now()`, `revoked_reason`, bloque toutes les cles API liees a ce profil sans toucher aux autres filiales/etablissements (`API_PROFILE_REVOKED`).
  - `action: "reactivate"`: annule `revoked_at` et remet en service le profil (`API_PROFILE_REACTIVATED`).
- Extension de `POST /api/admin/api-billing/payments/[id]`: lorsque `proof.fiscal_profile_id` est renseigne, la validation/refus de la preuve met a jour le `ApiFiscalProfile` concerne (`active` pour 1 ou 12 mois, ou revocation si fraude averee).

---

## 3. Composants Frontend & Conformite Charte Ceilow

Tous les composants ci-dessous doivent :
- Faire l'objet d'une recherche MCP `21st` avant creation UI,
- Respecter strictement les tokens Ceilow (`bg-primary`, `text-ink`, `bg-background-secondary`, `border-border`, `text-muted`, `text-success-deep`, `text-warning-deep`, `text-destructive-deep`), zéro hex en dur, zéro emoji, zéro `backdrop-blur`, zéro bordure d'accent asymétrique,
- Etre concus Mobile-First (`375px` -> `md` -> `lg`, cibles tactiles >= 44px, cartes empilees sous `lg`, lignes pliables/depliables pour details denses),
- Offrir toast + chargement skeleton/spinner inline + etats vides/erreur explicites.

### Fichiers UI a creer / mettre a jour
1. `src/components/features/api/ApiProfileWizardModal.tsx` (nouveau) :
   - Assistant multi-etapes (wizard, conforme regle §8 modales complexes) en 3 etapes :
     1. **Identite** (Etablissement nouvel IFU vs Filiale sur etablissement existant, IFU 13 chiffres, nom, filiale, adresse, case synchronisation compta web uniquement visible/active si meme IFU).
     2. **Connexion e-MECeF DGI** (bouton explicite 1 clic si IFU identique au web, ou reutilisation parent si filiale, ou saisie jeton DGI + mode Test DGI/Production + bouton « Tester la connexion » avec panneau d'erreur guide et etapes pas-a-pas en cas d'IFU incompatible).
     3. **Activation & Facturation** (resume essai 7 jours gratuit si encore actif ou formulaire de preuve de paiement Mobile Money / Virement si apres essai, puis creation directe de la premiere cle `clw_live_...`).
2. `src/components/features/api/ApiProfilesManager.tsx` (nouveau) :
   - Affiche la liste des etablissements et filiales du compte, l'origine du jeton (`Jeton dedie API`, `Copie depuis Ceilow Web`, `Herite du parent`), le NIM actif, la date de verification, l'etat de facturation, le quota mensuel du profil et les boutons d'action (Ajouter etablissement, + Ajouter filiale, Tester DGI, Importer jeton web en 1 clic, Renouveler/payer, Copier cle / Creer une cle supplementaire).
3. `src/components/features/api/SandboxVisualTester.tsx` (nouveau) :
   - Bloc interactif dans `Parametres > Integrations` (onglet Sandbox) : champs simples (libelle filiale, nom caissier, montant, article), bouton « Generer une facture d'essai », affichage instantane du JSON simplifie, des details e-MECeF (`NIM`, `Code DGI`, `qr_code_raw`), et previsualisation directe en onglets `Ticket 80 mm`, `Ticket 58 mm`, `Format A4` + bouton Imprimer.
4. `src/components/features/api/ApiInvoicesHistoryPanel.tsx` (nouveau) :
   - Tableau pliable / cartes mobiles des factures emises par l'API, filtrable par etablissement, filiale et mode (`Sandbox` / `Production`), avec actions d'aperçu multi-format, copie du QR brut, generation de lien temporaire et envoi e-mail.
5. `src/components/features/api/ApiKeysManager.tsx` & `ApiAccessPanel.tsx` (mis a jour) :
   - Selection obligatoire du profil fiscal lors de la creation d'une cle Production (avec message clair expliquant que plusieurs cles sur la meme filiale ne coutent rien de plus).
6. `src/app/public/invoices/[token]/page.tsx` (nouveau) :
   - Page publique sobre pour client final / caisse via lien temporaire (`80 mm`, `58 mm`, `A4`, bouton Imprimer / Telecharger PDF, statut securise, ecran propre si expire/revoque).
7. `src/app/(admin)/admin/api/page.tsx` (mis a jour) :
   - Tableau Super-Admin enrichi avec onglet/section « Etablissements & Filiales API (Multi-IFU) » permettant de voir IFU, NIM, conso du mois, tarif dedie et bouton de revocation / reactivation isolee en 1 clic.
8. `src/app/developers/page.tsx` & `src/app/api/v1/openapi.json/route.ts` (mis a jour) :
   - Documentation vulgarisatrice mise a jour avec exemples multi-IFU/filiales, `qr_code_raw` ESC/POS, liens temporaires, `send-email`, `usage` et mise a jour de la spec OpenAPI 3.1 telechargeable.
