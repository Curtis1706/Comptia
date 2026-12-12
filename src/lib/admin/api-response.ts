import { NextResponse } from "next/server";

export interface AdminSuccessResponse<T> {
  success: true;
  data: T;
  error: null;
}

export interface AdminErrorResponse {
  success: false;
  data: null;
  error: string;
}

export type AdminApiResponse<T> = AdminSuccessResponse<T> | AdminErrorResponse;

export interface PaginatedAdminData<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/**
 * Returns a standardised successful JSON response matching Ceilow Fiche 00 §2.6
 */
export function ok<T>(
  data: T,
  status = 200,
  headers?: HeadersInit
): NextResponse<AdminSuccessResponse<T>> {
  return NextResponse.json(
    {
      success: true,
      data,
      error: null,
    },
    {
      status,
      headers,
    }
  );
}

/**
 * Returns a standardised error JSON response matching Ceilow Fiche 00 §2.6
 */
export function fail(
  error: string,
  status = 400,
  headers?: HeadersInit
): NextResponse<AdminErrorResponse> {
  return NextResponse.json(
    {
      success: false,
      data: null,
      error,
    },
    {
      status,
      headers,
    }
  );
}

export function paginatedOk<T>(
  items: T[],
  total: number,
  page: number,
  limit: number,
  headers?: HeadersInit
): NextResponse<AdminSuccessResponse<PaginatedAdminData<T>>> {
  return ok(
    {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    200,
    headers
  );
}

export function adminSuccessResponse<T>(
  data: T,
  message?: string,
  status = 200,
  headers?: HeadersInit
): NextResponse<AdminSuccessResponse<T> & { message?: string }> {
  return NextResponse.json(
    {
      success: true,
      data,
      error: null,
      ...(message ? { message } : {}),
    },
    {
      status,
      headers,
    }
  );
}

export function adminErrorResponse(
  error: string,
  status = 400,
  data: any = null,
  headers?: HeadersInit
): NextResponse<AdminErrorResponse> {
  return NextResponse.json(
    {
      success: false,
      data,
      error,
    },
    {
      status,
      headers,
    }
  );
}

