"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState, type ChangeEvent, type FormEvent } from "react";
import { LottiePlayer } from "@/components/motion/LottiePlayer";
import { Button } from "@/components/ui/Button";
import { TextareaField } from "@/components/ui/Input";
import { ErrorBanner } from "@/components/ui/States";
import { ApiClientError, useApiClient } from "@/hooks/useApiClient";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp|pdf)$/i;

export interface ProofUploaderProps {
  token: string;
}

export function ProofUploader({ token }: ProofUploaderProps) {
  const router = useRouter();
  const fileInputId = useId();
  const { request } = useApiClient();

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [payerNote, setPayerNote] = useState("");
  const [clientError, setClientError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadedSuccess, setUploadedSuccess] = useState(false);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  function clearPreview() {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setClientError(null);
    setServerError(null);
    clearPreview();

    const selected = event.target.files?.[0] ?? null;
    if (!selected) {
      setFile(null);
      return;
    }

    if (selected.size > MAX_BYTES) {
      setFile(null);
      setClientError("Ukuran file melebihi 5 MB. Kompres gambar atau pilih file yang lebih kecil.");
      return;
    }

    if (!ALLOWED_EXTENSIONS.test(selected.name)) {
      setFile(null);
      setClientError("Format file tidak didukung. Gunakan gambar JPG, PNG, WebP, atau dokumen PDF.");
      return;
    }

    setFile(selected);
    if (selected.type.startsWith("image/")) {
      setPreviewUrl(URL.createObjectURL(selected));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(null);

    if (!file) {
      setClientError("Pilih file bukti transfer (JPG, PNG, WebP, atau PDF) terlebih dahulu.");
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (payerNote.trim()) {
        formData.append("payerNote", payerNote.trim());
      }

      await request(`/api/v1/public/invoices/${encodeURIComponent(token)}/proofs`, {
        method: "POST",
        formData,
        redirectOnUnauthorized: false,
      });

      clearPreview();
      setFile(null);
      setPayerNote("");
      setUploadedSuccess(true);
      router.refresh();
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError("Gagal mengunggah bukti transfer. Silakan coba lagi.");
      }
    } finally {
      setUploading(false);
    }
  }

  if (uploadedSuccess) {
    return (
      <div
        role="status"
        className="flex flex-col items-center rounded-[12px] border border-success/45 bg-bg p-5 text-center text-sm text-text"
      >
        <LottiePlayer src="/animations/success-check.json" size={60} />
        <p className="mt-2 font-bold text-success">Bukti transfer diterima</p>
        <p className="mt-1 text-text-muted">
          Terima kasih! Penerbit tagihan telah diberitahu dan akan segera mengonfirmasi pelunasan
          Anda.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {serverError && <ErrorBanner message={serverError} />}

      <div className="space-y-1.5">
        <label htmlFor={fileInputId} className="block text-sm font-semibold text-text">
          Unggah bukti transfer (JPG, PNG, WebP, atau PDF, maks. 5 MB)
        </label>
        <input
          id={fileInputId}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
          onChange={handleFileChange}
          aria-invalid={clientError ? "true" : undefined}
          className="block min-h-11 w-full rounded-[8px] border border-border bg-surface px-3 py-2 text-sm text-text file:mr-3 file:rounded-[6px] file:border-0 file:bg-surface-elevated file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-text"
        />
        {clientError && (
          <p role="alert" className="text-xs font-medium text-danger">
            {clientError}
          </p>
        )}
      </div>

      {previewUrl && (
        <div className="rounded-[10px] border border-border bg-bg p-3">
          <p className="mb-2 text-xs font-medium text-text-muted">Pratinjau file terpilih:</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewUrl}
            alt="Pratinjau bukti transfer yang akan diunggah"
            width={480}
            height={320}
            className="max-h-64 w-auto rounded-[6px] object-contain"
          />
        </div>
      )}

      <TextareaField
        label="Catatan transfer (opsional)"
        rows={2}
        maxLength={300}
        value={payerNote}
        onChange={(e) => setPayerNote(e.target.value)}
        placeholder="Contoh: Transfer dari BCA a.n. Budi pukul 14.15 WIB"
      />

      <Button
        type="submit"
        variant="primary"
        loading={uploading}
        loadingLabel="Mengunggah bukti..."
        className="w-full"
      >
        Kirim Bukti Transfer
      </Button>
    </form>
  );
}
