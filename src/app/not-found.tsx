import Link from "next/link";
import { BrandLogo } from "@/components/brand/BrandLogo";

export default function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-16">
      <div className="rounded-[18px] border border-border bg-surface p-8">
        <BrandLogo variant="mark" size={44} />
        <p className="mt-5 font-mono text-xs font-semibold text-primary">KODE 404</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-text">
          Halaman tidak ditemukan
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-text-muted">
          Tautan yang Anda buka mungkin sudah kedaluwarsa, salah ketik, atau tagihan telah ditarik
          oleh penerbitnya.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center rounded-[10px] bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary transition-colors duration-150 hover:bg-primary-hover"
          >
            Kembali ke Beranda
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-text transition-colors duration-150 hover:bg-surface-elevated"
          >
            Buka Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
