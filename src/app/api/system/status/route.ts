import { NextResponse } from "next/server";
import { getSystemStatus } from "@/lib/system-status";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const status = await getSystemStatus();

    const response = NextResponse.json({
      success: true,
      data: status,
      error: null,
    });

    response.headers.set(
      "Cache-Control",
      "public, max-age=15, stale-while-revalidate=30"
    );

    return response;
  } catch (err: any) {
    return NextResponse.json(
      {
        success: false,
        data: null,
        error: err.message || "Erreur lors de la récupération du statut système",
      },
      { status: 500 }
    );
  }
}
