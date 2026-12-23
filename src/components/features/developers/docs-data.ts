export type LangKey = "curl" | "node" | "python" | "php";

export type CodeSnippetMap = Record<LangKey, string>;

export type DocPageId =
  | "welcome"
  | "authentication"
  | "responses"
  | "errors"
  | "sandbox"
  | "webhooks"
  | "invoices"
  | "print-share"
  | "payments-credits"
  | "multi-entity"
  | "references"
  | "accounting"
  | "oauth"
  | "openapi";

export interface DocTocItem {
  id: string;
  label: string;
}

export interface DocPageMeta {
  id: DocPageId;
  groupId: "intro" | "invoicing" | "ecosystem";
  groupLabel: string;
  title: string;
  subtitle: string;
  searchKeywords: string;
  toc: DocTocItem[];
}

export const DOC_GROUPS: Array<{
  id: "intro" | "invoicing" | "ecosystem";
  label: string;
  pages: DocPageId[];
}> = [
  {
    id: "intro",
    label: "DEMARRAGE",
    pages: ["welcome", "authentication", "responses", "errors", "sandbox", "webhooks"],
  },
  {
    id: "invoicing",
    label: "FACTURATION & E-MECEF",
    pages: ["invoices", "print-share", "payments-credits", "multi-entity", "references"],
  },
  {
    id: "ecosystem",
    label: "COMPTABILITE & PARTENAIRES",
    pages: ["accounting", "oauth", "openapi"],
  },
];

export const DOC_PAGES: DocPageMeta[] = [
  {
    id: "welcome",
    groupId: "intro",
    groupLabel: "Demarrage",
    title: "Bienvenue sur l'API Ceilow",
    subtitle:
      "Connectez votre caisse POS, boutique en ligne ou ERP a la facture normalisee DGI e-MECeF du Benin et a la comptabilite SYSCOHADA via une interface REST JSON simple.",
    searchKeywords: "bienvenue introduction demarrage url base support whatsapp integrations postman",
    toc: [
      { id: "apercu", label: "Ce que fait l'API pour vous" },
      { id: "url-base", label: "URL de base et prerequis" },
      { id: "sonde-sante", label: "Verifier que l'API repond" },
      { id: "aide-support", label: "Aide et support" },
    ],
  },
  {
    id: "authentication",
    groupId: "intro",
    groupLabel: "Demarrage",
    title: "Authentification & Cadence",
    subtitle:
      "Chaque requete authentifiee inclut votre cle API secrete dans l'en-tete Bearer, ainsi qu'un identifiant anti-doublon sur les creations.",
    searchKeywords: "bearer authorization clw_test clw_live idempotency-key rate limit 429 securite",
    toc: [
      { id: "cle-api", label: "Authentification par cle API" },
      { id: "idempotence", label: "Protection anti-doublon (Idempotency-Key)" },
      { id: "rate-limit", label: "Limitation de cadence (Rate Limit)" },
    ],
  },
  {
    id: "responses",
    groupId: "intro",
    groupLabel: "Demarrage",
    title: "Format des reponses",
    subtitle:
      "Toutes les reponses JSON de l'API v1 suivent une enveloppe uniforme facile a analyser dans votre application.",
    searchKeywords: "json structure success data error error_code request_id 201 202 asynchrone pagination page limit cursor next_cursor filtres from to",
    toc: [
      { id: "enveloppe", label: "Structure standard JSON" },
      { id: "synchrone-async", label: "Reponses 201 (immediat) vs 202 (asynchrone)" },
      { id: "pagination", label: "Pagination, filtres et dates" },
      { id: "en-tetes", label: "En-tetes HTTP renvoyes" },
    ],
  },
  {
    id: "errors",
    groupId: "intro",
    groupLabel: "Demarrage",
    title: "Erreurs & Depannage",
    subtitle:
      "Codes HTTP standards et codes erreur metier precis avec leur cause et la marche a suivre pour corriger.",
    searchKeywords: "http 400 401 403 404 409 410 422 429 500 mecef_ifu_mismatch api_profile_revoked",
    toc: [
      { id: "codes-http", label: "Codes HTTP courants" },
      { id: "codes-metier", label: "Codes d'erreur metier & solutions" },
    ],
  },
  {
    id: "sandbox",
    groupId: "intro",
    groupLabel: "Demarrage",
    title: "Mode Test (Sandbox)",
    subtitle:
      "Testez gratuitement et sans limite de duree des votre inscription, sans jeton DGI reel ni impact sur votre comptabilite.",
    searchKeywords: "sandbox simulation clw_test 500 factures testeur visuel reinitialiser",
    toc: [
      { id: "fonctionnement", label: "Sandbox vs Production (Live)" },
      { id: "testeur-visuel", label: "Testeur visuel sans code" },
      { id: "passage-live", label: "Passer en Production (Live)" },
    ],
  },
  {
    id: "webhooks",
    groupId: "intro",
    groupLabel: "Demarrage",
    title: "Webhooks (Notifications temps reel)",
    subtitle:
      "Recevez automatiquement une requete HTTPS signee HMAC-SHA256 sur votre serveur des qu'une facture est certifiee par la DGI ou payee.",
    searchKeywords: "webhook endpoint hmac sha256 x-ceilow-signature ssrf localhost ngrok webhook.site retry dead_letter deliveries payload invoice.paid invoice.converted mecef_failed ping delete",
    toc: [
      { id: "role-webhooks", label: "A quoi sert un webhook ?" },
      { id: "gestion-api", label: "Creer, tester, lister et supprimer un endpoint" },
      { id: "evenements", label: "Evenements disponibles et payloads exacts" },
      { id: "verification-hmac", label: "Verifier la signature HMAC-SHA256" },
      { id: "test-local-retry", label: "Tester en local (HTTPS) & reprises automatiques" },
    ],
  },
  {
    id: "invoices",
    groupId: "invoicing",
    groupLabel: "Facturation & e-MECeF",
    title: "Creer et certifier une facture DGI",
    subtitle:
      "Envoyez une vente avec vos lignes TTC ou HT, le nom de boutique et le caissier ; Ceilow calcule TVA, AIB et certifie aupres de la DGI e-MECeF.",
    searchKeywords: "post /api/v1/invoices auto_normalize branch_name operator_name cashier_name validate retry-mecef champs unit_price HT TVA aib tax_specific tourist_tax patch delete brouillon mecef-logs",
    toc: [
      { id: "flux-creation", label: "Creer et certifier en 1 appel" },
      { id: "champs-facture", label: "Tous les champs d'une facture" },
      { id: "calcul-montants", label: "Calcul HT, TVA et arrondis" },
      { id: "champs-caisse", label: "Nom de filiale et de caissier" },
      { id: "validation-reprise", label: "Valider un brouillon ou reprendre apres delai DGI" },
      { id: "modifier-supprimer", label: "Modifier ou supprimer un brouillon" },
    ],
  },
  {
    id: "print-share",
    groupId: "invoicing",
    groupLabel: "Facturation & e-MECeF",
    title: "Tickets thermiques, QR & Partage client",
    subtitle:
      "Generez des tickets pre-formates en 80 mm, 58 mm ou A4, recuperez la chaine QR brute ESC/POS, creez des liens publics temporaires ou envoyez par e-mail.",
    searchKeywords: "pdf format ticket ticket58 a4 qrcode raw esc/pos public-link send-email resend imprimante thermique kiosk-printing windows revoquer",
    toc: [
      { id: "formats-disponibles", label: "Choisir le bon format ou canal" },
      { id: "exemples-impression", label: "Telecharger PDF, QR brut, lien client & e-mail" },
      { id: "imprimante-thermique", label: "Imprimante thermique et caisse Windows" },
      { id: "liens-publics", label: "Cycle de vie des liens publics temporaires" },
    ],
  },
  {
    id: "payments-credits",
    groupId: "invoicing",
    groupLabel: "Facturation & e-MECeF",
    title: "Paiements, Devis & Avoirs",
    subtitle:
      "Enregistrez des encaissements Mobile Money / especes / virement, convertissez une proforma en facture ou emettez un avoir conforme.",
    searchKeywords: "payments mobile money mtn moov celtiis credit_note avoir quote convert",
    toc: [
      { id: "paiements", label: "Enregistrer un reglement client" },
      { id: "devis", label: "Convertir un devis (proforma)" },
      { id: "avoirs", label: "Emettre une facture d'avoir (annulation / retour)" },
    ],
  },
  {
    id: "multi-entity",
    groupId: "invoicing",
    groupLabel: "Facturation & e-MECeF",
    title: "Multi-IFU, Filiales & Jeton e-MECeF",
    subtitle:
      "Gerez plusieurs entreprises (IFU distincts) ou plusieurs boutiques (meme IFU) depuis un seul compte, configurez le jeton SyGMEF par API et suivez votre quota.",
    searchKeywords: "multi-ifu filiales branch token put /api/v1/company/mecef get /api/v1/usage comptabilite",
    toc: [
      { id: "architecture-profils", label: "Deux entreprises vs deux boutiques" },
      { id: "jeton-api", label: "Configurer le jeton e-MECeF par API" },
      { id: "suivi-conso", label: "Consulter la consommation et le quota" },
    ],
  },
  {
    id: "references",
    groupId: "invoicing",
    groupLabel: "Facturation & e-MECeF",
    title: "Referentiels exacts DGI & Scopes",
    subtitle:
      "Tableaux de correspondance exacts pour les groupes de taxation DGI, les taux AIB, les moyens de paiement et les profils de permissions.",
    searchKeywords: "tax_group aib_rate payment_method scopes presets pos erp_full read_only company:mecef_write",
    toc: [
      { id: "groupes-taxes", label: "Groupes de taxation DGI & AIB" },
      { id: "moyens-paiement", label: "Moyens de paiement supportes" },
      { id: "presets-scopes", label: "Profils de cles & permissions" },
    ],
  },
  {
    id: "accounting",
    groupId: "ecosystem",
    groupLabel: "Comptabilite & Partenaires",
    title: "Comptabilite SYSCOHADA & Tiers",
    subtitle:
      "Synchronisez vos clients/fournisseurs, consultez le plan comptable, passez des ecritures en partie double ou lisez bilan, resultat et TVA.",
    searchKeywords: "syscohada third-parties accounts accounting entries balance-sheet profit-loss vat batch validate reverse extourne",
    toc: [
      { id: "tiers-plan", label: "Clients, fournisseurs et comptes" },
      { id: "imports-lot", label: "Imports par lot (100 maximum)" },
      { id: "ecritures", label: "Passer une ecriture en partie double" },
      { id: "cycle-ecritures", label: "Valider ou extourner une ecriture" },
      { id: "etats-tva", label: "TVA, Bilan & Compte de resultat" },
    ],
  },
  {
    id: "oauth",
    groupId: "ecosystem",
    groupLabel: "Comptabilite & Partenaires",
    title: "Partenaires SaaS OAuth 2.0",
    subtitle:
      "Permettez a vos clients de connecter leur compte Ceilow a votre logiciel SaaS en quelques clics sans copier-coller de cle API.",
    searchKeywords: "oauth2 pkce authorize token refresh_token x-ceilow-company-id partner companies",
    toc: [
      { id: "flux-oauth", label: "Flux d'autorisation OAuth 2.0 + PKCE" },
      { id: "exemples-oauth", label: "Echanger, renouveler et rattacher (code)" },
      { id: "appel-delegue", label: "Appeler l'API au nom d'un client" },
    ],
  },
  {
    id: "openapi",
    groupId: "ecosystem",
    groupLabel: "Comptabilite & Partenaires",
    title: "Reference OpenAPI 3.1",
    subtitle:
      "Toutes les routes actives generees directement depuis le serveur, filtrables par domaine ou importables en 1 clic dans Postman.",
    searchKeywords: "openapi swagger postman routes endpoints path reference",
    toc: [{ id: "explorateur", label: "Explorateur des routes API" }],
  },
];

