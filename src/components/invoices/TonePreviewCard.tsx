"use client";

import { useMemo, useState } from "react";
import { LottiePlayer } from "@/components/motion/LottiePlayer";
import { ScrambleText } from "@/components/motion/ScrambleText";
import { useCopyToClipboard } from "@/hooks/useCopyToClipboard";
import {
  DEFAULT_REMINDER_PRESETS,
  renderReminderTemplate,
  type ReminderTemplateVariables,
} from "@/shared/reminder-presets";
import type { ReminderTone } from "@/shared/schemas/common";

const TONE_OPTIONS: ReadonlyArray<{ value: ReminderTone; label: string; hint: string }> = [
  { value: "SOPAN", label: "Sopan", hint: "Ramah untuk klien baru atau hubungan personal" },
  { value: "PROFESIONAL", label: "Profesional", hint: "Formal dan rapi untuk tim finance / korporat" },
  { value: "TEGAS", label: "Tegas", hint: "Lugas saat tagihan melewati jatuh tempo" },
];

const OFFSET_OPTIONS: ReadonlyArray<{ value: number; label: string }> = [
  { value: -3, label: "H-3" },
  { value: 0, label: "Hari H" },
  { value: 3, label: "H+3" },
  { value: 7, label: "H+7" },
];

const SAMPLE_VARS: ReminderTemplateVariables = {
  client_name: "Ibu Ratna (PT Sinar Karya)",
  invoice_number: "KT-2026-0042",
  amount_idr: "Rp 4.500.000",
  due_date: "15 Januari 2027",
  invoice_url: "https://kapantransfer.id/i/contoh-tagihan",
  workspace_name: "Studio Aksara",
};

export interface TonePreviewCardProps {
  tone?: ReminderTone;
  onToneChange?: (tone: ReminderTone) => void;
  variables?: Partial<ReminderTemplateVariables>;
  heading?: string;
  compact?: boolean;
}

export function TonePreviewCard({
  tone: controlledTone,
  onToneChange,
  variables,
  heading = "Pratinjau pesan penagihan WhatsApp",
  compact = false,
}: TonePreviewCardProps) {
  const [internalTone, setInternalTone] = useState<ReminderTone>("SOPAN");
  const [offsetDays, setOffsetDays] = useState<number>(0);
  const { copiedKey, announcement, copy } = useCopyToClipboard();

  const activeTone = controlledTone ?? internalTone;
  const setTone = (next: ReminderTone) => {
    if (onToneChange) {
      onToneChange(next);
    } else {
      setInternalTone(next);
    }
  };

  const mergedVars: ReminderTemplateVariables = useMemo(
    () => ({
      client_name: variables?.client_name?.trim() || SAMPLE_VARS.client_name,
      invoice_number: variables?.invoice_number?.trim() || SAMPLE_VARS.invoice_number,
      amount_idr: variables?.amount_idr?.trim() || SAMPLE_VARS.amount_idr,
      due_date: variables?.due_date?.trim() || SAMPLE_VARS.due_date,
      invoice_url: variables?.invoice_url?.trim() || SAMPLE_VARS.invoice_url,
      workspace_name: variables?.workspace_name?.trim() || SAMPLE_VARS.workspace_name,
    }),
    [variables],
  );

  const preset = useMemo(() => {
    return (
      DEFAULT_REMINDER_PRESETS.find(
        (p) => p.tone === activeTone && p.offsetDays === offsetDays,
      ) ?? DEFAULT_REMINDER_PRESETS[0]!
    );
  }, [activeTone, offsetDays]);

  const renderedBody = useMemo(
    () => renderReminderTemplate(preset.bodyTemplate, mergedVars),
    [preset.bodyTemplate, mergedVars],
  );

  const activeToneInfo = TONE_OPTIONS.find((item) => item.value === activeTone);

  return (
    <div className="rounded-[16px] border border-border bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <LottiePlayer
            src="/animations/bell-ping.json"
            size={38}
            playKey={`${activeTone}-${offsetDays}`}
          />
          <div>
            <h3 className="text-sm font-bold text-text">{heading}</h3>
            {activeToneInfo && (
              <ScrambleText
                as="p"
                text={activeToneInfo.hint}
                durationMs={1150}
                className="mt-0.5 text-xs text-text-muted"
              />
            )}
          </div>
        </div>
        <span className="font-mono text-xs font-medium text-text-muted tabular-nums">
          {mergedVars.invoice_number}
        </span>
      </div>

      {/* Tone selector */}
      <div
        role="tablist"
        aria-label="Pilihan nada pesan penagihan"
        className="mt-4 grid grid-cols-3 gap-1.5 rounded-[10px] border border-border bg-surface-elevated p-1"
      >
        {TONE_OPTIONS.map((option) => {
          const selected = option.value === activeTone;
          return (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setTone(option.value)}
              className={`min-h-10 rounded-[8px] px-2.5 py-1.5 text-xs font-semibold transition-colors duration-150 sm:text-sm ${
                selected
                  ? "bg-primary text-on-primary"
                  : "text-text-muted hover:bg-surface hover:text-text"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {/* Offset schedule selector */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Jadwal pengingat">
        <span className="mr-1 text-xs font-medium text-text-muted">Jadwal:</span>
        {OFFSET_OPTIONS.map((opt) => {
          const active = opt.value === offsetDays;
          return (
            <button
              key={opt.value}
              type="button"
              aria-pressed={active}
              onClick={() => setOffsetDays(opt.value)}
              className={`min-h-9 rounded-[6px] border px-2.5 text-xs font-semibold transition-colors duration-150 ${
                active
                  ? "border-accent bg-surface-elevated text-warning"
                  : "border-border bg-surface text-text-muted hover:text-text"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Rendered message preview with case-preserving scramble on tone/schedule switch */}
      <div
        className={`mt-4 rounded-[12px] border border-border bg-bg ${compact ? "p-3.5" : "p-4"}`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-border pb-2 text-xs text-text-muted">
          <span className="font-semibold text-text">{mergedVars.workspace_name}</span>
          <span className="font-mono tabular-nums">{mergedVars.amount_idr}</span>
        </div>
        <ScrambleText
          as="p"
          text={renderedBody}
          triggerKey={`${activeTone}-${offsetDays}`}
          durationMs={1500}
          className="mt-3 whitespace-pre-line text-sm leading-relaxed text-text"
        />
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-xs text-text-muted">
          Otomatis berhenti begitu invoice ditandai lunas.
        </p>
        <button
          type="button"
          onClick={() => copy(renderedBody, "tone-preview", "Contoh pesan")}
          className="inline-flex min-h-9 shrink-0 items-center rounded-[8px] border border-border bg-surface px-3 text-xs font-semibold text-text transition-colors duration-150 hover:bg-surface-elevated"
        >
          {copiedKey === "tone-preview" ? "Tersalin" : "Salin Teks"}
        </button>
      </div>

      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}
