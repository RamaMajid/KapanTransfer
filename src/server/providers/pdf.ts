import { formatDateId, formatIdr } from "@/shared/format";

export interface InvoicePdfInput {
  workspaceName: string;
  invoiceNumber: string;
  installmentLabel: string | null;
  status: string;
  clientName: string;
  clientCompany: string | null;
  dueDate: Date;
  paidAt: Date | null;
  items: Array<{
    description: string;
    quantity: string;
    unitPriceIdr: bigint;
    lineTotalIdr: bigint;
  }>;
  subtotalIdr: bigint;
  discountIdr: bigint;
  taxIdr: bigint;
  totalIdr: bigint;
  bankAccounts: Array<{
    bankName: string;
    accountNumber: string;
    accountHolder: string;
  }>;
  hasWatermark: boolean;
  timezone: string;
}

function escapePdfText(input: string): string {
  // Keep ASCII-safe characters for built-in Helvetica Type1 font & escape PDF string delimiters
  const ascii = input.replace(/[^\x20-\x7E]/g, " ");
  return ascii.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

/**
 * Dependency-free, valid PDF 1.4 generator for Indonesian Invoices & Paid Receipts.
 * Produces lightweight (< 4 KB) standards-compliant PDF bytes with zero browser/Chromium overhead.
 */
export function generateInvoicePdfBuffer(data: InvoicePdfInput): Buffer {
  const lines: string[] = [];
  const docTitle = data.status === "PAID" ? "KUITANSI LUNAS / RECEIPT" : "INVOICE TAGIHAN";

  lines.push(`${data.workspaceName}`);
  lines.push(`${docTitle} — ${data.invoiceNumber}`);
  if (data.installmentLabel) {
    lines.push(`Termin: ${data.installmentLabel}`);
  }
  lines.push(`Status: ${data.status}`);
  lines.push(`Kepada: ${data.clientName}${data.clientCompany ? ` (${data.clientCompany})` : ""}`);
  lines.push(`Jatuh Tempo: ${formatDateId(data.dueDate, data.timezone)}`);
  if (data.paidAt) {
    lines.push(`Tanggal Lunas: ${formatDateId(data.paidAt, data.timezone)}`);
  }
  lines.push("----------------------------------------------------------------");
  lines.push("Rincian Tagihan:");
  for (const item of data.items) {
    lines.push(
      `- ${item.description} (${item.quantity} x ${formatIdr(item.unitPriceIdr)}) = ${formatIdr(item.lineTotalIdr)}`,
    );
  }
  lines.push("----------------------------------------------------------------");
  lines.push(`Subtotal : ${formatIdr(data.subtotalIdr)}`);
  if (data.discountIdr > BigInt(0)) {
    lines.push(`Diskon   : -${formatIdr(data.discountIdr)}`);
  }
  if (data.taxIdr > BigInt(0)) {
    lines.push(`Pajak    : ${formatIdr(data.taxIdr)}`);
  }
  lines.push(`TOTAL    : ${formatIdr(data.totalIdr)}`);

  if (data.bankAccounts.length > 0 && data.status !== "PAID") {
    lines.push("----------------------------------------------------------------");
    lines.push("Pembayaran Transfer Bank:");
    for (const acc of data.bankAccounts) {
      lines.push(`- ${acc.bankName}: ${acc.accountNumber} a.n. ${acc.accountHolder}`);
    }
  }

  if (data.hasWatermark) {
    lines.push("----------------------------------------------------------------");
    lines.push("Dibuat dengan KapanTransfer — Tagih tanpa sungkan, cair lebih cepat.");
  }

  const streamOps: string[] = ["BT", "/F1 11 Tf", "50 770 Td", "16 TL"];
  lines.forEach((line, idx) => {
    if (idx === 0) {
      streamOps.push(`/F1 15 Tf (${escapePdfText(line)}) Tj /F1 11 Tf`);
    } else {
      streamOps.push(`T* (${escapePdfText(line)}) Tj`);
    }
  });
  streamOps.push("ET");
  const contentStream = streamOps.join("\n");

  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
    `4 0 obj\n<< /Length ${Buffer.byteLength(contentStream, "utf8")} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, "utf8");
}