export const HTTP_STATUS_ROWS = [
  { code: "200", label: "OK", desc: "Requete reussie (lecture, mise a jour ou certification confirmee)." },
  { code: "201", label: "Creee", desc: "Ressource creee et facture certifiee DGI en synchrone." },
  { code: "202", label: "Acceptee", desc: "Facture creee et soumise a la DGI, confirmation asynchrone en cours." },
  { code: "400", label: "Requete invalide", desc: "JSON mal forme ou en-tete Idempotency-Key manquant sur un POST." },
  { code: "401", label: "Non autorise", desc: "Cle API absente, revoquee, expiree ou mal recopiee." },
  { code: "403", label: "Interdit", desc: "Permission manquante, Production non approuvee ou profil suspendu." },
  { code: "404", label: "Introuvable", desc: "Ressource inexistante ou rattachee a un autre etablissement." },
  { code: "409", label: "Conflit", desc: "Collision d'idempotence ou requete deja en cours de traitement." },
  { code: "410", label: "Expire", desc: "Lien public temporaire de consultation expire ou revoque." },
  { code: "422", label: "Donnees invalides", desc: "Erreur metier (IFU incorrect, avoir excessif, jeton DGI non conforme)." },
  { code: "429", label: "Trop de requetes", desc: "Cadence par minute depassee ou plafond journalier Sandbox atteint." },
  { code: "500 / 503", label: "Erreur serveur", desc: "Incident temporaire ou serveur DGI injoignable (suivez Retry / Async)." },
];

export const ERROR_CODE_ROWS = [
  {
    status: "401",
    code: "UNAUTHORIZED / INVALID_API_KEY",
    cause: "Cle absente, mal recopiee, revoquee ou expiree.",
    fix: "Verifiez l'en-tete Authorization: Bearer clw_... sans espaces ni guillemets.",
  },
  {
    status: "403",
    code: "FORBIDDEN_SCOPE",
    cause: "La cle n'inclut pas le droit requis (ex: company:mecef_write ou invoices:write).",
    fix: "Utilisez une cle pos ou erp_full, ou ajoutez la permission manquante.",
  },
  {
    status: "403",
    code: "API_PRODUCTION_NOT_APPROVED",
    cause: "L'acces au Mode Reel (Production) n'est pas encore autorise pour ce compte.",
    fix: "Envoyez une demande depuis Parametres > Integrations ou utilisez une cle clw_test_...",
  },
  {
    status: "403",
    code: "API_PROFILE_REVOKED / SUSPENDED",
    cause: "L'etablissement ou la filiale liee a cette cle clw_live_ est revoque ou suspendu.",
    fix: "Deposez la preuve de paiement sur la fiche du profil concerne. Les autres filiales restent actives.",
  },
  {
    status: "422",
    code: "MECEF_IFU_MISMATCH",
    cause: "Le jeton SyGMEF colle appartient a un autre IFU que celui de l'etablissement.",
    fix: "Consultez details.remediation_steps et utilisez le jeton genere sur le compte SyGMEF de cet IFU exact.",
  },
  {
    status: "422",
    code: "MECEF_TOKEN_INVALID",
    cause: "Jeton e-MECeF expire, tronque ou issu du mauvais environnement (Test vs Prod).",
    fix: "Verifiez votre jeton sur https://sygmef.impots.bj (Production) ou https://developper.impots.bj/sygmef-test (Test DGI) puis testez via PUT /api/v1/company/mecef.",
  },
  {
    status: "422",
    code: "MECEF_EMCF_INACTIVE",
    cause: "Votre machine virtuelle e-MCF sur SyGMEF est au statut 'Enregistre' ou 'Desactive' au lieu de 'Actif'.",
    fix: "Connectez-vous sur https://sygmef.impots.bj (Production) ou https://developper.impots.bj/sygmef-test (Test DGI) pour verifier son activation aupres de la DGI.",
  },
  {
    status: "409",
    code: "IDEMPOTENCY_CONFLICT / IN_PROGRESS",
    cause: "Reutilisation d'une Idempotency-Key avec un corps different ou appel simultane.",
    fix: "Generez un UUID v4 unique par operation et respectez Retry-After en cas d'appel parallele.",
  },
  {
    status: "422",
    code: "INVOICE_IMMUTABLE / CREDIT_NOTE_EXCEEDS_ORIGINAL",
    cause: "Modification d'une facture deja certifiee, ou montant d'avoir superieur au solde restant.",
    fix: "Ne modifiez jamais une facture certifiee : emettez un avoir (credit_note) inferieur ou egal au solde.",
  },
  {
    status: "422",
    code: "MISSING_CLIENT_EMAIL",
    cause: "Appel de POST /send-email sans champ to alors que le client de la facture n'a pas d'e-mail.",
    fix: "Passez une adresse valide dans le champ to (cc accepte jusqu'a 5 adresses) ou renseignez l'e-mail du client.",
  },
  {
    status: "410",
    code: "PUBLIC_LINK_EXPIRED",
    cause: "Lien public temporaire arrive a echeance ou revoque manuellement.",
    fix: "Generez un nouveau lien avec POST /api/v1/invoices/{id}/public-link.",
  },
  {
    status: "429",
    code: "RATE_LIMIT_EXCEEDED / SANDBOX_DAILY_LIMIT_REACHED",
    cause: "Quota par minute depasse ou limite journaliere de 500 factures simulees atteinte.",
    fix: "Respectez Retry-After ou reinitialisez le Sandbox dans Parametres > Integrations.",
  },
];

