import { NextRequest, NextResponse } from "next/server";
import { withAdmin } from "@/lib/admin/guard";
import { EMAIL_TEMPLATES } from "@/lib/admin/email-templates";

export const GET = withAdmin(
  "notes:read",
  async (_req: NextRequest) => {
    try {
      const templates = Object.values(EMAIL_TEMPLATES).map((t) => ({
        id: t.id,
        name: t.name,
        description: t.description,
        fields: Object.keys((t.schema as any).shape || {}),
      }));

      return NextResponse.json({
        success: true,
        data: templates,
        error: null,
      });
    } catch (err: any) {
      return NextResponse.json(
        { success: false, data: null, error: err.message || "Erreur interne" },
        { status: 500 }
      );
    }
  }
);
