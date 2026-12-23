"use client";

export default function GlobalErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-16">
      <p className="text-sm font-semibold text-danger">500</p>
      <h1 className="mt-2 text-2xl font-bold">Terjadi gangguan sementara</h1>
      <p className="mt-2 text-sm text-text-muted">
        Permintaan Anda belum dapat diproses saat ini. Silakan coba muat ulang.
      </p>
      <div className="mt-6">
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex cursor-pointer rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover"
        >
          Coba Lagi
        </button>
      </div>
    </main>
  );
}

