"use client";

import React, { useState, useMemo } from "react";
import { Check, Copy, Search, Terminal } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type LangKey = "curl" | "node" | "python" | "php";
type ScenarioKey =
  | "invoice"
  | "ticket_share"
  | "payment"
  | "credit_note"
  | "mecef_usage"
  | "accounting"
  | "response";

interface ScenarioCode {
  label: string;
  subtitle: string;
  snippets: Record<LangKey, string>;
}

const SCENARIOS: Record<ScenarioKey, ScenarioCode> = {
  invoice: {
    label: "1. Facture + DGI",
    subtitle:
      "Cree une facture client (en mode HT par defaut ou en mode TTC exact via price_mode='tax_inclusive' / unit_price_ttc, email client optionnel) et la certifie aupres de la DGI e-MECeF. Aucun e-mail n'est envoye automatiquement au client.",
    snippets: {
      curl: `curl -X POST https://ceilow.com/api/v1/invoices \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  -H "Idempotency-Key: 7c9e6679-7425-40de-944b-e07fc1f90ae7" \\
  -H "Content-Type: application/json" \\
  -d '{
    "type": "invoice",
    "price_mode": "tax_inclusive",
    "external_ref": "POS-TICKET-0042",
    "branch_name": "Boutique Akpakpa",
    "operator_name": "Caissier Mireille",
    "client": {
      "name": "Client Comptoir",
      "phone": "+2290197112233"
    },
    "issue_date": "2026-12-10",
    "due_date": "2026-12-10",
    "payment_method": "mobile_money_mtn",
    "aib_rate": "none",
    "auto_normalize": true,
    "lines": [
      {
        "description": "Frais de livraison (prix TTC fixe)",
        "quantity": 1,
        "unit_price": 1000,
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
    price_mode: "tax_inclusive", // 1 000 F TTC -> 847 F HT + 153 F TVA = 1 000 F TTC exact
    external_ref: "POS-TICKET-0042",
    branch_name: "Boutique Akpakpa",
    operator_name: "Caissier Mireille",
    client: {
      name: "Client Comptoir",
      phone: "+2290197112233", // email optionnel
    },
    issue_date: "2026-12-10",
    due_date: "2026-12-10",
    payment_method: "mobile_money_mtn",
    auto_normalize: true,
    lines: [
      { description: "Frais de livraison", quantity: 1, unit_price: 1000, tax_group: "B" },
    ],
  }),
});

const payload = await res.json();
// Si HTTP 201: payload.data.mecef.dgi_code et payload.data.qrcode_url sont prets.
// Si HTTP 202: interrogez payload.data.polling_url toutes les 2 secondes.`,
      python: `import os, uuid, requests

resp = requests.post(
    "https://ceilow.com/api/v1/invoices",
    headers={
        "Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}",
        "Idempotency-Key": str(uuid.uuid4()),
    },
    json={
        "type": "invoice",
        "price_mode": "tax_inclusive",
        "external_ref": "POS-TICKET-0042",
        "branch_name": "Boutique Akpakpa",
        "operator_name": "Caissier Mireille",
        "client": {
            "name": "Client Comptoir",
            "phone": "+2290197112233",
        },
        "issue_date": "2026-12-10",
        "due_date": "2026-12-10",
        "payment_method": "mobile_money_mtn",
        "auto_normalize": True,
        "lines": [
            {"description": "Frais de livraison", "quantity": 1, "unit_price": 1000, "tax_group": "B"}
        ],
    },
    timeout=20,
)
data = resp.json()["data"]
print(data["mecef"]["dgi_code"], data["qrcode_url"])`,
      php: `$response = Http::withToken(config('services.ceilow.key'))
    ->withHeaders(['Idempotency-Key' => (string) Str::uuid()])
    ->post('https://ceilow.com/api/v1/invoices', [
        'type' => 'invoice',
        'price_mode' => 'tax_inclusive',
        'external_ref' => 'POS-TICKET-0042',
        'branch_name' => 'Boutique Akpakpa',
        'operator_name' => 'Caissier Mireille',
        'client' => [
            'name' => 'Client Comptoir',
            'phone' => '+2290197112233',
        ],
        'issue_date' => '2026-12-10',
        'due_date' => '2026-12-10',
        'payment_method' => 'mobile_money_mtn',
        'auto_normalize' => true,
        'lines' => [
            ['description' => 'Frais de livraison', 'quantity' => 1, 'unit_price' => 1000, 'tax_group' => 'B'],
        ],
    ]);`,
    },
  },
  ticket_share: {
    label: "2. Ticket, QR & Partage",
    subtitle:
      "Recupere le PDF 80 mm / 58 mm ou A4, la chaine QR brute ESC/POS pour imprimante thermique, un lien public temporaire (7 j) ou envoie le PDF par e-mail.",
    snippets: {
      curl: `# A) Chaine QR brute pour imprimante thermique ESC/POS
curl -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  "https://ceilow.com/api/v1/invoices/INV_ID/qrcode?format=raw"

# B) Telecharger le ticket 80 mm (ou ticket58 / a4)
curl -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  -o ticket.pdf "https://ceilow.com/api/v1/invoices/INV_ID/pdf?format=ticket"

# C) Generer un lien web public temporaire (7 jours par defaut, revocable)
curl -X POST https://ceilow.com/api/v1/invoices/INV_ID/public-link \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  -H "Content-Type: application/json" \\
  -d '{ "format": "ticket", "expires_in_minutes": 10080 }'

# D) Envoyer la facture PDF par e-mail au client
curl -X POST https://ceilow.com/api/v1/invoices/INV_ID/send-email \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  -H "Content-Type: application/json" \\
  -d '{ "format": "a4", "subject": "Votre facture certifiee" }'`,
      node: `// 1. Chaine QR brute pour imprimante thermique (text/plain)
const qrRaw = await fetch(
  "https://ceilow.com/api/v1/invoices/INV_ID/qrcode?format=raw",
  { headers: { Authorization: \`Bearer \${process.env.CEILOW_API_KEY}\` } }
).then((r) => r.text());

// 2. Creer un lien client public temporaire (sans login requis)
const linkRes = await fetch(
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
// -> linkRes.data.url et linkRes.data.pdf_url`,
      python: `# 1. Chaine QR brute ESC/POS
qr_raw = requests.get(
    "https://ceilow.com/api/v1/invoices/INV_ID/qrcode",
    params={"format": "raw"},
    headers={"Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}"},
    timeout=15,
).text

# 2. Envoi direct de la facture PDF par e-mail
mail_resp = requests.post(
    "https://ceilow.com/api/v1/invoices/INV_ID/send-email",
    headers={"Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}"},
    json={"format": "ticket", "to": "client@exemple.bj"},
    timeout=20,
).json()`,
      php: `// 1. Chaine QR brute pour caisse thermique
$qrRaw = Http::withToken(config('services.ceilow.key'))
    ->get('https://ceilow.com/api/v1/invoices/INV_ID/qrcode', ['format' => 'raw'])
    ->body();

// 2. Lien web temporaire partageable par SMS ou WhatsApp
$link = Http::withToken(config('services.ceilow.key'))
    ->post('https://ceilow.com/api/v1/invoices/INV_ID/public-link', [
        'format' => 'ticket',
        'expires_in_minutes' => 10080,
    ])->json('data.url');`,
    },
  },
  payment: {
    label: "3. Paiement MoMo / Cash",
    subtitle:
      "Enregistre un encaissement partiel ou total en FCFA (montant entier). Met a jour le solde client et genere l'ecriture de tresorerie SYSCOHADA.",
    snippets: {
      curl: `curl -X POST https://ceilow.com/api/v1/invoices/INV_ID/payments \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  -H "Idempotency-Key: 9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d" \\
  -H "Content-Type: application/json" \\
  -d '{
    "external_ref": "MOMO-TX-88412",
    "amount": 11800,
    "payment_date": "2026-12-10",
    "payment_method": "mobile_money_mtn",
    "reference": "TXN-MTN-88412"
  }'`,
      node: `const res = await fetch("https://ceilow.com/api/v1/invoices/INV_ID/payments", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.CEILOW_API_KEY}\`,
    "Idempotency-Key": crypto.randomUUID(),
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    external_ref: "MOMO-TX-88412",
    amount: 11800,
    payment_date: "2026-12-10",
    payment_method: "mobile_money_mtn",
    reference: "TXN-MTN-88412",
  }),
});`,
      python: `resp = requests.post(
    "https://ceilow.com/api/v1/invoices/INV_ID/payments",
    headers={
        "Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}",
        "Idempotency-Key": str(uuid.uuid4()),
    },
    json={
        "external_ref": "MOMO-TX-88412",
        "amount": 11800,
        "payment_date": "2026-12-10",
        "payment_method": "mobile_money_mtn",
        "reference": "TXN-MTN-88412",
    },
    timeout=15,
)`,
      php: `$response = Http::withToken(config('services.ceilow.key'))
    ->withHeaders(['Idempotency-Key' => (string) Str::uuid()])
    ->post('https://ceilow.com/api/v1/invoices/INV_ID/payments', [
        'external_ref' => 'MOMO-TX-88412',
        'amount' => 11800,
        'payment_date' => '2026-12-10',
        'payment_method' => 'mobile_money_mtn',
        'reference' => 'TXN-MTN-88412',
    ]);`,
    },
  },
  credit_note: {
    label: "4. Avoir (Annulation)",
    subtitle:
      "Au Benin, une facture certifiee ne peut jamais etre supprimee ni modifiee. Pour annuler ou rembourser, emettez une facture d'avoir liee a la facture d'origine.",
    snippets: {
      curl: `curl -X POST https://ceilow.com/api/v1/invoices \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  -H "Idempotency-Key: 3f2504e0-4f89-11d3-9a0c-0305e82c3301" \\
  -H "Content-Type: application/json" \\
  -d '{
    "type": "credit_note",
    "reference_invoice_id": "ID_FACTURE_ORIGINE",
    "client_id": "ID_CLIENT",
    "issue_date": "2026-12-10",
    "due_date": "2026-12-10",
    "auto_normalize": true,
    "notes": "Annulation erreur saisie article",
    "lines": [
      {
        "description": "Retour assortiment boulangerie",
        "quantity": 1,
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
    type: "credit_note",
    reference_invoice_id: "ID_FACTURE_ORIGINE",
    client_id: "ID_CLIENT",
    issue_date: "2026-12-10",
    due_date: "2026-12-10",
    auto_normalize: true,
    notes: "Annulation erreur saisie article",
    lines: [
      { description: "Retour assortiment boulangerie", quantity: 1, unit_price: 5000, tax_group: "B" },
    ],
  }),
});`,
      python: `resp = requests.post(
    "https://ceilow.com/api/v1/invoices",
    headers={
        "Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}",
        "Idempotency-Key": str(uuid.uuid4()),
    },
    json={
        "type": "credit_note",
        "reference_invoice_id": "ID_FACTURE_ORIGINE",
        "client_id": "ID_CLIENT",
        "issue_date": "2026-12-10",
        "due_date": "2026-12-10",
        "auto_normalize": True,
        "lines": [
            {"description": "Retour assortiment boulangerie", "quantity": 1, "unit_price": 5000, "tax_group": "B"}
        ],
    },
    timeout=20,
)`,
      php: `$response = Http::withToken(config('services.ceilow.key'))
    ->withHeaders(['Idempotency-Key' => (string) Str::uuid()])
    ->post('https://ceilow.com/api/v1/invoices', [
        'type' => 'credit_note',
        'reference_invoice_id' => 'ID_FACTURE_ORIGINE',
        'client_id' => 'ID_CLIENT',
        'issue_date' => '2026-12-10',
        'due_date' => '2026-12-10',
        'auto_normalize' => true,
        'lines' => [
            ['description' => 'Retour assortiment boulangerie', 'quantity' => 1, 'unit_price' => 5000, 'tax_group' => 'B'],
        ],
    ]);`,
    },
  },
  mecef_usage: {
    label: "5. Jeton e-MECeF & Quota",
    subtitle:
      "Configure ou renouvelle par API le jeton SyGMEF d'un etablissement (avec verification stricte d'IFU) et consulte le quota mensuel de la filiale.",
    snippets: {
      curl: `# 1. Mettre a jour le jeton e-MECeF de l'etablissement (scope company:mecef_write)
curl -X PUT https://ceilow.com/api/v1/company/mecef \\
  -H "Authorization: Bearer clw_live_VOTRE_CLE" \\
  -H "Content-Type: application/json" \\
  -d '{ "token": "VOTRE_JETON_SYGMEF_DGI", "mode": "production" }'

# 2. Consulter la consommation mensuelle et le statut de facturation
curl -H "Authorization: Bearer clw_live_VOTRE_CLE" \\
  https://ceilow.com/api/v1/usage`,
      node: `// 1. Enregistrer le jeton SyGMEF de la filiale (verifie que l'IFU correspond)
const mecefRes = await fetch("https://ceilow.com/api/v1/company/mecef", {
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

// 2. Lire le quota et le surplus estime du mois
const usage = await fetch("https://ceilow.com/api/v1/usage", {
  headers: { Authorization: \`Bearer \${process.env.CEILOW_API_KEY}\` },
}).then((r) => r.json());`,
      python: `# Enregistrer un jeton SyGMEF + verifier la concordance IFU
res = requests.put(
    "https://ceilow.com/api/v1/company/mecef",
    headers={"Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}"},
    json={"token": os.environ["DGI_SYGMEF_TOKEN"], "mode": "production"},
    timeout=20,
).json()

# Suivre la consommation du mois en cours
usage = requests.get(
    "https://ceilow.com/api/v1/usage",
    headers={"Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}"},
    timeout=15,
).json()`,
      php: `$usage = Http::withToken(config('services.ceilow.key'))
    ->get('https://ceilow.com/api/v1/usage')
    ->json('data');`,
    },
  },
  accounting: {
    label: "6. Ecriture SYSCOHADA",
    subtitle:
      "Pour envoyer manuellement une charge ou operation diverse depuis votre ERP. Regle d'or : total des debits strictement egal au total des credits.",
    snippets: {
      curl: `curl -X POST https://ceilow.com/api/v1/accounting/entries \\
  -H "Authorization: Bearer clw_test_VOTRE_CLE" \\
  -H "Idempotency-Key: 110e8400-e29b-41d4-a716-446655440000" \\
  -H "Content-Type: application/json" \\
  -d '{
    "date": "2026-12-10",
    "journal": "purchases",
    "description": "Achat fournitures bureau SBEE",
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
    date: "2026-12-10",
    journal: "purchases",
    description: "Achat fournitures bureau",
    auto_validate: true,
    lines: [
      { account_code: "6055", debit: 50000, credit: 0, description: "Fournitures HT" },
      { account_code: "4452", debit: 9000, credit: 0, description: "TVA recuperable 18%" },
      { account_code: "4011", debit: 0, credit: 59000, description: "Dette fournisseur" },
    ],
  }),
});`,
      python: `resp = requests.post(
    "https://ceilow.com/api/v1/accounting/entries",
    headers={
        "Authorization": f"Bearer {os.environ['CEILOW_API_KEY']}",
        "Idempotency-Key": str(uuid.uuid4()),
    },
    json={
        "date": "2026-12-10",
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
      php: `$response = Http::withToken(config('services.ceilow.key'))
    ->withHeaders(['Idempotency-Key' => (string) Str::uuid()])
    ->post('https://ceilow.com/api/v1/accounting/entries', [
        'date' => '2026-12-10',
        'journal' => 'purchases',
        'description' => 'Achat fournitures bureau',
        'auto_validate' => true,
        'lines' => [
            ['account_code' => '6055', 'debit' => 50000, 'credit' => 0],
            ['account_code' => '4452', 'debit' => 9000, 'credit' => 0],
            ['account_code' => '4011', 'debit' => 0, 'credit' => 59000],
        ],
    ]);`,
    },
  },
  response: {
    label: "7. Reponse JSON & En-tetes",
    subtitle:
      "Toutes les reponses suivent toujours la meme enveloppe { success, data, error, request_id }. Voici ce que retourne une facture certifiee DGI.",
    snippets: {
      curl: `{
  "success": true,
  "data": {
    "id": "cm4x9a1b20001...",
    "reference": "FAC-2026-00042",
    "fiscal_profile_id": "cm4xprof0001...",
    "branch_name": "Boutique Akpakpa",
    "operator_name": "Caissier Mireille",
    "type": "invoice",
    "status": "sent",
    "subtotal_ht": 847,
    "vat_amount": 153,
    "total_ttc": 1000,
    "issuer": {
      "name": "Boulangerie Kilimandjaro",
      "branch_name": "Boutique Akpakpa",
      "ifu": "3201111111111"
    },
    "mecef": {
      "state": "confirmed",
      "dgi_code": "SIM1-ABCD-EFGH-1234-5678-WXYZ",
      "nim": "TS01000001",
      "counters": "42/42 FV",
      "datetime": "2026-12-10T10:30:00.000Z",
      "qr_code_raw": "F;TS01000001;SIM1ABCDEFGH12345678WXYZ;3201111111111;20261210103000",
      "verification_url": "https://developper.impots.bj/sygmef-test/Verification/..."
    },
    "pdf_url": "https://ceilow.com/api/v1/invoices/cm4x9a1b20001.../pdf",
    "ticket_pdf_url": "https://ceilow.com/api/v1/invoices/cm4x9a1b20001.../pdf?format=ticket",
    "ticket_58mm_pdf_url": "https://ceilow.com/api/v1/invoices/cm4x9a1b20001.../pdf?format=ticket58",
    "qrcode_url": "https://ceilow.com/api/v1/invoices/cm4x9a1b20001.../qrcode",
    "qrcode_raw_url": "https://ceilow.com/api/v1/invoices/cm4x9a1b20001.../qrcode?format=raw"
  },
  "error": null,
  "request_id": "req_8a9f..."
}`,
      node: `// En cas de succes: payload.success === true
// En cas d'erreur de validation (HTTP 422):
{
  "success": false,
  "data": null,
  "error": "L'IFU doit contenir exactement 13 chiffres",
  "error_code": "VALIDATION_ERROR",
  "request_id": "req_7c2e...",
  "errors": [
    { "field": "client.ifu", "message": "L'IFU doit contenir exactement 13 chiffres" }
  ]
}`,
      python: `# HTTP 202 Accepted (si la DGI repond apres 15 secondes):
{
  "success": true,
  "data": {
    "id": "cm4x9a1b20001...",
    "mecef": { "state": "submitted" },
    "polling_url": "https://ceilow.com/api/v1/invoices/cm4x9a1b20001..."
  },
  "error": null,
  "request_id": "req_3f11..."
}`,
      php: `// En-tetes HTTP utiles renvoyes par chaque endpoint:
// X-Request-Id: req_8a9f...       (a joindre au support si besoin)
// X-RateLimit-Limit: 120          (ou 240 en Live)
// X-RateLimit-Remaining: 118
// Idempotency-Replayed: true      (si requete rejouee avec meme Idempotency-Key)`,
    },
  },
};

