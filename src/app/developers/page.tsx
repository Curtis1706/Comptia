import Link from "next/link";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { buildOpenApiSpec } from "@/lib/openapi";
import { TAX_GROUP_LABELS, AIB_RATE_LABELS } from "@/lib/mecef-mapping";
import { API_V1_PRESETS, WEBHOOK_EVENTS } from "@/lib/validators/api-v1";
import {
  BaseUrlCopyBox,
  OpenApiExplorer,
  ScenarioCodeExplorer,
  WebhookVerifierSnippet,
  type OpenApiPathItem,
} from "@/components/features/developers/DeveloperGuideInteractive";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  Code2,
  FileJson,
  GitBranch,
  KeyRound,
  Layers,
  Link2,
  Printer,
  ShieldCheck,
  Webhook,
} from "lucide-react";

const PAYMENT_METHOD_ROWS = [
  { code: "mobile_money_mtn", dgi: "MOBILEMONEY", label: "MTN Mobile Money" },
  { code: "mobile_money_moov", dgi: "MOBILEMONEY", label: "Moov Money" },
  { code: "mobile_money_celtiis", dgi: "MOBILEMONEY", label: "Celtiis Cash" },
  { code: "cash", dgi: "ESPECES", label: "Especes (Caisse)" },
  { code: "bank_transfer", dgi: "VIREMENT", label: "Virement bancaire" },
  { code: "check", dgi: "CHEQUE", label: "Cheque" },
  { code: "credit_card", dgi: "CARTEBANCAIRE", label: "Carte bancaire" },
  { code: "western_union", dgi: "AUTRE", label: "Transfert d'argent / Western Union" },
  { code: "other", dgi: "AUTRE", label: "Autre moyen de reglement" },
];

const PRINT_AND_SHARE_CAPABILITIES = [
  {
    useCase: "Imprimante caisse thermique 80 mm",
    method: "GET /api/v1/invoices/{id}/pdf?format=ticket",
    output: "PDF pre-formate en 80 mm avec QR Code DGI, nom de filiale et caissier.",
  },
  {
    useCase: "Mini-imprimante Bluetooth 58 mm",
    method: "GET /api/v1/invoices/{id}/pdf?format=ticket58",
    output: "PDF compact 58 mm adapte aux terminaux mobiles et caisses compactes.",
  },
  {
    useCase: "Facture bureautique A4",
    method: "GET /api/v1/invoices/{id}/pdf?format=a4",
    output: "Facture A4 officielle archivee avec logo de l'etablissement emetteur.",
  },
  {
    useCase: "Impression ESC/POS native (caisse)",
    method: "GET /api/v1/invoices/{id}/qrcode?format=raw",
    output: "Texte brut (content/type text/plain) a envoyer a la commande QR de l'imprimante.",
  },
  {
    useCase: "Lien client SMS / WhatsApp sans connexion",
    method: "POST /api/v1/invoices/{id}/public-link",
    output: "Page publique temporaire (7 j par defaut, 15 min a 30 j) revocable a tout moment.",
  },
  {
    useCase: "Envoi direct par e-mail",
    method: "POST /api/v1/invoices/{id}/send-email",
    output: "Envoie la facture PDF (ticket, ticket58 ou a4) au client via Resend.",
  },
];

