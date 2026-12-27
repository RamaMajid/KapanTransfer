"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "./useReducedMotion";

export interface LottiePlayerProps {
  src: string;
  loop?: boolean;
  size?: number;
  playKey?: string | number;
  className?: string;
  label?: string;
}

/**
 * Lightweight local Lottie SVG player using lottie-web.
 * Respects prefers-reduced-motion (renders final static frame) and cleans up
 * animation instances on unmount.
 */
export function LottiePlayer({
  src,
  loop = false,
  size = 56,
  playKey,
  className = "",
  label,
}: LottiePlayerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let cancelled = false;
    let instance: { destroy: () => void; goToAndStop: (frame: number, isFrame?: boolean) => void; totalFrames?: number } | null = null;

    async function load() {
      try {
        const lottieModule = await import("lottie-web");
        if (cancelled || !hostRef.current) return;
        const lottie = lottieModule.default ?? lottieModule;

        const anim = lottie.loadAnimation({
          container: hostRef.current,
          renderer: "svg",
          loop: reducedMotion ? false : loop,
          autoplay: !reducedMotion,
          path: src,
        });

        instance = anim;

        if (reducedMotion) {
          anim.addEventListener("DOMLoaded", () => {
            anim.goToAndStop(Math.max(0, (anim.totalFrames || 1) - 1), true);
          });
        }
      } catch {
        // Silent fallback if animation JSON cannot load
      }
    }

    void load();

    return () => {
      cancelled = true;
      try {
        instance?.destroy();
      } catch {
        // Ignore teardown errors
      }
    };
  }, [src, loop, playKey, reducedMotion]);

  return (
    <div
      ref={hostRef}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ width: size, height: size }}
      className={`inline-flex shrink-0 items-center justify-center ${className}`}
    />
  );
}
