import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { ThemeToggle } from "@/components/brand/ThemeToggle";
import { ProofUploader } from "@/components/invoices/ProofUploader";
import { PublicBankCopyList } from "@/components/invoices/PublicBankCopyList";
import { LottiePlayer } from "@/components/motion/LottiePlayer";
import { InvoiceStatusBadge } from "@/components/ui/Badge";
import { getPublicInvoiceByToken } from "@/server/domains/invoices";
import { AppError } from "@/server/errors";
import { formatDateId, formatIdr } from "@/shared/format";
import type { BankAccountDto } from "@/shared/types/api";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await params;
  try {
    const invoice = await getPublicInvoiceByToken(token);
    return {
      title: `Tagihan ${invoice.invoiceNumber} dari ${invoice.workspace.name}`,
      description: `Rincian tagihan ${invoice.invoiceNumber} senilai ${formatIdr(invoice.totalIdr)}.`,
      robots: { index: false, follow: false },
    };
  } catch {
    return {
      title: "Tagihan Tidak Ditemukan",
      robots: { index: false, follow: false },
    };
  }
}

export default async function PublicInvoicePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  let invoice: Awaited<ReturnType<typeof getPublicInvoiceByToken>>;
  try {
    invoice = await getPublicInvoiceByToken(token);
  } catch (error) {
    if (error instanceof AppError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  const bankAccounts: BankAccountDto[] = Array.isArray(invoice.workspace.bankAccounts)
    ? (invoice.workspace.bankAccounts as unknown as BankAccountDto[])
    : [];

  const canUploadProof = invoice.status === "SENT" || invoice.status === "OVERDUE";
  const pdfHref = `/api/v1/public/invoices/${encodeURIComponent(token)}/pdf`;

  return (
    <div className="min-h-screen bg-bg px-4 py-6 text-text sm:px-6 sm:py-10">
      <div className="mx-auto max-w-[640px] space-y-5">
        {/* Top bar */}
        <header className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-text-muted">TAGIHAN RESMI</p>
            <p className="text-lg font-extrabold text-text">{invoice.workspace.name}</p>
          </div>
          <ThemeToggle />
        </header>

        {/* Main Invoice Sheet */}
        <main className="rounded-[18px] border border-border bg-surface p-5 sm:p-7">
          {/* Header status & total */}
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-5">
            <div>
              <h1 className="font-mono text-lg font-extrabold text-text sm:text-xl">
                {invoice.invoiceNumber}
              </h1>
              {invoice.installmentLabel && (
                <p className="mt-0.5 text-xs font-medium text-text-muted">
                  {invoice.installmentLabel}
                </p>
              )}
              <p className="mt-2 text-xs text-text-muted">
                Kepada: <strong className="text-text">{invoice.client.name}</strong>
                {invoice.client.companyName ? ` (${invoice.client.companyName})` : ""}
              </p>
            </div>
            <InvoiceStatusBadge status={invoice.status} />
          </div>

          <div className="mt-5 rounded-[14px] border border-border bg-bg p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-xs font-semibold text-text-muted">
                {invoice.status === "PAID" ? "Total Dibayar" : "Total yang Harus Dibayar"}
              </span>
              <span className="font-mono text-2xl font-extrabold text-primary tabular-nums sm:text-3xl">
                {formatIdr(invoice.totalIdr)}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-text-muted">
              {invoice.status === "PAID" && invoice.paidAt
                ? `Dikonfirmasi lunas pada ${formatDateId(invoice.paidAt, invoice.workspace.timezone)}`
                : `Jatuh tempo: ${formatDateId(invoice.dueDate, invoice.workspace.timezone)}`}
            </p>
          </div>

          {/* Paid Receipt Banner */}
          {invoice.status === "PAID" && (
            <div
              role="status"
              className="mt-5 flex items-center gap-3.5 rounded-[12px] border border-success/45 bg-surface-elevated p-4 text-sm"
            >
              <LottiePlayer src="/animations/success-check.json" size={48} />
              <div>
                <p className="font-bold text-success">Tagihan ini sudah lunas</p>
                <p className="mt-1 text-text-muted">
                  Terima kasih atas pembayaran Anda. Anda dapat mengunduh salinan tanda terima PDF di
                  bawah ini untuk keperluan arsip.
                </p>
              </div>
            </div>
          )}

          {/* Pending Verification Banner */}
          {invoice.status === "PENDING_VERIFICATION" && (
            <div
              role="status"
              className="mt-5 rounded-[12px] border border-warning/45 bg-surface-elevated p-4 text-sm"
            >
              <p className="font-bold text-warning">Bukti transfer sedang diverifikasi</p>
              <p className="mt-1 text-text-muted">
                Bukti transfer Anda telah diterima dan sedang dicek oleh {invoice.workspace.name}.
              </p>
            </div>
          )}

          {/* Rejected proof alert */}
          {invoice.latestProof?.reviewStatus === "REJECTED" && canUploadProof && (
            <div
              role="alert"
              className="mt-5 rounded-[12px] border border-danger/45 bg-surface-elevated p-4 text-sm"
            >
              <p className="font-bold text-danger">Bukti transfer sebelumnya perlu diunggah ulang</p>
              {invoice.latestProof.rejectionReason && (
                <p className="mt-1 text-text-muted">
                  Catatan: {invoice.latestProof.rejectionReason}
                </p>
              )}
            </div>
          )}

          {/* Line Items */}
          <section aria-label="Rincian item tagihan" className="mt-6">
            <h2 className="text-sm font-bold text-text">Rincian Tagihan</h2>
            <div className="mt-3 divide-y divide-border border-y border-border">
              {invoice.items.map((item, idx) => (
                <div key={idx} className="flex items-start justify-between gap-4 py-3 text-sm">
                  <div>
                    <p className="font-medium text-text">{item.description}</p>
                    <p className="text-xs text-text-muted tabular-nums">
                      {item.quantity} × {formatIdr(item.unitPriceIdr)}
                    </p>
                  </div>
                  <p className="shrink-0 font-mono font-semibold text-text tabular-nums">
                    {formatIdr(item.lineTotalIdr)}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-3 space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-text-muted">Subtotal</span>
                <span className="font-mono tabular-nums">{formatIdr(invoice.subtotalIdr)}</span>
              </div>
              {invoice.discountIdr > 0 && (
                <div className="flex justify-between">
                  <span className="text-text-muted">Diskon</span>
                  <span className="font-mono text-danger tabular-nums">
                    - {formatIdr(invoice.discountIdr)}
                  </span>
                </div>
              )}
              {invoice.taxIdr > 0 && (
                <div className="flex justify-between">
                  <span className="text-text-muted">Pajak</span>
                  <span className="font-mono tabular-nums">+ {formatIdr(invoice.taxIdr)}</span>
                </div>
              )}
            </div>

            {invoice.notes && (
              <p className="mt-4 rounded-[10px] border border-border bg-bg p-3 text-xs leading-relaxed text-text-muted">
                <strong className="text-text">Catatan:</strong> {invoice.notes}
              </p>
            )}
          </section>

          {/* Action Buttons: Instant BYO Payment & PDF */}
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            {invoice.byoPaymentUrl && canUploadProof && (
              <a
                href={invoice.byoPaymentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 flex-1 items-center justify-center rounded-[10px] bg-primary px-4 text-sm font-semibold text-on-primary transition-colors duration-150 hover:bg-primary-hover"
              >
                Bayar Instan (QRIS / Virtual Account)
              </a>
            )}
            <a
              href={pdfHref}
              download
              className="inline-flex min-h-12 flex-1 items-center justify-center rounded-[10px] border border-border bg-surface px-4 text-sm font-semibold text-text transition-colors duration-150 hover:bg-surface-elevated"
            >
              Unduh PDF Tagihan
            </a>
          </div>

          {/* Bank Accounts Copy Section */}
          {invoice.status !== "PAID" && invoice.status !== "VOID" && (
            <section aria-label="Transfer Bank" className="mt-6 border-t border-border pt-6">
              <h2 className="text-sm font-bold text-text">Transfer ke rekening berikut</h2>
              <p className="mt-1 text-xs text-text-muted">
                Salin nomor rekening dalam 1 klik lalu unggah bukti transfer di bawah ini.
              </p>
              <div className="mt-3">
                <PublicBankCopyList bankAccounts={bankAccounts} />
              </div>
            </section>
          )}

          {/* Proof Uploader */}
          {canUploadProof && (
            <section aria-label="Konfirmasi pembayaran" className="mt-6 border-t border-border pt-6">
              <h2 className="text-sm font-bold text-text">Sudah transfer? Unggah bukti bayar</h2>
              <p className="mt-1 text-xs text-text-muted">
                Begitu bukti diverifikasi, pengingat tagihan akan berhenti otomatis.
              </p>
              <div className="mt-4">
                <ProofUploader token={token} />
              </div>
            </section>
          )}
        </main>

        {/* Free-tier Watermark ONLY when hasWatermark is true */}
        {invoice.workspace.hasWatermark && (
          <footer className="flex items-center justify-center gap-2 py-2 text-xs text-text-muted opacity-80">
            <BrandLogo variant="mono" size={18} />
            <span>Diterbitkan dengan KapanTransfer</span>
          </footer>
        )}
      </div>
    </div>
  );
}