const GLOSSARY_ITEMS = [
  {
    term: "IFU (Identifiant Fiscal Unique)",
    plain:
      "Le numero fiscal officiel a 13 chiffres attribue par les impots au Benin. Chaque entreprise emettrice en a un. Si vous fournissez l'IFU d'un client professionnel sur la facture, la retenue AIB passe a 1 % au lieu de 5 %.",
  },
  {
    term: "e-MECeF, Code MECeF & NIM",
    plain:
      "e-MECeF est le serveur officiel de la DGI Benin qui valide chaque facture. Il renvoie un Code MECeF unique, le numero de machine (NIM) et les donnees du QR Code a imprimer.",
  },
  {
    term: "Facture d'avoir (credit_note)",
    plain:
      "Au Benin, on ne modifie ni ne supprime jamais une facture certifiee par la DGI. En cas d'erreur ou de retour produit, creez un avoir (type: credit_note) lie a la facture d'origine.",
  },
  {
    term: "SYSCOHADA & Partie double",
    plain:
      "Le plan comptable en vigueur au Benin. Pour les ventes, avoirs et encaissements de votre entreprise, Ceilow passe les ecritures tout seul. Sur /accounting/entries, le total Debit doit juste egaler le total Credit.",
  },
  {
    term: "Idempotency-Key (anti-doublon)",
    plain:
      "Un identifiant unique (UUID v4) envoye en en-tete sur chaque requete POST. Si la connexion coupe et que votre logiciel reessaie la meme requete avec la meme cle, Ceilow renvoie le resultat initial sans facturer deux fois.",
  },
  {
    term: "Multi-IFU & Multi-filiales API",
    plain:
      "Un compte Ceilow autorise en Production peut piloter plusieurs etablissements (IFU differents) ou plusieurs boutiques partageant le meme IFU. Chaque profil recoit ses propres cles et reste strictement isole.",
  },
];

const ERROR_TROUBLESHOOTING = [
  {
    status: "401",
    code: "UNAUTHORIZED / INVALID_API_KEY",
    cause: "Cle absente, mal recopiee, revoquee ou expiree.",
    fix: "Verifiez l'en-tete Authorization: Bearer clw_... (sans guillemets ni espaces) ou creez une nouvelle cle dans Parametres > Integrations.",
  },
  {
    status: "403",
    code: "FORBIDDEN_SCOPE",
    cause: "Votre cle n'a pas la permission demandee (ex: cle read_only utilisee en POST ou absence de company:mecef_write).",
    fix: "Utilisez une cle pos ou erp_full, ou cochez le scope manquant dans les permissions de la cle.",
  },
  {
    status: "403",
    code: "API_PRODUCTION_NOT_APPROVED",
    cause: "L'acces au Mode Reel (Production) n'a pas encore ete autorise pour ce compte.",
    fix: "Envoyez votre demande d'acces depuis Parametres > Integrations ou testez gratuitement en Sandbox (clw_test_...).",
  },
  {
    status: "403",
    code: "API_PROFILE_REVOKED / SUSPENDED",
    cause: "L'etablissement ou la filiale liee a cette cle clw_live_ est suspendu ou revoque.",
    fix: "Deposez la preuve de paiement sur la fiche du profil dans Parametres > Integrations. Les autres filiales actives ne sont pas bloquees.",
  },
  {
    status: "422",
    code: "MECEF_IFU_MISMATCH",
    cause: "Le jeton e-MECeF fourni sur SyGMEF appartient a un autre IFU que celui de l'etablissement configure.",
    fix: "Suivez les etapes dans details.remediation_steps : connectez-vous au compte SyGMEF correspondant a cet IFU exact puis copiez son jeton.",
  },
  {
    status: "422",
    code: "MECEF_TOKEN_INVALID",
    cause: "Jeton e-MECeF expire, incomplet ou issu du mauvais portail (Test vs Production).",
    fix: "Verifiez l'environnement choisi et testez le jeton dans Parametres > Integrations ou via PUT /api/v1/company/mecef.",
  },
  {
    status: "409",
    code: "IDEMPOTENCY_CONFLICT / IN_PROGRESS",
    cause: "La meme Idempotency-Key a ete envoyee deux fois en parallele ou avec un JSON different.",
    fix: "Utilisez un UUID v4 neuf pour chaque vente distincte, et attendez quelques secondes avant de reessayer en cas d'interruption reseau.",
  },
  {
    status: "422",
    code: "INVOICE_IMMUTABLE / CREDIT_NOTE_EXCEEDS_ORIGINAL",
    cause: "Modification interdite d'une facture certifiee, ou avoir superieur au montant restant de la facture.",
    fix: "Pour annuler ou reduire une facture certifiee, emettez un avoir (credit_note) inferieur ou egal au solde initial.",
  },
  {
    status: "422",
    code: "MISSING_CLIENT_EMAIL",
    cause: "Appel de POST /send-email sans champ to alors que le client n'a pas d'e-mail enregistre.",
    fix: "Passez une adresse valide dans le champ to du payload /send-email.",
  },
  {
    status: "410",
    code: "PUBLIC_LINK_EXPIRED",
    cause: "Lien public /public/invoices/... arrive a expiration ou revoque.",
    fix: "Generez un nouveau lien temporaire via POST /api/v1/invoices/{id}/public-link.",
  },
  {
    status: "429",
    code: "RATE_LIMIT_EXCEEDED / SANDBOX_DAILY_LIMIT_REACHED",
    cause: "Limite par minute depassee ou plafond journalier Sandbox de 500 factures atteint.",
    fix: "Lisez l'en-tete HTTP Retry-After avant de relancer, ou reinitialisez votre espace Sandbox dans Integrations.",
  },
];

