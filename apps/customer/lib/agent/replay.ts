import { z } from "zod";
import scenarios from "./scenarios.json";
import { MockRefundLedger, verifySettlement } from "./settlement";
import { gateSchema, type Evidence } from "./policy";
import { toolSchemas, verifyPolicy } from "./tools";
export const replayInput = z.strictObject({
  scenario: z.enum(scenarios.map((s) => s.id) as [string, ...string[]]),
});
export const replayOutput = z.strictObject({
  scenario: replayInput.shape.scenario,
  mode: z.literal("simulation"),
  decision: gateSchema,
  outcome: z.enum([
    "Open",
    "Verified in simulation",
    "Needs investigation",
    "Reconcile existing payment",
    "Awaiting human approval",
  ]),
  trace: z.array(
    z.strictObject({
      tool: z.enum(["evaluate_policy", "simulate_refund", "verify_refund"]),
      result: z.enum([
        "STOP",
        "APPROVAL",
        "AUTO",
        "accepted",
        "verified",
        "pending",
        "mismatch",
      ]),
    }),
  ),
});
export function fixture(id: string): Evidence {
  const s = scenarios.find((s) => s.id === id);
  if (!s) throw new Error("Unknown scenario");
  const amount = s.amountPaise;
  const configured = Number(process.env.AUTO_REFUND_LIMIT_PAISE ?? 500000);
  const cap =
    Number.isSafeInteger(configured) && configured >= 0
      ? Math.min(configured, 500000)
      : 0;
  return {
    authenticated: ["Logged-In Verified", "OTP Verified"].includes(s.auth),
    owned: s.auth !== "Spoofed / Mismatched",
    otpFailures: id === "PM-012" ? 3 : 0,
    callerAllowed: id !== "PM-014",
    fresh: true,
    captured:
      s.gateway.includes("CAPTURED") ||
      ["REFUND_INITIATED", "ALREADY_REFUNDED"].includes(s.gateway),
    currencyInScope: true,
    refundable: true,
    requested: amount,
    paymentRemaining: amount,
    obligationRemaining: amount,
    related: 0,
    cap,
    count24h: id === "PM-023" ? 4 : 0,
    method: id === "PM-010" ? "wallet" : "standard",
    withinWindow: id !== "PM-024",
    cancellationEligible: true,
    sourceOnly: id !== "PM-016",
    cashback: 0,
    instant: false,
    tokenValid: true,
    rail:
      s.gateway === "NPCI_PENDING"
        ? "pending"
        : s.gateway.includes("REVERSAL")
          ? "reversal"
          : s.gateway.includes("DEEMED")
            ? "missing_credit"
            : "clear",
    available:
      !s.gateway.includes("TIMEOUT") && s.order !== "SERVICE_UNAVAILABLE",
    dispute: s.gateway === "DISPUTE_OPEN" ? "open" : "clear",
    deadlineAlert: false,
    codeValid: true,
    uncertainDelivery: s.gateway === "TIMEOUT_UNKNOWN",
    exactEntities: id !== "PM-028",
    intent: id === "PM-018" ? "duplicate" : "new",
    reservationAvailable: true,
    outcome:
      s.gateway === "TIMEOUT_UNKNOWN"
        ? "unknown"
        : s.gateway === "REFUND_INITIATED"
          ? "pending"
          : s.gateway === "ALREADY_REFUNDED"
            ? "verified"
            : "none",
    providerEventValid: true,
    approvalValid: true,
    breakerClosed: true,
    eligibleObligation: [
      "ORDER_FAILED",
      "PARTIAL_FAILED (₹800)",
      "1x ORDER_CONFIRMED",
      "WALLET_CREDIT_FAILED",
    ].includes(s.order),
  };
}
export function replay(body: unknown) {
  const { scenario } = replayInput.parse(body),
    e = fixture(scenario),
    decision = verifyPolicy(e);
  const trace: { tool: string; result: string }[] = [
    { tool: "evaluate_policy", result: decision.gate },
  ];
  let outcome = "Open";
  if (decision.gate === "AUTO") {
    const request = toolSchemas.simulate_refund.input.parse({
      intentId: "mock-intent-" + scenario,
      paymentId: "mock-pay-" + scenario,
      amountPaise: decision.amountPaise,
      destination: "original",
    });
    const ledger = new MockRefundLedger(request.paymentId, () => e);
    const receipt = ledger.reserve(request);
    if (receipt.state !== "accepted")
      throw new Error("Mock reservation failed");
    trace.push({ tool: "simulate_refund", result: receipt.state });
    // The mock provider has a separate settlement record. Acceptance alone never proves settlement.
    const settlement = scenarios.find((s) => s.id === scenario)!;
    const result = verifySettlement(
      {
        expectedPaise: request.amountPaise,
        intentId: "mock-intent-" + scenario,
        paymentId: "mock-pay-" + scenario,
      },
      {
        intentId: "mock-intent-" + settlement.id,
        paymentId: "mock-pay-" + settlement.id,
        amountPaise: settlement.amountPaise,
        currency: "INR",
        destination: "original",
        status: "processed",
      },
    );
    trace.push({ tool: "verify_refund", result: result.state });
    outcome =
      result.state === "verified"
        ? "Verified in simulation"
        : "Needs investigation";
  } else if (e.outcome !== "none" || e.rail === "reversal")
    outcome = "Reconcile existing payment";
  else if (decision.gate === "APPROVAL") outcome = "Awaiting human approval";
  return replayOutput.parse({
    scenario,
    mode: "simulation",
    decision,
    outcome,
    trace,
  });
}