export const PRINT_CAPABILITY_ROWS = [
  {
    need: "Ticket caisse thermique 80 mm",
    route: "GET /api/v1/invoices/{id}/pdf?format=ticket",
    detail: "PDF formate pour rouleau 80 mm avec QR Code DGI, boutique et caissier.",
  },
  {
    need: "Mini-imprimante Bluetooth 58 mm",
    route: "GET /api/v1/invoices/{id}/pdf?format=ticket58",
    detail: "PDF compact 58 mm adapte aux terminaux mobiles portables.",
  },
  {
    need: "Facture bureautique A4",
    route: "GET /api/v1/invoices/{id}/pdf?format=a4",
    detail: "Facture A4 officielle avec logo et mentions DGI completes.",
  },
  {
    need: "Commande QR native ESC/POS",
    route: "GET /api/v1/invoices/{id}/qrcode?format=raw",
    detail: "Texte brut (text/plain) a envoyer directement a l'imprimante thermique.",
  },
  {
    need: "Lien web client (SMS / WhatsApp)",
    route: "POST /api/v1/invoices/{id}/public-link",
    detail: "Lien sans authentification valable 7 jours par defaut (15 min a 30 j), revocable.",
  },
  {
    need: "Envoi direct par e-mail",
    route: "POST /api/v1/invoices/{id}/send-email",
    detail: "Envoie la facture PDF (ticket, ticket58 ou a4) au client avec objet personnalisable.",
  },
];

export const PAYMENT_METHOD_ROWS = [
  { code: "mobile_money_mtn", dgi: "MOBILEMONEY", label: "MTN Mobile Money" },
  { code: "mobile_money_moov", dgi: "MOBILEMONEY", label: "Moov Money" },
  { code: "mobile_money_celtiis", dgi: "MOBILEMONEY", label: "Celtiis Cash" },
  { code: "cash", dgi: "ESPECES", label: "Especes (Caisse)" },
  { code: "bank_transfer", dgi: "VIREMENT", label: "Virement bancaire" },
  { code: "check", dgi: "CHEQUE", label: "Cheque" },
  { code: "credit_card", dgi: "CARTEBANCAIRE", label: "Carte bancaire" },
  { code: "credit", dgi: "CREDIT", label: "Vente a credit (paiement differe)" },
  { code: "western_union", dgi: "AUTRE", label: "Transfert / Western Union" },
  { code: "other", dgi: "AUTRE", label: "Autre moyen de reglement" },
];

export const WEBHOOK_EVENTS_DETAILS = [
  {
    event: "invoice.normalized",
    when: "Des qu'une facture ou un avoir recoit son Code MECeF officiel de la DGI.",
    usage: "Indispensable en mode asynchrone (HTTP 202) pour declencher l'impression ou l'e-mail.",
  },
  {
    event: "invoice.mecef_failed",
    when: "Si la DGI rejette definitivement la facture (IFU incorrect, jeton invalide...).",
    usage: "Permet d'alerter votre interface caisse ou comptable immediatement.",
  },
  {
    event: "invoice.paid",
    when: "Lorsqu'un paiement (Mobile Money, especes, virement) est enregistre sur la facture.",
    usage: "Synchronise automatiquement le statut paye ou partiellement paye dans votre ERP.",
  },
  {
    event: "invoice.converted",
    when: "Lorsqu'un devis / proforma est transforme en facture definitive.",
    usage: "Met a jour la reference finale et le lien vers la nouvelle facture.",
  },
  {
    event: "accounting_entry.validated",
    when: "Lorsqu'une ecriture comptable SYSCOHADA est figee dans le grand livre.",
    usage: "Confirme l'archivage irreversible cote comptabilite.",
  },
  {
    event: "webhook.ping",
    when: "Envoye manuellement via POST /api/v1/webhooks/{id}/test ou le bouton Tester.",
    usage: "Permet de valider votre URL HTTPS et votre verification HMAC avant mise en production.",
  },
];

export const WEBHOOK_RETRY_SCHEDULE = [
  { attempt: "Tentative 1", delay: "Immediate", note: "Envoi initial depuis l'Outbox." },
  { attempt: "Tentative 2", delay: "+ 1 minute", note: "Si votre serveur n'a pas repondu HTTP 2xx sous 10 s." },
  { attempt: "Tentative 3", delay: "+ 5 minutes", note: "Reessai automatique avec le meme id de livraison." },
  { attempt: "Tentative 4", delay: "+ 30 minutes", note: "Reessai en cas d'indisponibilite prolongee." },
  { attempt: "Tentative 5", delay: "+ 2 heures", note: "Avant-dernier essai automatique." },
  { attempt: "Tentative 6", delay: "+ 12 heures", note: "Dernier essai automatique ; au-dela passe en statut dead_letter." },
];

export const CODE_AUTH_GET: CodeSnippetMap = {
  curl: `curl https://ceilow.com/api/v1/company \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE"`,
  node: `const res = await fetch("https://ceilow.com/api/v1/company", {
  headers: {
    Authorization: \`Bearer \${process.env.CEILOW_API_KEY}\`,
  },
});
const { success, data, error } = await res.json();`,
  python: `import os, requests

res = requests.get(
    "https://ceilow.com/api/v1/company",
    headers={"Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}"},
    timeout=15,
)
payload = res.json()`,
  php: `$response = Http::withToken(config('services.ceilow.key'))
    ->get('https://ceilow.com/api/v1/company');
$payload = $response->json();`,
};

export const CODE_CREATE_INVOICE: CodeSnippetMap = {
  curl: `curl -X POST https://ceilow.com/api/v1/invoices \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  -H "Idempotency-Key: 7c9e6679-7425-40de-944b-e07fc1f90ae7" \\
  -H "Content-Type: application/json" \\
  -d '{
    "type": "invoice",
    "external_ref": "POS-TICKET-0042",
    "branch_name": "Boutique Akpakpa",
    "operator_name": "Caissier Mireille",
    "client": {
      "name": "Boulangerie Kilimandjaro",
      "email": "compta@exemple.bj",
      "ifu": "3202612345678"
    },
    "issue_date": "2026-12-13",
    "due_date": "2026-12-13",
    "payment_method": "mobile_money_mtn",
    "aib_rate": "none",
    "auto_normalize": true,
    "lines": [
      {
        "description": "Assortiment boulangerie",
        "quantity": 2,
        "unit_price": 5000,
        "tax_group": "B"
      }
    ]
  }'`,
  node: `const res = await fetch("https://ceilow.com/api/v1/invoices", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.CEILOW_API_KEY}\`,
    "Idempotency-Key": crypto.randomUUID(),
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    type: "invoice",
    external_ref: "POS-TICKET-0042",
    branch_name: "Boutique Akpakpa",
    operator_name: "Caissier Mireille",
    client: {
      name: "Boulangerie Kilimandjaro",
      email: "compta@exemple.bj",
      ifu: "3202612345678",
    },
    issue_date: "2026-12-13",
    due_date: "2026-12-13",
    payment_method: "mobile_money_mtn",
    auto_normalize: true,
    lines: [
      { description: "Assortiment boulangerie", quantity: 2, unit_price: 5000, tax_group: "B" },
    ],
  }),
});
const json = await res.json();
// HTTP 201 : json.data.mecef.dgi_code et json.data.mecef.qr_code_raw sont prets.`,
  python: `import os, uuid, requests

resp = requests.post(
    "https://ceilow.com/api/v1/invoices",
    headers={
        "Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}",
        "Idempotency-Key": str(uuid.uuid4()),
    },
    json={
        "type": "invoice",
        "external_ref": "POS-TICKET-0042",
        "branch_name": "Boutique Akpakpa",
        "operator_name": "Caissier Mireille",
        "client": {
            "name": "Boulangerie Kilimandjaro",
            "email": "compta@exemple.bj",
            "ifu": "3202612345678",
        },
        "issue_date": "2026-12-13",
        "due_date": "2026-12-13",
        "payment_method": "mobile_money_mtn",
        "auto_normalize": True,
        "lines": [
            {"description": "Assortiment boulangerie", "quantity": 2, "unit_price": 5000, "tax_group": "B"}
        ],
    },
    timeout=20,
)
print(resp.json()["data"]["mecef"]["dgi_code"])`,
  php: `$response = Http::withToken(config('services.ceilow.key'))
    ->withHeaders(['Idempotency-Key' => (string) Str::uuid()])
    ->post('https://ceilow.com/api/v1/invoices', [
        'type' => 'invoice',
        'external_ref' => 'POS-TICKET-0042',
        'branch_name' => 'Boutique Akpakpa',
        'operator_name' => 'Caissier Mireille',
        'client' => [
            'name' => 'Boulangerie Kilimandjaro',
            'email' => 'compta@exemple.bj',
            'ifu' => '3202612345678',
        ],
        'issue_date' => '2026-12-13',
        'due_date' => '2026-12-13',
        'payment_method' => 'mobile_money_mtn',
        'auto_normalize' => true,
        'lines' => [
            ['description' => 'Assortiment boulangerie', 'quantity' => 2, 'unit_price' => 5000, 'tax_group' => 'B'],
        ],
    ]);`,
};

