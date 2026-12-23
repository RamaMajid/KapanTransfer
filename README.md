# KapanTransfer

Auto-Tagih & Reminder Piutang via WhatsApp dan Email untuk Freelancer & Agensi Kecil Indonesia — *tagih tanpa sungkan, cair lebih cepat*.

## Stack

- **Framework:** Next.js 16 (App Router) + React 19 + TypeScript (strict) + Tailwind CSS
- **Database:** PostgreSQL 16 + Prisma ORM
- **Auth:** Better Auth (Prisma adapter, cookie sessions, database-backed rate limiting)
- **Validation:** Shared Zod schemas (`src/shared/`)
- **Worker:** Dedicated Node.js background worker (`src/worker/`) backed by PostgreSQL `FOR UPDATE SKIP LOCKED`
- **Testing:** Vitest (unit, real PostgreSQL 16 integration & concurrency) + Playwright (E2E)

## Local Setup (PowerShell)

```powershell
Copy-Item .env.example .env.local
docker compose up -d db db_test mailpit
pnpm install
pnpm prisma migrate dev
pnpm dev
```

## Verification Commands

| Check | Command |
| :--- | :--- |
| Typecheck | `pnpm typecheck` |
| Lint | `pnpm lint` |
| Unit Tests | `pnpm test:unit` |
| Integration Tests (PostgreSQL 16) | `pnpm test:integration` |
| Production Build | `pnpm build` |

