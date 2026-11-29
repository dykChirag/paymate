import { z } from "zod";
import type { Evidence } from "./policy";
import { verifyPolicy, toolSchemas } from "./tools";

// Only the server-side mock adapter supplies these records. A tool caller cannot supply settlement evidence.
const recordSchema = z.strictObject({
  intentId: z.string().min(1),
  paymentId: z.string().min(1),
  amountPaise: z.number().int().positive(),
  currency: z.literal("INR"),
  destination: z.literal("original"),
  status: z.enum(["pending", "processed", "failed"]),
});
export function verifySettlement(input: unknown, record: unknown) {
  const request = toolSchemas.verify_refund.input.parse(input);
  const evidence = recordSchema.safeParse(record);
  let state: "pending" | "verified" | "mismatch" = "pending";
  if (record !== null) {
    if (!evidence.success) state = "mismatch";
    else {
      const r = evidence.data;
      if (
        r.intentId !== request.intentId ||
        r.paymentId !== request.paymentId ||
        r.amountPaise !== request.expectedPaise ||
        r.status === "failed"
      )
        state = "mismatch";
      else if (r.status === "processed") state = "verified";
    }
  }
  return toolSchemas.verify_refund.output.parse({ state });
}

// Each replay owns one in-memory ledger for one payment and obligation.
export class MockRefundLedger {
  private reservation: { intentId: string; amountPaise: number } | null = null;
  constructor(
    private readonly paymentId: string,
    private readonly evidence: () => Evidence,
  ) {}
  reserve(input: unknown) {
    const request = toolSchemas.simulate_refund.input.parse(input);
    const decision = verifyPolicy(this.evidence());
    if (
      request.paymentId !== this.paymentId ||
      decision.gate !== "AUTO" ||
      request.amountPaise !== decision.amountPaise
    )
      return toolSchemas.simulate_refund.output.parse({ state: "blocked" });
    if (this.reservation)
      return toolSchemas.simulate_refund.output.parse({
        state:
          this.reservation.intentId === request.intentId &&
          this.reservation.amountPaise === request.amountPaise
            ? "already_reserved"
            : "blocked",
      });
    this.reservation = {
      intentId: request.intentId,
      amountPaise: request.amountPaise,
    };
    return toolSchemas.simulate_refund.output.parse({ state: "accepted" });
  }
}
