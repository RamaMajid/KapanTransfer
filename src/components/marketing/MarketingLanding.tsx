"use client";

import Link from "next/link";
import { useState } from "react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { ThemeToggle } from "@/components/brand/ThemeToggle";
import { PricingTable } from "@/components/billing/PricingTable";
import { TonePreviewCard } from "@/components/invoices/TonePreviewCard";
import { CountUpNumber } from "@/components/motion/CountUpNumber";
import { ScrambleText } from "@/components/motion/ScrambleText";

const WORKFLOW_STEPS = [
  {
    code: "01",
    title: "Buat tagihan 1x bayar atau pecah termin (DP + Pelunasan)",
    detail:
      "Masukkan rincian jasa dalam Rupiah bulat tanpa desimal. Pecah proyek menjadi DP dan pelunasan dengan nomor tagihan otomatis.",
  },
  {
    code: "02",
    title: "Pilih nada penagihan bahasa Indonesia (Sopan, Profesional, Tegas)",
    detail:
      "Jadwalkan pengingat H-3, Hari H, H+3, dan H+7. Paket Gratis dan Starter memakai Auto-Email + Smart 1-Click WA; paket Pro menambah kirim otomatis via WhatsApp Business API.",
  },
  {
    code: "03",
    title: "Kirim tautan tagihan mobile yang nyaman dibuka klien",
    detail:
      "Klien cukup membuka satu halaman ringan tanpa login untuk menyalin nomor rekening 1-klik, membayar lewat QRIS/VA milik Anda, mengunduh PDF, atau mengunggah bukti transfer.",
  },
  {
    code: "04",
    title: "Konfirmasi lunas dan seluruh pengingat berhenti otomatis",
    detail:
      "Begitu Anda klik Tandai Lunas atau webhook pembayaran masuk, sistem langsung membatalkan jadwal pengingat tersisa agar klien tidak pernah tertagih ganda.",
  },
] as const;

