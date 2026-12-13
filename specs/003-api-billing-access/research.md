# Research : Contrôle d'accès, facturation dédiée et quotas de l'API Ceilow

**Feature** : `003-api-billing-access` | **Date** : 2026-12-13

Toutes les inconnues de la spécification sont résolues (aucun `NEEDS CLARIFICATION` restant). Les décisions ci-dessous s'appuient sur le code existant lu avant conception : `src/app/api/settings/api-keys/route.ts`, `src/lib/api-v1-auth.ts`, `src/lib/rate-limit.ts`, `src/lib/services/sandbox-provisioner.service.ts`, `src/app/api/admin/api-supervision/route.ts`, `src/app/api/cron/api-worker/route.ts`, `src/lib/storage.ts` et `prisma/schema.prisma`.

## D1. Contrat API dédié, séparé du modèle SaaS `Subscription`

- **Decision** : créer un modèle `ApiAccessSubscription` (une ligne par entreprise) distinct de `Subscription` (plans `gratuit`, `pro`, `entreprise`, `cabinet`).
- **Rationale** : `FR-007` et `FR-010` imposent une séparation stricte. Le modèle `Subscription` existant porte déjà la facturation SaaS et ses relances ; y mélanger l'API provoquerait des rappels croisés et des états ambigus. Le champ `Company.api_plan` (valeur `launch_free`) existe mais est un simple texte sans dates, sans tarif, sans statut : il est conservé tel quel, non utilisé pour la décision d'accès.
- **Alternatives considérées** : étendre `Subscription` avec des colonnes API (rejeté : couple deux cycles de vie différents) ; utiliser `Company.api_plan` (rejeté : pas de dates, pas de tarif par client).

## D2. Sandbox libre, Production verrouillée au niveau de la clé

