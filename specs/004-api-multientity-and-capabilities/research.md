# Research & Architectural Decisions: Gestion multi-IFU, filiales e-MECeF et capacites completes de facturation API

**Feature**: `004-api-multientity-and-capabilities` | **Date**: `2026-12-13` | **Spec**: [spec.md](./spec.md)

## R1. Modele multi-IFU et multi-filiales (`ApiFiscalProfile`)

- **Decision**: Introduire un modele dedie `ApiFiscalProfile` rattache a `Company` (`owner_company_id`), avec un discriminateur `profile_type` (`establishment` pour un etablissement avec son propre IFU, ou `branch` pour une filiale/point de vente partageant un meme IFU via `parent_profile_id`).
- **Rationale**:
  - Le schema Prisma actuel impose `@@unique([ifu, is_sandbox_tenant])` sur `Company` (`prisma/schema.prisma:306`), ce qui interdit deux lignes `Company` avec le meme IFU pour representer deux filiales.
  - Creer une `Company` complete par etablissement/client polluerait les espaces comptables web, les plans comptables SYSCOHADA et les utilisateurs, alors que l'espace API doit rester strictement independant du dossier comptable web (`FR-001`, Clarification Q1 et Q4).
  - Un profil fiscal API regroupe proprement l'identite commerciale (`name`, `ifu`, `rccm`, `address`, `city`, `country`, `phone`, `email`, `tax_regime`, `logo_url`), la filiale (`branch_name`), la configuration e-MECeF, le statut de facturation propre au profil et la liaison aux cles API (`ApiKey.fiscal_profile_id`).
- **Alternatives considered**:
  - Stocker uniquement des champs sur `ApiKey`: rejete car la rotation de cle sur une meme filiale casserait l'historique de facturation et obligerait a ressaisir le jeton e-MECeF et la preuve de paiement (`FR-012`).
  - Creer une ligne `Company` par profil: rejete pour cause de contrainte d'unicite `[ifu, is_sandbox_tenant]` et d'inflation de dossiers comptables vides.

## R2. Independance du jeton e-MECeF API vs Web et reprise en 1 clic (`FR-002`)

- **Decision**: Stocker sur chaque `ApiFiscalProfile` son propre secret chiffre `mecef_token_encrypted` (AES-256-GCM lie au couple `(profile.id, "api_mecef")`), son mode (`sandbox` | `production`), son `mecef_nim`, `mecef_verified_at` et un champ explicite `mecef_token_source` (`dedicated` | `copied_from_web` | `inherited_from_parent`).
- **Rationale**:
  - Conformement a la clarification Q2 (Option A), l'espace API ne depend jamais silencieusement des changements effectues dans `Parametres > Certification e-MECeF` web.
  - Lorsqu'un utilisateur ajoute un etablissement ou une filiale dont l'IFU correspond a celui de son entreprise Ceilow web et que le jeton web est verifie, l'interface affiche un bouton explicite en 1 clic (« Utiliser le jeton e-MECeF verifie de Ceilow ») qui copie et rechiffre la valeur dans `ApiFiscalProfile`. Si le jeton web est modifie plus tard, l'API continue d'emettre sans coupure.
  - Une filiale (`branch`) rattachee a un etablissement parent peut choisir `inherited_from_parent` (reutilisation du jeton e-MECeF du parent sur le meme IFU) ou `dedicated` (son propre NIM/jeton SyGMEF si la DGI lui a delivre un second boitier virtuel).
  - L'UI et l'API affichent clairement la source active (`mecef_token_source`), le NIM detecte et la date de verification sans jamais renvoyer le jeton en clair (`FR-005`).
- **Alternatives considered**:
  - Lecture dynamique permanente du jeton `Company.mecef_token_encrypted`: rejete car une modification cote web casserait ou ferait basculer inopinement une caisse API en production.

## R3. Validation stricte IFU / Jeton e-MECeF DGI et demarche guidee (`FR-003`)

