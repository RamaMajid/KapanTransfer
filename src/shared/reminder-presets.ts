import type { ReminderTone } from "./schemas/common";

export interface ReminderPreset {
  tone: ReminderTone;
  offsetDays: number;
  subjectTemplate: string;
  bodyTemplate: string;
}

export interface ReminderTemplateVariables {
  client_name: string;
  invoice_number: string;
  amount_idr: string;
  due_date: string;
  invoice_url: string;
  workspace_name: string;
}

export const DEFAULT_REMINDER_PRESETS: readonly ReminderPreset[] = [
  // SOPAN
  {
    tone: "SOPAN",
    offsetDays: -3,
    subjectTemplate: "Pengingat Ramah: Tagihan {{invoice_number}} jatuh tempo {{due_date}}",
    bodyTemplate:
      "Halo {{client_name}}, izin mengingatkan dengan ramah bahwa tagihan {{invoice_number}} dari {{workspace_name}} sebesar {{amount_idr}} akan jatuh tempo pada {{due_date}}. Detail dan cara bayar bisa dicek di {{invoice_url}}. Terima kasih banyak atas kerja samanya.",
  },
  {
    tone: "SOPAN",
    offsetDays: 0,
    subjectTemplate: "Tagihan {{invoice_number}} jatuh tempo hari ini",
    bodyTemplate:
      "Halo {{client_name}}, semoga harinya menyenangkan. Sekadar mengingatkan bahwa tagihan {{invoice_number}} sebesar {{amount_idr}} dari {{workspace_name}} jatuh tempo hari ini ({{due_date}}). Tautan tagihan: {{invoice_url}}. Jika sudah transfer, mohon abaikan pesan ini atau unggah buktinya di tautan tersebut ya. Terima kasih.",
  },
  {
    tone: "SOPAN",
    offsetDays: 3,
    subjectTemplate: "Follow-up Tagihan {{invoice_number}} ({{amount_idr}})",
    bodyTemplate:
      "Halo {{client_name}}, izin follow-up terkait tagihan {{invoice_number}} dari {{workspace_name}} sebesar {{amount_idr}} yang jatuh tempo pada {{due_date}}. Apakah ada kendala dalam proses transfernya? Detail tagihan tersedia di {{invoice_url}}. Terima kasih.",
  },
  {
    tone: "SOPAN",
    offsetDays: 7,
    subjectTemplate: "Konfirmasi Pembayaran Tagihan {{invoice_number}}",
    bodyTemplate:
      "Halo {{client_name}}, kami ingin memastikan status pembayaran tagihan {{invoice_number}} sebesar {{amount_idr}} dari {{workspace_name}} (jatuh tempo {{due_date}}). Mohon bantuannya untuk konfirmasi atau unggah bukti transfer di {{invoice_url}} agar catatan kami segera diperbarui. Terima kasih.",
  },
  // PROFESIONAL
  {
    tone: "PROFESIONAL",
    offsetDays: -3,
    subjectTemplate: "Pemberitahuan Jatuh Tempo: Invoice {{invoice_number}}",
    bodyTemplate:
      "Yth. {{client_name}}, kami informasikan bahwa Invoice {{invoice_number}} dari {{workspace_name}} senilai {{amount_idr}} akan jatuh tempo pada {{due_date}}. Silakan tinjau rincian dan opsi pembayaran pada {{invoice_url}}. Terima kasih.",
  },
  {
    tone: "PROFESIONAL",
    offsetDays: 0,
    subjectTemplate: "Jatuh Tempo Hari Ini: Invoice {{invoice_number}}",
    bodyTemplate:
      "Yth. {{client_name}}, Invoice {{invoice_number}} dari {{workspace_name}} sebesar {{amount_idr}} jatuh tempo hari ini ({{due_date}}). Mohon menyelesaikan pembayaran dan mengunggah konfirmasi melalui {{invoice_url}}. Terima kasih.",
  },
  {
    tone: "PROFESIONAL",
    offsetDays: 3,
    subjectTemplate: "Pengingat Pembayaran Lewat Jatuh Tempo: {{invoice_number}}",
    bodyTemplate:
      "Yth. {{client_name}}, menurut catatan kami, Invoice {{invoice_number}} sebesar {{amount_idr}} (jatuh tempo {{due_date}}) belum tercatat lunas. Mohon konfirmasi jadwal pembayaran melalui {{invoice_url}} atau balas pesan ini. Terima kasih.",
  },
  {
    tone: "PROFESIONAL",
    offsetDays: 7,
    subjectTemplate: "Tindak Lanjut Tagihan Tertunggak: {{invoice_number}}",
    bodyTemplate:
      "Yth. {{client_name}}, ini adalah tindak lanjut ke-2 untuk Invoice {{invoice_number}} dari {{workspace_name}} sebesar {{amount_idr}} yang melewati jatuh tempo {{due_date}}. Mohon segera melakukan pelunasan melalui {{invoice_url}} atau hubungi kami bila diperlukan penyesuaian administrasi.",
  },
  // TEGAS
  {
    tone: "TEGAS",
    offsetDays: -3,
    subjectTemplate: "Pengingat Jadwal Pembayaran: {{invoice_number}}",
    bodyTemplate:
      "Halo {{client_name}}, pengingat jadwal pembayaran untuk Invoice {{invoice_number}} ({{workspace_name}}) sebesar {{amount_idr}} dengan batas waktu {{due_date}}. Tautan pembayaran: {{invoice_url}}.",
  },
  {
    tone: "TEGAS",
    offsetDays: 0,
    subjectTemplate: "Batas Akhir Pembayaran Hari Ini: {{invoice_number}}",
    bodyTemplate:
      "Halo {{client_name}}, hari ini ({{due_date}}) adalah batas akhir pembayaran Invoice {{invoice_number}} sebesar {{amount_idr}} kepada {{workspace_name}}. Mohon segera menyelesaikan transfer dan konfirmasi di {{invoice_url}}.",
  },
  {
    tone: "TEGAS",
    offsetDays: 3,
    subjectTemplate: "Tagihan Lewat Jatuh Tempo 3 Hari: {{invoice_number}}",
    bodyTemplate:
      "Halo {{client_name}}, Invoice {{invoice_number}} sebesar {{amount_idr}} telah melewati jatuh tempo {{due_date}} selama 3 hari. Mohon segera menyelesaikan pelunasan hari ini melalui {{invoice_url}} dan konfirmasi bukti transfer.",
  },
  {
    tone: "TEGAS",
    offsetDays: 7,
    subjectTemplate: "Pemberitahuan Akhir Tagihan Tertunggak: {{invoice_number}}",
    bodyTemplate:
      "Halo {{client_name}}, Invoice {{invoice_number}} sebesar {{amount_idr}} dari {{workspace_name}} telah tertunggak 7 hari sejak {{due_date}}. Mohon pelunasan segera melalui {{invoice_url}} agar layanan dan serah terima pekerjaan tidak tertunda.",
  },
];

export function renderReminderTemplate(
  template: string,
  vars: ReminderTemplateVariables,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => {
    if (key in vars) {
      return vars[key as keyof ReminderTemplateVariables];
    }
    return match;
  });
}

export function buildWhatsAppOneClickUrl(
  whatsappNumberE164: string,
  message: string,
): string {
  const digits = whatsappNumberE164.replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