export const CODE_PRINT_SHARE: CodeSnippetMap = {
  curl: `# 1. Chaine QR brute pour imprimante thermique ESC/POS (text/plain)
curl -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  "https://ceilow.com/api/v1/invoices/INV_ID/qrcode?format=raw"

# 2. Telecharger le ticket 80 mm (remplacez ticket par ticket58 ou a4)
curl -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  -o ticket.pdf "https://ceilow.com/api/v1/invoices/INV_ID/pdf?format=ticket"

# 3. Creer un lien public temporaire (7 jours = 10080 minutes)
curl -X POST https://ceilow.com/api/v1/invoices/INV_ID/public-link \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  -H "Content-Type: application/json" \\
  -d '{ "format": "ticket", "expires_in_minutes": 10080 }'

# 4. Envoyer la facture PDF par e-mail
curl -X POST https://ceilow.com/api/v1/invoices/INV_ID/send-email \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  -H "Content-Type: application/json" \\
  -d '{ "format": "a4", "subject": "Votre facture certifiee" }'`,
  node: `// 1. Chaine QR brute ESC/POS
const qrRaw = await fetch(
  "https://ceilow.com/api/v1/invoices/INV_ID/qrcode?format=raw",
  { headers: { Authorization: \`Bearer \${process.env.CEILOW_API_KEY}\` } }
).then((r) => r.text());

// 2. Lien client temporaire revocable
const link = await fetch(
  "https://ceilow.com/api/v1/invoices/INV_ID/public-link",
  {
    method: "POST",
    headers: {
      Authorization: \`Bearer \${process.env.CEILOW_API_KEY}\`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ format: "ticket58", expires_in_minutes: 10080 }),
  }
).then((r) => r.json());
// -> link.data.url et link.data.pdf_url`,
  python: `# 1. Chaine QR brute ESC/POS
qr_raw = requests.get(
    "https://ceilow.com/api/v1/invoices/INV_ID/qrcode",
    params={"format": "raw"},
    headers={"Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}"},
    timeout=15,
).text

# 2. Envoi direct par e-mail
mail = requests.post(
    "https://ceilow.com/api/v1/invoices/INV_ID/send-email",
    headers={"Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}"},
    json={"format": "ticket", "to": "client@exemple.bj"},
    timeout=20,
).json()`,
  php: `// 1. Chaine QR brute pour imprimante thermique
$qrRaw = Http::withToken(config('services.ceilow.key'))
    ->get('https://ceilow.com/api/v1/invoices/INV_ID/qrcode', ['format' => 'raw'])
    ->body();

// 2. Lien temporaire a partager par SMS ou WhatsApp
$link = Http::withToken(config('services.ceilow.key'))
    ->post('https://ceilow.com/api/v1/invoices/INV_ID/public-link', [
        'format' => 'ticket',
        'expires_in_minutes' => 10080,
    ])->json('data.url');`,
};

export const CODE_WEBHOOK_MANAGE: CodeSnippetMap = {
  curl: `# 1. Enregistrer un endpoint HTTPS et recuperer le secret whsec_...
curl -X POST https://ceilow.com/api/v1/webhooks \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  -H "Content-Type: application/json" \\
  -d '{
    "url": "https://mon-erp.exemple.bj/webhooks/ceilow",
    "description": "Serveur de caisse principal",
    "events": ["invoice.normalized", "invoice.mecef_failed", "invoice.paid"]
  }'

# 2. Envoyer un ping de test immediat (webhook.ping)
curl -X POST https://ceilow.com/api/v1/webhooks/WH_ID/test \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE"

# 3. Consulter l'historique des livraisons et erreurs eventuelles
curl -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  https://ceilow.com/api/v1/webhooks/WH_ID/deliveries

# 4. Supprimer l'endpoint
curl -X DELETE https://ceilow.com/api/v1/webhooks/WH_ID \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE"`,
  node: `// Creer l'endpoint HTTPS (le secret signing_secret n'est affiche qu'une seule fois)
const created = await fetch("https://ceilow.com/api/v1/webhooks", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.CEILOW_API_KEY}\`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    url: "https://mon-erp.exemple.bj/webhooks/ceilow",
    description: "Serveur caisse principal",
    events: ["invoice.normalized", "invoice.paid"],
  }),
}).then((r) => r.json());
const signingSecret = created.data.signing_secret;

// Declencher un ping de test immediat
await fetch(\`https://ceilow.com/api/v1/webhooks/\${created.data.id}/test\`, {
  method: "POST",
  headers: { Authorization: \`Bearer \${process.env.CEILOW_API_KEY}\` },
});

// Supprimer l'endpoint quand vous n'en avez plus besoin
await fetch(\`https://ceilow.com/api/v1/webhooks/\${created.data.id}\`, {
  method: "DELETE",
  headers: { Authorization: \`Bearer \${process.env.CEILOW_API_KEY}\` },
});`,
  python: `# Creer un endpoint HTTPS webhook
created = requests.post(
    "https://ceilow.com/api/v1/webhooks",
    headers={"Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}"},
    json={
        "url": "https://mon-erp.exemple.bj/webhooks/ceilow",
        "description": "Serveur caisse principal",
        "events": ["invoice.normalized", "invoice.paid"],
    },
    timeout=15,
).json()
secret = created["data"]["signing_secret"]`,
  php: `$created = Http::withToken(config('services.ceilow.key'))
    ->post('https://ceilow.com/api/v1/webhooks', [
        'url' => 'https://mon-erp.exemple.bj/webhooks/ceilow',
        'description' => 'Serveur caisse principal',
        'events' => ['invoice.normalized', 'invoice.paid'],
    ])->json();`,
};

export const CODE_WEBHOOK_VERIFY: CodeSnippetMap = {
  curl: `# Verifiez ces 3 elements a la reception d'un appel POST sur votre serveur :
# 1) En-tete HTTP : X-Ceilow-Signature: t=1765619000,v1=a9f3...
# 2) En-tete HTTP : X-Ceilow-Event: invoice.normalized
# 3) Calcul attendu : HMAC_SHA256(secret = "whsec_...", message = "<t>.<corps_brut_json>")
#    + Rejeter si |now - t| > 300 secondes (anti-replay)
#    + Repondre HTTP 200 rapidement (sous 10 secondes)`,
  node: `import crypto from "node:crypto";

export function verifierSignatureCeilow(
  rawBody: string,
  header: string,
  secret: string
): boolean {
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=")));
  const timestamp = Number(parts.t);
  const signature = parts.v1 || "";

  // Rejeter les requetes vieilles de plus de 5 minutes
  if (!timestamp || Math.abs(Math.floor(Date.now() / 1000) - timestamp) > 300) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", secret)
    .update(\`\${timestamp}.\${rawBody}\`, "utf8")
    .digest("hex");

  const a = Buffer.from(signature, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}`,
  python: `import hmac, hashlib, time

def verifier_signature_ceilow(raw_body: bytes, header: str, secret: str) -> bool:
    parts = dict(item.split("=", 1) for item in header.split(",") if "=" in item)
    ts = int(parts.get("t", "0") or 0)
    sig = parts.get("v1", "")

    if not ts or abs(int(time.time()) - ts) > 300:
        return False

    signed_payload = f"{ts}.".encode("utf-8") + raw_body
    expected = hmac.new(secret.encode("utf-8"), signed_payload, hashlib.sha256).hexdigest()
    return hmac.compare_digest(sig, expected)`,
  php: `<?php
function verifierSignatureCeilow(string $rawBody, string $header, string $secret): bool {
    $parts = [];
    foreach (explode(',', $header) as $segment) {
        [$k, $v] = array_pad(explode('=', trim($segment), 2), 2, '');
        if ($k !== '') $parts[$k] = $v;
    }

    $ts = (int) ($parts['t'] ?? 0);
    $sig = $parts['v1'] ?? '';
    if (!$ts || abs(time() - $ts) > 300) {
        return false;
    }

    $expected = hash_hmac('sha256', $ts . '.' . $rawBody, $secret);
    return hash_equals($expected, $sig);
}`,
};

