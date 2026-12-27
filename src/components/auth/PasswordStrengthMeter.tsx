"use client";

import type { PasswordStrengthResult } from "@/shared/password-strength";

const SEGMENT_COLORS: Record<PasswordStrengthResult["score"], string> = {
  0: "bg-surface-elevated",
  1: "bg-danger",
  2: "bg-warning",
  3: "bg-primary",
  4: "bg-success",
};

const LABEL_COLORS: Record<PasswordStrengthResult["score"], string> = {
  0: "text-text-muted",
  1: "text-danger",
  2: "text-warning",
  3: "text-primary",
  4: "text-success",
};

export interface PasswordStrengthMeterProps {
  strength: PasswordStrengthResult;
}

export function PasswordStrengthMeter({ strength }: PasswordStrengthMeterProps) {
  const checks = [
    { key: "len", met: strength.criteria.minLength, text: "8+ karakter" },
    { key: "case", met: strength.criteria.hasUpperAndLower, text: "Besar & kecil" },
    { key: "num", met: strength.criteria.hasNumber, text: "Angka" },
    { key: "sym", met: strength.criteria.hasSymbol, text: "Simbol" },
  ];

  return (
    <div
      aria-live="polite"
      className="rounded-[10px] border border-border bg-bg px-3 py-2.5 text-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-text-muted">Kekuatan sandi</span>
        <span
          key={strength.level}
          className={`kt-animate-pop font-bold ${LABEL_COLORS[strength.score]}`}
        >
          {strength.label}
        </span>
      </div>

      {/* 4 animated strength segments */}
      <div
        role="progressbar"
        aria-label="Kekuatan kata sandi"
        aria-valuenow={strength.score}
        aria-valuemin={0}
        aria-valuemax={4}
        className="mt-1.5 grid grid-cols-4 gap-1.5"
      >
        {[1, 2, 3, 4].map((step) => {
          const filled = strength.score >= step;
          return (
            <div key={step} className="h-1.5 overflow-hidden rounded-full bg-surface-elevated">
              <div
                className={`h-full rounded-full transition-all duration-200 ${
                  filled ? SEGMENT_COLORS[strength.score] : "w-0 bg-transparent"
                }`}
                style={{ width: filled ? "100%" : "0%" }}
              />
            </div>
          );
        })}
      </div>

      <ul className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
        {checks.map((item) => (
          <li
            key={item.key}
            className={`flex items-center gap-1 transition-colors duration-150 ${
              item.met ? "font-semibold text-success" : "text-text-muted"
            }`}
          >
            <span
              aria-hidden="true"
              className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border text-[9px] transition-transform duration-150 ${
                item.met
                  ? "scale-100 border-success bg-success text-white"
                  : "scale-95 border-border bg-surface"
              }`}
            >
              {item.met ? "✓" : ""}
            </span>
            <span>{item.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
