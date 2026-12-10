# Cadre Juridique & Gouvernance — API Publique Ceilow (v1)

Document preparatoire de gouvernance produit, juridique et conformite reglementaire pour l'exploitation de l'API Publique Ceilow (`v1`) en Republique du Benin et dans l'espace OHADA.

---

## 1. Homologation SFE & Obligations Fiscales DGI Benin (e-MECeF)

1. **Perimetre technique de l'API** : L'API Ceilow v1 agit exclusivement comme passerelle securisee utilisant le jeton fiscal officiel du contribuable (`mecef_token_encrypted`, chiffre AES-256-GCM avec AAD par entreprise), sans jamais partager ni mutualiser de jeton entre entreprises distinctes.
2. **Checklist d'homologation SFE avant ouverture Production multi-clients** :
   - Validation du flux en deux etapes DGI (`POST /api/invoice` puis `PUT /api/invoice/{uid}/confirm`) et de la reprise idempotente via `GET /api/invoice/{uid}` sans re-creation de UID.
   - Presence obligatoire des mentions legales beninoises sur PDF/ticket 80 mm (IFU 13 chiffres, NIM, Code MECeF/DGI, compteurs FV/FA/EV/EA, QR code officiel `mecef.impots.bj/verify`, AIB 1%/5% et groupes de taxation A..F).
   - Interdiction de toute modification ou suppression physique d'une facture certifiee (`422 INVOICE_IMMUTABLE`), toute rectification passant exclusivement par une facture d'avoir plafonnee (`credit_note`).
   - Distinction stricte et visuelle en Sandbox via le filigrane diagonal `SIMULATION — SANS VALEUR FISCALE`.

---

## 2. Projet de Conditions Generales d'Utilisation (CGU API v1)

- **Eligibilite Production** : L'acces `clw_live_...` est subordonne a un IFU beninois valide (13 chiffres) et a la verification prealable de la connexion DGI e-MECeF par un `owner` ou `admin`.
- **Responsabilite des cles & secrets** : Les cles API (`clw_live_...`, `clw_test_...`) et secrets HMAC webhook (`whsec_...`) ne sont affiches qu'une seule fois a la creation. Le client reste responsable de leur stockage securise, de l'usage eventuel de `ip_allowlist` et de la revocation immediate en cas de compromission.
- **Quotas & Disponibilite** : 120 requetes/minute et 500 factures/jour en Sandbox ; 240 requetes/minute en Production (ajustables contractuellement). Ceilow se reserve le droit de suspendre un acces (`Company.is_suspended`) en cas d'abus, de tentative d'attaque SSRF ou de non-conformite fiscale manifeste.
- **Partenaires SaaS Connect (OAuth 2.0)** : L'ouverture du endpoint `POST /api/v1/partner/companies` est strictement reservee aux editeurs disposant du statut `is_verified = true` et d'un contrat partenaire signe.

---

## 3. Avenant de Sous-Traitance / DPA (Code du Numerique Benin & APDP)

Conforme a la **Loi n° 2017-20 du 20 avril 2018 portant Code du Numerique en Republique du Benin** (Livre V relatif a la protection des donnees a caractere personnel) et aux recommandations de l'**APDP** :

1. **Roles** : L'entreprise cliente agit en qualite de **Responsable du traitement** des donnees clients/fournisseurs transmises via l'API ; **Digiplex Agency / Ceilow** intervient en qualite de **Sous-traitant** pour l'hebergement, la certification e-MECeF et la tenue comptable SYSCOHADA.
2. **Finalites strictes** : Facturation normalisee DGI, tenue comptable SYSCOHADA, suivi des encaissements et emission des webhooks configures par le client. Aucune exploitation commerciale tierce des donnees API.
3. **Securite & Chiffrement** :
   - Chiffrement au repos des jetons fiscaux DGI et secrets webhook en AES-256-GCM avec isolation par entreprise (AAD).
   - Hachage unidirectionnel des cles API et codes OAuth (SHA-256 / HMAC).
   - Piste d'audit immuable (`AuditLog`) tracant acteur, horodatage, IP et identifiant de requete (`X-Request-Id`).
4. **Notification des violations** : En cas d'incident de securite affectant des donnees personnelles ou fiscales, Ceilow notifie les Dirigeants (`owner`/`admin`) concernes dans un delai maximum de **48 heures** afin de permettre toute notification requise aupres de l'APDP.

---

## 4. Politique de Conservation & Purge des Donnees

| Categorie de donnee | Duree de conservation | Mecanisme technique |
|---|---|---|
| Factures certifiees, avoirs, PDF R2 immuables, ecritures validees, `MecefLog`, `AuditLog` | **10 ans** (obligation fiscale OHADA / DGI) | Archivage immuable, aucune suppression physique en Production |
| Journaux d'appels API (`ApiCallLog`) | **90 jours** glissants | Purge automatique executee par `/api/cron/api-worker` |
| Verrous `IdempotencyRecord` et codes `PartnerAuthCode` | **24 heures** / **5 minutes** | Expiration TTL + purge cron |
| Donnees des entreprises fantomes Sandbox inactives | **45 jours** d'inactivite (ou reset manuel) | `purgeInactiveSandboxes` / `resetSandboxCompany` |