const LANG_LABELS: { key: LangKey; label: string }[] = [
  { key: "curl", label: "cURL" },
  { key: "node", label: "Node.js / TS" },
  { key: "python", label: "Python" },
  { key: "php", label: "PHP" },
];

export interface OpenApiPathItem {
  path: string;
  operations: Array<{
    method: string;
    summary: string;
    tags: string[];
    hasIdempotency: boolean;
  }>;
}

function CopyButton({ text, label = "Copier" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard?.writeText(text);
    setCopied(true);
    toast.success("Copie dans le presse-papiers.");
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded border border-border bg-background text-xs font-medium text-ink hover:bg-background-secondary transition-colors cursor-pointer"
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-ink" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
      )}
      <span>{copied ? "Copie" : label}</span>
    </button>
  );
}

export function BaseUrlCopyBox() {
  return (
    <div className="inline-flex flex-wrap items-center gap-2 rounded border border-border bg-background px-3 py-2">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
        URL de base
      </span>
      <code className="font-mono text-xs sm:text-sm font-semibold text-ink">
        https://ceilow.com/api/v1
      </code>
      <CopyButton text="https://ceilow.com/api/v1" />
    </div>
  );
}

export function ScenarioCodeExplorer() {
  const [scenario, setScenario] = useState<ScenarioKey>("invoice");
  const [lang, setLang] = useState<LangKey>("curl");

  const activeScenario = SCENARIOS[scenario];
  const currentCode = activeScenario.snippets[lang];

  return (
    <div className="rounded border border-border bg-background overflow-hidden">
      {/* Onglets scenarios */}
      <div className="border-b border-border bg-background-secondary p-2 flex flex-wrap gap-1.5">
        {(Object.keys(SCENARIOS) as ScenarioKey[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setScenario(key)}
            className={cn(
              "min-h-[44px] px-3 rounded text-xs font-semibold transition-colors cursor-pointer",
              scenario === key
                ? "bg-primary text-ink"
                : "bg-background text-muted hover:text-ink border border-border"
            )}
          >
            {SCENARIOS[key].label}
          </button>
        ))}
      </div>

      {/* Explication metier simple du scenario */}
      <div className="px-4 py-3 border-b border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-background">
        <p className="text-xs text-muted leading-relaxed max-w-2xl">
          {activeScenario.subtitle}
        </p>
        <div className="flex items-center gap-1 shrink-0 flex-wrap">
          {LANG_LABELS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setLang(item.key)}
              className={cn(
                "min-h-[44px] px-3 rounded text-xs font-medium transition-colors cursor-pointer",
                lang === item.key
                  ? "bg-primary/20 text-ink font-semibold"
                  : "text-muted hover:text-ink"
              )}
            >
              {item.label}
            </button>
          ))}
          <CopyButton text={currentCode} />
        </div>
      </div>

      {/* Bloc code */}
      <div className="p-4 bg-background-secondary/40 overflow-x-auto">
        <div className="flex items-center gap-2 text-[11px] font-mono text-muted mb-2">
          <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{LANG_LABELS.find((l) => l.key === lang)?.label}</span>
        </div>
        <pre className="text-xs font-mono text-ink leading-relaxed whitespace-pre">
          {currentCode}
        </pre>
      </div>
    </div>
  );
}

