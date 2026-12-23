import { z } from "zod";

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL wajib diisi"),
  BETTER_AUTH_URL: z.string().url().default("http://localhost:3000"),
  BETTER_AUTH_SECRET: z
    .string()
    .min(32, "BETTER_AUTH_SECRET harus minimal 32 karakter"),
  APP_ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, "APP_ENCRYPTION_KEY harus tepat 64 karakter hex (32 byte AES-256)"),
  CORS_ALLOWED_ORIGINS: z.string().default("http://localhost:3000"),
  EMAIL_PROVIDER: z.enum(["smtp", "resend"]).default("smtp"),
  EMAIL_FROM: z.string().min(3).default("KapanTransfer <tagihan@localhost.test>"),
  WORKER_POLL_INTERVAL_MS: z.coerce.number().int().min(5000).max(300000).default(30000),
  WORKER_BATCH_SIZE: z.coerce.number().int().min(1).max(100).default(20),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedEnv: ServerEnv | null = null;

export function getServerEnv(raw: NodeJS.ProcessEnv = process.env): ServerEnv {
  if (raw === process.env && cachedEnv) {
    return cachedEnv;
  }
  const parsed = serverEnvSchema.safeParse(raw);
  if (!parsed.success) {
    const keys = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
    throw new Error(`Invalid server environment configuration: ${keys.join("; ")}`);
  }
  if (raw === process.env) {
    cachedEnv = parsed.data;
  }
  return parsed.data;
}

export function resetServerEnvCache(): void {
  cachedEnv = null;
}

