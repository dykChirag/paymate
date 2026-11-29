import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_TYPES_BY_CATEGORY,
  PAYMENT_GATEWAYS,
  PAYMENT_METHODS,
  type ComplaintCategory,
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

const ALLOWED = new Set([
  "fullName",
  "email",
  "mobileNumber",
  "complaintCategory",
  "complaintType",
  "merchantOrPlatform",
  "paymentGateway",
  "paymentMethod",
  "transactionIdOrUtr",
  "orderId",
  "transactionAmount",
  "transactionDate",
  "complaintDescription",
  "screenshotName",
  "dataProcessingConsent",
]);

export type SavedComplaint = {
  fullName: string;
  email: string;
  mobileNumber: string | null;
  complaintCategory: ComplaintCategory;
  complaintType: string;
  merchantOrPlatform: string | null;
  paymentGateway: (typeof PAYMENT_GATEWAYS)[number] | null;
  paymentMethod: (typeof PAYMENT_METHODS)[number] | null;
  transactionIdOrUtr: string | null;
  orderId: string | null;
  transactionAmount: number | null;
  transactionDate: string | null;
  complaintDescription: string;
  screenshotName: string;
  dataProcessingConsent: true;
};

export type SubmissionCheck =
  | { ok: true; value: SavedComplaint }
  | { ok: false; error: string };

/** Form JSON from Complete complaint. Order ID and transaction ID are allowed here. */
export function parseComplaintSubmission(input: unknown): SubmissionCheck {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, error: "JSON body must be an object" };
  }
  const body = input as Record<string, unknown>;
  for (const key of Object.keys(body)) {
    if (!ALLOWED.has(key)) return { ok: false, error: `Unexpected field: ${key}` };
  }

  const fullName = requiredText(body.fullName, "fullName");
  if (typeof fullName !== "string") return fullName;
  if (!acceptName(fullName)) return { ok: false, error: "fullName is invalid" };

  const emailRaw = requiredText(body.email, "email");
  if (typeof emailRaw !== "string") return emailRaw;
  if (!acceptEmail(emailRaw)) return { ok: false, error: "email is invalid" };

  const mobile = optionalText(body.mobileNumber, "mobileNumber");
  if (mobile && typeof mobile !== "string") return mobile;
  const mobileNumber = mobile ? acceptMobile(mobile) : null;
  if (mobile && !mobileNumber) return { ok: false, error: "mobileNumber is invalid" };

  const categoryRaw = requiredText(body.complaintCategory, "complaintCategory");
  if (typeof categoryRaw !== "string") return categoryRaw;
  if (!(COMPLAINT_CATEGORIES as readonly string[]).includes(categoryRaw)) {
    return { ok: false, error: "complaintCategory is invalid" };
  }
  const complaintCategory = categoryRaw as ComplaintCategory;

  const typeRaw = requiredText(body.complaintType, "complaintType");
  if (typeof typeRaw !== "string") return typeRaw;
  const complaintType = acceptComplaintType(complaintCategory, typeRaw);
  if (!complaintType || !COMPLAINT_TYPES_BY_CATEGORY[complaintCategory].includes(complaintType)) {
    return { ok: false, error: "complaintType does not match complaintCategory" };
  }

  const merchant = optionalText(body.merchantOrPlatform, "merchantOrPlatform");
  if (merchant && typeof merchant !== "string") return merchant;
  if (merchant && !acceptMerchant(merchant)) return { ok: false, error: "merchantOrPlatform is invalid" };

  const gateway = optionalEnum(body.paymentGateway, PAYMENT_GATEWAYS, "paymentGateway");
  if (gateway && typeof gateway !== "string") return gateway;
  const method = optionalEnum(body.paymentMethod, PAYMENT_METHODS, "paymentMethod");
  if (method && typeof method !== "string") return method;

  const transactionId = optionalText(body.transactionIdOrUtr, "transactionIdOrUtr");
  if (transactionId && typeof transactionId !== "string") return transactionId;
  if (transactionId && !acceptReference(transactionId)) {
    return { ok: false, error: "transactionIdOrUtr is invalid" };
  }
  const orderId = optionalText(body.orderId, "orderId");
  if (orderId && typeof orderId !== "string") return orderId;
  if (orderId && !acceptReference(orderId)) return { ok: false, error: "orderId is invalid" };

  const amount = optionalAmount(body.transactionAmount);
  if (typeof amount !== "number" && amount !== null) return amount;
  const date = optionalText(body.transactionDate, "transactionDate");
  if (date && typeof date !== "string") return date;
  if (date && !acceptDate(date)) return { ok: false, error: "transactionDate is invalid" };

  const description = requiredText(body.complaintDescription, "complaintDescription");
  if (typeof description !== "string") return description;
  if (
    description.length > VOICE_FILL_LIMITS.complaintDescription ||
    textHasControlChars(description, true)
  ) {
    return { ok: false, error: "complaintDescription is invalid" };
  }

  const screenshot = requiredText(body.screenshotName, "screenshotName");
  if (typeof screenshot !== "string") return screenshot;
  const screenshotName = screenshot.split(/[/\\]/).pop() ?? "";
  if (!screenshotName || screenshotName.length > 120 || textHasControlChars(screenshotName)) {
    return { ok: false, error: "screenshotName is invalid" };
  }

  if (body.dataProcessingConsent !== true && body.dataProcessingConsent !== "yes") {
    return { ok: false, error: "dataProcessingConsent is required" };
  }

  return {
    ok: true,
    value: {
      fullName,
      email: emailRaw.toLowerCase(),
      mobileNumber,
      complaintCategory,
      complaintType,
      merchantOrPlatform: merchant,
      paymentGateway: gateway,
      paymentMethod: method,
      transactionIdOrUtr: transactionId,
      orderId,
      transactionAmount: amount,
      transactionDate: date,
      complaintDescription: description,
      screenshotName,
      dataProcessingConsent: true,
    },
  };
}

function requiredText(value: unknown, field: string): string | SubmissionCheck {
  if (typeof value !== "string" || !value.trim()) return { ok: false, error: `${field} is required` };
  if (textHasControlChars(value)) return { ok: false, error: `${field} is invalid` };
  return value.trim();
}

function optionalText(value: unknown, field: string): string | null | SubmissionCheck {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") return { ok: false, error: `${field} is invalid` };
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (textHasControlChars(trimmed)) return { ok: false, error: `${field} is invalid` };
  return trimmed;
}

function optionalEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  field: string,
): T | null | SubmissionCheck {
  const text = optionalText(value, field);
  if (text === null || typeof text !== "string") return text;
  if (!(allowed as readonly string[]).includes(text)) return { ok: false, error: `${field} is invalid` };
  return text as T;
}

function optionalAmount(value: unknown): number | null | SubmissionCheck {
  if (value === undefined || value === null || value === "") return null;
  const numeric = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  if (!Number.isFinite(numeric)) return { ok: false, error: "transactionAmount is invalid" };
  const amount = acceptAmount(numeric);
  if (amount === null) return { ok: false, error: "transactionAmount is invalid" };
  return amount;
}

function acceptReference(value: string): boolean {
  return value.length <= 64 && /^[\p{L}\p{N} ._/:-]+$/u.test(value);
}
