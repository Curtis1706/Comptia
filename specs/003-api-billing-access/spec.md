# Feature Specification: Contrôle d'accès, facturation dédiée et quotas de l'API Ceilow

**Feature Branch**: `003-api-billing-access`

**Created**: 2026-12-13

**Status**: Draft

**Input**: Séparation de l'accès et de la facturation de l'API par rapport à l'abonnement logiciel Ceilow (alignée sur l'offre financière DIGIPLEX SARL / WORLD DIGITAL TECHNOLOGIE du 11/12/2026), maîtrise des accès en libre-service après inscription et politique de garde-fou en environnement Sandbox.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Séparation de l'accès API Production et de l'abonnement SaaS Ceilow (Priority: P1)

Un gérant d'entreprise, un éditeur logiciel ou un intégrateur crée un compte Ceilow pour utiliser la comptabilité ou explorer l'espace développeur. Par défaut, son compte ne doit pas pouvoir créer ou utiliser de clés d'API de Production tant qu'il ne dispose pas d'un droit d'accès API Production actif, totalement distinct de son abonnement au logiciel comptable Ceilow. L'espace Intégrations lui présente clairement l'offre tarifaire de l'API, son statut actuel et la démarche pour demander ou activer l'accès Production.

**Why this priority**: Actuellement, toute entreprise nouvellement inscrite ayant validé un IFU et un jeton e-MECeF peut créer immédiatement des clés de Production sans souscription API, ce qui empêche la monétisation distincte du service API.

**Independent Test**: Peut être testé indépendamment en créant un compte d'entreprise avec ou sans abonnement logiciel Ceilow actif, puis en tentant de créer ou d'utiliser un accès API Production sans souscription API active.

**Acceptance Scenarios**:

1. **Given** une entreprise nouvellement inscrite sans droit d'accès API Production actif, **When** son responsable consulte l'espace Intégrations et tente de générer une clé API de Production, **Then** la création est bloquée, les conditions commerciales (essai de 7 jours offerts, forfait 13 000 FCFA TTC/mois ou 130 000 FCFA TTC/an) sont affichées clairement et un parcours de demande ou d'activation lui est proposé.
2. **Given** une entreprise disposant déjà d'un abonnement logiciel Ceilow payant mais sans abonnement API dédié, **When** elle utilise ses fonctionnalités comptables web et essaie ensuite d'activer l'API Production, **Then** son usage logiciel web reste totalement opérationnel mais l'activation de l'API Production requiert la souscription ou l'ouverture du droit API distinct.
3. **Given** une entreprise dont l'accès API Production est suspendu ou expiré, **When** un logiciel tiers appelle l'API en Production, **Then** la requête de certification est refusée avec un motif explicite d'abonnement API inactif, sans altérer l'accès en lecture aux factures déjà émises.

---

### User Story 2 - Accès Sandbox gratuit, sans limite de durée, avec garde-fou anti-abus (Priority: P1)

Un développeur ou un intégrateur souhaite tester et valider son intégration (caisse, boutique en ligne, ERP) avant de passer en réel. Il accède immédiatement et gratuitement à l'environnement de test (Sandbox), sans limite de durée, avec un garde-fou technique plafonné à 500 factures simulées par jour par établissement. Toutes les opérations Sandbox restent strictement isolées des données réelles, sans valeur fiscale et sans facturation.

**Why this priority**: L'offre gratuite et sans contrainte de durée sur le Sandbox est le moteur principal d'adoption par les développeurs et intégrateurs au Bénin, tout en protégeant la plateforme contre les boucles automatisées abusives.

**Independent Test**: Peut être testé en créant une clé de test Sandbox dès l'inscription et en vérifiant qu'il est possible d'émettre jusqu'à 500 factures simulées dans la journée sans frais, puis que le plafond journalier bloque proprement le dépassement jusqu'au lendemain.

**Acceptance Scenarios**:

