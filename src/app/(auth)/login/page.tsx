"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { InputField } from "@/components/ui/Input";
import { ErrorBanner } from "@/components/ui/States";

function getSafeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/dashboard";
  }
  return raw;
}

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = getSafeNextPath(searchParams.get("next"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const nextFieldErrors: { email?: string; password?: string } = {};
    if (!email.trim() || !email.includes("@")) {
      nextFieldErrors.email = "Masukkan alamat email yang valid.";
    }
    if (password.length < 8) {
      nextFieldErrors.password = "Kata sandi minimal 8 karakter.";
    }
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      return;
    }
    setFieldErrors({});
    setLoading(true);

    try {
      const res = await fetch("/api/auth/sign-in/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { message?: string } | null;
        setErrorMessage(
          body?.message ?? "Email atau kata sandi tidak sesuai. Silakan periksa kembali.",
        );
        return;
      }

      router.push(nextPath);
      router.refresh();
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server. Periksa koneksi Anda lalu coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-text">Masuk ke KapanTransfer</h1>
      <p className="mt-1.5 text-sm text-text-muted">
        Pantau tagihan tertunda, verifikasi bukti transfer, dan kirim pengingat WhatsApp.
      </p>

      {errorMessage && (
        <div className="mt-5">
          <ErrorBanner message={errorMessage} />
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
        <InputField
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          requiredMark
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
          placeholder="nama@studioanda.id"
        />

        <InputField
          label="Kata sandi"
          type="password"
          name="password"
          autoComplete="current-password"
          requiredMark
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
          placeholder="Minimal 8 karakter"
        />

        <div className="flex justify-end">
          <Link
            href="/forgot-password"
            className="text-xs font-semibold text-primary hover:underline"
          >
            Lupa kata sandi?
          </Link>
        </div>

        <Button
          type="submit"
          variant="primary"
          loading={loading}
          loadingLabel="Memeriksa akun..."
          className="w-full"
        >
          Masuk ke Dashboard
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-text-muted">
        Belum punya akun?{" "}
        <Link href="/register" className="font-semibold text-primary hover:underline">
          Daftar gratis sekarang
        </Link>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="h-72 animate-pulse rounded-[12px] bg-surface-elevated" />}>
      <LoginFormInner />
    </Suspense>
  );
}
