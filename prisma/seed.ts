import { PrismaClient } from "@prisma/client";
import { DEFAULT_REMINDER_PRESETS } from "../src/shared/reminder-presets";

const prisma = new PrismaClient();

async function main() {
  const existing = await prisma.workspace.findFirst({
    where: { slug: "demo-studio", deletedAt: null },
  });

  const workspace =
    existing ??
    (await prisma.workspace.create({
      data: {
        name: "Demo Studio Kreatif",
        slug: "demo-studio",
        businessWhatsapp: "6281200000000",
        timezone: "Asia/Jakarta",
        invoicePrefix: "KT",
        bankAccountsJson: [
          {
            bankName: "BCA",
            accountNumber: "1234567890",
            accountHolder: "Demo Studio Kreatif",
          },
        ],
        subscription: {
          create: {
            planCode: "FREE",
            status: "ACTIVE",
          },
        },
      },
    }));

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

  console.log(`Seed complete: workspace=${workspace.slug} presets=${DEFAULT_REMINDER_PRESETS.length}`);
}

main()
  .catch((error) => {
    console.error("Seed failed:", error instanceof Error ? error.message : "unknown error");
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

