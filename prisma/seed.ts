import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  PrismaClient,
  type InvoiceStatus,
  type PlanCode,
  type ReminderTone,
  type WorkspaceRole,
} from "@prisma/client";
import { hashPassword } from "better-auth/crypto";
import { encryptSecret, sha256Hex } from "../src/server/crypto";
import { DEFAULT_REMINDER_PRESETS } from "../src/shared/reminder-presets";

function loadEnvFile(filename: string): void {
  const fullPath = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(fullPath)) return;
  const content = fs.readFileSync(fullPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    if (process.env[key] !== undefined) continue;
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

loadEnvFile(".env.local");
loadEnvFile(".env");

const prisma = new PrismaClient();
const ENCRYPTION_KEY =
  process.env.APP_ENCRYPTION_KEY && /^[0-9a-fA-F]{64}$/.test(process.env.APP_ENCRYPTION_KEY)
    ? process.env.APP_ENCRYPTION_KEY
    : "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

function currentPeriodYmWib(): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? String(now.getUTCFullYear());
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  return `${year}-${month}`;
}

function addDays(base: Date, offsetDays: number): Date {
  return new Date(
    Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + offsetDays),
  );
}

async function upsertDemoUser(params: {
  name: string;
  email: string;
  password: string;
}): Promise<{ id: string; email: string }> {
  const email = params.email.toLowerCase();
  const hashedPassword = await hashPassword(params.password);

  const user = await prisma.user.upsert({
    where: { email },
    update: { name: params.name, emailVerified: true },
    create: {
      name: params.name,
      email,
      emailVerified: true,
    },
    select: { id: true, email: true },
  });

  const existingAccount = await prisma.account.findFirst({
    where: { userId: user.id, providerId: "credential" },
    select: { id: true },
  });

  if (existingAccount) {
    await prisma.account.update({
      where: { id: existingAccount.id },
      data: { password: hashedPassword, accountId: user.id },
    });
  } else {
    await prisma.account.create({
      data: {
        userId: user.id,
        accountId: user.id,
        providerId: "credential",
        password: hashedPassword,
      },
    });
  }

  return user;
}

async function upsertWorkspaceWithPlan(params: {
  slug: string;
  name: string;
  businessWhatsapp: string;
  invoicePrefix: string;
  planCode: PlanCode;
  isFoundingMember?: boolean;
  bankAccounts: Array<{ bankName: string; accountNumber: string; accountHolder: string }>;
  members: Array<{ userId: string; role: WorkspaceRole }>;
}) {
  const existing = await prisma.workspace.findFirst({
    where: { slug: params.slug, deletedAt: null },
  });

  const workspace = existing
    ? await prisma.workspace.update({
        where: { id: existing.id },
        data: {
          name: params.name,
          businessWhatsapp: params.businessWhatsapp,
          invoicePrefix: params.invoicePrefix,
          bankAccountsJson: params.bankAccounts,
        },
      })
    : await prisma.workspace.create({
        data: {
          slug: params.slug,
          name: params.name,
          businessWhatsapp: params.businessWhatsapp,
          timezone: "Asia/Jakarta",
          invoicePrefix: params.invoicePrefix,
          bankAccountsJson: params.bankAccounts,
        },
      });

  const now = new Date();
  const periodEnd = params.planCode === "FREE" ? null : addDays(now, 30);

  await prisma.workspaceSubscription.upsert({
    where: { workspaceId: workspace.id },
    update: {
      planCode: params.planCode,
      status: "ACTIVE",
      isFoundingMember: Boolean(params.isFoundingMember),
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
    },
    create: {
      workspaceId: workspace.id,
      planCode: params.planCode,
      status: "ACTIVE",
      isFoundingMember: Boolean(params.isFoundingMember),
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
    },
  });

  for (const m of params.members) {
    await prisma.workspaceMember.upsert({
      where: {
        workspaceId_userId: { workspaceId: workspace.id, userId: m.userId },
      },
      update: { role: m.role, joinedAt: now },
      create: {
        workspaceId: workspace.id,
        userId: m.userId,
        role: m.role,
        joinedAt: now,
      },
    });
  }

  for (const preset of DEFAULT_REMINDER_PRESETS) {
    await prisma.reminderTemplate.upsert({
      where: {
        workspaceId_tone_offsetDays: {
          workspaceId: workspace.id,
          tone: preset.tone,
          offsetDays: preset.offsetDays,
        },
      },
      update: {},
      create: {
        workspaceId: workspace.id,
        tone: preset.tone,
        offsetDays: preset.offsetDays,
        subjectTemplate: preset.subjectTemplate,
        bodyTemplate: preset.bodyTemplate,
      },
    });
  }

  return workspace;
}

