# Feature Specification: Contrôle d'accès, facturation dédiée et quotas de l'API Ceilow

**Feature Branch**: `003-api-billing-access`

**Created**: 2026-12-13

**Status**: Draft

**Input**: Séparation de l'accès et de la facturation de l'API par rapport à l'abonnement logiciel Ceilow (offre financière DIGIPLEX SARL / WORLD DIGITAL TECHNOLOGIE du 11/12/2026), environnement de test (Sandbox) accessible librement dès l'inscription avec garde-fou anti-abus (500 factures simulées/jour), Production verrouillée par demande d'accès approuvable/révocable par le Super-Admin, tarification et quotas configurables client par client, preuve de règlement par capture et supervision API complète côté Super-Admin, dans une interface claire et compréhensible même pour un non-développeur.

## Clarifications

### Session 2026-12-13

- Q: Que se passe-t-il à la fin des 7 jours d'essai Production sans règlement confirmé ou en cas d'impayé ? → A: Période de grâce de 3 jours calendaires avec alertes (client et partenaire) sans coupure de caisse, suivie d'une suspension automatique des appels API Production à J+10 (ou J+3 après échéance impayée) tant qu'aucun paiement ou dérogation Super-Admin n'est enregistré ; les factures déjà certifiées restent consultables.
- Q: Comment cohabitent les abonnements logiciels Ceilow existants et le forfait API ? → A: Le forfait API est toujours facturé en module indépendant par défaut (même pour les clients SaaS Pro, Entreprise ou Cabinet), avec montant librement ajustable par le Super-Admin (y compris à 0 FCFA si offert à un client).
- Q: Comment le règlement de l'abonnement API est-il enregistré pour activer ou prolonger l'accès en Production ? → A: En attendant les passerelles de paiement en ligne, le client règle sur les coordonnées officielles affichées (numéro Mobile Money / compte bancaire configurables côté administration) et soumet dans Intégrations la capture du paiement et la référence de transaction ; le Super-Admin vérifie et clique sur Valider (ce qui démarre/prolonge l'abonnement, réactive l'accès si besoin et stoppe immédiatement les rappels de paiement) ou Refuser avec motif.
- Q: Au moment de la mise en ligne du verrouillage Production, comment traiter les entreprises déjà inscrites sur Ceilow ? → A: Autoriser automatiquement uniquement les entreprises ayant déjà au moins une clé API Production active (ou un lien partenaire actif), et verrouiller la Production par défaut pour toutes les autres entreprises existantes ainsi que tous les nouveaux inscrits.
- Q: Faut-il laisser l'environnement Sandbox accessible librement ou le masquer avant approbation Super-Admin ? → A: Sandbox ouvert librement dès l'inscription sans demande d'autorisation (0 FCFA, garde-fou 500 factures simulées/jour, révocable uniquement par le Super-Admin en cas d'abus) et Production strictement verrouillée derrière demande, approbation Super-Admin, tarification par client et preuve de paiement ; interface sobre et compréhensible même pour un non-développeur ou débutant.
- Q: Lorsqu'un partenaire Option A déjà autorisé rattache un nouvel établissement, faut-il une validation préalable ou un nouvel essai gratuit ? → A: Non. L'essai gratuit de 7 jours est unique et démarre à la première clé Production du partenaire ; tout établissement ajouté pendant cette fenêtre en profite jusqu'à son terme. Passé ce délai, un nouvel établissement obtient sa clé immédiatement, sans validation préalable ni nouvel essai, et dépose sa preuve de paiement ; le Super-Admin vérifie ensuite et peut révoquer la clé de cet établissement précis si le paiement n'est pas valide.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Sandbox immédiat sans autorisation et Production verrouillée par demande d'accès (Priority: P1)

