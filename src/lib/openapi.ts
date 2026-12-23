import { API_V1_SCOPES, WEBHOOK_EVENTS } from "@/lib/validators/api-v1";

type Json = Record<string, unknown>;

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const param = (name: string) => ({ $ref: `#/components/parameters/${name}` });

const T = {
  system: "Systeme",
  company: "Entreprise",
  parties: "Tiers",
  invoices: "Facturation & e-MECeF",
  accounting: "Comptabilite SYSCOHADA",
  webhooks: "Webhooks",
  oauth: "Partenaires OAuth",
} as const;

function body(schemaName: string, example?: unknown): Json {
  return {
    required: true,
    content: {
      "application/json": {
        schema: ref(schemaName),
        ...(example !== undefined ? { example } : {}),
      },
    },
  };
}

const errorResponses: Json = {
  "400": { description: "JSON invalide ou en-tete Idempotency-Key manquant", content: { "application/json": { schema: ref("ErrorEnvelope") } } },
  "401": { description: "Cle API absente, invalide, revoquee ou expiree", content: { "application/json": { schema: ref("ErrorEnvelope") } } },
  "403": { description: "Permission (scope) manquante, Production non approuvee ou profil suspendu", content: { "application/json": { schema: ref("ErrorEnvelope") } } },
  "404": { description: "Ressource introuvable", content: { "application/json": { schema: ref("ErrorEnvelope") } } },
  "422": { description: "Donnees invalides ou regle metier refusee", content: { "application/json": { schema: ref("ErrorEnvelope") } } },
  "429": { description: "Limite de cadence ou plafond journalier Sandbox atteint (voir Retry-After)", content: { "application/json": { schema: ref("ErrorEnvelope") } } },
};

function ok(description: string, schema: string = "SuccessEnvelope", status = "200"): Json {
  return {
    [status]: {
      description,
      content: { "application/json": { schema: ref(schema) } },
    },
  };
}

interface OpInput {
  tag: string;
  summary: string;
  description?: string;
  parameters?: unknown[];
  requestBody?: Json;
  responses: Json;
  idempotent?: boolean;
  noAuth?: boolean;
}

function op(input: OpInput): Json {
  const parameters = [
    ...(input.idempotent ? [param("IdempotencyKey")] : []),
    ...(input.parameters ?? []),
  ];
  return {
    tags: [input.tag],
    summary: input.summary,
    ...(input.description ? { description: input.description } : {}),
    ...(parameters.length ? { parameters } : {}),
    ...(input.requestBody ? { requestBody: input.requestBody } : {}),
    ...(input.noAuth ? { security: [] } : {}),
    responses: { ...input.responses, ...(input.noAuth ? {} : errorResponses) },
  };
}

const idParam = (name = "id", description = "Identifiant de la ressource") => ({
  name,
  in: "path",
  required: true,
  schema: { type: "string" },
  description,
});

const queryParam = (name: string, description: string, schema: Json = { type: "string" }) => ({
  name,
  in: "query",
  required: false,
  schema,
  description,
});

const EX_LINE = { description: "Assortiment boulangerie", quantity: 2, unit_price: 5000, tax_group: "B" };

