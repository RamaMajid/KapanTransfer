"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { KBellMascot, type MascotMood } from "@/components/auth/KBellMascot";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { ThemeToggle } from "@/components/brand/ThemeToggle";
import { ScrambleText } from "@/components/motion/ScrambleText";

export interface AuthSplitShellProps {
  mood: MascotMood;
  lookProgress?: number;
  speech: string;
  asideHeading: string;
  asideSubtitle: string;
  wideForm?: boolean;
  children: ReactNode;
}

export function AuthSplitShell({
  mood,
  lookProgress,
  speech,
  asideHeading,
  asideSubtitle,
  wideForm = false,
  children,
}: AuthSplitShellProps) {
  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-12">
      {/* Left Interactive Mascot Showcase Panel (Desktop, clean brand surface without WebGL) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#064E3B] p-8 text-white lg:col-span-5 lg:flex dark:bg-[#0B171B]">
        {/* Crisp architectural arc accent matching the K-Bell silhouette */}
        <svg
          aria-hidden="true"
          viewBox="0 0 420 420"
          className="pointer-events-none absolute -right-24 -bottom-24 h-96 w-96 opacity-15"
          fill="none"
        >
          <circle cx="210" cy="210" r="180" stroke="#34D399" strokeWidth="2" />
          <circle cx="210" cy="210" r="132" stroke="#F59E0B" strokeWidth="1.5" />
        </svg>

        <div className="relative z-10">
          <Link
            href="/"
            aria-label="Kembali ke beranda KapanTransfer"
            className="inline-flex items-center gap-2.5"
          >
            <BrandLogo variant="mark" size={36} priority />
            <span className="text-lg font-extrabold tracking-tight text-white">
              Kapan<span className="text-[#34D399]">Transfer</span>
            </span>
          </Link>
        </div>

        <div className="relative z-10 my-auto flex flex-col items-center py-4">
          <KBellMascot mood={mood} lookProgress={lookProgress} speech={speech} />
          <div className="mt-5 max-w-sm text-center">
            <ScrambleText
              as="h2"
              text={asideHeading}
              durationMs={1400}
              className="text-xl font-extrabold tracking-tight text-white"
            />
            <p className="mt-2 text-sm leading-relaxed text-white/80">{asideSubtitle}</p>
          </div>
        </div>

        <div className="relative z-10 border-t border-white/15 pt-3 text-xs text-white/75">
          Tagih tanpa sungkan, cair lebih cepat.
        </div>
      </aside>

      {/* Right Form Panel (tight vertical spacing so Register fits 1 desktop viewport cleanly) */}
      <div className="flex flex-col bg-bg lg:col-span-7">
        <header className="flex items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <Link href="/" aria-label="Kembali ke beranda KapanTransfer" className="lg:invisible">
            <BrandLogo variant="primary" size={32} priority />
          </Link>
          <ThemeToggle />
        </header>

        <main
          className={`mx-auto flex w-full flex-1 flex-col justify-center px-4 pb-6 sm:px-6 ${
            wideForm ? "max-w-xl" : "max-w-md"
          }`}
        >
          {/* Compact Mascot on Mobile */}
          <div className="mb-3 flex justify-center lg:hidden">
            <KBellMascot mood={mood} lookProgress={lookProgress} speech={speech} compact />
          </div>

          <div className="rounded-[18px] border border-border bg-surface p-5 sm:p-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
