# Guide de validation : Contrôle d'accès, facturation dédiée et quotas de l'API Ceilow

**Feature** : `003-api-billing-access` | **Date** : 2026-12-13

## Prérequis

- Base PostgreSQL accessible (variable `DATABASE_URL`), stockage R2 configuré (`S3_*`), Resend configuré, compte Super-Admin actif.
- Deux entreprises de test sans clé : A (IFU valide, jeton e-MECeF vérifié) et B (nouvelle inscription).
- Un partenaire OAuth2 vérifié (Option A) avec deux établissements.

## Mise en place

1. `npx prisma generate` puis `npx prisma db push` pour créer les nouvelles tables.
2. `npx tsx scripts/backfill-api-access.ts` : migre les comptes ayant déjà une clé live ou un lien partenaire actif.
3. `npx tsc --noEmit` puis `pnpm build` : les deux doivent se terminer avec le code 0.

## Scénarios

| # | Scénario | Résultat attendu | Critère |
|---|----------|------------------|---------|
| 1 | Entreprise B ouvre Intégrations et crée une clé Sandbox | Clé de test créée en moins de 2 minutes, aucune demande préalable ; création d'une clé live refusée (403) | SC-001 |
| 2 | B envoie une demande d'accès Production | Statut « En attente », e-mail reçu par le Super-Admin | SC-001 |
| 3 | Super-Admin accepte avec forfait personnalisé, puis révoque | Outils Production visibles puis de nouveau masqués, appels live refusés en moins d'une minute | SC-002 |
| 4 | Entreprise A crée sa première clé live, puis une seconde entreprise avec le même IFU en crée une | Essai de 7 jours pour la première, aucun second essai pour la seconde | SC-003 |
| 5 | Franchir 5 000 factures certifiées dans le mois | Aucune erreur, compteur de dépassement incrémenté de 1 par facture, alertes 80 % et 100 % reçues | SC-004, SC-005 |
| 6 | Fin d'essai sans paiement | Alertes J-2 et J-1, puis 3 jours de grâce, puis suspension automatique ; factures déjà certifiées toujours lisibles | FR-009 |
| 7 | Dépôt d'une preuve puis « Valider » par le Super-Admin | Période prolongée, état actif, plus aucun rappel envoyé | SC-006 |
| 8 | Partenaire Option A ajoute un établissement dans la fenêtre de 7 jours | Clé immédiate, gratuit jusqu'au terme de l'essai du partenaire | FR-021 |
| 9 | Partenaire Option A ajoute un établissement après la fenêtre | Clé immédiate, statut « Paiement à vérifier », preuve déposée ; refus par le Super-Admin révoque uniquement cet établissement | FR-021 |
| 10 | Dépasser 500 factures simulées en une journée | Refus 429 `SANDBOX_DAILY_LIMIT_REACHED`, reprise le lendemain | FR-008 |
| 11 | Parcourir Intégrations sur mobile (375 px) | Aucun défilement horizontal, cibles tactiles de 44 px, textes sans jargon | FR-020 |

## Contrôles finaux

- Journal d'audit : chaque décision (accepter, refuser, révoquer, valider, refuser un paiement, modifier un tarif) apparaît avec son motif.
- Aucune URL publique ne donne accès à une capture de paiement.
- `X-RateLimit-Remaining` reste indépendant des quotas de facturation.
