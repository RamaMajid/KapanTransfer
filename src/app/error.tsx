"use client";

import Link from "next/link";
import { BrandLogo } from "@/components/brand/BrandLogo";

export default function GlobalErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-16">
      <div className="rounded-[18px] border border-border bg-surface p-8">
        <BrandLogo variant="mark" size={44} />
        <p className="mt-5 font-mono text-xs font-semibold text-danger">KODE 500</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-text">
          Terjadi gangguan sementara
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-text-muted">
          Permintaan Anda belum dapat diproses saat ini. Data Anda tetap aman; silakan muat ulang
          halaman ini atau kembali ke dashboard.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex min-h-11 items-center justify-center rounded-[10px] bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary transition-colors duration-150 hover:bg-primary-hover"
          >
            Muat Ulang Halaman
          </button>
          <Link
            href="/dashboard"
            className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-text transition-colors duration-150 hover:bg-surface-elevated"
          >
            Ke Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
