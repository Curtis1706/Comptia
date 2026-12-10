import Link from "next/link";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { buildOpenApiSpec } from "@/lib/openapi";
import { Code2, ShieldCheck, Webhook, Terminal, KeyRound, ArrowRight, FileJson } from "lucide-react";

const CODE_EXAMPLES = [
  {
    lang: "cURL",
    code: `curl -X POST https://ceilow.com/api/v1/invoices \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE_SANDBOX" \\
  -H "Idempotency-Key: 7c9e6679-7425-40de-944b-e07fc1f90ae7" \\
  -H "Content-Type: application/json" \\
  -d '{
    "type": "invoice",
    "external_ref": "POS-TICKET-0042",
    "client": {
      "name": "Boulangerie Kilimandjaro",
      "email": "compta@exemple.bj",
      "ifu": "3202612345678"
    },
    "issue_date": "2026-12-10",
    "due_date": "2026-12-10",
    "payment_method": "mobile_money_mtn",
    "auto_normalize": true,
    "lines": [
      { "description": "Assortiment boulangerie", "quantity": 2, "unit_price": 5000, "tax_group": "B" }
    ]
  }'`,
  },
  {
    lang: "Node.js / TypeScript",
    code: `const res = await fetch("https://ceilow.com/api/v1/invoices", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.CEILOW_API_KEY}\`,
    "Idempotency-Key": crypto.randomUUID(),
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    type: "invoice",
    client_id: "cli_...",
    issue_date: "2026-12-10",
    due_date: "2026-12-20",
    auto_normalize: true,
    lines: [{ description: "Prestation conseil", quantity: 1, unit_price: 100000, tax_group: "B" }],
  }),
});
const payload = await res.json();
// payload.data.mecef.dgi_code, payload.data.qrcode_url`,
  },
  {
    lang: "Python (Odoo / Django)",
    code: `import os, uuid, requests

resp = requests.post(
    "https://ceilow.com/api/v1/invoices",
    headers={
        "Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}",
        "Idempotency-Key": str(uuid.uuid4()),
    },
    json={
        "type": "invoice",
        "client_id": "cli_...",
        "issue_date": "2026-12-10",
        "due_date": "2026-12-20",
        "auto_normalize": True,
        "lines": [{"description": "Licence ERP", "quantity": 1, "unit_price": 150000, "tax_group": "B"}],
    },
    timeout=20,
)
print(resp.json()["data"]["mecef"]["dgi_code"])`,
  },
  {
    lang: "PHP (Laravel)",
    code: `$response = Http::withToken(config('services.ceilow.key'))
    ->withHeaders(['Idempotency-Key' => (string) Str::uuid()])
    ->post('https://ceilow.com/api/v1/invoices', [
        'type' => 'invoice',
        'client_id' => 'cli_...',
        'issue_date' => '2026-12-10',
        'due_date' => '2026-12-10',
        'auto_normalize' => true,
        'lines' => [
            ['description' => 'Vente comptoir', 'quantity' => 3, 'unit_price' => 2500, 'tax_group' => 'B']
        ],
    ]);`,
  },
];