- **Decision**: Avant d'activer un profil fiscal API en Production (ou d'enregistrer un jeton via `PUT /api/v1/company/mecef`), appeler `getInfoStatus()` (`GET /api/info/status` sur SyGMEF DGI Test ou Production selon le mode choisi), verifier l'appartenance du jeton a l'IFU a 13 chiffres declare sur le profil, extraire le NIM (`status.nim || status.emcfList[0].nim`), et renvoyer en cas d'echec un code metier explicite (`MECEF_IFU_MISMATCH`, `MECEF_TOKEN_INVALID`, `MECEF_DGI_UNREACHABLE`) accompagne d'un tableau `remediation_steps` en francais courant.
- **Rationale**:
  - Sur SyGMEF Benin, la DGI rejette toute facture si l'IFU du payload ne correspond pas a l'IFU du titulaire du jeton (`400 Bad Request` / `IFU non concordant`). Verifier a l'etape de configuration garantit `SC-004` (100 % des discordances bloquees avant facturation).
  - Les erreurs terrain (jeton Test DGI colle avec mode Production, jeton d'un autre IFU, jeton expire ou serveur DGI lent) recoivent ainsi une explication exacte et une marche a suivre pas-a-pas pour obtenir ou corriger le jeton.
- **Alternatives considered**:
  - Laisser l'erreur se produire uniquement lors de la premiere facture en caisse: rejete car la caissiere en boutique serait bloquee devant le client final.

## R4. Isolation comptable stricte multi-IFU et synchronisation optionnelle (`FR-013`, Clarification Q4)

- **Decision**:
  - Ajouter `sync_to_web_accounting Boolean @default(false)` sur `ApiFiscalProfile` (force a `false` cote serveur des que `profile.ifu !== ownerCompany.ifu`).
  - Ajouter `fiscal_profile_id String?` et `is_web_accounting_synced Boolean @default(true)` sur `Invoice`. Les factures creees via l'interface web Ceilow gardent `true` ; les factures creees via un profil API recoivent `profile.sync_to_web_accounting` (`false` par defaut, et toujours `false` si l'IFU differe).
  - Dans `MecefStateMachineService.finalizeConfirmedInvoice`, ne declencher `AccountingService.ensureSalesEntryValidatedOnConfirm` que si `invoice.is_web_accounting_synced === true`.
  - Dans l'interface web `Facturation` (`GET /api/invoices` et KPI associes), filtrer par defaut sur `is_web_accounting_synced: true` (avec filtre optionnel cote UI si besoin), et creer une vue dediee **Historique Factures API** dans `Parametres > Integrations` (`GET /api/settings/api-invoices`) filtrable par etablissement et par filiale.
- **Rationale**:
  - Garanti a 100 % qu'un integrateur (type World Digital Technologie facturant pour Kilimandjaro ou une boulangerie avec un IFU tiers) ne voit jamais ces factures tiers apparaitre dans ses propres revenus, creances clients ou declarations de TVA Ceilow.
  - Offre simultanement aux entreprises utilisatrices directes de Ceilow (meme IFU) la case a cocher facultative pour faire remonter leurs tickets de caisse API dans leur comptabilite SYSCOHADA.
- **Alternatives considered**:
  - Toujours comptabiliser toutes les factures Live dans `JournalEntry`: rejete car cela corrompt immediatement la comptabilite de tout integrateur gerant plusieurs clients.

## R5. Facturation par etablissement/filiale et activation confiance avec verification Super-Admin (`FR-012`, Q1 & Q5)

