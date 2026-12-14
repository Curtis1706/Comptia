"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { TAX_GROUP_LABELS, AIB_RATE_LABELS } from "@/lib/mecef-mapping";
import { API_V1_PRESETS } from "@/lib/validators/api-v1";
import {
  OpenApiExplorer,
  type OpenApiPathItem,
} from "@/components/features/developers/DeveloperGuideInteractive";
import {
  AMOUNT_RULES,
  CODE_ACCOUNTING,
  CODE_AUTH_GET,
  CODE_BATCH_IMPORT,
  CODE_CREATE_INVOICE,
  CODE_ENTRY_LIFECYCLE,
  CODE_HEALTH,
  CODE_INVOICE_EDIT,
  CODE_MECEF_USAGE,
  CODE_OAUTH_FLOW,
  CODE_PAGINATION,
  CODE_PAYMENTS_CREDITS,
  CODE_PRINT_SHARE,
  CODE_PUBLIC_LINKS,
  CODE_WEBHOOK_MANAGE,
  CODE_WEBHOOK_VERIFY,
  DATE_FILTER_ROWS,
  ERROR_CODE_ROWS,
  HTTP_STATUS_ROWS,
  INVOICE_FIELD_ROWS,
  KIOSK_WINDOWS_SNIPPET,
  PAGINATION_ROWS,
  PAYMENT_METHOD_ROWS,
  PRINT_CAPABILITY_ROWS,
  THERMAL_NODE_SNIPPET,
  THERMAL_PRINT_STEPS,
  WEBHOOK_EVENTS_DETAILS,
  WEBHOOK_PAYLOAD_EXAMPLES,
  WEBHOOK_RETRY_SCHEDULE,
  type CodeSnippetMap,
  type DocPageId,
  type LangKey,
} from "@/components/features/developers/docs-data";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FileJson,
  Info,
  KeyRound,
  MessageCircle,
  Search,
  Send,
  Terminal,
} from "lucide-react";
import { cn } from "@/lib/utils";

const LANG_OPTIONS: Array<{ key: LangKey; label: string }> = [
  { key: "curl", label: "cURL" },
  { key: "node", label: "Node.js" },
  { key: "python", label: "Python" },
  { key: "php", label: "PHP" },
];

export function InlineCopyButton({
  text,
  label = "Copier",
}: {
  text: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success("Copie dans le presse-papiers.");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Impossible de copier automatiquement.");
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      className="min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-lg border border-border bg-background text-xs font-medium text-ink hover:bg-background-secondary transition-colors cursor-pointer shrink-0"
    >
      {copied ? (
        <Check className="w-3.5 h-3.5 text-success-deep" aria-hidden="true" />
      ) : (
        <Copy className="w-3.5 h-3.5 text-muted" aria-hidden="true" />
      )}
      <span>{copied ? "Copie" : label}</span>
    </button>
  );
}