async function ensureClient(params: {
  workspaceId: string;
  name: string;
  companyName: string | null;
  email: string;
  whatsappNumber: string;
}) {
  const existing = await prisma.client.findFirst({
    where: {
      workspaceId: params.workspaceId,
      email: params.email,
      deletedAt: null,
    },
  });
  if (existing) return existing;

  return prisma.client.create({
    data: {
      workspaceId: params.workspaceId,
      name: params.name,
      companyName: params.companyName,
      email: params.email,
      whatsappNumber: params.whatsappNumber,
    },
  });
}

async function ensureInvoice(params: {
  workspaceId: string;
  clientId: string;
  invoiceNumber: string;
  publicToken: string;
  status: InvoiceStatus;
  dueDate: Date;
  reminderTone: ReminderTone;
  installmentLabel?: string | null;
  parentGroupId?: string | null;
  description: string;
  amountIdr: number;
  notes?: string;
}) {
  const existing = await prisma.invoice.findFirst({
    where: {
      workspaceId: params.workspaceId,
      invoiceNumber: params.invoiceNumber,
      deletedAt: null,
    },
  });
  if (existing) return existing;

  const amount = BigInt(params.amountIdr);
  const now = new Date();

  return prisma.invoice.create({
    data: {
      workspaceId: params.workspaceId,
      clientId: params.clientId,
      invoiceNumber: params.invoiceNumber,
      parentGroupId: params.parentGroupId ?? null,
      installmentLabel: params.installmentLabel ?? null,
      publicTokenHash: sha256Hex(params.publicToken),
      publicTokenEnc: encryptSecret(params.publicToken, ENCRYPTION_KEY),
      status: params.status,
      currency: "IDR",
      subtotalIdr: amount,
      discountIdr: BigInt(0),
      taxIdr: BigInt(0),
      totalIdr: amount,
      dueDate: params.dueDate,
      issuedAt: params.status === "DRAFT" ? null : addDays(now, -5),
      paidAt: params.status === "PAID" ? addDays(now, -1) : null,
      paymentMethod: params.status === "PAID" ? "MANUAL_TRANSFER" : null,
      reminderTone: params.reminderTone,
      notes: params.notes ?? null,
      items: {
        create: [
          {
            sortOrder: 1,
            description: params.description,
            quantity: 1,
            unitPriceIdr: amount,
            lineTotalIdr: amount,
          },
        ],
      },
    },
  });
}

