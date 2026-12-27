"use client";

import { Button } from "@/components/ui/Button";
import { InputField } from "@/components/ui/Input";
import { formatIdr } from "@/shared/format";

export interface InstallmentDraft {
  label: string;
  amountIdr: number;
  dueDate: string;
}

export interface InstallmentSplitBuilderProps {
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
  grandTotalIdr: number;
  baseDueDate: string;
  splits: InstallmentDraft[];
  onChange: (splits: InstallmentDraft[]) => void;
  error?: string;
}

function addDaysIso(isoDate: string, days: number): string {
  const parsed = new Date(`${isoDate}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

export function buildPresetSplits(
  grandTotalIdr: number,
  baseDueDate: string,
  preset: "50-50" | "30-40-30",
): InstallmentDraft[] {
  const safeTotal = Math.max(0, Math.trunc(grandTotalIdr));
  if (preset === "50-50") {
    const dp = Math.floor(safeTotal * 0.5);
    const rest = safeTotal - dp;
    return [
      { label: "DP 50%", amountIdr: dp, dueDate: baseDueDate },
      { label: "Pelunasan 50%", amountIdr: rest, dueDate: addDaysIso(baseDueDate, 14) },
    ];
  }
  const t1 = Math.floor(safeTotal * 0.3);
  const t2 = Math.floor(safeTotal * 0.4);
  const t3 = safeTotal - t1 - t2;
  return [
    { label: "DP 30%", amountIdr: t1, dueDate: baseDueDate },
    { label: "Termin 2 (40%)", amountIdr: t2, dueDate: addDaysIso(baseDueDate, 14) },
    { label: "Pelunasan 30%", amountIdr: t3, dueDate: addDaysIso(baseDueDate, 30) },
  ];
}

export function InstallmentSplitBuilder({
  enabled,
  onToggle,
  grandTotalIdr,
  baseDueDate,
  splits,
  onChange,
  error,
}: InstallmentSplitBuilderProps) {
  const totalSplitIdr = splits.reduce((acc, s) => acc + (Number.isFinite(s.amountIdr) ? s.amountIdr : 0), 0);
  const diffIdr = grandTotalIdr - totalSplitIdr;

  function handleEnableToggle(next: boolean) {
    onToggle(next);
    if (next && splits.length < 2) {
      onChange(buildPresetSplits(grandTotalIdr, baseDueDate, "50-50"));
    }
  }

  function updateSplit(index: number, patch: Partial<InstallmentDraft>) {
    onChange(splits.map((item, idx) => (idx === index ? { ...item, ...patch } : item)));
  }

  function addSplit() {
    if (splits.length >= 12) return;
    const lastDate = splits[splits.length - 1]?.dueDate ?? baseDueDate;
    onChange([
      ...splits,
      {
        label: `Termin ${splits.length + 1}`,
        amountIdr: Math.max(0, diffIdr),
        dueDate: addDaysIso(lastDate, 14),
      },
    ]);
  }

  function removeSplit(index: number) {
    if (splits.length <= 2) return;
    onChange(splits.filter((_, idx) => idx !== index));
  }

  return (
    <div className="rounded-[12px] border border-border bg-surface-elevated/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="inline-flex items-center gap-2.5 text-sm font-bold text-text">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => handleEnableToggle(e.target.checked)}
            className="h-4 w-4 rounded border-border accent-primary"
          />
          <span>Pecah menjadi beberapa termin (DP & Pelunasan)</span>
        </label>

        {enabled && (
          <div className="flex flex-wrap gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onChange(buildPresetSplits(grandTotalIdr, baseDueDate, "50-50"))}
            >
              Preset 50 / 50
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onChange(buildPresetSplits(grandTotalIdr, baseDueDate, "30-40-30"))}
            >
              Preset 30 / 40 / 30
            </Button>
          </div>
        )}
      </div>

      {enabled && (
        <div className="mt-4 space-y-3">
          <p className="text-xs text-text-muted">
            Setiap termin akan diterbitkan sebagai invoice terpisah dengan jadwal pengingat dan
            tautan pembayaran masing-masing.
          </p>

          {splits.map((split, index) => (
            <div
              key={index}
              className="grid grid-cols-1 gap-3 rounded-[10px] border border-border bg-surface p-3 sm:grid-cols-12 sm:items-end"
            >
              <div className="sm:col-span-4">
                <InputField
                  label={`Label termin ${index + 1}`}
                  value={split.label}
                  onChange={(e) => updateSplit(index, { label: e.target.value })}
                  placeholder="DP 50%"
                />
              </div>
              <div className="sm:col-span-4">
                <InputField
                  label="Nominal (IDR)"
                  type="number"
                  min={1}
                  step={1}
                  value={split.amountIdr === 0 ? "" : String(split.amountIdr)}
                  onChange={(e) =>
                    updateSplit(index, {
                      amountIdr: Math.max(0, Math.trunc(Number(e.target.value) || 0)),
                    })
                  }
                  className="font-mono tabular-nums"
                />
              </div>
              <div className="sm:col-span-3">
                <InputField
                  label="Jatuh tempo"
                  type="date"
                  value={split.dueDate}
                  onChange={(e) => updateSplit(index, { dueDate: e.target.value })}
                />
              </div>
              <div className="sm:col-span-1">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={splits.length <= 2}
                  onClick={() => removeSplit(index)}
                  aria-label={`Hapus termin ${index + 1}`}
                  className="w-full text-danger"
                >
                  ×
                </Button>
              </div>
            </div>
          ))}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <Button
              variant="secondary"
              size="sm"
              disabled={splits.length >= 12}
              onClick={addSplit}
            >
              + Tambah Termin
            </Button>
            <div className="text-right text-xs">
              <p className="font-mono font-semibold text-text tabular-nums">
                Jumlah termin: {formatIdr(totalSplitIdr)} / {formatIdr(grandTotalIdr)}
              </p>
              {diffIdr !== 0 ? (
                <p role="alert" className="mt-0.5 font-medium text-danger tabular-nums">
                  Selisih {formatIdr(Math.abs(diffIdr))} ({diffIdr > 0 ? "kurang" : "berlebih"})
                </p>
              ) : (
                <p className="mt-0.5 font-medium text-success">Nominal termin sudah pas</p>
              )}
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-danger">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
