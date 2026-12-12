import React from "react";
import { getAdminSessionFromCookies } from "@/lib/admin/auth";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { AdminHeader } from "@/components/admin/AdminHeader";
import { prisma } from "@/lib/prisma";

export const metadata = {
  title: "Ceilow — Super-Admin",
  description: "Console d'administration et de pilotage centralisé Ceilow",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AdminRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getAdminSessionFromCookies();

  // If no active 2FA admin session, render children without sidebar (auth pages)
  if (!session) {
    return (
      <div className="min-h-screen bg-ink text-ink font-sans flex flex-col justify-center items-center p-4">
        {children}
      </div>
    );
  }

  // Deep validation against DB to verify user is active
  const admin = await prisma.adminUser.findUnique({
    where: { id: session.adminId },
    select: {
      name: true,
      email: true,
      role: true,
      is_active: true,
      session_version: true,
    },
  });

  if (!admin || !admin.is_active || admin.session_version !== session.sessionVersion) {
    return (
      <div className="min-h-screen bg-ink text-ink font-sans flex flex-col justify-center items-center p-4">
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-ink font-sans flex">
      {/* Sidebar with modules */}
      <AdminSidebar role={admin.role} />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-background">
        <AdminHeader
          adminName={admin.name}
          adminEmail={admin.email}
          adminRole={admin.role}
        />
        <main className="flex-1 p-6 overflow-y-auto bg-background">
          {children}
        </main>
      </div>
    </div>
  );
}
