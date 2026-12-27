"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PlanLimitDialog } from "@/components/billing/PlanLimitDialog";
import { InvoiceStatusBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { InputField } from "@/components/ui/Input";
import { EmptyState, ErrorBanner, LoadingSkeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/ToastRegion";
import { ApiClientError, useApiClient } from "@/hooks/useApiClient";
import { formatDateId, formatIdr } from "@/shared/format";
import type { InvoiceListResponseDto, InvoiceSummaryDto } from "@/shared/types/api";

const STATUS_FILTERS = [
  { value: "", label: "Semua" },
  { value: "DRAFT", label: "Draf" },
  { value: "SENT", label: "Terkirim" },
  { value: "PENDING_VERIFICATION", label: "Cek Bukti" },
  { value: "OVERDUE", label: "Lewat Tempo" },
  { value: "PAID", label: "Lunas" },
  { value: "VOID", label: "Dibatalkan" },
] as const;

export default function InvoicesListPage() {
  const { request } = useApiClient();
  const { notify } = useToast();

  const [items, setItems] = useState<InvoiceSummaryDto[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limitModalMessage, setLimitModalMessage] = useState<string | null>(null);

  const fetchInvoices = useCallback(
    async (opts: { cursor?: string; append?: boolean }) => {
      if (opts.append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const qs = new URLSearchParams({ limit: "20" });
        if (statusFilter) qs.set("status", statusFilter);
        if (search.trim()) qs.set("q", search.trim());
        if (opts.cursor) qs.set("cursor", opts.cursor);

        const res = await request<{ data: InvoiceListResponseDto }>(
          `/api/v1/invoices?${qs.toString()}`,
        );

        setItems((prev) => (opts.append ? [...prev, ...res.data.items] : res.data.items));
        setNextCursor(res.data.nextCursor);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof ApiClientError ? err.message : "Gagal memuat daftar tagihan.");
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [request, search, statusFilter],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchInvoices({ append: false });
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchInvoices]);

  async function handleExportCsv() {
    setExportingCsv(true);
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : "";
      const res = await fetch(`/api/v1/invoices/export.csv${qs}`, {
        credentials: "same-origin",
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: { code?: string; message?: string };
        } | null;
        if (
          res.status === 403 &&
          (body?.error?.code === "PLAN_UPGRADE_REQUIRED" || body?.error?.code === "PLAN_LIMIT_REACHED")
        ) {
          setLimitModalMessage(
            body.error.message ?? "Ekspor CSV piutang tersedia mulai paket Pro.",
          );
          return;
        }
        notify(body?.error?.message ?? "Gagal mengekspor CSV.", "error");
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `kapantransfer-invoices-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      notify("File CSV tagihan berhasil diunduh.", "success");
    } catch {
      notify("Koneksi terputus saat mengunduh CSV.", "error");
    } finally {
      setExportingCsv(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text">Daftar Tagihan</h1>
          <p className="mt-1 text-sm text-text-muted">
            Kelola seluruh invoice 1x bayar, termin DP dan pelunasan, serta status pembayaran.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            loading={exportingCsv}
            loadingLabel="Mengekspor..."
            onClick={() => void handleExportCsv()}
          >
            Ekspor CSV (Pro)
          </Button>
          <Link
            href="/invoices/new"
            className="inline-flex min-h-11 items-center justify-center rounded-[10px] bg-primary px-5 text-sm font-semibold text-on-primary transition-colors duration-150 hover:bg-primary-hover"
          >
            Buat Tagihan
          </Link>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div role="tablist" aria-label="Filter status tagihan" className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((filter) => {
            const active = statusFilter === filter.value;
            return (
              <button
                key={filter.value || "ALL"}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(filter.value)}
                className={`min-h-10 rounded-[8px] border px-3 text-xs font-semibold transition-colors duration-150 ${
                  active
                    ? "border-primary bg-primary text-on-primary"
                    : "border-border bg-surface text-text-muted hover:bg-surface-elevated hover:text-text"
                }`}
              >
                {filter.label}
              </button>
            );
          })}
        </div>

        <div className="w-full lg:max-w-xs">
          <InputField
            label="Cari nomor invoice atau klien"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Contoh: KT-2026 atau Ratna"
          />
        </div>
      </div>

      {error && (
        <ErrorBanner message={error} onRetry={() => void fetchInvoices({ append: false })} />
      )}

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : items.length === 0 ? (
        <EmptyState
          title={statusFilter || search ? "Tidak ada tagihan yang cocok" : "Belum ada tagihan"}
          description={
            statusFilter || search
              ? "Coba ubah filter status atau kata kunci pencarian Anda."
              : "Mulai buat tagihan pertama Anda lengkap dengan pengingat WhatsApp dan tautan bayar."
          }
          action={
            <Link
              href="/invoices/new"
              className="inline-flex min-h-11 items-center rounded-[10px] bg-primary px-5 text-sm font-semibold text-on-primary hover:bg-primary-hover"
            >
              Buat Tagihan
            </Link>
          }
        />
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-[14px] border border-border bg-surface md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-elevated text-xs font-semibold text-text-muted">
                <tr>
                  <th className="px-4 py-3">No. Invoice</th>
                  <th className="px-4 py-3">Klien</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Jatuh Tempo</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((inv) => (
                  <tr key={inv.id} className="hover:bg-surface-elevated/50">
                    <td className="px-4 py-3.5">
                      <Link
                        href={`/invoices/${inv.id}`}
                        className="font-mono font-bold text-text hover:text-primary hover:underline"
                      >
                        {inv.invoiceNumber}
                      </Link>
                      {inv.installmentLabel && (
                        <p className="mt-0.5 text-xs text-text-muted">{inv.installmentLabel}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-text">{inv.client.name}</p>
                      {inv.client.companyName && (
                        <p className="text-xs text-text-muted">{inv.client.companyName}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <InvoiceStatusBadge status={inv.status} />
                    </td>
                    <td className="px-4 py-3.5 text-xs text-text-muted">
                      {formatDateId(inv.dueDate)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-bold text-text tabular-nums">
                      {formatIdr(inv.totalIdr)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Link
                        href={`/invoices/${inv.id}`}
                        className="inline-flex min-h-9 items-center rounded-[8px] border border-border bg-surface px-3 text-xs font-semibold text-text hover:bg-surface-elevated"
                      >
                        Buka Detail
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {items.map((inv) => (
              <article
                key={inv.id}
                className="rounded-[14px] border border-border bg-surface p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/invoices/${inv.id}`}
                      className="font-mono text-sm font-bold text-text hover:text-primary"
                    >
                      {inv.invoiceNumber}
                    </Link>
                    {inv.installmentLabel && (
                      <p className="text-xs text-text-muted">{inv.installmentLabel}</p>
                    )}
                  </div>
                  <InvoiceStatusBadge status={inv.status} />
                </div>

                <p className="mt-2 text-sm font-medium text-text">{inv.client.name}</p>
                <div className="mt-3 flex items-baseline justify-between gap-2 border-t border-border pt-3">
                  <span className="text-xs text-text-muted">Tempo {formatDateId(inv.dueDate)}</span>
                  <span className="font-mono text-base font-bold text-text tabular-nums">
                    {formatIdr(inv.totalIdr)}
                  </span>
                </div>
                <div className="mt-3">
                  <Link
                    href={`/invoices/${inv.id}`}
                    className="inline-flex min-h-10 w-full items-center justify-center rounded-[8px] border border-border bg-surface text-xs font-semibold text-text hover:bg-surface-elevated"
                  >
                    Buka Detail Tagihan
                  </Link>
                </div>
              </article>
            ))}
          </div>

          {nextCursor && (
            <div className="flex justify-center">
              <Button
                variant="secondary"
                loading={loadingMore}
                loadingLabel="Memuat lainnya..."
                onClick={() => void fetchInvoices({ cursor: nextCursor, append: true })}
              >
                Muat Tagihan Lainnya
              </Button>
            </div>
          )}
        </>
      )}

      <PlanLimitDialog
        open={Boolean(limitModalMessage)}
        message={limitModalMessage ?? ""}
        onClose={() => setLimitModalMessage(null)}
      />
    </div>
  );
}
