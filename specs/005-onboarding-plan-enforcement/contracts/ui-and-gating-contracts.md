# Contrats Interface Utilisateur (UI), Mobile-First & Parcours (`005-onboarding-plan-enforcement`)

**Date** : 2026-12-13  
**Regles visuelles Ceilow** : tokens semantiques uniquement (`primary`, `ink`, `success`, `warning`, `error`, `background`, `background-secondary`, `border`, `text-muted`), police `Inter` avec `tabular-nums` dans l'app, zero emoji, zero glassmorphisme, zero bordure d'accent improvisée, zones tactiles >= `44px`, validation 375px / 768px / 1280px. Avant tout nouveau composant UI complexe (stepper, modale quota, carte forfait), verifier le catalogue via MCP `21st`.

---

## 1. Parcours d'inscription en 4 etapes (`/register` et `/tarifs`)

### 1.1 Pre-selection depuis `/tarifs`
- Bouton **Demarrer gratuitement** -> `/register?plan=gratuit`
- Bouton **Essayer 14 jours gratuitement** (Plan Pro) -> `/register?plan=pro&freq=yearly` ou `/register?plan=pro&freq=monthly` selon le toggle annuel/mensuel actif (`/register` accepte aussi `freq=annual` en alias vers `yearly`).
- Bouton **Contacter l'equipe commerciale** (Entreprise & Cabinet) -> `/demo?sujet=cabinet-entreprise`.

### 1.2 Structure des 4 etapes de `src/app/register/page.tsx`

- **Indicateur de progression constant** (etapes 1 a 4) : barre de progression discrete + libelle « Etape X sur 4 ».
- **Etape 1 : Vos identifiants**
  - Prenom, Nom (grille 2 colonnes sur `>= sm`, empile sur mobile).
  - Adresse email.
  - Mot de passe (oeil afficher/masquer >= 44px, regles inline : 8 car. min, 1 majuscule, 1 chiffre).
  - **Confirmer le mot de passe** (`password_confirmation`, oeil afficher/masquer >= 44px, validation inline immediate des la perte de focus ou soumission, focus automatique sur le champ en erreur).
  - Case a cocher CGU / Confidentialite (zone tactile confortable sans double bascule).
  - Bouton primaire : « Continuer ».
- **Etape 2 : Votre activite et vos besoins**
  - Nom ou Raison sociale.
  - Forme juridique OHADA (`SARL`, `SUARL`, `SAS`, `SA`, `EI`, `SNC`, `SCS`, `GIE`, `COOP`, `ASSOCIATION`).
  - Secteur d'activite principal (`SECTORS_LIST`).
  - **Regime fiscal DGI** : 3 boutons ou selecteur clair avec explication courte :
    - `reel` : Regime du Reel Normal (TVA + bilan complet)
    - `simplifie` : Regime du Reel Simplifie
    - `tps` : Taxe Professionnelle Synthetique (TPS)
  - IFU (13 chiffres) et RCCM (optionnel).
  - **Questions courtes d'onboarding** :
    - Taille de l'equipe (`1`, `2-5`, `6-15`, `16+`).
    - Besoin principal (`Facturation e-MECeF`, `Comptabilite & TVA`, `Paie & RH`, `Gestion complete`).
  - Boutons : « Choisir mon forfait » / « Retour a mes identifiants ».
- **Etape 3 : Choisissez votre forfait**
  - 2 cartes comparatives directes (cote a cote sur desktop, empilees sur mobile, hauteur tactile confort) :
    1. **Plan Gratuit** (`0 FCFA / mois`) : 10 factures DGI e-MECeF/mois, devis, tiers, depot de documents + 10 scans OCR/mois, export CSV/Excel de base, 1 utilisateur.
    2. **Plan Pro** (badge `Essai gratuit 14 jours sans carte`, avec bascule **Mensuel `15 000 FCFA/mois`** / **Annuel `12 500 FCFA/mois`**) : factures DGI illimitees, Paie jusqu'a 10 salaries, TVA DGI, Rapprochement bancaire/MoMo, Comptabilite SYSCOHADA & DSF, 5 collaborateurs, 150 scans OCR/mois.
  - Si `trial_eligible === false` (detecte via IFU apres controle prealable), la carte Essai Pro affiche clairement : « Essai gratuit deja utilise pour cet IFU. Vous pouvez demarrer en Gratuit ou activer le Pro apres inscription. » et pre-selectionne **Plan Gratuit**.
  - Lien discret sous les cartes : « Cabinet comptable ou grand groupe ? Demander un devis » (`/demo`).
  - Bouton : « Recevoir mon code de verification » (declenche `POST /api/auth/register/send-otp`).
- **Etape 4 : Verification e-mail OTP (6 cases)**
  - Rappel de l'adresse e-mail cible + 6 cases `InputOTP` + compteur de renvoi 60 secondes.
  - Soumission finale atomique (`POST /api/auth/register`) puis redirection `/login?registered=true`.

---

## 2. Composants de controle de forfait et experience utilisateur

