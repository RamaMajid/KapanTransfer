"use client";

import { useEffect, useRef, useState } from "react";
import { formatIdr } from "@/shared/format";
import { useReducedMotion } from "./useReducedMotion";

export interface CountUpNumberProps {
  value: number;
  format?: "idr" | "integer";
  durationMs?: number;
  className?: string;
  suffix?: string;
}

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

/**
 * Smooth counting animation for IDR currency and integer counters.
 * Triggers once when entering the viewport, respects prefers-reduced-motion,
 * and cleans up IntersectionObserver & requestAnimationFrame on unmount.
 */
export function CountUpNumber({
  value,
  format = "idr",
  durationMs = 1350,
  className = "",
  suffix = "",
}: CountUpNumberProps) {
  const reducedMotion = useReducedMotion();
  const ref = useRef<HTMLSpanElement | null>(null);
  const [displayValue, setDisplayValue] = useState(value);
  const previousValueRef = useRef(0);

  useEffect(() => {
    if (reducedMotion) {
      previousValueRef.current = value;
      return;
    }

    const node = ref.current;
    let rafId = 0;
    let observer: IntersectionObserver | null = null;

    const startAnimation = () => {
      const from = previousValueRef.current;
      const to = value;
      if (from === to) {
        setDisplayValue(to);
        return;
      }

      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / durationMs);
        const eased = easeOutQuart(t);
        const current = Math.round(from + (to - from) * eased);
        setDisplayValue(t >= 1 ? to : current);
        if (t < 1) {
          rafId = requestAnimationFrame(tick);
        } else {
          previousValueRef.current = to;
        }
      };

      rafId = requestAnimationFrame(tick);
    };

    if (node && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            observer?.disconnect();
            startAnimation();
          }
        },
        { threshold: 0.2 },
      );
      observer.observe(node);
    } else {
      startAnimation();
    }

    return () => {
      observer?.disconnect();
      cancelAnimationFrame(rafId);
    };
  }, [value, durationMs, reducedMotion]);

  const effectiveValue = reducedMotion ? value : displayValue;
  const formatted =
    format === "idr"
      ? formatIdr(effectiveValue)
      : new Intl.NumberFormat("id-ID").format(Math.trunc(effectiveValue));

  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {formatted}
      {suffix}
    </span>
  );
}
