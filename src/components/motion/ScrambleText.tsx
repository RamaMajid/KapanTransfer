"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "./useReducedMotion";

const UPPER_GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const LOWER_GLYPHS = "abcdefghijklmnopqrstuvwxyz";
const DIGIT_GLYPHS = "0123456789";

export interface ScrambleTextProps {
  text: string;
  triggerKey?: string | number;
  durationMs?: number;
  className?: string;
  as?: "span" | "p" | "h1" | "h2" | "h3";
}

function pickGlyph(ch: string, seed: number): string {
  if (ch >= "0" && ch <= "9") {
    return DIGIT_GLYPHS[seed % DIGIT_GLYPHS.length] ?? ch;
  }
  if (ch >= "A" && ch <= "Z") {
    return UPPER_GLYPHS[seed % UPPER_GLYPHS.length] ?? ch;
  }
  if (ch >= "a" && ch <= "z") {
    return LOWER_GLYPHS[seed % LOWER_GLYPHS.length] ?? ch;
  }
  return ch;
}

/**
 * Case-preserving short text-scramble transition for route changes and
 * interactive reminder-tone copy previews. Respects prefers-reduced-motion
 * and cancels requestAnimationFrame cleanly on unmount.
 */
export function ScrambleText({
  text,
  triggerKey,
  durationMs = 1450,
  className = "",
  as: Tag = "span",
}: ScrambleTextProps) {
  const reducedMotion = useReducedMotion();
  const [rendered, setRendered] = useState(text);

  useEffect(() => {
    if (reducedMotion || text.length === 0) {
      return;
    }

    let rafId = 0;
    const start = performance.now();

    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const revealedCount = Math.floor(progress * text.length);

      let next = "";
      for (let i = 0; i < text.length; i++) {
        const ch = text[i]!;
        if (i < revealedCount || !/[A-Za-z0-9]/.test(ch)) {
          next += ch;
        } else {
          const seed = Math.floor(now / 58 + i * 7);
          next += pickGlyph(ch, seed);
        }
      }

      setRendered(progress >= 1 ? text : next);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [text, triggerKey, durationMs, reducedMotion]);

  const visibleText = reducedMotion ? text : rendered;

  return (
    <Tag className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{visibleText}</span>
    </Tag>
  );
}