### 2.1 Hook partage `src/hooks/usePlanCapabilities.ts`
Interroge `GET /api/settings/billing/capabilities` via React Query (`queryKey: ["billing-capabilities"]`, `staleTime: 30_000`) pour tout role authentifie (`owner`, `admin`, `accountant`, `cashier`, `hr`, `expert`, `viewer`) et expose :
- `effectivePlan`, `status`, `trialDaysRemaining`, `trialEligible`, `canManageBilling`.
- `limits` et `usage`.
- `canUseModuleWrite(module)` et `isModuleReadOnly(module)`.
- `openPlanLimitModal(planLimitInfo)` (ou callback global via contexte dans `AppShell` pour transformer automatiquement toute erreur API `403 PLAN_LIMIT_REACHED / PLAN_MODULE_LOCKED` en dialogue explicatif actionable).

### 2.2 `PlanGateBanner` (mode lecture seule sur module Pro avec historique)
Affiche en haut des vues `Paie`, `TVA`, `Rapprochement`, `Comptabilite`, `Reporting` quand `effectivePlan === "gratuit"` et que des donnees historiques existent :
- Message clair sans jargon : « Votre entreprise est sur le Plan Gratuit. Vous pouvez consulter et exporter vos donnees existantes, mais la creation et la validation sont reservees au Plan Pro. »
- Bouton principal : « Demarrer mon essai Pro 14 jours » (si `trialEligible`, appel direct `POST /api/settings/billing/start-trial` avec spinner inline + toast + rafraichissement React Query) ou « Passer au Plan Pro » (vers `/parametres?tab=billing`). Si l'utilisateur n'est pas `owner`/`admin` (`!canManageBilling`), message adapte pour inviter a contacter le dirigeant.

### 2.3 `PlanLockedScreen` (module Pro vide sur Plan Gratuit)
Remplace l'ecran vide lorsque `effectivePlan === "gratuit"` et qu'aucune donnee historique n'existe dans le module :
- Titre, description concrete de ce que permet le module (3 points maximum, icone Lucide `Lock` ou icone metier), et bouton « Demarrer mon essai Pro 14 jours » ou « Passer au Plan Pro ».

### 2.4 `TrialExpiryBanner` dans `AppShell`
- Visible uniquement pendant les 3 derniers jours d'essai (`trialDaysRemaining <= 3` et `status === "trialing"`), ou le jour d'expiration si bascule recente, avec lien direct vers `/parametres?tab=billing`.
- Disparaît automatiquement apres depot/validation d'un paiement ou activation manuelle.

### 2.5 `PlanLimitModal` (depassement de quota sur action directe)
Declenche lorsqu'un utilisateur clique sur « Certifier e-MECeF », « Inviter un collaborateur », « Ajouter un salarie » ou « Lancer l'OCR » au-dela du plafond :
- Indique exactement : compteur (`10 / 10 factures certifiees ce mois-ci` ou `150 / 150 scans OCR`), ce qui reste autorise (ex : consultation, devis, brouillons, depot manuel sans OCR) et la date de remise a zero (`1er du mois suivant`).
- Propose l'action en 1 clic (Essai Pro 14j si eligible ou redirection `/parametres?tab=billing`), ou « Deposer sans OCR » dans `Documents.tsx` quand seule la limite OCR est atteinte.

---

## 3. Evolutions des ecrans existants

- **`AppSidebar.tsx`** : les liens vers les modules Pro ne disparaissent pas ; un badge discret `Pro` (`text-muted`, fond `background-secondary`, aucune bordure ni couleur criarde) indique le statut lorsqu'une entreprise est en Plan Gratuit, afin que l'utilisateur voie la fonctionnalite sans la chercher.
- **`Facturation.tsx`** : compteur mensuel discret pour les comptes en Plan Gratuit (`Factures certifiees ce mois : X / 10`), interception propre de l'erreur `403 PLAN_LIMIT_REACHED` a la validation/conversion e-MECeF.
- **`Documents.tsx`** : affichage du quota OCR du mois (`X / 10` ou `X / 150`), option explicite ou repli propose quand le plafond OCR est atteint pour archiver la piece manuellement (`run_ocr=false`) sans bloquer le classement comptable.
- **`Parametres.tsx` (onglet `Abonnement et facturation`)** :
  - 4 jauges de consommation temps reel (`Factures DGI du mois`, `Collaborateurs`, `Salaries Paie`, `Scans OCR du mois`) avec label explicatif sur chaque jauge.
  - Encart Essai gratuit 14 jours (si `trialEligible && effectivePlan === "gratuit"`).
  - Composant `SaasPaymentProofForm` : selecteur formule (`Pro` / `Entreprise` / `Cabinet`), periodicite (`Mensuel` / `Annuel`), montant pre-rempli en FCFA, coordonnees Mobile Money Ceilow, upload capture/PDF (barre de progression + apercu nom/taille) et reference de transaction, plus suivi du statut `En cours de verification` ou `Refuse (motif)`.
- **`/admin/subscriptions/page.tsx`** :
  - File de verification des preuves Mobile Money SaaS en attente (`En cours de verification`) avec bouton **Voir la capture** (modale dediee), bouton **Valider** et bouton **Refuser** (avec motif obligatoire).
  - Dans le tiroir/modale de gestion client : formulaire de modification des quotas personnalises (`PATCH /api/admin/subscriptions/[companyId]/quotas`).
