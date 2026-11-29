import {
  COMPLAINT_CATEGORIES,
  PAYMENT_GATEWAYS,
  PAYMENT_METHODS,
  VOICE_FILL_FIELD_KEYS,
  type VoiceFillFields,
} from "../complaint-form";
import {
  acceptAmount,
  acceptComplaintType,
  acceptDate,
  acceptEmail,
  acceptMerchant,
  acceptMobile,
  acceptName,
  textHasControlChars,
  VOICE_FILL_LIMITS,
} from "../rules/voice-fill";

const REQUEST_KEYS = new Set(["transcript", "hints"]);
const FIELD_KEYS = new Set<string>(VOICE_FILL_FIELD_KEYS);

export type FormFillBody = {
  transcript: string;
  hints?: Partial<VoiceFillFields>;
};

export type JsonCheck<T> = { ok: true; value: T } | { ok: false; error: string };

/** Request JSON for POST /api/form-fill. Unknown fields and invalid hints are rejected. */
export function parseFormFillBody(input: unknown): JsonCheck<FormFillBody> {
  if (!isRecord(input)) return fail("JSON body must be an object");
  for (const key of Object.keys(input)) {
    if (!REQUEST_KEYS.has(key)) return fail(`Unexpected field: ${key}`);
  }

  const transcript = input.transcript;
  if (typeof transcript !== "string") return fail("transcript must be a string");
  const text = transcript.trim();
  if (!text) return fail("transcript is required");
  if (text.length > VOICE_FILL_LIMITS.transcript) return fail("transcript is too long");
  if (textHasControlChars(text, true)) return fail("transcript contains invalid characters");

  if (input.hints === undefined) return { ok: true, value: { transcript: text } };
  const hints = parseHintObject(input.hints);
  if (!hints.ok) return hints;
  return {
    ok: true,
    value: Object.keys(hints.value).length > 0 ? { transcript: text, hints: hints.value } : { transcript: text },
  };
}

/**
 * Model JSON. The object must contain only the voice-fill fields.
 * A value that breaks a field rule becomes null instead of being returned.
 */
export function parseVoiceFillOutput(input: unknown): JsonCheck<VoiceFillFields> {
  if (!isRecord(input)) return fail("Model JSON must be an object");
  const keys = Object.keys(input);
  for (const key of keys) {
    if (!FIELD_KEYS.has(key)) return fail(`Model JSON has unexpected field: ${key}`);
  }
  for (const key of FIELD_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(input, key)) {
      return fail(`Model JSON is missing ${key}`);
    }
  }

  const fields = emptyFields();
  const category = enumOrNull(input.complaintCategory, COMPLAINT_CATEGORIES, "null");
  if (category === "invalid") return fail("complaintCategory has the wrong type");
  fields.complaintCategory = category;

  const typeResult = stringOrNull(input.complaintType);
  if (typeResult === "invalid") return fail("complaintType has the wrong type");
  fields.complaintType = acceptComplaintType(category, typeResult);

  const name = boundedText(input.fullName, VOICE_FILL_LIMITS.fullName);
  if (name === "invalid") return fail("fullName has the wrong type");
  fields.fullName = name !== null && acceptName(name) ? name : null;

  const email = boundedText(input.email, VOICE_FILL_LIMITS.email);
  if (email === "invalid") return fail("email has the wrong type");
  fields.email = email !== null && acceptEmail(email) ? email.toLowerCase() : null;

  const mobile = boundedText(input.mobileNumber, VOICE_FILL_LIMITS.mobileNumber);
  if (mobile === "invalid") return fail("mobileNumber has the wrong type");
  fields.mobileNumber = mobile === null ? null : acceptMobile(mobile);

  const merchant = boundedText(input.merchantOrPlatform, VOICE_FILL_LIMITS.merchantOrPlatform);
  if (merchant === "invalid") return fail("merchantOrPlatform has the wrong type");
  fields.merchantOrPlatform = merchant !== null && acceptMerchant(merchant) ? merchant : null;

  const gateway = enumOrNull(input.paymentGateway, PAYMENT_GATEWAYS, "null");
  if (gateway === "invalid") return fail("paymentGateway has the wrong type");
  fields.paymentGateway = gateway;

  const method = enumOrNull(input.paymentMethod, PAYMENT_METHODS, "null");
  if (method === "invalid") return fail("paymentMethod has the wrong type");
  fields.paymentMethod = method;

  if (input.transactionAmount === null) fields.transactionAmount = null;
  else if (typeof input.transactionAmount !== "number") return fail("transactionAmount has the wrong type");
  else fields.transactionAmount = acceptAmount(input.transactionAmount);

  const date = stringOrNull(input.transactionDate);
  if (date === "invalid") return fail("transactionDate has the wrong type");
  fields.transactionDate = date !== null && acceptDate(date) ? date : null;

  const description = boundedText(input.complaintDescription, VOICE_FILL_LIMITS.complaintDescription);
  if (description === "invalid") return fail("complaintDescription has the wrong type");
  fields.complaintDescription =
    description !== null && !textHasControlChars(description, true) ? description : null;

  if (input.dataProcessingConsent === null) fields.dataProcessingConsent = null;
  else if (typeof input.dataProcessingConsent === "boolean") {
    fields.dataProcessingConsent = input.dataProcessingConsent;
  } else return fail("dataProcessingConsent has the wrong type");

  return { ok: true, value: fields };
}