export const CODE_PAYMENTS_CREDITS: CodeSnippetMap = {
  curl: `# A) Enregistrer un paiement Mobile Money sur une facture
curl -X POST https://ceilow.com/api/v1/invoices/INV_ID/payments \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  -H "Idempotency-Key: 9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d" \\
  -H "Content-Type: application/json" \\
  -d '{ "external_ref": "MOMO-88412", "amount": 11800, "payment_date": "2026-12-13", "payment_method": "mobile_money_mtn" }'

# B) Emettre un avoir (annulation ou retour) lie a la facture d'origine
curl -X POST https://ceilow.com/api/v1/invoices \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  -H "Idempotency-Key: 3f2504e0-4f89-11d3-9a0c-0305e82c3301" \\
  -H "Content-Type: application/json" \\
  -d '{ "type": "credit_note", "reference_invoice_id": "INV_ID", "client_id": "CLIENT_ID", "issue_date": "2026-12-13", "due_date": "2026-12-13", "auto_normalize": true, "lines": [{"description": "Retour article", "quantity": 1, "unit_price": 5000, "tax_group": "B"}] }'`,
  node: `// 1. Paiement partiel ou total
await fetch("https://ceilow.com/api/v1/invoices/INV_ID/payments", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.CEILOW_API_KEY}\`,
    "Idempotency-Key": crypto.randomUUID(),
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    external_ref: "MOMO-88412",
    amount: 11800,
    payment_date: "2026-12-13",
    payment_method: "mobile_money_mtn",
  }),
});

// 2. Avoir lie a la facture certifiee d'origine
await fetch("https://ceilow.com/api/v1/invoices", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.CEILOW_API_KEY}\`,
    "Idempotency-Key": crypto.randomUUID(),
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    type: "credit_note",
    reference_invoice_id: "INV_ID",
    client_id: "CLIENT_ID",
    issue_date: "2026-12-13",
    due_date: "2026-12-13",
    auto_normalize: true,
    lines: [{ description: "Retour article", quantity: 1, unit_price: 5000, tax_group: "B" }],
  }),
});`,
  python: `requests.post(
    "https://ceilow.com/api/v1/invoices/INV_ID/payments",
    headers={
        "Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}",
        "Idempotency-Key": str(uuid.uuid4()),
    },
    json={
        "external_ref": "MOMO-88412",
        "amount": 11800,
        "payment_date": "2026-12-13",
        "payment_method": "mobile_money_mtn",
    },
    timeout=15,
)`,
  php: `Http::withToken(config('services.ceilow.key'))
    ->withHeaders(['Idempotency-Key' => (string) Str::uuid()])
    ->post('https://ceilow.com/api/v1/invoices/INV_ID/payments', [
        'external_ref' => 'MOMO-88412',
        'amount' => 11800,
        'payment_date' => '2026-12-13',
        'payment_method' => 'mobile_money_mtn',
    ]);`,
};

export const CODE_MECEF_USAGE: CodeSnippetMap = {
  curl: `# 1. Enregistrer le jeton SyGMEF de l'etablissement (scope company:mecef_write)
curl -X PUT https://ceilow.com/api/v1/company/mecef \\
  -H "Authorization: Bearer clw_live_VOTRE_CLE" \\
  -H "Content-Type: application/json" \\
  -d '{ "mecef_token": "VOTRE_JETON_SYGMEF_DGI", "mode": "production" }'

# 2. Tester le jeton deja enregistre, sans le reecrire
curl -X POST https://ceilow.com/api/v1/company/mecef/test \\
  -H "Authorization: Bearer clw_live_VOTRE_CLE"

# 3. Consulter la consommation mensuelle et le statut du profil actif
curl -H "Authorization: Bearer clw_live_VOTRE_CLE" \\
  https://ceilow.com/api/v1/usage`,
  node: `// Mettre a jour le jeton DGI + verifier la concordance IFU
const mecef = await fetch("https://ceilow.com/api/v1/company/mecef", {
  method: "PUT",
  headers: {
    Authorization: \`Bearer \${process.env.CEILOW_API_KEY}\`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    mecef_token: process.env.DGI_SYGMEF_TOKEN,
    mode: "production",
  }),
}).then((r) => r.json());

// Tester le jeton deja enregistre (sans le reecrire)
const test = await fetch("https://ceilow.com/api/v1/company/mecef/test", {
  method: "POST",
  headers: { Authorization: \`Bearer \${process.env.CEILOW_API_KEY}\` },
}).then((r) => r.json());

// Lire le quota du mois en cours
const usage = await fetch("https://ceilow.com/api/v1/usage", {
  headers: { Authorization: \`Bearer \${process.env.CEILOW_API_KEY}\` },
}).then((r) => r.json());`,
  python: `headers = {"Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}"}

# 1. Enregistrer le jeton SyGMEF
requests.put(
    "https://ceilow.com/api/v1/company/mecef",
    headers=headers,
    json={"mecef_token": os.environ["DGI_SYGMEF_TOKEN"], "mode": "production"},
    timeout=20,
)

# 2. Tester le jeton sans le reecrire
requests.post("https://ceilow.com/api/v1/company/mecef/test", headers=headers, timeout=20)

# 3. Lire le quota du mois
usage = requests.get(
    "https://ceilow.com/api/v1/usage",
    headers={"Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}"},
    timeout=15,
).json()`,
  php: `$http = Http::withToken(config('services.ceilow.key'));

// 1. Enregistrer le jeton SyGMEF
$http->put('https://ceilow.com/api/v1/company/mecef', [
    'mecef_token' => config('services.ceilow.dgi_token'),
    'mode' => 'production',
]);

// 2. Tester le jeton sans le reecrire
$http->post('https://ceilow.com/api/v1/company/mecef/test');

// 3. Lire le quota du mois
$usage = $http->get('https://ceilow.com/api/v1/usage')->json('data');`,
};

export const CODE_ACCOUNTING: CodeSnippetMap = {
  curl: `curl -X POST https://ceilow.com/api/v1/accounting/entries \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  -H "Idempotency-Key: 110e8400-e29b-41d4-a716-446655440000" \\
  -H "Content-Type: application/json" \\
  -d '{
    "date": "2026-12-13",
    "journal": "purchases",
    "description": "Achat fournitures bureau",
    "auto_validate": true,
    "lines": [
      { "account_code": "6055", "debit": 50000, "credit": 0, "description": "Fournitures HT" },
      { "account_code": "4452", "debit": 9000, "credit": 0, "description": "TVA recuperable 18%" },
      { "account_code": "4011", "debit": 0, "credit": 59000, "description": "Dette fournisseur" }
    ]
  }'`,
  node: `const res = await fetch("https://ceilow.com/api/v1/accounting/entries", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.CEILOW_API_KEY}\`,
    "Idempotency-Key": crypto.randomUUID(),
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    date: "2026-12-13",
    journal: "purchases",
    description: "Achat fournitures bureau",
    auto_validate: true,
    lines: [
      { account_code: "6055", debit: 50000, credit: 0 },
      { account_code: "4452", debit: 9000, credit: 0 },
      { account_code: "4011", debit: 0, credit: 59000 },
    ],
  }),
});`,
  python: `requests.post(
    "https://ceilow.com/api/v1/accounting/entries",
    headers={
        "Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}",
        "Idempotency-Key": str(uuid.uuid4()),
    },
    json={
        "date": "2026-12-13",
        "journal": "purchases",
        "description": "Achat fournitures bureau",
        "auto_validate": True,
        "lines": [
            {"account_code": "6055", "debit": 50000, "credit": 0},
            {"account_code": "4452", "debit": 9000, "credit": 0},
            {"account_code": "4011", "debit": 0, "credit": 59000},
        ],
    },
    timeout=15,
)`,
  php: `Http::withToken(config('services.ceilow.key'))
    ->withHeaders(['Idempotency-Key' => (string) Str::uuid()])
    ->post('https://ceilow.com/api/v1/accounting/entries', [
        'date' => '2026-12-13',
        'journal' => 'purchases',
        'description' => 'Achat fournitures bureau',
        'auto_validate' => true,
        'lines' => [
            ['account_code' => '6055', 'debit' => 50000, 'credit' => 0],
            ['account_code' => '4452', 'debit' => 9000, 'credit' => 0],
            ['account_code' => '4011', 'debit' => 0, 'credit' => 59000],
        ],
    ]);`,
};


// ---------------------------------------------------------------------------
// Pagination, filtres et champs de reference
// ---------------------------------------------------------------------------

export const PAGINATION_ROWS = [
  {
    route: "GET /api/v1/invoices",
    mode: "Par page",
    params: "page, limit (25 par defaut, 100 max)",
    filters: "type, status, mecef_state, client_id, external_ref, search, from, to",
  },
  {
    route: "GET /api/v1/third-parties",
    mode: "Par page",
    params: "page, limit (25 par defaut, 100 max)",
    filters: "type, ifu, external_ref, search",
  },
  {
    route: "GET /api/v1/accounting/entries",
    mode: "Par curseur",
    params: "cursor, limit (50 par defaut, 100 max)",
    filters: "journal, status, from, to",
  },
  {
    route: "GET /api/v1/third-parties/{id}/ledger",
    mode: "Par curseur",
    params: "cursor, limit (50 par defaut, 100 max), envelope=cursor",
    filters: "aucun",
  },
  {
    route: "GET /api/v1/webhooks/{id}/deliveries",
    mode: "Par curseur",
    params: "cursor, limit (50 par defaut, 100 max)",
    filters: "aucun",
  },
];

