"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState, type FormEvent } from "react";
import { AuthSplitShell } from "@/components/auth/AuthSplitShell";
import type { MascotMood } from "@/components/auth/KBellMascot";
import { PasswordField } from "@/components/auth/PasswordField";
import { PasswordStrengthMeter } from "@/components/auth/PasswordStrengthMeter";
import { ScrambleText } from "@/components/motion/ScrambleText";
import { Button } from "@/components/ui/Button";
import { InputField } from "@/components/ui/Input";
import { ErrorBanner } from "@/components/ui/States";
import { evaluatePasswordStrength } from "@/shared/password-strength";

function RegisterFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const offer = searchParams.get("offer");
  const plan = searchParams.get("plan");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [activeField, setActiveField] = useState<
    "none" | "name" | "email" | "password" | "confirm"
  >("none");

  const [loading, setLoading] = useState(false);
  const [succeeded, setSucceeded] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
  }>({});

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const hasConfirmInput = confirmPassword.length > 0;
  const passwordsMatch = hasConfirmInput && password === confirmPassword;

  const mascotState = useMemo((): { mood: MascotMood; speech: string } => {
    if (succeeded) {
      return { mood: "success", speech: "Beres! Sekarang atur rekening agar transfer cepat masuk." };
    }
    if (errorMessage) {
      return { mood: "error", speech: "Masih ada yang salah isi. Rapikan dulu sebelum lanjut!" };
    }
    if (hasConfirmInput && !passwordsMatch) {
      return { mood: "weak", speech: "Konfirmasi sandi tidak cocok. Jangan terburu-buru!" };
    }
    if (activeField === "password" || activeField === "confirm") {
      if (
        (activeField === "password" && showPassword) ||
        (activeField === "confirm" && showConfirm)
      ) {
        if (strength.score >= 3 && (!hasConfirmInput || passwordsMatch)) {
          return { mood: "strong", speech: "Sandi terlihat jelas dan sekuat baja. Mantap!" };
        }
        return { mood: "peek", speech: "Saya intip satu mata. Cek ketikan sandimu baik-baik!" };
      }
      if (password.length === 0) {
        return { mood: "cover-eyes", speech: "Oke, saya tutup mata. Bikin sandi yang susah dibobol!" };
      }
      if (strength.score <= 1) {
        return { mood: "weak", speech: "Cuma segini? Terlalu lemah! Tambah huruf besar, angka, dan simbol." };
      }
      if (strength.score === 2) {
        return { mood: "fair", speech: "Lumayan, tapi belum cukup bikin aman. Perkuat lagi!" };
      }
      if (passwordsMatch) {
        return { mood: "strong", speech: "Nah, begitu dong! Kuat dan cocok. Langsung daftar!" };
      }
      return { mood: "strong", speech: "Sandi sudah kuat. Sekarang ketik ulang untuk konfirmasi!" };
    }
    if (activeField === "name" || activeField === "email") {
      return { mood: "focus-text", speech: "Tulis nama usaha dan emailmu. Klien harus tahu siapa yang menagih." };
    }
    if (strength.score >= 3 && passwordsMatch) {
      return { mood: "strong", speech: "Semua siap. Tekan daftar dan mulai menagih hari ini!" };
    }
    return { mood: "idle", speech: "Capek klien telat bayar? Buat akunmu sekarang." };
  }, [
    activeField,
    errorMessage,
    hasConfirmInput,
    password.length,
    passwordsMatch,
    showConfirm,
    showPassword,
    strength.score,
    succeeded,
  ]);

  const lookProgress =
    activeField === "name"
      ? Math.min(1, name.length / 24)
      : Math.min(1, email.length / 28);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const nextErrors: {
      name?: string;
      email?: string;
      password?: string;
      confirmPassword?: string;
    } = {};

    if (name.trim().length < 2) {
      nextErrors.name = "Minimal 2 karakter.";
    }
    if (!email.trim() || !email.includes("@")) {
      nextErrors.email = "Email tidak valid.";
    }
    if (password.length < 8) {
      nextErrors.password = "Minimal 8 karakter.";
    }
    if (confirmPassword !== password) {
      nextErrors.confirmPassword = "Kata sandi belum cocok.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setErrorMessage("Mohon lengkapi kolom yang ditandai sebelum mendaftar.");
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

      setSucceeded(true);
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
    <AuthSplitShell
      wideForm
      mood={mascotState.mood}
      lookProgress={lookProgress}
      speech={mascotState.speech}
      asideHeading="Mulai tagih tanpa sungkan"
      asideSubtitle="Buat invoice 1x bayar atau termin DP + Pelunasan dalam 60 detik, lengkap dengan pengingat WhatsApp bahasa Indonesia."
    >
      <div>
        <ScrambleText
          as="h1"
          text="Buat akun KapanTransfer"
          durationMs={1350}
          className="text-xl font-bold tracking-tight text-text sm:text-2xl"
        />
        <p className="mt-1 text-xs text-text-muted sm:text-sm">
          {offer === "founding"
            ? "Daftar dulu untuk mengaktifkan kuota Founding Member (Rp 99.000 / 3 bln Pro)."
            : "Gratis 3 invoice aktif/bulan. Siap dipakai dalam 60 detik."}
        </p>

        {errorMessage && (
          <div className="mt-3">
            <ErrorBanner message={errorMessage} />
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <InputField
              label="Nama lengkap / usaha"
              type="text"
              name="name"
              autoComplete="name"
              requiredMark
              value={name}
              onFocus={() => setActiveField("name")}
              onBlur={() => setActiveField("none")}
              onChange={(e) => {
                setName(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              error={fieldErrors.name}
              placeholder="Studio Aksara"
            />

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
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <PasswordField
              label="Kata sandi"
              name="password"
              autoComplete="new-password"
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

            <PasswordField
              label="Konfirmasi sandi"
              name="confirmPassword"
              autoComplete="new-password"
              requiredMark
              value={confirmPassword}
              visible={showConfirm}
              onVisibilityChange={(next) => {
                setShowConfirm(next);
                setActiveField("confirm");
              }}
              onFocus={() => setActiveField("confirm")}
              onBlur={() => setActiveField("none")}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              error={
                fieldErrors.confirmPassword ??
                (hasConfirmInput && !passwordsMatch ? "Belum sama." : undefined)
              }
              placeholder="Ketik ulang sandi"
            />
          </div>

          <PasswordStrengthMeter strength={strength} />

          {passwordsMatch && (
            <p
              role="status"
              className="kt-animate-pop flex items-center gap-1.5 text-xs font-semibold text-success"
            >
              <span aria-hidden="true">✓</span>
              <span>Kata sandi cocok dan siap didaftarkan.</span>
            </p>
          )}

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

        <p className="mt-4 text-center text-sm text-text-muted">
          Sudah punya akun?{" "}
          <Link href="/login" className="font-semibold text-primary hover:underline">
            Masuk di sini
          </Link>
        </p>
      </div>
    </AuthSplitShell>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-bg" />}>
      <RegisterFormInner />
    </Suspense>
  );
}
