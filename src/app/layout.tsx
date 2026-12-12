import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Providers } from "./providers";
import { GoogleAnalytics } from "@/components/seo/GoogleAnalytics";
import { JsonLd } from "@/components/seo/JsonLd";
import { organizationSchema, websiteSchema } from "@/lib/seo-schemas";
import { GlobalSystemBanner } from "@/components/system/GlobalSystemBanner";

const inter = localFont({
  src: "./fonts/inter-latin.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  variable: "--font-inter",
});

const jetbrainsMono = localFont({
  src: "./fonts/jetbrains-mono-latin.woff2",
  weight: "100 800",
  style: "normal",
  display: "swap",
  variable: "--font-jetbrains",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://ceilow.com"),
  title: {
    default: "Ceilow : Comptabilité, TVA et Facturation automatisées au Bénin",
    template: "%s | Ceilow",
  },
  description:
    "La plateforme de gestion financière pour les PME et indépendants au Bénin : facturation certifiée e-MECeF, TVA, comptabilité et trésorerie sans prise de tête.",
  authors: [{ name: "Ceilow" }],
  icons: {
    icon: "/logo/picto_ceilow_web_jaune.svg",
    shortcut: "/logo/picto_ceilow_web_jaune.svg",
    apple: "/logo/picto_ceilow_web_jaune.svg",
  },
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    title: "Ceilow : Comptabilité, TVA et Facturation au Bénin",
    description: "La gestion financière des entreprises béninoises, simplifiée et automatisée.",
    url: "https://ceilow.com",
    siteName: "Ceilow",
    locale: "fr_BJ",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" className="scroll-smooth" data-scroll-behavior="smooth" suppressHydrationWarning>
      <body
        className={`${inter.variable} ${jetbrainsMono.variable} font-sans antialiased bg-background text-ink`}
        suppressHydrationWarning
      >
        <Providers>
          <GlobalSystemBanner />
          {children}
        </Providers>
        <JsonLd data={[organizationSchema, websiteSchema]} />
        <GoogleAnalytics />
      </body>
    </html>
  );
}
