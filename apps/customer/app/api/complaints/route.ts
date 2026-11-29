import { NextResponse } from "next/server";
import { insertComplaint } from "../../../lib/complaints-db";
import { sendComplaintReceived } from "../../../lib/mail";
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

/** Saves a reviewed complaint and emails the customer. */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const parsed = parseComplaintSubmission(body);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.error },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (limited(clientIp(request))) {
    return NextResponse.json(
      { error: "Too many complaints from this network. Try again shortly." },
      { status: 429, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const id = await insertComplaint(parsed.value);
    let emailSent = true;
    try {
      await sendComplaintReceived(parsed.value.email, parsed.value.fullName, id);
    } catch (err) {
      emailSent = false;
      console.error("[complaints] mail", err instanceof Error ? err.message : "send failed");
    }
    return NextResponse.json(
      { id, emailSent },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("[complaints] save", err instanceof Error ? err.message : "save failed");
    return NextResponse.json(
      { error: "Could not save the complaint" },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