- **Decision**:
  - Le droit global d'acces Production (`ApiAccessSubscription.access_status === "approved"`) reste gere par compte dans `Parametres > Integrations` et `/admin/api`.
  - Une fois le compte approuve, chaque `ApiFiscalProfile` porte sa propre ligne facturable (`billing_status`, `billing_frequency`, `monthly_fee_xof`, `annual_fee_xof`, `included_monthly_invoices`, `overage_unit_fee_xof`, `trial_started_at`, `trial_ends_at`, `current_period_start`, `current_period_end`, `payment_review_since`, `revoked_at`, `revoked_reason`) ainsi que son propre compteur mensuel `ApiProfileMonthlyUsage`.
  - Pendant l'essai initial actif de 7 jours (unique par IFU via `ApiIfuTrialRegistry` et unique par premiere fenetre d'essai du compte), l'ajout d'un profil partageant la fenetre active est utilisable immediatement jusqu'a l'echeance de l'essai sans double facturation immediate ; apres cette fenetre d'essai initiale, la creation d'un nouvel etablissement (IFU different) ou d'une nouvelle filiale exige le depot d'une preuve de paiement rattachee a `ApiPaymentProof.fiscal_profile_id` et active immediatement le profil (`billing_status = "payment_review"`, autorise a facturer) des que le jeton e-MECeF est verifie.
  - Le Super-Admin consulte toutes les preuves et tous les profils dans `/admin/api`, valide le paiement (passage a `active` pour 1 mois ou 12 mois) ou revoque uniquement la filiale/etablissement fautif en 1 clic (`revoked_at`, code `403 API_PROFILE_REVOKED`) sans affecter les autres filiales saines.
  - Creer plusieurs cles API ou effectuer une rotation de cle sur un `fiscal_profile_id` deja ouvert est gratuit (`0` ligne facturable supplementaire).
- **Rationale**: Respecte integralement Q1, Q5 et `FR-012` sans bloquer l'installation sur site d'un client par un integrateur, tout en protegeant Ceilow contre la fraude via preuve obligatoire + revocation instantanee ciblee.
- **Alternatives considered**:
  - Facturer au niveau global `Company` uniquement: rejete car un integrateur pourrait facturer 20 boutiques sous un seul forfait.

## R6. QR brut ESC/POS, formats 58 mm / 80 mm / A4 et etiquette caissier / filiale (`FR-004`, `FR-006`)

- **Decision**:
  - Ajouter sur `Invoice`: `mecef_qr_raw String?`, `branch_name String?`, `operator_name String?`, `fiscal_profile_id String?`.
  - Dans `MecefStateMachineService`, persister `mecef_qr_raw` lors de la confirmation (chaine brute retournee par `confirmData.qrCode` / `details.qrCode`, ou chaine deterministe `SIM1;...` en mode simulation) en plus de l'image `mecef_qr_code` data URL.
  - Dans `buildMecefInvoicePayload` (`src/lib/mecef.ts`), injecter `operator: { id, name: invoice.operator_name || invoice.created_by_user?.name || "Operateur" }` afin que le nom du caissier transmis a la DGI corresponde exactement au point de vente.
  - Mettre a jour `PdfService.getOrGenerateInvoicePdf` et `InvoicePDF.tsx` (templates A4, ticket 80 mm et ticket 58 mm) pour utiliser en priorite l'identite fiscale de `invoice.fiscal_profile` lorsqu'elle existe (nom commercial, IFU, RCCM, adresse, telephone, e-mail, logo), et afficher explicitement `Filiale : ...` et `Caissier / Operateur : ...`. Note importante pour le cache PDF immuable R2: en plus du nom de fichier, le PDF A4 certifie utilise l'identite figee du profil au moment de l'emission.
  - Etendre `InvoiceService.getQrCodePayload` et `GET /api/v1/invoices/[id]/qrcode` pour supporter `?format=png|svg|raw` et toujours inclure `qr_code_raw` et `verification_url` dans la reponse JSON. Etendre `serializeInvoiceV1` avec `mecef.qr_code_raw`, `mecef.verification_url`, `ticket_58mm_pdf_url`, `qrcode_raw_url`, `branch_name`, `operator_name`, `fiscal_profile_id`.
