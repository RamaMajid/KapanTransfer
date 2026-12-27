"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useReducedMotion } from "@/components/motion/useReducedMotion";

export type MascotMood =
  | "idle"
  | "focus-text"
  | "cover-eyes"
  | "peek"
  | "weak"
  | "fair"
  | "strong"
  | "error"
  | "success";

export interface KBellMascotProps {
  mood: MascotMood;
  /** Normalized 0..1 horizontal gaze target when user types in text/email fields */
  lookProgress?: number;
  speech?: string;
  compact?: boolean;
}

/**
 * Interactive cartoon/anime K-Bell mascot with smooth eyelid transitions,
 * natural periodic blinking, spring-curved hands aligned precisely over the eyes
 * when covering/peeking passwords, and expressive reactions to password strength.
 */
export function KBellMascot({
  mood,
  lookProgress,
  speech,
  compact = false,
}: KBellMascotProps) {
  const reducedMotion = useReducedMotion();
  const uid = useId().replace(/:/g, "");
  const leftClipId = `kt-eye-l-${uid}`;
  const rightClipId = `kt-eye-r-${uid}`;

  const svgRef = useRef<SVGSVGElement | null>(null);
  const [pointerOffset, setPointerOffset] = useState({ x: 0, y: 0 });
  const [blinking, setBlinking] = useState(false);

  // Subtle pointer eye-tracking when eyes are open
  useEffect(() => {
    if (reducedMotion || mood === "cover-eyes") {
      return;
    }

    const handlePointerMove = (event: PointerEvent) => {
      const el = svgRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = Math.max(-1, Math.min(1, (event.clientX - cx) / 280));
      const dy = Math.max(-1, Math.min(1, (event.clientY - cy) / 280));
      setPointerOffset({ x: dx * 5.2, y: dy * 3.4 });
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
    };
  }, [mood, reducedMotion]);

  // Natural gentle blink every ~4 seconds while open-eyed
  useEffect(() => {
    if (reducedMotion || mood === "cover-eyes" || mood === "strong" || mood === "success") {
      return;
    }

    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const intervalId = setInterval(() => {
      setBlinking(true);
      timeoutId = setTimeout(() => setBlinking(false), 140);
    }, 3900);

    return () => {
      clearInterval(intervalId);
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [mood, reducedMotion]);

  const isCovering = mood === "cover-eyes";
  const isPeeking = mood === "peek";
  const isHappy = mood === "strong" || mood === "success";
  const isWorried = mood === "weak" || mood === "error";
  const isWaving = mood === "idle" || mood === "success";

  const gazeX = isPeeking
    ? 4.2
    : mood === "focus-text" && typeof lookProgress === "number"
      ? (Math.max(0, Math.min(1, lookProgress)) - 0.5) * 10
      : reducedMotion
        ? 0
        : pointerOffset.x;

  const gazeY = isPeeking
    ? 1.5
    : mood === "focus-text"
      ? 3.2
      : reducedMotion
        ? 0
        : pointerOffset.y;

  // Smooth eyelid drop distance (0 = fully open, 30 = fully closed)
  const leftEyelidY = isCovering || isPeeking || blinking ? 30 : isWorried ? 7 : 0;
  const rightEyelidY = isCovering || blinking ? 30 : isPeeking ? 9 : isWorried ? 7 : 0;

  // Calibrated smooth spring hand positions:
  // Eye centers are (92, 124) and (148, 124).
  // Left paw rests at (44, 166) -> covering moves (+46, -42) directly over left eye (90, 124).
  // Right paw rests at (196, 166) -> covering moves (-46, -42) directly over right eye (150, 124).
  const leftHandTransform =
    isCovering || isPeeking
      ? "translate(46px, -42px) rotate(14deg) scale(1.06)"
      : isHappy
        ? "translate(-4px, -22px) rotate(-18deg)"
        : "translate(0px, 0px) rotate(0deg)";

  const rightHandTransform = isCovering
    ? "translate(-46px, -42px) rotate(-14deg) scale(1.06)"
    : isPeeking
      ? "translate(-32px, -12px) rotate(-26deg) scale(1.02)"
      : isWaving
        ? "translate(6px, -26px) rotate(10deg)"
        : isHappy
          ? "translate(4px, -22px) rotate(18deg)"
          : "translate(0px, 0px) rotate(0deg)";

  const headTilt = isPeeking
    ? "rotate(-4deg) translateY(1px)"
    : isCovering
      ? "translateY(2px)"
      : isWorried
        ? "rotate(2deg)"
        : "rotate(0deg)";

  const sizePx = compact ? 96 : 196;

  return (
    <div className="flex flex-col items-center">
      {speech && (
        <div
          role="status"
          aria-live="polite"
          className="mb-2.5 max-w-xs rounded-[12px] border border-white/25 bg-white/95 px-3.5 py-1.5 text-center text-xs font-semibold text-[#0F172A] shadow-sm transition-opacity duration-200 dark:bg-[#0F1A1E]/95 dark:text-[#F1F5F9]"
        >
          {speech}
        </div>
      )}

      <svg
        ref={svgRef}
        width={sizePx}
        height={sizePx}
        viewBox="0 0 240 240"
        fill="none"
        role="img"
        aria-label="Maskot K-Bell KapanTransfer"
        className={`select-none ${mood === "error" ? "kt-animate-shake" : ""}`}
      >
        <defs>
          <clipPath id={leftClipId}>
            <ellipse cx="92" cy="124" rx="14" ry="15" />
          </clipPath>
          <clipPath id={rightClipId}>
            <ellipse cx="148" cy="124" rx="14" ry="15" />
          </clipPath>
        </defs>

        {/* Ground shadow */}
        <ellipse cx="120" cy="216" rx="54" ry="8.5" fill="#022C22" fillOpacity="0.26" />

        {/* Plump feet */}
        <ellipse cx="80" cy="198" rx="18" ry="11.5" transform="rotate(-14 80 198)" fill="#065F46" />
        <ellipse cx="160" cy="198" rx="18" ry="11.5" transform="rotate(14 160 198)" fill="#065F46" />

        {/* Breathing + head-tilt body group */}
        <g
          className={!isCovering && !isPeeking ? "kt-animate-breathe" : ""}
          style={{
            transform: headTilt,
            transformOrigin: "120px 134px",
            transition: "transform 340ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          {/* Bell ears & hammer group */}
          <g className={isHappy ? "kt-animate-bell" : ""}>
            <rect x="113" y="29" width="14" height="20" rx="5" fill="#065F46" />
            <rect x="100" y="23" width="40" height="10" rx="5" fill="#F59E0B" />

            <path
              d="M42 74 C36 48, 62 32, 86 44 L52 80 Z"
              fill="#F59E0B"
              stroke="#065F46"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <path
              d="M198 74 C204 48, 178 32, 154 44 L188 80 Z"
              fill="#F59E0B"
              stroke="#065F46"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <path d="M54 54 C60 47, 68 45, 74 47" stroke="#FEF3C7" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M186 54 C180 47, 172 45, 166 47" stroke="#FEF3C7" strokeWidth="3.5" strokeLinecap="round" />
          </g>

          {/* Main Pine Emerald body */}
          <circle cx="120" cy="126" r="76" fill="#047857" stroke="#065F46" strokeWidth="5" />
          <path
            d="M66 84 A65 65 0 0 1 114 60"
            stroke="#34D399"
            strokeWidth="5"
            strokeLinecap="round"
            opacity="0.7"
          />

          {/* Inner Paper Mist face */}
          <circle cx="120" cy="128" r="59" fill="#F8FAFC" />

          {/* Subtle K emblem */}
          <g opacity="0.9">
            <rect x="108" y="75" width="24" height="16" rx="5" fill="#047857" />
            <path
              d="M115 79 V87 M124 79 L118 83 L124 87"
              stroke="#FFFFFF"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* Rosy cheeks with smooth opacity */}
          <g
            style={{
              opacity: isHappy ? 0.5 : isPeeking || mood === "idle" ? 0.24 : 0.12,
              transition: "opacity 260ms ease",
            }}
          >
            <ellipse cx="80" cy="144" rx="9" ry="5" fill="#F59E0B" />
            <ellipse cx="160" cy="144" rx="9" ry="5" fill="#F59E0B" />
          </g>

          {/* Open / Blinking / Eyelid Eyes (smoothly cross-faded with Happy Eyes) */}
          <g
            style={{
              opacity: isHappy ? 0 : 1,
              transition: "opacity 180ms ease",
            }}
          >
            {/* Left Eye */}
            <g>
              <ellipse cx="92" cy="124" rx="14" ry="15" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3" />
              <g clipPath={`url(#${leftClipId})`}>
                <g
                  style={{
                    transform: `translate(${gazeX}px, ${gazeY}px)`,
                    transition: "transform 110ms ease-out",
                  }}
                >
                  <circle cx="92" cy="125" r="7" fill="#0F172A" />
                  <circle cx="94.8" cy="121.8" r="2.5" fill="#FFFFFF" />
                  <circle cx="89.5" cy="127.8" r="1.2" fill="#FFFFFF" opacity="0.85" />
                </g>
                {/* Animated Upper Eyelid */}
                <rect
                  x="76"
                  y="93"
                  width="32"
                  height="32"
                  rx="6"
                  fill="#047857"
                  style={{
                    transform: `translateY(${leftEyelidY}px)`,
                    transition: "transform 260ms cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                />
                <line
                  x1="77"
                  y1="125"
                  x2="107"
                  y2="125"
                  stroke="#0F172A"
                  strokeWidth="3"
                  strokeLinecap="round"
                  style={{
                    transform: `translateY(${leftEyelidY - 30}px)`,
                    opacity: leftEyelidY > 3 ? 1 : 0,
                    transition: "transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease",
                  }}
                />
              </g>
              {/* Re-draw crisp eye rim on top of eyelid */}
              <ellipse cx="92" cy="124" rx="14" ry="15" stroke="#0F172A" strokeWidth="3" fill="none" />
            </g>

            {/* Right Eye */}
            <g>
              <ellipse cx="148" cy="124" rx="14" ry="15" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3" />
              <g clipPath={`url(#${rightClipId})`}>
                <g
                  style={{
                    transform: `translate(${gazeX}px, ${gazeY}px)`,
                    transition: "transform 110ms ease-out",
                  }}
                >
                  <circle cx="148" cy="125" r="7" fill="#0F172A" />
                  <circle cx="150.8" cy="121.8" r="2.5" fill="#FFFFFF" />
                  <circle cx="145.5" cy="127.8" r="1.2" fill="#FFFFFF" opacity="0.85" />
                </g>
                {/* Animated Upper Eyelid */}
                <rect
                  x="132"
                  y="93"
                  width="32"
                  height="32"
                  rx="6"
                  fill="#047857"
                  style={{
                    transform: `translateY(${rightEyelidY}px)`,
                    transition: "transform 260ms cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                />
                <line
                  x1="133"
                  y1="125"
                  x2="163"
                  y2="125"
                  stroke="#0F172A"
                  strokeWidth="3"
                  strokeLinecap="round"
                  style={{
                    transform: `translateY(${rightEyelidY - 30}px)`,
                    opacity: rightEyelidY > 3 ? 1 : 0,
                    transition: "transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease",
                  }}
                />
              </g>
              <ellipse cx="148" cy="124" rx="14" ry="15" stroke="#0F172A" strokeWidth="3" fill="none" />
            </g>

            {/* Expressive eyebrows */}
            <path
              d="M80 105 Q92 101 104 105"
              stroke="#0F172A"
              strokeWidth="3.2"
              strokeLinecap="round"
              fill="none"
              style={{
                transform: isWorried ? "rotate(12deg) translateY(2px)" : "rotate(0deg)",
                transformOrigin: "92px 104px",
                transition: "transform 260ms ease",
              }}
            />
            <path
              d="M136 105 Q148 101 160 105"
              stroke="#0F172A"
              strokeWidth="3.2"
              strokeLinecap="round"
              fill="none"
              style={{
                transform: isWorried
                  ? "rotate(-12deg) translateY(2px)"
                  : isPeeking
                    ? "translateY(-3px) rotate(6deg)"
                    : "rotate(0deg)",
                transformOrigin: "148px 104px",
                transition: "transform 260ms ease",
              }}
            />
          </g>

          {/* Happy Arc Eyes (^ ^) */}
          <g
            style={{
              opacity: isHappy ? 1 : 0,
              transform: isHappy ? "scale(1)" : "scale(0.9)",
              transformOrigin: "120px 124px",
              transition: "opacity 200ms ease, transform 240ms cubic-bezier(0.34, 1.4, 0.64, 1)",
            }}
          >
            <path d="M80 126 Q92 112 104 126" stroke="#0F172A" strokeWidth="4.5" strokeLinecap="round" fill="none" />
            <path d="M136 126 Q148 112 160 126" stroke="#0F172A" strokeWidth="4.5" strokeLinecap="round" fill="none" />
          </g>

          {/* Mouth */}
          <g style={{ transition: "opacity 200ms ease" }}>
            {isHappy ? (
              <path
                d="M104 148 Q120 166 136 148 Z"
                fill="#047857"
                stroke="#0F172A"
                strokeWidth="3"
                strokeLinejoin="round"
              />
            ) : isWorried ? (
              <path
                d="M107 157 Q120 148 133 157"
                stroke="#0F172A"
                strokeWidth="3.4"
                strokeLinecap="round"
                fill="none"
              />
            ) : isPeeking || mood === "fair" ? (
              <path
                d="M109 153 Q120 158 131 151"
                stroke="#0F172A"
                strokeWidth="3.4"
                strokeLinecap="round"
                fill="none"
              />
            ) : (
              <path
                d="M106 150 Q120 162 134 150"
                stroke="#0F172A"
                strokeWidth="3.4"
                strokeLinecap="round"
                fill="none"
              />
            )}
          </g>
        </g>

        {/* Left cartoon hand (smooth spring glide directly onto left eye) */}
        <g
          style={{
            transform: leftHandTransform,
            transformOrigin: "44px 166px",
            transition: "transform 380ms cubic-bezier(0.34, 1.32, 0.64, 1)",
          }}
        >
          <path
            d="M28 166 C26 150, 38 142, 50 146 C60 149, 64 162, 56 174 C48 184, 30 180, 28 166 Z"
            fill="#F8FAFC"
            stroke="#065F46"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          {/* Subtle finger creases */}
          <path d="M39 152 L42 162 M48 151 L49 161" stroke="#065F46" strokeWidth="2.4" strokeLinecap="round" opacity="0.55" />
        </g>

        {/* Right cartoon hand (waves gently on idle, glides smoothly over right eye, lowers smoothly on peek) */}
        <g
          style={{
            transform: rightHandTransform,
            transformOrigin: "196px 166px",
            transition: "transform 380ms cubic-bezier(0.34, 1.32, 0.64, 1)",
          }}
        >
          <g className={isWaving && !isCovering && !isPeeking ? "kt-animate-wave" : ""}>
            <path
              d="M212 166 C214 150, 202 142, 190 146 C180 149, 176 162, 184 174 C192 184, 210 180, 212 166 Z"
              fill="#F8FAFC"
              stroke="#065F46"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <path d="M201 152 L198 162 M192 151 L191 161" stroke="#065F46" strokeWidth="2.4" strokeLinecap="round" opacity="0.55" />
          </g>
        </g>

        {/* Celebration gleam marks around bell ears */}
        <g
          stroke="#F59E0B"
          strokeWidth="3.5"
          strokeLinecap="round"
          style={{
            opacity: isHappy ? 1 : 0,
            transform: isHappy ? "scale(1)" : "scale(0.85)",
            transformOrigin: "120px 55px",
            transition: "opacity 220ms ease, transform 260ms ease",
          }}
        >
          <path d="M26 42 L34 48" />
          <path d="M22 60 L31 60" />
          <path d="M214 42 L206 48" />
          <path d="M218 60 L209 60" />
        </g>
      </svg>
    </div>
  );
}
