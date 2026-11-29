/** Complaint intake fields from the customer form spec (section A). */

export const COMPLAINT_CATEGORIES = [
  "payment_failed",
  "double_charge",
  "unauthorized_transaction",
  "refund_not_received",
  "amount_mismatch",
  "other",
] as const;

export type ComplaintCategory = (typeof COMPLAINT_CATEGORIES)[number];

/** Dependent options keyed by complaint category. */
export const COMPLAINT_TYPES_BY_CATEGORY: Record<
  ComplaintCategory,
  readonly string[]
> = {
  payment_failed: [
    "debit_success_order_failed",
    "gateway_timeout",
    "bank_declined",
    "upi_pending",
  ],
  double_charge: ["same_order_twice", "retry_duplicate", "subscription_duplicate"],
  unauthorized_transaction: [
    "card_not_present",
    "stolen_credentials",
    "unknown_merchant",
  ],
  refund_not_received: [
    "merchant_approved_pending",
    "bank_delay",
    "partial_refund_missing",
  ],
  amount_mismatch: ["overcharged", "under_refunded", "currency_conversion"],
  other: ["general_inquiry", "other"],
};

export const COMPLAINT_TYPES = [
  ...new Set(COMPLAINT_CATEGORIES.flatMap((category) => [...COMPLAINT_TYPES_BY_CATEGORY[category]])),
] as const;

export const PAYMENT_GATEWAYS = [
  "razorpay",
  "payu",
  "cashfree",
  "phonepe",
  "paytm",
  "other",
] as const;

export const PAYMENT_METHODS = [
  "upi",
  "credit_card",
  "debit_card",
  "net_banking",
  "wallet",
  "other",
] as const;

/**
 * Fields the voice agent / form-fill API may extract.
 * Transaction ID / UTR and Order ID are manual-only (user types them).
 * Supporting evidence is file upload only — never voice-filled.
 */
export type VoiceFillFields = {
  fullName: string | null;
  email: string | null;
  mobileNumber: string | null;
  complaintCategory: ComplaintCategory | null;
  complaintType: string | null;
  merchantOrPlatform: string | null;
  paymentGateway: (typeof PAYMENT_GATEWAYS)[number] | null;
  paymentMethod: (typeof PAYMENT_METHODS)[number] | null;
  /** Amount in INR (rupees), not paise — UI currency input. */
  transactionAmount: number | null;
  /** ISO date YYYY-MM-DD when known. */
  transactionDate: string | null;
  complaintDescription: string | null;
  dataProcessingConsent: boolean | null;
};

/** Full form including manual-only IDs. */
export type ComplaintFormFields = VoiceFillFields & {
  transactionIdOrUtr: string | null;
  orderId: string | null;
};

/**
 * JSON Schema for voice / Groq Structured Outputs (strict mode).
 * Omits transactionIdOrUtr and orderId — user enters those manually.
 * Optional values are nullable; every property is in `required` and
 * `additionalProperties` is false — required by Groq strict mode.
 * @see https://console.groq.com/docs/structured-outputs
 */
export const voiceFillJsonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    fullName: {
      type: ["string", "null"],
      description: "Customer's full name",
    },
    email: {
      type: ["string", "null"],
      description: "Customer email address",
    },
    mobileNumber: {
      type: ["string", "null"],
      description: "Mobile / phone number if mentioned",
    },
    complaintCategory: {
      type: ["string", "null"],
      enum: [...COMPLAINT_CATEGORIES, null],
      description: "High-level complaint category",
    },
    complaintType: {
      type: ["string", "null"],
      enum: [...COMPLAINT_TYPES, null],
      description:
        "Specific complaint type; must be one of the options for the chosen complaintCategory, or null",
    },
    merchantOrPlatform: {
      type: ["string", "null"],
      description: "Merchant or platform name if known",
    },
    paymentGateway: {
      type: ["string", "null"],
      enum: [...PAYMENT_GATEWAYS, null],
      description: "Payment gateway if known",
    },
    paymentMethod: {
      type: ["string", "null"],
      enum: [...PAYMENT_METHODS, null],
      description: "Payment method if known",
    },
    transactionAmount: {
      type: ["number", "null"],
      description: "Transaction amount in INR rupees if known",
    },
    transactionDate: {
      type: ["string", "null"],
      description: "Transaction date as YYYY-MM-DD if known",
    },
    complaintDescription: {
      type: ["string", "null"],
      description: "Clear summary of the complaint in the customer's words",
    },
    dataProcessingConsent: {
      type: ["boolean", "null"],
      description:
        "Whether the customer explicitly agreed to data processing; null if unclear",
    },
  },
  required: [
    "fullName",
    "email",
    "mobileNumber",
    "complaintCategory",
    "complaintType",
    "merchantOrPlatform",
    "paymentGateway",
    "paymentMethod",
    "transactionAmount",
    "transactionDate",
    "complaintDescription",
    "dataProcessingConsent",
  ],
} as const;

/** @deprecated Prefer voiceFillJsonSchema for extraction; kept as alias. */
export const complaintFormJsonSchema = voiceFillJsonSchema;

export const FORM_FIELD_META = [
  { field: "fullName", component: "text", required: true, voiceFill: true },
  { field: "email", component: "email", required: true, voiceFill: true },
  { field: "mobileNumber", component: "phone", required: false, voiceFill: true },
  {
    field: "complaintCategory",
    component: "select",
    required: true,
    voiceFill: true,
  },
  {
    field: "complaintType",
    component: "dependent_select",
    required: true,
    voiceFill: true,
  },
  {
    field: "merchantOrPlatform",
    component: "combobox",
    required: "if_known",
    voiceFill: true,
  },
  {
    field: "paymentGateway",
    component: "select",
    required: "if_known",
    voiceFill: true,
  },
  {
    field: "paymentMethod",
    component: "select",
    required: "if_known",
    voiceFill: true,
  },
  {
    field: "transactionIdOrUtr",
    component: "text",
    required: "if_available",
    voiceFill: false,
  },
  {
    field: "orderId",
    component: "text",
    required: "if_available",
    voiceFill: false,
  },
  {
    field: "transactionAmount",
    component: "currency",
    required: "if_known",
    voiceFill: true,
  },
  {
    field: "transactionDate",
    component: "date",
    required: "if_known",
    voiceFill: true,
  },
  {
    field: "complaintDescription",
    component: "textarea",
    required: true,
    voiceFill: true,
  },
  {
    field: "supportingEvidence",
    component: "file",
    required: false,
    voiceFill: false,
  },
  {
    field: "dataProcessingConsent",
    component: "checkbox",
    required: true,
    voiceFill: true,
  },
] as const;

/** Fields ElevenLabs / form-fill may populate. */
export const VOICE_FILL_FIELD_KEYS = FORM_FIELD_META.filter((f) => f.voiceFill).map(
  (f) => f.field,
);
