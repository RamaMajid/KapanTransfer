"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ScrambleText } from "@/components/motion/ScrambleText";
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
 * Interactive anime/cartoon K-Bell mascot with a sharp, slightly mischievous
 * debt-collector personality. No involuntary blinking; eyelids are mathematically
 * calibrated above the eye sockets so pupils stay crisp when squinting; cartoon
 * gloved hands glide cleanly over the eyes when covering/peeking passwords;
 * speech commands are highlighted with ScrambleText.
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
      setPointerOffset({ x: dx * 4.8, y: dy * 3.0 });
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
    };
  }, [mood, reducedMotion]);

  const isCovering = mood === "cover-eyes";
  const isPeeking = mood === "peek";
  const isHappy = mood === "strong" || mood === "success";
  const isWeak = mood === "weak";
  const isError = mood === "error";
  const isFair = mood === "fair";
  const isWaving = mood === "idle" || mood === "success";

  const gazeX = isPeeking
    ? 4.6
    : mood === "focus-text" && typeof lookProgress === "number"
      ? (Math.max(0, Math.min(1, lookProgress)) - 0.5) * 9.5
      : reducedMotion
        ? 0
        : pointerOffset.x;

  const gazeY = isPeeking
    ? 1.5
    : mood === "focus-text"
      ? 2.8
      : isWeak || isError
        ? 2.2
        : reducedMotion
          ? 0
          : pointerOffset.y;

  // Eye socket vertical span: y = 110 .. 138 (center 124, ry 14).
  // Upper eyelid rect sits at y = 78, height = 32 (bottom edge exactly at y = 110 when drop = 0).
  // Pupil sits at cy = 126, r = 6.2 (y = 119.8 .. 132.2), so drops <= 9 keep pupil sharp & visible!
  const leftEyelidDrop =
    isCovering || isPeeking
      ? 28
      : isWeak || isError
        ? 9
        : isFair
          ? 6
          : mood === "focus-text"
            ? 3
            : 5;

  const rightEyelidDrop = isCovering
    ? 28
    : isPeeking
      ? 7
      : isWeak || isError
        ? 9
        : isFair
          ? 6
          : mood === "focus-text"
            ? 3
            : 5;

  // Gloved hand animations (smooth spring glide, anatomically shaped with thumb + fingers)
  // Left glove rests at side/hip (32, 166) -> covers left eye (92, 124) cleanly via translate(+56, -42)
  // Right glove rests at side (208, 166) -> covers right eye (148, 124) cleanly via translate(-56, -42)
  const leftHandTransform =
    isCovering || isPeeking
      ? "translate(56px, -42px) rotate(16deg)"
      : isWeak || isError
        ? "translate(10px, -6px) rotate(-14deg)"
        : isHappy
          ? "translate(-6px, -24px) rotate(-20deg)"
          : "translate(6px, -4px) rotate(-8deg)";

  const rightHandTransform = isCovering
    ? "translate(-56px, -42px) rotate(-16deg)"
    : isPeeking
      ? "translate(-22px, -4px) rotate(-28deg)"
      : isWeak || isError
        ? "translate(-10px, -6px) rotate(14deg)"
        : isWaving
          ? "translate(4px, -28px) rotate(8deg)"
          : isHappy
            ? "translate(6px, -24px) rotate(20deg)"
            : "translate(-6px, -4px) rotate(8deg)";

  const headTilt = isPeeking
    ? "rotate(-4.5deg) translateY(1px)"
    : isCovering
      ? "translateY(2px)"
      : isWeak || isError
        ? "rotate(2.5deg)"
        : "rotate(0deg)";

  const sizePx = compact ? 96 : 196;

  return (
    <div className="flex flex-col items-center">
      {speech && (
        <div
          role="status"
          aria-live="polite"
          className="mb-3 flex max-w-xs items-center gap-2 rounded-[12px] border border-[#F59E0B]/65 bg-white px-4 py-2 text-center shadow-md dark:border-[#FBBF24]/55 dark:bg-[#102026]"
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 shrink-0 rounded-full ${
              isWeak || isError
                ? "bg-danger"
                : isHappy
                  ? "bg-success"
                  : "bg-[#F59E0B]"
            }`}
          />
          <ScrambleText
            as="p"
            text={speech}
            triggerKey={speech}
            durationMs={1250}
            className="text-left text-[13px] leading-snug font-bold text-[#0F172A] dark:text-[#F8FAFC]"
          />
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
        className={`select-none ${isError ? "kt-animate-shake" : ""}`}
      >
        <defs>
          <clipPath id={leftClipId}>
            <ellipse cx="92" cy="124" rx="14" ry="14" />
          </clipPath>
          <clipPath id={rightClipId}>
            <ellipse cx="148" cy="124" rx="14" ry="14" />
          </clipPath>
        </defs>

        {/* Ground shadow */}
        <ellipse cx="120" cy="216" rx="54" ry="8.5" fill="#022C22" fillOpacity="0.28" />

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
          {/* Bell ears & hammer */}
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

          {/* Subtle K emblem on forehead */}
          <g opacity="0.92">
            <rect x="108" y="75" width="24" height="16" rx="5" fill="#047857" />
            <path
              d="M115 79 V87 M124 79 L118 83 L124 87"
              stroke="#FFFFFF"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* Subtle anime cheek glow only on happy/smug victory */}
          <g
            style={{
              opacity: isHappy ? 0.42 : 0,
              transition: "opacity 240ms ease",
            }}
          >
            <ellipse cx="80" cy="145" rx="8.5" ry="4.5" fill="#F59E0B" />
            <ellipse cx="160" cy="145" rx="8.5" ry="4.5" fill="#F59E0B" />
          </g>

          {/* Sharp Expressive Eyes (NO involuntary blinking; calibrated eyelids) */}
          <g
            style={{
              opacity: isHappy ? 0 : 1,
              transition: "opacity 180ms ease",
            }}
          >
            {/* Left Eye */}
            <g>
              <ellipse cx="92" cy="124" rx="14" ry="14" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3" />
              <g clipPath={`url(#${leftClipId})`}>
                <g
                  style={{
                    transform: `translate(${gazeX}px, ${gazeY}px)`,
                    transition: "transform 110ms ease-out",
                  }}
                >
                  <circle cx="92" cy="126" r="6.3" fill="#0F172A" />
                  {/* Sharp amber iris ring for subtle playful-antagonist glint */}
                  <circle cx="92" cy="126" r="2.7" fill="#F59E0B" opacity={isWeak || isError ? "0.95" : "0.55"} />
                  <circle cx="92" cy="126" r="1.4" fill="#0F172A" />
                  <circle cx="94.8" cy="123" r="2.1" fill="#FFFFFF" />
                </g>
                {/* Calibrated Upper Eyelid (bottom edge sits at y = 110 at drop = 0) */}
                <rect
                  x="76"
                  y="78"
                  width="32"
                  height="32"
                  fill="#065F46"
                  style={{
                    transform: `translateY(${leftEyelidDrop}px)`,
                    transition: "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                />
                <line
                  x1="76"
                  y1="110"
                  x2="108"
                  y2="110"
                  stroke="#0F172A"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  style={{
                    transform: `translateY(${leftEyelidDrop}px)`,
                    opacity: leftEyelidDrop > 1 ? 1 : 0,
                    transition: "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms ease",
                  }}
                />
              </g>
              <ellipse cx="92" cy="124" rx="14" ry="14" stroke="#0F172A" strokeWidth="3" fill="none" />
            </g>

            {/* Right Eye */}
            <g>
              <ellipse cx="148" cy="124" rx="14" ry="14" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3" />
              <g clipPath={`url(#${rightClipId})`}>
                <g
                  style={{
                    transform: `translate(${gazeX}px, ${gazeY}px)`,
                    transition: "transform 110ms ease-out",
                  }}
                >
                  <circle cx="148" cy="126" r="6.3" fill="#0F172A" />
                  <circle cx="148" cy="126" r="2.7" fill="#F59E0B" opacity={isWeak || isError ? "0.95" : "0.55"} />
                  <circle cx="148" cy="126" r="1.4" fill="#0F172A" />
                  <circle cx="150.8" cy="123" r="2.1" fill="#FFFFFF" />
                </g>
                {/* Calibrated Upper Eyelid */}
                <rect
                  x="132"
                  y="78"
                  width="32"
                  height="32"
                  fill="#065F46"
                  style={{
                    transform: `translateY(${rightEyelidDrop}px)`,
                    transition: "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                />
                <line
                  x1="132"
                  y1="110"
                  x2="164"
                  y2="110"
                  stroke="#0F172A"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  style={{
                    transform: `translateY(${rightEyelidDrop}px)`,
                    opacity: rightEyelidDrop > 1 ? 1 : 0,
                    transition: "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms ease",
                  }}
                />
              </g>
              <ellipse cx="148" cy="124" rx="14" ry="14" stroke="#0F172A" strokeWidth="3" fill="none" />
            </g>

            {/* Sharp anime brows (slightly mischievous / stern collector vibe) */}
            <path
              d="M78 103 L105 108"
              stroke="#0F172A"
              strokeWidth="3.8"
              strokeLinecap="round"
              style={{
                transform:
                  isWeak || isError
                    ? "translateY(3px) rotate(12deg)"
                    : isFair
                      ? "translateY(1px) rotate(5deg)"
                      : "rotate(2deg)",
                transformOrigin: "92px 106px",
                transition: "transform 260ms ease",
              }}
            />
            <path
              d="M162 103 L135 108"
              stroke="#0F172A"
              strokeWidth="3.8"
              strokeLinecap="round"
              style={{
                transform:
                  isWeak || isError
                    ? "translateY(3px) rotate(-12deg)"
                    : isPeeking
                      ? "translateY(-4px) rotate(9deg)"
                      : isFair
                        ? "translateY(1px) rotate(-5deg)"
                        : "rotate(-2deg)",
                transformOrigin: "148px 106px",
                transition: "transform 260ms ease",
              }}
            />
          </g>

          {/* Confident Victory Eyes (^ ^) on Strong / Success */}
          <g
            style={{
              opacity: isHappy ? 1 : 0,
              transform: isHappy ? "scale(1)" : "scale(0.9)",
              transformOrigin: "120px 124px",
              transition: "opacity 200ms ease, transform 240ms cubic-bezier(0.34, 1.4, 0.64, 1)",
            }}
          >
            <path d="M79 126 Q92 111 105 126" stroke="#0F172A" strokeWidth="4.5" strokeLinecap="round" fill="none" />
            <path d="M135 126 Q148 111 161 126" stroke="#0F172A" strokeWidth="4.5" strokeLinecap="round" fill="none" />
          </g>

          {/* Mouth — sharp smug smirk on idle, judging frown on weak, triumphant grin on strong */}
          <g>
            {isHappy ? (
              <path
                d="M102 148 Q120 166 138 146 Z"
                fill="#047857"
                stroke="#0F172A"
                strokeWidth="3"
                strokeLinejoin="round"
              />
            ) : isWeak || isError ? (
              /* Judging crooked smirk-frown */
              <path
                d="M105 157 Q118 150 135 155"
                stroke="#0F172A"
                strokeWidth="3.6"
                strokeLinecap="round"
                fill="none"
              />
            ) : isFair ? (
              /* Flat skeptical line */
              <path
                d="M108 154 L132 152"
                stroke="#0F172A"
                strokeWidth="3.6"
                strokeLinecap="round"
              />
            ) : isPeeking ? (
              /* Sly curious smirk */
              <path
                d="M108 154 Q122 158 135 149"
                stroke="#0F172A"
                strokeWidth="3.6"
                strokeLinecap="round"
                fill="none"
              />
            ) : (
              /* Confident asymmetric debt-collector smirk */
              <path
                d="M106 153 Q122 162 137 148"
                stroke="#0F172A"
                strokeWidth="3.6"
                strokeLinecap="round"
                fill="none"
              />
            )}
          </g>
        </g>

        {/* Left Anime Gloved Hand (distinct wrist cuff + thumb + 3 curved fingers) */}
        <g
          style={{
            transform: leftHandTransform,
            transformOrigin: "36px 166px",
            transition: "transform 360ms cubic-bezier(0.34, 1.28, 0.64, 1)",
          }}
        >
          {/* Wrist cuff */}
          <rect x="20" y="168" width="22" height="10" rx="5" transform="rotate(-14 20 168)" fill="#065F46" />
          {/* Gloved palm + thumb + fingers silhouette */}
          <path
            d="M22 167 C18 156, 22 145, 31 144 C35 143, 39 146, 40 148 C43 142, 51 143, 53 149 C57 148, 61 153, 58 159 C60 164, 56 171, 49 173 L28 174 C24 174, 22 171, 22 167 Z"
            fill="#F8FAFC"
            stroke="#0F172A"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          {/* Finger fold lines */}
          <path d="M35 148 L36 160 M45 148 L45 161 M53 152 L51 162" stroke="#475569" strokeWidth="2.2" strokeLinecap="round" />
        </g>

        {/* Right Anime Gloved Hand (mirrors left, waves smoothly on idle, lifts cleanly on peek) */}
        <g
          style={{
            transform: rightHandTransform,
            transformOrigin: "204px 166px",
            transition: "transform 360ms cubic-bezier(0.34, 1.28, 0.64, 1)",
          }}
        >
          <g className={isWaving && !isCovering && !isPeeking ? "kt-animate-wave" : ""}>
            <rect x="198" y="168" width="22" height="10" rx="5" transform="rotate(14 198 168)" fill="#065F46" />
            <path
              d="M218 167 C222 156, 218 145, 209 144 C205 143, 201 146, 200 148 C197 142, 189 143, 187 149 C183 148, 179 153, 182 159 C180 164, 184 171, 191 173 L212 174 C216 174, 218 171, 218 167 Z"
              fill="#F8FAFC"
              stroke="#0F172A"
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
            <path d="M205 148 L204 160 M195 148 L195 161 M187 152 L189 162" stroke="#475569" strokeWidth="2.2" strokeLinecap="round" />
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