- **Decision** : le verrou se place dans `POST /api/settings/api-keys` (création de clé `live`) et dans `requireApiAuth` (usage d'une clé `live`). Les clés `test` ne sont jamais soumises à autorisation, sauf blocage Sandbox pour abus posé par le Super-Admin.
- **Rationale** : aujourd'hui `POST /api/settings/api-keys` autorise une clé `live` dès que l'IFU compte 13 chiffres et que `mecef_verified_at` est renseigné. Il suffit d'ajouter la vérification de l'autorisation Production et de l'état de facturation. Le plafond de 500 factures simulées par jour existe déjà (`RATE_LIMITS.v1SandboxDailyInvoices`) ; il devient configurable par client via `sandbox_daily_limit`.
- **Alternatives considérées** : masquer aussi le Sandbox (écarté par l'utilisateur, option B de la question 3) ; verrou uniquement côté interface (rejeté : contournable par appel direct).

## D3. Essai de 7 jours unique par IFU et héritage partenaire

- **Decision** : table `ApiIfuTrialRegistry` avec `ifu` unique. L'essai démarre à la création de la première clé `live` d'un IFU, dans la même transaction que la création de la clé.
- **Règle partenaire (Option A)** : l'essai est rattaché à la première activation Production du partenaire, pas à chaque établissement. Un établissement rattaché pendant la fenêtre de 7 jours est gratuit jusqu'à son terme (`trial_ends_at` hérité). Après la fenêtre, la clé est délivrée immédiatement sans validation ni essai, l'établissement passe en `payment_review` et le partenaire dépose sa preuve de paiement ; le Super-Admin vérifie ensuite et peut révoquer uniquement cet établissement.
- **Rationale** : conforme à la réponse de l'utilisateur sur l'Option A et à `FR-021`. Aucun blocage commercial pour un partenaire qui déploie vite, contrôle a posteriori par le Super-Admin.
- **Alternatives considérées** : validation manuelle par établissement (rejetée par l'utilisateur) ; héritage total sans contrôle de paiement (rejeté : aucun garde-fou financier).

## D4. Comptage exact des factures certifiées et continuité de caisse

- **Decision** : source de vérité = `Invoice` avec `mecef_state = 'confirmed'`, créées via API (`api_key_id` ou `partner_app_id` non nul) dans une clé `live`, sur le mois calendaire en heure du Bénin (UTC+1). Résultat matérialisé dans `ApiMonthlyUsageSnapshot` (une ligne par entreprise et par mois), incrémenté à la confirmation DGI et recalculé par le worker cron pour garantir un écart nul.
- **Rationale** : `SC-004` et `SC-005` exigent zéro blocage et zéro écart. Aucun code de refus n'est lié au volume mensuel : le dépassement ne fait qu'incrémenter `overage_invoices`.
- **Alternatives considérées** : calcul à la volée sur `Invoice` à chaque affichage (rejeté : coûteux au-delà de 5 000 lignes par mois) ; compteur unique sans recalcul (rejeté : dérive possible).

## D5. Cycle de vie de facturation : essai, grâce, suspension

- **Decision** : états `trialing` (7 jours), `grace` (3 jours), `suspended`, `active`. La transition est évaluée à la volée dans `requireApiAuth` (lecture de `trial_ends_at`, `grace_ends_at`, `current_period_end`) et complétée par le worker cron pour les alertes J-2, J-1, entrée en grâce et suspension. La validation d'une preuve de paiement fixe `active`, prolonge la période de 1 ou 12 mois, efface la grâce et remet les compteurs de rappel à zéro.
- **Rationale** : `FR-009` et `SC-006`. L'évaluation à la volée évite toute dépendance à la fréquence du cron : le plan Vercel Hobby ne lance le cron qu'une fois par jour ; Uptime Kuma appelle `/api/cron/api-worker` chaque minute.
- **Alternatives considérées** : état purement calculé par le cron (rejeté : retard de coupure possible) ; coupure immédiate à J+7 (écartée par la question 1, option A).

## D6. Preuves de paiement sur Cloudflare R2, coordonnées configurables

- **Decision** : capture déposée via `storage.uploadFile(buffer, filename, "api-payments/<companyId>", mime)` (image PNG/JPEG/WebP ou PDF, 5 Mo maximum). Lecture exclusivement via une route Super-Admin authentifiée qui relit l'objet par `storage.getFileBuffer`. Les coordonnées de paiement (numéro Mobile Money, titulaire, banque) sont stockées dans `SystemConfig` et modifiables depuis `/admin/api`, jamais figées dans le code.
- **Rationale** : le test réalisé confirme que le bucket R2 `ceilow` répond. Les justificatifs contiennent des données financières : pas d'URL publique.
- **Alternatives considérées** : URL publique R2 (rejetée : fuite de données) ; stockage base64 en base (rejeté : poids).

## D7. Reprise des comptes existants (`FR-019`)

- **Decision** : script idempotent `scripts/backfill-api-access.ts` qui crée un `ApiAccessSubscription` en statut `approved` pour toute entreprise réelle disposant déjà d'une `ApiKey` `live` non révoquée ou d'un `PartnerCompanyLink` actif. Toutes les autres entreprises reçoivent leur ligne à la demande (état `none`).
- **Rationale** : aucun pilote déjà connecté n'est coupé. Pour ces comptes migrés, aucun essai n'est ouvert : ils sont marqués `active` avec `current_period_end` fixé à 30 jours après la migration, ce qui laisse au Super-Admin le temps de régulariser.
- **Alternatives considérées** : tout verrouiller puis ré-approuver à la main (écarté par l'utilisateur, option A de la question 2).

## D8. Ergonomie pour non-développeur (`FR-020`)

- **Decision** : l'onglet Intégrations est réorganisé en deux blocs simples. Bloc « Mode Test (Sandbox) » toujours disponible. Bloc « Mode Réel (Production) » avec un parcours en trois étapes : 1) demander l'accès, 2) essai de 7 jours puis choix mensuel ou annuel, 3) payer et envoyer la preuve. Les outils techniques (clés, webhooks, journaux) restent repliés par défaut. Composants recherchés via MCP `21st` avant tout développement ; couleurs uniquement par tokens, cibles tactiles de 44 px, cartes empilées sous `lg`.
- **Rationale** : constitution Ceilow, principes I et V.
- **Alternatives considérées** : page unique dense avec tous les outils visibles (rejetée : surcharge).

## D9. Notifications

- **Decision** : réutiliser `sendTransactionalEmail` de `src/lib/email.ts` (Resend) pour : nouvelle demande (vers Super-Admin), décision sur demande, preuve soumise (vers Super-Admin), preuve validée ou refusée, alertes 80 % et 100 % du volume, J-2 et J-1 de fin d'essai, entrée en grâce et suspension. Chaque envoi est dédupliqué par un indicateur d'étape stocké sur l'abonnement.
- **Rationale** : Resend est déjà branché. La déduplication évite les doublons si le cron s'exécute plusieurs fois.
