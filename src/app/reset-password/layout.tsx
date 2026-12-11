import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Nouveau mot de passe",
  description: "Definissez un nouveau mot de passe securise pour votre compte Ceilow.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function ResetPasswordLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
