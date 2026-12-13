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
    searchKeywords: "json structure success data error error_code request_id 201 202 asynchrone",
    toc: [
      { id: "enveloppe", label: "Structure standard JSON" },
      { id: "synchrone-async", label: "Reponses 201 (immediat) vs 202 (asynchrone)" },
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
    searchKeywords: "webhook endpoint hmac sha256 x-ceilow-signature ssrf localhost ngrok webhook.site retry dead_letter deliveries",
    toc: [
      { id: "role-webhooks", label: "A quoi sert un webhook ?" },
      { id: "gestion-api", label: "Creer, tester et lister un endpoint" },
      { id: "evenements", label: "Evenements disponibles & payload recu" },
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
    searchKeywords: "post /api/v1/invoices auto_normalize branch_name operator_name cashier_name validate retry-mecef",
    toc: [
      { id: "flux-creation", label: "Creer et certifier en 1 appel" },
      { id: "champs-caisse", label: "Nom de filiale et de caissier" },
      { id: "validation-reprise", label: "Valider un brouillon ou reprendre apres delai DGI" },
    ],
  },
  {
    id: "print-share",
    groupId: "invoicing",
    groupLabel: "Facturation & e-MECeF",
    title: "Tickets thermiques, QR & Partage client",
    subtitle:
      "Generez des tickets pre-formates en 80 mm, 58 mm ou A4, recuperez la chaine QR brute ESC/POS, creez des liens publics temporaires ou envoyez par e-mail.",
    searchKeywords: "pdf format ticket ticket58 a4 qrcode raw esc/pos public-link send-email resend",
    toc: [
      { id: "formats-disponibles", label: "Choisir le bon format ou canal" },
      { id: "exemples-impression", label: "Telecharger PDF, QR brut, lien client & e-mail" },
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
    searchKeywords: "syscohada third-parties accounts accounting entries balance-sheet profit-loss vat",
    toc: [
      { id: "tiers-plan", label: "Clients, fournisseurs et comptes" },
      { id: "ecritures", label: "Passer une ecriture en partie double" },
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
    searchKeywords: "oauth2 pkce authorize token x-ceilow-company-id partner companies",
    toc: [
      { id: "flux-oauth", label: "Flux d'autorisation OAuth 2.0 + PKCE" },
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
    fix: "Verifiez le jeton sur SyGMEF et testez via PUT /api/v1/company/mecef.",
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
    cause: "Appel de POST /send-email sans champ to alors que le client n'a pas d'e-mail.",
    fix: "Passez une adresse e-mail valide dans le champ to de la requete /send-email.",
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
  https://ceilow.com/api/v1/webhooks/WH_ID/deliveries`,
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
await fetch(\`https://ceilow.com/api/v1/webhooks/\${created.data.endpoint.id}/test\`, {
  method: "POST",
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
  -d '{ "token": "VOTRE_JETON_SYGMEF_DGI", "mode": "production" }'

# 2. Consulter la consommation mensuelle et le statut du profil actif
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
    token: process.env.DGI_SYGMEF_TOKEN,
    mode: "production",
  }),
}).then((r) => r.json());

// Lire le quota du mois en cours
const usage = await fetch("https://ceilow.com/api/v1/usage", {
  headers: { Authorization: \`Bearer \${process.env.CEILOW_API_KEY}\` },
}).then((r) => r.json());`,
  python: `usage = requests.get(
    "https://ceilow.com/api/v1/usage",
    headers={"Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}"},
    timeout=15,
).json()`,
  php: `$usage = Http::withToken(config('services.ceilow.key'))
    ->get('https://ceilow.com/api/v1/usage')
    ->json('data');`,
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
