"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { InputField } from "@/components/ui/Input";
import { ErrorBanner } from "@/components/ui/States";

function RegisterFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const offer = searchParams.get("offer");
  const plan = searchParams.get("plan");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
  }>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const nextErrors: { name?: string; email?: string; password?: string } = {};
    if (name.trim().length < 2) {
      nextErrors.name = "Nama lengkap atau nama usaha minimal 2 karakter.";
    }
    if (!email.trim() || !email.includes("@")) {
      nextErrors.email = "Masukkan alamat email yang valid.";
    }
    if (password.length < 8) {
      nextErrors.password = "Kata sandi minimal 8 karakter.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setLoading(true);

    try {
      const res = await fetch("/api/auth/sign-up/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
        }),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { message?: string } | null;
        setErrorMessage(
          body?.message ?? "Pendaftaran gagal. Email mungkin sudah terdaftar.",
        );
        return;
      }

      const nextDestination =
        offer === "founding"
          ? "/onboarding?next=/billing?offer=founding"
          : plan
            ? `/onboarding?next=${encodeURIComponent(`/billing?plan=${plan}`)}`
            : "/onboarding";

      router.push(nextDestination);
      router.refresh();
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server. Periksa koneksi Anda lalu coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-text">Buat akun KapanTransfer</h1>
      <p className="mt-1.5 text-sm text-text-muted">
        {offer === "founding"
          ? "Daftar akun terlebih dahulu untuk mengaktifkan kuota Founding Member (Rp 99.000 / 3 bulan Pro)."
          : "Mulai dengan paket Gratis (3 invoice aktif/bulan). Siap dipakai dalam 60 detik."}
      </p>

      {errorMessage && (
        <div className="mt-5">
          <ErrorBanner message={errorMessage} />
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
        <InputField
          label="Nama lengkap atau nama usaha"
          type="text"
          name="name"
          autoComplete="name"
          requiredMark
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={fieldErrors.name}
          placeholder="Contoh: Studio Aksara"
        />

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
          autoComplete="new-password"
          requiredMark
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
          hint="Minimal 8 karakter."
          placeholder="Buat kata sandi yang kuat"
        />

        <Button
          type="submit"
          variant="primary"
          loading={loading}
          loadingLabel="Membuat akun..."
          className="w-full"
        >
          Daftar & Lanjut Pengaturan Usaha
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-text-muted">
        Sudah punya akun?{" "}
        <Link href="/login" className="font-semibold text-primary hover:underline">
          Masuk di sini
        </Link>
      </p>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="h-80 animate-pulse rounded-[12px] bg-surface-elevated" />}>
      <RegisterFormInner />
    </Suspense>
  );
}
