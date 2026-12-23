const idrFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/**
 * Format integer IDR amount (no decimals) to Indonesian standard (e.g. "Rp 1.500.000").
 */
export function formatIdr(amountIdr: number | bigint): string {
  const numeric = typeof amountIdr === "bigint" ? Number(amountIdr) : Math.trunc(amountIdr);
  // Normalize non-breaking space from Intl to standard ASCII space for deterministic display & tests
  return idrFormatter.format(numeric).replace(/\u00A0/g, " ");
}

/**
 * Format date in Indonesian locale using the workspace timezone (defaults to Asia/Jakarta WIB).
 */
export function formatDateId(date: Date | string, timeZone = "Asia/Jakarta"): string {
  const parsed = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone,
  }).format(parsed);
}

/**
 * Normalize Indonesian or international WhatsApp numbers into E.164 digits without '+' (e.g. 6281234567890).
 * Returns null if the resulting number is outside valid length bounds (10..15 digits).
 */
export function normalizeWhatsappNumber(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, "").replace(/^\+/, "");
  if (!/^\d+$/.test(digits)) {
    return null;
  }

  let normalized = digits;
  if (normalized.startsWith("0")) {
    normalized = `62${normalized.slice(1)}`;
  } else if (normalized.startsWith("8")) {
    normalized = `62${normalized}`;
  }

  if (normalized.length < 10 || normalized.length > 15) {
    return null;
  }

  return normalized;
}