export const DATE_FILTER_ROWS = [
  { route: "GET /api/v1/vat/preview", params: "from, to (AAAA-MM-JJ)" },
  { route: "GET /api/v1/reporting/profit-loss", params: "from, to (AAAA-MM-JJ)" },
  { route: "GET /api/v1/reporting/balance-sheet", params: "as_of (AAAA-MM-JJ)" },
  { route: "GET /api/v1/accounts/{code}/balance", params: "from, to (AAAA-MM-JJ)" },
];

export const CODE_PAGINATION: CodeSnippetMap = {
  curl: `# Pagination par page : 2e page de 50 factures certifiees de decembre
curl -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  "https://ceilow.com/api/v1/invoices?page=2&limit=50&mecef_state=confirmed&from=2026-12-01&to=2026-12-31"

# Pagination par curseur : reprenez next_cursor tant que has_more vaut true
curl -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  "https://ceilow.com/api/v1/accounting/entries?limit=50&cursor=CURSEUR_RECU"`,
  node: `const headers = { Authorization: "Bearer " + process.env.CEILOW_API_KEY };

// Parcourir toutes les ecritures (pagination par curseur)
let cursor = undefined;
do {
  const url = new URL("https://ceilow.com/api/v1/accounting/entries");
  url.searchParams.set("limit", "100");
  if (cursor) url.searchParams.set("cursor", cursor);

  const json = await fetch(url, { headers }).then((r) => r.json());
  for (const entry of json.data) {
    console.log(entry.reference);
  }
  cursor = json.meta?.has_more ? json.meta.next_cursor : undefined;
} while (cursor);`,
  python: `import os, requests

headers = {"Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}"}

# Parcourir toutes les factures certifiees (pagination par page)
page = 1
while True:
    res = requests.get(
        "https://ceilow.com/api/v1/invoices",
        headers=headers,
        params={"page": page, "limit": 100, "mecef_state": "confirmed"},
        timeout=20,
    ).json()
    for invoice in res["data"]:
        print(invoice["reference"])
    meta = res.get("meta", {})
    if page * meta.get("limit", 100) >= meta.get("total", 0):
        break
    page += 1`,
  php: `$http = Http::withToken(config('services.ceilow.key'));

// Parcourir toutes les ecritures (pagination par curseur)
$cursor = null;
do {
    $json = $http->get('https://ceilow.com/api/v1/accounting/entries', array_filter([
        'limit' => 100,
        'cursor' => $cursor,
    ]))->json();

    foreach ($json['data'] as $entry) {
        // traiter $entry['reference']
    }
    $cursor = ($json['meta']['has_more'] ?? false) ? $json['meta']['next_cursor'] : null;
} while ($cursor);`,
};

export const INVOICE_FIELD_ROWS = [
  { field: "type", kind: "texte", required: "Non", rule: "invoice (defaut), quote (proforma) ou credit_note (avoir).", example: "invoice" },
  { field: "external_ref", kind: "texte", required: "Non", rule: "Votre numero de ticket ou de commande, 120 caracteres max. Utile pour retrouver la facture.", example: "POS-TICKET-0042" },
  { field: "client_id", kind: "texte", required: "Oui, sauf si client", rule: "Identifiant d'un tiers deja cree via /third-parties. A utiliser quand le client revient souvent.", example: "cm4xcli0001" },
  { field: "client", kind: "objet", required: "Oui, sauf si client_id", rule: "Client cree ou retrouve a la volee. name et email sont obligatoires, ifu (13 chiffres) conseille pour une entreprise.", example: "{ name, email, ifu }" },
  { field: "reference_invoice_id", kind: "texte", required: "Avoir uniquement", rule: "Identifiant de la facture certifiee d'origine. Ceilow extrait et formate automatiquement les 24 caracteres sans tirets requis par SyGMEF.", example: "cm4xinv0042" },
  { field: "issue_date", kind: "date", required: "Oui", rule: "Date d'emission au format AAAA-MM-JJ.", example: "2026-12-13" },
  { field: "due_date", kind: "date", required: "Oui", rule: "Date d'echeance, egale ou posterieure a issue_date. Pour une vente comptoir, mettez la meme date.", example: "2026-12-13" },
  { field: "lines[].description", kind: "texte", required: "Oui", rule: "Libelle imprime sur le ticket, 300 caracteres max.", example: "Assortiment boulangerie" },
  { field: "lines[].quantity", kind: "nombre", required: "Oui", rule: "Strictement positive, jusqu'a 4 decimales.", example: "2" },
  { field: "lines[].unit_price", kind: "nombre", required: "Oui", rule: "Prix unitaire HORS TAXE (HT), jusqu'a 4 decimales. Ceilow calcule la TVA a partir de ce prix.", example: "5000" },
  { field: "lines[].tax_group", kind: "lettre", required: "Non", rule: "Groupe de taxation DGI A a F. B (TVA 18 %) par defaut. Voir le tableau des referentiels.", example: "B" },
  { field: "lines[].vat_rate", kind: "nombre", required: "Non", rule: "Taux en pourcentage, deduit du groupe de taxation si absent.", example: "18" },
  { field: "lines[].tax_specific", kind: "nombre", required: "Non", rule: "Montant total de la taxe specifique pour toute la quantite de la ligne (non unitaire), en FCFA.", example: "500" },
  { field: "lines[].accounting_account", kind: "texte", required: "Non", rule: "Compte SYSCOHADA de produit pour l'ecriture comptable (ex: 7011).", example: "7011" },
  { field: "payment_method", kind: "texte", required: "Non", rule: "Moyen de reglement (voir tableau des moyens de paiement).", example: "mobile_money_mtn" },
  { field: "aib_rate", kind: "texte", required: "Non", rule: "none (defaut), rate_1 ou rate_5. Laissez none pour les ventes comptoir/particuliers sans AIB.", example: "none" },
  { field: "aib_amount", kind: "entier", required: "Non", rule: "Montant AIB impose en FCFA, ajoute au total TTC. Utile uniquement si vous imposez votre propre arrondi.", example: "0" },
  { field: "tourist_tax_amount", kind: "entier", required: "Non", rule: "Taxe de sejour en FCFA, ajoutee au total TTC (hotellerie). 0 par defaut.", example: "0" },
  { field: "operator_name / cashier_name", kind: "texte", required: "Non", rule: "Nom du caissier, transmis a la DGI et imprime sur le ticket. Les deux champs sont equivalents.", example: "Caissier Mireille" },
  { field: "branch_name", kind: "texte", required: "Non", rule: "Nom de la boutique ou filiale imprime sur le ticket.", example: "Boutique Akpakpa" },
  { field: "notes", kind: "texte", required: "Non", rule: "Note interne ou visible sur la facture A4, 1000 caracteres max.", example: "Livraison avant 17h" },
  { field: "additional_description", kind: "texte", required: "Non", rule: "Texte complementaire sous les lignes, 500 caracteres max.", example: "Commande speciale" },
  { field: "commercial_message", kind: "texte", required: "Non", rule: "Message de bas de ticket, 300 caracteres max.", example: "Merci de votre visite" },
  { field: "auto_normalize", kind: "booleen", required: "Non", rule: "true pour certifier tout de suite aupres de la DGI. false cree un brouillon a valider plus tard.", example: "true" },
  { field: "normalization_mode", kind: "texte", required: "Non", rule: "sync (defaut) attend la DGI jusqu'a 15 s, async repond tout de suite en HTTP 202.", example: "sync" },
];

export const AMOUNT_RULES = [
  "unit_price est toujours hors taxe. Ceilow ajoute la TVA ligne par ligne selon le groupe de taxation.",
  "Le montant d'une ligne vaut quantite x prix unitaire, arrondi au FCFA entier. tax_specific est le total de taxe specifique de toute la ligne.",
  "Total TTC = total HT + TVA + taxes specifiques + AIB + taxe de sejour. Tous les montants renvoyes par l'API sont des entiers en FCFA, strictement alignes avec le ticket PDF et la DGI.",
  "Exemple : 2 x 5 000 HT en groupe B (sans AIB) = 10 000 HT + 1 800 TVA = 11 800 TTC. Avec AIB 5 % (500 F) = 12 300 TTC.",
  "Votre caisse vend en TTC ? Divisez le prix TTC par 1,18 et arrondissez, ou envoyez le prix HT avec 4 decimales.",
];

