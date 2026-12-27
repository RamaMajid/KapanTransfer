import type { ReactNode } from "react";

export type InvoiceStatusKey =
  | "DRAFT"
  | "SENT"
  | "PENDING_VERIFICATION"
  | "OVERDUE"
  | "PAID"
  | "VOID";

const STATUS_META: Record<
  InvoiceStatusKey,
  { label: string; toneClass: string; icon: ReactNode }
> = {
  DRAFT: {
    label: "Draf",
    toneClass: "border-border bg-surface-elevated text-text-muted",
    icon: (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
    ),
  },
  SENT: {
    label: "Terkirim",
    toneClass: "border-primary/40 bg-surface-elevated text-primary",
    icon: (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
        <path d="M22 2 11 13" />
        <path d="m22 2-7 20-4-9-9-4Z" />
      </svg>
    ),
  },
  PENDING_VERIFICATION: {
    label: "Cek Bukti",
    toneClass: "border-warning/45 bg-surface-elevated text-warning",
    icon: (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    ),
  },
  OVERDUE: {
    label: "Lewat Tempo",
    toneClass: "border-danger/45 bg-surface-elevated text-danger",
    icon: (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
        <path d="M12 9v4" />
        <path d="M12 17h.01" />
        <path d="M10.3 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
      </svg>
    ),
  },
  PAID: {
    label: "Lunas",
    toneClass: "border-success/45 bg-surface-elevated text-success",
    icon: (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
        <path d="M20 6 9 17l-5-5" />
      </svg>
    ),
  },
  VOID: {
    label: "Dibatalkan",
    toneClass: "border-border bg-surface-elevated text-text-muted",
    icon: (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="m15 9-6 6" />
      </svg>
    ),
  },
};

export function InvoiceStatusBadge({ status }: { status: string }) {
  const meta = STATUS_META[status as InvoiceStatusKey] ?? STATUS_META.DRAFT;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1 text-xs font-semibold ${meta.toneClass}`}
    >
      {meta.icon}
      <span>{meta.label}</span>
    </span>
  );
}

export function StatusTag({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "primary" | "warning" | "danger" | "success";
}) {
  const toneClasses = {
    neutral: "border-border bg-surface-elevated text-text-muted",
    primary: "border-primary/40 bg-surface-elevated text-primary",
    warning: "border-warning/45 bg-surface-elevated text-warning",
    danger: "border-danger/45 bg-surface-elevated text-danger",
    success: "border-success/45 bg-surface-elevated text-success",
  }[tone];

  return (
    <span className={`inline-flex items-center rounded-[6px] border px-2 py-0.5 text-xs font-semibold ${toneClasses}`}>
      {children}
    </span>
  );
}
