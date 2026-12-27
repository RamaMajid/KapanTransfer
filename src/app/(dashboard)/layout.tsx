"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { ThemeToggle } from "@/components/brand/ThemeToggle";
import { ScrambleText } from "@/components/motion/ScrambleText";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastRegion";
import { useApiClient } from "@/hooks/useApiClient";
import { PLAN_ENTITLEMENTS } from "@/shared/plans";
import type { WorkspaceDto } from "@/shared/types/api";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Ringkasan" },
  { href: "/invoices", label: "Tagihan" },
  { href: "/clients", label: "Klien" },
  { href: "/billing", label: "Paket & Kuota" },
  { href: "/settings", label: "Pengaturan" },
] as const;

function resolveRouteLabel(pathname: string): string {
  if (pathname === "/dashboard") return "WORKSPACE / RINGKASAN PIUTANG";
  if (pathname === "/invoices") return "WORKSPACE / DAFTAR TAGIHAN";
  if (pathname === "/invoices/new") return "WORKSPACE / BUAT TAGIHAN BARU";
  if (pathname.startsWith("/invoices/")) return "WORKSPACE / DETAIL TAGIHAN";
  if (pathname === "/clients") return "WORKSPACE / DIREKTORI KLIEN";
  if (pathname === "/billing") return "WORKSPACE / PAKET & KUOTA";
  if (pathname === "/settings") return "WORKSPACE / PENGATURAN USAHA";
  return "WORKSPACE / KAPANTRANSFER";
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { request } = useApiClient();
  const { notify } = useToast();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [workspace, setWorkspace] = useState<WorkspaceDto | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;
    request<{ data: WorkspaceDto }>("/api/v1/workspaces/current")
      .then((res) => {
        if (active) {
          setWorkspace(res.data);
        }
      })
      .catch(() => {
        // Redirect on 401 is handled by useApiClient; other errors surface in page content
      });
    return () => {
      active = false;
    };
  }, [request]);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/sign-out", {
        method: "POST",
        credentials: "same-origin",
      });
      notify("Anda telah keluar dari akun.", "info");
      router.push("/login");
      router.refresh();
    } catch {
      notify("Gagal keluar sesi. Silakan muat ulang halaman.", "error");
    } finally {
      setSigningOut(false);
    }
  }

  // Onboarding uses a focused single-column header without the full sidebar
  if (pathname === "/onboarding") {
    return (
      <div className="min-h-screen bg-bg text-text">
        <header className="border-b border-border bg-surface">
          <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3.5 sm:px-6">
            <Link href="/dashboard" aria-label="Ke dashboard KapanTransfer">
              <BrandLogo variant="primary" size={34} />
            </Link>
            <ThemeToggle />
          </div>
        </header>
        <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">{children}</main>
      </div>
    );
  }

  const planLabel = workspace ? PLAN_ENTITLEMENTS[workspace.planCode]?.displayName ?? workspace.planCode : "";

  return (
    <div className="min-h-screen bg-bg text-text lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-border bg-surface p-5 lg:flex">
        <div>
          <Link href="/dashboard" className="inline-flex items-center">
            <BrandLogo variant="primary" size={34} />
          </Link>

          {workspace && (
            <div className="mt-5 rounded-[10px] border border-border bg-surface-elevated p-3">
              <p className="truncate text-sm font-bold text-text">{workspace.name}</p>
              <div className="mt-1 flex items-center justify-between gap-2 text-xs text-text-muted">
                <span>Paket {planLabel}</span>
                <span className="font-mono">{workspace.role}</span>
              </div>
            </div>
          )}

          <div className="mt-5">
            <Link
              href="/invoices/new"
              className="inline-flex min-h-11 w-full items-center justify-center rounded-[10px] bg-primary px-4 text-sm font-semibold text-on-primary transition-colors duration-150 hover:bg-primary-hover"
            >
              Buat Tagihan
            </Link>
          </div>

          <nav aria-label="Navigasi workspace" className="mt-5 space-y-1">
            {NAV_ITEMS.map((item) => {
              const active =
                pathname === item.href ||
                (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-11 items-center rounded-[8px] px-3 text-sm font-semibold transition-colors duration-150 ${
                    active
                      ? "bg-surface-elevated text-primary"
                      : "text-text-muted hover:bg-surface-elevated hover:text-text"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 border-t border-border pt-4">
          <div className="flex items-center justify-between gap-2">
            <ThemeToggle className="w-full justify-center" />
          </div>
          <Button
            variant="ghost"
            onClick={handleSignOut}
            loading={signingOut}
            loadingLabel="Keluar..."
            className="w-full"
          >
            Keluar
          </Button>
        </div>
      </aside>

      {/* Mobile Topbar + Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3 lg:hidden">
          <Link href="/dashboard" aria-label="Dashboard KapanTransfer">
            <BrandLogo variant="primary" size={32} />
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-expanded={mobileNavOpen}
              aria-controls="dashboard-mobile-nav"
              aria-label={mobileNavOpen ? "Tutup menu" : "Buka menu"}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[10px] border border-border bg-surface text-text"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                {mobileNavOpen ? <path d="M18 6 6 18M6 6l12 12" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
              </svg>
            </button>
          </div>
        </header>

        {mobileNavOpen && (
          <nav
            id="dashboard-mobile-nav"
            aria-label="Navigasi seluler workspace"
            className="border-b border-border bg-surface px-4 py-4 lg:hidden"
          >
            <div className="space-y-1">
              <Link
                href="/invoices/new"
                onClick={() => setMobileNavOpen(false)}
                className="mb-2 inline-flex min-h-11 w-full items-center justify-center rounded-[10px] bg-primary px-4 text-sm font-semibold text-on-primary"
              >
                Buat Tagihan
              </Link>
              {NAV_ITEMS.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileNavOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-11 items-center rounded-[8px] px-3 text-sm font-semibold ${
                      active ? "bg-surface-elevated text-primary" : "text-text"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
              <div className="border-t border-border pt-2">
                <Button
                  variant="ghost"
                  onClick={handleSignOut}
                  loading={signingOut}
                  loadingLabel="Keluar..."
                  className="w-full"
                >
                  Keluar
                </Button>
              </div>
            </div>
          </nav>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mb-4 border-b border-border/70 pb-2">
            <ScrambleText
              as="p"
              text={resolveRouteLabel(pathname)}
              triggerKey={pathname}
              durationMs={1300}
              className="font-mono text-[11px] font-semibold text-primary"
            />
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
