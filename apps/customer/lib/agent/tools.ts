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
export function verifyPolicy(e: unknown) {
  if (intakeEvidence.safeParse(e).success)
    return gateSchema.parse({
      gate: "STOP",
      rules: ["POL-019", "POL-020", "POL-032"],
      amountPaise: 0,
    });
  return gateSchema.parse(evaluate(e));
}
