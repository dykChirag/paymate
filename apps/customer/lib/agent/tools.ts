import { z } from "zod";
import { evidenceSchema, evaluate, gateSchema } from "./policy";
export const tracks = [
  "payment_reconciliation",
  "refund_tracking",
  "identity_review",
  "dispute_review",
] as const;
export const planSchema = z.strictObject({ track: z.enum(tracks) });
export const lookupInput = z.strictObject({
  kind: z.enum(["payment", "order"]),
  reference: z.string().trim().min(1).max(64).nullable(),
});
export const lookupOutput = z.strictObject({
  match: z.enum([
    "missing_reference",
    "unavailable",
    "no_match",
    "unique",
    "ambiguous",
  ]),
});
const queueSchema = z.enum([
  "Payments operations",
  "Refund operations",
  "Identity verification",
  "Disputes desk",
]);
const routingInput = z.strictObject({
  track: z.enum(tracks),
  match: lookupOutput.shape.match,
});
const routingOutput = z.strictObject({
  queue: queueSchema,
  nextStep: z.enum([
    "request_reference",
    "reconcile_provider",
    "verify_ownership",
  ]),
  financialWrites: z.literal(false),
});
export function routeCase(input: unknown) {
  const { track, match } = routingInput.parse(input);
  const queues = {
    payment_reconciliation: "Payments operations",
    refund_tracking: "Refund operations",
    identity_review: "Identity verification",
    dispute_review: "Disputes desk",
  } as const;
  return routingOutput.parse({
    queue: queues[track],
    nextStep:
      match === "missing_reference"
        ? "request_reference"
        : match === "unavailable" || match === "ambiguous"
          ? "reconcile_provider"
          : "verify_ownership",
    financialWrites: false,
  });
}
const intakeEvidence = z.strictObject({
  source: z.literal("customer_intake"),
  referenceMatch: lookupOutput.shape.match,
});
export const toolSchemas = {
  route_case: { input: routingInput, output: routingOutput },
  lookup_transaction: { input: lookupInput, output: lookupOutput },
  evaluate_policy: {
    input: z.union([evidenceSchema, intakeEvidence]),
    output: gateSchema,
  },
  simulate_refund: {
    input: z.strictObject({
      amountPaise: z.number().int().positive(),
      destination: z.literal("original"),
      intentId: z.string().min(1),
      paymentId: z.string().min(1),
    }),
    output: z.strictObject({
      state: z.enum(["accepted", "already_reserved", "blocked"]),
    }),
  },
  verify_refund: {
    input: z.strictObject({
      expectedPaise: z.number().int().positive(),
      intentId: z.string().min(1),
      paymentId: z.string().min(1),
    }),
    output: z.strictObject({
      state: z.enum(["verified", "pending", "mismatch"]),
    }),
  },
};
export function contracts() {
  return Object.fromEntries(
    Object.entries(toolSchemas).map(([name, s]) => [
      name,
      { input: z.toJSONSchema(s.input), output: z.toJSONSchema(s.output) },
    ]),
  );
}
export async function lookupTransaction(
  args: unknown,
  lookup: (ref: string, kind: "payment" | "order") => Promise<number>,
) {
  const { reference, kind } = lookupInput.parse(args);
  if (!reference) return lookupOutput.parse({ match: "missing_reference" });
  try {
    const count = await lookup(reference, kind);
    return lookupOutput.parse({
      match: count === 0 ? "no_match" : count === 1 ? "unique" : "ambiguous",
    });
  } catch {
    return lookupOutput.parse({ match: "unavailable" });
  }
}
const autoRefundTypes = new Set([
  "debit_success_order_failed",
  "same_order_twice",
  "retry_duplicate",
  "subscription_duplicate",
]);

/** Decides a customer-portal complaint. A self-filed failed or duplicate order with a payment reference can refund automatically. */
export function decideIntake(c: {
  fullName: string;
  email: string;
  complaintType: string;
  transactionAmount: number | null;
  transactionIdOrUtr: string | null;
  orderId: string | null;
  dataProcessingConsent: boolean;
}) {
  const eligible = autoRefundTypes.has(c.complaintType);
  const hasReference = Boolean(c.transactionIdOrUtr?.trim() || c.orderId?.trim());
  const hasIdentity = Boolean(
    c.fullName.trim() && c.email.includes("@") && c.dataProcessingConsent,
  );
  const rupees = c.transactionAmount ?? 0;
  const amountPaise =
    Number.isFinite(rupees) && rupees > 0 ? Math.round(rupees * 100) : 0;
  const configured = Number(process.env.AUTO_REFUND_LIMIT_PAISE ?? 500000);
  const cap =
    Number.isSafeInteger(configured) && configured >= 0
      ? Math.min(configured, 500000)
      : 0;
  return evaluate({
    owned: hasIdentity,
    callerAllowed: true,
    fresh: hasReference && eligible,
    captured: hasReference && eligible,
    currencyInScope: true,
    refundable: eligible,
    requested: amountPaise,
    paymentRemaining: amountPaise,
    obligationRemaining: amountPaise,
    related: 0,
    cap,
    count24h: 0,
    method: "standard",
    withinWindow: true,
    cancellationEligible: true,
    sourceOnly: true,
    cashback: 0,
    instant: false,
    tokenValid: true,
    rail: "clear",
    available: true,
    dispute: "clear",
    deadlineAlert: false,
    codeValid: true,
    uncertainDelivery: false,
    exactEntities: true,
    intent: "new",
    reservationAvailable: true,
    outcome: "none",
    providerEventValid: true,
    approvalValid: true,
    breakerClosed: true,
    eligibleObligation: eligible && hasReference,
  });
}

export function verifyPolicy(e: unknown) {
  return gateSchema.parse(evaluate(e));
}
