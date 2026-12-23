import Link from "next/link";

export default function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-16">
      <p className="text-sm font-semibold text-primary">404</p>
      <h1 className="mt-2 text-2xl font-bold">Halaman tidak ditemukan</h1>
      <p className="mt-2 text-sm text-text-muted">
        Tautan yang Anda buka mungkin sudah kedaluwarsa atau tidak tersedia.
      </p>
      <div className="mt-6">
        <Link
          href="/"
          className="inline-flex rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover"
        >
          Kembali ke Beranda
        </Link>
      </div>
    </main>
  );
}

