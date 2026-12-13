# Quickstart & Validation Scenarios: `004-api-multientity-and-capabilities`

Ce guide decrit les scenarios de validation bout-en-bout permettant de prouver que la gestion multi-IFU, les filiales e-MECeF, la facturation par ajout, l'isolation comptable et les capacites terrain (QR brut, 58 mm / 80 mm / A4, liens temporaires, envoi e-mail, suivi conso et testeur visuel Sandbox) fonctionnent conformement a [spec.md](./spec.md).

## 0. Prerequis & Verification Schema

1. Synchroniser le schema Prisma additif sur la base PostgreSQL cible (Coolify) :
   ```powershell
   npx prisma generate
   npx prisma db push
   ```
2. Verifier la compilation TypeScript et le build Next.js avant les tests :
   ```powershell
   npx tsc --noEmit
   pnpm build
   ```
3. Demarrer l'application ou cibler l'environnement de test (`http://localhost:3000` ou `https://ceilow.com`).

---

## Scenario 1 : Multi-IFU, Filiale meme IFU, Blocage Discordance DGI & Reprise Web 1 Clic (`US1`, `FR-001`..`FR-003`, `FR-012`)

1. **Testeur de discordance IFU/Jeton (`FR-003`)** :
   - Se connecter en `owner` dans `Parametres > Integrations` sur un compte approuve en Production API.
   - Ouvrir l'assistant d'ajout d'etablissement (`ApiProfileWizardModal`), saisir un IFU fictif `3209999999999` et coller un jeton e-MECeF DGI Test appartenant a un autre IFU (ex. `3202687290154`), puis cliquer sur **Tester la connexion**.
   - **Attendu** : Blocage avec code `MECEF_IFU_MISMATCH`, affichage clair des deux IFU (`attendu` vs `detenu par le jeton`) et affichage de la liste `remediation_steps`. Le profil ne peut pas passer en emission Production.
2. **Creation d'un etablissement tiers + essai / preuve (`FR-001`, `FR-012`)** :
   - Saisir l'IFU concordant avec le jeton DGI Test (`3202687290154`), re-tester : NIM detecte automatiquement (`TS...`) et badge verifie vert.
   - En periode hors essai initial, deposer une preuve de paiement (capture + reference Mobile Money) : l'etablissement passe en `payment_review` et devient immediatement utilisable avec sa cle `clw_live_...`.
   - Creer ensuite une seconde cle `clw_live_...` sur ce meme profil (rotation de cle) : **Attendu** = aucune nouvelle ligne facturable ni demande de preuve.
3. **Ajout d'une filiale sous le meme IFU (`Kilimandjaro Calavi`)** :
   - Cliquer sur `+ Ajouter une filiale` sur l'etablissement cree.
   - Verifier que l'IFU est verrouille sur le parent, renseigner `branch_name = "Kilimandjaro Calavi"`, tester soit l'heritage parent soit un jeton dedie, deposer la preuve de paiement (hors essai initial) et creer une cle `clw_live_...` dediee.
   - Verifier la case `sync_to_web_accounting` : disabled/forcee a `false` tant que `profile.ifu !== company.ifu` (`FR-013`).
4. **Reprise en 1 clic du jeton web (`FR-002`)** :
   - Sur un profil portant le meme IFU que le dossier web Ceilow dont le jeton e-MECeF web est verifie, cliquer sur **Reprendre le jeton e-MECeF de Ceilow web**.
   - **Attendu** : Source affichee `Copie depuis Ceilow Web` + NIM affiche ; modifier ensuite le jeton web ne modifie ni ne casse ce profil API.

---

## Scenario 2 : Sandbox Visuel, QR Brut ESC/POS, 58 mm / 80 mm / A4 & Liens Temporaires (`US2`, `US4`, `FR-004`, `FR-006`, `FR-007`, `FR-010`, `FR-011`)

1. **Testeur visuel Sandbox (`FR-010`, `FR-011`)** :
   - Dans `Parametres > Integrations`, sans aucun jeton DGI ni autorisation Production requise, saisir `branch_name = "Boutique Fidjrosse"`, `operator_name = "Afi Mensah"`, `unit_price_ttc = 15000` et cliquer sur **Generer une facture d'essai**.
   - **Attendu** : Reponse JSON simplifiee, `mecef.dgi_code` commencant par `SIM1-`, `mecef.qr_code_raw` non vide, et bascule fonctionnelle entre les aperçus `Ticket 80 mm`, `Ticket 58 mm` et `Format A4` affichant `Boutique Fidjrosse` et `Afi Mensah`.
