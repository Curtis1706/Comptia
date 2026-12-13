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
  Code2,
  ShieldCheck,
  Webhook,
  KeyRound,
  ArrowRight,
  FileJson,
  BookOpen,
  Layers,
  AlertCircle,
  CheckCircle2,
  Link2,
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

const GLOSSARY_ITEMS = [
  {
    term: "IFU (Identifiant Fiscal Unique)",
    plain:
      "Le numero fiscal officiel a 13 chiffres attribue par les impots au Benin. Chaque entreprise emettrice en a un. Pour vos clients professionnels, fournir leur IFU permet d'appliquer l'AIB a 1 % au lieu de 5 %.",
  },
  {
    term: "e-MECeF, Code MECeF & NIM",
    plain:
      "e-MECeF est le serveur officiel de la DGI Benin qui valide chaque facture. En reponse, il renvoie un Code MECeF unique, le numero de machine (NIM) et les donnees du QR Code a imprimer sur le ticket ou PDF.",
  },
  {
    term: "Facture d'avoir (credit_note)",
    plain:
      "Au Benin, on n'efface et on ne modifie jamais une facture deja certifiee par la DGI. Si une caissiere fait une erreur ou qu'un client retourne un article, vous devez creer un avoir (credit_note) lie a la facture d'origine.",
  },
  {
    term: "SYSCOHADA & Partie double (Debit = Credit)",
    plain:
      "Le plan comptable utilise au Benin et dans 17 pays d'Afrique. Pour vos ventes, avoirs et paiements, Ceilow cree les ecritures comptables tout seul. Si vous envoyez des achats manuellement via /accounting/entries, la somme des debits doit juste egaler la somme des credits.",
  },
  {
    term: "Idempotency-Key (En-tete anti-doublon)",
    plain:
      "Un identifiant unique (UUID v4) que votre code envoie a chaque requete POST. Si la connexion internet coupe pendant l'envoi et que votre caisse reessaie la meme requete avec la meme cle, Ceilow renvoie le resultat initial sans jamais facturer deux fois.",
  },
  {
    term: "AIB (Acompte sur Impots)",
    plain:
      "Retenue fiscale beninoise calculee sur certaines prestations B2B : 1 % si votre client a un IFU valide a 13 chiffres (rate_1), 5 % s'il n'en a pas (rate_5), ou 0 % si non applicable (none).",
  },
  {
    term: "OpenAPI 3.1 (Fichier JSON)",
    plain:
      "Le plan complet de toutes les routes de l'API Ceilow dans un seul fichier. Un developpeur l'importe en 1 clic dans Postman ou Insomnia pour tester l'API sans rien taper a la main, ou pour generer automatiquement le code client.",
  },
  {
    term: "Multi-IFU & Multi-filiales API",
    plain:
      "Un seul compte Ceilow autorise en Production peut piloter plusieurs etablissements (IFU distincts) ou plusieurs boutiques/caisses partageant le meme IFU. Chaque profil a sa propre cle clw_live_ et son suivi isole. Creer plusieurs cles pour la meme filiale (ex: rotation de cle) ne coute rien de plus.",
  },
  {
    term: "Jeton e-MECeF Web vs Jeton API",
    plain:
      "Votre jeton DGI API est stocke de facon independante de votre comptabilite web Ceilow. Lors de l'ajout d'un etablissement avec le meme IFU, vous pouvez importer le jeton web en 1 clic ou saisir un second NIM SyGMEF dedie. Ceilow verifie a chaque fois que le jeton correspond bien a l'IFU saisi.",
  },
  {
    term: "Ticket 80/58 mm, QR brut & Lien public",
    plain:
      "Recuperez le ticket pre-formate en PDF (?format=ticket 80 mm, ?format=ticket58 58 mm ou ?format=a4), la chaine texte brute du QR Code (?format=raw) pour imprimante thermique ESC/POS, ou un lien web temporaire revocable (/public-link) a envoyer au client final.",
  },
];

