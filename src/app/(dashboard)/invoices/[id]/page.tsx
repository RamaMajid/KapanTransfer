"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { PlanLimitDialog } from "@/components/billing/PlanLimitDialog";
import { ProofReviewPanel } from "@/components/invoices/ProofReviewPanel";
import { InvoiceStatusBadge, StatusTag } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Card, ErrorBanner, LoadingSkeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/ToastRegion";
import { ApiClientError, useApiClient } from "@/hooks/useApiClient";
import { useCopyToClipboard } from "@/hooks/useCopyToClipboard";
import { formatDateId, formatIdr } from "@/shared/format";
import type { InvoiceDetailDto } from "@/shared/types/api";

function formatOffsetLabel(offsetDays: number): string {
  if (offsetDays === 999) return "Pengingat Manual";
  if (offsetDays === 0) return "Hari H Jatuh Tempo";
  if (offsetDays < 0) return `H${offsetDays}`;
  return `H+${offsetDays}`;
}

export default function InvoiceDetailPage() {
  const params = useParams<{ id: string }>();
  const invoiceId = params.id;
  const { request } = useApiClient();
  const { notify } = useToast();
  const { copiedKey, announcement, copy } = useCopyToClipboard();

  const [invoice, setInvoice] = useState<InvoiceDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; status?: number } | null>(null);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmMarkPaid, setConfirmMarkPaid] = useState(false);
  const [confirmVoid, setConfirmVoid] = useState(false);
  const [limitModalMessage, setLimitModalMessage] = useState<string | null>(null);

  const [reloadTick, setReloadTick] = useState(0);

  const loadDetail = useCallback(() => {
    setLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let active = true;
    request<{ data: InvoiceDetailDto }>(`/api/v1/invoices/${invoiceId}`)
      .then((res) => {
        if (active) {
          setInvoice(res.data);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!active || (err instanceof DOMException && err.name === "AbortError")) return;
        if (err instanceof ApiClientError) {
          setError({ message: err.message, status: err.status });
        } else {
          setError({ message: "Gagal memuat detail tagihan." });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [invoiceId, request, reloadTick]);

  async function handlePublishDraft() {
    setBusyAction("publish");
    try {
      await request(`/api/v1/invoices/${invoiceId}/send`, { method: "POST" });
      notify("Tagihan diterbitkan dan jadwal pengingat aktif.", "success");
      void loadDetail();
    } catch (err: unknown) {
      if (err instanceof ApiClientError && err.code === "PLAN_LIMIT_REACHED") {
        setLimitModalMessage(err.message);
      } else {
        notify(err instanceof ApiClientError ? err.message : "Gagal menerbitkan draf.", "error");
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleManualReminder() {
    setBusyAction("remind");
    try {
      await request(`/api/v1/invoices/${invoiceId}/reminders/send-now`, { method: "POST" });
      notify("Pengingat manual dimasukkan ke antrean pengiriman.", "success");
      void loadDetail();
    } catch (err: unknown) {
      notify(err instanceof ApiClientError ? err.message : "Gagal mengirim pengingat.", "error");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleTogglePause() {
    if (!invoice) return;
    setBusyAction("pause");
    try {
      await request(`/api/v1/invoices/${invoiceId}`, {
        method: "PATCH",
        body: { remindersPaused: !invoice.remindersPaused },
      });
      notify(
        invoice.remindersPaused
          ? "Jadwal pengingat otomatis dilanjutkan."
          : "Jadwal pengingat otomatis dijeda.",
        "info",
      );
      void loadDetail();
    } catch (err: unknown) {
      notify(err instanceof ApiClientError ? err.message : "Gagal mengubah status pengingat.", "error");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleMarkPaid() {
    setBusyAction("paid");
    try {
      await request(`/api/v1/invoices/${invoiceId}/mark-paid`, {
        method: "POST",
        body: { paymentMethod: "MANUAL_TRANSFER" },
      });
      notify("Tagihan ditandai lunas. Seluruh pengingat tersisa otomatis dibatalkan.", "success");
      setConfirmMarkPaid(false);
      void loadDetail();
    } catch (err: unknown) {
      notify(err instanceof ApiClientError ? err.message : "Gagal menandai lunas.", "error");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleVoid() {
    setBusyAction("void");
    try {
      await request(`/api/v1/invoices/${invoiceId}`, { method: "DELETE" });
      notify("Tagihan dibatalkan.", "info");
      setConfirmVoid(false);
      void loadDetail();
    } catch (err: unknown) {
      notify(err instanceof ApiClientError ? err.message : "Gagal membatalkan tagihan.", "error");
    } finally {
      setBusyAction(null);
    }
  }

  if (loading) {
    return <LoadingSkeleton rows={6} />;
  }

  if (error || !invoice) {
    return (
      <div className="space-y-4">
        <Link href="/invoices" className="text-sm font-semibold text-primary hover:underline">
          Kembali ke daftar tagihan
        </Link>
        <ErrorBanner
          message={error?.message ?? "Tagihan tidak ditemukan."}
          onRetry={error?.status === 404 ? undefined : () => void loadDetail()}
        />
      </div>
    );
  }

  const canMarkPaid = ["SENT", "PENDING_VERIFICATION", "OVERDUE"].includes(invoice.status);
  const canRemind = ["SENT", "OVERDUE"].includes(invoice.status);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-xs font-semibold text-text-muted">
            <Link href="/invoices" className="hover:text-primary hover:underline">
              Tagihan
            </Link>{" "}
            / {invoice.invoiceNumber}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            <h1 className="font-mono text-2xl font-extrabold tracking-tight text-text">
              {invoice.invoiceNumber}
            </h1>
            <InvoiceStatusBadge status={invoice.status} />
            {invoice.installmentLabel && <StatusTag>{invoice.installmentLabel}</StatusTag>}
          </div>
          <p className="mt-1 text-sm text-text-muted">
            Klien: <strong className="text-text">{invoice.client.name}</strong>
            {invoice.client.companyName ? ` (${invoice.client.companyName})` : ""} · Jatuh tempo{" "}
            {formatDateId(invoice.dueDate)}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {invoice.status === "DRAFT" && (
            <Button
              variant="primary"
              loading={busyAction === "publish"}
              loadingLabel="Menerbitkan..."
              onClick={() => void handlePublishDraft()}
            >
              Terbitkan Tagihan
            </Button>
          )}
          {canMarkPaid && (
            <Button variant="primary" onClick={() => setConfirmMarkPaid(true)}>
              Tandai Lunas
            </Button>
          )}
          {invoice.status !== "DRAFT" && (
            <a
              href={invoice.whatsappOneClickUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-border bg-surface px-4 text-sm font-semibold text-text transition-colors duration-150 hover:bg-surface-elevated"
            >
              Kirim via 1-Click WA
            </a>
          )}
          {canRemind && (
            <Button
              variant="secondary"
              loading={busyAction === "remind"}
              loadingLabel="Mengantre..."
              onClick={() => void handleManualReminder()}
            >
              Kirim Pengingat Sekarang
            </Button>
          )}
        </div>
      </div>

      {/* Shareable Public Link Bar */}
      {invoice.status !== "DRAFT" && (
        <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-text-muted">Tautan halaman tagihan publik</p>
            <p className="mt-0.5 truncate font-mono text-xs text-text">{invoice.publicUrl}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void copy(invoice.publicUrl, "pub-url", "Tautan tagihan")}
            >
              {copiedKey === "pub-url" ? "Tautan Tersalin" : "Salin Tautan"}
            </Button>
            <a
              href={invoice.publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-10 items-center rounded-[8px] border border-border bg-surface px-3 text-xs font-semibold text-text hover:bg-surface-elevated"
            >
              Pratinjau Halaman Klien
            </a>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Line Items + Proof Review */}
        <div className="space-y-6 lg:col-span-7">
          <Card>
            <h2 className="text-base font-bold text-text">Rincian Tagihan</h2>
            <div className="mt-4 divide-y divide-border">
              {invoice.items.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-4 py-3 text-sm">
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

            <div className="mt-4 space-y-1.5 border-t border-border pt-4 text-sm">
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
              <div className="flex items-baseline justify-between border-t border-border pt-3">
                <span className="font-bold text-text">Total</span>
                <span className="font-mono text-xl font-extrabold text-primary tabular-nums">
                  {formatIdr(invoice.totalIdr)}
                </span>
              </div>
            </div>

            {invoice.notes && (
              <div className="mt-4 rounded-[10px] border border-border bg-bg p-3 text-xs text-text-muted">
                <p className="font-semibold text-text">Catatan:</p>
                <p className="mt-1 whitespace-pre-line">{invoice.notes}</p>
              </div>
            )}
          </Card>

          <Card>
            <h2 className="text-base font-bold text-text">Bukti Transfer Klien</h2>
            <div className="mt-4">
              <ProofReviewPanel
                invoiceId={invoice.id}
                invoiceStatus={invoice.status}
                proofs={invoice.paymentProofs}
                onUpdated={() => void loadDetail()}
              />
            </div>
          </Card>
        </div>

        {/* Right: Reminder Timeline & Controls */}
        <div className="space-y-6 lg:col-span-5">
          <Card>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-text">Jadwal & Riwayat Pengingat</h2>
              {invoice.status !== "PAID" && invoice.status !== "VOID" && (
                <Button
                  variant="secondary"
                  size="sm"
                  loading={busyAction === "pause"}
                  onClick={() => void handleTogglePause()}
                >
                  {invoice.remindersPaused ? "Lanjutkan" : "Jeda"}
                </Button>
              )}
            </div>
            <p className="mt-1 text-xs text-text-muted">
              Nada aktif: <strong className="text-text">{invoice.reminderTone}</strong>
              {invoice.remindersPaused ? " (Pengingat otomatis sedang dijeda)" : ""}
            </p>

            {invoice.reminders.length === 0 ? (
              <p className="mt-4 text-sm text-text-muted">
                Jadwal pengingat akan dibuat otomatis saat tagihan diterbitkan.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-border">
                {invoice.reminders.map((job) => (
                  <li key={job.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                    <div>
                      <p className="font-semibold text-text">
                        {formatOffsetLabel(job.offsetDays)} · {job.channel}
                      </p>
                      <p className="text-text-muted">{formatDateId(job.scheduledAt)}</p>
                    </div>
                    <StatusTag
                      tone={
                        job.status === "SENT" || job.status === "DELIVERED" || job.status === "READ"
                          ? "success"
                          : job.status === "FAILED"
                            ? "danger"
                            : job.status === "PENDING"
                              ? "warning"
                              : "neutral"
                      }
                    >
                      {job.status}
                    </StatusTag>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <h2 className="text-base font-bold text-text">Teks 1-Click WhatsApp</h2>
            <p className="mt-2 whitespace-pre-line rounded-[10px] border border-border bg-bg p-3 text-xs leading-relaxed text-text">
              {invoice.whatsappPreviewText}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  void copy(invoice.whatsappPreviewText, "wa-text", "Teks pesan WhatsApp")
                }
              >
                {copiedKey === "wa-text" ? "Tersalin" : "Salin Pesan"}
              </Button>
              {invoice.status !== "PAID" && invoice.status !== "VOID" && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmVoid(true)}
                  className="text-danger hover:text-danger"
                >
                  Batalkan Tagihan
                </Button>
              )}
            </div>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmMarkPaid}
        title="Konfirmasi tagihan sudah lunas?"
        description={`Menandai ${invoice.invoiceNumber} (${formatIdr(invoice.totalIdr)}) sebagai lunas akan otomatis membatalkan seluruh pengingat yang masih terjadwal.`}
        confirmLabel="Ya, Tandai Lunas"
        loading={busyAction === "paid"}
        onConfirm={() => void handleMarkPaid()}
        onClose={() => setConfirmMarkPaid(false)}
      />

      <ConfirmDialog
        open={confirmVoid}
        title="Batalkan tagihan ini?"
        description={`Tagihan ${invoice.invoiceNumber} akan berubah status menjadi Dibatalkan (VOID) dan seluruh pengingat otomatis akan dihentikan.`}
        confirmLabel="Ya, Batalkan Tagihan"
        confirmVariant="danger"
        loading={busyAction === "void"}
        onConfirm={() => void handleVoid()}
        onClose={() => setConfirmVoid(false)}
      />

      <PlanLimitDialog
        open={Boolean(limitModalMessage)}
        message={limitModalMessage ?? ""}
        onClose={() => setLimitModalMessage(null)}
      />

      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}