Un gérant d'entreprise, un commerçant non-technique, un développeur ou un intégrateur crée un compte Ceilow et se rend dans la rubrique Intégrations. L'interface lui explique en termes simples, sans surcharge visuelle, la différence entre le **Mode Test (Sandbox)** gratuit pour essayer et le **Mode Réel (Production)** qui certifie les vraies factures auprès de la DGI. Dès le premier jour, il peut utiliser le Mode Test (Sandbox) librement sans autorisation préalable. En revanche, tout ce qui concerne le Mode Réel (création de clés Production, notifications sortantes Production) reste verrouillé et masqué tant que l'administration Ceilow n'a pas approuvé sa demande. Un bouton clair « Demander l'accès Production » lui présente la grille tarifaire et recueille son besoin (usage prévu, volume mensuel estimé, commentaire).

**Why this priority**: Permet aux intégrateurs de tester immédiatement en Sandbox sans friction tout en bloquant fermement l'usage commercial réel (Production) tant qu'aucune validation ni tarification Ceilow n'a été approuvée.

**Independent Test**: Peut être testé indépendamment en ouvrant l'espace Intégrations d'une entreprise fraîchement inscrite : vérifier que le bac à sable de test fonctionne tout de suite, que la création de clés Production et les outils Production sont masqués/verrouillés, puis soumettre une demande d'accès Production et contrôler l'affichage du statut « En attente » et la réception de l'alerte côté administration.

**Acceptance Scenarios**:

1. **Given** une entreprise nouvellement inscrite sans autorisation Production, **When** son responsable ouvre la rubrique Intégrations, **Then** une présentation claire et accessible (même à un débutant non-développeur) distingue le Mode Test gratuit (immédiatement disponible) et le Mode Réel verrouillé, et affiche le bouton « Demander l'accès Production » ainsi que la tarification applicable sans exposer de clés ni d'outils Production.
2. **Given** le formulaire de demande d'accès Production rempli (type d'intégration, volume mensuel estimé, commentaire éventuel), **When** l'utilisateur valide sa demande, **Then** la demande passe au statut « En attente d'examen », l'utilisateur voit ce statut clairement et l'équipe d'administration Ceilow reçoit une notification immédiate par e-mail.
3. **Given** une demande rejetée ou une autorisation Production retirée par l'administration, **When** l'entreprise consulte la rubrique Intégrations, **Then** les outils Production restent masqués, le motif du refus ou du retrait est affiché clairement et l'utilisateur peut déposer une nouvelle demande si son contexte évolue.

---

### User Story 2 - Validation, rejet, révocation et tarification personnalisée par le Super-Admin (Priority: P1)

Dans un tableau détaillé dédié aux demandes et accès API, le Super-Admin Ceilow consulte chaque entreprise demanderesse (nom, IFU, contact, usage déclaré, volume estimé, date, statut). Pour chaque dossier, il peut : accepter la demande d'accès Production, la rejeter avec un motif, configurer à tout moment pour ce client précis le montant du forfait mensuel (13 000 FCFA TTC par défaut), le tarif annuel (130 000 FCFA TTC par défaut), le volume mensuel inclus (5 000 factures par défaut), le tarif unitaire de dépassement (3 FCFA TTC par défaut), le mode de facturation (direct établissement ou centralisé partenaire) et le plafond Sandbox, ou encore retirer (révoquer) à tout moment une autorisation Production précédemment accordée (et couper aussi le Sandbox uniquement en cas d'abus).

**Why this priority**: Donne à Ceilow le contrôle commercial complet exigé pour qualifier chaque prospect B2B, adapter les tarifs aux boulangeries, PME ou enseignes multi-sites et couper immédiatement un accès si nécessaire.

**Independent Test**: Peut être testé depuis l'espace Super-Admin en acceptant une demande Production avec un forfait mensuel personnalisé, en vérifiant le déblocage des outils Production dans Intégrations, puis en retirant cette autorisation et en confirmant le blocage immédiat des appels Production et le re-masquage des outils Production.

**Acceptance Scenarios**:

1. **Given** une demande d'accès Production en statut « En attente » dans le tableau détaillé Super-Admin, **When** l'administrateur clique sur « Accepter » et règle le forfait mensuel (par exemple 13 000 FCFA TTC/mois ou un tarif sur devis), le volume mensuel inclus et le mode de facturation, **Then** la demande passe au statut « Approuvée » et l'espace Intégrations débloque le Mode Réel (Production) avec les conditions configurées pour ce client.
2. **Given** une entreprise dont l'autorisation API Production avait été acceptée précédemment, **When** le Super-Admin retire l'autorisation en saisissant un motif, **Then** toutes ses clés et appels Production sont immédiatement bloqués, les outils Production disparaissent de son écran Intégrations, la décision est journalisée et ses factures déjà certifiées ainsi que sa comptabilité web restent intactes.
3. **Given** une demande rejetée par le Super-Admin avec un motif explicite, **When** la décision est enregistrée, **Then** la demande passe au statut « Rejetée », le demandeur est averti et la Production reste bloquée.

---

### User Story 3 - Sandbox gratuit avec garde-fou anti-abus et essai Production de 7 jours unique par IFU + validation de paiement (Priority: P1)

L'environnement de test Sandbox reste gratuit et sans limite de durée pour toute entreprise non bloquée pour abus, avec un garde-fou technique plafonné à 500 factures simulées par jour par établissement (ajustable par le Super-Admin). Une fois l'accès Production accepté par le Super-Admin et les prérequis fiscaux validés (IFU valide à 13 chiffres et jeton e-MECeF DGI vérifié), l'activation de la première clé Production démarre un essai gratuit unique de 7 jours calendaires (verrouillé par IFU). Pour activer ou renouveler ensuite son abonnement, le client règle sur les coordonnées officielles affichées et soumet sa capture d'écran de paiement avec sa référence de transaction ; dès que le Super-Admin clique sur « Valider », l'abonnement démarre ou est prolongé et les rappels de paiement s'arrêtent.

**Why this priority**: Concilie l'adoption fluide des intégrateurs en test gratuit, la monétisation rigoureuse protégée contre les doublons de comptes par IFU, et un encaissement vérifié sans attendre de passerelle de paiement tierce.

**Independent Test**: Peut être testé en créant une clé Sandbox dès l'inscription (jusqu'au plafond de 500/jour), puis après approbation Production, en démarrant l'essai unique de 7 jours, en soumettant un justificatif de paiement (capture + référence) et en vérifiant sa validation côté Super-Admin.

**Acceptance Scenarios**:

1. **Given** une entreprise inscrite utilisant le Sandbox, **When** elle émet jusqu'à 500 factures simulées sur une journée calendaire, **Then** les factures sont générées gratuitement avec mention de simulation sans valeur fiscale, et un dépassement le même jour est bloqué proprement jusqu'au lendemain (sauf relèvement exceptionnel du plafond par le Super-Admin).
2. **Given** un établissement approuvé en Production avec un IFU valide à 13 chiffres et un jeton e-MECeF vérifié, **When** il crée sa première clé de Production, **Then** son essai gratuit de 7 jours calendaires démarre automatiquement avec affichage clair de la date d'échéance (sauf si cet IFU a déjà consommé un essai gratuit par le passé).
3. **Given** un client arrivant en fin d'essai ou à échéance qui dépose une capture d'écran et une référence de paiement vers les coordonnées affichées, **When** le Super-Admin vérifie et clique sur « Valider », **Then** l'abonnement mensuel (ou annuel) démarre ou est prolongé immédiatement, toute suspension/grâce est levée et plus aucun rappel de paiement n'est envoyé pour la période réglée.

---

### User Story 4 - Continuité de caisse garantie et comptabilisation du dépassement (Priority: P2)

Une boulangerie ou un commerce utilisant une caisse reliée à l'API dépasse ponctuellement le volume mensuel inclus dans son forfait (5 000 factures certifiées par défaut). La certification DGI continue sans aucune interruption sur la caisse, et chaque facture certifiée au-delà du quota inclus est comptabilisée en dépassement au tarif unitaire configuré pour cet établissement (3 FCFA TTC par défaut).

**Why this priority**: En point de vente, une coupure de caisse à la 5 001e facture est inacceptable commercialement pour le commerçant et son éditeur logiciel.