function CodeBlockTabs({
  snippets,
  title,
}: {
  snippets: CodeSnippetMap;
  title?: string;
}) {
  const [lang, setLang] = useState<LangKey>("curl");
  const code = snippets[lang];

  return (
    <div className="rounded-xl border border-border bg-background overflow-hidden min-w-0">
      <div className="border-b border-border bg-background-secondary px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 flex-wrap">
          {LANG_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setLang(opt.key)}
              className={cn(
                "min-h-[44px] px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                lang === opt.key
                  ? "bg-primary/20 text-ink font-semibold"
                  : "text-muted hover:text-ink"
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {title && (
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono text-muted">
              <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
              {title}
            </span>
          )}
          <InlineCopyButton text={code} />
        </div>
      </div>

      <div className="p-4 overflow-x-auto max-w-full bg-background">
        <pre className="text-xs font-mono text-ink leading-relaxed whitespace-pre">
          {code}
        </pre>
      </div>
    </div>
  );
}

function RawCodeBlock({
  code,
  label = "JSON",
}: {
  code: string;
  label?: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-background overflow-hidden min-w-0">
      <div className="border-b border-border bg-background-secondary px-3 py-2 flex items-center justify-between gap-2">
        <span className="text-[11px] font-mono font-semibold text-muted">{label}</span>
        <InlineCopyButton text={code} />
      </div>
      <div className="p-4 overflow-x-auto max-w-full">
        <pre className="text-xs font-mono text-ink leading-relaxed whitespace-pre">
          {code}
        </pre>
      </div>
    </div>
  );
}

function CalloutBox({
  tone = "info",
  title,
  children,
}: {
  tone?: "info" | "warning";
  title?: string;
  children: React.ReactNode;
}) {
  const isWarn = tone === "warning";
  return (
    <div
      className={cn(
        "rounded-xl border p-4 text-xs leading-relaxed flex items-start gap-3",
        isWarn
          ? "border-warning/40 bg-warning/10 text-ink"
          : "border-border bg-background-secondary text-ink"
      )}
    >
      {isWarn ? (
        <AlertTriangle className="w-4 h-4 text-warning-deep shrink-0 mt-0.5" aria-hidden="true" />
      ) : (
        <Info className="w-4 h-4 text-ink shrink-0 mt-0.5" aria-hidden="true" />
      )}
      <div className="space-y-1 min-w-0 flex-1">
        {title && <p className="font-semibold text-ink">{title}</p>}
        <div className="text-muted space-y-1">{children}</div>
      </div>
    </div>
  );
}

function WebhookPayloadTabs() {
  const [selected, setSelected] = useState(WEBHOOK_PAYLOAD_EXAMPLES[0].event);
  const current =
    WEBHOOK_PAYLOAD_EXAMPLES.find((p) => p.event === selected) ?? WEBHOOK_PAYLOAD_EXAMPLES[0];

  return (
    <div className="space-y-3">
      <div role="tablist" aria-label="Evenements webhook" className="flex flex-wrap gap-2">
        {WEBHOOK_PAYLOAD_EXAMPLES.map((p) => (
          <button
            key={p.event}
            type="button"
            role="tab"
            aria-selected={p.event === selected}
            onClick={() => setSelected(p.event)}
            className={cn(
              "min-h-[44px] px-3 rounded-lg border text-xs font-mono transition-colors cursor-pointer",
              p.event === selected
                ? "border-ink bg-primary/20 text-ink font-semibold"
                : "border-border text-muted hover:text-ink"
            )}
          >
            {p.event}
          </button>
        ))}
      </div>
      <RawCodeBlock label={current.label + " : corps envoye a votre URL"} code={current.json} />
    </div>
  );
}

function InvoiceFieldTable() {
  return (
    <>
      <div className="space-y-2.5 lg:hidden">
        {INVOICE_FIELD_ROWS.map((r) => (
          <div key={r.field} className="rounded-xl border border-border bg-background-secondary p-4 space-y-1.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <code className="font-mono font-bold text-ink break-all">{r.field}</code>
              <span className="rounded border border-border bg-background px-1.5 py-0.5 text-[11px] text-muted">{r.kind}</span>
              <span className="text-[11px] font-semibold text-ink">Obligatoire : {r.required}</span>
            </div>
            <p className="text-muted">{r.rule}</p>
            <code className="block font-mono text-[11px] text-ink break-all">Exemple : {r.example}</code>
          </div>
        ))}
      </div>
      <div className="hidden lg:block rounded-xl border border-border bg-background overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-border bg-background-secondary text-muted uppercase font-semibold">
              <th className="px-4 py-3">Champ</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Obligatoire</th>
              <th className="px-4 py-3">Regle</th>
              <th className="px-4 py-3">Exemple</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border align-top">
            {INVOICE_FIELD_ROWS.map((r) => (
              <tr key={r.field}>
                <td className="px-4 py-2.5 font-mono font-semibold text-ink">{r.field}</td>
                <td className="px-4 py-2.5 text-muted">{r.kind}</td>
                <td className="px-4 py-2.5 text-ink">{r.required}</td>
                <td className="px-4 py-2.5 text-muted">{r.rule}</td>
                <td className="px-4 py-2.5 font-mono text-ink">{r.example}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function DeveloperDocsContent({
  pageId,
  openApiVersion,
  pathItems,
  onNavigate,
}: {
  pageId: DocPageId;
  openApiVersion: string;
  pathItems: OpenApiPathItem[];
  onNavigate: (id: DocPageId) => void;
}) {
  const [tableFilter, setTableFilter] = useState("");

  const filteredErrors = useMemo(() => {
    const q = tableFilter.trim().toLowerCase();
    if (!q) return ERROR_CODE_ROWS;
    return ERROR_CODE_ROWS.filter(
      (r) =>
        r.code.toLowerCase().includes(q) ||
        r.status.includes(q) ||
        r.cause.toLowerCase().includes(q) ||
        r.fix.toLowerCase().includes(q)
    );
  }, [tableFilter]);

  const filteredPayments = useMemo(() => {
    const q = tableFilter.trim().toLowerCase();
    if (!q) return PAYMENT_METHOD_ROWS;
    return PAYMENT_METHOD_ROWS.filter(
      (r) =>
        r.code.toLowerCase().includes(q) ||
        r.label.toLowerCase().includes(q) ||
        r.dgi.toLowerCase().includes(q)
    );
  }, [tableFilter]);

  if (pageId === "welcome") {
    return (
      <div className="space-y-8 text-sm text-muted leading-relaxed">
        <section id="apercu" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Ce que fait l&apos;API pour vous</h2>
          <p>
            Vous n&apos;avez pas besoin de connaitre la comptabilite beninoise ni les protocoles complexes de la DGI. Votre application envoie une requete JSON avec vos lignes de vente, et Ceilow s&apos;occupe automatiquement des calculs HT / TVA / AIB, de la certification DGI e-MECeF, de la generation des tickets PDF (80 mm, 58 mm, A4), des QR Codes ESC/POS et de l&apos;archivage comptable SYSCOHADA.
          </p>
          <p>
            Cette documentation est organisee pour aller a l&apos;essentiel : commencez par l&apos;authentification et le mode Sandbox gratuit, puis explorez la facturation DGI, les webhooks temps reel et la gestion multi-boutiques.
          </p>
        </section>

        <section id="url-base" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">URL de base et prerequis</h2>
          <div className="rounded-xl border border-border bg-background-secondary p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted block">
                Endpoint racine unique (Sandbox &amp; Production)
              </span>
              <code className="font-mono text-sm font-bold text-ink break-all">
                https://ceilow.com/api/v1
              </code>
            </div>
            <InlineCopyButton text="https://ceilow.com/api/v1" label="Copier l'URL" />
          </div>
          <CalloutBox title="Un seul point d'entree pour vos tests et le reel">
            <p>
              C&apos;est le prefixe de votre cle (<code className="font-mono text-ink">clw_test_...</code> vs <code className="font-mono text-ink">clw_live_...</code>) qui oriente automatiquement votre requete vers l&apos;espace de test ou vers le serveur officiel de la DGI. Vous ne changez jamais l&apos;URL ni le code.
            </p>
          </CalloutBox>
        </section>

        <section id="sonde-sante" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Verifier que l&apos;API repond</h2>
          <p>
            <code className="font-mono text-ink">GET /api/v1/health</code> ne demande aucune cle. Il repond HTTP 200 quand la plateforme et sa base de donnees sont operationnelles, et HTTP 503 sinon. Branchez-le sur la sonde de supervision de votre ERP ou de votre caisse pour savoir si un incident vient de votre cote ou du notre.
          </p>
          <CodeBlockTabs snippets={CODE_HEALTH} title="GET /api/v1/health" />
        </section>

        <section id="aide-support" className="space-y-4 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Aide et support</h2>
          <p>
            Retrouvez rapidement votre console de cles, l&apos;export OpenAPI ({openApiVersion}) ou un accompagnement humain base a Cotonou.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Link
              href="/parametres?tab=integrations"
              className="group rounded-xl border border-border bg-background-secondary p-5 space-y-2 hover:border-ink transition-colors"
            >
              <div className="flex items-center justify-between text-ink">
                <KeyRound className="w-5 h-5" aria-hidden="true" />
                <ArrowRight className="w-4 h-4 text-muted group-hover:text-ink transition-colors" aria-hidden="true" />
              </div>
              <h3 className="text-sm font-semibold text-ink">Ouvrir mon espace Integrations</h3>
              <p className="text-xs text-muted">
                Generez vos cles Sandbox/Live, lancez le testeur visuel sans code et consultez vos logs.
              </p>
            </Link>

            <a
              href="/api/v1/openapi.json?download=1"
              download="ceilow-api-v1-openapi.json"
              className="group rounded-xl border border-border bg-background-secondary p-5 space-y-2 hover:border-ink transition-colors"
            >
              <div className="flex items-center justify-between text-ink">
                <FileJson className="w-5 h-5" aria-hidden="true" />
                <ArrowRight className="w-4 h-4 text-muted group-hover:text-ink transition-colors" aria-hidden="true" />
              </div>
              <h3 className="text-sm font-semibold text-ink">Importer dans Postman (OpenAPI)</h3>
              <p className="text-xs text-muted">
                Telechargez la specification JSON OpenAPI {openApiVersion} prete a importer en 1 clic.
              </p>
            </a>

            <a
              href="https://wa.me/2290162789305?text=Bonjour%20l%27%C3%A9quipe%20Ceilow%2C%20j%27ai%20une%20question%20sur%20l%27API."
              target="_blank"
              rel="noopener noreferrer"
              className="group rounded-xl border border-border bg-background-secondary p-5 space-y-2 hover:border-ink transition-colors"
            >
              <div className="flex items-center justify-between text-ink">
                <MessageCircle className="w-5 h-5" aria-hidden="true" />
                <ArrowRight className="w-4 h-4 text-muted group-hover:text-ink transition-colors" aria-hidden="true" />
              </div>
              <h3 className="text-sm font-semibold text-ink">Support technique WhatsApp</h3>
              <p className="text-xs text-muted">
                Echange direct avec notre equipe a Cotonou au +229 01 62 78 93 05.
              </p>
            </a>

            <Link
              href="/contact"
              className="group rounded-xl border border-border bg-background-secondary p-5 space-y-2 hover:border-ink transition-colors"
            >
              <div className="flex items-center justify-between text-ink">
                <Send className="w-5 h-5" aria-hidden="true" />
                <ArrowRight className="w-4 h-4 text-muted group-hover:text-ink transition-colors" aria-hidden="true" />
              </div>
              <h3 className="text-sm font-semibold text-ink">Contacter l&apos;equipe ou demander une demo</h3>
              <p className="text-xs text-muted">
                Pour un partenariat multi-clients, un accompagnement ERP ou une question tarifaire.
              </p>
            </Link>
          </div>
        </section>
      </div>
    );
  }

  if (pageId === "authentication") {
    return (
      <div className="space-y-8 text-sm text-muted leading-relaxed">
        <section id="cle-api" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Authentification par cle API</h2>
          <p>
            Chaque requete API doit inclure votre cle secrete dans l&apos;en-tete HTTP <code className="font-mono text-ink">Authorization</code> avec la methode Bearer :
          </p>
          <RawCodeBlock code="Authorization: Bearer clw_test_VOTRE_CLE_SECRETE" label="En-tete HTTP" />
          <CodeBlockTabs snippets={CODE_AUTH_GET} title="GET /api/v1/company" />
          <CalloutBox tone="warning" title="Securite des cles">
            <p>
              Ne placez jamais une cle <code className="font-mono text-ink">clw_test_...</code> ou <code className="font-mono text-ink">clw_live_...</code> dans le code JavaScript public d&apos;un navigateur ou d&apos;une application mobile. Appelez toujours l&apos;API Ceilow depuis votre serveur ou votre logiciel caisse. En cas de fuite, revoquez la cle immediatement et creez-en une nouvelle sans surcout.
            </p>
          </CalloutBox>
        </section>

        <section id="idempotence" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Protection anti-doublon (Idempotency-Key)</h2>
          <p>
            Toutes les requetes de creation (<code className="font-mono text-ink">POST /invoices</code>, <code className="font-mono text-ink">/validate</code>, <code className="font-mono text-ink">/payments</code>, <code className="font-mono text-ink">/accounting/entries</code>) exigent un en-tete <code className="font-mono text-ink">Idempotency-Key</code> (un UUID v4 unique par operation).
          </p>
          <p>
            Si la connexion internet coupe pendant l&apos;envoi et que votre caisse renvoie la meme requete avec la meme cle dans les 24 heures, Ceilow restitue exactement la premiere reponse (avec l&apos;en-tete <code className="font-mono text-ink">Idempotency-Replayed: true</code>) sans jamais creer de facture en double a la DGI.
          </p>
        </section>

        <section id="rate-limit" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Limitation de cadence (Rate Limit)</h2>
          <p>
            Par defaut, chaque cle autorise <strong className="text-ink">120 requetes par minute</strong> en Sandbox (<strong className="text-ink">240/min</strong> en Production). En cas de depassement, l&apos;API repond <code className="font-mono text-ink">HTTP 429</code> avec l&apos;en-tete <code className="font-mono text-ink">Retry-After</code> indiquant le nombre de secondes a attendre avant de relancer.
          </p>
        </section>
      </div>
    );
  }

  if (pageId === "responses") {
    return (
      <div className="space-y-8 text-sm text-muted leading-relaxed">
        <section id="enveloppe" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Structure standard JSON</h2>
          <p>
            Toutes les reponses suivent toujours la meme enveloppe JSON :
          </p>
          <RawCodeBlock
            label="Reponse succes (HTTP 200 / 201)"
            code={`{
  "success": true,
  "data": {
    "id": "cm4x9a1b20001...",
    "reference": "FAC-2026-00042",
    "fiscal_profile_id": "cm4xprof0001...",
    "branch_name": "Boutique Akpakpa",
    "operator_name": "Caissier Mireille",
    "total_ttc": 11800,
    "mecef": {
      "state": "confirmed",
      "dgi_code": "SIM1-ABCD-EFGH-1234-5678-WXYZ",
      "nim": "TS01000001",
      "counters": "42/42 FV",
      "qr_code_raw": "SIM1;TS01000001;SIM1ABCDEFGH12345678WXYZ;3201111111111;20261213103000",
      "verification_url": "https://developper.impots.bj/sygmef-test/Verification/..."
    },
    "pdf_url": "https://ceilow.com/api/v1/invoices/cm4x9a1b20001.../pdf",
    "ticket_pdf_url": "https://ceilow.com/api/v1/invoices/cm4x9a1b20001.../pdf?format=ticket",
    "ticket_58mm_pdf_url": "https://ceilow.com/api/v1/invoices/cm4x9a1b20001.../pdf?format=ticket58",
    "qrcode_raw_url": "https://ceilow.com/api/v1/invoices/cm4x9a1b20001.../qrcode?format=raw"
  },
  "error": null,
  "request_id": "req_8a9f..."
}`}
          />
          <ul className="list-disc list-inside space-y-1 text-xs">
            <li><code className="font-mono text-ink">success</code> : vaut <code className="font-mono text-ink">true</code> en cas de reussite, <code className="font-mono text-ink">false</code> en cas d&apos;erreur.</li>
            <li><code className="font-mono text-ink">data</code> : contient l&apos;objet ou la liste demandee (ou <code className="font-mono text-ink">null</code> si erreur).</li>
            <li><code className="font-mono text-ink">error</code> &amp; <code className="font-mono text-ink">error_code</code> : message lisible et code machine precis en cas d&apos;echec.</li>
            <li><code className="font-mono text-ink">request_id</code> : identifiant unique de la requete pour retrouver sa trace exacte dans Logs &amp; Webhooks.</li>
          </ul>
        </section>

        <section id="synchrone-async" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Reponses 201 (immediat) vs 202 (asynchrone)</h2>
          <p>
            Par defaut (<code className="font-mono text-ink">normalization_mode: &quot;sync&quot;</code>), Ceilow attend le serveur de la DGI jusqu&apos;a 15 secondes et repond <strong className="text-ink">HTTP 201</strong> avec le Code MECeF pret.
          </p>
          <p>
            Si le serveur DGI est ralenti au moment de la vente, Ceilow ne bloque pas votre caisse : il repond <strong className="text-ink">HTTP 202 Accepted</strong> avec <code className="font-mono text-ink">mecef.state = &quot;submitted&quot;</code>, verifie automatiquement en arriere-plan et vous notifie via le webhook <code className="font-mono text-ink">invoice.normalized</code> (ou via <code className="font-mono text-ink">GET /api/v1/invoices/&#123;id&#125;</code>).
          </p>
        </section>

        <section id="pagination" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Pagination, filtres et dates</h2>
          <p>
            Les listes ne renvoient jamais tout d&apos;un coup. L&apos;API utilise deux modes. En mode <strong className="text-ink">par page</strong>, vous demandez <code className="font-mono text-ink">page</code> et <code className="font-mono text-ink">limit</code> et la reponse indique <code className="font-mono text-ink">meta.total</code>. En mode <strong className="text-ink">par curseur</strong>, vous relancez la requete avec <code className="font-mono text-ink">cursor=meta.next_cursor</code> tant que <code className="font-mono text-ink">meta.has_more</code> vaut true.
          </p>
          <div className="space-y-2.5">
            {PAGINATION_ROWS.map((r) => (
              <div key={r.route} className="rounded-xl border border-border bg-background-secondary p-4 text-xs space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="font-mono font-bold text-ink break-all">{r.route}</code>
                  <span className="rounded border border-border bg-background px-1.5 py-0.5 text-[11px] text-ink">{r.mode}</span>
                </div>
                <p className="text-muted">Parametres : {r.params}</p>
                <p className="text-muted">Filtres : {r.filters}</p>
              </div>
            ))}
          </div>
          <p className="text-xs">Les dates s&apos;ecrivent AAAA-MM-JJ. Les routes de comptabilite et de reporting acceptent :</p>
          <ul className="list-disc list-inside space-y-1 text-xs text-ink">
            {DATE_FILTER_ROWS.map((r) => (
              <li key={r.route}>
                <code className="font-mono">{r.route}</code> : <code className="font-mono">{r.params}</code>
              </li>
            ))}
          </ul>
          <CodeBlockTabs snippets={CODE_PAGINATION} title="Parcourir une liste complete" />
        </section>

        <section id="en-tetes" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">En-tetes HTTP renvoyes</h2>
          <RawCodeBlock
            label="En-tetes utiles"
            code={`X-Request-Id: req_8a9f31d...
X-RateLimit-Limit: 240
X-RateLimit-Remaining: 239
Idempotency-Replayed: true`}
          />
        </section>
      </div>
    );
  }

  if (pageId === "errors") {
    return (
      <div className="space-y-8 text-sm text-muted leading-relaxed">
        <section id="codes-http" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Codes HTTP courants</h2>
          <div className="space-y-2 md:hidden">
            {HTTP_STATUS_ROWS.map((row) => (
              <div key={row.code} className="rounded-lg border border-border bg-background-secondary p-3.5 text-xs space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-ink">{row.code}</span>
                  <span className="font-semibold text-ink">{row.label}</span>
                </div>
                <p className="text-muted">{row.desc}</p>
              </div>
            ))}
          </div>
          <div className="hidden md:block rounded-xl border border-border bg-background overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-background-secondary text-muted uppercase font-semibold">
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Signification</th>
                  <th className="px-4 py-3">Explication</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {HTTP_STATUS_ROWS.map((row) => (
                  <tr key={row.code}>
                    <td className="px-4 py-2.5 font-mono font-bold text-ink">{row.code}</td>
                    <td className="px-4 py-2.5 font-semibold text-ink">{row.label}</td>
                    <td className="px-4 py-2.5 text-muted">{row.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section id="codes-metier" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Codes d&apos;erreur metier &amp; solutions</h2>
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={tableFilter}
              onChange={(e) => setTableFilter(e.target.value)}
              placeholder="Filtrer un code (ex: MECEF, 422, EMAIL)..."
              className="w-full min-h-[44px] pl-9 pr-3 rounded-lg border border-border bg-background text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <div className="space-y-3">
            {filteredErrors.map((err) => (
              <div key={err.code} className="rounded-xl border border-border bg-background-secondary p-4 space-y-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-destructive/15 text-destructive-deep font-mono font-bold">
                    HTTP {err.status}
                  </span>
                  <code className="font-mono font-semibold text-ink break-all">{err.code}</code>
                </div>
                <p className="text-muted">Cause : {err.cause}</p>
                <p className="text-ink flex items-start gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-success-deep shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{err.fix}</span>
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  if (pageId === "sandbox") {
    return (
      <div className="space-y-8 text-sm text-muted leading-relaxed">
        <section id="fonctionnement" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Sandbox vs Production (Live)</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-2 text-xs">
              <span className="inline-block rounded bg-warning/15 px-2 py-0.5 font-semibold text-ink">
                Sandbox (clw_test_...)
              </span>
              <ul className="space-y-1.5 text-muted list-disc list-inside">
                <li>Ouvert gratuitement des l&apos;inscription, sans demande prealable.</li>
                <li>Aucun jeton DGI e-MECeF reel requis.</li>
                <li>Donnees isolees dans un dossier de test ; factures marquees SIMULATION.</li>
                <li>Jusqu&apos;a 500 factures simulees/jour par defaut, reinitialisable en 1 clic.</li>
              </ul>
            </div>
            <div className="rounded-xl border border-border bg-background-secondary p-5 space-y-2 text-xs">
              <span className="inline-block rounded bg-success/15 px-2 py-0.5 font-semibold text-success-deep">
                Production (clw_live_...)
              </span>
              <ul className="space-y-1.5 text-muted list-disc list-inside">
                <li>Emet de vraies factures certifiees DGI (Code MECeF officiel + QR).</li>
                <li>Forfait et volume mensuel definis par l&apos;equipe Ceilow lors de la validation.</li>
                <li>Essai gratuit unique de 7 jours par IFU a la premiere activation.</li>
                <li>Zéro coupure sur vos caisses en cas de depassement de volume.</li>
              </ul>
            </div>
          </div>
        </section>

        <section id="testeur-visuel" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Testeur visuel sans code</h2>
          <p>
            Dans <Link href="/parametres?tab=integrations" className="font-semibold text-ink underline">Parametres &gt; Integrations &gt; Testeur Sandbox</Link>, vous pouvez generer un ticket simule en 1 clic, inspecter le Code MECeF simule, copier la chaine QR brute ESC/POS et previsualiser les formats Ticket 80 mm, 58 mm et A4 sans aucun logiciel externe.
          </p>
        </section>

        <section id="passage-live" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Passer en Production (Live)</h2>
          <ol className="list-decimal list-inside space-y-1.5 text-xs text-ink">
            <li>Depuis Vue d&apos;ensemble d&apos;Integrations, cliquez sur Demander l&apos;acces Production.</li>
            <li>Une fois approuve, ajoutez votre etablissement (IFU a 13 chiffres + jeton DGI SyGMEF).</li>
            <li>Generez votre cle <code className="font-mono">clw_live_...</code> et remplacez <code className="font-mono">clw_test_...</code> dans votre ERP sans modifier votre code.</li>
          </ol>
        </section>
      </div>
    );
  }

  if (pageId === "webhooks") {
    return (
      <div className="space-y-8 text-sm text-muted leading-relaxed">
        <section id="role-webhooks" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">A quoi sert un webhook ?</h2>
          <p>
            Un webhook permet a Ceilow de prevenir automatiquement votre serveur des qu&apos;un evenement se produit (facture certifiee par la DGI, paiement recu, echec de certification), sans que votre application interroge Ceilow en boucle.
          </p>
          <p>
            Vous pouvez creer et gerer vos endpoints visuellement dans <strong className="text-ink">Parametres &gt; Integrations &gt; Logs &amp; Webhooks</strong> ou automatiquement par API.
          </p>
        </section>

        <section id="gestion-api" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Creer, tester et lister un endpoint</h2>
          <CodeBlockTabs snippets={CODE_WEBHOOK_MANAGE} title="Webhooks CRUD & Test" />
          <CalloutBox tone="warning" title="Secret HMAC affiche une seule fois">
            <p>
              Lors de la creation (<code className="font-mono text-ink">POST /api/v1/webhooks</code>), copiez et sauvegardez immediatement le champ <code className="font-mono text-ink">signing_secret</code> (<code className="font-mono text-ink">whsec_...</code>). Pour votre securite, il est chiffre en base et ne sera plus jamais reaffiche.
            </p>
          </CalloutBox>
        </section>

        <section id="evenements" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Evenements disponibles &amp; payload recu</h2>
          <div className="space-y-2.5">
            {WEBHOOK_EVENTS_DETAILS.map((ev) => (
              <div key={ev.event} className="rounded-xl border border-border bg-background-secondary p-4 text-xs space-y-1">
                <code className="font-mono font-bold text-ink">{ev.event}</code>
                <p className="text-ink">{ev.when}</p>
                <p className="text-muted">Usage : {ev.usage}</p>
              </div>
            ))}
          </div>
          <RawCodeBlock
            label="Enveloppe commune a tous les evenements"
            code={`{
  "id": "whdel_9f8a7b6c5d4e...",
  "event": "invoice.normalized",
  "environment": "live",
  "company_id": "cm4xcomp001...",
  "created_at": "2026-12-13T09:15:02.000Z",
  "data": { }
}`}
          />
          <p className="text-xs">
            Le champ <code className="font-mono text-ink">data</code> change selon l&apos;evenement. Choisissez un evenement pour voir le corps exact envoye a votre URL :
          </p>
          <WebhookPayloadTabs />
        </section>

        <section id="verification-hmac" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Verifier la signature HMAC-SHA256</h2>
          <p>
            Pour verifier que l&apos;appel provient bien de Ceilow et n&apos;a pas ete modifie en route, lisez l&apos;en-tete <code className="font-mono text-ink">X-Ceilow-Signature</code> (format <code className="font-mono text-ink">t=&lt;timestamp&gt;,v1=&lt;hmac_hex&gt;</code>) et calculez le HMAC-SHA256 sur la chaine <code className="font-mono text-ink">&lt;t&gt;.&lt;corps_brut_json&gt;</code>.
          </p>
          <CodeBlockTabs snippets={CODE_WEBHOOK_VERIFY} title="Verification HMAC" />
        </section>

        <section id="test-local-retry" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Tester en local (HTTPS) &amp; reprises automatiques</h2>
          <CalloutBox title="Pourquoi http://localhost est refuse ?">
            <p>
              Par protection anti-SSRF, Ceilow n&apos;accepte que des URL publiques en <code className="font-mono text-ink">https://</code> (les adresses locales <code className="font-mono text-ink">localhost</code>, <code className="font-mono text-ink">127.0.0.1</code> ou IP privees sont bloquees). Pour tester depuis votre ordinateur de developpement, utilisez un outil gratuit comme <code className="font-mono text-ink">webhook.site</code> ou exposez votre port local en HTTPS via <code className="font-mono text-ink">ngrok http 3000</code> / <code className="font-mono text-ink">cloudflared tunnel</code>.
            </p>
          </CalloutBox>
          <p className="text-xs">
            Repondez avec un code HTTP <code className="font-mono text-ink">2xx</code> en moins de <strong className="text-ink">10 secondes</strong>. Si votre serveur est indisponible, Ceilow reessaie automatiquement selon ce calendrier puis bascule en <code className="font-mono text-ink">dead_letter</code> (reessayable manuellement dans les logs) :
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {WEBHOOK_RETRY_SCHEDULE.map((r) => (
              <div key={r.attempt} className="rounded-lg border border-border bg-background-secondary p-3 space-y-0.5">
                <div className="flex items-center justify-between font-semibold text-ink">
                  <span>{r.attempt}</span>
                  <span className="font-mono text-[11px]">{r.delay}</span>
                </div>
                <p className="text-muted text-[11px]">{r.note}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  if (pageId === "invoices") {
    return (
      <div className="space-y-8 text-sm text-muted leading-relaxed">
        <section id="flux-creation" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Creer et certifier en 1 appel</h2>
          <p>
            Envoyez <code className="font-mono text-ink">POST /api/v1/invoices</code> avec <code className="font-mono text-ink">auto_normalize: true</code> pour creer la facture, la certifier aupres de la DGI e-MECeF et recuperer immediatement le Code MECeF, le QR brut et les liens PDF.
          </p>
          <CodeBlockTabs snippets={CODE_CREATE_INVOICE} title="POST /api/v1/invoices" />
        </section>

        <section id="champs-facture" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Tous les champs d&apos;une facture</h2>
          <p>
            Voici chaque champ de <code className="font-mono text-ink">POST /api/v1/invoices</code>. Seuls les champs marques obligatoires doivent etre envoyes, les autres ont une valeur par defaut. Pour le client, envoyez soit <code className="font-mono text-ink">client_id</code> (un tiers deja cree), soit un objet <code className="font-mono text-ink">client</code> dont l&apos;e-mail est obligatoire.
          </p>
          <InvoiceFieldTable />
        </section>

        <section id="calcul-montants" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Calcul HT, TVA et arrondis</h2>
          <ul className="list-disc list-inside space-y-1.5 text-xs text-ink">
            {AMOUNT_RULES.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </section>

        <section id="champs-caisse" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Nom de filiale et de caissier</h2>
          <p>
            Pour vos caisses de restaurant, pharmacie ou boutique, passez <code className="font-mono text-ink">branch_name</code> (ex : <code className="font-mono text-ink">&quot;Boutique Akpakpa&quot;</code>) et <code className="font-mono text-ink">operator_name</code> (ou son alias <code className="font-mono text-ink">cashier_name</code>). Le nom du caissier est transmis a la DGI (<code className="font-mono text-ink">operator.name</code>) et imprime sur les tickets 80 mm / 58 mm et A4.
          </p>
        </section>

        <section id="validation-reprise" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Valider un brouillon ou reprendre apres delai DGI</h2>
          <ul className="list-disc list-inside space-y-1.5 text-xs text-ink">
            <li><code className="font-mono">POST /api/v1/invoices/&#123;id&#125;/validate</code> : certifie un brouillon cree avec <code className="font-mono">auto_normalize: false</code>.</li>
            <li><code className="font-mono">POST /api/v1/invoices/&#123;id&#125;/retry-mecef</code> : reprend et finalise en toute securite une facture restee en attente (<code className="font-mono">submitted</code> / <code className="font-mono">unknown</code>) sans jamais creer de doublon DGI.</li>
            <li><code className="font-mono">GET /api/v1/invoices/&#123;id&#125;/mecef-logs</code> : consulte les echanges DGI (sans secrets).</li>
          </ul>
        </section>

        <section id="modifier-supprimer" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Modifier ou supprimer un brouillon</h2>
          <p>
            Tant qu&apos;une facture n&apos;est pas certifiee (creee avec <code className="font-mono text-ink">auto_normalize: false</code>), vous pouvez la corriger avec <code className="font-mono text-ink">PATCH</code> ou la supprimer avec <code className="font-mono text-ink">DELETE</code>. Une facture certifiee est definitive : l&apos;API repond <code className="font-mono text-ink">422 INVOICE_IMMUTABLE</code> et vous devez emettre un avoir.
          </p>
          <CodeBlockTabs snippets={CODE_INVOICE_EDIT} title="PATCH, DELETE et mecef-logs" />
        </section>
      </div>
    );
  }

  if (pageId === "print-share") {
    return (
      <div className="space-y-8 text-sm text-muted leading-relaxed">
        <section id="formats-disponibles" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Choisir le bon format ou canal</h2>
          <div className="space-y-2.5 lg:hidden">
            {PRINT_CAPABILITY_ROWS.map((r) => (
              <div key={r.need} className="rounded-xl border border-border bg-background-secondary p-4 space-y-2 text-xs">
                <p className="font-semibold text-ink">{r.need}</p>
                <code className="block font-mono text-[11px] text-ink bg-background border border-border rounded p-2 break-all">
                  {r.route}
                </code>
                <p className="text-muted">{r.detail}</p>
              </div>
            ))}
          </div>
          <div className="hidden lg:block rounded-xl border border-border bg-background overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-background-secondary text-muted uppercase font-semibold">
                  <th className="px-4 py-3">Besoin</th>
                  <th className="px-4 py-3">Route API</th>
                  <th className="px-4 py-3">Resultat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {PRINT_CAPABILITY_ROWS.map((r) => (
                  <tr key={r.need}>
                    <td className="px-4 py-3 font-semibold text-ink">{r.need}</td>
                    <td className="px-4 py-3 font-mono text-ink">{r.route}</td>
                    <td className="px-4 py-3 text-muted">{r.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section id="exemples-impression" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Telecharger PDF, QR brut, lien client &amp; e-mail</h2>
          <CodeBlockTabs snippets={CODE_PRINT_SHARE} title="PDF, QR ESC/POS & Share" />
        </section>

        <section id="imprimante-thermique" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Imprimante thermique et caisse Windows</h2>
          <ol className="list-decimal list-inside space-y-1.5 text-xs text-ink">
            {THERMAL_PRINT_STEPS.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <RawCodeBlock label="Node.js : commande QR ESC/POS" code={THERMAL_NODE_SNIPPET} />
          <RawCodeBlock label="Windows : Chrome sans fenetre d'impression" code={KIOSK_WINDOWS_SNIPPET} />
          <CalloutBox title="Quel mode choisir ?">
            <p>
              Le PDF ticket convient a presque toutes les caisses : il contient deja le QR de la DGI, la boutique et le caissier. Le mode ESC/POS pur sert aux developpeurs qui pilotent directement l&apos;imprimante et veulent une impression instantanee.
            </p>
          </CalloutBox>
        </section>

        <section id="liens-publics" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Cycle de vie des liens publics temporaires</h2>
          <p className="text-xs">
            Un lien genere via <code className="font-mono text-ink">POST /api/v1/invoices/&#123;id&#125;/public-link</code> est valable <strong className="text-ink">7 jours par defaut</strong> (configurable de 15 minutes a 30 jours via <code className="font-mono text-ink">expires_in_minutes</code>). Vous pouvez lister les liens avec <code className="font-mono text-ink">GET</code> et les revoquer immediatement avec <code className="font-mono text-ink">DELETE /public-link/&#123;linkId&#125;</code>.
          </p>
          <CodeBlockTabs snippets={CODE_PUBLIC_LINKS} title="Lister et revoquer un lien" />
        </section>
      </div>
    );
  }

  if (pageId === "payments-credits") {
    return (
      <div className="space-y-8 text-sm text-muted leading-relaxed">
        <section id="paiements" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Enregistrer un reglement client</h2>
          <p>
            Si la facture n&apos;a pas ete payee integralement au comptoir ou si votre client paie par Mobile Money en differe, enregistrez chaque encaissement avec <code className="font-mono text-ink">POST /api/v1/invoices/&#123;id&#125;/payments</code>. Ceilow met a jour le solde restant du et cree l&apos;ecriture de tresorerie.
          </p>
          <CodeBlockTabs snippets={CODE_PAYMENTS_CREDITS} title="Paiement & Avoir" />
        </section>

        <section id="devis" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Convertir un devis (proforma)</h2>
          <p className="text-xs">
            Creez d&apos;abord un devis (<code className="font-mono text-ink">type: &quot;quote&quot;</code>), puis appelez <code className="font-mono text-ink">POST /api/v1/invoices/&#123;quoteId&#125;/convert</code> pour le transformer en facture definitive certifiee DGI en un appel.
          </p>
        </section>

        <section id="avoirs" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Emettre une facture d&apos;avoir</h2>
          <CalloutBox tone="warning" title="Interdiction de modifier ou supprimer une facture DGI">
            <p>
              Une fois certifiee par la DGI, une facture devient immuable (<code className="font-mono text-ink">422 INVOICE_IMMUTABLE</code>). Pour corriger une erreur ou rembourser un retour article, creez un avoir (<code className="font-mono text-ink">type: &quot;credit_note&quot;</code>) avec <code className="font-mono text-ink">reference_invoice_id</code>. Son montant ne peut pas depasser le solde restant disponible.
            </p>
          </CalloutBox>
        </section>
      </div>
    );
  }

  if (pageId === "multi-entity") {
    return (
      <div className="space-y-8 text-sm text-muted leading-relaxed">
        <section id="architecture-profils" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Deux entreprises vs deux boutiques</h2>
          <p>
            Depuis <strong className="text-ink">Parametres &gt; Integrations &gt; Cles &amp; Etablissements</strong>, vous pouvez piloter plusieurs entites sous un meme compte Production :
          </p>
          <ul className="list-disc list-inside space-y-1.5 text-xs text-ink">
            <li><strong>Etablissements distincts (IFU differents)</strong> : chaque societe a son propre jeton SyGMEF, son propre essai/abonnement, et ses factures n&apos;entrent jamais dans votre comptabilite web principale (<code className="font-mono">is_web_accounting_synced = false</code>).</li>
            <li><strong>Filiales / boutiques (meme IFU)</strong> : reutilisation en 1 clic du jeton de l&apos;etablissement parent (ou du jeton web), affichage personnalise sur les tickets PDF, et rotation illimitee de cles sans cout supplementaire par filiale.</li>
          </ul>
        </section>

        <section id="jeton-api" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Configurer le jeton e-MECeF par API</h2>
          <p>
            Votre ERP peut enregistrer ou renouveler le jeton SyGMEF de l&apos;etablissement directement via <code className="font-mono text-ink">PUT /api/v1/company/mecef</code> (avec une cle possedant le scope <code className="font-mono text-ink">company:mecef_write</code>). Ceilow verifie aupres de la DGI que le jeton correspond bien a l&apos;IFU et que la machine virtuelle e-MCF est en statut <strong className="text-ink">Actif</strong> avant de l&apos;enregistrer.
          </p>
          <CalloutBox variant="info" title="Ou recuperer votre jeton SyGMEF officiel DGI ?">
            <ul className="list-disc list-inside space-y-1 text-xs">
              <li><strong>Production officielle</strong> : portail contribuable <code className="font-mono text-ink">https://sygmef.impots.bj</code> (mode par defaut <code className="font-mono text-ink">production</code>).</li>
              <li><strong>Test DGI (e-MCF test)</strong> : portail <code className="font-mono text-ink">https://developper.impots.bj/sygmef-test</code> (avec <code className="font-mono text-ink">mode: &quot;sandbox&quot;</code>).</li>
            </ul>
          </CalloutBox>
          <CodeBlockTabs snippets={CODE_MECEF_USAGE} title="e-MECeF & Quota" />
        </section>

        <section id="suivi-conso" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Consulter la consommation et le quota</h2>
          <p className="text-xs">
            Appelez <code className="font-mono text-ink">GET /api/v1/usage</code> pour obtenir le nombre de factures certifiees ce mois-ci sur l&apos;etablissement ou filiale de votre cle, le quota inclus, le surplus eventuel et l&apos;etat de facturation.
          </p>
        </section>
      </div>
    );
  }

  if (pageId === "references") {
    return (
      <div className="space-y-8 text-sm text-muted leading-relaxed">
        <section id="groupes-taxes" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Groupes de taxation DGI &amp; AIB</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-border bg-background-secondary p-4 space-y-2 text-xs">
              <p className="font-semibold text-ink">Groupes DGI (lines[].tax_group)</p>
              <div className="divide-y divide-border">
                {Object.entries(TAX_GROUP_LABELS).map(([code, label]) => (
                  <div key={code} className="py-2 flex items-center justify-between gap-2">
                    <code className="font-mono font-bold text-ink px-2 py-0.5 rounded bg-background border border-border">
                      {code}
                    </code>
                    <span className="text-muted text-right">{label}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-background-secondary p-4 space-y-2 text-xs">
              <p className="font-semibold text-ink">Retenue AIB (aib_rate)</p>
              <div className="divide-y divide-border">
                {Object.entries(AIB_RATE_LABELS).map(([code, label]) => (
                  <div key={code} className="py-2 flex items-center justify-between gap-2">
                    <code className="font-mono font-bold text-ink px-2 py-0.5 rounded bg-background border border-border">
                      {code}
                    </code>
                    <span className="text-muted text-right">{label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section id="moyens-paiement" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Moyens de paiement supportes</h2>
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={tableFilter}
              onChange={(e) => setTableFilter(e.target.value)}
              placeholder="Rechercher un moyen de paiement..."
              className="w-full min-h-[44px] pl-9 pr-3 rounded-lg border border-border bg-background text-xs text-ink focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <div className="rounded-xl border border-border bg-background divide-y divide-border text-xs">
            {filteredPayments.map((pm) => (
              <div key={pm.code} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <code className="font-mono font-semibold text-ink">{pm.code}</code>
                <div className="flex items-center gap-2 text-muted">
                  <span>{pm.label}</span>
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-background-secondary border border-border text-ink">
                    DGI: {pm.dgi}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section id="presets-scopes" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Profils de cles &amp; permissions</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {(Object.entries(API_V1_PRESETS) as Array<[string, string[]]>).map(([preset, scopes]) => (
              <div key={preset} className="rounded-xl border border-border bg-background-secondary p-4 space-y-1.5">
                <code className="font-mono font-bold text-ink">{preset}</code>
                <p className="text-muted leading-relaxed break-words">
                  {scopes.length} scopes : {scopes.join(", ")}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  if (pageId === "accounting") {
    return (
      <div className="space-y-8 text-sm text-muted leading-relaxed">
        <section id="tiers-plan" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Clients, fournisseurs et comptes</h2>
          <ul className="list-disc list-inside space-y-1.5 text-xs text-ink">
            <li><code className="font-mono">GET / POST /api/v1/third-parties</code> (et <code className="font-mono">/batch</code> jusqu&apos;a 100 tiers) : creez ou mettez a jour vos clients et fournisseurs par <code className="font-mono">external_ref</code>.</li>
            <li><code className="font-mono">GET /api/v1/third-parties/&#123;id&#125;/ledger</code> : consultez le grand livre auxiliaire d&apos;un tiers.</li>
            <li><code className="font-mono">GET / POST /api/v1/accounts</code> et <code className="font-mono">/accounts/&#123;code&#125;/balance</code> : lisez ou enrichissez le plan comptable SYSCOHADA (classes 1 a 8).</li>
          </ul>
        </section>

        <section id="imports-lot" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Imports par lot (100 maximum)</h2>
          <p className="text-xs">
            Pour migrer un fichier clients ou un plan comptable, envoyez un objet <code className="font-mono text-ink">{"{ \"items\": [...] }"}</code> avec 100 elements au plus. Decoupez les listes plus longues en plusieurs appels. La reponse donne un rapport ligne par ligne.
          </p>
          <CodeBlockTabs snippets={CODE_BATCH_IMPORT} title="Tiers et comptes en lot" />
        </section>

        <section id="ecritures" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Passer une ecriture en partie double</h2>
          <p>
            Les ventes, avoirs et paiements issus de <code className="font-mono text-ink">/invoices</code> generent automatiquement leurs ecritures comptables lorsque l&apos;IFU correspond au dossier web. Utilisez <code className="font-mono text-ink">POST /api/v1/accounting/entries</code> pour vos achats ou operations diverses : le total Debit doit simplement egaler le total Credit.
          </p>
          <CodeBlockTabs snippets={CODE_ACCOUNTING} title="POST /api/v1/accounting/entries" />
        </section>

        <section id="cycle-ecritures" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Valider ou extourner une ecriture</h2>
          <p className="text-xs">
            Une ecriture creee sans <code className="font-mono text-ink">auto_validate</code> reste en brouillon. La validation est irreversible. Pour corriger une ecriture validee, creez son extourne : Ceilow genere l&apos;ecriture inverse <code className="font-mono text-ink">EXT-reference</code> sur une periode ouverte (409 si elle existe deja).
          </p>
          <CodeBlockTabs snippets={CODE_ENTRY_LIFECYCLE} title="validate et reverse" />
        </section>

        <section id="etats-tva" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">TVA, Bilan &amp; Compte de resultat</h2>
          <ul className="list-disc list-inside space-y-1.5 text-xs text-ink">
            <li><code className="font-mono">GET /api/v1/vat/preview</code> : synthese TVA collectee, deductible et nette due.</li>
            <li><code className="font-mono">GET /api/v1/reporting/balance-sheet</code> : Bilan Actif/Passif SYSCOHADA en XOF entiers.</li>
            <li><code className="font-mono">GET /api/v1/reporting/profit-loss</code> : Compte de resultat produits et charges en XOF entiers.</li>
          </ul>
        </section>
      </div>
    );
  }

  if (pageId === "oauth") {
    return (
      <div className="space-y-8 text-sm text-muted leading-relaxed">
        <section id="flux-oauth" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Flux d&apos;autorisation OAuth 2.0 + PKCE</h2>
          <p>
            Si vous editez un logiciel SaaS utilise par de nombreuses entreprises, ne demandez pas a vos clients de copier-coller des cles API. Redirigez-les vers :
          </p>
          <RawCodeBlock
            label="URL de consentement OAuth 2.0"
            code={`https://ceilow.com/oauth/authorize?client_id=clw_app_...&redirect_uri=https://votre-saas.com/callback&response_type=code&scope=invoices:write+invoices:validate&code_challenge=...&code_challenge_method=S256&state=xyz`}
          />
          <p className="text-xs">
            Echangez ensuite le code recu contre un <code className="font-mono text-ink">access_token</code> et un <code className="font-mono text-ink">refresh_token</code> sur <code className="font-mono text-ink">POST /api/v1/oauth/token</code> (supporte JSON, <code className="font-mono text-ink">application/x-www-form-urlencoded</code> et <code className="font-mono text-ink">Authorization: Basic</code> selon RFC 6749).
          </p>
        </section>

        <section id="exemples-oauth" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Echanger, renouveler et rattacher (code)</h2>
          <p className="text-xs">
            Les appels ci-dessous se font depuis votre serveur. Le <code className="font-mono text-ink">client_secret</code> ne doit jamais apparaitre dans une application mobile ou un navigateur.
          </p>
          <CodeBlockTabs snippets={CODE_OAUTH_FLOW} title="OAuth 2.0 et partenaires" />
        </section>

        <section id="appel-delegue" className="space-y-3 scroll-mt-24">
          <h2 className="text-lg font-bold text-ink">Appeler l&apos;API au nom d&apos;un client</h2>
          <p className="text-xs">
            Passez le <code className="font-mono text-ink">Bearer</code> OAuth obtenu ainsi que l&apos;en-tete <code className="font-mono text-ink">X-Ceilow-Company-Id</code> identifiant l&apos;entreprise cliente cible. Les editeurs partenaires verifies peuvent egalement rattacher de nouvelles entreprises via <code className="font-mono text-ink">POST /api/v1/partner/companies</code>.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => onNavigate("webhooks")}
              className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-lg border border-border bg-background-secondary text-xs font-semibold text-ink hover:border-ink transition-colors cursor-pointer"
            >
              <span>Voir la configuration des Webhooks temps reel</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-sm text-muted leading-relaxed">
      <section id="explorateur" className="space-y-4 scroll-mt-24">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-ink">
            Explorateur des routes API ({pathItems.length} endpoints)
          </h2>
          <a
            href="/api/v1/openapi.json?download=1"
            download="ceilow-api-v1-openapi.json"
            className="min-h-[44px] px-3.5 inline-flex items-center gap-2 rounded-lg border border-border bg-background-secondary text-xs font-semibold text-ink hover:border-ink transition-colors"
          >
            <FileJson className="w-4 h-4" aria-hidden="true" />
            <span>Telecharger OpenAPI {openApiVersion}</span>
          </a>
        </div>
        <OpenApiExplorer items={pathItems} />
      </section>
    </div>
  );
}
