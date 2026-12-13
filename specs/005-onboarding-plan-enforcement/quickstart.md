# Guide de Validation Bout-en-Bout (`quickstart.md`) : `005-onboarding-plan-enforcement`

**Date** : 2026-12-13  
**Branche** : `005-onboarding-plan-enforcement`  
**Objectif** : Verifier sur PostgreSQL et en execution reelle Next.js que le parcours d'inscription en 4 etapes, l'application des limites de forfait, le cycle d'essai 14 jours et la validation Mobile Money fonctionnent sans regression.

---

## 1. Prerequis et migration additive

1. Verifier que `.env` pointe vers la base PostgreSQL cible (`DATABASE_URL` et `DIRECT_URL`) et que `RESEND_API_KEY` ainsi que les variables Cloudflare R2 (`R2_*`) sont renseignees.
2. Appliquer l'evolution Prisma et la migration SQL additive :
   - `npx prisma generate`
   - Executer le script de migration additive SQL sur PostgreSQL pour ajouter les colonnes de `Company`, `Subscription`, `SubscriptionPayment`, `Document`, les 3 valeurs `AdminAuditAction`, et creer la table `SaasIfuTrialRegistry`.
3. Executer le script de rattrapage des entreprises existantes sans abonnement :
   - Apercu sans ecriture : `npx tsx --env-file=.env scripts/backfill-saas-subscriptions.ts --dry-run`
   - Execution reelle : `npx tsx --env-file=.env scripts/backfill-saas-subscriptions.ts`
   - **Resultat attendu** : chaque entreprise live sans ligne `Subscription` recoit un essai `pro / trialing` de 14 jours a compter de la date d'execution et une entree correspondante dans `SaasIfuTrialRegistry` ; une seconde execution affiche `0` entreprise a rattraper (idempotence).

---

## 2. Scenarios de validation fonctionnelle

### Scenario 1 : Inscription 4 etapes & pre-selection depuis `/tarifs` (US1)
1. Ouvrir `/tarifs`, verifier que le toggle est sur Mensuel (ou Annuel), cliquer sur le bouton du **Plan Pro**.
2. Verifier que `/register?plan=pro&freq=monthly` (ou `?plan=pro&freq=yearly`) s'ouvre a l'etape 1 sur 4.
3. Saisir des identifiants avec un champ de confirmation de mot de passe different : verifier le blocage inline sous le champ confirmation et l'impossibilite de passer a l'etape 2.
4. Corriger la confirmation, passer a l'etape 2, remplir raison sociale, forme juridique OHADA, secteur, regime fiscal `simplifie`, IFU neuf a 13 chiffres, taille `2-5` et objectif `invoicing`.
5. Passer a l'etape 3 : verifier que **Plan Pro (essai 14 jours sans carte)** est pre-selectionne, et que le lien devis cabinet/grand groupe pointe vers `/demo`.
6. Recevoir et saisir le code OTP 6 chiffres a l'etape 4, puis valider.
7. **Resultat attendu** : creation atomique en base de `User`, `Company` (`tax_regime = 'simplifie'`, `team_size_range = '2-5'`, `primary_goal = 'invoicing'`), plan comptable SYSCOHADA, `Subscription(plan = 'pro', status = 'trialing')` et `SaasIfuTrialRegistry`.

### Scenario 2 : Plafonds stricts du Plan Gratuit + cas des 20 factures (US2 & Edge Case)
1. Placer un compte de test sur `gratuit / active` (ou s'inscrire en choisissant Plan Gratuit a l'etape 3).
2. Verifier l'etat de `/parametres?tab=billing` : jauge `Factures certifiees ce mois : 0 / 10`.
3. Creer et certifier 10 factures e-MECeF (ou simuler 10 factures `mecef_state = 'confirmed'` dans le mois courant UTC+1, avec `api_key_id = null`, `partner_app_id = null` et `fiscal_profile_id = null`).
4. Tenter d'en certifier une 11e sur `/facturation` :
   - **Resultat attendu** : HTTP `403` avec code `PLAN_LIMIT_REACHED`, aucune requete DGI lancee, modale explicative affichee, mais creation de devis/brouillon et impression/export des 10 factures toujours possibles.
5. Tenter d'inviter un 2e utilisateur via `POST /api/users` :
   - **Resultat attendu** : HTTP `403` (`PLAN_LIMIT_REACHED`, limite `1 / 1`).
