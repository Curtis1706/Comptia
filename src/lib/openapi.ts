import { API_V1_SCOPES, WEBHOOK_EVENTS } from "@/lib/validators/api-v1";

export function buildOpenApiSpec(serverUrl = "https://ceilow.com") {
  return {
    openapi: "3.1.0",
    info: {
      title: "API Publique Ceilow (v1)",
      version: "1.0.0",
      description:
        "API REST officielle pour l'integration de la facturation certifiee DGI e-MECeF Benin, du multi-IFU et multi-filiales, de la comptabilite SYSCOHADA revisee, des reglements Mobile Money, de l'impression thermique 80/58 mm et des webhooks temps reel. Mode Test (clw_test_) ouvert gratuitement des l'inscription (500 factures simulees/jour par defaut). Mode Reel Production (clw_live_) ouvert apres autorisation Ceilow, essai gratuit 7 jours unique par IFU et continuite sans coupure au depassement du volume mensuel.",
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
      { name: "Systeme", description: "Sante et decouverte OpenAPI" },
      { name: "Entreprise", description: "Profil contribuable multi-IFU/filiale, configuration jeton e-MECeF, test DGI et consommation/quota" },
      { name: "Tiers", description: "Clients et fournisseurs avec grand livre auxiliaire" },
      { name: "Facturation & e-MECeF", description: "Proformas, factures, avoirs plafonnes, paiements, PDF et QR Code" },
      { name: "Comptabilite SYSCOHADA", description: "Plan comptable, ecritures partie double, journal OD et reporting" },
      { name: "Webhooks", description: "Notifications temps reel signees HMAC-SHA256" },
      { name: "Partenaires OAuth", description: "Consentement delegue OAuth 2.0" },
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
        },
      },
      schemas: {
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
                "Code machine (ex: UNAUTHORIZED, API_PRODUCTION_NOT_APPROVED, API_SUBSCRIPTION_SUSPENDED, API_PROFILE_REVOKED, API_PROFILE_SUSPENDED, API_SANDBOX_BLOCKED, SANDBOX_DAILY_LIMIT_REACHED, MECEF_NOT_CONFIGURED, MECEF_IFU_MISMATCH, MECEF_TOKEN_INVALID, MECEF_DGI_UNREACHABLE, MISSING_CLIENT_EMAIL, PUBLIC_LINK_EXPIRED, VALIDATION_ERROR).",
            },
            request_id: { type: "string" },
            details: {
              type: "object",
              description: "Contexte optionnel et etapes de resolution (ex: remediation_steps, expected_ifu, dgi_ifu).",
              additionalProperties: true,
            },
            errors: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  field: { type: "string" },
                  message: { type: "string" },
                },
              },
            },
          },
        },
      },
    },
    security: [{ ApiKeyBearer: [] }],
    paths: {
      "/api/v1/health": {
        get: {
          tags: ["Systeme"],
          summary: "Verification de sante et connectivite base de donnees",
          security: [],
          responses: {
            "200": { description: "Plateforme operationnelle" },
            "503": { description: "Base de donnees indisponible" },
          },
        },
      },
      "/api/v1/openapi.json": {
        get: {
          tags: ["Systeme"],
          summary: "Specification OpenAPI 3.1 dynamique",
          security: [],
          responses: { "200": { description: "Document OpenAPI JSON" } },
        },
      },
      "/api/v1/company": {
        get: {
          tags: ["Entreprise"],
          summary: "Profil fiscal resolu (etablissement/filiale ou entreprise), statut e-MECeF (token_source) et flag is_web_accounting_synced",
          responses: { "200": { description: "Profil etablissement/filiale (sans secret)" } },
        },
      },
      "/api/v1/company/mecef": {
        put: {
          tags: ["Entreprise"],
          summary: "Enregistre ou renouvelle le jeton e-MECeF de la cle/filiale apres verification stricte de correspondance d'IFU aupres de la DGI (scope company:mecef_write)",
          responses: {
            "200": { description: "Jeton chiffre et verifie, NIM synchronise" },
            "403": { description: "FORBIDDEN_SCOPE ou cle non autorisee" },
            "422": { description: "MECEF_IFU_MISMATCH ou MECEF_TOKEN_INVALID avec remediation_steps" },
            "503": { description: "MECEF_DGI_UNREACHABLE" },
          },
        },
      },
      "/api/v1/company/mecef/test": {
        post: {
          tags: ["Entreprise"],
          summary: "Teste la connexion DGI e-MECeF du profil/etablissement actif et verifie la correspondance d'IFU",
          responses: {
            "200": { description: "Statut machine e-MCF et NIM verifies" },
            "422": { description: "MECEF_IFU_MISMATCH ou MECEF_TOKEN_INVALID avec remediation_steps" },
          },
        },
      },
      "/api/v1/usage": {
        get: {
          tags: ["Entreprise"],
          summary: "Consommation mensuelle de factures certifiees, quota inclus, surplus estime, statut de facturation et profil fiscal actif",
          responses: { "200": { description: "Synthese consommation et abonnement" } },
        },
      },
      "/api/v1/third-parties": {
        get: {
          tags: ["Tiers"],
          summary: "Liste paginee des clients et fournisseurs",
          responses: { "200": { description: "Liste paginee" } },
        },
        post: {
          tags: ["Tiers"],
          summary: "Creation ou upsert d'un tiers par external_ref (email optionnel : nom + telephone suffisent)",
          responses: { "201": { description: "Tiers cree" }, "200": { description: "Tiers mis a jour" } },
        },
      },
      "/api/v1/third-parties/batch": {
        post: {
          tags: ["Tiers"],
          summary: "Import par lot (maximum 100 tiers)",
          responses: { "200": { description: "Rapport par ligne" } },
        },
      },
      "/api/v1/third-parties/{id}": {
        get: { tags: ["Tiers"], summary: "Detail d'un tiers et solde", responses: { "200": { description: "Tiers" } } },
        patch: { tags: ["Tiers"], summary: "Mise a jour partielle d'un tiers", responses: { "200": { description: "Mis a jour" } } },
      },
      "/api/v1/third-parties/{id}/ledger": {
        get: { tags: ["Tiers"], summary: "Grand livre auxiliaire du tiers (curseur)", responses: { "200": { description: "Ecritures" } } },
      },
      "/api/v1/invoices": {
        get: { tags: ["Facturation & e-MECeF"], summary: "Liste paginee des factures, proformas et avoirs", responses: { "200": { description: "Liste" } } },
        post: {
          tags: ["Facturation & e-MECeF"],
          summary: "Creation de facture, proforma ou avoir : mode HT (tax_exclusive) ou TTC natif (price_mode=tax_inclusive ou lines[].unit_price_ttc), client.email optionnel, normalisation e-MECeF et URLs A4/80mm/58mm/QR brut",
          parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
          responses: {
            "201": { description: "Creee avec issuer, ticket_pdf_url (80 mm), ticket_58mm_pdf_url (58 mm), pdf_url (A4), qrcode_raw_url et mecef.qr_code_raw" },
            "202": { description: "Creee, certification DGI asynchrone en cours" },
            "403": { description: "API_PRODUCTION_NOT_APPROVED, API_SUBSCRIPTION_SUSPENDED, API_PROFILE_REVOKED, API_PROFILE_SUSPENDED ou API_SANDBOX_BLOCKED" },
            "422": { description: "Erreur validation, MECEF_IFU_MISMATCH ou plafond avoir depasse" },
            "429": { description: "RATE_LIMIT_EXCEEDED ou SANDBOX_DAILY_LIMIT_REACHED" },
          },
        },
      },
      "/api/v1/invoices/{id}": {
        get: { tags: ["Facturation & e-MECeF"], summary: "Detail complet + statut e-MECeF", responses: { "200": { description: "Facture" } } },
        patch: { tags: ["Facturation & e-MECeF"], summary: "Mise a jour brouillon uniquement", responses: { "200": { description: "Mise a jour" }, "422": { description: "INVOICE_IMMUTABLE" } } },
        delete: { tags: ["Facturation & e-MECeF"], summary: "Suppression brouillon uniquement", responses: { "200": { description: "Supprimee" }, "422": { description: "INVOICE_IMMUTABLE" } } },
      },
      "/api/v1/invoices/{id}/convert": {
        post: {
          tags: ["Facturation & e-MECeF"],
          summary: "Convertit une proforma (quote) en facture",
          parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
          responses: { "201": { description: "Facture creee" }, "202": { description: "Certification en cours" } },
        },
      },
      "/api/v1/invoices/{id}/validate": {
        post: {
          tags: ["Facturation & e-MECeF"],
          summary: "Fige la facture et lance la certification DGI e-MECeF",
          parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
          responses: { "200": { description: "Certifiee DGI" }, "202": { description: "Reconciliation en attente" } },
        },
      },
      "/api/v1/invoices/{id}/retry-mecef": {
        post: { tags: ["Facturation & e-MECeF"], summary: "Reconcilie/reprend une facture sans doublon POST /invoice", responses: { "200": { description: "Certifiee" } } },
      },
      "/api/v1/invoices/{id}/mecef-logs": {
        get: { tags: ["Facturation & e-MECeF"], summary: "Historique DGI expurge de tout secret", responses: { "200": { description: "Logs" } } },
      },
      "/api/v1/invoices/{id}/payments": {
        get: { tags: ["Facturation & e-MECeF"], summary: "Liste des reglements et solde restant", responses: { "200": { description: "Reglements" } } },
        post: {
          tags: ["Facturation & e-MECeF"],
          summary: "Enregistre un paiement (Mobile Money MTN/Moov/Celtiis, banque, especes, cheque)",
          parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
          responses: { "201": { description: "Paiement enregistre et comptabilise" } },
        },
      },
      "/api/v1/invoices/{id}/pdf": {
        get: { tags: ["Facturation & e-MECeF"], summary: "PDF officiel A4 ou ticket thermique (?format=ticket pour 80 mm, ?format=ticket58 pour 58 mm, ?format=a4)", responses: { "200": { description: "Binaire application/pdf" } } },
      },
      "/api/v1/invoices/{id}/qrcode": {
        get: { tags: ["Facturation & e-MECeF"], summary: "QR Code et chaine brute ESC/POS (?format=json|raw|png|svg ; raw retourne text/plain)", responses: { "200": { description: "Payload QR JSON, texte brut ESC/POS ou image PNG/SVG" } } },
      },
      "/api/v1/invoices/{id}/public-link": {
        get: { tags: ["Facturation & e-MECeF"], summary: "Liste les liens temporaires publics actifs ou expires pour ce document", responses: { "200": { description: "Liste des liens" } } },
        post: { tags: ["Facturation & e-MECeF"], summary: "Genere un lien public temporaire revocable (7 jours par defaut, 15 a 43200 min, format ticket/ticket58/a4)", responses: { "201": { description: "Lien public temporaire cree" } } },
      },
      "/api/v1/invoices/{id}/public-link/{linkId}": {
        delete: { tags: ["Facturation & e-MECeF"], summary: "Revoque immediatement un lien public temporaire de facture", responses: { "200": { description: "Lien revoque" }, "404": { description: "Lien introuvable" } } },
      },
      "/api/v1/invoices/{id}/send-email": {
        post: {
          tags: ["Facturation & e-MECeF"],
          summary: "Envoie la facture PDF certifiee par e-mail via Resend (to optionnel si client.email existe, cc, subject, message, format a4|ticket|ticket58)",
          responses: {
            "200": { description: "E-mail envoye" },
            "422": { description: "MISSING_CLIENT_EMAIL ou parametres invalides" },
          },
        },
      },
      "/api/v1/accounts": {
        get: { tags: ["Comptabilite SYSCOHADA"], summary: "Plan comptable de l'entreprise", responses: { "200": { description: "Comptes" } } },
        post: { tags: ["Comptabilite SYSCOHADA"], summary: "Creation compte SYSCOHADA (classes 1 a 8)", responses: { "201": { description: "Compte cree" } } },
      },
      "/api/v1/accounts/batch": {
        post: { tags: ["Comptabilite SYSCOHADA"], summary: "Creation de comptes par lot (max 100)", responses: { "201": { description: "Rapport" } } },
      },
      "/api/v1/accounts/{code}/balance": {
        get: { tags: ["Comptabilite SYSCOHADA"], summary: "Solde debit, credit et net d'un compte", responses: { "200": { description: "Solde" } } },
      },
      "/api/v1/accounting/entries": {
        get: { tags: ["Comptabilite SYSCOHADA"], summary: "Ecritures comptables (pagination curseur)", responses: { "200": { description: "Liste" } } },
        post: {
          tags: ["Comptabilite SYSCOHADA"],
          summary: "Creation d'ecriture en partie double (journal od supporte, periode ouverte requise)",
          parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
          responses: { "201": { description: "Ecriture creee" }, "422": { description: "Desequilibre ou periode cloturee" } },
        },
      },
      "/api/v1/accounting/entries/{id}": {
        get: { tags: ["Comptabilite SYSCOHADA"], summary: "Detail d'une ecriture", responses: { "200": { description: "Ecriture" } } },
      },
      "/api/v1/accounting/entries/{id}/validate": {
        post: { tags: ["Comptabilite SYSCOHADA"], summary: "Validation irreversible de l'ecriture", responses: { "200": { description: "Validee" } } },
      },
      "/api/v1/accounting/entries/{id}/reverse": {
        post: { tags: ["Comptabilite SYSCOHADA"], summary: "Contrepassation (extourne) sur periode ouverte", responses: { "201": { description: "Extourne creee" } } },
      },
      "/api/v1/vat/preview": {
        get: { tags: ["Comptabilite SYSCOHADA"], summary: "Apercu TVA collectee, deductible et nette due", responses: { "200": { description: "Synthese TVA" } } },
      },
      "/api/v1/reporting/balance-sheet": {
        get: { tags: ["Comptabilite SYSCOHADA"], summary: "Bilan actif/passif SYSCOHADA en XOF entiers", responses: { "200": { description: "Bilan" } } },
      },
      "/api/v1/reporting/profit-loss": {
        get: { tags: ["Comptabilite SYSCOHADA"], summary: "Compte de resultat produits/charges en XOF entiers", responses: { "200": { description: "Compte de resultat" } } },
      },
      "/api/v1/webhooks": {
        get: { tags: ["Webhooks"], summary: "Liste des endpoints webhook", responses: { "200": { description: "Endpoints" } } },
        post: {
          tags: ["Webhooks"],
          summary: `Creation d'endpoint HTTPS anti-SSRF (evenements: ${WEBHOOK_EVENTS.join(", ")})`,
          responses: { "201": { description: "Endpoint cree + secret HMAC" }, "422": { description: "SSRF_BLOCKED" } },
        },
      },
      "/api/v1/webhooks/{id}": {
        delete: { tags: ["Webhooks"], summary: "Suppression d'un endpoint", responses: { "200": { description: "Supprime" } } },
      },
      "/api/v1/webhooks/{id}/test": {
        post: { tags: ["Webhooks"], summary: "Envoie un evenement webhook.ping immediat", responses: { "200": { description: "Resultat livraison" } } },
      },
      "/api/v1/webhooks/{id}/deliveries": {
        get: { tags: ["Webhooks"], summary: "Historique des livraisons (curseur)", responses: { "200": { description: "Livraisons" } } },
      },
      "/api/v1/oauth/token": {
        post: {
          tags: ["Partenaires OAuth"],
          summary: "Echange authorization_code / refresh_token OAuth 2.0",
          security: [],
          responses: { "200": { description: "Access token + refresh token" } },
        },
      },
      "/api/v1/partner/companies": {
        post: {
          tags: ["Partenaires OAuth"],
          summary: "Rattachement entreprise partenaire (PartnerApp verifiee uniquement)",
          responses: { "201": { description: "Entreprise liee" }, "403": { description: "PARTNER_NOT_VERIFIED" } },
        },
      },
    },
  };
}
