"use client";

import { CountUpNumber } from "@/components/motion/CountUpNumber";

export interface UsageMeterProps {
  label: string;
  used: number;
  limit: number;
  emptyHint?: string;
}

export function UsageMeter({ label, used, limit, emptyHint }: UsageMeterProps) {
  const ratio = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const nearLimit = limit > 0 && ratio >= 85;

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-semibold text-text">{label}</span>
        <span className="font-mono text-xs font-semibold text-text-muted tabular-nums">
          {limit > 0 ? (
            <>
              <CountUpNumber value={used} format="integer" /> / {limit}
            </>
          ) : (
            "0 / 0"
          )}
        </span>
      </div>
      {limit > 0 ? (
        <div
          role="progressbar"
          aria-label={label}
          aria-valuenow={used}
          aria-valuemin={0}
          aria-valuemax={limit}
          className="h-2.5 w-full overflow-hidden rounded-full bg-surface-elevated"
        >
          <div
            className={`h-full rounded-full transition-all duration-150 ${
              nearLimit ? "bg-warning" : "bg-primary"
            }`}
            style={{ width: `${ratio}%` }}
          />
        </div>
      ) : (
        <p className="text-xs text-text-muted">
          {emptyHint ?? "Tidak termasuk dalam paket aktif saat ini."}
        </p>
      )}
    </div>
  );
}
