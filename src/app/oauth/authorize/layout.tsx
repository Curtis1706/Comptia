import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Autorisation Partenaire OAuth 2.0",
  description:
    "Ecran de consentement securise pour autoriser un cabinet expert-comptable ou un editeur partenaire a acceder a votre dossier Ceilow.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function OAuthAuthorizeLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
