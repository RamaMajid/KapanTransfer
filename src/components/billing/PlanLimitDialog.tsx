"use client";

import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

export interface PlanLimitDialogProps {
  open: boolean;
  message: string;
  onClose: () => void;
}

export function PlanLimitDialog({ open, message, onClose }: PlanLimitDialogProps) {
  const router = useRouter();

  return (
    <ConfirmDialog
      open={open}
      title="Batas paket aktif tercapai"
      description={message}
      confirmLabel="Lihat Pilihan Paket"
      cancelLabel="Tutup"
      onConfirm={() => {
        onClose();
        router.push("/billing");
      }}
      onClose={onClose}
    >
      <p className="rounded-[10px] border border-border bg-surface-elevated p-3 text-xs leading-relaxed text-text-muted">
        Isian formulir yang sedang Anda kerjakan tidak dihapus. Anda dapat menyimpannya sebagai
        draf atau meng-upgrade paket kapan saja.
      </p>
    </ConfirmDialog>
  );
}
