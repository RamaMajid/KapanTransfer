import type { ReactNode } from "react";
import { Button } from "./Button";

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-[14px] border border-border bg-surface p-5 ${className}`}>
      {children}
    </section>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[14px] border border-dashed border-border bg-surface px-6 py-12 text-center">
      <div
        aria-hidden="true"
        className="flex h-12 w-12 items-center justify-center rounded-[12px] border border-border bg-surface-elevated text-primary"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="4" y="3" width="16" height="18" rx="2" />
          <path d="M8 8h8M8 12h8M8 16h5" />
        </svg>
      </div>
      <h2 className="mt-4 text-base font-bold text-text">{title}</h2>
      <p className="mt-1.5 max-w-md text-sm text-text-muted">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Memuat data" className="space-y-3">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="h-24 animate-pulse rounded-[14px] border border-border bg-surface-elevated"
          />
        ))}
      </div>
      <div className="space-y-2.5 rounded-[14px] border border-border bg-surface p-4">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="h-12 animate-pulse rounded-[8px] bg-surface-elevated" />
        ))}
      </div>
      <span className="sr-only">Sedang memuat data...</span>
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
  requestId,
}: {
  message: string;
  onRetry?: () => void;
  requestId?: string;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-[12px] border border-danger/45 bg-surface px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
    >
      <div>
        <p className="text-sm font-semibold text-danger">Gagal memuat atau memproses data</p>
        <p className="mt-0.5 text-sm text-text-muted">{message}</p>
        {requestId && (
          <p className="mt-1 font-mono text-xs text-text-muted">Ref: {requestId}</p>
        )}
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry} className="shrink-0">
          Coba Lagi
        </Button>
      )}
    </div>
  );
}