- **Rationale**: Les imprimantes thermiques Bluetooth/USB 58 mm et 80 mm impriment nativement le QR Code en commande ESC/POS `GS ( k` a partir de la chaine texte brute `qr_code_raw` (beaucoup plus net qu'un bitmap redimensionne).
- **Alternatives considered**: Laisser les integrateurs reconstruire `F;NIM;CODE;IFU;DATE` cote client: rejete car en mode simulation ou changement de format DGI, seul le backend detient la chaine exacte.

## R7. Liens publics temporaires et revocables (`FR-007`, Clarification Q6)

- **Decision**:
  - Creer le modele `ApiInvoicePublicLink` stockant `token_hash` (SHA-256 d'un secret aleatoire `clw_pub_<32 bytes hex>`), `invoice_id`, `company_id`, `fiscal_profile_id`, `default_format` (`ticket` | `ticket58` | `a4`), `expires_at` (defaut `now + 7 jours`, bornes API `15 minutes` a `30 jours` soit `15` a `43200` minutes), `revoked_at`, `view_count`, `last_viewed_at`.
  - Creer `POST /api/v1/invoices/[id]/public-link` (qui genere le jeton en clair une seule fois et retourne l'URL complete `/public/invoices/<token>` ainsi que l'URL PDF directe `/api/public/invoices/<token>/pdf`) et `DELETE /api/v1/invoices/[id]/public-link/[linkId]` pour la revocation immediate.
  - Ajouter une page publique dediee `/public/invoices/[token]` (rendu sobre avec tokens Ceilow, sans menu app, switch 80 mm / 58 mm / A4, bouton Imprimer / Telecharger PDF, elements de securite e-MECeF et QR Code) et une route publique `/api/public/invoices/[token]/pdf` exclue de l'authentification NextAuth dans `src/middleware.ts`, avec en-tetes `Cache-Control: private, no-store` et `X-Robots-Tag: noindex, nofollow`. Si le lien est expire, revoque ou inconnu, afficher un ecran propre et neutre sans fuiter aucune donnee client, fiscale ou identifiant d'API.
- **Rationale**: Un e-commerce ou POS peut ainsi ouvrir directement la vue d'impression ou envoyer un lien WhatsApp/SMS au client final pendant 7 jours sans jamais embarquer une cle `clw_live_...` dans le navigateur.
- **Alternatives considered**: JWT stateless signe sans table DB: rejete car impossible a revoquer individuellement a tout moment (`FR-007`, Q6).

## R8. Envoi e-mail API, endpoint consommation `/api/v1/usage`, testeur visuel Sandbox et migration BDD

- **Decision**:
  - **Envoi e-mail API (`FR-008`)**: Creer `POST /api/v1/invoices/[id]/send-email` (scope `invoices:read` ou `invoices:write`) qui verifie que `invoice.client.email` est non vide (sinon `422 MISSING_CLIENT_EMAIL` explicite avant tout envoi), reutilise `PdfService` + `sendInvoiceEmail` de `src/lib/email.ts` (Resend) avec `subject`, `message` (corps personnalisable, valeur par defaut professionnelle « A l'attention de ... »), `format` (`a4` | `ticket` | `ticket58`) et `cc[]`, puis ecrit dans `AuditLog` (`actor_type: "api_key" | "partner"`).
  - **Suivi conso / quota (`FR-009`)**: Creer `GET /api/v1/usage` qui resout le profil fiscal actif de la cle (ou le dossier global si cle Sandbox/legacy), lit les compteurs du mois en cours (`ApiProfileMonthlyUsage` ou `ApiMonthlyUsageSnapshot`), l'usage journalier Sandbox si cle `clw_test_...`, les dates d'essai/grace/echeance et retourne le tout en JSON leger (< 100 ms).
  - **Testeur visuel Sandbox (`FR-010`, `FR-011`)**: Creer `POST /api/settings/api-sandbox/test-invoice` (reserve owner/admin authentifie) qui genere en une requete une facture certifiee dans le tenant Sandbox isole du compte avec le libelle filiale/caissier saisi, retourne le JSON simplifie, les details e-MECeF simules (`SIM1-...`), `qr_code_raw` et les URLs d'aperçu PDF `80 mm` / `58 mm` / `A4` dans un composant interactif `SandboxVisualTester.tsx` dans `Parametres > Integrations`.
  - **Migration PostgreSQL**: SQL 100 % additif (aucune suppression/alteration destructive d'enums ou colonnes existantes), applicable via script idempotent et `prisma migrate` / `db push` sur la base Coolify.
- **Rationale**: Reutilise toute l'infrastructure eprouvee (`Resend`, `PdfService`, `sandbox-provisioner.service.ts`) sans duplication logique.
