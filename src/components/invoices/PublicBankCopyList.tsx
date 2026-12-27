"use client";

import { useCopyToClipboard } from "@/hooks/useCopyToClipboard";
import type { BankAccountDto } from "@/shared/types/api";

export function PublicBankCopyList({ bankAccounts }: { bankAccounts: BankAccountDto[] }) {
  const { copiedKey, announcement, copy } = useCopyToClipboard();

  if (bankAccounts.length === 0) {
    return (
      <p className="text-sm text-text-muted">
        Hubungi penerbit tagihan untuk informasi rekening tujuan transfer.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {bankAccounts.map((bank, idx) => {
        const key = `bank-${idx}`;
        const copied = copiedKey === key;
        const cleanDigits = bank.accountNumber.replace(/\s+/g, "");

        return (
          <div
            key={`${bank.bankName}-${idx}`}
            className="flex flex-col gap-3 rounded-[12px] border border-border bg-bg p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <p className="text-xs font-semibold text-text-muted">{bank.bankName}</p>
              <p className="mt-0.5 font-mono text-base font-bold text-text tabular-nums">
                {bank.accountNumber}
              </p>
              <p className="text-xs text-text-muted">a.n. {bank.accountHolder}</p>
            </div>
            <button
              type="button"
              onClick={() => void copy(cleanDigits, key, `Nomor rekening ${bank.bankName}`)}
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-[10px] border border-border bg-surface px-4 text-sm font-semibold text-text transition-colors duration-150 hover:bg-surface-elevated"
            >
              {copied ? "Nomor Tersalin" : "Salin Rekening"}
            </button>
          </div>
        );
      })}
      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}
