import { NextResponse } from "next/server";
import { createGroqClient, getGroqVisionModel } from "../../../lib/groq";
import { loadRootEnv } from "../../../lib/load-root-env";
import { imageContentType, imagePixelSize } from "../../../lib/storage";
import { parseReceiptIds, unwrapModelJson } from "../../../lib/tools/receipt-ids";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 5 * 1024 * 1024;
const hits = new Map<string, number[]>();
const LIMIT = 8;
const WINDOW_MS = 10 * 60 * 1000;

const SYSTEM_PROMPT = `You read a payment receipt image for PAYMATE.AI.
Return JSON with exactly two keys: transactionIdOrUtr and orderId.
transactionIdOrUtr is the value labeled transaction ID, UTR, UPI reference, or bank reference.
orderId is the value labeled order ID, order number, or merchant order.
Use null when that label is not visible. Do not guess.
Do not return Aadhaar, PAN, card number, CVV, OTP, or bank account number.
Do not put an unlabeled number into either field.`;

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

/** Reads the order ID and transaction ID from a payment screenshot. */
export async function POST(request: Request) {
  loadRootEnv();
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return noStore({ error: "Invalid form body" }, 400);
  }

  const file = form.get("screenshot");
  if (!(file instanceof File) || file.size === 0) {
    return noStore({ error: "Payment screenshot is required" }, 400);
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.length > MAX_BYTES) return noStore({ error: "Screenshot must be under 5 MB" }, 400);
  const contentType = imageContentType(bytes);
  if (!contentType) return noStore({ error: "Choose a JPEG, PNG, GIF, or WebP screenshot" }, 400);
  const size = imagePixelSize(bytes);
  if (size && (size.width < 32 || size.height < 32)) {
    return noStore({ error: "Choose a larger payment screenshot." }, 400);
  }

  if (limited(clientIp(request))) {
    return noStore({ error: "Too many receipt reads. Try again shortly." }, 429);
  }
  if (!process.env.GROQ_API_KEY?.trim()) return noStore({ error: "Receipt reading is not configured" }, 503);

  try {
    const client = createGroqClient();
    const completion = await client.chat.completions.create({
      model: getGroqVisionModel(),
      temperature: 0,
      reasoning_effort: "none",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: [
            { type: "text", text: "Extract the transaction ID and order ID from this payment receipt. Return JSON." },
            {
              type: "image_url",
              image_url: { url: `data:${contentType};base64,${bytes.toString("base64")}` },
            },
          ],
        },
      ],
      response_format: { type: "json_object" },
    });

    const raw = completion.choices[0]?.message?.content;
    if (!raw) return noStore({ error: "Could not read the receipt" }, 502);
    const parsed = parseReceiptIds(unwrapModelJson(raw));
    if (!parsed.ok) {
      console.error("[receipt]", parsed.error);
      return noStore({ error: "Could not read the receipt" }, 502);
    }
    return noStore(parsed.value, 200);
  } catch (err) {
    console.error("[receipt]", err instanceof Error ? err.message : "receipt read failed");
    return noStore({ error: "Could not read the receipt" }, 502);
  }
}
