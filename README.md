<p align="center">
  <img src="public/brand/favicon-64.svg" alt="Logo K-Bell KapanTransfer" width="72" height="72" />
</p>

<h1 align="center">KapanTransfer</h1>

<p align="center">
  <strong>Tagih tanpa sungkan, cair lebih cepat.</strong><br />
  Auto-tagih dan pengingat piutang via WhatsApp & Email untuk freelancer kreatif/tech dan agensi kecil di Indonesia.
</p>

<p align="center">
  <img src="public/brand/logo-primary.svg" alt="Wordmark KapanTransfer" height="44" />
</p>

---

KapanTransfer adalah aplikasi web SaaS *accounts receivable* ringan yang menggabungkan etika bahasa penagihan Indonesia (*Sopan*, *Profesional*, *Tegas*), alur WhatsApp lokal (Smart 1-Click WA + Official Meta WhatsApp Cloud API), skema termin DP dan Pelunasan, serta halaman tagihan publik *mobile-first* tanpa login bagi klien.

## Cuplikan Antarmuka

### Landing Page & Pratinjau Nada Penagihan Indonesia
![Landing Page KapanTransfer](public/screenshots/landing-light.png)

### Split-Screen Register & Maskot Interaktif `K-Bell Anime` (Mode Gelap)
![Halaman Register KapanTransfer Mode Gelap dengan Maskot K-Bell Anime](public/screenshots/auth-register-dark.png)

### Dashboard Ringkasan Piutang & Detail Tagihan
| Ringkasan Piutang (Akun Demo Pro) | Detail Tagihan & 1-Click WA |
| :---: | :---: |
| ![Dashboard Piutang KapanTransfer](public/screenshots/dashboard-pro.png) | ![Detail Tagihan KapanTransfer](public/screenshots/invoice-detail.png) |

### Halaman Tagihan Publik Mobile-First (`/i/[token]`)
<p align="center">
  <img src="public/screenshots/public-invoice-mobile.png" alt="Halaman Tagihan Publik Mobile KapanTransfer" width="320" />
</p>

## Fitur Utama yang Terpasang

- **Tagihan 1x Bayar & Termin (DP + Pelunasan):** Kalkulasi Rupiah bulat (`BIGINT` IDR tanpa desimal, `tabular-nums`), nomor invoice berurutan otomatis per workspace, diskon, pajak, catatan, dan pratinjau nada pesan WhatsApp secara langsung.
- **3 Pilihan Nada Penagihan Indonesia:** Template otomatis *Sopan*, *Profesional*, dan *Tegas* untuk jadwal `H-3`, `Hari H`, `H+3`, dan `H+7` yang otomatis berhenti begitu tagihan ditandai lunas.
- **Halaman Tagihan Publik Mobile-First (`/i/[token]`):** Tanpa login untuk klien, dilengkapi tombol **Salin Rekening 1-Klik**, tombol **Bayar Instan QRIS/VA** (BYO-Gateway), unduh **PDF Tagihan**, unggah **Bukti Transfer** (validasi *magic bytes* JPG/PNG/WebP/PDF `<= 5 MB`), dan tanda terima **Lunas**.
- **Verifikasi Bukti Transfer & Rekap Piutang:** Dashboard 3 KPI kas masuk (Total Tertunda, Lewat Jatuh Tempo, Cair Bulan Ini), pratinjau bukti transfer bertanda tangan (*signed URL* TTL `<= 300s`), aksi **Setujui & Tandai Lunas** / **Tolak Bukti**, serta ekspor CSV (`PRO`+).
- **Background Worker Persisten (`src/worker/`):** Antrean PostgreSQL `FOR UPDATE SKIP LOCKED`, pre-send guard anti-tagih-ganda, pengiriman hibrida (Auto-Email + 1-Click WA untuk `FREE`/`STARTER`, Meta WA Cloud API dengan kuota atomik untuk `PRO`/`BUSINESS`), sweeper `OVERDUE`, dan retensi soft-delete 30 hari.
- **Autentikasi, RBAC & Maskot Interaktif `K-Bell Anime`:** Split-screen `/login` dan `/register` dengan Better Auth (`HttpOnly` cookie session + rate limiting produksi), tombol lihat/sembunyikan sandi, konfirmasi sandi, meteran kekuatan sandi 4 tingkat, serta peran `OWNER` dan `FINANCE`.
- **Mode Terang & Gelap + Aksesibilitas WCAG 2.2 AA:** Semantic token Light-first + Dark toggle, animasi Lottie lokal (`public/animations/`), `ScrambleText`, `CountUpNumber`, navigasi keyboard penuh (`Escape` + *focus restore*), dan kepatuhan `prefers-reduced-motion: reduce`.

## Arsitektur & Teknologi

