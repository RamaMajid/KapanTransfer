"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { InputField, SelectField } from "@/components/ui/Input";
import { Card, ErrorBanner, LoadingSkeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/ToastRegion";
import { ApiClientError, useApiClient } from "@/hooks/useApiClient";
import type { WorkspaceDto } from "@/shared/types/api";

function getSafeNext(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/dashboard";
  }
  return raw;
}

function OnboardingFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = getSafeNext(searchParams.get("next"));
  const { request } = useApiClient();
  const { notify } = useToast();

  const [loadingInitial, setLoadingInitial] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [name, setName] = useState("");
  const [businessWhatsapp, setBusinessWhatsapp] = useState("");
  const [timezone, setTimezone] = useState("Asia/Jakarta");
  const [invoicePrefix, setInvoicePrefix] = useState("KT");
  const [bankName, setBankName] = useState("BCA");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountHolder, setAccountHolder] = useState("");

  useEffect(() => {
    let active = true;
    request<{ data: WorkspaceDto }>("/api/v1/workspaces/current")
      .then((res) => {
        if (!active) return;
        const ws = res.data;
        setName(ws.name);
        setBusinessWhatsapp(ws.businessWhatsapp ?? "");
        setTimezone(ws.timezone || "Asia/Jakarta");
        setInvoicePrefix(ws.invoicePrefix || "KT");
        const firstBank = Array.isArray(ws.bankAccounts) ? ws.bankAccounts[0] : undefined;
        if (firstBank) {
          setBankName(firstBank.bankName);
          setAccountNumber(firstBank.accountNumber);
          setAccountHolder(firstBank.accountHolder);
        } else {
          setAccountHolder(ws.name);
        }
      })
      .catch((err: unknown) => {
        if (active && err instanceof ApiClientError) {
          setErrorBanner(err.message);
        }
      })
      .finally(() => {
        if (active) setLoadingInitial(false);
      });

    return () => {
      active = false;
    };
  }, [request]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorBanner(null);

    const errs: Record<string, string> = {};
    if (name.trim().length < 2) {
      errs.name = "Nama usaha minimal 2 karakter.";
    }
    if (!businessWhatsapp.trim()) {
      errs.businessWhatsapp = "Masukkan nomor WhatsApp usaha Anda (contoh: 081234567890).";
    }
    if (!bankName.trim() || !accountNumber.trim() || !accountHolder.trim()) {
      errs.bank = "Lengkapi nama bank, nomor rekening, dan nama pemilik rekening.";
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      await request("/api/v1/workspaces/current", {
        method: "PATCH",
        body: {
          name: name.trim(),
          businessWhatsapp: businessWhatsapp.trim(),
          timezone,
          invoicePrefix: invoicePrefix.trim().toUpperCase(),
          bankAccounts: [
            {
              bankName: bankName.trim(),
              accountNumber: accountNumber.trim(),
              accountHolder: accountHolder.trim(),
            },
          ],
        },
      });
      notify("Profil usaha dan rekening bank tersimpan.", "success");
      router.push(nextPath);
      router.refresh();
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setErrorBanner(err.message);
        const mapped: Record<string, string> = {};
        for (const [key, messages] of Object.entries(err.fields)) {
          if (messages[0]) mapped[key] = messages[0];
        }
        setFieldErrors(mapped);
      } else {
        setErrorBanner("Gagal menyimpan pengaturan awal. Silakan coba lagi.");
      }
    } finally {
      setSaving(false);
    }
  }

  if (loadingInitial) {
    return <LoadingSkeleton rows={5} />;
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-xs font-semibold text-primary">PENGATURAN AWAL 60 DETIK</p>
        <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-text">
          Siapkan profil tagihan usaha Anda
        </h1>
        <p className="mt-1.5 text-sm text-text-muted">
          Data ini langsung muncul di kop invoice, file PDF, dan halaman tagihan publik klien Anda.
        </p>
      </div>

      {errorBanner && <ErrorBanner message={errorBanner} />}

      <Card>
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InputField
              label="Nama usaha atau nama freelancer"
              requiredMark
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={fieldErrors.name}
              placeholder="Contoh: Studio Aksara"
            />
            <InputField
              label="Nomor WhatsApp usaha"
              requiredMark
              value={businessWhatsapp}
              onChange={(e) => setBusinessWhatsapp(e.target.value)}
              error={fieldErrors.businessWhatsapp}
              hint="Format 08... atau 628..."
              placeholder="081234567890"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SelectField
              label="Zona waktu pengingat"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
            >
              <option value="Asia/Jakarta">WIB (Asia/Jakarta)</option>
              <option value="Asia/Makassar">WITA (Asia/Makassar)</option>
              <option value="Asia/Jayapura">WIT (Asia/Jayapura)</option>
            </SelectField>
            <InputField
              label="Prefix nomor invoice"
              value={invoicePrefix}
              onChange={(e) => setInvoicePrefix(e.target.value.toUpperCase())}
              error={fieldErrors.invoicePrefix}
              hint="2-8 huruf/angka, contoh: KT atau AKSARA"
              placeholder="KT"
            />
          </div>

          <div className="border-t border-border pt-5">
            <h2 className="text-base font-bold text-text">Rekening bank penerima transfer</h2>
            <p className="mt-1 text-xs text-text-muted">
              Ditampilkan pada halaman invoice agar klien dapat menyalin nomor rekening dalam 1 klik.
            </p>
            {fieldErrors.bank && (
              <p role="alert" className="mt-2 text-xs font-medium text-danger">
                {fieldErrors.bank}
              </p>
            )}
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <InputField
                label="Nama bank"
                requiredMark
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="BCA / Mandiri / BSI"
              />
              <InputField
                label="Nomor rekening"
                requiredMark
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="8420192831"
              />
              <InputField
                label="Atas nama"
                requiredMark
                value={accountHolder}
                onChange={(e) => setAccountHolder(e.target.value)}
                placeholder="Nama pemilik rekening"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
            <Button
              variant="ghost"
              onClick={() => router.push(nextPath)}
              disabled={saving}
            >
              Lewati untuk sekarang
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={saving}
              loadingLabel="Menyimpan profil..."
            >
              Simpan & Masuk Dashboard
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={<LoadingSkeleton rows={4} />}>
      <OnboardingFormInner />
    </Suspense>
  );
}
