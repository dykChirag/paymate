import { NextResponse } from "next/server";
import { guardResponse } from "../../../lib/guard-response";
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_TYPES_BY_CATEGORY,
  FORM_FIELD_META,
  PAYMENT_GATEWAYS,
  PAYMENT_METHODS,
  VOICE_FILL_FIELD_KEYS,
  voiceFillJsonSchema,
  type VoiceFillFields,
} from "../../../lib/complaint-form";
import { createGroqClient, getGroqModel } from "../../../lib/groq";
import {
  formFillGrantValid,
  guardVoiceApi,
  voiceGuardHeaders,
} from "../../../lib/voice-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Turns a committed transcript into complaint form JSON.
 * Live audio is handled by ElevenLabs via POST /api/voice/session — this route
 * never opens a microphone socket and never sees the ElevenLabs API key.
 *
 * The JSON schema stays on the server. It is not served from /public.
 * Callers need Authorization: Bearer $VOICE_API_SECRET and the formFillGrant
 * issued by the voice session route (header x-form-fill-grant).
 */

const MAX_TRANSCRIPT_CHARS = 8_000;

type FormFillRequest = {
  transcript?: string;
  hints?: Partial<VoiceFillFields>;
};

const SYSTEM_PROMPT = `You extract payment-complaint form fields from customer text for PAYMATE.AI.
Return only values supported by the schema. Use null when a value is unknown or not stated.
Do NOT extract transaction ID / UTR or order ID — those are entered manually by the user.
complaintCategory must be one of: ${COMPLAINT_CATEGORIES.join(", ")}.
complaintType must match the chosen category:
${COMPLAINT_CATEGORIES.map(
  (category) => `- ${category}: ${COMPLAINT_TYPES_BY_CATEGORY[category].join(", ")}`,
).join("\n")}
paymentGateway must be one of: ${PAYMENT_GATEWAYS.join(", ")} (or null).
paymentMethod must be one of: ${PAYMENT_METHODS.join(", ")} (or null).
transactionAmount is INR in rupees (number), not paise.
transactionDate must be YYYY-MM-DD when a date is clear.
Do not invent emails, amounts, or identifiers.`;

const voiceFieldSet = new Set<string>(VOICE_FILL_FIELD_KEYS);

function noStore(body: unknown, status: number, headers?: Headers) {
  const responseHeaders = headers ?? new Headers();
  responseHeaders.set("Cache-Control", "no-store");
  return NextResponse.json(body, { status, headers: responseHeaders });
}

/** Field metadata for an already authorized caller. Schema stays server-side. */
export async function GET(request: Request) {
  const access = guardVoiceApi(request, "form-fill");
  if (!access.ok) return guardResponse(access);

  return NextResponse.json(
    {
      fields: FORM_FIELD_META,
      voiceFillFields: VOICE_FILL_FIELD_KEYS,
      options: {
        complaintCategories: COMPLAINT_CATEGORIES,
        complaintTypesByCategory: COMPLAINT_TYPES_BY_CATEGORY,
        paymentGateways: PAYMENT_GATEWAYS,
        paymentMethods: PAYMENT_METHODS,
      },
    },
    { headers: voiceGuardHeaders(access) },
  );
}

/** Map a transcript onto the voice-fill schema. Transaction and order IDs are omitted. */
export async function POST(request: Request) {
  const access = guardVoiceApi(request, "form-fill");
  if (!access.ok) return guardResponse(access);

  const headers = voiceGuardHeaders(access);
  if (!formFillGrantValid(request.headers.get("x-form-fill-grant"))) {
    return noStore({ error: "Form fill grant required" }, 403, headers);
  }

  let body: FormFillRequest;
  try {
    body = (await request.json()) as FormFillRequest;
  } catch {
    return noStore({ error: "Invalid JSON body" }, 400, headers);
  }

  const transcript = body.transcript?.trim();
  if (!transcript) {
    return noStore({ error: "transcript is required" }, 400, headers);
  }
  if (transcript.length > MAX_TRANSCRIPT_CHARS) {
    return noStore({ error: "transcript is too long" }, 413, headers);
  }

  if (!process.env.GROQ_API_KEY?.trim()) {
    return noStore({ error: "Form fill is not configured" }, 503, headers);
  }

  const hints = sanitizeHints(body.hints);
  const userContent = hints
    ? `Transcript:\n${transcript}\n\nExisting hints (prefer these when consistent with the transcript):\n${JSON.stringify(hints)}`
    : `Transcript:\n${transcript}`;

  try {
    const client = createGroqClient();
    const completion = await client.chat.completions.create({
      model: getGroqModel(),
      temperature: 0.2,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userContent },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "complaint_voice_fill_fields",
          strict: true,
          schema: voiceFillJsonSchema,
        },
      },
    });

    const raw = completion.choices[0]?.message?.content;
    if (!raw) {
      return noStore({ error: "Empty model response" }, 502, headers);
    }

    const fields = JSON.parse(raw) as VoiceFillFields;
    return NextResponse.json(
      { fields, model: completion.model },
      { headers },
    );
  } catch (err) {
    console.error(
      "[form-fill]",
      err instanceof Error ? err.message : "form fill failed",
    );
    return noStore({ error: "Form fill failed" }, 502, headers);
  }
}

function sanitizeHints(
  hints: Partial<VoiceFillFields> | undefined,
): Partial<VoiceFillFields> | undefined {
  if (!hints || typeof hints !== "object" || Array.isArray(hints)) return undefined;
  const clean: Partial<VoiceFillFields> = {};
  for (const [key, value] of Object.entries(hints)) {
    if (voiceFieldSet.has(key)) {
      (clean as Record<string, unknown>)[key] = value;
    }
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
}
