import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { insertComplaint } from "../../../lib/complaints-db";
import { sendComplaintReceived } from "../../../lib/mail";
import { deleteComplaintScreenshot, imageContentType, uploadComplaintScreenshot } from "../../../lib/storage";
import { parseComplaintSubmission } from "../../../lib/tools/complaint-submission";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const hits = new Map<string, number[]>();
const LIMIT = 5;
const WINDOW_MS = 10 * 60 * 1000;

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip")?.trim() || "local";
}

function limited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((stamp) => now - stamp < WINDOW_MS);
  if (recent.length >= LIMIT) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

function noStore(body: unknown, status: number) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** Saves a reviewed complaint, stores the screenshot, and emails the customer. */
export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return noStore({ error: "Invalid form body" }, 400);
  }

  const fields: Record<string, string> = {};
  let screenshot: File | null = null;
  for (const [key, value] of form.entries()) {
    if (key === "screenshot" && value instanceof File) screenshot = value;
    else if (typeof value === "string") fields[key] = value;
  }
  if (!screenshot || screenshot.size === 0) {
    return noStore({ error: "Payment screenshot is required" }, 400);
  }
  fields.screenshotName = screenshot.name;

  const parsed = parseComplaintSubmission(fields);
  if (!parsed.ok) return noStore({ error: parsed.error }, 400);

  const bytes = Buffer.from(await screenshot.arrayBuffer());
  const contentType = imageContentType(bytes);
  if (!contentType) return noStore({ error: "Choose a JPEG, PNG, GIF, or WebP screenshot under 5 MB" }, 400);

  if (limited(clientIp(request))) {
    return noStore({ error: "Too many complaints from this network. Try again shortly." }, 429);
  }

  const id = randomUUID();
  let investigation: Awaited<ReturnType<typeof insertComplaint>>;
  let screenshotKey: string | null = null;
  try {
    screenshotKey = await uploadComplaintScreenshot(id, parsed.value.screenshotName, bytes, contentType);
    investigation = await insertComplaint(id, parsed.value, screenshotKey);
  } catch (err) {
    if (screenshotKey) {
      try {
        await deleteComplaintScreenshot(screenshotKey);
      } catch (cleanup) {
        console.error("[complaints] cleanup", cleanup instanceof Error ? cleanup.message : "delete failed");
      }
    }
    console.error("[complaints] save", err instanceof Error ? err.message : "save failed");
    return noStore({ error: "Could not save the complaint" }, 502);
  }

  let emailSent = true;
  try {
    await sendComplaintReceived(parsed.value.email, parsed.value.fullName, id, investigation.message);
  } catch (err) {
    emailSent = false;
    console.error("[complaints] mail", err instanceof Error ? err.message : "send failed");
  }
  return noStore({ id, emailSent, investigation: {state:investigation.state,message:investigation.message} }, 201);
}
