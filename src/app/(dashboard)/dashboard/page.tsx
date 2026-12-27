"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CountUpNumber } from "@/components/motion/CountUpNumber";
import { InvoiceStatusBadge } from "@/components/ui/Badge";
import { Card, EmptyState, ErrorBanner, LoadingSkeleton } from "@/components/ui/States";
import { ApiClientError, useApiClient } from "@/hooks/useApiClient";
import { formatDateId, formatIdr } from "@/shared/format";
import type { InvoiceListResponseDto } from "@/shared/types/api";

export default function DashboardPage() {
  const { request } = useApiClient();
  const [data, setData] = useState<InvoiceListResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null);

  const [reloadTick, setReloadTick] = useState(0);

  const reloadDashboard = useCallback(() => {
    setLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let active = true;
    request<{ data: InvoiceListResponseDto }>("/api/v1/invoices?limit=20")
      .then((res) => {
        if (active) {
          setData(res.data);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!active || (err instanceof DOMException && err.name === "AbortError")) return;
        if (err instanceof ApiClientError) {
          setError({ message: err.message, requestId: err.requestId });
        } else {
          setError({ message: "Gagal memuat ringkasan piutang." });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [request, reloadTick]);

  if (loading) {
    return <LoadingSkeleton rows={5} />;
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight text-text">Ringkasan Piutang</h1>
        <ErrorBanner
          message={error?.message ?? "Data ringkasan belum tersedia."}
          requestId={error?.requestId}
          onRetry={reloadDashboard}
        />
      </div>
    );
  }

  const actionableInvoices = data.items.filter((inv) =>
    ["PENDING_VERIFICATION", "OVERDUE", "SENT", "DRAFT"].includes(inv.status),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text">Ringkasan Piutang</h1>
          <p className="mt-1 text-sm text-text-muted">
            Pantau tagihan berjalan, bukti transfer masuk, dan jadwal penagihan hari ini.
          </p>
        </div>
        <Link
          href="/invoices/new"
          className="inline-flex min-h-11 items-center justify-center rounded-[10px] bg-primary px-5 text-sm font-semibold text-on-primary transition-colors duration-150 hover:bg-primary-hover"
        >
          Buat Tagihan
        </Link>
      </div>

      {/* 3 Primary Receivables KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-xs font-semibold text-text-muted">Total Tertunda</p>
          <p className="mt-2 font-mono text-2xl font-extrabold text-text tabular-nums">
            <CountUpNumber value={data.summary.pendingTotalIdr} format="idr" />
          </p>
          <p className="mt-1 text-xs text-text-muted tabular-nums">
            {data.summary.pendingCount} tagihan menunggu pembayaran atau verifikasi
          </p>
        </Card>

        <Card>
          <p className="text-xs font-semibold text-danger">Lewat Jatuh Tempo</p>
          <p className="mt-2 font-mono text-2xl font-extrabold text-danger tabular-nums">
            <CountUpNumber value={data.summary.overdueTotalIdr} format="idr" />
          </p>
          <p className="mt-1 text-xs text-text-muted tabular-nums">
            {data.summary.overdueCount} tagihan butuh tindak lanjut segera
          </p>
        </Card>

        <Card>
          <p className="text-xs font-semibold text-success">Cair Bulan Ini</p>
          <p className="mt-2 font-mono text-2xl font-extrabold text-success tabular-nums">
            <CountUpNumber value={data.summary.paidThisMonthTotalIdr} format="idr" />
          </p>
          <p className="mt-1 text-xs text-text-muted tabular-nums">
            {data.summary.paidThisMonthCount} tagihan telah dikonfirmasi lunas
          </p>
        </Card>
      </div>

      {/* Actionable Queue */}
      <section aria-labelledby="queue-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="queue-heading" className="text-lg font-bold text-text">
            Perlu tindakan
          </h2>
          <Link href="/invoices" className="text-sm font-semibold text-primary hover:underline">
            Lihat semua tagihan
          </Link>
        </div>

        {actionableInvoices.length === 0 ? (
          <EmptyState
            title="Belum ada tagihan yang menunggu tindakan"
            description="Buat tagihan pertama Anda dalam 60 detik, lengkap dengan jadwal pengingat WhatsApp dan halaman bayar untuk klien."
            action={
              <Link
                href="/invoices/new"
                className="inline-flex min-h-11 items-center rounded-[10px] bg-primary px-5 text-sm font-semibold text-on-primary hover:bg-primary-hover"
              >
                Buat Tagihan Pertama
              </Link>
            }
          />
        ) : (
          <div className="divide-y divide-border overflow-hidden rounded-[14px] border border-border bg-surface">
            {actionableInvoices.slice(0, 8).map((inv) => (
              <div
                key={inv.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/invoices/${inv.id}`}
                      className="font-mono text-sm font-bold text-text hover:text-primary hover:underline"
                    >
                      {inv.invoiceNumber}
                    </Link>
                    <InvoiceStatusBadge status={inv.status} />
                    {inv.installmentLabel && (
                      <span className="rounded-[6px] border border-border bg-surface-elevated px-2 py-0.5 text-xs font-medium text-text-muted">
                        {inv.installmentLabel}
                      </span>
                    )}
                  </div>
                  <p className="truncate text-sm text-text">
                    {inv.client.name}
                    {inv.client.companyName ? ` (${inv.client.companyName})` : ""}
                  </p>
                  <p className="text-xs text-text-muted">
                    Jatuh tempo: {formatDateId(inv.dueDate)}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-4 sm:justify-end">
                  <p className="font-mono text-base font-bold text-text tabular-nums">
                    {formatIdr(inv.totalIdr)}
                  </p>
                  <Link
                    href={`/invoices/${inv.id}`}
                    className="inline-flex min-h-10 shrink-0 items-center rounded-[8px] border border-border bg-surface px-3.5 text-xs font-semibold text-text transition-colors duration-150 hover:bg-surface-elevated"
                  >
                    {inv.status === "PENDING_VERIFICATION" ? "Verifikasi Bukti" : "Kelola"}
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