export const CODE_INVOICE_EDIT: CodeSnippetMap = {
  curl: `# Modifier un BROUILLON (auto_normalize=false a la creation)
curl -X PATCH https://ceilow.com/api/v1/invoices/INV_ID \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  -H "Content-Type: application/json" \\
  -d '{ "notes": "Livraison avant 17h", "lines": [{ "description": "Baguette", "quantity": 10, "unit_price": 400, "tax_group": "B" }] }'

# Supprimer un BROUILLON
curl -X DELETE https://ceilow.com/api/v1/invoices/INV_ID \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE"

# Consulter l'historique des echanges avec la DGI
curl -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  https://ceilow.com/api/v1/invoices/INV_ID/mecef-logs`,
  node: `const base = "https://ceilow.com/api/v1/invoices/INV_ID";
const headers = {
  Authorization: "Bearer " + process.env.CEILOW_API_KEY,
  "Content-Type": "application/json",
};

// Modifier un brouillon
await fetch(base, {
  method: "PATCH",
  headers,
  body: JSON.stringify({ notes: "Livraison avant 17h" }),
});

// Supprimer un brouillon
await fetch(base, { method: "DELETE", headers });

// Historique DGI
const logs = await fetch(base + "/mecef-logs", { headers }).then((r) => r.json());`,
  python: `import os, requests

base = "https://ceilow.com/api/v1/invoices/INV_ID"
headers = {"Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}"}

requests.patch(base, headers=headers, json={"notes": "Livraison avant 17h"}, timeout=15)
requests.delete(base, headers=headers, timeout=15)
logs = requests.get(base + "/mecef-logs", headers=headers, timeout=15).json()`,
  php: `$http = Http::withToken(config('services.ceilow.key'));
$base = 'https://ceilow.com/api/v1/invoices/INV_ID';

$http->patch($base, ['notes' => 'Livraison avant 17h']);
$http->delete($base);
$logs = $http->get($base . '/mecef-logs')->json('data');`,
};

export const CODE_HEALTH: CodeSnippetMap = {
  curl: `# Sonde de sante : aucune cle requise
curl https://ceilow.com/api/v1/health`,
  node: `// Sonde de monitoring pour votre ERP : alerte si l'API ne repond pas 200
const res = await fetch("https://ceilow.com/api/v1/health");
if (!res.ok) {
  console.error("API Ceilow indisponible, HTTP " + res.status);
}`,
  python: `import requests

res = requests.get("https://ceilow.com/api/v1/health", timeout=5)
print("OK" if res.ok else f"Indisponible: HTTP {res.status_code}")`,
  php: `$ok = Http::timeout(5)->get('https://ceilow.com/api/v1/health')->successful();`,
};

export const CODE_PUBLIC_LINKS: CodeSnippetMap = {
  curl: `# Lister les liens publics d'une facture
curl -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  https://ceilow.com/api/v1/invoices/INV_ID/public-link

# Revoquer un lien immediatement (le client verra une page "lien expire")
curl -X DELETE https://ceilow.com/api/v1/invoices/INV_ID/public-link/LINK_ID \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE"`,
  node: `const headers = { Authorization: "Bearer " + process.env.CEILOW_API_KEY };
const base = "https://ceilow.com/api/v1/invoices/INV_ID/public-link";

const links = await fetch(base, { headers }).then((r) => r.json());
await fetch(base + "/" + links.data[0].id, { method: "DELETE", headers });`,
  python: `import os, requests

headers = {"Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}"}
base = "https://ceilow.com/api/v1/invoices/INV_ID/public-link"

links = requests.get(base, headers=headers, timeout=15).json()["data"]
requests.delete(f"{base}/{links[0]['id']}", headers=headers, timeout=15)`,
  php: `$http = Http::withToken(config('services.ceilow.key'));
$base = 'https://ceilow.com/api/v1/invoices/INV_ID/public-link';

$links = $http->get($base)->json('data');
$http->delete($base . '/' . $links[0]['id']);`,
};

export const THERMAL_NODE_SNIPPET = `// Imprimer la ligne QR sur une imprimante thermique ESC/POS (Node.js)
// 1. Recuperez la chaine QR brute de la facture certifiee
const qrRaw = await fetch(
  "https://ceilow.com/api/v1/invoices/INV_ID/qrcode?format=raw",
  { headers: { Authorization: "Bearer " + process.env.CEILOW_API_KEY } }
).then((r) => r.text());

// 2. Construisez la commande ESC/POS "QR Code" (GS ( k) avec cette chaine
const data = Buffer.from(qrRaw, "utf8");
const len = data.length + 3;
const qr = Buffer.concat([
  Buffer.from([0x1d, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00]), // modele 2
  Buffer.from([0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, 0x06]),       // taille module 6
  Buffer.from([0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x31]),       // correction M
  Buffer.from([0x1d, 0x28, 0x6b, len & 0xff, len >> 8, 0x31, 0x50, 0x30]),
  data,
  Buffer.from([0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30]),       // imprimer
]);

// 3. Envoyez les octets a votre imprimante (USB, reseau ou Bluetooth)
//    ex: net.createConnection({ host: "192.168.1.50", port: 9100 }).end(qr);`;

export const KIOSK_WINDOWS_SNIPPET = `:: Caisse Windows : Chrome imprime sans fenetre de confirmation
:: Creez un raccourci avec cette cible, puis definissez votre imprimante
:: thermique comme imprimante par defaut de Windows.
"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --kiosk-printing --app=https://ceilow.com/facturation`;

export const THERMAL_PRINT_STEPS = [
  "Creez la facture avec auto_normalize: true. La reponse contient ticket_pdf_url (80 mm) et ticket_58mm_pdf_url (58 mm).",
  "Telechargez le PDF avec votre cle (GET .../pdf?format=ticket) et envoyez-le a l'imprimante, ou ouvrez le lien public sur la caisse.",
  "Pour piloter l'imprimante en ESC/POS pur, recuperez la chaine QR brute (GET .../qrcode?format=raw) et imprimez-la avec la commande QR de l'imprimante.",
  "Sur une caisse Windows sans developpement, lancez Chrome avec --kiosk-printing : le ticket sort en un clic, sans fenetre de confirmation.",
];

export const CODE_BATCH_IMPORT: CodeSnippetMap = {
  curl: `# Importer jusqu'a 100 clients ou fournisseurs en un appel
curl -X POST https://ceilow.com/api/v1/third-parties/batch \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  -H "Content-Type: application/json" \\
  -d '{ "items": [
    { "external_ref": "CLI-001", "name": "Boulangerie Kilimandjaro", "type": "client", "email": "compta@exemple.bj" },
    { "external_ref": "FOU-014", "name": "Grossiste Cotonou", "type": "supplier", "email": "achats@exemple.bj" }
  ] }'

# Creer jusqu'a 100 comptes SYSCOHADA en un appel
curl -X POST https://ceilow.com/api/v1/accounts/batch \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  -H "Content-Type: application/json" \\
  -d '{ "items": [
    { "code": "7011", "name": "Ventes de marchandises", "type": "revenue" },
    { "code": "6055", "name": "Fournitures de bureau", "type": "expense" }
  ] }'`,
  node: `const headers = {
  Authorization: "Bearer " + process.env.CEILOW_API_KEY,
  "Content-Type": "application/json",
};

// Maximum 100 elements par appel : decoupez vos listes plus longues
const tiers = await fetch("https://ceilow.com/api/v1/third-parties/batch", {
  method: "POST",
  headers,
  body: JSON.stringify({
    items: [
      { external_ref: "CLI-001", name: "Boulangerie Kilimandjaro", type: "client", email: "compta@exemple.bj" },
    ],
  }),
}).then((r) => r.json());

const comptes = await fetch("https://ceilow.com/api/v1/accounts/batch", {
  method: "POST",
  headers,
  body: JSON.stringify({
    items: [{ code: "7011", name: "Ventes de marchandises", type: "revenue" }],
  }),
}).then((r) => r.json());`,
  python: `import os, requests

headers = {"Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}"}

requests.post(
    "https://ceilow.com/api/v1/third-parties/batch",
    headers=headers,
    json={"items": [
        {"external_ref": "CLI-001", "name": "Boulangerie Kilimandjaro", "type": "client", "email": "compta@exemple.bj"},
    ]},
    timeout=30,
)

requests.post(
    "https://ceilow.com/api/v1/accounts/batch",
    headers=headers,
    json={"items": [{"code": "7011", "name": "Ventes de marchandises", "type": "revenue"}]},
    timeout=30,
)`,
  php: `$http = Http::withToken(config('services.ceilow.key'));

$http->post('https://ceilow.com/api/v1/third-parties/batch', [
    'items' => [
        ['external_ref' => 'CLI-001', 'name' => 'Boulangerie Kilimandjaro', 'type' => 'client', 'email' => 'compta@exemple.bj'],
    ],
]);

$http->post('https://ceilow.com/api/v1/accounts/batch', [
    'items' => [['code' => '7011', 'name' => 'Ventes de marchandises', 'type' => 'revenue']],
]);`,
};

