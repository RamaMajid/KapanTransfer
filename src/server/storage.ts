import crypto from "node:crypto";
import { sha256Hex } from "./crypto";
import { AppError } from "./errors";

export const MAX_PROOF_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export type AllowedProofMime =
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "application/pdf";

export interface ValidatedUpload {
  mimeType: AllowedProofMime;
  ext: "jpg" | "png" | "webp" | "pdf";
  sizeBytes: number;
  sha256: string;
  buffer: Buffer;
}

/**
 * Inspect real binary magic bytes — never trust browser-supplied MIME types or filenames.
 */
export function detectMagicMime(buf: Buffer): { mimeType: AllowedProofMime; ext: ValidatedUpload["ext"] } | null {
  if (buf.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mimeType: "image/jpeg", ext: "jpg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mimeType: "image/png", ext: "png" };
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mimeType: "image/webp", ext: "webp" };
  }

  // PDF: %PDF-
  if (buf.subarray(0, 5).toString("ascii") === "%PDF-") {
    return { mimeType: "application/pdf", ext: "pdf" };
  }

  return null;
}

export function validateProofUploadBuffer(buffer: Buffer): ValidatedUpload {
  if (buffer.length === 0) {
    throw new AppError({
      status: 422,
      code: "VALIDATION_ERROR",
      message: "File bukti transfer kosong.",
    });
  }

  if (buffer.length > MAX_PROOF_SIZE_BYTES) {
    throw new AppError({
      status: 413,
      code: "PROOF_TOO_LARGE",
      message: "Ukuran file bukti transfer melebihi batas maksimal 5 MB.",
    });
  }

  const detected = detectMagicMime(buffer);
  if (!detected) {
    throw new AppError({
      status: 422,
      code: "UNSUPPORTED_MEDIA_TYPE",
      message: "Format file tidak didukung. Gunakan JPG, PNG, WebP, atau PDF asli.",
    });
  }

  return {
    mimeType: detected.mimeType,
    ext: detected.ext,
    sizeBytes: buffer.length,
    sha256: crypto.createHash("sha256").update(buffer).digest("hex"),
    buffer,
  };
}

// --- Private Object Storage (Cloudflare R2 S3-Compatible + Local/Test Memory Driver) ---

interface StoredObject {
  buffer: Buffer;
  contentType: string;
}

const globalForStorage = globalThis as unknown as {
  __ktLocalProofStore?: Map<string, StoredObject>;
};

const memoryStore =
  globalForStorage.__ktLocalProofStore ??
  (globalForStorage.__ktLocalProofStore = new Map<string, StoredObject>());

function isR2Configured(): boolean {
  return Boolean(
    process.env.R2_ENDPOINT &&
      process.env.R2_BUCKET_NAME &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY,
  );
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

function buildR2PresignedUrl(params: {
  method: "GET" | "PUT" | "DELETE";
  key: string;
  expiresInSec: number;
}): string {
  const endpoint = process.env.R2_ENDPOINT!.replace(/\/+$/, "");
  const bucket = process.env.R2_BUCKET_NAME!;
  const accessKey = process.env.R2_ACCESS_KEY_ID!;
  const secretKey = process.env.R2_SECRET_ACCESS_KEY!;
  const region = "auto";
  const service = "s3";

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;

  const url = new URL(`${endpoint}/${bucket}/${params.key.replace(/^\/+/, "")}`);
  const queryEntries: [string, string][] = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${accessKey}/${credentialScope}`],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(params.expiresInSec)],
    ["X-Amz-SignedHeaders", "host"],
  ];
  queryEntries.sort(([a], [b]) => a.localeCompare(b));
  const canonicalQuery = queryEntries
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");

  const canonicalRequest = [
    params.method,
    url.pathname,
    canonicalQuery,
    `host:${url.host}\n`,
    "host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${secretKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = crypto.createHmac("sha256", kSigning).update(stringToSign, "utf8").digest("hex");

  return `${url.origin}${url.pathname}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

export const privateStorage = {
  async putObject(key: string, buffer: Buffer, contentType: string): Promise<void> {
    if (!isR2Configured()) {
      memoryStore.set(key, { buffer, contentType });
      return;
    }
    const signedPut = buildR2PresignedUrl({ method: "PUT", key, expiresInSec: 120 });
    const res = await fetch(signedPut, {
      method: "PUT",
      headers: { "content-type": contentType },
      body: new Uint8Array(buffer),
    });
    if (!res.ok) {
      throw new AppError({
        status: 503,
        code: "SERVICE_UNAVAILABLE",
        message: "Gagal menyimpan file ke penyimpanan privat.",
      });
    }
  },

  async deleteObject(key: string): Promise<void> {
    if (!isR2Configured()) {
      memoryStore.delete(key);
      return;
    }
    const signedDel = buildR2PresignedUrl({ method: "DELETE", key, expiresInSec: 120 });
    const res = await fetch(signedDel, { method: "DELETE" });
    if (!res.ok && res.status !== 404) {
      throw new Error(`R2 delete failed with status ${res.status}`);
    }
  },

  getSignedReadUrl(key: string, expiresInSec = 300): { url: string; expiresInSec: number } {
    const boundedTtl = Math.min(300, Math.max(30, expiresInSec));
    if (!isR2Configured()) {
      const exp = Math.floor(Date.now() / 1000) + boundedTtl;
      const sig = sha256Hex(`${key}:${exp}:${process.env.BETTER_AUTH_SECRET ?? "local"}`).slice(0, 24);
      const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
      return {
        url: `${base}/api/v1/internal/local-storage/${encodeURIComponent(key)}?exp=${exp}&sig=${sig}`,
        expiresInSec: boundedTtl,
      };
    }
    return {
      url: buildR2PresignedUrl({ method: "GET", key, expiresInSec: boundedTtl }),
      expiresInSec: boundedTtl,
    };
  },

  hasLocalObject(key: string): boolean {
    return memoryStore.has(key);
  },

  readLocalObject(key: string): StoredObject | null {
    return memoryStore.get(key) ?? null;
  },

  verifyLocalReadSignature(key: string, expRaw: string | null, sigRaw: string | null): boolean {
    if (!expRaw || !sigRaw) return false;
    const exp = Number(expRaw);
    if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
      return false;
    }
    const expected = sha256Hex(`${key}:${exp}:${process.env.BETTER_AUTH_SECRET ?? "local"}`).slice(0, 24);
    const a = Buffer.from(sigRaw, "utf8");
    const b = Buffer.from(expected, "utf8");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  },

  clearLocalStore(): void {
    memoryStore.clear();
  },
};

