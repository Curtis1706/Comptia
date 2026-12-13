# Feature Specification: Gestion multi-IFU, filiales e-MECeF et capacites completes de facturation API

**Feature Branch**: `004-api-multientity-and-capabilities`

**Created**: 2026-12-13

**Status**: Draft

**Input**: Besoin de gerer plusieurs entreprises (IFU differents) ou plusieurs filiales (meme IFU, NIM et jetons identiques ou distincts) lors de l'usage de l'API Production, avec configuration dediee du jeton e-MECeF par profil ou cle, et completude des usages de terrain (creation, normalisation, previsualisation, impression thermique 80 mm / 58 mm / A4, details e-MECeF, QR Code brut pour imprimantes, nom de filiale et de caissier, envoi e-mail et suivi consommation).

## Clarifications

### Session 2026-12-13

- Q: Qui peut gerer plusieurs IFU differents ou plusieurs filiales depuis un meme espace API, comment s'applique la facturation par ajout et que faire en cas de jeton/IFU incompatible ? -> A: L'espace API reste strictement independant du dossier comptable web Ceilow : tout compte autorise en Production API peut ajouter librement des etablissements (IFU differents) et des filiales (meme IFU) sans distinction artificielle standard/partenaire. Chaque nouvel etablissement et chaque nouvelle filiale cree une ligne facturable dediee (forfait par etablissement ou filiale, essai gratuit 7 jours unique par compte/IFU sans nouvel essai apres la fenetre ; seule la rotation ou le renouvellement d'une cle existante sur la meme filiale est sans surcout). En cas d'echec ou de discordance entre le jeton e-MECeF et l'IFU saisi, l'interface et l'API expliquent clairement la cause exacte et la demarche pas-a-pas pour corriger.
- Q: Comment le jeton e-MECeF de l'API s'articule-t-il avec celui des parametres web Ceilow ? -> A: Option A (independant par etablissement/filiale dans l'espace API, avec un bouton explicite et intuitif en 1 clic pour reprendre le jeton deja verifie dans Ceilow web lorsque l'IFU correspond, tout en affichant clairement quel jeton et quel NIM sont utilises par chaque etablissement/filiale).
- Q: Quel perimetre de complements API terrain livrer dans cette iteration en plus du socle multi-IFU, filiales et jeton e-MECeF dedie ? -> A: Option A (perimetre complet incluant multi-IFU/filiales, jeton e-MECeF dedie par etablissement/filiale, texte QR brut pour imprimantes thermiques, liens temporaires d'aperçu/impression 80 mm / 58 mm / A4, nom du caissier et de la filiale sur les documents, envoi de facture par e-mail via API, consultation consommation/quota et testeur visuel Sandbox integre).
- Q: Comment les factures emises via des profils API multi-IFU cohabitent-elles avec la comptabilite web Ceilow ? -> A: Option A (suivi dedie des factures API par etablissement et par filiale dans l'espace Integrations ; isolation comptable totale lorsque l'IFU differe du dossier web principal afin de ne jamais fausser la comptabilite SYSCOHADA ; synchronisation facultative vers Facturation/Comptabilite web uniquement lorsque l'IFU correspond au dossier web principal et que l'utilisateur l'active).
- Q: Lorsqu'un compte deja autorise en Production ajoute un nouvel etablissement ou une nouvelle filiale apres la periode initiale de 7 jours gratuits, quand la nouvelle cle Production devient-elle active ? -> A: Option A (activation immediate des validation du jeton e-MECeF et depot de la preuve de paiement ; la preuve est transmise au Super-Admin qui la verifie a posteriori et peut revoquer la filiale en 1 clic en cas d'anomalie ; pendant les 7 jours initiaux de la premiere activation, aucun paiement n'est exige avant l'echeance).
- Q: Quelle doit etre la duree de validite et la regle d'utilisation des liens publics temporaires d'aperçu et d'impression de facture ? -> A: Option A (valide 7 jours par defaut, configurable entre 15 minutes et 30 jours par l'application appelante, reutilisable pendant la fenetre de validite et revocable a tout moment).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Profil fiscal (IFU et jeton e-MECeF) dedie par etablissement ou filiale (Priority: P1)

Un gerant, un groupe ayant plusieurs entites ou un editeur connecte a Ceilow souhaite pouvoir rattacher un profil fiscal complet (IFU, raison sociale, adresse, telephone, e-mail, regime fiscal et jeton e-MECeF DGI) ou creer plusieurs cles API Production pour des etablissements distincts ou plusieurs filiales d'une meme entreprise, afin que chaque facture certifiee porte exactement l'IFU, le NIM DGI, le nom de la filiale et le nom de l'operateur attendus.

**Why this priority**: En Production au Benin, la DGI rattache chaque jeton e-MECeF et chaque NIM a un IFU precis. Sans profil fiscal et jeton propres par etablissement ou filiale, un client qui connecte plusieurs boutiques, entites ou logiciels externes ne peut pas facturer proprement sans risque de rejet DGI ou de melange comptable.

**Independent Test**: Un utilisateur autorise en Production configure deux profils distincts (deux entreprises avec IFU differents ou deux filiales sous un meme IFU avec deux NIM/jetons ou un jeton partage) et emet une facture certifiee depuis chaque cle ; chaque document affiche l'identite, le NIM et le libelle de filiale exacts du profil utilise.

**Acceptance Scenarios**:

1. **Given** un compte autorise en Production souhaitant connecter plusieurs etablissements ou points de vente, **When** il cree une nouvelle cle Production en renseignant un profil fiscal dedie (IFU, nom commercial, adresse, jeton e-MECeF) ou en selectionnant une filiale configuree, **Then** Ceilow verifie que le jeton e-MECeF repond et correspond a l'IFU saisi avant d'autoriser l'emission reelle sur cette cle.
2. **Given** deux filiales appartenant a la meme entreprise (meme IFU, nom Filiale Cotonou et nom Filiale Parakou), **When** une caisse emet une facture depuis la cle de la Filiale Cotonou avec le nom du caissier, **Then** la facture, les details de certification et le recu affichent le nom de la filiale et le nom du caissier, tout en rattachant la comptabilite et la regle d'essai de 7 jours unique a l'IFU concerne.
3. **Given** un administrateur ou dirigeant qui modifie son jeton e-MECeF web principal dans les parametres comptables, **When** une cle API dispose de son propre jeton e-MECeF dedie, **Then** l'emission via cette cle continue de fonctionner sans etre affectee si ce choix est configure.

---

### User Story 2 - Previsualisation, impression thermique (80 mm / 58 mm / A4) et QR Code natif depuis toute application connectee (Priority: P1)

Un logiciel de caisse, un ERP ou un site e-commerce connecte en Mode Test ou en Mode Reel souhaite creer et normaliser une facture, puis afficher un apercu fiable, lancer l'impression en format ticket 80 mm, ticket 58 mm ou A4, ou imprimer directement sur une imprimante thermique a partir du texte brut du QR Code et des elements de securite DGI.

**Why this priority**: La finalite terrain de l'API est que la caissiere ou le client final obtienne immediatement son recu ou sa facture normalisee lisible et verifiable, quel que soit l'equipement (PC, tablette, imprimante Bluetooth 58 mm, caisse 80 mm ou navigateur web).

**Independent Test**: En Mode Test puis en Mode Reel, une application cree et certifie une facture, recupere ses donnees et obtient l'ensemble des liens d'aperçu/impression (80 mm, 58 mm, A4), le contenu texte brut du QR Code DGI, l'image du QR Code, le NIM, les compteurs et l'URL de verification DGI.

**Acceptance Scenarios**:

1. **Given** une facture certifiee en Mode Test ou en Mode Reel, **When** l'application connectee consulte le detail de la facture ou ses elements de securite, **Then** elle recoit en plus de l'image QR Code le contenu texte brut exact du QR Code DGI, le NIM, le code MECeF/DGI, les compteurs, l'heure DGI, la ventilation des taxes et les acces directs aux trois formats de document (ticket 80 mm, ticket 58 mm et A4).
2. **Given** une boutique en ligne ou un logiciel tiers qui veut ouvrir une page d'aperçu ou d'impression dans le navigateur de son client sans exposer ses identifiants secrets, **When** l'application genere un lien temporaire securise pour cette facture, **Then** le client ou la caissiere peut previsualiser et imprimer le document dans le format choisi pendant la duree de validite du lien, sans pouvoir modifier les donnees ni acceder aux autres factures.
3. **Given** une facture emise par une filiale avec le nom de l'operateur ou du caissier, **When** le ticket 80 mm, le ticket 58 mm ou le PDF A4 est genere, **Then** le nom de la filiale et le nom du caissier apparaissent clairement sur le document.

---

### User Story 3 - Pilotage complet depuis l'application tierce (jeton e-MECeF, envoi e-mail et consommation) (Priority: P2)

Un editeur ou responsable technique qui integre Ceilow dans son ERP souhaite pouvoir enregistrer ou mettre a jour le jeton e-MECeF d'un etablissement, declencher l'envoi de la facture PDF par e-mail au client final et consulter sa consommation mensuelle et son statut d'abonnement API sans devoir demander a chaque client de se connecter manuellement a l'interface web Ceilow.

**Why this priority**: Cela supprime les allers-retours manuels entre l'ERP du client et l'interface Ceilow, reduit les erreurs de parametrage et rend les editeurs autonomes sur le suivi de leurs quotas.

**Independent Test**: Une application connectee met a jour un jeton e-MECeF, teste la liaison DGI, envoie la facture certifiee par e-mail au client avec un objet personnalise et lit son compteur de factures du mois ainsi que son plafond restant.

**Acceptance Scenarios**:

1. **Given** une application partenaire autorisee ou une cle dispose des droits adequats, **When** elle enregistre ou renouvelle un jeton e-MECeF et lance le test de connexion DGI, **Then** Ceilow chiffre le jeton, verifie la concordance d'IFU et enregistre automatiquement le NIM detecte.
2. **Given** une facture certifiee dont le client possede une adresse e-mail valide, **When** l'application tierce demande l'envoi de la facture par e-mail avec un message ou format choisi, **Then** le client recoit l'e-mail avec la piece jointe PDF officielle et l'action est journalisee.
3. **Given** une cle API active en Mode Test ou en Mode Reel, **When** l'application interroge son etat d'acces et sa consommation, **Then** elle connait immediatement son statut (essai, actif, grace, suspendu), le nombre de factures utilisees sur le mois ou la journee, le volume inclus et le depassement estime.

---

### User Story 4 - Verification visuelle instantanee dans l'espace Test (Sandbox) (Priority: P3)

Un dirigeant ou un developpeur debutant qui decouvre l'onglet Integrations souhaite tester l'API en Mode Test et voir visuellement a quoi ressemblent la facture certifiee simulee, les formats ticket 80 mm / 58 mm / A4 et les details e-MECeF sans devoir installer immediatement un outil externe.

**Why this priority**: Cela rassure immediatement les commerciaux, dirigeants et developpeurs debutants sur le rendu reel des factures normalisees avant de brancher leur logiciel.

**Independent Test**: Depuis l'onglet Integrations, l'utilisateur lance un test guide en Mode Test et ouvre directement l'aperçu PDF multi-format et le panneau des details e-MECeF simules.

**Acceptance Scenarios**:

1. **Given** un utilisateur sur l'onglet Integrations en Mode Test, **When** il lance une facture d'essai depuis l'assistant visuel integre, **Then** il visualise immediatement le resultat JSON simplifie, les details de certification simules et l'aperçu imprimable en ticket 80 mm, ticket 58 mm ou A4.

---

### Edge Cases

- Que se passe-t-il si l'utilisateur saisit un IFU sur un profil API et renseigne un jeton e-MECeF DGI appartenant a un autre IFU ? Le systeme bloque l'activation et explique clairement la discordance d'IFU avant toute emission de facture.
- Que se passe-t-il si deux filiales partagent le meme IFU lors de l'ouverture de la Production ? L'essai gratuit de 7 jours reste strictement unique pour cet IFU et s'applique des la premiere filiale activee ; les filiales suivantes rattachees au meme IFU suivent le statut de facturation associe sans octroyer de second essai gratuit.
- Que se passe-t-il si un client clique sur un lien temporaire d'aperçu ou d'impression expire ou revoque ? Une page claire l'informe que le lien n'est plus valide sans exposer aucune donnee fiscale ni identifiant d'API.
- Que se passe-t-il si une seule filiale voit sa cle ou son acces revoque pour non-paiement ou abus ? Les autres filiales a jour continuent de facturer normalement.
- Que se passe-t-il lors d'une demande d'envoi par e-mail si le client de la facture n'a pas d'adresse e-mail ? L'API refuse proprement avec un message d'erreur explicite avant tout appel d'envoi.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST keep the API space strictly independent from the Ceilow web accounting workspace and allow any approved Production API account to add multiple fiscal profiles (distinct IFUs) and multiple branches (same IFU with distinct branch name and address) from its Integrations space.
- **FR-002**: System MUST maintain an independent e-MECeF token configuration per API establishment or branch, while offering an explicit, intuitive one-click shortcut to copy the company's verified Ceilow web e-MECeF token whenever the IFU matches, and clearly displaying the active token source and NIM for every establishment or branch.
- **FR-003**: System MUST validate during e-MECeF token connection testing that the DGI token responds and belongs to the entity's declared IFU, reject any mismatch before allowing Production invoicing, and display both the exact error reason and clear step-by-step remediation instructions for obtaining or fixing the DGI token and IFU.
- **FR-004**: System MUST allow tagging each branch or point of sale (for example, branch name and operator or cashier name) on invoices created via API so that thermal receipts (80 mm and 58 mm), A4 PDFs and security details display the exact point of sale and cashier.
- **FR-005**: System MUST support configuring the e-MECeF token of an entity through dedicated authorized operations without exposing stored tokens in plain text in any response or log.
- **FR-006**: System MUST return complete e-MECeF details, raw QR Code text content (usable directly by ESC/POS thermal printers), QR Code image formats (PNG and SVG), and access links to all three printable formats (ticket 80 mm, ticket 58 mm and A4) for every certified invoice in both Test and Production modes.
- **FR-007**: System MUST provide time-limited, single-document public viewing and printing links (default validity 7 days, configurable between 15 minutes and 30 days by the API caller, reusable during validity and revocable at any time) that allow external storefronts or POS apps to preview or print a specific invoice without revealing secret API keys.
- **FR-008**: System MUST allow external applications to trigger sending a certified invoice PDF by email to the customer with customizable subject and message, and record the action in the company audit log.
- **FR-009**: System MUST allow an authenticated API client to query its own API access status, trial or billing expiration, monthly certified invoice count, included quota, overage count and Sandbox daily usage.
- **FR-010**: System MUST include a built-in visual test invoice runner inside the Integrations screen (in addition to raw QR code content, temporary preview/print links, cashier/branch labels, API email sending and usage/quota consultation) so beginners and integrators can generate and inspect a simulated ticket 80 mm / 58 mm / A4 and e-MECeF security details without external tools.
- **FR-011**: System MUST guarantee that in Test (Sandbox) mode, zero real e-MECeF token or IFU is required, and simulated invoices always generate realistic codes, raw QR content, printable 80 mm / 58 mm / A4 PDFs and clear simulation markings.
- **FR-012**: System MUST enforce independent billing per newly added establishment or branch (each new establishment or branch added beyond an active initial 7-day trial window activates immediately once its e-MECeF token is verified and its payment proof is submitted, with post-verification and one-click per-branch revocation by the Super-Admin, while rotating or creating additional keys for an already billed branch incurs no extra subscription fee), alongside the unique 7-day trial per IFU and per-branch revocation isolation.
- **FR-013**: System MUST maintain a dedicated API invoice history filtered per establishment and per branch inside the Integrations space, MUST NEVER post or mix invoices whose IFU differs from the main Ceilow workspace into that workspace's web accounting ledger, and MUST allow optional accounting synchronization only when the API profile IFU matches the main Ceilow workspace IFU and synchronization is explicitly enabled.

### Key Entities

- **Etablissement ou Profil Fiscal API**: Identite commerciale et fiscale cible (raison sociale, IFU a 13 chiffres, RCCM, adresse, telephone, e-mail, regime fiscal) rattachee a une entreprise principale ou a un partenaire.
- **Filiale / Point de Vente**: Subdivision operationnelle d'une entreprise (meme IFU, libelle filiale propre, NIM et jeton e-MECeF propres ou herites de l'entreprise mere).
- **Liaison Jeton e-MECeF**: Jeton DGI chiffre (Test DGI ou Production DGI), associe a un etablissement ou une filiale, avec son NIM detecte automatiquement et sa date de verification.
- **Lien Temporaire de Document**: Jeton limite dans le temps donnant acces en lecture ou impression uniquement au PDF ou recu d'une facture determinee.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un gerant ou integrateur disposant de 2 etablissements ou 2 filiales configure chaque profil et son jeton e-MECeF dedie en moins de 5 minutes, sans melange d'IFU ni de NIM sur les factures emises.
- **SC-002**: 100 % des factures certifiees via l'API (Sandbox et Production) fournissent a la fois les donnees e-MECeF completes, le contenu texte brut du QR Code et les formats imprimables 80 mm, 58 mm et A4.
- **SC-003**: Un site e-commerce ou une caisse peut ouvrir la previsualisation ou l'impression d'une facture client via un lien temporaire securise sans qu'aucune cle API secrete ne circule cote navigateur.
- **SC-004**: 100 % des tentatives d'association d'un jeton e-MECeF ne correspondant pas a l'IFU declare sont bloquees avant la creation ou la certification de facture en Production.
- **SC-005**: Les applications connectees peuvent consulter leur consommation mensuelle et declencher l'envoi de facture par e-mail avec une reponse exacte en moins d'une seconde (hors delai du prestataire d'envoi pour l'e-mail).

## Assumptions

- Au Benin, la DGI impose qu'un jeton e-MECeF Production soit lie a l'IFU d'un contribuable unique ; plusieurs points de vente d'une meme entreprise partagent donc le meme IFU (avec un ou plusieurs NIM selon les machines SyGMEF declarees), tandis que deux societes distinctes possedent chacune leur IFU et leur jeton.
- Les regles existantes de `003-api-billing-access` (Sandbox gratuit sans demande prealable, Production sur autorisation Super-Admin, essai unique de 7 jours par IFU, continuite sans coupure au depassement, Option A / Option B) restent pleinement en vigueur.