| Lapisan | Teknologi |
| :--- | :--- |
| Frontend & App Router | Next.js 16 (App Router, Turbopack), React 19, TypeScript (`strict: true`), Tailwind CSS 4 |
| Backend & API | Next.js Route Handlers (`/api/v1/*`), Zod shared contracts (`src/shared/`), `proxy.ts` security headers |
| Autentikasi | Better Auth + Prisma Adapter (sesi cookie `HttpOnly; SameSite=Lax`, enkripsi kredensial AES-256-GCM) |
| Database & Antrean | PostgreSQL 16 + Prisma ORM (`BIGINT` IDR, partial unique index, `CHECK`, `SKIP LOCKED`) |
| Animasi & Aset | Aset SVG brand `K-Bell Anime` (`public/brand/`), Lottie lokal (`public/animations/`), `ScrambleText`, `CountUpNumber` |
| Pengujian | Vitest (unit, integrasi & konkurensi PostgreSQL 16 nyata) + Playwright E2E + `@axe-core/playwright` |
| Produksi | Multi-stage non-root `Dockerfile` (`app` + `worker`), `docker-compose.prod.yml`, `Caddyfile` (Auto-TLS), GitHub Actions CI |

## Menjalankan Secara Lokal

### Prasyarat
- Node.js `>= 22.x` dan `pnpm >= 9.x`
- Docker Desktop / Docker Engine (untuk PostgreSQL 16 & Mailpit lokal)

### Langkah Cepat (PowerShell / Bash)

```powershell
# 1. Salin variabel lingkungan lokal
Copy-Item .env.example .env.local

# 2. Jalankan PostgreSQL 16 (dev :5434, test :5435) dan Mailpit (:8025)
docker compose up -d db db_test mailpit

# 3. Instal dependensi
pnpm install

# 4. Terapkan migrasi database & isi data + akun demo
pnpm prisma migrate dev
pnpm db:seed

# 5. Jalankan aplikasi web di http://localhost:3000
pnpm dev

# 6. (Opsional, di terminal terpisah) Jalankan worker pengingat latar belakang
pnpm worker:dev
```

## Akun Demo (Dari `prisma/seed.ts`)

Setelah menjalankan `pnpm db:seed`, Anda dapat langsung masuk di `http://localhost:3000/login` menggunakan salah satu akun berikut:

| Peran & Paket | Email | Kata Sandi | Workspace & Kondisi Demo |
| :--- | :--- | :--- | :--- |
| **Owner (Pro / Founding)** | `demo.pro@kapantransfer.id` | `DemoPro#2027` | **Studio Aksara Kreatif** (3 klien, 4 tagihan: `SENT` DP 50%, `DRAFT` Pelunasan 50%, `OVERDUE`, `PAID`, rekening BCA & Mandiri, CSV & kuota WA aktif) |
| **Owner (Gratis / Free)** | `demo.free@kapantransfer.id` | `DemoFree#2027` | **Raka Desain Lepas** (kuota `2/3` invoice aktif bulan ini; cocok untuk menguji batas 3 invoice gratis & modal upgrade) |
| **Owner (Bisnis)** | `demo.bisnis@kapantransfer.id` | `DemoBisnis#2027` | **Agensi Laju Digital** (paket `BUSINESS`, akses penuh pengaturan & manajemen tim) |
| **Staff Finance (Bisnis)** | `finance.bisnis@kapantransfer.id` | `DemoFinance#2027` | **Agensi Laju Digital** (peran `FINANCE`: dapat mengelola tagihan & klien, *read-only* pada `/settings`) |

**Tautan Halaman Tagihan Publik Demo (Tanpa Login):**
- `http://localhost:3000/i/demo-aksara-sent-token-2027` (tagihan `SENT` DP 50%, siap uji salin rekening, unduh PDF, dan unggah bukti transfer)
- `http://localhost:3000/i/demo-aksara-paid-token-2027` (tampilan tanda terima `PAID` / Lunas)
- `http://localhost:3000/i/demo-aksara-overdue-token-2027` (tampilan tagihan `OVERDUE` / Lewat Tempo)

## Perintah Pengujian & Verifikasi

```powershell
# Typecheck & Lint
pnpm typecheck
pnpm lint

# Unit tests (kontrak shared, provider kriptografi/PDF/webhook, UI & password strength)
pnpm test:unit

# Integration & Concurrency tests terhadap PostgreSQL 16 nyata (:5435)
$env:DATABASE_URL="postgresql://postgres:postgres@localhost:5435/kapantransfer_test?schema=public"
pnpm prisma migrate deploy
pnpm test:integration
pnpm test:concurrency

# Production build (Next.js standalone + worker bundle)
pnpm build
pnpm worker:build

# Playwright E2E + audit aksesibilitas WCAG 2.2 AA (Light/Dark, mobile 390px, reduced-motion)
pnpm test:e2e
```

## Kesiapan Deployment Produksi

Artefak rilis Single-VPS Docker tersedia di root repositori:
- `Dockerfile` (multi-stage non-root Node 22 Alpine untuk container `app` dan `worker`)
- `docker-compose.prod.yml` (stack `caddy` + `app` + `worker` + `db`)
- `Caddyfile` (Auto-TLS Let's Encrypt, HSTS, security headers, batas unggah `6MB`)
- `.env.production.example` (template variabel produksi tanpa rahasia)
- `.github/workflows/ci.yml` (pipeline CI otomatis untuk verifikasi Postgres 16 + Playwright E2E)
