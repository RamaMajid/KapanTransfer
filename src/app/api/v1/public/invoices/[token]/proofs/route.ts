import { uploadPublicPaymentProof } from "@/server/domains/invoices";
import { AppError, handleApiError } from "@/server/errors";
import { apiOk, getRequestId } from "@/server/http";
import { enforceRateLimit, getClientIp } from "@/server/rate-limit";

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const ip = getClientIp(request);
    await enforceRateLimit({
      key: `pub_proof:${ip}`,
      limit: 10,
      windowMs: 60 * 60 * 1000, // 10 uploads/hour/IP
    });

    const { token } = await context.params;
    const formData = await request.formData();
    const file = formData.get("file");
    const payerNote = formData.get("payerNote");

    if (!(file instanceof File)) {
      throw new AppError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "File bukti transfer wajib dilampirkan pada field 'file'.",
        fields: { file: ["File bukti transfer wajib diunggah."] },
      });
    }

    const arrayBuffer = await file.arrayBuffer();
    const data = await uploadPublicPaymentProof({
      rawToken: token,
      fileBuffer: Buffer.from(arrayBuffer),
      payerNote: typeof payerNote === "string" ? payerNote : null,
    });

    return apiOk({ data }, { status: 201, requestId });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