const WEBHOOK_DESCRIPTIONS: Record<(typeof WEBHOOK_EVENTS)[number], string> = {
  "invoice.normalized": "Facture ou avoir confirme par la DGI avec Code MECeF, QR Code brut et PDF prets.",
  "invoice.mecef_failed": "Rejet definitif par la DGI (ex: jeton invalide, IFU incorrect).",
  "invoice.paid": "Nouveau paiement enregistre sur la facture (solde mis a jour).",
  "invoice.converted": "Devis / proforma transforme en facture definitive.",
  "accounting_entry.validated": "Ecriture comptable SYSCOHADA figee dans le grand livre.",
  "webhook.ping": "Evenement de test envoye depuis Parametres > Webhooks.",
};

export default function DevelopersPage() {
  const spec = buildOpenApiSpec("https://ceilow.com");

  const pathItems: OpenApiPathItem[] = Object.entries(spec.paths).map(([routePath, methods]) => ({
    path: routePath,
    operations: Object.entries(methods as Record<string, any>).map(([method, op]) => {
      const params: Array<{ $ref?: string; name?: string }> = op.parameters || [];
      const hasIdempotency = params.some(
        (p) => p.$ref?.includes("IdempotencyKey") || p.name === "Idempotency-Key"
      );
      return {
        method,
        summary: op.summary || "",
        tags: op.tags || ["API v1"],
        hasIdempotency,
      };
    }),
  }));

  return (
    <div className="min-h-screen flex flex-col bg-background text-ink font-sans tabular-nums">
      <PublicHeader />

      <main className="flex-1 min-w-0">
        {/* Hero */}
        <section className="border-b border-border bg-background-secondary py-10 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded border border-border bg-background text-xs font-semibold text-ink">
              <Code2 className="h-4 w-4 text-ink shrink-0" aria-hidden="true" />
              <span>Documentation API Ceilow v1 (OpenAPI {spec.openapi})</span>
            </div>

            <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-bold text-ink tracking-tight max-w-4xl">
              Connectez votre caisse, site web ou ERP a la facture normalisee DGI du Benin
            </h1>

            <p className="text-sm sm:text-base text-muted max-w-3xl leading-relaxed">
              Vous n&apos;avez pas besoin d&apos;etre comptable. Votre logiciel envoie une requete JSON simple avec vos lignes de vente, et Ceilow gere les calculs TVA / AIB, la certification DGI e-MECeF, les tickets thermiques 80 mm / 58 mm, le QR Code ESC/POS et les liens clients.
            </p>

            <div className="pt-1 overflow-x-auto max-w-full">
              <BaseUrlCopyBox />
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 pt-1">
              <Link
                href="/parametres?tab=integrations"
                className="min-h-[44px] px-5 inline-flex items-center justify-center gap-2 rounded bg-primary text-ink font-semibold text-sm hover:bg-primary/90 transition-colors"
              >
                <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Ouvrir mon espace Integrations</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
              <a
                href="/api/v1/openapi.json?download=1"
                download="ceilow-api-v1-openapi.json"
                title="Plan complet de toutes les routes API a importer en 1 clic dans Postman ou Insomnia."
                className="min-h-[44px] px-5 inline-flex items-center justify-center gap-2 rounded border border-border bg-background text-ink font-semibold text-sm hover:bg-background-secondary transition-colors"
              >
                <FileJson className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Telecharger OpenAPI (Postman)</span>
              </a>
            </div>
          </div>
        </section>

        {/* Sommaire rapide */}
        <nav
          aria-label="Sommaire documentation"
          className="border-b border-border bg-background py-4"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap gap-2 text-xs">
            {[
              { href: "#demarrage", label: "1. Demarrage rapide" },
              { href: "#multi-entites", label: "2. Multi-IFU & Filiales" },
              { href: "#impression", label: "3. Impression & Partage" },
              { href: "#glossaire", label: "4. Notions metier" },
              { href: "#sandbox-vs-live", label: "5. Sandbox vs Production" },
              { href: "#exemples", label: "6. Exemples de code" },
              { href: "#referentiels", label: "7. Valeurs exactes" },
              { href: "#webhooks", label: "8. Webhooks & OAuth" },
              { href: "#depannage", label: "9. Depannage" },
              { href: "#endpoints", label: `10. Routes (${pathItems.length})` },
            ].map((nav) => (
              <a
                key={nav.href}
                href={nav.href}
                className="min-h-[40px] px-3 inline-flex items-center rounded border border-border bg-background-secondary text-ink font-medium hover:bg-primary/15 transition-colors"
              >
                {nav.label}
              </a>
            ))}
          </div>
        </nav>

        {/* 1. Demarrage rapide */}
        <section id="demarrage" className="py-12 border-b border-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl font-bold text-ink">
                1. Demarrage rapide : de la caisse a la facture DGI
              </h2>
              <p className="text-sm text-muted">
                Testez d&apos;abord sans ecrire une ligne de code grace au testeur visuel integre dans Parametres &gt; Integrations, puis connectez votre logiciel en 4 etapes.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded border border-border bg-background p-5 space-y-2">
                <span className="text-xs font-mono font-semibold text-muted">ETAPE 1</span>
                <h3 className="text-sm font-semibold text-ink">Testez sans jeton DGI</h3>
                <p className="text-xs text-muted leading-relaxed">
                  Creez une cle Sandbox (<code className="font-mono text-ink">clw_test_...</code>) ou utilisez le testeur visuel dans Integrations pour simuler votre premier ticket en 30 secondes.
                </p>
              </div>
              <div className="rounded border border-border bg-background p-5 space-y-2">
                <span className="text-xs font-mono font-semibold text-muted">ETAPE 2</span>
                <h3 className="text-sm font-semibold text-ink">Envoyez la vente</h3>
                <p className="text-xs text-muted leading-relaxed">
                  Appelez <code className="font-mono text-ink">POST /api/v1/invoices</code> avec <code className="font-mono text-ink">auto_normalize: true</code>, <code className="font-mono text-ink">branch_name</code>, <code className="font-mono text-ink">operator_name</code> et l&apos;en-tete <code className="font-mono text-ink">Idempotency-Key</code>.
                </p>
              </div>
              <div className="rounded border border-border bg-background p-5 space-y-2">
                <span className="text-xs font-mono font-semibold text-muted">ETAPE 3</span>
                <h3 className="text-sm font-semibold text-ink">Imprimez ou partagez</h3>
                <p className="text-xs text-muted leading-relaxed">
                  Recuperez le PDF <code className="font-mono text-ink">80 mm</code>, <code className="font-mono text-ink">58 mm</code> ou <code className="font-mono text-ink">A4</code>, le QR brut ESC/POS (<code className="font-mono text-ink">/qrcode?format=raw</code>), un lien public temporaire ou envoyez par e-mail.
                </p>
              </div>
              <div className="rounded border border-border bg-background p-5 space-y-2">
                <span className="text-xs font-mono font-semibold text-muted">ETAPE 4</span>
                <h3 className="text-sm font-semibold text-ink">Suivez vos appels</h3>
                <p className="text-xs text-muted leading-relaxed">
                  Consultez le journal detaille dans Integrations (recherche par route ou <code className="font-mono text-ink">request_id</code>, filiale, diagnostic guide en cas d&apos;erreur).
                </p>
              </div>
            </div>

            <div className="rounded border border-border bg-background-secondary p-4 sm:p-5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Que se passe-t-il si le serveur DGI est lent au moment de la vente ?</span>
              </div>
              <p className="text-xs text-muted leading-relaxed">
                Par defaut (<code className="font-mono text-ink">normalization_mode: &quot;sync&quot;</code>), Ceilow attend la DGI jusqu&apos;a 15 secondes et repond <strong className="text-ink">HTTP 201</strong> avec le Code MECeF pret. Si la DGI met plus de temps, Ceilow repond <strong className="text-ink">HTTP 202</strong> avec <code className="font-mono text-ink">mecef.state = &quot;submitted&quot;</code>, verifie automatiquement en arriere-plan et vous previent via le webhook <code className="font-mono text-ink">invoice.normalized</code> (ou via <code className="font-mono text-ink">POST /retry-mecef</code>).
              </p>
            </div>
          </div>
        </section>

        {/* 2. Multi-IFU & Multi-filiales */}
        <section id="multi-entites" className="py-12 border-b border-border bg-background-secondary">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-muted">
                <Building2 className="h-4 w-4 text-ink" aria-hidden="true" />
                <span>MULTI-BOUTIQUES &amp; INTEGRATEURS</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-ink">
                2. Gerer plusieurs entreprises (IFU) ou plusieurs filiales depuis un seul compte
              </h2>
              <p className="text-sm text-muted">
                En Production, chaque cle API <code className="font-mono text-ink">clw_live_...</code> est liee a un profil fiscal precis. Votre logiciel n&apos;a jamais a passer l&apos;IFU emetteur manuellement dans les appels : la cle identifie automatiquement le bon etablissement et son jeton DGI.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded border border-border bg-background p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Cas A : Plusieurs clients ou societes (IFU differents)</span>
                </div>
                <p className="text-xs text-muted leading-relaxed">
                  Exemple : un integrateur configure la societe A (IFU propre) puis ajoute la societe B (IFU propre).
                </p>
                <ul className="space-y-1.5 text-xs text-ink list-disc list-inside">
                  <li>Chaque etablissement demande son propre jeton e-MECeF DGI.</li>
                  <li>Ceilow verifie automatiquement aupres de la DGI que le jeton correspond exactement a l&apos;IFU saisi (erreur guidee <code className="font-mono">MECEF_IFU_MISMATCH</code> sinon).</li>
                  <li><strong>Isolation comptable totale</strong> : les factures emises pour un IFU different du dossier principal Ceilow n&apos;apparaissent jamais dans votre comptabilite web (<code className="font-mono">is_web_accounting_synced = false</code>).</li>
                </ul>
              </div>

              <div className="rounded border border-border bg-background p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <GitBranch className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Cas B : Plusieurs boutiques ou caisses (meme IFU)</span>
                </div>
                <p className="text-xs text-muted leading-relaxed">
                  Exemple : Boutique Cotonou et Boutique Calavi sous le meme IFU.
                </p>
                <ul className="space-y-1.5 text-xs text-ink list-disc list-inside">
                  <li>3 choix pour le jeton e-MECeF : saisir un jeton API dedie, importer en 1 clic le jeton deja configure dans Ceilow Web (si meme IFU), ou heriter du jeton de l&apos;etablissement parent.</li>
                  <li>Chaque filiale affiche son propre nom et son adresse sur les tickets PDF 80 mm / 58 mm et A4.</li>
                  <li><strong>Rotation gratuite</strong> : creer ou renouveler plusieurs cles pour la meme filiale n&apos;ajoute aucun cout.</li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Impression thermique, QR brut & partage client */}
        <section id="impression" className="py-12 border-b border-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-muted">
                <Printer className="h-4 w-4 text-ink" aria-hidden="true" />
                <span>CAISSES POS, TICKETS &amp; ENVOI CLIENT</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-ink">
                3. Quel endpoint utiliser pour imprimer ou envoyer la facture ?
              </h2>
              <p className="text-sm text-muted">
                Choisissez le format adapte a votre materiel de caisse ou a votre parcours client.
              </p>
            </div>

            {/* Cartes mobiles < lg */}
            <div className="space-y-3 lg:hidden">
              {PRINT_AND_SHARE_CAPABILITIES.map((row) => (
                <div key={row.useCase} className="rounded border border-border bg-background-secondary p-4 space-y-2 text-xs">
                  <p className="font-semibold text-ink">{row.useCase}</p>
                  <code className="block font-mono text-[11px] text-ink bg-background border border-border rounded p-2 break-all">
                    {row.method}
                  </code>
                  <p className="text-muted leading-relaxed">{row.output}</p>
                </div>
              ))}
            </div>

            {/* Tableau desktop >= lg */}
            <div className="hidden lg:block rounded border border-border bg-background overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-background-secondary text-muted uppercase font-semibold">
                    <th className="px-4 py-3">Besoin</th>
                    <th className="px-4 py-3">Route API</th>
                    <th className="px-4 py-3">Resultat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {PRINT_AND_SHARE_CAPABILITIES.map((row) => (
                    <tr key={row.useCase}>
                      <td className="px-4 py-3 font-semibold text-ink">{row.useCase}</td>
                      <td className="px-4 py-3 font-mono text-ink">{row.method}</td>
                      <td className="px-4 py-3 text-muted">{row.output}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 4. Glossaire */}
        <section id="glossaire" className="py-12 border-b border-border bg-background-secondary">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-muted">
                <BookOpen className="h-4 w-4 text-ink" aria-hidden="true" />
                <span>POUR DEVELOPPEURS NON COMPTABLES</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-ink">
                4. Comprendre chaque terme metier simplement
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {GLOSSARY_ITEMS.map((item) => (
                <div key={item.term} className="rounded border border-border bg-background p-5 space-y-2">
                  <h3 className="text-sm font-semibold text-ink">{item.term}</h3>
                  <p className="text-xs text-muted leading-relaxed">{item.plain}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. Sandbox vs Production */}
        <section id="sandbox-vs-live" className="py-12 border-b border-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl font-bold text-ink">
                5. Sandbox (Test) vs Production (Live)
              </h2>
              <p className="text-sm text-muted">
                La meme URL (<code className="font-mono text-ink">https://ceilow.com/api/v1</code>) sert pour les deux modes : le prefixe de votre cle (<code className="font-mono text-ink">clw_test_</code> ou <code className="font-mono text-ink">clw_live_</code>) choisit l&apos;environnement automatiquement.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded border border-border bg-background p-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-ink">
                    Mode Test / Sandbox (<code className="font-mono text-xs">clw_test_...</code>)
                  </h3>
                  <span className="px-2.5 py-0.5 rounded bg-warning/15 text-xs font-semibold text-ink">
                    Gratuit &amp; immediat
                  </span>
                </div>
                <ul className="space-y-2 text-xs text-muted">
                  <li>Disponible des l&apos;inscription, sans demande prealable et sans jeton DGI.</li>
                  <li>Inclut un testeur visuel zero code dans Parametres &gt; Integrations pour generer un ticket et inspecter les formats PDF / QR brut.</li>
                  <li>Donnees isolees de votre comptabilite reelle, factures marquees <strong className="text-ink">SIMULATION</strong>.</li>
                  <li>Cadence : 120 requetes/minute et jusqu&apos;a 500 factures simulees/jour par defaut.</li>
                </ul>
              </div>

              <div className="rounded border border-border bg-background p-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-ink">
                    Mode Reel / Production (<code className="font-mono text-xs">clw_live_...</code>)
                  </h3>
                  <span className="px-2.5 py-0.5 rounded bg-success/20 text-xs font-semibold text-ink">
                    Officiel DGI
                  </span>
                </div>
                <p className="text-xs text-muted leading-relaxed">
                  L&apos;acces API Production est distinct de l&apos;abonnement comptable Ceilow. Les conditions tarifaires (forfait mensuel ou annuel et volume mensuel inclus) sont definies par l&apos;equipe Ceilow selon votre besoin lors de l&apos;examen de votre demande. Au-dela du volume inclus, vos caisses restent actives sans coupure.
                </p>
                <ol className="space-y-2 text-xs text-ink list-decimal list-inside">
                  <li>
                    <strong>Demande approuvee</strong> depuis Parametres &gt; Integrations (essai gratuit de 7 jours unique par IFU a la premiere activation).
                  </li>
                  <li>
                    <strong>Etablissement ou filiale configure</strong> avec un IFU a 13 chiffres et un jeton e-MECeF verifie aupres de la DGI.
                  </li>
                  <li>
                    <strong>Remplacement de cle</strong> : remplacez simplement <code className="font-mono text-ink">clw_test_...</code> par la cle <code className="font-mono text-ink">clw_live_...</code> de la filiale dans votre application.
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </section>

        {/* 6. Exemples interactifs */}
        <section id="exemples" className="py-12 border-b border-border bg-background-secondary">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl font-bold text-ink">
                6. Exemples prets a copier par scenario
              </h2>
              <p className="text-sm text-muted">
                Selectionnez l&apos;action puis votre langage (cURL, Node.js, Python ou PHP). Les montants finaux en FCFA sont des nombres entiers.
              </p>
            </div>

            <ScenarioCodeExplorer />
          </div>
        </section>

        {/* 7. Referentiels */}
        <section id="referentiels" className="py-12 border-b border-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl font-bold text-ink">
                7. Valeurs exactes acceptees par l&apos;API
              </h2>
              <p className="text-sm text-muted">
                En cas de doute sur la TVA applicable a un produit standard au Benin, utilisez le groupe <code className="font-mono text-ink">&quot;B&quot;</code> (18 %) ou <code className="font-mono text-ink">&quot;A&quot;</code> (exonere).
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded border border-border bg-background p-5 space-y-4">
                <h3 className="text-sm font-semibold text-ink">
                  Groupes de taxation DGI (<code className="font-mono text-xs">lines[].tax_group</code>)
                </h3>
                <div className="divide-y divide-border text-xs">
                  {Object.entries(TAX_GROUP_LABELS).map(([code, label]) => (
                    <div key={code} className="py-2 flex items-center justify-between gap-2">
                      <code className="font-mono font-semibold text-ink px-2 py-0.5 rounded bg-background-secondary border border-border">
                        {code}
                      </code>
                      <span className="text-muted text-right">{label}</span>
                    </div>
                  ))}
                </div>

                <h4 className="text-sm font-semibold text-ink pt-2">
                  Retenue AIB (<code className="font-mono text-xs">aib_rate</code>)
                </h4>
                <div className="divide-y divide-border text-xs">
                  {Object.entries(AIB_RATE_LABELS).map(([code, label]) => (
                    <div key={code} className="py-2 flex items-center justify-between gap-2">
                      <code className="font-mono font-semibold text-ink px-2 py-0.5 rounded bg-background-secondary border border-border">
                        {code}
                      </code>
                      <span className="text-muted text-right">{label}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded border border-border bg-background p-5 space-y-4">
                <h3 className="text-sm font-semibold text-ink">
                  Moyens de paiement (<code className="font-mono text-xs">payment_method</code>)
                </h3>
                <div className="divide-y divide-border text-xs">
                  {PAYMENT_METHOD_ROWS.map((pm) => (
                    <div key={pm.code} className="py-2 flex items-center justify-between gap-2">
                      <code className="font-mono font-semibold text-ink">{pm.code}</code>
                      <div className="flex items-center gap-2 text-muted">
                        <span>{pm.label}</span>
                        <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-background-secondary border border-border">
                          DGI: {pm.dgi}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded border border-border bg-background p-5 space-y-4">
              <h3 className="text-sm font-semibold text-ink">
                Profils de permissions predefinis (Presets)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                {(Object.entries(API_V1_PRESETS) as Array<[string, string[]]>).map(([preset, scopes]) => (
                  <div key={preset} className="rounded border border-border bg-background-secondary p-3.5 space-y-2">
                    <code className="font-mono font-semibold text-ink block">{preset}</code>
                    <p className="text-muted leading-relaxed break-words">
                      {scopes.length} permissions : {scopes.join(", ")}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 8. Webhooks & OAuth 2.0 */}
        <section id="webhooks" className="py-12 border-b border-border bg-background-secondary">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl font-bold text-ink">
                8. Webhooks temps reel &amp; Connexion OAuth 2.0
              </h2>
              <p className="text-sm text-muted">
                Recevez automatiquement une notification HTTPS des qu&apos;une facture est certifiee ou payee, sans interroger l&apos;API en boucle.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded border border-border bg-background p-6 space-y-4 min-w-0">
                <div className="flex items-center gap-2 text-ink font-semibold text-base">
                  <Webhook className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <h3>Evenements et verification HMAC-SHA256</h3>
                </div>
                <p className="text-xs text-muted leading-relaxed">
                  Chaque appel inclut <code className="font-mono text-ink">X-Ceilow-Signature: t=&lt;unix&gt;,v1=&lt;hmac&gt;</code>. Repondez sous 10 secondes en HTTP 2xx ; en cas d&apos;echec, Ceilow reessaie automatiquement.
                </p>
                <div className="divide-y divide-border text-xs">
                  {WEBHOOK_EVENTS.map((ev) => (
                    <div key={ev} className="py-2 space-y-0.5">
                      <code className="font-mono font-semibold text-ink">{ev}</code>
                      <p className="text-muted">{WEBHOOK_DESCRIPTIONS[ev]}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded border border-border bg-background p-6 space-y-4 min-w-0">
                <WebhookVerifierSnippet />

                <div className="pt-3 border-t border-border space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                    <Link2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Editeur SaaS multi-clients (OAuth 2.0)</span>
                  </div>
                  <p className="text-xs text-muted leading-relaxed">
                    Redirigez vos clients vers <code className="font-mono text-ink">/oauth/authorize</code> (PKCE), echangez le code sur <code className="font-mono text-ink">POST /api/v1/oauth/token</code> puis envoyez <code className="font-mono text-ink">X-Ceilow-Company-Id</code> sur vos appels.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 9. Depannage */}
        <section id="depannage" className="py-12 border-b border-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-muted">
                <ShieldCheck className="h-4 w-4 text-ink" aria-hidden="true" />
                <span>DIAGNOSTIC &amp; CORRECTIFS</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-ink">
                9. Codes d&apos;erreur courants et solutions
              </h2>
              <p className="text-sm text-muted">
                Chaque reponse d&apos;erreur renvoie <code className="font-mono text-ink">error_code</code>, <code className="font-mono text-ink">request_id</code> et eventuellement <code className="font-mono text-ink">details.remediation_steps</code>.
              </p>
            </div>

            <div className="space-y-3">
              {ERROR_TROUBLESHOOTING.map((err) => (
                <div
                  key={err.code}
                  className="rounded border border-border bg-background p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs"
                >
                  <div className="lg:col-span-4 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-destructive/15 text-destructive-deep font-mono font-bold">
                        HTTP {err.status}
                      </span>
                      <code className="font-mono font-semibold text-ink break-all">{err.code}</code>
                    </div>
                  </div>
                  <div className="lg:col-span-4 text-muted flex items-start gap-1.5">
                    <AlertCircle className="h-3.5 w-3.5 text-ink shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{err.cause}</span>
                  </div>
                  <div className="lg:col-span-4 text-ink flex items-start gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-success-deep shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{err.fix}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 10. Explorateur OpenAPI */}
        <section id="endpoints" className="py-12 sm:py-16 bg-background-secondary">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div>
              <h2 className="font-display text-2xl font-bold text-ink">
                10. Reference complete des Endpoints ({pathItems.length} routes)
              </h2>
              <p className="text-sm text-muted mt-1">
                Generee directement depuis le contrat OpenAPI 3.1 du serveur. Recherchez une route ou filtrez par domaine.
              </p>
            </div>

            <OpenApiExplorer items={pathItems} />
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
