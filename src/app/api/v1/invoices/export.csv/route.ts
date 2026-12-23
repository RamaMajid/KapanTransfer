import type { InvoiceStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { requireWorkspaceAccess } from "@/server/auth-guard";
import { exportInvoicesCsv } from "@/server/domains/invoices";
import { handleApiError } from "@/server/errors";
import { getRequestId } from "@/server/http";

const VALID_STATUSES = new Set<string>([
  "DRAFT",
  "SENT",
  "PENDING_VERIFICATION",
  "OVERDUE",
  "PAID",
  "VOID",
]);

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const ctx = await requireWorkspaceAccess(request, ["OWNER", "FINANCE"]);
    const url = new URL(request.url);
    const rawStatus = url.searchParams.get("status")?.toUpperCase();
    const status = rawStatus && VALID_STATUSES.has(rawStatus)
      ? (rawStatus as InvoiceStatus)
      : undefined;

    const csv = await exportInvoicesCsv(ctx, status);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="kapantransfer-piutang.csv"`,
        "x-content-type-options": "nosniff",
        "x-request-id": requestId,
      },
    });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