const ERROR_TROUBLESHOOTING = [
  {
    status: "401",
    code: "UNAUTHORIZED / INVALID_API_KEY",
    cause: "Cle absente, mal recopiee, revoquee ou expiree.",
    fix: "Verifiez l'en-tete Authorization: Bearer clw_test_... (sans guillemets ni espaces) ou generez une nouvelle cle dans Parametres > Integrations.",
  },
  {
    status: "403",
    code: "FORBIDDEN_SCOPE",
    cause: "Votre cle n'a pas la permission requise (ex: cle read_only utilisee pour creer une facture).",
    fix: "Creez une cle avec le profil pos ou erp_full, ou ajoutez le scope manquant.",
  },
  {
    status: "403",
    code: "API_PRODUCTION_NOT_APPROVED",
    cause: "L'acces au Mode Reel (Production) n'a pas encore ete autorise ou a ete revoque par Ceilow.",
    fix: "Ouvrez Parametres > Integrations pour envoyer votre demande d'activation Production ou consulter le motif.",
  },
  {
    status: "403",
    code: "API_SUBSCRIPTION_SUSPENDED",
    cause: "L'essai de 7 jours ou la periode payee est expiree apres les 3 jours de grace. Note : la lecture des factures deja certifiees (GET) reste autorisee.",
    fix: "Deposez votre justificatif de paiement dans Parametres > Integrations pour reactiver l'emission en Production.",
  },
  {
    status: "403",
    code: "API_SANDBOX_BLOCKED",
    cause: "Le Mode Test (Sandbox) a ete temporairement bloque suite a un usage anormal.",
    fix: "Contactez le support Ceilow pour verifier votre script et reactiver le Sandbox.",
  },
  {
    status: "403",
    code: "MECEF_NOT_CONFIGURED",
    cause: "Vous appelez l'API en Production (clw_live_...) alors que l'entreprise n'a pas encore enregistre son jeton e-MECeF DGI.",
    fix: "Allez dans Parametres > Certification e-MECeF, collez le jeton DGI de l'entreprise et cliquez sur Tester la connexion.",
  },
  {
    status: "409",
    code: "IDEMPOTENCY_IN_PROGRESS",
    cause: "Votre code a envoye deux fois la meme requete en meme temps avant la fin de la premiere.",
    fix: "Attendez le nombre de secondes indique dans l'en-tete HTTP Retry-After puis reessayez avec la meme Idempotency-Key.",
  },
  {
    status: "409",
    code: "IDEMPOTENCY_CONFLICT",
    cause: "Vous avez reutilise une ancienne Idempotency-Key avec un contenu JSON different.",
    fix: "Generez toujours un nouveau UUID v4 par nouvelle operation (facture, paiement ou ecriture).",
  },
  {
    status: "422",
    code: "CREDIT_NOTE_EXCEEDS_ORIGINAL",
    cause: "Le montant de l'avoir depasse ce qu'il reste de la facture d'origine.",
    fix: "Verifiez les avoirs deja emis sur cette facture et limitez les lignes de l'avoir au solde restant.",
  },
  {
    status: "422",
    code: "FISCAL_PERIOD_CLOSED",
    cause: "La date de la facture ou de l'ecriture tombe dans un mois ou un exercice comptable deja cloture.",
    fix: "Utilisez une date dans une periode ouverte, ou demandez au Dirigeant de reouvrir la periode dans Parametres.",
  },
  {
    status: "422",
    code: "INVOICE_IMMUTABLE",
    cause: "Tentative de modification (PATCH) ou suppression d'une facture deja soumise ou certifiee DGI.",
    fix: "Ne modifiez jamais une facture certifiee : emettez un avoir (type: credit_note) pour la corriger.",
  },
  {
    status: "429",
    code: "SANDBOX_DAILY_LIMIT_REACHED",
    cause: "Plafond journalier de factures simulees atteint dans votre espace Sandbox (500 par jour par defaut).",
    fix: "Attendez le lendemain (heure du Benin), reinitialisez votre Sandbox ou demandez un relevement temporaire au support.",
  },
  {
    status: "422",
    code: "MECEF_IFU_MISMATCH",
    cause: "Le jeton e-MECeF DGI saisi appartient a un autre numero IFU que celui de l'etablissement ou de la filiale.",
    fix: "Recuperez le jeton associe au bon IFU sur SyGMEF (portail DGI) et suivez les etapes dans details.remediation_steps, ou modifiez l'IFU du profil.",
  },
  {
    status: "403",
    code: "API_PROFILE_REVOKED",
    cause: "L'etablissement ou la filiale rattachee a votre cle clw_live_ a ete revoque ou suspendu (paiement en retard ou action administrateur).",
    fix: "Ouvrez Parametres > Integrations pour verifier le motif sur la fiche du profil ou deposer le justificatif de paiement. Les autres etablissements restent actifs.",
  },
  {
    status: "422",
    code: "MISSING_CLIENT_EMAIL",
    cause: "Appel de POST /send-email sans adresse to alors que le client de la facture n'a pas d'email enregistre.",
    fix: "Passez un champ to explicite dans le corps JSON de /send-email ou renseignez l'adresse mail du client lors de la creation.",
  },
  {
    status: "410",
    code: "PUBLIC_LINK_EXPIRED",
    cause: "Le lien temporaire de consultation de la facture PDF (/public/invoices/...) a depasse sa duree de validite ou a ete revoque.",
    fix: "Generez un nouveau lien public via POST /api/v1/invoices/{id}/public-link (duree configurable de 15 minutes a 30 jours).",
  },
];