6. Cas des 20 factures : placer une entreprise en `pro`, certifier 20 factures sur le mois courant, puis basculer son abonnement en `gratuit`.
   - **Resultat attendu** : les 20 factures restent consultables, imprimables et exportables ; le compteur affiche `20 / 10` et bloque toute nouvelle certification pour ce mois ; en avancant la simulation au 1er du mois suivant (`UTC+1`), le compteur repart a `0 / 10`.

### Scenario 3 : Separation OCR vs depot manuel de pieces (FR-006 / FR-007)
1. Sur un compte `gratuit` ayant deja atteint `10 / 10` scans OCR dans le mois en cours, tenter `POST /api/documents/upload` (OCR actif) puis `POST /api/documents/[id]/retry`.
2. **Resultat attendu** : blocage HTTP `403` `PLAN_LIMIT_REACHED` pour l'extraction OCR, tandis que l'envoi avec `run_ocr=false` archive bien le fichier sur R2 sans bloquer la gestion documentaire manuelle.

### Scenario 4 : Modules Pro en lecture seule + export apres retrogradation (Q1 Option A)
1. Creer 1 bulletin de paie et 1 declaration TVA pendant que l'entreprise est en essai `pro / trialing`.
2. Passer la date de `trial_ends_at` dans le passe et appeler `GET /api/settings/billing` (ou ouvrir `/paie` et `/tva`).
3. **Resultat attendu** : la bascule automatique vers `gratuit / active` s'opere ; `/paie` et `/tva` affichent un bandeau `PlanGateBanner` sans cacher les donnees, les boutons de generation/validation sont verrouilles (HTTP `403` `PLAN_MODULE_LOCKED` cote API), et les exports PDF bulletin / CNSS / TVA restent fonctionnels. Sur un module vide (`Rapprochement`), l'ecran `PlanLockedScreen` s'affiche.

### Scenario 5 : Essai Pro differe en 1 clic & anti-abus IFU (Q4 Option A & FR-005)
1. Inscrire un nouveau compte en choisissant directement le **Plan Gratuit** a l'etape 3 (verifier qu'aucune entree `SaasIfuTrialRegistry` n'est creee).
2. Depuis `/parametres?tab=billing`, cliquer sur « Demarrer mon essai Pro 14 jours » (`POST /api/settings/billing/start-trial`).
3. **Resultat attendu** : activation immediate de l'essai Pro 14 jours et creation de `SaasIfuTrialRegistry`. Une tentative ulterieure avec le meme IFU recoit `trial_eligible = false` / `409 TRIAL_ALREADY_USED`.

### Scenario 6 : Paiement Mobile Money SaaS & revue Super-Admin (Q5 Option A)
1. Depuis `/parametres?tab=billing`, soumettre une preuve Mobile Money (capture PNG + reference unique) vers Plan Pro Mensuel (`15 000 FCFA`).
2. **Resultat attendu** : le justificatif passe en statut `pending`, un e-mail est declenche pour `alhtdharry7@gmail.com` et `firinzegbenitodossou@gmail.com`, et le forfait client ne passe pas encore en `pro / active` tant que l'admin n'a pas valide.
3. Dans `/admin/subscriptions`, previsualiser la capture via `/api/admin/subscriptions/payments/[id]/proof` puis cliquer sur **Valider**.
4. **Resultat attendu** : `Subscription` passe en `pro / active` pour 1 mois, `AdminAuditLog` trace `SUBSCRIPTION_PAYMENT_APPROVE`, et le client recoit son e-mail de confirmation. Tester aussi un refus motive (`SUBSCRIPTION_PAYMENT_REJECT`).

### Scenario 7 : Independence stricte API Production vs SaaS (Edge Case)
1. Sur une entreprise disposant d'un abonnement API Production actif (`clw_live_...`) et d'un abonnement SaaS `gratuit` ayant atteint `10 / 10` factures web, appeler `POST /api/v1/invoices` avec la cle `clw_live_...`.
2. **Resultat attendu** : la facture API est certifiee normalement sans etre bloquee par le quota SaaS `10 / 10`, et n'incremente pas le compteur SaaS.

---

## 3. Controles techniques finaux obligatoires

- Execution de `npx tsc --noEmit` : code de sortie `0`.
- Execution de `pnpm build` : code de sortie `0`, zero warning bloquant.
- Verification visuelle manuelle en responsive : `375px` (mobile), `768px` (tablette), `1280px` (desktop) sur `/register`, `/tarifs`, `/parametres?tab=billing`, `/paie` (banniere lecture seule) et `/admin/subscriptions`.
