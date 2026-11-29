import nodemailer from "nodemailer";
import { loadRootEnv } from "./load-root-env";

export async function sendComplaintReceived(to: string, name: string, complaintId: string, nextStep?:string): Promise<void> {
  loadRootEnv();
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const from = process.env.MAIL_FROM?.trim();
  const port = Number(process.env.SMTP_PORT ?? 465);
  const secure = process.env.SMTP_SECURE?.trim() !== "false";
  if (!host || !user || !pass || !from || !Number.isInteger(port)) {
    throw new Error("SMTP is not configured");
  }

  const transport = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });

  await transport.sendMail({
    from,
    to,
    subject: "We received your complaint",
    text: [
      `Hi ${name},`,
      "",
      nextStep ?? "We received your complaint.",
      "",
      `Reference: ${complaintId}`,
      "",
      "PAYMATE.AI",
    ].join("\n"),
  });
}
