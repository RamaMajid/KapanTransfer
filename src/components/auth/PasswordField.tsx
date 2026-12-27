"use client";

import { useId, useState, type InputHTMLAttributes } from "react";

export interface PasswordFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "id"> {
  id?: string;
  label: string;
  error?: string;
  hint?: string;
  requiredMark?: boolean;
  visible?: boolean;
  onVisibilityChange?: (visible: boolean) => void;
}

/**
 * Accessible password field with a 44px show/hide toggle button so users
 * can verify typos without losing keyboard focus.
 */
export function PasswordField({
  id,
  label,
  error,
  hint,
  requiredMark,
  visible: controlledVisible,
  onVisibilityChange,
  className = "",
  ...props
}: PasswordFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const [internalVisible, setInternalVisible] = useState(false);

  const isVisible = controlledVisible ?? internalVisible;
  const describedBy =
    [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ") || undefined;

  function toggleVisibility() {
    const next = !isVisible;
    if (onVisibilityChange) {
      onVisibilityChange(next);
    } else {
      setInternalVisible(next);
    }
  }

  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-sm font-semibold text-text">
        {label}
        {requiredMark && (
          <span className="ml-0.5 text-danger" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <div className="relative">
        <input
          id={inputId}
          type={isVisible ? "text" : "password"}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={describedBy}
          className={`block min-h-11 w-full rounded-[8px] border bg-surface py-2 pr-12 pl-3.5 text-sm text-text placeholder:text-text-muted/70 transition-colors duration-150 disabled:bg-surface-elevated disabled:opacity-70 ${
            error ? "border-danger" : "border-border hover:border-text-muted/60"
          } ${className}`}
          {...props}
        />
        <button
          type="button"
          onClick={toggleVisibility}
          aria-label={isVisible ? `Sembunyikan ${label.toLowerCase()}` : `Lihat ${label.toLowerCase()}`}
          aria-pressed={isVisible}
          className="absolute top-0 right-0 inline-flex h-11 w-11 items-center justify-center rounded-r-[8px] text-text-muted transition-colors duration-150 hover:text-text"
        >
          {isVisible ? (
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.77 21.77 0 0 1 5.06-5.94" />
              <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a21.8 21.8 0 0 1-2.16 3.19" />
              <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
              <path d="M1 1l22 22" />
            </svg>
          ) : (
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          )}
        </button>
      </div>
      {hint && !error && (
        <p id={hintId} className="text-xs text-text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
