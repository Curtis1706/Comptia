# Feature Specification: Inscription multi-etapes, choix de forfait et application reelle des limites d'abonnement

**Feature Branch**: `005-onboarding-plan-enforcement`  
**Created**: 2026-12-13  
**Status**: Clarified (Ready for Plan)  
**Input**: User description: "pour la creation de compte il doit pas voir confirmer le mot de passe ? un truc multi step pour repondre a des questions et tout je sais pas, choisir aussi son forfait ? est ce que tout fonctionne en fonction du forfait en cours comme il se doit , les limites et tout /speckit-specify"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Inscription guidee en 4 etapes avec confirmation du mot de passe, profil fiscal et choix de forfait (Priority: P1)

Un nouveau dirigeant, commercant, independant ou expert-comptable au Benin ouvre la page d'inscription. Il saisit ses identifiants avec verification de confirmation du mot de passe, complete un questionnaire court sur son entreprise (forme juridique OHADA, secteur d'activite, regime fiscal, taille d'equipe et besoin prioritaire), choisit son forfait de depart (Gratuit ou Essai Pro 14 jours sans carte bancaire, avec lien de contact pour les cabinets et grands comptes), puis valide son adresse e-mail via le code OTP a 6 chiffres. A l'issue de l'inscription, son entreprise, son plan comptable et son abonnement reel correspondant au forfait choisi sont immediatement crees et actifs.

**Why this priority**: Sans confirmation du mot de passe et sans enregistrement d'un abonnement des l'inscription, les erreurs de saisie bloquent la connexion et toutes les entreprises demarrent aujourd'hui sans forfait attache ni personnalisation fiscale.

**Independent Test**: Peut etre entierement teste en parcourant les 4 etapes sur mobile et ordinateur depuis un e-mail neuf et en verifiant qu'une erreur s'affiche si la confirmation differe, que les choix de l'etape 2 et du forfait sont bien enregistres en base, et que le compte demarre immediatement sur la formule choisie apres validation du code OTP a 6 chiffres.

**Acceptance Scenarios**:

1. **Given** un visiteur sur l'etape 1 du formulaire d'inscription, **When** il saisit un mot de passe et une confirmation differente, **Then** un message d'erreur clair s'affiche directement sous le champ de confirmation et empeche de passer a l'etape suivante tant que les deux champs ne sont pas identiques.
2. **Given** un visiteur ayant valide l'etape 1, **When** il arrive a l'etape 2 « Votre activite et vos besoins », **Then** il renseigne sa raison sociale, son IFU (13 chiffres), son RCCM (optionnel), sa forme juridique OHADA, son secteur d'activite, son regime fiscal (Reel normal, Reel simplifie ou TPS), la taille de son equipe et son objectif principal dans Ceilow.
3. **Given** un visiteur ayant clique depuis la page Tarifs sur un forfait precis ou arrivant a l'etape 3 « Choisissez votre forfait », **When** il compare les formules et en selectionne une, **Then** la formule correspondante (Plan Gratuit ou Plan Pro essai 14 jours) est pre-selectionnee ou selectionnable en 1 clic sans demander de carte bancaire, et un lien « Cabinet ou grand groupe ? Demander un devis » reste accessible.
4. **Given** un visiteur qui saisit le code OTP valide a 6 chiffres a l'etape 4, **When** l'inscription est finalisee, **Then** son compte proprietaire, son entreprise (avec son vrai regime fiscal et secteur), son plan comptable initial et sa fiche d'abonnement active sont crees de maniere atomique.

---

### User Story 2 - Application stricte des plafonds et limites du forfait actif (Priority: P1)

Une entreprise connectee utilise Ceilow au quotidien. Chaque action metier soumise a un plafond de forfait (certification de facture e-MECeF dans le mois, ajout d'un collaborateur, ajout ou paie d'un salarie, analyse OCR de justificatifs) est verifiee en temps reel cote serveur selon le forfait actif de l'entreprise. Lorsque le plafond est atteint, l'action est bloquee avec un message explicite indiquant la consommation actuelle, le plafond du forfait et un lien direct vers la mise a niveau, sans perte de donnees existantes.

**Why this priority**: Aujourd'hui aucun quota SaaS n'est verifie cote serveur : une entreprise sur Plan Gratuit peut emettre un nombre illimite de factures certifiees, creer un nombre illimite d'utilisateurs ou de salaries et lancer des OCR sans restriction, rendant la grille tarifaire purement declarative.