const WEBHOOK_DESCRIPTIONS: Record<(typeof WEBHOOK_EVENTS)[number], string> = {
  "invoice.normalized": "Facture ou avoir confirme par la DGI avec Code MECeF et QR Code prets.",
  "invoice.mecef_failed": "Rejet definitif par la DGI (ex: jeton invalide, IFU incorrect).",
  "invoice.paid": "Nouveau paiement enregistre sur la facture (solde mis a jour).",
  "invoice.converted": "Devis / proforma transforme en facture definitive.",
  "accounting_entry.validated": "Ecriture comptable SYSCOHADA figee dans le grand livre.",
  "webhook.ping": "Evenement de test envoye depuis le bouton Tester de Parametres > Webhooks.",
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

      <main className="flex-1">
        {/* Hero */}
        <section className="border-b border-border bg-background-secondary py-12 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded border border-border bg-background text-xs font-semibold text-ink">
              <Code2 className="h-4 w-4 text-ink" aria-hidden="true" />
              <span>Documentation Developpeurs &amp; Integrateurs · OpenAPI {spec.openapi}</span>
            </div>

            <h1 className="font-display text-3xl sm:text-5xl font-bold text-ink tracking-tight max-w-4xl">
              Branchez votre logiciel, site e-commerce ou caisse a la facture normalisee DGI et a la comptabilite
            </h1>

            <p className="text-sm sm:text-base text-muted max-w-3xl leading-relaxed">
              Vous n&apos;avez pas besoin de connaitre la comptabilite ni les details techniques de la DGI. Votre application envoie une requete JSON simple a Ceilow, et Ceilow s&apos;occupe des calculs de TVA et d&apos;AIB, de la certification DGI e-MECeF, du PDF conforme, du QR Code et des ecritures SYSCOHADA.
            </p>

            <div className="pt-1">
              <BaseUrlCopyBox />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/parametres?tab=integrations"
                className="min-h-[44px] px-5 inline-flex items-center gap-2 rounded bg-primary text-ink font-semibold text-sm hover:bg-primary/90 transition-colors"
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>Creer mes cles API (Sandbox ou Live)</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a
                href="/api/v1/openapi.json?download=1"
                download="ceilow-api-v1-openapi.json"
                title="Fichier JSON standard a importer en 1 clic dans Postman, Insomnia ou Swagger pour tester toutes les routes API."
                className="min-h-[44px] px-5 inline-flex items-center gap-2 rounded border border-border bg-background text-ink font-semibold text-sm hover:bg-background-secondary transition-colors"
              >
                <FileJson className="h-4 w-4" aria-hidden="true" />
                <span>Telecharger pour Postman (OpenAPI)</span>
              </a>
            </div>
          </div>
        </section>

        {/* Sommaire rapide */}
        <section className="border-b border-border bg-background py-4">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap gap-2 text-xs">
            {[
              { href: "#comprendre", label: "1. Comment ca marche" },
              { href: "#glossaire", label: "2. Notions metier sans jargon" },
              { href: "#sandbox-vs-live", label: "3. Sandbox vs Production (Live)" },
              { href: "#exemples", label: "4. Exemples de code" },
              { href: "#referentiels", label: "5. Taxes, paiements et droits" },
              { href: "#webhooks", label: "6. Webhooks & OAuth 2.0" },
              { href: "#depannage", label: "7. Resoudre les erreurs" },
              { href: "#endpoints", label: `8. Toutes les routes (${pathItems.length})` },
            ].map((nav) => (
              <a
                key={nav.href}
                href={nav.href}
                className="min-h-[36px] px-3 inline-flex items-center rounded border border-border bg-background-secondary text-ink font-medium hover:bg-primary/15 transition-colors"
              >
                {nav.label}
              </a>
            ))}
          </div>
        </section>

        {/* 1. Comment ca marche */}
        <section id="comprendre" className="py-12 border-b border-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl font-bold text-ink">
                1. Comment fonctionne l&apos;integration en pratique ?
              </h2>
              <p className="text-sm text-muted">
                Le cycle complet tient en 4 etapes automatiques, que vous soyez sur une caisse de restaurant, une boutique en ligne ou un ERP d&apos;entreprise.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded border border-border bg-background p-5 space-y-2">
                <span className="text-xs font-mono font-semibold text-muted">ETAPE 1</span>
                <h3 className="text-sm font-semibold text-ink">Votre app envoie la vente</h3>
                <p className="text-xs text-muted leading-relaxed">
                  Appelez <code className="font-mono text-ink">POST /api/v1/invoices</code> avec le client, les articles et <code className="font-mono text-ink">auto_normalize: true</code>. Ajoutez toujours <code className="font-mono text-ink">Idempotency-Key</code>.
                </p>
              </div>
              <div className="rounded border border-border bg-background p-5 space-y-2">
                <span className="text-xs font-mono font-semibold text-muted">ETAPE 2</span>
                <h3 className="text-sm font-semibold text-ink">Ceilow certifie a la DGI</h3>
                <p className="text-xs text-muted leading-relaxed">
                  Ceilow calcule HT, TVA et AIB, contacte e-MECeF, recupere le Code MECeF + NIM et passe l&apos;ecriture comptable SYSCOHADA correspondante.
                </p>
              </div>
              <div className="rounded border border-border bg-background p-5 space-y-2">
                <span className="text-xs font-mono font-semibold text-muted">ETAPE 3</span>
                <h3 className="text-sm font-semibold text-ink">Vous imprimez le QR / PDF</h3>
                <p className="text-xs text-muted leading-relaxed">
                  Recuperez <code className="font-mono text-ink">/qrcode?format=raw</code> (ESC/POS), <code className="font-mono text-ink">/pdf?format=ticket</code> (80 mm) ou <code className="font-mono text-ink">ticket58</code> / <code className="font-mono text-ink">a4</code>, envoyez par e-mail via <code className="font-mono text-ink">/send-email</code> ou creez un lien client via <code className="font-mono text-ink">/public-link</code>.
                </p>
              </div>
              <div className="rounded border border-border bg-background p-5 space-y-2">
                <span className="text-xs font-mono font-semibold text-muted">ETAPE 4</span>
                <h3 className="text-sm font-semibold text-ink">Encaissement &amp; suivi</h3>
                <p className="text-xs text-muted leading-relaxed">
                  Si le client paie plus tard (ou en Mobile Money), envoyez <code className="font-mono text-ink">POST /payments</code>. En cas d&apos;erreur sur une facture, creez un avoir (<code className="font-mono text-ink">credit_note</code>).
                </p>
              </div>
            </div>

            {/* Flux asynchrone explique simplement */}
            <div className="rounded border border-border bg-background-secondary p-4 sm:p-5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                <Layers className="h-4 w-4" aria-hidden="true" />
                <span>Que faire si la DGI est lente au moment de la vente ?</span>
              </div>
              <p className="text-xs text-muted leading-relaxed">
                Par defaut (<code className="font-mono text-ink">normalization_mode: &quot;sync&quot;</code>), Ceilow attend la DGI jusqu&apos;a 15 secondes et repond <strong className="text-ink">HTTP 201</strong> avec le Code MECeF pret. Si la DGI met plus de 15 secondes, Ceilow ne fait pas planter votre caisse : il repond <strong className="text-ink">HTTP 202</strong> avec <code className="font-mono text-ink">mecef.state = &quot;submitted&quot;</code>, et un robot de reprise verifie le resultat toutes les minutes en arriere-plan puis vous previent par webhook (<code className="font-mono text-ink">invoice.normalized</code>) ou via <code className="font-mono text-ink">GET /api/v1/invoices/&#123;id&#125;</code>.
              </p>
            </div>
          </div>
        </section>

        {/* 2. Glossaire sans jargon */}
        <section id="glossaire" className="py-12 border-b border-border bg-background-secondary">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-muted">
                <BookOpen className="h-4 w-4 text-ink" aria-hidden="true" />
                <span>POUR LES DEVELOPPEURS NON COMPTABLES</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-ink">
                2. Comprendre chaque notion metier en 1 minute
              </h2>
              <p className="text-sm text-muted">
                Toutes les notions fiscales et comptables beninoises rencontrees dans les payloads JSON, traduites simplement.
              </p>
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

        {/* 3. Sandbox vs Production (Live) */}
        <section id="sandbox-vs-live" className="py-12 border-b border-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl font-bold text-ink">
                3. Sandbox (Test) vs Production (Live) : comment passer en reel ?
              </h2>
              <p className="text-sm text-muted">
                Vous utilisez exactement la meme URL (<code className="font-mono text-ink">https://ceilow.com/api/v1</code>) : c&apos;est le prefixe de votre cle API qui decide automatiquement de l&apos;environnement.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded border border-border bg-background p-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-ink">
                    Environnement Sandbox (<code className="font-mono text-xs">clw_test_...</code>)
                  </h3>
                  <span className="px-2.5 py-0.5 rounded bg-warning/15 text-xs font-semibold text-ink">
                    Test isole
                  </span>
                </div>
                <ul className="space-y-2 text-xs text-muted">
                  <li>Accessible des la creation de votre compte Ceilow, sans jeton DGI requis.</li>
                  <li>Inclut un <strong className="text-ink">testeur visuel zero code</strong> dans Parametres &gt; Integrations pour generer un ticket en 1 clic et verifier le QR brut ESC/POS.</li>
                  <li>Toutes les donnees vivent dans un dossier copie totalement separe de votre comptabilite reelle.</li>
                  <li>Genere des factures PDF (80 mm, 58 mm, A4) et QR Codes avec la mention <strong className="text-ink">SIMULATION, SANS VALEUR FISCALE</strong>.</li>
                  <li>Limites : 120 requetes/minute et 500 factures simulees/jour par defaut (0 FCFA, sans limite de duree).</li>
                </ul>
              </div>

              <div className="rounded border border-border bg-background p-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-ink">
                    Environnement Production (<code className="font-mono text-xs">clw_live_...</code>)
                  </h3>
                  <span className="px-2.5 py-0.5 rounded bg-success/20 text-xs font-semibold text-ink">
                    Officiel DGI
                  </span>
                </div>
                <p className="text-xs text-muted leading-relaxed">
                  La facturation API Production est distincte de l&apos;abonnement comptable Ceilow (13 000 FCFA/mois ou 130 000 FCFA/an par defaut pour 5 000 factures incluses, puis 3 FCFA/facture sans aucune coupure de caisse). Pour activer <code className="font-mono text-ink">clw_live_...</code> dans Parametres &gt; Integrations :
                </p>
                <ol className="space-y-2 text-xs text-ink list-decimal list-inside">
                  <li>
                    <strong>Demande d&apos;acces Production approuvee</strong> depuis Parametres &gt; Integrations (essai gratuit de 7 jours unique par IFU a la premiere cle reelle).
                  </li>
                  <li>
                    <strong>IFU valide (13 chiffres)</strong> renseigne dans la fiche de l&apos;entreprise (Parametres &gt; Entreprise).
                  </li>
                  <li>
                    <strong>Jeton e-MECeF DGI verifie</strong> dans Parametres &gt; Certification e-MECeF (collez le jeton delivre par la DGI sur SyGMEF et cliquez sur Tester la connexion).
                  </li>
                </ol>
                <p className="text-xs text-muted leading-relaxed">
                  Une fois pret, remplacez simplement <code className="font-mono text-ink">clw_test_...</code> par la cle <code className="font-mono text-ink">clw_live_...</code> de l&apos;etablissement ou de la filiale dans votre ERP. Pour les comptes multi-IFU, un historique separe est disponible dans Integrations et les factures d&apos;un IFU tiers n&apos;ecrivent jamais dans votre comptabilite web principale.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Exemples interactifs */}
        <section id="exemples" className="py-12 border-b border-border bg-background-secondary">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl font-bold text-ink">
                4. Exemples prets a copier par cas d&apos;usage
              </h2>
              <p className="text-sm text-muted">
                Choisissez l&apos;action metier puis votre langage (cURL, Node.js, Python ou PHP). Tous les montants finaux en FCFA sont des nombres entiers.
              </p>
            </div>

            <ScenarioCodeExplorer />
          </div>
        </section>

        {/* 5. Referentiels exacts : Groupes de taxes, AIB, Moyens de paiement, Profils cles */}
        <section id="referentiels" className="py-12 border-b border-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl font-bold text-ink">
                5. Valeurs exactes acceptees par l&apos;API (Groupes DGI, Paiements, Profils)
              </h2>
              <p className="text-sm text-muted">
                Utilisez exactement ces codes dans vos requetes JSON. En cas de doute sur la TVA applicable a un article, utilisez le groupe <code className="font-mono text-ink">&quot;B&quot;</code> (18 %) ou <code className="font-mono text-ink">&quot;A&quot;</code> (exonere).
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Groupes de taxation DGI + AIB */}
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

              {/* Moyens de paiement */}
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

            {/* Profils de cles API */}
            <div className="rounded border border-border bg-background p-5 space-y-4">
              <h3 className="text-sm font-semibold text-ink">
                Profils de cles API disponibles (Presets)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                {(Object.entries(API_V1_PRESETS) as Array<[string, string[]]>).map(([preset, scopes]) => (
                  <div key={preset} className="rounded border border-border bg-background-secondary p-3.5 space-y-2">
                    <code className="font-mono font-semibold text-ink block">{preset}</code>
                    <p className="text-muted leading-relaxed">
                      {scopes.length} permissions : {scopes.join(", ")}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 6. Webhooks & OAuth 2.0 Partenaires */}
        <section id="webhooks" className="py-12 border-b border-border bg-background-secondary">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl font-bold text-ink">
                6. Webhooks temps reel et Connexion Partenaires OAuth 2.0
              </h2>
              <p className="text-sm text-muted">
                Recevez automatiquement une notification HTTP sur votre serveur des qu&apos;une facture est certifiee ou payee, sans interroger l&apos;API en boucle.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded border border-border bg-background p-6 space-y-4">
                <div className="flex items-center gap-2 text-ink font-semibold text-base">
                  <Webhook className="h-4 w-4" aria-hidden="true" />
                  <h3>Evenements et verification HMAC-SHA256</h3>
                </div>
                <p className="text-xs text-muted leading-relaxed">
                  Chaque appel inclut l&apos;en-tete <code className="font-mono text-ink">X-Ceilow-Signature: t=&lt;unix&gt;,v1=&lt;hmac&gt;</code>. Repondez sous 10 secondes en HTTP 2xx ; en cas d&apos;echec, Ceilow reessaie automatiquement avec backoff exponentiel. Les URL locales ou privees (protection anti-SSRF) sont bloquees.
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

              <div className="rounded border border-border bg-background p-6 space-y-4">
                <WebhookVerifierSnippet />

                <div className="pt-3 border-t border-border space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                    <Link2 className="h-4 w-4" aria-hidden="true" />
                    <span>Vous etes editeur d&apos;un logiciel SaaS multi-clients ? (OAuth 2.0)</span>
                  </div>
                  <p className="text-xs text-muted leading-relaxed">
                    Au lieu de demander a vos clients de copier-coller une cle API manuellement, redirigez-les vers <code className="font-mono text-ink">/oauth/authorize</code> (avec <code className="font-mono text-ink">client_id</code>, <code className="font-mono text-ink">redirect_uri</code> et <code className="font-mono text-ink">code_challenge</code> PKCE), echangez le code sur <code className="font-mono text-ink">POST /api/v1/oauth/token</code> puis passez l&apos;en-tete <code className="font-mono text-ink">X-Ceilow-Company-Id</code> sur chaque appel API.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 7. Guide de depannage */}
        <section id="depannage" className="py-12 border-b border-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-muted">
                <ShieldCheck className="h-4 w-4 text-ink" aria-hidden="true" />
                <span>TROUBLESHOOTING</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-ink">
                7. Codes d&apos;erreur courants et comment les resoudre
              </h2>
              <p className="text-sm text-muted">
                Chaque erreur contient <code className="font-mono text-ink">error_code</code> et <code className="font-mono text-ink">request_id</code> pour diagnostiquer immediatement.
              </p>
            </div>

            <div className="space-y-3">
              {ERROR_TROUBLESHOOTING.map((err) => (
                <div
                  key={err.code}
                  className="rounded border border-border bg-background p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs"
                >
                  <div className="lg:col-span-4 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-error/15 text-ink font-mono font-bold">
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
                    <CheckCircle2 className="h-3.5 w-3.5 text-ink shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{err.fix}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 8. Explorateur dynamique des Endpoints */}
        <section id="endpoints" className="py-12 sm:py-16 bg-background-secondary">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div>
              <h2 className="font-display text-2xl font-bold text-ink">
                8. Reference complete des Endpoints ({pathItems.length} routes)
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