1. **Given** une entreprise ou un intégrateur nouvellement inscrit sans carte ni paiement initial, **When** il accède à l'espace Intégrations et crée une clé de test Sandbox, **Then** sa clé est utilisable immédiatement sans frais ni date d'expiration commerciale.
2. **Given** un établissement en cours de tests sur Sandbox, **When** il émet jusqu'à 500 factures simulées sur une journée calendaire, **Then** toutes les factures sont générées normalement (avec mention de simulation sans valeur fiscale), et le dépassement au-delà de 500 sur la même journée est refusé avec un message explicatif indiquant la réinitialisation le lendemain.
3. **Given** un compte utilisant uniquement le Sandbox (aucune clé Production activée), **When** le cycle mensuel de facturation s'exécute, **Then** aucun montant n'est facturé pour ce compte.

---

### User Story 3 - Essai gratuit de 7 jours en Production et forfait mensuel/annuel par établissement (Priority: P1)

Lorsqu'un établissement (boulangerie, restaurant, commerce, PME) remplit les prérequis fiscaux (IFU valide à 13 chiffres et jeton e-MECeF DGI vérifié) et active sa première clé de Production, il bénéficie d'une période d'essai gratuite et unique de 7 jours calendaires pour confirmer le fonctionnement en conditions réelles. À l'issue de l'essai, l'abonnement bascule sur le forfait unique de 13 000 FCFA TTC par mois ou 130 000 FCFA TTC par an (soit 2 mois offerts sur engagement annuel), incluant 5 000 factures certifiées par mois.

**Why this priority**: Ce parcours matérialise exactement le déclenchement commercial de l'offre financière DIGIPLEX / World Digital Technologie et protège l'entreprise contre l'exploitation répétée de l'essai gratuit via plusieurs comptes.

**Independent Test**: Peut être testé en vérifiant les prérequis fiscaux d'un établissement, en déclenchant sa première activation Production, en vérifiant le compte à rebours d'essai de 7 jours, puis en contrôlant qu'un second compte créé avec le même IFU ne peut pas obtenir un nouvel essai gratuit.

**Acceptance Scenarios**:

1. **Given** un établissement disposant d'un IFU valide à 13 chiffres et d'un jeton e-MECeF vérifié, **When** son accès API Production est ouvert et qu'il crée sa première clé de Production, **Then** une période d'essai gratuite de 7 jours calendaires démarre automatiquement avec indication claire de la date de fin d'essai.
2. **Given** un établissement ayant déjà consommé un essai gratuit de 7 jours sur Ceilow pour son IFU, **When** un autre compte tente d'activer une première clé Production avec ce même IFU, **Then** aucun nouvel essai gratuit n'est accordé et la souscription immédiate au forfait API est requise.
3. **Given** un établissement choisissant l'engagement annuel au forfait standard, **When** son abonnement annuel est activé, **Then** le montant facturé correspond à 10 mois sur 12 (130 000 FCFA TTC pour 12 mois servis).

---

### User Story 4 - Continuité de caisse garantie et facturation du dépassement de volume (Priority: P2)

Une boulangerie ou un point de vente à fort trafic dépasse occasionnellement les 5 000 factures certifiées incluses dans son forfait mensuel. Le système garantit qu'aucune caisse ni facture client n'est jamais bloquée au moment d'un pic d'activité : la certification e-MECeF continue sans interruption, et chaque facture certifiée au-delà du volume inclus est comptabilisée en dépassement au tarif unitaire de 3 FCFA TTC (ou au tarif négocié pour une enseigne multi-sites).

**Why this priority**: En caisse (boulangerie, restauration, pharmacie), interrompre l'émission des tickets normalisés en plein service est inacceptable commercialement et réglementairement.

**Independent Test**: Peut être testé en simulant un établissement atteignant 5 000 factures certifiées sur le mois en cours, en émettant des factures supplémentaires en Production et en vérifiant qu'elles sont certifiées sans blocage tout en incrémentant le compteur de dépassement à 3 FCFA TTC l'unité.

**Acceptance Scenarios**:

1. **Given** un établissement ayant atteint 5 000 factures certifiées sur le mois calendaire en cours, **When** une nouvelle facture est soumise et certifiée en Production, **Then** la certification réussit sans interruption de service et le compteur de dépassement passe à 1 facture supplémentaire (3 FCFA TTC estimés).
2. **Given** un établissement consommant 80 % puis 100 % de son quota inclus mensuel, **When** ces seuils sont franchis pour la première fois dans le mois, **Then** une alerte informative est envoyée aux responsables concernés rappelant la continuité de service et le tarif unitaire du dépassement.

