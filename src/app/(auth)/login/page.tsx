"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState, type FormEvent } from "react";
import { AuthSplitShell } from "@/components/auth/AuthSplitShell";
import type { MascotMood } from "@/components/auth/KBellMascot";
import { PasswordField } from "@/components/auth/PasswordField";
import { ScrambleText } from "@/components/motion/ScrambleText";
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
  const [showPassword, setShowPassword] = useState(false);
  const [activeField, setActiveField] = useState<"none" | "email" | "password">("none");
  const [loading, setLoading] = useState(false);
  const [succeeded, setSucceeded] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  const mascotState = useMemo((): { mood: MascotMood; speech: string } => {
    if (succeeded) {
      return { mood: "success", speech: "Bagus! Waktunya berburu piutang yang tertunda." };
    }
    if (errorMessage) {
      return { mood: "error", speech: "Salah email atau sandi. Jangan kabur, periksa lagi!" };
    }
    if (activeField === "password") {
      if (showPassword) {
        return { mood: "peek", speech: "Saya intip satu mata. Pastikan ketikanmu tidak salah!" };
      }
      return { mood: "cover-eyes", speech: "Baik, saya tutup mata. Jangan bikin sandi gampang ditebak." };
    }
    if (activeField === "email") {
      return { mood: "focus-text", speech: "Tulis emailmu yang benar. Jangan sampai salah alamat tagihan." };
    }
    return { mood: "idle", speech: "Mana pembayarannya? Eh, masuk dulu ke akunmu." };
  }, [activeField, errorMessage, showPassword, succeeded]);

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
      setErrorMessage("Periksa kembali email dan kata sandi Anda.");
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

      setSucceeded(true);
      router.push(nextPath);
      router.refresh();
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server. Periksa koneksi Anda lalu coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthSplitShell
      mood={mascotState.mood}
      lookProgress={Math.min(1, email.length / 28)}
      speech={mascotState.speech}
      asideHeading="Selamat datang kembali"
      asideSubtitle="Pantau tagihan tertunda, cek bukti transfer klien, dan kirim pengingat WhatsApp sopan dalam satu tempat."
    >
      <div>
        <ScrambleText
          as="h1"
          text="Masuk ke KapanTransfer"
          durationMs={1350}
          className="text-2xl font-bold tracking-tight text-text"
        />
        <p className="mt-1.5 text-sm text-text-muted">
          Gunakan email dan kata sandi akun workspace Anda.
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
            onFocus={() => setActiveField("email")}
            onBlur={() => setActiveField("none")}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errorMessage) setErrorMessage(null);
            }}
            error={fieldErrors.email}
            placeholder="nama@studioanda.id"
          />

          <PasswordField
            label="Kata sandi"
            name="password"
            autoComplete="current-password"
            requiredMark
            value={password}
            visible={showPassword}
            onVisibilityChange={(next) => {
              setShowPassword(next);
              setActiveField("password");
            }}
            onFocus={() => setActiveField("password")}
            onBlur={() => setActiveField("none")}
            onChange={(e) => {
              setPassword(e.target.value);
              if (errorMessage) setErrorMessage(null);
            }}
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
    </AuthSplitShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-bg" />}>
      <LoginFormInner />
    </Suspense>
  );
}
