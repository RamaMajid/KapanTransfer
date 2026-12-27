"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { InputField } from "@/components/ui/Input";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !email.includes("@")) {
      setError("Masukkan alamat email akun yang terdaftar.");
      return;
    }
    setError(undefined);
    setLoading(true);
    try {
      await fetch("/api/auth/request-password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          redirectTo: "/login",
        }),
      }).catch(() => {});
      setSubmitted(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-text">Reset kata sandi</h1>
      <p className="mt-1.5 text-sm text-text-muted">
        Masukkan email akun Anda. Jika alamat tersebut terdaftar, tautan pemulihan akan dikirimkan
        ke kotak masuk Anda.
      </p>

      {submitted ? (
        <div
          role="status"
          className="mt-6 rounded-[12px] border border-primary/40 bg-surface-elevated p-4 text-sm text-text"
        >
          <p className="font-semibold text-primary">Permintaan reset diterima</p>
          <p className="mt-1 text-text-muted">
            Jika email <strong className="text-text">{email}</strong> terdaftar pada KapanTransfer,
            silakan periksa kotak masuk atau folder spam Anda dalam beberapa menit.
          </p>
          <div className="mt-4">
            <Link
              href="/login"
              className="inline-flex min-h-10 items-center rounded-[8px] bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover"
            >
              Kembali ke Halaman Masuk
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          <InputField
            label="Email terdaftar"
            type="email"
            name="email"
            autoComplete="email"
            requiredMark
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={error}
            placeholder="nama@studioanda.id"
          />

          <Button
            type="submit"
            variant="primary"
            loading={loading}
            loadingLabel="Mengirim permintaan..."
            className="w-full"
          >
            Kirim Tautan Pemulihan
          </Button>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-text-muted">
        Ingat kata sandi Anda?{" "}
        <Link href="/login" className="font-semibold text-primary hover:underline">
          Kembali masuk
        </Link>
      </p>
    </div>
  );
}