---

### User Story 5 - Facturation directe ou centralisée partenaire et pilotage Super-Admin (Priority: P2)

Un éditeur partenaire (comme World Digital Technologie) qui équipe plusieurs boulangeries peut choisir entre deux modes de facturation : Option A (facturation centralisée au partenaire selon le nombre d'établissements actifs rattachés et leurs dépassements éventuels) ou Option B (facturation directe à chaque établissement). L'administration Ceilow dispose d'une vue dédiée pour valider ou activer les accès API, choisir le mode de facturation, appliquer des conditions sur devis pour les enseignes multi-sites et consulter le relevé mensuel facturable par partenaire et par établissement.

**Why this priority**: Permet de gérer concrètement le partenariat commercial multi-établissements décrit dans l'offre financière sans bricolage manuel hors système.

**Independent Test**: Peut être testé depuis l'espace Super-Admin en rattachant plusieurs établissements sous un partenaire en Option A (facturation centralisée) et un établissement indépendant en Option B (facturation directe), puis en vérifiant le calcul du relevé mensuel consolidé.

**Acceptance Scenarios**:

1. **Given** un partenaire commercial actif et plusieurs établissements rattachés en Option A (facturation centralisée), **When** l'administrateur Ceilow consulte le relevé mensuel du partenaire, **Then** il visualise la liste des établissements actifs facturables (excluant ceux en Sandbox seul ou encore dans leur essai gratuit de 7 jours), le nombre de forfaits mensuels/annuels à facturer et le total des dépassements éventuels.
2. **Given** une enseigne multi-sites ou un grand compte ayant négocié des conditions sur devis, **When** l'administrateur Ceilow configure un tarif forfaitaire, un volume mensuel inclus ou un prix de dépassement personnalisé pour cette enseigne ou cet établissement, **Then** le tableau de consommation et le relevé mensuel utilisent automatiquement ces conditions personnalisées.
3. **Given** une entreprise utilisant l'API en Production, **When** son responsable consulte l'espace Intégrations, **Then** il visualise sa formule active, la date d'échéance ou de fin d'essai, le nombre de factures certifiées du mois sur le quota inclus, le volume en dépassement et le coût estimé de dépassement.

---

### Edge Cases

- Que se passe-t-il si une facture échoue à la certification e-MECeF ou reste en brouillon en Sandbox ? Seules les factures effectivement certifiées en Production entrent dans le quota mensuel facturable des 5 000 factures ; les brouillons, devis, échecs DGI et factures Sandbox ne consomment jamais le forfait payant.
- Que se passe-t-il si un établissement change d'un abonnement mensuel vers un abonnement annuel, ou passe d'une facturation directe (Option B) à une facturation centralisée partenaire (Option A) en cours de mois ? Le changement est historisé avec date d'effet et l'historique de consommation déjà enregistré sur le mois reste consultable.
- Que se passe-t-il si un client résilie ou voit son accès API suspendu pour impayé ? Les appels de création/validation en Production sont refusés avec un message clair, mais les factures et documents PDF déjà certifiés avant la suspension restent intégralement consultables et téléchargeables depuis l'interface web.
- Que se passe-t-il si un utilisateur ou partenaire dépasse temporairement le garde-fou de 500 factures simulées par jour en Sandbox lors d'un test de charge exceptionnel ? Le Super-Admin peut exceptionnellement relever ce plafond journalier pour un établissement Sandbox donné sans modifier la règle par défaut pour tous les autres comptes.
- Que se passe-t-il si une entreprise a un abonnement logiciel Ceilow valide mais un abonnement API expiré ? L'accès à l'interface web (facturation manuelle, comptabilité, déclarations, consultation des factures) continue de fonctionner normalement ; seul l'usage des clés API Production et des intégrations automatisées associées est restreint.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Le système MUST séparer strictement l'abonnement au logiciel web Ceilow (comptabilité, facturation manuelle, paie, déclarations) du droit d'accès et de facturation de l'API Production.
- **FR-002**: Le système MUST fournir gratuitement et sans limite de durée l'accès à l'environnement Sandbox pour toute entreprise ou tout intégrateur inscrit, avec un garde-fou journalier par défaut de 500 factures simulées par jour et par établissement (réinitialisé chaque jour calendaire).
- **FR-003**: Le système MUST continuer d'exiger un IFU valide à 13 chiffres et une vérification réussie du jeton e-MECeF DGI avant d'autoriser la création ou l'utilisation d'une clé API Production.
- **FR-004**: Le système MUST appliquer le contrôle suivant pour l'ouverture de l'accès API : [NEEDS CLARIFICATION: L'essai gratuit de 7 jours en Production doit-il s'ouvrir après validation manuelle d'une demande par Ceilow, en libre-service immédiat après vérification e-MECeF, ou faut-il aussi valider manuellement l'accès Sandbox ?]
- **FR-005**: Le système MUST accorder une période d'essai gratuite unique de 7 jours calendaires en Production à compter de l'activation de la première clé Production, et empêcher l'obtention d'un nouvel essai gratuit pour un IFU ayant déjà bénéficié de cet essai.
- **FR-006**: Le système MUST gérer le forfait API standard par établissement au tarif de 13 000 FCFA TTC par mois ou 130 000 FCFA TTC par an (10 mois facturés pour 12 mois servis), incluant 5 000 factures certifiées par mois calendaire, ainsi que des conditions personnalisables (sur devis) pour les enseignes multi-sites.
- **FR-007**: Le système MUST garantir la continuité de service au-delà de 5 000 factures certifiées dans le mois (aucun blocage en Production sur dépassement de volume) et comptabiliser automatiquement chaque facture certifiée supplémentaire au tarif unitaire par défaut de 3 FCFA TTC (ou au tarif personnalisé configuré).
- **FR-008**: À l'issue de la période d'essai gratuite de 7 jours sans règlement confirmé ou en cas de retard de paiement mensuel/annuel, le système MUST appliquer la politique de coupure suivante : [NEEDS CLARIFICATION: À l'expiration des 7 jours d'essai sans règlement confirmé, faut-il appliquer une période de grâce de 3 jours avec alertes avant suspension des appels Production, une suspension immédiate à J+7, ou un maintien actif avec suspension manuelle uniquement par le Super-Admin ?]
- **FR-009**: L'articulation commerciale entre les plans logiciels Ceilow existants et le module API MUST suivre la règle suivante : [NEEDS CLARIFICATION: Le forfait API doit-il toujours être facturé en module indépendant (même pour les clients SaaS Pro/Entreprise/Cabinet sauf dérogation manuelle), inclus sans surcoût dans certains plans SaaS hauts, ou accompagné d'un profil de compte dédié API-uniquement ?]
- **FR-010**: Le système MUST prendre en charge deux modes de facturation pour les accès API Production : Option A (facturation centralisée au partenaire commercial pour l'ensemble de ses établissements actifs rattachés) et Option B (facturation directe à chaque établissement), tout en excluant de toute facturation les comptes en Sandbox seul ou sans clé Production activée.
- **FR-011**: Le système MUST comptabiliser exclusivement les factures officiellement certifiées en Production dans le décompte mensuel facturable (excluant brouillons, devis, tentatives rejetées et factures Sandbox).
- **FR-012**: Le système MUST afficher dans l'espace Intégrations de chaque entreprise un suivi clair de son contrat API : statut (Sandbox seul, Essai 7 jours avec date d'expiration, Actif, Grâce, Suspendu), mode de facturation (Direct ou via Partenaire), consommation du mois calendaire par rapport aux 5 000 factures incluses, volume en dépassement et montant estimé du dépassement.
- **FR-013**: Le système MUST offrir aux administrateurs Ceilow une interface de gestion permettant de traiter les demandes d'accès API, d'activer ou suspendre l'accès API Production d'un établissement, de basculer entre facturation directe (Option B) et facturation centralisée partenaire (Option A), d'ajuster les tarifs/volumes sur devis et le plafond Sandbox si besoin, et de consulter/exporter le relevé mensuel facturable par partenaire et par établissement.
- **FR-014**: Le système MUST notifier les responsables concernés (entreprise et/ou partenaire selon le mode de facturation) lors du franchissement de 80 % et 100 % du quota mensuel inclus, à J-2 et J-1 avant la fin de l'essai de 7 jours, ainsi qu'en cas de suspension ou de réactivation de l'accès API.
- **FR-015**: Le système MUST enregistrer de manière immuable chaque événement lié aux droits et à la facturation API (demande, validation, démarrage d'essai, changement de formule ou de partenaire, suspension, réactivation et ajustement manuel de tarif ou de plafond).

### Key Entities

- **Droit et Abonnement API**: Représente le contrat d'accès API distinct d'un établissement (statut du cycle de vie, éligibilité à l'essai unique par IFU, dates d'essai, formule mensuelle ou annuelle, tarif forfaitaire, quota mensuel inclus, tarif unitaire de dépassement, mode de facturation directe ou centralisée).
- **Demande d'Activation API**: Enregistre la sollicitation d'un établissement souhaitant ouvrir l'accès API Production (informations d'usage, volume estimé, choix de facturation, statut de traitement et décision de l'administration).
- **Partenaire Commercial (Facturation Centralisée)**: Représente un éditeur ou intégrateur habilité regroupant plusieurs établissements sous l'Option A (mode de facturation centralisé, conditions commerciales négociées ou dégressives éventuelles, suivi consolidé des établissements actifs).
- **Relevé de Consommation Mensuelle API**: Agrège par établissement et par mois calendaire le nombre de factures certifiées en Production, le volume couvert par le forfait, le nombre de factures en dépassement et les montants dus (forfait + dépassement) à l'échéance.
- **Garde-fou Sandbox**: Représente le suivi quotidien des factures simulées par établissement en environnement de test (plafond journalier par défaut de 500, dérogation éventuelle par l'administration) sans impact financier.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100 % des nouveaux comptes inscrits sur Ceilow sont bloqués pour la création ou l'utilisation de clés API de Production tant qu'un droit d'accès API valide (essai ou abonnement actif) n'est pas ouvert, tandis que 100 % d'entre eux peuvent obtenir une clé Sandbox fonctionnelle en moins de 2 minutes.
- **SC-002**: Aucun établissement disposant déjà d'un essai gratuit consommé pour son IFU ne peut déclencher un second essai gratuit de 7 jours en Production (0 % de doublon d'essai sur un même IFU).
- **SC-003**: 100 % des factures certifiées en Production au-delà du volume mensuel inclus (5 000 par défaut) sont traitées sans erreur de quota ni interruption sur les caisses.
- **SC-004**: L'écart entre le nombre réel de factures certifiées en Production sur un mois calendaire et le relevé mensuel affiché dans l'espace Intégrations ainsi que dans l'outil de facturation administrateur est de 0 facture (100 % d'exactitude).
- **SC-005**: Un administrateur Ceilow peut consulter en moins de 30 secondes le montant mensuel total à facturer à un partenaire (Option A) ou à un établissement indépendant (Option B), incluant forfaits et dépassements à 3 FCFA TTC l'unité.

## Assumptions

- La proposition tarifaire de référence pour le lancement est l'offre financière DIGIPLEX SARL / WORLD DIGITAL TECHNOLOGIE datée du 11/12/2026 : 13 000 FCFA TTC/mois ou 130 000 FCFA TTC/an (10 mois payés pour 12 servis) par établissement pour 5 000 factures certifiées incluses par mois, 3 FCFA TTC par facture supplémentaire, Sandbox gratuit jusqu'à 500 factures simulées par jour, et 7 jours calendaires d'essai gratuit en Production.
- Les modes de règlement acceptés pour l'abonnement API suivent les canaux déjà utilisés par Ceilow au Bénin : virement bancaire et Mobile Money (MTN Mobile Money, Moov Money, Celtiis Cash), selon le rythme mensuel à terme à échoir ou annuel.
- La période de décompte des 5 000 factures incluses et du dépassement éventuel correspond au mois calendaire (du 1er au dernier jour du mois en heure locale du Bénin), et les factures Sandbox ne sont jamais comptabilisées.
- La création et l'édition de factures manuelles depuis l'interface web Ceilow restent régies par l'abonnement logiciel Ceilow et ne consomment pas le forfait API.
