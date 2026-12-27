"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { PricingTable } from "@/components/billing/PricingTable";
import { UsageMeter } from "@/components/billing/UsageMeter";
import { StatusTag } from "@/components/ui/Badge";
import { Card, ErrorBanner, LoadingSkeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/ToastRegion";
import { ApiClientError, useApiClient } from "@/hooks/useApiClient";
import { formatDateId, formatIdr } from "@/shared/format";
import type { PlanCode } from "@/shared/schemas/common";
import type { BillingSummaryDto } from "@/shared/types/api";

function BillingPageInner() {
  const searchParams = useSearchParams();
  const checkoutRef = searchParams.get("checkout_ref");
  const { request } = useApiClient();
  const { notify } = useToast();

  const [summary, setSummary] = useState<BillingSummaryDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; status?: number } | null>(null);
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [pendingCheckout, setPendingCheckout] = useState<{
    providerRef: string;
    planCode: string;
    amountIdr: number;
    checkoutUrl: string;
  } | null>(null);

  const [reloadTick, setReloadTick] = useState(0);

  const reloadBilling = useCallback(() => {
    setLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let active = true;
    request<{ data: BillingSummaryDto }>("/api/v1/billing/summary")
      .then((res) => {
        if (active) {
          setSummary(res.data);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!active || (err instanceof DOMException && err.name === "AbortError")) return;
        if (err instanceof ApiClientError) {
          setError({ message: err.message, status: err.status });
        } else {
          setError({ message: "Gagal memuat ringkasan paket dan kuota." });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [request, reloadTick]);

  async function handleSelectPlan(
    planCode: Exclude<PlanCode, "FREE">,
    isFoundingMember: boolean,
  ) {
    setLoadingPlan(isFoundingMember ? "FOUNDING" : planCode);
    try {
      const res = await request<{
        data: {
          providerRef: string;
          planCode: string;
          amountIdr: number;
          checkoutUrl: string;
        };
      }>("/api/v1/billing/checkout", {
        method: "POST",
        body: { planCode, isFoundingMember },
      });

      setPendingCheckout(res.data);
      notify("Tautan pembayaran langganan siap dibuka.", "success");
    } catch (err: unknown) {
      notify(
        err instanceof ApiClientError ? err.message : "Gagal menyiapkan checkout langganan.",
        "error",
      );
    } finally {
      setLoadingPlan(null);
    }
  }

  if (loading) {
    return <LoadingSkeleton rows={4} />;
  }

  if (error || !summary) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight text-text">Paket & Kuota</h1>
        <ErrorBanner
          message={error?.message ?? "Data paket belum tersedia."}
          onRetry={error?.status === 403 ? undefined : reloadBilling}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-text">Paket & Kuota</h1>
        <p className="mt-1 text-sm text-text-muted">
          Pantau pemakaian invoice aktif dan kuota pesan WhatsApp bulan berjalan (periode{" "}
          <span className="font-mono">{summary.usage.periodYm}</span> WIB).
        </p>
      </div>

      {checkoutRef && (
        <div
          role="status"
          className="rounded-[12px] border border-primary/40 bg-surface p-4 text-sm"
        >
          <p className="font-bold text-primary">Referensi checkout tercatat</p>
          <p className="mt-1 text-text-muted">
            Kode referensi <span className="font-mono text-text">{checkoutRef}</span> menunggu
            konfirmasi webhook pembayaran. Status paket akan diperbarui otomatis setelah pembayaran
            terverifikasi.
          </p>
        </div>
      )}

      {pendingCheckout && (
        <div
          role="status"
          className="rounded-[12px] border border-accent/60 bg-surface p-4 text-sm"
        >
          <p className="font-bold text-text">Sesi checkout siap dilanjutkan</p>
          <p className="mt-1 text-text-muted">
            Paket <strong className="text-text">{pendingCheckout.planCode}</strong> senilai{" "}
            <strong className="font-mono text-text tabular-nums">
              {formatIdr(pendingCheckout.amountIdr)}
            </strong>{" "}
            (Ref: <span className="font-mono">{pendingCheckout.providerRef}</span>).
          </p>
          <div className="mt-3">
            <a
              href={pendingCheckout.checkoutUrl}
              className="inline-flex min-h-10 items-center rounded-[8px] bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover"
            >
              Lanjut ke Halaman Pembayaran
            </a>
          </div>
        </div>
      )}

      {/* Current Plan + Usage Meters */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <p className="text-xs font-semibold text-text-muted">Paket aktif</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <p className="text-2xl font-extrabold text-text">
              {summary.entitlements.displayName}
            </p>
            <StatusTag tone="primary">{summary.planCode}</StatusTag>
            {summary.subscription?.isFoundingMember && (
              <StatusTag tone="warning">Founding Member</StatusTag>
            )}
          </div>
          <p className="mt-2 font-mono text-sm font-semibold text-text-muted tabular-nums">
            {formatIdr(summary.entitlements.monthlyPriceIdr)} / bulan
          </p>
          {summary.subscription?.currentPeriodEnd && (
            <p className="mt-3 text-xs text-text-muted">
              Aktif hingga {formatDateId(summary.subscription.currentPeriodEnd)}
            </p>
          )}
        </Card>

        <Card className="space-y-4 lg:col-span-7">
          <UsageMeter
            label="Invoice aktif bulan ini"
            used={summary.usage.activeInvoicesCount}
            limit={summary.entitlements.maxActiveInvoicesPerMonth}
          />
          <UsageMeter
            label="Pesan WhatsApp Cloud API bulan ini"
            used={summary.usage.waMessagesSent}
            limit={summary.entitlements.maxWaCloudMessagesPerMonth}
            emptyHint="Paket saat ini memakai Smart 1-Click WA + Auto-Email. Upgrade ke Pro untuk 150 pesan WA Cloud API/bulan."
          />
          <p className="text-xs text-text-muted tabular-nums">
            Email pengingat terkirim bulan ini: <strong>{summary.usage.emailMessagesSent}</strong>
          </p>
        </Card>
      </div>

      {/* Pricing & Upgrade Options */}
      <section aria-labelledby="plans-heading" className="space-y-4">
        <h2 id="plans-heading" className="text-lg font-bold text-text">
          Pilihan paket & upgrade
        </h2>
        <PricingTable
          mode="billing"
          currentPlan={summary.planCode}
          loadingPlan={loadingPlan}
          foundingSlotsRemaining={summary.foundingMemberSlotsRemaining}
          onSelectPlan={(plan, isFounding) => void handleSelectPlan(plan, isFounding)}
        />
      </section>
    </div>
  );
}

export default function BillingPage() {
  return (
    <Suspense fallback={<LoadingSkeleton rows={4} />}>
      <BillingPageInner />
    </Suspense>
  );
}