async function main() {
  const today = new Date();
  const periodYm = currentPeriodYmWib();

  // 1. Demo Accounts (real Better Auth credential accounts ready to log in at /login)
  const proOwner = await upsertDemoUser({
    name: "Nadia Pratama",
    email: "demo.pro@kapantransfer.id",
    password: "DemoPro#2027",
  });

  const freeOwner = await upsertDemoUser({
    name: "Raka Wijaya",
    email: "demo.free@kapantransfer.id",
    password: "DemoFree#2027",
  });

  const bisnisOwner = await upsertDemoUser({
    name: "Bima Santoso",
    email: "demo.bisnis@kapantransfer.id",
    password: "DemoBisnis#2027",
  });

  const bisnisFinance = await upsertDemoUser({
    name: "Dina Kartika (Finance)",
    email: "finance.bisnis@kapantransfer.id",
    password: "DemoFinance#2027",
  });

  // 2. Workspace PRO — Studio Aksara Kreatif (rich sample invoices across all statuses)
  const proWorkspace = await upsertWorkspaceWithPlan({
    slug: "studio-aksara-kreatif",
    name: "Studio Aksara Kreatif",
    businessWhatsapp: "6281234567890",
    invoicePrefix: "AKS",
    planCode: "PRO",
    isFoundingMember: true,
    bankAccounts: [
      {
        bankName: "BCA",
        accountNumber: "8420192831",
        accountHolder: "PT Studio Aksara Kreatif",
      },
      {
        bankName: "Mandiri",
        accountNumber: "1370008819201",
        accountHolder: "PT Studio Aksara Kreatif",
      },
    ],
    members: [{ userId: proOwner.id, role: "OWNER" }],
  });

  const clientRatna = await ensureClient({
    workspaceId: proWorkspace.id,
    name: "Ibu Ratna Sari",
    companyName: "PT Sinar Karya Nusantara",
    email: "ratna@sinarkarya.test",
    whatsappNumber: "6281290001111",
  });
  const clientHendra = await ensureClient({
    workspaceId: proWorkspace.id,
    name: "Pak Hendra Gunawan",
    companyName: "CV Kopi Nusantara",
    email: "hendra@kopinusantara.test",
    whatsappNumber: "6281390002222",
  });
  const clientLaras = await ensureClient({
    workspaceId: proWorkspace.id,
    name: "Laras Putri",
    companyName: "Ruang Arsitek Studio",
    email: "laras@ruangarsitek.test",
    whatsappNumber: "6281590003333",
  });

  const demoTerminGroup = "grp_demo_aksara_website_2027";
  await ensureInvoice({
    workspaceId: proWorkspace.id,
    clientId: clientRatna.id,
    invoiceNumber: "AKS-2027-0001",
    publicToken: "demo-aksara-sent-token-2027",
    status: "SENT",
    dueDate: addDays(today, 3),
    reminderTone: "SOPAN",
    installmentLabel: "DP 50%",
    parentGroupId: demoTerminGroup,
    description: "Desain Identitas Visual & Website Perusahaan (DP 50%)",
    amountIdr: 4_500_000,
    notes: "Mohon cantumkan nomor invoice AKS-2027-0001 pada berita transfer.",
  });

  await ensureInvoice({
    workspaceId: proWorkspace.id,
    clientId: clientRatna.id,
    invoiceNumber: "AKS-2027-0002",
    publicToken: "demo-aksara-draft-token-2027",
    status: "DRAFT",
    dueDate: addDays(today, 17),
    reminderTone: "PROFESIONAL",
    installmentLabel: "Pelunasan 50%",
    parentGroupId: demoTerminGroup,
    description: "Desain Identitas Visual & Website Perusahaan (Pelunasan 50%)",
    amountIdr: 4_500_000,
  });

  await ensureInvoice({
    workspaceId: proWorkspace.id,
    clientId: clientHendra.id,
    invoiceNumber: "AKS-2027-0003",
    publicToken: "demo-aksara-overdue-token-2027",
    status: "OVERDUE",
    dueDate: addDays(today, -4),
    reminderTone: "TEGAS",
    description: "Produksi Konten Foto & Video Kemasan Produk",
    amountIdr: 3_250_000,
  });

  await ensureInvoice({
    workspaceId: proWorkspace.id,
    clientId: clientLaras.id,
    invoiceNumber: "AKS-2027-0004",
    publicToken: "demo-aksara-paid-token-2027",
    status: "PAID",
    dueDate: addDays(today, -2),
    reminderTone: "SOPAN",
    description: "Retainer Desain Media Sosial Bulanan",
    amountIdr: 2_800_000,
  });

  await prisma.workspaceMonthlyUsage.upsert({
    where: { workspaceId_periodYm: { workspaceId: proWorkspace.id, periodYm } },
    update: { activeInvoicesCount: 3, waMessagesSent: 6, emailMessagesSent: 9 },
    create: {
      workspaceId: proWorkspace.id,
      periodYm,
      activeInvoicesCount: 3,
      waMessagesSent: 6,
      emailMessagesSent: 9,
    },
  });

  // 3. Workspace FREE — Raka Desain Lepas (2/3 active quota used for testing FREE limit modal)
  const freeWorkspace = await upsertWorkspaceWithPlan({
    slug: "raka-desain-lepas",
    name: "Raka Desain Lepas",
    businessWhatsapp: "6281277778888",
    invoicePrefix: "RDL",
    planCode: "FREE",
    bankAccounts: [
      {
        bankName: "BCA",
        accountNumber: "5210099182",
        accountHolder: "Raka Wijaya",
      },
    ],
    members: [{ userId: freeOwner.id, role: "OWNER" }],
  });

  const freeClient = await ensureClient({
    workspaceId: freeWorkspace.id,
    name: "Bagas Prakoso",
    companyName: "Kedai Roti Hangat",
    email: "bagas@rotihangat.test",
    whatsappNumber: "6281790004444",
  });

  await ensureInvoice({
    workspaceId: freeWorkspace.id,
    clientId: freeClient.id,
    invoiceNumber: "RDL-2027-0001",
    publicToken: "demo-free-sent-token-2027",
    status: "SENT",
    dueDate: addDays(today, 5),
    reminderTone: "SOPAN",
    description: "Desain Kemasan Box & Stiker Produk",
    amountIdr: 1_500_000,
  });

  await ensureInvoice({
    workspaceId: freeWorkspace.id,
    clientId: freeClient.id,
    invoiceNumber: "RDL-2027-0002",
    publicToken: "demo-free-paid-token-2027",
    status: "PAID",
    dueDate: addDays(today, -1),
    reminderTone: "SOPAN",
    description: "Pembuatan Logo & Panduan Warna",
    amountIdr: 1_200_000,
  });

  await prisma.workspaceMonthlyUsage.upsert({
    where: { workspaceId_periodYm: { workspaceId: freeWorkspace.id, periodYm } },
    update: { activeInvoicesCount: 2, waMessagesSent: 0, emailMessagesSent: 3 },
    create: {
      workspaceId: freeWorkspace.id,
      periodYm,
      activeInvoicesCount: 2,
      waMessagesSent: 0,
      emailMessagesSent: 3,
    },
  });

  // 4. Workspace BUSINESS — Agensi Laju Digital (Owner + Finance RBAC demo)
  const bisnisWorkspace = await upsertWorkspaceWithPlan({
    slug: "agensi-laju-digital",
    name: "Agensi Laju Digital",
    businessWhatsapp: "6281188889999",
    invoicePrefix: "LAJU",
    planCode: "BUSINESS",
    bankAccounts: [
      {
        bankName: "Mandiri",
        accountNumber: "1240099100221",
        accountHolder: "PT Agensi Laju Digital",
      },
    ],
    members: [
      { userId: bisnisOwner.id, role: "OWNER" },
      { userId: bisnisFinance.id, role: "FINANCE" },
    ],
  });

  const bisnisClient = await ensureClient({
    workspaceId: bisnisWorkspace.id,
    name: "Andi Saputra",
    companyName: "PT Logistik Cepat Indonesia",
    email: "andi@logistikcepat.test",
    whatsappNumber: "6281190005555",
  });

  await ensureInvoice({
    workspaceId: bisnisWorkspace.id,
    clientId: bisnisClient.id,
    invoiceNumber: "LAJU-2027-0001",
    publicToken: `demo-bisnis-sent-token-2027`,
    status: "SENT",
    dueDate: addDays(today, 4),
    reminderTone: "PROFESIONAL",
    description: "Kampanye Performance Marketing Q1",
    amountIdr: 12_500_000,
  });

  await prisma.workspaceMonthlyUsage.upsert({
    where: { workspaceId_periodYm: { workspaceId: bisnisWorkspace.id, periodYm } },
    update: { activeInvoicesCount: 1, waMessagesSent: 2, emailMessagesSent: 2 },
    create: {
      workspaceId: bisnisWorkspace.id,
      periodYm,
      activeInvoicesCount: 1,
      waMessagesSent: 2,
      emailMessagesSent: 2,
    },
  });

  console.log("Seed KapanTransfer selesai!");
  console.log("Akun demo siap login di /login:");
  console.log(`- PRO Owner      : ${proOwner.email} / DemoPro#2027 (Studio Aksara Kreatif)`);
  console.log(`- FREE Owner     : ${freeOwner.email} / DemoFree#2027 (Raka Desain Lepas, kuota 2/3)`);
  console.log(`- BUSINESS Owner : ${bisnisOwner.email} / DemoBisnis#2027 (Agensi Laju Digital)`);
  console.log(`- BUSINESS Staff : ${bisnisFinance.email} / DemoFinance#2027 (Peran FINANCE)`);
  console.log("Halaman tagihan publik demo: /i/demo-aksara-sent-token-2027");
  void crypto.randomUUID;
}

main()
  .catch((error) => {
    console.error("Seed failed:", error instanceof Error ? error.message : "unknown error");
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
