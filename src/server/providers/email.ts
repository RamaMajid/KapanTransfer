import crypto from "node:crypto";

export interface SendEmailParams {
  to: string;
  subject: string;
  text: string;
}

export interface SentEmailRecord extends SendEmailParams {
  messageId: string;
  sentAt: string;
}

const capturedTestEmails: SentEmailRecord[] = [];

export function getCapturedTestEmails(): readonly SentEmailRecord[] {
  return capturedTestEmails;
}

export function clearCapturedTestEmails(): void {
  capturedTestEmails.length = 0;
}

/**
 * Send transactional email via Resend HTTP API in production, or capture cleanly in test/local dev.
 */
export async function sendTransactionalEmail(params: SendEmailParams): Promise<{ messageId: string }> {
  const provider = process.env.EMAIL_PROVIDER ?? "smtp";
  const from = process.env.EMAIL_FROM ?? "KapanTransfer <tagihan@localhost.test>";

  if (provider === "resend" && process.env.RESEND_API_KEY) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        text: params.text,
      }),
    });

    if (!res.ok) {
      throw new Error(`Resend API failed with HTTP ${res.status}`);
    }
    const body = (await res.json()) as { id?: string };
    return { messageId: body.id ?? `resend-${crypto.randomUUID()}` };
  }

  // shortcut: local dev/test recorder (zero external SMTP dependency in Phase 1; Mailpit SMTP or Resend live key wired in Phase 3 deploy)
  const record: SentEmailRecord = {
    ...params,
    messageId: `local-mail-${crypto.randomUUID()}`,
    sentAt: new Date().toISOString(),
  };
  capturedTestEmails.push(record);
  return { messageId: record.messageId };
}

