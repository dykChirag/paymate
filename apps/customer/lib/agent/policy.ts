import { z } from "zod";
import catalog from "./policy-catalog.json";
export type Rule = keyof typeof catalog;
const amount = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const evidenceSchema = z.strictObject({
  authenticated: z.boolean(),
  owned: z.boolean(),
  otpFailures: z.number().int().nonnegative(),
  callerAllowed: z.boolean(),
  fresh: z.boolean(),
  captured: z.boolean(),
  currencyInScope: z.boolean(),
  refundable: z.boolean(),
  requested: amount,
  paymentRemaining: amount,
  obligationRemaining: amount,
  related: amount,
  cap: amount,
  count24h: z.number().int().nonnegative(),
  method: z.enum(["standard", "mandate", "wallet", "postpaid", "credit_card"]),
  withinWindow: z.boolean(),
  cancellationEligible: z.boolean(),
  sourceOnly: z.boolean(),
  cashback: amount,
  instant: z.boolean(),
  tokenValid: z.boolean(),
  rail: z.enum(["clear", "pending", "reversal", "missing_credit"]),
  available: z.boolean(),
  dispute: z.enum(["clear", "open", "unknown"]),
  deadlineAlert: z.boolean(),
  codeValid: z.boolean(),
  uncertainDelivery: z.boolean(),
  exactEntities: z.boolean(),
  intent: z.enum(["new", "duplicate", "conflict"]),
  reservationAvailable: z.boolean(),
  outcome: z.enum(["none", "unknown", "pending", "verified"]),
  providerEventValid: z.boolean(),
  approvalValid: z.boolean(),
  breakerClosed: z.boolean(),
  eligibleObligation: z.boolean(),
});
export type Evidence = z.infer<typeof evidenceSchema>;
export const gateSchema = z.strictObject({
  gate: z.enum(["STOP", "APPROVAL", "AUTO"]),
  rules: z.array(z.enum(Object.keys(catalog) as [Rule, ...Rule[]])).min(1),
  amountPaise: amount,
});
export type Decision = z.infer<typeof gateSchema>;
export function evaluate(input: unknown): Decision {
  const result = evidenceSchema.safeParse(input);
  if (!result.success)
    return { gate: "STOP", rules: ["POL-032"], amountPaise: 0 };
  const e = result.data;
  const checks: Partial<Record<Rule, boolean>> = {
    "POL-001": !e.captured || !e.refundable || !e.currencyInScope,
    "POL-002":
      !e.requested ||
      e.requested > Math.min(e.paymentRemaining, e.obligationRemaining) ||
      e.cashback >= e.requested,
    "POL-004": e.method === "mandate",
    "POL-005": !e.withinWindow,
    "POL-006": !e.cancellationEligible,
    "POL-007": ["wallet", "postpaid"].includes(e.method) && !e.sourceOnly,
    "POL-009": e.method === "credit_card" && e.instant,
    "POL-010": e.instant && !e.tokenValid,
    "POL-011": !e.sourceOnly,
    "POL-012": e.rail === "pending",
    "POL-013": e.rail === "reversal",
    "POL-014": e.rail === "missing_credit",
    "POL-015": !e.available,
    "POL-016": e.dispute !== "clear",
    "POL-017": e.deadlineAlert,
    "POL-018": !e.codeValid,
    "POL-019": !e.authenticated,
    "POL-020": !e.owned,
    "POL-021": e.otpFailures >= 3,
    "POL-022": !e.callerAllowed,
    "POL-023": e.requested > e.cap - e.related,
    "POL-024": e.count24h >= 3,
    "POL-025": e.uncertainDelivery,
    "POL-026": !e.exactEntities,
    "POL-027": e.intent !== "new",
    "POL-028": !e.reservationAvailable,
    "POL-029": e.outcome !== "none",
    "POL-030": !e.providerEventValid,
    "POL-031": !e.approvalValid,
    "POL-032": !e.fresh || !e.eligibleObligation,
    "POL-033": !e.breakerClosed,
  };
  const rules = (Object.keys(checks) as Rule[]).filter((k) => checks[k]);
  if (rules.length)
    return {
      gate: rules.some((k) => catalog[k].gate === "STOP") ? "STOP" : "APPROVAL",
      rules,
      amountPaise: 0,
    };
  return {
    gate: "AUTO",
    rules:
      e.method === "wallet" && e.cashback
        ? ["POL-003", "POL-008"]
        : ["POL-003"],
    amountPaise: e.requested - (e.method === "wallet" ? e.cashback : 0),
  };
}
