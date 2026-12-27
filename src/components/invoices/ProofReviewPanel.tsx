"use client";

import { useState } from "react";
import { StatusTag } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { TextareaField } from "@/components/ui/Input";
import { useToast } from "@/components/ui/ToastRegion";
import { ApiClientError, useApiClient } from "@/hooks/useApiClient";
import { formatDateId } from "@/shared/format";
import type { InvoiceDetailDto } from "@/shared/types/api";

export interface ProofReviewPanelProps {
  invoiceId: string;
  invoiceStatus: InvoiceDetailDto["status"];
  proofs: InvoiceDetailDto["paymentProofs"];
  onUpdated: () => void;
}

export function ProofReviewPanel({
  invoiceId,
  invoiceStatus,
  proofs,
  onUpdated,
}: ProofReviewPanelProps) {
  const { request } = useApiClient();
  const { notify } = useToast();

  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [loadingUrlId, setLoadingUrlId] = useState<string | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectError, setRejectError] = useState<string | undefined>(undefined);
  const [rejecting, setRejecting] = useState(false);

  async function handleFetchSignedUrl(proofId: string) {
    setLoadingUrlId(proofId);
    try {
      const res = await request<{ url?: string; data?: { url: string } }>(
        `/api/v1/invoices/${invoiceId}/proofs/${proofId}/signed-url`,
      );
      const resolvedUrl = res.url ?? res.data?.url;
      if (!resolvedUrl) {
        notify("Tautan pratinjau bukti tidak tersedia.", "error");
        return;
      }
      setSignedUrls((prev) => ({ ...prev, [proofId]: resolvedUrl }));
    } catch (err: unknown) {
      notify(
        err instanceof ApiClientError ? err.message : "Gagal memuat tautan bukti transfer.",
        "error",
      );
    } finally {
      setLoadingUrlId(null);
    }
  }

  async function handleApproveProof(proofId: string) {
    setApprovingId(proofId);
    try {
      await request(`/api/v1/invoices/${invoiceId}/mark-paid`, {
        method: "POST",
        body: { paymentMethod: "MANUAL_TRANSFER", proofId },
      });
      notify("Bukti transfer disetujui dan tagihan ditandai lunas.", "success");
      onUpdated();
    } catch (err: unknown) {
      notify(err instanceof ApiClientError ? err.message : "Gagal menyetujui bukti.", "error");
    } finally {
      setApprovingId(null);
    }
  }

  async function handleRejectProof() {
    if (!rejectTargetId) return;
    if (rejectReason.trim().length < 3) {
      setRejectError("Tuliskan alasan penolakan minimal 3 karakter agar klien mengerti.");
      return;
    }
    setRejectError(undefined);
    setRejecting(true);
    try {
      await request(`/api/v1/invoices/${invoiceId}/reject-proof`, {
        method: "POST",
        body: { proofId: rejectTargetId, reason: rejectReason.trim() },
      });
      notify("Bukti transfer ditolak. Klien dapat mengunggah ulang bukti yang benar.", "info");
      setRejectTargetId(null);
      setRejectReason("");
      onUpdated();
    } catch (err: unknown) {
      notify(err instanceof ApiClientError ? err.message : "Gagal menolak bukti.", "error");
    } finally {
      setRejecting(false);
    }
  }

  if (proofs.length === 0) {
    return (
      <p className="text-sm text-text-muted">
        Belum ada bukti transfer yang diunggah oleh klien melalui tautan tagihan publik.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {proofs.map((proof) => {
        const previewUrl = signedUrls[proof.id];
        const isImage = proof.mimeType.startsWith("image/");
        const sizeKb = Math.max(1, Math.round(proof.sizeBytes / 1024));

        return (
          <div
            key={proof.id}
            className="rounded-[12px] border border-border bg-bg p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <StatusTag
                  tone={
                    proof.reviewStatus === "APPROVED"
                      ? "success"
                      : proof.reviewStatus === "REJECTED"
                        ? "danger"
                        : "warning"
                  }
                >
                  {proof.reviewStatus === "APPROVED"
                    ? "Disetujui"
                    : proof.reviewStatus === "REJECTED"
                      ? "Ditolak"
                      : "Menunggu Verifikasi"}
                </StatusTag>
                <span className="font-mono text-xs text-text-muted">
                  {proof.mimeType} ({sizeKb} KB)
                </span>
              </div>
              <span className="text-xs text-text-muted">{formatDateId(proof.createdAt)}</span>
            </div>

            {proof.payerNote && (
              <p className="mt-2 text-sm text-text">
                <span className="font-semibold">Catatan klien:</span> {proof.payerNote}
              </p>
            )}

            {proof.rejectionReason && (
              <p className="mt-2 text-xs font-medium text-danger">
                Alasan ditolak: {proof.rejectionReason}
              </p>
            )}

            {previewUrl && (
              <div className="mt-3 overflow-hidden rounded-[10px] border border-border bg-surface p-3">
                {isImage ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={previewUrl}
                    alt="Pratinjau bukti transfer klien"
                    width={640}
                    height={400}
                    className="max-h-96 w-auto rounded-[6px] object-contain"
                  />
                ) : (
                  <a
                    href={previewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-10 items-center rounded-[8px] border border-border px-3 text-sm font-semibold text-primary hover:bg-surface-elevated"
                  >
                    Buka Dokumen PDF Bukti Transfer
                  </a>
                )}
              </div>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                loading={loadingUrlId === proof.id}
                loadingLabel="Membuka..."
                onClick={() => void handleFetchSignedUrl(proof.id)}
              >
                {previewUrl ? "Muat Ulang Pratinjau" : "Lihat Bukti Aman"}
              </Button>

              {proof.reviewStatus === "PENDING" && invoiceStatus === "PENDING_VERIFICATION" && (
                <>
                  <Button
                    variant="primary"
                    size="sm"
                    loading={approvingId === proof.id}
                    loadingLabel="Mengonfirmasi..."
                    onClick={() => void handleApproveProof(proof.id)}
                  >
                    Setujui & Tandai Lunas
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      setRejectTargetId(proof.id);
                      setRejectReason("");
                      setRejectError(undefined);
                    }}
                  >
                    Tolak Bukti
                  </Button>
                </>
              )}
            </div>
          </div>
        );
      })}

      <ConfirmDialog
        open={Boolean(rejectTargetId)}
        title="Tolak bukti transfer ini?"
        description="Status tagihan akan dikembalikan ke Terkirim / Lewat Tempo agar klien dapat mengunggah bukti yang valid."
        confirmLabel="Tolak Bukti"
        confirmVariant="danger"
        loading={rejecting}
        onConfirm={() => void handleRejectProof()}
        onClose={() => setRejectTargetId(null)}
      >
        <TextareaField
          label="Alasan penolakan"
          requiredMark
          rows={3}
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          error={rejectError}
          placeholder="Contoh: Nominal pada struk kurang Rp 500.000 atau gambar buram."
        />
      </ConfirmDialog>
    </div>
  );
}