export function WebhookVerifierSnippet() {
  const code = `import crypto from "node:crypto";

// Dans votre route POST webhook (corps brut non modifie = rawBody)
export function verifierSignatureCeilow(rawBody: string, header: string, secret: string): boolean {
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=")));
  const timestamp = Number(parts.t);
  const signature = parts.v1 || "";

  // 1. Rejeter les requetes vieilles de plus de 5 minutes (anti-replay)
  if (!timestamp || Math.abs(Math.floor(Date.now() / 1000) - timestamp) > 300) {
    return false;
  }

  // 2. Recalculer HMAC-SHA256 sur "<timestamp>.<rawBody>"
  const expected = crypto
    .createHmac("sha256", secret)
    .update(\`\${timestamp}.\${rawBody}\`, "utf8")
    .digest("hex");

  // 3. Comparaison en temps constant
  const a = Buffer.from(signature, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}`;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-ink">Exemple Node.js (verifie)</span>
        <CopyButton text={code} />
      </div>
      <pre className="rounded border border-border bg-background-secondary p-3.5 text-[11.5px] font-mono text-ink overflow-x-auto leading-relaxed">
        {code}
      </pre>
    </div>
  );
}

export function OpenApiExplorer({ items }: { items: OpenApiPathItem[] }) {
  const [search, setSearch] = useState("");
  const [selectedTag, setSelectedTag] = useState("ALL");

  const allTags = useMemo(() => {
    const set = new Set<string>();
    items.forEach((it) => it.operations.forEach((op) => op.tags.forEach((t) => set.add(t))));
    return Array.from(set);
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      const matchesTag =
        selectedTag === "ALL" ||
        item.operations.some((op) => op.tags.includes(selectedTag));
      const matchesQuery =
        !q ||
        item.path.toLowerCase().includes(q) ||
        item.operations.some(
          (op) =>
            op.summary.toLowerCase().includes(q) ||
            op.method.toLowerCase().includes(q)
        );
      return matchesTag && matchesQuery;
    });
  }, [items, search, selectedTag]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
        <div className="relative w-full md:max-w-sm">
          <Search className="h-4 w-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrer une route (ex: invoices, pdf, webhook)..."
            aria-label="Filtrer les routes API"
            className="w-full min-h-[44px] pl-9 pr-3 rounded border border-border bg-background text-xs text-ink placeholder:text-muted focus:outline-none focus:border-ink"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedTag("ALL")}
            className={cn(
              "min-h-[44px] px-3 rounded text-xs font-medium transition-colors cursor-pointer",
              selectedTag === "ALL"
                ? "bg-primary text-ink font-semibold"
                : "border border-border bg-background text-muted hover:text-ink"
            )}
          >
            Toutes ({items.length})
          </button>
          {allTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setSelectedTag(tag)}
              className={cn(
                "min-h-[44px] px-3 rounded text-xs font-medium transition-colors cursor-pointer",
                selectedTag === tag
                  ? "bg-primary text-ink font-semibold"
                  : "border border-border bg-background text-muted hover:text-ink"
              )}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded border border-border bg-background p-6 text-center text-xs text-muted">
          Aucune route ne correspond a votre filtre. Reinitialisez la recherche ci-dessus.
        </div>
      ) : (
        <div className="rounded border border-border bg-background divide-y divide-border">
          {filtered.map((item) => (
            <div key={item.path} className="p-4 flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <code className="font-mono text-xs sm:text-sm font-semibold text-ink break-all">
                  {item.path}
                </code>
                <div className="flex flex-wrap gap-1">
                  {Array.from(new Set(item.operations.flatMap((o) => o.tags))).map((t) => (
                    <span
                      key={t}
                      className="px-2 py-0.5 rounded bg-background-secondary text-[11px] text-muted"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                {item.operations.map((op) => (
                  <div key={op.method} className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-2 py-0.5 rounded bg-background-secondary border border-border font-mono font-semibold uppercase text-ink">
                      {op.method}
                    </span>
                    <span className="text-ink">{op.summary}</span>
                    {op.hasIdempotency && (
                      <span className="px-2 py-0.5 rounded bg-primary/15 text-[11px] font-mono text-ink">
                        Idempotency-Key requis
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