2. **Endpoints QR & PDF via API v1 (`FR-006`)** :
   - Sur une facture certifiee (Sandbox ou Production), appeler :
     - `GET /api/v1/invoices/{id}/qrcode` -> verifier `data.qr_code_raw`, `data.qr_code_data_url`, `data.qr_code_svg`, `data.verification_url`.
     - `GET /api/v1/invoices/{id}/qrcode?format=raw` -> verifier `Content-Type: text/plain` contenant uniquement la chaine brute.
     - `GET /api/v1/invoices/{id}/pdf?format=ticket58` et `?format=ticket` et `?format=a4` -> verifier HTTP `200`, `Content-Type: application/pdf`, taille > 0.
3. **Liens publics temporaires (`FR-007`)** :
   - Appeler `POST /api/v1/invoices/{id}/public-link` avec `{ "format": "ticket58", "expires_in_minutes": 60 }`.
   - Ouvrir `data.url` (`/public/invoices/clw_pub_...`) dans une fenetre de navigation privee (sans cookie de session) :
     - **Attendu** : La facture et les boutons `Ticket 80 mm` / `Ticket 58 mm` / `A4` s'affichent et impriment sans aucune cle API dans le DOM ni requete authentifiee.
   - Appeler `DELETE /api/v1/invoices/{id}/public-link/{link_id}` puis recharger la fenetre privee :
     - **Attendu** : Page neutre « Ce lien n'est plus valide ou a expire » et PDF public en HTTP `410`.

---

## Scenario 3 : Envoi E-mail API, Suivi Conso & Jeton e-MECeF via API (`US3`, `FR-005`, `FR-008`, `FR-009`)

1. **Envoi e-mail API (`FR-008`)** :
   - Sur une facture dont le client n'a pas d'e-mail, appeler `POST /api/v1/invoices/{id}/send-email` -> **Attendu** : HTTP `422` (`MISSING_CLIENT_EMAIL`).
   - Sur une facture dont le client a un e-mail valide, appeler `POST /api/v1/invoices/{id}/send-email` avec `subject`, `message`, `format: "ticket"` -> **Attendu** : HTTP `200`, piece jointe PDF envoyee via Resend, trace enregistree dans `AuditLog` (`actor_type: "api_key"`).
2. **Suivi consommation & quota (`FR-009`)** :
   - Appeler `GET /api/v1/usage` -> verifier le compteur `monthly.certified_invoices`, `monthly.remaining_included`, `billing_status`, `trial_ends_at`/`current_period_end` et `sandbox.daily_invoices_used` sans erreur en < 1 s.
3. **Configuration jeton e-MECeF via API (`FR-005`)** :
   - Appeler `PUT /api/v1/company/mecef` avec une cle possedant `company:mecef_write` -> verifier `200` si IFU concordant (`mecef_token` absent de toute reponse et des logs `ApiCallLog`), ou `422 MECEF_IFU_MISMATCH` en cas d'IFU different.

---

## Scenario 4 : Isolation Comptable & Revocation Ciblee Super-Admin (`FR-012`, `FR-013`)

1. Emettre 2 factures Production depuis le profil tiers `Kilimandjaro` (`ifu !== company.ifu`).
2. Ouvrir `/facturation` et `/comptabilite` sur le compte Ceilow principal :
   - **Attendu** : Les 2 factures de `Kilimandjaro` n'apparaissent pas dans les KPI/listes comptables web ni dans `JournalEntry`.
3. Ouvrir `Parametres > Integrations > Historique Factures API` :
   - **Attendu** : Filtrage par etablissement/filiale affiche bien les 2 factures de `Kilimandjaro`.
4. Dans `/admin/api`, cliquer sur **Revoquer** uniquement sur la filiale `Kilimandjaro Calavi` :
   - **Attendu** : La cle de `Kilimandjaro Calavi` retourne `403 API_PROFILE_REVOKED`, tandis que la cle de `Kilimandjaro Siege` continue d'emettre normalement (`201 Created`).
5. Verifier le build final :
   ```powershell
   npx tsc --noEmit
   pnpm build
   ```
