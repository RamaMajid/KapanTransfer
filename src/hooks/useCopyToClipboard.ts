"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function useCopyToClipboard(resetDelayMs = 2000) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const copy = useCallback(
    async (text: string, key = "default", label = "Teks") => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }

      try {
        if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
        } else if (typeof document !== "undefined") {
          const textarea = document.createElement("textarea");
          textarea.value = text;
          textarea.setAttribute("readonly", "");
          textarea.style.position = "fixed";
          textarea.style.opacity = "0";
          document.body.appendChild(textarea);
          textarea.select();
          document.execCommand("copy");
          document.body.removeChild(textarea);
        }
        setCopiedKey(key);
        setAnnouncement(`${label} berhasil disalin ke papan klip.`);
        timerRef.current = setTimeout(() => {
          setCopiedKey(null);
          setAnnouncement("");
        }, resetDelayMs);
        return true;
      } catch {
        setAnnouncement(`Gagal menyalin ${label.toLowerCase()}. Silakan salin secara manual.`);
        return false;
      }
    },
    [resetDelayMs],
  );

  return { copiedKey, announcement, copy };
}
