-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'SENT', 'PENDING_VERIFICATION', 'OVERDUE', 'PAID', 'VOID');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('MANUAL_TRANSFER', 'BYO_QRIS', 'BYO_VA', 'BYO_LINK');

-- CreateEnum
CREATE TYPE "ReminderChannel" AS ENUM ('EMAIL', 'WA_ONE_CLICK_DIGEST', 'WA_CLOUD_API');

-- CreateEnum
CREATE TYPE "ReminderJobStatus" AS ENUM ('PENDING', 'PROCESSING', 'SENT', 'DELIVERED', 'READ', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ProofReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "BillingTxStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'REFUNDED');

-- CreateTable
CREATE TABLE "clients" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "company_name" TEXT,
    "email" TEXT,
    "whatsapp_number" TEXT NOT NULL,
    "internal_notes" TEXT,
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "parent_group_id" TEXT,
    "installment_label" TEXT,
    "invoice_number" TEXT NOT NULL,
    "public_token_hash" TEXT NOT NULL,
    "public_token_enc" TEXT NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "currency" TEXT NOT NULL DEFAULT 'IDR',
    "subtotal_idr" BIGINT NOT NULL,
    "discount_idr" BIGINT NOT NULL DEFAULT 0,
    "tax_idr" BIGINT NOT NULL DEFAULT 0,
    "total_idr" BIGINT NOT NULL,
    "due_date" DATE NOT NULL,
    "issued_at" TIMESTAMPTZ(6),
    "paid_at" TIMESTAMPTZ(6),
    "voided_at" TIMESTAMPTZ(6),
    "payment_method" "PaymentMethod",
    "byo_payment_url" TEXT,
    "byo_external_ref" TEXT,
    "reminder_tone" "ReminderTone" NOT NULL DEFAULT 'SOPAN',
    "reminders_paused" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "pdf_r2_key" TEXT,
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_items" (
    "id" TEXT NOT NULL,
    "invoice_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(10,2) NOT NULL,
    "unit_price_idr" BIGINT NOT NULL,
    "line_total_idr" BIGINT NOT NULL,

    CONSTRAINT "invoice_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reminder_jobs" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "invoice_id" TEXT NOT NULL,
    "channel" "ReminderChannel" NOT NULL,
    "offset_days" INTEGER NOT NULL,
    "scheduled_at" TIMESTAMPTZ(6) NOT NULL,
    "status" "ReminderJobStatus" NOT NULL DEFAULT 'PENDING',
    "idempotency_key" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "locked_at" TIMESTAMPTZ(6),
    "sent_at" TIMESTAMPTZ(6),
    "provider_message_id" TEXT,
    "last_error" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "reminder_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_proofs" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "invoice_id" TEXT NOT NULL,
    "r2_object_key" TEXT NOT NULL,
    "content_sha256" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "payer_note" TEXT,
    "review_status" "ProofReviewStatus" NOT NULL DEFAULT 'PENDING',
    "rejection_reason" TEXT,
    "reviewed_by_user_id" TEXT,
    "reviewed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_proofs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_events" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "external_event_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "payload_sha256" TEXT NOT NULL,
    "processed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_transactions" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "plan_code" "PlanCode" NOT NULL,
    "amount_idr" BIGINT NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_ref" TEXT NOT NULL,
    "status" "BillingTxStatus" NOT NULL DEFAULT 'PENDING',
    "paid_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "clients_workspace_id_deleted_at_created_at_idx" ON "clients"("workspace_id", "deleted_at", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "invoices_public_token_hash_key" ON "invoices"("public_token_hash");

-- CreateIndex
CREATE INDEX "invoices_workspace_id_status_due_date_idx" ON "invoices"("workspace_id", "status", "due_date");

-- CreateIndex
CREATE INDEX "invoices_workspace_id_parent_group_id_idx" ON "invoices"("workspace_id", "parent_group_id");

-- CreateIndex
CREATE INDEX "invoices_byo_external_ref_idx" ON "invoices"("byo_external_ref");

-- CreateIndex
CREATE INDEX "invoice_items_invoice_id_sort_order_idx" ON "invoice_items"("invoice_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "reminder_jobs_idempotency_key_key" ON "reminder_jobs"("idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "reminder_jobs_provider_message_id_key" ON "reminder_jobs"("provider_message_id");

-- CreateIndex
CREATE INDEX "reminder_jobs_invoice_id_status_idx" ON "reminder_jobs"("invoice_id", "status");

-- CreateIndex
CREATE INDEX "reminder_jobs_workspace_id_status_scheduled_at_idx" ON "reminder_jobs"("workspace_id", "status", "scheduled_at");

-- CreateIndex
CREATE UNIQUE INDEX "payment_proofs_r2_object_key_key" ON "payment_proofs"("r2_object_key");

-- CreateIndex
CREATE INDEX "payment_proofs_invoice_id_created_at_idx" ON "payment_proofs"("invoice_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "webhook_events_provider_external_event_id_key" ON "webhook_events"("provider", "external_event_id");

-- CreateIndex
CREATE UNIQUE INDEX "billing_transactions_provider_ref_key" ON "billing_transactions"("provider_ref");

-- CreateIndex
CREATE INDEX "billing_transactions_workspace_id_created_at_idx" ON "billing_transactions"("workspace_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "clients" ADD CONSTRAINT "clients_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_items" ADD CONSTRAINT "invoice_items_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminder_jobs" ADD CONSTRAINT "reminder_jobs_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminder_jobs" ADD CONSTRAINT "reminder_jobs_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_proofs" ADD CONSTRAINT "payment_proofs_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_proofs" ADD CONSTRAINT "payment_proofs_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- PostgreSQL-native Phase 1 invariants (ERD.md Section 4)
CREATE UNIQUE INDEX "invoices_workspace_number_active_unique"
  ON "invoices" ("workspace_id", "invoice_number")
  WHERE "deleted_at" IS NULL;

CREATE INDEX "reminder_jobs_pending_scheduled_idx"
  ON "reminder_jobs" ("scheduled_at")
  WHERE "status" = 'PENDING';

ALTER TABLE "invoices"
  ADD CONSTRAINT "invoices_idr_non_negative_chk"
  CHECK ("currency" = 'IDR' AND "subtotal_idr" >= 0 AND "discount_idr" >= 0 AND "tax_idr" >= 0 AND "total_idr" >= 0);

ALTER TABLE "invoice_items"
  ADD CONSTRAINT "invoice_items_positive_chk"
  CHECK ("quantity" > 0 AND "unit_price_idr" >= 0 AND "line_total_idr" >= 0);

ALTER TABLE "payment_proofs"
  ADD CONSTRAINT "payment_proofs_size_and_mime_chk"
  CHECK ("size_bytes" > 0 AND "size_bytes" <= 5242880 AND "mime_type" IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf'));

ALTER TABLE "reminder_jobs"
  ADD CONSTRAINT "reminder_jobs_attempts_chk"
  CHECK ("attempts" >= 0 AND "attempts" <= 5);

ALTER TABLE "billing_transactions"
  ADD CONSTRAINT "billing_transactions_amount_chk"
  CHECK ("amount_idr" >= 0);