**Independent Test**: Peut etre teste de facon isolee en placant une entreprise sur le Plan Gratuit puis en tentant de certifier une 11e facture e-MECeF dans le meme mois ou d'inviter un 2e utilisateur : la 11e certification et le 2e utilisateur doivent etre refuses proprement avec explication et bouton de passage au Plan Pro, tandis que les 10 premieres factures restent consultables et imprimables.

**Acceptance Scenarios**:

1. **Given** une entreprise sur le Plan Gratuit ayant deja 10 factures certifiees DGI e-MECeF sur le mois calendaire en cours, **When** elle tente de certifier une 11e facture, **Then** le systeme bloque la certification, informe qu'elle a atteint 10/10 factures incluses ce mois-ci et lui propose de passer au Plan Pro, tout en lui laissant consulter, imprimer et exporter ses factures existantes et ses brouillons/devis.
2. **Given** une entreprise sur le Plan Gratuit ayant deja 1 utilisateur proprietaire, **When** elle tente d'inviter un 2e collaborateur, **Then** l'invitation est bloquee avec un message precisant la limite (1 utilisateur inclus en Gratuit, 5 en Pro, illimite en Entreprise/Cabinet).
3. **Given** une entreprise sur le Plan Pro ayant deja 10 salaries actifs, **When** elle tente d'ajouter un 11e salarie actif ou d'importer au-dela du plafond, **Then** la creation est bloquee avec indication de la limite de 10 salaries du Plan Pro et proposition de passer en Entreprise/Cabinet.
4. **Given** une facture soumise a la DGI qui echoue (rejet DGI ou erreur reseau avant confirmation) ou un brouillon non certifie, **When** le compteur mensuel est evalue, **Then** seuls les documents effectivement certifies par la DGI dans le mois comptent dans le plafond mensuel.

---

### User Story 3 - Controle d'acces aux modules par forfait et transparence de la consommation (Priority: P2)

Dans l'espace client, les modules disponibles correspondent reellement au forfait actif de l'entreprise, et l'ecran Abonnement et facturation affiche les jauges exactes d'utilisation du mois en cours (factures certifiees, collaborateurs, salaries, scans OCR), les jours restants d'essai gratuit le cas echeant et une action claire pour changer de formule ou deposer un justificatif de reglement.

**Why this priority**: L'utilisateur doit comprendre a tout moment ce que comprend son forfait, ou il se situe par rapport a ses limites et comment debloquer une fonctionnalite, sans surprise ni frustration.

**Independent Test**: Peut etre teste en ouvrant l'espace Abonnement et facturation et le menu de navigation pour un compte Gratuit, un compte en essai Pro et un compte Entreprise/Cabinet, en verifiant que les jauges correspondent aux compteurs reels et qu'un module restreint redirige vers un ecran explicatif clair proposant l'essai ou la mise a niveau.

**Acceptance Scenarios**:

1. **Given** un utilisateur connecte sur l'ecran Parametres > Abonnement et facturation, **When** la page charge, **Then** il voit sa formule, son statut, sa date d'echeance ou fin d'essai, et pour chaque quota applicable une jauge « utilise / plafond » calculee sur ses donnees reelles.
2. **Given** un utilisateur sur un forfait n'incluant pas un module donne, **When** il accede a ce module via le menu ou son URL directe, **Then** il voit une presentation claire de la fonctionnalite verrouillee et un bouton direct pour activer l'essai Pro 14 jours (si eligible) ou passer au forfait superieur, et les routes de donnees associees refusent les operations non autorisees.
3. **Given** un utilisateur souhaitant evoluer vers un forfait superieur ou renouveler son forfait, **When** il clique sur Changer de formule ou Renouveler, **Then** il peut consulter les tarifs mensuel et annuel, deposer sa reference/capture de paiement Mobile Money (ou contacter l'equipe Ceilow sur WhatsApp) pour validation par le Super-Admin.

---

### User Story 4 - Cycle de vie des essais 14 jours, echeances et derogations Super-Admin (Priority: P2)

Une entreprise qui demarre un essai gratuit Pro de 14 jours recoit des alertes avant la fin de l'essai (J-3 et J-1). A l'echeance sans paiement valide, l'acces evolue selon la regle metier prevue sans jamais detruire les donnees ni bloquer l'exportation comptable. Un meme contribuable (meme IFU) ne peut pas enchainer plusieurs essais gratuits de 14 jours en recreant de nouveaux comptes. Le Super-Admin conserve la possibilite d'accorder des tarifs, durees d'essai ou plafonds personnalises a n'importe quelle entreprise depuis le back-office.

**Why this priority**: Protege l'equilibre economique contre les essais gratuits repetes tout en garantissant la conformite OHADA/APDP (acces aux exports) et la souplesse commerciale pour les grands comptes.

**Independent Test**: Peut etre teste en simulant une fin d'essai J-3 / J-1 / J+0 et une seconde inscription avec un IFU ayant deja utilise un essai Pro 14 jours : l'essai ne doit pas etre accorde une deuxieme fois, et le Super-Admin doit pouvoir overrider le forfait ou le plafond manuellement.

**Acceptance Scenarios**:

1. **Given** un IFU ayant deja beneficie d'un essai gratuit Pro de 14 jours sur Ceilow, **When** un utilisateur tente de creer un nouveau compte (ou de redemander l'essai Pro) avec ce meme IFU, **Then** l'essai gratuit de 14 jours n'est pas re-accorde et seule la souscription directe ou le Plan Gratuit reste disponible (en plus de la verification normale d'unicite d'IFU).
2. **Given** une entreprise en essai gratuit Pro approchant de la fin des 14 jours, **When** il reste 3 jours puis 1 jour, **Then** le proprietaire recoit un rappel dans l'interface et par e-mail avec les consignes de passage en abonnement actif.
3. **Given** le Super-Admin dans le back-office, **When** il modifie le forfait, la date de fin de periode ou un plafond specifique d'une entreprise, **Then** les nouveaux droits s'appliquent immediatement a l'entreprise sans impacter son abonnement API Production distinct.

---

### Edge Cases

- **Entreprises existantes creees avant cette regle** : certaines entreprises pilotes peuvent ne pas encore posseder de fiche d'abonnement ou avoir un essai en cours. Un rattrapage automatique leur attribue un essai Pro de 14 jours a compter du deploiement (avec rappels normaux avant echeance puis bascule automatique en Plan Gratuit si non renouvele, modifiable a tout moment par le Super-Admin dans `/admin/subscriptions`).
- **Retrogradation avec depassement existant** : si une entreprise passe de Pro a Gratuit alors qu'elle compte deja 3 collaborateurs ou 8 salaries, les donnees historiques et fiches existantes restent consultables et exportables, mais tout nouvel ajout ou generation au-dela du plafond du Plan Gratuit reste bloque tant que le compte ne revient pas sous le seuil ou ne repasse pas en Pro. De meme, si elle a deja certifie 20 factures e-MECeF en Pro puis bascule en Plan Gratuit dans le meme mois calendaire, ses 20 factures restent 100 % consultables, imprimables, envoyables par e-mail et exportables ; le compteur affiche `20 / 10` et bloque toute nouvelle certification e-MECeF pour le reste de ce mois (les devis et brouillons restent possibles), puis le compteur repart a `0 / 10` le 1er du mois suivant a 00h00 (UTC+1).
- **Changement de mois calendaire** : le compteur mensuel des 10 factures certifiees sur le Plan Gratuit et du quota mensuel OCR repart a zero le 1er de chaque mois a 00h00 heure du Benin (UTC+1).
- **Separation stricte SaaS vs API Production** : atteindre le plafond des 10 factures SaaS ou avoir un abonnement SaaS sur Plan Gratuit ne doit pas casser les droits autonomes de l'abonnement API Production (`003-api-billing-access`), et inversement.
- **Acces multi-roles** : si un collaborateur invite tente une action bloquee par le forfait (ex : certifier la 11e facture), le message s'adapte s'il n'est pas proprietaire/administrateur pour l'inviter a prevenir le dirigeant du compte.

## Clarifications

### Session 2026-12-13