function parseHintObject(input: unknown): JsonCheck<Partial<VoiceFillFields>> {
  if (!isRecord(input)) return fail("hints must be an object");
  for (const key of Object.keys(input)) {
    if (!FIELD_KEYS.has(key)) return fail(`hints.${key} is not allowed`);
  }

  const hints: Partial<VoiceFillFields> = {};
  const categoryInput = input.complaintCategory;
  const category =
    categoryInput === undefined || categoryInput === null
      ? null
      : enumOrNull(categoryInput, COMPLAINT_CATEGORIES, "invalid");
  if (category === "invalid") return fail("hints.complaintCategory is invalid");
  if (category) hints.complaintCategory = category;

  if (input.complaintType !== undefined && input.complaintType !== null) {
    const typeResult = stringOrNull(input.complaintType);
    if (typeResult === "invalid" || typeResult === null) return fail("hints.complaintType is invalid");
    const matched = acceptComplaintType(category, typeResult);
    if (!matched) return fail("hints.complaintType does not match complaintCategory");
    hints.complaintType = matched;
  }

  if (input.fullName !== undefined && input.fullName !== null) {
    const name = boundedText(input.fullName, VOICE_FILL_LIMITS.fullName);
    if (name === "invalid" || name === null || !acceptName(name)) return fail("hints.fullName is invalid");
    hints.fullName = name;
  }
  if (input.email !== undefined && input.email !== null) {
    const email = boundedText(input.email, VOICE_FILL_LIMITS.email);
    if (email === "invalid" || email === null || !acceptEmail(email)) return fail("hints.email is invalid");
    hints.email = email.toLowerCase();
  }
  if (input.mobileNumber !== undefined && input.mobileNumber !== null) {
    const mobile = boundedText(input.mobileNumber, VOICE_FILL_LIMITS.mobileNumber);
    const normalized = mobile === "invalid" || mobile === null ? null : acceptMobile(mobile);
    if (!normalized) return fail("hints.mobileNumber is invalid");
    hints.mobileNumber = normalized;
  }
  if (input.merchantOrPlatform !== undefined && input.merchantOrPlatform !== null) {
    const merchant = boundedText(input.merchantOrPlatform, VOICE_FILL_LIMITS.merchantOrPlatform);
    if (merchant === "invalid" || merchant === null || !acceptMerchant(merchant)) {
      return fail("hints.merchantOrPlatform is invalid");
    }
    hints.merchantOrPlatform = merchant;
  }
  if (input.paymentGateway !== undefined && input.paymentGateway !== null) {
    const gateway = enumOrNull(input.paymentGateway, PAYMENT_GATEWAYS, "invalid");
    if (gateway === "invalid" || gateway === null) return fail("hints.paymentGateway is invalid");
    hints.paymentGateway = gateway;
  }
  if (input.paymentMethod !== undefined && input.paymentMethod !== null) {
    const method = enumOrNull(input.paymentMethod, PAYMENT_METHODS, "invalid");
    if (method === "invalid" || method === null) return fail("hints.paymentMethod is invalid");
    hints.paymentMethod = method;
  }
  if (input.transactionAmount !== undefined && input.transactionAmount !== null) {
    if (typeof input.transactionAmount !== "number") return fail("hints.transactionAmount is invalid");
    const amount = acceptAmount(input.transactionAmount);
    if (amount === null) return fail("hints.transactionAmount is invalid");
    hints.transactionAmount = amount;
  }
  if (input.transactionDate !== undefined && input.transactionDate !== null) {
    const date = stringOrNull(input.transactionDate);
    if (date === "invalid" || date === null || !acceptDate(date)) return fail("hints.transactionDate is invalid");
    hints.transactionDate = date;
  }
  if (input.complaintDescription !== undefined && input.complaintDescription !== null) {
    const description = boundedText(input.complaintDescription, VOICE_FILL_LIMITS.complaintDescription);
    if (description === "invalid" || description === null || textHasControlChars(description, true)) {
      return fail("hints.complaintDescription is invalid");
    }
    hints.complaintDescription = description;
  }
  if (input.dataProcessingConsent !== undefined && input.dataProcessingConsent !== null) {
    if (typeof input.dataProcessingConsent !== "boolean") {
      return fail("hints.dataProcessingConsent is invalid");
    }
    hints.dataProcessingConsent = input.dataProcessingConsent;
  }
  return { ok: true, value: hints };
}

function emptyFields(): VoiceFillFields {
  return {
    fullName: null,
    email: null,
    mobileNumber: null,
    complaintCategory: null,
    complaintType: null,
    merchantOrPlatform: null,
    paymentGateway: null,
    paymentMethod: null,
    transactionAmount: null,
    transactionDate: null,
    complaintDescription: null,
    dataProcessingConsent: null,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function fail(error: string): JsonCheck<never> {
  return { ok: false, error };
}

function stringOrNull(value: unknown): string | null | "invalid" {
  if (value === null) return null;
  if (typeof value !== "string") return "invalid";
  const trimmed = value.trim();
  return trimmed || null;
}

function boundedText(value: unknown, max: number): string | null | "invalid" {
  const text = stringOrNull(value);
  if (text === "invalid" || text === null) return text;
  if (text.length > max) return null;
  return text;
}

function enumOrNull<T extends string>(
  value: unknown,
  allowed: readonly T[],
  unknown: "null" | "invalid",
): T | null | "invalid" {
  if (value === null) return null;
  if (typeof value !== "string") return "invalid";
  if ((allowed as readonly string[]).includes(value)) return value as T;
  return unknown === "null" ? null : "invalid";
}