export default function DevelopersPage() {
  const spec = buildOpenApiSpec("https://ceilow.com");
  const pathEntries = Object.entries(spec.paths);

  return (
    <div className="min-h-screen flex flex-col bg-background text-ink">
      <PublicHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="border-b border-border bg-background-secondary py-14 sm:py-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded border border-border bg-background text-xs font-semibold text-ink">
              <Code2 className="h-4 w-4 text-ink" aria-hidden="true" />
              <span>API Publique REST Ceilow v1 · OpenAPI {spec.openapi}</span>
            </div>

            <h1 className="font-display text-3xl sm:text-5xl font-bold text-ink tracking-tight max-w-3xl">
              Connectez votre caisse POS ou ERP a la facture normalisee e-MECeF et au SYSCOHADA
            </h1>

            <p className="text-sm sm:text-base text-muted max-w-2xl leading-relaxed">
              Une seule interface API pour emettre vos factures et avoirs certifies DGI Benin, generer le QR Code d&apos;impression thermique 80 mm, enregistrer les paiements Mobile Money et automatiser vos ecritures comptables.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <a
                href="/api/v1/openapi.json"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-5 inline-flex items-center gap-2 rounded bg-primary text-ink font-semibold text-sm hover:bg-primary/90 transition-colors"
              >
                <FileJson className="h-4 w-4" aria-hidden="true" />
                <span>Telecharger OpenAPI 3.1 (JSON)</span>
              </a>
              <Link
                href="/parametres?tab=integrations"
                className="min-h-[44px] px-5 inline-flex items-center gap-2 rounded border border-border bg-background text-ink font-semibold text-sm hover:bg-background-secondary transition-colors"
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>Generer une cle Sandbox</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        {/* Demarrer en 5 minutes */}
        <section className="py-12 sm:py-16 border-b border-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="space-y-2">
              <h2 className="font-display text-2xl font-bold text-ink">
                Demarrer en 5 minutes (Pilote Caisse &amp; ERP)
              </h2>
              <p className="text-sm text-muted">
                Toutes les requetes avec cle <code className="font-mono text-ink">clw_test_...</code> ciblent un environnement Sandbox isole sans ecrire dans la comptabilite reelle.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded border border-border bg-background p-5 space-y-2">
                <span className="text-xs font-mono font-semibold text-muted">ETAPE 1</span>
                <h3 className="text-base font-semibold text-ink">Authentification &amp; Idempotence</h3>
                <p className="text-xs text-muted leading-relaxed">
                  Passez <code className="font-mono text-ink">Authorization: Bearer clw_test_...</code> et un en-tete unique <code className="font-mono text-ink">Idempotency-Key</code> sur chaque creation ou encaissement.
                </p>
              </div>
              <div className="rounded border border-border bg-background p-5 space-y-2">
                <span className="text-xs font-mono font-semibold text-muted">ETAPE 2</span>
                <h3 className="text-base font-semibold text-ink">Facturation e-MECeF</h3>
                <p className="text-xs text-muted leading-relaxed">
                  Appelez <code className="font-mono text-ink">POST /api/v1/invoices</code> avec <code className="font-mono text-ink">auto_normalize: true</code>. Reponse synchrone sous 15s (HTTP 201) ou repli asynchrone (HTTP 202 + <code className="font-mono text-ink">polling_url</code>).
                </p>
              </div>
              <div className="rounded border border-border bg-background p-5 space-y-2">
                <span className="text-xs font-mono font-semibold text-muted">ETAPE 3</span>
                <h3 className="text-base font-semibold text-ink">Ticket 80 mm &amp; PDF</h3>
                <p className="text-xs text-muted leading-relaxed">
                  Recuperez <code className="font-mono text-ink">/qrcode</code> pour votre imprimante thermique POS ou <code className="font-mono text-ink">/pdf</code> pour telecharger la facture certifiee et archivée.
                </p>
              </div>
            </div>

            {/* Exemples multi-langages */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {CODE_EXAMPLES.map((ex) => (
                <div key={ex.lang} className="rounded border border-border bg-background overflow-hidden">
                  <div className="px-4 py-2.5 bg-background-secondary border-b border-border flex items-center justify-between">
                    <span className="text-xs font-semibold text-ink flex items-center gap-2">
                      <Terminal className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                      {ex.lang}
                    </span>
                    <span className="text-[11px] font-mono text-muted">Sandbox / Live</span>
                  </div>
                  <pre className="p-4 text-[11.5px] font-mono text-ink overflow-x-auto leading-relaxed">
                    {ex.code}
                  </pre>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Securite Webhooks & Codes Erreur */}
        <section className="py-12 sm:py-16 border-b border-border bg-background-secondary">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded border border-border bg-background p-6 space-y-3">
              <div className="flex items-center gap-2 text-ink font-semibold text-base">
                <Webhook className="h-4 w-4" aria-hidden="true" />
                <h3>Verification HMAC-SHA256 des Webhooks</h3>
              </div>
              <p className="text-xs text-muted leading-relaxed">
                Chaque webhook inclut <code className="font-mono text-ink">X-Ceilow-Signature: t=&lt;unix&gt;,v1=&lt;hmac&gt;</code>. Rejetez tout ecart superieur a 300 secondes et comparez en temps constant <code className="font-mono text-ink">HMAC_SHA256(secret, &quot;$&#123;t&#125;.$&#123;rawBody&#125;&quot;)</code>.
              </p>
              <pre className="rounded border border-border bg-background-secondary p-3 text-[11px] font-mono text-ink overflow-x-auto">
{`const [tPart, v1Part] = header.split(",");
const ts = tPart.replace("t=", "");
const expected = crypto
  .createHmac("sha256", webhookSecret)
  .update(\`\${ts}.\${rawBody}\`)
  .digest("hex");
crypto.timingSafeEqual(Buffer.from(v1Part.replace("v1=", "")), Buffer.from(expected));`}
              </pre>
            </div>

            <div className="rounded border border-border bg-background p-6 space-y-3">
              <div className="flex items-center gap-2 text-ink font-semibold text-base">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <h3>Codes d&apos;erreur &amp; Reseau DGI e-MECeF</h3>
              </div>
              <ul className="space-y-2 text-xs text-muted">
                <li>
                  <code className="font-mono font-semibold text-ink">409 IDEMPOTENCY_IN_PROGRESS</code> : Requete concurrente encore en traitement (en-tete <code className="font-mono">Retry-After: 2</code>).
                </li>
                <li>
                  <code className="font-mono font-semibold text-ink">422 CREDIT_NOTE_EXCEEDS_ORIGINAL</code> : Le cumul des avoirs depasse le TTC de la facture d&apos;origine.
                </li>
                <li>
                  <code className="font-mono font-semibold text-ink">422 FISCAL_PERIOD_CLOSED</code> : Date d&apos;ecriture dans une periode comptable cloturee.
                </li>
                <li>
                  <code className="font-mono font-semibold text-ink">422 INVOICE_IMMUTABLE</code> : Mutation tentee sur une facture deja soumise ou certifiee DGI.
                </li>
                <li>
                  <code className="font-mono font-semibold text-ink">429 SANDBOX_DAILY_QUOTA_EXCEEDED</code> : Plafond Sandbox de 500 factures/jour atteint.
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Reference dynamique des Endpoints */}
        <section className="py-12 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div>
              <h2 className="font-display text-2xl font-bold text-ink">
                Reference des Endpoints ({pathEntries.length} routes)
              </h2>
              <p className="text-sm text-muted mt-1">
                Extrait directement du schema OpenAPI 3.1 serveur.
              </p>
            </div>

            <div className="rounded border border-border bg-background divide-y divide-border">
              {pathEntries.map(([routePath, methods]) => (
                <div key={routePath} className="p-4 flex flex-col gap-2">
                  <code className="font-mono text-xs sm:text-sm font-semibold text-ink break-all">
                    {routePath}
                  </code>
                  <div className="flex flex-col gap-1.5">
                    {Object.entries(methods as Record<string, any>).map(([method, op]) => (
                      <div key={method} className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="px-2 py-0.5 rounded bg-background-secondary border border-border font-mono font-semibold uppercase text-ink">
                          {method}
                        </span>
                        <span className="text-muted">{op.summary}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
