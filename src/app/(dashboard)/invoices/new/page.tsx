"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PlanLimitDialog } from "@/components/billing/PlanLimitDialog";
import {
  buildPresetSplits,
  InstallmentSplitBuilder,
  type InstallmentDraft,
} from "@/components/invoices/InstallmentSplitBuilder";
import { TonePreviewCard } from "@/components/invoices/TonePreviewCard";
import { Button } from "@/components/ui/Button";
import { InputField, SelectField, TextareaField } from "@/components/ui/Input";
import { Card, ErrorBanner, LoadingSkeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/ToastRegion";
import { ApiClientError, useApiClient } from "@/hooks/useApiClient";
import { formatDateId, formatIdr } from "@/shared/format";
import type { ReminderTone } from "@/shared/schemas/common";
import type { ClientDto, InvoiceSummaryDto, WorkspaceDto } from "@/shared/types/api";

interface LineItemDraft {
  description: string;
  quantity: number;
  unitPriceIdr: number;
}

function defaultDueDateIso(): string {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  return date.toISOString().slice(0, 10);
}

export default function NewInvoicePage() {
  const router = useRouter();
  const { request } = useApiClient();
  const { notify } = useToast();

  const [clients, setClients] = useState<ClientDto[]>([]);
  const [workspace, setWorkspace] = useState<WorkspaceDto | null>(null);
  const [loadingInit, setLoadingInit] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);

  const [clientId, setClientId] = useState("");
  const [dueDate, setDueDate] = useState(defaultDueDateIso);
  const [reminderTone, setReminderTone] = useState<ReminderTone>("SOPAN");
  const [items, setItems] = useState<LineItemDraft[]>([
    { description: "", quantity: 1, unitPriceIdr: 0 },
  ]);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [discountIdr, setDiscountIdr] = useState(0);
  const [taxIdr, setTaxIdr] = useState(0);
  const [byoPaymentUrl, setByoPaymentUrl] = useState("");
  const [notes, setNotes] = useState("");

  const [useInstallments, setUseInstallments] = useState(false);
  const [splits, setSplits] = useState<InstallmentDraft[]>([]);

  const [submittingMode, setSubmittingMode] = useState<"draft" | "send" | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [limitDialogMessage, setLimitDialogMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      request<{ data: { items: ClientDto[] } }>("/api/v1/clients?limit=50"),
      request<{ data: WorkspaceDto }>("/api/v1/workspaces/current"),
    ])
      .then(([clientRes, wsRes]) => {
        if (!active) return;
        setClients(clientRes.data.items);
        if (clientRes.data.items[0]) {
          setClientId(clientRes.data.items[0].id);
        }
        setWorkspace(wsRes.data);
      })
      .catch((err: unknown) => {
        if (active) {
          setInitError(err instanceof ApiClientError ? err.message : "Gagal memuat data awal.");
        }
      })
      .finally(() => {
        if (active) setLoadingInit(false);
      });

    return () => {
      active = false;
    };
  }, [request]);

  const subtotalIdr = useMemo(
    () => items.reduce((sum, item) => sum + Math.round(item.quantity * item.unitPriceIdr), 0),
    [items],
  );
  const grandTotalIdr = Math.max(0, subtotalIdr - discountIdr + taxIdr);
  const selectedClient = clients.find((c) => c.id === clientId);

  function updateItem(index: number, patch: Partial<LineItemDraft>) {
    setItems((prev) => prev.map((it, idx) => (idx === index ? { ...it, ...patch } : it)));
  }

  function addItem() {
    if (items.length >= 50) return;
    setItems((prev) => [...prev, { description: "", quantity: 1, unitPriceIdr: 0 }]);
  }

  function removeItem(index: number) {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSubmit(sendImmediately: boolean) {
    setFormError(null);
    const errs: Record<string, string> = {};

    if (!clientId) {
      errs.clientId = "Pilih klien terlebih dahulu.";
    }
    const validItems = items.filter((it) => it.description.trim().length > 0 && it.unitPriceIdr >= 0);
    if (validItems.length === 0 || items.some((it) => !it.description.trim())) {
      errs.items = "Setiap baris item wajib memiliki deskripsi.";
    }
    if (grandTotalIdr <= 0) {
      errs.total = "Total tagihan harus lebih besar dari Rp 0.";
    }
    if (useInstallments) {
      const splitSum = splits.reduce((acc, s) => acc + s.amountIdr, 0);
      if (splits.length < 2) {
        errs.installments = "Minimal 2 termin diperlukan.";
      } else if (splitSum !== grandTotalIdr) {
        errs.installments = `Jumlah termin (${formatIdr(splitSum)}) harus sama dengan total (${formatIdr(grandTotalIdr)}).`;
      }
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setFieldErrors({});
    setSubmittingMode(sendImmediately ? "send" : "draft");

    try {
      const payload = {
        clientId,
        items: items.map((it) => ({
          description: it.description.trim(),
          quantity: Number(it.quantity),
          unitPriceIdr: Math.trunc(Number(it.unitPriceIdr)),
        })),
        discountIdr: Math.trunc(discountIdr),
        taxIdr: Math.trunc(taxIdr),
        dueDate,
        reminderTone,
        notes: notes.trim() || null,
        byoPaymentUrl: byoPaymentUrl.trim() || null,
        sendImmediately,
        ...(useInstallments ? { installments: splits } : {}),
      };

      const res = await request<{ data: InvoiceSummaryDto | InvoiceSummaryDto[]; items?: InvoiceSummaryDto[] }>(
        "/api/v1/invoices",
        {
          method: "POST",
          body: payload,
        },
      );

      const createdList = res.items ?? (Array.isArray(res.data) ? res.data : [res.data]);
      notify(
        sendImmediately
          ? `${createdList.length} tagihan diterbitkan dan pengingat dijadwalkan.`
          : `${createdList.length} draf tagihan berhasil disimpan.`,
        "success",
      );

      if (createdList.length === 1 && createdList[0]) {
        router.push(`/invoices/${createdList[0].id}`);
      } else {
        router.push("/invoices");
      }
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        if (err.code === "PLAN_LIMIT_REACHED" || err.code === "PLAN_UPGRADE_REQUIRED") {
          setLimitDialogMessage(err.message);
          return;
        }
        setFormError(err.message);
        const mapped: Record<string, string> = {};
        for (const [k, v] of Object.entries(err.fields)) {
          if (v[0]) mapped[k] = v[0];
        }
        setFieldErrors(mapped);
      } else {
        setFormError("Gagal membuat tagihan. Silakan coba lagi.");
      }
    } finally {
      setSubmittingMode(null);
    }
  }

  if (loadingInit) {
    return <LoadingSkeleton rows={6} />;
  }

  if (initError) {
    return <ErrorBanner message={initError} onRetry={() => router.refresh()} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-text-muted">
            <Link href="/invoices" className="hover:text-primary hover:underline">
              Tagihan
            </Link>{" "}
            / Buat Baru
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-text">Buat Tagihan Baru</h1>
        </div>
      </div>

      {clients.length === 0 && (
        <div className="rounded-[14px] border border-accent/55 bg-surface p-4 text-sm">
          <p className="font-semibold text-text">Tambahkan klien terlebih dahulu</p>
          <p className="mt-1 text-text-muted">
            Anda belum memiliki kontak klien tersimpan. Tambahkan minimal 1 klien untuk menerbitkan
            tagihan.
          </p>
          <div className="mt-3">
            <Link
              href="/clients"
              className="inline-flex min-h-10 items-center rounded-[8px] bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover"
            >
              Ke Direktori Klien
            </Link>
          </div>
        </div>
      )}

      {formError && <ErrorBanner message={formError} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div className="space-y-5 lg:col-span-7">
          <Card className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <SelectField
                label="Klien penerima"
                requiredMark
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                error={fieldErrors.clientId}
              >
                <option value="">Pilih klien...</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.companyName ? ` (${c.companyName})` : ""}
                  </option>
                ))}
              </SelectField>

              <InputField
                label="Tanggal jatuh tempo"
                type="date"
                requiredMark
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                error={fieldErrors.dueDate}
              />
            </div>

            {/* Line Items */}
            <div className="space-y-3 border-t border-border pt-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-text">Rincian pekerjaan / item</h2>
                <Button variant="secondary" size="sm" onClick={addItem}>
                  + Tambah Item
                </Button>
              </div>

              {fieldErrors.items && (
                <p role="alert" className="text-xs font-medium text-danger">
                  {fieldErrors.items}
                </p>
              )}

              <div className="space-y-3">
                {items.map((item, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-3 rounded-[10px] border border-border bg-bg p-3 sm:grid-cols-12 sm:items-end"
                  >
                    <div className="sm:col-span-6">
                      <InputField
                        label={`Deskripsi item ${idx + 1}`}
                        requiredMark
                        value={item.description}
                        onChange={(e) => updateItem(idx, { description: e.target.value })}
                        placeholder="Contoh: Desain Landing Page & UI Kit"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <InputField
                        label="Qty"
                        type="number"
                        min={0.1}
                        step="any"
                        value={String(item.quantity)}
                        onChange={(e) =>
                          updateItem(idx, { quantity: Math.max(0.1, Number(e.target.value) || 1) })
                        }
                        className="font-mono tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <InputField
                        label="Harga satuan (IDR)"
                        type="number"
                        min={0}
                        step={1}
                        value={item.unitPriceIdr === 0 ? "" : String(item.unitPriceIdr)}
                        onChange={(e) =>
                          updateItem(idx, {
                            unitPriceIdr: Math.max(0, Math.trunc(Number(e.target.value) || 0)),
                          })
                        }
                        className="font-mono tabular-nums"
                        placeholder="2500000"
                      />
                    </div>
                    <div className="sm:col-span-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={items.length <= 1}
                        onClick={() => removeItem(idx)}
                        aria-label={`Hapus item ${idx + 1}`}
                        className="w-full text-danger"
                      >
                        ×
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Progressive disclosure for discount / tax / BYO link / notes */}
            <div className="border-t border-border pt-4">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                aria-expanded={showAdvanced}
                className="text-sm font-semibold text-primary hover:underline"
              >
                {showAdvanced
                  ? "Sembunyikan diskon, pajak, tautan QRIS/VA & catatan"
                  : "+ Tambah diskon, pajak, tautan QRIS/VA, atau catatan"}
              </button>

              {showAdvanced && (
                <div className="mt-4 space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <InputField
                      label="Diskon (IDR)"
                      type="number"
                      min={0}
                      step={1}
                      value={discountIdr === 0 ? "" : String(discountIdr)}
                      onChange={(e) =>
                        setDiscountIdr(Math.max(0, Math.trunc(Number(e.target.value) || 0)))
                      }
                      error={fieldErrors.discountIdr}
                      className="font-mono tabular-nums"
                    />
                    <InputField
                      label="Pajak / PPN (IDR)"
                      type="number"
                      min={0}
                      step={1}
                      value={taxIdr === 0 ? "" : String(taxIdr)}
                      onChange={(e) =>
                        setTaxIdr(Math.max(0, Math.trunc(Number(e.target.value) || 0)))
                      }
                      className="font-mono tabular-nums"
                    />
                  </div>
                  <InputField
                    label="Tautan pembayaran instan (BYO QRIS / VA)"
                    type="url"
                    value={byoPaymentUrl}
                    onChange={(e) => setByoPaymentUrl(e.target.value)}
                    error={fieldErrors.byoPaymentUrl}
                    hint="Opsional. Tautan checkout Mayar, Midtrans, atau Xendit milik Anda."
                    placeholder="https://mayar.id/..."
                  />
                  <TextareaField
                    label="Catatan untuk klien"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Contoh: Mohon sertakan nomor invoice pada berita transfer."
                  />
                </div>
              )}
            </div>

            {/* Installments / Termin Split */}
            <InstallmentSplitBuilder
              enabled={useInstallments}
              onToggle={(next) => {
                setUseInstallments(next);
                if (next) {
                  setSplits(buildPresetSplits(grandTotalIdr, dueDate, "50-50"));
                }
              }}
              grandTotalIdr={grandTotalIdr}
              baseDueDate={dueDate}
              splits={splits}
              onChange={setSplits}
              error={fieldErrors.installments}
            />

            {/* Totals Summary & Submit Actions */}
            <div className="space-y-2 rounded-[12px] border border-border bg-bg p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-text-muted">Subtotal</span>
                <span className="font-mono font-semibold text-text tabular-nums">
                  {formatIdr(subtotalIdr)}
                </span>
              </div>
              {discountIdr > 0 && (
                <div className="flex justify-between">
                  <span className="text-text-muted">Diskon</span>
                  <span className="font-mono font-semibold text-danger tabular-nums">
                    - {formatIdr(discountIdr)}
                  </span>
                </div>
              )}
              {taxIdr > 0 && (
                <div className="flex justify-between">
                  <span className="text-text-muted">Pajak</span>
                  <span className="font-mono font-semibold text-text tabular-nums">
                    + {formatIdr(taxIdr)}
                  </span>
                </div>
              )}
              <div className="flex items-baseline justify-between border-t border-border pt-2.5">
                <span className="font-bold text-text">Total Tagihan</span>
                <span className="font-mono text-xl font-extrabold text-primary tabular-nums">
                  {formatIdr(grandTotalIdr)}
                </span>
              </div>
              {fieldErrors.total && (
                <p role="alert" className="text-xs font-medium text-danger">
                  {fieldErrors.total}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3">
              <Button
                variant="secondary"
                disabled={submittingMode !== null || clients.length === 0}
                loading={submittingMode === "draft"}
                loadingLabel="Menyimpan draf..."
                onClick={() => void handleSubmit(false)}
              >
                Simpan sebagai Draf
              </Button>
              <Button
                variant="primary"
                disabled={submittingMode !== null || clients.length === 0}
                loading={submittingMode === "send"}
                loadingLabel="Menerbitkan..."
                onClick={() => void handleSubmit(true)}
              >
                Terbitkan & Jadwalkan Pengingat
              </Button>
            </div>
          </Card>
        </div>

        {/* Live WhatsApp Tone Preview */}
        <div className="lg:sticky lg:top-6 lg:col-span-5">
          <TonePreviewCard
            tone={reminderTone}
            onToneChange={setReminderTone}
            heading="Nada pengingat otomatis untuk tagihan ini"
            variables={{
              client_name: selectedClient?.name ?? "Nama Klien",
              invoice_number: `${workspace?.invoicePrefix ?? "KT"}-${new Date().getFullYear()}-XXXX`,
              amount_idr: formatIdr(grandTotalIdr),
              due_date: formatDateId(dueDate, workspace?.timezone ?? "Asia/Jakarta"),
              workspace_name: workspace?.name ?? "Usaha Anda",
            }}
          />
        </div>
      </div>

      <PlanLimitDialog
        open={Boolean(limitDialogMessage)}
        message={limitDialogMessage ?? ""}
        onClose={() => setLimitDialogMessage(null)}
      />
    </div>
  );
}