export function MarketingLanding() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-bg text-text">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" aria-label="Beranda KapanTransfer" className="inline-flex items-center">
            <BrandLogo variant="primary" size={36} priority />
          </Link>

          <nav aria-label="Navigasi utama" className="hidden items-center gap-6 md:flex">
            <a
              href="#pratinjau-pesan"
              className="text-sm font-medium text-text-muted transition-colors duration-150 hover:text-text"
            >
              Contoh Pesan
            </a>
            <a
              href="#cara-kerja"
              className="text-sm font-medium text-text-muted transition-colors duration-150 hover:text-text"
            >
              Alur Kerja
            </a>
            <a
              href="#harga"
              className="text-sm font-medium text-text-muted transition-colors duration-150 hover:text-text"
            >
              Harga
            </a>
            <a
              href="#founding-member"
              className="text-sm font-medium text-text-muted transition-colors duration-150 hover:text-text"
            >
              Founding Member
            </a>
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            <ThemeToggle />
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center rounded-[10px] border border-border bg-surface px-4 text-sm font-semibold text-text transition-colors duration-150 hover:bg-surface-elevated"
            >
              Masuk
            </Link>
            <Link
              href="/register"
              className="inline-flex min-h-11 items-center rounded-[10px] bg-primary px-4 text-sm font-semibold text-on-primary transition-colors duration-150 hover:bg-primary-hover"
            >
              Buat Akun Gratis
            </Link>
          </div>

          <div className="flex items-center gap-2 md:hidden">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav"
              aria-label={mobileMenuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[10px] border border-border bg-surface text-text"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                {mobileMenuOpen ? (
                  <path d="M18 6 6 18M6 6l12 12" />
                ) : (
                  <path d="M4 7h16M4 12h16M4 17h16" />
                )}
              </svg>
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            id="mobile-nav"
            aria-label="Navigasi seluler"
            className="border-t border-border bg-surface px-4 py-4 md:hidden"
          >
            <div className="flex flex-col gap-1">
              {[
                { href: "#pratinjau-pesan", label: "Contoh Pesan" },
                { href: "#cara-kerja", label: "Alur Kerja" },
                { href: "#harga", label: "Harga" },
                { href: "#founding-member", label: "Founding Member" },
              ].map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-11 items-center rounded-[8px] px-3 text-sm font-semibold text-text hover:bg-surface-elevated"
                >
                  {item.label}
                </a>
              ))}
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3">
                <Link
                  href="/login"
                  className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-border bg-surface text-sm font-semibold text-text"
                >
                  Masuk
                </Link>
                <Link
                  href="/register"
                  className="inline-flex min-h-11 items-center justify-center rounded-[10px] bg-primary text-sm font-semibold text-on-primary"
                >
                  Buat Akun Gratis
                </Link>
              </div>
            </div>
          </nav>
        )}
      </header>

      <main>
        {/* Hero Split */}
        <section className="mx-auto max-w-6xl px-4 pt-10 pb-14 sm:px-6 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-6 lg:pt-4">
              <p className="font-mono text-xs font-semibold text-primary">
                AUTO-TAGIH & PENGINGAT PIUTANG UNTUK FREELANCER DAN AGENSI INDONESIA
              </p>
              <ScrambleText
                as="h1"
                text="Tagih tanpa sungkan, cair lebih cepat."
                durationMs={1550}
                className="mt-3 text-3xl leading-[1.15] font-extrabold tracking-tight text-text sm:text-4xl lg:text-[2.75rem]"
              />
              <p className="mt-4 max-w-xl text-base leading-relaxed text-text-muted">
                Buat invoice 1x bayar atau termin DP dan Pelunasan dalam 60 detik, jadwalkan
                pengingat WhatsApp dan Email dengan etika bahasa Indonesia, lalu biarkan klien
                transfer dan unggah bukti dari satu tautan ringan.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link
                  href="/register"
                  className="inline-flex min-h-12 items-center justify-center rounded-[10px] bg-primary px-5 py-3 text-sm font-semibold text-on-primary transition-colors duration-150 hover:bg-primary-hover"
                >
                  Buat Tagihan Pertamamu
                </Link>
                <a
                  href="#harga"
                  className="inline-flex min-h-12 items-center justify-center rounded-[10px] border border-border bg-surface px-5 py-3 text-sm font-semibold text-text transition-colors duration-150 hover:bg-surface-elevated"
                >
                  Lihat Paket & Harga
                </a>
              </div>

              <dl className="mt-8 grid grid-cols-1 gap-3 border-t border-border pt-6 sm:grid-cols-3">
                <div>
                  <dt className="text-xs font-medium text-text-muted">Format mata uang</dt>
                  <dd className="mt-1 font-mono text-sm font-semibold text-text">
                    IDR bulat (tanpa desimal)
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-text-muted">Skema termin</dt>
                  <dd className="mt-1 text-sm font-semibold text-text">DP & Pelunasan terpisah</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-text-muted">Pengiriman WA</dt>
                  <dd className="mt-1 text-sm font-semibold text-text">
                    1-Click WA & Cloud API
                  </dd>
                </div>
              </dl>
            </div>

            <div id="pratinjau-pesan" className="lg:col-span-6">
              <TonePreviewCard heading="Coba langsung 3 nada penagihan Indonesia" />
            </div>
          </div>
        </section>

        {/* Workflow & Public Invoice Slip Preview */}
        <section id="cara-kerja" className="border-y border-border bg-surface py-14 lg:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-7">
                <p className="font-mono text-xs font-semibold text-primary">ALUR PENAGIHAN</p>
                <h2 className="mt-2 text-2xl font-bold tracking-tight text-text sm:text-3xl">
                  Dari kirim invoice sampai uang masuk, tanpa kejar chat manual
                </h2>

                <ol className="mt-8 divide-y divide-border border-y border-border">
                  {WORKFLOW_STEPS.map((step) => (
                    <li key={step.code} className="flex gap-4 py-5">
                      <span className="font-mono text-sm font-bold text-primary tabular-nums">
                        {step.code}
                      </span>
                      <div>
                        <h3 className="text-base font-bold text-text">{step.title}</h3>
                        <p className="mt-1 text-sm leading-relaxed text-text-muted">
                          {step.detail}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Real structured invoice slip example */}
              <div className="lg:col-span-5">
                <div className="rounded-[18px] border border-border bg-bg p-6">
                  <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
                    <div>
                      <p className="text-xs font-semibold text-text-muted">CONTOH HALAMAN KLIEN</p>
                      <p className="mt-1 text-base font-bold text-text">Studio Aksara</p>
                      <p className="font-mono text-xs text-text-muted">KT-2026-0042 · Termin 1 (DP 50%)</p>
                    </div>
                    <span className="inline-flex items-center rounded-[6px] border border-warning/45 bg-surface px-2.5 py-1 text-xs font-semibold text-warning">
                      Jatuh tempo 3 hari lagi
                    </span>
                  </div>

                  <div className="mt-4 space-y-2 text-sm">
                    <div className="flex justify-between gap-4">
                      <span className="text-text-muted">Kepada</span>
                      <span className="font-semibold text-text">PT Sinar Karya</span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-text-muted">Desain Identitas Visual (DP 50%)</span>
                      <span className="font-mono font-semibold text-text tabular-nums">
                        Rp 4.500.000
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 rounded-[12px] border border-border bg-surface p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-semibold text-text-muted">Total Tagihan</span>
                      <CountUpNumber
                        value={4_500_000}
                        format="idr"
                        className="font-mono text-xl font-extrabold text-primary"
                      />
                    </div>
                    <div className="mt-3 border-t border-border pt-3 text-xs text-text-muted">
                      <p className="font-semibold text-text">Bank BCA · 8420192831</p>
                      <p>a.n. PT Studio Aksara Kreatif</p>
                    </div>
                  </div>

                  <p className="mt-4 text-xs leading-relaxed text-text-muted">
                    Di halaman tagihan asli (/i/token), klien langsung mendapat tombol Salin
                    Rekening 1-klik, Unduh PDF, Bayar QRIS/VA (jika Anda aktifkan), dan unggah bukti
                    transfer maksimal 5 MB.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="harga" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
          <div className="max-w-2xl">
            <p className="font-mono text-xs font-semibold text-primary">HARGA TRANSPARAN</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-text sm:text-3xl">
              Mulai gratis, naik paket saat volume tagihan bertambah
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-text-muted">
              Tidak ada biaya tersembunyi per transaksi klien. Uang transfer tetap masuk langsung ke
              rekening bank atau akun payment gateway milik Anda sendiri.
            </p>
          </div>

          <div className="mt-8">
            <PricingTable mode="marketing" />
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-surface py-10">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <BrandLogo variant="primary" size={32} />
            <p className="mt-2 text-xs text-text-muted">
              Tagih tanpa sungkan, cair lebih cepat. Dibangun untuk freelancer dan agensi kecil
              Indonesia.
            </p>
          </div>
          <nav aria-label="Navigasi footer" className="flex flex-wrap gap-5 text-sm text-text-muted">
            <a href="#pratinjau-pesan" className="hover:text-text">
              Contoh Pesan
            </a>
            <a href="#cara-kerja" className="hover:text-text">
              Alur Kerja
            </a>
            <a href="#harga" className="hover:text-text">
              Harga
            </a>
            <Link href="/login" className="hover:text-text">
              Masuk
            </Link>
            <Link href="/register" className="hover:text-text">
              Daftar
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
