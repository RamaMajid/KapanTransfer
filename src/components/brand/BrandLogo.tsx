interface BrandLogoProps {
  variant?: "primary" | "mark" | "mono";
  size?: number;
  className?: string;
  priority?: boolean;
}

/**
 * Renders the approved K-Bell Anime SVG brand assets cleanly in both light and dark modes.
 * On dark backgrounds, the mark/lockup sits inside a crisp paper-mist badge or renders the
 * wordmark using semantic tokens so contrast stays WCAG AA without altering immutable brand SVGs.
 */
export function BrandLogo({
  variant = "primary",
  size = 36,
  className = "",
  priority = false,
}: BrandLogoProps) {
  const fetchPriorityProps = priority ? { fetchPriority: "high" as const } : {};

  if (variant === "mark") {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-[10px] bg-white p-1 ring-1 ring-border ${className}`}
        style={{ width: size, height: size }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/logo-mark.svg"
          alt="Logo KapanTransfer"
          width={size - 8}
          height={size - 8}
          className="h-full w-full object-contain"
          {...fetchPriorityProps}
        />
      </span>
    );
  }

  if (variant === "mono") {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src="/brand/logo-mono.svg"
        alt="KapanTransfer"
        width={size}
        height={size}
        className={`shrink-0 object-contain dark:invert ${className}`}
        {...fetchPriorityProps}
      />
    );
  }

  return (
    <span className={`inline-flex shrink-0 items-center gap-2.5 ${className}`}>
      <span
        className="inline-flex shrink-0 items-center justify-center rounded-[10px] bg-white p-1 ring-1 ring-border"
        style={{ width: size, height: size }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/logo-mark.svg"
          alt=""
          aria-hidden="true"
          width={size - 8}
          height={size - 8}
          className="h-full w-full object-contain"
          {...fetchPriorityProps}
        />
      </span>
      <span className="text-lg font-extrabold tracking-tight text-text">
        Kapan<span className="text-primary">Transfer</span>
      </span>
    </span>
  );
}