**Independent Test**: Peut être testé en franchissant le quota mensuel inclus en Production et en confirmant que les factures suivantes continuent d'être certifiées tout en incrémentant le compteur et le montant estimé de dépassement.

**Acceptance Scenarios**:

1. **Given** un établissement ayant atteint son volume mensuel inclus (par défaut 5 000 factures certifiées), **When** une nouvelle facture est soumise en Production, **Then** la certification e-MECeF réussit sans blocage et le compteur de dépassement augmente de 1 facture (3 FCFA TTC par défaut).
2. **Given** le franchissement de 80 % puis 100 % du volume inclus mensuel pour la première fois dans le mois, **When** la facture correspondante est certifiée, **Then** une notification informative est envoyée au responsable (et au partenaire si facturation centralisée) rappelant la continuité de service et le tarif du dépassement.

---

### User Story 5 - Cockpit complet de supervision API Super-Admin et Option A / Option B (Priority: P2)

Le Super-Admin Ceilow dispose d'une vue complète pour tout suivre concernant l'API : file et historique des demandes d'accès Production (acceptées, rejetées, révoquées), détail et édition du forfait mensuel/annuel et des quotas par entreprise, vérification des preuves de paiement (capture + référence), facturation centralisée par partenaire (Option A, regroupant plusieurs établissements actifs) ou directe par établissement (Option B), consommation mensuelle exacte (factures certifiées incluses, dépassement, montant à facturer par client et par partenaire), suivi en temps réel de l'activité API (clés actives, appels, erreurs, livraisons webhooks en échec) et alertes. Côté client autorisé, l'espace Intégrations affiche clairement et simplement son contrat, sa consommation mensuelle et ses outils techniques.

**Why this priority**: Permet au gérant de Ceilow de piloter l'ensemble de l'activité API commerciale, financière et technique depuis un seul tableau de bord.

**Independent Test**: Peut être testé depuis le back-office Super-Admin en contrôlant la visibilité des demandes, des paramètres tarifaires éditables par client, des preuves de paiement, du calcul consolidé Option A / Option B et des journaux d'appels/erreurs.

**Acceptance Scenarios**:

1. **Given** plusieurs établissements rattachés à un partenaire en Option A et des établissements indépendants en Option B, **When** le Super-Admin ouvre le suivi API mensuel, **Then** il consulte le montant mensuel exact à facturer par partenaire (somme des forfaits actifs + dépassements) et par établissement direct, tout en excluant les comptes restés uniquement en Sandbox ou encore en essai gratuit de 7 jours.
2. **Given** un incident ou une hausse d'activité chez un client API, **When** le Super-Admin inspecte la fiche de cet établissement dans le pilotage API, **Then** il voit immédiatement ses clés actives, son débit par minute, ses appels récents, ses erreurs éventuelles, l'état de ses notifications sortantes et ses actions de modération (modifier forfait/plafond, valider un paiement, suspendre ou révoquer l'accès).

---

### Edge Cases

- Que se passe-t-il si une entreprise utilise abusivement le Sandbox (exemple : création massive de données ou tentatives de saturation répétées) ? Bien que le Sandbox soit ouvert par défaut dès l'inscription, le Super-Admin peut également suspendre ou révoquer l'accès Sandbox d'un compte abusif depuis la console de supervision.
- Que se passe-t-il si une facture échoue à la DGI ou reste en brouillon en Sandbox ? Seules les factures effectivement certifiées en Production entrent dans le décompte mensuel facturable ; les échecs, devis, brouillons et factures Sandbox ne consomment jamais le forfait payant.
- Que se passe-t-il en cas de retrait d'autorisation Production (révocation) ou d'expiration après les 3 jours de grâce ? Les appels Production et la création de clés Production sont coupés immédiatement, les factures déjà certifiées restent accessibles dans l'espace Facturation web, et le relevé mensuel conserve la consommation réalisée jusqu'à la date d'arrêt.
- Quelle différence entre le garde-fou de débit instantané par minute (ex. 120 ou 240 requêtes par minute) et les quotas de facturation ? Le débit par minute protège uniquement le serveur contre les boucles infinies instantanées et repart automatiquement à zéro après 60 secondes ; il ne limite jamais le volume mensuel ni le droit d'émettre les 5 000 factures du forfait (ou 500/jour en Sandbox).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Le système MUST laisser l'environnement de test (Sandbox) accessible dès l'inscription sans demande d'autorisation préalable, tout en verrouillant et masquant l'ensemble des outils Production (création et gestion de clés Production, notifications sortantes Production) tant que l'entreprise ne possède pas une autorisation Production approuvée par l'administration Ceilow.
- **FR-002**: Tant que la Production n'est pas autorisée, l'espace Intégrations MUST présenter clairement la tarification de l'API (Sandbox gratuit avec garde-fou 500 factures/jour, essai Production 7 jours offerts, forfait 13 000 FCFA TTC/mois ou 130 000 FCFA TTC/an pour 5 000 factures, dépassement 3 FCFA TTC/facture, conditions partenaire multi-sites) et un bouton permettant de soumettre une demande d'accès Production.
- **FR-003**: Le système MUST enregistrer chaque demande d'accès Production avec les informations métier utiles (entreprise, demandeur, IFU, usage visé, volume mensuel estimé, commentaire, date et statut) et notifier immédiatement les administrateurs Ceilow par e-mail lors de chaque soumission.
- **FR-004**: Le système MUST permettre au Super-Admin, depuis un tableau détaillé des demandes et accès API, d'accepter une demande d'accès Production (sous réserve des conditions qu'il paramètre), de la rejeter avec motif, de modifier à tout moment les paramètres d'un client autorisé, ou de retirer (révoquer) à tout moment une autorisation Production précédemment accordée (et, en cas d'abus avéré, de couper aussi le Sandbox).
- **FR-005**: Lors du retrait (révocation) ou de la suspension de l'autorisation Production par le Super-Admin, le système MUST invalider immédiatement les clés et appels API Production de l'entreprise concernée et masquer à nouveau les outils Production dans Intégrations (en affichant le motif), sans altérer la comptabilité web ni les factures déjà certifiées.
- **FR-006**: Le système MUST permettre au Super-Admin de configurer individuellement par entreprise (et par partenaire) : le montant du forfait mensuel (13 000 FCFA TTC par défaut), le tarif annuel (130 000 FCFA TTC par défaut), le volume mensuel inclus (5 000 factures par défaut), le tarif unitaire de dépassement (3 FCFA TTC par défaut), le plafond journalier Sandbox (500 par défaut) et le mode de facturation (Option A centralisée partenaire ou Option B directe établissement).
- **FR-007**: Le système MUST séparer strictement l'abonnement au logiciel comptable web Ceilow du droit d'accès et de facturation de l'API.
- **FR-008**: L'environnement Sandbox MUST rester gratuit, sans limite de durée commerciale, et protégé par un garde-fou journalier de 500 factures simulées par jour par établissement (modifiable au cas par cas par le Super-Admin), sans aucune valeur fiscale et sans facturation.
- **FR-009**: À l'issue de la période d'essai gratuite de 7 jours sans règlement confirmé (ou en cas d'échéance mensuelle/annuelle impayée), le système MUST appliquer une période de grâce de 3 jours calendaires avec alertes au client et au partenaire sans couper la caisse, suivie d'une suspension automatique des appels API Production à expiration de la grâce tant qu'aucun règlement ou dérogation Super-Admin n'est validé ; les factures déjà certifiées restent intégralement consultables et téléchargeables.
- **FR-010**: Le forfait API MUST toujours être facturé en module indépendant des abonnements logiciels Ceilow (Gratuit, Pro, Entreprise, Cabinet) par défaut, tout en permettant au Super-Admin d'ajuster librement le tarif mensuel ou annuel d'un établissement précis (y compris à 0 FCFA lorsqu'une exonération commerciale est accordée).
- **FR-011**: Le système MUST exiger un IFU valide à 13 chiffres et une vérification réussie du jeton e-MECeF DGI avant de débloquer la création d'une clé de Production, et accorder une période d'essai gratuite unique de 7 jours calendaires par IFU lors de la première activation Production.
- **FR-012**: Le système MUST garantir la continuité de service en Production au-delà du quota mensuel inclus (aucun blocage sur dépassement de volume) et comptabiliser automatiquement chaque facture certifiée supplémentaire au tarif unitaire configuré pour l'établissement.
- **FR-013**: Le système MUST comptabiliser exclusivement les factures officiellement certifiées en Production dans le décompte mensuel facturable (excluant brouillons, devis, rejets DGI et factures Sandbox), et calculer séparément les relevés en Option A (consolidés par partenaire) et en Option B (directs par établissement).
- **FR-014**: Le système MUST afficher aux entreprises autorisées en Production, dans l'espace Intégrations, l'état de leur autorisation, leur tarif mensuel/annuel configuré, la date d'échéance ou de fin d'essai, le suivi en temps réel des factures certifiées du mois, le dépassement éventuel et leurs outils API.
- **FR-015**: Le système MUST offrir au Super-Admin un cockpit complet de suivi API regroupant : la file et l'historique des demandes, l'état et l'édition tarifaire de chaque client/partenaire, la vérification des justificatifs de paiement, le relevé mensuel facturable (forfaits + dépassements), l'activité en temps réel (clés actives, appels, erreurs, échecs de notifications sortantes) et les alertes de consommation ou d'expiration.
- **FR-016**: Le système MUST envoyer des notifications automatiques aux responsables concernés lors des étapes clés : nouvelle demande soumise (vers l'admin), demande acceptée/rejetée/révoquée (vers l'entreprise), justificatif de paiement soumis/validé/refusé, franchissement de 80 % et 100 % du volume inclus mensuel, et J-2 / J-1 avant la fin de l'essai gratuit de 7 jours ou durant les 3 jours de grâce.
- **FR-017**: Le système MUST tracer de façon immuable toute décision et modification de droit, de tarif ou de paiement API (demande, acceptation, rejet, révocation, modification de forfait/quota, preuve de paiement validée/refusée, suspension, réactivation).
- **FR-018**: Le système MUST permettre au client (ou partenaire) de consulter les coordonnées de paiement officielles configurables par l'administration (numéro Mobile Money, nom du titulaire, compte bancaire) et de soumettre un justificatif de règlement comprenant la capture d'écran du paiement, la référence de transaction, le canal et la périodicité choisie (mensuelle ou annuelle). Le Super-Admin MUST pouvoir visualiser la capture et la référence dans sa console, puis **Valider** le paiement (démarrant ou prolongeant la période active de 1 ou 12 mois, levant toute grâce ou suspension et stoppant immédiatement les relances de paiement) ou le **Refuser** avec un motif communiqué au client.
- **FR-019**: Lors de la mise en service initiale, le système MUST conserver automatiquement l'autorisation API Production des entreprises disposant déjà d'au moins une clé API Production active ou d'un lien partenaire actif afin d'éviter toute coupure sur les pilotes en cours, et appliquer le verrouillage Production par défaut à toutes les autres entreprises existantes ainsi qu'à tous les nouveaux comptes.
- **FR-021**: Pour un partenaire Option A déjà autorisé, le système MUST permettre de créer immédiatement la clé Production d'un nouvel établissement sans validation préalable du Super-Admin et sans nouvel essai gratuit. L'essai de 7 jours est unique et rattaché à la première activation Production du partenaire : tout établissement ajouté pendant cette fenêtre est gratuit jusqu'à son terme. Une fois la fenêtre écoulée, chaque nouvel établissement est en statut « Paiement à vérifier » dès sa création et son partenaire dépose la preuve de paiement correspondante ; le Super-Admin la vérifie ensuite et peut révoquer uniquement la clé de cet établissement (sans toucher aux autres) si le paiement n'est pas valide.
- **FR-020**: L'espace Intégrations MUST rester sobre, sans surcharge visuelle, et formulé en langage simple compréhensible par un dirigeant non-développeur ou un débutant (distinction explicite en une phrase entre « Mode Test / Sandbox » sans valeur fiscale et « Mode Réel / Production » certifié DGI, parcours guidé étape par étape sans jargon technique inutile).

### Key Entities

- **Demande et Autorisation d'Accès API**: Représente le statut d'habilitation d'une entreprise pour la Production API (non demandée, en attente, approuvée, rejetée, révoquée) ainsi que l'état éventuel de blocage Sandbox pour abus, les informations saisies par le demandeur, les motifs de décision et les métadonnées d'audit.
- **Contrat et Tarification API Client**: Contient les conditions commerciales propres à un établissement (mode de facturation directe ou rattachée à un partenaire, forfait mensuel en FCFA TTC, forfait annuel en FCFA TTC, quota mensuel inclus, prix unitaire de dépassement, plafond journalier Sandbox, statut d'essai 7 jours unique par IFU et cycle d'abonnement).
- **Justificatif de Paiement API**: Représente une preuve de règlement soumise par un client ou partenaire (capture d'écran archivée, référence de transaction, canal Mobile Money ou virement, montant attendu, période mensuelle ou annuelle, statut En attente / Validé / Refusé, motif de refus et horodatage de validation).
- **Partenaire Commercial (Option A)**: Regroupe les établissements rattachés sous une facturation centralisée auprès d'un éditeur tiers et consolide leurs forfaits et dépassements mensuels.
- **Relevé de Consommation Mensuelle API**: Enregistre par établissement et par mois calendaire les factures certifiées en Production, le volume inclus consommé, le volume en dépassement et les montants facturables correspondants.

### Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100 % des nouveaux comptes inscrits sur Ceilow peuvent tester librement en Sandbox en moins de 2 minutes sans demande préalable, tandis que 100 % des outils et clés Production restent verrouillés tant que le Super-Admin n'a pas approuvé leur demande.
- **SC-002**: Le Super-Admin peut accepter (avec configuration du tarif mensuel et des quotas propres au client), rejeter, valider un paiement ou retirer l'autorisation d'une entreprise en moins de 30 secondes, avec prise d'effet immédiate (moins de 1 minute) en cas de révocation.
- **SC-003**: Aucun établissement ayant déjà consommé un essai gratuit de 7 jours en Production pour son IFU ne peut déclencher un second essai gratuit via un nouveau dossier (0 % de doublon d'essai par IFU).
- **SC-004**: 100 % des factures certifiées en Production au-delà du volume inclus mensuel (5 000 par défaut) sont traitées sans erreur ni interruption sur les caisses.
- **SC-005**: L'écart entre le nombre réel de factures certifiées en Production sur le mois calendaire et les montants calculés dans le cockpit de supervision Super-Admin (Option A et Option B) est de 0 facture.
- **SC-006**: 100 % des clients ayant soumis un justificatif de paiement validé par le Super-Admin ne reçoivent plus aucun rappel de paiement dès l'instant de la validation.

## Assumptions

- La grille tarifaire par défaut appliquée à l'ouverture d'une demande acceptée correspond à l'offre financière DIGIPLEX SARL / WORLD DIGITAL TECHNOLOGIE du 11/12/2026 : 13 000 FCFA TTC/mois ou 130 000 FCFA TTC/an par établissement pour 5 000 factures certifiées incluses par mois, 3 FCFA TTC par facture supplémentaire, 7 jours calendaires d'essai gratuit en Production et 500 factures simulées par jour en Sandbox. Le Super-Admin peut modifier librement ces valeurs par établissement ou par partenaire lors de l'approbation ou ultérieurement.
- Le limiteur technique instantané par minute (qui empêche un script défaillant de saturer le serveur et se réinitialise toutes les 60 secondes) reste purement technique et distinct du décompte commercial mensuel et du plafond journalier Sandbox.
- Les canaux de règlement pris en charge pour le forfait API sont le virement bancaire et Mobile Money (MTN Mobile Money, Moov Money, Celtiis Cash), vers les coordonnées officielles configurées par le Super-Admin dans les paramètres système.
