import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/JsonLd";

export const metadata: Metadata = {
  title: "Portail Developpeurs & API Publique e-MECeF Benin (v1) | Ceilow",
  description:
    "Integrer la facturation certifiee DGI e-MECeF Benin, le moteur comptable SYSCOHADA revise et les encaissements Mobile Money via l'API REST v1 de Ceilow.",
  alternates: {
    canonical: "https://ceilow.com/developers",
  },
  openGraph: {
    title: "API Publique Ceilow (v1) - e-MECeF Benin et SYSCOHADA",
    description:
      "Documentation OpenAPI 3.1, guide de demarrage rapide en 5 minutes et webhooks HMAC pour caisses POS et ERP au Benin.",
    url: "https://ceilow.com/developers",
    type: "website",
  },
};

export default function DevelopersLayout({ children }: { children: React.ReactNode }) {
  const schema = [
    {
      "@context": "https://schema.org",
      "@type": "TechArticle",
      headline: "Documentation API Publique Ceilow v1 (e-MECeF DGI Benin et SYSCOHADA)",
      description:
        "Reference REST OpenAPI 3.1 pour l'emission de factures normalisees DGI e-MECeF, avoirs plafonnes, comptabilite SYSCOHADA et webhooks HMAC-SHA256.",
      url: "https://ceilow.com/developers",
      publisher: {
        "@type": "Organization",
        name: "Ceilow",
        url: "https://ceilow.com",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Accueil", item: "https://ceilow.com" },
        { "@type": "ListItem", position: 2, name: "Developpeurs & API v1", item: "https://ceilow.com/developers" },
      ],
    },
  ];

  return (
    <>
      <JsonLd data={schema} />
      {children}
    </>
  );
}
