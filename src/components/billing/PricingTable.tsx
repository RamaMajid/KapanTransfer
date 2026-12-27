"use client";

import Link from "next/link";
import { CountUpNumber } from "@/components/motion/CountUpNumber";
import { Button } from "@/components/ui/Button";
import { FOUNDING_MEMBER_OFFER, PLAN_ENTITLEMENTS } from "@/shared/plans";
import type { PlanCode } from "@/shared/schemas/common";

const ORDERED_PLANS: readonly PlanCode[] = ["FREE", "STARTER", "PRO", "BUSINESS"];

const PLAN_DESCRIPTIONS: Record<PlanCode, string> = {
  FREE: "Untuk mencoba alur penagihan dan halaman invoice publik tanpa kartu kredit.",
  STARTER: "Untuk freelancer aktif dengan tagihan rutin dan halaman bersih tanpa watermark.",
  PRO: "Untuk freelancer dan konsultan yang ingin pengingat WA otomatis dan link bayar QRIS/VA.",
  BUSINESS: "Untuk agensi kecil dan studio dengan beberapa anggota finance serta WABA sendiri.",
};

export interface PricingTableProps {
  mode: "marketing" | "billing";
  currentPlan?: PlanCode;
  loadingPlan?: string | null;
  foundingSlotsRemaining?: number;
  onSelectPlan?: (planCode: Exclude<PlanCode, "FREE">, isFoundingMember: boolean) => void;
}

export function PricingTable({
  mode,
  currentPlan,
  loadingPlan,
  foundingSlotsRemaining,
  onSelectPlan,
}: PricingTableProps) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {ORDERED_PLANS.map((code) => {
          const plan = PLAN_ENTITLEMENTS[code];
          const isCurrent = mode === "billing" && currentPlan === code;
          const isPro = code === "PRO";

          return (
            <article
              key={code}
              className={`flex flex-col justify-between rounded-[14px] border bg-surface p-5 ${
                isPro ? "border-primary ring-1 ring-primary/25" : "border-border"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-text">{plan.displayName}</h3>
                  {isCurrent && (
                    <span className="rounded-[6px] border border-primary/40 bg-surface-elevated px-2 py-0.5 text-xs font-semibold text-primary">
                      Aktif
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-text-muted">
                  {PLAN_DESCRIPTIONS[code]}
                </p>

                <div className="mt-4 flex items-baseline gap-1">
                  <CountUpNumber
                    value={plan.monthlyPriceIdr}
                    format="idr"
                    className="font-mono text-2xl font-extrabold text-text"
                  />
                  <span className="text-xs text-text-muted">/ bulan</span>
                </div>

                <ul className="mt-5 space-y-2.5 border-t border-border pt-4 text-sm text-text">
                  <li className="flex items-start gap-2">
                    <span className="mt-0.5 text-primary" aria-hidden="true">
                      ✓
                    </span>
                    <span className="tabular-nums">
                      Hingga <strong>{plan.maxActiveInvoicesPerMonth}</strong> invoice aktif / bulan
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-0.5 text-primary" aria-hidden="true">
                      ✓
                    </span>
                    <span>
                      {plan.maxWaCloudMessagesPerMonth > 0
                        ? `${plan.maxWaCloudMessagesPerMonth} pesan WA Business API / bulan + Auto-Email`
                        : "Smart 1-Click WA + Pengingat Auto-Email"}
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-0.5 text-primary" aria-hidden="true">
                      ✓
                    </span>
                    <span>
                      {plan.hasWatermark
                        ? "Watermark KapanTransfer di halaman invoice"
                        : "Tanpa watermark KapanTransfer"}
                    </span>
                  </li>
                  {plan.canUseByoGateway && (
                    <li className="flex items-start gap-2">
                      <span className="mt-0.5 text-primary" aria-hidden="true">
                        ✓
                      </span>
                      <span>BYO-Gateway QRIS & VA + Ekspor CSV</span>
                    </li>
                  )}
                  {plan.canUseByoWaba && (
                    <li className="flex items-start gap-2">
                      <span className="mt-0.5 text-primary" aria-hidden="true">
                        ✓
                      </span>
                      <span>
                        BYO-WABA + hingga {plan.maxWorkspaceMembers} anggota (Owner & Finance)
                      </span>
                    </li>
                  )}
                </ul>
              </div>

              <div className="mt-6">
                {mode === "marketing" ? (
                  <Link
                    href={code === "FREE" ? "/register" : `/register?plan=${code}`}
                    className={`inline-flex min-h-11 w-full items-center justify-center rounded-[10px] px-4 py-2.5 text-sm font-semibold transition-colors duration-150 ${
                      isPro
                        ? "bg-primary text-on-primary hover:bg-primary-hover"
                        : "border border-border bg-surface text-text hover:bg-surface-elevated"
                    }`}
                  >
                    {code === "FREE" ? "Mulai Gratis" : `Pilih ${plan.displayName}`}
                  </Link>
                ) : code === "FREE" ? (
                  <Button variant="secondary" disabled className="w-full">
                    {isCurrent ? "Paket Aktif" : "Paket Dasar"}
                  </Button>
                ) : (
                  <Button
                    variant={isPro ? "primary" : "secondary"}
                    disabled={isCurrent}
                    loading={loadingPlan === code}
                    loadingLabel="Menyiapkan checkout..."
                    onClick={() => onSelectPlan?.(code, false)}
                    className="w-full"
                  >
                    {isCurrent ? "Paket Aktif" : `Upgrade ke ${plan.displayName}`}
                  </Button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Founding Member honest opening offer */}
      <div
        id="founding-member"
        className="rounded-[16px] border border-accent/60 bg-surface p-6"
      >
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-wide text-warning">
              Program Founding Member (Gelombang 1: {FOUNDING_MEMBER_OFFER.maxSlots} Slot)
            </p>
            <h3 className="mt-1.5 text-xl font-bold text-text">
              Akses penuh paket Pro selama {FOUNDING_MEMBER_OFFER.durationMonths} bulan seharga{" "}
              <CountUpNumber
                value={FOUNDING_MEMBER_OFFER.priceIdr}
                format="idr"
                className="font-mono text-primary"
              />
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-text-muted">
              Ditujukan bagi 10 freelancer atau agensi kecil pertama yang bersedia memberi masukan
              langsung untuk penyempurnaan template penagihan dan integrasi pembayaran lokal.
              {typeof foundingSlotsRemaining === "number" && (
                <>
                  {" "}
                  Sisa slot saat ini:{" "}
                  <strong className="font-mono text-text tabular-nums">
                    {foundingSlotsRemaining} / {FOUNDING_MEMBER_OFFER.maxSlots}
                  </strong>
                  .
                </>
              )}
            </p>
          </div>
          <div className="shrink-0">
            {mode === "marketing" ? (
              <Link
                href="/register?offer=founding"
                className="inline-flex min-h-12 items-center justify-center rounded-[10px] bg-primary px-5 py-3 text-sm font-semibold text-on-primary transition-colors duration-150 hover:bg-primary-hover"
              >
                Daftar Founding Member
              </Link>
            ) : (
              <Button
                variant="primary"
                size="lg"
                disabled={foundingSlotsRemaining === 0}
                loading={loadingPlan === "FOUNDING"}
                loadingLabel="Menyiapkan checkout..."
                onClick={() => onSelectPlan?.("PRO", true)}
              >
                {foundingSlotsRemaining === 0
                  ? "Kuota Founding Penuh"
                  : "Aktifkan Founding Member"}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