export function buildOpenApiSpec(serverUrl = "https://ceilow.com") {
  const pageParams = [param("PageParam"), param("LimitParam")];
  const cursorParams = [param("CursorParam"), param("LimitParam")];
  const dateRange = [param("FromDateParam"), param("ToDateParam")];

  return {
    openapi: "3.1.0",
    info: {
      title: "API Publique Ceilow (v1)",
      version: "1.0.0",
      description:
        "API REST officielle pour l'integration de la facturation certifiee DGI e-MECeF Benin, du multi-IFU et multi-filiales, de la comptabilite SYSCOHADA revisee, des reglements Mobile Money, de l'impression thermique 80/58 mm et des webhooks. Mode Test (clw_test_) ouvert gratuitement des l'inscription (500 factures simulees/jour par defaut). Mode Reel Production (clw_live_) ouvert apres autorisation Ceilow, essai gratuit 7 jours unique par IFU et continuite sans coupure au depassement du volume mensuel. Les montants sont des entiers XOF (FCFA). Les prix unitaires de lignes (unit_price) sont toujours hors taxe (HT).",
      contact: {
        name: "Support API Ceilow",
        email: "contact@ceilow.com",
        url: `${serverUrl}/developers`,
      },
    },
    servers: [
      {
        url: serverUrl,
        description: "Production & Sandbox Ceilow (differencies par prefixe cle clw_live_ vs clw_test_)",
      },
    ],
    tags: [
      { name: T.system, description: "Sante et decouverte OpenAPI" },
      { name: T.company, description: "Profil contribuable multi-IFU/filiale, configuration jeton e-MECeF, test DGI et consommation/quota" },
      { name: T.parties, description: "Clients et fournisseurs avec grand livre auxiliaire" },
      { name: T.invoices, description: "Proformas, factures, avoirs plafonnes, paiements, PDF et QR Code" },
      { name: T.accounting, description: "Plan comptable, ecritures partie double, journal OD et reporting" },
      { name: T.webhooks, description: "Notifications temps reel signees HMAC-SHA256" },
      { name: T.oauth, description: "Consentement delegue OAuth 2.0" },
    ],
    components: {
      securitySchemes: {
        ApiKeyBearer: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "clw_test_... | clw_live_...",
          description: "Cle API d'entreprise (Sandbox ou Production).",
        },
        PartnerOAuth2: {
          type: "oauth2",
          description: "Acces delegue partenaire avec en-tete X-Ceilow-Company-Id.",
          flows: {
            authorizationCode: {
              authorizationUrl: `${serverUrl}/oauth/authorize`,
              tokenUrl: `${serverUrl}/api/v1/oauth/token`,
              scopes: Object.fromEntries(API_V1_SCOPES.map((s) => [s, `Permission ${s}`])),
            },
          },
        },
      },
      parameters: {
        IdempotencyKey: {
          name: "Idempotency-Key",
          in: "header",
          required: true,
          schema: { type: "string", maxLength: 128 },
          description: "Cle d'idempotence unique (UUID v4 recommande) pour garantir un replay exact sans doublon.",
          example: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
        },
        PageParam: {
          name: "page",
          in: "query",
          schema: { type: "integer", minimum: 1, default: 1 },
          description: "Numero de page (pagination par page).",
        },
        LimitParam: {
          name: "limit",
          in: "query",
          schema: { type: "integer", minimum: 1, maximum: 100 },
          description: "Nombre d'elements par page (25 par defaut sur les listes par page, 50 sur les listes par curseur, 100 maximum).",
        },
        CursorParam: {
          name: "cursor",
          in: "query",
          schema: { type: "string" },
          description: "Curseur renvoye dans meta.next_cursor pour obtenir la page suivante.",
        },
        FromDateParam: {
          name: "from",
          in: "query",
          schema: { type: "string", format: "date" },
          description: "Date de debut incluse (AAAA-MM-JJ).",
          example: "2026-12-01",
        },
        ToDateParam: {
          name: "to",
          in: "query",
          schema: { type: "string", format: "date" },
          description: "Date de fin incluse (AAAA-MM-JJ).",
          example: "2026-12-31",
        },
        PdfFormatParam: {
          name: "format",
          in: "query",
          schema: { type: "string", enum: ["a4", "ticket", "ticket58"], default: "a4" },
          description: "a4 (bureautique), ticket (rouleau 80 mm) ou ticket58 (rouleau 58 mm).",
        },
        QrFormatParam: {
          name: "format",
          in: "query",
          schema: { type: "string", enum: ["json", "raw", "png", "svg"], default: "json" },
          description: "raw renvoie la chaine texte brute a envoyer a une imprimante ESC/POS.",
        },
      },
      schemas: {
        SuccessEnvelope: {
          type: "object",
          required: ["success", "data", "error"],
          properties: {
            success: { type: "boolean", const: true },
            data: { description: "Objet ou liste demandee" },
            error: { type: "null" },
            meta: { type: "object", additionalProperties: true, description: "Pagination (page, limit, total, next_cursor, has_more)" },
            request_id: { type: "string" },
          },
        },
        ErrorEnvelope: {
          type: "object",
          required: ["success", "data", "error", "error_code", "request_id"],
          properties: {
            success: { type: "boolean", const: false },
            data: { type: "null" },
            error: { type: "string" },
            error_code: {
              type: "string",
              description:
                "Code machine (ex: UNAUTHORIZED, API_PRODUCTION_NOT_APPROVED, API_SUBSCRIPTION_SUSPENDED, API_PROFILE_REVOKED, API_PROFILE_SUSPENDED, API_SANDBOX_BLOCKED, SANDBOX_DAILY_LIMIT_REACHED, MECEF_NOT_CONFIGURED, MECEF_IFU_MISMATCH, MECEF_TOKEN_INVALID, MECEF_EMCF_INACTIVE, MECEF_DGI_UNREACHABLE, MISSING_CLIENT_EMAIL, PUBLIC_LINK_EXPIRED, INVOICE_IMMUTABLE, VALIDATION_ERROR).",
            },
            request_id: { type: "string" },
            details: {
              type: "object",
              description: "Contexte optionnel et etapes de resolution (ex: remediation_steps, expected_ifu, dgi_ifu).",
              additionalProperties: true,
            },
            errors: {
              type: "array",
              items: { type: "object", properties: { field: { type: "string" }, message: { type: "string" } } },
            },
          },
        },
        MecefConfigUpdateRequest: {
          type: "object",
          required: ["mecef_token"],
          properties: {
            mecef_token: { type: "string", minLength: 10, description: "Jeton JWT genere sur SyGMEF pour cet IFU (https://sygmef.impots.bj en Production ou https://developper.impots.bj/sygmef-test en Test DGI)." },
            mode: { type: "string", enum: ["sandbox", "production"], default: "production" },
            ifu: { type: "string", pattern: "^\\d{13}$", description: "IFU attendu (13 chiffres), verifie aupres de la DGI." },
            test_connection: { type: "boolean", default: true },
          },
        },
        ThirdPartyCreateRequest: {
          type: "object",
          required: ["name", "type"],
          properties: {
            external_ref: { type: "string", maxLength: 120, description: "Votre identifiant interne (upsert)." },
            name: { type: "string", maxLength: 200 },
            type: { type: "string", enum: ["client", "supplier"] },
            ifu: { type: "string", pattern: "^\\d{13}$" },
            rccm: { type: "string" },
            address: { type: "string" },
            postal_code: { type: "string" },
            city: { type: "string" },
            country: { type: "string", default: "Bénin" },
            email: { type: "string", format: "email", nullable: true, description: "Optionnel : un nom et/ou numero de telephone suffisent." },
            phone: { type: "string" },
            payment_terms: { type: "integer", minimum: 0, maximum: 365, description: "Delai de paiement en jours." },
          },
        },
        ThirdPartyUpdateRequest: {
          type: "object",
          description: "Memes champs que la creation (tous optionnels, sauf type non modifiable) plus is_active.",
          properties: {
            name: { type: "string" },
            email: { type: "string", format: "email" },
            phone: { type: "string" },
            address: { type: "string" },
            is_active: { type: "boolean" },
          },
        },
        ThirdPartyBatchRequest: {
          type: "object",
          required: ["items"],
          properties: { items: { type: "array", minItems: 1, maxItems: 100, items: ref("ThirdPartyCreateRequest") } },
        },
        InvoiceLineInput: {
          type: "object",
          required: ["description", "quantity"],
          description: "Fournir soit unit_price (HT par defaut, ou TTC si price_mode='tax_inclusive'), soit unit_price_ttc (toujours TTC exact).",
          properties: {
            description: { type: "string", maxLength: 300 },
            quantity: { type: "number", exclusiveMinimum: 0, description: "Jusqu'a 4 decimales." },
            unit_price: { type: "number", minimum: 0, description: "Prix unitaire HT (ou TTC si price_mode='tax_inclusive'), jusqu'a 4 decimales." },
            unit_price_ttc: { type: "number", minimum: 0, description: "Prix unitaire TTC exact en FCFA (alternative a unit_price ; Ceilow derive HT et TVA sans ecart d'arrondi)." },
            vat_rate: { type: "number", minimum: 0, maximum: 100 },
            tax_group: { type: "string", enum: ["A", "B", "C", "D", "E", "F"], default: "B", description: "Groupe de taxation DGI (B = TVA 18 %)." },
            tax_specific: { type: "number", minimum: 0, description: "Montant total de taxe specifique en FCFA pour l'ensemble de la quantite de la ligne (non unitaire)." },
            accounting_account: { type: "string", description: "Compte SYSCOHADA de produit (ex: 7011)." },
          },
        },
        InlineClientInput: {
          type: "object",
          required: ["name"],
          description: "Client cree ou retrouve a la volee. L'email est optionnel (nom et/ou telephone suffisent).",
          properties: {
            external_ref: { type: "string" },
            name: { type: "string" },
            ifu: { type: "string", pattern: "^\\d{13}$" },
            rccm: { type: "string" },
            address: { type: "string" },
            city: { type: "string" },
            country: { type: "string" },
            email: { type: "string", format: "email", nullable: true },
            phone: { type: "string" },
          },
        },
        InvoiceCreateRequest: {
          type: "object",
          required: ["issue_date", "due_date", "lines"],
          description: "Fournir client_id OU client. reference_invoice_id est obligatoire pour un avoir (credit_note). price_mode='tax_inclusive' ou lines[].unit_price_ttc permet d'envoyer des prix TTC fixes (ex: 1 000 FCFA exact).",
          properties: {
            type: { type: "string", enum: ["invoice", "quote", "credit_note"], default: "invoice" },
            price_mode: { type: "string", enum: ["tax_exclusive", "tax_inclusive"], default: "tax_exclusive", description: "tax_exclusive (HT par defaut) ou tax_inclusive (unit_price saisi en TTC exact)." },
            external_ref: { type: "string", maxLength: 120 },
            client_id: { type: "string" },
            client: ref("InlineClientInput"),
            reference_invoice_id: { type: "string", description: "Obligatoire pour credit_note : Ceilow extrait automatiquement les 24 caracteres sans tirets pour SyGMEF." },
            issue_date: { type: "string", format: "date" },
            due_date: { type: "string", format: "date", description: "Superieure ou egale a issue_date." },
            lines: { type: "array", minItems: 1, maxItems: 200, items: ref("InvoiceLineInput") },
            payment_method: { type: "string", enum: ["cash", "bank_transfer", "check", "mobile_money_mtn", "mobile_money_moov", "mobile_money_celtiis", "credit_card", "credit", "western_union", "other"] },
            aib_rate: { type: "string", enum: ["none", "rate_1", "rate_5"], default: "none", description: "Laissez none pour les ventes comptoir/particuliers sans AIB." },
            aib_amount: { type: "integer", minimum: 0, description: "Montant AIB impose en FCFA (sinon calcule), ajoute au total TTC." },
            tourist_tax_amount: { type: "integer", minimum: 0, default: 0 },
            notes: { type: "string", maxLength: 1000 },
            additional_description: { type: "string", maxLength: 500 },
            commercial_message: { type: "string", maxLength: 300 },
            operator_name: { type: "string", maxLength: 100, description: "Nom du caissier, transmis a la DGI et imprime." },
            cashier_name: { type: "string", maxLength: 100, description: "Alias de operator_name." },
            branch_name: { type: "string", maxLength: 120, description: "Nom de la boutique ou filiale imprime sur le ticket." },
            auto_normalize: { type: "boolean", default: false, description: "true = certification DGI immediate." },
            normalization_mode: { type: "string", enum: ["sync", "async"], default: "sync" },
          },
        },
        InvoiceUpdateRequest: {
          type: "object",
          description: "Brouillon uniquement. Tous les champs sont optionnels.",
          properties: {
            client_id: { type: "string" },
            issue_date: { type: "string", format: "date" },
            due_date: { type: "string", format: "date" },
            lines: { type: "array", items: ref("InvoiceLineInput") },
            payment_method: { type: "string" },
            aib_rate: { type: "string", enum: ["none", "rate_1", "rate_5"] },
            notes: { type: "string" },
            operator_name: { type: "string" },
            branch_name: { type: "string" },
          },
        },
        InvoiceConvertRequest: {
          type: "object",
          properties: {
            auto_normalize: { type: "boolean", default: false },
            normalization_mode: { type: "string", enum: ["sync", "async"], default: "sync" },
            issue_date: { type: "string", format: "date" },
            due_date: { type: "string", format: "date" },
          },
        },
        InvoiceValidateRequest: {
          type: "object",
          properties: { normalization_mode: { type: "string", enum: ["sync", "async"], default: "sync" } },
        },
        InvoiceSendEmailRequest: {
          type: "object",
          properties: {
            to: { type: "string", format: "email", description: "Destinataire. Par defaut : e-mail du client de la facture." },
            cc: { type: "array", maxItems: 5, items: { type: "string", format: "email" } },
            subject: { type: "string", maxLength: 200 },
            message: { type: "string", maxLength: 4000 },
            format: { type: "string", enum: ["a4", "ticket", "ticket58"], default: "a4" },
          },
        },
        PaymentCreateRequest: {
          type: "object",
          required: ["amount", "payment_date", "payment_method"],
          properties: {
            external_ref: { type: "string" },
            amount: { type: "integer", minimum: 1, description: "Montant en FCFA entier." },
            payment_date: { type: "string", format: "date" },
            payment_method: { type: "string", enum: ["cash", "bank_transfer", "check", "mobile_money_mtn", "mobile_money_moov", "mobile_money_celtiis", "credit_card", "credit", "western_union", "other"] },
            reference: { type: "string", maxLength: 120 },
          },
        },
        PublicLinkCreateRequest: {
          type: "object",
          properties: {
            format: { type: "string", enum: ["ticket", "ticket58", "a4"], default: "ticket" },
            expires_in_minutes: { type: "integer", minimum: 15, maximum: 43200, default: 10080 },
          },
        },
        AccountCreateRequest: {
          type: "object",
          required: ["code", "name", "type"],
          properties: {
            code: { type: "string", pattern: "^[1-8]\\d{1,7}$" },
            name: { type: "string" },
            type: { type: "string", enum: ["asset", "liability", "equity", "revenue", "expense"] },
            parent_code: { type: "string" },
            is_postable: { type: "boolean", default: true },
          },
        },
        AccountBatchRequest: {
          type: "object",
          required: ["items"],
          properties: { items: { type: "array", minItems: 1, maxItems: 100, items: ref("AccountCreateRequest") } },
        },
        JournalLineInput: {
          type: "object",
          required: ["account_code"],
          description: "Soit debit > 0, soit credit > 0, jamais les deux.",
          properties: {
            account_code: { type: "string" },
            debit: { type: "number", minimum: 0, default: 0 },
            credit: { type: "number", minimum: 0, default: 0 },
            description: { type: "string" },
            maturity_date: { type: "string", format: "date" },
            third_party: { type: "string" },
          },
        },
        JournalEntryCreateRequest: {
          type: "object",
          required: ["date", "description", "lines"],
          properties: {
            external_ref: { type: "string" },
            date: { type: "string", format: "date" },
            journal: { type: "string", enum: ["purchases", "sales", "bank", "cash", "payroll", "od"], default: "od" },
            reference: { type: "string" },
            description: { type: "string", minLength: 3 },
            lines: { type: "array", minItems: 2, items: ref("JournalLineInput"), description: "Total debit = total credit." },
            auto_validate: { type: "boolean", default: false },
          },
        },
        WebhookCreateRequest: {
          type: "object",
          required: ["url", "events"],
          properties: {
            url: { type: "string", format: "uri", description: "URL HTTPS publique (localhost et IP privees refusees)." },
            events: { type: "array", minItems: 1, items: { type: "string", enum: [...WEBHOOK_EVENTS] } },
            description: { type: "string", maxLength: 200 },
          },
        },
        OAuthTokenRequest: {
          type: "object",
          required: ["grant_type", "client_id", "client_secret"],
          properties: {
            grant_type: { type: "string", enum: ["authorization_code", "refresh_token"] },
            client_id: { type: "string" },
            client_secret: { type: "string" },
            code: { type: "string", description: "Requis pour authorization_code." },
            redirect_uri: { type: "string" },
            code_verifier: { type: "string", description: "PKCE." },
            refresh_token: { type: "string", description: "Requis pour refresh_token." },
          },
        },
        PartnerCompanyCreateRequest: {
          type: "object",
          required: ["name", "ifu", "email", "scopes"],
          properties: {
            name: { type: "string" },
            ifu: { type: "string", pattern: "^\\d{13}$" },
            rccm: { type: "string" },
            email: { type: "string", format: "email" },
            tax_regime: { type: "string", enum: ["auto_entrepreneur", "micro", "simplifie", "reel", "tps"], default: "reel" },
            environment: { type: "string", enum: ["test", "live"], default: "live" },
            scopes: { type: "array", minItems: 1, items: { type: "string", enum: [...API_V1_SCOPES] } },
          },
        },
        InvoiceResponse: {
          type: "object",
          properties: {
            id: { type: "string" },
            reference: { type: "string" },
            total_ttc: { type: "integer", description: "Total net TTC en FCFA (subtotal_ht + vat_amount + taxes specifiques + aib_amount + tourist_tax_amount)." },
            mecef: {
              type: "object",
              properties: {
                state: { type: "string", enum: ["draft", "submitted", "confirmed", "failed"] },
                dgi_code: { type: "string" },
                nim: { type: "string" },
                counters: { type: "string" },
                qr_code_raw: { type: "string" },
              },
            },
            pdf_url: { type: "string" },
            ticket_pdf_url: { type: "string" },
            ticket_58mm_pdf_url: { type: "string" },
            qrcode_raw_url: { type: "string" },
          },
        },
        WebhookCreatedResponse: {
          type: "object",
          description: "Les champs de l'endpoint sont a plat dans data, avec le secret affiche une seule fois.",
          properties: {
            id: { type: "string" },
            url: { type: "string" },
            events: { type: "array", items: { type: "string" } },
            is_active: { type: "boolean" },
            signing_secret: { type: "string", description: "whsec_... visible une seule fois." },
          },
        },
        UsageResponse: {
          type: "object",
          properties: {
            period: { type: "string" },
            certified_invoices: { type: "integer" },
            included_quota: { type: "integer" },
            overage_invoices: { type: "integer" },
            billing_status: { type: "string" },
          },
        },
        HealthResponse: {
          type: "object",
          properties: { status: { type: "string", example: "ok" }, database: { type: "string", example: "up" } },
        },
      },
    },
    security: [{ ApiKeyBearer: [] }],
    paths: {
      "/api/v1/health": {
        get: op({
          tag: T.system,
          summary: "Verification de sante et connectivite base de donnees",
          noAuth: true,
          responses: { ...ok("Plateforme operationnelle", "HealthResponse"), "503": { description: "Base de donnees indisponible" } },
        }),
      },
      "/api/v1/openapi.json": {
        get: op({
          tag: T.system,
          summary: "Specification OpenAPI 3.1 dynamique (ajoutez ?download=1 pour telecharger)",
          noAuth: true,
          parameters: [queryParam("download", "Mettre 1 pour forcer le telechargement du fichier", { type: "string", enum: ["1"] })],
          responses: { "200": { description: "Document OpenAPI JSON" } },
        }),
      },
      "/api/v1/company": {
        get: op({
          tag: T.company,
          summary: "Profil fiscal resolu (etablissement/filiale ou entreprise), statut e-MECeF (token_source) et flag is_web_accounting_synced",
          responses: ok("Profil etablissement/filiale (sans secret)"),
        }),
      },
      "/api/v1/company/mecef": {
        put: op({
          tag: T.company,
          summary: "Enregistre ou renouvelle le jeton e-MECeF de la cle/filiale apres verification stricte de correspondance d'IFU aupres de la DGI (scope company:mecef_write)",
          requestBody: body("MecefConfigUpdateRequest", { mecef_token: "VOTRE_JETON_SYGMEF_DGI", mode: "production", test_connection: true }),
          responses: {
            ...ok("Jeton chiffre et verifie, NIM synchronise"),
            "503": { description: "MECEF_DGI_UNREACHABLE" },
          },
        }),
      },
      "/api/v1/company/mecef/test": {
        post: op({
          tag: T.company,
          summary: "Teste la connexion DGI e-MECeF du profil/etablissement actif et verifie la correspondance d'IFU, sans rien reecrire",
          responses: ok("Statut machine e-MCF et NIM verifies"),
        }),
      },
      "/api/v1/usage": {
        get: op({
          tag: T.company,
          summary: "Consommation mensuelle de factures certifiees, quota inclus, surplus estime, statut de facturation et profil fiscal actif",
          responses: ok("Synthese consommation et abonnement", "UsageResponse"),
        }),
      },
      "/api/v1/third-parties": {
        get: op({
          tag: T.parties,
          summary: "Liste paginee (par page) des clients et fournisseurs",
          parameters: [
            ...pageParams,
            queryParam("type", "Filtrer par type", { type: "string", enum: ["client", "supplier"] }),
            queryParam("ifu", "Filtrer par IFU exact (13 chiffres)"),
            queryParam("external_ref", "Filtrer par votre reference interne"),
            queryParam("search", "Recherche texte sur nom, e-mail, telephone ou IFU"),
          ],
          responses: ok("Liste paginee (meta.page, meta.limit, meta.total)"),
        }),
        post: op({
          tag: T.parties,
          summary: "Creation ou upsert d'un tiers par external_ref (email optionnel : nom + telephone suffisent)",
          requestBody: body("ThirdPartyCreateRequest", { external_ref: "CLI-001", name: "Boulangerie Kilimandjaro", type: "client", phone: "+2290197001122", ifu: "3202612345678" }),
          responses: { ...ok("Tiers mis a jour"), ...ok("Tiers cree", "SuccessEnvelope", "201") },
        }),
      },
      "/api/v1/third-parties/batch": {
        post: op({
          tag: T.parties,
          summary: "Import par lot (maximum 100 tiers)",
          requestBody: body("ThirdPartyBatchRequest", { items: [{ name: "Client A", type: "client", email: "a@exemple.bj" }] }),
          responses: ok("Rapport par ligne"),
        }),
      },
      "/api/v1/third-parties/{id}": {
        get: op({ tag: T.parties, summary: "Detail d'un tiers et solde", parameters: [idParam()], responses: ok("Tiers") }),
        patch: op({
          tag: T.parties,
          summary: "Mise a jour partielle d'un tiers",
          parameters: [idParam()],
          requestBody: body("ThirdPartyUpdateRequest", { phone: "+22997000000" }),
          responses: ok("Mis a jour"),
        }),
      },
      "/api/v1/third-parties/{id}/ledger": {
        get: op({
          tag: T.parties,
          summary: "Grand livre auxiliaire du tiers (pagination par curseur)",
          parameters: [
            idParam(),
            ...cursorParams,
            queryParam("envelope", "Mettre cursor pour recevoir data.items et meta.next_cursor", { type: "string", enum: ["cursor"] }),
          ],
          responses: ok("Ecritures"),
        }),
      },
      "/api/v1/invoices": {
        get: op({
          tag: T.invoices,
          summary: "Liste paginee (par page) des factures, proformas et avoirs",
          parameters: [
            ...pageParams,
            queryParam("type", "Type de document", { type: "string", enum: ["invoice", "quote", "credit_note"] }),
            queryParam("status", "Statut commercial (draft, sent, paid...)"),
            queryParam("mecef_state", "Etat de certification (draft, submitted, confirmed, failed)"),
            queryParam("client_id", "Identifiant du client"),
            queryParam("external_ref", "Votre reference interne"),
            queryParam("search", "Recherche texte"),
            ...dateRange,
          ],
          responses: ok("Liste"),
        }),
        post: op({
          tag: T.invoices,
          summary: "Creation de facture, proforma ou avoir : mode HT (tax_exclusive) ou TTC natif (price_mode=tax_inclusive ou unit_price_ttc), client.email optionnel, normalisation e-MECeF et URLs A4/80mm/58mm/QR brut",
          idempotent: true,
          requestBody: body("InvoiceCreateRequest", {
            type: "invoice",
            price_mode: "tax_inclusive",
            external_ref: "POS-TICKET-0042",
            branch_name: "Boutique Akpakpa",
            operator_name: "Caissier Mireille",
            client: { name: "Client Comptoir", phone: "+2290197001122" },
            issue_date: "2026-12-13",
            due_date: "2026-12-13",
            payment_method: "mobile_money_mtn",
            aib_rate: "none",
            auto_normalize: true,
            lines: [EX_LINE],
          }),
          responses: {
            ...ok("Creee avec issuer, ticket_pdf_url (80 mm), ticket_58mm_pdf_url (58 mm), pdf_url (A4), qrcode_raw_url et mecef.qr_code_raw", "InvoiceResponse", "201"),
            ...ok("Creee, certification DGI asynchrone en cours", "InvoiceResponse", "202"),
          },
        }),
      },
      "/api/v1/invoices/{id}": {
        get: op({ tag: T.invoices, summary: "Detail complet + statut e-MECeF", parameters: [idParam()], responses: ok("Facture", "InvoiceResponse") }),
        patch: op({
          tag: T.invoices,
          summary: "Mise a jour d'un brouillon uniquement (INVOICE_IMMUTABLE sinon)",
          parameters: [idParam()],
          requestBody: body("InvoiceUpdateRequest", { notes: "Livraison avant 17h", lines: [EX_LINE] }),
          responses: ok("Mise a jour"),
        }),
        delete: op({ tag: T.invoices, summary: "Suppression d'un brouillon uniquement (INVOICE_IMMUTABLE sinon)", parameters: [idParam()], responses: ok("Supprimee") }),
      },
      "/api/v1/invoices/{id}/convert": {
        post: op({
          tag: T.invoices,
          summary: "Convertit une proforma (quote) en facture",
          idempotent: true,
          parameters: [idParam("id", "Identifiant de la proforma")],
          requestBody: body("InvoiceConvertRequest", { auto_normalize: true }),
          responses: { ...ok("Facture creee", "InvoiceResponse", "201"), ...ok("Certification en cours", "InvoiceResponse", "202") },
        }),
      },
      "/api/v1/invoices/{id}/validate": {
        post: op({
          tag: T.invoices,
          summary: "Fige la facture et lance la certification DGI e-MECeF",
          idempotent: true,
          parameters: [idParam()],
          requestBody: body("InvoiceValidateRequest", { normalization_mode: "sync" }),
          responses: { ...ok("Certifiee DGI", "InvoiceResponse"), ...ok("Reconciliation en attente", "InvoiceResponse", "202") },
        }),
      },
      "/api/v1/invoices/{id}/retry-mecef": {
        post: op({
          tag: T.invoices,
          summary: "Reconcilie/reprend une facture sans doublon POST /invoice",
          parameters: [idParam()],
          responses: ok("Certifiee", "InvoiceResponse"),
        }),
      },
      "/api/v1/invoices/{id}/mecef-logs": {
        get: op({ tag: T.invoices, summary: "Historique DGI expurge de tout secret", parameters: [idParam()], responses: ok("Logs") }),
      },
      "/api/v1/invoices/{id}/payments": {
        get: op({ tag: T.invoices, summary: "Liste des reglements et solde restant", parameters: [idParam()], responses: ok("Reglements") }),
        post: op({
          tag: T.invoices,
          summary: "Enregistre un paiement (Mobile Money MTN/Moov/Celtiis, banque, especes, cheque)",
          idempotent: true,
          parameters: [idParam()],
          requestBody: body("PaymentCreateRequest", { external_ref: "MOMO-88412", amount: 11800, payment_date: "2026-12-13", payment_method: "mobile_money_mtn" }),
          responses: ok("Paiement enregistre et comptabilise", "SuccessEnvelope", "201"),
        }),
      },
      "/api/v1/invoices/{id}/pdf": {
        get: op({
          tag: T.invoices,
          summary: "PDF officiel A4 ou ticket thermique (?format=ticket pour 80 mm, ?format=ticket58 pour 58 mm, ?format=a4)",
          parameters: [idParam(), param("PdfFormatParam")],
          responses: { "200": { description: "Binaire application/pdf", content: { "application/pdf": { schema: { type: "string", format: "binary" } } } } },
        }),
      },
      "/api/v1/invoices/{id}/qrcode": {
        get: op({
          tag: T.invoices,
          summary: "QR Code et chaine brute ESC/POS (?format=json|raw|png|svg ; raw retourne text/plain)",
          parameters: [idParam(), param("QrFormatParam")],
          responses: { "200": { description: "Payload QR JSON, texte brut ESC/POS ou image PNG/SVG" } },
        }),
      },
      "/api/v1/invoices/{id}/public-link": {
        get: op({ tag: T.invoices, summary: "Liste les liens temporaires publics actifs ou expires pour ce document", parameters: [idParam()], responses: ok("Liste des liens") }),
        post: op({
          tag: T.invoices,
          summary: "Genere un lien public temporaire revocable (7 jours par defaut, 15 a 43200 min, format ticket/ticket58/a4)",
          parameters: [idParam()],
          requestBody: body("PublicLinkCreateRequest", { format: "ticket", expires_in_minutes: 10080 }),
          responses: ok("Lien public temporaire cree", "SuccessEnvelope", "201"),
        }),
      },
      "/api/v1/invoices/{id}/public-link/{linkId}": {
        delete: op({
          tag: T.invoices,
          summary: "Revoque immediatement un lien public temporaire de facture",
          parameters: [idParam(), idParam("linkId", "Identifiant du lien public")],
          responses: ok("Lien revoque"),
        }),
      },
      "/api/v1/invoices/{id}/send-email": {
        post: op({
          tag: T.invoices,
          summary: "Envoie la facture PDF certifiee par e-mail via Resend (to optionnel si client.email existe, cc, subject, message, format a4|ticket|ticket58)",
          parameters: [idParam()],
          requestBody: body("InvoiceSendEmailRequest", { to: "client@exemple.bj", format: "ticket", subject: "Votre facture certifiee" }),
          responses: ok("E-mail envoye"),
        }),
      },
      "/api/v1/accounts": {
        get: op({
          tag: T.accounting,
          summary: "Plan comptable de l'entreprise",
          parameters: [
            queryParam("class", "Classe SYSCOHADA (1 a 8)"),
            queryParam("active_only", "false pour inclure les comptes inactifs", { type: "string", enum: ["true", "false"], default: "true" }),
          ],
          responses: ok("Comptes"),
        }),
        post: op({
          tag: T.accounting,
          summary: "Creation compte SYSCOHADA (classes 1 a 8)",
          requestBody: body("AccountCreateRequest", { code: "7011", name: "Ventes de marchandises", type: "revenue" }),
          responses: ok("Compte cree", "SuccessEnvelope", "201"),
        }),
      },
      "/api/v1/accounts/batch": {
        post: op({
          tag: T.accounting,
          summary: "Creation de comptes par lot (max 100)",
          requestBody: body("AccountBatchRequest", { items: [{ code: "7011", name: "Ventes de marchandises", type: "revenue" }] }),
          responses: ok("Rapport", "SuccessEnvelope", "201"),
        }),
      },
      "/api/v1/accounts/{code}/balance": {
        get: op({
          tag: T.accounting,
          summary: "Solde debit, credit et net d'un compte",
          parameters: [idParam("code", "Code du compte SYSCOHADA"), ...dateRange],
          responses: ok("Solde"),
        }),
      },
      "/api/v1/accounting/entries": {
        get: op({
          tag: T.accounting,
          summary: "Ecritures comptables (pagination par curseur)",
          parameters: [
            ...cursorParams,
            queryParam("journal", "Journal", { type: "string", enum: ["purchases", "sales", "bank", "cash", "payroll", "od"] }),
            queryParam("status", "Statut (draft, validated)"),
            ...dateRange,
          ],
          responses: ok("Liste (meta.next_cursor, meta.has_more)"),
        }),
        post: op({
          tag: T.accounting,
          summary: "Creation d'ecriture en partie double (journal od supporte, periode ouverte requise)",
          idempotent: true,
          requestBody: body("JournalEntryCreateRequest", {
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
          responses: ok("Ecriture creee", "SuccessEnvelope", "201"),
        }),
      },
      "/api/v1/accounting/entries/{id}": {
        get: op({ tag: T.accounting, summary: "Detail d'une ecriture", parameters: [idParam()], responses: ok("Ecriture") }),
      },
      "/api/v1/accounting/entries/{id}/validate": {
        post: op({ tag: T.accounting, summary: "Validation irreversible de l'ecriture", parameters: [idParam()], responses: ok("Validee") }),
      },
      "/api/v1/accounting/entries/{id}/reverse": {
        post: op({
          tag: T.accounting,
          summary: "Contrepassation (extourne) sur periode ouverte",
          parameters: [idParam()],
          responses: ok("Extourne creee", "SuccessEnvelope", "201"),
        }),
      },
      "/api/v1/vat/preview": {
        get: op({ tag: T.accounting, summary: "Apercu TVA collectee, deductible et nette due", parameters: dateRange, responses: ok("Synthese TVA") }),
      },
      "/api/v1/reporting/balance-sheet": {
        get: op({
          tag: T.accounting,
          summary: "Bilan actif/passif SYSCOHADA en XOF entiers",
          parameters: [queryParam("as_of", "Date d'arrete (AAAA-MM-JJ), aujourd'hui par defaut", { type: "string", format: "date" })],
          responses: ok("Bilan"),
        }),
      },
      "/api/v1/reporting/profit-loss": {
        get: op({ tag: T.accounting, summary: "Compte de resultat produits/charges en XOF entiers", parameters: dateRange, responses: ok("Compte de resultat") }),
      },
      "/api/v1/webhooks": {
        get: op({ tag: T.webhooks, summary: "Liste des endpoints webhook", responses: ok("Endpoints") }),
        post: op({
          tag: T.webhooks,
          summary: `Creation d'endpoint HTTPS anti-SSRF (evenements: ${WEBHOOK_EVENTS.join(", ")})`,
          requestBody: body("WebhookCreateRequest", {
            url: "https://mon-erp.exemple.bj/webhooks/ceilow",
            description: "Serveur de caisse principal",
            events: ["invoice.normalized", "invoice.paid"],
          }),
          responses: ok("Endpoint cree + secret HMAC (data.id et data.signing_secret)", "WebhookCreatedResponse", "201"),
        }),
      },
      "/api/v1/webhooks/{id}": {
        delete: op({ tag: T.webhooks, summary: "Suppression d'un endpoint", parameters: [idParam()], responses: ok("Supprime") }),
      },
      "/api/v1/webhooks/{id}/test": {
        post: op({ tag: T.webhooks, summary: "Envoie un evenement webhook.ping immediat", parameters: [idParam()], responses: ok("Resultat livraison") }),
      },
      "/api/v1/webhooks/{id}/deliveries": {
        get: op({
          tag: T.webhooks,
          summary: "Historique des livraisons (pagination par curseur)",
          parameters: [idParam(), ...cursorParams],
          responses: ok("Livraisons"),
        }),
      },
      "/api/v1/oauth/token": {
        post: op({
          tag: T.oauth,
          summary: "Echange authorization_code / refresh_token OAuth 2.0 (JSON, x-www-form-urlencoded ou Authorization: Basic)",
          noAuth: true,
          requestBody: body("OAuthTokenRequest", {
            grant_type: "authorization_code",
            client_id: "clw_app_xxx",
            client_secret: "VOTRE_SECRET",
            code: "CODE_RECU",
            redirect_uri: "https://votre-saas.com/callback",
            code_verifier: "VERIFIER_PKCE",
          }),
          responses: { "200": { description: "Access token + refresh token" }, "400": { description: "Requete OAuth invalide" }, "401": { description: "Identifiants client invalides" } },
        }),
      },
      "/api/v1/partner/companies": {
        post: op({
          tag: T.oauth,
          summary: "Rattachement entreprise partenaire (PartnerApp verifiee uniquement)",
          requestBody: body("PartnerCompanyCreateRequest", {
            name: "Boulangerie Kilimandjaro",
            ifu: "3202612345678",
            email: "contact@kilimandjaro.bj",
            scopes: ["invoices:write", "invoices:validate"],
          }),
          responses: ok("Entreprise liee", "SuccessEnvelope", "201"),
        }),
      },
    },
  };
}