- Q: Apres la fin de l'essai Pro de 14 jours (ou d'un abonnement Pro expire) et la bascule en Plan Gratuit, comment doivent se comporter les modules Pro (Paie, TVA, Rapprochement bancaire, Comptabilite complete, DSF) si l'entreprise y a deja cree des donnees ? -> A: Mode lecture seule et export (PDF/Excel) autorises sur l'historique existant, avec blocage de toute creation, calcul ou validation accompagne d'un bandeau clair « Passer au Plan Pro » ; si le module est vide, affichage d'un ecran de presentation verrouille invitant a passer au Plan Pro.
- Q: Quels plafonds mensuels concrets appliquer aux scans OCR de pieces justificatives selon chaque forfait ? -> A: Option A ajustee : Gratuit = 10 scans OCR/mois, Pro = 150 scans OCR/mois, Entreprise et Cabinet = illimite (le depot manuel de pieces sans extraction OCR reste autorise sur tous les forfaits, et chaque plafond reste surchargeable par le Super-Admin).
- Q: Lors de la mise en production, quel forfait par defaut le script de rattrapage doit-il attribuer aux entreprises deja inscrites sur Ceilow qui n'ont pas encore de fiche d'abonnement ? -> A: Option A : essai Pro 14 jours a compter du deploiement (transition douce sans coupure immediate, rappels normaux avant echeance puis bascule automatique en Plan Gratuit si non renouvele, modifiable a tout moment par le Super-Admin).
- Q: Si un utilisateur choisit le Plan Gratuit lors de son inscription (sans activer l'essai Pro a l'etape 3), doit-il pouvoir declencher son essai gratuit Pro de 14 jours plus tard depuis l'application ? -> A: Option A : oui, activable en 1 clic a tout moment depuis Parametres > Abonnement ou depuis un module Pro verrouille tant que l'IFU n'a jamais consomme son essai gratuit unique de 14 jours.
- Q: Lorsqu'un client soumet un justificatif de paiement Mobile Money (capture et reference) pour passer au Plan Pro ou renouveler son abonnement SaaS, a quel moment l'acces Pro doit-il etre active ? -> A: Option A : apres validation par le Super-Admin (le justificatif passe en statut « En cours de verification », une alerte e-mail immediate est envoyee a l'equipe admin avec lien direct vers `/admin/subscriptions`, et le Plan Pro s'active ou se prolonge des le clic sur Valider avec e-mail de confirmation au client ; en cas de refus, un e-mail motive est envoye au client).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: L'etape 1 de l'inscription MUST exiger un champ de confirmation du mot de passe identique au mot de passe saisi, avec bouton d'affichage/masquage sur les deux champs et validation inline immediate avant de passer a l'etape suivante.
- **FR-002**: L'etape 2 de l'inscription MUST collecter les informations entreprise obligatoires pour la mise en route (raison sociale, IFU 13 chiffres, RCCM optionnel, forme juridique OHADA, secteur d'activite, regime fiscal Reel normal / Reel simplifie / TPS, taille d'equipe et objectif principal d'usage).
- **FR-003**: L'etape 3 de l'inscription MUST proposer exclusivement 2 choix directs de depart : **Plan Gratuit** (0 FCFA/mois) ou **Plan Pro (essai gratuit de 14 jours sans carte bancaire, avec preference mensuelle ou annuelle)**, avec pre-selection automatique par parametre d'URL depuis la page Tarifs, et un lien complementaire « Cabinet comptable ou grand compte ? Demander un devis » redirigeant vers la demande de demo/devis sans melanger les flux d'inscription automatique.
- **FR-004**: L'etape 4 de l'inscription MUST verifier l'e-mail par code OTP a 6 chiffres (avec bouton de renvoi temporise), puis creer de facon atomique l'utilisateur proprietaire, l'entreprise (avec son vrai regime fiscal et secteur), le plan comptable SYSCOHADA, le profil d'onboarding et l'abonnement correspondant au forfait retenu.
- **FR-005**: Un registre unique par IFU MUST empecher une meme entreprise (meme IFU a 13 chiffres) d'obtenir plus d'une fois l'essai gratuit Pro de 14 jours, tout en permettant a un compte inscrit sur le Plan Gratuit de declencher ultérieurement son essai Pro unique de 14 jours en 1 clic tant que cet IFU n'en a pas encore beneficie.
- **FR-006**: Le systeme MUST maintenir une table de reference centralisee et deterministe des capacites de chaque forfait (`gratuit`, `pro`, `entreprise`, `cabinet`) alignee sur la page Tarifs :
  - Factures certifiees DGI par mois : 10 sur Gratuit ; illimite sur Pro, Entreprise et Cabinet.
  - Utilisateurs actifs : 1 sur Gratuit ; 5 sur Pro ; illimite sur Entreprise et Cabinet.
  - Salaries actifs en Paie : module reserve a partir du Plan Pro (0 sur Gratuit ; 10 sur Pro ; illimite sur Entreprise et Cabinet).
  - Scans OCR de pieces justificatives par mois : 10 sur Gratuit ; 150 sur Pro ; illimite sur Entreprise et Cabinet (le depot manuel de fichiers sans extraction OCR reste autorise sur tous les forfaits ; plafonds surchargeables par le Super-Admin).
- **FR-007**: Le serveur MUST bloquer la certification e-MECeF d'une nouvelle facture (depuis l'app web), l'invitation/creation d'un collaborateur, la creation d'un salarie actif ou l'analyse OCR des que le plafond du forfait actif est atteint (tout en laissant le depot manuel simple de pieces justificatives sans OCR disponible), en retournant un code d'erreur explicite et exploitable (`PLAN_LIMIT_REACHED`).
- **FR-008**: L'acces aux modules applicatifs MUST respecter strictement la grille de la page Tarifs :
  - **Plan Gratuit** : Tableau de bord, Facturation DGI e-MECeF (limitee a 10 factures certifiees/mois), Devis, Tiers, Documents justificatifs de base et Export comptable CSV/Excel de base (1 utilisateur administrateur). Les modules **Paie**, **Rapprochement bancaire**, **Declaration TVA**, **Comptabilite complete (saisie/lettrage)** et **Reporting / DSF** passent en mode lecture seule + export (PDF/Excel) lorsqu'un historique de donnees existe deja (toute creation, calcul ou validation bloque avec un bandeau clair « Passer au Plan Pro »), et affichent un ecran de presentation verrouille invitant a passer au Plan Pro lorsqu'ils sont vides.
  - **Plan Pro (essai 14 jours ou actif)** : tous les modules PME ouverts (factures illimitees, rapprochement bancaire, TVA, comptabilite SYSCOHADA, DSF/reporting, jusqu'a 10 salaries en paie, jusqu'a 5 collaborateurs).
  - **Entreprise & Cabinet** : tout le Plan Pro en illimite plus gestion multi-societes et portail cabinet.