export const CODE_ENTRY_LIFECYCLE: CodeSnippetMap = {
  curl: `# Valider une ecriture brouillon (irreversible)
curl -X POST https://ceilow.com/api/v1/accounting/entries/ENTRY_ID/validate \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE"

# Extourner une ecriture : cree l'ecriture inverse EXT-<reference> en brouillon
curl -X POST https://ceilow.com/api/v1/accounting/entries/ENTRY_ID/reverse \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE"`,
  node: `const headers = { Authorization: "Bearer " + process.env.CEILOW_API_KEY };
const base = "https://ceilow.com/api/v1/accounting/entries/ENTRY_ID";

await fetch(base + "/validate", { method: "POST", headers });

// Une ecriture ne peut etre extournee qu'une seule fois (409 sinon)
const reversal = await fetch(base + "/reverse", { method: "POST", headers }).then((r) => r.json());`,
  python: `import os, requests

headers = {"Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}"}
base = "https://ceilow.com/api/v1/accounting/entries/ENTRY_ID"

requests.post(base + "/validate", headers=headers, timeout=15)
reversal = requests.post(base + "/reverse", headers=headers, timeout=15).json()`,
  php: `$http = Http::withToken(config('services.ceilow.key'));
$base = 'https://ceilow.com/api/v1/accounting/entries/ENTRY_ID';

$http->post($base . '/validate');
$reversal = $http->post($base . '/reverse')->json('data');`,
};

export const CODE_OAUTH_FLOW: CodeSnippetMap = {
  curl: `# 1. Echanger le code d'autorisation contre un access_token
curl -X POST https://ceilow.com/api/v1/oauth/token \\
  -H "Content-Type: application/json" \\
  -d '{
    "grant_type": "authorization_code",
    "client_id": "clw_app_VOTRE_ID",
    "client_secret": "VOTRE_SECRET",
    "code": "CODE_RECU_SUR_VOTRE_CALLBACK",
    "redirect_uri": "https://votre-saas.com/callback",
    "code_verifier": "VERIFIER_PKCE"
  }'

# 2. Renouveler l'acces avec le refresh_token
curl -X POST https://ceilow.com/api/v1/oauth/token \\
  -H "Content-Type: application/json" \\
  -d '{ "grant_type": "refresh_token", "client_id": "clw_app_VOTRE_ID", "client_secret": "VOTRE_SECRET", "refresh_token": "REFRESH_TOKEN" }'

# 3. Appeler l'API au nom d'une entreprise cliente
curl -H "Authorization: Bearer ACCESS_TOKEN" \\
  -H "X-Ceilow-Company-Id: COMPANY_ID" \\
  https://ceilow.com/api/v1/company

# 4. (Partenaire verifie) Rattacher une nouvelle entreprise cliente
curl -X POST https://ceilow.com/api/v1/partner/companies \\
  -H "Authorization: Bearer ACCESS_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{ "name": "Boulangerie Kilimandjaro", "ifu": "3202612345678", "email": "contact@kilimandjaro.bj", "scopes": ["invoices:write", "invoices:validate"] }'`,
  node: `// 1. Echange du code (cote serveur uniquement : le client_secret ne doit jamais quitter votre serveur)
const tokens = await fetch("https://ceilow.com/api/v1/oauth/token", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    grant_type: "authorization_code",
    client_id: process.env.CEILOW_CLIENT_ID,
    client_secret: process.env.CEILOW_CLIENT_SECRET,
    code,
    redirect_uri: "https://votre-saas.com/callback",
    code_verifier,
  }),
}).then((r) => r.json());

// 2. Renouvellement
const renewed = await fetch("https://ceilow.com/api/v1/oauth/token", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    grant_type: "refresh_token",
    client_id: process.env.CEILOW_CLIENT_ID,
    client_secret: process.env.CEILOW_CLIENT_SECRET,
    refresh_token: tokens.data.refresh_token,
  }),
}).then((r) => r.json());

// 3. Appel delegue
const company = await fetch("https://ceilow.com/api/v1/company", {
  headers: {
    Authorization: "Bearer " + tokens.data.access_token,
    "X-Ceilow-Company-Id": companyId,
  },
}).then((r) => r.json());`,
  python: `import os, requests

token_url = "https://ceilow.com/api/v1/oauth/token"
app = {"client_id": os.environ["CEILOW_CLIENT_ID"], "client_secret": os.environ["CEILOW_CLIENT_SECRET"]}

tokens = requests.post(token_url, json={
    **app,
    "grant_type": "authorization_code",
    "code": code,
    "redirect_uri": "https://votre-saas.com/callback",
    "code_verifier": code_verifier,
}, timeout=15).json()["data"]

renewed = requests.post(token_url, json={
    **app,
    "grant_type": "refresh_token",
    "refresh_token": tokens["refresh_token"],
}, timeout=15).json()

company = requests.get(
    "https://ceilow.com/api/v1/company",
    headers={
        "Authorization": f"Bearer {tokens['access_token']}",
        "X-Ceilow-Company-Id": company_id,
    },
    timeout=15,
).json()`,
  php: `$app = [
    'client_id' => config('services.ceilow.client_id'),
    'client_secret' => config('services.ceilow.client_secret'),
];

$tokens = Http::post('https://ceilow.com/api/v1/oauth/token', $app + [
    'grant_type' => 'authorization_code',
    'code' => $code,
    'redirect_uri' => 'https://votre-saas.com/callback',
    'code_verifier' => $codeVerifier,
])->json('data');

$renewed = Http::post('https://ceilow.com/api/v1/oauth/token', $app + [
    'grant_type' => 'refresh_token',
    'refresh_token' => $tokens['refresh_token'],
])->json();

$company = Http::withToken($tokens['access_token'])
    ->withHeaders(['X-Ceilow-Company-Id' => $companyId])
    ->get('https://ceilow.com/api/v1/company')
    ->json();`,
};

const WEBHOOK_ENVELOPE_HEAD = (event: string, id: string) => `{
  "id": "whdel_${id}",
  "event": "${event}",
  "environment": "live",
  "company_id": "cm4xcomp001",
  "created_at": "2026-12-13T09:15:02.000Z",
  "data": `;

export const WEBHOOK_PAYLOAD_EXAMPLES: Array<{ event: string; label: string; json: string }> = [
  {
    event: "invoice.normalized",
    label: "Facture certifiee",
    json:
      WEBHOOK_ENVELOPE_HEAD("invoice.normalized", "a1b2c3") +
      `{
    "invoice_id": "cm4xinv0042",
    "reference": "FAC-2026-00042",
    "external_ref": "POS-TICKET-0042",
    "type": "invoice",
    "currency": "XOF",
    "total_ttc": 11800,
    "mecef": {
      "state": "confirmed",
      "dgi_code": "LIVE-ABCD-EFGH-1234-5678",
      "nim": "IN01009999",
      "counters": "42/42 FV",
      "is_sandbox": false
    }
  }
}`,
  },
  {
    event: "invoice.mecef_failed",
    label: "Rejet definitif DGI",
    json:
      WEBHOOK_ENVELOPE_HEAD("invoice.mecef_failed", "d4e5f6") +
      `{
    "invoice_id": "cm4xinv0043",
    "reference": "FAC-2026-00043",
    "external_ref": "POS-TICKET-0043",
    "mecef_uid": "1ce7924b-ad17-4413-ad09-52a3cdf66767",
    "error": "Jeton e-MECeF invalide ou expire"
  }
}`,
  },
  {
    event: "invoice.paid",
    label: "Paiement enregistre",
    json:
      WEBHOOK_ENVELOPE_HEAD("invoice.paid", "g7h8i9") +
      `{
    "invoice_id": "cm4xinv0042",
    "reference": "FAC-2026-00042",
    "payment_id": "cm4xpay0007",
    "amount": 11800,
    "payment_method": "mobile_money_mtn",
    "is_fully_paid": true,
    "currency": "XOF"
  }
}`,
  },
  {
    event: "invoice.converted",
    label: "Devis converti",
    json:
      WEBHOOK_ENVELOPE_HEAD("invoice.converted", "j1k2l3") +
      `{
    "quote_id": "cm4xqte0011",
    "quote_reference": "DEV-2026-00011",
    "invoice_id": "cm4xinv0044",
    "invoice_reference": "FAC-2026-00044",
    "total_ttc": 59000,
    "currency": "XOF"
  }
}`,
  },
  {
    event: "accounting_entry.validated",
    label: "Ecriture validee",
    json:
      WEBHOOK_ENVELOPE_HEAD("accounting_entry.validated", "m4n5o6") +
      `{
    "entry_id": "cm4xent0101",
    "reference": "VTE-FAC-2026-00042",
    "journal": "sales",
    "date": "2026-12-13T00:00:00.000Z",
    "invoice_id": "cm4xinv0042"
  }
}`,
  },
  {
    event: "webhook.ping",
    label: "Test de connexion",
    json:
      WEBHOOK_ENVELOPE_HEAD("webhook.ping", "p7q8r9") +
      `{
    "message": "Test de connectivite webhook Ceilow v1",
    "endpoint_id": "cm4xwh0001"
  }
}`,
  },
];
