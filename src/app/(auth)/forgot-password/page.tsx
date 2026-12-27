"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthSplitShell } from "@/components/auth/AuthSplitShell";
import { LottiePlayer } from "@/components/motion/LottiePlayer";
import { ScrambleText } from "@/components/motion/ScrambleText";
import { Button } from "@/components/ui/Button";
import { InputField } from "@/components/ui/Input";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [focused, setFocused] = useState(false);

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
    <AuthSplitShell
      mood={submitted ? "success" : error ? "error" : focused ? "focus-text" : "idle"}
      lookProgress={Math.min(1, email.length / 28)}
      speech={
        submitted
          ? "Tautan pemulihan sudah meluncur. Cek kotak masukmu sekarang!"
          : error
            ? "Format email salah. Periksa ulang sebelum dikirim!"
            : "Lupa sandi? Tenang, tagihanmu tetap aman. Tulis emailmu."
      }
      asideHeading="Pulihkan akses akun Anda"
      asideSubtitle="Kami akan mengirimkan tautan pengaturan ulang kata sandi ke email yang terdaftar di workspace Anda."
    >
      <div>
        <ScrambleText
          as="h1"
          text="Reset kata sandi"
          durationMs={1300}
          className="text-2xl font-bold tracking-tight text-text"
        />
        <p className="mt-1.5 text-sm text-text-muted">
          Masukkan email akun Anda untuk menerima tautan pemulihan.
        </p>

        {submitted ? (
          <div
            role="status"
            className="mt-6 rounded-[12px] border border-primary/40 bg-surface-elevated p-5 text-center text-sm text-text"
          >
            <div className="flex justify-center">
              <LottiePlayer src="/animations/success-check.json" size={64} />
            </div>
            <p className="mt-2 font-bold text-primary">Permintaan reset diterima</p>
            <p className="mt-1 text-text-muted">
              Jika email <strong className="text-text">{email}</strong> terdaftar pada KapanTransfer,
              periksa kotak masuk atau folder spam Anda dalam beberapa menit.
            </p>
            <div className="mt-4">
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center rounded-[10px] bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover"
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
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(undefined);
              }}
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
    </AuthSplitShell>
  );
}