- **FR-009**: Chaque blocage lie au forfait cote interface utilisateur MUST afficher un message vulgarise precisant le quota utilise, la limite du forfait actuel et un bouton d'action direct vers la page Abonnement ou la mise a niveau (incluant le bouton « Demarrer mon essai Pro 14 jours » en 1 clic si l'IFU est encore eligible, puis le bouton de paiement Pro une fois l'essai consomme).
- **FR-010**: L'ecran Abonnement et facturation MUST afficher en temps reel l'etat de l'abonnement, les jauges de consommation face aux plafonds, le decompte des jours restants d'essai, un bouton direct pour declencher l'essai Pro 14 jours (si le compte est en Gratuit avec IFU eligible) et un formulaire de soumission de justificatif Mobile Money (capture + reference) : la soumission passe en statut `En cours de verification`, declenche une alerte e-mail immediate vers l'equipe admin (`alhtdharry7@gmail.com` et `firinzegbenitodossou@gmail.com`) avec lien vers `/admin/subscriptions`, et n'active ou ne prolonge le Plan Pro qu'apres validation du Super-Admin (coherent avec l'absence actuelle de passerelle de paiement en ligne).
- **FR-011**: Le systeme MUST gerer automatiquement l'expiration de l'essai gratuit Pro de 14 jours et des abonnements payants avec rappels avant echeance (J-3, J-1 et J0) et conservation integrale des donnees et exports :
  - A la fin des 14 jours d'essai Pro sans reglement valide, l'entreprise bascule automatiquement vers le **Plan Gratuit** (plafond 10 factures certifiees/mois, 1 utilisateur ; les modules Pro passent en mode lecture seule + export PDF/Excel si des donnees historiques existent, avec toute creation/calcul/validation bloquee et un bandeau « Passer au Plan Pro », ou affichent un ecran de presentation verrouille s'ils sont vides).
  - L'entreprise ne repasse en **Plan Pro** qu'apres avoir effectue son reglement et obtenu sa validation (preuve Mobile Money validee par le Super-Admin ou activation directe Super-Admin), et jamais automatiquement sur simple depassement de quota.
  - Si un abonnement Pro paye arrive a echeance sans renouvellement valide, un rappel est envoye et le compte bascule egalement en Plan Gratuit apres echeance sans suppression ni perte de donnees.
- **FR-012**: Le Super-Admin MUST pouvoir attribuer/modifier un forfait, prolonger un essai, definir des quotas personnalises (override) et valider/refuser les preuves de paiement SaaS depuis `/admin/subscriptions`, avec journalisation dans l'audit admin. La validation d'une preuve active ou prolonge immediatement la periode du forfait et envoie un e-mail de confirmation au client ; le refus exige un motif saisi par l'administrateur et notifie egalement le client par e-mail.
- **FR-013**: Toute tentative de depassement de quota, mise a niveau, expiration ou derogation manuelle MUST etre tracee dans la piste d'audit et les journaux applicatifs.
- **FR-014**: Toutes les nouvelles etapes d'inscription, bannières de quota et modales de mise a niveau MUST respecter les regles Ceilow (tokens semantiques uniquement, zero emoji, zero glassmorphisme, mobile-first 375px-1280px, zones tactiles >= 44px, labels en francais clair sans jargon).
- **FR-015**: Les entreprises existantes sans fiche d'abonnement au moment de la mise en production MUST recevoir automatiquement, via script de rattrapage, un **essai Pro de 14 jours a compter de la date de deploiement** (avec rappels normaux avant echeance puis bascule automatique en Plan Gratuit si non renouvele, et possibilite d'ajustement immediat par le Super-Admin dans `/admin/subscriptions`) afin d'eviter toute coupure de service.

### Key Entities

- **Parcours d'inscription et profil d'onboarding** : Informations recueillies lors de l'inscription en 4 etapes (identite utilisateur, entreprise, regime fiscal, secteur, taille d'equipe, besoin principal et choix du forfait).
- **Grille des forfaits et capacites** : Regles metier definissant pour chaque forfait les plafonds mensuels/structurels (factures certifiees, utilisateurs, salaries, scans OCR) et la liste des modules autorises.
- **Abonnement SaaS d'entreprise** : Etat actif de l'abonnement de l'entreprise (formule, statut, dates de periode et d'essai, frequence, montant FCFA, indicateur de derogation/tarif personnalise, paiements associes).
- **Registre d'essai SaaS par IFU** : Memoire unique garantissant qu'un numero IFU ne beneficie de l'essai Pro 14 jours qu'une seule fois.
- **Consommation reelle de l'entreprise** : Compteurs calcules en temps reel sur la periode active (factures e-MECeF certifiees du mois UTC+1, utilisateurs actifs, salaries actifs, documents/OCR du mois).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100 % des inscriptions creees via le nouveau formulaire comportent un mot de passe confirme sans ecart, un regime fiscal et un objectif d'usage renseignes, et une fiche d'abonnement creee simultanement en base de donnees.
- **SC-002**: 100 % des tentatives de depassement de plafond (11e facture sur Gratuit, 2e utilisateur sur Gratuit, 11e salarie sur Pro, depassement quota OCR) sont bloquees cote serveur avant persistance ou appel DGI, avec un message explicite et un chemin de mise a niveau en moins de 2 clics.
- **SC-003**: Le temps complet d'inscription de bout en bout (de la saisie de l'identite a l'ouverture du tableau de bord apres OTP) reste inferieur a 3 minutes sur mobile comme sur ordinateur.
- **SC-004**: Aucun utilisateur ne peut obtenir deux essais gratuits Pro de 14 jours avec le meme IFU.
- **SC-005**: 0 donnee metier (facture, ecriture, piece justificative, salarie) n'est supprimee lors d'une retrogradation de forfait ou d'une fin d'essai, et l'exportation reste disponible a 100 %.

## Assumptions

- Les tarifs publics affiches sur `/tarifs` font foi comme base par defaut : Plan Gratuit (0 FCFA/mois, 10 factures certifiees/mois, 1 utilisateur), Plan Pro (15 000 FCFA/mois ou 12 500 FCFA/mois en facturation annuelle, essai 14 jours sans carte, factures illimitees, 5 collaborateurs, jusqu'a 10 salaries), Entreprise & Cabinet (des 45 000 FCFA/mois, illimite et multi-societes).
- Tant qu'une passerelle de paiement automatique (Moneroo, FedaPay, KKiaPay) n'est pas branchee, l'activation ou le renouvellement d'un abonnement payant suit le meme circuit de validation de preuve Mobile Money + validation Super-Admin que l'API (ou saisie manuelle Super-Admin).
- L'abonnement SaaS Ceilow reste strictement independant de l'abonnement API Production (`003-api-billing-access`).
- Le decoupage horaire mensuel applique le fuseau horaire du Benin (UTC+1).
